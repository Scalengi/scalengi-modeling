import { createContext, useContext, useMemo, type ReactNode } from "react";
import { isModelingDiagnostic } from "@scalengi/modeling-core";
import { messages as english } from "./locales/en.js";
import { messages as spanish } from "./locales/es.js";
import { messages as german } from "./locales/de.js";
import { diagnostics as englishDiagnostics } from "./locales/diagnostics.en.js";
import { diagnostics as spanishDiagnostics } from "./locales/diagnostics.es.js";
import { diagnostics as germanDiagnostics } from "./locales/diagnostics.de.js";

export type ModelingLocale = "fr" | "en" | "es" | "de";
/**
 * Interface labels are keyed by their original French text. Engine and codec
 * diagnostics are keyed by their stable code (`core.invalid-position`), with
 * `{name}` slots filled from the diagnostic params. Document content is never
 * translated.
 */
export type ModelingMessages = Readonly<Record<string, string>>;
export type ModelingLocaleOptions = {
  /** Controlled by the host; regional tags such as en-GB, es-MX and de-AT are accepted. Default: fr. */
  locale?: string;
  /** Optional translations for custom pack metadata or message overrides in the active language. */
  messages?: ModelingMessages;
};
export const modelingLocales = [
  { code: "fr", label: "Français" },
  { code: "en", label: "English" },
  { code: "es", label: "Español" },
  { code: "de", label: "Deutsch" },
] as const;
export function resolveModelingLocale(locale = "fr"): ModelingLocale {
  const language = locale.toLowerCase().split(/[-_]/)[0];
  return language === "en" || language === "es" || language === "de"
    ? language
    : "fr";
}
export type ModelingTranslator = (
  message: string,
  values?: Readonly<Record<string, string | number>>,
) => string;
const catalogs: Record<ModelingLocale, ModelingMessages> = {
  fr: {},
  en: { ...english, ...englishDiagnostics },
  es: { ...spanish, ...spanishDiagnostics },
  de: { ...german, ...germanDiagnostics },
};
const escape = (value: string) => value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
/** Pure translator, usable outside React for codec diagnostics or host-owned menus. */
export function createModelingTranslator(
  locale = "fr",
  overrides: ModelingMessages = {},
): ModelingTranslator {
  const messages = { ...catalogs[resolveModelingLocale(locale)], ...overrides };
  const patterns = Object.entries(messages)
    .filter(([key]) => key.includes("{0}"))
    .map(([key, value]) => {
      const slots: string[] = [];
      const pattern = key
        .split(/(\{\d+\})/)
        .map((part) =>
          /^\{\d+\}$/.test(part)
            ? (slots.push(part.slice(1, -1)), "(.+?)")
            : escape(part),
        )
        .join("");
      return { regex: new RegExp(`^${pattern}$`, "s"), slots, value };
    });
  const prefixes = Object.entries(messages).filter(([key]) =>
    key.endsWith(":"),
  );
  return (message, values) => {
    let result = Object.hasOwn(messages, message)
      ? messages[message]
      : undefined;
    if (result === undefined) {
      for (const { regex, slots, value } of patterns) {
        const match = regex.exec(message);
        if (match) {
          result = value.replace(
            /\{(\d+)\}/g,
            (token, slot) => match[slots.indexOf(slot) + 1] ?? token,
          );
          break;
        }
      }
    }
    if (result === undefined) {
      const prefix = prefixes.find(([key]) => message.startsWith(key + " "));
      if (prefix) result = prefix[1] + message.slice(prefix[0].length);
    }
    return (result ?? message).replace(/\{([^{}]+)\}/g, (token, key) =>
      values && Object.hasOwn(values, key) ? String(values[key]) : token,
    );
  };
}
/**
 * Text of an engine or codec diagnostic, a ModelingError or a codec warning,
 * in the active language. Without a translation for its code, the French
 * default message is shown. Any other value shows the translated fallback.
 */
export function translateDiagnostic(
  t: ModelingTranslator,
  value: unknown,
  fallback = "Action impossible",
): string {
  if (isModelingDiagnostic(value)) {
    const text = t(value.code, value.params);
    return text === value.code ? value.message : text;
  }
  if (value instanceof Error) return t(value.message);
  return t(fallback);
}
const Context = createContext({
  locale: "fr" as ModelingLocale,
  t: createModelingTranslator(),
});
/** Also supports standalone property panels and controls outside DiagramProvider. */
export function ModelingLocaleProvider({
  locale,
  messages,
  children,
}: ModelingLocaleOptions & { children: ReactNode }) {
  const inherited = useContext(Context);
  const language =
    locale === undefined ? inherited.locale : resolveModelingLocale(locale);
  const value = useMemo(
    () => ({
      locale: language,
      t:
        locale === undefined && messages === undefined
          ? inherited.t
          : createModelingTranslator(language, messages),
    }),
    [language, locale, messages, inherited.t],
  );
  return <Context.Provider value={value}>{children}</Context.Provider>;
}
export function useModelingLocale() {
  return useContext(Context);
}
