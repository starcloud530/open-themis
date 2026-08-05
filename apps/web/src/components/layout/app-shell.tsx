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
  Bot,
  Activity,
  FlaskConical,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { useThemeToggle } from "@/lib/theme";
import { Badge } from "@/components/ui/badge";
import { GroupSwitcher } from "@/components/shared/group-switcher";
import { USE_MOCK } from "@/lib/api";

type NavItem = { href: string; label: string; icon: typeof BookOpen };

const NAV_GROUPS: { label: string; items: NavItem[] }[] = [
  {
    label: "知识",
    items: [
      { href: "/kb", label: "知识库", icon: BookOpen },
    ],
  },
  {
    label: "开发",
    items: [
      { href: "/playground", label: "Playground", icon: FlaskConical },
      { href: "/evals", label: "评测看板", icon: BarChart3 },
    ],
  },
  {
    label: "运营",
    items: [
      { href: "/observability", label: "可观测性", icon: Activity },
      { href: "/sessions", label: "会话", icon: MessageSquare },
      { href: "/settings", label: "设置", icon: Settings },
    ],
  },
];

export function Sidebar() {
  const pathname = usePathname();

  return (
    <aside className="flex w-56 shrink-0 flex-col border-r border-border bg-card">
      <div className="flex h-14 items-center gap-2 border-b border-border px-4">
        <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-primary text-primary-foreground">
          <Bot className="h-4 w-4" />
        </div>
        <div>
          <div className="text-sm font-semibold">Themis</div>
          <div className="text-xs text-muted-foreground">Playground / Ops 预览</div>
        </div>
      </div>
      <nav className="flex flex-1 flex-col gap-4 p-3">
        {NAV_GROUPS.map((group) => (
          <div key={group.label}>
            <p className="mb-1 px-3 text-[11px] font-medium uppercase tracking-wider text-text-tertiary">
              {group.label}
            </p>
            <div className="flex flex-col gap-0.5">
              {group.items.map(({ href, label, icon: Icon }) => {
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
                    {label}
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

  return (
    <header className="flex h-14 shrink-0 items-center justify-between border-b border-border bg-card/80 px-6 backdrop-blur">
      <div className="flex items-center gap-3">
        <span className="text-sm text-muted-foreground">业务线</span>
        <GroupSwitcher />
        <Badge variant={USE_MOCK ? "warning" : "success"}>
          {USE_MOCK ? "Mock" : "API"}
        </Badge>
      </div>
      <button
        type="button"
        onClick={toggle}
        className="rounded-lg p-2 text-muted-foreground hover:bg-muted hover:text-foreground"
        aria-label="切换主题"
      >
        <Sun className="h-4 w-4 dark:hidden" />
        <Moon className="hidden h-4 w-4 dark:block" />
      </button>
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
