import puppeteer from "puppeteer";
import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PROJECT_ROOT = path.resolve(__dirname, "..");

const VIEWER_PATH = path.join(PROJECT_ROOT, "viewer.html");
const SHADER_DIR = path.join(PROJECT_ROOT, "public/shaders");
const OUTPUT_DIR = path.join(PROJECT_ROOT, "public/screenshots");

function walk(dir, list = []) {
  for (const file of fs.readdirSync(dir)) {
    const full = path.join(dir, file);
    const stat = fs.statSync(full);

    if (stat.isDirectory()) walk(full, list);
    else if (file.endsWith(".frag")) list.push(full);
  }
  return list;
}

async function main() {
  const shaders = walk(SHADER_DIR);

  const browser = await puppeteer.launch({
    headless: "new",
    args: ["--allow-file-access-from-files", "--disable-web-security"],
  });

  const page = await browser.newPage();

  await page.setViewport({
    width: 512,
    height: 512,
    deviceScaleFactor: 1,
  });

  for (const file of shaders) {
    const rel = path.relative(SHADER_DIR, file);
    const viewerURL =
      "file://" + VIEWER_PATH + "?shader=" + encodeURIComponent(rel);

    console.log("Rendering", rel);

    page.on("console", (msg) => {
      console.log("BROWSER LOG:", msg.text());
    });

    page.on("pageerror", (err) => {
      console.log("BROWSER ERROR:", err.message);
    });

    await page.goto(viewerURL);

    // wait for shader ready flag
    await page.waitForFunction(() => window.__shaderReady === true);

    const out = path.join(OUTPUT_DIR, rel.replace(".frag", ".png"));

    fs.mkdirSync(path.dirname(out), { recursive: true });

    await page.screenshot({
      path: out,
    });
  }

  await browser.close();
  console.log("Done.");
}

main();
