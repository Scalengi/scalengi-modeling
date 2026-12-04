import { test, expect, type Page } from "@playwright/test";

async function openLibrary(page: Page) {
  await page.goto("/");
  await page.getByRole("button", { name: "Bibliothèque", exact: true }).click();
  const trigger = page.getByRole("button", {
    name: "Choisir une bibliothèque",
  });
  await expect(trigger).toBeEnabled();
  return trigger;
}

test("library switcher follows the menu button pattern from the keyboard", async ({
  page,
}) => {
  const trigger = await openLibrary(page);
  await expect(trigger).toHaveAttribute("aria-haspopup", "menu");
  await expect(trigger).toHaveAttribute("aria-expanded", "false");

  // ArrowDown opens and focuses the active library.
  await trigger.focus();
  await page.keyboard.press("ArrowDown");
  const menu = page.getByRole("menu", { name: "Choisir une bibliothèque" });
  await expect(menu).toBeVisible();
  await expect(trigger).toHaveAttribute("aria-expanded", "true");
  const items = menu.getByRole("menuitemradio");
  const count = await items.count();
  expect(count).toBeGreaterThan(1);
  const checked = menu.locator('[role="menuitemradio"][aria-checked="true"]');
  await expect(checked).toHaveCount(1);
  await expect(checked).toBeFocused();

  // Arrows wrap, Home and End reach the ends.
  await page.keyboard.press("End");
  await expect(items.last()).toBeFocused();
  await page.keyboard.press("ArrowDown");
  await expect(items.first()).toBeFocused();
  await page.keyboard.press("ArrowUp");
  await expect(items.last()).toBeFocused();
  await page.keyboard.press("Home");
  await expect(items.first()).toBeFocused();

  // Escape closes and gives the focus back to the trigger.
  await page.keyboard.press("Escape");
  await expect(menu).toHaveCount(0);
  await expect(trigger).toHaveAttribute("aria-expanded", "false");
  await expect(trigger).toBeFocused();

  // Enter opens on the active library; Enter on another one selects it.
  await page.keyboard.press("Enter");
  await expect(checked).toBeFocused();
  const target = items.last();
  const name = (await target.textContent())!.trim();
  await page.keyboard.press("End");
  await page.keyboard.press("Enter");
  await expect(menu).toHaveCount(0);
  await expect(trigger).toBeFocused();
  await expect(trigger).toContainText(name);

  // ArrowUp opens on the last item; Tab closes without trapping the focus.
  await page.keyboard.press("ArrowUp");
  await expect(items.last()).toBeFocused();
  await page.keyboard.press("Tab");
  await expect(menu).toHaveCount(0);
});

test("library switcher closes on a press outside and keeps the editor usable", async ({
  page,
}) => {
  const trigger = await openLibrary(page);
  await trigger.click();
  const menu = page.getByRole("menu", { name: "Choisir une bibliothèque" });
  await expect(menu).toBeVisible();
  await page.locator(".react-flow__pane").click({ position: { x: 20, y: 20 } });
  await expect(menu).toHaveCount(0);
  await expect(trigger).toHaveAttribute("aria-expanded", "false");
  await trigger.click();
  await expect(menu).toBeVisible();
  await trigger.click();
  await expect(menu).toHaveCount(0);
});
