"use client";

import * as React from "react";

import { UnitTextsDialog } from "@/components/admin/UnitTextsDialog";
import { SuperadminGate } from "@/components/SuperadminGate";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Dialog } from "@/components/ui/dialog";
import { Display } from "@/components/ui/display";
import { Eyebrow } from "@/components/ui/eyebrow";
import { Input, Label } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { apiAdminContentFeedbackSummary, apiListModulosByDimension } from "@/lib/api";
import { DIMENSIONS, dimensionByCode } from "@/lib/dimensions";
import type { ContentFeedbackSummaryItem, LearningUnitFeedItem } from "@/lib/types";

const LEVELS = ["L1", "L2", "L3", "L4", "L5", "L6"];
const TH = "px-4 py-3 font-semibold";
const TD = "px-4 py-3 text-sm text-fg";

/** «75 % (3 de 4)»; sin respuestas, «—». */
function rate(yes: number, no: number): string {
  const total = yes + no;
  return total ? `${Math.round((yes / total) * 100)} % (${yes} de ${total})` : "—";
}

const unitCode = (u: { dimension_code: string; level_code: string; pillar_code: string | null; unit_number: number | null }) =>
  [u.dimension_code, u.level_code, u.pillar_code, u.unit_number].filter((x) => x != null).join("-");

