import * as React from "react";
import { cn } from "../lib/utils";

export interface PillProps extends React.HTMLAttributes<HTMLSpanElement> {
  tone?: "emerald" | "amber" | "blue" | "red" | "slate";
}

const toneMap: Record<NonNullable<PillProps["tone"]>, string> = {
  emerald: "text-emerald-700 bg-emerald-50 border-emerald-100",
  amber: "text-amber-700 bg-amber-50 border-amber-100",
  blue: "text-sky-700 bg-sky-50 border-sky-100",
  red: "text-rose-700 bg-rose-50 border-rose-100",
  slate: "text-slate-700 bg-slate-50 border-slate-200",
};

export const Pill = React.forwardRef<HTMLSpanElement, PillProps>(
  ({ className, tone = "slate", children, ...props }, ref) => {
    return (
      <span
        ref={ref}
        className={cn(
          "inline-flex items-center gap-2 rounded-full border px-3 py-1 text-xs font-medium",
          toneMap[tone],
          className
        )}
        {...props}
      >
        {children}
      </span>
    );
  }
);
Pill.displayName = "Pill";
