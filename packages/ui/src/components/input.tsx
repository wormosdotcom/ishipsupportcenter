import * as React from "react";
import { cn } from "../lib/utils";

export interface InputProps extends React.InputHTMLAttributes<HTMLInputElement> {}

export const Input = React.forwardRef<HTMLInputElement, InputProps>(
  ({ className, type = "text", ...props }, ref) => {
    return (
      <input
        type={type}
        className={cn(
          "w-full rounded-xl border border-white/60 bg-white/70 px-4 py-2.5 text-sm text-slate-900 shadow-inner shadow-slate-200/60 outline-none transition placeholder:text-slate-400 focus:border-slate-300 focus:bg-white focus:shadow-lg focus:shadow-slate-200/70",
          className
        )}
        ref={ref}
        {...props}
      />
    );
  }
);
Input.displayName = "Input";
