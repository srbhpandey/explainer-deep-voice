#!/usr/bin/env python3
"""Render a seekable HTML page to MP4, frame by frame, with narration (+ optional music).

Usage: render.py page.html out.mp4 --audio vo/full.wav [--size 1920x1080] [--fps 30]
                 [--workers 4] [--music bed.mp3 --music-db -22] [--to 12] [--crf 17]

The page must expose window.DURATION and window.seek(t). Frames go straight from
local headless browsers into ffmpeg (no PNG folder, no screen recording). With
--workers N the frame range is split into N chunks rendered in parallel, joined
losslessly, then the audio is muxed once.
"""
import argparse, os, shutil, subprocess, sys, tempfile, time
from concurrent.futures import ThreadPoolExecutor
from playwright.sync_api import sync_playwright

FFQ = ["ffmpeg", "-y", "-hide_banner", "-loglevel", "error"]


def open_page(p, html, w, h):
    browser = p.chromium.launch(args=["--font-render-hinting=none"])
    page = browser.new_page(viewport={"width": w, "height": h})
    errors = []
    page.on("pageerror", lambda e: errors.append(str(e)))
    page.goto("file://" + os.path.abspath(html))
    page.wait_for_function("typeof window.seek === 'function' && window.DURATION > 0", timeout=15000)
    return browser, page, errors


def render_frames(a, first, count, out, label=""):
    """Render frames [first, first+count) to a silent H.264 file."""
    w, h = map(int, a.size.lower().split("x"))
    cmd = [*FFQ, "-f", "image2pipe", "-framerate", str(a.fps), "-c:v", "mjpeg", "-i", "-",
           "-c:v", "libx264", "-preset", "medium", "-crf", a.crf, "-pix_fmt", "yuv420p", "-r", str(a.fps), out]
    with sync_playwright() as p:
        browser, page, errors = open_page(p, a.html, w, h)
        ff = subprocess.Popen(cmd, stdin=subprocess.PIPE)
        started = time.time()
        try:
            for k in range(count):
                page.evaluate("t => window.seek(t)", (first + k) / a.fps)
                ff.stdin.write(page.screenshot(type="jpeg", quality=a.quality))
                if k and k % (a.fps * 10) == 0:
                    rate = k / (time.time() - started)
                    print(f"{label}frame {k}/{count}  {rate:.1f} fps", flush=True)
        finally:
            ff.stdin.close()
            code = ff.wait()
            browser.close()
    if errors:
        print(label + "page errors:", *errors, sep="\n  ", file=sys.stderr)
    if code:
        raise RuntimeError(f"ffmpeg failed on {out}")
    return out


ASSETS = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "assets")


def sfx_path(kind):
    path = os.path.join(ASSETS, f"{kind}.wav")
    return path if os.path.exists(path) else os.path.join(ASSETS, "boom.wav")


def mux(a, video, total_frames, sfx):
    """Add narration, optional ducked music and boom hits (window.SFX times) to the silent video."""
    secs = total_frames / a.fps
    if not a.audio:
        shutil.move(video, a.out)
        return
    ins, fc, mix = ["-i", video, "-i", a.audio], [], ["[1:a]"]
    if a.music:
        ins += ["-stream_loop", "-1", "-i", a.music]
        fc += [f"[2:a]volume={a.music_db}dB,afade=t=in:d=1.5[m]", "[1:a]asplit=2[v][sc]",
               "[m][sc]sidechaincompress=threshold=0.03:ratio=8:attack=20:release=400[duck]"]
        mix = ["[v]", "[duck]"]
    # sfx: [[time, kind], ...] (bare numbers = boom). One input per kind, split to each hit.
    hits = [(h, "boom") if isinstance(h, (int, float)) else (h[0], h[1]) for h in sfx] if a.sfx_db is not None else []
    hits = [(t, k) for t, k in hits if t < secs]
    for kind in sorted({k for _, k in hits}):
        times = [t for t, k in hits if k == kind]
        idx, tag = ins.count("-i"), kind.replace("-", "_")   # input number (music adds -stream_loop args)
        ins += ["-i", sfx_path(kind)]
        fc.append(f"[{idx}:a]volume={a.sfx_db}dB,asplit={len(times)}" + "".join(f"[{tag}{i}]" for i in range(len(times))))
        fc += [f"[{tag}{i}]adelay={int(t * 1000)}:all=1[{tag}d{i}]" for i, t in enumerate(times)]
        mix += [f"[{tag}d{i}]" for i in range(len(times))]
    fc.append("".join(mix) + f"amix=inputs={len(mix)}:duration=first:normalize=0,"
              f"afade=t=out:st={max(0, secs - 1.2):.2f}:d=1.2,loudnorm=I=-16:TP=-1.5:LRA=11[a]")
    subprocess.run([*FFQ, *ins, "-filter_complex", ";".join(fc), "-map", "0:v", "-map", "[a]",
                    "-c:v", "copy", "-c:a", "aac", "-b:a", "192k", "-ar", "48000",
                    "-t", f"{secs:.3f}", "-movflags", "+faststart", a.out], check=True)


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("html"); ap.add_argument("out")
    ap.add_argument("--audio"); ap.add_argument("--music"); ap.add_argument("--music-db", default="-22")
    ap.add_argument("--size", default="1920x1080"); ap.add_argument("--fps", type=int, default=30)
    ap.add_argument("--to", dest="t1", type=float, help="stop early (preview a section)")
    ap.add_argument("--workers", type=int, default=max(1, min(6, (os.cpu_count() or 2) // 2)))
    ap.add_argument("--sfx-db", type=float, default=-4.0, help="boom volume; page sets times via window.SFX")
    ap.add_argument("--no-sfx", dest="sfx_db", action="store_const", const=None)
    ap.add_argument("--crf", default="17"); ap.add_argument("--quality", type=int, default=95, help="JPEG quality of frames")
    a = ap.parse_args()

    w, h = map(int, a.size.lower().split("x"))
    with sync_playwright() as p:
        browser, page, _ = open_page(p, a.html, w, h)
        duration = page.evaluate("window.DURATION")
        sfx = page.evaluate("window.SFX || []")
        browser.close()
    total = int(min(a.t1 or duration, duration) * a.fps)
    if total <= 0:
        sys.exit("nothing to render: check --to and window.DURATION")

    tmp = tempfile.mkdtemp(prefix="render_")
    n = max(1, min(a.workers, total // a.fps or 1))
    bounds = [round(i * total / n) for i in range(n + 1)]
    started = time.time()
    print(f"{total} frames, {n} workers", flush=True)
    with ThreadPoolExecutor(n) as pool:
        parts = list(pool.map(lambda i: render_frames(a, bounds[i], bounds[i + 1] - bounds[i],
                                                      os.path.join(tmp, f"part{i:02d}.mp4"), f"[w{i}] "), range(n)))
    lst = os.path.join(tmp, "parts.txt")
    open(lst, "w").write("".join(f"file '{x}'\n" for x in parts))
    joined = os.path.join(tmp, "video.mp4")
    subprocess.run([*FFQ, "-f", "concat", "-safe", "0", "-i", lst, "-c", "copy", joined], check=True)
    mux(a, joined, total, sfx)
    shutil.rmtree(tmp, ignore_errors=True)
    took = time.time() - started
    print(f"done {a.out}  ({total} frames in {took:.0f}s, {total / took:.1f} fps)")


if __name__ == "__main__":
    main()
