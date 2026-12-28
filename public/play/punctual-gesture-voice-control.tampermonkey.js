// ==UserScript==
// @name         Punctual Gesture/Voice Control
// @namespace    opheliagame.xyz
// @version      0.1
// @description  Voice-driven caret navigation + movement-driven number injection for Punctual live coding, with HUD and manual fallback
// @match        https://dktr0.github.io/Punctual/*
// @run-at       document-idle
// @grant        none
// ==/UserScript==

(function () {
  "use strict";

  // ---------- CONFIG ----------
  const CONFIG = {
    triggerCooldownMs: 180, // min gap between token replacements, prevents double-fire
    speechRestartDelayMs: 300, // gap before restarting recognition after it drops
    upWords: ["up"],
    downWords: ["down"],
    fireWords: ["now", "go", "hit"], // optional: say a word instead of relying only on movement edge
    decimals: 2,
  };

  // ---------- STATE ----------
  const state = {
    currentIndex: 0,
    lastFireTime: 0,
    lastGesture: null,
    speechActive: false,
    lastWord: "(none)",
    lastMovementValue: null,
    lastEvalTime: null,
  };

  // ---------- HUD ----------
  const hud = document.createElement("div");
  hud.style.cssText = `
    position: fixed; top: 8px; right: 8px; z-index: 99999;
    background: rgba(0,0,0,0.75); color: #0f0; font: 12px monospace;
    padding: 8px 10px; border: 1px solid #0f0; border-radius: 4px;
    min-width: 220px; pointer-events: none; white-space: pre;
  `;
  document.body.appendChild(hud);

  function renderHud() {
    hud.textContent =
      `speech: ${state.speechActive ? "live" : "DOWN"}\n` +
      `last word: ${state.lastWord}\n` +
      `token idx: ${state.currentIndex}\n` +
      `movement val: ${state.lastMovementValue === null ? "--" : state.lastMovementValue.toFixed(3)}\n` +
      `last eval: ${state.lastEvalTime ? new Date(state.lastEvalTime).toLocaleTimeString() : "--"}\n` +
      `[manual: ArrowUp/Down = nav, Space = fire]`;
  }
  setInterval(renderHud, 100);

  // ---------- CHAOTIC MINI LOG WINDOW ----------
  var logWindow = document.createElement("div");
  logWindow.style.cssText =
    "position: fixed; top: 125px; right: 8px; z-index: 99998; " +
    "background: #120008; color: #00ffff; font: 10px monospace; " +
    "padding: 6px 8px; border: 2px dashed #00ffff; " +
    "box-shadow: 4px 4px 0px #ff007f; width: 220px; height: 110px; " +
    "overflow-y: hidden; pointer-events: none; white-space: pre-wrap; word-break: break-all;";
  document.body.appendChild(logWindow);

  var localLogs = [];
  function addOverlayLog(msg) {
    // Strip the script prefix for screen compactness
    var cleanMsg = msg.replace("[punctual-gesture-control] ", "> ");
    localLogs.push(cleanMsg);

    // Keep only the last 7 lines so it doesn't overflow the tiny frame
    if (localLogs.length > 7) {
      localLogs.shift();
    }
    logWindow.textContent = localLogs.join("\n");
  }

  // ---------- OVERRIDE CONSOLE.LOG PIPELINE ----------
  var originalLog = console.log;
  console.log = function () {
    var args = Array.prototype.slice.call(arguments);
    originalLog.apply(console, args); // Keep native DevTools logs working

    if (
      args[0] &&
      typeof args[0] === "string" &&
      args[0].indexOf("[punctual-gesture-control]") !== -1
    ) {
      addOverlayLog(args[0]);
    }
  };

  // ---------- NUMBER TOKEN NAVIGATION ----------
  function getContentEl() {
    // get Punctual editor
    return (
      document.querySelector("textarea") ||
      document.querySelector(".editorArea textarea") ||
      document.getElementById("editorArea")
    );
  }

  function getNumberTokens(text) {
    const positions = [];
    const re = /-?\d+(\.\d+)?/g;
    let m;
    while ((m = re.exec(text)))
      positions.push({ start: m.index, end: m.index + m[0].length });
    return positions;
  }

  function setCaretRange(start, end) {
    const content = getContentEl();
    if (!content) return;
    const walker = document.createTreeWalker(content, NodeFilter.SHOW_TEXT);
    let node,
      offset = 0,
      startNode,
      startOff,
      endNode,
      endOff;
    while ((node = walker.nextNode())) {
      const len = node.length;
      if (!startNode && offset + len >= start) {
        startNode = node;
        startOff = start - offset;
      }
      if (!endNode && offset + len >= end) {
        endNode = node;
        endOff = end - offset;
        break;
      }
      offset += len;
    }
    if (!startNode || !endNode) return;
    const range = document.createRange();
    range.setStart(startNode, startOff);
    range.setEnd(endNode, endOff);
    const sel = window.getSelection();
    sel.removeAllRanges();
    sel.addRange(range);
  }

  function moveToNumber(direction) {
    console.log(
      "[punctual-gesture-control] navigating: direction " + direction,
    );
    const content = getContentEl();
    console.log(`[punctual-gesture-control] navigating: content ${content}`);
    if (!content) return;

    // Ensure the editor has active focus
    content.focus();

    const text = content.value || content.textContent || "";
    const selectionStart = content.selectionStart;

    // Split text into lines up to our current cursor point to analyze position
    const lines = text.split("\n");
    let currentPos = 0;
    let targetLineIdx = -1;
    let colIdx = 0;

    // Track which line and column the cursor is currently on
    for (let i = 0; i < lines.length; i++) {
      const lineLength = lines[i].length + 1; // +1 accounts for the '\n' character
      if (
        selectionStart >= currentPos &&
        selectionStart <= currentPos + lineLength
      ) {
        targetLineIdx = i;
        colIdx = selectionStart - currentPos;
        break;
      }
      currentPos += lineLength;
    }

    // Calculate the destination line index
    const destinationLineIdx = targetLineIdx + direction;

    // If destination is out of bounds, abort gracefully
    if (destinationLineIdx < 0 || destinationLineIdx >= lines.length) {
      console.log(
        `[punctual-gesture-control] Out of bounds. Line: ${destinationLineIdx}`,
      );
      return;
    }

    // Calculate the precise string index for the target destination line
    let newCursorPos = 0;
    for (let i = 0; i < destinationLineIdx; i++) {
      newCursorPos += lines[i].length + 1;
    }

    // Maintain column position, capping it if the target line is shorter
    const targetLineLength = lines[destinationLineIdx].length;
    newCursorPos += Math.min(colIdx, targetLineLength);

    // Explicitly set selection bounds to shift the blinking cursor directly
    if (typeof content.setSelectionRange === "function") {
      content.setSelectionRange(newCursorPos, newCursorPos);
      state.currentIndex += direction;
      console.log(
        `[punctual-gesture-control] navigating: manually set cursor pos to ${newCursorPos}`,
      );
    } else {
      // Fallback fallback if Punctual is wrapping lines in div elements instead of a textarea
      console.warn(
        `[punctual-gesture-control] setSelectionRange not available on element.`,
      );
    }
  }

  // ---------- RANDOM LINE TARGETING & RE-EVALUATION ----------
  function fireReplace(value) {
    var now = performance.now();
    if (now - state.lastFireTime < CONFIG.triggerCooldownMs) return;
    state.lastFireTime = now;

    var content = getContentEl();
    if (!content) return;
    content.focus();

    var text = content.value || content.textContent || "";
    var selectionStart = content.selectionStart;

    // 1. Break down text into lines and find out which line the cursor is sitting on
    var lines = text.split("\n");
    var currentPos = 0;
    var currentLineIdx = -1;

    for (var i = 0; i < lines.length; i++) {
      var lineLength = lines[i].length + 1; // +1 accounts for '\n'
      if (
        selectionStart >= currentPos &&
        selectionStart <= currentPos + lineLength
      ) {
        currentLineIdx = i;
        break;
      }
      currentPos += lineLength;
    }

    if (currentLineIdx === -1) {
      console.log(
        "[punctual-gesture-control] Could not resolve current cursor line.",
      );
      return;
    }

    var targetLineText = lines[currentLineIdx];
    console.log(
      "[punctual-gesture-control] Actively targeting line [" +
        currentLineIdx +
        ']: "' +
        targetLineText +
        '"',
    );

    // 2. Locate all valid numeric tokens on this specific line
    var numberRegex = /-?\d+(\.\d+)?/g;
    var tokens = [];
    var match;

    while ((match = numberRegex.exec(targetLineText)) !== null) {
      tokens.push({
        text: match[0],
        start: match.index,
        end: match.index + match[0].length,
      });
    }

    // 3. If the line has numbers, choose one completely at random and swap it
    if (tokens.length > 0) {
      var randomIndex = Math.floor(Math.random() * tokens.length);
      var chosenToken = tokens[randomIndex];
      console.log(
        "[punctual-gesture-control] Found " +
          tokens.length +
          " numbers. Swapping target index " +
          randomIndex +
          ' ("' +
          chosenToken.text +
          '")',
      );

      var formattedValue = value.toFixed(CONFIG.decimals);

      // Reconstruct the line string with the value injected
      var newLineText =
        targetLineText.slice(0, chosenToken.start) +
        formattedValue +
        targetLineText.slice(chosenToken.end);

      // Update our master lines array
      lines[currentLineIdx] = newLineText;

      // Reassemble the full editor value
      var updatedFullText = lines.join("\n");

      // Push the data back into the text field directly
      if (typeof content.value !== "undefined") {
        content.value = updatedFullText;
      } else {
        content.textContent = updatedFullText;
      }

      // Restore a basic cursor position close to where you edited
      var lineOffset = 0;
      for (var j = 0; j < currentLineIdx; j++) {
        lineOffset += lines[j].length + 1;
      }
      var safetyCursorPos =
        lineOffset + chosenToken.start + formattedValue.length;
      if (typeof content.setSelectionRange === "function") {
        content.setSelectionRange(safetyCursorPos, safetyCursorPos);
      }
    } else {
      // Chaotic fallback: if there are absolutely no numbers on this line to override,
      // fall back to standard text insertion right at the cursor position
      console.log(
        "[punctual-gesture-control] No numbers found on this line. Falling back to cursor insertion.",
      );
      document.execCommand("insertText", false, value.toFixed(CONFIG.decimals));
    }

    // 4. Force Punctual to compile the fresh text layout
    content.dispatchEvent(
      new KeyboardEvent("keydown", {
        key: "Enter",
        code: "Enter",
        shiftKey: true,
        bubbles: true,
      }),
    );
    state.lastEvalTime = Date.now();
  }

  // ---------- MOVEMENT SOURCE ----------
  // Wire your MediaPipe landmark callback into this. It should call
  // updateMovementValue(v) continuously with v normalized 0-1.
  // Placeholder below uses mouse Y over the page so you can test the
  // whole pipeline before a camera is plugged in.
  function updateMovementValue(v) {
    state.lastMovementValue = v;
  }

  window.addEventListener("mousemove", (e) => {
    updateMovementValue(1 - e.clientY / window.innerHeight);
  });

  // Expose for your MediaPipe integration to call directly, e.g.:
  //   window.__punctualControl.updateMovementValue(landmarkY)
  //   window.__punctualControl.fireOnGestureEdge('pinch')
  function fireOnGestureEdge(gestureName) {
    if (gestureName === state.lastGesture) return;
    state.lastGesture = gestureName;
    if (state.lastMovementValue !== null) fireReplace(state.lastMovementValue);
  }

  // ---------- SPEECH: navigation only (up/down), optional fire words ----------
  function startSpeech() {
    const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!SR) {
      state.speechActive = false;
      return;
    }
    const recognition = new SR();
    recognition.continuous = true;
    recognition.interimResults = false;
    recognition.lang = "en-US";

    recognition.onstart = () => {
      state.speechActive = true;
    };
    recognition.onerror = () => {
      state.speechActive = false;
    };
    recognition.onend = () => {
      state.speechActive = false;
      setTimeout(startSpeech, CONFIG.speechRestartDelayMs); // auto-recover, mic drops happen mid-set
    };

    recognition.onresult = (e) => {
      var result = e.results[e.results.length - 1];
      if (!result.isFinal) return;

      var transcript = result[0].transcript.trim().toLowerCase();
      console.log(
        '[punctual-gesture-control] Final sequence received: "' +
          transcript +
          '"',
      );

      var sequence = transcript.split(/\s+/);

      // Clean old-school index-based recursive loop to handle the delay safely
      var stepIndex = 0;
      function processNextWord() {
        if (stepIndex >= sequence.length) {
          console.log(
            "[punctual-gesture-control] Sequence queue completely finished.",
          );
          return;
        }

        var word = sequence[stepIndex];
        state.lastWord = word;
        console.log("[punctual-gesture-control] Processing: " + word);

        if (CONFIG.upWords.indexOf(word) !== -1) {
          moveToNumber(-1);
        } else if (CONFIG.downWords.indexOf(word) !== -1) {
          moveToNumber(1);
        } else if (CONFIG.fireWords.indexOf(word) !== -1) {
          if (state.lastMovementValue !== null) {
            fireReplace(state.lastMovementValue);
          }
        }

        stepIndex++;
        // Trigger the next step after 150ms without using async/await
        setTimeout(processNextWord, 150);
      }

      // Start the chain
      processNextWord();
    };

    try {
      recognition.start();
    } catch (err) {
      /* already started, ignore */
    }
  }
  startSpeech();

  // ---------- MANUAL FALLBACK (always active, overrides nothing) ----------
  window.addEventListener("keydown", (e) => {
    if (e.key === "ArrowUp") {
      moveToNumber(-1);
      e.preventDefault();
    }
    if (e.key === "ArrowDown") {
      moveToNumber(1);
      e.preventDefault();
    }
    if (e.key === " " && state.lastMovementValue !== null) {
      fireReplace(state.lastMovementValue);
      e.preventDefault();
    }
  });

  // ---------- PUBLIC HOOKS for your MediaPipe script ----------
  window.__punctualControl = {
    updateMovementValue,
    fireOnGestureEdge,
    state,
  };

  console.log(
    "[punctual-gesture-control] loaded. window.__punctualControl exposed.",
  );
})();

