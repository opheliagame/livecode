import { createViewer } from "./viewer.js";

const container = document.getElementById("app");

async function loadShader(name) {
  const res = await fetch(`/shaders/${name}`);
  const frag = await res.text();

  container.innerHTML = "";
  createViewer(container, frag);
}

loadShader("water.frag");
