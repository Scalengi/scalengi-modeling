import { importDocument, type DiagramDocument } from "@scalengi/modeling-core";
import { registry } from "./document";

/**
 * The preview keeps one copy of the open document in this browser only. The
 * version in the key changes whenever the stored format does, so an older copy
 * is ignored rather than misread.
 */
export const AUTOSAVE_KEY = "scalengi-modeling-demo:document:v1";
/** Well under the usual per-site storage quota; larger documents are not kept. */
export const AUTOSAVE_MAX_CHARACTERS = 2_000_000;
export const AUTOSAVE_DELAY_MS = 400;

export type Restored =
  | { status: "restored"; document: DiagramDocument }
  | { status: "empty" | "unavailable" | "invalid" };

function storage(): Storage | null {
  try {
    return window.localStorage;
  } catch {
    return null;
  }
}

/** Reads the saved copy and checks it exactly like an imported file. */
export function restoreDocument(): Restored {
  const store = storage();
  if (!store) return { status: "unavailable" };
  let raw: string | null;
  try {
    raw = store.getItem(AUTOSAVE_KEY);
  } catch {
    return { status: "unavailable" };
  }
  if (raw === null) return { status: "empty" };
  try {
    if (raw.length > AUTOSAVE_MAX_CHARACTERS) throw new Error("too large");
    return { status: "restored", document: importDocument(raw, registry) };
  } catch {
    forgetDocument();
    return { status: "invalid" };
  }
}

/** Returns false when the copy could not be kept (no storage, full, too large). */
export function saveDocument(document: DiagramDocument): boolean {
  const store = storage();
  if (!store) return false;
  try {
    const raw = JSON.stringify(document);
    if (raw.length > AUTOSAVE_MAX_CHARACTERS) {
      store.removeItem(AUTOSAVE_KEY);
      return false;
    }
    store.setItem(AUTOSAVE_KEY, raw);
    return true;
  } catch {
    return false;
  }
}

export function forgetDocument() {
  try {
    storage()?.removeItem(AUTOSAVE_KEY);
  } catch {
    // Nothing to clear when storage is unavailable.
  }
}