// ---------- CHAOTIC PINK PUNK INTERFACE OVERRIDE ----------
(function injectWeirdPunkStyles() {
  var styleNode = document.createElement("style");
  styleNode.type = "text/css";
  styleNode.innerHTML = `
      /* Global Chaotic Vibe Overrides */
      body, html {
        font-family: "Courier New", Courier, monospace !important;
      }

      /* Heavy Border Style for the HUD Container */
      div[style*="position: fixed"] {
        background: pink !important;
        color: #ff007f !important;
        border: 3px dashed #ff007f !important;
        box-shadow: 5px 5px 0px #00ffff, -3px -3px 0px #ff007f !important;
        border-radius: 0px !important; /* Ditch smooth curves for hard edges */
        text-shadow: 2px 2px 0px #000;
        font-weight: bold;
      }

      /* Target Punctual Canvas Textarea */
      textarea, .code-panel textarea, #code {
        color: #ffb3d9 !important;
        font-size: 18px !important;
        line-height: 1.5 !important;
        font-weight: bold !important;
        border: 4px solid #ff007f !important;
        padding: 15px !important;
        box-shadow: inset 0 0 20px rgba(255,0,128,0.4), 8px 8px 0px #00ffff !important;
        outline: none !important;
        letter-spacing: 1px;
        cursor: wait;
        caret: block auto #00ffff;
        caret-color: #00ffff;
      }

      /* HIGH VISIBILITY SELECTION: Grabs immediate focus when you jump via voice */
      textarea::selection {
        background: #00ffff !important;
        color: #000000 !important;
        text-shadow: none !important;
      }

      /* Webkit focus glow fallback */
      textarea:focus {
        border-color: #00ffff !important;
        box-shadow: inset 0 0 20px rgba(0,255,255,0.2), -8px 8px 0px #ff007f !important;
      }
    `;
  document.head.appendChild(styleNode);
  console.log("[punctual-gesture-control] Chaotic punk UI injected.");
})();
