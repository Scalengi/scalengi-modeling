# @scalengi/modeling-uml

Codec **XMI 2.5.1** pour les diagrammes de classes **UML 2.5.1**, partie graphique **UML DI** (Diagram Definition 1.1) comprise. Il accompagne `umlLibrary` du package `@scalengi/modeling-libraries`.

```ts
import { umlXmiCodec } from '@scalengi/modeling-uml';
const imported = await umlXmiCodec.decode!(xmi, registry);
// Présenter imported.warnings avant d'adopter imported.value.
const exported = await umlXmiCodec.encode!(document, registry);
```

L’import accepte XMI 2.x et UML 2.x, y compris la sérialisation Eclipse UML2 (`.uml`). Un fichier sans diagramme UML DI est disposé automatiquement. Le XML est traité comme non fiable : taille bornée, DTD et entités refusées, structure validée.

Lire [formats et limites](../../docs/formats.md) pour le périmètre et les écarts à la norme.
