/**
 * Texto de una línea de contenido con UNA palabra de acento: el primer `==…==` va en
 * color y el resto de los marcadores se muestran como texto. Sin marcador no hay
 * acento: nunca se elige automáticamente.
 */
export function AccentText({ children, accentClassName }: { children: string; accentClassName: string }) {
  const plain = (s: string) => s.replace(/==|\*\*/g, "");
  const m = /==(.+?)==/.exec(children);
  if (!m) return <>{plain(children)}</>;
  return (
    <>
      {plain(children.slice(0, m.index))}
      <span data-accent className={accentClassName}>
        {plain(m[1])}
      </span>
      {plain(children.slice(m.index + m[0].length))}
    </>
  );
}
