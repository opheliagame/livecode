import fs from "fs";
import path from "path";

const shaderRoot = "public/shaders";
const outputFile = "public/data/shaders.json";

function walk(dir, fileList = []) {
  const files = fs.readdirSync(dir);

  files.forEach((file) => {
    const fullPath = path.join(dir, file);
    const stat = fs.statSync(fullPath);

    if (stat.isDirectory()) {
      walk(fullPath, fileList);
    } else if (file.endsWith(".frag")) {
      fileList.push(fullPath);
    }
  });

  return fileList;
}

const shaderFiles = walk(shaderRoot);

const data = shaderFiles.map((fullPath) => {
  // Convert to web path relative to public/
  const relative = fullPath.replace("public/", "").replace(/\\/g, "/");

  const fileName = path.basename(fullPath);
  const title = fileName.replace(".frag", "");

  const screenshotPath = relative
    .replace("shaders/", "screenshots/")
    .replace(".frag", ".png");

  return {
    title,
    file: relative.replace("shaders/", ""),
    path: relative,
    image: screenshotPath,
  };
});

fs.writeFileSync(outputFile, JSON.stringify(data, null, 2));

console.log(`Generated ${data.length} shaders`);
