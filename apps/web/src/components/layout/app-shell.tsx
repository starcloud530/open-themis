"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  BookOpen,
  MessageSquare,
  BarChart3,
  Settings,
  Moon,
  Sun,
  Activity,
  FlaskConical,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { useThemeToggle } from "@/lib/theme";
import { useI18n } from "@/lib/i18n-provider";
import type { MessageKey } from "@/lib/i18n";
import { Badge } from "@/components/ui/badge";
import { GroupSwitcher } from "@/components/shared/group-switcher";
import { USE_MOCK } from "@/lib/api";

type NavItem = { href: string; labelKey: MessageKey; icon: typeof BookOpen };

type NavGroup = { labelKey: MessageKey; items: NavItem[] };

const NAV_GROUPS: NavGroup[] = [
  {
    labelKey: "nav.group.knowledge",
    items: [{ href: "/kb", labelKey: "nav.kb", icon: BookOpen }],
  },
  {
    labelKey: "nav.group.development",
    items: [
      { href: "/playground", labelKey: "nav.playground", icon: FlaskConical },
      { href: "/evals", labelKey: "nav.evals", icon: BarChart3 },
    ],
  },
  {
    labelKey: "nav.group.operations",
    items: [
      { href: "/observability", labelKey: "nav.observability", icon: Activity },
      { href: "/sessions", labelKey: "nav.sessions", icon: MessageSquare },
      { href: "/settings", labelKey: "nav.settings", icon: Settings },
    ],
  },
];

function LanguageSwitcher() {
  const { locale, setLocale } = useI18n();

  return (
    <div className="flex items-center gap-1 text-xs" role="group" aria-label="Language">
      <button
        type="button"
        onClick={() => setLocale("en")}
        className={cn(
          "rounded px-1.5 py-0.5 transition-colors hover:text-foreground",
          locale === "en" ? "font-semibold text-foreground" : "text-muted-foreground",
        )}
      >
        EN
      </button>
      <span className="text-muted-foreground">|</span>
      <button
        type="button"
        onClick={() => setLocale("zh")}
        className={cn(
          "rounded px-1.5 py-0.5 transition-colors hover:text-foreground",
          locale === "zh" ? "font-semibold text-foreground" : "text-muted-foreground",
        )}
      >
        中文
      </button>
    </div>
  );
}

export function Sidebar() {
  const pathname = usePathname();
  const { t } = useI18n();

  return (
    <aside className="flex w-56 shrink-0 flex-col border-r border-border bg-card">
      <div className="flex h-14 items-center gap-2 border-b border-border px-4">
        <div className="flex h-8 w-8 shrink-0 items-center justify-center">
          <img
            src="/brand/logo-mark.svg"
            alt="Themis"
            width={32}
            height={32}
            className="h-8 w-8"
          />
        </div>
        <div>
          <div className="text-sm font-semibold">Themis</div>
          <div className="text-xs text-muted-foreground">{t("shell.subtitle")}</div>
        </div>
      </div>
      <nav className="flex flex-1 flex-col gap-4 p-3">
        {NAV_GROUPS.map((group) => (
          <div key={group.labelKey}>
            <p className="mb-1 px-3 text-[11px] font-medium uppercase tracking-wider text-text-tertiary">
              {t(group.labelKey)}
            </p>
            <div className="flex flex-col gap-0.5">
              {group.items.map(({ href, labelKey, icon: Icon }) => {
                const active = pathname === href || pathname.startsWith(`${href}/`);
                return (
                  <Link
                    key={href}
                    href={href}
                    className={cn(
                      "flex items-center gap-2 rounded-lg px-3 py-2 text-sm transition-colors",
                      active
                        ? "bg-accent text-primary font-medium"
                        : "text-muted-foreground hover:bg-muted hover:text-foreground",
                    )}
                  >
                    <Icon className="h-4 w-4" />
                    {t(labelKey)}
                  </Link>
                );
              })}
            </div>
          </div>
        ))}
      </nav>
    </aside>
  );
}

export function Topbar() {
  const { toggle } = useThemeToggle();
  const { t } = useI18n();

  return (
    <header className="flex h-14 shrink-0 items-center justify-between border-b border-border bg-card/80 px-6 backdrop-blur">
      <div className="flex items-center gap-3">
        <span className="text-sm text-muted-foreground">{t("shell.businessLine")}</span>
        <GroupSwitcher />
        <Badge variant={USE_MOCK ? "warning" : "success"}>
          {USE_MOCK ? "Mock" : "API"}
        </Badge>
      </div>
      <div className="flex items-center gap-2">
        <LanguageSwitcher />
        <button
          type="button"
          onClick={toggle}
          className="rounded-lg p-2 text-muted-foreground hover:bg-muted hover:text-foreground"
          aria-label={t("shell.toggleTheme")}
        >
          <Sun className="h-4 w-4 dark:hidden" />
          <Moon className="hidden h-4 w-4 dark:block" />
        </button>
      </div>
    </header>
  );
}

export function AppShell({ children }: { children: React.ReactNode }) {
  return (
    <div className="flex h-screen overflow-hidden">
      <Sidebar />
      <div className="flex min-w-0 flex-1 flex-col">
        <Topbar />
        <main className="min-h-0 flex-1 overflow-auto p-6">{children}</main>
      </div>
    </div>
  );
}
