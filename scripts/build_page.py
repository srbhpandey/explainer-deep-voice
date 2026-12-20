#!/usr/bin/env python3
"""Build one self-contained, seekable animation page from scenes.json + timing.json.

Usage: build_page.py scenes.json timing.json page.html [--theme ink|paper] [--captions]

scenes.json top level may set: brand, theme, accent, accent2, captions, audio.
No network, no CDN, no web fonts: the page only uses files in this skill.
"""
import argparse, glob, json, os, sys

HERE = os.path.dirname(os.path.abspath(__file__))
TPL = os.path.join(HERE, "..", "templates")
PLUGINS = sorted(glob.glob(os.path.join(TPL, "types", "*.js")))     # one file per extra scene type
TYPES = {"title", "bullets", "steps", "stat", "chart", "compare", "quote", "chat", "end", "roast"} | {
    os.path.splitext(os.path.basename(p))[0] for p in PLUGINS}


def load(path):
    with open(path) as f:
        return json.load(f)


def validate(data, timing):
    ids = {s["id"] for s in timing["scenes"]}
    for s in data["scenes"]:
        if s["id"] not in ids:
            sys.exit(f"scene {s['id']} has no voice timing: run voice.py again")
        if s.get("type", "bullets") not in TYPES:
            sys.exit(f"scene {s['id']}: unknown type {s.get('type')} (use one of {sorted(TYPES)})")
        if s.get("type") == "stat" and not isinstance(s.get("value"), (int, float)):
            sys.exit(f"scene {s['id']}: stat needs a numeric 'value'")


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("scenes"); ap.add_argument("timing"); ap.add_argument("out")
    ap.add_argument("--theme"); ap.add_argument("--captions", action="store_true")
    a = ap.parse_args()

    raw = load(a.scenes)
    data = raw if isinstance(raw, dict) else {"scenes": raw}
    timing = load(a.timing)
    validate(data, timing)
    audio = os.path.relpath(os.path.join(os.path.dirname(os.path.abspath(a.timing)), "full.wav"),
                            os.path.dirname(os.path.abspath(a.out)))
    data = {**data, "captions": a.captions or data.get("captions", False), "audio": data.get("audio") or audio}
    theme = a.theme or data.get("theme", "ink")
    accents = "".join(f"--{k}:{data[k]};" for k in ("accent", "accent2") if data.get(k))

    css = open(os.path.join(TPL, "style.css")).read()
    js = "\n".join(open(p).read() for p in PLUGINS) + "\n" + open(os.path.join(TPL, "runtime.js")).read()
    css += "".join(open(p).read() for p in sorted(glob.glob(os.path.join(TPL, "types", "*.css"))))
    safe = lambda o: json.dumps(o).replace("</", "<\\/")   # keep data from closing the script tag
    html = f"""<!DOCTYPE html>
<html lang="en"><head><meta charset="utf-8"><title>Explainer</title>
<style>{css}</style></head>
<body class="{theme}" style="{accents}">
<div class="bg"><div class="blob a"></div><div class="blob b"></div><div class="blob c"></div><div class="grid"></div></div>
<main id="stage"></main>
<script>window.__DATA={safe(data)};window.__TIMING={safe(timing)};</script>
<script>{js}</script>
</body></html>"""
    with open(a.out, "w") as f:
        f.write(html)
    print(f"page -> {a.out} ({len(data['scenes'])} scenes, {timing['total']}s, theme {theme})")


if __name__ == "__main__":
    main()
