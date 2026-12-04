export type DiagnosticParams = Readonly<Record<string, string | number>>;

/**
 * A refusal or a warning the user may read. `code` is stable across versions
 * and is the translation key; `message` is the French default text, already
 * filled with `params`; `params` fill the `{name}` slots of translations.
 */
export type ModelingDiagnostic = {
  readonly code: string;
  readonly message: string;
  readonly params: DiagnosticParams;
};

/** Replaces `{name}` with `params.name`; unknown slots stay as written. */
export function fillTemplate(
  template: string,
  params: DiagnosticParams = {},
): string {
  return template.replace(/\{([^{}]+)\}/g, (slot, name: string) =>
    Object.hasOwn(params, name) ? String(params[name]) : slot,
  );
}

export function diagnostic(
  code: string,
  template: string,
  params: DiagnosticParams = {},
): ModelingDiagnostic {
  return { code, message: fillTemplate(template, params), params };
}

/** Error thrown by the engine and the codecs; its message stays the French default. */
export class ModelingError extends Error implements ModelingDiagnostic {
  readonly code: string;
  readonly params: DiagnosticParams;
  constructor(code: string, template: string, params: DiagnosticParams = {}) {
    super(fillTemplate(template, params));
    this.name = "ModelingError";
    this.code = code;
    this.params = params;
  }
}

export function isModelingDiagnostic(
  value: unknown,
): value is ModelingDiagnostic {
  return (
    typeof value === "object" &&
    value !== null &&
    typeof (value as ModelingDiagnostic).code === "string" &&
    typeof (value as ModelingDiagnostic).message === "string" &&
    typeof (value as ModelingDiagnostic).params === "object"
  );
}

/** Same code and same filled message count once, in first-seen order. */
export function uniqueDiagnostics(
  values: Iterable<ModelingDiagnostic>,
): ModelingDiagnostic[] {
  const seen = new Map<string, ModelingDiagnostic>();
  for (const value of values)
    if (!seen.has(value.code + "\n" + value.message))
      seen.set(value.code + "\n" + value.message, value);
  return [...seen.values()];
}
