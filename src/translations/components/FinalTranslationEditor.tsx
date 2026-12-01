import React, { useState } from 'react';
import { CheckCircle2, Copy, Check, Loader2, SpellCheck } from 'lucide-react';
import { checkSpelling } from '../lib/gemini';

interface Correction {
  id: string;
  original: string;
  suggestion: string;
  explanation: string;
}

interface FinalTranslationEditorProps {
  text: string;
  originalTranslation: string;
  onChange: (newText: string) => void;
  onCopy: () => void;
  copied: boolean;
  dialect: string;
}

export function FinalTranslationEditor({ text, originalTranslation, onChange, onCopy, copied, dialect }: FinalTranslationEditorProps) {
  const [isFocused, setIsFocused] = useState(false);
  const [isChecking, setIsChecking] = useState(false);
  const [reviewMode, setReviewMode] = useState(false);
  const [corrections, setCorrections] = useState<Correction[]>([]);
  const [activeCorrectionId, setActiveCorrectionId] = useState<string | null>(null);

  const handleCheck = async () => {
    if (!text.trim()) return;
    setIsChecking(true);
    try {
      const result = await checkSpelling(text, dialect);
      // Filter out corrections where 'original' is not in the text
      const validCorrections = result
        .filter((c: any) => text.includes(c.original))
        .map((c: any) => ({ ...c, id: Math.random().toString(36).substring(7) }));
        
      if (validCorrections.length > 0) {
        setCorrections(validCorrections);
        setReviewMode(true);
      } else {
        alert("No errors found! The text looks good.");
      }
    } catch (error) {
      console.error("Error checking text:", error);
      alert("Failed to check text. Please try again.");
    } finally {
      setIsChecking(false);
    }
  };

  const applyCorrection = (correction: Correction) => {
    const newText = text.replace(correction.original, correction.suggestion);
    onChange(newText);
    dismissCorrection(correction.id);
  };

  const dismissCorrection = (id: string) => {
    const newCorrections = corrections.filter(c => c.id !== id);
    setCorrections(newCorrections);
    if (newCorrections.length === 0) {
      setReviewMode(false);
    }
    setActiveCorrectionId(null);
  };

  const renderHighlightedText = () => {
    if (corrections.length === 0) return <span>{text}</span>;

    let remainingText = text;
    const renderedParts = [];
    let keyCounter = 0;

    while (remainingText.length > 0) {
      let firstCorr: Correction | null = null;
      let firstIndex = -1;

      for (const corr of corrections) {
        const idx = remainingText.indexOf(corr.original);
        if (idx !== -1) {
          if (firstIndex === -1 || idx < firstIndex) {
            firstIndex = idx;
            firstCorr = corr;
          }
        }
      }

      if (firstCorr && firstIndex !== -1) {
        if (firstIndex > 0) {
          renderedParts.push(<span key={`text-${keyCounter++}`}>{remainingText.substring(0, firstIndex)}</span>);
        }
        renderedParts.push(
          <span 
            key={`highlight-${firstCorr.id}-${keyCounter++}`}
            className={`border-b-2 cursor-pointer transition-colors ${activeCorrectionId === firstCorr.id ? 'border-red-600 bg-red-200' : 'border-red-400 bg-red-100/50 hover:bg-red-100'}`}
            onClick={() => setActiveCorrectionId(firstCorr.id)}
            onMouseEnter={() => setActiveCorrectionId(firstCorr.id)}
          >
            {firstCorr.original}
          </span>
        );
        remainingText = remainingText.substring(firstIndex + firstCorr.original.length);
      } else {
        renderedParts.push(<span key={`text-${keyCounter++}`}>{remainingText}</span>);
        break;
      }
    }

    return <div className="leading-relaxed whitespace-pre-wrap">{renderedParts}</div>;
  };

  return (
    <div className="bg-emerald-50/40 rounded-xl p-4 border border-emerald-200/60 flex flex-col h-full relative">
      <div className="flex items-center justify-between mb-3">
        <div className="flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 text-emerald-600" />
          <span className="text-xs font-bold text-emerald-700 uppercase tracking-wider">Final Translation</span>
        </div>
        <div className="flex items-center gap-2">
          {(isFocused || reviewMode) && !isChecking && !reviewMode && (
            <button
              onClick={handleCheck}
              className="flex items-center gap-1.5 px-2.5 py-1 bg-indigo-100 border border-indigo-200 rounded-md text-xs font-medium text-indigo-700 hover:bg-indigo-200 transition-colors shadow-sm animate-in fade-in"
            >
              <SpellCheck className="w-3.5 h-3.5" />
              Check
            </button>
          )}
          {isChecking && (
            <span className="flex items-center gap-1.5 px-2.5 py-1 bg-slate-100 border border-slate-200 rounded-md text-xs font-medium text-slate-600 shadow-sm">
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
              Checking...
            </span>
          )}
          {reviewMode && (
            <button
              onClick={() => { setReviewMode(false); setCorrections([]); }}
              className="flex items-center gap-1.5 px-2.5 py-1 bg-slate-100 border border-slate-200 rounded-md text-xs font-medium text-slate-700 hover:bg-slate-200 transition-colors shadow-sm"
            >
              Done Reviewing
            </button>
          )}
          {text !== originalTranslation && (
            <button
              onClick={onCopy}
              className="group flex items-center gap-1.5 px-2.5 py-1 bg-white border border-emerald-200 rounded-md text-xs font-medium text-emerald-700 hover:bg-emerald-50 hover:border-emerald-300 transition-colors shadow-sm"
            >
              {copied ? (
                <>
                  <Check className="w-3.5 h-3.5 group-hover:hidden" />
                  <Copy className="w-3.5 h-3.5 hidden group-hover:block" />
                </>
              ) : (
                <Copy className="w-3.5 h-3.5" />
              )}
              Copy
            </button>
          )}
        </div>
      </div>
      
      {reviewMode ? (
        <div className="flex-1 flex flex-col min-h-[8rem] border border-emerald-200 rounded-lg bg-white shadow-sm overflow-hidden">
          <div className="flex-1 p-3 text-sm text-slate-800 overflow-y-auto">
            {renderHighlightedText()}
          </div>
          {activeCorrectionId && (
            <div className="bg-slate-50 border-t border-slate-200 p-3 animate-in slide-in-from-bottom-2">
              {(() => {
                const activeCorr = corrections.find(c => c.id === activeCorrectionId);
                if (!activeCorr) return null;
                return (
                  <div>
                    <div className="text-sm font-medium text-slate-900 mb-1">
                      Suggestion: <span className="text-emerald-600 font-bold">{activeCorr.suggestion}</span>
                    </div>
                    <div className="text-xs text-slate-600 mb-3">{activeCorr.explanation}</div>
                    <div className="flex gap-2">
                      <button 
                        onClick={() => applyCorrection(activeCorr)} 
                        className="flex-1 bg-emerald-100 text-emerald-800 hover:bg-emerald-200 py-1.5 rounded text-xs font-semibold transition-colors"
                      >
                        Apply
                      </button>
                      <button 
                        onClick={() => dismissCorrection(activeCorr.id)} 
                        className="flex-1 bg-slate-200 text-slate-700 hover:bg-slate-300 py-1.5 rounded text-xs font-semibold transition-colors"
                      >
                        Dismiss
                      </button>
                    </div>
                  </div>
                );
              })()}
            </div>
          )}
        </div>
      ) : (
        <textarea
          value={text}
          onChange={(e) => onChange(e.target.value)}
          onFocus={() => setIsFocused(true)}
          onBlur={() => {
            // Delay hiding the button so it can be clicked
            setTimeout(() => setIsFocused(false), 200);
          }}
          className="flex-1 w-full min-h-[8rem] p-3 text-sm text-slate-800 border border-emerald-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-500 bg-white resize-none shadow-sm"
          placeholder="Type or select an option for the final translation..."
        />
      )}
    </div>
  );
}
