/** Règles pures de limitation des tentatives de connexion. */
export const THROTTLE = {
  windowMs: 15 * 60_000,
  lockMs: 15 * 60_000,
  maxPerAccount: 5,
  maxPerIp: 20
};

type State = { failures: number; windowStart: Date; lockedUntil: Date | null };

/** Décision pure : la tentative est-elle permise, et pendant combien de temps est-ce bloqué ? */
export function throttleDecision(state: State | null, now: Date) {
  if (state?.lockedUntil && state.lockedUntil > now) return { allowed: false, retryAfterMs: state.lockedUntil.getTime() - now.getTime() };
  return { allowed: true, retryAfterMs: 0 };
}

/** Nouvel état après un échec. */
export function afterFailure(state: State | null, now: Date, max: number): State {
  const fresh = !state || now.getTime() - state.windowStart.getTime() > THROTTLE.windowMs || (state.lockedUntil !== null && state.lockedUntil <= now);
  const failures = fresh ? 1 : state.failures + 1;
  const windowStart = fresh ? now : state.windowStart;
  return { failures, windowStart, lockedUntil: failures >= max ? new Date(now.getTime() + THROTTLE.lockMs) : null };
}

