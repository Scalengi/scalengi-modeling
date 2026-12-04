import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import { cpSync, readFileSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { join } from "node:path";

// Consume the built public package modules, exactly as an external host does.
export default defineConfig({
  plugins: [
    react(),
    {
      name: "scalengi-demo-license-notices",
      apply: "build",
      closeBundle() {
        const root = fileURLToPath(new URL("../../", import.meta.url));
        const output = fileURLToPath(new URL("./dist/", import.meta.url));
        for (const name of ["LICENSE", "NOTICE", "THIRD_PARTY_NOTICES.txt"])
          cpSync(join(root, name), join(output, name));
        cpSync(
          join(root, "licensing/AGPL-3.0-only.txt"),
          join(output, "LICENSE-AGPL-3.0.txt"),
        );
        const policy = JSON.parse(
          readFileSync(join(root, "licensing/policy.json"), "utf8"),
        );
        const { version } = JSON.parse(
          readFileSync(new URL("./package.json", import.meta.url), "utf8"),
        );
        writeFileSync(
          join(output, "release-license.json"),
          JSON.stringify(
            { ...policy, version, additionalUseGrant: "LICENSE" },
            null,
            2,
          ) + "\n",
        );
      },
    },
  ],
  base: "./",
  // One bundle on purpose: converters stay usable offline after the first load.
  // Its size is checked by scripts/check-demo-size.mjs instead of this warning.
  build: { chunkSizeWarningLimit: 1000 },
});
