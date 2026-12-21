#!/usr/bin/env bash
# Encodes the trailer: frames rendered by src/dev/trailer.js + the soundtrack in music.m4a.
#   1. with the dev server running: node trailer/capture.mjs
#   2. bash trailer/build.sh
# music.m4a is an excerpt of a third-party track that starts on a downbeat: the shot
# lengths in trailer.js are written in its beats (BEAT), so the cuts land on the music.
set -euo pipefail
cd "$(dirname "$0")"
[ -f music.m4a ] || { echo "trailer/music.m4a is missing"; exit 1; }
FRAMES=$(ls frames | wc -l | tr -d ' ')
END=$(python3 -c "print($FRAMES / 30)")
FADE=$(python3 -c "print($END - 1.4)")
ffmpeg -loglevel error -y -framerate 30 -i frames/%05d.jpg -i music.m4a \
  -vf "fade=t=in:st=0:d=1.2,fade=t=out:st=$FADE:d=1.4" \
  -af "afade=t=in:st=0:d=2.2:curve=hsin,afade=t=out:st=$FADE:d=1.4" \
  -c:v libx264 -preset slow -crf 20 -pix_fmt yuv420p -r 30 \
  -c:a aac -b:a 160k -t "$END" -movflags +faststart \
  propilot-trailer.mp4
ffprobe -v error -show_entries format=duration,size -of default=nw=1 propilot-trailer.mp4
