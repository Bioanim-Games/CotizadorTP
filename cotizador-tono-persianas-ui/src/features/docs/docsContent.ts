export interface DocSection {
  id: string;
  category: string;
  title: string;
  summary: string;
  bullets: string[];
  example?: string;
}

export const DOC_SECTIONS: DocSection[] = [
  {
    id: "cotizador-pasos",
    category: "Cotizador",
    title: "Cotización Formal en 4 Pasos (Con Bloqueo Estricto de Color)",
    summary:
      "El cotizador guía paso a paso para calcular medidas, asignar cliente, revisar insumos y generar el PDF oficial de Toño Persianas.",
    bullets: [
      "Paso 1 — Medidas y Tela: Selecciona el Producto Final (ej. SENT02), Modelo, Color (fijo) y medidas en cm. El sistema solo optimiza entre los distintos anchos de rollo disponibles para ese mismo color — nunca sustituye por otro color para mejorar precio o merma.",
      "Paso 2 — Cliente: Captura nombre, teléfono (toma 2 dígitos ocultos para el Folio), dirección y observaciones de obra.",
      "Paso 3 — Insumos y Ajustes: Revisa y ajusta la lista interna de insumos por persiana o reparación. Puedes editar el precio unitario solo para esa cotización o agregar insumos nuevos con '+ Agregar insumo' (escribe y presiona Enter para un insumo manual). Siempre verás importes netos (sin IVA) y con IVA.",
      "Paso 4 — Vista Cliente y PDF: Revisa la vista idéntica al PDF oficial (el contador PERSIANAS suma únicamente productos reales, no reparaciones), aplica descuentos promocionales rápidos antes del IVA, marca como Enviada/Vendida o descarga el PDF multipágina.",
    ],
  },
  {
    id: "reparaciones-flexibles",
    category: "Cotizador",
    title: "Reparaciones Flexibles (REP), Tela Libre, Cortesías y Patrones",
    summary:
      "Las reparaciones están separadas de los productos finales, comienzan en blanco y se adaptan tanto a trabajos rápidos sin código como a servicios con plantilla.",
    bullets: [
      "Todo en blanco y código REP: Al pulsar '+ Agregar reparación' todos los campos inician vacíos. Si no eliges un código de catálogo, la cotización usa automáticamente el código REP con la descripción libre que escribas y plantilla de insumos opcional.",
      "Códigos de catálogo de reparación: REPT* para plantillas de reparación/cambio de tela, REPI* para plantillas de solo insumos, y REPT*I* para plantillas de tela + insumos. Al elegir un código del catálogo se actualiza la plantilla de insumos por defecto y, si lleva tela default, se marca y precarga automáticamente.",
      "Cambio de regreso a Sin código (REP): Si seleccionaste un código de reparación y luego vuelves a 'Sin código (REP)', se conserva la plantilla de insumos que ya estaba elegida y se mantiene únicamente la descripción que tú escribiste.",
      "Tela libre de todo el catálogo: Al marcar 'Incluir cambio de tela' en cualquier reparación (con o sin código), puedes elegir cualquier tela activa del catálogo respetando estrictamente el bloqueo de color. Si la reparación es de solo insumos fijos, Ancho y Alto son opcionales.",
      "Cortesía / Garantía ($0): Disponible tanto en reparaciones como en servicios fijos (ej. VZ). Imprime '-' en Precio e Importe ($0 al cliente) conservando el costo de referencia por m² cuando la reparación tiene medidas.",
      "Patrones de reparaciones REP: En Inventario → Productos y Plantillas puedes consultar todas las reparaciones libres (REP) agrupadas por insumos en común y crear una nueva plantilla REPI* / REPT*I* con un clic.",
    ],
  },
  {
    id: "modo-rapido",
    category: "Cotizador",
    title: "Modo Rápido (Estimación por Modelo y Color Fijo)",
    summary:
      "Estima precios aproximados en segundos sin capturar datos de cliente, filtrando entre Productos Finales o Servicios de Reparación y respetando siempre el color fijo.",
    bullets: [
      "Color fijo por fila: Cada fila representa una combinación exacta de (Modelo + Color) y solo optimiza entre anchos de rollo dentro de ese mismo color. Puedes filtrar por Modelo y opcionalmente por Color.",
      "Lienzos editables y rotación opcional: Los lienzos se calculan automáticamente y puedes ajustarlos directamente en cada fila con recálculo inmediato. El interruptor 'Permitir rotación' (global y por fila en telas rotables) te deja decidir si deseas rotar la tela o no.",
      "Selección múltiple con resguardo: Marca una o varias filas y pulsa 'Cotizar seleccionadas (N) →' para transferirlas al Cotizador Formal (si ya tienes un borrador con cambios, el sistema te pregunta si agregarlas ahí o iniciar una nueva cotización).",
      "Vista Cliente a pantalla completa: El botón 'Vista Cliente' abre una presentación limpia para mostrar directamente al cliente, ocultando costos internos de tela/insumos, códigos TL y advertencias internas.",
    ],
  },
  {
    id: "holguras-rotacion",
    category: "Fórmulas",
    title: "Holguras, Tolerancia de Tubo, Rotación y Lienzos",
    summary:
      "Reglas técnicas para evitar entradas de luz y calcular con precisión el consumo real de tela.",
    bullets: [
      "Holguras estándar: +10 cm arriba, +10 cm abajo, +10 cm izquierda y +10 cm derecha. Si reduces algún lado a menos de 10 cm, el sistema solicita registrar el motivo.",
      "Tolerancia de tubo: Siempre se suman +30 cm verticales adicionales para el enrollado en el tubo superior.",
      "Rotación vertical: Pertenece únicamente a la tela (se activa en Inventario → Existencias → Editar tela). Si la tela es rotable y el ancho del rollo cubre el alto efectivo, la tela se rota 90° automáticamente (y en Modo Rápido puedes desactivar la rotación si el cliente prefiere el sentido estándar).",
      "Lienzos: Siempre se cobran lienzos completos. Puedes ajustar lienzos manualmente por fila en Modo Rápido o en el Cotizador Formal indicando el motivo.",
    ],
    example: "Ventana 200 × 180 cm → Ancho efectivo 220 cm, Alto efectivo 230 cm (180 + 10 + 10 + 30).",
  },
  {
    id: "precios-iva",
    category: "Precios e IVA",
    title: "Regla de Precios (6 Meses), Edición Manual e IVA",
    summary:
      "Cómo calcula Toño Persianas los costos base y cómo funcionan las ediciones manuales e IVA.",
    bullets: [
      "Regla de 6 meses: El sistema toma automáticamente el precio más alto registrado en compras de los últimos 6 meses para proteger el margen ante alzas de proveedor.",
      "Alerta >6 meses sin compra: Si un material no tiene compras recientes, se usa el último precio histórico y aparece una advertencia roja.",
      "Edición manual en Paso 3: Escribir un precio manual en un insumo ignora la regla de 6 meses solo en esa cotización (sin modificar el catálogo ni compras). Dejar el campo en blanco restaura el precio automático.",
      "IVA y Descuentos: El multiplicador estándar (2.45×) se aplica sobre el costo neto (tela + insumos). Cualquier descuento promocional se resta antes de calcular el IVA (16%).",
    ],
    example: "Fórmula final: ((Subtotal − Descuento) × (1 + IVA)). En Compras y Paso 3 siempre se muestran neto y con IVA.",
  },
  {
    id: "estados-permisos",
    category: "Cotizaciones y Roles",
    title: "Estados de Cotización, Folio y Permisos por Rol",
    summary:
      "Ciclo de vida de una cotización y qué acciones puede realizar cada perfil de usuario.",
    bullets: [
      "BORRADOR: Sin folio definitivo. Puede editarse y eliminarse de forma permanente antes de enviarse.",
      "ENVIADA: Asigna el folio oficial único (ej. 26TP12-2SH-AGOR54-AP-01 o 1RP para reparaciones) y queda archivada. Ya no se elimina; solo se puede vender o cancelar.",
      "VENDIDA (Verde): Congelada e inmutable para auditoría. Ni siquiera renombrar un código de producto o proveedor altera una cotización vendida (solo muestra una referencia visual discreta en pantalla).",
      "CANCELADA (Rojo): Reversible mediante el botón 'Revertir cancelación' para regresar a su estado anterior.",
      "Roles: Operador gestiona sus propias cotizaciones y ve las de otros en modo solo lectura. Administrador y Dueño pueden gestionar todas las cotizaciones, reasignar propietario y administrar catálogo/proveedores.",
    ],
  },
  {
    id: "codigos-proveedores",
    category: "Inventario",
    title: "Convención de Códigos (Telas TL, Insumos, Servicios REP) y Proveedores",
    summary:
      "Estándar unificado para identificar telas con color y ancho de rollo, insumos, herramientas y servicios de reparación.",
    bullets: [
      "Telas (siempre con color y ancho): TL-[FAM]-[MOD3]-[COL3]-[ANCHO]. El color es obligatorio al dar de alta una tela nueva en Compras o editarla en Existencias (botón 'Sugerir').",
      "Insumos y herramientas: [TIPO]-[DESC]-[PROV] con prefijos TUB (Tubo), COF (Cofre/Facia), CAD (Cadena), CLU (Clutch), CON (Contrapeso), SOP (Soporte), ACC (Accesorio), CSM (Consumible) y HER (Herramienta).",
      "Reparaciones y servicios: REP para reparaciones libres sin plantilla; REPT* (cambio/reparación de tela), REPI* (solo insumos) y REPT*I* (tela + insumos) para plantillas de catálogo.",
      "Catálogo de Proveedores y renombre con historial: En Inventario → Proveedores consulta todas las claves cortas (ej. MAX, BDM). Si un Dueño o Administrador cambia una clave, el sistema actualiza los códigos vinculados y guarda el historial sin tocar cotizaciones VENDIDAS.",
    ],
    example: "TL-RL-BLL-IVO-200 (Roller Long Beach Ivory 200 cm) · TUB-ENR58-MAX · REP / REPT01 / REPI01.",
  },
  {
    id: "compras-herramientas",
    category: "Inventario",
    title: "Compras de Materiales/Herramientas y Estados de Herramientas",
    summary:
      "Cómo registrar compras nuevas, crear artículos al vuelo y controlar el ciclo operativo de herramientas.",
    bullets: [
      "Compras de Insumo, Tela o Herramienta: En Inventario → Compras elige si registras un Insumo/Tela o una Herramienta, ya sea existente o '+ Nuevo artículo' con sugerencia automática de código (para telas exige Color y sugiere TL-[FAM]-[MOD3]-[COL3]-[ANCHO]).",
      "Precio neto y con IVA enlazados: Al capturar el precio sin IVA se calcula automáticamente el precio con IVA (y viceversa). En el historial toca cualquier código para desplegar su descripción completa.",
      "Actualización automática: Comprar una herramienta la crea o actualiza en Inventario → Herramientas; comprar una tela o insumo suma existencias y actualiza su precio base.",
      "Estados de Herramientas: Controla 11 estados operativos (Funcional, En uso, Mantenimiento próximo/necesario/vencido, Requiere reparación, En reparación, Inoperativa, Extraviada, Vendida, Desechada) además de la custodia por operador.",
    ],
  },
  {
    id: "offline-pwa",
    category: "Sin Conexión",
    title: "Modo Sin Conexión (PWA) y Sincronización",
    summary:
      "Toño Persianas funciona incluso cuando visitas clientes sin señal de internet.",
    bullets: [
      "Caché local automático: El catálogo de productos, telas, insumos, proveedores y plantillas se guarda en tu dispositivo cada vez que te conectas.",
      "Cotizaciones locales: Puedes usar el Cotizador Formal y Modo Rápido sin internet y generar un PDF de respaldo local.",
      "Subida automática: Al recuperar señal, presiona el indicador superior de conexión ('Sincronizar') para subir borradores y PDFs pendientes al servidor.",
    ],
  },
];
