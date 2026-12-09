import { useEffect, useState } from 'react';
import { Loader2, Lock, X } from 'lucide-react';
import type { User } from 'firebase/auth';
import { signInWithGoogle } from '../lib/firebase';

interface AuthModalProps {
  open: boolean;
  contextMessage?: string;
  onClose: () => void;
  onAuthenticated: (user: User) => void;
}

export function AuthModal({
  open,
  contextMessage,
  onClose,
  onAuthenticated,
}: AuthModalProps) {
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (open) setError(null);
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  if (!open) return null;

  const handleGoogleSignIn = async () => {
    setError(null);
    setSubmitting(true);
    try {
      const firebaseUser = await signInWithGoogle();
      onAuthenticated(firebaseUser);
    } catch (err: unknown) {
      const code =
        err && typeof err === 'object' && 'code' in err
          ? String((err as { code: unknown }).code)
          : '';
      if (code === 'auth/popup-closed-by-user') {
        setError('Sign-in popup was closed before completing. Click below to try again.');
      } else if (code === 'auth/popup-blocked') {
        setError(
          'Your browser blocked the Google Sign-In popup. Please allow popups for this preview and retry.',
        );
      } else {
        setError(
          err instanceof Error ? err.message : 'Unable to complete Google Sign-In right now.',
        );
      }
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-zinc-950/50 backdrop-blur-xs p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="auth-modal-title"
    >
      <div className="w-full max-w-md rounded-2xl bg-white border border-zinc-200 shadow-xl p-6 sm:p-8 relative">
        <button
          type="button"
          onClick={onClose}
          aria-label="Close sign in dialog"
          className="absolute top-4 right-4 p-2 rounded-lg text-zinc-500 hover:text-zinc-900 hover:bg-zinc-100 transition-colors cursor-pointer"
        >
          <X className="w-4 h-4" />
        </button>

        <div className="space-y-2 mb-6">
          <div className="flex items-center gap-2 text-xs font-medium text-blue-700">
            <Lock className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Firebase Authentication</span>
          </div>
          <h2
            id="auth-modal-title"
            className="font-display text-2xl font-semibold text-zinc-900 tracking-tight"
          >
            Sign in to your Studio
          </h2>
          <p className="text-sm text-zinc-600 leading-relaxed">
            {contextMessage ||
              'Continue with Google to save your portfolio in Cloud Firestore and publish it to your unique public URL.'}
          </p>
        </div>

        {error && (
          <div
            role="alert"
            className="mb-4 rounded-lg border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs text-red-700"
          >
            {error}
          </div>
        )}

        <button
          type="button"
          onClick={handleGoogleSignIn}
          disabled={submitting}
          className="w-full inline-flex items-center justify-center gap-3 rounded-lg border border-zinc-300 bg-white hover:bg-zinc-50 disabled:opacity-60 text-zinc-900 text-sm font-medium py-3 px-4 transition-colors cursor-pointer"
        >
          {submitting ? (
            <Loader2 className="w-4 h-4 animate-spin text-blue-600" aria-hidden="true" />
          ) : (
            <svg className="w-4 h-4" viewBox="0 0 24 24" aria-hidden="true">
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
          )}
          <span>{submitting ? 'Signing in...' : 'Continue with Google'}</span>
        </button>

        <p className="mt-4 text-xs text-zinc-500 text-center">
          Your portfolio edits stay private until you choose to publish.
        </p>
      </div>
    </div>
  );
}
