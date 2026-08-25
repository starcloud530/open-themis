"use client";

import { useCallback, useEffect, useState } from "react";
import { FileText, MessageSquareText } from "lucide-react";
import type { QaTemplate } from "@themis/contracts";
import { useGroup } from "@/lib/group-context";
import { useI18n } from "@/lib/i18n-provider";
import { formatApiError, listKbDocs, listQaTemplates } from "@/lib/api";
import { markOnboardingStep } from "@/lib/onboarding";
import type { KbDocView } from "@/lib/types";
import { cn } from "@/lib/utils";
import { TabNav, type TabItem } from "@/components/ui/tabs";
import { PageHeader } from "@/components/ui/page-header";
import { TableSkeleton } from "@/components/ui/skeleton";
import { ApiErrorBanner } from "@/components/shared/api-error-banner";
import { OpsChecklist, notifyOnboardingChanged } from "@/components/shared/ops-checklist";
import { DocsTab } from "./docs-tab";
import { QaTab } from "./qa-tab";

const TAB_IDS = ["docs", "qa"] as const;
type TabId = (typeof TAB_IDS)[number];

function isTabId(value: string): value is TabId {
  return (TAB_IDS as readonly string[]).includes(value);
}

export function KbPageClient() {
  const { groupId, groupLabel } = useGroup();
  const { t } = useI18n();
  const [tab, setTab] = useState<TabId>("docs");
  const [docs, setDocs] = useState<KbDocView[]>([]);
  const [templates, setTemplates] = useState<QaTemplate[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const hash = window.location.hash.slice(1);
    if (hash === "playground") {
      window.location.replace("/playground");
      return;
    }
    if (hash === "dataset") {
      window.location.replace("/evals#dataset");
      return;
    }
    if (isTabId(hash)) setTab(hash);
  }, []);

  const switchTab = (next: TabId) => {
    setTab(next);
    window.history.replaceState(null, "", `#${next}`);
  };

  const load = useCallback(async () => {
    setError(null);
    try {
      const [d, q] = await Promise.all([listKbDocs(groupId), listQaTemplates(groupId)]);
      setDocs(d);
      setTemplates(q);
      if (d.length > 0 || q.length > 0) {
        markOnboardingStep("knowledge");
        notifyOnboardingChanged();
      }
    } catch (err) {
      setError(formatApiError(err));
    } finally {
      setLoading(false);
    }
  }, [groupId]);

  useEffect(() => {
    setLoading(true);
    void load();
  }, [groupId, load]);

  const tabs: TabItem<TabId>[] = [
    { id: "docs", label: t("kb.tab.docs"), icon: <FileText className="h-4 w-4" />, count: docs.length },
    {
      id: "qa",
      label: t("kb.tab.qa"),
      icon: <MessageSquareText className="h-4 w-4" />,
      count: templates.length,
    },
  ];

  return (
    <div className="animate-fade-in space-y-6">
      <PageHeader
        title={t("kb.title")}
        description={t("kb.description", { groupLabel, groupId })}
      />

      <OpsChecklist />

      {error && <ApiErrorBanner message={error} onRetry={() => void load()} />}

      <TabNav tabs={tabs} active={tab} onChange={switchTab} />

      {loading ? (
        <TableSkeleton rows={4} cols={4} />
      ) : (
        <>
          <div className={cn(tab === "docs" ? "animate-fade-in" : "hidden")}>
            <DocsTab groupId={groupId} docs={docs} onReload={load} onError={setError} />
          </div>
          <div className={cn(tab === "qa" ? "animate-fade-in" : "hidden")}>
            <QaTab groupId={groupId} templates={templates} onReload={load} onError={setError} />
          </div>
        </>
      )}
    </div>
  );
}
