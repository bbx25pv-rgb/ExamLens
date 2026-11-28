import React, { useState } from 'react';
import {
  createUserWithEmailAndPassword,
  sendEmailVerification,
  sendPasswordResetEmail,
  signInWithEmailAndPassword,
  signInWithPopup,
  updateProfile,
  type User,
} from 'firebase/auth';
import { AlertCircle, CheckCircle2, Loader2, Lock, Mail, RefreshCw, User as UserIcon, X } from 'lucide-react';
import { auth, googleProvider, isFirebaseConfigured } from '../lib/firebase';

type AuthMode = 'signin' | 'signup' | 'reset';

interface AuthModalProps {
  isOpen: boolean;
  initialMode?: AuthMode;
  unverifiedUser?: User | null;
  onClose: () => void;
  onSuccess: (user: User) => void;
  onVerificationReloaded?: (user: User) => void;
  onOpenFirebaseConnect?: () => void;
}

function mapFirebaseAuthError(error: unknown): string {
  const code =
    typeof error === 'object' && error !== null && 'code' in error
      ? String((error as { code: unknown }).code)
      : '';

  switch (code) {
    case 'auth/operation-not-allowed':
      return 'Email/Password sign-in is not enabled yet in Firebase Authentication. Enable the Email/Password provider in the Firebase Console or use Google Sign-In below.';
    case 'auth/email-already-in-use':
      return 'An account with this email already exists. Try signing in instead.';
    case 'auth/invalid-email':
      return 'Please enter a valid email address.';
    case 'auth/weak-password':
      return 'Password must be at least 6 characters long.';
    case 'auth/user-not-found':
    case 'auth/wrong-password':
    case 'auth/invalid-credential':
      return 'Incorrect email or password. Please check your credentials and try again.';
    case 'auth/too-many-requests':
      return 'Too many attempts. Please wait a moment and try again.';
    case 'auth/unauthorized-domain': {
      const host = typeof window !== 'undefined' ? window.location.hostname : 'this domain';
      return `Domain "${host}" is not authorized in Firebase Auth. Add "${host}" in Firebase Console → Authentication → Settings → Authorized domains.`;
    }
    case 'auth/invalid-api-key':
    case 'auth/api-key-not-valid':
      return 'The Firebase API key is invalid or blocked by referrer restrictions. Check your VITE_FIREBASE_API_KEY or Google Cloud Console restrictions.';
    case 'auth/popup-blocked':
      return 'Sign-in popup was blocked by your browser. Allow popups for this site or sign in with Email & Password above.';
    case 'auth/network-request-failed':
      return 'Network error while contacting Firebase Authentication. Check your internet connection or disable strict tracking blockers.';
    case 'auth/popup-closed-by-user':
      return '';
    default:
      return error instanceof Error ? error.message : 'Authentication failed. Please try again.';
  }
}

