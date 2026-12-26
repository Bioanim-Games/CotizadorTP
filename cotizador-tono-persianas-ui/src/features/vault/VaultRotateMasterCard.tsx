import { KeyRound } from "lucide-react";
import { useState, type FormEvent } from "react";
import { FieldHelpButton } from "@/components/ui/FieldHelpButton";
import { vaultApiClient } from "@/services/vaultApiClient";

interface VaultRotateMasterCardProps {
  vaultToken: string;
  onSuccess: (msg: string) => Promise<void>;
  onError: (err: unknown, fallback: string) => void;
}

export function VaultRotateMasterCard({
  vaultToken,
  onSuccess,
  onError,
}: VaultRotateMasterCardProps) {
  const [rotateCurrent, setRotateCurrent] = useState("");
  const [rotateNext, setRotateNext] = useState("");
  const [rotateConfirm, setRotateConfirm] = useState("");
  const [submitting, setSubmitting] = useState(false);

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    if (rotateNext.length < 10) {
      onError(new Error("La nueva Llave Maestra debe tener al menos 10 caracteres."), "");
      return;
    }
    if (rotateNext !== rotateConfirm) {
      onError(new Error("La nueva Llave Maestra y su confirmación no coinciden."), "");
      return;
    }
    setSubmitting(true);
    try {
      const res = await vaultApiClient.rotateMasterPassword(vaultToken, {
        current_master_password: rotateCurrent,
        new_master_password: rotateNext,
      });
      setRotateCurrent("");
      setRotateNext("");
      setRotateConfirm("");
      await onSuccess(res.message);
    } catch (err) {
      onError(err, "No se pudo actualizar la Llave Maestra.");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <section className="rounded-xl border border-stone-200 bg-white p-4 sm:p-5 space-y-3">
      <div className="flex items-center gap-2 text-sm font-semibold text-stone-900">
        <KeyRound className="h-4 w-4 text-stone-700" />
        <span>Rotar Llave Maestra de la Bóveda</span>
        <FieldHelpButton helpKey="boveda_llave_maestra" />
      </div>
      <form onSubmit={handleSubmit} className="space-y-2.5">
        <input
          type="password"
          required
          value={rotateCurrent}
          onChange={(e) => setRotateCurrent(e.target.value)}
          placeholder="Llave Maestra actual"
          className="w-full rounded-lg border border-stone-300 px-3 py-2 text-xs"
        />
        <input
          type="password"
          required
          minLength={10}
          value={rotateNext}
          onChange={(e) => setRotateNext(e.target.value)}
          placeholder="Nueva Llave Maestra (mín. 10 caracteres)"
          className="w-full rounded-lg border border-stone-300 px-3 py-2 text-xs"
        />
        <input
          type="password"
          required
          minLength={10}
          value={rotateConfirm}
          onChange={(e) => setRotateConfirm(e.target.value)}
          placeholder="Confirmar nueva Llave Maestra"
          className="w-full rounded-lg border border-stone-300 px-3 py-2 text-xs"
        />
        <button
          type="submit"
          disabled={submitting}
          className="rounded-lg bg-stone-900 text-white px-3.5 py-2 text-xs font-medium hover:bg-stone-800 disabled:opacity-50"
        >
          Actualizar Llave Maestra
        </button>
      </form>
    </section>
  );
}
