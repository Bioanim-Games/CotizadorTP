import { History } from "lucide-react";

import type { CodeChangeLog } from "@/types/domain";

interface CodeRenameHintProps {
  code: string | null | undefined;
  history: CodeChangeLog[] | undefined;
  entityType?: "MATERIAL" | "FINAL_PRODUCT" | "SUPPLIER";
  className?: string;
}

/**
 * Resolves a chain of code renames so if code A -> B -> C, passing A resolves to current C
 * and passing C reports previous code B (or original A).
 */
export function resolveCodeRename(
  code: string | null | undefined,
  history: CodeChangeLog[] | undefined,
  entityType?: string,
): { oldCode: string; newCode: string; direction: "FORWARD" | "BACKWARD" } | null {
  const normalized = (code || "").trim().toUpperCase();
  if (!normalized || !history || history.length === 0) return null;

  const relevant = entityType
    ? history.filter((h) => h.entity_type === entityType)
    : history;

  // Check if this snapshot still holds an OLD code that was later renamed forward
  const forwardMatch = relevant.find((h) => h.old_code.toUpperCase() === normalized);
  if (forwardMatch) {
    let latest = forwardMatch.new_code;
    let safety = 0;
    while (safety < 10) {
      const next = relevant.find((h) => h.old_code.toUpperCase() === latest.toUpperCase());
      if (!next || next.new_code.toUpperCase() === latest.toUpperCase()) break;
      latest = next.new_code;
      safety += 1;
    }
    return { oldCode: normalized, newCode: latest, direction: "FORWARD" };
  }

  // Or check if this is a NEW code that had a previous code
  const backwardMatch = relevant.find((h) => h.new_code.toUpperCase() === normalized);
  if (backwardMatch) {
    return {
      oldCode: backwardMatch.old_code,
      newCode: normalized,
      direction: "BACKWARD",
    };
  }
  return null;
}

export function CodeRenameHint({ code, history, entityType, className = "" }: CodeRenameHintProps) {
  const match = resolveCodeRename(code, history, entityType);
  if (!match) return null;

  const label =
    match.direction === "FORWARD"
      ? `Ahora: ${match.newCode}`
      : `Antes: ${match.oldCode}`;

  return (
    <span
      title={`Historial de código: Antes ${match.oldCode} → Ahora ${match.newCode}`}
      className={`inline-flex items-center gap-1 rounded-full border border-indigo-200 bg-indigo-50 px-1.5 py-0.5 text-[10px] font-medium text-indigo-800 whitespace-nowrap ${className}`}
    >
      <History className="h-2.5 w-2.5 shrink-0" />
      <span>{label}</span>
    </span>
  );
}
