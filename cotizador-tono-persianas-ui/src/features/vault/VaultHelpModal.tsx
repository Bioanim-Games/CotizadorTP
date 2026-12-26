import { HelpCircle, History, KeyRound, ShieldCheck, Users, X } from "lucide-react";

interface VaultHelpModalProps {
  open: boolean;
  onClose: () => void;
}

export function VaultHelpModal({ open, onClose }: VaultHelpModalProps) {
  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 bg-black/60 flex items-center justify-center p-4 overflow-y-auto"
      onClick={onClose}
    >
      <div
        className="w-full max-w-2xl rounded-2xl border border-stone-200 bg-white shadow-2xl overflow-hidden my-6"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between gap-2 bg-stone-950 text-white px-5 py-3.5">
          <div className="flex items-center gap-2">
            <HelpCircle className="h-5 w-5 text-amber-400" />
            <div>
              <h2 className="font-heading text-base font-semibold leading-tight">
                Guía de la Bóveda Privada — Toño Persianas
              </h2>
              <p className="text-[11px] text-stone-400">
                Consulta rápida sin salir de la Bóveda ni cerrar tu sesión activa
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1.5 text-stone-300 hover:bg-stone-800 hover:text-white"
            aria-label="Cerrar ayuda"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="p-5 space-y-4 max-h-[75vh] overflow-y-auto text-xs text-stone-700 leading-relaxed">
          <section className="rounded-xl border border-stone-200 bg-stone-50 p-3.5 space-y-1.5">
            <h3 className="font-semibold text-stone-900 flex items-center gap-1.5 text-sm">
              <ShieldCheck className="h-4 w-4 text-amber-700" />
              <span>1. ¿Qué es la Bóveda Privada y cómo funciona la sesión?</span>
            </h3>
            <ul className="list-disc pl-5 space-y-1">
              <li>
                Es el panel privado de administración de cuentas de <strong>Toño Persianas</strong> (sin enlaces visibles en el menú público).
              </li>
              <li>
                Tu sesión de desbloqueo vive únicamente en <strong>memoria RAM durante 15 minutos</strong> (nunca se guarda en cookies ni en el navegador). Si recargas la página, cierras la pestaña o pulsas <strong>Bloquear ahora</strong>, se cierra de inmediato.
              </li>
              <li>
                Por seguridad, tras <strong>5 intentos fallidos</strong> con la Llave Maestra, el acceso se bloquea temporalmente por 15 minutos.
              </li>
            </ul>
          </section>

          <section className="rounded-xl border border-stone-200 bg-white p-3.5 space-y-1.5">
            <h3 className="font-semibold text-stone-900 flex items-center gap-1.5 text-sm">
              <Users className="h-4 w-4 text-stone-700" />
              <span>2. Roles, estados y orden de la lista</span>
            </h3>
            <ul className="list-disc pl-5 space-y-1">
              <li>
                <strong>Dueño:</strong> acceso total al sistema y a la Bóveda. Por protección, un usuario con rol <strong>Dueño nunca puede ser deshabilitado</strong>.
              </li>
              <li>
                <strong>Administrador:</strong> administra productos, catálogo, compras, proveedores y todas las cotizaciones.
              </li>
              <li>
                <strong>Operador:</strong> crea y gestiona únicamente sus propias cotizaciones (ve las de otros en solo lectura).
              </li>
              <li>
                <strong>Habilitado / Deshabilitado:</strong> usa el botón directo en cada fila para habilitar o deshabilitar una cuenta al instante. Los usuarios deshabilitados conservan su historial y siempre puedes editarlos o volverlos a habilitar.
              </li>
              <li>
                <strong>Orden estable y botón Ordenar:</strong> al abrir la Bóveda todos los usuarios <strong>Habilitados</strong> aparecen arriba. Al deshabilitar o habilitar alguien, su fila no se mueve para que no la pierdas de vista; haz clic en <strong>Ordenar</strong> cuando quieras volver a agrupar habilitados arriba y deshabilitados abajo.
              </li>
              <li>
                <strong>Código folio (2–4 letras):</strong> iniciales que aparecen en los folios oficiales (ej. <code className="font-mono">AP</code>, <code className="font-mono">AD</code>, <code className="font-mono">OP</code>).
              </li>
            </ul>
          </section>

          <section className="rounded-xl border border-stone-200 bg-white p-3.5 space-y-1.5">
            <h3 className="font-semibold text-stone-900 flex items-center gap-1.5 text-sm">
              <History className="h-4 w-4 text-stone-700" />
              <span>3. Fecha de alta y Bitácora de cambios</span>
            </h3>
            <ul className="list-disc pl-5 space-y-1">
              <li>
                Cada usuario muestra su <strong>fecha de alta</strong> directamente en la tabla.
              </li>
              <li>
                La <strong>Bitácora</strong> registra automáticamente cada alta, habilitación, deshabilitación, edición de nombre/correo/rol/código, restablecimiento de contraseña y rotación de Llave Maestra con el detalle <em>anterior → nuevo</em>.
              </li>
              <li>
                Haz clic en <strong>Historial</strong> en cualquier usuario para filtrar la bitácora y revisar exclusivamente cuándo se creó y qué cambios ha tenido esa cuenta.
              </li>
            </ul>
          </section>

          <section className="rounded-xl border border-amber-200 bg-amber-50/60 p-3.5 space-y-1.5">
            <h3 className="font-semibold text-amber-950 flex items-center gap-1.5 text-sm">
              <KeyRound className="h-4 w-4 text-amber-800" />
              <span>4. Rotación de Llave Maestra</span>
            </h3>
            <p>
              Puedes cambiar la Llave Maestra en cualquier momento desde la tarjeta <strong>Rotar Llave Maestra</strong> (mínimo 10 caracteres). Guarda siempre tu Llave Maestra en un lugar privado o gestor de contraseñas.
            </p>
          </section>
        </div>

        <div className="flex justify-end border-t border-stone-200 bg-stone-50 px-5 py-3">
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg bg-stone-900 text-white px-4 py-2 text-xs font-semibold hover:bg-stone-800"
          >
            Entendido
          </button>
        </div>
      </div>
    </div>
  );
}
