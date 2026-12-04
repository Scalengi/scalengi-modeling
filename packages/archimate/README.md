# @scalengi/modeling-archimate

Codec XML Open Exchange 3.x pour échanger un sous-ensemble de modèles avec Archi. Il accompagne la palette ArchiMate 4 du package `@scalengi/modeling-libraries` ; il ne constitue pas un format d'échange ArchiMate 4.

```ts
import { archimateCodec } from '@scalengi/modeling-archimate';
const imported = await archimateCodec.decode!(xmlFromArchi, registry);
const exported = await archimateCodec.encode!(document, registry);
```

Dans Archi, choisir **File → Export → Model To Open Exchange File** puis importer le `.xml` dans Scalengi Modeling. Pour le retour, exporter le XML Open Exchange du studio puis l'importer dans Archi. Un fichier natif `.archimate` n'est pas pris en charge.

Lire [formats et limites](../../docs/formats.md) avant d'utiliser ce codec pour une migration.
