import { isAllowedPluginUrl } from "./riyaz-plugin-policy.js";

const params = new URLSearchParams(location.search);
const format = params.get("format");
const file = params.get("file");
const stage = document.getElementById("stage");

function isLocalHost(hostname) {
  const host = hostname.toLowerCase().replace(/^\[|\]$/g, "");
  if (
    host === "localhost" ||
    host.endsWith(".localhost") ||
    host.endsWith(".local") ||
    host === "::1" ||
    host.startsWith("fc") ||
    host.startsWith("fd") ||
    host.startsWith("fe80:")
  ) {
    return true;
  }

  const octets = host.split(".").map(Number);
  if (octets.length !== 4 || octets.some((part) => !Number.isInteger(part) || part > 255)) {
    return false;
  }

  return (
    octets[0] === 0 ||
    octets[0] === 10 ||
    octets[0] === 127 ||
    (octets[0] === 169 && octets[1] === 254) ||
    (octets[0] === 172 && octets[1] >= 16 && octets[1] <= 31) ||
    (octets[0] === 192 && octets[1] === 168)
  );
}

function makeInputCanvas(width, height) {
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const context = canvas.getContext("2d");
  const gradient = context.createLinearGradient(0, 0, width, height);
  gradient.addColorStop(0, "#e5aa66");
  gradient.addColorStop(0.5, "#527d77");
  gradient.addColorStop(1, "#272a3d");
  context.fillStyle = gradient;
  context.fillRect(0, 0, width, height);

  for (let index = 0; index < 12; index++) {
    context.beginPath();
    context.arc(
      ((index * 97) % width) + 32,
      ((index * 61) % height) + 24,
      14 + (index % 4) * 8,
      0,
      Math.PI * 2,
    );
    context.fillStyle = `rgba(255, 255, 255, ${0.08 + (index % 3) * 0.04})`;
    context.fill();
  }

  return canvas;
}

function renderCodePreview(source) {
  stage.hidden = true;
  const preview = document.getElementById("code-preview");
  preview.hidden = false;
  preview.textContent = source;
}

function installSyntheticDeviceInputs() {
  Object.defineProperty(navigator, "requestMIDIAccess", {
    configurable: true,
    value: async () => ({
      inputs: new Map(),
      outputs: new Map(),
      addEventListener() {},
    }),
  });

  const mediaDevices = navigator.mediaDevices;
  if (!mediaDevices) return;

  const videoTrack = makeInputCanvas(512, 288).captureStream(1).getVideoTracks()[0];
  let audioTrack;

  function makeStream(constraints = {}) {
    const tracks = [];
    if (constraints.video) tracks.push(videoTrack);
    if (constraints.audio) {
      if (!audioTrack) {
        const context = new AudioContext();
        const oscillator = context.createOscillator();
        const gain = context.createGain();
        const destination = context.createMediaStreamDestination();
        gain.gain.value = 0;
        oscillator.connect(gain);
        gain.connect(destination);
        oscillator.start();
        audioTrack = destination.stream.getAudioTracks()[0];
      }
      tracks.push(audioTrack);
    }
    return new MediaStream(tracks);
  }

  Object.defineProperty(mediaDevices, "getUserMedia", {
    configurable: true,
    value: async (constraints) => makeStream(constraints),
  });
  Object.defineProperty(mediaDevices, "getDisplayMedia", {
    configurable: true,
    value: async () => makeStream({ video: true }),
  });
}

async function renderHydra(source) {
  const { default: Hydra } = await import("hydra-synth");
  const canvas = document.createElement("canvas");
  canvas.width = innerWidth;
  canvas.height = innerHeight;
  stage.appendChild(canvas);

  const hydra = new Hydra({
    canvas,
    width: canvas.width,
    height: canvas.height,
    autoLoop: true,
    detectAudio: false,
    enableStreamCapture: false,
    makeGlobal: true,
    numSources: 16,
  });
  const fallback = makeInputCanvas(512, 288);
  const sources = Array.from({ length: 16 }, (_, index) => hydra.synth[`s${index}`]);

  sources.forEach((source) => {
    if (!source) return;
    source.initCam = () => source.init({ src: fallback });
    source.initScreen = () => source.init({ src: fallback });
    source.initStream = () => source.init({ src: fallback });

    const initVideo = source.initVideo.bind(source);
    source.initVideo = (url, options) => {
      if (isLocalHost(new URL(url, location.href).hostname)) {
        source.init({ src: fallback });
      } else {
        initVideo(url, options);
      }
    };
  });

  window.hydra = hydra;
  const loadedScripts = new Map();
  window.loadScript = (url) => {
    if (!isAllowedPluginUrl(url)) {
      return Promise.reject(new Error(`Blocked plugin URL: ${url}`));
    }
    if (!loadedScripts.has(url)) {
      const loading = new Promise((resolve, reject) => {
        const script = document.createElement("script");
        script.src = url;
        script.onload = resolve;
        script.onerror = () => reject(new Error(`Could not load plugin: ${url}`));
        document.head.appendChild(script);
      });
      loadedScripts.set(url, loading);
    }
    return loadedScripts.get(url);
  };
  window.a = { fft: new Array(32).fill(0) };
  window.WebSocket = class {
    static CONNECTING = 0;
    static OPEN = 1;
    static CLOSING = 2;
    static CLOSED = 3;

    constructor(url) {
      this.url = url;
      this.readyState = 3;
    }

    close() {}
    send() {}
  };
  const AsyncFunction = Object.getPrototypeOf(async function () {}).constructor;
  await new AsyncFunction(source)();
}

async function renderPunctual(source) {
  const { Punctual } = await import("punctual/punctual.js");
  const renderer = new Punctual();
  renderer.setFillModeScreen();
  await renderer.define({
    zone: 0,
    text: source,
    time: Date.now() / 1000,
  });
  renderer.startAnimation();
}

async function main() {
  if (!file || !file.startsWith("riyaz/") || file.includes("..")) {
    throw new Error("Invalid Riyaz source path");
  }

  const response = await fetch(`/${file}`);
  if (!response.ok) {
    throw new Error(`Could not load ${file}: ${response.status}`);
  }
  const source = await response.text();
  window.__source = source;
  installSyntheticDeviceInputs();

  if (format === "hydra") {
    await renderHydra(source);
  } else if (format === "punctual") {
    await renderPunctual(source);
  } else {
    renderCodePreview(source);
  }

  await new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)));
  window.__renderReady = true;
}

main().catch((error) => {
  window.__renderError = error.message || String(error);
  const status = document.getElementById("render-error");
  status.textContent = window.__renderError;
  status.style.display = "block";
});
