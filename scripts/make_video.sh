#!/usr/bin/env bash
# One command: scenes.json -> deep narration -> animated page -> MP4 -> QA.
# Usage: make_video.sh path/to/scenes.json [--preset deep] [--size 1920x1080] [--captions] [--music bed.mp3] [--theme paper] [--no-qa]
set -euo pipefail
SKILL="$(cd "$(dirname "$0")/.." && pwd)"
PY="$SKILL/.venv/bin/python"
[ -x "$PY" ] || { echo "run $SKILL/setup.sh first"; exit 1; }
SCENES="$(cd "$(dirname "$1")" && pwd)/$(basename "$1")"; shift
DIR="$(dirname "$SCENES")"
PRESET=deep SIZE=1920x1080 CAPS="" MUSIC=() THEME=() QA=1
while [ $# -gt 0 ]; do
  case "$1" in
    --preset) PRESET="$2"; shift 2;;
    --size) SIZE="$2"; shift 2;;
    --captions) CAPS="--captions"; shift;;
    --music) MUSIC=(--music "$2"); shift 2;;
    --theme) THEME=(--theme "$2"); shift 2;;
    --no-qa) QA=0; shift;;
    *) echo "unknown option $1"; exit 1;;
  esac
done
cd "$DIR"
echo "== 1/4 voice ($PRESET)";  "$PY" "$SKILL/scripts/voice.py" "$SCENES" vo --preset "$PRESET"
echo "== 2/4 page";             "$PY" "$SKILL/scripts/build_page.py" "$SCENES" vo/timing.json page.html $CAPS ${THEME[@]+"${THEME[@]}"}
echo "== 3/4 render $SIZE";     "$PY" "$SKILL/scripts/render.py" page.html explainer.mp4 --audio vo/full.wav --size "$SIZE" ${MUSIC[@]+"${MUSIC[@]}"}
if [ "$QA" = 1 ]; then
  echo "== 4/4 qa";             "$PY" "$SKILL/scripts/qa.py" explainer.mp4 "$SCENES" vo/timing.json qa
fi
echo "video: $DIR/explainer.mp4"
