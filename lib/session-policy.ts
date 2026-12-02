// Inactivity means time without a successful server token refresh, not time
// since the last tap. A connected client refreshes while it remains online.
export const SESSION_POLICY = {
  accessTokenTtlSeconds: 60,
  refreshInactivityTimeoutSeconds: 7 * 24 * 60 * 60,
  sessionMaxLifetimeSeconds: 30 * 24 * 60 * 60,
} as const;
