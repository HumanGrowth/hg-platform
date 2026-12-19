/**
 * Separa el titular `>> …` (líneas al inicio de línea) del resto del cuerpo. Las plantillas
 * contrast y model ponen el titular arriba y el resto debajo de su pieza central.
 */
export function splitHeadline(body: string): { headline: string; rest: string } {
  const head: string[] = [];
  const rest: string[] = [];
  for (const line of body.split("\n")) {
    if (/^>>[ \t]+\S/.test(line)) head.push(line);
    else rest.push(line);
  }
  return { headline: head.join("\n\n"), rest: rest.join("\n").replace(/\n{3,}/g, "\n\n").trim() };
}

/** Oraciones del ejemplo modelo: una por línea si las hay; si no, por fin de oración. */
export function modelLines(text: string): string[] {
  const byLine = text.split("\n").map((s) => s.trim()).filter(Boolean);
  if (byLine.length > 1) return byLine;
  return text
    .trim()
    .split(/(?<=[.!?…»"])\s+(?=[«"¿¡A-ZÁÉÍÓÚÑ])/)
    .map((s) => s.trim())
    .filter(Boolean);
}
