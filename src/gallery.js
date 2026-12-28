fetch(`${import.meta.env.BASE_URL}data/shaders.json`)
  .then((res) => res.json())
  .then((shaders) => {
    const gallery = document.getElementById("gallery");
    const galleryCount = document.getElementById("gallery-count");
    const sortButtons = [...document.querySelectorAll(".sort-button")];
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

    galleryCount.textContent = `${shaders.length} studies`;

    function renderGallery(order) {
      const sortedShaders = [...shaders].sort((a, b) => {
        const difference = Date.parse(a.createdAt) - Date.parse(b.createdAt);
        return order === "desc" ? -difference : difference;
      });

      gallery.replaceChildren();

      sortedShaders.forEach((shader, index) => {
        const card = document.createElement("a");
        const image = document.createElement("img");
        const caption = document.createElement("span");
        const title = document.createElement("span");
        const category = document.createElement("span");

        card.className = `gallery-card gallery-card--${layouts[index % layouts.length]}`;
        card.style.setProperty("--tilt", tilts[index % tilts.length]);
        card.href = `${import.meta.env.BASE_URL}viewer.html?shader=${shader.file}`;
        image.src = `${import.meta.env.BASE_URL}${shader.image}`;
        image.alt = `${shader.title} shader experiment`;
        image.loading = "lazy";
        image.decoding = "async";

        caption.className = "card-caption";
        title.className = "card-title";
        title.textContent = shader.title;
        category.className = "card-category";
        category.textContent = shader.file.split("/")[0];

        caption.append(title, category);
        card.append(image, caption);
        gallery.appendChild(card);
      });
    }

    sortButtons.forEach((button) => {
      button.addEventListener("click", () => {
        const order = button.dataset.sortOrder;

        sortButtons.forEach((sortButton) => {
          sortButton.setAttribute("aria-pressed", String(sortButton === button));
        });

        renderGallery(order);
      });
    });

    renderGallery("desc");
  });
