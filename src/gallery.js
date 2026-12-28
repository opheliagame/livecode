import { createYearWaveform, yearScrubLayout } from "./year-waveform.js";

fetch(`${import.meta.env.BASE_URL}data/shaders.json`)
  .then((res) => res.json())
  .then((shaders) => {
    const themeToggle = document.getElementById("theme-toggle");
    const themeStorageKey = "signal-garden-theme";
    let currentTheme = "light";

    try {
      const savedTheme = localStorage.getItem(themeStorageKey);
      if (savedTheme === "light" || savedTheme === "dark") {
        currentTheme = savedTheme;
      } else if (window.matchMedia("(prefers-color-scheme: dark)").matches) {
        currentTheme = "dark";
      }
    } catch (error) {
      console.warn("Unable to read the saved theme:", error);
    }

    function updateTheme(theme) {
      currentTheme = theme;
      document.documentElement.dataset.theme = theme;
      const nextTheme = theme === "dark" ? "light" : "dark";
      themeToggle.textContent = nextTheme === "dark" ? "Dark" : "Light";
      themeToggle.setAttribute(
        "aria-label",
        `Switch to ${nextTheme} theme`,
      );
      themeToggle.setAttribute("aria-pressed", String(theme === "dark"));
    }

    themeToggle.addEventListener("click", () => {
      const nextTheme = currentTheme === "dark" ? "light" : "dark";
      updateTheme(nextTheme);
      try {
        localStorage.setItem(themeStorageKey, nextTheme);
      } catch (error) {
        console.warn("Unable to save the theme:", error);
      }
    });

    updateTheme(currentTheme);

    const gallery = document.getElementById("gallery");
    const galleryCount = document.getElementById("gallery-count");
    const sortButtons = [...document.querySelectorAll(".sort-button")];
    const viewButtons = [...document.querySelectorAll(".view-button")];
    const layouts = [
      "feature",
      "small",
      "tall",
      "medium",
      "wide",
      "small",
      "medium",
      "tall",
      "small",
      "wide",
    ];
    const tilts = ["-0.35deg", "0.25deg", "0.4deg", "-0.2deg", "0.15deg"];
    const iconSize = 88;
    const viewStorageKey = "signal-garden-gallery-view";

    galleryCount.textContent = `${shaders.length} studies`;
    let currentView = "icons";
    let currentSortOrder = "desc";
    let navigateFolder2 = null;
    let redrawFolder2 = null;

    document.addEventListener("keydown", (event) => {
      if (navigateFolder2) navigateFolder2(event);
    });

    try {
      const savedView = localStorage.getItem(viewStorageKey);
      if (savedView !== null) {
        if (viewButtons.some((button) => button.dataset.galleryView === savedView)) {
          currentView = savedView;
        } else {
          console.warn("Ignoring unrecognized saved gallery view:", savedView);
        }
      }
    } catch (error) {
      console.warn("Unable to read the saved gallery view:", error);
    }

    function updateViewButtons() {
      viewButtons.forEach((button) => {
        button.setAttribute(
          "aria-pressed",
          String(button.dataset.galleryView === currentView),
        );
      });
    }

    function renderGallery(order, view) {
      navigateFolder2 = null;
      redrawFolder2 = null;
      const sortedShaders = [...shaders].sort((a, b) => {
        const difference = Date.parse(a.createdAt) - Date.parse(b.createdAt);
        return order === "desc" ? -difference : difference;
      });

      gallery.classList.toggle("gallery--icons", view === "icons");
      gallery.classList.toggle("gallery--icons-2", view === "icons-2");
      gallery.classList.toggle("gallery--folder", view === "folder");
      gallery.classList.toggle("gallery--folder-2", view === "folder-2");
      document.body.classList.toggle(
        "folder-view",
        view === "folder" || view === "folder-2",
      );
      document.body.classList.toggle("folder-2-view", view === "folder-2");
      gallery.replaceChildren();

      function shaderHref(shader) {
        return shader.format === "glsl"
          ? `${import.meta.env.BASE_URL}viewer.html?shader=${shader.file}`
          : `${import.meta.env.BASE_URL}${shader.path}`;
      }

      function shaderImageAlt(shader) {
        return `${shader.title} ${shader.format} experiment`;
      }

      function createCard(shader, index) {
        const isShader = shader.format === "glsl";
        const card = document.createElement("a");
        const image = document.createElement("img");
        const caption = document.createElement("span");
        const title = document.createElement("span");
        const category = document.createElement("span");

        card.className =
          view === "icons-2"
            ? "gallery-card gallery-card--icon"
            : `gallery-card gallery-card--${layouts[index % layouts.length]}`;
        if (view === "postcard") {
          card.style.setProperty("--tilt", tilts[index % tilts.length]);
        }
        card.setAttribute("aria-label", shader.title);
        card.href = shaderHref(shader);
        image.src = `${import.meta.env.BASE_URL}${shader.image}`;
        image.alt = shaderImageAlt(shader);
        image.loading = "lazy";
        image.decoding = "async";

        caption.className = "card-caption";
        title.className = "card-title";
        title.textContent = shader.title;
        category.className = "card-category";
        category.textContent = isShader ? shader.file.split("/")[0] : shader.format;

        caption.append(title, category);
        card.append(image, caption);
        return card;
      }

      if (view === "folder" && sortedShaders.length > 0) {
        const list = document.createElement("div");
        const preview = document.createElement("a");
        const image = document.createElement("img");
        list.className = "folder-list";
        list.setAttribute("aria-label", "Experiment dates");
        preview.className = "folder-preview";
        image.decoding = "async";
        preview.appendChild(image);

        function selectShader(shader, button) {
          list.querySelectorAll(".folder-date").forEach((dateButton) => {
            dateButton.setAttribute("aria-pressed", String(dateButton === button));
          });
          preview.href = shaderHref(shader);
          preview.setAttribute("aria-label", `Open ${shader.title}`);
          image.src = `${import.meta.env.BASE_URL}${shader.image}`;
          image.alt = shaderImageAlt(shader);
        }

        const years = new Map();
        const monthFormatter = new Intl.DateTimeFormat("en", {
          month: "long",
          timeZone: "UTC",
        });

        function createFolderGroup(className, label) {
          const group = document.createElement("details");
          const heading = document.createElement("summary");
          group.className = className;
          heading.textContent = label;
          heading.addEventListener("pointerenter", (event) => {
            if (event.pointerType !== "touch") {
              group.open = !group.open;
            }
          });
          group.appendChild(heading);
          return group;
        }

        sortedShaders.forEach((shader) => {
          const date = new Date(shader.createdAt);
          const validDate = !Number.isNaN(date.getTime());
          const dateLabel = validDate ? date.toISOString().slice(0, 10) : "Undated";
          const year = validDate ? dateLabel.slice(0, 4) : "Undated";
          const month = validDate ? dateLabel.slice(5, 7) : null;

          if (!years.has(year)) {
            const group = createFolderGroup("folder-year", year);
            list.appendChild(group);
            years.set(year, { group, months: new Map() });
          }

          const yearGroup = years.get(year);
          let container = yearGroup.group;
          if (month !== null) {
            if (!yearGroup.months.has(month)) {
              const group = createFolderGroup("folder-month", monthFormatter.format(date));
              yearGroup.group.appendChild(group);
              yearGroup.months.set(month, group);
            }
            container = yearGroup.months.get(month);
          }

          const button = document.createElement("button");
          button.className = "folder-date";
          button.type = "button";
          button.textContent = dateLabel;
          button.setAttribute("aria-label", `${dateLabel}: ${shader.title}`);
          button.setAttribute("aria-pressed", "false");
          button.addEventListener("pointerenter", () => selectShader(shader, button));
          button.addEventListener("focus", () => selectShader(shader, button));
          button.addEventListener("click", () => selectShader(shader, button));
          container.appendChild(button);
        });

        gallery.append(list, preview);
        selectShader(sortedShaders[0], list.querySelector(".folder-date"));
      } else if (view === "folder-2" && sortedShaders.length > 0) {
        const backdrop = document.createElement("img");
        const preview = document.createElement("a");
        const image = document.createElement("img");
        const rightPreview = document.createElement("a");
        const rightImage = document.createElement("img");
        const caption = document.createElement("span");
        const scrubber = document.createElement("div");
        const hint = document.createElement("p");
        const status = document.createElement("p");
        const groups = new Map();
        const yearControls = [];
        let activeYear = 0;
        let scrollDrag = null;
        backdrop.className = "folder-2-backdrop";
        backdrop.src = `${import.meta.env.BASE_URL}${sortedShaders[0].image}`;
        backdrop.alt = "";
        preview.className = "folder-2-preview";
        rightPreview.className = "folder-2-preview folder-2-preview--right";
        image.decoding = "async";
        rightImage.decoding = "async";
        caption.className = "folder-2-caption";
        scrubber.className = "folder-2-scrubber";
        scrubber.tabIndex = 0;
        scrubber.setAttribute("role", "group");
        scrubber.setAttribute("aria-label", "Browse studies by year");
        scrubber.addEventListener("pointerdown", (event) => {
          if (event.button !== 0 ||
              event.clientX < scrubber.getBoundingClientRect().right - 24) return;
          // Touch hit testing can retarget the narrow gutter to a neighboring year.
          event.stopPropagation();
          scrollDrag = { y: event.clientY, top: scrubber.scrollTop };
          scrubber.setPointerCapture(event.pointerId);
        }, { capture: true });
        scrubber.addEventListener("pointermove", (event) => {
          if (scrollDrag && scrubber.hasPointerCapture(event.pointerId)) {
            scrubber.scrollTop = scrollDrag.top + scrollDrag.y - event.clientY;
          }
        });
        scrubber.addEventListener("pointerup", () => { scrollDrag = null; });
        scrubber.addEventListener("pointercancel", () => { scrollDrag = null; });
        hint.id = "folder-2-hint";
        hint.className = "folder-2-hint";
        for (const instruction of [
          "Slide through a year's color waveform to browse its images.",
          "Left / Up: previous image. Right / Down: next image.",
          "Home / End: first / last in year. Tap either image to open.",
        ]) {
          const line = document.createElement("span");
          line.textContent = instruction;
          hint.appendChild(line);
        }
        status.className = "folder-2-status";
        status.setAttribute("role", "status");
        preview.append(image, caption);
        rightPreview.appendChild(rightImage);

        function selectShader(shader) {
          const src = `${import.meta.env.BASE_URL}${shader.image}`;
          for (const link of [preview, rightPreview]) {
            link.href = shaderHref(shader);
            link.setAttribute("aria-label", `Open ${shader.title}`);
          }
          for (const selectedImage of [image, rightImage, backdrop]) {
            if (selectedImage.getAttribute("src") !== src) selectedImage.src = src;
          }
          image.alt = rightImage.alt = shaderImageAlt(shader);
          const date = new Date(shader.createdAt);
          const dateLabel = Number.isNaN(date.getTime())
            ? "Undated"
            : date.toISOString().slice(0, 10);
          caption.textContent = `${dateLabel} / ${shader.title} / Open`;
        }

        sortedShaders.forEach((shader) => {
          const date = new Date(shader.createdAt);
          const year = Number.isNaN(date.getTime())
            ? "Undated"
            : String(date.getUTCFullYear());
          if (!groups.has(year)) {
            groups.set(year, []);
          }
          groups.get(year).push(shader);
        });

        groups.forEach((yearShaders, year) => {
          const tile = document.createElement("div");
          const waveform = createYearWaveform(yearShaders);
          const label = document.createElement("span");
          const yearIndex = yearControls.length;
          let selectedIndex = 0;
          tile.className = "folder-2-year";
          tile.tabIndex = 0;
          tile.setAttribute("role", "slider");
          tile.setAttribute("aria-label", `${year} studies`);
          tile.setAttribute("aria-describedby", hint.id);
          tile.setAttribute("aria-valuemin", "1");
          tile.setAttribute("aria-valuemax", String(yearShaders.length));
          label.textContent = year;
          label.setAttribute("aria-hidden", "true");
          tile.append(waveform.canvas, label);

          function updateMarker() {
            const bounds = tile.getBoundingClientRect();
            const { columns, rows } = yearScrubLayout(yearShaders.length, bounds.width, bounds.height);
            tile.style.setProperty("--scrub-x", `${selectedIndex % columns / columns * 100}%`);
            tile.style.setProperty("--scrub-y", `${Math.floor(selectedIndex / columns) / rows * 100}%`);
            tile.style.setProperty("--scrub-height", `${100 / rows}%`);
          }

          function selectIndex(index, showPreview = true) {
            selectedIndex = index;
            const shader = yearShaders[index];
            tile.setAttribute("aria-valuenow", String(index + 1));
            tile.setAttribute(
              "aria-valuetext",
              `${shader.title}, ${index + 1} of ${yearShaders.length}`,
            );
            if (showPreview) {
              activeYear = yearIndex;
              for (const control of yearControls) {
                control.tile.classList.toggle("is-active", control.tile === tile);
              }
              status.textContent = `${year} / Image ${index + 1} of ${yearShaders.length}`;
              updateMarker();
              selectShader(shader);
            }
          }

          function scrub(event) {
            const bounds = tile.getBoundingClientRect();
            // A two-dimensional map keeps dense years reachable without expanding.
            const { columns, rows } = yearScrubLayout(yearShaders.length, bounds.width, bounds.height);
            const x = Math.max(0, Math.min(1, (event.clientX - bounds.left) / bounds.width));
            const y = Math.max(0, Math.min(1, (event.clientY - bounds.top) / bounds.height));
            const column = Math.min(columns - 1, Math.floor(x * columns));
            const row = Math.min(rows - 1, Math.floor(y * rows));
            selectIndex(Math.min(yearShaders.length - 1, row * columns + column));
          }

          tile.addEventListener("pointerdown", (event) => {
            if (event.button !== 0) return;
            tile.focus({ preventScroll: true });
            tile.setPointerCapture(event.pointerId);
            scrub(event);
          });
          tile.addEventListener("pointermove", (event) => {
            if (event.pointerType === "mouse" || tile.hasPointerCapture(event.pointerId)) {
              scrub(event);
            }
          });
          tile.addEventListener("pointerenter", (event) => {
            if (event.pointerType === "mouse") scrub(event);
          });
          tile.addEventListener("focus", () => selectIndex(selectedIndex));
          yearControls.push({
            tile,
            count: yearShaders.length,
            getIndex: () => selectedIndex,
            selectIndex,
            waveform,
            updateMarker,
          });
          selectIndex(0, false);
          scrubber.appendChild(tile);
        });

        navigateFolder2 = (event) => {
          if (
            event.defaultPrevented || event.altKey || event.ctrlKey || event.metaKey ||
            (event.target instanceof Element &&
              event.target.closest("input, textarea, select, [contenteditable]:not([contenteditable='false'])"))
          ) {
            return;
          }
          let yearIndex = activeYear;
          let index = yearControls[yearIndex].getIndex();
          if (event.key === "ArrowRight" || event.key === "ArrowDown") {
            index += 1;
            if (index >= yearControls[yearIndex].count) {
              if (yearIndex < yearControls.length - 1) {
                yearIndex += 1;
                index = 0;
              } else {
                index = yearControls[yearIndex].count - 1;
              }
            }
          } else if (event.key === "ArrowLeft" || event.key === "ArrowUp") {
            index -= 1;
            if (index < 0) {
              if (yearIndex > 0) yearIndex -= 1;
              index = activeYear === yearIndex ? 0 : yearControls[yearIndex].count - 1;
            }
          } else if (event.key === "Home") {
            index = 0;
          } else if (event.key === "End") {
            index = yearControls[yearIndex].count - 1;
          } else {
            return;
          }
          event.preventDefault();
          yearControls[yearIndex].selectIndex(index);
          yearControls[yearIndex].tile.scrollIntoView({ block: "nearest", inline: "nearest" });
        };

        gallery.append(backdrop, preview, rightPreview, scrubber, status, hint);
        redrawFolder2 = () => {
          yearControls.forEach((control) => {
            control.waveform.redraw();
            control.updateMarker();
          });
        };
        redrawFolder2();
        yearControls.forEach((control) => control.waveform.load());
        yearControls[0].selectIndex(0);
      } else if (view === "icons-2") {
        const groups = new Map();
        sortedShaders.forEach((shader) => {
          const date = new Date(shader.createdAt);
          const year = Number.isNaN(date.getTime())
            ? "Undated"
            : String(date.getUTCFullYear());
          if (!groups.has(year)) {
            groups.set(year, []);
          }
          groups.get(year).push(shader);
        });

        groups.forEach((yearShaders, year) => {
          const group = document.createElement("section");
          const heading = document.createElement("h2");
          const grid = document.createElement("div");
          group.className = "icon-year-group";
          heading.className = "icon-year-heading";
          heading.textContent = year;
          grid.className = "icon-year-grid";
          yearShaders.forEach((shader, index) => {
            grid.appendChild(createCard(shader, index));
          });
          group.append(heading, grid);
          gallery.appendChild(group);
        });
      } else {
        sortedShaders.forEach((shader, index) => {
          gallery.appendChild(createCard(shader, index));
        });
      }

      layoutIcon2Groups();
    }

    function layoutIcon2Groups() {
      if (currentView !== "icons-2") {
        return;
      }

      gallery.querySelectorAll(".icon-year-grid").forEach((grid) => {
        const columns = Math.max(
          1,
          Math.floor(grid.clientWidth / iconSize),
        );
        const rows = Math.ceil((2 * grid.childElementCount - 1) / columns);
        grid.style.setProperty("--icon-row-count", rows);

        let column = 0;
        let row = 0;
        [...grid.children].forEach((card) => {
          while (row >= rows) {
            column += 1;
            row = column % 2;
          }
          card.style.gridColumn = column + 1;
          card.style.gridRow = row + 1;
          row += 2;
        });
      });
    }

    window.addEventListener("resize", () => {
      layoutIcon2Groups();
      if (redrawFolder2) redrawFolder2();
    });

    sortButtons.forEach((button) => {
      button.addEventListener("click", () => {
        currentSortOrder = button.dataset.sortOrder;

        sortButtons.forEach((sortButton) => {
          sortButton.setAttribute("aria-pressed", String(sortButton === button));
        });

        renderGallery(currentSortOrder, currentView);
      });
    });

    viewButtons.forEach((button) => {
      button.addEventListener("click", () => {
        currentView = button.dataset.galleryView;

        try {
          localStorage.setItem(viewStorageKey, currentView);
        } catch (error) {
          console.warn("Unable to save the gallery view:", error);
        }

        updateViewButtons();
        renderGallery(currentSortOrder, currentView);
      });
    });

    updateViewButtons();
    renderGallery(currentSortOrder, currentView);
  });
