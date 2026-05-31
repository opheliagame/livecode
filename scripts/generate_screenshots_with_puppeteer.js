import puppeteer from "puppeteer";
import fs from "fs";
import path from "path";

const BASE_URL = "http://localhost:5173/viewer.html";
const OUTPUT_DIR = "public/screenshots";

async function walk(dir, list = []) {
  for (const file of fs.readdirSync(dir)) {
    const full = path.join(dir, file);
    const stat = fs.statSync(full);
    if (stat.isDirectory()) await walk(full, list);
    else if (file.endsWith(".frag")) list.push(full);
  }
  return list;
}

async function main() {
  const shaders = await walk("public/shaders");

  const browser = await puppeteer.launch();
  const page = await browser.newPage();

  await page.setViewport({
    width: 512,
    height: 512,
    deviceScaleFactor: 1,
  });

  for (const file of shaders) {
    const rel = file.replace("public/shaders/", "");
    const url = `${BASE_URL}?shader=${encodeURIComponent(rel)}`;

    console.log("Rendering", rel);

    await page.goto(url, { waitUntil: "networkidle2" });

    // Wait for shader to stabilize
    await page.waitForFunction(() => window.__shaderReady === true);

    const out = path.join(OUTPUT_DIR, rel.replace(".frag", ".png"));

    fs.mkdirSync(path.dirname(out), { recursive: true });

    await page.screenshot({ path: out });
  }

  await browser.close();
}

main();
