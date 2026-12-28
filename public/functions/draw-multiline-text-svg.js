const op = window.op || {};

op.svgTextUrl = (lines, font = "monospace") => {
  const lineCount = lines.length;
  const lineH = 1080 / lineCount;
  const fontSize = lineH * 0.85;

  const tspans = lines
    .map(
      (line, i) => `
    <tspan x="0" dy="${i === 0 ? fontSize : lineH}"
      textLength="1920" lengthAdjust="spacingAndGlyphs">${line}</tspan>
  `,
    )
    .join("");

  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="1920" height="1080">
    <rect width="100%" height="100%" fill="black"/>
    <text font-size="${fontSize}" fill="white" font-family="${font}">${tspans}</text>
  </svg>`;

  const blob = new Blob([svg], { type: "image/svg+xml" });
  if (op.svgTextUrl._url) URL.revokeObjectURL(op.svgTextUrl._url);
  op.svgTextUrl._url = URL.createObjectURL(blob);
  return op.svgTextUrl._url;
};
