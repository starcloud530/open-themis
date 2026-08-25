"use client";

import { useState, type ReactNode } from "react";
import { ChevronDown } from "lucide-react";
import { cn } from "@/lib/utils";
import { useI18n } from "@/lib/i18n-provider";

export function AdvancedDisclosure({
  children,
  title,
  defaultOpen = false,
  className,
}: {
  children: ReactNode;
  title?: string;
  defaultOpen?: boolean;
  className?: string;
}) {
  const { t } = useI18n();
  const [open, setOpen] = useState(defaultOpen);
  const label = title ?? t("disclosure.advanced");

  return (
    <div className={cn("rounded-lg border border-dashed border-border", className)}>
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        className="flex w-full items-center justify-between gap-2 px-3 py-2 text-left text-sm text-muted-foreground hover:text-foreground"
        aria-expanded={open}
      >
        <span>{label}</span>
        <ChevronDown className={cn("h-4 w-4 shrink-0 transition-transform", open && "rotate-180")} />
      </button>
      {open && <div className="space-y-4 border-t border-border px-3 py-3">{children}</div>}
    </div>
  );
}
