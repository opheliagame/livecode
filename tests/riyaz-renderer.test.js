import assert from "node:assert/strict";
import net from "node:net";
import test from "node:test";
import puppeteer from "puppeteer";
import { createServer } from "vite";

test("Hydra loads plugins in order and reports unavailable or blocked scripts", async () => {
  const socket = net.createServer();
  await new Promise((resolve, reject) => {
    socket.once("error", reject);
    socket.listen(0, "127.0.0.1", resolve);
  });
  const { port } = socket.address();
  await new Promise((resolve, reject) => {
    socket.close((error) => (error ? reject(error) : resolve()));
  });

  const server = await createServer({
    appType: "mpa",
    base: "/",
    configFile: false,
    define: { global: "globalThis" },
    logLevel: "error",
    server: { host: "127.0.0.1", port, strictPort: true },
  });
  let browser;
  try {
    await server.listen();
    const origin = `http://127.0.0.1:${port}`;
    browser = await puppeteer.launch({ headless: true });
    const page = await browser.newPage();
    let source;
    let pluginRequests = 0;
    await page.setRequestInterception(true);
    page.on("request", (request) => {
      const url = new URL(request.url());
      if (url.origin === origin && url.pathname === "/riyaz/test.hydra") {
        return request.respond({ status: 200, contentType: "text/plain", body: source });
      }
      if (url.href === "https://unpkg.com/test-plugin.js") {
        pluginRequests++;
        return request.respond({
          status: 200,
          contentType: "application/javascript",
          body: "window.testPlugin = (window.testPlugin || 0) + 1;",
        });
      }
      if (url.href === "https://unpkg.com/missing-plugin.js") {
        return request.respond({ status: 404, body: "Not found" });
      }
      if (url.origin === origin || url.protocol === "data:") return request.continue();
      return request.abort();
    });

    async function render(sketch) {
      source = sketch;
      await page.goto(`${origin}/riyaz-renderer.html?format=hydra&file=riyaz/test.hydra`);
      await page.waitForFunction(() => window.__renderReady || window.__renderError);
      return page.evaluate(() => ({
        ready: window.__renderReady || false,
        error: window.__renderError || null,
      }));
    }

    const success = await render(`
      await loadScript("https://unpkg.com/test-plugin.js");
      await loadScript("https://unpkg.com/test-plugin.js");
      if (window.testPlugin !== 1) throw new Error("Plugin did not load exactly once");
      const midi = await navigator.requestMIDIAccess();
      if (midi.inputs.size !== 0) throw new Error("MIDI devices are not synthetic");
      solid(1, 0, 0).out();
    `);
    assert.deepEqual(success, { ready: true, error: null });
    assert.equal(pluginRequests, 1);

    const missing = await render('await loadScript("https://unpkg.com/missing-plugin.js");');
    assert.match(missing.error, /Could not load plugin/);
    assert.equal(missing.ready, false);

    const blocked = await render('await loadScript("http://127.0.0.1/plugin.js");');
    assert.match(blocked.error, /Blocked plugin URL/);
    assert.equal(blocked.ready, false);
  } finally {
    if (browser) await browser.close();
    await server.close();
  }
});
