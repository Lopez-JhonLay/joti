import { setupConvexAuth } from '@convex-dev/auth/server';
import { setupGoogle } from '@convex-dev/auth/methods/google/server';
import { components, internal } from './_generated/api';
import { env } from './_generated/server';
import { SESSION_POLICY } from '../lib/session-policy';

const auth = setupConvexAuth({
  component: components.auth,
  ...SESSION_POLICY,
});
export const { signOut, refreshSession, isAuthenticated } = auth;

// Auth v2 accepts HTTP(S) origins. Our fixed HTTPS bridge hands only the
// one-time code back to Android; the secret flow state stays on the phone.
export const { startSignInWithGoogle, completeSignInWithGoogle } = setupGoogle(
  auth,
  {
    component: components.authGoogle,
    allowedRedirectOrigins: [env.CONVEX_SITE_URL],
  },
).attachUserCallbacks({
  createUser: internal.users.createGoogleUser,
  onSignIn: internal.users.syncGoogleProfile,
});
