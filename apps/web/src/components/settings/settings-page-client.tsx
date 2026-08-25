"use client";

import { useEffect, useState } from "react";
import { getApiBase, USE_MOCK, healthCheck } from "@/lib/api";
import { useGroup } from "@/lib/group-context";
import { useI18n } from "@/lib/i18n-provider";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { PageHeader } from "@/components/ui/page-header";
import { ApiErrorBanner } from "@/components/shared/api-error-banner";

export function SettingsPageClient() {
  const { groupId, groupLabel } = useGroup();
  const { t } = useI18n();
  const [health, setHealth] = useState<{ ok: boolean } | null>(null);
  const [apiBase, setApiBase] = useState("…");
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    // 旧书签 /settings#policy → 工作流编排
    if (window.location.hash.slice(1) === "policy") {
      window.location.replace("/workflow");
      return;
    }
    setApiBase(getApiBase());
    void healthCheck().then(setHealth).catch(() => setHealth({ ok: false }));
  }, []);

  return (
    <div className="animate-fade-in space-y-6">
      <PageHeader
        title={t("settings.title")}
        description={t("settings.description", { groupLabel, groupId })}
      />

      {error && (
        <ApiErrorBanner
          message={error}
          onRetry={() => {
            setError(null);
            void healthCheck().then(setHealth).catch(() => setHealth({ ok: false }));
          }}
        />
      )}

      <Card>
        <CardHeader>
          <CardTitle>{t("settings.connection.title")}</CardTitle>
          <CardDescription>{t("settings.connection.description")}</CardDescription>
        </CardHeader>
        <CardContent className="space-y-3 text-sm">
          <div className="flex justify-between gap-4">
            <span className="text-muted-foreground">{t("settings.connection.apiBase")}</span>
            <code className="rounded bg-muted px-2 py-0.5">{apiBase}</code>
          </div>
          <div className="flex justify-between">
            <span className="text-muted-foreground">{t("settings.connection.dataMode")}</span>
            <Badge variant={USE_MOCK ? "warning" : "success"}>
              {USE_MOCK ? t("settings.connection.mock") : t("settings.connection.realApi")}
            </Badge>
          </div>
          <div className="flex justify-between">
            <span className="text-muted-foreground">{t("settings.connection.health")}</span>
            <Badge variant={health?.ok ? "success" : "destructive"}>
              {health === null
                ? t("settings.connection.healthChecking")
                : health.ok
                  ? t("settings.connection.healthOk")
                  : t("settings.connection.healthFail")}
            </Badge>
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>{t("settings.switchApi.title")}</CardTitle>
        </CardHeader>
        <CardContent className="space-y-2 text-sm text-muted-foreground">
          <p>{t("settings.switchApi.hint")}</p>
          <pre className="rounded-lg bg-muted p-3 text-xs">
            {`NEXT_PUBLIC_USE_MOCK=0
NEXT_PUBLIC_THEMIS_API=http://localhost:8080`}
          </pre>
        </CardContent>
      </Card>
    </div>
  );
}
