import React, { useState, useEffect, useRef } from 'react';
import { Job } from '../types';
import { CATEGORY_COLORS } from '../constants';

interface JobsTableProps {
  jobs: Job[];
  onEdit: (job: Job) => void;
  onDelete: (id: string) => void;
  recentlyUpdatedJobId: string | null;
  onExportData: () => void;
  onImportData: (event: React.ChangeEvent<HTMLInputElement>) => void;
  currentPage: number;
  totalPages: number;
  onPageChange: (page: number) => void;
}

const JobsTable: React.FC<JobsTableProps> = ({ 
    jobs, 
    onEdit, 
    onDelete, 
    recentlyUpdatedJobId, 
    onExportData, 
    onImportData,
    currentPage,
    totalPages,
    onPageChange
}) => {
    const [jobToDelete, setJobToDelete] = useState<Job | null>(null);
    const [highlightedId, setHighlightedId] = useState<string | null>(null);
    const importFileInputRef = useRef<HTMLInputElement>(null);

    useEffect(() => {
        if (recentlyUpdatedJobId) {
            setHighlightedId(recentlyUpdatedJobId);
            const timer = setTimeout(() => {
                setHighlightedId(null);
            }, 2500);

            return () => clearTimeout(timer);
        }
    }, [recentlyUpdatedJobId]);

    const formatCurrency = (amount: number) => {
        return new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD' }).format(amount);
    }
    
    const formatDate = (date: Date): string => {
        const day = String(date.getDate()).padStart(2, '0');
        const month = String(date.getMonth() + 1).padStart(2, '0');
        const year = date.getFullYear();
        return `${day}/${month}/${year}`;
    };
  
    const handleConfirmDelete = () => {
        if (jobToDelete) {
            onDelete(jobToDelete.id);
            setJobToDelete(null);
        }
    };

    const handleCancelDelete = () => {
        setJobToDelete(null);
    };

    return (
        <>
            <div className="bg-white/85 shadow-md shadow-slate-200/50 border border-slate-200/90 rounded-2xl p-6 backdrop-blur-md">
                <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4 mb-6">
                    <div>
                        <h2 className="text-xl font-bold text-slate-900 tracking-tight">Production Entries</h2>
                    </div>
                    <div className="flex items-center gap-2">
                        <input
                            type="file"
                            ref={importFileInputRef}
                            onChange={onImportData}
                            className="hidden"
                            accept="application/json"
                        />
                        <button
                            onClick={(e) => {
                                importFileInputRef.current?.click();
                                e.currentTarget.blur();
                            }}
                            className="justify-center py-2 px-3.5 border border-slate-300 rounded-xl shadow-xs text-xs font-semibold text-slate-700 bg-white hover:bg-slate-50 hover:border-slate-400 focus:outline-none focus:ring-2 focus:ring-indigo-500 transition-all cursor-pointer"
                        >
                            Import Data
                        </button>
                        <button
                            onClick={(e) => {
                                onExportData();
                                e.currentTarget.blur();
                            }}
                            className="justify-center py-2 px-3.5 border border-slate-300 rounded-xl shadow-xs text-xs font-semibold text-slate-700 bg-white hover:bg-slate-50 hover:border-slate-400 focus:outline-none focus:ring-2 focus:ring-indigo-500 transition-all cursor-pointer"
                        >
                            Export Data
                        </button>
                    </div>
                </div>
                
                <div className="overflow-x-auto rounded-xl border border-slate-200/90">
                    <table className="w-full divide-y divide-slate-200/90 table-fixed">
                        <thead className="bg-slate-50/90">
                            <tr>
                                <th scope="col" className="px-5 py-3 text-left text-[11px] font-semibold text-slate-600 uppercase tracking-wider w-[12%]">Date</th>
                                <th scope="col" className="px-5 py-3 text-left text-[11px] font-semibold text-slate-600 uppercase tracking-wider w-[16%]">Category</th>
                                <th scope="col" className="px-5 py-3 text-left text-[11px] font-semibold text-slate-600 uppercase tracking-wider w-[24%]">Production ID</th>
                                <th scope="col" className="px-5 py-3 text-left text-[11px] font-semibold text-slate-600 uppercase tracking-wider w-[12%]">Amount</th>
                                <th scope="col" className="px-5 py-3 text-left text-[11px] font-semibold text-slate-600 uppercase tracking-wider w-[26%]">Description</th>
                                <th scope="col" className="relative px-5 py-3 w-[10%]"><span className="sr-only">Actions</span></th>
                            </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100 bg-white">
                            {jobs.length === 0 ? (
                                <tr>
                                    <td colSpan={6} className="px-6 py-12 text-center text-xs text-slate-400">No productions recorded yet.</td>
                                </tr>
                            ) : jobs.map((job) => (
                            <tr 
                                key={job.id}
                                className={`hover:bg-slate-50/80 transition-colors duration-200 ${job.id === highlightedId ? 'bg-indigo-50' : ''}`}
                            >
                                <td className="px-5 py-3.5 whitespace-nowrap text-xs font-mono text-slate-500">{formatDate(job.date)}</td>
                                <td className="px-5 py-3.5 whitespace-nowrap text-xs">
                                    <span className={`px-2.5 py-1 inline-flex text-[11px] leading-4 font-semibold rounded-lg ${CATEGORY_COLORS[job.category]}`}>
                                        {job.category}
                                    </span>
                                </td>
                                <td className="px-5 py-3.5 text-xs text-slate-800 font-medium max-w-0">
                                    <div className="truncate font-mono" title={job.productionId}>{job.productionId}</div>
                                </td>
                                <td className="px-5 py-3.5 whitespace-nowrap text-xs font-mono font-semibold text-slate-800">{formatCurrency(job.amount)}</td>
                                <td className="px-5 py-3.5 text-xs text-slate-500 max-w-0">
                                    <div className="truncate" title={job.description}>{job.description || '-'}</div>
                                </td>
                                <td className="px-5 py-3.5 whitespace-nowrap text-right text-xs font-medium">
                                    <div className="flex items-center justify-end gap-3">
                                        <button
                                            onClick={() => onEdit(job)}
                                            className="p-1.5 rounded-lg hover:bg-slate-100 text-slate-400 hover:text-indigo-600 transition-colors"
                                            aria-label={`Edit production ${job.productionId}`}
                                            title="Edit"
                                        >
                                            <svg xmlns="http://www.w3.org/2000/svg" className="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                                                <path strokeLinecap="round" strokeLinejoin="round" d="M15.232 5.232l3.536 3.536m-2.036-5.036a2.5 2.5 0 113.536 3.536L6.5 21.036H3v-3.5L15.232 5.232z" />
                                            </svg>
                                        </button>
                                        <button
                                            onClick={() => setJobToDelete(job)}
                                            className="p-1.5 rounded-lg hover:bg-slate-100 text-slate-400 hover:text-rose-600 transition-colors"
                                            aria-label={`Delete production ${job.productionId}`}
                                            title="Delete"
                                        >
                                            <svg xmlns="http://www.w3.org/2000/svg" className="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                                                <path strokeLinecap="round" strokeLinejoin="round" d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16" />
                                            </svg>
                                        </button>
                                    </div>
                                </td>
                            </tr>
                            ))}
                        </tbody>
                    </table>
                </div>
                {totalPages > 1 && (
                    <div className="flex items-center justify-center gap-4 mt-6">
                        <button
                            onClick={() => onPageChange(currentPage - 1)}
                            disabled={currentPage === 1}
                            aria-label="Previous page"
                            className="inline-flex items-center justify-center w-8 h-8 text-slate-600 bg-white border border-slate-300 rounded-xl hover:bg-slate-50 disabled:opacity-30 disabled:cursor-not-allowed transition-all focus:outline-none focus:ring-2 focus:ring-indigo-500 shadow-xs"
                        >
                            <svg xmlns="http://www.w3.org/2000/svg" className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 19l-7-7 7-7" />
                            </svg>
                        </button>
                        <span className="text-xs font-medium text-slate-500 font-mono">
                            Page <span className="text-slate-800 font-bold">{currentPage}</span> of <span className="text-slate-800 font-bold">{totalPages}</span>
                        </span>
                        <button
                            onClick={() => onPageChange(currentPage + 1)}
                            disabled={currentPage === totalPages}
                            aria-label="Next page"
                            className="inline-flex items-center justify-center w-8 h-8 text-slate-600 bg-white border border-slate-300 rounded-xl hover:bg-slate-50 disabled:opacity-30 disabled:cursor-not-allowed transition-all focus:outline-none focus:ring-2 focus:ring-indigo-500 shadow-xs"
                        >
                           <svg xmlns="http://www.w3.org/2000/svg" className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 5l7 7-7 7" />
                            </svg>
                        </button>
                    </div>
                )}
            </div>

            {jobToDelete && (
                <div 
                    className="fixed inset-0 bg-slate-900/40 backdrop-blur-sm flex items-center justify-center z-50 transition-opacity duration-300"
                    aria-labelledby="modal-title"
                    role="dialog"
                    aria-modal="true"
                >
                    <div className="bg-white border border-slate-200/90 rounded-2xl shadow-2xl p-6 w-full max-w-md mx-4 transform transition-all duration-300 scale-100">
                        <h2 id="modal-title" className="text-lg font-bold text-slate-900 tracking-tight">Confirm Deletion</h2>
                        <p className="mt-2 text-xs text-slate-600 leading-relaxed">
                        Are you sure you want to delete the production <span className="font-mono text-slate-900 font-semibold">"{jobToDelete.productionId}"</span>? This action cannot be undone.
                        </p>
                        <div className="mt-6 flex justify-end space-x-3">
                        <button 
                            onClick={handleCancelDelete}
                            className="px-4 py-2 bg-white hover:bg-slate-50 text-slate-700 text-xs font-semibold rounded-xl border border-slate-300 transition-all cursor-pointer"
                        >
                            Cancel
                        </button>
                        <button 
                            onClick={handleConfirmDelete}
                            className="px-4 py-2 bg-rose-600 hover:bg-rose-700 text-white text-xs font-semibold rounded-xl shadow-md shadow-rose-600/20 transition-all cursor-pointer"
                        >
                            Delete
                        </button>
                        </div>
                    </div>
                </div>
            )}
        </>
    );
};

export default JobsTable;