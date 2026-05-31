fetch(`${import.meta.env.BASE_URL}data/shaders.json`)
  .then((res) => res.json())
  .then((shaders) => {
    const gallery = document.getElementById("gallery");

    shaders.forEach((shader) => {
      const card = document.createElement("div");

      card.innerHTML = `
        <img src="${import.meta.env.BASE_URL}${shader.image}" width="220">
        <p>${shader.title}</p>
      `;

      card.style.cursor = "pointer";

      card.onclick = () => {
        window.location.href = `${import.meta.env.BASE_URL}viewer.html?shader=${shader.file}`;
      };

      gallery.appendChild(card);
    });
  });
