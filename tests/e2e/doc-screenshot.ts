import { test } from "@playwright/test";

/**
 * Documentation captures go to the test output folder by default, so running
 * the suite never modifies tracked files. `pnpm docs:screenshots` sets
 * UPDATE_DOC_SCREENSHOTS=1 to refresh `docs/research/` on purpose.
 */
export function docScreenshot(name: string): string {
  return process.env.UPDATE_DOC_SCREENSHOTS === "1"
    ? `docs/research/${name}`
    : test.info().outputPath(name);
}
