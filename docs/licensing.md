# Licence et publication

Scalengi Modeling et le Core adoptent BUSL-1.1, avec conversion de chaque version
en AGPL-3.0-only quatre ans après sa première distribution publique. Les textes
de l'autorisation de production sont identiques. Les dépendances tierces gardent
leurs propres licences.

L'usage interne en entreprise, la production de diagrammes pour des clients et
les prestations de conseil, installation, intégration, formation et support sont
autorisés dans les conditions du fichier LICENSE. Certaines offres concurrentes
en production nécessitent une licence commerciale. La BSL accorde déjà la copie,
la modification et la redistribution : ne pas annoncer une interdiction générale
de revendre des copies.

## Version 1.0.0

La version 1.0.0 est distribuée publiquement depuis le 4 décembre 2026, date de
création du dépôt public. Elle passe en AGPL-3.0-only le 4 décembre 2030. Ces
dates sont enregistrées dans `licensing/policy.json`, vérifiées par
`node scripts/check-release-policy.mjs` à chaque tag, et conservées pour toute
reconstruction de cette version. Le texte AGPL est fourni pour cette échéance,
sans droit de choisir l'AGPL avant.

Chaque nouvelle version a ses propres dates : elle ne repousse jamais
l'échéance des versions déjà distribuées.

## Synchronisation avec le Core

Chaque release Core enregistre la version exacte de Modeling et son empreinte.
La conversion de ce Modeling doit intervenir au plus tard à celle de ce Core.
Les composants séparément licenciés du Core, dont l'identité actuellement sous
PolyForm, restent à traiter avant publication : l'ajout d'une licence racine ne
les relicencie pas implicitement.

## Distribution

Les workspaces restent privés pour éviter de publier sept paquets par erreur.
Le script de préparation produit une archive installable unique et copie LICENSE,
NOTICE, les notices des dépendances, la licence future et les métadonnées de
conversion. Les tests vérifient le contenu réel de l'archive et les deux points
d'entrée du convertisseur (`/diagram-xml` et l'alias historique).

Le champ npm est `BUSL-1.1`, jamais `BUSL-1.1 OR AGPL-3.0-only`. Les versions
historiques et leurs archives ne sont pas remplacées. Les noms et marques ne
sont pas concédés par la licence du code.
