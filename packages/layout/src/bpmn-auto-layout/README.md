# Adapted layout engine

The files in this folder come from
[bpmn-auto-layout](https://github.com/bpmn-io/bpmn-auto-layout) 2.0.0-alpha.2
(commit 47db1dba4a66111a0829af31c7f76e1216872bec), under the MIT licence kept
in [LICENSE](LICENSE). They are part of Scalengi Modeling's source, not a
dependency.

Changes from upstream:

- The `moddle` and `diagram-js` types are replaced by the small local types in
  `moddle.ts`, so the folder needs no package of its own; the type declaration
  files became plain `.ts` modules.
- `di/DiUtil.ts` lets the caller give each element its size
  (`withElementSizes`), so shapes keep the sizes the editor draws.
- Shapes are 60 px apart instead of 100 across and 80 down
  (`HORIZONTAL_GAP`, `VERTICAL_GAP`), and a data store stays inside its pool
  (`isExteriorArtifact`).
- A link that has no simple channel takes the cheapest of the clear
  candidates, and the shortest-path search looks near its two ends first,
  so large lanes keep short routes (`SequenceFlowRouting.ts`,
  `OrthogonalRouting.ts`).
- A complex gateway is laid out like the other gateways instead of
  refusing the diagram (`Predicates.ts`).
- Links that cross others squarely compete with long detours, each crossing
  paid for (`SequenceFlowRouting.ts`, `FinalizeConnections.ts`).
- Link events are no longer checked: one without its partner, or several with
  the same name, does not stop the layout (`validateScope.ts`).
- An artifact with no free place next to its owner goes below the diagram
  instead of stopping the layout (`artifacts/Placement.ts`).
- Lanes keep 40 px above and below their content instead of 80
  (`LANE_VERTICAL_PADDING`), so they are not taller than needed.
- When no route avoids every shape, a sequence flow gets a plain elbow
  instead of stopping the whole layout (`routePerimeterOrThrow`), and a link
  from a shape to itself gets its smallest loop (`routeSelfLoop`).
- Formatting follows this repository's Prettier settings.

The adapter around it is `../engine.ts` and `../model-adapter.ts`.
