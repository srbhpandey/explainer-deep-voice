# Contributing

Bug reports, new scene types and new voice presets are all welcome.

## Add a scene type

Drop `templates/types/<type>.js` (and an optional `<type>.css`) into the repo.
`build_page.py` loads every file in that folder, so no core file needs to change.
Use `templates/types/page.js` as the reference. Every animation must be a paused
Web Animation or a pure function of time, so that `window.seek(t)` stays frame-exact.

## Before you open a pull request

1. Run `scripts/make_video.sh templates/example_scenes.json` and check it finishes.
2. Open `qa/contact.jpg` and look at every frame, in 16:9 and 9:16 if you touched layout.
3. Keep the tool offline: no CDNs, web fonts, API keys or uploads.
4. Only add sounds or artwork you made yourself or that are licensed for reuse; say which in the pull request.
