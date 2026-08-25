"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { Check, X } from "lucide-react";
import { useConsoleMode } from "@/lib/console-mode";
import {
  allOnboardingDone,
  readOnboardingDismissed,
  readOnboardingSteps,
  writeOnboardingDismissed,
  type OnboardingStepId,
  type OnboardingStepsState,
} from "@/lib/onboarding";
import { useI18n } from "@/lib/i18n-provider";
import { cn } from "@/lib/utils";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";

const STEPS: { id: OnboardingStepId; href: string; titleKey: "onboarding.step.knowledge" | "onboarding.step.workflow" | "onboarding.step.tryChat"; descKey: "onboarding.step.knowledge.desc" | "onboarding.step.workflow.desc" | "onboarding.step.tryChat.desc" }[] = [
  {
    id: "knowledge",
    href: "/kb",
    titleKey: "onboarding.step.knowledge",
    descKey: "onboarding.step.knowledge.desc",
  },
  {
    id: "workflow",
    href: "/workflow",
    titleKey: "onboarding.step.workflow",
    descKey: "onboarding.step.workflow.desc",
  },
  {
    id: "tryChat",
    href: "/playground",
    titleKey: "onboarding.step.tryChat",
    descKey: "onboarding.step.tryChat.desc",
  },
];

export function OpsChecklist() {
  const { mode } = useConsoleMode();
  const { t } = useI18n();
  const [dismissed, setDismissed] = useState(true);
  const [steps, setSteps] = useState<OnboardingStepsState | null>(null);

  useEffect(() => {
    setDismissed(readOnboardingDismissed());
    setSteps(readOnboardingSteps());
    const onStorage = () => setSteps(readOnboardingSteps());
    window.addEventListener("storage", onStorage);
    window.addEventListener("themis-onboarding", onStorage);
    return () => {
      window.removeEventListener("storage", onStorage);
      window.removeEventListener("themis-onboarding", onStorage);
    };
  }, []);

  if (mode !== "ops" || dismissed || !steps || allOnboardingDone(steps)) return null;

  return (
    <Card className="border-primary/20 bg-accent/30">
      <CardHeader className="flex flex-row items-start justify-between gap-3 space-y-0 pb-2">
        <div>
          <CardTitle className="text-base">{t("onboarding.title")}</CardTitle>
          <p className="mt-1 text-sm text-muted-foreground">{t("onboarding.description")}</p>
        </div>
        <Button
          type="button"
          variant="ghost"
          size="sm"
          onClick={() => {
            writeOnboardingDismissed(true);
            setDismissed(true);
          }}
          aria-label={t("onboarding.dismiss")}
        >
          <X className="h-4 w-4" />
        </Button>
      </CardHeader>
      <CardContent className="grid gap-2 sm:grid-cols-3">
        {STEPS.map((step, i) => {
          const done = steps[step.id];
          return (
            <Link
              key={step.id}
              href={step.href}
              className={cn(
                "rounded-lg border px-3 py-2.5 transition-colors hover:bg-card",
                done ? "border-primary/30 bg-card/60" : "border-border bg-card",
              )}
            >
              <div className="flex items-center gap-2 text-sm font-medium">
                <span
                  className={cn(
                    "flex h-5 w-5 items-center justify-center rounded-full text-[11px]",
                    done ? "bg-primary text-primary-foreground" : "bg-muted text-muted-foreground",
                  )}
                >
                  {done ? <Check className="h-3 w-3" /> : i + 1}
                </span>
                {t(step.titleKey)}
              </div>
              <p className="mt-1 text-xs text-muted-foreground">{t(step.descKey)}</p>
            </Link>
          );
        })}
      </CardContent>
    </Card>
  );
}

export function notifyOnboardingChanged(): void {
  if (typeof window !== "undefined") {
    window.dispatchEvent(new Event("themis-onboarding"));
  }
}
