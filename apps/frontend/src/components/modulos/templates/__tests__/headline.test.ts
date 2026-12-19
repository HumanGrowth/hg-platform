import { describe, expect, it } from "vitest";

import { modelLines, splitHeadline } from "../headline";

describe("splitHeadline", () => {
  it("separa las líneas `>>` del resto", () => {
    expect(splitHeadline(">> Titular ==clave==\n\nCuerpo.\n\nOtro párrafo.")).toEqual({
      headline: ">> Titular ==clave==",
      rest: "Cuerpo.\n\nOtro párrafo.",
    });
    expect(splitHeadline("Sin titular.")).toEqual({ headline: "", rest: "Sin titular." });
  });
});

describe("modelLines", () => {
  it("una por línea si hay saltos", () => {
    expect(modelLines("Uno.\nDos.\n\nTres.")).toEqual(["Uno.", "Dos.", "Tres."]);
  });

  it("si no, por fin de oración, con o sin comillas", () => {
    expect(modelLines("«Es del mes pasado.» «Era mía.» «Te lo paso hoy.»")).toEqual([
      "«Es del mes pasado.»",
      "«Era mía.»",
      "«Te lo paso hoy.»",
    ]);
    expect(modelLines("Primero esto. ¿Y después? Lo otro.")).toEqual(["Primero esto.", "¿Y después?", "Lo otro."]);
  });

  it("una sola oración queda entera", () => {
    expect(modelLines("Gracias por avisar, lo reviso.")).toEqual(["Gracias por avisar, lo reviso."]);
  });
});
