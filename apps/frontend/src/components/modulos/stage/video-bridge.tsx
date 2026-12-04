"use client";

import * as React from "react";

/**
 * Puente entre el video del bloque y lo que lo rodea en el player de escritorio (la
 * columna de contexto): tiempo actual y salto a un capítulo. Sin provider no hace nada.
 */
export interface VideoBridge {
  onTime: (seconds: number) => void;
  registerSeek: (seek: ((seconds: number) => void) | null) => void;
}

export const VideoBridgeContext = React.createContext<VideoBridge | null>(null);
export const useVideoBridge = () => React.useContext(VideoBridgeContext);
