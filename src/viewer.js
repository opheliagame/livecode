// import * as THREE from "three";
import * as THREE from "https://unpkg.com/three@0.160.0/build/three.module.js";
import resolveLygiaAsync from "https://lygia.xyz/resolve.esm.js";
import resolveLygia from "https://lygia.xyz/resolve.esm.js";

const params = new URLSearchParams(window.location.search);
const shaderName = params.get("shader");

if (!shaderName) {
  document.body.innerHTML = "No shader specified.";
  throw new Error("Missing shader param");
}

const container = document.getElementById("app");

const scene = new THREE.Scene();
const camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);

const renderer = new THREE.WebGLRenderer({ antialias: true });
renderer.setSize(window.innerWidth, window.innerHeight);
container.appendChild(renderer.domElement);

const uniforms = {
  u_time: { value: 0 },
  u_resolution: { value: new THREE.Vector2() },
  u_mouse: { value: new THREE.Vector2() },
  u_audio: { value: 0 },
};

const vertexShaderFile = `
void main() {
  gl_Position = vec4(position, 1.0);
}
`;

let base = "./";
if (typeof import.meta !== "undefined" && import.meta.env) {
  base = import.meta.env.BASE_URL || "./";
}

const fragmentShaderFile = await fetch(
  `${base}public/shaders/${shaderName}`,
).then((r) => r.text());
const glslVersion = /^\s*#version\s+300\s+es\b/m.test(fragmentShaderFile)
  ? THREE.GLSL3
  : null;

let vertexShader = resolveLygiaAsync(vertexShaderFile);
let fragmentShader = resolveLygiaAsync(fragmentShaderFile);

const material = new THREE.ShaderMaterial({
  vertexShader,
  // resolve resuts in version directive in the middle of file, remove for now
  fragmentShader: fragmentShader.replace(/#version .+/g, "").trim(),
  glslVersion,
  uniforms,
});

const geometry = new THREE.PlaneGeometry(2, 2);
const mesh = new THREE.Mesh(geometry, material);
scene.add(mesh);

function resize() {
  renderer.setSize(window.innerWidth, window.innerHeight);
  uniforms.u_resolution.value.set(
    renderer.domElement.width,
    renderer.domElement.height,
  );
}
window.addEventListener("resize", resize);
resize();

window.addEventListener("mousemove", (e) => {
  uniforms.u_mouse.value.set(e.clientX, window.innerHeight - e.clientY);
});

let firstFrame = true;
function animate(t) {
  uniforms.u_time.value = t * 0.001;
  renderer.render(scene, camera);
  requestAnimationFrame(animate);

  if (firstFrame) {
    window.__shaderReady = true;
    firstFrame = false;
  }
}
requestAnimationFrame(animate);

// 🎧 Audio input
navigator.mediaDevices
  .getUserMedia({ audio: true })
  .then((stream) => {
    const audioCtx = new AudioContext();
    const source = audioCtx.createMediaStreamSource(stream);
    const analyser = audioCtx.createAnalyser();
    source.connect(analyser);

    const data = new Uint8Array(analyser.frequencyBinCount);

    function updateAudio() {
      analyser.getByteFrequencyData(data);
      let sum = 0;
      for (let i = 0; i < data.length; i++) sum += data[i];
      uniforms.u_audio.value = sum / data.length / 255;
      requestAnimationFrame(updateAudio);
    }

    updateAudio();
  })
  .catch(() => {
    console.log("Audio not enabled");
  });
