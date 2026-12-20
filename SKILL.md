---
name: explainer-deep-voice
description: Make animated explainer videos with a deep male narrator, fully offline on this Mac (no API keys, no cloud, no paid tools). Use when asked for an explainer, animated explainer, motion-graphics video, product/feature walkthrough, "Claude-style animation", or any narrated video with a deep / bass / movie-trailer voice. Kokoro-82M neural TTS + ffmpeg voice mastering, Web-Animations scene engine (title, bullets, steps, stat, chart, compare, quote, chat, end), frame-exact headless render, Whisper QA. 16:9 and 9:16.
---

# Explainer video, deep voice, 100% local

Everything runs on this machine after a one-time setup (`setup.sh`: venv, Kokoro model ~350 MB, Playwright Chromium).
No ElevenLabs, edge-tts, Google Fonts, CDNs or uploads. Skill folder: `~/.claude/skills/explainer-deep-voice`.

## Fast path
```bash
S=~/.claude/skills/explainer-deep-voice
cp $S/templates/example_scenes.json myvideo/scenes.json   # then edit it
$S/scripts/make_video.sh myvideo/scenes.json                       # 16:9, deep voice
$S/scripts/make_video.sh myvideo/scenes.json --size 1080x1920 --captions   # reel
```
Output in the scenes folder: `vo/` (per-scene WAV, `full.wav`, `timing.json`), `page.html`, `explainer.mp4`, `qa/` (frames, contact sheet, report).
Preview the animation live with sound: open `page.html?play` in a browser and click.

## Steps (what make_video.sh does)
1. **Script** `scenes.json` — `{"brand","theme":"ink|paper","accent","captions","scenes":[...]}`. One idea per scene, 10–30 spoken words, written for the ear. Spell numbers as spoken ("nine hundred dollars").
2. **Voice** `scripts/voice.py scenes.json vo --preset deep` — Kokoro ONNX on CPU, then ffmpeg mastering: pitch down without speed change (`asetrate`+`atempo`), low-shelf +4 dB @140 Hz, presence +1.5 dB @3.2 kHz, compressor, loudnorm −16 LUFS, 48 kHz. Writes word timings (syllable estimate) used for cues and captions.
   | preset | voice | pitch | sounds like |
   |---|---|---|---|
   | `deep` (default) | am_fenrir | 0.90 | strong, clear US narrator, F0 ≈ 115 Hz |
   | `deeper` | am_onyx | 0.95 | very low, smooth, F0 ≈ 80 Hz |
   | `british` | bm_george | 0.90 | deep UK documentary |
   | `trailer` | am_onyx | 0.90, slower + short echo | movie trailer |
   | `natural` | am_fenrir | 1.00 | no pitch shift |
   Override with `--voice/--pitch/--speed`. Pitch below 0.85 starts to sound processed. `--engine say` uses macOS `say` (zero downloads, lower quality). Own recordings: drop `vo/<id>.wav` and run with `--keep`.
3. **Page** `scripts/build_page.py scenes.json vo/timing.json page.html [--captions] [--theme paper]` — inlines `templates/style.css` + `templates/runtime.js`. Every motion is a paused Web Animation or a pure ticker, so `window.seek(t)` is exact.
3b. **Stills first** `scripts/stills.py page.html vo/timing.json stills [--size 1080x1920] [--at 0.85]` — one screenshot per scene in seconds. Look at all of them (both sizes if delivering both) and fix layout before spending minutes on a render.
4. **Render** `scripts/render.py page.html out.mp4 --audio vo/full.wav [--size 1920x1080|1080x1920|3840x2160] [--workers 4] [--music bed.mp3 --music-db -22] [--to 10]` — parallel headless Chromium workers pipe JPEG frames into x264 (CRF 17), lossless join, AAC 192k, faststart. Music (royalty-free, user-supplied) is side-chain ducked under the voice. Use `--to 8` for a quick section preview.
5. **QA** `scripts/qa.py out.mp4 scenes.json vo/timing.json qa` — frame at 70 % of each scene + contact sheet, local faster-whisper back-transcription per scene (flags < 85 % match), loudness. Always open `qa/contact.jpg` and look at every frame before handing over.

## Scene types (fields beyond `id`, `type`, `say`)
- `title`: `kicker`, `title` (words rise one by one), `sub`
- `bullets`: `title`, `items` [`"text"` or `{"text","cue"}`]
- `steps`: `title`, `items` (numbered nodes on a drawing line; vertical in 9:16)
- `stat`: `value` (number), `prefix`, `suffix`, `decimals`, `label`, `ring: true`, `max`
- `chart`: `title`, `prefix/suffix`, `bars` [`{"label","value","cue","highlight"}`]
- `compare`: `title`, `left`/`right` `{"title","items","cue"}`
- `quote`: `text` (omit to light up the spoken words in sync), `by`
- `chat`: `title`, `messages` [`{"from":"user|ai","text","cue","cps"}`] — AI replies type out
- `end`: `title`, `sub`, `cta`
- `roast` (funny "case file", use with `"theme":"roast"`): `n` or `head`, `name`, `tag`, `emoji` or `photo` (path next to page.html), `crime` + `cue` (stamp slams on that word: shake + flash + boom), optional `crime2` + `cue2` (strikes the first, stamps a second), `meter` `{label,value,max,suffix}`, `joke` (yellow caption)
- Any scene: `rain: "🍺🔥"` (emoji rain), `boom: 0.3` (bass hit N s after scene start). Booms are made locally (`assets/boom.wav`) and mixed by render.py (`--sfx-db -4`, `--no-sfx`).

