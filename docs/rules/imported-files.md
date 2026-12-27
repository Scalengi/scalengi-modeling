# Rules: imported files

Read this before touching a converter, `packages/core/src/portable.ts`, `xml-guard.ts`, the clipboard, or anything that reads a file or text from outside. Background: [SECURITY.md](../../SECURITY.md), [formats and limits](../formats.md).

| Rule | Why | Checked by |
| --- | --- | --- |
| A converter calls `assertXmlInput` before parsing and `validateDocument` before returning a document. | A hostile file must stop before the parser, and a broken document before the canvas. | `tests/import-boundaries.test.mjs` |
| Every size, depth and count is bounded, and the limit is written in [formats](../formats.md). | A small file can ask for an enormous amount of work. | the same tests |
| DTDs, entities and the keys `__proto__`, `prototype` and `constructor` are refused. | They read other files, multiply memory or change the program itself. | the same tests |
| Text from a file is shown as text, never as HTML, and a link is never opened or fetched. | It would run somebody else's code in the host's page. | review |
| A refused import leaves the open document untouched. | A bad file must not cost the work in progress. | `tests/demo`, for the preview |
| A refusal is a `ModelingError` with a stable code, translated, that does not repeat the file's content. | The host shows and logs it. | `tests/localization.test.mjs` for the texts, review |
| A pasted fragment is an imported file. | The clipboard can come from any page. | `tests/clipboard.test.mjs` |

## Tests that go with it

For a new format or a new element of a format: a normal file, the same file exported and imported again, a file just over each limit, and one that is malformed on purpose. Test files are written by hand or carry their source and licence; never a customer's file.
