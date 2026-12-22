
import React from 'react';
import { useState, useMemo, useEffect, useRef } from 'react';
import { Job, Category, MonthlyGoals, Note } from './types';
import EntriesView from './components/EntriesView';
import TranscriptsReviewsModal from './components/TranscriptsReviewsModal';
import InvestmentsTracker from './components/InvestmentsTracker';
import { CATEGORIES } from './constants';
import { getLocalDateString } from './utils';
import ExportModal from './components/ExportModal';
import { PiggyBank, DollarSign } from 'lucide-react';
import { auth, onAuthStateChanged } from '../lib/firebase';
import { saveIncomesToCloud, subscribeIncomesCloud } from '../lib/cloudSync';

const initialJobs: Job[] = [];
const initialNotes: Note[] = [];

const App: React.FC = () => {
    const [jobs, setJobs] = useState<Job[]>(() => {
        try {
            const savedJobs = localStorage.getItem('incomeTracker_jobs');
            if (savedJobs) {
                return JSON.parse(savedJobs).map((job: any) => ({
                    ...job,
                    date: new Date(job.date),
                    productionType: job.productionType || 'Regular',
                }));
            }
        } catch (error) {
            console.error("Could not parse jobs from localStorage", error);
        }
        return initialJobs;
    });

    const [notes, setNotes] = useState<Note[]>(() => {
        try {
            const savedNotes = localStorage.getItem('incomeTracker_notes');
            if (savedNotes) {
                return JSON.parse(savedNotes).map((note: any) => ({
                    ...note,
                    date: new Date(note.date),
                }));
            }
        } catch (error) {
            console.error("Could not parse notes from localStorage", error);
        }
        return initialNotes;
    });

    const [monthlyGoals, setMonthlyGoals] = useState<MonthlyGoals>(() => {
        try {
            const savedGoals = localStorage.getItem('incomeTracker_monthlyGoals');
            return savedGoals ? JSON.parse(savedGoals) : {};
        } catch (error) {
            console.error("Could not parse monthly goals from localStorage", error);
            return {};
        }
    });

    const [city, setCity] = useState<string>(() => {
        try {
            const savedCity = localStorage.getItem('incomeTracker_city');
            return savedCity ? JSON.parse(savedCity) : '';
        } catch (error) {
            console.error("Could not parse city from localStorage", error);
            return '';
        }
    });

    const [exchangeRate, setExchangeRate] = useState<number>(() => {
        try {
            const savedRate = localStorage.getItem('incomeTracker_exchangeRate');
            return savedRate ? JSON.parse(savedRate).rate : 4.0;
        } catch {
            return 4.0;
        }
    });
    
    const [showScrollToTop, setShowScrollToTop] = useState(false);
    const [isImporting, setIsImporting] = useState(false);
    const [importSummary, setImportSummary] = useState<{ added: number; skipped: number; notesAdded: number } | null>(null);
    const [jobAddedSignal, setJobAddedSignal] = useState(0);
    const [isExportModalOpen, setIsExportModalOpen] = useState(false);
    const [importSignal, setImportSignal] = useState(0);
    const [currentView, setCurrentView] = useState<'incomes' | 'investments'>('incomes');
    const [toastMessage, setToastMessage] = useState<{ type: 'error' | 'info'; text: string } | null>(null);
    const toastTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

    const showToast = (type: 'error' | 'info', text: string) => {
        setToastMessage({ type, text });
        if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
        toastTimerRef.current = setTimeout(() => setToastMessage(null), 5000);
    };

    useEffect(() => {
        return () => {
            if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
        };
    }, []);

    // Fetch exchange rate once a day
    useEffect(() => {
        const fetchExchangeRate = async () => {
            const today = getLocalDateString();
            const savedData = localStorage.getItem('incomeTracker_exchangeRate');
            
            if (savedData) {
                const { rate, date } = JSON.parse(savedData);
                if (date === today) {
                    setExchangeRate(rate);
                    return;
                }
            }

            try {
                // Fetch from National Bank of Poland API (official mid-rate)
                const response = await fetch('https://api.nbp.pl/api/exchangerates/rates/a/usd/?format=json');
                if (!response.ok) throw new Error('Failed to fetch rate');
                const data = await response.json();
                const newRate = data.rates[0].mid;
                setExchangeRate(newRate);
                localStorage.setItem('incomeTracker_exchangeRate', JSON.stringify({ rate: newRate, date: today }));
            } catch (error) {
                console.warn("Could not fetch market exchange rate, using existing or default.", error);
            }
        };

        fetchExchangeRate();
    }, []);

    const isRemoteUpdate = useRef(false);
    const lastSavedHash = useRef('');
    const isCloudLoaded = useRef(false);
    const hasUserMutated = useRef(false);

    // Real-time Cloud Firestore sync
    useEffect(() => {
        let unsubscribeSnapshot: (() => void) | null = null;
        const unsubscribeAuth = onAuthStateChanged(auth, (user) => {
            if (user) {
                unsubscribeSnapshot = subscribeIncomesCloud(user.uid, (cloudData) => {
                    const hash = JSON.stringify(cloudData);
                    isCloudLoaded.current = true;
                    if (hash !== lastSavedHash.current) {
                        isRemoteUpdate.current = true;
                        lastSavedHash.current = hash;
                        setJobs(cloudData.jobs);
                        setNotes(cloudData.notes);
                        setMonthlyGoals(cloudData.monthlyGoals);
                        if (cloudData.city) setCity(cloudData.city);
                    }
                });
            } else {
                if (unsubscribeSnapshot) {
                    unsubscribeSnapshot();
                    unsubscribeSnapshot = null;
                }
            }
        });

        return () => {
            unsubscribeAuth();
            if (unsubscribeSnapshot) unsubscribeSnapshot();
        };
    }, []);

    // Consolidate auto-save to cloud and local storage only when explicitly mutated by user
    useEffect(() => {
        const currentData = { jobs, notes, monthlyGoals, city };
        const hash = JSON.stringify(currentData);

        try {
            localStorage.setItem('incomeTracker_jobs', JSON.stringify(jobs));
            localStorage.setItem('incomeTracker_notes', JSON.stringify(notes));
            localStorage.setItem('incomeTracker_monthlyGoals', JSON.stringify(monthlyGoals));
            localStorage.setItem('incomeTracker_city', JSON.stringify(city));
        } catch (error) {
            console.error("Could not save to localStorage", error);
        }

        // If this update was triggered by incoming cloud data, do not echo it back
        if (isRemoteUpdate.current) {
            isRemoteUpdate.current = false;
            return;
        }

        // CRITICAL: NEVER overwrite cloud with initial local state before cloud has finished loading!
        // And only save to cloud if the user has actually interacted/mutated data or cloud is verified empty.
        if (!hasUserMutated.current) {
            return;
        }

        if (hash === lastSavedHash.current) {
            return;
        }

        lastSavedHash.current = hash;

        if (auth.currentUser) {
            saveIncomesToCloud(auth.currentUser.uid, currentData);
        }
    }, [jobs, notes, monthlyGoals, city]);

    useEffect(() => {
        const handleScroll = () => {
            const mainContainer = document.querySelector('main');
            const scrollY = window.scrollY || (mainContainer ? mainContainer.scrollTop : 0);
            if (scrollY > 300) {
                setShowScrollToTop(true);
            } else {
                setShowScrollToTop(false);
            }
        };

        window.addEventListener('scroll', handleScroll, { passive: true });
        const mainContainer = document.querySelector('main');
        if (mainContainer) {
            mainContainer.addEventListener('scroll', handleScroll, { passive: true });
        }
        return () => {
            window.removeEventListener('scroll', handleScroll);
            if (mainContainer) {
                mainContainer.removeEventListener('scroll', handleScroll);
            }
        };
    }, []);


    const sortedJobs = useMemo(() => {
        return [...jobs].sort((a, b) => b.date.getTime() - a.date.getTime());
    }, [jobs]);

    const handleAddJob = (job: Omit<Job, 'id' | 'date' | 'amount'> & { amount?: number }): boolean => {
        const isDuplicate = jobs.some(
            existingJob => existingJob.productionId.trim().toLowerCase() === job.productionId.trim().toLowerCase()
        );

        if (isDuplicate) {
            return false;
        }
        
        let calculatedAmount = job.amount || 0;

        if (job.productionType === 'Extra' && job.duration) {
            const [minutes, seconds] = job.duration.split(':').map(Number);
            const totalSeconds = (minutes * 60) + (seconds || 0);
            let ratePerMinute = 0;
            if (job.category === Category.DUBBING) {
                ratePerMinute = 6;
            } else if (job.category === Category.AUDIOBOOK) {
                ratePerMinute = 4;
            }
            calculatedAmount = (totalSeconds / 60) * ratePerMinute;
        }

        const newJob: Job = {
            ...job,
            id: new Date().getTime().toString(),
            date: new Date(),
            amount: calculatedAmount,
            productionType: job.productionType || 'Regular',
        };
        hasUserMutated.current = true;
        setJobs(prevJobs => [newJob, ...prevJobs]);
        setJobAddedSignal(prev => prev + 1);
        return true;
    };

    const handleAddJobsBatch = (
        newEntries: Array<Omit<Job, 'id' | 'date' | 'amount'> & { amount: number }>
    ): { added: number; totalAmount: number } => {
        if (!newEntries.length) return { added: 0, totalAmount: 0 };

        const existingIds = new Set(
            jobs.map(existingJob => existingJob.productionId.trim().toLowerCase())
        );

        const baseTime = Date.now();
        const jobsToInsert: Job[] = [];

        newEntries.forEach((entry, index) => {
            const normalizedId = entry.productionId.trim().toLowerCase();
            if (!normalizedId || existingIds.has(normalizedId)) {
                return;
            }
            existingIds.add(normalizedId);
            jobsToInsert.push({
                ...entry,
                productionId: entry.productionId.trim(),
                id: `${baseTime}-${index}-${Math.random().toString(36).slice(2, 7)}`,
                date: new Date(baseTime - index),
                amount: entry.amount,
                productionType: entry.productionType || 'Regular',
            });
        });

        if (jobsToInsert.length === 0) {
            return { added: 0, totalAmount: 0 };
        }

        const totalAmount = Math.round(
            jobsToInsert.reduce((sum, item) => sum + item.amount, 0) * 100
        ) / 100;

        hasUserMutated.current = true;
        setJobs(prevJobs => [...jobsToInsert, ...prevJobs]);
        setJobAddedSignal(prev => prev + 1);
        showToast(
            'info',
            `Registered ${jobsToInsert.length} production${jobsToInsert.length === 1 ? '' : 's'} (${new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD' }).format(totalAmount)}).`
        );

        return { added: jobsToInsert.length, totalAmount };
    };

    const handleUpdateJob = (updatedJob: Job) => {
        let finalJob = { ...updatedJob };

        if (finalJob.productionType === 'Extra' && finalJob.duration) {
            const [minutes, seconds] = finalJob.duration.split(':').map(Number);
            const totalSeconds = (minutes * 60) + (seconds || 0);
            let ratePerMinute = 0;
            if (finalJob.category === Category.DUBBING) {
                ratePerMinute = 6;
            } else if (finalJob.category === Category.AUDIOBOOK) {
                ratePerMinute = 4;
            }
            finalJob.amount = (totalSeconds / 60) * ratePerMinute;
        }

        hasUserMutated.current = true;
        setJobs(prevJobs => prevJobs.map(job => (job.id === finalJob.id ? finalJob : job)));
    };

    const handleDeleteJob = (jobId: string) => {
        hasUserMutated.current = true;
        setJobs(prevJobs => prevJobs.filter(job => job.id !== jobId));
    };

    const handleAddNote = (note: Omit<Note, 'id'>) => {
        const newNote: Note = {
            ...note,
            id: new Date().getTime().toString() + Math.random().toString(36).substr(2, 9),
        };
        hasUserMutated.current = true;
        setNotes(prevNotes => [newNote, ...prevNotes]);
    };

    const handleUpdateNote = (updatedNote: Note) => {
        hasUserMutated.current = true;
        setNotes(prevNotes => prevNotes.map(note => (note.id === updatedNote.id ? updatedNote : note)));
    };

    const handleDeleteNote = (noteId: string) => {
        hasUserMutated.current = true;
        setNotes(prevNotes => prevNotes.filter(note => note.id !== noteId));
    };

    const scrollToTop = (event: React.MouseEvent<HTMLButtonElement>) => {
        window.scrollTo({
            top: 0,
            behavior: 'smooth'
        });
        const mainContainer = document.querySelector('main');
        if (mainContainer) {
            mainContainer.scrollTo({
                top: 0,
                behavior: 'smooth'
            });
        }
        event.currentTarget.blur();
    };

    const handleExportData = () => {
        setIsExportModalOpen(true);
    };

    const performJsonExport = () => {
        try {
            const serializableJobs = jobs.map(job => ({
                ...job,
                date: job.date.toISOString(),
            }));
            
            const serializableNotes = notes.map(note => ({
                ...note,
                date: note.date.toISOString(),
            }));

            const savedTimeLogs = localStorage.getItem('incomeTracker_timeLogs');
            const timeLogs = savedTimeLogs ? JSON.parse(savedTimeLogs) : [];

            const data = {
                jobs: serializableJobs,
                notes: serializableNotes,
                monthlyGoals,
                city,
                timeLogs,
                exportDate: new Date().toLocaleString('pl-PL'),
            };
            const jsonString = JSON.stringify(data, null, 2);
            const blob = new Blob([jsonString], { type: "application/json" });
            const url = URL.createObjectURL(blob);
            const a = document.createElement("a");
            a.href = url;
            a.download = `incomes-tracker-backup-${getLocalDateString()}.json`;
            document.body.appendChild(a);
            a.click();
            document.body.removeChild(a);
            URL.revokeObjectURL(url);
        } catch (error) {
            console.error("Failed to export data", error);
            showToast('error', 'An error occurred while exporting your data.');
        }
    };

    const performCsvExport = (startDateStr: string, endDateStr: string) => {
        try {
            const startDate = new Date(startDateStr);
            const endDate = new Date(endDateStr);
            endDate.setHours(23, 59, 59, 999); // End of day

            const filteredJobs = jobs.filter(job => {
                const jobDate = new Date(job.date);
                return jobDate >= startDate && jobDate <= endDate;
            }).sort((a, b) => a.date.getTime() - b.date.getTime());

            if (filteredJobs.length === 0) {
                showToast('info', 'No entries found for the selected date range.');
                return;
            }

            const headers = ["Date", "Production ID", "Type", "Category", "Amount/Duration", "Description"];
            const rows = filteredJobs.map(job => [
                getLocalDateString(job.date),
                job.productionId,
                job.productionType,
                job.category,
                job.productionType === 'Regular' ? job.amount.toString() : job.duration || '',
                job.description || ''
            ]);

            const csvContent = [
                headers.join(","),
                ...rows.map(row => row.map(cell => `"${cell.replace(/"/g, '""')}"`).join(","))
            ].join("\n");

            const blob = new Blob([csvContent], { type: "text/csv;charset=utf-8;" });
            const url = URL.createObjectURL(blob);
            const a = document.createElement("a");
            a.href = url;
            a.download = `incomes-tracker-export-${startDateStr}-to-${endDateStr}.csv`;
            document.body.appendChild(a);
            a.click();
            document.body.removeChild(a);
            URL.revokeObjectURL(url);
        } catch (error) {
            console.error("Failed to export CSV", error);
            showToast('error', 'An error occurred while exporting CSV.');
        }
    };

    const handleImportData = (event: React.ChangeEvent<HTMLInputElement>) => {
        const file = event.target.files?.[0];
        if (event.target) {
            event.target.value = '';
        }
        if (!file) return;

        setIsImporting(true);
        const reader = new FileReader();

        reader.onload = (e) => {
            try {
                const text = e.target?.result;
                if (typeof text !== 'string') {
                    throw new Error("Could not read file as text.");
                }

                const importedData = JSON.parse(text);

                // Import Jobs
                let newJobsCount = 0;
                let skippedCount = 0;
                if (importedData.jobs && Array.isArray(importedData.jobs)) {
                    const validatedJobs: Job[] = importedData.jobs.map((job: any, index: number) => {
                        if (!job || typeof job.id !== 'string' || typeof job.productionId !== 'string' || typeof job.amount !== 'number' || typeof job.category !== 'string' || typeof job.date !== 'string') {
                            throw new Error(`Entry #${index + 1} has missing or invalid fields.`);
                        }
                        const jobCategory = job.category as Category;
                        if (!CATEGORIES.includes(jobCategory)) {
                            throw new Error(`Entry #${index + 1} has an unknown category: "${jobCategory}".`);
                        }
                        const date = new Date(job.date);
                        if (isNaN(date.getTime())) {
                            throw new Error(`Entry #${index + 1} has an invalid date.`);
                        }
                         const productionType = job.productionType || 'Regular';
                         if (productionType !== 'Regular' && productionType !== 'Extra') {
                           throw new Error(`Entry #${index + 1} has an invalid productionType: "${productionType}".`);
                         }

                         return { 
                            id: job.id, 
                            productionId: job.productionId,
                            amount: job.amount,
                            category: jobCategory, 
                            date,
                            productionType,
                            duration: job.duration,
                            description: job.description,
                        };
                    });
                    
                    const existingProductionIds = new Set(jobs.map(job => job.productionId.trim().toLowerCase()));
                    const newJobsToAdd: Job[] = [];

                    for (const importedJob of validatedJobs) {
                        const trimmedId = importedJob.productionId.trim().toLowerCase();
                        if (existingProductionIds.has(trimmedId)) {
                            skippedCount++;
                        } else {
                            newJobsToAdd.push(importedJob);
                            existingProductionIds.add(trimmedId);
                        }
                    }
                    
                    if (newJobsToAdd.length > 0) {
                        hasUserMutated.current = true;
                        setJobs(prevJobs => [...newJobsToAdd, ...prevJobs]);
                        newJobsCount = newJobsToAdd.length;
                    }
                }
                
                // Import Notes
                let newNotesCount = 0;
                if (importedData.notes && Array.isArray(importedData.notes)) {
                    const validatedNotes: Note[] = importedData.notes.map((note: any) => ({
                        id: note.id || new Date().getTime().toString() + Math.random().toString(36).substr(2, 9),
                        date: new Date(note.date),
                        description: note.description
                    }));
                    
                    // Simple merge for notes, avoiding exact duplicates based on date + description
                    const existingNotesSet = new Set(notes.map(n => `${n.date.toISOString()}|${n.description}`));
                    const newNotesToAdd: Note[] = [];
                    
                    for (const importedNote of validatedNotes) {
                         const key = `${importedNote.date.toISOString()}|${importedNote.description}`;
                         if (!existingNotesSet.has(key)) {
                             newNotesToAdd.push(importedNote);
                             existingNotesSet.add(key);
                         }
                    }

                    if (newNotesToAdd.length > 0) {
                        hasUserMutated.current = true;
                        setNotes(prevNotes => [...newNotesToAdd, ...prevNotes]);
                        newNotesCount = newNotesToAdd.length;
                    }
                }

                setImportSummary({ added: newJobsCount, skipped: skippedCount, notesAdded: newNotesCount });

                if (importedData.monthlyGoals && typeof importedData.monthlyGoals === 'object' && !Array.isArray(importedData.monthlyGoals)) {
                    hasUserMutated.current = true;
                    setMonthlyGoals(prevGoals => ({...prevGoals, ...importedData.monthlyGoals}));
                } else if (importedData.monthlyGoal && typeof importedData.monthlyGoal === 'number') {
                    hasUserMutated.current = true;
                    const currentYear = new Date().getFullYear();
                    const currentMonth = new Date().getMonth() + 1;
                    const currentMonthKey = `${currentYear}-${String(currentMonth).padStart(2, '0')}`;
                    setMonthlyGoals(prevGoals => ({...prevGoals, [currentMonthKey]: importedData.monthlyGoal}));
                }

                if (importedData.city && typeof importedData.city === 'string') {
                    hasUserMutated.current = true;
                    setCity(importedData.city);
                }

                if (importedData.timeLogs && Array.isArray(importedData.timeLogs)) {
                    const savedTimeLogs = localStorage.getItem('incomeTracker_timeLogs');
                    const existingLogs = savedTimeLogs ? JSON.parse(savedTimeLogs) : [];
                    
                    // Merge time logs based on date
                    const logsMap = new Map<string, any>(existingLogs.map((log: any) => [log.date, log]));
                    
                    for (const importedLog of importedData.timeLogs) {
                        if (importedLog && typeof importedLog.date === 'string' && typeof importedLog.effectiveTime === 'number' && typeof importedLog.totalTime === 'number') {
                            const existing = logsMap.get(importedLog.date);
                            if (existing) {
                                // If log for date exists, take the maximum of both to avoid losing data
                                existing.effectiveTime = Math.max(existing.effectiveTime, importedLog.effectiveTime);
                                existing.totalTime = Math.max(existing.totalTime, importedLog.totalTime);
                            } else {
                                logsMap.set(importedLog.date, importedLog);
                            }
                        }
                    }
                    
                    const mergedLogs = Array.from(logsMap.values());
                    localStorage.setItem('incomeTracker_timeLogs', JSON.stringify(mergedLogs));
                    setImportSignal(prev => prev + 1);
                }

            } catch (error: any) {
                console.error("Failed to import data", error);
                showToast('error', `An error occurred while importing: ${error.message}`);
            } finally {
                setIsImporting(false);
            }
        };

        reader.onerror = () => {
            console.error("FileReader error");
            showToast('error', 'An error occurred while reading the file.');
            setIsImporting(false);
        };

        reader.readAsText(file);
    };
    
    const currentYear = new Date().getFullYear();
    const currentMonth = new Date().getMonth() + 1;
    const currentMonthKey = `${currentYear}-${String(currentMonth).padStart(2, '0')}`;
    const currentMonthlyGoal = monthlyGoals[currentMonthKey] || 0;

    const totalIncomeCurrentMonth = useMemo(() => {
        return jobs
            .filter(job => job.date.getFullYear() === currentYear && job.date.getMonth() === currentMonth - 1)
            .reduce((sum, job) => sum + job.amount, 0);
    }, [jobs, currentYear, currentMonth]);

    return (
        <div className="min-h-screen">
            {toastMessage && (
                <div
                    role="status"
                    className={`fixed top-4 right-4 z-[110] max-w-md flex items-center gap-3 px-4 py-3 rounded-xl shadow-lg border text-sm font-medium ${
                        toastMessage.type === 'error'
                            ? 'bg-rose-50 border-rose-200 text-rose-900'
                            : 'bg-indigo-50 border-indigo-200 text-indigo-900'
                    }`}
                >
                    <span className="flex-1">{toastMessage.text}</span>
                    <button
                        type="button"
                        onClick={() => setToastMessage(null)}
                        className="px-1.5 py-0.5 rounded hover:bg-black/5 transition-colors cursor-pointer"
                        aria-label="Dismiss notification"
                    >
                        &times;
                    </button>
                </div>
            )}
            {isImporting && (
                <div className="fixed inset-0 bg-slate-900/30 backdrop-blur-sm flex flex-col items-center justify-center z-[100] transition-opacity duration-300">
                    <svg className="animate-spin h-12 w-12 text-indigo-600" xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24">
                        <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4"></circle>
                        <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"></path>
                    </svg>
                    <p className="mt-4 text-base font-semibold text-slate-700">Importing data...</p>
                </div>
            )}
            {importSummary && (
                <div className="fixed inset-0 bg-slate-900/40 backdrop-blur-sm flex items-center justify-center z-50 transition-opacity duration-300">
                    <div className="bg-white border border-slate-200/90 rounded-2xl shadow-2xl p-6 w-full max-w-md mx-4 transform transition-all duration-300 scale-100">
                        <div className="flex justify-between items-center mb-4 pb-3 border-b border-slate-100">
                            <h2 className="text-lg font-bold text-slate-900">Import Complete</h2>
                            <button onClick={() => setImportSummary(null)} className="w-8 h-8 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-500 hover:text-slate-800 flex items-center justify-center transition-colors text-lg">&times;</button>
                        </div>
                        <div>
                            <p className="text-slate-600 text-sm">Your data has been merged successfully.</p>
                            <ul className="mt-4 space-y-2 text-sm">
                                <li className="flex justify-between items-center bg-slate-50 border border-slate-200/60 p-3 rounded-xl">
                                    <span className="text-slate-600 font-medium">Jobs added:</span>
                                    <span className="font-bold text-base font-mono text-emerald-600">{importSummary.added}</span>
                                </li>
                                <li className="flex justify-between items-center bg-slate-50 border border-slate-200/60 p-3 rounded-xl">
                                    <span className="text-slate-600 font-medium">Notes added:</span>
                                    <span className="font-bold text-base font-mono text-indigo-600">{importSummary.notesAdded}</span>
                                </li>
                                <li className="flex justify-between items-center bg-slate-50 border border-slate-200/60 p-3 rounded-xl">
                                    <span className="text-slate-600 font-medium">Duplicate jobs skipped:</span>
                                    <span className="font-bold text-base font-mono text-amber-600">{importSummary.skipped}</span>
                                </li>
                            </ul>
                        </div>
                        <div className="mt-6 flex justify-end">
                            <button 
                                onClick={() => setImportSummary(null)}
                                className="px-5 py-2 bg-indigo-600 text-white text-xs font-semibold rounded-xl hover:bg-indigo-700 shadow-md shadow-indigo-500/20 focus:outline-none focus:ring-2 focus:ring-indigo-500 transition-all"
                            >
                                OK
                            </button>
                        </div>
                    </div>
                </div>
            )}
            <header className="bg-white/80 border-b border-slate-200/80 sticky top-0 z-20 backdrop-blur-md shadow-xs">
                <div className="w-full max-w-[1140px] mx-auto px-4 sm:px-6 lg:px-8">
                    <div className="flex items-center justify-between h-16">
                        <div className="flex items-center gap-3">
                            <div className={`w-9 h-9 rounded-xl flex items-center justify-center shadow-md ring-1 ring-black/5 ${
                                currentView === 'incomes' 
                                ? 'bg-gradient-to-br from-indigo-500 to-indigo-700 shadow-indigo-500/25' 
                                : 'bg-gradient-to-br from-emerald-500 to-emerald-700 shadow-emerald-500/25'
                            }`}>
                                {currentView === 'incomes' ? (
                                    <DollarSign className="w-5 h-5 text-white" />
                                ) : (
                                    <PiggyBank className="w-5 h-5 text-white" />
                                )}
                            </div>
                            <div>
                                <h1 className="text-lg font-bold text-slate-900 tracking-tight flex items-center gap-2">
                                    {currentView === 'incomes' ? 'Incomes Tracker' : 'Investments Tracker'}
                                </h1>
                            </div>
                        </div>
                         <div className="flex items-center gap-2">
                            <button
                                onClick={() => setCurrentView(currentView === 'incomes' ? 'investments' : 'incomes')}
                                aria-label="Switch view"
                                className="flex items-center gap-2 px-3.5 py-1.5 rounded-xl bg-white hover:bg-slate-50 border border-slate-200/90 text-slate-700 hover:text-slate-900 text-xs font-semibold hover:border-slate-300 focus:outline-none focus:ring-0 outline-none transition-all shadow-xs"
                            >
                                {currentView === 'incomes' ? (
                                    <>
                                        <PiggyBank className="w-4 h-4 text-emerald-600" />
                                        <span>Investments</span>
                                    </>
                                ) : (
                                    <>
                                        <DollarSign className="w-4 h-4 text-indigo-600" />
                                        <span>Incomes</span>
                                    </>
                                )}
                            </button>
                            <button
                                onClick={scrollToTop}
                                aria-label="Scroll to top"
                                className={`
                                    flex items-center justify-center w-9 h-9 rounded-xl bg-white hover:bg-slate-50 border border-slate-200/90
                                    focus:outline-none focus:ring-2 focus:ring-indigo-500
                                    transition-all duration-300 shadow-xs
                                    ${showScrollToTop ? 'opacity-100' : 'opacity-0 pointer-events-none'}
                                `}
                            >
                                <svg xmlns="http://www.w3.org/2000/svg" className="h-5 w-5 text-slate-600" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 15l7-7 7 7" />
                                </svg>
                            </button>
                        </div>
                    </div>
                </div>
            </header>

            <main className="w-full max-w-[1140px] mx-auto p-4 sm:p-6 lg:p-8">
                 {currentView === 'incomes' ? (
                     <>
                         <EntriesView 
                            jobs={sortedJobs} 
                            notes={notes}
                            onAddJob={handleAddJob} 
                            onAddJobsBatch={handleAddJobsBatch}
                            onUpdateJob={handleUpdateJob} 
                            onDeleteJob={handleDeleteJob}
                            onAddNote={handleAddNote}
                            onUpdateNote={handleUpdateNote}
                            onDeleteNote={handleDeleteNote}
                            monthlyGoals={monthlyGoals}
                            onMonthlyGoalsChange={(goals) => {
                                hasUserMutated.current = true;
                                setMonthlyGoals(goals);
                            }}
                            currentMonthlyGoal={currentMonthlyGoal}
                            city={city}
                            onCityChange={(newCity) => {
                                hasUserMutated.current = true;
                                setCity(newCity);
                            }}
                            onExportData={handleExportData}
                            onImportData={handleImportData}
                            exchangeRate={exchangeRate}
                            jobAddedSignal={jobAddedSignal}
                            importSignal={importSignal}
                        />
                     </>
                 ) : (
                     <InvestmentsTracker jobs={jobs} exchangeRate={exchangeRate} />
                 )}
            </main>
            <ExportModal 
                isOpen={isExportModalOpen}
                onClose={() => setIsExportModalOpen(false)}
                onExportJson={performJsonExport}
                onExportCsv={performCsvExport}
            />
            <TranscriptsReviewsModal />
        </div>
    );
};

export default App;
