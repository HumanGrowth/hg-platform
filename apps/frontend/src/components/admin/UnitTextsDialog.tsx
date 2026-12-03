"use client";

import * as React from "react";

import { AccentText } from "@/components/modulos/stage/AccentText";
import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { Eyebrow } from "@/components/ui/eyebrow";
import { Input, Label } from "@/components/ui/input";
import { apiAdminUpdateUnitTexts, apiGetModulo } from "@/lib/api";
import { fillClosingMessage } from "@/lib/closing-message";
import { markTitle } from "@/lib/title-emphasis";
import { toast } from "@/lib/toast-store";
import type { LearningUnitDetail } from "@/lib/types";

const CLOSING_MAX = 400;
const EMPHASIS_MAX = 40;

/** Edita el acento del título y la despedida de Hugie de una unit (UR-07). */
export function UnitTextsDialog({ slug, onClose }: { slug: string | null; onClose: () => void }) {
  const [unit, setUnit] = React.useState<LearningUnitDetail | null>(null);
  const [failed, setFailed] = React.useState(false);
  const [closing, setClosing] = React.useState("");
  const [emphasis, setEmphasis] = React.useState("");
  const [saving, setSaving] = React.useState(false);

  React.useEffect(() => {
    if (!slug) return;
    let active = true;
    setUnit(null);
    setFailed(false);
    apiGetModulo(slug)
      .then((u) => {
        if (!active) return;
        setUnit(u);
        setClosing(u.closing_message ?? "");
        setEmphasis(u.title_emphasis ?? "");
      })
      .catch(() => active && setFailed(true));
    return () => {
      active = false;
    };
  }, [slug]);

  const trimmed = emphasis.trim();
  const badEmphasis = !!unit && trimmed !== "" && !unit.title.includes(trimmed);

  async function save(e: React.FormEvent) {
    e.preventDefault();
    if (!unit || badEmphasis) return;
    setSaving(true);
    try {
      await apiAdminUpdateUnitTexts(unit.id, {
        closing_message: closing.trim() || null,
        title_emphasis: trimmed || null,
      });
      toast("Textos guardados.", "success");
      onClose();
    } catch {
      toast("No se pudieron guardar los textos.", "danger");
    } finally {
      setSaving(false);
    }
  }

  return (
    <Dialog
      open={slug !== null}
      onClose={onClose}
      title="Textos de la unidad"
      description={unit?.title}
      className="max-h-[90dvh] max-w-xl overflow-y-auto"
    >
      {failed && <p className="text-sm text-danger">No se pudo cargar la unidad.</p>}
      {!failed && !unit && <p className="text-sm text-fg-muted">Cargando…</p>}
      {unit && (
        <form onSubmit={save} className="flex flex-col gap-4" noValidate>
          <div>
            <Label htmlFor="title-emphasis">Acento del título (opcional)</Label>
            <Input
              id="title-emphasis"
              value={emphasis}
              maxLength={EMPHASIS_MAX}
              aria-invalid={badEmphasis}
              aria-describedby="title-emphasis-help"
              onChange={(e) => setEmphasis(e.target.value)}
            />
            <p id="title-emphasis-help" className={badEmphasis ? "mt-1 text-xs text-danger" : "mt-1 text-xs text-fg-muted"}>
              {badEmphasis
                ? "Tiene que ser un fragmento exacto del título, con las mismas mayúsculas y tildes."
                : "Una parte del título, copiada tal cual."}
            </p>
          </div>
          <div>
            <Label htmlFor="closing-message">Despedida de Hugie (opcional)</Label>
            <textarea
              id="closing-message"
              value={closing}
              maxLength={CLOSING_MAX}
              rows={4}
              aria-describedby="closing-message-help"
              onChange={(e) => setClosing(e.target.value)}
              className="w-full rounded-md border border-border bg-bg-raised px-3 py-2 font-sans text-sm text-fg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus focus-visible:ring-offset-2"
            />
            <p id="closing-message-help" className="mt-1 text-xs text-fg-muted">
              {closing.length}/{CLOSING_MAX} · {"{nombre}"} se reemplaza por el primer nombre · ==así== se marca un
              acento. Vacía, se usa el texto genérico.
            </p>
          </div>

          <div className="flex flex-col gap-2 rounded-lg border border-border bg-bg-sunken p-4">
            <Eyebrow>Vista previa</Eyebrow>
            <p className="font-display text-2xl uppercase leading-[1.02] text-fg">
              <AccentText accentClassName="text-accent">{markTitle(unit.title, trimmed)}</AccentText>
            </p>
            {closing.trim() && (
              <>
                <p className="font-heading text-sm font-medium text-fg">
                  <AccentText accentClassName="text-accent">{fillClosingMessage(closing, "Ana")}</AccentText>
                </p>
                <p className="text-xs text-fg-muted">
                  Sin nombre: <AccentText accentClassName="text-accent">{fillClosingMessage(closing)}</AccentText>
                </p>
              </>
            )}
          </div>

          <div className="flex justify-end gap-3">
            <Button variant="secondary" onClick={onClose}>
              Cancelar
            </Button>
            <Button type="submit" disabled={saving || badEmphasis}>
              {saving ? "Guardando…" : "Guardar"}
            </Button>
          </div>
        </form>
      )}
    </Dialog>
  );
}
