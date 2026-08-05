"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { Check, ChevronsUpDown, Search } from "lucide-react";
import { cn } from "@/lib/utils";
import type { GroupId } from "@/lib/types";
import { useGroup } from "@/lib/group-context";
import { useI18n } from "@/lib/i18n-provider";

/** 业务线下拉：可搜索，适合业务线持续增长；接口仍走 useGroup */
export function GroupSwitcher({ className }: { className?: string }) {
  const { t } = useI18n();
  const { groupId, setGroupId, groups, groupsLoading } = useGroup();
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const rootRef = useRef<HTMLDivElement>(null);
  const searchRef = useRef<HTMLInputElement>(null);

  const current = groups.find((g) => g.id === groupId) ?? groups[0];

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return [...groups];
    return groups.filter(
      (g) =>
        g.id.toLowerCase().includes(q) ||
        (g.label ?? "").toLowerCase().includes(q),
    );
  }, [groups, query]);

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

  useEffect(() => {
    if (open) {
      setQuery("");
      requestAnimationFrame(() => searchRef.current?.focus());
    }
  }, [open]);

  function select(id: GroupId) {
    setGroupId(id);
    setOpen(false);
  }

  return (
    <div ref={rootRef} className={cn("relative", className)}>
      <button
        type="button"
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-label={t("groupSwitcher.ariaLabel")}
        onClick={() => setOpen((v) => !v)}
        disabled={groupsLoading || groups.length === 0}
        className={cn(
          "inline-flex h-9 min-w-[10.5rem] items-center gap-2 rounded-lg border border-border bg-muted/60 px-3 text-sm shadow-xs",
          "hover:bg-muted transition-colors",
          open && "bg-muted ring-2 ring-primary/20",
        )}
      >
        <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-primary" />
        <span className="font-mono text-xs tracking-tight">{current?.id ?? groupId}</span>
        <span className="truncate text-muted-foreground">{current?.label ?? groupId}</span>
        <ChevronsUpDown className="ml-auto h-3.5 w-3.5 shrink-0 text-muted-foreground" />
      </button>

      {open && (
        <div
          role="listbox"
          aria-label={t("groupSwitcher.listAriaLabel")}
          className="absolute left-0 top-[calc(100%+0.35rem)] z-50 w-64 overflow-hidden rounded-lg border border-border bg-card shadow-lg"
        >
          <div className="flex items-center gap-2 border-b border-border px-2.5 py-2">
            <Search className="h-3.5 w-3.5 shrink-0 text-muted-foreground" />
            <input
              ref={searchRef}
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder={t("groupSwitcher.searchPlaceholder")}
              className="h-7 w-full bg-transparent text-sm outline-none placeholder:text-muted-foreground"
            />
          </div>
          <ul className="max-h-64 overflow-auto p-1">
            {filtered.length === 0 ? (
              <li className="px-3 py-6 text-center text-xs text-muted-foreground">{t("groupSwitcher.noMatch")}</li>
            ) : (
              filtered.map((g) => {
                const active = g.id === groupId;
                return (
                  <li key={g.id}>
                    <button
                      type="button"
                      role="option"
                      aria-selected={active}
                      onClick={() => select(g.id as GroupId)}
                      className={cn(
                        "flex w-full items-center gap-2 rounded-md px-2.5 py-2 text-left text-sm transition-colors",
                        active ? "bg-accent text-foreground" : "hover:bg-muted",
                      )}
                    >
                      <span
                        className={cn(
                          "h-1.5 w-1.5 shrink-0 rounded-full",
                          active ? "bg-primary" : "bg-border",
                        )}
                      />
                      <span className="font-mono text-xs tracking-tight">{g.id}</span>
                      <span className="truncate text-muted-foreground">{g.label ?? g.id}</span>
                      {active && <Check className="ml-auto h-3.5 w-3.5 shrink-0 text-primary" />}
                    </button>
                  </li>
                );
              })
            )}
          </ul>
        </div>
      )}
    </div>
  );
}
