"use client";

import { useEffect, useId, useRef, useState } from "react";
import { Check, ChevronsUpDown } from "lucide-react";
import { cn } from "@/lib/utils";

export type MenuSelectOption = {
  value: string;
  label: string;
};

type MenuSelectProps = {
  value: string;
  onChange: (value: string) => void;
  options: MenuSelectOption[];
  /** Visible label next to the trigger (optional) */
  label?: React.ReactNode;
  /** Leading icon inside the trigger */
  icon?: React.ReactNode;
  ariaLabel?: string;
  className?: string;
  triggerClassName?: string;
  disabled?: boolean;
};

/** Custom listbox select — matches GroupSwitcher chrome; avoids native OS `<select>`. */
export function MenuSelect({
  value,
  onChange,
  options,
  label,
  icon,
  ariaLabel,
  className,
  triggerClassName,
  disabled,
}: MenuSelectProps) {
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);
  const listId = useId();
  const current = options.find((o) => o.value === value) ?? options[0];

  useEffect(() => {
    if (!open) return;
    const onPointer = (e: MouseEvent) => {
      if (!rootRef.current?.contains(e.target as Node)) setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
    };
    document.addEventListener("mousedown", onPointer);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onPointer);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  function select(next: string) {
    onChange(next);
    setOpen(false);
  }

  return (
    <div className={cn("inline-flex items-center gap-2", className)}>
      {label ? <span className="inline-flex items-center gap-1.5 text-xs text-muted-foreground">{label}</span> : null}
      <div ref={rootRef} className="relative">
        <button
          type="button"
          aria-haspopup="listbox"
          aria-expanded={open}
          aria-controls={listId}
          aria-label={ariaLabel}
          disabled={disabled}
          onClick={() => setOpen((v) => !v)}
          className={cn(
            "inline-flex h-8 min-w-[9.5rem] items-center gap-2 rounded-lg border border-border bg-muted/60 px-2.5 text-xs shadow-xs",
            "hover:bg-muted transition-colors",
            open && "bg-muted ring-2 ring-primary/20",
            disabled && "opacity-50",
            triggerClassName,
          )}
        >
          {icon}
          <span className="truncate text-foreground">{current?.label ?? value}</span>
          <ChevronsUpDown className="ml-auto h-3.5 w-3.5 shrink-0 text-muted-foreground" />
        </button>

        {open && (
          <div
            id={listId}
            role="listbox"
            aria-label={ariaLabel}
            className="absolute left-0 top-[calc(100%+0.35rem)] z-50 min-w-[12rem] overflow-hidden rounded-lg border border-border bg-card shadow-lg"
          >
            <ul className="max-h-64 overflow-auto p-1">
              {options.map((o) => {
                const active = o.value === value;
                return (
                  <li key={o.value || "__empty"}>
                    <button
                      type="button"
                      role="option"
                      aria-selected={active}
                      onClick={() => select(o.value)}
                      className={cn(
                        "flex w-full items-center gap-2 rounded-md px-2.5 py-2 text-left text-xs transition-colors",
                        active ? "bg-accent text-foreground" : "hover:bg-muted",
                      )}
                    >
                      <span className="truncate">{o.label}</span>
                      {active && <Check className="ml-auto h-3.5 w-3.5 shrink-0 text-primary" />}
                    </button>
                  </li>
                );
              })}
            </ul>
          </div>
        )}
      </div>
    </div>
  );
}
