# ADR 0026 — Diagnostics à code stable

29 novembre 2026. Plan V1, lot V1-2. Remplace, pour les erreurs et
avertissements du moteur et des codecs, la traduction par phrase française
décrite dans l'ADR 0024.

## Contexte

Les erreurs étaient des `Error` dont le message français servait de clé de
traduction. L'anglais et l'espagnol retrouvaient la phrase par correspondance
exacte, par motif `{0}` ou par préfixe. Les surcharges `messages` d'un host
étaient donc indexées par ces phrases. Reformuler un message français après la
1.0 aurait cassé sans bruit les traductions des intégrateurs.

## Décision

- Le cœur et les codecs lèvent `ModelingError` (sous-classe d'`Error`) et
  renvoient leurs avertissements sous forme de `ModelingDiagnostic` :
  `{ code, message, params }`.
- `code` est stable entre versions et préfixé par le module :
  `core.invalid-position`, `bpmn.elements-not-retained`. Il sert de clé de
  traduction. La liste complète est dans [diagnostics.md](../diagnostics.md).
- `message` reste le texte français par défaut, déjà rempli. Les hosts et tests
  qui lisent `error.message` continuent de fonctionner.
- `params` remplit les emplacements nommés `{name}` des traductions.
- `CodecResult.warnings` devient `ModelingDiagnostic[]`.
- Les catalogues anglais, espagnol et allemand des diagnostics sont dans
  `packages/react/src/locales/diagnostics.{en,es,de}.ts`, indexés par code.
  `translateDiagnostic(t, valeur, repli)` rend le texte dans la langue active,
  ou le message français si le code n'a pas de traduction.
- Les libellés d'interface restent indexés par leur texte français : ils ne
  font pas partie des contrats d'erreur.
- Un test refuse tout `new Error` dans le cœur et les codecs, et vérifie que
  chaque code a une traduction dans chaque langue avec les mêmes paramètres.

## Conséquences

Un host traduit ou remplace un diagnostic par son code :
`messages={{ 'core.node-not-found': 'Élément {id} absent' }}`. Ajouter un
diagnostic demande un code nouveau et ses traductions. Renommer un code
est une rupture de compatibilité, au même titre qu'un export retiré.

Les problèmes de notation (`SemanticIssue`) portent déjà un `code` de règle,
mais leur texte est encore traduit par phrase. Ils suivront le même modèle dans
une version 1.x, de façon additive.
