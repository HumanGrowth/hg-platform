"use client";

import * as React from "react";

import { cn } from "@/lib/utils";

interface TabsContextValue {
  value: string;
  setValue: (v: string) => void;
}
const TabsContext = React.createContext<TabsContextValue | null>(null);

function useTabs(): TabsContextValue {
  const ctx = React.useContext(TabsContext);
  if (!ctx) throw new Error("Tabs.* must be used within <Tabs>");
  return ctx;
}

export interface TabsProps {
  value?: string;
  defaultValue: string;
  onValueChange?: (v: string) => void;
  children: React.ReactNode;
  className?: string;
}

export function Tabs({ value, defaultValue, onValueChange, children, className }: TabsProps) {
  const [internal, setInternal] = React.useState(defaultValue);
  const current = value ?? internal;
  const setValue = React.useCallback(
    (v: string) => {
      setInternal(v);
      onValueChange?.(v);
    },
    [onValueChange],
  );
  return (
    <TabsContext.Provider value={{ value: current, setValue }}>
      <div className={className}>{children}</div>
    </TabsContext.Provider>
  );
}

/** `underline` (default): tira con borde inferior. `bare`: sin estilos propios — el
 * consumidor maneja layout/estética (ej. grid de cards de dimensión). */
type TabsVariant = "underline" | "bare";

export interface TabsListProps extends React.HTMLAttributes<HTMLDivElement> {
  variant?: TabsVariant;
}

export function TabsList({ className, onKeyDown, variant = "underline", ...props }: TabsListProps) {
  const ref = React.useRef<HTMLDivElement>(null);
  // Navegación por teclado ←/→ entre tabs (activación automática, patrón WAI-ARIA).
  const handleKeyDown = React.useCallback(
    (e: React.KeyboardEvent<HTMLDivElement>) => {
      if (e.key === "ArrowLeft" || e.key === "ArrowRight") {
        const tabs = Array.from(
          ref.current?.querySelectorAll<HTMLButtonElement>('[role="tab"]:not([disabled])') ?? [],
        );
        const idx = tabs.indexOf(document.activeElement as HTMLButtonElement);
        if (idx !== -1) {
          e.preventDefault();
          const dir = e.key === "ArrowRight" ? 1 : -1;
          const next = tabs[(idx + dir + tabs.length) % tabs.length];
          next?.focus();
          next?.click();
        }
      }
      onKeyDown?.(e);
    },
    [onKeyDown],
  );
  return (
    <div
      ref={ref}
      role="tablist"
      onKeyDown={handleKeyDown}
      className={cn(
        variant === "underline" && "glass-fill-strong flex gap-6 border-b border-border",
        className,
      )}
      {...props}
    />
  );
}

export interface TabsTriggerProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  value: string;
  variant?: TabsVariant;
}

export function TabsTrigger({ value, className, variant = "underline", ...props }: TabsTriggerProps) {
  const { value: active, setValue } = useTabs();
  const selected = active === value;
  return (
    <button
      role="tab"
      type="button"
      aria-selected={selected}
      onClick={() => setValue(value)}
      className={cn(
        "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus focus-visible:ring-offset-2",
        variant === "underline" && [
          "-mb-px border-b-2 px-1 pb-3 font-sans text-sm font-semibold transition-colors duration-fast ease-state",
          selected
            ? "border-primary text-fg"
            : "border-transparent text-fg-muted hover:text-fg",
        ],
        className,
      )}
      {...props}
    />
  );
}

export interface TabsContentProps extends React.HTMLAttributes<HTMLDivElement> {
  value: string;
}

export function TabsContent({ value, className, ...props }: TabsContentProps) {
  const { value: active } = useTabs();
  if (active !== value) return null;
  return <div role="tabpanel" className={cn("pt-6", className)} {...props} />;
}
