/**
 * Text notation of UML 2.5.1 features, as written in class compartments.
 *
 * Property (9.5.4): [visibility] ['/'] name [':' type] ['[' multiplicity ']']
 *   ['=' default] ['{' modifier {',' modifier} '}']
 * Operation (9.6.4): [visibility] name '(' [parameter {',' parameter}] ')'
 *   [':' return-type ['[' multiplicity ']']] ['{' property {',' property} '}']
 * Parameter: [direction] name ':' type ['[' multiplicity ']'] ['=' default]
 *
 * UML shows static features underlined and abstract operations in italics;
 * plain text cannot carry that, so the editing form accepts the leading
 * keywords `static` and `abstract`. They are removed from the drawn text.
 */
export type UmlVisibility = "public" | "private" | "protected" | "package";
export type UmlMultiplicity = { lower: number; upper: number | "*" };
export type UmlAttribute = {
  visibility?: UmlVisibility;
  isStatic: boolean;
  isDerived: boolean;
  name: string;
  type?: string;
  multiplicity?: UmlMultiplicity;
  defaultValue?: string;
  modifiers: string[];
};
export type UmlParameterDirection = "in" | "out" | "inout";
export type UmlParameter = {
  direction?: UmlParameterDirection;
  name: string;
  type?: string;
  multiplicity?: UmlMultiplicity;
  defaultValue?: string;
};
export type UmlOperation = {
  visibility?: UmlVisibility;
  isStatic: boolean;
  isAbstract: boolean;
  name: string;
  parameters: UmlParameter[];
  returnType?: string;
  returnMultiplicity?: UmlMultiplicity;
  modifiers: string[];
};

const MAX_LINES = 200;
const symbols: Record<string, UmlVisibility> = {
  "+": "public",
  "-": "private",
  "#": "protected",
  "~": "package",
};
export const umlVisibilitySymbol: Record<UmlVisibility, string> = {
  public: "+",
  private: "-",
  protected: "#",
  package: "~",
};
/** Names usable for a feature: no separator of the notation itself. */
const NAME = /^[^\s:()[\]{}=,]+(?: [^\s:()[\]{}=,]+)*$/u;

/** Non-empty lines of a compartment, bounded. */
export function umlLines(text: unknown): string[] {
  if (typeof text !== "string") return [];
  return text
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean)
    .slice(0, MAX_LINES);
}

export function parseUmlMultiplicity(
  text: string | undefined,
): UmlMultiplicity | undefined {
  const value = text?.trim();
  if (!value) return undefined;
  if (value === "*") return { lower: 0, upper: "*" };
  const match = /^(\d{1,9})(?:\s*\.\.\s*(\d{1,9}|\*))?$/.exec(value);
  if (!match) return undefined;
  const lower = Number(match[1]);
  const upper =
    match[2] === undefined ? lower : match[2] === "*" ? "*" : Number(match[2]);
  if (upper !== "*" && upper < lower) return undefined;
  return { lower, upper };
}

/** `0..*` is written `*`, equal bounds are written once (UML 7.5.4). */
export function formatUmlMultiplicity(value: UmlMultiplicity): string {
  if (value.upper === "*") return value.lower === 0 ? "*" : `${value.lower}..*`;
  return value.lower === value.upper
    ? String(value.lower)
    : `${value.lower}..${value.upper}`;
}

/** Splits on a separator outside (), [], {} and <>. */
function splitTop(text: string, separator: string): string[] {
  const parts: string[] = [];
  let depth = 0,
    start = 0;
  for (let i = 0; i < text.length; i++) {
    const c = text[i]!;
    if ("([{<".includes(c)) depth++;
    else if (")]}>".includes(c)) depth = Math.max(0, depth - 1);
    else if (c === separator && depth === 0) {
      parts.push(text.slice(start, i));
      start = i + 1;
    }
  }
  parts.push(text.slice(start));
  return parts.map((p) => p.trim());
}

/** Index of the first top-level occurrence of one of the characters. */
function findTop(text: string, chars: string, from = 0): number {
  let depth = 0;
  for (let i = from; i < text.length; i++) {
    const c = text[i]!;
    if (depth === 0 && chars.includes(c)) return i;
    if ("(<".includes(c)) depth++;
    else if (")>".includes(c)) depth = Math.max(0, depth - 1);
  }
  return -1;
}

