"use client";

import { History, KeyRound, LogIn, Pencil, Plus, Power } from "lucide-react";
import type { Route } from "next";
import { useRouter } from "next/navigation";
import * as React from "react";

import { CompanyEventsDialog } from "@/components/company/CompanyEventsDialog";
import { CompanyStatusDialog } from "@/components/company/CompanyStatusDialog";
import { SuperadminGate } from "@/components/SuperadminGate";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Dialog } from "@/components/ui/dialog";
import { Display } from "@/components/ui/display";
import { Eyebrow } from "@/components/ui/eyebrow";
import { Input, Label } from "@/components/ui/input";
import {
  apiCreateCompany,
  apiGetCompanyAccess,
  apiListAreas,
  apiListCompanies,
  apiSetCompanyAccess,
  apiSetCompanyLicenses,
  ApiError,
  apiErrorMessage,
} from "@/lib/api";
import { setActingCompany } from "@/lib/acting-company";
import { fill, formatLongDate, STATUS_BADGE } from "@/lib/company-lifecycle";
import { DIMENSIONS } from "@/lib/dimensions";
import { getCopy } from "@/lib/i18n";
import { toast } from "@/lib/toast-store";
import type { Area, Company, DimensionAccess } from "@/lib/types";

function CompaniesContent() {
  const router = useRouter();
  const [companies, setCompanies] = React.useState<Company[] | null>(null);
  const [areas, setAreas] = React.useState<Area[]>([]);
  const [openCreate, setOpenCreate] = React.useState(false);
  const [form, setForm] = React.useState({ name: "", slug: "", licenses_total: 50 });
  const [submitting, setSubmitting] = React.useState(false);

  // Editor de licencias (pool)
  const [licFor, setLicFor] = React.useState<Company | null>(null);
  const [licValue, setLicValue] = React.useState("0");
  const [savingLic, setSavingLic] = React.useState(false);

  // Ciclo de vida (ADR-0016)
  const lc = getCopy().companyLifecycle;
  const [statusFor, setStatusFor] = React.useState<Company | null>(null);
  const [eventsFor, setEventsFor] = React.useState<Company | null>(null);

  // Access editor
  const [accessFor, setAccessFor] = React.useState<Company | null>(null);
  const [enabled, setEnabled] = React.useState<Set<string>>(new Set());
  const [dims, setDims] = React.useState<Set<string>>(new Set());
  const [offPillars, setOffPillars] = React.useState<Set<string>>(new Set());
  const [catalog, setCatalog] = React.useState<DimensionAccess[]>([]);
  const [savingAccess, setSavingAccess] = React.useState(false);

  const load = React.useCallback(() => {
    apiListCompanies()
      .then(setCompanies)
      .catch(() => setCompanies([]));
    apiListAreas()
      .then(setAreas)
      .catch(() => setAreas([]));
  }, []);
  React.useEffect(load, [load]);

  async function onCreate(e: React.FormEvent) {
    e.preventDefault();
    setSubmitting(true);
    try {
      await apiCreateCompany({
        name: form.name.trim(),
        slug: form.slug.trim(),
        licenses_total: form.licenses_total,
      });
      toast("Empresa creada.", "success");
      setOpenCreate(false);
      setForm({ name: "", slug: "", licenses_total: 50 });
      load();
    } catch (err) {
      toast(
        err instanceof ApiError && err.status === 409
          ? "Ese slug ya existe."
          : "No se pudo crear la empresa.",
        "danger",
      );
    } finally {
      setSubmitting(false);
    }
  }

  async function saveLicenses() {
    if (!licFor) return;
    const value = Number(licValue);
    if (!Number.isInteger(value) || value < 0) {
      toast("Ingresá una cantidad válida.", "danger");
      return;
    }
    setSavingLic(true);
    try {
      await apiSetCompanyLicenses(licFor.id, value);
      toast("Licencias actualizadas.", "success");
      setLicFor(null);
      load();
    } catch (err) {
      toast(apiErrorMessage(err, "No se pudieron actualizar las licencias."), "danger");
    } finally {
      setSavingLic(false);
    }
  }

  async function openAccess(company: Company) {
    setAccessFor(company);
    setEnabled(new Set());
    setDims(new Set());
    setOffPillars(new Set());
    setCatalog([]);
    try {
      const access = await apiGetCompanyAccess(company.id);
      setEnabled(new Set(access.area_codes));
      setDims(new Set(access.dimension_codes));
      setOffPillars(new Set(access.disabled_pillars));
      setCatalog(access.dimensions);
    } catch {
      toast("No se pudo cargar el acceso de la empresa.", "danger");
    }
  }

  async function saveAccess() {
    if (!accessFor) return;
    setSavingAccess(true);
    try {
      await apiSetCompanyAccess(accessFor.id, [...enabled], {
        dimensionCodes: [...dims],
        disabledPillars: [...offPillars],
      });
      toast("Acceso actualizado.", "success");
      setAccessFor(null);
    } catch {
      toast("No se pudo guardar el acceso.", "danger");
    } finally {
      setSavingAccess(false);
    }
  }

  return (
    <main className="mx-auto w-full max-w-app px-5 py-10 sm:px-8">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <Eyebrow accent>Panel HG</Eyebrow>
          <Display variant="display-3" className="mt-1">
            Empresas
          </Display>
        </div>
        <Button onClick={() => setOpenCreate(true)}>
          <Plus size={18} strokeWidth={1.75} />
          Nueva empresa
        </Button>
      </div>

      <Card className="mt-8 overflow-x-auto overflow-y-hidden p-0">
        <table className="w-full text-left">
          <thead className="border-b border-border bg-bg-sunken">
            <tr className="font-sans text-micro uppercase tracking-meta text-fg-muted">
              <th className="px-5 py-3 font-semibold">Nombre</th>
              <th className="px-5 py-3 font-semibold">Slug</th>
              <th className="px-5 py-3 font-semibold">{lc.admin.statusColumn}</th>
              <th className="px-5 py-3 font-semibold">Orgs</th>
              <th className="px-5 py-3 font-semibold">Licencias (pool)</th>
              <th className="px-5 py-3 font-semibold">Áreas</th>
            </tr>
          </thead>
          <tbody>
            {companies?.map((c) => (
              <tr key={c.id} className="border-b border-border last:border-0">
                <td className="px-5 py-3 font-sans text-sm font-semibold text-fg">{c.name}</td>
                <td className="px-5 py-3 font-sans text-xs text-fg-muted">{c.slug}</td>
                <td className="px-5 py-3">
                  <Badge variant={STATUS_BADGE[c.status]}>{lc.statusLabels[c.status]}</Badge>
                  {c.status === "grace" && c.grace_ends_at ? (
                    <p className="mt-1 text-xs text-fg-muted">
                      {fill(lc.admin.graceUntil, { date: formatLongDate(c.grace_ends_at) })}
                    </p>
                  ) : null}
                </td>
                <td className="px-5 py-3 font-sans tabular-nums text-sm text-fg">{c.org_count}</td>
                <td className="px-5 py-3 font-sans tabular-nums text-sm text-fg">
                  <div className="flex items-center gap-2">
                    <span>
                      {c.licenses_used}/{c.licenses_total}
                    </span>
                    <button
                      type="button"
                      aria-label={`Editar licencias de ${c.name}`}
                      onClick={() => {
                        setLicFor(c);
                        setLicValue(String(c.licenses_total));
                      }}
                      className="rounded-md p-1.5 text-fg-muted hover:bg-bg-sunken hover:text-fg"
                    >
                      <Pencil size={14} strokeWidth={1.75} />
                    </button>
                  </div>
                </td>
                <td className="px-5 py-3">
                  <div className="flex gap-2">
                    <Button
                      variant="secondary"
                      size="sm"
                      onClick={() => {
                        // Setea el contexto acting-company (persistente) y entra al
                        // panel de empresa; de ahí gestiona TODO reusando /admin/empresa/*.
                        setActingCompany({ id: c.id, name: c.name });
                        router.push("/admin/empresa" as Route);
                      }}
                    >
                      <LogIn size={14} strokeWidth={1.75} />
                      Gestionar
                    </Button>
                    <Button variant="secondary" size="sm" onClick={() => openAccess(c)}>
                      <KeyRound size={14} strokeWidth={1.75} />
                      Acceso
                    </Button>
                    <Button variant="secondary" size="sm" onClick={() => setStatusFor(c)}>
                      <Power size={14} strokeWidth={1.75} />
                      {lc.admin.changeStatus}
                    </Button>
                    <Button variant="secondary" size="sm" onClick={() => setEventsFor(c)}>
                      <History size={14} strokeWidth={1.75} />
                      {lc.admin.history}
                    </Button>
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        {companies && companies.length === 0 ? (
          <p className="px-5 py-10 text-center text-sm text-fg-muted">Todavía no hay empresas.</p>
        ) : null}
        {companies === null ? (
          <p className="px-5 py-10 text-center text-sm text-fg-muted">Cargando…</p>
        ) : null}
      </Card>

      {statusFor ? (
        <CompanyStatusDialog
          company={statusFor}
          open
          onClose={() => setStatusFor(null)}
          onChanged={() => load()}
        />
      ) : null}
      {eventsFor ? (
        <CompanyEventsDialog company={eventsFor} open onClose={() => setEventsFor(null)} />
      ) : null}

      <Dialog
        open={openCreate}
        onClose={() => setOpenCreate(false)}
        title="Nueva empresa"
        description="La empresa agrupa organizaciones y define el pool de licencias."
      >
        <form onSubmit={onCreate} className="flex flex-col gap-4" noValidate>
          <div>
            <Label htmlFor="cname">Nombre</Label>
            <Input
              id="cname"
              value={form.name}
              onChange={(e) => setForm({ ...form, name: e.target.value })}
            />
          </div>
          <div>
            <Label htmlFor="cslug">Slug</Label>
            <Input
              id="cslug"
              placeholder="acme"
              value={form.slug}
              onChange={(e) => setForm({ ...form, slug: e.target.value })}
            />
          </div>
          <div>
            <Label htmlFor="clic">Licencias (pool)</Label>
            <Input
              id="clic"
              type="number"
              min={0}
              value={form.licenses_total}
              onChange={(e) => setForm({ ...form, licenses_total: Number(e.target.value) })}
            />
          </div>
          <div className="mt-2 flex justify-end gap-3">
            <Button variant="secondary" onClick={() => setOpenCreate(false)}>
              Cancelar
            </Button>
            <Button type="submit" disabled={submitting || !form.name.trim() || !form.slug.trim()}>
              {submitting ? "Creando…" : "Crear"}
            </Button>
          </div>
        </form>
      </Dialog>

      <Dialog
        open={licFor !== null}
        onClose={() => setLicFor(null)}
        title={licFor ? `Licencias de ${licFor.name}` : "Licencias"}
        description="Tamaño del pool de la empresa. No puede ser menor a los cupos ya repartidos ni a los usuarios activos."
      >
        <div className="flex flex-col gap-4">
          <div>
            <Label htmlFor="lic-total">Licencias (pool)</Label>
            <Input
              id="lic-total"
              type="number"
              min={0}
              value={licValue}
              onChange={(e) => setLicValue(e.target.value)}
            />
            {licFor ? (
              <p className="mt-1 text-xs text-fg-muted">En uso: {licFor.licenses_used}.</p>
            ) : null}
          </div>
          <div className="flex justify-end gap-3">
            <Button variant="secondary" onClick={() => setLicFor(null)}>
              Cancelar
            </Button>
            <Button onClick={() => void saveLicenses()} disabled={savingLic}>
              {savingLic ? "Guardando…" : "Guardar"}
            </Button>
          </div>
        </div>
      </Dialog>

      <Dialog
        open={accessFor !== null}
        onClose={() => setAccessFor(null)}
        title={accessFor ? `Acceso de ${accessFor.name}` : "Acceso"}
        description="Elegí las dimensiones, los pilares de cada una y las áreas que esta empresa puede ver. El contenido general de lo habilitado siempre es visible."
      >
        <div className="flex flex-col gap-3">
          <p className="font-sans text-xs font-semibold uppercase tracking-meta text-fg-muted">
            Dimensiones y pilares
          </p>
          {DIMENSIONS.map((d) => {
            const dimOn = dims.has(d.code);
            const pillars = catalog.find((c) => c.code === d.code)?.pillars ?? [];
            return (
              <div key={d.code} className="flex flex-col gap-2">
                <label className="flex items-center gap-3 text-sm font-semibold text-fg">
                  <input
                    type="checkbox"
                    checked={dimOn}
                    onChange={(e) => {
                      const next = new Set(dims);
                      if (e.target.checked) next.add(d.code);
                      else next.delete(d.code);
                      setDims(next);
                    }}
                    className="h-4 w-4 rounded border-border"
                  />
                  <span className="font-sans text-xs">{d.code}</span>
                  <span>{d.name}</span>
                </label>
                {pillars.length > 0 ? (
                  <div className="ml-7 flex flex-col gap-1.5 border-l border-border pl-4">
                    {pillars.map((p) => {
                      const key = `${d.code}:${p.code}`;
                      return (
                        <label
                          key={key}
                          className={`flex items-center gap-3 text-sm ${dimOn ? "text-fg" : "text-fg-subtle"}`}
                        >
                          <input
                            type="checkbox"
                            disabled={!dimOn}
                            checked={dimOn && !offPillars.has(key)}
                            onChange={(e) => {
                              const next = new Set(offPillars);
                              if (e.target.checked) next.delete(key);
                              else next.add(key);
                              setOffPillars(next);
                            }}
                            className="h-4 w-4 rounded border-border"
                          />
                          <span className="font-sans text-xs">{p.code}</span>
                          <span className="text-fg-muted">{p.name}</span>
                        </label>
                      );
                    })}
                  </div>
                ) : null}
              </div>
            );
          })}
          <p className="mt-2 font-sans text-xs font-semibold uppercase tracking-meta text-fg-muted">
            Áreas
          </p>
          {areas.length === 0 ? (
            <p className="text-sm text-fg-muted">No hay áreas en el catálogo.</p>
          ) : (
            areas.map((a) => (
              <label key={a.code} className="flex items-center gap-3 text-sm text-fg">
                <input
                  type="checkbox"
                  checked={enabled.has(a.code)}
                  onChange={(e) => {
                    const next = new Set(enabled);
                    if (e.target.checked) next.add(a.code);
                    else next.delete(a.code);
                    setEnabled(next);
                  }}
                  className="h-4 w-4 rounded border-border"
                />
                <span className="font-sans text-xs font-semibold">{a.code}</span>
                <span className="text-fg-muted">{a.name}</span>
                {!a.is_active ? <Badge>inactiva</Badge> : null}
              </label>
            ))
          )}
          <div className="mt-2 flex justify-end gap-3">
            <Button variant="secondary" onClick={() => setAccessFor(null)}>
              Cancelar
            </Button>
            <Button onClick={saveAccess} disabled={savingAccess}>
              {savingAccess ? "Guardando…" : "Guardar acceso"}
            </Button>
          </div>
        </div>
      </Dialog>
    </main>
  );
}

export default function AdminCompaniesPage() {
  return (
    <SuperadminGate>
      <CompaniesContent />
    </SuperadminGate>
  );
}
