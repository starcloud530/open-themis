"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { ArrowLeft, ExternalLink } from "lucide-react";
import { getSession } from "@/lib/api";
import { useI18n } from "@/lib/i18n-provider";
import type { SessionDetail } from "@/lib/types";
import { formatTs, cn } from "@/lib/utils";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { ConvStateBadge, InputTypeBadge } from "@/components/shared/badges";
import { Button } from "@/components/ui/button";

export function SessionDetailClient({ conversationId }: { conversationId: string }) {
  const { t } = useI18n();
  const [session, setSession] = useState<SessionDetail | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    void getSession(conversationId).then((s) => {
      setSession(s);
      setLoading(false);
    });
  }, [conversationId]);

  if (loading) return <p className="text-sm text-muted-foreground">{t("sessionDetail.loading")}</p>;
  if (!session) return <p className="text-sm text-red-500">{t("sessionDetail.notFound")}</p>;

  return (
    <div className="animate-fade-in space-y-6">
      <div className="flex items-center gap-3">
        <Link href="/sessions">
          <Button variant="ghost" size="sm">
            <ArrowLeft className="h-4 w-4" /> {t("common.back")}
          </Button>
        </Link>
        <div>
          <h1 className="font-mono text-xl font-bold">{session.conversation_id}</h1>
          <div className="mt-1 flex items-center gap-2">
            <ConvStateBadge state={session.state} />
            <span className="text-xs text-muted-foreground">{session.group_id}</span>
          </div>
        </div>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>{t("sessionDetail.timeline")}</CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          {session.messages.map((msg) => (
            <div
              key={msg.id}
              className={cn(
                "flex",
                msg.role === "user" ? "justify-end" : "justify-start",
              )}
            >
              <div
                className={cn(
                  "max-w-[75%] rounded-2xl px-4 py-3 text-sm",
                  msg.role === "user"
                    ? "bg-primary text-primary-foreground"
                    : msg.role === "system"
                      ? "bg-muted text-muted-foreground text-xs italic"
                      : "border border-border bg-card",
                )}
              >
                <div className="mb-1 flex flex-wrap items-center gap-2">
                  <span className="text-xs opacity-70">{formatTs(msg.ts)}</span>
                  {msg.input_type !== undefined && <InputTypeBadge type={msg.input_type} />}
                  {msg.matched_type && (
                    <span className="font-mono text-xs opacity-70">{msg.matched_type}</span>
                  )}
                </div>
                <p>{msg.content || (msg.input_type === 1 ? t("sessionDetail.transferred") : "—")}</p>
                {msg.trace_id && (
                  <Link
                    href={`/traces/${msg.trace_id}`}
                    className="mt-2 inline-flex items-center gap-1 text-xs text-primary hover:underline"
                  >
                    Trace {msg.trace_id}
                    <ExternalLink className="h-3 w-3" />
                  </Link>
                )}
              </div>
            </div>
          ))}
        </CardContent>
      </Card>
    </div>
  );
}
