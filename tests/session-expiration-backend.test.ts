import { defineTestApp } from 'convex-test';
import schema from '../node_modules/@convex-dev/auth/dist/component/schema';
import * as core from '../node_modules/@convex-dev/auth/dist/component/public';
import * as sessions from '../node_modules/@convex-dev/auth/dist/component/sessions';
import { SESSION_POLICY } from '../lib/session-policy';
import { sha256Hex } from '../node_modules/@convex-dev/auth/dist/lib/crypto';

// Exercise the installed server implementation, not a mocked expiry decision.
const app = defineTestApp({ schema }).defineModules({ public: core, sessions });
test.each(['inactivity', 'absolute'] as const)(
  'server revokes a session at its %s boundary',
  async (kind) => {
    const t = app.createTest();
    const now = Date.now();
    const duration =
      (kind === 'inactivity'
        ? SESSION_POLICY.refreshInactivityTimeoutSeconds
        : SESSION_POLICY.sessionMaxLifetimeSeconds) * 1000;
    const clock = jest.spyOn(Date, 'now').mockReturnValue(now - duration);
    try {
      const sessionId = await t.run((ctx) =>
        ctx.db.insert('sessions', { userId: 'owner', component: 'authGoogle' }),
      );
      const hash = await sha256Hex('test-refresh-token');
      if (kind === 'absolute') clock.mockReturnValue(now);
      const tokenId = await t.run((ctx) =>
        ctx.db.insert('refreshTokens', { sessionId, hash, state: 'issued' }),
      );
      const createdAt = await t.run(async (ctx) =>
        kind === 'inactivity'
          ? (await ctx.db.get('refreshTokens', tokenId))!._creationTime
          : (await ctx.db.get('sessions', sessionId))!._creationTime,
      );
      clock.mockReturnValue(Math.ceil(createdAt + duration));
      expect(
        await t.mutation(app.api.public.refresh, {
          refreshToken: 'test-refresh-token',
          ...SESSION_POLICY,
        }),
      ).toEqual({ kind: 'noSession' });
      expect(
        await t.query(app.api.public.getSession, { sessionId }),
      ).toBeNull();
    } finally {
      clock.mockRestore();
    }
  },
);
