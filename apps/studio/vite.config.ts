import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import { fileURLToPath } from "node:url";

// The harness follows package sources during development; packages still compile independently.
export default defineConfig({
  plugins: [react()],
  resolve: {
    alias: [
      {
        find: "@scalengi/modeling-react/style.css",
        replacement: fileURLToPath(
          new URL("../../packages/react/src/style.css", import.meta.url),
        ),
      },
      ...["core", "react", "libraries", "bpmn", "layout", "diagram-xml", "archimate", "uml"].map((name) => ({
        find: new RegExp(`^@scalengi/modeling-${name}$`),
        replacement: fileURLToPath(
          new URL(
            `../../packages/${name}/src/index.${name === "react" ? "tsx" : "ts"}`,
            import.meta.url,
          ),
        ),
      })),
    ],
  },
  server: { host: "127.0.0.1" },
});
