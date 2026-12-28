import fs from "node:fs";
import net from "node:net";
import path from "node:path";
import { parseArgs } from "node:util";
import puppeteer from "puppeteer";
import { createServer } from "vite";
import { getDeclaredRemoteUrls, isAllowedPluginUrl } from "../src/riyaz-plugin-policy.js";

const projectRoot = process.cwd();
const riyazRoot = path.join(projectRoot, "public/riyaz");
const { values } = parseArgs({
  options: {
    file: { type: "string" },
    "output-dir": { type: "string", default: "public/screenshots" },
  },
});
const outputRoot = path.resolve(values["output-dir"], "riyaz");
const extensions = [".hydra", ".punctual", ".livecodelab", ".md"];

function walk(dir) {
  return fs.readdirSync(dir, { withFileTypes: true })
    .sort((a, b) => a.name.localeCompare(b.name))
    .flatMap((entry) => {
      const file = path.join(dir, entry.name);
      if (entry.isDirectory()) return walk(file);
      return entry.isFile() && extensions.some((extension) => file.endsWith(extension))
        ? [file]
        : [];
    });
}

function getFormat(file) {
  if (file.endsWith(".hydra")) return "hydra";
  if (file.endsWith(".punctual")) return "punctual";
  return "preview";
}

function isPrivateHost(hostname) {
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

function canLoadRequest(request, localOrigin, declaredUrls) {
  const urlString = request.url();
  if (urlString.startsWith("data:") || urlString.startsWith("blob:")) return true;

  const url = new URL(urlString);
  if (url.origin === localOrigin) return true;

  const initialUrl = request.redirectChain()[0]?.url() || urlString;
  if (!declaredUrls.has(initialUrl)) return false;

  if (request.resourceType() === "script") {
    return request.method() === "GET" && isAllowedPluginUrl(urlString);
  }

  return (
    ["image", "media"].includes(request.resourceType()) &&
    ["http:", "https:"].includes(url.protocol) &&
    request.method() === "GET" &&
    !isPrivateHost(url.hostname)
  );
}

function getFiles() {
  const files = walk(riyazRoot);
  if (!values.file) return files;

  const requestedFile = path.normalize(values.file);
  const selected = files.filter((file) => {
    const relative = path.relative(riyazRoot, file);
    return relative === requestedFile || path.basename(file) === requestedFile;
  });
  if (selected.length === 0) {
    throw new Error(`Riyaz source not found: ${values.file}`);
  }
  return selected;
}

async function getAvailablePort() {
  const socket = net.createServer();
  await new Promise((resolve, reject) => {
    socket.once("error", reject);
    socket.listen(0, "127.0.0.1", resolve);
  });
  const { port } = socket.address();
  await new Promise((resolve, reject) => {
    socket.close((error) => (error ? reject(error) : resolve()));
  });
  return port;
}

const files = getFiles();
const server = await createServer({
  appType: "mpa",
  base: "/",
  configFile: false,
  define: { global: "globalThis" },
  logLevel: "error",
  root: projectRoot,
  server: { host: "127.0.0.1", port: await getAvailablePort(), strictPort: true },
});

await server.listen();
const address = server.httpServer.address();
if (!address || typeof address === "string") {
  await server.close();
  throw new Error("Could not determine the local renderer server address");
}

const localOrigin = `http://127.0.0.1:${address.port}`;
let browser;
let rendered = 0;
let previews = 0;
let failed = 0;
const blockedRequests = new Set();
const failedMediaRequests = new Set();
let declaredUrls = new Set();

try {
  browser = await puppeteer.launch({ headless: true });
  const page = await browser.newPage();
  await page.setRequestInterception(true);
  page.on("pageerror", (error) => console.error(`Renderer page error: ${error.message}`));
  page.on("response", (response) => {
    if (response.status() >= 400) {
      console.error(`Renderer HTTP ${response.status()}: ${response.url()}`);
      const request = response.request();
      if (
        ["image", "media"].includes(request.resourceType()) &&
        new URL(response.url()).origin !== localOrigin
      ) {
        failedMediaRequests.add(response.url());
      }
    }
  });
  page.on("requestfailed", (request) => {
    console.error(`Renderer request failed: ${request.url()} (${request.failure()?.errorText})`);
    if (
      ["image", "media"].includes(request.resourceType()) &&
      new URL(request.url()).origin !== localOrigin
    ) {
      failedMediaRequests.add(request.url());
    }
  });
  page.on("console", (message) => {
    if (message.type() === "error") console.error(`Renderer console error: ${message.text()}`);
  });
  page.on("request", async (request) => {
    if (request.isInterceptResolutionHandled()) return;
    if (canLoadRequest(request, localOrigin, declaredUrls)) {
      await request.continue();
    } else {
      blockedRequests.add(request.url());
      await request.abort("blockedbyclient");
    }
  });

  for (const file of files) {
    failedMediaRequests.clear();
    declaredUrls = getDeclaredRemoteUrls(fs.readFileSync(file, "utf8"));
    const relative = path.relative(riyazRoot, file);
    const sourcePath = `riyaz/${relative.replace(/\\/g, "/")}`;
    const format = getFormat(file);
    const filename = `${path.basename(file)}.png`;

    try {
      for (const [width, height, suffix] of [
        [512, 288, ""],
        [288, 512, ".portrait"],
      ]) {
        await page.setViewport({
          width,
          height,
          deviceScaleFactor: 1,
        });
        const url = new URL("/riyaz-renderer.html", localOrigin);
        url.searchParams.set("format", format);
        url.searchParams.set("file", sourcePath);
        await page.goto(url.href, { waitUntil: "domcontentloaded" });
        await page.waitForFunction(
          () => window.__renderReady || window.__renderError,
          { timeout: 15000 },
        );

        const error = await page.evaluate(() => window.__renderError || null);
        if (error) throw new Error(error);

        await new Promise((resolve) => setTimeout(resolve, 800));
        fs.mkdirSync(outputRoot, { recursive: true });
        fs.writeFileSync(
          path.join(outputRoot, filename.replace(".png", `${suffix}.png`)),
          await page.screenshot({ type: "png" }),
        );
      }

      if (failedMediaRequests.size > 0) {
        throw new Error(`External media failed to load: ${[...failedMediaRequests].join(", ")}`);
      }

      if (format === "preview") {
        previews++;
        console.log(`Captured source preview ${sourcePath}`);
      } else {
        rendered++;
        console.log(`Rendered ${sourcePath}`);
      }
    } catch (error) {
      console.error(`Visual render unavailable ${sourcePath}: ${error.message}`);
      try {
        await page.evaluate((renderError) => {
          document.getElementById("stage").hidden = true;
          document.getElementById("render-error").style.display = "none";
          const preview = document.getElementById("code-preview");
          preview.hidden = false;
          preview.textContent = `VISUAL RENDER UNAVAILABLE\n${renderError}\n\n${window.__source || "Source could not be loaded."}`;
        }, error.message);

        for (const [width, height, suffix] of [
          [512, 288, ""],
          [288, 512, ".portrait"],
        ]) {
          await page.setViewport({ width, height, deviceScaleFactor: 1 });
          fs.mkdirSync(outputRoot, { recursive: true });
          fs.writeFileSync(
            path.join(outputRoot, filename.replace(".png", `${suffix}.png`)),
            await page.screenshot({ type: "png" }),
          );
        }

        previews++;
        console.log(`Captured labeled source preview ${sourcePath}`);
      } catch (previewError) {
        failed++;
        console.error(`FAILED to capture fallback for ${sourcePath}: ${previewError.message}`);
      }
    }
  }
} finally {
  if (browser) await browser.close();
  await server.close();
}

if (blockedRequests.size > 0) {
  console.log(`Blocked ${blockedRequests.size} external, device, or local-network requests.`);
}

console.log(
  `Captured ${rendered} visual renders and ${previews} source previews from ${files.length} Riyaz entries; ${failed} entries failed.`,
);
if (failed > 0) process.exitCode = 1;
