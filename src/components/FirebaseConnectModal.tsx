import React, { useState } from 'react';
import { AlertCircle, CheckCircle2, Database, KeyRound, RotateCcw, X } from 'lucide-react';
import {
  clearRuntimeFirebaseConfig,
  hasRuntimeFirebaseConfig,
  saveRuntimeFirebaseConfig,
  type FirebaseAppletConfig,
} from '../lib/firebase';

interface FirebaseConnectModalProps {
  isOpen: boolean;
  onClose: () => void;
}

export const FirebaseConnectModal: React.FC<FirebaseConnectModalProps> = ({ isOpen, onClose }) => {
  const [inputValue, setInputValue] = useState('');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [savedNotice, setSavedNotice] = useState(false);

  if (!isOpen) return null;

  const hasSaved = hasRuntimeFirebaseConfig();

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    const trimmed = inputValue.trim();
    if (!trimmed) {
      setErrorMsg('Paste your Firebase Web API Key or firebaseConfig JSON.');
      return;
    }

    try {
      if (trimmed.startsWith('{')) {
        const parsed = JSON.parse(trimmed) as Partial<FirebaseAppletConfig>;
        if (!parsed.apiKey || typeof parsed.apiKey !== 'string') {
          setErrorMsg('The JSON config must include an "apiKey" field.');
          return;
        }
        saveRuntimeFirebaseConfig({
          ...parsed,
          apiKey: parsed.apiKey,
        });
      } else {
        saveRuntimeFirebaseConfig({ apiKey: trimmed });
      }
      setSavedNotice(true);
      window.setTimeout(() => {
        window.location.reload();
      }, 350);
    } catch {
      setErrorMsg(
        'Invalid format. Paste either your Firebase API Key (AIza...) or a valid JSON object from firebase-applet-config.json.',
      );
    }
  };

  const handleReset = () => {
    clearRuntimeFirebaseConfig();
    window.location.reload();
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-black/70 backdrop-blur-sm flex items-end sm:items-center justify-center sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="firebase-connect-title"
    >
      <div className="w-full sm:max-w-lg bg-[var(--el-panel)] rounded-t-3xl sm:rounded-2xl border border-[var(--el-border-card)] p-6 pb-[max(1.5rem,env(safe-area-inset-bottom,0px))] shadow-2xl max-h-[92dvh] overflow-y-auto text-[var(--el-text)]">
        <div className="w-10 h-1.5 bg-[var(--el-border)] rounded-full mx-auto mb-4 sm:hidden" />

        <div className="flex items-start justify-between gap-4 mb-4">
          <div className="flex items-center gap-2.5">
            <div className="w-10 h-10 rounded-xl bg-[var(--el-accent-soft-bg)] border border-[var(--el-accent-soft-border)] text-[var(--el-accent-text)] flex items-center justify-center shrink-0">
              <Database className="w-5 h-5" />
            </div>
            <div>
              <h2 id="firebase-connect-title" className="font-display text-lg font-bold tracking-tight text-[var(--el-text)]">
                Connect Firebase
              </h2>
              <p className="text-xs text-[var(--el-text-sec)]">
                Auto-connects this browser session to your Firestore database
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close Firebase setup dialog"
            className="min-h-[44px] min-w-[44px] inline-flex items-center justify-center rounded-xl text-[var(--el-text-sec)] hover:text-[var(--el-text)] hover:bg-[var(--el-subtle)] cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <p className="text-xs text-[var(--el-text-sec)] leading-relaxed mb-4">
          Project ID <code className="font-mono bg-[var(--el-subtle)] text-[var(--el-accent-text)] px-1.5 py-0.5 rounded">gen-lang-client-0506951691</code> and Firestore DB are pre-selected automatically. Paste your Firebase Web API Key below (or paste the full JSON config if using a custom Firebase project).
        </p>

        {errorMsg && (
          <div className="mb-4 p-3 rounded-xl bg-rose-50 border border-rose-200 dark:bg-rose-500/10 dark:border-rose-500/30 flex items-start gap-2.5 text-xs text-rose-800 dark:text-rose-200">
            <AlertCircle className="w-4 h-4 text-rose-600 dark:text-rose-400 shrink-0 mt-0.5" />
            <span>{errorMsg}</span>
          </div>
        )}

        {savedNotice && (
          <div className="mb-4 p-3 rounded-xl bg-emerald-50 border border-emerald-200 dark:bg-emerald-500/10 dark:border-emerald-500/30 flex items-start gap-2.5 text-xs text-emerald-800 dark:text-emerald-200">
            <CheckCircle2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0 mt-0.5" />
            <span>Connected! Reloading ExamLens...</span>
          </div>
        )}

        <form onSubmit={handleSave} className="space-y-4">
          <div>
            <label htmlFor="firebase-config-input" className="block text-xs font-medium text-[var(--el-text-sec)] mb-1.5">
              Firebase Web API Key or Config JSON
            </label>
            <textarea
              id="firebase-config-input"
              rows={4}
              value={inputValue}
              onChange={(e) => setInputValue(e.target.value)}
              placeholder='AIzaSy... or {"apiKey":"...","projectId":"..."}'
              className="w-full p-3 bg-[var(--el-input)] border border-[var(--el-border-input)] rounded-xl font-mono text-base sm:text-xs text-[var(--el-text)] placeholder:text-[var(--el-text-muted)] focus:outline-none focus:ring-2 focus:ring-[#7B6EF6] focus:border-transparent"
            />
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2">
            {hasSaved ? (
              <button
                type="button"
                onClick={handleReset}
                className="min-h-[44px] inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-[var(--el-border)] bg-[var(--el-subtle)] text-xs font-medium text-[var(--el-text)] hover:bg-[var(--el-subtle-hover)] cursor-pointer"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>Clear Saved Config</span>
              </button>
            ) : (
              <span />
            )}

            <button
              type="submit"
              className="min-h-[44px] inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-gradient-to-r from-[#7D70F8] to-[#685AE8] hover:from-[#8C80FF] hover:to-[#7668F5] text-white text-sm font-semibold transition-all cursor-pointer"
            >
              <KeyRound className="w-4 h-4" />
              <span>Save &amp; Connect</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
