#!/usr/bin/env python3
"""Offline deep-voice narration for explainer videos.

Usage:
  voice.py scenes.json OUTDIR [--preset deep|deeper|british|trailer|natural]
                              [--voice am_fenrir] [--pitch 0.9] [--speed 0.92]
                              [--engine kokoro|say] [--gap 0.45] [--keep]

Reads scenes.json ([{"id":..., "say":...}, ...] or {"scenes":[...]}), writes
OUTDIR/<id>.wav (48 kHz mono, mastered), OUTDIR/full.wav and OUTDIR/timing.json:
  {"total": sec, "scenes": [{"id", "start", "end", "words": [[word, t0, t1], ...]}]}
Word times are estimated from syllable counts (good enough for captions/reveals);
run qa.py for an exact Whisper check. Everything runs on this machine.
"""
import argparse, json, os, re, subprocess, sys, tempfile

HERE = os.path.dirname(os.path.abspath(__file__))
MODELS = os.path.join(HERE, "..", "models")
SR = 48000

# voice, pitch factor (<1 = deeper), speed, extra ffmpeg filters
PRESETS = {
    "deep":    ("am_fenrir", 0.90, 0.92, ""),
    "deeper":  ("am_onyx",   0.95, 0.90, ""),
    "british": ("bm_george", 0.90, 0.92, ""),
    "trailer": ("am_onyx",   0.90, 0.86, ",aecho=0.8:0.5:40|75:0.12|0.08"),
    "natural": ("am_fenrir", 1.00, 0.95, ""),
    # Hindi / Hinglish: write `say` in Devanagari (English words too: "बी जी एम आई").
    "desi":    ("hm_psi",    0.90, 0.92, ""),
    "desi-trailer": ("hm_psi", 0.87, 0.88, ",aecho=0.8:0.5:45|80:0.14|0.09"),
}
LANG_BY_PREFIX = {"a": "en-us", "b": "en-gb", "h": "hi"}


def master_chain(pitch, extra):
    """Pitch down without changing speed, add chest, tame peaks, -16 LUFS."""
    f = []
    if abs(pitch - 1) > 1e-3:
        f += [f"asetrate=24000*{pitch}", "aresample=24000", f"atempo={1 / pitch:.4f}"]
    f += ["highpass=f=55", "lowshelf=f=140:g=4", "equalizer=f=3200:t=q:w=1:g=1.5",
          "acompressor=threshold=-20dB:ratio=3:attack=5:release=80"]
    return ",".join(f) + extra + ",loudnorm=I=-16:TP=-1.5:LRA=7"


def ff(*args):
    subprocess.run(["ffmpeg", "-y", "-loglevel", "error", *args], check=True)


def duration(path):
    out = subprocess.run(["ffprobe", "-v", "error", "-show_entries", "format=duration",
                          "-of", "csv=p=0", path], capture_output=True, text=True, check=True)
    return float(out.stdout.strip())


def syllables(word):
    deva = len(re.findall(r"[अ-हक़-य़]", word)) - word.count("्")
    if deva > 0:                       # Devanagari: letters minus virama-joined ones
        return max(1, deva)
    w = re.sub(r"[^a-z]", "", word.lower())
    if not w:
        return 1 if re.search(r"\d", word) else 0.5
    n = len(re.findall(r"[aeiouy]+", w)) - (1 if w.endswith("e") and len(w) > 3 else 0)
    return max(1, n)


def estimate_words(text, dur, lead=0.08, tail=0.15):
    words = text.split()
    weights = [syllables(w) + (0.6 if re.search(r"[,.;:!?।]$", w) else 0) + (1.2 if w.endswith("...") else 0) for w in words]
    span, total, t, out = max(0.1, dur - lead - tail), sum(weights) or 1, lead, []
    for w, k in zip(words, weights):
        d = span * k / total
        out.append([w, round(t, 3), round(t + d, 3)])
        t += d
    return out


