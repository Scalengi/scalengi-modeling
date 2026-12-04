# Interface intégrable

Adaptateur React Flow et premier banc de parité UI : barre flottante avec les icônes Lucide de Scalengi, bibliothèque au-dessus, drag-and-drop de formes, libellé de nœud sans titre de type et ajout rapide extérieur au nœud.

Cette première preuve reste incomplète. Elle doit être comparée à l’éditeur Scalengi pour les positions, états de survol, modes de connexion, redimensionnement, variantes de bibliothèques, clavier et responsive. Les critères sont dans `docs/parite-editor.md`.

Le provider et tous les types du moteur de rendu sont internes. Les intégrateurs utilisent `DiagramEditor` seul, la composition `DiagramProvider` / `DiagramCanvas` / `DiagramInspector` et `useDiagramEditor`, ou le Workbench prêt à l’emploi. Voir `docs/integration.md` et ADR 0013.
