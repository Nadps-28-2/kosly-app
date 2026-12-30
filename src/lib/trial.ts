export function normalizeTrialDays(value: unknown): number {
  const days = Number(value);
  return Number.isInteger(days) && days >= 1 && days <= 365 ? days : 7;
}

export function getEffectiveTrialEnd(
  createdAt: Date | string | null | undefined,
  trialDays: unknown
): Date {
  const base = createdAt ? new Date(createdAt) : new Date();
  const start = Number.isNaN(base.getTime()) ? new Date() : base;
  const end = new Date(start);
  end.setUTCDate(end.getUTCDate() + normalizeTrialDays(trialDays));
  return end;
}

export function getEffectiveTrialState(
  account: {
    createdAt?: Date | string | null;
    trialEndsAt?: Date | string | null;
    planStatus?: string | null;
    planName?: string | null;
  },
  configuredTrialDays: unknown
) {
  const trialDays = normalizeTrialDays(configuredTrialDays);
  const effectiveTrialEnd =
    account.planStatus === "trial"
      ? getEffectiveTrialEnd(account.createdAt, trialDays)
      : account.trialEndsAt
        ? new Date(account.trialEndsAt)
        : getEffectiveTrialEnd(account.createdAt, trialDays);
  const expired =
    account.planStatus === "trial" &&
    effectiveTrialEnd.getTime() <= Date.now();

  return {
    trialDays,
    trialEndsAt: effectiveTrialEnd,
    planStatus: expired ? "read_only" : account.planStatus,
    planName:
      account.planStatus === "trial"
        ? expired
          ? "Read-Only"
          : `Trial ${trialDays} Hari`
        : account.planName,
  };
}
