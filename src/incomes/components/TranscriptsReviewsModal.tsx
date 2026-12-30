import React, { useState, useEffect, useRef } from 'react';
import { SquarePen, X, ExternalLink, RotateCcw, Maximize2, Minimize2, Loader2, Check } from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';

const EXTERNAL_APP_URL = 'https://transcripts-reviews.ai.studio/';

const fallbackCopyText = (text: string): boolean => {
  try {
    const el = document.createElement('textarea');
    el.value = text;
    el.setAttribute('readonly', '');
    el.style.position = 'fixed';
    el.style.left = '-9999px';
    el.style.top = '0';
    document.body.appendChild(el);
    el.focus();
    el.select();
    const successful = document.execCommand('copy');
    document.body.removeChild(el);
    return successful;
  } catch (err) {
    console.warn('Fallback copy failed', err);
    return false;
  }
};

const copyToClipboard = async (text: string): Promise<boolean> => {
  if (!text) return false;
  if (navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
    try {
      await navigator.clipboard.writeText(text);
      return true;
    } catch {
      return fallbackCopyText(text);
    }
  }
  return fallbackCopyText(text);
};

const TranscriptsReviewsModal: React.FC = () => {
  const [isOpen, setIsOpen] = useState(false);
  const [isMaximized, setIsMaximized] = useState(false);
  const [isLoading, setIsLoading] = useState(true);
  const [iframeKey, setIframeKey] = useState(0);
  const [lastCopiedText, setLastCopiedText] = useState<string>('');
  const [showToast, setShowToast] = useState(false);
  const iframeRef = useRef<HTMLIFrameElement>(null);

  // Close on Escape key press
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && isOpen) {
        setIsOpen(false);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen]);

  // When opened, reset loading state if needed and ensure iframe focus
  useEffect(() => {
    if (isOpen) {
      setIsLoading(true);
      const timer = setTimeout(() => {
        iframeRef.current?.focus();
      }, 250);
      return () => clearTimeout(timer);
    }
  }, [isOpen, iframeKey]);

  // Listen to postMessage strictly from the embedded Transcripts Reviews iframe
  useEffect(() => {
    const allowedOrigin = new URL(EXTERNAL_APP_URL).origin;
    const handleMessage = async (event: MessageEvent) => {
      if (event.origin !== allowedOrigin) return;
      if (!iframeRef.current || event.source !== iframeRef.current.contentWindow) return;

      const data = event.data;
      if (!data || typeof data !== 'object') return;

      const isCopyEvent =
        data.type === 'TRANSCRIPT_REVIEW_COPIED' ||
        data.type === 'COPY_TEXT' ||
        data.type === 'TRANSCRIPT_CONTENT_RESPONSE' ||
        data.action === 'copy';

      const textToCopy = data.text || data.payload || '';

      if (isCopyEvent && typeof textToCopy === 'string' && textToCopy.trim().length > 0) {
        setLastCopiedText(textToCopy);
        await copyToClipboard(textToCopy);
        setShowToast(true);
        const timer = setTimeout(() => setShowToast(false), 2500);
        return () => clearTimeout(timer);
      }
    };

    window.addEventListener('message', handleMessage);
    return () => window.removeEventListener('message', handleMessage);
  }, []);

  const handleRefresh = () => {
    setIsLoading(true);
    setIframeKey(prev => prev + 1);
  };

  return (
    <>
      {/* Floating Action Button */}
      <button
        onClick={() => setIsOpen(true)}
        className={`group fixed bottom-6 right-6 w-14 h-14 rounded-full shadow-lg shadow-indigo-500/25 flex items-center justify-center transition-all duration-300 hover:scale-105 shrink-0 bg-indigo-600 text-white hover:bg-indigo-700 z-40 cursor-pointer ${
          isOpen ? 'scale-0 opacity-0 pointer-events-none' : 'scale-100 opacity-100'
        }`}
        aria-label="Transcript review"
        title="Transcript review"
      >
        <SquarePen className="w-6 h-6" />
        <span className="pointer-events-none absolute right-16 whitespace-nowrap px-2.5 py-1 rounded-lg bg-slate-900/90 text-white text-xs font-medium shadow-md opacity-0 translate-x-1 group-hover:opacity-100 group-hover:translate-x-0 transition-all duration-200">
          Transcript review
        </span>
      </button>

      {/* Modal Dialog */}
      <AnimatePresence>
        {isOpen && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-2 sm:p-4 md:p-6 overflow-hidden">
            {/* Backdrop */}
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => setIsOpen(false)}
              className="fixed inset-0 bg-slate-900/60 backdrop-blur-sm"
            />

            {/* Modal Container */}
            <motion.div
              initial={{ opacity: 0, scale: 0.95, y: 15 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.95, y: 15 }}
              transition={{ duration: 0.22, ease: 'easeOut' }}
              className={`relative z-10 bg-white border border-slate-200/90 rounded-2xl shadow-2xl flex flex-col overflow-hidden transition-all duration-200 ${
                isMaximized
                  ? 'w-[99vw] h-[98vh] max-w-none max-h-none rounded-xl'
                  : 'w-[96vw] max-w-6xl h-[90vh] max-h-[880px]'
              }`}
            >
              {/* Modal Header */}
              <div className="bg-slate-50/90 backdrop-blur-md px-3 sm:px-5 py-3 flex items-center justify-between border-b border-slate-200 shrink-0">
                <div className="flex items-center gap-3">
                  <div className="w-8 h-8 rounded-xl bg-indigo-600 flex items-center justify-center text-white shadow-xs">
                    <SquarePen className="w-4 h-4" />
                  </div>
                  <div>
                    <div className="flex items-center gap-2">
                      <h2 className="text-sm sm:text-base font-bold text-slate-900 tracking-tight">
                        Transcripts Reviews
                      </h2>
                      <span className="hidden sm:inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-semibold bg-emerald-50 text-emerald-700 border border-emerald-200/60">
                        Sincronizado
                      </span>
                    </div>
                    <p className="text-[11px] text-slate-500 hidden sm:block">
                      {EXTERNAL_APP_URL}
                    </p>
                  </div>
                </div>

                {/* Header Controls */}
                <div className="flex items-center gap-1 sm:gap-1.5">
                  <button
                    onClick={handleRefresh}
                    className="p-1.5 sm:p-2 text-slate-500 hover:text-slate-800 hover:bg-slate-200/70 rounded-xl transition-colors cursor-pointer"
                    title="Recargar app"
                    aria-label="Recargar app"
                  >
                    <RotateCcw className="w-4 h-4" />
                  </button>

                  <a
                    href={EXTERNAL_APP_URL}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="p-1.5 sm:p-2 text-slate-500 hover:text-slate-800 hover:bg-slate-200/70 rounded-xl transition-colors cursor-pointer"
                    title="Abrir app en pestaña nueva"
                    aria-label="Abrir app en pestaña nueva"
                  >
                    <ExternalLink className="w-4 h-4" />
                  </a>

                  <button
                    onClick={() => setIsMaximized(!isMaximized)}
                    className="p-1.5 sm:p-2 text-slate-500 hover:text-slate-800 hover:bg-slate-200/70 rounded-xl transition-colors cursor-pointer hidden sm:block"
                    title={isMaximized ? 'Restaurar tamaño' : 'Maximizar'}
                    aria-label={isMaximized ? 'Restaurar tamaño' : 'Maximizar'}
                  >
                    {isMaximized ? <Minimize2 className="w-4 h-4" /> : <Maximize2 className="w-4 h-4" />}
                  </button>

                  <button
                    onClick={() => setIsOpen(false)}
                    className="p-1.5 sm:p-2 text-slate-500 hover:text-rose-600 hover:bg-rose-50 rounded-xl transition-colors cursor-pointer ml-1"
                    title="Cerrar"
                    aria-label="Cerrar modal"
                  >
                    <X className="w-5 h-5" />
                  </button>
                </div>
              </div>

              {/* Toast Notification for Clipboard Copy */}
              <AnimatePresence>
                {showToast && (
                  <motion.div
                    initial={{ opacity: 0, y: -10 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: -10 }}
                    className="absolute top-16 left-1/2 -translate-x-1/2 z-30 bg-slate-900/90 text-white px-4 py-2 rounded-xl text-xs font-semibold shadow-xl flex items-center gap-2 pointer-events-none backdrop-blur-xs"
                  >
                    <div className="w-4 h-4 rounded-full bg-emerald-500 flex items-center justify-center text-white shrink-0">
                      <Check className="w-2.5 h-2.5 stroke-[3]" />
                    </div>
                    <span>¡Revisión copiada al portapapeles correctamente!</span>
                  </motion.div>
                )}
              </AnimatePresence>

              {/* Modal Body / Iframe Area */}
              <div className="relative flex-1 w-full h-full bg-slate-100 overflow-hidden">
                {isLoading && (
                  <div className="absolute inset-0 flex flex-col items-center justify-center bg-slate-50/80 backdrop-blur-xs z-10 transition-opacity">
                    <Loader2 className="w-8 h-8 text-indigo-600 animate-spin mb-3" />
                    <p className="text-xs font-semibold text-slate-600">
                      Cargando Transcripts Reviews...
                    </p>
                  </div>
                )}

                <iframe
                  key={iframeKey}
                  ref={iframeRef}
                  src={iframeKey > 0 ? `${EXTERNAL_APP_URL}?_r=${iframeKey}` : EXTERNAL_APP_URL}
                  title="Transcripts Reviews"
                  className="w-full h-full border-0"
                  allow="clipboard-read; clipboard-write; fullscreen"
                  allowFullScreen
                  loading="eager"
                  onLoad={() => setIsLoading(false)}
                />
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>
    </>
  );
};

export default TranscriptsReviewsModal;
