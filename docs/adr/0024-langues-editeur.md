# ADR 0024 — Langues de l’éditeur intégrable

29 novembre 2026. Demandé par le propriétaire : français, anglais et espagnol,
langue pilotable depuis les options du package sans couplage au host.
Allemand ajouté le 21 décembre 2026.

`DiagramProvider`, `DiagramWorkbench`, `DiagramEditor` et leurs compositions
collaboratives acceptent `locale?: string` et `messages?: ModelingMessages`.
`fr` reste le défaut, `en-*`, `es-*` et `de-*` sont normalisés, une langue inconnue
revient au français. Une valeur absente hérite du `ModelingLocaleProvider` parent.
Le host contrôle la valeur ; aucun écouteur global, stockage, réseau ou détection
implicite du navigateur. Changer la prop ne remonte pas l’éditeur.

`useModelingLocale` et `createModelingTranslator` permettent de composer les menus
ou de traduire les diagnostics de codec hors React. Les clés sont les messages
français d’origine, avec paramètres `{0}`, `{1}`. Les catalogues couvrent les
mêmes clés et conservent les paramètres. `messages` permet de surcharger la langue
active et de traduire les métadonnées d’un pack ajouté par un intégrateur.

Traduire au rendu : interfaces, accessibilité, infobulles, noms de bibliothèque,
catégories, variantes, champs et options, diagnostics présentés. Les définitions
du registre sont immuables. Les IDs, types, valeurs d’options BPMN/UML/GRAFCET,
propriétés, commentaires, libellés et contenus importés restent inchangés.
Les annotations de notation fixes (SIPOC/C4) suivent la langue d’affichage.
Les mots-clés des normes restent ceux des formats d’échange.

Les erreurs du moteur et des codecs restent indépendantes de la locale.
Mis à jour par l’ADR 0026 : elles portent désormais un code stable, clé de leur
traduction. Avant la 1.0, le traducteur reconnaissait leurs messages paramétrés à la frontière de présentation ;
les valeurs capturées restent telles quelles. Un message externe inconnu reste
lisible, sans interprétation HTML. Les langues n’altèrent aucun document ni
transaction, et ne nécessitent aucune migration du protocole côté host.

L’aperçu contient un choix Français/English/Español/Deutsch en pied de page, conservé
uniquement pour la vie de l’onglet. Le studio de développement et ses recettes
restent des outils internes, distincts de l’interface distribuée.

Les cercles d’événements du panneau de propriétés ont un diamètre de 26 px,
un contour de 1 px (1,8 px pour la fin), des symboles de 13 px. Les doubles
cercles intermédiaires restent distincts. Aucune modification du dessin sur le
canevas, des géométries exportées ou des autres bibliothèques de symboles.
