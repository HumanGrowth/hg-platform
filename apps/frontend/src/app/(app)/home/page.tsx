"use client";

import { ArrowRight } from "lucide-react";
import type { Route } from "next";
import Link from "next/link";
import { useRouter } from "next/navigation";
import * as React from "react";

import { EmptyRing } from "@/components/EmptyRing";
import { FactOfTheDay } from "@/components/home/FactOfTheDay";
import { OnboardingTour } from "@/components/onboarding/OnboardingTour";
import { MiniRadar } from "@/components/radar/MiniRadar";
import { DimensionCard } from "@/components/shared/DimensionCard";
import { StatCardsRow } from "@/components/shared/StatCardsRow";
import { Button, buttonVariants } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Display } from "@/components/ui/display";
import { Eyebrow } from "@/components/ui/eyebrow";
import { apiGetHomeDashboard, apiGetMyBadges, apiGetMyResults, apiSetOnboardingSeen } from "@/lib/api";
import { radarValuesFromResults } from "@/lib/assessment-utils";
import { useAuthStore } from "@/lib/auth-store";
import { DIMENSIONS } from "@/lib/dimensions";
import { useDimensionAvailability } from "@/lib/hooks/useDimensionAvailability";
import type { HomeDashboard, DimensionResult, MyBadge } from "@/lib/types";
import { cn, greetingName, isFixtureCourse } from "@/lib/utils";

const HomeActivitySection = React.lazy(
  () => import("@/components/widgets/sections/HomeActivitySection"),
);

function WidgetsSkeleton() {
  return (
    <section className="mt-12">
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <div className="h-56 animate-pulse rounded-lg bg-bg-sunken" />
        <div className="h-56 animate-pulse rounded-lg bg-bg-sunken" />
      </div>
    </section>
  );
}


