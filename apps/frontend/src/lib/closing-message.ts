/**
 * Reemplaza `{nombre}` en la despedida de Hugie por el primer nombre. Sin nombre, se
 * elimina junto con su coma: «Bien hecho, {nombre}.» → «Bien hecho.» y
 * «{nombre}, lo lograste» → «Lo lograste».
 */
export function fillClosingMessage(message: string, fullName?: string | null): string {
  const first = fullName?.trim().split(/\s+/)[0];
  if (first) return message.replaceAll("{nombre}", first);
  return message
    .replace(/\s*,\s*\{nombre\}/g, "")
    .replace(/(^|[.!?]\s+)\{nombre\}\s*,\s*(==)?(\p{L})/gu, (_m, pre: string, mark: string | undefined, c: string) =>
      pre + (mark ?? "") + c.toUpperCase(),
    )
    .replace(/\s*\{nombre\}/g, "")
    .trim();
}
