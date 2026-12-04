# Formats and coverage

| Format | Import / export | Limits |
| --- | --- | --- |
| Native JSON | Yes / yes | Full v1 document; ids and properties preserved |
| BPMN 2.0 XML | Yes / yes | Elements covered by the native converter; no process execution. Exports are checked against the OMG BPMN 2.0.2 schemas |
| ArchiMate Open Exchange | Yes / yes | Coverage documented by the tests; no full compatibility claimed |
| UML XMI | Yes / yes | Classes, relations and geometry; not every UML diagram |
| Simple diagram XML | Yes / yes | Simple uncompressed shapes; no stencils, HTML, groups or multiple pages |
| PNG / SVG | No / yes | Canvas rendering without interactive controls; image size limits apply |

Notation exports may leave out elements of other libraries. The application
announces what is left out before the download. Native JSON stays the complete
copy. A refused import must not replace the document.

The diagram XML converter is exposed by the `/diagram-xml` subpath and
`diagramXmlCodec`, with id `diagram-xml` and extension `.xml`. It recognises a
file by its content and embeds no third-party engine.

The browser preview offers BPMN and Flowchart only, with JSON, BPMN, simple
XML, PNG and SVG. The other libraries and converters are in the full package.

## Limits on imported files

- 5 MB, measured in UTF-8 bytes, checked before parsing.
- Native JSON is a closed contract: a field outside the document, nodes, links
  or their geometry is refused, as are `__proto__`, `prototype` and
  `constructor`. Business data goes in `properties`, which is bounded.
- Before building the DOM, every XML converter calls `assertXmlInput`: DTDs and
  entities are refused, nesting is limited to 256 levels and the file to
  200,000 elements, including parts the converter does not read. Each
  converter keeps its own vocabulary limits on top.
