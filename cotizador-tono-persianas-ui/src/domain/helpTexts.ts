export interface HelpEntry {
  title: string;
  body: string;
  example?: string;
}

export const HELP_TEXTS: Record<string, HelpEntry> = {
  producto_final: {
    title: "Producto final (Código de persiana)",
    body: "Es la única plantilla obligatoria: al elegir el código comercial que verá el cliente en la cotización y el PDF, el sistema carga automáticamente sus modelos, colores y paquete de insumos por defecto.",
    example: "Ejemplo: SENT02 (Persiana Sheer Wooden), ROLT06 (Roller Blackout).",
  },
  modelo_color: {
    title: "Modelo de tela",
    body: "Define la línea o tejido específico dentro del producto final seleccionado. Puedes escribir para buscar rápidamente.",
    example: "Ejemplo: WOODLINE, TERRA, SCREEN PLUS 5%.",
  },
  color_tela: {
    title: "Color de la tela",
    body: "Selecciona el tono o variante de color disponible para el modelo elegido. Con el color y las medidas se elige automáticamente el rollo óptimo.",
    example: "Ejemplo: STEEL, OXFORD, KAKHY, BLANCO.",
  },
  plantilla_insumos: {
    title: "Plantilla de insumos (opcional)",
    body: "En productos finales precarga los herrajes predeterminados. En reparaciones es 100% opcional: puedes dejarla en blanco ('Sin plantilla') para agregar insumos manuales en el Paso 3, o elegir una plantilla de reparación sin alterar la tela seleccionada.",
    example: "Ejemplo: TMP-REP-ROLLER, TMP-REPI-01 o Sin plantilla.",
  },
  ancho_medida: {
    title: "Ancho de la ventana (cm)",
    body: "Medida horizontal en centímetros del vano o área a cubrir (sin sumar holguras, ya que el sistema agrega +10 cm por lado automáticamente).",
    example: "Ejemplo: 200 cm = 2.00 metros de ancho.",
  },
  alto_medida: {
    title: "Alto de la ventana (cm)",
    body: "Medida vertical en centímetros (sin sumar holguras ni tubo superior; el sistema suma automáticamente +10 cm arriba, +10 cm abajo y +30 cm para el tubo).",
    example: "Ejemplo: 180 cm → alto efectivo de corte 230 cm.",
  },
  cantidad_persianas: {
    title: "Cantidad de persianas iguales",
    body: "Número de persianas con exactamente las mismas medidas, tela e insumos. Multiplica el precio unitario para calcular el importe total de la partida.",
    example: "Ejemplo: 2 ventanas idénticas en la recámara principal.",
  },
  rollo_seleccionado: {
    title: "Rollo de tela seleccionado (mismo color)",
    body: "El color queda fijo y definido por el cliente. El sistema solo elige automáticamente entre los distintos anchos de rollo disponibles para ese mismo color; si existen varios anchos en ese color puedes cambiarlo aquí, pero nunca sustituirá por otro color.",
    example: "Ejemplo: GRIS tiene 200 cm y 250 cm; IVORY solo tiene 200 cm (único ancho disponible).",
  },
  lista_insumos: {
    title: "¿Qué es la Lista de Insumos?",
    body: "Desglose interno de tubos, cofre/facia, clutch, cadena, contrapeso y herrajes. Puedes editar el precio unitario solo para esta cotización (déjalo vacío para retomar el precio automático) o escribir cualquier insumo personalizado.",
    example: "Nunca se muestra al cliente en la cotización ni en el PDF.",
  },
  insumo_precio_manual: {
    title: "Precio unitario editable (solo esta cotización)",
    body: "Si escribes un precio manual aquí, se ignoran las reglas de últimos 6 meses solo para esta cotización sin alterar el catálogo ni el historial de compras. Si lo borras y lo dejas en blanco, se retoma automáticamente el precio de catálogo.",
  },
  ubicacion: {
    title: "Ubicación / Habitación",
    body: "Identifica en qué cuarto o ventana irá instalada la persiana. Aparece entre paréntesis en la descripción de la cotización para el cliente.",
    example: "Ejemplos: SALA, RECÁMARA PRINCIPAL, PB-COMEDOR, PA-ESTUDIO.",
  },
  holguras: {
    title: "Holguras y tolerancia de tubo (+30 cm)",
    body: "Por defecto se suman +10 cm en cada uno de los 4 lados (arriba, abajo, izquierda y derecha) para evitar entradas de luz, y siempre se añaden +30 cm verticales para el enrollado en el tubo superior. Si reduces algún lado a menos de 10 cm, debes indicar el motivo.",
    example: "Ejemplo: Ventana 200 × 180 cm → Ancho efectivo 220 cm, Alto efectivo 230 cm.",
  },
  lienzos: {
    title: "Lienzos y ajuste manual",
    body: "Un lienzo es una pieza completa de tela cortada del rollo. Siempre se cobran lienzos enteros. Si la tela es rotable y el ancho del rollo cubre el alto efectivo, el sistema la rota automáticamente (se muestra como 'Rotada'); también puedes editar la cantidad de lienzos por fila en Modo Rápido o en el Cotizador Formal para recalcular al instante.",
  },
  servicios: {
    title: "Servicios y Reparaciones",
    body: "Agrega reparaciones flexibles (comienzan en blanco con código REP, descripción libre, plantilla opcional y tela libre de todo el catálogo) o servicios fijos como la Visita para Instalación (VZ). Ambos admiten Cortesía / Garantía ($0) y no alteran el contador de PERSIANAS.",
    example: "Ejemplos: REP (reparación libre), REPT01 (cambio de tela), VZ (Visita $200).",
  },
  reparaciones_codigo: {
    title: "Código de reparación (opcional)",
    body: "Déjalo en 'Sin código (REP)' para cualquier reparación libre con tu propia descripción. Si eliges un código de catálogo (REPT* para tela, REPI* para insumos, REPT*I* para ambos), se carga su plantilla de insumos default y su tela default si lleva; si regresas a 'Sin código (REP)', se conservan la plantilla elegida y tu descripción.",
    example: "REP = libre · REPT* = plantilla de tela · REPI* = solo insumos · REPT*I* = tela + insumos.",
  },
  reparacion_cortesia: {
    title: "Cortesía / Garantía ($0 al cliente)",
    body: "Aplica cobro de $0 al cliente imprimiendo '-' en las columnas PRECIO e IMPORTE. Si la reparación tiene medidas (Ancho × Alto), conserva el costo de referencia por m² para trazabilidad.",
  },
  reparaciones_patrones: {
    title: "Patrones de Reparaciones Libres (REP)",
    body: "Agrupa automáticamente las reparaciones sin código (REP) guardadas en cotizaciones activas que comparten los mismos insumos, sugiriendo si conviene crear una nueva plantilla REPI* (solo insumos), REPT*I* (tela + insumos) o REPT* (tela).",
  },
  cliente_nombre: {
    title: "Nombre del cliente",
    body: "Nombre completo del cliente que aparecerá en el encabezado de la cotización y construye las iniciales del Folio final.",
    example: "Ejemplo: ALEX GORDILLO → iniciales AGOR en el folio.",
  },
  cliente_direccion: {
    title: "Dirección del cliente (opcional)",
    body: "Dirección de instalación o referencia del domicilio para facilitar la visita y programación.",
    example: "Ejemplo: Av. Patria 1420, Col. Jardines Universidad, Zapopan.",
  },
  cliente_telefono: {
    title: "Teléfono del cliente (opcional)",
    body: "Número de contacto del cliente. Toma dos dígitos invertidos (último y antepenúltimo) para hacer único el Folio sin exponer el teléfono completo.",
    example: "Ejemplo: 3333773415 → agrega 54 al folio.",
  },
  observaciones: {
    title: "Observaciones de obra",
    body: "Notas operativas o aclaraciones especiales que aparecerán en el bloque de OBSERVACIONES de la cotización.",
    example: "Ejemplo: Instalación en Planta Alta (PA), requiere escalera de 3 metros.",
  },
  moneda: {
    title: "Moneda de la cotización",
    body: "Por defecto se cotiza en Pesos Mexicanos (MXN). Al cambiar la moneda se sugiere automáticamente el sufijo y la etiqueta del impuesto.",
    example: "MXN → M.N. e IVA 16% · USD → USD.",
  },
  sufijo: {
    title: "Sufijo en cotización",
    body: "Abreviatura impresa junto a los importes en Subtotal, IVA y Total.",
    example: "Para México usa M.N. (Moneda Nacional). Para dólares usa USD.",
  },
  iva: {
    title: "IVA (Impuesto al Valor Agregado)",
    body: "En México el estándar es IVA al 16%. Se calcula estrictamente DESPUÉS de restar cualquier descuento al subtotal. Puedes desactivarlo para cotizaciones netas.",
    example: "Fórmula: (Subtotal − Descuento) × 16%.",
  },
  descuento: {
    title: "Descuento promocional rápido",
    body: "Aplica un descuento por porcentaje (%) o monto fijo ($) directamente desde la Vista Cliente; se resta antes del IVA y aparece resaltado en rojo en la cotización.",
    example: "Ejemplo: DESC10 — PROMOCIÓN DESCUENTO 10%.",
  },
  descuento_valor: {
    title: "Valor del descuento",
    body: "Si elegiste Porcentaje, escribe el número del 1 al 100 (ej. 10 para 10%). Si elegiste Monto fijo, escribe la cantidad en moneda (ej. 500).",
  },
  descuento_codigo: {
    title: "Código promocional",
    body: "Código corto que aparecerá en la columna CÓDIGO de la fila roja de descuento en la hoja del cliente.",
    example: "Ejemplo: DESC10, PROMO, BUENFIN.",
  },
  descuento_descripcion: {
    title: "Descripción de la promoción",
    body: "Texto que verá el cliente explicando el descuento aplicado.",
    example: "Ejemplo: PROMOCIÓN DESCUENTO 10%.",
  },
  multiplicador: {
    title: "Multiplicador de utilidad (Interno)",
    body: "Factor aplicado al costo total de tela + lista de insumos para obtener el precio neto al cliente. El estándar de Toño Persianas es 2.45. Nunca se muestra al cliente.",
  },
  multiplicador_motivo: {
    title: "Motivo de cambio de multiplicador",
    body: "Registra por qué se modificó el multiplicador estándar (ej. cliente mayorista, proyecto comercial) para auditoría interna.",
  },
  folio: {
    title: "Folio de cotización",
    body: "El folio definitivo se genera al marcar como Enviada o al generar el PDF. Combina Año/Mes, cantidad y familia de producto, iniciales del cliente, 2 dígitos ocultos del teléfono, iniciales del operador y consecutivo anual.",
    example: "Ejemplo: 26TP12-2SH-AGOR54-AP-01.",
  },
  existencias: {
    title: "Existencias y códigos legibles",
    body: "Cada tela tiene un código único por ancho de rollo y cada insumo usa el formato [TIPO]-[DESC]-[PROV] para identificar fácilmente el material y su proveedor.",
    example: "Ejemplo: TUB-ENR58-MAX (Tubo Enrollable 5.8m · Maxima Distribuidora).",
  },
  modo_rapido: {
    title: "Modo Rápido",
    body: "Estima precios aproximados por modelo y color fijo (nunca cambia de color para optimizar ancho/precio). Incluye filtro de color, rotación opcional global o por fila, lienzos editables por fila, selección múltiple al Cotizador Formal y Vista Cliente a pantalla completa sin costos ni códigos internos.",
  },
  compras_registro: {
    title: "Registrar compra de material",
    body: "Cada compra se agrega como una línea histórica nueva (nunca sobrescribe compras anteriores), actualiza existencias y alimenta automáticamente la regla del precio máximo en los últimos 6 meses.",
  },
  productos_plantillas: {
    title: "Productos Finales, Servicios de Reparación y Plantillas",
    body: "Administra por separado Productos Finales (SENT*, ROLT*, CORT*) y Servicios de Reparación (REPT*, REPI*, REPT*I*), sus paquetes de insumos reutilizables y el análisis de Patrones REP para detectar nuevas plantillas.",
  },
  prod_codigo: {
    title: "Código comercial del Producto o Servicio",
    body: "Clave corta que verá el cliente en la cotización y el PDF. Para reparaciones de catálogo usa REPT* (tela), REPI* (solo insumos) o REPT*I* (tela + insumos). Si escribes un código existente se cargan sus datos para editar; si es nuevo cambia a Crear.",
    example: "Ejemplos: SENT02, ROLT06, REPT01, REPI01, REPT01I01.",
  },
  prod_nombre: {
    title: "Nombre del Producto Final",
    body: "Nombre comercial completo que aparecerá en la descripción de la cotización y en los selectores del cotizador.",
    example: "Ejemplo: PERSIANA SHEER WOODEN, PERSIANA ENROLLABLE BLACKOUT.",
  },
  prod_tipo: {
    title: "Tipo / Familia del producto",
    body: "Familia comercial a la que pertenece el producto. Sirve para agrupar en reportes y definir el prefijo de familia del Folio.",
    example: "Ejemplos: SHEER, ENROLLABLE, VERTICAL, ROMANA.",
  },
  prod_categoria: {
    title: "Categoría de tela vinculada",
    body: "Agrupación de telas compatibles con este producto final. Permite filtrar modelos y colores disponibles.",
  },
  prod_plantilla: {
    title: "Plantilla de insumos predeterminada",
    body: "Paquete de tubos, cofre, cadena, clutch y herrajes que se cargará automáticamente al elegir este producto en el cotizador o en Modo Rápido.",
  },
  tela_rotable: {
    title: "Rotación vertical de tela",
    body: "Actívalo únicamente en telas que permiten girarse 90° sin afectar su dibujo, franjas o caída. La rotación pertenece a la tela (material), nunca al producto final.",
    example: "Las telas Sheer con franjas horizontales normalmente NO son rotables.",
  },
  codigo_construccion: {
    title: "Cómo construir un código de artículo",
    body: "Para telas usa TL-[FAM]-[MOD3]-[COL3]-[ANCHO] incluyendo siempre el color y ancho del rollo (ej. TL-RL-BLL-IVO-200). Para insumos y herramientas usa [TIPO]-[DESC]-[PROV]: TIPO de 3 letras (TUB, COF, CAD, CLU, CON, SOP, ACC, HER), DESC de 4 a 6 letras/números sin espacios y PROV con la clave del proveedor.",
    example: "Ejemplos: TL-RL-BLL-IVO-200, TL-SH-WOO-OXF-300, TUB-ENR58-MAX, HER-TALAD18-BDM.",
  },
  compra_iva: {
    title: "Precio neto (sin IVA) y con IVA",
    body: "Captura cualquiera de los dos campos y el otro se calculará automáticamente usando la tasa de IVA configurada (16%). El costo base de cotización utiliza el precio neto, y siempre verás ambos importes.",
  },
  herramienta_estado: {
    title: "Estado operativo de la herramienta",
    body: "Controla la disponibilidad real y el ciclo de mantenimiento o baja de cada herramienta: Funcional, En uso, Mantenimiento próximo/necesario/vencido, Requiere reparación, En reparación, Inoperativa, Extraviada, Vendida o Desechada.",
  },
  proveedores: {
    title: "Catálogo de Proveedores",
    body: "Define el código corto de 3 a 5 letras (ej. MAX para Maxima Distribuidora, BDM para Blind's De México). Si cambias el código de un proveedor, el sistema actualiza automáticamente los códigos vinculados y guarda el historial sin modificar cotizaciones ya vendidas.",
  },
  boveda_usuarios: {
    title: "Usuarios registrados en la Bóveda",
    body: "Al abrir la Bóveda los usuarios habilitados aparecen siempre hasta arriba. Si deshabilitas o habilitas un usuario, se queda en su posición actual para que no lo pierdas de vista; pulsa 'Ordenar' cuando desees volver a agrupar habilitados arriba y deshabilitados abajo.",
  },
  boveda_roles: {
    title: "Roles y protección del Dueño",
    body: "Dueño: control total del negocio y acceso a la Bóveda (nunca puede ser deshabilitado). Administrador: gestiona catálogo, inventario, precios y todas las cotizaciones. Operador: crea y administra únicamente sus propias cotizaciones.",
  },
  boveda_codigo_folio: {
    title: "Código de operador para Folios (2–4 letras)",
    body: "Iniciales cortas que se imprimen dentro del Folio oficial de cada cotización para identificar qué vendedor la generó (por ejemplo AP, AD, OP).",
    example: "Ejemplo: 26TP12-2SH-AGOR54-AP-01 (AP = operador).",
  },
  boveda_estado_usuario: {
    title: "Estado y seguridad de la cuenta",
    body: "Habilitado: puede iniciar sesión normalmente. Deshabilitado: no puede iniciar sesión, pero conserva su historial de cotizaciones y puedes rehabilitarlo o editarlo en cualquier momento. Bloqueado: cuenta pausada temporalmente por intentos fallidos de contraseña.",
  },
  boveda_llave_maestra: {
    title: "Llave Maestra y sesión en RAM (15 min)",
    body: "La Llave Maestra abre esta Bóveda incluso sin haber iniciado sesión en el cotizador. Se guarda cifrada en la base de datos y la sesión dura 15 minutos solo en memoria RAM (se cierra al recargar o salir). Tras 5 intentos fallidos se bloquea 15 minutos.",
  },
  boveda_bitacora: {
    title: "Bitácora de actividad y cambios",
    body: "Registra automáticamente quién dio de alta un usuario, quién lo habilitó o deshabilitó, qué campos cambiaron (anterior → nuevo), rotaciones de Llave Maestra y accesos a la Bóveda. Pulsa 'Historial' en cualquier usuario para ver solo sus eventos.",
  },
};
