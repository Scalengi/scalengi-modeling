# ADR 0008 — Interactions collaboratives et frontière de transport

Date : 6 octobre 2026. Statut : implémenté dans le package et raccordé au banc de test ; serveur de production Scalengi à réaliser.

## Objectif et référence

L'ancien Scalengi émet `broadcastDrag` pendant le déplacement. Son interface affiche un cadre pointillé nommé et un curseur coloré avec une bulle qui suit légèrement en retard. Ces comportements ont été étudiés dans `Scalengi-Frontend/src/features/process-editor/components/collaboration/RemoteCursors.tsx`, `src/components/animate-ui/cursor.tsx` et `components/ProcessEditorPlayground/hooks/useNodeInteractions.ts`. Nouvelle implémentation dans Diagram, sans copie de ces composants : lissage exponentiel via requestAnimationFrame, icône MousePointer2 existante, styles du package. Pas de dépendance d'animation supplémentaire.

Le mouvement distant est un cadre temporaire, comme la référence examinée. Le document enregistré reste à sa dernière position confirmée pendant le geste. La modification finale continue d'utiliser les transactions de l'ADR 0007. On évite ainsi d'enregistrer chaque pixel parcouru dans l'historique.

## Répartition

| Fonction | Diagram | Scalengi |
| --- | --- | --- |
| Curseur, bulle de nom, lissage et réduction du mouvement | Rendu dans le canevas, émission des coordonnées | Identité fiable, couleur, connexion et diffusion |
| Sélection distante | Contour et nom sur les nœuds, badge sur les liens | Diffusion, expiration de la présence |
| Déplacement et redimensionnement en cours | Émet et affiche une géométrie temporaire | Transporte les messages et filtre les droits |
| Séparateurs de lanes | Aperçu des géométries affectées | Même canal éphémère |
| Verrou | Affiche le propriétaire, bloque outils et propriétés | Accorde, renouvelle, libère et vérifie côté serveur |
| Position finale | Produit une transaction atomique | Autorise, ordonne, sauvegarde et diffuse le commit |
| Redis | Aucune dépendance ni URL | Choix de déploiement, facultatif |

La fluidité du curseur est locale au renderer ; ajouter Redis ne suffit pas à l'obtenir. Le package marche avec un transport en mémoire, WebSocket ou un autre adaptateur host. Une seule instance Scalengi peut relayer directement les messages. Plusieurs instances nécessitent une coordination choisie côté Scalengi (par exemple Redis pour les messages temporaires). La durabilité des transactions exige toujours le journal/reçu et la reprise de l'ADR 0007.

## API publique

`DiagramWorkbench` et `CollaborativeDiagramWorkbench` acceptent :

- `presence: DiagramPresence[]` : identités distantes et coordonnées absolues du diagramme, indépendantes du zoom local.
- `onPresenceChange(LocalPresence)` : curseur et sélection locale, y compris les liens. Les mouvements du curseur sont limités à environ 20 messages/s ; les changements de sélection sont immédiats.
- `onInteractionChange(DiagramInteraction)` : géométrie des déplacements/redimensionnements à environ 30 messages/s maximum pendant le mouvement, renouvelée toutes les 500 ms lorsqu'un geste est maintenu. Fin/annulation non limitées.
- `interactions: RemoteDiagramInteraction[]` : dernier événement de chaque session distante, enrichi par le host avec sessionId, nom et couleur.
- `access.locks` : verrous détenus par d'autres sessions, avec `elementId`, `ownerSessionId`, `ownerName`, `color`. Ils complètent l'ancien `lockedElementIds`. Ne pas envoyer ses propres verrous comme restrictions.

`DiagramInteraction` contient `protocolVersion`, `documentId`, `gestureId`, `sequence`, `phase` (update/commit/cancel), `kind` (move/resize) et les géométries des nœuds. `commit` signifie fin du geste local, PAS confirmation serveur. La confirmation reste le commit de transaction ordonné.

```tsx
<CollaborativeDiagramWorkbench
  key={documentId}
  session={session}
  registry={registry}
  presence={otherParticipants}
  interactions={latestInteractionsFromOtherSessions}
  onPresenceChange={host.publishPresence}
  onInteractionChange={host.publishInteraction}
  access={{ readOnly: !permissions.canEdit, locks: locksOwnedByOtherSessions }}
/>
```