export default function HomePage() {
  const user = useAuthStore((s) => s.user);
  const setUser = useAuthStore((s) => s.setUser);
  const router = useRouter();
  const firstName = greetingName(user?.full_name ?? "");

  // Tour de onboarding post-primer-login (Release TASK 6).
  const [showTour, setShowTour] = React.useState(false);
  React.useEffect(() => {
    if (user && user.has_seen_onboarding === false) setShowTour(true);
  }, [user]);
  const finishTour = React.useCallback(
    async (action: "finish" | "skip") => {
      setShowTour(false);
      // Optimista: marcamos `has_seen_onboarding` en el store YA. Antes solo se
      // actualizaba con la respuesta del POST; si el POST fallaba o tardaba, el
      // flag quedaba en false y el tour re-disparaba en navegación SPA (bug
      // reportado en beta). El backend persiste igual (best-effort abajo).
      if (user) setUser({ ...user, has_seen_onboarding: true });
      try {
        setUser(await apiSetOnboardingSeen(true));
      } catch {
        /* el flag optimista ya evita el re-trigger de la sesión */
      }
      if (action === "finish") router.push("/modulos/intro" as Route);
    },
    [router, setUser, user],
  );

  const [status, setStatus] = React.useState<"loading" | "error" | "ok">("loading");
  const [data, setData] = React.useState<HomeDashboard | null>(null);
  const [results, setResults] = React.useState<DimensionResult[]>([]);
  const [badges, setBadges] = React.useState<MyBadge[]>([]);

  const loadResults = React.useCallback(async () => {
    try {
      const res = await apiGetMyResults();
      setResults(res.results);
    } catch {
      setResults([]);
    }
  }, []);

  const load = React.useCallback(async () => {
    setStatus("loading");
    try {
      const [dash, , myBadges] = await Promise.all([
        apiGetHomeDashboard(),
        loadResults(),
        apiGetMyBadges().catch(() => [] as MyBadge[]),
      ]);
      setBadges(myBadges);
      // Ocultar cursos-fixture (seed-w-*, cp-complete) de la actividad reciente.
      setData({
        ...dash,
        recent_activity: dash.recent_activity.filter((a) => !isFixtureCourse(a.course_slug)),
      });
      setStatus("ok");
    } catch {
      setStatus("error");
    }
  }, [loadResults]);

  React.useEffect(() => {
    void load();
  }, [load]);

  // El radar refleja el estado real del assessment. Sin assessment queda vacío:
  // antes caía a un % de módulos completados, que es otra métrica en el mismo
  // eje (el % de aprendizaje por nivel vive en "Tu nivel por dimensión", en /perfil).
  const radarValues = results.length > 0 ? radarValuesFromResults(results) : {};
  const availability = useDimensionAvailability();

  return (
    <main className="mx-auto w-full max-w-app px-6 py-10">
      {showTour && user && <OnboardingTour userName={firstName} onDone={finishTour} />}
      {/* Hero */}
      <Eyebrow accent>Progreso general</Eyebrow>
      <Display variant="display-2" className="mt-2">
        {firstName ? `Hola, ${firstName}` : "Hola"}
      </Display>
      <p className="mt-3 max-w-prose text-md text-fg-muted">
        Acá está tu crecimiento, dimensión por dimensión. Elegí una y seguí.
      </p>
      {/* TASK 3 — copy/tone del hero: placeholder hasta el texto exacto de Andy. */}
      <div className="mt-5">
        {/* Módulos ya no es un catálogo: abre tu siguiente módulo, así que el
            CTA nombra la acción y no la sección. */}
        <Link href={"/modulos" as Route} className={cn(buttonVariants({ size: "lg" }))}>
          Seguir aprendiendo
          <ArrowRight size={18} strokeWidth={1.75} />
        </Link>
      </div>

      {/* Fact del día — independiente del dashboard (fetch propio), arriba de todo. */}
      <FactOfTheDay />

      {status === "loading" && (
        <Card className="mt-8 flex items-center justify-center py-16">
          <EmptyRing label="Cargando tu progreso…" />
        </Card>
      )}

      {status === "error" && (
        <Card className="mt-8 flex flex-col items-center gap-4 py-12 text-center">
          <p className="text-sm text-fg-muted">No pudimos cargar tu progreso.</p>
          <Button variant="secondary" size="sm" onClick={() => void load()}>
            Reintentar
          </Button>
        </Card>
      )}

      {status === "ok" && data && (
        <>
          {/* TASK 3 — Cards de dimensión (el hub por dimensión). */}
          <section className="mt-8">
            <Eyebrow>Tus 6 dimensiones</Eyebrow>
            <div className="mt-4 grid grid-cols-2 gap-4 sm:grid-cols-3">
              {DIMENSIONS.map((d) => (
                <DimensionCard
                  key={d.code}
                  dimension={d}
                  score={radarValues[d.careerPath] ?? 0}
                  hasContent={availability[d.code]}
                />
              ))}
            </div>
          </section>

          {/* Stats — mismas 4 tarjetas y mismo orden que Mi Perfil. */}
          <StatCardsRow
            className="mt-8"
            modulesCompleted={data.stats.courses_completed}
            badgesUnlocked={badges.filter((b) => b.unlocked).length}
            blocksThisMonth={data.stats.month_watch_minutes}
            daysActive={data.stats.streak_days}
          />

          {/* Mini radar */}
          <Card glass="strong" className="mt-4 flex items-center gap-5 bg-bg-raised">
            <MiniRadar values={radarValues} />
            <div>
              <Eyebrow>Tu radar</Eyebrow>
              <h2 className="mt-1 font-heading text-lg font-semibold text-fg">Vista rápida</h2>
              <Link
                href={"/perfil" as Route}
                className="mt-1 inline-flex items-center gap-1 font-sans text-sm font-semibold text-primary"
              >
                Ver radar completo
                <ArrowRight size={16} strokeWidth={1.75} />
              </Link>
            </div>
          </Card>

          {/* Tu actividad — racha + actividad reciente (lazy-loaded). */}
          <React.Suspense fallback={<WidgetsSkeleton />}>
            <HomeActivitySection recentActivity={data.recent_activity} />
          </React.Suspense>
        </>
      )}

      <p className="mt-10 text-xs text-fg-subtle">
        <Link href={"/perfil" as Route} className="underline underline-offset-2">
          Ver tu perfil y radar completo →
        </Link>
      </p>
    </main>
  );
}
