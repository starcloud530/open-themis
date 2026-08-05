"use client";

import { PlaygroundTab } from "@/components/kb/playground-tab";
import { PageHeader } from "@/components/ui/page-header";
import { useGroup } from "@/lib/group-context";
import { useRouter } from "next/navigation";
import type { DatasetPrefill } from "@/components/kb/dataset-tab";

export function PlaygroundPageClient() {
  const { groupId, groupLabel } = useGroup();
  const router = useRouter();

  const handleAddToDataset = (prefill: DatasetPrefill) => {
    sessionStorage.setItem(`themis-dataset-prefill-${groupId}`, JSON.stringify(prefill));
    router.push("/kb#dataset");
  };

  return (
    <div className="animate-fade-in space-y-6">
      <PageHeader
        title="测试 Playground"
        description={`${groupLabel}（${groupId}）在线测试回复管线，结果可加入测试集`}
      />
      <PlaygroundTab groupId={groupId} onAddToDataset={handleAddToDataset} />
    </div>
  );
}
