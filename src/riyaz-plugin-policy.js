const pluginHosts = new Set([
  "cdn.jsdelivr.net",
  "cdn.statically.io",
  "unpkg.com",
]);

export function isAllowedPluginUrl(value) {
  let url;
  try {
    url = new URL(value);
  } catch {
    return false;
  }

  return (
    url.protocol === "https:" &&
    pluginHosts.has(url.hostname) &&
    !url.port &&
    !url.username &&
    !url.password &&
    !url.search &&
    !url.hash
  );
}

export function getDeclaredRemoteUrls(source) {
  return new Set(
    [...source.matchAll(/["'`](https?:\/\/[^"'`\s]+)["'`]/g)]
      .map((match) => new URL(match[1]).href),
  );
}
