"use client";

import { useState } from "react";
import { useGroup } from "@/lib/group-context";
import { useI18n } from "@/lib/i18n-provider";
import { PageHeader } from "@/components/ui/page-header";
import { ApiErrorBanner } from "@/components/shared/api-error-banner";
import { GroupPolicyTab } from "@/components/settings/group-policy-tab";

export function WorkflowPageClient() {
  const { groupId, groupLabel } = useGroup();
  const { t } = useI18n();
  const [error, setError] = useState<string | null>(null);
  const [reloadKey, setReloadKey] = useState(0);

  return (
    <div className="animate-fade-in space-y-6">
      <PageHeader
        title={t("workflow.title")}
        description={t("workflow.description", { groupLabel, groupId })}
      />

      {error && (
        <ApiErrorBanner
          message={error}
          onRetry={() => {
            setError(null);
            setReloadKey((k) => k + 1);
          }}
        />
      )}

      <GroupPolicyTab key={`${groupId}-${reloadKey}`} groupId={groupId} onError={setError} />
    </div>
  );
}
