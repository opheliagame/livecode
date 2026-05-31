import fs from "fs";
import path from "path";
import * as THREE from "three";
import createGL from "gl";
import { createCanvas } from "canvas";

const WIDTH = 512;
const HEIGHT = 512;

const shaderDir = "public/shaders";
const outputDir = "public/screenshots";

function walk(dir, list = []) {
  for (const file of fs.readdirSync(dir)) {
    const full = path.join(dir, file);
    const stat = fs.statSync(full);
    if (stat.isDirectory()) walk(full, list);
    else if (file.endsWith(".frag")) list.push(full);
  }
  return list;
}

function renderShader(filePath) {
  const frag = fs.readFileSync(filePath, "utf8");

  const gl = createGL(WIDTH, HEIGHT, { preserveDrawingBuffer: true });

  // Create headless WebGL context
  const context = createGL(WIDTH, HEIGHT, {
    preserveDrawingBuffer: true,
  });

  // Create a fake canvas
  const canvas = createCanvas(WIDTH, HEIGHT);

  // Attach context to canvas
  canvas.getContext = () => context;

  const renderer = new THREE.WebGLRenderer({
    canvas: canvas,
    context: context,
  });
  renderer.setSize(WIDTH, HEIGHT);

  const scene = new THREE.Scene();
  const camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);

  const uniforms = {
    u_time: { value: 4.0 },
    u_resolution: { value: new THREE.Vector2(WIDTH, HEIGHT) },
  };

  const material = new THREE.ShaderMaterial({
    vertexShader: `
      void main() {
        gl_Position = vec4(position, 1.0);
      }
    `,
    fragmentShader: frag,
    uniforms,
  });

  const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), material);

  scene.add(quad);

  renderer.render(scene, camera);

  const pixels = new Uint8Array(WIDTH * HEIGHT * 4);
  gl.readPixels(0, 0, WIDTH, HEIGHT, gl.RGBA, gl.UNSIGNED_BYTE, pixels);

  const imageData = ctx.createImageData(WIDTH, HEIGHT);

  // Flip Y (WebGL origin bottom-left)
  for (let y = 0; y < HEIGHT; y++) {
    for (let x = 0; x < WIDTH; x++) {
      const srcIndex = ((HEIGHT - y - 1) * WIDTH + x) * 4;
      const dstIndex = (y * WIDTH + x) * 4;
      imageData.data.set(pixels.slice(srcIndex, srcIndex + 4), dstIndex);
    }
  }

  ctx.putImageData(imageData, 0, 0);

  return canvas.toBuffer("image/png");
}

const shaders = walk(shaderDir);

for (const file of shaders) {
  const rel = file.replace("public/shaders/", "");
  const out = path.join(outputDir, rel.replace(".frag", ".png"));

  fs.mkdirSync(path.dirname(out), { recursive: true });

  console.log("Rendering", rel);

  try {
    const buffer = renderShader(file);
    fs.writeFileSync(out, buffer);
  } catch (err) {
    console.error("FAILED:", rel);
    console.error(err.message);
  }
}

console.log("Done.");