## Règles de transport pour le futur adaptateur

1. Une session identifie une instance montée de l'éditeur et un document. Changer de sessionId après reconnexion avec remontage, afin que le compteur local qui repart à 1 ne soit pas confondu avec l'ancien. Si l'éditeur reste monté, conserver son compteur et son identité de session.
2. Le host authentifie l'auteur ; le client n'impose jamais son utilisateur/tenant ni l'identité d'un autre participant. Vérifier l'accès au document, les cibles et les limites de taille/fréquence avant diffusion.
3. Garder le dernier événement par session ; accepter uniquement une séquence strictement supérieure. Conserver le compteur même après une annulation/expiration pour empêcher un ancien paquet de ressusciter un geste. Ne pas renvoyer les événements à leur émetteur comme présence distante.
4. `receiveInteractionPreview` et `visibleInteractionNodes` sont exportés par core pour réutiliser validation, ordre et expiration dans un adaptateur. Le renderer les utilise aussi. Les coordonnées invalides, documents incompatibles et doublons de nœuds sont refusés. Ces fonctions ne modifient jamais DiagramDocument.
5. Un aperçu expire après 2 s sans nouveau message, sur l'horloge locale de réception (pas besoin d'horloges serveur/client synchronisées). Les doublons ne prolongent pas ce délai. Après `commit`, le cadre disparaît lorsque la géométrie confirmée correspond, ou au délai d'expiration. Après refus serveur, le host retire l'aperçu tout en conservant sa protection contre les anciens paquets.
6. La présence et les verrous ont leurs propres expirations côté host. Retirer les participants déconnectés des props ; le package ne peut pas deviner si un utilisateur immobile est encore connecté. Libérer les verrous à la désélection, fermeture, perte de droits ou expiration, selon la politique définie.
7. Les méthodes de publication sont non bloquantes ; l'adaptateur gère reconnexion et erreurs réseau. Les aperçus peuvent être abandonnés en cas de saturation : conserver la dernière position et prioriser les transactions définitives.

## Sélection et verrouillage

Une sélection peut être consultative : afficher le nom d'un participant n'accorde aucun droit exclusif. Pour reproduire le blocage à la sélection demandé, Scalengi doit réaliser une demande de verrou atomique : un seul propriétaire est accepté, les autres reçoivent son identité et l'UI en lecture seule. Le studio simule cette attribution avec un propriétaire par élément et vérifie le verrou avant commit.

En production, pendant l'attente de l'accord serveur, le host doit empêcher les écritures sur la cible (par `access.lockedElementIds`), ou accepter une édition optimiste avec rejet explicite. Il doit appliquer la même restriction aux commandes et aux extensions métier. Un verrou expiré ou réattribué doit empêcher un ancien propriétaire d'enregistrer ensuite : jeton/version de verrou à vérifier dans l'enveloppe transport de la transaction. Les verrous multi-éléments, pools et lanes doivent être acquis atomiquement avec un périmètre cohérent, y compris les éléments déplacés indirectement. Diagram ne choisit pas cette politique métier.

Le contour reste visible en consultation ; les champs natifs sont désactivés et les outils de modification sont masqués. Le host sécurise toujours les modifications côté serveur, même si un client contourne l'interface.

## Vérification et limites

45 tests réussis à ce jalon : les nouveaux tests couvrent aperçu avant commit sans modification du document, clonage défensif, ordre des messages, doublons sans renouvellement, expiration, annulation, disparition à la confirmation/suppression et géométries invalides. Build et vérification TypeScript passent.

Dans le navigateur : Alice sélectionne, Bob voit le propriétaire du verrou ; Bob consulte le même élément et son libellé est désactivé ; un déplacement montre un cadre nommé alors que la révision reste inchangée et qu'une transaction attend confirmation, puis les deux révisions convergent. Vérification visuelle du scénario en viewport initial étroit et 1920×1080. La référence de l'ancien Scalengi a été examinée dans le code ; comparaison visuelle en fonctionnement de l'ancien produit, test tactile, charge réseau réelle et validation multi-serveurs restent ouverts. Ne pas interpréter ces tests comme une garantie de collaboration parfaite en production.
