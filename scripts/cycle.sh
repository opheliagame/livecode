# cyclically rename a set of files to a specific name 
# each file from a list of files starting with PREFIX gets renamed to TARGET at INTERVAL seconds
# 260508 tested and working

#!/bin/bash

# Configuration
PREFIX="/Volumes/192.168.1.18/public/textile-manufactures-of-india-vol1/1993_68_1_"
EXT=".jpg"
TARGET="/Volumes/192.168.1.18/public/textile-manufactures-of-india-vol1/cur.jpg"
INTERVAL=2  # Seconds between switches

# Ensure we start fresh: if cur.jpg exists, we don't know what it was.
# You might want to manually make sure all 40 files are named correctly once.

while true; do
    for i in $(seq -f "%03g" 1 40); do
        FILE="${PREFIX}${i}${EXT}"

        if [ -f "$FILE" ]; then
            # 1. If cur.jpg exists from a previous loop, move it back 
            # (This assumes the script is the only thing managing cur.jpg)
            # We use a temp variable to track what the 'last' file was if needed,
            # but a simpler way is to just rename them in a cycle:
            
            echo "Displaying: $FILE"
            
            # Move the current file to the target name
            mv "$FILE" "$TARGET"
            
            # Wait for the interval
            sleep "$INTERVAL"
            
            # Move it back to its original name before the next iteration
            mv "$TARGET" "$FILE"
        else
            echo "Warning: $FILE not found, skipping..."
        fi
    done
done