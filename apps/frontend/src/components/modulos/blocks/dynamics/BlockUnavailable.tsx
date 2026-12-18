"use client";

import * as React from "react";

import { BlockScreenLayout } from "@/components/modulos/blocks/BlockScreenLayout";
import { getCopy } from "@/lib/i18n";

/**
 * Bloque que no se puede mostrar: un tipo que este build no conoce o un contenido
 * inválido. Se da por completado para que no trabe la unit, aunque fuera obligatorio.
 */
export function BlockUnavailable({
  dimensionCode,
  onCompleteBlock,
}: {
  dimensionCode?: string;
  onCompleteBlock: () => Promise<void>;
}) {
  const c = getCopy().dynamics;
  const complete = React.useRef(onCompleteBlock);
  React.useEffect(() => {
    complete.current().catch(() => {}); // sin conexión: queda pendiente, la pantalla sigue
  }, []);
  return (
    <BlockScreenLayout dimensionCode={dimensionCode}>
      <p role="status" className="font-sans text-sm text-fg-muted">
        {c.unavailable}
      </p>
    </BlockScreenLayout>
  );
}
