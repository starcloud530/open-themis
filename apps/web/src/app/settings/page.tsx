"use client";

import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { getApiBase, USE_MOCK, healthCheck } from "@/lib/api";
import { useEffect, useState } from "react";
import { Badge } from "@/components/ui/badge";

export default function SettingsPage() {
  const [health, setHealth] = useState<{ ok: boolean } | null>(null);
  const [apiBase, setApiBase] = useState("…");

  useEffect(() => {
    setApiBase(getApiBase());
    void healthCheck().then(setHealth).catch(() => setHealth({ ok: false }));
  }, []);

  return (
    <div className="animate-fade-in space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight">设置</h1>
        <p className="text-sm text-muted-foreground">管理台连接与运行模式</p>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>API 连接</CardTitle>
          <CardDescription>局域网访问时自动使用当前主机 :8080；本机开发可用 NEXT_PUBLIC_THEMIS_API</CardDescription>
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
          <p>在 <code>.env.local</code> 中设置：</p>
          <pre className="rounded-lg bg-muted p-3 text-xs">
{`NEXT_PUBLIC_USE_MOCK=0
NEXT_PUBLIC_THEMIS_API=http://localhost:8080`}
          </pre>
        </CardContent>
      </Card>
    </div>
  );
}
