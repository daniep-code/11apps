import React, { useState, useEffect } from 'react';
import { Film, Loader2, Clock, FileVideo } from 'lucide-react';

interface VideoProcessingModalProps {
  isOpen: boolean;
  fileName: string;
  fileSize?: number;
}

const STATUS_TIPS = [
  "Analyzing video frames for dialogue script...",
  "Detecting Source (English) and Dub (Spanish) columns...",
  "Extracting speaker names and timestamps...",
  "Structuring dialogue rows for translation...",
  "Preparing translation workspace..."
];

export function VideoProcessingModal({ isOpen, fileName, fileSize }: VideoProcessingModalProps) {
  const [secondsElapsed, setSecondsElapsed] = useState(0);
  const [tipIndex, setTipIndex] = useState(0);

  useEffect(() => {
    if (!isOpen) {
      setSecondsElapsed(0);
      setTipIndex(0);
      return;
    }

    const timer = setInterval(() => {
      setSecondsElapsed((prev) => prev + 1);
    }, 1000);

    const tipTimer = setInterval(() => {
      setTipIndex((prev) => (prev + 1) % STATUS_TIPS.length);
    }, 4500);

    return () => {
      clearInterval(timer);
      clearInterval(tipTimer);
    };
  }, [isOpen]);

  if (!isOpen) return null;

  const formattedSize = fileSize
    ? fileSize > 1024 * 1024
      ? `${(fileSize / (1024 * 1024)).toFixed(1)} MB`
      : `${Math.round(fileSize / 1024)} KB`
    : null;

  // Progress curve asymptotically approaching 95%
  const progressPercent = Math.min(
    95,
    Math.round(10 + 85 * (1 - Math.exp(-secondsElapsed / 10)))
  );

  const formatTime = (secs: number) => {
    const m = Math.floor(secs / 60);
    const s = secs % 60;
    return `${m.toString().padStart(2, '0')}:${s.toString().padStart(2, '0')}`;
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/40 backdrop-blur-xs animate-in fade-in duration-200">
      <div className="relative w-full max-w-md bg-white rounded-2xl shadow-xl border border-slate-200 p-6 flex flex-col gap-4">
        {/* Header: Icon + Title/File + Elapsed Timer */}
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <div className="flex items-center justify-center w-10 h-10 rounded-xl bg-indigo-50 border border-indigo-200 text-indigo-600 shrink-0">
              <Film className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <h3 className="text-base font-bold text-slate-900 leading-tight">
                Processing Video Script
              </h3>
              <div className="flex items-center gap-1.5 mt-1 text-xs text-slate-500 font-mono truncate">
                <FileVideo className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                <span className="truncate">{fileName}</span>
                {formattedSize && (
                  <>
                    <span className="text-slate-300">•</span>
                    <span className="shrink-0">{formattedSize}</span>
                  </>
                )}
              </div>
            </div>
          </div>

          <div className="flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-slate-100 border border-slate-200 text-slate-700 shrink-0">
            <Clock className="w-3.5 h-3.5 text-slate-400" />
            <span className="font-mono text-xs font-semibold tracking-wider">
              {formatTime(secondsElapsed)}
            </span>
          </div>
        </div>

        {/* Progress bar container */}
        <div className="bg-slate-50 rounded-xl border border-slate-200 p-4 flex flex-col gap-2.5">
          <div className="flex items-center justify-between text-xs text-slate-600">
            <span className="font-medium flex items-center gap-2">
              <span className="w-2 h-2 rounded-full bg-indigo-600 animate-pulse" />
              Analyzing video frames
            </span>
            <span className="font-mono font-semibold text-slate-700">
              {progressPercent}%
            </span>
          </div>

          <div className="w-full bg-slate-200 rounded-full h-2 overflow-hidden">
            <div
              className="h-full bg-indigo-600 rounded-full transition-all duration-700 ease-out"
              style={{ width: `${progressPercent}%` }}
            />
          </div>

          <div className="flex items-center gap-2 text-xs text-slate-500 pt-0.5">
            <Loader2 className="w-3.5 h-3.5 animate-spin text-indigo-600 shrink-0" />
            <span className="truncate">{STATUS_TIPS[tipIndex]}</span>
          </div>
        </div>
      </div>
    </div>
  );
}
