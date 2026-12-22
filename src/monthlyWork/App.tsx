import React, { useState, useEffect, useRef, useCallback } from 'react';
import { v4 as uuidv4 } from 'uuid';
import {
  FileText,
  Download,
  Copy,
  Check,
  Loader2,
  RefreshCw,
  Trash2,
  Pencil,
  Plus,
  AlertCircle,
  CheckCircle2,
  X,
  RotateCcw,
  ArrowUp,
  ArrowDown,
} from 'lucide-react';
import {
  DEFAULT_CALL_LANGUAGE,
  DURATION_PRESETS,
  OTHER_CALL_LANGUAGES,
  PRIMARY_CALL_LANGUAGES,
  getCallLanguageOption,
  type DurationRangePreset,
  type FirstSpeakerOption,
  type GeneratedCall,
  type MonthlyWorkDraft,
  type SpeakerRole,
} from './types';
import {
  downloadDocxFile,
  formatDocumentAsPlainText,
  getCallHeading,
  getSpeakerPrefix,
} from './lib/googleDocs';
import {
  formatDurationSeconds,
  parseDurationToSeconds,
  pickSingleRandomDuration,
  planRandomCallDurations,
} from './lib/durationPlanner';
import {
  pickSingleRandomName,
  planRandomCallNames,
} from './lib/namePlanner';
import { authFetch } from '../lib/authFetch';

const DRAFT_STORAGE_KEY = 'monthlyWork_draft_v1';

const DEFAULT_DRAFT: MonthlyWorkDraft = {
  title: '',
  description: '',
  prompt: '',
  language: DEFAULT_CALL_LANGUAGE,
  callCount: 3,
  durationPreset: 'medium',
  customMinMinutes: 3,
  customMaxMinutes: 6,
  firstSpeaker: 'agent',
  calls: [],
};

function loadInitialDraft(): MonthlyWorkDraft {
  try {
    const raw = localStorage.getItem(DRAFT_STORAGE_KEY);
    if (!raw) return DEFAULT_DRAFT;
    const parsed = JSON.parse(raw);
    return {
      ...DEFAULT_DRAFT,
      ...parsed,
      language: typeof parsed?.language === 'string' && parsed.language ? parsed.language : DEFAULT_CALL_LANGUAGE,
      calls: Array.isArray(parsed?.calls) ? parsed.calls : [],
    };
  } catch {
    return DEFAULT_DRAFT;
  }
}

