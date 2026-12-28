import assert from "node:assert/strict";
import test from "node:test";
import puppeteer from "puppeteer";
import { createServer } from "vite";

test("gallery layouts and folder previews respond to viewport and selection", async () => {
  const shaders = Array.from({ length: 19 }, (_, index) => ({
    title: `Study ${index}`,
    createdAt: `2025-01-${String(index + 1).padStart(2, "0")}T00:00:00Z`,
    format: "glsl",
    file: `test/${index}.frag`,
    image: `test/${index}.png`,
  }));
  shaders.push({
    title: "Older study",
    createdAt: "2024-01-01T00:00:00Z",
    format: "hydra",
    path: "riyaz/older.hydra",
    image: "test/older.png",
  });
  shaders.push(...Array.from({ length: 100 }, (_, index) => ({
    title: `Extra ${index}`,
    createdAt: new Date(Date.UTC(2024, 1, index + 1)).toISOString(),
    format: "glsl",
    file: `test/extra-${index}.frag`,
    image: `test/extra-${index}.png`,
  })));
  const server = await createServer({
    configFile: false,
    base: "/livecode/",
    logLevel: "silent",
    server: { host: "127.0.0.1", port: 0 },
  });
  let browser;
  try {
    await server.listen();
    const port = server.httpServer.address().port;
    browser = await puppeteer.launch({ headless: true });
    const page = await browser.newPage();
    await page.setRequestInterception(true);
    page.on("request", (request) => {
      if (request.url().endsWith("/data/shaders.json")) {
        return request.respond({
          contentType: "application/json",
          body: JSON.stringify(shaders),
        });
      }
      if (request.resourceType() === "image") {
        const square = request.url().endsWith("/test/17.png");
        return request.respond({
          contentType: "image/svg+xml",
          body: `<svg xmlns="http://www.w3.org/2000/svg" width="${square ? 100 : 160}" height="${square ? 100 : 90}"></svg>`,
        });
      }
      return request.continue();
    });

    await page.goto(`http://127.0.0.1:${port}/livecode/`);
    await page.waitForSelector("#gallery .gallery-card");

    for (const [scheme, expected] of [
      ["light", "rgb(245, 245, 245)"],
      ["dark", "rgb(238, 238, 238)"],
    ]) {
      await page.emulateMediaFeatures([{ name: "prefers-color-scheme", value: scheme }]);
      assert.equal(
        await page.evaluate(() => getComputedStyle(document.documentElement).backgroundColor),
        expected,
      );
      assert.equal(
        await page.evaluate(() => getComputedStyle(document.body).backgroundImage),
        "none",
      );
    }

    await page.click('[data-gallery-view="icons-2"]');

    for (const width of [1440, 320, 600, 1440]) {
      await page.setViewport({ width, height: 900 });
      await page.evaluate(
        () => new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve))),
      );
      const layout = await page.evaluate(() => {
        const grid = document.querySelector(".icon-year-grid");
        const bounds = grid.getBoundingClientRect();
        const heading = document.querySelector(".icon-year-heading");
        const nextHeading = document.querySelectorAll(".icon-year-heading")[1];
        return {
          gap: getComputedStyle(grid).gap,
          headingSize: parseFloat(getComputedStyle(heading).fontSize),
          headingBottom: heading.getBoundingClientRect().bottom,
          gridTop: bounds.top,
          gridBottom: bounds.bottom,
          nextHeadingTop: nextHeading.getBoundingClientRect().top,
          width: grid.clientWidth,
          scrollWidth: document.documentElement.scrollWidth,
          positions: [...grid.children].map((card) => {
            const rect = card.getBoundingClientRect();
            return {
              column: Math.round((rect.left - bounds.left) / 88),
              row: Math.round((rect.top - bounds.top) / 88),
              width: rect.width,
              height: rect.height,
            };
          }),
        };
      });

      assert.equal(layout.gap, "0px");
      assert.ok(layout.headingSize > 11);
      assert.equal(layout.headingBottom, layout.gridTop);
      assert.equal(layout.gridBottom, layout.nextHeadingTop);
      assert.equal(layout.scrollWidth, width);
      assert.equal(layout.positions.length, 19);
      const columns = Math.floor(layout.width / 88);
      for (const [index, position] of layout.positions.entries()) {
        assert.equal(position.width, 88);
        assert.equal(position.height, 88);
        assert.equal((position.column + position.row) % 2, 0);
        assert.ok(position.column < columns);
        if (index > 0) {
          const previous = layout.positions[index - 1];
          assert.ok(
            position.column > previous.column ||
              (position.column === previous.column && position.row > previous.row),
          );
        }
      }
    }

    await page.click('[data-gallery-view="folder"]');
    const desktop = await page.evaluate(() => {
      const list = document.querySelector(".folder-list").getBoundingClientRect();
      const preview = document.querySelector(".folder-preview").getBoundingClientRect();
      const image = document.querySelector(".folder-preview img").getBoundingClientRect();
      const gallery = document.querySelector("#gallery").getBoundingClientRect();
      const dates = [...document.querySelectorAll(".folder-date")];
      const years = [...document.querySelectorAll(".folder-year")];
      const first = years[0].getBoundingClientRect();
      const second = years[1].getBoundingClientRect();
      return {
        count: dates.length,
        firstDate: dates[0].textContent,
        years: years.map((year) => year.querySelector("summary").textContent),
        collapsed: years.every((year) => !year.open),
        firstBottom: first.bottom,
        secondTop: second.top,
        fontSize: parseFloat(getComputedStyle(years[0].querySelector("summary")).fontSize),
        listRight: list.right,
        listHeight: list.height,
        previewLeft: preview.left,
        previewHeight: preview.height,
        imageWidth: image.width,
        imageHeight: image.height,
        imageBottom: image.bottom,
        previewWidth: preview.width,
        previewBottom: preview.bottom,
        objectFit: getComputedStyle(document.querySelector(".folder-preview img")).objectFit,
        galleryBottom: gallery.bottom,
        scrollHeight: document.documentElement.scrollHeight,
        viewportHeight: innerHeight,
        previewHref: document.querySelector(".folder-preview").getAttribute("href"),
      };
    });
    assert.equal(desktop.count, shaders.length);
    assert.equal(desktop.firstDate, "2025-01-19");
    assert.deepEqual(desktop.years, ["2025", "2024"]);
    assert.equal(desktop.collapsed, true);
    assert.equal(desktop.firstBottom, desktop.secondTop);
    assert.ok(desktop.fontSize > 32);
    assert.equal(desktop.listRight, desktop.previewLeft);
    assert.equal(desktop.listHeight, desktop.previewHeight);
    assert.ok(desktop.imageWidth <= desktop.previewWidth);
    assert.ok(desktop.imageHeight <= desktop.previewHeight - 16);
    assert.ok(Math.abs(desktop.imageWidth / desktop.imageHeight - 16 / 9) < 0.001);
    assert.equal(desktop.previewBottom - desktop.imageBottom, 16);
    assert.equal(desktop.objectFit, "contain");
    assert.equal(desktop.galleryBottom, desktop.viewportHeight);
    assert.equal(desktop.scrollHeight, desktop.viewportHeight);
    assert.ok(desktop.previewHref.endsWith("viewer.html?shader=test/18.frag"));

    await page.setViewport({ width: 1440, height: 400 });
    const shortViewport = await page.evaluate(() => {
      const preview = document.querySelector(".folder-preview").getBoundingClientRect();
      const image = document.querySelector(".folder-preview img").getBoundingClientRect();
      return {
        previewHeight: preview.height,
        previewWidth: preview.width,
        imageWidth: image.width,
        imageHeight: image.height,
        bottomGap: preview.bottom - image.bottom,
        scrollHeight: document.documentElement.scrollHeight,
      };
    });
    assert.ok(shortViewport.imageWidth < shortViewport.previewWidth);
    assert.ok(Math.abs(shortViewport.imageWidth / shortViewport.imageHeight - 16 / 9) < 0.001);
    assert.ok(shortViewport.imageHeight <= shortViewport.previewHeight - 16);
    assert.equal(shortViewport.bottomGap, 16);
    assert.equal(shortViewport.scrollHeight, 400);
    await page.setViewport({ width: 1440, height: 900 });

    await page.hover(".folder-year:first-child > summary");
    assert.equal(await page.$eval(".folder-year:first-child", (year) => year.open), true);
    assert.equal(
      await page.$eval(".folder-year:first-child .folder-month > summary", (heading) => heading.textContent),
      "January",
    );
    assert.equal(await page.$eval(".folder-year:first-child .folder-month", (month) => month.open), false);
    await page.hover(".folder-year:first-child .folder-month > summary");
    assert.equal(await page.$eval(".folder-year:first-child .folder-month", (month) => month.open), true);
    await page.hover(".folder-year:first-child .folder-date:nth-of-type(2)");
    await page.waitForFunction(() => document.querySelector(".folder-preview img").naturalWidth === 100);
    assert.equal(
      await page.$eval(".folder-preview img", (image) => image.getAttribute("alt")),
      "Study 17 glsl experiment",
    );
    assert.equal(
      await page.$eval(".folder-preview img", (image) => image.naturalHeight),
      100,
    );
    await page.focus(".folder-year:first-child .folder-date:nth-of-type(3)");
    assert.equal(
      await page.$eval(".folder-preview", (preview) => preview.getAttribute("href")),
      "/livecode/viewer.html?shader=test/16.frag",
    );

    await page.hover(".folder-year:first-child .folder-month > summary");
    assert.equal(await page.$eval(".folder-year:first-child .folder-month", (month) => month.open), false);
    await page.hover(".folder-year:first-child > summary");
    assert.equal(await page.$eval(".folder-year:first-child", (year) => year.open), false);
    await page.hover(".folder-preview");
    await page.hover(".folder-year:first-child > summary");
    assert.equal(await page.$eval(".folder-year:first-child", (year) => year.open), true);

    await page.setViewport({ width: 320, height: 900, isMobile: true, hasTouch: true });
    await page.reload();
    await page.waitForSelector(".folder-year:first-child > summary");
    await page.tap(".folder-year:first-child > summary");
    await page.tap(".folder-year:first-child .folder-month > summary");
    await page.tap(".folder-year:first-child .folder-date:nth-of-type(4)");
    const mobile = await page.evaluate(() => ({
      listBottom: document.querySelector(".folder-list").getBoundingClientRect().bottom,
      previewTop: document.querySelector(".folder-preview").getBoundingClientRect().top,
      previewHref: document.querySelector(".folder-preview").getAttribute("href"),
      active: document.querySelector(".folder-year:first-child .folder-date:nth-of-type(4)").getAttribute("aria-pressed"),
      scrollWidth: document.documentElement.scrollWidth,
      scrollHeight: document.documentElement.scrollHeight,
      viewportHeight: innerHeight,
      listScrollable: document.querySelector(".folder-list").scrollHeight >
        document.querySelector(".folder-list").clientHeight,
      previewHeight: document.querySelector(".folder-preview").getBoundingClientRect().height,
      imageHeight: document.querySelector(".folder-preview img").getBoundingClientRect().height,
      imageWidth: document.querySelector(".folder-preview img").getBoundingClientRect().width,
      bottomGap: document.querySelector(".folder-preview").getBoundingClientRect().bottom -
        document.querySelector(".folder-preview img").getBoundingClientRect().bottom,
    }));
    assert.equal(mobile.listBottom, mobile.previewTop);
    assert.ok(mobile.previewHref.endsWith("viewer.html?shader=test/15.frag"), JSON.stringify(mobile));
    assert.equal(mobile.active, "true");
    assert.equal(mobile.scrollWidth, 320);
    assert.equal(mobile.scrollHeight, mobile.viewportHeight);
    assert.ok(mobile.imageHeight <= mobile.previewHeight - 16);
    assert.ok(Math.abs(mobile.imageWidth / mobile.imageHeight - 16 / 9) < 0.001);
    assert.equal(mobile.bottomGap, 16);
    assert.equal(mobile.listScrollable, true);

    await page.tap(".folder-year:first-child .folder-month > summary");
    assert.equal(await page.$eval(".folder-year:first-child .folder-month", (month) => month.open), false);
    await page.tap(".folder-year:first-child > summary");
    assert.equal(await page.$eval(".folder-year:first-child", (year) => year.open), false);

    await page.click('[data-sort-order="asc"]');
    assert.deepEqual(
      await page.$$eval(".folder-year > summary", (headings) => headings.map((heading) => heading.textContent)),
      ["2024", "2025"],
    );
    await page.tap(".folder-year:first-child > summary");
    assert.equal(
      await page.$eval(".folder-year:first-child .folder-month > summary", (heading) => heading.textContent),
      "January",
    );
    assert.equal(
      await page.$eval(".folder-date", (button) => button.textContent),
      "2024-01-01",
    );
    assert.equal(
      await page.$eval(".folder-preview", (preview) => preview.getAttribute("href")),
      "/livecode/riyaz/older.hydra",
    );
    await page.click('[data-gallery-view="icons"]');
    assert.equal(await page.$eval("#gallery", (gallery) => gallery.className), "gallery--icons");
    assert.equal(await page.$$(".icon-year-grid").then((grids) => grids.length), 0);
  } finally {
    if (browser) await browser.close();
    await server.close();
  }
});

