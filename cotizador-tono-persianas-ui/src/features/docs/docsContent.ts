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
    title: "Cotización Formal en 4 Pasos",
    summary:
      "El cotizador guía paso a paso para calcular medidas, asignar cliente, revisar insumos y generar el PDF oficial de Toño Persianas.",
    bullets: [
      "Paso 1 — Medidas y Tela: Selecciona el Producto Final (ej. SENT02), Modelo, Color y medidas de la ventana en cm. El sistema elige automáticamente el rollo óptimo y permite cambiarlo manualmente con botón para volver al recomendado.",
      "Paso 2 — Cliente: Captura nombre, teléfono (toma 2 dígitos ocultos para el Folio), dirección y observaciones de obra.",
      "Paso 3 — Insumos y Ajustes: Revisa y ajusta la lista interna de insumos (tubos, cofre, cadena, clutch). Puedes editar el precio unitario solo para esa cotización o agregar insumos nuevos con '+ Agregar insumo' (escribe y presiona Enter para un insumo manual). Siempre verás importes netos (sin IVA) y con IVA.",
      "Paso 4 — Vista Cliente y PDF: Revisa la vista idéntica al PDF oficial, aplica descuentos promocionales rápidos antes del IVA, marca como Enviada/Vendida o descarga el PDF multipágina.",
    ],
  },
  {
    id: "modo-rapido",
    category: "Cotizador",
    title: "Modo Rápido (Estimación Aproximada por Modelo)",
    summary:
      "Permite calcular una estimación preliminar de referencia sin capturar datos de cliente, desglosada por cada modelo disponible (no sustituye la Cotización Formal).",
    bullets: [
      "Captura ancho y alto aproximados en cm, opcionalmente el número de Lienzos (si se deja vacío aplica las reglas automáticas), el Producto Final o Categoría y un Modelo específico.",
      "Al elegir un Producto Final se muestra su plantilla de insumos editable (puedes cambiar cantidades, precios o agregar insumos antes de calcular).",
      "Cada variación de modelo muestra su estimado con IVA destacado, subtotal neto, ancho de rollo y lienzos aplicados.",
      "El botón 'Cotizar' / 'Convertir a Cotización Formal' transfiere medidas, lienzos, producto, modelo e insumos editados directamente al Cotizador Formal.",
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
      "Rotación vertical: Pertenece únicamente a la tela (se activa en Inventario → Existencias → Editar tela). Si la tela es rotable y el ancho del rollo cubre el alto efectivo, la tela se rota 90° automáticamente para optimizar lienzos.",
      "Lienzos: Siempre se cobran lienzos completos. Si necesitas ajustar los lienzos manualmente, indica el motivo para auditoría interna.",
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
      "ENVIADA: Asigna el folio oficial único (ej. 26TP12-2SH-AGOR54-AP-01) y queda archivada. Ya no se elimina; solo se puede vender o cancelar.",
      "VENDIDA (Verde): Congelada e inmutable para auditoría. Ni siquiera renombrar un código de producto o proveedor altera una cotización vendida (solo muestra una referencia visual discreta en pantalla).",
      "CANCELADA (Rojo): Reversible mediante el botón 'Revertir cancelación' para regresar a su estado anterior.",
      "Roles: Operador gestiona sus propias cotizaciones y ve las de otros en modo solo lectura. Administrador y Dueño pueden gestionar todas las cotizaciones, reasignar propietario y administrar catálogo/proveedores.",
    ],
  },
  {
    id: "codigos-proveedores",
    category: "Inventario",
    title: "Convención de Códigos [TIPO]-[DESC]-[PROV] y Proveedores",
    summary:
      "Estándar unificado para identificar en un vistazo el tipo de material, su descripción y el proveedor.",
    bullets: [
      "Estructura: [TIPO] (3 letras) - [DESC] (4 a 6 caracteres) - [PROV] (clave del proveedor).",
      "Prefijos recomendados: TUB (Tubo), COF (Cofre/Facia), CAD (Cadena), CLU (Clutch), CON (Contrapeso), SOP (Soporte), ACC (Accesorio), CSM (Consumible), TEL (Tela), HER (Herramienta).",
      "Catálogo de Proveedores: En Inventario → Proveedores consulta todas las claves cortas (ej. MAX = Maxima Distribuidora, BDM = Blind's De México).",
      "Renombre automático con historial: Si un Dueño o Administrador cambia la clave de un proveedor o material, el sistema actualiza automáticamente los códigos vinculados y guarda el registro en el Historial de cambios de códigos sin tocar cotizaciones VENDIDAS.",
    ],
    example: "TUB-ENR58-MAX (Tubo Enrollable 5.8m · Maxima Distribuidora) · HER-TALAD-BDM (Taladro · Blind's De México).",
  },
  {
    id: "compras-herramientas",
    category: "Inventario",
    title: "Compras de Materiales/Herramientas y Estados de Herramientas",
    summary:
      "Cómo registrar compras nuevas, crear artículos al vuelo y controlar el ciclo operativo de herramientas.",
    bullets: [
      "Compras de Insumo o Herramienta: En Inventario → Compras elige si registras un Insumo/Material o una Herramienta, ya sea existente o '+ Nuevo artículo' con botón 'Sugerir' código.",
      "Precio neto y con IVA enlazados: Al capturar el precio sin IVA se calcula automáticamente el precio con IVA (y viceversa). En el historial toca cualquier código para desplegar su descripción completa.",
      "Actualización automática: Comprar una herramienta la crea o actualiza en Inventario → Herramientas; comprar un insumo suma existencias y actualiza su precio base.",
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
