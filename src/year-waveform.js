const imageSamples = new Map();

export function yearScrubLayout(count, width, height) {
  const columns = Math.max(1, Math.ceil(Math.sqrt(count * width / height)));
  return { columns, rows: Math.ceil(count / columns) };
}

function sampleImage(path) {
  if (!imageSamples.has(path)) {
    imageSamples.set(path, (async () => {
      const image = new Image();
      image.src = `${import.meta.env.BASE_URL}${path}`;
      await image.decode();
      const canvas = document.createElement("canvas");
      canvas.width = canvas.height = 8;
      const context = canvas.getContext("2d", { willReadFrequently: true });
      if (!context) throw new Error("Image waveform sampling requires a 2D canvas.");
      context.drawImage(image, 0, 0, 8, 8);
      const pixels = context.getImageData(0, 0, 8, 8).data;
      return Array.from({ length: 8 }, (_, column) => {
        const color = [0, 0, 0];
        let minimum = 255;
        let maximum = 0;
        for (let row = 0; row < 8; row += 1) {
          const offset = (row * 8 + column) * 4;
          for (let channel = 0; channel < 3; channel += 1) {
            color[channel] += pixels[offset + channel] / 8;
          }
          const brightness = (pixels[offset] + pixels[offset + 1] + pixels[offset + 2]) / 3;
          minimum = Math.min(minimum, brightness);
          maximum = Math.max(maximum, brightness);
        }
        const brightness = color.reduce((sum, channel) => sum + channel, 0) / 3;
        return {
          color: `rgb(${color.map(Math.round).join(",")})`,
          strength: 0.2 + 0.8 * (brightness + maximum - minimum) / 510,
        };
      });
    })());
  }
  return imageSamples.get(path);
}

export function createYearWaveform(shaders) {
  const canvas = document.createElement("canvas");
  canvas.className = "folder-2-waveform";
  canvas.setAttribute("aria-hidden", "true");
  const context = canvas.getContext("2d");
  if (!context) throw new Error("Year waveforms require a 2D canvas.");
  const samples = new Array(shaders.length);
  let pendingFrame = null;

  function redraw() {
    if (!canvas.isConnected) return;
    const bounds = canvas.getBoundingClientRect();
    canvas.width = Math.max(1, Math.round(bounds.width));
    canvas.height = Math.max(1, Math.round(bounds.height));
    const { columns, rows } = yearScrubLayout(shaders.length, bounds.width, bounds.height);
    const cellWidth = canvas.width / columns;
    const cellHeight = canvas.height / rows;
    context.imageSmoothingEnabled = false;
    samples.forEach((bars, index) => {
      bars.forEach((bar, column) => {
        const x = Math.floor(((index % columns) + column / bars.length) * cellWidth);
        const height = Math.max(1, Math.round(bar.strength * cellHeight));
        const y = Math.floor(Math.floor(index / columns) * cellHeight + (cellHeight - height) / 2);
        context.fillStyle = bar.color;
        context.fillRect(x, y, Math.max(1, Math.ceil(cellWidth / bars.length) - 1), height);
      });
    });
  }

  async function load() {
    for (let index = 0; index < shaders.length; index += 1) {
      if (!canvas.isConnected) return;
      try {
        samples[index] = await sampleImage(shaders[index].image);
      } catch (error) {
        console.warn("Unable to sample a year waveform image:", shaders[index].image, error);
      }
      if (pendingFrame === null && canvas.isConnected) {
        pendingFrame = requestAnimationFrame(() => {
          pendingFrame = null;
          redraw();
        });
      }
    }
  }

  return { canvas, redraw, load };
}
