import {
  useCallback,
  useEffect,
  useId,
  useRef,
  type KeyboardEvent,
  type MouseEvent,
} from "react";

/** Items a keyboard can reach inside a menu or a group of choices. */
const ITEMS = '[data-menu-item]:not(:disabled):not([aria-disabled="true"])';

export function menuItems(container: Element | null): HTMLElement[] {
  return container ? [...container.querySelectorAll<HTMLElement>(ITEMS)] : [];
}

export type MenuFocusTarget = "first" | "last" | "checked";

export function focusMenuItem(
  container: Element | null,
  target: MenuFocusTarget,
) {
  const items = menuItems(container);
  const item =
    target === "last"
      ? items.at(-1)
      : target === "checked"
        ? (items.find((i) => i.getAttribute("aria-checked") === "true") ??
          items[0])
        : items[0];
  item?.focus();
}

/**
 * Arrow keys, Home and End move the focus between the items of the element
 * that received the event, wrapping at both ends. Returns true when handled.
 */
export function moveMenuFocus(event: KeyboardEvent<HTMLElement>): boolean {
  const items = menuItems(event.currentTarget);
  if (!items.length) return false;
  const index = items.indexOf(document.activeElement as HTMLElement);
  const next =
    event.key === "ArrowDown" || event.key === "ArrowRight"
      ? (index + 1) % items.length
      : event.key === "ArrowUp" || event.key === "ArrowLeft"
        ? (index - 1 + items.length) % items.length
        : event.key === "Home"
          ? 0
          : event.key === "End"
            ? items.length - 1
            : -1;
  if (next < 0) return false;
  event.preventDefault();
  items[next]!.focus();
  return true;
}

/**
 * WAI-ARIA menu button: the trigger opens with click, Enter, Space or the
 * arrows; inside, arrows, Home and End move; Escape closes and gives the focus
 * back to the trigger; Tab or a press outside closes. The styling stays the
 * caller's, so animated menus keep their look.
 */
export function useMenuButton(open: boolean, setOpen: (open: boolean) => void) {
  const id = useId();
  const triggerId = `${id}-trigger`;
  const menuId = `${id}-menu`;
  const pending = useRef<MenuFocusTarget | null>(null);
  const menu = useCallback(() => document.getElementById(menuId), [menuId]);
  const trigger = useCallback(
    () => document.getElementById(triggerId),
    [triggerId],
  );
  const close = useCallback(
    (returnFocus: boolean) => {
      setOpen(false);
      if (returnFocus) trigger()?.focus();
    },
    [setOpen, trigger],
  );
  useEffect(() => {
    if (!open) return;
    if (pending.current) {
      focusMenuItem(menu(), pending.current);
      pending.current = null;
    }
    const away = (event: PointerEvent) => {
      const target = event.target as Node;
      if (!menu()?.contains(target) && !trigger()?.contains(target))
        setOpen(false);
    };
    window.addEventListener("pointerdown", away, true);
    return () => window.removeEventListener("pointerdown", away, true);
  }, [open, setOpen, menu, trigger]);
  function openWith(target: MenuFocusTarget) {
    if (open) focusMenuItem(menu(), target);
    else {
      pending.current = target;
      setOpen(true);
    }
  }
  return {
    close,
    triggerProps: {
      id: triggerId,
      "aria-haspopup": "menu" as const,
      "aria-expanded": open,
      "aria-controls": open ? menuId : undefined,
      onClick: (event: MouseEvent<HTMLElement>) => {
        if (open) close(false);
        // detail is 0 for Enter and Space: the keyboard goes into the menu.
        else if (event.detail === 0) openWith("checked");
        else setOpen(true);
      },
      onKeyDown: (event: KeyboardEvent<HTMLElement>) => {
        if (event.key === "ArrowDown" || event.key === "ArrowUp") {
          event.preventDefault();
          openWith(event.key === "ArrowUp" ? "last" : "checked");
        } else if (event.key === "Escape" && open) {
          event.preventDefault();
          event.stopPropagation();
          close(true);
        }
      },
    },
    menuProps: {
      id: menuId,
      role: "menu" as const,
      "aria-labelledby": triggerId,
      onKeyDown: (event: KeyboardEvent<HTMLElement>) => {
        if (event.key === "Escape") {
          event.preventDefault();
          event.stopPropagation();
          close(true);
        } else if (event.key === "Tab") close(false);
        else moveMenuFocus(event);
      },
    },
  };
}