def synth_kokoro(engine, text, voice, speed, raw_path):
    import soundfile as sf
    lang = LANG_BY_PREFIX.get(voice[0], "en-us")
    audio, sr = engine.create(text, voice=voice, speed=speed, lang=lang)
    sf.write(raw_path, audio, sr)


def synth_say(text, voice, speed, raw_path):
    aiff = raw_path + ".aiff"
    cmd = ["say", "-r", str(int(175 * speed)), "-o", aiff, text]
    if voice and not voice.startswith(("am_", "bm_", "af_", "bf_")):
        cmd[1:1] = ["-v", voice]
    subprocess.run(cmd, check=True)
    ff("-i", aiff, "-ar", "24000", "-ac", "1", raw_path)
    os.remove(aiff)


def load_scenes(path):
    data = json.load(open(path))
    scenes = data["scenes"] if isinstance(data, dict) else data
    for s in scenes:
        if not s.get("id") or not s.get("say", "").strip():
            sys.exit(f"every scene needs an id and a 'say' line: {s}")
    return scenes


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("scenes"); ap.add_argument("out")
    ap.add_argument("--preset", default="deep", choices=PRESETS)
    ap.add_argument("--voice"); ap.add_argument("--pitch", type=float)
    ap.add_argument("--speed", type=float); ap.add_argument("--engine", default="kokoro")
    ap.add_argument("--gap", type=float, default=0.45, help="silence between scenes")
    ap.add_argument("--keep", action="store_true", help="reuse existing <id>.wav (e.g. own recordings)")
    a = ap.parse_args()

    voice, pitch, speed, extra = PRESETS[a.preset]
    voice, pitch, speed = a.voice or voice, a.pitch or pitch, a.speed or speed
    if a.engine == "say" and not a.voice:
        voice = "Daniel"
    os.makedirs(a.out, exist_ok=True)
    scenes = load_scenes(a.scenes)

    engine = None
    if a.engine == "kokoro":
        from kokoro_onnx import Kokoro
        engine = Kokoro(os.path.join(MODELS, "kokoro-v1.0.onnx"), os.path.join(MODELS, "voices-v1.0.bin"))

    tmp, timing, t, parts = tempfile.mkdtemp(), [], 0.0, []
    gap = os.path.join(tmp, "gap.wav")
    ff("-f", "lavfi", "-i", f"anullsrc=r={SR}:cl=mono", "-t", str(a.gap), gap)
    for s in scenes:
        wav = os.path.join(a.out, f"{s['id']}.wav")
        if not (a.keep and os.path.exists(wav)):
            raw = os.path.join(tmp, f"{s['id']}_raw.wav")
            if engine:
                synth_kokoro(engine, s["say"], voice, speed, raw)
            else:
                synth_say(s["say"], voice, speed, raw)
            ff("-i", raw, "-af", master_chain(pitch, extra), "-ar", str(SR), "-ac", "1", wav)
        d = duration(wav)
        timing.append({"id": s["id"], "start": round(t, 3), "end": round(t + d, 3),
                       "words": [[w, round(t + x, 3), round(t + y, 3)] for w, x, y in estimate_words(s["say"], d)]})
        print(f"{s['id']}: {d:.2f}s  ({voice}, pitch {pitch}, speed {speed})", flush=True)
        parts += [os.path.abspath(wav), gap]
        t += d + a.gap

    lst = os.path.join(tmp, "list.txt")
    open(lst, "w").write("".join(f"file '{p}'\n" for p in parts))
    ff("-f", "concat", "-safe", "0", "-i", lst, "-ar", str(SR), "-ac", "1", os.path.join(a.out, "full.wav"))
    total = round(t + 0.6, 3)
    json.dump({"total": total, "voice": voice, "pitch": pitch, "scenes": timing},
              open(os.path.join(a.out, "timing.json"), "w"), indent=1)
    print(f"total {total}s -> {a.out}/full.wav, timing.json")


if __name__ == "__main__":
    main()
