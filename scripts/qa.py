#!/usr/bin/env python3
"""Check a finished explainer: frames to look at + a local Whisper listen-back.

Usage: qa.py out.mp4 scenes.json timing.json QADIR [--model small]

Writes QADIR/<id>.jpg (frame at 70% of each scene, after its reveals), QADIR/contact.jpg
(all of them on one sheet) and QADIR/report.txt (per-scene word match vs the script,
loudness, length). Look at the frames yourself before handing anything over.
"""
import argparse, difflib, json, os, re, subprocess

FF = ["ffmpeg", "-y", "-hide_banner", "-loglevel", "error"]
COLS = 3


UNITS = {w: i for i, w in enumerate("zero one two three four five six seven eight nine ten eleven twelve thirteen "
                                    "fourteen fifteen sixteen seventeen eighteen nineteen".split())}
TENS = {w: 10 * i for i, w in enumerate("_ _ twenty thirty forty fifty sixty seventy eighty ninety".split()) if i > 1}
SCALES = {"hundred": 100, "thousand": 1000, "million": 10 ** 6}
UNITS_WORDS = {"percent": "", "dollars": "", "dollar": "", "and": ""}


def numbers_to_digits(tokens):
    """'nine hundred dollars' -> ['900'] so it matches Whisper's '$900'."""
    out, cur, total, inside = [], 0, 0, False
    for t in tokens + ["<end>"]:
        if t in UNITS or t in TENS:
            cur += UNITS.get(t, 0) + TENS.get(t, 0); inside = True
        elif t in SCALES and inside:
            cur = max(cur, 1) * SCALES[t]
            if SCALES[t] >= 1000:
                total, cur = total + cur, 0
        elif t in UNITS_WORDS and (inside or t != "and"):
            continue
        else:
            if inside:
                out.append(str(total + cur)); cur, total, inside = 0, 0, False
            if t != "<end>":
                out.append(t)
    return out


def words(text):
    return numbers_to_digits(re.sub(r"[^a-z0-9 ]", " ", text.lower()).split())


def loudness(path):
    r = subprocess.run(["ffmpeg", "-hide_banner", "-i", path, "-af", "ebur128", "-f", "null", "-"],
                       capture_output=True, text=True)
    m = re.findall(r"I:\s+(-?[\d.]+) LUFS", r.stderr)
    return float(m[-1]) if m else None


def contact_sheet(frames, out):
    n = len(frames)
    if n == 1:
        subprocess.run([*FF, "-i", frames[0], "-vf", "scale=640:-2", out], check=True)
        return
    rows = -(-n // COLS)
    fc = "".join(f"[{i}:v]scale=640:360[f{i}];" for i in range(n)) + "".join(f"[f{i}]" for i in range(n))
    layout = "|".join(f"{(i % COLS) * 640}_{(i // COLS) * 360}" for i in range(n))
    fc += f"xstack=inputs={n}:layout={layout}:fill=black"
    subprocess.run([*FF, *sum((["-i", f] for f in frames), []), "-filter_complex", fc, out], check=True)


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("video"); ap.add_argument("scenes"); ap.add_argument("timing"); ap.add_argument("out")
    ap.add_argument("--model", default="small")
    a = ap.parse_args()
    os.makedirs(a.out, exist_ok=True)
    raw = json.load(open(a.scenes)); scenes = raw["scenes"] if isinstance(raw, dict) else raw
    timing = {s["id"]: s for s in json.load(open(a.timing))["scenes"]}

    frames = []
    for s in scenes:
        t = timing[s["id"]]; at = t["start"] + 0.7 * (t["end"] - t["start"])
        f = os.path.join(a.out, f"{s['id']}.jpg")
        subprocess.run([*FF, "-ss", f"{at:.2f}", "-i", a.video, "-frames:v", "1", "-q:v", "3", f], check=True)
        frames.append(f)
    contact_sheet(frames, os.path.join(a.out, "contact.jpg"))

    from faster_whisper import WhisperModel
    model = WhisperModel(a.model, device="cpu", compute_type="int8")
    segs = [(w.start, w.word) for seg in model.transcribe(a.video, language="en", word_timestamps=True)[0] for w in seg.words]
    lines, worst = [], 1.0
    for s in scenes:
        t = timing[s["id"]]
        heard = "".join(w for st, w in segs if t["start"] - 0.2 <= st < t["end"] + 0.2)
        ratio = difflib.SequenceMatcher(None, words(s["say"]), words(heard)).ratio()
        worst = min(worst, ratio)
        flag = "OK   " if ratio >= 0.85 else "CHECK"
        lines.append(f"[{flag}] {s['id']} {ratio:.0%}\n   script: {s['say']}\n   heard : {heard.strip()}")
    dur = float(subprocess.run(["ffprobe", "-v", "error", "-show_entries", "format=duration", "-of", "csv=p=0", a.video],
                               capture_output=True, text=True).stdout)
    head = f"video {a.video}\nlength {dur:.1f}s   loudness {loudness(a.video)} LUFS (target -16)   worst scene match {worst:.0%}\n"
    report = head + "\n".join(lines)
    open(os.path.join(a.out, "report.txt"), "w").write(report + "\n")
    print(report)


if __name__ == "__main__":
    main()
