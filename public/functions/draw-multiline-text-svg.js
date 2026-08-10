const op = window.op || {};
op.currentUrl = null;
op.setText = (lines) => {
  // lines = array of strings, one per line
  const lineCount = lines.length;
  const lineH = 1080 / lineCount;
  const fontSize = lineH * 0.85; // headroom
  const tspans = lines
    .map(
      (line, i) => `
    <tspan 
      x="0" 
      dy="${i === 0 ? fontSize : lineH}"
      textLength="1920" 
      lengthAdjust="spacingAndGlyphs">
      ${line}
    </tspan>
  `,
    )
    .join("");
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="1920" height="1080">
    <rect width="100%" height="100%" fill="black"/>
    <text
      font-size="${fontSize}"
      fill="white"
      font-family="monospace">
      ${tspans}
    </text>
  </svg>`;
  const blob = new Blob([svg], { type: "image/svg+xml" });
  const url = URL.createObjectURL(blob);
  if (op.currentUrl) URL.revokeObjectURL(op.currentUrl);
  op.currentUrl = url;
  s0.initImage(url);
};
