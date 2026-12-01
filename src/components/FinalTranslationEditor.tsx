import React, { useState } from 'react';
import { 
  Sparkles, 
  Copy, 
  Check, 
  Download, 
  RefreshCw, 
  AlertCircle, 
  CheckCircle2, 
  FileText,
  Clock
} from 'lucide-react';
import { TranslationRow, GlossaryTerm } from '../types';
import { spellCheckApi } from '../lib/gemini';

interface FinalTranslationEditorProps {
  rows: TranslationRow[];
  dialect: string;
  glossary: GlossaryTerm[];
  taskName: string;
  onUpdateRowsText?: (newRows: TranslationRow[]) => void;
}

export function FinalTranslationEditor({
  rows,
  dialect,
  glossary,
  taskName,
}: FinalTranslationEditorProps) {
  // Generate initial combined script
  const buildInitialText = () => {
    return rows
      .map(r => `[${r.timeDub}] ${r.speaker}: ${r.translation}`)
      .join('\n\n');
  };

  const [text, setText] = useState(buildInitialText());
  const [copied, setCopied] = useState(false);
  const [isChecking, setIsChecking] = useState(false);
  const [issues, setIssues] = useState<Array<{ original: string; suggestion: string; reason: string }>>([]);
  const [checkDone, setCheckDone] = useState(false);

  const wordCount = text.trim() ? text.trim().split(/\s+/).length : 0;
  const charCount = text.length;

  const handleCopy = () => {
    navigator.clipboard.writeText(text);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  const handleSpellcheck = async () => {
    setIsChecking(true);
    setCheckDone(false);
    try {
      const res = await spellCheckApi({
        text,
        dialect,
        glossary,
      });
      setIssues(res.issues || []);
      if (res.correctedText && res.correctedText !== text) {
        // Offer suggestion or populate issues
      }
      setCheckDone(true);
    } catch (e) {
      console.error(e);
    } finally {
      setIsChecking(false);
    }
  };

  const handleApplyIssue = (issue: { original: string; suggestion: string }) => {
    setText(prev => prev.replace(issue.original, issue.suggestion));
    setIssues(prev => prev.filter(i => i !== issue));
  };

  const handleApplyAllCorrections = () => {
    let updated = text;
    issues.forEach(i => {
      updated = updated.replace(i.original, i.suggestion);
    });
    setText(updated);
    setIssues([]);
  };

  const handleDownloadTxt = () => {
    const blob = new Blob([text], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${taskName.replace(/\s+/g, '_')}_traduccion_final.txt`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleDownloadSrt = () => {
    let srtContent = '';
    rows.forEach((r, idx) => {
      const times = r.timeDub.split('-').map(t => t.trim());
      const startTime = times[0] ? formatSrtTime(times[0]) : '00:00:00,000';
      const endTime = times[1] ? formatSrtTime(times[1]) : '00:00:05,000';

      srtContent += `${idx + 1}\n${startTime} --> ${endTime}\n${r.speaker}: ${r.translation}\n\n`;
    });

    const blob = new Blob([srtContent], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${taskName.replace(/\s+/g, '_')}_subtitulos.srt`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const formatSrtTime = (t: string) => {
    // Normalizes "00:00:03" or "00:03" to "00:00:03,000"
    const parts = t.split(':').map(p => p.trim());
    if (parts.length === 2) {
      return `00:${parts[0].padStart(2, '0')}:${parts[1].padStart(2, '0')},000`;
    }
    if (parts.length === 3) {
      const [h, m, s] = parts;
      const sParts = s.split('.');
      const sec = sParts[0].padStart(2, '0');
      const ms = (sParts[1] || '000').padEnd(3, '0').slice(0, 3);
      return `${h.padStart(2, '0')}:${m.padStart(2, '0')}:${sec},${ms}`;
    }
    return '00:00:00,000';
  };

  return (
    <div className="h-full flex flex-col bg-white rounded-xl shadow-sm border border-slate-200 overflow-hidden">
      {/* Header bar */}
      <div className="p-4 border-b border-slate-200 bg-slate-50 flex items-center justify-between flex-wrap gap-3">
        <div className="flex items-center gap-3">
          <div className="w-9 h-9 rounded-lg bg-indigo-50 border border-indigo-200 flex items-center justify-center text-indigo-600">
            <FileText className="w-5 h-5" />
          </div>
          <div>
            <h3 className="font-semibold text-slate-900 text-sm">Editor de Guion de Doblaje Final</h3>
            <p className="text-xs text-slate-500">
              {rows.length} líneas combinadas • Dialecto objetivo: <span className="font-medium text-slate-700">{dialect}</span>
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          <button
            onClick={handleSpellcheck}
            disabled={isChecking}
            className="flex items-center gap-1.5 px-3 py-1.5 bg-white border border-slate-300 text-slate-700 rounded-lg text-xs font-medium hover:bg-slate-50 transition-colors shadow-xs disabled:opacity-50"
          >
            {isChecking ? (
              <RefreshCw className="w-3.5 h-3.5 animate-spin text-indigo-600" />
            ) : (
              <Sparkles className="w-3.5 h-3.5 text-indigo-600" />
            )}
            Revisar ortografía y RAE
          </button>

          <button
            onClick={handleCopy}
            className="flex items-center gap-1.5 px-3 py-1.5 bg-white border border-slate-300 text-slate-700 rounded-lg text-xs font-medium hover:bg-slate-50 transition-colors shadow-xs"
          >
            {copied ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Copy className="w-3.5 h-3.5 text-slate-500" />}
            {copied ? 'Copiado' : 'Copiar todo'}
          </button>

          <div className="flex items-center border border-slate-300 rounded-lg overflow-hidden bg-white">
            <button
              onClick={handleDownloadTxt}
              className="px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 border-r border-slate-200 flex items-center gap-1"
              title="Descargar como TXT"
            >
              <Download className="w-3.5 h-3.5 text-slate-500" /> TXT
            </button>
            <button
              onClick={handleDownloadSrt}
              className="px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 flex items-center gap-1"
              title="Descargar subtítulos SRT"
            >
              SRT
            </button>
          </div>
        </div>
      </div>

      {/* Main split area */}
      <div className="flex-1 flex overflow-hidden">
        {/* Text Area */}
        <div className="flex-1 flex flex-col p-4 overflow-hidden">
          <textarea
            value={text}
            onChange={e => setText(e.target.value)}
            className="w-full flex-1 p-4 font-mono text-sm leading-relaxed text-slate-800 bg-slate-50/50 border border-slate-200 rounded-lg resize-none focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500"
            placeholder="El texto de la traducción combinada aparecerá aquí..."
          />
          <div className="flex items-center justify-between mt-2 text-xs text-slate-400">
            <span>{charCount} caracteres • {wordCount} palabras</span>
            <span>Formato: [Timecode] Actor: Diálogo</span>
          </div>
        </div>

        {/* Right drawer: Spellcheck feedback */}
        {(isChecking || checkDone || issues.length > 0) && (
          <div className="w-80 border-l border-slate-200 p-4 bg-slate-50 overflow-y-auto flex flex-col">
            <div className="flex items-center justify-between mb-3">
              <div className="flex items-center gap-2">
                <AlertCircle className="w-4 h-4 text-indigo-600" />
                <h4 className="font-semibold text-xs text-slate-900 uppercase tracking-wide">
                  Revisión Ortográfica
                </h4>
              </div>
              {issues.length > 0 && (
                <button
                  onClick={handleApplyAllCorrections}
                  className="text-xs text-indigo-600 hover:text-indigo-800 font-medium"
                >
                  Aplicar todo
                </button>
              )}
            </div>

            {isChecking && (
              <div className="py-8 text-center text-slate-500 text-xs">
                <RefreshCw className="w-5 h-5 mx-auto mb-2 text-indigo-600 animate-spin" />
                Analizando con Gemini (acentos, puntuación, dialecto {dialect})...
              </div>
            )}

            {!isChecking && checkDone && issues.length === 0 && (
              <div className="py-8 text-center text-slate-600 text-xs bg-emerald-50/60 rounded-xl p-4 border border-emerald-200">
                <CheckCircle2 className="w-8 h-8 mx-auto mb-2 text-emerald-600" />
                <p className="font-semibold text-emerald-900">¡Texto impecable!</p>
                <p className="text-emerald-700 mt-1">No se han detectado errores de puntuación ni gramática.</p>
              </div>
            )}

            {!isChecking && issues.length > 0 && (
              <div className="space-y-2.5">
                {issues.map((issue, idx) => (
                  <div key={idx} className="p-3 bg-white rounded-lg border border-slate-200 shadow-2xs text-xs space-y-1.5">
                    <div className="flex items-start justify-between gap-2">
                      <span className="line-through text-rose-500 font-mono">{issue.original}</span>
                      <span className="font-bold text-emerald-600 font-mono">➔ {issue.suggestion}</span>
                    </div>
                    <p className="text-slate-500 text-[11px] leading-tight">{issue.reason}</p>
                    <button
                      onClick={() => handleApplyIssue(issue)}
                      className="w-full mt-1 py-1 px-2 text-center text-[11px] font-medium bg-indigo-50 text-indigo-700 hover:bg-indigo-100 rounded transition-colors"
                    >
                      Aplicar sugerencia
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
