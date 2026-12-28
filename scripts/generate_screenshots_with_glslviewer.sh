#!/bin/bash
set -e

SHADER_DIR="public/shaders"
OUTPUT_DIR="public/screenshots"
COMMANDS="commands.txt"

rm -f $COMMANDS
touch $COMMANDS

find "$SHADER_DIR" -name "*.frag" | while read file; do

  REL=${file#public/shaders/}
  OUT="$OUTPUT_DIR/${REL%.frag}.png"

  mkdir -p "$(dirname "$OUT")"

  echo "open,$file" >> $COMMANDS
  echo "wait,1" >> $COMMANDS
  echo "screenshot,$OUT" >> $COMMANDS

done

echo "exit" >> $COMMANDS


# #!/bin/bash
# set -e

# SHADER_DIR="public/shaders"
# OUTPUT_DIR="public/screenshots"

# find "$SHADER_DIR" -name "*.frag" | while read file; do

#   REL=${file#public/shaders/}
#   OUT="$OUTPUT_DIR/${REL%.frag}.png"

#   mkdir -p "$(dirname "$OUT")"

#   echo "Rendering $REL"

#   # glslViewer "$file" --headless --width 512 --height 512 --include ., -e wait,6 -e screenshot,"$OUT", exit
#   #
#   glslViewer "$file" \
#     --headless \
#     --width 512 \
#     --height 512 \
#     --include . \
#     -e "wait,4" \
#     -e "screenshot,$OUT" \
#     -e "exit"

#   # Use printf to send commands to stdin of glslViewer
#   # printf "screenshot $OUT\nquit\n" | \
#   #   glslViewer "$file" --headless --width 512 --height 512 --include .

# done

# echo "Done."
