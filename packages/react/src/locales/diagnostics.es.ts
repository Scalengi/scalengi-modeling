/**
 * Spanish text of engine and codec diagnostics, keyed by their stable code.
 * The French default lives next to each `ModelingError` or `diagnostic()` call.
 * `{name}` slots are filled with the diagnostic params.
 */
export const diagnostics: Readonly<Record<string, string>> = {
  "archimate.4-concept-without-open-exchange":
    "Concepto ArchiMate 4 sin equivalente en Open Exchange 3.x: {key}",
  "archimate.converted-to-4-concept":
    "{originalType} convertido en un concepto ArchiMate 4 ({mapped}).",
  "archimate.incompatible-occurrences-concept":
    "Apariciones incompatibles del concepto {ref}",
  "archimate.inconsistent-relationship": "Relación {ref} incoherente",
  "archimate.invalid-geometry": "Geometría ArchiMate no válida: {name}",
  "archimate.invalid-open-exchange-3-x":
    "Archivo ArchiMate Open Exchange 3.x no válido",
  "archimate.missing-or-duplicate-concept-identifier":
    "Identificador de concepto ArchiMate ausente o duplicado",
  "archimate.missing-or-duplicate-view-identifier":
    "Identificador de vista ausente o duplicado",
  "archimate.no-view-found-automatic-layout-was":
    "No se encontró ninguna vista: se creó una distribución automática.",
  "archimate.only-first-view-imported":
    "Solo se importa la primera vista de {value0}.",
  "archimate.open-exchange-3-x-export":
    "Exportación Open Exchange 3.x: los conceptos ArchiMate 4 se proyectan a tipos 3.x para Archi.",
  "archimate.relationship-added-to-view-because-it":
    "Relación {ref} añadida a la vista porque faltaba.",
  "archimate.relationship-refers-to-missing-concept-or":
    "La relación {id} apunta a un concepto ausente u otra relación no compatible",
  "archimate.styles-extra-properties-and-model-organization":
    "Esta primera versión no conserva estilos, propiedades adicionales ni organización del modelo.",
  "archimate.unknown-connection-endpoint":
    "Extremo de conexión desconocido: {ref}",
  "archimate.unknown-or-duplicate-relationship":
    "Relación ArchiMate desconocida o duplicada: {value0}",
  "archimate.unknown-relationship-reference":
    "Referencia de relación desconocida: {ref}",
  "archimate.unknown-view-reference": "Referencia de vista desconocida: {ref}",
  "archimate.unsupported-concept": "Concepto ArchiMate no compatible: {value0}",
  "archimate.unsupported-relationship":
    "Relación ArchiMate no compatible: {relation}",
  "archimate.view-contains-non-elements-export":
    "La vista contiene elementos ajenos a ArchiMate. Exporte una vista solo de ArchiMate.",
  "archimate.view-too-large": "Vista ArchiMate demasiado grande",
  "bpmn.attributes-without-effect-ignored":
    "Atributos BPMN sin efecto en el diagrama ignorados: {attributes}.",
  "bpmn.boundary-event-must-have-host-activity":
    "Un evento de borde debe tener una actividad anfitriona",
  "bpmn.boundary-event-without-outgoing-flow":
    "Este evento de borde aún no tiene flujo de salida: BPMN requiere uno.",
  "bpmn.call-activity-reference-reduced-to-local":
    "Referencia de actividad de llamada reducida a un identificador local.",
  "bpmn.called-process-invalid-identifier":
    "Proceso llamado: identificador BPMN no válido",
  "bpmn.collapsed-sub-process-content-not-imported":
    "Contenido de los subprocesos contraídos no importado: solo se conserva el marco.",
  "bpmn.compensation-connects-to-compensation-activity":
    "Una compensación se conecta a una actividad de compensación",
  "bpmn.condition-default-flow-not-allowed-for":
    "Condición/flujo predeterminado no permitido para este origen",
  "bpmn.default-flow-cannot-have-condition":
    "Un flujo predeterminado no puede tener condición",
  "bpmn.descriptive-non-executable-export-scalengi-styles":
    "Exportación descriptiva no ejecutable. Se conservan los colores; no incluye los demás estilos ni las propiedades de negocio de Scalengi.",
  "bpmn.di-diagram-required": "Se requiere un diagrama BPMN DI",
  "bpmn.duplicate-identifier": "Identificador BPMN duplicado",
  "bpmn.elements-not-retained": "Elementos BPMN no conservados: {elements}.",
  "bpmn.elements-outside-pools-grouped":
    "Los elementos BPMN fuera de los pools se agrupan en un participante independiente al exportar.",
  "bpmn.event-triggers-without-scalengi-shape-event":
    "Desencadenantes de evento sin forma Scalengi: el evento se conserva sin desencadenante.",
  "bpmn.events-with-multiple-triggers-only-first":
    "Eventos con varios desencadenantes: solo se conserva el primero.",
  "bpmn.expected-definitions-root": "Se esperaba una raíz BPMN definitions",
  "bpmn.export-refused": "Exportación BPMN: {reason}",
  "bpmn.forbidden-xml-attribute": "Atributo XML prohibido",
  "bpmn.group-cannot-connected": "Un grupo no puede conectarse",
  "bpmn.invalid-boolean": "Booleano BPMN no válido",
  "bpmn.invalid-gateway-direction": "Dirección de compuerta no válida",
  "bpmn.invalid-loop-type": "Tipo de bucle BPMN no válido",
  "bpmn.invalid-sequence-flow-for-start-or":
    "Flujo de secuencia no válido para un evento de inicio o fin",
  "bpmn.invalid-time-expression": "Expresión temporal no válida",
  "bpmn.invalid-xml-number": "Número XML no válido",
  "bpmn.lane-cannot-flow-endpoint":
    "Un carril no puede ser un extremo de flujo",
  "bpmn.lanes-process-without-pool-not-retained":
    "Carriles de un proceso sin pool no conservados: los elementos mantienen su posición.",
  "bpmn.links-that-violate-rules-omitted":
    "Enlaces que incumplen las reglas BPMN omitidos ({n}): {message}",
  "bpmn.links-to-elements-not-imported-omitted":
    "Enlaces a elementos no importados omitidos: {orphanLinks}.",
  "bpmn.links-with-more-than-bends-last":
    "Enlaces con más de {MAX_WAYPOINTS} codos: se simplifican los últimos codos.",
  "bpmn.malformed-xml": "XML mal formado",
  "bpmn.message-flow-must-connect-two-different":
    "Un flujo de mensaje debe conectar dos participantes distintos",
  "bpmn.nested-lanes-only-leaf-lanes-retained":
    "Carriles anidados: solo se conservan los del último nivel.",
  "bpmn.no-drawn-elements-to-import":
    "No hay elementos BPMN dibujados para importar",
  "bpmn.no-elements-to-export": "No hay elementos BPMN para exportar",
  "bpmn.only-first-diagram-in-file-imported":
    "Solo se importa el primer diagrama del archivo.",
  "bpmn.processes-absent-from-main-diagram-not":
    "Procesos ausentes del diagrama principal no importados (sin pool ni dibujo).",
  "bpmn.references-to-definitions-outside-file-ignored":
    "Referencias a definiciones externas al archivo ignoradas.",
  "bpmn.sequence-flow-must-stay-in-its":
    "Un flujo de secuencia debe permanecer en su proceso; use un flujo de mensaje entre pools.",
  "bpmn.sequence-flow-stays-inside-its-sub":
    "Un flujo de secuencia permanece dentro de su subproceso.",
  "bpmn.shape-not-exportable-shape":
    "La forma {shapeId} no es una forma BPMN exportable.",
  "bpmn.source-can-only-have-one-default":
    "Un origen solo puede tener un flujo predeterminado",
  "bpmn.transactions-and-ad-hoc-sub-processes":
    "Transacciones y subprocesos ad hoc conservados como subprocesos.",
  "bpmn.two-data-items-cannot-connect-directly":
    "Dos datos no se conectan directamente",
  "bpmn.unknown-type": "Tipo BPMN desconocido",
  "bpmn.unsupported-link-type": "Tipo de enlace BPMN no compatible",
  "bpmn.unsupported-xml-namespace":
    "Espacio de nombres XML no compatible: {namespaceURI}",
  "bpmn.xml-structure-too-large": "Estructura XML demasiado grande",
  "core.action-depends-on-rejected-change":
    "La acción depende de un cambio rechazado",
  "core.attached-element-shares-its-host-s":
    "Un elemento adjunto comparte el contenedor de su anfitrión",
  "core.change-cannot-replace-document-identity":
    "Un cambio no puede reemplazar la identidad del documento",
  "core.conflicting-mutations": "Mutaciones contradictorias",
  "core.container-cycle": "Ciclo de contenedores",
  "core.container-without-lanes": "Contenedor sin carriles",
  "core.diagram-would-exceed-maximum-size":
    "El diagrama superaría el tamaño máximo",
  "core.document-too-large": "Documento demasiado grande",
  "core.dtds-and-xml-entities-forbidden":
    "Las DTD y las entidades XML están prohibidas",
  "core.duplicate-format": "Formato duplicado: {id}",
  "core.duplicate-mutation": "Mutación duplicada",
  "core.duplicate-node": "Nodo duplicado",
  "core.duplicate-or-orphaned-link": "Enlace duplicado o huérfano",
  "core.duplicate-transactions": "Transacciones duplicadas",
  "core.empty-this-container-before-changing-its":
    "Vacíe este contenedor antes de cambiar su forma.",
  "core.enlarge-container-before-placing-this-element":
    "Amplíe el contenedor antes de colocar este elemento dentro.",
  "core.file-too-large": "Archivo demasiado grande",
  "core.history-changed-during-action": "El historial cambió durante la acción",
  "core.incompatible-document": "Documento incompatible",
  "core.incompatible-snapshot": "Instantánea incompatible",
  "core.invalid-alignment": "Alineación no válida",
  "core.invalid-anchor-point": "Punto de anclaje no válido",
  "core.invalid-label-position": "Posición del texto no válida",
  "core.invalid-attachment": "Adjunto no válido",
  "core.invalid-boolean-style": "Estilo booleano no válido",
  "core.invalid-checkpoint": "Punto de control no válido",
  "core.invalid-color": "Color no válido",
  "core.invalid-container": "Contenedor no válido",
  "core.invalid-dimensions": "Dimensiones no válidas",
  "core.invalid-document-or-unsupported-version":
    "Documento no válido o versión no compatible",
  "core.invalid-element": "Elemento no válido",
  "core.invalid-element-type": "Tipo de elemento no válido",
  "core.invalid-field": "Campo no válido",
  "core.invalid-fragment": "No se puede leer el contenido copiado",
  "core.invalid-height": "Alto no válido",
  "core.invalid-history-dependencies": "Dependencias de historial no válidas",
  "core.invalid-history-limits": "Límites de historial no válidos",
  "core.invalid-interaction-preview": "Vista previa de interacción no válida",
  "core.invalid-label": "Etiqueta no válida",
  "core.invalid-library": "Biblioteca no válida: {id}",
  "core.invalid-link": "Enlace no válido",
  "core.invalid-mutation": "Mutación no válida",
  "core.invalid-node-or-unknown-shape": "Nodo no válido o forma desconocida",
  "core.invalid-orientation": "Orientación no válida",
  "core.invalid-position": "Posición no válida",
  "core.invalid-precondition": "Precondición no válida",
  "core.invalid-preview-geometry": "Geometría de vista previa no válida",
  "core.invalid-properties": "Propiedades no válidas",
  "core.invalid-property": "Propiedad no válida",
  "core.invalid-revision": "Revisión no válida",
  "core.invalid-routing": "Trazado no válido",
  "core.invalid-shape-dimensions": "Dimensiones de forma no válidas",
  "core.invalid-shape-identifier": "Identificador de forma no válido: {id}",
  "core.invalid-source-port": "Puerto de origen no válido",
  "core.invalid-style": "Estilo no válido",
  "core.invalid-style-value": "Valor de estilo no válido",
  "core.invalid-target-port": "Puerto de destino no válido",
  "core.invalid-title": "Título no válido",
  "core.invalid-transaction": "Transacción no válida",
  "core.invalid-transaction-result": "Resultado de transacción no válido",
  "core.invalid-waypoints": "Puntos de paso no válidos",
  "core.invalid-xml-file": "Archivo XML no válido",
  "core.lane-not-found": "Carril no encontrado",
  "core.lanes-must-belong-to-same-pool":
    "Los carriles deben pertenecer al mismo pool",
  "core.link-not-found": "Enlace no encontrado: {edgeId}",
  "core.local-edit-based-on-outdated-revision":
    "Edición local basada en una revisión obsoleta",
  "core.missing-or-duplicate-results-for-pending":
    "Resultados ausentes o duplicados para transacciones pendientes",
  "core.missing-revision-resynchronization-required":
    "Falta una revisión: se requiere resincronización",
  "core.node-not-found": "Nodo no encontrado: {id}",
  "core.place-this-lane-entirely-inside-pool":
    "Coloque este carril completamente dentro de un pool.",
  "core.required-container-missing": "Falta un contenedor obligatorio",
  "core.revision-out-range": "Revisión fuera de rango",
  "core.shape-cannot-connect-to-itself-in":
    "Una forma no puede conectarse consigo misma en este contrato inicial",
  "core.shape-declared-more-than-once": "Forma declarada varias veces: {id}",
  "core.shape-outside-library": "Forma fuera de la biblioteca: {id}",
  "core.this-container-does-not-support-both":
    "Este contenedor no admite ambas orientaciones",
  "core.transaction-identifier-reused":
    "Identificador de transacción reutilizado",
  "core.transaction-too-large-or-missing":
    "Transacción demasiado grande o ausente",
  "core.unknown-field": "Campo desconocido: {field}",
  "core.unknown-mutation": "Mutación desconocida",
  "core.unknown-shape": "Forma desconocida: {shapeId}",
  "core.unknown-style": "Estilo desconocido: {key}",
  "core.xml-file-has-too-many-elements":
    "El archivo XML tiene demasiados elementos",
  "core.xml-file-nested-too-deeply": "El archivo XML está demasiado anidado",
  "diagram-xml.containers-not-supported-by-this":
    "Esta exportación XML no admite contenedores; use JSON o BPMN.",
  "diagram-xml.duplicate-or-missing-identifier":
    "Identificador XML duplicado o ausente",
  "diagram-xml.enriched-objects-not-supported-yet":
    "Los objetos XML enriquecidos aún no son compatibles.",
  "diagram-xml.export-only-covers-simple-shape":
    "La exportación XML solo cubre paquetes de formas simples. Use BPMN XML para BPMN.",
  "diagram-xml.groups-require-container-support":
    "Los grupos XML requieren soporte de contenedores.",
  "diagram-xml.html-diagram-labels-require-dedicated-conversion":
    "Las etiquetas HTML del diagrama requieren una conversión específica.",
  "diagram-xml.import-supports-single-uncompressed":
    "La importación XML admite un solo diagrama XML sin comprimir.",
  "diagram-xml.invalid-diagram": "XML de diagrama no válido",
  "diagram-xml.link-waypoints-and-markers-recalculated":
    "Puntos de paso y marcadores de enlaces recalculados.",
  "diagram-xml.link-without-endpoint": "Enlace XML sin extremo",
  "diagram-xml.relative-geometry-not-supported":
    "Geometría relativa no compatible",
  "diagram-xml.simple-shape-export-business-properties":
    "Exportación XML de formas simples: no se conservan propiedades de negocio, animaciones ni trazados personalizados.",
  "diagram-xml.special-color-not-retained":
    "Color especial no conservado: {value0}",
  "diagram-xml.styles-not-retained": "Estilos no conservados: {unknown}",
  "diagram-xml.unsupported-shape": "Forma XML no compatible: {kind}",
  "layout.diagram-cannot-be-laid-out":
    "Este diagrama no se puede ordenar: {reason}",
  "uml.abstraction-imported-as-dependency":
    "Abstracción {id} importada como dependencia.",
  "uml.association-connects-two-classifiers-fix-relationship":
    "Una asociación conecta dos clasificadores: corrija la relación antes de exportar.",
  "uml.association-endpoint-missing": "Falta el extremo de asociación {id}.",
  "uml.dependency-has-multiple-clients-or-suppliers":
    "La dependencia {id} tiene varios clientes o proveedores: solo se dibujan los primeros.",
  "uml.diagram-nested-too-deeply": "Diagrama XMI demasiado anidado",
  "uml.duplicate-identifier": "Identificador XMI duplicado: {id}",
  "uml.element-s-outside-class-diagram-scope":
    "{count} elemento(s) {type} fuera del ámbito del diagrama de clases: no importados.",
  "uml.generalization-connects-two-classifiers-fix-relationship":
    "Una generalización conecta dos clasificadores: corrija la relación antes de exportar.",
  "uml.generalization-has-no-name-in":
    "Una generalización no tiene nombre en UML: su etiqueta se conserva solo para Scalengi.",
  "uml.incompatible-occurrences-element":
    "Apariciones incompatibles del elemento {key}",
  "uml.invalid-2-x-file":
    "Archivo XMI UML 2.x no válido: no se encontró ningún modelo ni paquete UML.",
  "uml.invalid-attribute-exported-by-name-only":
    "Atributo no válido exportado solo por su nombre: {line}",
  "uml.invalid-geometry": "Geometría XMI no válida",
  "uml.invalid-literal-exported-unchanged":
    "Literal no válido exportado tal cual: {line}",
  "uml.invalid-multiplicity-ignored": "Multiplicidad no válida ignorada: {raw}",
  "uml.invalid-operation-exported-by-name-only":
    "Operación no válida exportada solo por su nombre: {line}",
  "uml.link-to-unsupported-element-ignored":
    "Enlace a un elemento no compatible ({value0}): ignorado.",
  "uml.link-without-displayed-endpoint-ignored":
    "Enlace {value0} sin extremo visible: ignorado.",
  "uml.malformed": "XMI mal formado",
  "uml.model-too-large": "Modelo UML demasiado grande",
  "uml.models-found-their-elements-merged":
    "Se encontraron {value0} modelos: sus elementos se reúnen.",
  "uml.modifier-not-exported-its-reference-not":
    "Modificador {{modifier}} de {where} no exportado: su referencia no está representada.",
  "uml.nested-too-deeply": "XMI demasiado anidado",
  "uml.no-di-diagram-elements-arranged":
    "Sin diagrama UML DI: los elementos se distribuyen automáticamente.",
  "uml.non-binary-association-not-imported":
    "Asociación no binaria {id}: no importada.",
  "uml.only-diagram-imported-out":
    "Solo se importa el diagrama «{value0}» de {value1}.",
  "uml.too-large": "XMI demasiado grande",
  "uml.view-contains-non-elements-export":
    "La vista contiene elementos ajenos a UML. Exporte una vista solo de UML.",
};
