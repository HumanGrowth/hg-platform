import { cva, type VariantProps } from "class-variance-authority";
import * as React from "react";

import { cn } from "@/lib/utils";

const badgeVariants = cva(
  "inline-flex items-center gap-1 rounded-md px-2 py-0.5 font-sans text-xs font-semibold whitespace-nowrap",
  {
    variants: {
      variant: {
        // Solo el neutro usa glass: `.glass-fill-strong` pisa cualquier `bg-*`, y
        // los estados y las dimensiones son señal (su tinte tiene que verse).
        default: "glass-fill-strong bg-bg-sunken text-fg-muted",
        earned: "bg-hg-orange-700 text-white",
        success: "bg-success-bg text-success",
        warning: "bg-warning-bg text-warning",
        danger: "bg-danger-bg text-danger",
        info: "bg-info-bg text-info",
        // Fondo tenue + ink de la dimensión (≥ 4.5:1 en claro y oscuro).
        "dimension-p1": "bg-dimension-tint-p1 text-dimension-ink-p1",
        "dimension-p2": "bg-dimension-tint-p2 text-dimension-ink-p2",
        "dimension-p3": "bg-dimension-tint-p3 text-dimension-ink-p3",
        "dimension-p4": "bg-dimension-tint-p4 text-dimension-ink-p4",
        "dimension-p5": "bg-dimension-tint-p5 text-dimension-ink-p5",
        "dimension-p6": "bg-dimension-tint-p6 text-dimension-ink-p6",
      },
    },
    defaultVariants: { variant: "default" },
  },
);

export interface BadgeProps
  extends React.HTMLAttributes<HTMLSpanElement>,
    VariantProps<typeof badgeVariants> {}

export function Badge({ className, variant, ...props }: BadgeProps) {
  return <span className={cn(badgeVariants({ variant }), className)} {...props} />;
}

export { badgeVariants };
