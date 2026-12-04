# Aperçu statique

Lancer `pnpm demo` pour développer, ou `pnpm build` puis `pnpm preview:demo` pour
servir le build de production sur http://127.0.0.1:4180. `apps/demo/dist` contient
tous les fichiers nécessaires à un hébergement statique. Aucun runtime Node ou
serveur de données n'est nécessaire en production.

Le même package et ses API publiques pilotent le studio, cet aperçu et Scalengi.
L'aperçu ne contient ni scénario de test ni accès à une API de plateforme. Les
convertisseurs nécessaires sont chargés avec l'application afin que les imports
et exports fonctionnent hors connexion après le chargement initial.

La modélisation BPMN est libre : l’aperçu désactive l’aide aux règles BPMN via
l’API publique. Le réglage du host Scalengi est indépendant.
L’accent autonome est orange, partagé entre les commandes et le contour de
sélection renforcé. La couleur des formes et des fichiers exportés reste celle du document.
L’aperçu demande explicitement les animations complètes avec `data-motion="full"`
sur son shell, même si le système réduit les mouvements. Ce choix est propre à
l’aperçu ; le host Scalengi conserve sa préférence d’animations.

Les flèches d’ajout rapide n’apparaissent que sur une forme sélectionnée et
modifiable. Leur survol n’ouvre aucun choix ; il faut cliquer sur la flèche.
La désélection et le déplacement ferment les choix. Le tracé d’une relation
depuis le contour reste disponible sans sélection préalable.

## Données

Les documents, favoris, sélection et messages restent en mémoire. Aucune écriture
en localStorage, sessionStorage, IndexedDB ou cookie. Les favoris sont contrôlés
par l'application ; le package ne lit pas sa préférence persistante dans ce cas.
Il n'y a pas de service worker ou de cache des documents.

La fermeture ou le rechargement perd les changements non exportés. Une modification
déclenche l'avertissement de fermeture du navigateur. Nouveau/import demandent
confirmation avant de remplacer un travail modifié. JSON est la copie complète ;
les exports partiels de notation demandent une confirmation chiffrée.

## Hébergement

La démo de la version 1.0.0 est servie sur https://scalengi.com/modeling/.
Le fichier `_headers` est fourni pour
les hébergeurs qui l'appliquent ; pour les autres, reporter ces en-têtes dans leur
configuration réelle et vérifier la réponse HTTP après déploiement. La CSP HTML
complète cette configuration, mais ne remplace pas `frame-ancestors` HTTP.
Le fournisseur peut journaliser l'accès aux fichiers statiques, jamais les
documents qui ne lui sont pas envoyés. La démo reste `noindex`.

Le lien vers la plateforme utilise le domaine `scalengi.com` déclaré par le site
existant. Aucun changement de DNS ou migration du site vitrine n'est effectué.

## Vérifications

`pnpm test:demo` utilise le build statique de production et Chromium en bureau et
mobile. Il contrôle l'absence de requêtes externes et d'accès aux stockages,
édition et export hors connexion, réimport BPMN, identités JSON, conservation du
document après import refusé, convertisseur XML historique et confirmations de
perte. Cela ne remplace pas la recette réseau de collaboration du Core.

L’aide de prise en main s’affiche à l’arrivée dans une bulle en bas à droite,
puis disparaît à la première action (clic, toucher, clavier ou navigation à la
molette). Elle ne déplace pas le canevas et ne conserve aucune préférence. La
barre de contexte et le bandeau d’aide permanent ont été retirés. Sur mobile,
la bulle est placée au-dessus des commandes pour ne pas les recouvrir.

Les propriétés BPMN utilisent les symboles du même registre que le canevas :
variantes, positions/déclencheurs et répétition sont des choix visuels. La famille
est seulement indiquée. Documentation et options avancées sont repliées, avec
indicateur de contenu. Une pool propose Horizontale/Verticale ; les couloirs
héritent de son orientation. Les expressions BPMN restent des données décrivant
le modèle, sans exécution dans le navigateur.

Le pied de page propose Français, English et Español. Le choix reste en mémoire
dans l’onglet, sans stockage ni requête réseau. Il actualise l’éditeur et ses
propriétés ; les textes déjà saisis ou importés dans le diagramme sont conservés.
L’intégrateur pilote la même option via `locale` sur `DiagramProvider` ou
`DiagramWorkbench` (voir `integration.md`).

L’aperçu propose Annuler/Rétablir dans la barre et via les raccourcis clavier.
L’historique du document reste en mémoire (100 actions / 10 MiB par défaut), est
réinitialisé lors d’un remplacement/import et disparaît au rechargement. Les
champs de texte conservent leur annulation native. Sur mobile, les boutons restent
accessibles au-dessus des propriétés. Le package n’ajoute aucune persistance.
