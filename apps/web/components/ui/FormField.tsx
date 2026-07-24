import { forwardRef, useId } from "react";
import type { InputHTMLAttributes, ReactNode } from "react";
import { cn } from "@/lib/utils/cn";

export interface FormFieldProps extends InputHTMLAttributes<HTMLInputElement> {
  label: string;
  hint?: string;
  error?: string;
  trailingSlot?: ReactNode;
}

export const FormField = forwardRef<HTMLInputElement, FormFieldProps>(
  ({ label, hint, error, trailingSlot, className, id, ...props }, ref) => {
    const generatedId = useId();
    const inputId = id ?? generatedId;
    const hintId = hint ? `${inputId}-hint` : undefined;
    const errorId = error ? `${inputId}-error` : undefined;

    return (
      <div className="flex flex-col gap-1.5">
        <label htmlFor={inputId} className="text-xs font-medium uppercase tracking-wide text-text-secondary">
          {label}
        </label>
        <div className="relative">
          <input
            ref={ref}
            id={inputId}
            aria-invalid={Boolean(error)}
            aria-describedby={cn(hintId, errorId) || undefined}
            className={cn(
              "w-full rounded-md border bg-bg-inset px-3 py-2.5 text-sm text-text-primary placeholder:text-text-muted",
              "transition-colors focus:outline-none focus:ring-2 focus:ring-signal-400/60 focus:ring-offset-0",
              error ? "border-danger-500" : "border-border-default focus:border-signal-500",
              trailingSlot ? "pr-10" : "",
              className
            )}
            {...props}
          />
          {trailingSlot ? (
            <div className="absolute inset-y-0 right-2 flex items-center">{trailingSlot}</div>
          ) : null}
        </div>
        {error ? (
          <p id={errorId} className="text-xs text-status-error">
            {error}
          </p>
        ) : hint ? (
          <p id={hintId} className="text-xs text-text-muted">
            {hint}
          </p>
        ) : null}
      </div>
    );
  }
);

FormField.displayName = "FormField";
