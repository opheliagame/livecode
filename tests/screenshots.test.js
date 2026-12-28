import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import test from "node:test";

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
      "arches/09.frag",
      "recreate/tile6.frag",
      "soft/grad2.frag",
      "shapes/psd3.frag",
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
