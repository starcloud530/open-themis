"use client";

import { useEffect, useState } from "react";
import { Cable, Shield } from "lucide-react";
import { getApiBase, USE_MOCK, healthCheck } from "@/lib/api";
import { useGroup } from "@/lib/group-context";
import { cn } from "@/lib/utils";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { PageHeader } from "@/components/ui/page-header";
import { TabNav, type TabItem } from "@/components/ui/tabs";
import { ApiErrorBanner } from "@/components/shared/api-error-banner";
import { GroupPolicyTab } from "./group-policy-tab";

const TAB_IDS = ["connection", "policy"] as const;
type TabId = (typeof TAB_IDS)[number];

function isTabId(value: string): value is TabId {
  return (TAB_IDS as readonly string[]).includes(value);
}

export function SettingsPageClient() {
  const { groupId, groupLabel } = useGroup();
  const [tab, setTab] = useState<TabId>("connection");
  const [health, setHealth] = useState<{ ok: boolean } | null>(null);
  const [apiBase, setApiBase] = useState("…");
  const [error, setError] = useState<string | null>(null);
  const [policyReloadKey, setPolicyReloadKey] = useState(0);

  useEffect(() => {
    const hash = window.location.hash.slice(1);
    if (isTabId(hash)) setTab(hash);
  }, []);

  useEffect(() => {
    setApiBase(getApiBase());
    void healthCheck().then(setHealth).catch(() => setHealth({ ok: false }));
  }, []);

  const switchTab = (next: TabId) => {
    setTab(next);
    window.history.replaceState(null, "", `#${next}`);
  };

  const tabs: TabItem<TabId>[] = [
    { id: "connection", label: "连接", icon: <Cable className="h-4 w-4" /> },
    { id: "policy", label: "组策略", icon: <Shield className="h-4 w-4" /> },
  ];

  return (
    <div className="animate-fade-in space-y-6">
      <PageHeader
        title="设置"
        description={`${groupLabel}（${groupId}）— Playground / Ops 控制台预览：连接与组策略`}
      />

      {error && (
        <ApiErrorBanner
          message={error}
          onRetry={() => {
            setError(null);
            if (tab === "connection") {
              void healthCheck().then(setHealth).catch(() => setHealth({ ok: false }));
            } else {
              setPolicyReloadKey((k) => k + 1);
            }
          }}
        />
      )}

      <TabNav tabs={tabs} active={tab} onChange={switchTab} />

      <div className={cn(tab === "connection" ? "animate-fade-in space-y-6" : "hidden")}>
        <Card>
          <CardHeader>
            <CardTitle>API 连接</CardTitle>
            <CardDescription>
              局域网访问时自动使用当前主机 :8080；本机开发可用 NEXT_PUBLIC_THEMIS_API
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-3 text-sm">
            <div className="flex justify-between gap-4">
              <span className="text-muted-foreground">实际后端地址</span>
              <code className="rounded bg-muted px-2 py-0.5">{apiBase}</code>
            </div>
            <div className="flex justify-between">
              <span className="text-muted-foreground">数据模式</span>
              <Badge variant={USE_MOCK ? "warning" : "success"}>
                {USE_MOCK ? "Mock（默认）" : "真实 API"}
              </Badge>
            </div>
            <div className="flex justify-between">
              <span className="text-muted-foreground">健康检查</span>
              <Badge variant={health?.ok ? "success" : "destructive"}>
                {health === null ? "检测中…" : health.ok ? "正常" : "不可用"}
              </Badge>
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>切换真实 API</CardTitle>
          </CardHeader>
          <CardContent className="space-y-2 text-sm text-muted-foreground">
            <p>
              在 <code>.env.local</code> 中设置：
            </p>
            <pre className="rounded-lg bg-muted p-3 text-xs">
              {`NEXT_PUBLIC_USE_MOCK=0
NEXT_PUBLIC_THEMIS_API=http://localhost:8080`}
            </pre>
          </CardContent>
        </Card>
      </div>

      <div className={cn(tab === "policy" ? "animate-fade-in" : "hidden")}>
        <GroupPolicyTab key={`${groupId}-${policyReloadKey}`} groupId={groupId} onError={setError} />
      </div>
    </div>
  );
}
