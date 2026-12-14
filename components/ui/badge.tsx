import * as React from "react";
import { cva, type VariantProps } from "class-variance-authority";
import { cn } from "@/lib/utils";

/** shadcn/ui Badge (vendored). */
const badgeVariants = cva(
  "inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[11px] font-bold uppercase tracking-wide backdrop-blur-md",
  {
    variants: {
      variant: {
        default: "bg-brand-500/90 text-slate-900 ring-1 ring-inset ring-slate-900/25",
        secondary: "bg-slate-900/85 text-white ring-1 ring-inset ring-slate-900",
        success: "bg-emerald-100/80 text-emerald-800 ring-1 ring-inset ring-emerald-200",
        warning: "bg-amber-100/80 text-amber-800 ring-1 ring-inset ring-amber-200",
        danger: "bg-red-100/80 text-red-700 ring-1 ring-inset ring-red-200",
      },
    },
    defaultVariants: { variant: "default" },
  },
);

export interface BadgeProps
  extends React.HTMLAttributes<HTMLSpanElement>,
    VariantProps<typeof badgeVariants> {}

function Badge({ className, variant, ...props }: BadgeProps) {
  return (
    <span className={cn(badgeVariants({ variant }), className)} {...props} />
  );
}

export { Badge, badgeVariants };
