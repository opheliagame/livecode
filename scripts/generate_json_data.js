import { execFileSync } from "node:child_process";
import fs from "fs";
import path from "path";

const shaderRoot = "public/shaders";
const riyazRoot = "public/riyaz";
const outputFile = "public/data/shaders.json";
const riyazExtensions = [".hydra", ".punctual", ".livecodelab", ".md"];

function walk(dir, extensions, fileList = []) {
  const files = fs.readdirSync(dir);

  files.forEach((file) => {
    const fullPath = path.join(dir, file);
    const stat = fs.statSync(fullPath);

    if (stat.isDirectory()) {
      walk(fullPath, extensions, fileList);
    } else if (extensions.some((extension) => file.endsWith(extension))) {
      fileList.push(fullPath);
    }
  });

  return fileList;
}

function getCreationDate(fullPath) {
  const history = execFileSync(
    "git",
    ["log", "--follow", "--diff-filter=A", "--format=%cI", "--", fullPath],
    { encoding: "utf8" },
  )
    .trim()
    .split(/\r?\n/);
  const creationDate = history.at(-1);
  const timestamp = Date.parse(creationDate);

  if (!creationDate || Number.isNaN(timestamp)) {
    throw new Error(`Could not parse Git creation date for ${fullPath}`);
  }

  return new Date(timestamp).toISOString();
}

const shaderFiles = walk(shaderRoot, [".frag"]);
const riyazFiles = walk(riyazRoot, riyazExtensions);

const shaderData = shaderFiles.map((fullPath) => {
  // Convert to web path relative to public/
  const relative = path.relative("public", fullPath).replace(/\\/g, "/");

  const fileName = path.basename(fullPath);
  const title = fileName.replace(".frag", "");

  const screenshotPath = relative
    .replace("shaders/", "screenshots/")
    .replace(".frag", ".png");

  return {
    title,
    createdAt: getCreationDate(fullPath),
    format: "glsl",
    file: relative.replace("shaders/", ""),
    path: relative,
    image: screenshotPath,
  };
});

const riyazData = riyazFiles.map((fullPath) => {
  const relative = path.relative("public", fullPath).replace(/\\/g, "/");
  const fileName = path.basename(fullPath);
  const title = fileName.replace(/(?:\.est)?\.(?:punctual|hydra|livecodelab|md)$/, "");
  const format = fileName.endsWith(".punctual")
    ? "punctual"
    : path.extname(fileName).slice(1);

  return {
    title,
    createdAt: getCreationDate(fullPath),
    format,
    file: relative,
    path: relative,
    image: `screenshots/${relative}.png`,
  };
});

const data = [...shaderData, ...riyazData];

fs.writeFileSync(outputFile, JSON.stringify(data, null, 2));

console.log(`Generated ${data.length} gallery entries`);
