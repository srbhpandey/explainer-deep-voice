# explainer-deep-voice

Animated explainer videos with a deep narrator voice, made entirely on your own computer.
No API keys, no cloud, no subscriptions. Works as a [Claude Code](https://claude.com/claude-code) skill or as plain scripts.

You write one JSON file of scenes. The tool records the narration, animates each scene in time with the words, renders an MP4 and checks its own output.

## What it does

- **Voice**: Kokoro-82M neural speech on CPU, then ffmpeg mastering (pitch down, low shelf, compressor, −16 LUFS). Five presets: `deep`, `deeper`, `british`, `trailer`, `natural`.
- **Animation**: a small Web Animations scene engine. Scene types: title, bullets, steps, stat, chart, compare, quote, chat, end, roast, and comic-book pages.
- **Render**: parallel headless Chromium workers, frame-exact, piped into x264. 16:9, 9:16 and 4K.
- **QA**: a contact sheet of every scene, a local Whisper back-transcription that flags scenes where the audio does not match the script, and a loudness check.

## Requirements

- macOS (developed and tested on Apple Silicon). Linux should work but is untested.
- Python 3.10+, ffmpeg (`brew install ffmpeg`)
- About 1 GB of disk for the voice model and Chromium

## Install

As a Claude Code skill:

```bash
git clone https://github.com/srbhpandey/explainer-deep-voice ~/.claude/skills/explainer-deep-voice
~/.claude/skills/explainer-deep-voice/setup.sh
```

Then ask Claude for "an explainer video about X". To use it without Claude, clone it anywhere and run the scripts directly.

`setup.sh` runs once and downloads the Kokoro model (about 350 MB) and Playwright's Chromium. After that nothing touches the network.

## Quick start

```bash
S=~/.claude/skills/explainer-deep-voice
mkdir myvideo && cp $S/templates/example_scenes.json myvideo/scenes.json
$S/scripts/make_video.sh myvideo/scenes.json                              # 16:9
$S/scripts/make_video.sh myvideo/scenes.json --size 1080x1920 --captions  # vertical reel
```

Output lands next to `scenes.json`: `explainer.mp4`, the narration in `vo/`, a live preview `page.html` (open `page.html?play`), and the QA report in `qa/`.

## A scene file

```json
{
  "brand": "Local Studio",
  "theme": "ink",
  "scenes": [
    {"id": "s1", "type": "title", "title": "Videos made **on your Mac**",
     "say": "What if every explainer video you need could be made right here?"},
    {"id": "s2", "type": "stat", "value": 900, "label": "frames rendered",
     "say": "Nine hundred frames, rendered in under a minute."}
  ]
}
```

Every scene type, theme and option is documented in [SKILL.md](SKILL.md).

## Credits and licences

- This project: [MIT](LICENSE).
- Voice model: [Kokoro-82M](https://huggingface.co/hexgrad/Kokoro-82M) (Apache 2.0), run through [kokoro-onnx](https://github.com/thewh1teagle/kokoro-onnx) (MIT). The model is downloaded by `setup.sh` and is not part of this repository.
- Sound effects in `assets/` were synthesized for this project and are covered by the MIT licence.

## Contributing

See [CONTRIBUTING.md](CONTRIBUTING.md). New scene types are a single file in `templates/types/`.