test("the selected gallery view persists across reloads", async () => {
  const server = await createServer({
    configFile: false,
    base: "/livecode/",
    logLevel: "silent",
    server: { host: "127.0.0.1", port: 0 },
  });
  let browser;
  try {
    await server.listen();
    const port = server.httpServer.address().port;
    browser = await puppeteer.launch({ headless: true });
    const page = await browser.newPage();
    await page.setRequestInterception(true);
    page.on("request", (request) => {
      if (request.url().endsWith("/data/shaders.json")) {
        return request.respond({
          contentType: "application/json",
          body: JSON.stringify([{
            title: "Study",
            createdAt: "2025-01-01T00:00:00Z",
            format: "glsl",
            file: "test/study.frag",
            image: "test/study.png",
          }]),
        });
      }
      if (request.resourceType() === "image") return request.abort();
      return request.continue();
    });

    await page.goto(`http://127.0.0.1:${port}/livecode/`);
    await page.waitForSelector("#gallery .gallery-card");
    assert.equal(
      await page.$eval('[data-gallery-view="icons"]', (button) => button.getAttribute("aria-pressed")),
      "true",
    );

    for (const [view, selector] of [
      ["icons-2", "#gallery.gallery--icons-2 .gallery-card"],
      ["folder", "#gallery.gallery--folder .folder-year"],
      ["folder-2", "#gallery.gallery--folder-2 .folder-2-year"],
      ["postcard", "#gallery:not(.gallery--icons):not(.gallery--icons-2):not(.gallery--folder) .gallery-card"],
      ["icons", "#gallery.gallery--icons .gallery-card"],
    ]) {
      await page.click(`[data-gallery-view="${view}"]`);
      await page.reload();
      await page.waitForSelector(selector);
      assert.equal(
        await page.$eval(`[data-gallery-view="${view}"]`, (button) => button.getAttribute("aria-pressed")),
        "true",
      );
    }

    await page.evaluate(() => localStorage.setItem("signal-garden-gallery-view", "invalid"));
    await page.reload();
    await page.waitForSelector("#gallery.gallery--icons .gallery-card");
    assert.equal(
      await page.$eval('[data-gallery-view="icons"]', (button) => button.getAttribute("aria-pressed")),
      "true",
    );
  } finally {
    if (browser) await browser.close();
    await server.close();
  }
});

