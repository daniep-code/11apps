import React, { useState, useRef, useEffect } from 'react';
import { Project, TranslationTask, TranslationRow } from '../types';
import { v4 as uuidv4 } from 'uuid';
import Papa from 'papaparse';
import { generateAlternatives, extractVideoScript } from '../lib/gemini';
import { Upload, Copy, Check, Loader2, FileText, Trash2, MessageSquare, History, Sparkles, CheckCircle2, LayoutList, Columns, Pencil, AlertCircle, X, RefreshCw, Film } from 'lucide-react';
import { FinalTranslationEditor } from './FinalTranslationEditor';
import { VideoProcessingModal } from './VideoProcessingModal';

const COLORS = [
  'bg-rose-100 text-rose-700',
  'bg-sky-100 text-sky-700',
  'bg-emerald-100 text-emerald-700',
  'bg-amber-100 text-amber-700',
  'bg-fuchsia-100 text-fuchsia-700',
  'bg-pink-100 text-pink-700',
  'bg-orange-100 text-orange-700',
  'bg-teal-100 text-teal-700',
];

const escapeRegExp = (string: string) => string.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

function extractSpanishOptions(spanishEntry: string): string[] {
  const clean = spanishEntry.replace(/\(.*?\)/g, '');
  return clean.split(/[\/,]/)
    .map(s => s.trim())
    .filter(s => s.length > 0);
}

function getSpeakerColorClass(speaker: string) {
  let hash = 0;
  for (let i = 0; i < speaker.length; i++) {
    hash = speaker.charCodeAt(i) + ((hash << 5) - hash);
  }
  return COLORS[Math.abs(hash) % COLORS.length];
}

function HighlightedText({ text, terms }: { text: string, terms: { words: string[], color: string }[] }) {
  if (!text) return null;
  
  const allWords = terms.flatMap(t => t.words.map(w => ({ word: w, color: t.color })))
    .filter(w => w.word.length > 0)
    .sort((a, b) => b.word.length - a.word.length);

  if (allWords.length === 0) return <span>{text}</span>;

  const wordsPattern = allWords.map(w => escapeRegExp(w.word)).join('|');
  const lookaroundPattern = new RegExp(`(?<=^|[^a-zA-Z0-9_áéíóúÁÉÍÓÚñÑüÜ])(${wordsPattern})(?=$|[^a-zA-Z0-9_áéíóúÁÉÍÓÚñÑüÜ])`, 'gi');

  const parts = [];
  let lastIndex = 0;
  let match;

  while ((match = lookaroundPattern.exec(text)) !== null) {
    if (match[0].length === 0) {
      lookaroundPattern.lastIndex++;
      continue;
    }
    if (match.index > lastIndex) {
      parts.push({ text: text.substring(lastIndex, match.index), color: null });
    }
    const matchedWord = match[0];
    const termMatch = allWords.find(w => matchedWord.toLowerCase() === w.word.toLowerCase());
    parts.push({ text: matchedWord, color: termMatch ? termMatch.color : null });
    lastIndex = lookaroundPattern.lastIndex;
  }
  if (lastIndex < text.length) {
    parts.push({ text: text.substring(lastIndex), color: null });
  }

  return (
    <>
      {parts.map((part, i) => 
        part.color ? <span key={i} className={`px-1 rounded font-medium ${part.color}`}>{part.text}</span> : <span key={i}>{part.text}</span>
      )}
    </>
  );
}

interface TranslationWorkspaceProps {
  key?: React.Key;
  project: Project;
  isHidden?: boolean;
  onUpdateProject: (project: Project) => void;
  onUpdateProjectFunctional: (id: string, updater: (p: Project) => Project) => void;
  onTaskAdded?: () => void;
}