function prefixes(line: string) {
  let rest = line;
  let isStatic = false,
    isAbstract = false;
  for (;;) {
    const match = /^(static|abstract)\s+/.exec(rest);
    if (!match) break;
    if (match[1] === "static") isStatic = true;
    else isAbstract = true;
    rest = rest.slice(match[0].length);
  }
  let visibility: UmlVisibility | undefined;
  const symbol = symbols[rest[0] ?? ""];
  if (symbol) {
    visibility = symbol;
    rest = rest.slice(1).trimStart();
  }
  return { rest, isStatic, isAbstract, visibility };
}

/** Trailing `{…}` modifiers, split on commas. */
function trailingModifiers(text: string): {
  rest: string;
  modifiers: string[];
} {
  const trimmed = text.trimEnd();
  if (!trimmed.endsWith("}")) return { rest: trimmed, modifiers: [] };
  const open = trimmed.lastIndexOf("{");
  if (open < 0) return { rest: trimmed, modifiers: [] };
  return {
    rest: trimmed.slice(0, open).trimEnd(),
    modifiers: splitTop(trimmed.slice(open + 1, -1), ",").filter(Boolean),
  };
}

/** `Type [mult] = default` after a name. Undefined when malformed. */
function typedTail(text: string) {
  let rest = text.trim();
  let type: string | undefined;
  let multiplicity: UmlMultiplicity | undefined;
  let defaultValue: string | undefined;
  const equals = findTop(rest, "=");
  if (equals >= 0) {
    defaultValue = rest.slice(equals + 1).trim();
    rest = rest.slice(0, equals).trim();
    if (!defaultValue) return undefined;
  }
  const bracket = findTop(rest, "[");
  if (bracket >= 0) {
    if (!rest.endsWith("]")) return undefined;
    multiplicity = parseUmlMultiplicity(rest.slice(bracket + 1, -1));
    if (!multiplicity) return undefined;
    rest = rest.slice(0, bracket).trim();
  }
  if (rest.startsWith(":")) {
    type = rest.slice(1).trim();
    if (!type || /^[:[=]/.test(type)) return undefined;
    rest = "";
  }
  if (rest) return undefined;
  return { type, multiplicity, defaultValue };
}

export function parseUmlAttribute(line: string): UmlAttribute | undefined {
  const head = prefixes(line.trim());
  if (head.isAbstract) return undefined;
  let rest = head.rest;
  let isDerived = false;
  if (rest.startsWith("/")) {
    isDerived = true;
    rest = rest.slice(1).trimStart();
  }
  const { rest: body, modifiers } = trailingModifiers(rest);
  const cut = findTop(body, ":[=");
  const name = (cut < 0 ? body : body.slice(0, cut)).trim();
  if (!NAME.test(name)) return undefined;
  const tail = typedTail(cut < 0 ? "" : body.slice(cut));
  if (!tail) return undefined;
  return {
    ...(head.visibility ? { visibility: head.visibility } : {}),
    isStatic: head.isStatic,
    isDerived,
    name,
    ...(tail.type ? { type: tail.type } : {}),
    ...(tail.multiplicity ? { multiplicity: tail.multiplicity } : {}),
    ...(tail.defaultValue ? { defaultValue: tail.defaultValue } : {}),
    modifiers,
  };
}

function typedText(
  type?: string,
  multiplicity?: UmlMultiplicity,
  defaultValue?: string,
) {
  return `${type ? ` : ${type}` : ""}${multiplicity ? ` [${formatUmlMultiplicity(multiplicity)}]` : ""}${defaultValue ? ` = ${defaultValue}` : ""}`;
}

/** Text of a property; `keywords: false` gives the drawn form without `static`. */
export function formatUmlAttribute(
  value: UmlAttribute,
  { keywords = true }: { keywords?: boolean } = {},
): string {
  return `${keywords && value.isStatic ? "static " : ""}${value.visibility ? umlVisibilitySymbol[value.visibility] : ""}${value.isDerived ? "/" : ""}${value.name}${typedText(value.type, value.multiplicity, value.defaultValue)}${value.modifiers.length ? ` {${value.modifiers.join(", ")}}` : ""}`;
}

function parseParameter(text: string): UmlParameter | undefined {
  let rest = text.trim();
  let direction: UmlParameterDirection | undefined;
  const match = /^(in|out|inout)\s+/.exec(rest);
  if (match) {
    direction = match[1] as UmlParameterDirection;
    rest = rest.slice(match[0].length);
  }
  const cut = findTop(rest, ":[=");
  const name = (cut < 0 ? rest : rest.slice(0, cut)).trim();
  if (!NAME.test(name)) return undefined;
  const tail = typedTail(cut < 0 ? "" : rest.slice(cut));
  if (!tail) return undefined;
  return {
    ...(direction ? { direction } : {}),
    name,
    ...(tail.type ? { type: tail.type } : {}),
    ...(tail.multiplicity ? { multiplicity: tail.multiplicity } : {}),
    ...(tail.defaultValue ? { defaultValue: tail.defaultValue } : {}),
  };
}

export function parseUmlOperation(line: string): UmlOperation | undefined {
  const head = prefixes(line.trim());
  const { rest: body, modifiers } = trailingModifiers(head.rest);
  const open = body.indexOf("(");
  if (open < 0) return undefined;
  const name = body.slice(0, open).trim();
  if (!NAME.test(name)) return undefined;
  let depth = 0,
    close = -1;
  for (let i = open; i < body.length; i++) {
    if (body[i] === "(") depth++;
    else if (body[i] === ")" && --depth === 0) {
      close = i;
      break;
    }
  }
  if (close < 0) return undefined;
  const inside = body.slice(open + 1, close).trim();
  const parameters: UmlParameter[] = [];
  if (inside)
    for (const part of splitTop(inside, ",")) {
      const parameter = parseParameter(part);
      if (!parameter) return undefined;
      parameters.push(parameter);
    }
  const after = body.slice(close + 1).trim();
  let returnType: string | undefined;
  let returnMultiplicity: UmlMultiplicity | undefined;
  if (after) {
    const tail = typedTail(after);
    if (!tail || !tail.type || tail.defaultValue) return undefined;
    returnType = tail.type;
    returnMultiplicity = tail.multiplicity;
  }
  return {
    ...(head.visibility ? { visibility: head.visibility } : {}),
    isStatic: head.isStatic,
    isAbstract: head.isAbstract,
    name,
    parameters,
    ...(returnType ? { returnType } : {}),
    ...(returnMultiplicity ? { returnMultiplicity } : {}),
    modifiers,
  };
}

export function formatUmlOperation(
  value: UmlOperation,
  { keywords = true }: { keywords?: boolean } = {},
): string {
  const parameters = value.parameters
    .map(
      (p) =>
        `${p.direction ? `${p.direction} ` : ""}${p.name}${typedText(p.type, p.multiplicity, p.defaultValue)}`,
    )
    .join(", ");
  return `${keywords && value.isAbstract ? "abstract " : ""}${keywords && value.isStatic ? "static " : ""}${value.visibility ? umlVisibilitySymbol[value.visibility] : ""}${value.name}(${parameters})${value.returnType ? typedText(value.returnType, value.returnMultiplicity) : ""}${value.modifiers.length ? ` {${value.modifiers.join(", ")}}` : ""}`;
}

/** Enumeration literal: a bare name. */
export function parseUmlLiteral(line: string): string | undefined {
  const name = line.trim();
  return NAME.test(name) ? name : undefined;
}

/** Association end name with an optional visibility symbol and `/` derived mark. */
export function parseUmlRole(text: string | undefined):
  | {
      visibility?: UmlVisibility;
      isDerived: boolean;
      name: string;
    }
  | undefined {
  const head = prefixes(text?.trim() ?? "");
  let rest = head.rest;
  if (!rest) return undefined;
  let isDerived = false;
  if (rest.startsWith("/")) {
    isDerived = true;
    rest = rest.slice(1).trimStart();
  }
  if (!NAME.test(rest)) return undefined;
  return {
    ...(head.visibility ? { visibility: head.visibility } : {}),
    isDerived,
    name: rest,
  };
}
