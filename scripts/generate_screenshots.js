import fs from "node:fs";
import path from "node:path";
import { parseArgs } from "node:util";
import puppeteer from "puppeteer";

const shaderRoot = path.resolve("public/shaders");
const lygiaRoot = path.resolve("lygia");
const { values } = parseArgs({
  options: {
    "output-dir": { type: "string", default: "public/screenshots" },
    shader: { type: "string" },
  },
});
const outputRoot = path.resolve(values["output-dir"]);

function walk(dir) {
  return fs.readdirSync(dir, { withFileTypes: true })
    .sort((a, b) => a.name.localeCompare(b.name))
    .flatMap((entry) => {
      const file = path.join(dir, entry.name);
      if (entry.isDirectory()) return walk(file);
      return entry.isFile() && entry.name.endsWith(".frag") ? [file] : [];
    });
}

function resolveIncludes(file, stack = []) {
  if (stack.includes(file)) {
    throw new Error(`Circular include: ${[...stack, file].join(" -> ")}`);
  }
  const source = fs.readFileSync(file, "utf8");
  return source.replace(
    /^[ \t]*#include[ \t]+["<]([^">]+)[">][ \t]*;?[ \t]*(?:\/\/[^\n]*)?$/gm,
    (_, include) => {
      const lygiaMatch = include.match(/(?:^|\/)lygia\/(.+)$/);
      let resolved = lygiaMatch
        ? path.resolve(lygiaRoot, lygiaMatch[1])
        : path.resolve(path.dirname(file), include);
      if (!path.extname(resolved)) resolved += ".glsl";
      if (!fs.existsSync(resolved)) {
        throw new Error(`Include not found: ${include} (from ${file})`);
      }
      return resolveIncludes(resolved, [...stack, file]);
    },
  );
}

let shaders = walk(shaderRoot);
const outputPaths = new Map();
for (const file of shaders) {
  const relative = path.relative(shaderRoot, file).slice(0, -".frag".length);
  for (const suffix of [".png", ".portrait.png"]) {
    const output = `${relative}${suffix}`;
    if (outputPaths.has(output)) {
      throw new Error(`Screenshot path collision: ${outputPaths.get(output)} and ${file}`);
    }
    outputPaths.set(output, file);
  }
}
if (values.shader) {
  shaders = shaders.filter((file) => path.relative(shaderRoot, file) === values.shader);
  if (shaders.length === 0) {
    throw new Error(`Shader not found under public/shaders: ${values.shader}`);
  }
}

const browser = await puppeteer.launch({ headless: true });
let failed = 0;
try {
  const page = await browser.newPage();
  for (const file of shaders) {
    const relative = path.relative(shaderRoot, file);
    try {
      const source = resolveIncludes(file);
      const images = await page.evaluate((fragment) => {
        const versions = [...fragment.matchAll(/^\s*#version\s+([^\n]+)/gm)];
        if (versions.length > 1) throw new Error("Multiple GLSL version directives");
        const version = versions[0]?.[1].trim();
        if (version && !/^120(?:\s+core)?$/.test(version) && version !== "300 es") {
          throw new Error(`Unsupported GLSL version: ${version}`);
        }
        const webgl2 = version === "300 es";
        const prefix = webgl2 ? "#version 300 es\n" : "";
        fragment = fragment.replace(/^\s*#version[^\n]*$/gm, "");
        const vertex = webgl2
          ? `${prefix}in vec2 a_position; out vec2 uv; out vec2 vUv;
             void main() { uv = vUv = a_position * 0.5 + 0.5; gl_Position = vec4(a_position, 0.0, 1.0); }`
          : `attribute vec2 a_position; varying vec2 uv; varying vec2 vUv;
             void main() { uv = vUv = a_position * 0.5 + 0.5; gl_Position = vec4(a_position, 0.0, 1.0); }`;
        const canvas = document.createElement("canvas");
        const gl = canvas.getContext(webgl2 ? "webgl2" : "webgl", {
          preserveDrawingBuffer: true,
        });
        if (!gl) throw new Error(`${webgl2 ? "WebGL 2" : "WebGL"} is unavailable`);
        const derivatives = !webgl2 && gl.getExtension("OES_standard_derivatives");
        fragment = `${prefix}${derivatives ? "#extension GL_OES_standard_derivatives : enable\n" : ""}precision highp float;\n${fragment}`;
        function compile(type, source) {
          const shader = gl.createShader(type);
          gl.shaderSource(shader, source);
          gl.compileShader(shader);
          if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
            throw new Error(gl.getShaderInfoLog(shader).replace(/\0/g, ""));
          }
          return shader;
        }
        const program = gl.createProgram();
        gl.attachShader(program, compile(gl.VERTEX_SHADER, vertex));
        gl.attachShader(program, compile(gl.FRAGMENT_SHADER, fragment));
        gl.linkProgram(program);
        if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
          throw new Error(gl.getProgramInfoLog(program).replace(/\0/g, ""));
        }
        gl.useProgram(program);
        const buffer = gl.createBuffer();
        gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
        gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
        const position = gl.getAttribLocation(program, "a_position");
        gl.enableVertexAttribArray(position);
        gl.vertexAttribPointer(position, 2, gl.FLOAT, false, 0, 0);

        const uniforms = [];
        for (let i = 0; i < gl.getProgramParameter(program, gl.ACTIVE_UNIFORMS); i++) {
          const info = gl.getActiveUniform(program, i);
          if (!["u_time", "u_resolution", "u_mouse"].includes(info.name)) {
            throw new Error(`Unsupported active uniform: ${info.name}`);
          }
          uniforms.push(info);
        }

        return [[512, 288], [288, 512]].map(([width, height]) => {
          canvas.width = width;
          canvas.height = height;
          gl.viewport(0, 0, width, height);
          for (const info of uniforms) {
            const location = gl.getUniformLocation(program, info.name);
            if (info.name === "u_time" && info.type === gl.FLOAT) {
              gl.uniform1f(location, 4);
            } else if (info.name === "u_resolution" && info.type === gl.FLOAT_VEC2) {
              gl.uniform2f(location, width, height);
            } else if (info.name === "u_mouse" && info.type === gl.FLOAT_VEC2) {
              gl.uniform2f(location, 0, 0);
            } else if (info.name === "u_mouse" && info.type === gl.FLOAT_VEC4) {
              gl.uniform4f(location, 0, 0, 0, 0);
            } else {
              throw new Error(`Unsupported type for uniform: ${info.name}`);
            }
          }
          gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
          gl.finish();
          const error = gl.getError();
          if (error !== gl.NO_ERROR) throw new Error(`WebGL error: ${error}`);
          return canvas.toDataURL("image/png").split(",")[1];
        });
      }, source);

      const base = path.join(outputRoot, relative.slice(0, -".frag".length));
      fs.mkdirSync(path.dirname(base), { recursive: true });
      fs.writeFileSync(`${base}.png`, Buffer.from(images[0], "base64"));
      fs.writeFileSync(`${base}.portrait.png`, Buffer.from(images[1], "base64"));
      console.log(`Rendered: ${relative}`);
    } catch (error) {
      failed++;
      console.error(`FAILED: ${relative}\n${error.message}`);
    }
  }
} finally {
  await browser.close();
}

console.log(`Rendered ${shaders.length - failed}/${shaders.length} shaders; ${failed} failed.`);
if (failed) process.exitCode = 1;
