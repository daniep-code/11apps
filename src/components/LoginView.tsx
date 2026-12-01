import React, { useState } from 'react';
import { DollarSign, Languages, FileText, AlertCircle, Loader2 } from 'lucide-react';

interface LoginViewProps {
  onLogin: () => Promise<void>;
}

export default function LoginView({ onLogin }: LoginViewProps) {
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSignIn = async () => {
    try {
      setLoading(true);
      setError(null);
      await onLogin();
    } catch (err: any) {
      if (err?.code === 'auth/popup-closed-by-user') {
        setError('Sign in was cancelled before completion.');
      } else if (err?.code === 'auth/popup-blocked') {
        setError('Pop-up was blocked by your browser. Please allow pop-ups for this site.');
      } else {
        setError(err?.message || 'Failed to sign in with Google.');
      }
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen w-full flex items-center justify-center p-4 sm:p-6 bg-gradient-to-br from-neutral-100 via-slate-100 to-indigo-50/40 font-sans">
      <div className="w-full max-w-md bg-white/95 backdrop-blur-xl border border-neutral-200/90 rounded-3xl shadow-2xl p-8 sm:p-10 flex flex-col items-center text-center transition-all">
        
        {/* Main App Logo */}
        <div className="w-14 h-14 rounded-2xl bg-neutral-900 flex items-center justify-center shadow-lg shadow-neutral-900/10 mb-6 text-white">
          <svg viewBox="0 0 20 24" className="h-6 w-auto fill-current">
            <rect x="0" y="0" width="7" height="24" />
            <rect x="13" y="0" width="7" height="24" />
          </svg>
        </div>

        <div className="text-2xl font-bold tracking-tight text-neutral-900 mb-1 flex items-center justify-center gap-1">
          <span>Eleven</span>
          <span className="font-normal text-neutral-600">Apps</span>
        </div>
        
        <p className="text-sm text-neutral-500 mb-8 max-w-xs">
          Access your workspace apps in one place.
        </p>

        {/* App Icons Row (icons only, expandable for future apps) */}
        <div className="flex flex-wrap items-center justify-center gap-3.5 mb-8">
          <div 
            className="w-12 h-12 rounded-2xl bg-neutral-50 border border-neutral-200/80 flex items-center justify-center text-indigo-600 shadow-xs hover:border-neutral-300 hover:bg-neutral-100/80 transition-all cursor-default"
            title="Incomes Tracking"
          >
            <DollarSign className="w-5 h-5" />
          </div>

          <div 
            className="w-12 h-12 rounded-2xl bg-neutral-50 border border-neutral-200/80 flex items-center justify-center text-emerald-600 shadow-xs hover:border-neutral-300 hover:bg-neutral-100/80 transition-all cursor-default"
            title="Translations"
          >
            <Languages className="w-5 h-5" />
          </div>

          <div 
            className="w-12 h-12 rounded-2xl bg-neutral-50 border border-neutral-200/80 flex items-center justify-center text-amber-600 shadow-xs hover:border-neutral-300 hover:bg-neutral-100/80 transition-all cursor-default"
            title="Monthly work"
          >
            <FileText className="w-5 h-5" />
          </div>
        </div>

        {/* Error message */}
        {error && (
          <div className="w-full mb-6 p-3.5 rounded-2xl bg-rose-50 border border-rose-200 text-rose-700 text-xs flex items-start gap-2.5 text-left">
            <AlertCircle className="w-4 h-4 text-rose-500 shrink-0 mt-0.5" />
            <span>{error}</span>
          </div>
        )}

        {/* Google Sign-In Button */}
        <button
          onClick={handleSignIn}
          disabled={loading}
          className="w-full flex items-center justify-center gap-3 px-5 py-3.5 bg-white hover:bg-neutral-50 text-neutral-800 font-semibold text-sm rounded-2xl border border-neutral-300 shadow-sm hover:shadow transition-all duration-200 focus:outline-none focus:ring-2 focus:ring-neutral-900/10 active:scale-[0.99] disabled:opacity-70 disabled:cursor-not-allowed cursor-pointer"
        >
          {loading ? (
            <>
              <Loader2 className="w-5 h-5 animate-spin text-neutral-600" />
              <span>Signing in...</span>
            </>
          ) : (
            <>
              {/* Google G SVG logo */}
              <svg className="w-5 h-5" viewBox="0 0 24 24">
                <path
                  fill="#4285F4"
                  d="M23.745 12.27c0-.7-.06-1.4-.19-2.07H12v4.51h6.6c-.29 1.52-1.14 2.8-2.4 3.65v3.03h3.88c2.27-2.09 3.66-5.17 3.66-9.12z"
                />
                <path
                  fill="#34A853"
                  d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.88-3.03c-1.08.72-2.45 1.16-4.05 1.16-3.12 0-5.77-2.1-6.72-4.93H1.25v3.13C3.27 21.43 7.35 24 12 24z"
                />
                <path
                  fill="#FBBC05"
                  d="M5.28 14.29c-.25-.72-.38-1.49-.38-2.29s.13-1.57.38-2.29V6.57H1.25C.45 8.16 0 9.99 0 12s.45 3.84 1.25 5.43l4.03-3.14z"
                />
                <path
                  fill="#EA4335"
                  d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.35 0 3.27 2.57 1.25 6.57l4.03 3.14c.95-2.83 3.6-4.96 6.72-4.96z"
                />
              </svg>
              <span>Continue with Google</span>
            </>
          )}
        </button>

        <p className="mt-8 text-[11px] text-neutral-400">
          Secure authentication powered by Google Cloud & Firebase
        </p>

      </div>
    </div>
  );
}
