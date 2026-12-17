/** Minúsculas, sin acentos ni puntuación, con un solo espacio. Espejo de `normalize` en
 * `learning_units/dynamic_types.py`. */
export function normalize(text: string): string {
  const plain = text.toLowerCase().normalize("NFD").replace(/\p{M}/gu, "");
  return (plain.match(/[\p{L}\p{N}]+/gu) ?? []).join(" ");
}

/** Índices de las palabras de `sentence` que forman alguna de las `phrases`. */
export function flaggedIndexes(words: string[], phrases: string[]): Set<number> {
  const plain = words.map(normalize);
  const found = new Set<number>();
  for (const phrase of phrases) {
    const target = normalize(phrase).split(" ");
    for (let i = 0; i + target.length <= plain.length; i++) {
      if (target.every((w, k) => plain[i + k] === w)) target.forEach((_, k) => found.add(i + k));
    }
  }
  return found;
}

const IDEA_WORD_MIN = 4;

/**
 * ¿La idea aparece en el texto? Coincidencia de palabras, sin AI: alcanza con la mitad de
 * las palabras de 4 letras o más de la idea (o con todas, si son más cortas).
 */
export function ideaAppears(idea: string, text: string): boolean {
  const written = new Set(normalize(text).split(" "));
  const all = normalize(idea).split(" ");
  const long = all.filter((w) => w.length >= IDEA_WORD_MIN);
  const words = long.length ? long : all;
  const needed = long.length ? Math.ceil(words.length / 2) : words.length;
  return words.filter((w) => written.has(w)).length >= needed;
}

/** Respuestas guardadas por turno, si siguen siendo válidas para este guion. */
export function validReplies(raw: unknown, sizes: number[]): number[] | null {
  const ok =
    Array.isArray(raw) && raw.length === sizes.length && raw.every((r, i) => Number.isInteger(r) && r >= 0 && r < sizes[i]);
  return ok ? (raw as number[]) : null;
}
