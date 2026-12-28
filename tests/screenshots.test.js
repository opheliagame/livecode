import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import test from "node:test";
import puppeteer from "puppeteer";

test("generates both dimensions and preserves existing files on shader failure", () => {
  const output = fs.mkdtempSync(path.join(os.tmpdir(), "shader-screenshots-"));
  try {
    const render = (shader) => spawnSync(
      process.execPath,
      ["scripts/generate_screenshots.js", "--output-dir", output, "--shader", shader],
      { encoding: "utf8", timeout: 60000 },
    );
    const success = render("water-caustics.frag");
    assert.equal(success.status, 0, success.stderr);
    for (const [file, width, height] of [
      ["water-caustics.png", 512, 288],
      ["water-caustics.portrait.png", 288, 512],
    ]) {
      const png = fs.readFileSync(path.join(output, file));
      assert.equal(png.subarray(0, 8).toString("hex"), "89504e470d0a1a0a");
      assert.equal(png.readUInt32BE(16), width);
      assert.equal(png.readUInt32BE(20), height);
    }

    const existing = path.join(output, "soft", "mesh", "gptTesselation.png");
    fs.mkdirSync(path.dirname(existing), { recursive: true });
    fs.writeFileSync(existing, "existing image");
    const failure = render("soft/mesh/gptTesselation.frag");
    assert.equal(failure.status, 1);
    assert.match(failure.stderr, /Multiple GLSL version directives/);
    assert.equal(fs.readFileSync(existing, "utf8"), "existing image");
    assert.equal(fs.existsSync(path.join(output, "soft", "mesh", "gptTesselation.portrait.png")), false);
  } finally {
    fs.rmSync(output, { recursive: true, force: true });
  }
});

test("renders corrected shader syntax", {
  skip: !fs.existsSync("lygia") && "Requires the local Lygia shader library",
}, () => {
  const output = fs.mkdtempSync(path.join(os.tmpdir(), "shader-syntax-"));
  try {
    for (const shader of [
      "arches/06.frag",
      "arches/07.frag",
      "arches/08.frag",
      "arches/09.frag",
      "color/exp10.frag",
      "color/exp13.frag",
      "recreate/tile1.frag",
      "recreate/tile6.frag",
      "shapes/exp2.frag",
      "shapes/exp4.frag",
      "soft/grad2.frag",
      "soft/grad3.frag",
      "shapes/psd3.frag",
      "soft/mesh gradient/test.frag",
    ]) {
      const result = spawnSync(
        process.execPath,
        ["scripts/generate_screenshots.js", "--output-dir", output, "--shader", shader],
        { encoding: "utf8", timeout: 60000 },
      );
      assert.equal(result.status, 0, `${shader}: ${result.stderr}`);
    }
  } finally {
    fs.rmSync(output, { recursive: true, force: true });
  }
});

test("mesh shader pair renders with a matching vertex color", async () => {
  const fragment = fs.readFileSync("public/shaders/soft/mesh/cube.frag", "utf8")
    .replace(/^#version 120\s*/m, "");
  const vertex = fs.readFileSync("public/shaders/soft/mesh/cube.vert", "utf8")
    .replace(/^#version 120\s*/m, "");
  const browser = await puppeteer.launch({ headless: true });
  try {
    const page = await browser.newPage();
    const pixel = await page.evaluate(({ fragment, vertex }) => {
      const gl = document.createElement("canvas").getContext("webgl");
      if (!gl) throw new Error("WebGL is unavailable");
      const compile = (type, text) => {
        const shader = gl.createShader(type);
        gl.shaderSource(shader, text);
        gl.compileShader(shader);
        if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
          throw new Error(gl.getShaderInfoLog(shader));
        }
        return shader;
      };
      const program = gl.createProgram();
      gl.attachShader(program, compile(gl.VERTEX_SHADER, vertex));
      gl.attachShader(program, compile(gl.FRAGMENT_SHADER, fragment));
      gl.linkProgram(program);
      if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
        throw new Error(gl.getProgramInfoLog(program));
      }
      gl.useProgram(program);
      const buffer = gl.createBuffer();
      gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
      gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
      const position = gl.getAttribLocation(program, "a_position");
      gl.enableVertexAttribArray(position);
      gl.vertexAttribPointer(position, 2, gl.FLOAT, false, 0, 0);
      gl.vertexAttrib4f(gl.getAttribLocation(program, "a_color"), 0.2, 0.4, 0.6, 1.0);
      gl.viewport(0, 0, gl.drawingBufferWidth, gl.drawingBufferHeight);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
      const result = new Uint8Array(4);
      gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, result);
      return [...result];
    }, { fragment, vertex });
    assert.deepEqual(pixel, [51, 102, 153, 255]);
  } finally {
    await browser.close();
  }
});

test("changed shader variants compile in glslViewer", {
  skip: process.env.GLSLVIEWER_TEST !== "1" && "Set GLSLVIEWER_TEST=1 to run the glslViewer integration test",
}, () => {
  const output = fs.mkdtempSync(path.join(os.tmpdir(), "glslviewer-test-"));
  try {
    for (const shader of [
      "arches/06.frag",
      "arches/07.frag",
      "arches/08.frag",
      "arches/09.frag",
      "color/exp10.frag",
      "color/exp13.frag",
      "recreate/tile1.frag",
      "recreate/tile6.frag",
      "shapes/exp2.frag",
      "shapes/exp3.frag",
      "shapes/exp4.frag",
      "shapes/psd3.frag",
      "soft/grad3.frag",
      "soft/mesh gradient/test.frag",
      "soft/mesh/cube.frag",
    ]) {
      const image = path.join(output, "render.png");
      if (fs.existsSync(image)) fs.unlinkSync(image);
      const args = [path.join("public/shaders", shader)];
      if (shader === "soft/mesh/cube.frag") {
        args.push("public/shaders/soft/mesh/cube.vert");
      }
      args.push("--headless", "--noncurses", "-w", "128", "-h", "72",
        "-e", "wait,0.2", "-E", `screenshot,${image}`);
      const result = spawnSync("glslViewer", args, { encoding: "utf8", timeout: 15000 });
      assert.equal(result.status, 0, `${shader}: ${result.error || result.stderr}`);
      assert.doesNotMatch(`${result.stdout}\n${result.stderr}`, /error|not found|failed/i, shader);
      assert.ok(fs.existsSync(image), `${shader}: screenshot was not saved`);
    }
  } finally {
    fs.rmSync(output, { recursive: true, force: true });
  }
});
