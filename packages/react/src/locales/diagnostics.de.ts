/**
 * German text of engine and codec diagnostics, keyed by their stable code.
 * The French default lives next to each `ModelingError` or `diagnostic()` call.
 * `{name}` slots are filled with the diagnostic params.
 */
export const diagnostics = {
  "archimate.4-concept-without-open-exchange":
    "ArchiMate-4-Konzept ohne Entsprechung in Open Exchange 3.x: {key}",
  "archimate.converted-to-4-concept":
    "{originalType} in ein ArchiMate-4-Konzept umgewandelt ({mapped}).",
  "archimate.incompatible-occurrences-concept":
    "Inkompatible Vorkommen des Konzepts {ref}",
  "archimate.inconsistent-relationship": "Inkonsistente Beziehung {ref}",
  "archimate.invalid-geometry": "Ungültige ArchiMate-Geometrie: {name}",
  "archimate.invalid-open-exchange-3-x":
    "Ungültige ArchiMate-Open-Exchange-3.x-Datei",
  "archimate.missing-or-duplicate-concept-identifier":
    "Fehlender oder doppelter Bezeichner eines ArchiMate-Konzepts",
  "archimate.missing-or-duplicate-view-identifier":
    "Fehlender oder doppelter Bezeichner einer Sicht",
  "archimate.no-view-found-automatic-layout-was":
    "Keine Sicht gefunden: Eine automatische Anordnung wurde erstellt.",
  "archimate.only-first-view-imported":
    "Nur die erste Sicht von {value0} wird importiert.",
  "archimate.open-exchange-3-x-export":
    "Open-Exchange-3.x-Export: ArchiMate-4-Konzepte werden für Archi auf 3.x-Typen abgebildet.",
  "archimate.relationship-added-to-view-because-it":
    "Beziehung {ref} wurde der Sicht hinzugefügt, weil sie dort fehlte.",
  "archimate.relationship-refers-to-missing-concept-or":
    "Beziehung {id} verweist auf ein fehlendes Konzept oder eine andere nicht unterstützte Beziehung",
  "archimate.styles-extra-properties-and-model-organization":
    "Stile, zusätzliche Eigenschaften und die Modellorganisation werden in dieser ersten Version nicht übernommen.",
  "archimate.unknown-connection-endpoint":
    "Unbekannter Verbindungsendpunkt: {ref}",
  "archimate.unknown-or-duplicate-relationship":
    "Unbekannte oder doppelte ArchiMate-Beziehung: {value0}",
  "archimate.unknown-relationship-reference":
    "Unbekannter Beziehungsverweis: {ref}",
  "archimate.unknown-view-reference": "Unbekannter Verweis in der Sicht: {ref}",
  "archimate.unsupported-concept":
    "Nicht unterstütztes ArchiMate-Konzept: {value0}",
  "archimate.unsupported-relationship":
    "Nicht unterstützte ArchiMate-Beziehung: {relation}",
  "archimate.view-contains-non-elements-export":
    "Die Sicht enthält Elemente, die nicht zu ArchiMate gehören. Exportieren Sie eine reine ArchiMate-Sicht.",
  "archimate.view-too-large": "ArchiMate-Sicht zu groß",
  "bpmn.attributes-without-effect-ignored":
    "BPMN-Attribute ohne Auswirkung auf das Diagramm ignoriert: {attributes}.",
  "bpmn.boundary-event-must-have-host-activity":
    "Ein angeheftetes Ereignis muss eine Trägeraktivität haben",
  "bpmn.boundary-event-without-outgoing-flow":
    "Dieses angeheftete Ereignis hat noch keinen ausgehenden Fluss: Die BPMN-Norm verlangt einen.",
  "bpmn.call-activity-reference-reduced-to-local":
    "Verweis der Aufrufaktivität auf einen lokalen Bezeichner reduziert.",
  "bpmn.called-process-invalid-identifier":
    "Aufgerufener Prozess: ungültiger BPMN-Bezeichner",
  "bpmn.collapsed-sub-process-content-not-imported":
    "Inhalt des zugeklappten Teilprozesses nicht importiert: Nur der Rahmen bleibt erhalten.",
  "bpmn.compensation-connects-to-compensation-activity":
    "Eine Kompensation wird mit einer Kompensationsaktivität verbunden",
  "bpmn.condition-default-flow-not-allowed-for":
    "Bedingung/Standardfluss für diese Quelle nicht erlaubt",
  "bpmn.default-flow-cannot-have-condition":
    "Ein Standardfluss kann keine Bedingung haben",
  "bpmn.descriptive-non-executable-export-scalengi-styles":
    "Beschreibender, nicht ausführbarer Export. Farben bleiben erhalten; andere Scalengi-Stile und fachliche Eigenschaften sind nicht enthalten.",
  "bpmn.di-diagram-required": "Ein BPMN-DI-Diagramm ist erforderlich",
  "bpmn.duplicate-identifier": "Doppelter BPMN-Bezeichner",
  "bpmn.elements-not-retained": "Nicht übernommene BPMN-Elemente: {elements}.",
  "bpmn.elements-outside-pools-grouped":
    "BPMN-Elemente außerhalb von Pools werden beim Export in einem eigenen Teilnehmer zusammengefasst.",
  "bpmn.event-triggers-without-scalengi-shape-event":
    "Ereignisauslöser ohne passende Scalengi-Form: Das Ereignis bleibt ohne Auslöser erhalten.",
  "bpmn.events-with-multiple-triggers-only-first":
    "Ereignisse mit mehreren Auslösern: Nur der erste bleibt erhalten.",
  "bpmn.expected-definitions-root": "BPMN-Wurzelelement „definitions“ erwartet",
  "bpmn.export-refused": "BPMN-Export: {reason}",
  "bpmn.forbidden-xml-attribute": "Unzulässiges XML-Attribut",
  "bpmn.group-cannot-connected": "Eine Gruppe kann nicht verbunden werden",
  "bpmn.invalid-boolean": "Ungültiger boolescher BPMN-Wert",
  "bpmn.invalid-gateway-direction": "Ungültige Richtung des Gateways",
  "bpmn.invalid-loop-type": "Ungültiger BPMN-Schleifentyp",
  "bpmn.invalid-sequence-flow-for-start-or":
    "Ungültiger Sequenzfluss für ein Start- oder Endereignis",
  "bpmn.invalid-time-expression": "Ungültiger Zeitausdruck",
  "bpmn.invalid-xml-number": "Ungültige XML-Zahl",
  "bpmn.lane-cannot-flow-endpoint":
    "Eine Lane kann kein Endpunkt eines Flusses sein",
  "bpmn.lanes-process-without-pool-not-retained":
    "Lanes eines Prozesses ohne Pool nicht übernommen: Die Elemente behalten ihre Position.",
  "bpmn.links-that-violate-rules-omitted":
    "Verbindungen, die gegen BPMN-Regeln verstoßen, ausgelassen ({n}): {message}",
  "bpmn.links-to-elements-not-imported-omitted":
    "Verbindungen zu nicht importierten Elementen ausgelassen: {orphanLinks}.",
  "bpmn.links-with-more-than-bends-last":
    "Verbindungen mit mehr als {MAX_WAYPOINTS} Knickpunkten: Die letzten Knickpunkte werden vereinfacht.",
  "bpmn.malformed-xml": "Fehlerhaftes XML",
  "bpmn.message-flow-must-connect-two-different":
    "Ein Nachrichtenfluss muss zwei verschiedene Teilnehmer verbinden",
  "bpmn.nested-lanes-only-leaf-lanes-retained":
    "Verschachtelte Lanes: Nur die Lanes der untersten Ebene bleiben erhalten.",
  "bpmn.no-drawn-elements-to-import":
    "Keine gezeichneten BPMN-Elemente zum Importieren",
  "bpmn.no-elements-to-export": "Keine BPMN-Elemente zum Exportieren",
  "bpmn.only-first-diagram-in-file-imported":
    "Nur das erste Diagramm der Datei wird importiert.",
  "bpmn.processes-absent-from-main-diagram-not":
    "Im Hauptdiagramm fehlende Prozesse nicht importiert (weder Pool noch Zeichnung).",
  "bpmn.references-to-definitions-outside-file-ignored":
    "Verweise auf Definitionen außerhalb der Datei ignoriert.",
  "bpmn.sequence-flow-must-stay-in-its":
    "Ein Sequenzfluss muss in seinem Prozess bleiben; verwenden Sie zwischen Pools einen Nachrichtenfluss.",
  "bpmn.sequence-flow-stays-inside-its-sub":
    "Ein Sequenzfluss bleibt innerhalb seines Teilprozesses.",
  "bpmn.shape-not-exportable-shape":
    "Die Form {shapeId} ist keine exportierbare BPMN-Form.",
  "bpmn.source-can-only-have-one-default":
    "Eine Quelle kann nur einen Standardfluss haben",
  "bpmn.transactions-and-ad-hoc-sub-processes":
    "Transaktionen und Ad-hoc-Teilprozesse als Teilprozesse übernommen.",
  "bpmn.two-data-items-cannot-connect-directly":
    "Zwei Datenelemente können nicht direkt verbunden werden",
  "bpmn.unknown-type": "Unbekannter BPMN-Typ",
  "bpmn.unsupported-link-type": "Nicht unterstützter BPMN-Verbindungstyp",
  "bpmn.unsupported-xml-namespace":
    "Nicht unterstützter XML-Namensraum: {namespaceURI}",
  "bpmn.xml-structure-too-large": "XML-Struktur zu groß",
  "core.action-depends-on-rejected-change":
    "Die Aktion hängt von einer abgelehnten Änderung ab",
  "core.attached-element-shares-its-host-s":
    "Ein angeheftetes Element teilt den Container seines Trägerelements",
  "core.change-cannot-replace-document-identity":
    "Eine Änderung kann die Identität des Dokuments nicht ersetzen",
  "core.conflicting-mutations": "Widersprüchliche Mutationen",
  "core.container-cycle": "Zyklus zwischen Containern",
  "core.container-without-lanes": "Container ohne Lanes",
  "core.diagram-would-exceed-maximum-size":
    "Das Diagramm würde die maximale Größe überschreiten",
  "core.document-too-large": "Dokument zu groß",
  "core.dtds-and-xml-entities-forbidden":
    "DTDs und XML-Entitäten sind nicht erlaubt",
  "core.duplicate-format": "Doppeltes Format: {id}",
  "core.duplicate-mutation": "Doppelte Mutation",
  "core.duplicate-node": "Doppelter Knoten",
  "core.duplicate-or-orphaned-link": "Doppelte oder verwaiste Verbindung",
  "core.duplicate-transactions": "Doppelte Transaktionen",
  "core.empty-this-container-before-changing-its":
    "Leeren Sie diesen Container, bevor Sie seine Form ändern.",
  "core.enlarge-container-before-placing-this-element":
    "Vergrößern Sie den Container, bevor Sie dieses Element darin platzieren.",
  "core.file-too-large": "Datei zu groß",
  "core.history-changed-during-action":
    "Der Verlauf hat sich während der Aktion geändert",
  "core.incompatible-document": "Inkompatibles Dokument",
  "core.incompatible-snapshot": "Inkompatibler Snapshot",
  "core.invalid-alignment": "Ungültige Ausrichtung",
  "core.invalid-anchor-point": "Ungültiger Ankerpunkt",
  "core.invalid-label-position": "Ungültige Textposition",
  "core.invalid-attachment": "Ungültige Anheftung",
  "core.invalid-boolean-style": "Ungültiger boolescher Stil",
  "core.invalid-checkpoint": "Ungültiger Prüfpunkt",
  "core.invalid-color": "Ungültige Farbe",
  "core.invalid-container": "Ungültiger Container",
  "core.invalid-dimensions": "Ungültige Abmessungen",
  "core.invalid-document-or-unsupported-version":
    "Ungültiges Dokument oder nicht unterstützte Version",
  "core.invalid-element": "Ungültiges Element",
  "core.invalid-element-type": "Ungültiger Elementtyp",
  "core.invalid-field": "Ungültiges Feld",
  "core.invalid-fragment": "Der kopierte Inhalt kann nicht gelesen werden",
  "core.invalid-height": "Ungültige Höhe",
  "core.invalid-history-dependencies": "Ungültige Abhängigkeiten im Verlauf",
  "core.invalid-history-limits": "Ungültige Grenzen des Verlaufs",
  "core.invalid-interaction-preview": "Ungültige Interaktionsvorschau",
  "core.invalid-label": "Ungültige Beschriftung",
  "core.invalid-library": "Ungültige Bibliothek: {id}",
  "core.invalid-link": "Ungültige Verbindung",
  "core.invalid-mutation": "Ungültige Mutation",
  "core.invalid-node-or-unknown-shape":
    "Ungültiger Knoten oder unbekannte Form",
  "core.invalid-orientation": "Ungültige Ausrichtung",
  "core.invalid-position": "Ungültige Position",
  "core.invalid-precondition": "Ungültige Vorbedingung",
  "core.invalid-preview-geometry": "Ungültige Geometrie der Vorschau",
  "core.invalid-properties": "Ungültige Eigenschaften",
  "core.invalid-property": "Ungültige Eigenschaft",
  "core.invalid-revision": "Ungültige Revision",
  "core.invalid-routing": "Ungültige Linienführung",
  "core.invalid-shape-dimensions": "Ungültige Abmessungen der Form",
  "core.invalid-shape-identifier": "Ungültiger Bezeichner der Form: {id}",
  "core.invalid-source-port": "Ungültiger Quellanschluss",
  "core.invalid-style": "Ungültiger Stil",
  "core.invalid-style-value": "Ungültiger Stilwert",
  "core.invalid-target-port": "Ungültiger Zielanschluss",
  "core.invalid-title": "Ungültiger Titel",
  "core.invalid-transaction": "Ungültige Transaktion",
  "core.invalid-transaction-result": "Ungültiges Transaktionsergebnis",
  "core.invalid-waypoints": "Ungültige Wegpunkte",
  "core.invalid-xml-file": "Ungültige XML-Datei",
  "core.lane-not-found": "Lane nicht gefunden",
  "core.lanes-must-belong-to-same-pool":
    "Die Lanes müssen zum selben Pool gehören",
  "core.link-not-found": "Verbindung nicht gefunden: {edgeId}",
  "core.local-edit-based-on-outdated-revision":
    "Lokale Bearbeitung auf Grundlage einer veralteten Revision",
  "core.missing-or-duplicate-results-for-pending":
    "Fehlende oder doppelte Ergebnisse für ausstehende Transaktionen",
  "core.missing-revision-resynchronization-required":
    "Fehlende Revision: erneute Synchronisierung erforderlich",
  "core.node-not-found": "Knoten nicht gefunden: {id}",
  "core.place-this-lane-entirely-inside-pool":
    "Platzieren Sie diese Lane vollständig in einem Pool.",
  "core.required-container-missing": "Erforderlicher Container fehlt",
  "core.revision-out-range": "Revision außerhalb des zulässigen Bereichs",
  "core.shape-cannot-connect-to-itself-in":
    "Eine Form kann in diesem ersten Vertrag nicht mit sich selbst verbunden werden",
  "core.shape-declared-more-than-once": "Form mehrfach deklariert: {id}",
  "core.shape-outside-library": "Form außerhalb der Bibliothek: {id}",
  "core.this-container-does-not-support-both":
    "Dieser Container unterstützt nicht beide Ausrichtungen",
  "core.transaction-identifier-reused":
    "Transaktionsbezeichner wiederverwendet",
  "core.transaction-too-large-or-missing":
    "Transaktion zu groß oder nicht vorhanden",
  "core.unknown-field": "Unbekanntes Feld: {field}",
  "core.unknown-mutation": "Unbekannte Mutation",
  "core.unknown-shape": "Unbekannte Form: {shapeId}",
  "core.unknown-style": "Unbekannter Stil: {key}",
  "core.xml-file-has-too-many-elements":
    "Die XML-Datei enthält zu viele Elemente",
  "core.xml-file-nested-too-deeply": "Die XML-Datei ist zu tief verschachtelt",
  "diagram-xml.containers-not-supported-by-this":
    "Container werden von diesem XML-Export nicht unterstützt; verwenden Sie JSON oder BPMN.",
  "diagram-xml.duplicate-or-missing-identifier":
    "Doppelter oder fehlender XML-Bezeichner",
  "diagram-xml.enriched-objects-not-supported-yet":
    "Erweiterte XML-Objekte werden noch nicht unterstützt.",
  "diagram-xml.export-only-covers-simple-shape":
    "Der XML-Export deckt nur Pakete mit einfachen Formen ab. Verwenden Sie BPMN-XML für BPMN.",
  "diagram-xml.groups-require-container-support":
    "XML-Gruppen erfordern Unterstützung für Container.",
  "diagram-xml.html-diagram-labels-require-dedicated-conversion":
    "HTML-Beschriftungen im Diagramm erfordern eine eigene Konvertierung.",
  "diagram-xml.import-supports-single-uncompressed":
    "Der XML-Import unterstützt ein einzelnes, unkomprimiertes XML-Diagramm.",
  "diagram-xml.invalid-diagram": "Ungültiges Diagramm-XML",
  "diagram-xml.link-waypoints-and-markers-recalculated":
    "Wegpunkte und Markierungen der Verbindungen neu berechnet.",
  "diagram-xml.link-without-endpoint": "XML-Verbindung ohne Endpunkt",
  "diagram-xml.relative-geometry-not-supported":
    "Relative Geometrie nicht unterstützt",
  "diagram-xml.simple-shape-export-business-properties":
    "XML-Export für einfache Formen: Fachliche Eigenschaften, Animationen und eigene Linienführungen werden nicht übernommen.",
  "diagram-xml.special-color-not-retained":
    "Besondere Farbe nicht übernommen: {value0}",
  "diagram-xml.styles-not-retained": "Nicht übernommene Stile: {unknown}",
  "diagram-xml.unsupported-shape": "Nicht unterstützte XML-Form: {kind}",
  "layout.diagram-cannot-be-laid-out":
    "Dieses Diagramm kann nicht automatisch angeordnet werden: {reason}",
  "uml.abstraction-imported-as-dependency":
    "Abstraktion {id} als Abhängigkeit importiert.",
  "uml.association-connects-two-classifiers-fix-relationship":
    "Eine Assoziation verbindet zwei Klassifizierer: Korrigieren Sie die Beziehung vor dem Export.",
  "uml.association-endpoint-missing": "Endpunkt {id} der Assoziation fehlt.",
  "uml.dependency-has-multiple-clients-or-suppliers":
    "Abhängigkeit {id} hat mehrere Clients oder Supplier: Nur die jeweils ersten werden gezeichnet.",
  "uml.diagram-nested-too-deeply": "XMI-Diagramm zu tief verschachtelt",
  "uml.duplicate-identifier": "Doppelter XMI-Bezeichner: {id}",
  "uml.element-s-outside-class-diagram-scope":
    "{count} Element(e) vom Typ {type} außerhalb des Umfangs von Klassendiagrammen: nicht importiert.",
  "uml.generalization-connects-two-classifiers-fix-relationship":
    "Eine Generalisierung verbindet zwei Klassifizierer: Korrigieren Sie die Beziehung vor dem Export.",
  "uml.generalization-has-no-name-in":
    "Eine Generalisierung hat in UML keinen Namen: Ihre Beschriftung bleibt nur für Scalengi erhalten.",
  "uml.incompatible-occurrences-element":
    "Inkompatible Vorkommen des Elements {key}",
  "uml.invalid-2-x-file":
    "Ungültige UML-2.x-XMI-Datei: kein UML-Modell oder -Paket gefunden.",
  "uml.invalid-attribute-exported-by-name-only":
    "Ungültiges Attribut nur mit seinem Namen exportiert: {line}",
  "uml.invalid-geometry": "Ungültige XMI-Geometrie",
  "uml.invalid-literal-exported-unchanged":
    "Ungültiges Literal unverändert exportiert: {line}",
  "uml.invalid-multiplicity-ignored":
    "Ungültige Multiplizität ignoriert: {raw}",
  "uml.invalid-operation-exported-by-name-only":
    "Ungültige Operation nur mit ihrem Namen exportiert: {line}",
  "uml.link-to-unsupported-element-ignored":
    "Verbindung zu einem nicht unterstützten Element ({value0}): ignoriert.",
  "uml.link-without-displayed-endpoint-ignored":
    "Verbindung {value0} ohne dargestellten Endpunkt: ignoriert.",
  "uml.malformed": "Fehlerhaftes XMI",
  "uml.model-too-large": "UML-Modell zu groß",
  "uml.models-found-their-elements-merged":
    "{value0} Modelle gefunden: Ihre Elemente werden zusammengeführt.",
  "uml.modifier-not-exported-its-reference-not":
    "Modifikator {{modifier}} von {where} nicht exportiert: Sein Verweis ist nicht dargestellt.",
  "uml.nested-too-deeply": "XMI zu tief verschachtelt",
  "uml.no-di-diagram-elements-arranged":
    "Kein UML-DI-Diagramm: Die Elemente werden automatisch angeordnet.",
  "uml.non-binary-association-not-imported":
    "Nicht binäre Assoziation {id}: nicht importiert.",
  "uml.only-diagram-imported-out":
    "Nur das Diagramm „{value0}“ von insgesamt {value1} wird importiert.",
  "uml.too-large": "XMI zu groß",
  "uml.view-contains-non-elements-export":
    "Die Sicht enthält Elemente, die nicht zu UML gehören. Exportieren Sie eine reine UML-Sicht.",
};
