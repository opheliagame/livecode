import assert from "node:assert/strict";
import fs from "node:fs";
import test from "node:test";
import puppeteer from "puppeteer";
import { build } from "vite";

test("built viewer loads and renders shaders under the configured base path", async () => {
  const result = await build({ logLevel: "silent", build: { write: false } });
  const outputs = Array.isArray(result) ? result.flatMap((item) => item.output) : result.output;
  const assets = new Map(outputs.map((item) => [
    `/livecode/${item.fileName}`,
    item.type === "chunk" ? item.code : item.source,
  ]));
  const three = fs.readFileSync("node_modules/three/build/three.module.js", "utf8");
  const threeCore = fs.readFileSync("node_modules/three/build/three.core.js", "utf8");
  const browser = await puppeteer.launch({ headless: true });
  try {
    const page = await browser.newPage();
    const errors = [];
    page.on("pageerror", (error) => errors.push(error.message));
    page.on("console", (message) => {
      if (message.type() === "error") errors.push(message.text());
    });
    await page.evaluateOnNewDocument(() => {
      const getContext = HTMLCanvasElement.prototype.getContext;
      HTMLCanvasElement.prototype.getContext = function (type, options) {
        if (type === "webgl2") options = { ...options, preserveDrawingBuffer: true };
        return getContext.call(this, type, options);
      };
      Object.defineProperty(navigator, "mediaDevices", {
        value: { getUserMedia: () => Promise.reject(new Error("Disabled in test")) },
      });
    });
    await page.setRequestInterception(true);
    page.on("request", (request) => {
      const url = new URL(request.url());
      let body;
      let contentType = "application/javascript";
      if (url.hostname === "shader.test" && url.pathname === "/livecode/shaders/modern.frag") {
        body = "#version 300 es\nout vec4 fragColor;\nvoid main() { fragColor = vec4(0.0, 1.0, 0.0, 1.0); }";
      } else if (url.hostname === "shader.test" && url.pathname === "/livecode/shaders/legacy.frag") {
        body = "#version 120\nvoid main() { gl_FragColor = vec4(1.0, 0.0, 0.0, 1.0); }";
      } else if (url.hostname === "shader.test" && assets.has(url.pathname)) {
        body = assets.get(url.pathname);
        if (url.pathname.endsWith(".html")) contentType = "text/html";
        if (url.pathname.endsWith(".css")) contentType = "text/css";
      } else if (url.hostname === "shader.test" && url.pathname === "/favicon.ico") {
        contentType = "image/x-icon";
        body = "";
      } else if (url.hostname === "unpkg.com" && url.pathname.endsWith("/three.module.js")) {
        body = three;
      } else if (url.hostname === "unpkg.com" && url.pathname.endsWith("/three.core.js")) {
        body = threeCore;
      } else if (url.hostname === "lygia.xyz" && url.pathname === "/resolve.esm.js") {
        body = "export default (source) => source;";
      }
      if (body === undefined) {
        errors.push(`Unexpected request: ${request.url()}`);
        return request.abort();
      }
      return request.respond({
        status: 200,
        contentType,
        headers: { "Access-Control-Allow-Origin": "*" },
        body,
      });
    });

    for (const [shader, expected] of [
      ["modern.frag", [0, 255, 0, 255]],
      ["legacy.frag", [255, 0, 0, 255]],
    ]) {
      await page.goto(`http://shader.test/livecode/viewer.html?shader=${shader}`);
      await page.waitForFunction(() => window.__shaderReady === true);
      const pixel = await page.evaluate(() => {
        const gl = document.querySelector("canvas").getContext("webgl2");
        const data = new Uint8Array(4);
        gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, data);
        return [...data];
      });
      assert.deepEqual(errors, [], errors.join("\n"));
      assert.deepEqual(pixel, expected, shader);
    }
  } finally {
    await browser.close();
  }
});
