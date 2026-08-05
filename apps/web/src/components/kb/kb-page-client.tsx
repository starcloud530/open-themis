"use client";

import { useCallback, useEffect, useState } from "react";
import { Boxes, FileText, FlaskConical, MessageSquareText, Play } from "lucide-react";
import type { EvalCase, QaTemplate } from "@themis/contracts";
import { useGroup } from "@/lib/group-context";
import { formatApiError, listKbDocs, listQaTemplates, listEvalCases } from "@/lib/api";
import { loadEvalCases, saveEvalCases } from "@/lib/eval-store";
import type { KbDocView } from "@/lib/types";
import { cn } from "@/lib/utils";
import { TabNav, type TabItem } from "@/components/ui/tabs";
import { PageHeader } from "@/components/ui/page-header";
import { TableSkeleton } from "@/components/ui/skeleton";
import { StatCard } from "@/components/shared/stat-card";
import { ApiErrorBanner } from "@/components/shared/api-error-banner";
import { DocsTab } from "./docs-tab";
import { QaTab } from "./qa-tab";
import { PlaygroundTab } from "./playground-tab";
import { DatasetTab, type DatasetPrefill } from "./dataset-tab";

const TAB_IDS = ["docs", "qa", "playground", "dataset"] as const;
type TabId = (typeof TAB_IDS)[number];

function isTabId(value: string): value is TabId {
  return (TAB_IDS as readonly string[]).includes(value);
}

export function KbPageClient() {
  const { groupId, groupLabel } = useGroup();
  const [tab, setTab] = useState<TabId>("docs");
  const [docs, setDocs] = useState<KbDocView[]>([]);
  const [templates, setTemplates] = useState<QaTemplate[]>([]);
  const [cases, setCases] = useState<EvalCase[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [datasetPrefill, setDatasetPrefill] = useState<DatasetPrefill | null>(null);

  useEffect(() => {
    const hash = window.location.hash.slice(1);
    if (isTabId(hash)) setTab(hash);
    const raw = sessionStorage.getItem(`themis-dataset-prefill-${groupId}`);
    if (raw) {
      try {
        setDatasetPrefill(JSON.parse(raw) as DatasetPrefill);
        setTab("dataset");
        window.history.replaceState(null, "", "#dataset");
      } catch {
        /* ignore */
      }
      sessionStorage.removeItem(`themis-dataset-prefill-${groupId}`);
    }
  }, [groupId]);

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
    } catch (err) {
      setError(formatApiError(err));
    } finally {
      setLoading(false);
    }
  }, [groupId]);

  useEffect(() => {
    setLoading(true);
    void load();
    void listEvalCases(groupId)
      .then((serverCases) => {
        if (serverCases.length > 0) {
          setCases(serverCases);
          saveEvalCases(groupId, serverCases);
        } else {
          setCases(loadEvalCases(groupId));
        }
      })
      .catch(() => setCases(loadEvalCases(groupId)));
  }, [groupId, load]);

  const handleCasesChange = (next: EvalCase[]) => {
    setCases(next);
    saveEvalCases(groupId, next);
  };

  const handleAddToDataset = (prefill: DatasetPrefill) => {
    setDatasetPrefill(prefill);
    switchTab("dataset");
  };

  const tabs: TabItem<TabId>[] = [
    { id: "docs", label: "文档", icon: <FileText className="h-4 w-4" />, count: docs.length },
    {
      id: "qa",
      label: "话术库",
      icon: <MessageSquareText className="h-4 w-4" />,
      count: templates.length,
    },
    { id: "playground", label: "测试 Playground", icon: <Play className="h-4 w-4" /> },
    {
      id: "dataset",
      label: "测试集",
      icon: <FlaskConical className="h-4 w-4" />,
      count: cases.length,
    },
  ];

  return (
    <div className="animate-fade-in space-y-6">
      <PageHeader
        title="知识库工作台"
        description={`${groupLabel}（${groupId}）的文档、话术、在线测试与评测集，数据按业务线隔离`}
      />

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <StatCard icon={<FileText className="h-4 w-4" />} label="知识库文档" value={docs.length} />
        <StatCard
          icon={<MessageSquareText className="h-4 w-4" />}
          label="QA 话术族"
          value={templates.length}
        />
        <StatCard
          icon={<FlaskConical className="h-4 w-4" />}
          label="测试集用例"
          value={cases.length}
        />
        <StatCard
          icon={<Boxes className="h-4 w-4" />}
          label="当前业务线"
          value={<span className="font-mono text-base">{groupId}</span>}
          sub={groupLabel}
        />
      </div>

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
          <div className={cn(tab === "playground" ? "animate-fade-in" : "hidden")}>
            <PlaygroundTab groupId={groupId} onAddToDataset={handleAddToDataset} />
          </div>
          <div className={cn(tab === "dataset" ? "animate-fade-in" : "hidden")}>
            <DatasetTab
              groupId={groupId}
              cases={cases}
              onCasesChange={handleCasesChange}
              prefill={datasetPrefill}
              onPrefillConsumed={() => setDatasetPrefill(null)}
            />
          </div>
        </>
      )}
    </div>
  );
}
