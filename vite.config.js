import { defineConfig } from "vite";
import glsl from "vite-plugin-glsl";
import { fileURLToPath } from "node:url";

export default defineConfig({
  base: "/livecode/",
  plugins: [glsl()],
  build: {
    rollupOptions: {
      input: {
        main: fileURLToPath(new URL("./index.html", import.meta.url)),
        viewer: fileURLToPath(new URL("./viewer.html", import.meta.url)),
      },
    },
  },
});
