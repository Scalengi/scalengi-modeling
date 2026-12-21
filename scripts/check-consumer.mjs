import { execFileSync } from "node:child_process";
import { writeFileSync } from "node:fs";
import { join } from "node:path";

export function checkConsumer(consumer, packageName) {
  writeFileSync(
    join(consumer, "check.mjs"),
    `
import assert from 'node:assert/strict';
import {readFileSync,readdirSync} from 'node:fs';
import {fileURLToPath} from 'node:url';
import {createElement} from 'react';
import {renderToStaticMarkup} from 'react-dom/server';
import * as modeling from '${packageName}';
const {createDocument,createRegistryFromLibraries,addNode,createTransaction,applyTransaction,DiagramSession,bundledLibraries,DiagramWorkbench,CollaborativeDiagramWorkbench,bpmnCodec,diagramXmlCodec,archimateCodec,umlXmiCodec} = modeling;
const registry = createRegistryFromLibraries(bundledLibraries);
const before = createDocument('Package unique externe');
const after = addNode(before,registry,'core:activity',{x:0,y:0},'Fonctionne');
const tx = createTransaction(before,after,{id:'single-package-consumer',baseRevision:0});
assert.ok(tx);
const session = new DiagramSession({revision:0,document:before},registry);
session.submit(tx);
const snapshot = applyTransaction({revision:0,document:before},tx,registry);
session.receive({revision:1,transaction:tx});
assert.equal(session.getSnapshot().document.nodes.length,1);
assert.deepEqual(session.checkpoint().confirmed.document,snapshot.document);
assert.equal(session.getHistoryState().canUndo,true);
session.undo();assert.equal(session.getSnapshot().document.nodes.length,0);
session.redo();assert.equal(session.getSnapshot().document.nodes[0].id,after.nodes[0].id);
assert.equal(typeof modeling.AnimatedMenu,'function');
for (const key of ['DiagramProvider', 'CollaborativeDiagramProvider', 'DiagramCanvas', 'DiagramInspector', 'DiagramPalette', 'DiagramToolbar', 'DiagramToolDock', 'ShapeGlyph', 'useDiagramEditor', 'DiagramColorPresets', 'resolveShapeAppearance', 'ModelingLocaleProvider', 'useModelingLocale', 'createModelingTranslator', 'resolveModelingLocale', 'invertTransaction', 'DiagramHistory']) assert.equal(typeof modeling[key], 'function', key);

assert.equal(typeof modeling.scalengiPalette,'object');
assert.equal(typeof modeling.scalengiDesignTokens,'object');
assert.equal(typeof DiagramWorkbench,'function');
assert.equal(typeof CollaborativeDiagramWorkbench,'function');
assert.ok(bpmnCodec && diagramXmlCodec && archimateCodec && umlXmiCodec);
const markup = renderToStaticMarkup(createElement(DiagramWorkbench,{document:after,registry,onChange:()=>{}}));
assert.ok(markup.includes('sd-workbench'));
assert.equal(modeling.createModelingTranslator('es')('Libellé'),'Etiqueta');
assert.equal(modeling.createModelingTranslator('de-AT')('Libellé'),'Beschriftung');
const spanish = renderToStaticMarkup(createElement(DiagramWorkbench,{document:after,registry,locale:'es-MX',favoriteShapeIds:[],onChange:()=>{}}));
assert.ok(spanish.includes('Herramientas del editor'));
assert.ok(spanish.includes('lang="es"'));
assert.ok(markup.includes('sd-editor-toolbar'));
assert.ok(!markup.includes('studio-header') && !markup.includes('canvas-toolbar'),'The studio top menus must stay outside the package');
for (const [path,key] of [['core','DiagramSession'],['libraries','bundledLibraries'],['react','DiagramWorkbench'],['bpmn','bpmnCodec'],['diagram-xml','diagramXmlCodec'],['archimate','archimateCodec'],['uml','umlXmiCodec']]) {
  const module = await import('${packageName}/'+path);
  assert.equal(module[key],modeling[key],path+' shares the same API instance');
}
const stylesheet = fileURLToPath(import.meta.resolve('${packageName}/style.css'));
assert.ok(readFileSync(new URL('./react/style.css', 'file://'+stylesheet),'utf8').includes('@xyflow/react/dist/style.css'));
assert.ok(readFileSync(stylesheet,'utf8').includes('./react/style.css'));
const scope = '${packageName}'.split('/')[0];
assert.deepEqual(readdirSync('node_modules/'+scope),['modeling'],'Only one Scalengi package is installed');
console.log('Package unique installé : moteur, formes, interface, collaboration, codecs et CSS vérifiés');
`,
  );
  execFileSync("node", ["check.mjs"], { cwd: consumer, stdio: "inherit" });
  writeFileSync(
    join(consumer, "index.html"),
    '<div id="root"></div><script type="module" src="/main.tsx"></script>\n',
  );
  writeFileSync(
    join(consumer, "main.tsx"),
    `import React, { useState } from 'react';
import { createRoot } from 'react-dom/client';
import { createDocument, createRegistryFromLibraries, bundledLibraries, DiagramWorkbench, useDiagramEditor, type ModelingLocale } from '${packageName}';
import type { DiagramDocument, ElementDecoration, ElementDecorationSource } from '${packageName}';
import '${packageName}/style.css';
const registry = createRegistryFromLibraries(bundledLibraries);
const badges: readonly ElementDecoration[] = Object.freeze([]);
const decorations: ElementDecorationSource = {getSnapshot: () => badges, subscribe: () => () => {}};
function HistoryButton() {
  const {undo,redo,canUndo,canRedo,clearHistory}=useDiagramEditor();
  return <button disabled={!canUndo} onClick={()=>{undo();if(canRedo)redo();clearHistory();}}>Undo</button>;
}
function Editor() {
  const [document, setDocument] = useState<DiagramDocument>(() => createDocument('Host externe'));
  const [locale] = useState<ModelingLocale>('en');
  return <div style={{height:'100vh'}}><DiagramWorkbench locale={locale} history={{limit:100,maxBytes:10485760}} document={document} registry={registry} decorations={decorations} onChange={setDocument} /></div>;
}
createRoot(document.getElementById('root')!).render(<Editor />);
`,
  );
}
