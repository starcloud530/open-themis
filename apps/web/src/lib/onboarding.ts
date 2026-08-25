export const ONBOARDING_DISMISS_KEY = "themis.onboarding.dismissed";
export const ONBOARDING_STEPS_KEY = "themis.onboarding.steps";

export type OnboardingStepId = "knowledge" | "workflow" | "tryChat";

export type OnboardingStepsState = Record<OnboardingStepId, boolean>;

export const DEFAULT_ONBOARDING_STEPS: OnboardingStepsState = {
  knowledge: false,
  workflow: false,
  tryChat: false,
};

export function readOnboardingDismissed(): boolean {
  if (typeof window === "undefined") return false;
  return localStorage.getItem(ONBOARDING_DISMISS_KEY) === "1";
}

export function writeOnboardingDismissed(dismissed: boolean): void {
  if (dismissed) localStorage.setItem(ONBOARDING_DISMISS_KEY, "1");
  else localStorage.removeItem(ONBOARDING_DISMISS_KEY);
}

export function readOnboardingSteps(): OnboardingStepsState {
  if (typeof window === "undefined") return { ...DEFAULT_ONBOARDING_STEPS };
  try {
    const raw = localStorage.getItem(ONBOARDING_STEPS_KEY);
    if (!raw) return { ...DEFAULT_ONBOARDING_STEPS };
    const parsed = JSON.parse(raw) as Partial<OnboardingStepsState>;
    return {
      knowledge: Boolean(parsed.knowledge),
      workflow: Boolean(parsed.workflow),
      tryChat: Boolean(parsed.tryChat),
    };
  } catch {
    return { ...DEFAULT_ONBOARDING_STEPS };
  }
}

export function writeOnboardingSteps(steps: OnboardingStepsState): void {
  localStorage.setItem(ONBOARDING_STEPS_KEY, JSON.stringify(steps));
}

export function markOnboardingStep(id: OnboardingStepId): OnboardingStepsState {
  const next = { ...readOnboardingSteps(), [id]: true };
  writeOnboardingSteps(next);
  return next;
}

export function allOnboardingDone(steps: OnboardingStepsState): boolean {
  return steps.knowledge && steps.workflow && steps.tryChat;
}
