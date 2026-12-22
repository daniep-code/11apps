import React, { useState, useEffect } from 'react';
import { ClipboardPaste, AlertCircle, CheckCircle2, Ban } from 'lucide-react';
import { CATEGORY_COLORS } from '../constants';
import { PasteHistoryParseResult, ParsedTsvProduction } from '../utils/pasteHistoryParser';

interface PasteHistoryModalProps {
  isOpen: boolean;
  parseResult: PasteHistoryParseResult | null;
  clipboardError: string | null;
  onClose: () => void;
  onConfirm: (entriesToRegister: ParsedTsvProduction[]) => void;
  onManualParse: (rawTsv: string) => void;
}

const formatCurrency = (amount: number) =>
  new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD' }).format(amount);

const PasteHistoryModal: React.FC<PasteHistoryModalProps> = ({
  isOpen,
  parseResult,
  clipboardError,
  onClose,
  onConfirm,
  onManualParse,
}) => {
  const [manualText, setManualText] = useState('');

  useEffect(() => {
    if (!isOpen) {
      setManualText('');
    }
  }, [isOpen]);

  if (!isOpen) return null;

  const hasValidSummary = Boolean(parseResult && !parseResult.error);
  const errorMessage = clipboardError || parseResult?.error || null;
  const canConfirm = Boolean(hasValidSummary && parseResult && parseResult.totalToRegister > 0);

  const handleManualSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    onManualParse(manualText);
  };

  return (
    <div
      className="fixed inset-0 bg-slate-900/40 backdrop-blur-sm flex items-center justify-center z-50 p-4 transition-opacity duration-300"
      role="dialog"
      aria-modal="true"
      aria-labelledby="paste-history-modal-title"
    >
      <div className="bg-white border border-slate-200/90 rounded-2xl shadow-2xl w-full max-w-2xl overflow-hidden flex flex-col max-h-[90vh]">
        {/* Header */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-slate-100 shrink-0">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-xl bg-indigo-50 border border-indigo-100 flex items-center justify-center text-indigo-600">
              <ClipboardPaste className="w-4 h-4" />
            </div>
            <div>
              <h2 id="paste-history-modal-title" className="text-lg font-bold text-slate-900 tracking-tight">
                Paste History Summary
              </h2>
              <p className="text-xs text-slate-500">
                Review the entries from your clipboard before adding them to Production Entries.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="w-8 h-8 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-500 hover:text-slate-800 flex items-center justify-center transition-colors text-lg cursor-pointer"
            aria-label="Close modal"
          >
            &times;
          </button>
        </div>

        {/* Body */}
        <div className="px-6 py-5 overflow-y-auto space-y-5">
          {errorMessage && (
            <div className="space-y-4">
              <div className="flex items-start gap-2.5 p-3.5 rounded-xl bg-amber-50 border border-amber-200/90 text-amber-900 text-xs leading-relaxed">
                <AlertCircle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
                <span>{errorMessage}</span>
              </div>

              <form onSubmit={handleManualSubmit} className="space-y-3">
                <div>
                  <label htmlFor="manual-tsv-input" className="block text-xs font-semibold uppercase tracking-wider text-slate-600 mb-1.5">
                    Paste TSV Data Manually
                  </label>
                  <textarea
                    id="manual-tsv-input"
                    rows={6}
                    value={manualText}
                    onChange={(e) => setManualText(e.target.value)}
                    placeholder={'Category\tProduction ID\tAmount\nTranscription\tPROD-123\t12.50'}
                    className="w-full px-3.5 py-2.5 bg-white border border-slate-300 rounded-xl text-xs font-mono text-slate-800 placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-indigo-500 focus:border-indigo-500 resize-y"
                  />
                </div>
                <div className="flex justify-end">
                  <button
                    type="submit"
                    disabled={!manualText.trim()}
                    className="px-4 py-2 rounded-xl text-xs font-semibold text-white bg-indigo-600 hover:bg-indigo-700 disabled:bg-slate-200 disabled:text-slate-400 shadow-sm transition-all cursor-pointer"
                  >
                    Preview Entries
                  </button>
                </div>
              </form>
            </div>
          )}

          {hasValidSummary && parseResult && (
            <>
              {/* Summary Metrics */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div className="bg-slate-50/90 border border-slate-200/80 rounded-xl p-3.5">
                  <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                    Total Productions
                  </p>
                  <p className="mt-1 text-2xl font-mono font-bold text-slate-900 tabular-nums">
                    {parseResult.totalProductions}
                  </p>
                  <p className="text-[11px] text-slate-500 mt-0.5">
                    Found in clipboard TSV
                  </p>
                </div>

                <div className="bg-indigo-50/60 border border-indigo-200/70 rounded-xl p-3.5">
                  <p className="text-[11px] font-semibold uppercase tracking-wider text-indigo-700">
                    To Be Registered
                  </p>
                  <p className="mt-1 text-2xl font-mono font-bold text-indigo-700 tabular-nums">
                    {parseResult.totalToRegister}
                  </p>
                  <p className="text-[11px] text-slate-600 mt-0.5">
                    {parseResult.totalDuplicates > 0
                      ? `${parseResult.totalDuplicates} duplicate${parseResult.totalDuplicates === 1 ? '' : 's'} skipped`
                      : 'No duplicates detected'}
                  </p>
                </div>

                <div className="bg-emerald-50/60 border border-emerald-200/70 rounded-xl p-3.5">
                  <p className="text-[11px] font-semibold uppercase tracking-wider text-emerald-700">
                    Total Amount
                  </p>
                  <p className="mt-1 text-2xl font-mono font-bold text-emerald-700 tabular-nums">
                    {formatCurrency(parseResult.totalAmountToRegister)}
                  </p>
                  <p className="text-[11px] text-slate-600 mt-0.5 font-mono tabular-nums">
                    {parseResult.totalDuplicates > 0
                      ? `${formatCurrency(parseResult.totalAmountAll)} total in TSV`
                      : 'Amount to be registered'}
                  </p>
                </div>
              </div>

              {parseResult.totalToRegister === 0 && (
                <div className="flex items-start gap-2.5 p-3.5 rounded-xl bg-amber-50 border border-amber-200/80 text-amber-900 text-xs">
                  <AlertCircle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
                  <span>
                    All {parseResult.totalProductions} production ID{parseResult.totalProductions === 1 ? '' : 's'} in the clipboard already exist in your table. Nothing new will be registered.
                  </span>
                </div>
              )}

              {parseResult.invalidRowsCount > 0 && (
                <p className="text-xs text-slate-500">
                  Note: {parseResult.invalidRowsCount} incomplete or non-numeric row{parseResult.invalidRowsCount === 1 ? '' : 's'} were ignored.
                </p>
              )}

              {/* Preview Table */}
              <div className="rounded-xl border border-slate-200/90 overflow-hidden">
                <div className="max-h-64 overflow-y-auto">
                  <table className="w-full divide-y divide-slate-200/80 text-left">
                    <thead className="bg-slate-50 sticky top-0 z-10">
                      <tr>
                        <th className="px-4 py-2.5 text-[11px] font-semibold uppercase tracking-wider text-slate-600">
                          Category
                        </th>
                        <th className="px-4 py-2.5 text-[11px] font-semibold uppercase tracking-wider text-slate-600">
                          Production ID
                        </th>
                        <th className="px-4 py-2.5 text-[11px] font-semibold uppercase tracking-wider text-slate-600 text-right">
                          Amount
                        </th>
                        <th className="px-4 py-2.5 text-[11px] font-semibold uppercase tracking-wider text-slate-600 text-right">
                          Status
                        </th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 bg-white">
                      {parseResult.entries.map((entry, idx) => (
                        <tr
                          key={`${entry.productionId}-${idx}`}
                          className={entry.isDuplicate ? 'bg-slate-50/70 text-slate-400' : 'hover:bg-slate-50/60'}
                        >
                          <td className="px-4 py-2.5 whitespace-nowrap text-xs">
                            <span
                              className={`px-2 py-0.5 inline-flex text-[11px] leading-4 font-semibold rounded-lg ${
                                entry.isDuplicate ? 'opacity-60' : ''
                              } ${CATEGORY_COLORS[entry.category]}`}
                              title={
                                entry.rawCategory && entry.rawCategory !== entry.category
                                  ? `TSV value: "${entry.rawCategory}"`
                                  : undefined
                              }
                            >
                              {entry.category}
                            </span>
                          </td>
                          <td className="px-4 py-2.5 text-xs font-mono max-w-[200px]">
                            <div
                              className={`truncate ${entry.isDuplicate ? 'line-through text-slate-400' : 'text-slate-800 font-medium'}`}
                              title={entry.productionId}
                            >
                              {entry.productionId}
                            </div>
                          </td>
                          <td className="px-4 py-2.5 whitespace-nowrap text-xs font-mono font-semibold text-right tabular-nums">
                            {formatCurrency(entry.amount)}
                          </td>
                          <td className="px-4 py-2.5 whitespace-nowrap text-xs text-right">
                            {entry.isDuplicate ? (
                              <span
                                className="inline-flex items-center gap-1 text-[11px] font-medium text-amber-700"
                                title={
                                  entry.duplicateReason === 'in-clipboard'
                                    ? 'Repeated ID inside the copied TSV'
                                    : 'Already exists in Production Entries'
                                }
                              >
                                <Ban className="w-3.5 h-3.5" />
                                {entry.duplicateReason === 'in-clipboard' ? 'Duplicate in TSV' : 'Duplicate'}
                              </span>
                            ) : (
                              <span className="inline-flex items-center gap-1 text-[11px] font-medium text-emerald-700">
                                <CheckCircle2 className="w-3.5 h-3.5" />
                                Register
                              </span>
                            )}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            </>
          )}
        </div>

        {/* Footer */}
        <div className="px-6 py-4 bg-slate-50/70 border-t border-slate-100 flex items-center justify-end gap-3 shrink-0">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 bg-white hover:bg-slate-50 text-slate-700 rounded-xl text-xs font-semibold border border-slate-300 transition-all cursor-pointer"
          >
            Cancel
          </button>
          {hasValidSummary && parseResult && (
            <button
              type="button"
              disabled={!canConfirm}
              onClick={() => onConfirm(parseResult.toRegister)}
              className="px-5 py-2 rounded-xl text-xs font-semibold text-white bg-indigo-600 hover:bg-indigo-700 shadow-md shadow-indigo-500/20 disabled:bg-slate-200 disabled:text-slate-400 disabled:shadow-none transition-all cursor-pointer"
            >
              {parseResult.totalToRegister > 0
                ? `Register ${parseResult.totalToRegister} Production${parseResult.totalToRegister === 1 ? '' : 's'}`
                : 'Nothing to Register'}
            </button>
          )}
        </div>
      </div>
    </div>
  );
};

export default PasteHistoryModal;
