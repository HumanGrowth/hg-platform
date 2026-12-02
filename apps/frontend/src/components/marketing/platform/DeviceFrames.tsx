import { cn } from "@/lib/utils";

// Grises del marco del dispositivo: imitan hardware, no son tokens del DS.
const BEZEL = "bg-[#0b0a09]";
const WINDOW = "bg-[#1a1816]";
const WINDOW_BAR = "bg-[#100f0e]";
const WINDOW_DOT = "h-2.5 w-2.5 rounded-full bg-[#4a4541]";

const BASE = "/marketing/plataforma";

/** Ventana de navegador con la captura desktop (1440 px de ancho) recortada arriba. */
export function BrowserFrame({
  shot,
  alt,
  height,
  className,
}: {
  shot: string;
  alt: string;
  /** Alto natural de la captura a 1440 de ancho (evita layout shift). */
  height: number;
  className?: string;
}) {
  return (
    <div
      className={cn(
        "overflow-hidden rounded-[14px] border border-white/15 shadow-device",
        WINDOW,
        className,
      )}
    >
      <div className={cn("flex h-[34px] items-center gap-[7px] border-b border-white/[0.08] px-3.5", WINDOW_BAR)}>
        <span className={WINDOW_DOT} />
        <span className={WINDOW_DOT} />
        <span className={WINDOW_DOT} />
        <span className="ml-3.5 rounded-full bg-white/[0.06] px-3.5 py-1 text-micro text-hg-cream/60">
          app.humangrowth.io
        </span>
      </div>
      <div className="aspect-[691/499] overflow-hidden">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src={`${BASE}/${shot}.webp`}
          width={1440}
          height={height}
          alt={alt}
          loading="lazy"
          className="block h-auto w-full"
        />
      </div>
    </div>
  );
}

/** Teléfono con bisel; el ancho lo define el contenedor (className). */
export function PhoneFrame({
  shot,
  alt,
  className,
  eager = false,
}: {
  shot: string;
  alt: string;
  className?: string;
  eager?: boolean;
}) {
  return (
    <div
      className={cn(
        "rounded-[2.4rem] border border-white/[0.18] p-[7px] shadow-device",
        BEZEL,
        className,
      )}
    >
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src={`${BASE}/${shot}.webp`}
        width={780}
        height={1688}
        alt={alt}
        loading={eager ? "eager" : "lazy"}
        className="block h-auto w-full rounded-[2rem]"
      />
    </div>
  );
}
