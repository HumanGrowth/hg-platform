/** Título con su fragmento de acento marcado (`==…==`) para `AccentText`. Si el
 * fragmento no está tal cual en el título, no hay acento. */
export function markTitle(title: string, emphasis?: string | null): string {
  if (!emphasis) return title;
  const i = title.indexOf(emphasis);
  return i < 0 ? title : `${title.slice(0, i)}==${emphasis}==${title.slice(i + emphasis.length)}`;
}
