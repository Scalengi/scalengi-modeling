import { DOMParser } from "@xmldom/xmldom";
import { ModelingError, assertXmlInput } from "@scalengi/modeling-core";

/** OMG XMI 2.5.1 and UML 2.5.1 namespaces written on export. */
export const XMI_NS = "http://www.omg.org/spec/XMI/20131001";
export const UML_NS = "http://www.omg.org/spec/UML/20161101";
export const UMLDI_NS = "http://www.omg.org/spec/UML/20161101/UMLDI";
export const DC_NS = "http://www.omg.org/spec/DD/20131001/DC";
export const DI_NS = "http://www.omg.org/spec/DD/20131001/DI";
export const PRIMITIVE_TYPES =
  "http://www.omg.org/spec/UML/20161101/PrimitiveTypes.xmi";
export const EXTENDER = "Scalengi Modeling";

/** XMI 2.x namespaces read on import (OMG, its former schema host, XMI 2.0). */
export const isXmiNamespace = (ns: string | null) =>
  !!ns &&
  (/^https?:\/\/(?:www\.omg\.org|schema\.omg\.org)\/spec\/XMI\/[\w.]+\/?$/.test(
    ns,
  ) ||
    // XMI 2.0 namespace still written by EMF-based tools.
    ns === "http://www.omg.org/XMI");
/** UML 2.x metamodel namespaces: OMG releases and the Eclipse UML2 serialisation. */
export const isUmlNamespace = (ns: string | null) =>
  !!ns &&
  (/^https?:\/\/(?:www\.omg\.org|schema\.omg\.org)\/spec\/UML\/[\w.]+\/?$/.test(
    ns,
  ) ||
    /^https?:\/\/www\.eclipse\.org\/uml2\/[\d.]+\/UML\/?$/.test(ns));
export const isUmlDiNamespace = (ns: string | null) =>
  !!ns &&
  /^https?:\/\/(?:www\.omg\.org|schema\.omg\.org)\/spec\/UML\/[\w.]+\/UMLDI\/?$/.test(
    ns,
  );

export const MAX_XML_ELEMENTS = 200_000;
export const MAX_DEPTH = 64;

export const esc = (s: string) =>
  s
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&apos;")
    .replace(/\r/g, "&#13;")
    .replace(/\n/g, "&#10;")
    .replace(/\t/g, "&#9;")
    // Characters XML 1.0 cannot carry at all.
    .replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f￾￿]/g, "");

export type El = globalThis.Element;

/**
 * Parses untrusted XMI: bounded size, no DTD or entity (so no external
 * entity, no expansion bomb), well-formed, bounded element count.
 */
export function parseXml(source: string): El {
  assertXmlInput(source);
  const errors: string[] = [];
  let xml: Document;
  try {
    xml = new DOMParser({
      onError: (level, message) => {
        if (level !== "warning") errors.push(message);
      },
    }).parseFromString(source, "application/xml") as unknown as Document;
  } catch {
    throw new ModelingError("uml.malformed", "XMI mal formé");
  }
  const root = xml.documentElement as unknown as El | null;
  if (errors.length || !root)
    throw new ModelingError("uml.malformed", "XMI mal formé");
  if (xml.getElementsByTagName("*").length > MAX_XML_ELEMENTS)
    throw new ModelingError("uml.too-large", "XMI trop volumineux");
  return root;
}

export const elementChildren = (parent: El): El[] =>
  Array.from(parent.childNodes).filter((n): n is El => n.nodeType === 1);

/** Child elements of a property, whatever their (usually empty) namespace. */
export const property = (parent: El, name: string): El[] =>
  elementChildren(parent).filter((child) => child.localName === name);

/** Attribute in the XMI namespace (`xmi:id`, `xmi:type`), any XMI 2.x release. */
export function xmiAttr(el: El, name: string): string {
  for (const attr of Array.from(el.attributes))
    if (attr.localName === name && isXmiNamespace(attr.namespaceURI))
      return attr.value;
  return "";
}

/** `uml:Class` → `Class`; an element named after its metaclass counts too. */
export function metaclass(el: El): string {
  const type = xmiAttr(el, "type");
  if (type) return type.split(":").at(-1) ?? "";
  return isUmlNamespace(el.namespaceURI) || isUmlDiNamespace(el.namespaceURI)
    ? el.localName
    : "";
}
export function typePrefixNamespace(el: El): string | null {
  const type = xmiAttr(el, "type");
  if (!type) return el.namespaceURI;
  const prefix = type.includes(":") ? type.split(":")[0]! : null;
  return el.lookupNamespaceURI(prefix);
}

/** A plain attribute or, as XMI also allows, a child element holding text. */
export function value(el: El, name: string): string | undefined {
  if (el.hasAttribute(name)) return el.getAttribute(name) ?? "";
  const child = property(el, name)[0];
  return child ? (child.textContent ?? "") : undefined;
}

/**
 * References of a property: `attr="a b"`, `<p xmi:idref="a"/>` or
 * `<p href="file#a"/>`. External references keep their fragment.
 */
export function references(
  el: El,
  name: string,
): { id: string; external?: string }[] {
  const result: { id: string; external?: string }[] = [];
  const attr = el.getAttribute(name);
  if (attr)
    for (const id of attr.split(/\s+/).filter(Boolean)) result.push({ id });
  for (const child of property(el, name)) {
    const idref = xmiAttr(child, "idref");
    if (idref) result.push({ id: idref });
    const href = child.getAttribute("href");
    if (href) {
      const [file, fragment = ""] = href.split("#");
      result.push(file ? { id: fragment, external: file } : { id: fragment });
    }
  }
  return result;
}

export const bool = (el: El, name: string): boolean | undefined => {
  const raw = value(el, name);
  return raw === undefined ? undefined : raw.trim() === "true";
};

export function finite(raw: string | null | undefined, fallback: number) {
  if (raw === null || raw === undefined || raw === "") return fallback;
  const result = Number(raw);
  if (!Number.isFinite(result) || Math.abs(result) > 1_000_000)
    throw new ModelingError("uml.invalid-geometry", "Géométrie XMI invalide");
  return result;
}

/** xsd:ID values are NCNames: invalid characters are replaced, a digit gets a `_`. */
export function ncname(id: string): string {
  const cleaned = id.replace(/[^A-Za-z0-9_.-]/g, "_");
  return /^[A-Za-z_]/.test(cleaned) ? cleaned : `_${cleaned}`;
}
