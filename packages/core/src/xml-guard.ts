import { ModelingError } from "./diagnostics.js";
import { MAX_DOCUMENT_BYTES } from "./portable.js";

/** Nesting allowed anywhere in an imported XML file, used or not by the codec. */
export const MAX_XML_DEPTH = 256;
/** Elements allowed in an imported XML file, counted before any DOM is built. */
export const MAX_XML_ELEMENTS = 200_000;

export type XmlInputLimits = {
  maxBytes?: number;
  maxDepth?: number;
  maxElements?: number;
};

/**
 * UTF-8 size of a string without encoding it. Counting stops once `limit` is
 * passed, so an oversized input costs no more than the limit itself.
 */
export function utf8ByteLength(value: string, limit = Infinity): number {
  let bytes = 0;
  for (let i = 0; i < value.length && bytes <= limit; i++) {
    const code = value.charCodeAt(i);
    if (code < 0x80) bytes += 1;
    else if (code < 0x800) bytes += 2;
    else if (
      code >= 0xd800 &&
      code <= 0xdbff &&
      i + 1 < value.length &&
      (value.charCodeAt(i + 1) & 0xfc00) === 0xdc00
    ) {
      bytes += 4;
      i++;
    } else bytes += 3;
  }
  return bytes;
}

/**
 * Shared entry check of every XML codec, run before the DOM parser:
 * UTF-8 size, no DTD or entity, and one linear pass over the tags that bounds
 * the total element count and the nesting of the whole file. Codecs keep
 * their own vocabulary limits on top of this one.
 */
export function assertXmlInput(
  source: unknown,
  limits: XmlInputLimits = {},
): asserts source is string {
  if (typeof source !== "string")
    throw new ModelingError("core.invalid-xml-file", "Fichier XML invalide");
  const maxBytes = limits.maxBytes ?? MAX_DOCUMENT_BYTES;
  const maxDepth = limits.maxDepth ?? MAX_XML_DEPTH;
  const maxElements = limits.maxElements ?? MAX_XML_ELEMENTS;
  if (
    source.length > maxBytes ||
    (source.length * 3 > maxBytes &&
      utf8ByteLength(source, maxBytes) > maxBytes)
  )
    throw new ModelingError("core.file-too-large", "Fichier trop grand");
  if (/<!DOCTYPE|<!ENTITY/i.test(source))
    throw new ModelingError(
      "core.dtds-and-xml-entities-forbidden",
      "DTD et entités XML interdites",
    );
  const end = source.length;
  let depth = 0;
  let elements = 0;
  let index = 0;
  const skipTo = (from: number, marker: string) => {
    const found = source.indexOf(marker, from);
    return found < 0 ? end : found + marker.length;
  };
  while (index < end) {
    const open = source.indexOf("<", index);
    if (open < 0) break;
    if (source.startsWith("<!--", open)) index = skipTo(open + 4, "-->");
    else if (source.startsWith("<![CDATA[", open))
      index = skipTo(open + 9, "]]>");
    else if (source.startsWith("<?", open)) index = skipTo(open + 2, "?>");
    else if (source.startsWith("<!", open)) index = skipTo(open + 2, ">");
    else if (source.startsWith("</", open)) {
      if (depth > 0) depth--;
      index = skipTo(open + 2, ">");
    } else {
      // Start tag: an attribute value may hold ">", so quotes are followed.
      let cursor = open + 1;
      let quote = 0;
      for (; cursor < end; cursor++) {
        const code = source.charCodeAt(cursor);
        if (quote) {
          if (code === quote) quote = 0;
        } else if (code === 34 || code === 39) quote = code;
        else if (code === 62) break;
      }
      if (cursor >= end) break; // Malformed; the DOM parser reports it.
      if (++elements > maxElements)
        throw new ModelingError(
          "core.xml-file-has-too-many-elements",
          "XML trop volumineux",
        );
      if (source.charCodeAt(cursor - 1) !== 47 && ++depth > maxDepth)
        throw new ModelingError(
          "core.xml-file-nested-too-deeply",
          "XML trop profond",
        );
      index = cursor + 1;
    }
  }
}
