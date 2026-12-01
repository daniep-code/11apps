
import React, { useState } from 'react';
import { X, Download, FileJson, FileSpreadsheet } from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';
import { getLocalDateString } from '../utils';

interface ExportModalProps {
  isOpen: boolean;
  onClose: () => void;
  onExportJson: () => void;
  onExportCsv: (startDate: string, endDate: string) => void;
}

const ExportModal: React.FC<ExportModalProps> = ({ isOpen, onClose, onExportJson, onExportCsv }) => {
  const [format, setFormat] = useState<'json' | 'csv'>('json');
  const [startDate, setStartDate] = useState(getLocalDateString());
  const [endDate, setEndDate] = useState(getLocalDateString());

  if (!isOpen) return null;

  return (
    <AnimatePresence>
      <div className="fixed inset-0 bg-slate-900/40 backdrop-blur-sm flex items-center justify-center z-[100] p-4">
        <motion.div
          initial={{ opacity: 0, scale: 0.95, y: 20 }}
          animate={{ opacity: 1, scale: 1, y: 0 }}
          exit={{ opacity: 0, scale: 0.95, y: 20 }}
          className="bg-white border border-slate-200/90 rounded-2xl shadow-2xl w-full max-w-md overflow-hidden"
        >
          <div className="flex items-center justify-between p-6">
            <h2 className="text-xl font-bold text-slate-900 flex items-center gap-2 tracking-tight">
              <Download className="text-indigo-600" size={22} />
              Export Data
            </h2>
            <button
              onClick={onClose}
              className="text-slate-400 hover:text-slate-700 transition-colors cursor-pointer"
            >
              <X size={22} />
            </button>
          </div>

          <div className="p-6 space-y-6">
            <div className="space-y-3">
              <label className="text-xs font-semibold text-slate-600 uppercase tracking-wider">Select Format</label>
              <div className="grid grid-cols-2 gap-4">
                <button
                  onClick={() => setFormat('json')}
                  className={`flex flex-col items-center justify-center p-4 rounded-xl border-2 transition-all cursor-pointer ${
                    format === 'json'
                      ? 'border-indigo-600 bg-indigo-50/80 text-indigo-950 shadow-xs'
                      : 'border-slate-200 bg-slate-50/60 text-slate-600 hover:border-slate-300'
                  }`}
                >
                  <FileJson size={32} className={`mb-2 ${format === 'json' ? 'text-indigo-600' : 'text-slate-400'}`} />
                  <span className="font-semibold text-sm">JSON</span>
                  <span className="text-[11px] opacity-70">Full Backup</span>
                </button>
                <button
                  onClick={() => setFormat('csv')}
                  className={`flex flex-col items-center justify-center p-4 rounded-xl border-2 transition-all cursor-pointer ${
                    format === 'csv'
                      ? 'border-indigo-600 bg-indigo-50/80 text-indigo-950 shadow-xs'
                      : 'border-slate-200 bg-slate-50/60 text-slate-600 hover:border-slate-300'
                  }`}
                >
                  <FileSpreadsheet size={32} className={`mb-2 ${format === 'csv' ? 'text-indigo-600' : 'text-slate-400'}`} />
                  <span className="font-semibold text-sm">CSV</span>
                  <span className="text-[11px] opacity-70">Spreadsheet</span>
                </button>
              </div>
            </div>

            {format === 'csv' && (
              <motion.div
                initial={{ height: 0, opacity: 0 }}
                animate={{ height: 'auto', opacity: 1 }}
                className="space-y-4 pt-2"
              >
                <div className="grid grid-cols-2 gap-4">
                  <div className="space-y-1.5">
                    <label className="text-xs font-semibold text-slate-600 uppercase tracking-wider">Start Date</label>
                    <input
                      type="date"
                      value={startDate}
                      onChange={(e) => setStartDate(e.target.value)}
                      className="w-full px-3.5 py-2 bg-white border border-slate-300 rounded-xl text-slate-800 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500 shadow-xs"
                    />
                  </div>
                  <div className="space-y-1.5">
                    <label className="text-xs font-semibold text-slate-600 uppercase tracking-wider">End Date</label>
                    <input
                      type="date"
                      value={endDate}
                      onChange={(e) => setEndDate(e.target.value)}
                      className="w-full px-3.5 py-2 bg-white border border-slate-300 rounded-xl text-slate-800 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500 shadow-xs"
                    />
                  </div>
                </div>
                <p className="text-[11px] text-slate-500 italic">
                  Only production entries within this range will be exported.
                </p>
              </motion.div>
            )}
          </div>

          <div className="p-6 bg-slate-50 border-t border-slate-200 flex gap-3">
            <button
              onClick={onClose}
              className="flex-1 px-4 py-2.5 rounded-xl border border-slate-300 bg-white text-slate-700 font-semibold text-xs hover:bg-slate-50 transition-colors cursor-pointer"
            >
              Cancel
            </button>
            <button
              onClick={() => {
                if (format === 'json') {
                  onExportJson();
                } else {
                  onExportCsv(startDate, endDate);
                }
                onClose();
              }}
              className="flex-1 px-4 py-2.5 rounded-xl bg-indigo-600 text-white font-semibold text-xs hover:bg-indigo-700 transition-colors shadow-md shadow-indigo-500/20 cursor-pointer"
            >
              Export Now
            </button>
          </div>
        </motion.div>
      </div>
    </AnimatePresence>
  );
};

export default ExportModal;
