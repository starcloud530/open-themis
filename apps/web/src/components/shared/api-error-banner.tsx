"use client";

import { AlertCircle } from "lucide-react";
import { getApiBase } from "@/lib/api";
import { Button } from "@/components/ui/button";

export function ApiErrorBanner({
  message,
  onRetry,
}: {
  message: string;
  onRetry?: () => void;
}) {
  return (
    <div className="flex gap-3 rounded-lg border border-red-500/50 bg-red-500/5 p-4 text-sm">
      <AlertCircle className="h-5 w-5 shrink-0 text-red-500" />
      <div className="flex-1">
        <p className="font-medium text-red-600 dark:text-red-400">{message}</p>
        <p className="mt-1 text-xs text-muted-foreground">
          后端地址：{getApiBase()} — 请确认 themis server 已启动，或前往设置页检查连接。
        </p>
        {onRetry && (
          <Button variant="outline" size="sm" className="mt-3" onClick={onRetry}>
            重试
          </Button>
        )}
      </div>
    </div>
  );
}
