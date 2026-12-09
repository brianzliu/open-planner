#!/bin/zsh
# encode.sh <scene> [width=1040] [fps=20]: frames in out/<scene> to out/<scene>.gif and .mp4
set -e
cd "$(dirname $0)/out/$1"
W=${2:-1040}; FPS=${3:-20}
ffmpeg -v error -y -f concat -safe 0 -i list.txt -vf "fps=$FPS,scale=$W:-2:flags=lanczos" -c:v libx264 -crf 16 -pix_fmt yuv420p ../$1.mp4
ffmpeg -v error -y -i ../$1.mp4 -vf "fps=$FPS,scale=$W:-1:flags=lanczos,split[a][b];[a]palettegen=max_colors=256:stats_mode=full:reserve_transparent=0[p];[b][p]paletteuse=dither=sierra2_4a:diff_mode=rectangle" ../$1.gif
ls -la ../$1.gif ../$1.mp4 | awk '{print $5, $9}'