## Battle-royale theme (gaming roasts)
`"theme":"battle"` + `"hud":{"player":"TEAMxDangerOP","alive":6,"ammo":30,"reserve":120}` adds an original tactical HUD: compass strip, ALIVE counter, shrinking zone + timer, health bar, ammo that drops per knock. Roast cards fall in as airdrops on a 🪂 (landing thud), each stamp is a gunshot + kill-feed line (`weapon` per scene, e.g. "Old Monk") + "KNOCKED OUT" banner (`knock` to change; `"eliminated": false` for the survivor). Title scene `"plane": true` = plane flyover with a flight path. Sounds `shot/thud/plane/boom.wav` are synthesized locally in `assets/`. Keep it original: no PUBG/BGMI logos, map names, characters or UI copies.

## Comic-book theme ("theme":"comic", scene type `page`)
Motion comic: each scene is a page of panels (`templates/types/page.js` + `page.css`; any `templates/types/<type>.js` is auto-loaded as a new scene type).
Top level: `"art": {"hero": {"src": "img/hero.jpg", "w": 2048, "h": 2048}}` (pixel size needed for crops). Panel fields (x/y in % of panel, sizes in % of its width; a cue is a spoken word or seconds after scene start, negatives allowed):
- `box:[x,y,w,h]` (% of page), `cue`, `zoom:[from,to]`, `focus:[x,y]`
- `art:{art,crop:[x,y,w,h] fractions}` artwork with push-in; or `sky:{tower:{x,h},moon,stars,horizon,dusk}` drawn night city with a stepped supertall tower
- `ufos:[{x,y,s,in,out,fromX,fleeX}]`, `beam:{on,off,ufo,width,to}`, `lift:{cue,dy,dur,drop}`, `towerShake:{cue,until}`
- `lasers:[{from,to,cue,n,color}]`, `shield:{x,y,r,cue}`, `booms:[{x,y,s,cue}]`, `speed:{cue,center,color}`, `fireworks:{cue,n,gap}`, `fly:[{art,crop,from,to,size,cue,dur,vanish}]`, `shake:[{cue,dur,amp}]`
- lettering: `caption` (yellow box, pos tl/tr/bl/br), `balloons:[{text,kind:hero|bot|alien|shout,x,y,w,tail:bl|br|tl|tr|none,cue}]`, `sfx:[{text,x,y,size,rot,color,cue,sound}]`, `texts` (cls cover-title / cover-kicker / end-title), `images:[{src,x,y,w,cue}]`
Sounds (assets/): zap, whoosh, hum (beam), ufo, boom, thud, shot, plane; queued automatically by the effects. Narration names: write tricky names phonetically in `say` only (e.g. "Kah-lee-ma" for "Kalima"), cues still match.

## Hindi / Hinglish narration
Presets `desi` and `desi-trailer` (Kokoro `hm_psi`, deepened). Write `say` in Devanagari, English words included ("बी जी एम आई"), keep on-screen text in Hinglish Latin. Tested spellings: फ़ (nukta) for an F sound (फ़ाइटर, not फाइटर, which says "Bhaiter"); "OP" → `ओ. पी.`; "Bot" alone is unclear, so say `रोबोट` or `बॉट जैसा`. Cues may be Devanagari words. Check with Whisper `language='hi'` (its Hindi spelling is loose; judge by reading).
`**word**` in any on-screen text = accent colour. `cue` = a word (or phrase) from `say`; the element appears when the narrator says it, otherwise items are spread evenly.

## Quality rules
- Max ~6 words per headline line, ≤ 5 bullets, ≤ 4 steps, ≤ 5 bars. On-screen text is a summary of the voice, not a copy of it.
- Keep `say` and on-screen facts identical (numbers, names). Don't invent statistics: use the user's numbers or none.
- Brand: set `accent`/`accent2` to the client's colours; don't imitate another company's logo or brand.
- Kannada or other scripts: follow the user's language rules (native-script TTS voice, verified spelling) — this skill's voices are English only.
- Render speed on this Intel i7: roughly 6–10 fps with 4 workers at 1080p (a 45 s video ≈ 2–4 min). Avoid CSS `filter: blur` / big `box-shadow` animations: each costs a lot per captured frame.

## Troubleshooting
- `run setup.sh first` → `bash ~/.claude/skills/explainer-deep-voice/setup.sh`.
- QA match low on one scene → reword (abbreviations, symbols), re-run `voice.py` (only that scene: delete its WAV, `--keep` the rest).
- Element appears too early/late → add/fix its `cue`; cues match whole words, case/punctuation-insensitive.