test("Folder 2 scrubs every image in two year columns on desktop and touch", async () => {
  const shaders = Array.from({ length: 257 }, (_, index) => ({
    title: `Dense study ${index}`,
    createdAt: new Date(Date.UTC(2026, 0, 1, 0, 0, index)).toISOString(),
    format: "glsl",
    file: `dense/${index}.frag`,
    image: `test/${index}.png`,
  }));
  for (let year = 2010; year < 2026; year += 1) {
    shaders.push({
      title: `Year ${year}`,
      createdAt: `${year}-01-01T00:00:00Z`,
      format: "hydra",
      path: `riyaz/${year}.hydra`,
      image: `test/${year}.png`,
    });
  }
  shaders.push({
    title: "Unknown date",
    createdAt: "invalid",
    format: "glsl",
    file: "test/undated.frag",
    image: "test/undated.png",
  });
  const server = await createServer({
    configFile: false,
    base: "/livecode/",
    logLevel: "silent",
    server: { host: "127.0.0.1", port: 0 },
  });
  let browser;
  try {
    await server.listen();
    browser = await puppeteer.launch({ headless: true });
    const page = await browser.newPage();
    await page.setViewport({ width: 1440, height: 900 });
    await page.setRequestInterception(true);
    page.on("request", (request) => {
      if (request.url().endsWith("/data/shaders.json")) {
        return request.respond({
          contentType: "application/json",
          body: JSON.stringify(shaders),
        });
      }
      if (request.resourceType() === "image") {
        const color = request.url().endsWith("/test/0.png") ? "#2040ff" : "#ff2020";
        return request.respond({
          contentType: "image/svg+xml",
          body: `<svg xmlns="http://www.w3.org/2000/svg" width="160" height="90"><rect width="160" height="90" fill="${color}"/></svg>`,
        });
      }
      if (request.url().startsWith("https://fonts.")) return request.abort();
      return request.continue();
    });
    await page.goto(`http://127.0.0.1:${server.httpServer.address().port}/livecode/`);
    await page.waitForSelector("#gallery .gallery-card");
    await page.click('[data-gallery-view="folder"]');
    const folderFont = await page.$eval(
      ".folder-year > summary",
      (element) => getComputedStyle(element).fontSize,
    );
    await page.click('[data-gallery-view="folder-2"]');
    const desktop = await page.evaluate(() => {
      const scrubber = document.querySelector(".folder-2-scrubber");
      const bounds = scrubber.getBoundingClientRect();
      const gallery = document.querySelector("#gallery").getBoundingClientRect();
      const tile = scrubber.firstElementChild;
      return {
        columns: getComputedStyle(scrubber).gridTemplateColumns.split(" ").length,
        years: [...scrubber.children].map((element) => element.textContent),
        font: getComputedStyle(tile).fontSize,
        centerX: bounds.x + bounds.width / 2,
        galleryCenterX: gallery.x + gallery.width / 2,
        centerY: bounds.y + bounds.height / 2,
        galleryCenterY: gallery.y + gallery.height / 2,
        pixelated: getComputedStyle(tile.querySelector("canvas")).imageRendering,
        preview: document.querySelector(".folder-2-preview").getAttribute("href"),
        expanding: scrubber.querySelectorAll("details").length,
      };
    });
    assert.equal(desktop.columns, 2);
    assert.equal(desktop.years.length, 18);
    assert.deepEqual(desktop.years.slice(0, 3), ["2026", "2025", "2024"]);
    assert.equal(desktop.years.at(-1), "Undated");
    assert.equal(desktop.font, folderFont);
    assert.ok(Math.abs(desktop.centerX - desktop.galleryCenterX) < 1);
    assert.ok(Math.abs(desktop.centerY - desktop.galleryCenterY) < 1);
    assert.equal(desktop.expanding, 0);
    assert.equal(desktop.pixelated, "pixelated");
    assert.equal(desktop.preview, "/livecode/viewer.html?shader=dense/256.frag");
    await page.waitForFunction(() => {
      const canvas = document.querySelector(".folder-2-waveform");
      const pixels = canvas.getContext("2d").getImageData(0, 0, canvas.width, canvas.height).data;
      let red = false;
      let blue = false;
      for (let offset = 0; offset < pixels.length; offset += 4) {
        if (pixels[offset] === 255 && pixels[offset + 1] === 32 && pixels[offset + 2] === 32) red = true;
        if (pixels[offset] === 32 && pixels[offset + 1] === 64 && pixels[offset + 2] === 255) blue = true;
      }
      return red && blue;
    }, { timeout: 10000 });

    async function assertPreviewLayout() {
      const layout = await page.evaluate(() => {
        const grid = document.querySelector(".folder-2-scrubber").getBoundingClientRect();
        return {
          viewport: { width: innerWidth, height: innerHeight },
          backdrop: document.querySelector(".folder-2-backdrop").getBoundingClientRect().toJSON(),
          previews: [...document.querySelectorAll(".folder-2-preview > img")].map((image) => {
            const rect = image.getBoundingClientRect();
            return {
              rect: rect.toJSON(),
              src: image.getAttribute("src"),
              fit: getComputedStyle(image).objectFit,
              overlapsYears: rect.left < grid.right && rect.right > grid.left &&
                rect.top < grid.bottom && rect.bottom > grid.top,
            };
          }),
          background: document.querySelector(".folder-2-backdrop").getAttribute("src"),
        };
      });
      assert.equal(layout.previews.length, 2);
      for (const preview of layout.previews) {
        assert.ok(preview.rect.width > 0);
        assert.ok(Math.abs(preview.rect.width / preview.rect.height - 3 / 4) < 0.001);
        assert.equal(preview.overlapsYears, false, "year controls must not block either image");
        assert.equal(preview.fit, "cover");
        assert.equal(preview.src, layout.background, "the current image must also fill the background");
      }
      assert.ok(layout.previews[0].rect.right <= layout.previews[1].rect.left);
      assert.ok(layout.backdrop.left <= 0);
      assert.ok(layout.backdrop.top <= 0);
      assert.ok(layout.backdrop.right >= layout.viewport.width);
      assert.ok(layout.backdrop.bottom >= layout.viewport.height);
    }

    await assertPreviewLayout();
    // View buttons keep focus after choosing a view; arrows must still work.
    for (const [key, index] of [
      ["ArrowRight", 255],
      ["ArrowDown", 254],
      ["ArrowUp", 255],
      ["ArrowLeft", 256],
    ]) {
      await page.keyboard.press(key);
      assert.equal(
        await page.$eval(".folder-2-preview", (element) => element.getAttribute("href")),
        `/livecode/viewer.html?shader=dense/${index}.frag`,
      );
      await assertPreviewLayout();
    }
    assert.equal(
      await page.$eval(".folder-2-status", (element) => element.textContent),
      "2026 / Image 1 of 257",
    );
    assert.match(
      await page.$eval(".folder-2-hint", (element) => element.textContent),
      /Left \/ Up: previous image\. Right \/ Down: next image\./,
    );
    await page.keyboard.press("End");
    await page.keyboard.press("ArrowRight");
    assert.equal(
      await page.$eval(".folder-2-preview", (element) => element.getAttribute("href")),
      "/livecode/riyaz/2025.hydra",
    );
    await page.keyboard.press("ArrowLeft");
    assert.equal(
      await page.$eval(".folder-2-status", (element) => element.textContent),
      "2026 / Image 257 of 257",
    );
    assert.equal(await page.$$(".folder-2-year.is-active").then((elements) => elements.length), 1);

    const reachable = await page.evaluate(() => {
      const tile = document.querySelector(".folder-2-year");
      const bounds = tile.getBoundingClientRect();
      const hrefs = new Set();
      for (let y = 0.5; y < bounds.height; y += 1) {
        for (let x = 0.5; x < bounds.width; x += 1) {
          tile.dispatchEvent(new PointerEvent("pointermove", {
            pointerType: "mouse",
            clientX: bounds.left + x,
            clientY: bounds.top + y,
          }));
          hrefs.add(document.querySelector(".folder-2-preview").getAttribute("href"));
        }
      }
      return [...hrefs];
    });
    assert.equal(reachable.length, 257, "every image must have a reachable hover region");
    for (let index = 0; index < 257; index += 1) {
      assert.ok(reachable.includes(`/livecode/viewer.html?shader=dense/${index}.frag`));
    }
    await page.focus(".folder-2-year");
    await page.keyboard.press("Home");
    assert.equal(
      await page.$eval(".folder-2-preview", (element) => element.getAttribute("href")),
      "/livecode/viewer.html?shader=dense/256.frag",
    );
    await page.keyboard.press("End");
    assert.equal(
      await page.$eval(".folder-2-preview", (element) => element.getAttribute("href")),
      "/livecode/viewer.html?shader=dense/0.frag",
    );
    await page.keyboard.press("ArrowLeft");
    assert.equal(
      await page.$eval(".folder-2-year", (element) => element.getAttribute("aria-valuenow")),
      "256",
    );
    await page.hover(".folder-2-year:nth-child(2)");
    assert.equal(
      await page.$eval(".folder-2-preview", (element) => element.getAttribute("href")),
      "/livecode/riyaz/2025.hydra",
    );

    for (const width of [320, 390, 600]) {
      await page.setViewport({ width, height: 844, isMobile: true, hasTouch: true });
      await page.reload();
      await page.waitForSelector(".folder-2-year");
      const mobile = await page.evaluate(() => {
        const grid = document.querySelector(".folder-2-scrubber");
        const bounds = grid.getBoundingClientRect();
        return {
          columns: getComputedStyle(grid).gridTemplateColumns.split(" ").length,
          left: bounds.left,
          right: bounds.right,
          bottom: bounds.bottom,
          top: bounds.top,
          viewportHeight: innerHeight,
          scrollWidth: document.documentElement.scrollWidth,
          scrollHeight: document.documentElement.scrollHeight,
        };
      });
      assert.equal(mobile.columns, 2);
      assert.equal(mobile.scrollWidth, width);
      assert.equal(mobile.scrollHeight, mobile.viewportHeight);
      await assertPreviewLayout();
      if (width <= 560) {
        assert.ok(mobile.left > width - mobile.right, "thumb area should be right-aligned");
        assert.ok(mobile.top > mobile.viewportHeight * 0.4);
        assert.ok(mobile.bottom < mobile.viewportHeight - 80);
      }
      const tile = await page.$(".folder-2-year");
      const bounds = await tile.boundingBox();
      await page.touchscreen.touchStart(bounds.x + 1, bounds.y + 1);
      assert.equal(
        await page.$eval(".folder-2-preview", (element) => element.getAttribute("href")),
        "/livecode/viewer.html?shader=dense/256.frag",
      );
      await page.touchscreen.touchMove(
        bounds.x + bounds.width - 1,
        bounds.y + bounds.height - 1,
      );
      await page.touchscreen.touchEnd();
      assert.equal(
        await page.$eval(".folder-2-preview", (element) => element.getAttribute("href")),
        "/livecode/viewer.html?shader=dense/0.frag",
      );
      if (width <= 560) {
        await page.touchscreen.touchStart(mobile.right - 8, mobile.bottom - 12);
        await page.touchscreen.touchMove(mobile.right - 8, mobile.top + 12);
        await page.touchscreen.touchEnd();
        const scroll = await page.$eval(".folder-2-scrubber", (element) => ({
          top: element.scrollTop,
          height: element.clientHeight,
          content: element.scrollHeight,
        }));
        assert.ok(scroll.top > 0, `the scroll gutter must reach later years: ${JSON.stringify(scroll)}`);
      }
    }

    await page.click('[data-sort-order="asc"]');
    assert.equal(
      await page.$eval(".folder-2-year", (element) => element.textContent),
      "2010",
    );
    await page.click('[data-gallery-view="folder"]');
    assert.equal(await page.$$(".folder-2-scrubber").then((elements) => elements.length), 0);
    await page.click('[data-gallery-view="icons"]');
    assert.equal(await page.$eval("body", (element) => element.classList.contains("folder-view")), false);
    assert.equal(await page.$eval("body", (element) => element.classList.contains("folder-2-view")), false);
    assert.equal(
      await page.evaluate(() => document.dispatchEvent(
        new KeyboardEvent("keydown", { key: "ArrowRight", cancelable: true }),
      )),
      true,
      "Folder 2 keyboard handling must stop after changing views",
    );
  } finally {
    if (browser) await browser.close();
    await server.close();
  }
});
