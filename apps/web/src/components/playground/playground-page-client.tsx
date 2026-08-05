"use client";

import { useGroup } from "@/lib/group-context";
import { useI18n } from "@/lib/i18n-provider";
import { PlaygroundTab } from "@/components/kb/playground-tab";
import { PageHeader } from "@/components/ui/page-header";
import { useRouter } from "next/navigation";
import type { DatasetPrefill } from "@/components/kb/dataset-tab";

export function PlaygroundPageClient() {
  const { groupId, groupLabel } = useGroup();
  const { t } = useI18n();
  const router = useRouter();

  const handleAddToDataset = (prefill: DatasetPrefill) => {
    sessionStorage.setItem(`themis-dataset-prefill-${groupId}`, JSON.stringify(prefill));
    router.push("/kb#dataset");
  };

  return (
    <div className="animate-fade-in space-y-6">
      <PageHeader
        title={t("playgroundPage.title")}
        description={t("playgroundPage.description", { groupLabel, groupId })}
      />
      <PlaygroundTab groupId={groupId} onAddToDataset={handleAddToDataset} />
    </div>
  );
}
