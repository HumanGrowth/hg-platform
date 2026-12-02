/**
 * Biblioteca de tiles del artifact glass — copiada a public/brand/tiles/
 * desde HG/Artifacts/Renovación glassmorphic HG/assets/tiles/.
 */
export const TILE_FILES = [
  "tile_A1.svg",
  "tile_B2.svg",
  "tile_C3.svg",
  "tile_D4.svg",
  "tile_E1.svg",
  "tile_F2.svg",
  "tile_G3.svg",
  "tile_H4.svg",
];

/**
 * Pieza ancla del mosaico para una unit. Las piezas se usan al azar (decisión de Andy,
 * 2-dic-2026), sin relación con la dimensión. El azar sale de un hash de `seed` para que
 * servidor y cliente coincidan y una misma unit muestre siempre la misma pieza.
 */
export function tileFor(seed: string): string {
  let h = 0;
  for (const c of seed) h = (Math.imul(h, 31) + c.charCodeAt(0)) >>> 0;
  return `/brand/tiles/${TILE_FILES[h % TILE_FILES.length]}`;
}
