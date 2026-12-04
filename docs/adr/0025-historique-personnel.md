# ADR 0025 — Annuler et rétablir les actions de la session locale

29 novembre 2026. Proposition approuvée par le propriétaire : historique en mémoire
borné, Ctrl Z / Ctrl Y et Cmd Z / Cmd Maj Z, commun au standalone et au host.

## Intentions et périmètre

`DiagramHistory` retient des transactions locales, jamais des snapshots complets.
`invertTransaction` inverse les mutations originales et leurs préconditions. Une
annulation/réapplication est une nouvelle transaction v1, à UUID propre, validée
sur le document courant. L’ordre des tableaux de nœuds/liens n’est pas un ordre
historique restaurable dans le protocole v1 ; IDs, géométries, propriétés et
références sont conservés. Les autres modifications restent présentes.

La session React autonome capture ses propres `onChange`. La session collaborative
capture uniquement `DiagramSession.submit`, jamais `receive`. L’écho serveur ne
crée donc pas de doublon. Aucun auteur, transport ou authentification du host
n’est codé dans le package. Droits, verrous et validation serveur restent requis.

Un déplacement/redimensionnement complexe est déjà une seule transaction. La
saisie continue d’un même champ, pendant son focus, peut regrouper plusieurs
transactions en une action : mêmes chemins, préconditions successives compatibles.
Un changement de focus, un undo/redo ou un commit distant rompt le regroupement.
Zoom, caméra, sélection, présence et favoris ne créent aucune entrée.

## Concurrence et refus

L’inverse ne s’applique que si ses préconditions correspondent encore. Un déplacement
peut être annulé en gardant le nouveau libellé écrit par un autre participant.
Un déplacement ultérieur du même objet, une modification d’un objet créé ou un
nouveau lien empêchant sa suppression bloquent l’annulation, sans effet partiel.
On ne rebascule jamais le document complet vers une ancienne copie.

Chaque undo/redo en attente dépend de la dernière intention locale de son action.
Si l’original est refusé, ses compensations ne peuvent pas être envoyées/appliquées
au seul motif qu’une valeur distante leur ressemble. `publish` propage les refus
le long des dépendances, tout en gardant les éditions indépendantes. Un undo/redo
refusé restaure la disponibilité de l’action dans le sens approprié. Le transport
continue d’envoyer `pending[0]` et de résoudre les reçus lors de la reconnexion.

Le checkpoint reçoit seulement une liste optionnelle `historyDependencies`
(id/dependsOn) des intentions encore en attente. Elle est validée (références
présentes, ordre, absence de doublons/cycles), compatible avec les checkpoints
historiques et n’est jamais envoyée dans une transaction serveur. Elle protège
la livraison d’intentions déjà engagées après rechargement ; elle ne restaure
aucune pile d’annulation. Document et protocole réseau restent en version 1.

## Mémoire et API

Défaut : 100 actions et 10 MiB de payload UTF-8, redo et regroupement compris.
Éviction d’actions complètes les plus anciennes ; une action trop grande n’est
pas retenue. L’historique est perdu au rechargement. Aucune écriture storage ou
requête réseau supplémentaire n’est introduite par le package.

`useDiagramEditor` expose `undo`, `redo`, `canUndo`, `canRedo`, `clearHistory`.
Les compositions acceptent `history?: false | DiagramHistoryOptions` et
`historyKey` pour une remise à zéro explicite sous le même ID de document.
Un changement de document réinitialise la pile autonome. Les intégrateurs qui
remplacent un document ou changent d’identité doivent réinitialiser l’historique.
`DiagramSession` expose les mêmes commandes et `getHistoryState`, avec limites
configurables par quatrième argument ou `configureHistory`. Un host personnalisé
peut fournir `historyController`. Les wrappers collaboratifs le fournissent déjà.

Les raccourcis restent dans l’éditeur actif et laissent l’annulation native aux
inputs/textarea/contenteditable. Les compositions du package exposent aussi deux
boutons traduits, accessibles au tactile. Sur mobile, la barre remonte au-dessus
des propriétés ouvertes. Le `DiagramEditor` bas niveau conserve une hauteur
minimale nulle, adaptée aux petits viewers du host.

## Vérification

Tests moteur : deux origines, champs indépendants, conflits du même champ,
dépendances, refus d’undo/redo, intentions multiples, reçus/reconnexion,
checkpoint/rechargement, limites, regroupement, atomicité et inversion de pool.
Recettes navigateur : clavier Windows/Mac, contrôles tactiles, saisie native,
regroupement, remplacement de document, éditeur direct, readonly, Alice/Bob et
conservation des parcours existants. Aucun service ni changement Rust requis.