function FeedbackTab({ onEdit }: { onEdit: (slug: string) => void }) {
  const [filters, setFilters] = React.useState({ dimension_code: "", level_code: "", date_from: "", date_to: "" });
  const [items, setItems] = React.useState<ContentFeedbackSummaryItem[] | null>(null);
  const [failed, setFailed] = React.useState(false);
  const [detail, setDetail] = React.useState<ContentFeedbackSummaryItem | null>(null);

  React.useEffect(() => {
    let active = true;
    setItems(null);
    setFailed(false);
    apiAdminContentFeedbackSummary(Object.fromEntries(Object.entries(filters).filter(([, v]) => v)))
      .then((r) => active && setItems(r))
      .catch(() => active && setFailed(true));
    return () => {
      active = false;
    };
  }, [filters]);

  const set = (key: keyof typeof filters) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) =>
    setFilters((f) => ({ ...f, [key]: e.target.value }));

  return (
    <div className="flex flex-col gap-5 pt-6">
      <p className="max-w-prose text-sm text-fg-muted">
        Qué contenido se entiende y sirve, para decidir qué actualizar. Es anónimo: no hay datos de personas ni de
        empresas. Primero, las unidades que menos sirven.
      </p>
      <div className="grid grid-cols-2 gap-4 md:grid-cols-4">
        <div>
          <Label htmlFor="f-dim">Dimensión</Label>
          <Select id="f-dim" value={filters.dimension_code} onChange={set("dimension_code")}>
            <option value="">Todas</option>
            {DIMENSIONS.map((d) => (
              <option key={d.code} value={d.code}>
                {d.short}
              </option>
            ))}
          </Select>
        </div>
        <div>
          <Label htmlFor="f-level">Nivel</Label>
          <Select id="f-level" value={filters.level_code} onChange={set("level_code")}>
            <option value="">Todos</option>
            {LEVELS.map((l) => (
              <option key={l}>{l}</option>
            ))}
          </Select>
        </div>
        <div>
          <Label htmlFor="f-from">Desde</Label>
          <Input id="f-from" type="date" value={filters.date_from} onChange={set("date_from")} />
        </div>
        <div>
          <Label htmlFor="f-to">Hasta</Label>
          <Input id="f-to" type="date" value={filters.date_to} onChange={set("date_to")} />
        </div>
      </div>

      <Card className="overflow-x-auto overflow-y-hidden p-0">
        <table className="w-full text-left">
          <thead className="border-b border-border bg-bg-sunken">
            <tr className="font-sans text-micro uppercase tracking-meta text-fg-muted">
              <th className={TH}>Unidad</th>
              <th className={TH}>Respuestas</th>
              <th className={TH}>Se entendió</th>
              <th className={TH}>Útil</th>
              <th className={TH}>Comentarios</th>
              <th className={TH}>
                <span className="sr-only">Acciones</span>
              </th>
            </tr>
          </thead>
          <tbody>
            {items?.map((i) => (
              <tr key={i.unit_id} className="border-b border-border last:border-0">
                <td className={TD}>
                  <span className="block font-semibold">{i.title}</span>
                  <span className="text-xs text-fg-muted">
                    {dimensionByCode(i.dimension_code)?.short ?? i.dimension_code} · {unitCode(i)}
                  </span>
                </td>
                <td className={`${TD} tabular-nums`}>{i.responses}</td>
                <td className={`${TD} tabular-nums`}>{rate(i.understood_yes, i.understood_no)}</td>
                <td className={`${TD} tabular-nums`}>{rate(i.useful_yes, i.useful_no)}</td>
                <td className={TD}>
                  {i.comments.length ? (
                    <Button
                      variant="secondary"
                      size="sm"
                      aria-label={`Ver ${i.comments.length} comentarios de ${i.title}`}
                      onClick={() => setDetail(i)}
                    >
                      Ver {i.comments.length}
                    </Button>
                  ) : (
                    "0"
                  )}
                </td>
                <td className={TD}>
                  <Button variant="secondary" size="sm" aria-label={`Editar textos de ${i.title}`} onClick={() => onEdit(i.slug)}>
                    Editar textos
                  </Button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        {!items?.length && (
          <p className="px-5 py-10 text-center text-sm text-fg-muted">
            {failed ? "No se pudo cargar el feedback." : items ? "Todavía no hay respuestas con estos filtros." : "Cargando…"}
          </p>
        )}
      </Card>

      <Dialog
        open={detail !== null}
        onClose={() => setDetail(null)}
        title="¿Qué le faltó?"
        description={detail?.title}
        className="max-h-[85dvh] overflow-y-auto"
      >
        <ul className="flex flex-col gap-3">
          {detail?.comments.map((c, i) => (
            <li key={i} className="border-b border-border pb-3 text-sm text-fg last:border-0">
              {c.text}
              <span className="mt-1 block text-xs text-fg-muted">{c.date}</span>
            </li>
          ))}
        </ul>
      </Dialog>
    </div>
  );
}

function TextsTab({ onEdit }: { onEdit: (slug: string) => void }) {
  const [dimension, setDimension] = React.useState<string>(DIMENSIONS[0].careerPath);
  const [level, setLevel] = React.useState("L1");
  const [units, setUnits] = React.useState<LearningUnitFeedItem[] | null>(null);

  React.useEffect(() => {
    let active = true;
    setUnits(null);
    apiListModulosByDimension(dimension, level, 50)
      .then((r) => active && setUnits(r))
      .catch(() => active && setUnits([]));
    return () => {
      active = false;
    };
  }, [dimension, level]);

  return (
    <div className="flex flex-col gap-5 pt-6">
      <p className="max-w-prose text-sm text-fg-muted">
        Acento del título y despedida de Hugie de las unidades publicadas. Si la unidad se vuelve a sincronizar desde
        Drive, mandan los textos de su <code className="code-font">unit.json</code>.
      </p>
      <div className="grid max-w-md grid-cols-2 gap-4">
        <div>
          <Label htmlFor="t-dim">Dimensión</Label>
          <Select id="t-dim" value={dimension} onChange={(e) => setDimension(e.target.value)}>
            {DIMENSIONS.map((d) => (
              <option key={d.code} value={d.careerPath}>
                {d.short}
              </option>
            ))}
          </Select>
        </div>
        <div>
          <Label htmlFor="t-level">Nivel</Label>
          <Select id="t-level" value={level} onChange={(e) => setLevel(e.target.value)}>
            {LEVELS.map((l) => (
              <option key={l}>{l}</option>
            ))}
          </Select>
        </div>
      </div>
      <Card className="p-0">
        <ul>
          {units?.map((u) => (
            <li key={u.id} className="flex items-center justify-between gap-4 border-b border-border px-4 py-3 last:border-0">
              <span className="min-w-0 text-sm text-fg">
                <span className="block font-semibold">{u.title}</span>
                <span className="text-xs text-fg-muted">{unitCode(u)}</span>
              </span>
              <Button variant="secondary" size="sm" aria-label={`Editar textos de ${u.title}`} onClick={() => onEdit(u.slug)}>
                Editar textos
              </Button>
            </li>
          ))}
        </ul>
        {!units?.length && (
          <p className="px-5 py-10 text-center text-sm text-fg-muted">
            {units ? "No hay unidades publicadas en este nivel." : "Cargando…"}
          </p>
        )}
      </Card>
    </div>
  );
}

function ContenidoContent() {
  const [editing, setEditing] = React.useState<string | null>(null);
  return (
    <main className="mx-auto w-full max-w-app px-5 py-10 sm:px-8">
      <Eyebrow accent>Panel HG</Eyebrow>
      <Display variant="display-3" className="mt-1">
        Contenido
      </Display>
      <Tabs defaultValue="feedback" className="mt-6">
        <TabsList>
          <TabsTrigger value="feedback">Feedback de contenido</TabsTrigger>
          <TabsTrigger value="textos">Textos de unidades</TabsTrigger>
        </TabsList>
        <TabsContent value="feedback">
          <FeedbackTab onEdit={setEditing} />
        </TabsContent>
        <TabsContent value="textos">
          <TextsTab onEdit={setEditing} />
        </TabsContent>
      </Tabs>
      <UnitTextsDialog slug={editing} onClose={() => setEditing(null)} />
    </main>
  );
}

export default function AdminContenidoPage() {
  return (
    <SuperadminGate>
      <ContenidoContent />
    </SuperadminGate>
  );
}
