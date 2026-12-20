#!/usr/bin/env python3
"""Fast layout check before a full render: one still per scene (at 75% of it).

Usage: stills.py page.html timing.json OUTDIR [--size 1920x1080] [--at 0.75]
Takes seconds instead of minutes. Look at every image; fix the scene file, rebuild, repeat.
"""
import argparse, json, os
from playwright.sync_api import sync_playwright


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("html"); ap.add_argument("timing"); ap.add_argument("out")
    ap.add_argument("--size", default="1920x1080"); ap.add_argument("--at", type=float, default=0.75)
    a = ap.parse_args()
    w, h = map(int, a.size.lower().split("x"))
    os.makedirs(a.out, exist_ok=True)
    scenes = json.load(open(a.timing))["scenes"]
    with sync_playwright() as p:
        browser = p.chromium.launch()
        page = browser.new_page(viewport={"width": w, "height": h})
        errors = []
        page.on("pageerror", lambda e: errors.append(str(e)))
        page.goto("file://" + os.path.abspath(a.html))
        page.wait_for_function("typeof window.seek === 'function'")
        for s in scenes:
            t = s["start"] + a.at * (s["end"] - s["start"])
            page.evaluate("t => window.seek(t)", t)
            path = os.path.join(a.out, f"{s['id']}_{w}x{h}.jpg")
            page.screenshot(path=path, type="jpeg", quality=85)
            print(path)
        browser.close()
    if errors:
        raise SystemExit("page errors:\n  " + "\n  ".join(errors))


if __name__ == "__main__":
    main()