export default function MonthlyWorkApp() {
  const [draft, setDraft] = useState<MonthlyWorkDraft>(loadInitialDraft);

  // Generation state
  const [isGenerating, setIsGenerating] = useState(false);
  const [regeneratingCallId, setRegeneratingCallId] = useState<string | null>(null);
  const [generationProgress, setGenerationProgress] = useState<{ current: number; total: number } | null>(null);
  const abortControllerRef = useRef<AbortController | null>(null);

  // Editing & append state
  const [editingCallId, setEditingCallId] = useState<string | null>(null);
  const [appendCount, setAppendCount] = useState<number>(1);

  // Export state
  const [isDownloadingDocx, setIsDownloadingDocx] = useState(false);
  const [copiedText, setCopiedText] = useState(false);

  // Modals & banners
  const [showResetModal, setShowResetModal] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [successBanner, setSuccessBanner] = useState<string | null>(null);

  // Preview scroll state for floating top/bottom button
  const previewScrollRef = useRef<HTMLElement | null>(null);
  const [scrollState, setScrollState] = useState({
    canScroll: false,
    isAtTop: true,
    isAtBottom: false,
  });

  const updateScrollState = useCallback(() => {
    const el = previewScrollRef.current;
    if (!el) return;
    const maxScroll = el.scrollHeight - el.clientHeight;
    const canScroll = maxScroll > 48;
    const isAtTop = el.scrollTop <= 24;
    const isAtBottom = maxScroll - el.scrollTop <= 24;
    setScrollState((prev) =>
      prev.canScroll === canScroll && prev.isAtTop === isAtTop && prev.isAtBottom === isAtBottom
        ? prev
        : { canScroll, isAtTop, isAtBottom }
    );
  }, []);

  const handleScrollToTop = () => {
    const el = previewScrollRef.current;
    if (!el) return;
    el.scrollTop = 0;
    updateScrollState();
  };

  const handleScrollToBottom = () => {
    const el = previewScrollRef.current;
    if (!el) return;
    el.scrollTop = el.scrollHeight;
    updateScrollState();
  };

  useEffect(() => {
    try {
      localStorage.setItem(DRAFT_STORAGE_KEY, JSON.stringify(draft));
    } catch (err) {
      console.warn('Could not persist Monthly Work draft locally:', err);
    }
  }, [draft]);

  const getActiveDurationBounds = (): { minMinutes: number; maxMinutes: number } => {
    if (draft.durationPreset === 'custom') {
      const min = Math.max(0.5, Number(draft.customMinMinutes) || 1);
      const max = Math.max(min, Number(draft.customMaxMinutes) || min + 1);
      return { minMinutes: min, maxMinutes: max };
    }
    const preset = DURATION_PRESETS.find(p => p.id === draft.durationPreset) || DURATION_PRESETS[1];
    return { minMinutes: preset.minMinutes, maxMinutes: preset.maxMinutes };
  };

  const updateField = <K extends keyof MonthlyWorkDraft>(key: K, value: MonthlyWorkDraft[K]) => {
    setDraft(prev => ({ ...prev, [key]: value }));
  };

  const getExistingCallDurationSeconds = (calls: GeneratedCall[]): number[] => {
    const result: number[] = [];
    for (const c of calls) {
      if (typeof c.targetDurationSeconds === 'number' && Number.isFinite(c.targetDurationSeconds)) {
        result.push(c.targetDurationSeconds);
        continue;
      }
      const parsed = parseDurationToSeconds(c.estimatedDuration);
      if (parsed !== null) {
        result.push(parsed);
      }
    }
    return result;
  };

  const fetchBatchCalls = async (params: {
    startNumber: number;
    batchCount: number;
    totalCalls: number;
    existingPersonNames: string[];
    targetDurationSeconds?: number;
    targetPersonName?: string;
    signal?: AbortSignal;
  }): Promise<GeneratedCall[]> => {
    const { minMinutes, maxMinutes } = getActiveDurationBounds();
    const langOption = getCallLanguageOption(draft.language);
    const res = await authFetch('/api/monthly-work/generate-calls', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      signal: params.signal,
      body: JSON.stringify({
        documentTitle: draft.title.trim(),
        documentDescription: draft.description.trim(),
        prompt: draft.prompt.trim(),
        language: langOption.code,
        languageLabel: langOption.label,
        languageDirective: langOption.promptDirective,
        startNumber: params.startNumber,
        batchCount: params.batchCount,
        totalCalls: params.totalCalls,
        minMinutes,
        maxMinutes,
        targetDurationSeconds: params.targetDurationSeconds,
        targetPersonName: params.targetPersonName,
        firstSpeaker: draft.firstSpeaker,
        existingPersonNames: params.existingPersonNames,
      }),
    });

    const data = await res.json().catch(() => null);
    if (!res.ok) {
      throw new Error(data?.error || `Server error (${res.status})`);
    }

    if (!data?.calls || !Array.isArray(data.calls)) {
      throw new Error('The server response did not contain valid transcripts.');
    }

    return data.calls.map((c: any, idx: number) => ({
      id: uuidv4(),
      callNumber: params.startNumber + idx,
      personName: String(
        c.personName || params.targetPersonName || `${langOption.defaultPersonLabel} ${params.startNumber + idx}`
      ).trim(),
      estimatedDuration: String(
        c.estimatedDuration ||
          (params.targetDurationSeconds
            ? formatDurationSeconds(params.targetDurationSeconds)
            : `${minMinutes}-${maxMinutes} min`)
      ),
      targetDurationSeconds:
        typeof c.targetDurationSeconds === 'number'
          ? c.targetDurationSeconds
          : params.targetDurationSeconds,
      language: langOption.code,
      lines: (Array.isArray(c.lines) ? c.lines : []).map((l: any) => ({
        id: uuidv4(),
        speakerRole: (l.speakerRole === 'agent' ? 'agent' : 'person') as SpeakerRole,
        text: String(l.text || '').trim(),
      })).filter((l: { text: string }) => l.text.length > 0),
    }));
  };

  const handleGenerateAllCalls = async () => {
    if (!draft.prompt.trim()) {
      setErrorMessage('Enter a prompt describing how you want the calls to be generated.');
      return;
    }

    setErrorMessage(null);
    setSuccessBanner(null);
    setEditingCallId(null);
    setIsGenerating(true);

    const controller = new AbortController();
    abortControllerRef.current = controller;

    const total = Math.max(1, Math.min(20, Number(draft.callCount) || 1));
    const { minMinutes, maxMinutes } = getActiveDurationBounds();
    const plannedDurations = planRandomCallDurations(total, minMinutes, maxMinutes);
    const plannedNames = planRandomCallNames(total, draft.language);
    // Generate 1 call per request with gemini-3.1-flash-lite for fast progressive rendering and zero truncation
    const batchSize = 1;

    const accumulatedCalls: GeneratedCall[] = [];
    setDraft(prev => ({ ...prev, calls: [] }));
    setGenerationProgress({ current: 0, total });

    try {
      let generated = 0;
      while (generated < total) {
        if (controller.signal.aborted) break;
        const countNow = Math.min(batchSize, total - generated);
        setGenerationProgress({ current: generated + 1, total });

        const batchCalls = await fetchBatchCalls({
          startNumber: generated + 1,
          batchCount: countNow,
          totalCalls: total,
          existingPersonNames: accumulatedCalls.map(c => c.personName),
          targetDurationSeconds: plannedDurations[generated],
          targetPersonName: plannedNames[generated],
          signal: controller.signal,
        });

        accumulatedCalls.push(...batchCalls);
        generated = accumulatedCalls.length;
        setDraft(prev => ({ ...prev, calls: [...accumulatedCalls] }));
      }
    } catch (err: any) {
      if (err?.name !== 'AbortError') {
        setErrorMessage(err?.message || 'An error occurred while generating the calls.');
      }
    } finally {
      abortControllerRef.current = null;
      setIsGenerating(false);
      setGenerationProgress(null);
    }
  };

  const handleCancelGeneration = () => {
    abortControllerRef.current?.abort();
  };

  const handleRegenerateSingleCall = async (callId: string) => {
    if (!draft.prompt.trim()) {
      setErrorMessage('Enter a prompt before regenerating a call.');
      return;
    }
    const idx = draft.calls.findIndex(c => c.id === callId);
    if (idx === -1) return;

    setErrorMessage(null);
    setRegeneratingCallId(callId);
    try {
      const { minMinutes, maxMinutes } = getActiveDurationBounds();
      const allNames = draft.calls.map(c => c.personName);
      const otherNames = draft.calls.filter(c => c.id !== callId).map(c => c.personName);
      const existingDurations = getExistingCallDurationSeconds(draft.calls);
      const targetDurationSeconds = pickSingleRandomDuration(minMinutes, maxMinutes, existingDurations);
      const targetPersonName = pickSingleRandomName(idx, allNames, draft.language);

      const [newCall] = await fetchBatchCalls({
        startNumber: idx + 1,
        batchCount: 1,
        totalCalls: draft.calls.length,
        existingPersonNames: otherNames,
        targetDurationSeconds,
        targetPersonName,
      });
      if (newCall) {
        setDraft(prev => ({
          ...prev,
          calls: prev.calls.map(c => (c.id === callId ? { ...newCall, id: callId } : c)),
        }));
      }
    } catch (err: any) {
      setErrorMessage(err?.message || 'Could not regenerate this call.');
    } finally {
      setRegeneratingCallId(null);
    }
  };

  const handleAppendCalls = async (requestedCount: number = appendCount) => {
    if (!draft.prompt.trim()) {
      setErrorMessage('Enter a prompt to generate additional calls.');
      return;
    }

    const countToAdd = Math.max(1, Math.min(20, Math.floor(Number(requestedCount) || 1)));
    setErrorMessage(null);
    setSuccessBanner(null);
    setEditingCallId(null);
    setIsGenerating(true);

    const controller = new AbortController();
    abortControllerRef.current = controller;

    const accumulatedCalls: GeneratedCall[] = [...draft.calls];
    const startFrom = accumulatedCalls.length;
    const targetTotal = startFrom + countToAdd;
    const { minMinutes, maxMinutes } = getActiveDurationBounds();
    const plannedDurations = planRandomCallDurations(
      countToAdd,
      minMinutes,
      maxMinutes,
      getExistingCallDurationSeconds(accumulatedCalls)
    );
    const plannedNames = planRandomCallNames(
      countToAdd,
      draft.language,
      accumulatedCalls.map(c => c.personName)
    );

    try {
      for (let i = 0; i < countToAdd; i++) {
        if (controller.signal.aborted) break;
        const nextNumber = startFrom + i + 1;
        setGenerationProgress({ current: nextNumber, total: targetTotal });

        const batchCalls = await fetchBatchCalls({
          startNumber: nextNumber,
          batchCount: 1,
          totalCalls: targetTotal,
          existingPersonNames: accumulatedCalls.map(c => c.personName),
          targetDurationSeconds: plannedDurations[i],
          targetPersonName: plannedNames[i],
          signal: controller.signal,
        });

        if (batchCalls.length > 0) {
          accumulatedCalls.push(...batchCalls);
          setDraft(prev => ({
            ...prev,
            calls: [...accumulatedCalls],
          }));
        }
      }
    } catch (err: any) {
      if (err?.name !== 'AbortError') {
        setErrorMessage(err?.message || 'Could not generate the additional calls.');
      }
    } finally {
      abortControllerRef.current = null;
      setIsGenerating(false);
      setGenerationProgress(null);
    }
  };

  const handleDeleteCall = (callId: string) => {
    setDraft(prev => {
      const remaining = prev.calls
        .filter(c => c.id !== callId)
        .map((c, i) => ({ ...c, callNumber: i + 1 }));
      return {
        ...prev,
        calls: remaining,
      };
    });
    if (editingCallId === callId) setEditingCallId(null);
  };

  const handleUpdateCallPersonName = (callId: string, personName: string) => {
    setDraft(prev => ({
      ...prev,
      calls: prev.calls.map(c => (c.id === callId ? { ...c, personName } : c)),
    }));
  };

  const handleUpdateCallLine = (callId: string, lineId: string, updates: { text?: string; speakerRole?: SpeakerRole }) => {
    setDraft(prev => ({
      ...prev,
      calls: prev.calls.map(c =>
        c.id === callId
          ? { ...c, lines: c.lines.map(l => (l.id === lineId ? { ...l, ...updates } : l)) }
          : c
      ),
    }));
  };

  const handleAddCallLine = (callId: string) => {
    setDraft(prev => ({
      ...prev,
      calls: prev.calls.map(c => {
        if (c.id !== callId) return c;
        const lastRole = c.lines[c.lines.length - 1]?.speakerRole;
        const nextRole: SpeakerRole = lastRole === 'agent' ? 'person' : 'agent';
        return {
          ...c,
          lines: [...c.lines, { id: uuidv4(), speakerRole: nextRole, text: '' }],
        };
      }),
    }));
  };

  const handleDeleteCallLine = (callId: string, lineId: string) => {
    setDraft(prev => ({
      ...prev,
      calls: prev.calls.map(c =>
        c.id === callId
          ? { ...c, lines: c.lines.filter(l => l.id !== lineId) }
          : c
      ),
    }));
  };

  const handleDownloadDocx = async () => {
    if (draft.calls.length === 0) return;
    setIsDownloadingDocx(true);
    setErrorMessage(null);
    try {
      await downloadDocxFile({
        title: draft.title.trim() || 'Monthly work — Transcripts',
        description: draft.description,
        calls: draft.calls,
        defaultLanguage: draft.language,
      });
      setSuccessBanner('.docx file downloaded (ready to open in Google Docs or Word).');
    } catch (err: any) {
      setErrorMessage(err?.message || 'Could not generate the .docx file.');
    } finally {
      setIsDownloadingDocx(false);
    }
  };

  const handleCopyPlainText = async () => {
    const text = formatDocumentAsPlainText({
      title: draft.title,
      description: draft.description,
      calls: draft.calls,
      defaultLanguage: draft.language,
    });
    try {
      if (navigator?.clipboard?.writeText) {
        await navigator.clipboard.writeText(text);
      } else {
        throw new Error('Clipboard unavailable');
      }
    } catch {
      const ta = document.createElement('textarea');
      ta.value = text;
      ta.style.position = 'fixed';
      ta.style.left = '-99999px';
      document.body.appendChild(ta);
      ta.select();
      document.execCommand('copy');
      ta.remove();
    }
    setCopiedText(true);
    setTimeout(() => setCopiedText(false), 2000);
  };

  const handleConfirmReset = () => {
    setDraft(DEFAULT_DRAFT);
    setEditingCallId(null);
    setErrorMessage(null);
    setSuccessBanner(null);
    setShowResetModal(false);
  };

  const totalLines = draft.calls.reduce((sum, c) => sum + c.lines.length, 0);
  const canExport = draft.calls.length > 0 && !isGenerating;
  const activeBounds = getActiveDurationBounds();
  const activeLanguage = getCallLanguageOption(draft.language);

  useEffect(() => {
    updateScrollState();
    const raf = requestAnimationFrame(updateScrollState);
    window.addEventListener('resize', updateScrollState);
    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener('resize', updateScrollState);
    };
  }, [draft.calls.length, totalLines, editingCallId, isGenerating, updateScrollState]);

  return (
    <div className="h-screen w-full flex flex-col bg-neutral-50 text-neutral-900 overflow-hidden">
      {/* Top Bar */}
      <header className="bg-white border-b border-neutral-200 px-6 py-3.5 flex items-center justify-between gap-6 shrink-0">
        <div className="flex items-center gap-3 min-w-0">
          <h1 className="text-lg font-semibold tracking-tight text-neutral-900 whitespace-nowrap shrink-0">
            Monthly work
          </h1>
          <span className="text-neutral-300 hidden sm:inline" aria-hidden="true">/</span>
          <span className="text-sm text-neutral-500 truncate hidden sm:inline">
            {draft.title.trim() || 'Untitled call transcript document'}
          </span>
        </div>

        <div className="flex items-center gap-2.5 shrink-0">
          {draft.calls.length > 0 && (
            <button
              onClick={() => setShowResetModal(true)}
              disabled={isGenerating}
              className="flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-neutral-600 hover:text-neutral-900 hover:bg-neutral-100 rounded-lg transition-colors whitespace-nowrap shrink-0 disabled:opacity-40 cursor-pointer"
              title="Start a new document"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span className="hidden md:inline">New</span>
            </button>
          )}

          <button
            onClick={handleCopyPlainText}
            disabled={!canExport}
            className="flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-neutral-700 bg-white border border-neutral-200 hover:bg-neutral-50 rounded-lg transition-colors whitespace-nowrap shrink-0 disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"
            title="Copy full document text"
          >
            {copiedText ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Copy className="w-3.5 h-3.5" />}
            <span className="hidden sm:inline">{copiedText ? 'Copied' : 'Copy'}</span>
          </button>

          <button
            onClick={handleDownloadDocx}
            disabled={!canExport || isDownloadingDocx}
            className="flex items-center gap-2 px-4 py-2 text-xs font-medium text-white bg-neutral-900 hover:bg-neutral-800 rounded-lg transition-colors whitespace-nowrap shrink-0 disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"
            title="Download .docx file ready for Google Docs or Word"
          >
            {isDownloadingDocx ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Download className="w-3.5 h-3.5" />}
            <span>Download .docx</span>
          </button>
        </div>
      </header>

      {/* Main Two-Column Workspace */}
      <div className="flex-1 flex flex-col lg:flex-row min-h-0 overflow-hidden">
        {/* Left Panel: Document Metadata & Generation Controls */}
        <aside className="w-full lg:w-[420px] xl:w-[450px] bg-white border-b lg:border-b-0 lg:border-r border-neutral-200 flex flex-col shrink-0 overflow-y-auto">
          <div className="p-6 space-y-6">
            {/* Section 1: Document Details */}
            <section className="space-y-4">
              <div>
                <h2 className="text-sm font-semibold text-neutral-900">Document details</h2>
                <p className="text-xs text-neutral-500 mt-0.5">
                  The title and description will appear at the top of the document.
                </p>
              </div>

              <div>
                <label htmlFor="mw-title" className="block text-xs font-medium text-neutral-700 mb-1.5">
                  Title
                </label>
                <input
                  id="mw-title"
                  type="text"
                  value={draft.title}
                  onChange={(e) => updateField('title', e.target.value)}
                  placeholder="e.g. Support Calls — December 2026"
                  className="w-full px-3 py-2 text-sm bg-white border border-neutral-300 rounded-lg text-neutral-900 placeholder:text-neutral-400 focus:outline-none focus:ring-2 focus:ring-neutral-900/15 focus:border-neutral-900 transition-colors"
                />
              </div>

              <div>
                <label htmlFor="mw-description" className="block text-xs font-medium text-neutral-700 mb-1.5">
                  Description
                </label>
                <textarea
                  id="mw-description"
                  rows={3}
                  value={draft.description}
                  onChange={(e) => updateField('description', e.target.value)}
                  placeholder="Context for this batch of calls, project goals, or general notes..."
                  className="w-full px-3 py-2 text-sm bg-white border border-neutral-300 rounded-lg text-neutral-900 placeholder:text-neutral-400 focus:outline-none focus:ring-2 focus:ring-neutral-900/15 focus:border-neutral-900 transition-colors resize-y"
                />
              </div>
            </section>

            <hr className="border-neutral-200" />

            {/* Section 2: Call Generation Parameters */}
            <section className="space-y-5">
              <div>
                <h2 className="text-sm font-semibold text-neutral-900">Call settings</h2>
                <p className="text-xs text-neutral-500 mt-0.5">
                  Define the prompt and parameters to generate conversations between a person and the AI agent.
                </p>
              </div>

              <div>
                <label htmlFor="mw-prompt" className="block text-xs font-medium text-neutral-700 mb-1.5">
                  Generation prompt
                </label>
                <textarea
                  id="mw-prompt"
                  rows={5}
                  value={draft.prompt}
                  onChange={(e) => updateField('prompt', e.target.value)}
                  placeholder="e.g. Customers calling a dental clinic to book an appointment, reschedule a visit, or ask about cleaning and orthodontics pricing. Friendly, natural tone."
                  className="w-full px-3 py-2 text-sm bg-white border border-neutral-300 rounded-lg text-neutral-900 placeholder:text-neutral-400 focus:outline-none focus:ring-2 focus:ring-neutral-900/15 focus:border-neutral-900 transition-colors resize-y"
                />
              </div>

              {/* Call Language Selector */}
              <div>
                <label htmlFor="mw-language" className="block text-xs font-medium text-neutral-700 mb-1.5">
                  Call language
                </label>
                <select
                  id="mw-language"
                  value={draft.language}
                  onChange={(e) => updateField('language', e.target.value)}
                  className="w-full px-3 py-2 text-sm bg-white border border-neutral-300 rounded-lg text-neutral-900 focus:outline-none focus:ring-2 focus:ring-neutral-900/15 focus:border-neutral-900 transition-colors"
                >
                  {PRIMARY_CALL_LANGUAGES.map((lang) => (
                    <option key={lang.code} value={lang.code}>
                      {lang.label}
                    </option>
                  ))}
                  <optgroup label="Other languages">
                    {OTHER_CALL_LANGUAGES.map((lang) => (
                      <option key={lang.code} value={lang.code}>
                        {lang.label}
                      </option>
                    ))}
                  </optgroup>
                </select>
              </div>

              {/* Number of calls selector */}
              <div>
                <div className="flex items-center justify-between mb-1.5">
                  <label htmlFor="mw-call-count" className="text-xs font-medium text-neutral-700">
                    Number of calls
                  </label>
                  <span className="text-xs font-mono tabular-nums text-neutral-500">
                    {draft.callCount} {draft.callCount === 1 ? 'call' : 'calls'}
                  </span>
                </div>
                <div className="flex items-center gap-2">
                  <div className="flex items-center bg-neutral-100 p-1 rounded-lg flex-1">
                    {[1, 3, 5, 10].map((num) => (
                      <button
                        key={num}
                        type="button"
                        onClick={() => updateField('callCount', num)}
                        className={`flex-1 py-1.5 text-xs font-medium tabular-nums rounded-md transition-colors cursor-pointer ${
                          draft.callCount === num
                            ? 'bg-white text-neutral-900 shadow-xs'
                            : 'text-neutral-600 hover:text-neutral-900'
                        }`}
                      >
                        {num}
                      </button>
                    ))}
                  </div>
                  <input
                    id="mw-call-count"
                    type="number"
                    min={1}
                    max={20}
                    value={draft.callCount}
                    onChange={(e) => {
                      const val = parseInt(e.target.value, 10);
                      if (!Number.isNaN(val)) {
                        updateField('callCount', Math.max(1, Math.min(20, val)));
                      }
                    }}
                    className="w-16 px-2.5 py-1.5 text-sm text-center font-mono tabular-nums bg-white border border-neutral-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-neutral-900/15 focus:border-neutral-900"
                    aria-label="Exact number of calls"
                  />
                </div>
              </div>

              {/* Duration range selector */}
              <div>
                <label htmlFor="mw-duration" className="block text-xs font-medium text-neutral-700 mb-1.5">
                  Call duration range
                </label>
                <select
                  id="mw-duration"
                  value={draft.durationPreset}
                  onChange={(e) => updateField('durationPreset', e.target.value as DurationRangePreset)}
                  className="w-full px-3 py-2 text-sm bg-white border border-neutral-300 rounded-lg text-neutral-900 focus:outline-none focus:ring-2 focus:ring-neutral-900/15 focus:border-neutral-900 transition-colors"
                >
                  {DURATION_PRESETS.map((preset) => (
                    <option key={preset.id} value={preset.id}>
                      {preset.label} — {preset.description}
                    </option>
                  ))}
                </select>

                {draft.durationPreset === 'custom' && (
                  <div className="grid grid-cols-2 gap-3 mt-2.5">
                    <div>
                      <label htmlFor="mw-min-min" className="block text-[11px] text-neutral-500 mb-1">
                        Minimum (min)
                      </label>
                      <input
                        id="mw-min-min"
                        type="number"
                        min={1}
                        max={20}
                        step={0.5}
                        value={draft.customMinMinutes}
                        onChange={(e) => updateField('customMinMinutes', Math.max(0.5, Number(e.target.value) || 1))}
                        className="w-full px-3 py-1.5 text-sm font-mono tabular-nums border border-neutral-300 rounded-lg focus:outline-none focus:border-neutral-900"
                      />
                    </div>
                    <div>
                      <label htmlFor="mw-max-min" className="block text-[11px] text-neutral-500 mb-1">
                        Maximum (min)
                      </label>
                      <input
                        id="mw-max-min"
                        type="number"
                        min={1}
                        max={25}
                        step={0.5}
                        value={draft.customMaxMinutes}
                        onChange={(e) => updateField('customMaxMinutes', Math.max(draft.customMinMinutes, Number(e.target.value) || 2))}
                        className="w-full px-3 py-1.5 text-sm font-mono tabular-nums border border-neutral-300 rounded-lg focus:outline-none focus:border-neutral-900"
                      />
                    </div>
                  </div>
                )}

                <p className="text-[11px] text-neutral-500 mt-1.5">
                  Each call is assigned a distinct random duration within this range.
                </p>
              </div>

              {/* First speaker selector */}
              <div>
                <span className="block text-xs font-medium text-neutral-700 mb-1.5">
                  Who speaks first
                </span>
                <div className="grid grid-cols-3 gap-1 p-1 bg-neutral-100 rounded-lg">
                  {(
                    [
                      { id: 'agent', label: 'AI Agent' },
                      { id: 'person', label: 'Person' },
                      { id: 'alternate', label: 'Alternate' },
                    ] as Array<{ id: FirstSpeakerOption; label: string }>
                  ).map((opt) => (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => updateField('firstSpeaker', opt.id)}
                      className={`px-2.5 py-2 text-xs font-medium rounded-md transition-colors whitespace-nowrap cursor-pointer ${
                        draft.firstSpeaker === opt.id
                          ? 'bg-white text-neutral-900 shadow-xs'
                          : 'text-neutral-600 hover:text-neutral-900'
                      }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
              </div>

              {/* Primary Generate Action */}
              <div className="pt-1 flex items-center gap-2">
                <button
                  type="button"
                  onClick={handleGenerateAllCalls}
                  disabled={isGenerating || !draft.prompt.trim()}
                  className="flex-1 flex items-center justify-center gap-2 px-4 py-2.5 text-sm font-medium text-white bg-indigo-600 hover:bg-indigo-700 rounded-lg transition-colors disabled:opacity-45 disabled:cursor-not-allowed cursor-pointer"
                >
                  {isGenerating ? (
                    <>
                      <Loader2 className="w-4 h-4 animate-spin" />
                      <span className="tabular-nums">
                        {generationProgress
                          ? `Generating call ${generationProgress.current} of ${generationProgress.total}...`
                          : 'Generating transcripts...'}
                      </span>
                    </>
                  ) : (
                    <span>
                      {draft.calls.length > 0 ? 'Regenerate calls' : 'Generate transcripts'}
                    </span>
                  )}
                </button>

                {isGenerating && (
                  <button
                    type="button"
                    onClick={handleCancelGeneration}
                    className="px-3 py-2.5 text-xs font-medium text-neutral-600 hover:text-neutral-900 border border-neutral-300 rounded-lg hover:bg-neutral-50 transition-colors cursor-pointer"
                  >
                    Stop
                  </button>
                )}
              </div>
            </section>
          </div>
        </aside>

        {/* Right Panel: Live Document Preview */}
        <div className="relative flex-1 flex flex-col min-w-0 min-h-0">
          <section
            ref={previewScrollRef}
            onScroll={updateScrollState}
            className="flex-1 flex flex-col min-w-0 overflow-y-auto bg-neutral-100/70"
          >
          <div className="max-w-4xl w-full mx-auto px-4 sm:px-8 py-6 sm:py-8 space-y-5">
            {/* Error Banner */}
            {errorMessage && (
              <div className="p-4 bg-rose-50 border border-rose-200 rounded-xl flex items-start justify-between gap-3 text-sm text-rose-900">
                <div className="flex items-start gap-2.5">
                  <AlertCircle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
                  <span>{errorMessage}</span>
                </div>
                <button
                  onClick={() => setErrorMessage(null)}
                  className="p-0.5 text-rose-500 hover:text-rose-800 rounded cursor-pointer"
                  aria-label="Dismiss error"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            )}

            {/* Success Banner */}
            {successBanner && (
              <div className="p-4 bg-emerald-50 border border-emerald-200 rounded-xl flex items-center justify-between gap-3 text-sm text-emerald-900">
                <div className="flex items-center gap-2.5">
                  <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                  <span className="font-medium">{successBanner}</span>
                </div>
                <button
                  onClick={() => setSuccessBanner(null)}
                  className="p-0.5 text-emerald-600 hover:text-emerald-900 rounded cursor-pointer"
                  aria-label="Dismiss message"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            )}

            {/* Preview Meta Header */}
            <div className="flex flex-wrap items-center justify-between gap-3 text-xs text-neutral-500">
              <div className="flex flex-wrap items-center gap-2">
                <span className="font-medium text-neutral-700">Document preview</span>
                <span aria-hidden="true">·</span>
                <span className="tabular-nums">
                  {draft.calls.length} {draft.calls.length === 1 ? 'call' : 'calls'}
                </span>
                <span aria-hidden="true">·</span>
                <span className="tabular-nums">{totalLines} lines</span>
                <span aria-hidden="true">·</span>
                <span className="tabular-nums">
                  {activeBounds.minMinutes}–{activeBounds.maxMinutes} min
                </span>
                <span aria-hidden="true">·</span>
                <span>{activeLanguage.label}</span>
              </div>
            </div>

            {/* Paper Sheet Document Preview */}
            <article className="bg-white border border-neutral-200 rounded-xl px-6 sm:px-12 py-8 sm:py-12 min-h-[620px]">
              {/* Document Header */}
              <div className="pb-6 border-b border-neutral-200">
                <h2 className="text-2xl sm:text-3xl font-bold tracking-tight text-neutral-900 break-words">
                  {draft.title.trim() || (
                    <span className="text-neutral-300 font-normal">Document title</span>
                  )}
                </h2>
                {draft.description.trim() ? (
                  <p className="mt-3 text-sm sm:text-base text-neutral-600 leading-relaxed whitespace-pre-wrap">
                    {draft.description.trim()}
                  </p>
                ) : (
                  <p className="mt-3 text-sm text-neutral-300">
                    The description you enter in the left panel will appear here.
                  </p>
                )}
              </div>

              {/* Calls Body */}
              {draft.calls.length === 0 && !isGenerating ? (
                <div className="py-20 text-center max-w-md mx-auto">
                  <FileText className="w-10 h-10 text-neutral-300 mx-auto mb-3" />
                  <h3 className="text-base font-semibold text-neutral-800">
                    No calls generated yet
                  </h3>
                  <p className="text-sm text-neutral-500 mt-1.5 leading-relaxed">
                    Fill in the title, description, and prompt on the left, pick your settings, and click &ldquo;Generate transcripts&rdquo; to review the document before saving or downloading it.
                  </p>
                </div>
              ) : (
                <div className="divide-y divide-neutral-200">
                  {draft.calls.map((call, idx) => {
                    const isEditing = editingCallId === call.id;
                    const isRegen = regeneratingCallId === call.id;
                    const callLang = call.language || draft.language;
                    const callHeading = getCallHeading(idx + 1, callLang);

                    return (
                      <div key={call.id} className="py-7 first:pt-7 last:pb-2">
                        {/* Call Header */}
                        <div className="flex flex-wrap items-baseline justify-between gap-3 mb-4">
                          <div className="flex flex-wrap items-baseline gap-2.5">
                            <h3 className="text-lg font-semibold text-neutral-900 tabular-nums">
                              {callHeading}
                            </h3>
                            <span className="text-xs text-neutral-400" aria-hidden="true">·</span>
                            <span className="text-xs text-neutral-500">
                              {call.personName}
                            </span>
                            <span className="text-xs text-neutral-400" aria-hidden="true">·</span>
                            <span className="text-xs text-neutral-500 tabular-nums">
                              ~{call.estimatedDuration}
                            </span>
                            <span className="text-xs text-neutral-400" aria-hidden="true">·</span>
                            <span className="text-xs text-neutral-500 tabular-nums">
                              {call.lines.length} lines
                            </span>
                          </div>

                          <div className="flex items-center gap-1">
                            <button
                              type="button"
                              onClick={() => setEditingCallId(isEditing ? null : call.id)}
                              disabled={isGenerating || isRegen}
                              className={`flex items-center gap-1 px-2.5 py-1 text-xs font-medium rounded-md transition-colors cursor-pointer ${
                                isEditing
                                  ? 'bg-neutral-900 text-white'
                                  : 'text-neutral-500 hover:text-neutral-900 hover:bg-neutral-100'
                              }`}
                            >
                              <Pencil className="w-3.5 h-3.5" />
                              <span>{isEditing ? 'Done' : 'Edit'}</span>
                            </button>
                            <button
                              type="button"
                              onClick={() => handleRegenerateSingleCall(call.id)}
                              disabled={isGenerating || isRegen}
                              className="flex items-center gap-1 px-2.5 py-1 text-xs font-medium text-neutral-500 hover:text-neutral-900 hover:bg-neutral-100 rounded-md transition-colors disabled:opacity-40 cursor-pointer"
                              title="Regenerate only this call"
                            >
                              <RefreshCw className={`w-3.5 h-3.5 ${isRegen ? 'animate-spin text-indigo-600' : ''}`} />
                              <span>Regenerate</span>
                            </button>
                            <button
                              type="button"
                              onClick={() => handleDeleteCall(call.id)}
                              disabled={isGenerating || isRegen}
                              className="p-1.5 text-neutral-400 hover:text-rose-600 hover:bg-rose-50 rounded-md transition-colors disabled:opacity-40 cursor-pointer"
                              title="Delete this call"
                              aria-label={`Delete ${callHeading}`}
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </div>

                        {/* Call Body: View vs Inline Edit */}
                        {isRegen ? (
                          <div className="py-8 flex items-center gap-2.5 text-sm text-neutral-500">
                            <Loader2 className="w-4 h-4 animate-spin text-indigo-600" />
                            <span>Regenerating {callHeading}...</span>
                          </div>
                        ) : isEditing ? (
                          <div className="space-y-3 bg-neutral-50 border border-neutral-200 rounded-lg p-4">
                            <div className="flex items-center gap-3 pb-3 border-b border-neutral-200">
                              <label className="text-xs font-medium text-neutral-700 shrink-0">
                                Person&apos;s name:
                              </label>
                              <input
                                type="text"
                                value={call.personName}
                                onChange={(e) => handleUpdateCallPersonName(call.id, e.target.value)}
                                className="px-2.5 py-1 text-sm bg-white border border-neutral-300 rounded-md w-56 focus:outline-none focus:border-neutral-900"
                              />
                            </div>

                            <div className="space-y-2">
                              {call.lines.map((line) => (
                                <div key={line.id} className="flex items-start gap-2">
                                  <button
                                    type="button"
                                    onClick={() =>
                                      handleUpdateCallLine(call.id, line.id, {
                                        speakerRole: line.speakerRole === 'agent' ? 'person' : 'agent',
                                      })
                                    }
                                    className="px-2.5 py-1.5 text-xs font-semibold text-neutral-800 bg-white border border-neutral-300 hover:bg-neutral-100 rounded-md min-w-[96px] text-left truncate shrink-0 cursor-pointer"
                                    title="Click to switch speaker"
                                  >
                                    {getSpeakerPrefix(line.speakerRole, call.personName, callLang)}
                                  </button>
                                  <textarea
                                    rows={2}
                                    value={line.text}
                                    onChange={(e) =>
                                      handleUpdateCallLine(call.id, line.id, { text: e.target.value })
                                    }
                                    className="flex-1 px-2.5 py-1.5 text-sm bg-white border border-neutral-300 rounded-md focus:outline-none focus:border-neutral-900 resize-y"
                                  />
                                  <button
                                    type="button"
                                    onClick={() => handleDeleteCallLine(call.id, line.id)}
                                    className="p-1.5 text-neutral-400 hover:text-rose-600 rounded-md cursor-pointer"
                                    title="Delete line"
                                  >
                                    <X className="w-4 h-4" />
                                  </button>
                                </div>
                              ))}
                            </div>

                            <button
                              type="button"
                              onClick={() => handleAddCallLine(call.id)}
                              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-neutral-700 bg-white border border-neutral-300 hover:bg-neutral-100 rounded-md cursor-pointer"
                            >
                              <Plus className="w-3.5 h-3.5" />
                              Add line
                            </button>
                          </div>
                        ) : (
                          <div className="space-y-2.5 text-[15px] leading-relaxed text-neutral-800">
                            {call.lines.map((line) => {
                              const prefix = getSpeakerPrefix(line.speakerRole, call.personName, callLang);
                              return (
                                <p key={line.id} className="break-words">
                                  <span
                                    className={`font-semibold mr-1.5 ${
                                      line.speakerRole === 'agent' ? 'text-indigo-700' : 'text-neutral-900'
                                    }`}
                                  >
                                    {prefix}
                                  </span>
                                  <span>{line.text}</span>
                                </p>
                              );
                            })}
                          </div>
                        )}
                      </div>
                    );
                  })}

                  {/* Generating placeholder skeleton for upcoming batch */}
                  {isGenerating && (
                    <div className="py-7 space-y-3">
                      <div className="flex items-center justify-between gap-3">
                        <div className="flex items-center gap-2.5 text-sm font-medium text-indigo-700">
                          <Loader2 className="w-4 h-4 animate-spin" />
                          <span className="tabular-nums">
                            {generationProgress
                              ? `Writing call ${generationProgress.current} of ${generationProgress.total}...`
                              : 'Writing transcript...'}
                          </span>
                        </div>
                        <button
                          type="button"
                          onClick={handleCancelGeneration}
                          className="px-2.5 py-1 text-xs font-medium text-neutral-600 hover:text-neutral-900 border border-neutral-300 rounded-md hover:bg-neutral-50 transition-colors cursor-pointer"
                        >
                          Stop
                        </button>
                      </div>
                      <div className="space-y-2 animate-pulse">
                        <div className="h-4 bg-neutral-100 rounded w-3/4" />
                        <div className="h-4 bg-neutral-100 rounded w-5/6" />
                        <div className="h-4 bg-neutral-100 rounded w-2/3" />
                      </div>
                    </div>
                  )}
                </div>
              )}

              {/* Append Calls Action */}
              {draft.calls.length > 0 && !isGenerating && (
                <div className="mt-8 pt-6 border-t border-neutral-200 flex flex-wrap items-center justify-center gap-3">
                  <div className="flex items-center gap-2">
                    <label htmlFor="mw-append-count" className="text-xs font-medium text-neutral-500 whitespace-nowrap">
                      New calls:
                    </label>
                    <div className="flex items-center bg-neutral-100 p-1 rounded-lg">
                      {[1, 2, 3, 5].map((num) => (
                        <button
                          key={num}
                          type="button"
                          onClick={() => setAppendCount(num)}
                          className={`px-2.5 py-1 text-xs font-medium tabular-nums rounded-md transition-colors cursor-pointer ${
                            appendCount === num
                              ? 'bg-white text-neutral-900 shadow-xs'
                              : 'text-neutral-600 hover:text-neutral-900'
                          }`}
                        >
                          {num}
                        </button>
                      ))}
                    </div>
                    <input
                      id="mw-append-count"
                      type="number"
                      min={1}
                      max={20}
                      value={appendCount}
                      onChange={(e) => {
                        const val = parseInt(e.target.value, 10);
                        if (!Number.isNaN(val)) {
                          setAppendCount(Math.max(1, Math.min(20, val)));
                        }
                      }}
                      className="w-14 px-2 py-1.5 text-xs text-center font-mono tabular-nums bg-white border border-neutral-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-neutral-900/15 focus:border-neutral-900"
                      aria-label="Number of new calls to generate"
                    />
                  </div>

                  <button
                    type="button"
                    onClick={() => handleAppendCalls(appendCount)}
                    disabled={!draft.prompt.trim()}
                    className="inline-flex items-center gap-2 px-4 py-2 text-xs font-medium text-white bg-indigo-600 hover:bg-indigo-700 rounded-lg transition-colors disabled:opacity-45 disabled:cursor-not-allowed cursor-pointer"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span className="tabular-nums">
                      {appendCount === 1
                        ? `Generate Call ${draft.calls.length + 1}`
                        : `Generate ${appendCount} calls (${draft.calls.length + 1}–${draft.calls.length + appendCount})`}
                    </span>
                  </button>
                </div>
              )}
            </article>
          </div>
          </section>

          {/* Floating Scroll Top / Bottom Control */}
          {scrollState.canScroll && (
            <div
              className="absolute bottom-6 right-6 z-30 flex flex-col bg-white/95 backdrop-blur-xs border border-neutral-200 rounded-xl shadow-lg overflow-hidden"
              role="group"
              aria-label="Document scroll navigation"
            >
              <button
                type="button"
                onClick={handleScrollToTop}
                disabled={scrollState.isAtTop}
                className="p-2.5 text-neutral-700 hover:bg-neutral-100 hover:text-neutral-950 transition-colors disabled:opacity-30 disabled:hover:bg-transparent cursor-pointer"
                title="Scroll to top"
                aria-label="Scroll to top"
              >
                <ArrowUp className="w-4 h-4" />
              </button>
              <div className="h-px bg-neutral-200" />
              <button
                type="button"
                onClick={handleScrollToBottom}
                disabled={scrollState.isAtBottom}
                className="p-2.5 text-neutral-700 hover:bg-neutral-100 hover:text-neutral-950 transition-colors disabled:opacity-30 disabled:hover:bg-transparent cursor-pointer"
                title="Scroll to bottom"
                aria-label="Scroll to bottom"
              >
                <ArrowDown className="w-4 h-4" />
              </button>
            </div>
          )}
        </div>
      </div>

      {/* Confirmation Modal: Reset Document */}
      {showResetModal && (
        <div className="fixed inset-0 z-50 bg-black/45 flex items-center justify-center p-4">
          <div className="bg-white border border-neutral-200 rounded-xl max-w-sm w-full p-6 shadow-xl space-y-4">
            <div>
              <h3 className="text-base font-semibold text-neutral-900">Start a new document?</h3>
              <p className="text-xs text-neutral-500 mt-1">
                This will clear the current draft ({draft.calls.length} {draft.calls.length === 1 ? 'call' : 'calls'}). Any .docx files you already downloaded will not be affected.
              </p>
            </div>
            <div className="flex items-center justify-end gap-2.5 pt-1">
              <button
                type="button"
                onClick={() => setShowResetModal(false)}
                className="px-4 py-2 text-xs font-medium text-neutral-600 hover:text-neutral-900 hover:bg-neutral-100 rounded-lg transition-colors cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleConfirmReset}
                className="px-4 py-2 text-xs font-medium text-white bg-rose-600 hover:bg-rose-700 rounded-lg transition-colors cursor-pointer"
              >
                Clear draft
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