export function TranslationWorkspace({ project, isHidden = false, onUpdateProject, onUpdateProjectFunctional, onTaskAdded }: TranslationWorkspaceProps) {
  const [activeTaskId, setActiveTaskId] = useState<string | null>(() => {
    const saved = localStorage.getItem(`ttool_active_task_id_${project.id}`);
    if (saved && project.tasks.some(t => t.id === saved)) return saved;
    return project.tasks[0]?.id || null;
  });
  const [isTranslating, setIsTranslating] = useState(false);
  const translatingRef = useRef(false);
  const [isProcessingVideo, setIsProcessingVideo] = useState(false);
  const [processingVideoFile, setProcessingVideoFile] = useState<{ name: string; size?: number } | null>(null);
  const [translationError, setTranslationError] = useState<{ message: string; detail?: string; isQuota?: boolean } | null>(null);
  const [isSimplifiedView, setIsSimplifiedView] = useState(false);
  const [isEditingName, setIsEditingName] = useState(false);
  const [editingNameValue, setEditingNameValue] = useState('');
  const fileInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (activeTaskId) {
      localStorage.setItem(`ttool_active_task_id_${project.id}`, activeTaskId);
    } else {
      localStorage.removeItem(`ttool_active_task_id_${project.id}`);
    }
  }, [activeTaskId, project.id]);

  useEffect(() => {
    if (!project.tasks.find(t => t.id === activeTaskId)) {
      setActiveTaskId(project.tasks[0]?.id || null);
    }
  }, [project.tasks, activeTaskId]);

  const activeTask = project.tasks.find(t => t.id === activeTaskId);

  useEffect(() => {
    setIsEditingName(false);
    setTranslationError(null);
  }, [activeTaskId]);

  useEffect(() => {
    if (!activeTask || translatingRef.current || isTranslating || isProcessingVideo) return;
    
    const needsTranslation = activeTask.rows.some(r => !r.option1);
    if (needsTranslation) {
      generateForTaskData(activeTask.id, activeTask.rows);
    }
  }, [activeTask?.id]);

  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    const isVideo = file.type.startsWith('video/') || /\.(mp4|mov|webm|mkv|avi|m4v)$/i.test(file.name);

    if (isVideo) {
      setIsProcessingVideo(true);
      setProcessingVideoFile({ name: file.name, size: file.size });
      setTranslationError(null);
      onTaskAdded?.();

      const reader = new FileReader();
      reader.onload = async () => {
        try {
          const base64Data = reader.result as string;
          const extractedRows = await extractVideoScript(base64Data, file.type || 'video/mp4', file.name);

          if (!extractedRows || extractedRows.length === 0) {
            setTranslationError({
              message: "No dialogue rows found in the video.",
              detail: "Please verify the video clearly shows the script columns (Source and Dub)."
            });
            return;
          }

          const newRows: TranslationRow[] = extractedRows.map(row => ({
            id: uuidv4(),
            original: row.transcription || '',
            speaker: row.speaker || '',
            timeSource: row.time_source || '',
            timeDub: row.time_dub || '',
            currentTranslation: row.translation || '',
            finalTranslation: row.translation || ''
          }));

          const newTask: TranslationTask = {
            id: uuidv4(),
            name: file.name,
            createdAt: Date.now(),
            rows: newRows
          };

          onUpdateProjectFunctional(project.id, (p) => ({
            ...p,
            tasks: [...p.tasks, newTask]
          }));
          setActiveTaskId(newTask.id);
          onTaskAdded?.();

          generateForTaskData(newTask.id, newRows);
        } catch (error: any) {
          console.error("Video script extraction error:", error);
          setTranslationError({
            message: error?.message || "Failed to extract script from video.",
            detail: error?.detail,
            isQuota: Boolean(error?.isQuota)
          });
        } finally {
          setIsProcessingVideo(false);
          setProcessingVideoFile(null);
        }
      };
      reader.onerror = () => {
        setIsProcessingVideo(false);
        setProcessingVideoFile(null);
        setTranslationError({
          message: "Could not read video file.",
          detail: "Please try selecting the file again."
        });
      };
      reader.readAsDataURL(file);

      if (fileInputRef.current) fileInputRef.current.value = '';
      return;
    }

    // CSV Parsing with UTF-8 BOM normalization and support for 'transcription'/'translation' and 'Source'/'Dub'
    const getCol = (row: any, ...keys: string[]) => {
      for (const k of keys) {
        if (row[k] !== undefined && row[k] !== null && String(row[k]).trim() !== '') {
          return String(row[k]).trim();
        }
        const lower = k.toLowerCase();
        for (const actualKey of Object.keys(row)) {
          const cleanKey = actualKey.replace(/^\uFEFF/, '').trim().toLowerCase();
          if (cleanKey === lower && row[actualKey] !== undefined && row[actualKey] !== null) {
            const val = String(row[actualKey]).trim();
            if (val !== '') return val;
          }
        }
      }
      return '';
    };

    setTranslationError(null);
    Papa.parse(file, {
      header: true,
      skipEmptyLines: true,
      complete: (results) => {
        const data = (results.data || []) as any[];
        const newRows: TranslationRow[] = data
          .filter(row => getCol(row, 'transcription', 'source', 'original', 'text', 'english', 'en'))
          .map(row => {
            const orig = getCol(row, 'transcription', 'source', 'original', 'text', 'english', 'en');
            const trans = getCol(row, 'translation', 'dub', 'target', 'spanish', 'es');
            return {
              id: uuidv4(),
              original: orig,
              speaker: getCol(row, 'speaker', 'character'),
              timeSource: getCol(row, 'time_source', 'timeSource', 'time', 'start'),
              timeDub: getCol(row, 'time_dub', 'timeDub'),
              currentTranslation: trans,
              finalTranslation: trans
            };
          });

        if (newRows.length === 0) {
          onTaskAdded?.();
          setTranslationError({
            message: "No valid rows found in CSV file.",
            detail: "Ensure the CSV has 'transcription' (or 'Source') and 'translation' (or 'Dub') columns."
          });
          return;
        }

        const newTask: TranslationTask = {
          id: uuidv4(),
          name: file.name,
          createdAt: Date.now(),
          rows: newRows
        };

        onUpdateProjectFunctional(project.id, (p) => ({
          ...p,
          tasks: [...p.tasks, newTask]
        }));
        setActiveTaskId(newTask.id);
        onTaskAdded?.();

        generateForTaskData(newTask.id, newRows);
      },
      error: (err) => {
        console.error("CSV parse error:", err);
        onTaskAdded?.();
        setTranslationError({
          message: "Failed to parse CSV file.",
          detail: err?.message || "Invalid CSV format"
        });
      }
    });
    
    if (fileInputRef.current) fileInputRef.current.value = '';
  };

  const updateRow = (rowId: string, updates: Partial<TranslationRow>) => {
    if (!activeTask) return;
    onUpdateProjectFunctional(project.id, (p) => {
      const tIdx = p.tasks.findIndex(t => t.id === activeTask.id);
      if (tIdx === -1) return p;
      const newTasks = [...p.tasks];
      const newRows = newTasks[tIdx].rows.map(r => r.id === rowId ? { ...r, ...updates } : r);
      newTasks[tIdx] = { ...newTasks[tIdx], rows: newRows };
      return { ...p, tasks: newTasks };
    });
  };

  const generateForTaskData = async (taskId: string, rowsToProcess: TranslationRow[]) => {
    if (translatingRef.current || isTranslating) return;
    const pendingRows = rowsToProcess.filter(r => !r.option1);

    if (pendingRows.length === 0) {
      return;
    }

    translatingRef.current = true;
    setIsTranslating(true);
    setTranslationError(null);
    const chunkSize = 10;

    try {
      for (let i = 0; i < pendingRows.length; i += chunkSize) {
        const chunk = pendingRows.slice(i, i + chunkSize);
        if (chunk.length === 0) continue;

        onUpdateProjectFunctional(project.id, (p) => {
          const tIdx = p.tasks.findIndex(t => t.id === taskId);
          if (tIdx === -1) return p;
          const newTasks = [...p.tasks];
          const newRows = [...newTasks[tIdx].rows];
          chunk.forEach(r => {
            const rIdx = newRows.findIndex(nr => nr.id === r.id);
            if (rIdx !== -1) newRows[rIdx] = { ...newRows[rIdx], isTranslating: true };
          });
          newTasks[tIdx] = { ...newTasks[tIdx], rows: newRows };
          return { ...p, tasks: newTasks };
        });

        const payload = chunk.map(r => ({ id: r.id, original: r.original, current: r.currentTranslation }));
        const results = await generateAlternatives(payload, {
          description: project.description,
          dialect: project.dialect,
          glossary: project.glossary
        });

        onUpdateProjectFunctional(project.id, (p) => {
          const tIdx = p.tasks.findIndex(t => t.id === taskId);
          if (tIdx === -1) return p;
          const newTasks = [...p.tasks];
          const newRows = [...newTasks[tIdx].rows];
          results.forEach((res: any, idx: number) => {
            let rIdx = newRows.findIndex(nr => nr.id === res.id);
            if (rIdx === -1 && chunk[idx]) {
              rIdx = newRows.findIndex(nr => nr.id === chunk[idx].id);
            }
            if (rIdx !== -1) {
              newRows[rIdx] = {
                ...newRows[rIdx],
                option1: res.option1,
                option2: res.option2,
                option3: res.option3,
                isTranslating: false
              };
            }
          });
          newTasks[tIdx] = { ...newTasks[tIdx], rows: newRows };
          return { ...p, tasks: newTasks };
        });
      }
    } catch (error: any) {
      console.error("Translation error:", error);
      const isQuota = Boolean(error?.isQuota || error?.status === 429 || error?.message?.includes("quota") || error?.message?.includes("RESOURCE_EXHAUSTED"));
      const isHighDemand = Boolean(error?.status === 503 || error?.message?.includes("demand"));

      let message = "Failed to generate alternatives with AI.";
      if (isQuota) {
        message = "Rate limit reached for the Gemini API.";
      } else if (isHighDemand) {
        message = "High temporary demand on the AI servers.";
      } else if (error?.message) {
        message = error.message;
      }

      setTranslationError({
        message,
        detail: error?.detail || (error?.status ? `HTTP ${error.status}: ${error.message}` : error?.message),
        isQuota
      });
      onUpdateProjectFunctional(project.id, (p) => {
        const tIdx = p.tasks.findIndex(t => t.id === taskId);
        if (tIdx === -1) return p;
        const newTasks = [...p.tasks];
        const newRows = newTasks[tIdx].rows.map(r => ({ ...r, isTranslating: false }));
        newTasks[tIdx] = { ...newTasks[tIdx], rows: newRows };
        return { ...p, tasks: newTasks };
      });
    } finally {
      translatingRef.current = false;
      setIsTranslating(false);
    }
  };

  const handleCopy = async (text: string, id: string) => {
    try {
      if (navigator?.clipboard?.writeText) {
        await navigator.clipboard.writeText(text);
        updateRow(id, { isCopied: true });
        return;
      }
      throw new Error("Clipboard API not available");
    } catch (err) {
      const textArea = document.createElement("textarea");
      textArea.value = text;
      textArea.style.position = "fixed";
      textArea.style.left = "-999999px";
      textArea.style.top = "-999999px";
      document.body.appendChild(textArea);
      textArea.focus();
      textArea.select();
      try {
        document.execCommand('copy');
        updateRow(id, { isCopied: true });
      } catch (e) {
        console.error('Fallback copy failed', e);
      }
      textArea.remove();
    }
  };

  const deleteTask = (id: string) => {
    const updatedTasks = project.tasks.filter(t => t.id !== id);
    onUpdateProject({ ...project, tasks: updatedTasks });
    if (activeTaskId === id) {
      setActiveTaskId(updatedTasks[0]?.id || null);
    }
  };

  const handleRenameSubmit = () => {
    if (!activeTask) return;
    onUpdateProjectFunctional(project.id, (p) => {
      const tIdx = p.tasks.findIndex(t => t.id === activeTask.id);
      if (tIdx === -1) return p;
      const newTasks = [...p.tasks];
      newTasks[tIdx] = { ...newTasks[tIdx], customName: editingNameValue.trim() || undefined };
      return { ...p, tasks: newTasks };
    });
    setIsEditingName(false);
  };

  return (
    <>
      <input
        id="hidden-file-upload"
        type="file"
        accept=".csv,video/*,.mp4,.mov,.webm,.mkv"
        className="sr-only"
        ref={fileInputRef}
        onChange={handleFileUpload}
      />
      <div className={isHidden ? 'hidden' : 'flex flex-col h-full max-w-[1152px] w-full mx-auto'}>
      <VideoProcessingModal
        isOpen={isProcessingVideo}
        fileName={processingVideoFile?.name || 'video.mp4'}
        fileSize={processingVideoFile?.size}
      />
      <div className="flex items-center justify-between mb-6 shrink-0">
        <div className="flex items-center gap-4">
          <h2 className="text-2xl font-bold text-slate-900">Translations</h2>
          <div className="flex items-center gap-2">
            {isEditingName && activeTask ? (
              <input
                type="text"
                value={editingNameValue}
                onChange={(e) => setEditingNameValue(e.target.value)}
                onBlur={handleRenameSubmit}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') handleRenameSubmit();
                  if (e.key === 'Escape') setIsEditingName(false);
                }}
                autoFocus
                className="px-3 py-1.5 border border-indigo-500 rounded-md text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500 w-64"
              />
            ) : (
              <select
                value={activeTaskId || ''}
                onChange={(e) => setActiveTaskId(e.target.value)}
                className="px-3 py-1.5 border border-slate-300 rounded-md text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"
              >
                <option value="" disabled>Select a file</option>
                {project.tasks.map(t => (
                  <option key={t.id} value={t.id}>{t.customName || t.name}</option>
                ))}
              </select>
            )}
            {activeTaskId && !isEditingName && (
              <button
                onClick={() => {
                  setEditingNameValue(activeTask?.customName || activeTask?.name || '');
                  setIsEditingName(true);
                }}
                className="p-1.5 text-slate-400 hover:text-indigo-600 transition-colors"
                title="Rename translation"
              >
                <Pencil className="w-4 h-4" />
              </button>
            )}
            {activeTaskId && (
              <button
                onClick={() => deleteTask(activeTaskId)}
                className="p-1.5 text-slate-400 hover:text-red-500 transition-colors"
                title="Delete file"
              >
                <Trash2 className="w-4 h-4" />
              </button>
            )}
          </div>
        </div>
        
        <div className="flex items-center gap-3">
          {isProcessingVideo ? (
            <div className="flex items-center gap-2 px-3 py-1.5 bg-indigo-50 border border-indigo-200 text-indigo-700 text-xs font-semibold rounded-md shadow-xs animate-pulse">
              <Loader2 className="w-3.5 h-3.5 text-indigo-600 animate-spin" />
              <span>Processing video script...</span>
            </div>
          ) : activeTask && (
            <>
              {isTranslating ? (
                <div className="flex items-center gap-1.5 px-3 py-1.5 bg-indigo-50 border border-indigo-200 text-indigo-700 text-xs font-semibold rounded-md shadow-xs">
                  <Loader2 className="w-3.5 h-3.5 animate-spin text-indigo-600" />
                  <span>Generating options...</span>
                </div>
              ) : activeTask.rows.some(r => !r.option1) ? (
                <button
                  onClick={() => generateForTaskData(activeTask.id, activeTask.rows)}
                  className="flex items-center gap-1.5 px-3 py-1.5 bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-semibold rounded-md shadow-sm transition-colors"
                  title="Generate alternative dubbing translations for pending lines"
                >
                  <Sparkles className="w-3.5 h-3.5" />
                  <span>Generate options ({activeTask.rows.filter(r => !r.option1).length})</span>
                </button>
              ) : null}

              <div className="flex items-center bg-slate-200 p-1 rounded-lg">
                <button
                  onClick={() => setIsSimplifiedView(false)}
                  className={`flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-md transition-colors ${!isSimplifiedView ? 'bg-white text-indigo-600 shadow-sm' : 'text-slate-500 hover:text-slate-700'}`}
                >
                  <Columns className="w-3.5 h-3.5" /> Edit View
                </button>
                <button
                  onClick={() => setIsSimplifiedView(true)}
                  className={`flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-md transition-colors ${isSimplifiedView ? 'bg-white text-indigo-600 shadow-sm' : 'text-slate-500 hover:text-slate-700'}`}
                >
                  <LayoutList className="w-3.5 h-3.5" /> Simplified
                </button>
              </div>
            </>
          )}
        </div>
      </div>

      {isProcessingVideo && (
        <div className="mb-4 p-4 bg-indigo-50 border border-indigo-200 rounded-xl text-indigo-900 shadow-xs flex items-center justify-between">
          <div className="flex items-center gap-3">
            <Loader2 className="w-5 h-5 animate-spin text-indigo-600 shrink-0" />
            <div>
              <p className="font-semibold text-sm">Processing video script...</p>
              <p className="text-xs text-indigo-700">Reading Source (English) and Dub (Spanish) script dialogue and timestamps from video.</p>
            </div>
          </div>
        </div>
      )}

      {translationError && (
        <div className="mb-4 p-4 bg-rose-50 border border-rose-200 rounded-xl text-rose-800 shadow-xs">
          <div className="flex items-start justify-between gap-3">
            <div className="flex items-start gap-2.5">
              <AlertCircle className="w-5 h-5 text-rose-600 shrink-0 mt-0.5" />
              <div>
                <p className="font-semibold text-sm text-rose-900">{translationError.message}</p>
                {translationError.detail && (
                  <p className="mt-1 text-xs text-rose-700 bg-rose-100/70 p-2 rounded border border-rose-200 font-mono break-all max-w-2xl">
                    <span className="font-semibold">Detail:</span> {translationError.detail}
                  </p>
                )}
                {translationError.isQuota && (
                  <p className="mt-1.5 text-xs text-rose-600">
                    Please wait a few seconds for the rate limit to reset and click "Retry".
                  </p>
                )}
              </div>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              {activeTask && (
                <button
                  onClick={() => {
                    setTranslationError(null);
                    generateForTaskData(activeTask.id, activeTask.rows);
                  }}
                  className="flex items-center gap-1.5 px-3 py-1.5 bg-rose-600 text-white rounded-md text-xs font-semibold hover:bg-rose-700 transition-colors shadow-xs"
                >
                  <RefreshCw className="w-3.5 h-3.5" />
                  Retry
                </button>
              )}
              <button
                onClick={() => setTranslationError(null)}
                className="p-1 text-rose-400 hover:text-rose-700 transition-colors rounded"
                title="Dismiss alert"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          </div>
        </div>
      )}

      {activeTask ? (
        <div className={`flex-1 overflow-y-auto pr-2 pb-20 ${isSimplifiedView ? 'space-y-2' : 'space-y-6'}`}>
          {activeTask.rows.map((row) => {
            // Find glossary terms for this row
            const rowGlossaryTerms = project.glossary.filter(term => {
              if (!term.english) return false;
              const pattern = new RegExp(`(?<=^|[^a-zA-Z0-9_áéíóúÁÉÍÓÚñÑüÜ])(${escapeRegExp(term.english)})(?=$|[^a-zA-Z0-9_áéíóúÁÉÍÓÚñÑüÜ])`, 'gi');
              return pattern.test(row.original);
            });

            const activeTerms = rowGlossaryTerms.map((term, index) => ({
              ...term,
              color: COLORS[index % COLORS.length]
            }));

            const englishHighlightTerms = activeTerms.map(t => ({
              words: [t.english],
              color: t.color
            }));

            const spanishHighlightTerms = activeTerms.map(t => ({
              words: extractSpanishOptions(t.spanish),
              color: t.color
            }));

            if (isSimplifiedView) {
              return (
                <div key={row.id} className="bg-white border border-slate-200 rounded-lg shadow-sm p-3 hover:border-indigo-200 transition-colors">
                  {(row.speaker || row.timeSource) && (
                    <div className="mb-1 flex items-center justify-between">
                      {row.speaker && (
                        <span className={`inline-block px-1.5 py-0.5 rounded text-[10px] font-bold uppercase tracking-wider ${getSpeakerColorClass(row.speaker)}`}>
                          {row.speaker}
                        </span>
                      )}
                      {row.timeSource && (
                        <span className="text-[11px] font-mono text-slate-400">
                          {row.timeSource}
                        </span>
                      )}
                    </div>
                  )}
                  <div className="flex gap-4 items-start">
                    <div className="flex-1">
                      <p className="text-sm text-slate-700 leading-relaxed">
                        <HighlightedText text={row.original} terms={englishHighlightTerms} />
                      </p>
                    </div>
                    <div className="flex-1 flex gap-2">
                      <textarea
                        value={row.finalTranslation}
                        onChange={(e) => updateRow(row.id, { finalTranslation: e.target.value, isCopied: false })}
                        className="flex-1 min-h-[2.5rem] p-2 text-sm text-slate-800 border border-slate-200 rounded-md focus:outline-none focus:border-emerald-500 focus:ring-1 focus:ring-emerald-500 resize-y bg-slate-50"
                        rows={2}
                        placeholder="Final translation..."
                      />
                      {row.finalTranslation !== row.currentTranslation && (
                        <button
                          onClick={() => handleCopy(row.finalTranslation, row.id)}
                          className={`group shrink-0 flex items-center justify-center w-10 h-10 border border-slate-200 rounded-md transition-colors ${row.isCopied ? 'bg-slate-50 text-emerald-600' : 'bg-white text-slate-600 hover:bg-slate-50 hover:text-emerald-600'}`}
                          title="Copy translation"
                        >
                          {row.isCopied ? (
                            <>
                              <Check className="w-4 h-4 text-emerald-600 group-hover:hidden" />
                              <Copy className="w-4 h-4 text-emerald-600 hidden group-hover:block" />
                            </>
                          ) : (
                            <Copy className="w-4 h-4" />
                          )}
                        </button>
                      )}
                    </div>
                  </div>
                </div>
              );
            }

            return (
              <div key={row.id} className="bg-white border border-slate-200 rounded-xl shadow-sm overflow-hidden">
                {activeTerms.length > 0 && (
                  <div className="px-4 py-3 bg-white border-b border-slate-200 flex items-start gap-3">
                    <span className="text-xs font-semibold text-indigo-800 uppercase tracking-wider shrink-0 pt-0.5">Detected glossary:</span>
                    <div className="flex flex-wrap gap-y-2 gap-x-4">
                      {activeTerms.map(t => (
                        <div key={t.id} className="flex items-center gap-1.5 text-xs">
                          <span className={`px-1.5 py-0.5 rounded font-medium ${t.color}`}>{t.english}</span>
                          <span className="text-slate-400">→</span>
                          <span className={`px-1.5 py-0.5 rounded font-medium ${t.color}`}>{t.spanish}</span>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
                
                <div className="p-4 grid grid-cols-1 lg:grid-cols-2 gap-4">
                  {/* Original (Inglés) */}
                  <div className="bg-slate-50 rounded-xl p-4 border border-slate-200">
                    <div className="flex items-center gap-2 mb-3">
                      <MessageSquare className="w-4 h-4 text-slate-500" />
                      <span className="text-xs font-bold text-slate-600 uppercase tracking-wider">Original (Source)</span>
                      <div className="ml-auto flex items-center gap-2">
                        {row.timeSource && (
                          <span className="text-[11px] font-mono text-slate-400">
                            {row.timeSource}
                          </span>
                        )}
                        {row.speaker && (
                          <span className={`px-1.5 py-0.5 rounded text-[10px] font-bold uppercase tracking-wider ${getSpeakerColorClass(row.speaker)}`}>
                            {row.speaker}
                          </span>
                        )}
                      </div>
                    </div>
                    <p className="text-slate-900 font-medium leading-relaxed">
                      <HighlightedText text={row.original} terms={englishHighlightTerms} />
                    </p>
                  </div>

                  {/* Original Translation */}
                  <div className="bg-amber-50/40 rounded-xl p-4 border border-amber-200/60">
                    <div className="flex items-center justify-between mb-3">
                      <div className="flex items-center gap-2">
                        <History className="w-4 h-4 text-amber-600" />
                        <span className="text-xs font-bold text-amber-700 uppercase tracking-wider">Original Translation (Dub)</span>
                      </div>
                      {row.timeDub && (
                        <span className="text-[11px] font-mono text-amber-700/80">
                          {row.timeDub}
                        </span>
                      )}
                    </div>
                    <p className="text-slate-800 leading-relaxed">
                      <HighlightedText text={row.currentTranslation} terms={spanishHighlightTerms} />
                    </p>
                  </div>

                  {/* Opciones IA */}
                  <div className="bg-indigo-50/40 rounded-xl p-4 border border-indigo-200/60 flex flex-col">
                    <div className="flex items-center justify-between mb-3">
                      <div className="flex items-center gap-2">
                        <Sparkles className="w-4 h-4 text-indigo-600" />
                        <span className="text-xs font-bold text-indigo-700 uppercase tracking-wider">AI Options</span>
                      </div>
                      {!row.option1 && !row.isTranslating && !isTranslating && (
                        <button
                          onClick={() => generateForTaskData(activeTask.id, [row])}
                          className="text-[11px] font-semibold text-indigo-600 hover:text-indigo-800 transition-colors"
                          title="Generar opciones para esta línea"
                        >
                          Generar
                        </button>
                      )}
                    </div>
                    
                    {row.isTranslating ? (
                      <div className="flex-1 flex flex-col items-center justify-center gap-3 text-indigo-500 text-sm py-8">
                        <Loader2 className="w-6 h-6 animate-spin text-indigo-600" />
                        <span className="font-medium text-xs">Generando opciones...</span>
                      </div>
                    ) : row.option1 ? (
                      <div className="space-y-2.5">
                        {[row.option1, row.option2, row.option3].map((opt, i) => (
                          <div 
                            key={i} 
                            className="group relative bg-white border border-indigo-100 p-3 rounded-lg shadow-sm hover:border-indigo-400 hover:shadow-md transition-all"
                          >
                            <p className="text-sm text-slate-700 leading-relaxed pr-16">
                              <HighlightedText text={opt || ''} terms={spanishHighlightTerms} />
                            </p>
                            <div className="absolute right-3 top-1/2 -translate-y-1/2">
                              <button 
                                onClick={() => updateRow(row.id, { finalTranslation: opt || '', isCopied: false })}
                                className="px-2.5 py-1 bg-indigo-100 text-indigo-700 text-[10px] font-bold rounded-md opacity-0 group-hover:opacity-100 transition-opacity hover:bg-indigo-200"
                              >
                                USE
                              </button>
                            </div>
                          </div>
                        ))}
                      </div>
                    ) : isTranslating ? (
                      <div className="flex-1 flex flex-col items-center justify-center gap-3 text-slate-400 text-sm py-8">
                        <Loader2 className="w-5 h-5 animate-spin text-indigo-400" />
                        <span className="text-xs">Queued for translation...</span>
                      </div>
                    ) : (
                      <div className="flex-1 flex flex-col items-center justify-center gap-2.5 text-slate-400 text-sm py-6 bg-white/60 rounded-lg border border-dashed border-indigo-200/80">
                        <span className="text-xs text-slate-500 font-medium">No options generated</span>
                        <button
                          onClick={() => generateForTaskData(activeTask.id, [row])}
                          className="flex items-center gap-1.5 px-3 py-1.5 bg-white text-indigo-700 hover:bg-indigo-50 border border-indigo-200 rounded-md text-xs font-semibold shadow-xs transition-colors"
                        >
                          <Sparkles className="w-3.5 h-3.5 text-indigo-600" />
                          Generate options
                        </button>
                      </div>
                    )}
                  </div>

                  {/* Final Translation */}
                  <FinalTranslationEditor
                    text={row.finalTranslation}
                    originalTranslation={row.currentTranslation}
                    onChange={(newText) => updateRow(row.id, { finalTranslation: newText, isCopied: false })}
                    onCopy={() => handleCopy(row.finalTranslation, row.id)}
                    copied={row.isCopied || false}
                    dialect={project.dialect}
                  />
                </div>
              </div>
            );
          })}
        </div>
      ) : isProcessingVideo ? (
        <div className="flex-1 flex flex-col items-center justify-center border-2 border-dashed border-indigo-200 rounded-xl bg-indigo-50/40 text-center p-8">
          <Loader2 className="w-12 h-12 text-indigo-600 animate-spin mb-4" />
          <h3 className="text-lg font-medium text-slate-900 mb-1">Processing video script</h3>
          <p className="text-slate-500 max-w-sm">Extracting dialogue, speakers, and timestamps from the video script columns...</p>
        </div>
      ) : (
        <div className="flex-1 flex flex-col items-center justify-center border-2 border-dashed border-slate-300 rounded-xl bg-slate-50 text-center p-8">
          <FileText className="w-12 h-12 text-slate-400 mb-4" />
          <h3 className="text-lg font-medium text-slate-900 mb-1">No file selected</h3>
          <p className="text-slate-500 max-w-sm">Upload a CSV or Video file with script columns (Source and Dub / Transcription and Translation) to automatically generate alternatives.</p>
          <button
            onClick={() => fileInputRef.current?.click()}
            className="mt-6 flex items-center gap-2 px-4 py-2 bg-indigo-600 text-white rounded-md text-sm font-medium hover:bg-indigo-700 transition-colors"
          >
            <Upload className="w-4 h-4" /> New translation
          </button>
        </div>
      )}
      </div>
    </>
  );
}