export const AuthModal: React.FC<AuthModalProps> = ({
  isOpen,
  initialMode = 'signin',
  unverifiedUser = null,
  onClose,
  onSuccess,
  onVerificationReloaded,
  onOpenFirebaseConnect,
}) => {
  const [mode, setMode] = useState<AuthMode>(initialMode);
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [infoMsg, setInfoMsg] = useState<string | null>(null);
  const [pendingVerificationUser, setPendingVerificationUser] = useState<User | null>(
    unverifiedUser,
  );

  if (!isOpen) return null;

  const activePendingUser = pendingVerificationUser ?? unverifiedUser;

  const handleEmailSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setInfoMsg(null);

    if (!isFirebaseConfigured || !auth) {
      setErrorMsg(
        'Firebase is not configured for this deployment yet. Connect Firebase first to sign in.',
      );
      return;
    }

    const trimmedEmail = email.trim();
    if (!trimmedEmail) {
      setErrorMsg('Please enter your email address.');
      return;
    }

    if (mode === 'reset') {
      setLoading(true);
      try {
        await sendPasswordResetEmail(auth, trimmedEmail);
        setInfoMsg(`Password reset email sent to ${trimmedEmail}. Check your inbox.`);
      } catch (err) {
        const msg = mapFirebaseAuthError(err);
        if (msg) setErrorMsg(msg);
      } finally {
        setLoading(false);
      }
      return;
    }

    if (password.length < 6) {
      setErrorMsg('Password must be at least 6 characters.');
      return;
    }

    if (mode === 'signup' && fullName.trim().length < 2) {
      setErrorMsg('Please enter your full name.');
      return;
    }

    setLoading(true);
    try {
      if (mode === 'signup') {
        const cred = await createUserWithEmailAndPassword(auth, trimmedEmail, password);
        await updateProfile(cred.user, { displayName: fullName.trim().slice(0, 120) });
        await sendEmailVerification(cred.user);
        setPendingVerificationUser(cred.user);
        setInfoMsg(
          `Account created! We sent a verification link to ${trimmedEmail}. Please verify your email to continue.`,
        );
      } else {
        const cred = await signInWithEmailAndPassword(auth, trimmedEmail, password);
        if (!cred.user.emailVerified) {
          setPendingVerificationUser(cred.user);
          setInfoMsg('Please verify your email address before continuing.');
        } else {
          onSuccess(cred.user);
        }
      }
    } catch (err) {
      const msg = mapFirebaseAuthError(err);
      if (msg) setErrorMsg(msg);
    } finally {
      setLoading(false);
    }
  };

  const handleGoogleSignIn = async () => {
    setErrorMsg(null);
    setInfoMsg(null);
    if (!isFirebaseConfigured || !auth || !googleProvider) {
      setErrorMsg(
        'Firebase is not configured for this deployment yet. Connect Firebase first to sign in.',
      );
      return;
    }
    setLoading(true);
    try {
      const cred = await signInWithPopup(auth, googleProvider);
      onSuccess(cred.user);
    } catch (err) {
      const msg = mapFirebaseAuthError(err);
      if (msg) setErrorMsg(msg);
    } finally {
      setLoading(false);
    }
  };

  const handleCheckVerification = async () => {
    const target = auth?.currentUser || activePendingUser;
    if (!target) return;
    setLoading(true);
    setErrorMsg(null);
    try {
      await target.reload();
      await target.getIdToken(true);
      const refreshed = auth?.currentUser ?? null;
      if (refreshed && refreshed.emailVerified) {
        setPendingVerificationUser(null);
        onVerificationReloaded?.(refreshed);
        onSuccess(refreshed);
      } else {
        setErrorMsg(
          'Email is not verified yet. Please click the verification link sent to your inbox, then tap Check Verification again.',
        );
      }
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Could not refresh verification status.');
    } finally {
      setLoading(false);
    }
  };

  const handleResendVerification = async () => {
    const target = auth?.currentUser || activePendingUser;
    if (!target) return;
    setLoading(true);
    setErrorMsg(null);
    try {
      await sendEmailVerification(target);
      setInfoMsg(`Verification link re-sent to ${target.email}.`);
    } catch (err) {
      const msg = mapFirebaseAuthError(err);
      if (msg) setErrorMsg(msg);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-black/70 backdrop-blur-sm flex items-end sm:items-center justify-center sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="auth-modal-title"
    >
      <div className="w-full sm:max-w-md bg-[var(--el-panel)] rounded-t-3xl sm:rounded-2xl border border-[var(--el-border-card)] p-6 pb-[max(1.5rem,env(safe-area-inset-bottom,0px))] shadow-2xl max-h-[92dvh] overflow-y-auto text-[var(--el-text)]">
        <div className="w-10 h-1.5 bg-[var(--el-border)] rounded-full mx-auto mb-4 sm:hidden" />

        <div className="flex items-center justify-between gap-4 mb-5">
          <div>
            <h2 id="auth-modal-title" className="font-display text-xl font-bold tracking-tight text-[var(--el-text)]">
              {activePendingUser
                ? 'Verify Your Email'
                : mode === 'signup'
                ? 'Create Your Account'
                : mode === 'reset'
                ? 'Reset Password'
                : 'Sign In to ExamLens'}
            </h2>
            <p className="text-xs text-[var(--el-text-sec)] mt-0.5">
              {activePendingUser
                ? 'One quick step to protect your exam results'
                : 'Save scores, review solutions, and track analytics'}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close authentication modal"
            className="min-h-[44px] min-w-[44px] inline-flex items-center justify-center rounded-xl text-[var(--el-text-sec)] hover:text-[var(--el-text)] hover:bg-[var(--el-subtle)] cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {!isFirebaseConfigured && (
          <div className="mb-4 p-3.5 rounded-xl bg-amber-50 border border-amber-200 dark:bg-amber-500/10 dark:border-amber-500/30 flex items-center justify-between gap-3 text-xs text-amber-900 dark:text-amber-200">
            <span>Firebase is not connected on this domain yet.</span>
            {onOpenFirebaseConnect && (
              <button
                type="button"
                onClick={onOpenFirebaseConnect}
                className="px-3 py-1.5 rounded-lg bg-gradient-to-r from-[#7D70F8] to-[#685AE8] text-white font-semibold shrink-0 transition-all cursor-pointer"
              >
                Connect
              </button>
            )}
          </div>
        )}

        {errorMsg && (
          <div className="mb-4 p-3 rounded-xl bg-rose-50 border border-rose-200 dark:bg-rose-500/10 dark:border-rose-500/30 flex items-start gap-2.5 text-xs text-rose-800 dark:text-rose-200 leading-relaxed">
            <AlertCircle className="w-4 h-4 text-rose-600 dark:text-rose-400 shrink-0 mt-0.5" />
            <span>{errorMsg}</span>
          </div>
        )}

        {infoMsg && (
          <div className="mb-4 p-3 rounded-xl bg-emerald-50 border border-emerald-200 dark:bg-emerald-500/10 dark:border-emerald-500/30 flex items-start gap-2.5 text-xs text-emerald-800 dark:text-emerald-200 leading-relaxed">
            <CheckCircle2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0 mt-0.5" />
            <span>{infoMsg}</span>
          </div>
        )}

        {activePendingUser ? (
          <div className="space-y-4">
            <div className="p-4 rounded-xl bg-[var(--el-subtle)] border border-[var(--el-border)] text-sm text-[var(--el-text-sec)] leading-relaxed">
              Signed in as{' '}
              <span className="font-semibold text-[var(--el-text)]">{activePendingUser.email}</span>. Click
              the verification link in your inbox, then tap the button below.
            </div>

            <button
              type="button"
              disabled={loading}
              onClick={() => void handleCheckVerification()}
              className="w-full min-h-[48px] inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-gradient-to-r from-[#7D70F8] to-[#685AE8] hover:from-[#8C80FF] hover:to-[#7668F5] disabled:opacity-60 text-white text-sm font-semibold transition-all cursor-pointer"
            >
              {loading ? <Loader2 className="w-4 h-4 animate-spin" /> : <RefreshCw className="w-4 h-4" />}
              <span>I&apos;ve Verified My Email</span>
            </button>

            <button
              type="button"
              disabled={loading}
              onClick={() => void handleResendVerification()}
              className="w-full min-h-[44px] inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl border border-[var(--el-border)] bg-[var(--el-subtle)] hover:bg-[var(--el-subtle-hover)] text-sm font-medium text-[var(--el-text)] cursor-pointer"
            >
              <Mail className="w-4 h-4" />
              <span>Resend Verification Link</span>
            </button>
          </div>
        ) : (
          <div className="space-y-5">
            {/* Segmented Mode Switcher */}
            {mode !== 'reset' && (
              <div className="grid grid-cols-2 gap-1 p-1 bg-[var(--el-subtle)] border border-[var(--el-border)] rounded-xl">
                <button
                  type="button"
                  onClick={() => {
                    setMode('signin');
                    setErrorMsg(null);
                    setInfoMsg(null);
                  }}
                  className={`min-h-[40px] rounded-lg text-sm font-medium transition-colors cursor-pointer ${
                    mode === 'signin'
                      ? 'bg-gradient-to-r from-[#7D70F8] to-[#685AE8] text-white font-semibold'
                      : 'text-[var(--el-text-sec)] hover:text-[var(--el-text)]'
                  }`}
                >
                  Sign In
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setMode('signup');
                    setErrorMsg(null);
                    setInfoMsg(null);
                  }}
                  className={`min-h-[40px] rounded-lg text-sm font-medium transition-colors cursor-pointer ${
                    mode === 'signup'
                      ? 'bg-gradient-to-r from-[#7D70F8] to-[#685AE8] text-white font-semibold'
                      : 'text-[var(--el-text-sec)] hover:text-[var(--el-text)]'
                  }`}
                >
                  Sign Up
                </button>
              </div>
            )}

            <form onSubmit={(e) => void handleEmailSubmit(e)} className="space-y-3.5">
              {mode === 'signup' && (
                <div>
                  <label htmlFor="auth-name" className="block text-xs font-medium text-[var(--el-text-sec)] mb-1.5">
                    Full Name
                  </label>
                  <div className="relative">
                    <UserIcon className="w-4 h-4 text-[var(--el-text-muted)] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      id="auth-name"
                      type="text"
                      required
                      value={fullName}
                      onChange={(e) => setFullName(e.target.value)}
                      placeholder="Alex Morgan"
                      className="w-full min-h-[44px] pl-10 pr-4 py-2 rounded-xl border border-[var(--el-border-input)] bg-[var(--el-input)] text-base sm:text-sm text-[var(--el-text)] placeholder:text-[var(--el-text-muted)] focus:outline-none focus:ring-2 focus:ring-[#7B6EF6] focus:border-transparent"
                    />
                  </div>
                </div>
              )}

              <div>
                <label htmlFor="auth-email" className="block text-xs font-medium text-[var(--el-text-sec)] mb-1.5">
                  Email Address
                </label>
                <div className="relative">
                  <Mail className="w-4 h-4 text-[var(--el-text-muted)] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    id="auth-email"
                    type="email"
                    required
                    autoComplete="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="you@example.com"
                    className="w-full min-h-[44px] pl-10 pr-4 py-2 rounded-xl border border-[var(--el-border-input)] bg-[var(--el-input)] text-base sm:text-sm text-[var(--el-text)] placeholder:text-[var(--el-text-muted)] focus:outline-none focus:ring-2 focus:ring-[#7B6EF6] focus:border-transparent"
                  />
                </div>
              </div>

              {mode !== 'reset' && (
                <div>
                  <div className="flex items-center justify-between mb-1.5">
                    <label htmlFor="auth-password" className="block text-xs font-medium text-[var(--el-text-sec)]">
                      Password
                    </label>
                    {mode === 'signin' && (
                      <button
                        type="button"
                        onClick={() => {
                          setMode('reset');
                          setErrorMsg(null);
                          setInfoMsg(null);
                        }}
                        className="text-xs font-medium text-[var(--el-accent-text)] hover:underline cursor-pointer"
                      >
                        Forgot password?
                      </button>
                    )}
                  </div>
                  <div className="relative">
                    <Lock className="w-4 h-4 text-[var(--el-text-muted)] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      id="auth-password"
                      type="password"
                      required
                      minLength={6}
                      autoComplete={mode === 'signup' ? 'new-password' : 'current-password'}
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder="Minimum 6 characters"
                      className="w-full min-h-[44px] pl-10 pr-4 py-2 rounded-xl border border-[var(--el-border-input)] bg-[var(--el-input)] text-base sm:text-sm text-[var(--el-text)] placeholder:text-[var(--el-text-muted)] focus:outline-none focus:ring-2 focus:ring-[#7B6EF6] focus:border-transparent"
                    />
                  </div>
                </div>
              )}

              <button
                type="submit"
                disabled={loading}
                className="w-full min-h-[48px] inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-gradient-to-r from-[#7D70F8] to-[#685AE8] hover:from-[#8C80FF] hover:to-[#7668F5] disabled:opacity-60 text-white text-sm font-semibold transition-all cursor-pointer"
              >
                {loading && <Loader2 className="w-4 h-4 animate-spin" />}
                <span>
                  {mode === 'signup'
                    ? 'Create Account with Email'
                    : mode === 'reset'
                    ? 'Send Reset Link'
                    : 'Sign In with Email'}
                </span>
              </button>

              {mode === 'reset' && (
                <button
                  type="button"
                  onClick={() => {
                    setMode('signin');
                    setErrorMsg(null);
                    setInfoMsg(null);
                  }}
                  className="w-full min-h-[40px] text-xs font-medium text-[var(--el-text-sec)] hover:text-[var(--el-text)] cursor-pointer"
                >
                  Back to Sign In
                </button>
              )}
            </form>

            {mode !== 'reset' && (
              <>
                <div className="relative flex items-center py-1">
                  <div className="flex-grow border-t border-[var(--el-border)]" />
                  <span className="shrink mx-3 text-xs text-[var(--el-text-muted)]">or</span>
                  <div className="flex-grow border-t border-[var(--el-border)]" />
                </div>

                <button
                  type="button"
                  disabled={loading}
                  onClick={() => void handleGoogleSignIn()}
                  className="w-full min-h-[48px] inline-flex items-center justify-center gap-2.5 px-4 py-2.5 rounded-xl border border-[var(--el-border-input)] bg-[var(--el-input)] hover:bg-[var(--el-subtle-hover)] disabled:opacity-60 text-sm font-medium text-[var(--el-text)] transition-colors cursor-pointer"
                >
                  <svg className="w-4 h-4 shrink-0" viewBox="0 0 24 24" aria-hidden="true">
                    <path
                      fill="#4285F4"
                      d="M23.745 12.27c0-.7-.06-1.4-.19-2.07H12v4.51h6.6c-.29 1.52-1.14 2.82-2.4 3.68v3.05h3.88c2.27-2.09 3.665-5.17 3.665-9.17Z"
                    />
                    <path
                      fill="#34A853"
                      d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.88-3.05c-1.08.72-2.45 1.16-4.05 1.16-3.12 0-5.77-2.11-6.72-4.96H1.29v3.14C3.26 21.3 7.31 24 12 24Z"
                    />
                    <path
                      fill="#FBBC05"
                      d="M5.28 14.24c-.24-.72-.38-1.49-.38-2.24s.14-1.52.38-2.24V6.62H1.29C.47 8.24 0 10.06 0 12s.47 3.76 1.29 5.38l3.99-3.14Z"
                    />
                    <path
                      fill="#EA4335"
                      d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.62l3.99 3.14c.95-2.85 3.6-4.96 6.72-4.96Z"
                    />
                  </svg>
                  <span>Continue with Google</span>
                </button>
              </>
            )}
          </div>
        )}
      </div>
    </div>
  );
};
