import assert from "node:assert/strict";
import test from "node:test";
import { getDeclaredRemoteUrls, isAllowedPluginUrl } from "../src/riyaz-plugin-policy.js";

test("allows HTTPS scripts from the supported plugin CDNs", () => {
  for (const url of [
    "https://cdn.jsdelivr.net/gh/geikha/hyper-hydra@latest/hydra-wrap.js",
    "https://unpkg.com/hydra-midi@0.4.6/dist/index.js",
    "https://cdn.statically.io/gh/example/plugin.js",
  ]) {
    assert.equal(isAllowedPluginUrl(url), true, url);
  }
});

test("rejects other origins and URLs that can carry extra data", () => {
  for (const url of [
    "http://unpkg.com/plugin.js",
    "https://unpkg.com.evil.example/plugin.js",
    "https://unpkg.com:8443/plugin.js",
    "https://unpkg.com/plugin.js?source=secret",
    "https://user@unpkg.com/plugin.js",
    "http://127.0.0.1/plugin.js",
    "not-a-url",
  ]) {
    assert.equal(isAllowedPluginUrl(url), false, url);
  }
});

test("collects explicitly written remote URLs for renderer requests", () => {
  const urls = getDeclaredRemoteUrls(`
    await loadScript("https://unpkg.com/plugin.js");
    image('https://example.com/image.jpg');
    image(\`https://example.com/other.png\`);
  `);
  assert.deepEqual([...urls], [
    "https://unpkg.com/plugin.js",
    "https://example.com/image.jpg",
    "https://example.com/other.png",
  ]);
});
