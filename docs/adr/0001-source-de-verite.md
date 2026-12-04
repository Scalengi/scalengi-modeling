# ADR-0001 — Document canonique indépendant du rendu

**Statut : proposition à valider avant implémentation.**

Le format sauvegardé est `DiagramDocument` dans `packages/core`. React Flow ne sert qu'au rendu et aux interactions. Cette séparation permet de changer de moteur graphique, d'écrire des codecs, de stocker les documents sur serveur et de partager les données sans enregistrer des détails internes de React Flow. Le protocole de commandes et les révisions seront définis avant une collaboration réelle.

Conséquence : l'adaptateur doit convertir et valider les changements de géométrie. Chaque modification de schéma exige une version/migration et des fixtures historiques.
