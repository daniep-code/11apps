import React, { useState, useMemo, useEffect } from 'react';
import { Job } from '../types';
import { CATEGORY_COLORS } from '../constants';

interface ExtraJobsTableProps {
  jobs: Job[];
}

const ExtraJobsTable: React.FC<ExtraJobsTableProps> = ({ jobs }) => {
    const [currentPage, setCurrentPage] = useState(1);
    const [selectedJobIds, setSelectedJobIds] = useState<Set<string>>(new Set());
    const [copyButtonText, setCopyButtonText] = useState('Copy Selected');

    const ITEMS_PER_PAGE = 5;

    const sortedJobs = useMemo(() => {
        return [...jobs].sort((a, b) => b.date.getTime() - a.date.getTime());
    }, [jobs]);

    const totalPages = useMemo(() => Math.ceil(sortedJobs.length / ITEMS_PER_PAGE), [sortedJobs.length]);

    const paginatedJobs = useMemo(() => {
        const startIndex = (currentPage - 1) * ITEMS_PER_PAGE;
        return sortedJobs.slice(startIndex, startIndex + ITEMS_PER_PAGE);
    }, [sortedJobs, currentPage]);
    
    useEffect(() => {
        setSelectedJobIds(new Set());
    }, [jobs, currentPage]);


    const formatDate = (date: Date): string => {
        const day = String(date.getDate()).padStart(2, '0');
        const month = String(date.getMonth() + 1).padStart(2, '0');
        const year = date.getFullYear();
        return `${day}/${month}/${year}`;
    };

    const handleSelectAll = (e: React.ChangeEvent<HTMLInputElement>) => {
        const newSelectedJobIds = new Set<string>();
        if (e.target.checked) {
            paginatedJobs.forEach(job => newSelectedJobIds.add(job.id));
        }
        setSelectedJobIds(newSelectedJobIds);
    };

    const handleSelectOne = (jobId: string) => {
        const newSelectedJobIds = new Set(selectedJobIds);
        if (newSelectedJobIds.has(jobId)) {
            newSelectedJobIds.delete(jobId);
        } else {
            newSelectedJobIds.add(jobId);
        }
        setSelectedJobIds(newSelectedJobIds);
    };

    const handleCopySelected = () => {
        const selectedJobs = sortedJobs.filter(job => selectedJobIds.has(job.id));
        const header = "Date\tProduction ID\tCategory\tDuration\tDescription\n";
        const tsvContent = selectedJobs.map(job => {
            return [
                formatDate(job.date),
                job.productionId,
                job.category,
                job.duration || '',
                job.description || ''
            ].join('\t');
        }).join('\n');
        
        navigator.clipboard.writeText(header + tsvContent).then(() => {
            setCopyButtonText('Copied!');
            setTimeout(() => setCopyButtonText('Copy Selected'), 2000);
        }).catch(err => {
            console.error('Failed to copy text: ', err);
            alert('Failed to copy to clipboard.');
        });
    };
    
    const isAllOnPageSelected = paginatedJobs.length > 0 && paginatedJobs.every(job => selectedJobIds.has(job.id));
  
    return (
        <div className="bg-white/85 shadow-md shadow-slate-200/50 border border-slate-200/90 rounded-2xl p-6 backdrop-blur-md">
            <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4 mb-6">
                <div>
                    <h2 className="text-xl font-bold text-slate-900 tracking-tight">Extra Production Entries</h2>
                </div>
                {selectedJobIds.size > 0 && (
                     <button
                        onClick={handleCopySelected}
                        className="justify-center py-2 px-4 border border-indigo-600 rounded-xl shadow-md shadow-indigo-500/20 text-xs font-semibold text-white bg-indigo-600 hover:bg-indigo-700 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-indigo-500 transition-all cursor-pointer"
                    >
                        {copyButtonText === 'Copied!' ? copyButtonText : `Copy Selected (${selectedJobIds.size})`}
                    </button>
                )}
            </div>
            
            <div className="overflow-x-auto rounded-xl border border-slate-200/90">
                <table className="w-full divide-y divide-slate-200/90 table-fixed">
                    <thead className="bg-slate-50/90">
                        <tr>
                            <th scope="col" className="px-6 py-3 text-left text-[11px] font-semibold text-slate-600 uppercase tracking-wider w-[12%]">Date</th>
                            <th scope="col" className="px-6 py-3 text-left text-[11px] font-semibold text-slate-600 uppercase tracking-wider w-[23%]">Production ID</th>
                            <th scope="col" className="px-6 py-3 text-left text-[11px] font-semibold text-slate-600 uppercase tracking-wider w-[15%]">Category</th>
                            <th scope="col" className="px-6 py-3 text-left text-[11px] font-semibold text-slate-600 uppercase tracking-wider w-[12%]">Duration</th>
                            <th scope="col" className="px-6 py-3 text-left text-[11px] font-semibold text-slate-600 uppercase tracking-wider w-[28%]">Description</th>
                            <th scope="col" className="px-6 py-3 text-right w-[10%]">
                                <label htmlFor="select-all-extra" className="sr-only">Select all</label>
                                <input
                                    id="select-all-extra"
                                    type="checkbox"
                                    className="h-4 w-4 rounded-md border-slate-300 bg-white text-indigo-600 focus:ring-indigo-500 cursor-pointer"
                                    checked={isAllOnPageSelected}
                                    onChange={handleSelectAll}
                                />
                            </th>
                        </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 bg-white">
                        {paginatedJobs.length === 0 ? (
                             <tr>
                                <td colSpan={6} className="px-6 py-12 text-center text-xs text-slate-400">No extra productions recorded yet.</td>
                            </tr>
                        ) : paginatedJobs.map((job) => (
                        <tr key={job.id} className={`transition-colors duration-200 ${selectedJobIds.has(job.id) ? 'bg-indigo-50/50' : 'hover:bg-slate-50/80'}`}>
                            <td className="px-6 py-4 whitespace-nowrap text-xs font-mono text-slate-500">{formatDate(job.date)}</td>
                            <td className="px-6 py-4 text-xs font-mono font-medium text-slate-800 max-w-0">
                                <div className="truncate" title={job.productionId}>{job.productionId}</div>
                            </td>
                             <td className="px-6 py-4 whitespace-nowrap text-xs">
                                <span className={`px-2.5 py-0.5 inline-flex text-xs leading-5 font-semibold rounded-full ${CATEGORY_COLORS[job.category]}`}>
                                    {job.category}
                                </span>
                            </td>
                            <td className="px-6 py-4 whitespace-nowrap text-xs font-mono text-slate-600">{job.duration}</td>
                            <td className="px-6 py-4 text-xs text-slate-600 max-w-0">
                                <div className="truncate" title={job.description}>{job.description || '-'}</div>
                            </td>
                            <td className="px-6 py-4 whitespace-nowrap text-right">
                                <label htmlFor={`select-job-${job.id}`} className="sr-only">Select job {job.productionId}</label>
                                <input
                                    id={`select-job-${job.id}`}
                                    type="checkbox"
                                    className="h-4 w-4 rounded-md border-slate-300 bg-white text-indigo-600 focus:ring-indigo-500 cursor-pointer"
                                    checked={selectedJobIds.has(job.id)}
                                    onChange={() => handleSelectOne(job.id)}
                                />
                            </td>
                        </tr>
                        ))}
                    </tbody>
                </table>
            </div>
             {totalPages > 1 && (
                <div className="flex items-center justify-center gap-4 mt-6">
                    <button
                        onClick={() => setCurrentPage(currentPage - 1)}
                        disabled={currentPage === 1}
                        aria-label="Previous page"
                        className="inline-flex items-center justify-center w-8 h-8 text-slate-600 bg-slate-100 hover:bg-slate-200 rounded-full disabled:opacity-40 disabled:cursor-not-allowed transition-colors focus:outline-none focus:ring-2 focus:ring-indigo-500 cursor-pointer"
                    >
                        <svg xmlns="http://www.w3.org/2000/svg" className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 19l-7-7 7-7" />
                        </svg>
                    </button>
                    <span className="text-xs font-medium text-slate-600">
                        Page {currentPage} of {totalPages}
                    </span>
                    <button
                        onClick={() => setCurrentPage(currentPage + 1)}
                        disabled={currentPage === totalPages}
                        aria-label="Next page"
                        className="inline-flex items-center justify-center w-8 h-8 text-slate-600 bg-slate-100 hover:bg-slate-200 rounded-full disabled:opacity-40 disabled:cursor-not-allowed transition-colors focus:outline-none focus:ring-2 focus:ring-indigo-500 cursor-pointer"
                    >
                       <svg xmlns="http://www.w3.org/2000/svg" className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 5l7 7-7 7" />
                        </svg>
                    </button>
                </div>
            )}
        </div>
    );
};

export default ExtraJobsTable;