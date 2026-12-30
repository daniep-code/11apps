
import React, { useState, useEffect, useMemo, useCallback, useRef } from 'react';
import { ClipboardPaste } from 'lucide-react';
import { Job, HolidayData, MonthlyGoals, Note } from '../types';
import { fetchHolidayData as fetchHolidaysAndZone } from '../services/geminiService';
import JobForm from './JobForm';
import JobsTable from './JobsTable';
import StatsView from './StatsView';
import AnimatedNumber from './AnimatedNumber';
import TimeControl from './TimeControl';
import PasteHistoryModal from './PasteHistoryModal';
import {
  parseHistoryTsv,
  PasteHistoryParseResult,
  ParsedTsvProduction,
} from '../utils/pasteHistoryParser';

interface EntriesViewProps {
  jobs: Job[];
  notes: Note[];
  onAddJob: (job: Omit<Job, 'id' | 'date' | 'amount'> & { amount?: number }) => boolean;
  onAddJobsBatch: (
    entries: Array<Omit<Job, 'id' | 'date' | 'amount'> & { amount: number }>
  ) => { added: number; totalAmount: number };
  onUpdateJob: (job: Job) => void;
  onDeleteJob: (id: string) => void;
  onAddNote: (note: Omit<Note, 'id'>) => void;
  onUpdateNote: (note: Note) => void;
  onDeleteNote: (id: string) => void;
  monthlyGoals: MonthlyGoals;
  onMonthlyGoalsChange: (goals: MonthlyGoals) => void;
  currentMonthlyGoal: number;
  city: string;
  onCityChange: (city: string) => void;
  onExportData: () => void;
  onImportData: (event: React.ChangeEvent<HTMLInputElement>) => void;
  exchangeRate: number;
  jobAddedSignal: number;
  importSignal: number;
}

const formatCurrency = (amount: number) => new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD' }).format(amount);

const formatPLN = (amount: number) => {
    return new Intl.NumberFormat('pl-PL', { 
        minimumFractionDigits: 2, 
        maximumFractionDigits: 2 
    }).format(amount) + ' zl';
};

const ProgressBar = ({ value, max, markerPosition, isOnTrack }: { value: number; max: number; markerPosition?: number; isOnTrack?: boolean }) => {
    const percentage = max > 0 ? (value / max) * 100 : 0;
    const isComplete = percentage >= 100;

    return (
        <div className="relative pt-4 pb-3">
            <div className="relative w-full bg-slate-100 rounded-full h-2.5 overflow-hidden ring-1 ring-slate-200">
                <div
                    className={`${isComplete ? 'bg-gradient-to-r from-emerald-500 to-teal-500' : 'bg-gradient-to-r from-indigo-500 to-indigo-600'} h-2.5 rounded-full transition-all duration-500 relative ${isComplete ? 'progress-bar-complete' : ''}`}
                    style={{ width: `${Math.min(percentage, 100)}%` }}
                ></div>
                {markerPosition !== undefined && isOnTrack !== undefined && max > 0 && !isComplete && (
                    <div 
                        className={`absolute top-0 bottom-0 w-1 rounded-full shadow-xs ${isOnTrack ? 'bg-indigo-400' : 'bg-rose-500'}`}
                        style={{ 
                            left: `${Math.min(markerPosition, 100)}%`,
                            transform: 'translateX(-50%)'
                        }}
                        title={`On track: ${formatCurrency((markerPosition / 100) * max)}`}
                    ></div>
                )}
            </div>
            <div className={`text-xs font-mono font-bold ${isComplete ? 'text-emerald-600' : 'text-indigo-600'} w-14 text-right absolute right-0 top-0`}>
                <AnimatedNumber value={percentage} formatter={(n) => `${Math.floor(n)}%`} />
            </div>
        </div>
    );
};

const EntriesView: React.FC<EntriesViewProps> = ({ 
    jobs, 
    notes,
    onAddJob, 
    onAddJobsBatch,
    onUpdateJob, 
    onDeleteJob,
    onAddNote,
    onUpdateNote,
    onDeleteNote,
    monthlyGoals,
    onMonthlyGoalsChange,
    currentMonthlyGoal,
    city,
    onCityChange,
    onExportData,
    onImportData,
    exchangeRate,
    jobAddedSignal,
    importSignal
}) => {
  const [jobToEdit, setJobToEdit] = useState<Job | null>(null);
  const [recentlyUpdatedJobId, setRecentlyUpdatedJobId] = useState<string | null>(null);
  const formTopRef = useRef<HTMLDivElement>(null);
  
  const [isGoalsModalOpen, setIsGoalsModalOpen] = useState(false);
  const [isPasteModalOpen, setIsPasteModalOpen] = useState(false);
  const [pasteParseResult, setPasteParseResult] = useState<PasteHistoryParseResult | null>(null);
  const [clipboardError, setClipboardError] = useState<string | null>(null);
  const [holidayData, setHolidayData] = useState<HolidayData | null>(null);
  const [isLoadingHolidays, setIsLoadingHolidays] = useState(false);
  const [holidayError, setHolidayError] = useState<string | null>(null);

  const [modalGoals, setModalGoals] = useState<MonthlyGoals>(monthlyGoals);
  const [modalCity, setModalCity] = useState(city);
  const [selectedYear, setSelectedYear] = useState(new Date().getFullYear());

  const [currentPage, setCurrentPage] = useState(1);
  const ITEMS_PER_PAGE = 10;


  const fetchHolidayApi = useCallback(async (targetCity: string) => {
      if (!targetCity) return;
      setIsLoadingHolidays(true);
      setHolidayError(null);
      try {
          const fetchedData = await fetchHolidaysAndZone(targetCity);
          setHolidayData(fetchedData);
      } catch (e) {
          setHolidayError('Could not fetch holiday data. Please try again.');
          console.error(e);
      } finally {
          setIsLoadingHolidays(false);
      }
  }, []);

  useEffect(() => {
      if(city) fetchHolidayApi(city);
  }, [city, fetchHolidayApi]);

  const totalPages = useMemo(() => Math.ceil(jobs.length / ITEMS_PER_PAGE), [jobs.length]);

  const paginatedJobs = useMemo(() => {
    const startIndex = (currentPage - 1) * ITEMS_PER_PAGE;
    return jobs.slice(startIndex, startIndex + ITEMS_PER_PAGE);
  }, [jobs, currentPage]);

  useEffect(() => {
    if (currentPage > totalPages && totalPages > 0) {
      setCurrentPage(totalPages);
    }
  }, [jobs.length, totalPages, currentPage]);

  const financials = useMemo(() => {
    const timezone = holidayData?.timezone || Intl.DateTimeFormat().resolvedOptions().timeZone;

    const getDatePartsInTimezone = (date: Date) => {
        const formatter = new Intl.DateTimeFormat('en-US', {
            timeZone: timezone,
            year: 'numeric', month: '2-digit', day: '2-digit',
            weekday: 'short', hour: 'numeric', minute: 'numeric', hour12: false
        });
        const parts = formatter.formatToParts(date);
        const getPart = (type: string) => parts.find(p => p.type === type)?.value || '';
        return {
            year: parseInt(getPart('year')),
            month: parseInt(getPart('month')),
            day: parseInt(getPart('day')),
            weekday: getPart('weekday'),
            hour: parseInt(getPart('hour')),
            minute: parseInt(getPart('minute')),
        };
    };
    
    const nowParts = getDatePartsInTimezone(new Date());
    const { year: currentYear, month: currentMonth, day: currentDayOfMonth } = nowParts;
    const daysInMonth = new Date(currentYear, currentMonth, 0).getDate();

    const jobsWithTimezoneDate = jobs.map(job => ({
        ...job,
        tzDate: getDatePartsInTimezone(job.date),
    }));

    const monthlyIncome = jobsWithTimezoneDate
        .filter(j => j.tzDate.year === currentYear && j.tzDate.month === currentMonth)
        .reduce((sum, j) => sum + j.amount, 0);

    const dailyIncome = jobsWithTimezoneDate
        .filter(j => j.tzDate.year === currentYear && j.tzDate.month === currentMonth && j.tzDate.day === currentDayOfMonth)
        .reduce((sum, j) => sum + j.amount, 0);

    const holidayDateStrings = new Set((holidayData?.holidays || []).map(h => h.date));
    const isTodayWorkingDay = nowParts.weekday !== 'Sat' && nowParts.weekday !== 'Sun' && !holidayDateStrings.has(`${currentYear}-${String(currentMonth).padStart(2, '0')}-${String(currentDayOfMonth).padStart(2, '0')}`);

    let totalWorkingDays = 0;
    let currentWorkingDay = 0;
    for (let day = 1; day <= daysInMonth; day++) {
        const dateForLoop = new Date(Date.UTC(currentYear, currentMonth - 1, day, 12, 0, 0));
        const partsForLoop = getDatePartsInTimezone(dateForLoop);
        
        if (partsForLoop.month === currentMonth) {
            const dateStringForHolidayCheck = `${partsForLoop.year}-${String(partsForLoop.month).padStart(2, '0')}-${String(partsForLoop.day).padStart(2, '0')}`;
            if (partsForLoop.weekday !== 'Sat' && partsForLoop.weekday !== 'Sun' && !holidayDateStrings.has(dateStringForHolidayCheck)) {
                totalWorkingDays++;
                if (partsForLoop.day <= currentDayOfMonth) {
                    currentWorkingDay++;
                }
            }
        }
    }

    const remainingWorkingDays = totalWorkingDays - currentWorkingDay + (isTodayWorkingDay ? 1 : 0);
    const remainingGoal = currentMonthlyGoal - monthlyIncome;
    
    let dailyTarget = 0;
    if (remainingWorkingDays > 0 && remainingGoal > 0) {
        dailyTarget = remainingGoal / remainingWorkingDays;
    }
    
    // Improved estimation: use working days if possible, fallback to calendar days
    const estimatedIncome = currentWorkingDay > 0 
        ? (monthlyIncome / currentWorkingDay) * totalWorkingDays 
        : (monthlyIncome > 0 && currentDayOfMonth > 0 ? (monthlyIncome / currentDayOfMonth) * daysInMonth : 0);
    
    const monthlyOnTrackPercentage = totalWorkingDays > 0 ? (currentWorkingDay / totalWorkingDays) * 100 : (currentDayOfMonth / daysInMonth) * 100;
    const monthlyOnTrackTargetAmount = currentMonthlyGoal * (monthlyOnTrackPercentage / 100);
    let isMonthlyOnTrack = monthlyIncome >= monthlyOnTrackTargetAmount;
    if (currentMonthlyGoal > 0 && monthlyIncome === 0) { isMonthlyOnTrack = false; }
    const monthlyDeviation = monthlyIncome - monthlyOnTrackTargetAmount;

    const WORK_START_HOUR = 9;
    const WORK_END_HOUR = 24;
    const WORKDAY_DURATION = WORK_END_HOUR - WORK_START_HOUR;
    const hoursPassedToday = nowParts.hour + (nowParts.minute / 60);
    let dailyOnTrackPercentage: number;
    if (hoursPassedToday < WORK_START_HOUR) {
        dailyOnTrackPercentage = 0;
    } else if (hoursPassedToday >= WORK_END_HOUR) {
        dailyOnTrackPercentage = 100;
    } else {
        const hoursIntoWorkday = hoursPassedToday - WORK_START_HOUR;
        dailyOnTrackPercentage = (hoursIntoWorkday / WORKDAY_DURATION) * 100;
    }
    dailyOnTrackPercentage = Math.max(0, Math.min(100, dailyOnTrackPercentage));
    const dailyOnTrackTargetAmount = dailyTarget * (dailyOnTrackPercentage / 100);
    let isDailyOnTrack = dailyIncome >= dailyOnTrackTargetAmount;
    if (dailyTarget > 0 && dailyIncome === 0) { isDailyOnTrack = false; }
    const dailyDeviation = isTodayWorkingDay ? (dailyIncome - dailyTarget) : dailyIncome;

    return { 
        totalWorkingDays, currentWorkingDay, remainingWorkingDays, dailyTarget, monthlyIncome, dailyIncome, 
        estimatedIncome, monthlyOnTrackPercentage, dailyOnTrackPercentage,
        monthlyDeviation, isMonthlyOnTrack, isDailyOnTrack, isTodayWorkingDay,
        dailyDeviation,
    };
}, [jobs, currentMonthlyGoal, holidayData]);

  const monthlyIncomes = useMemo(() => {
    const incomes: { [key: string]: number } = {};
    jobs.forEach(job => {
        const jobYear = job.date.getFullYear();
        const jobMonth = job.date.getMonth() + 1;
        const key = `${jobYear}-${String(jobMonth).padStart(2, '0')}`;
        incomes[key] = (incomes[key] || 0) + job.amount;
    });
    return incomes;
  }, [jobs]);

  const monthsOfYear = useMemo(() => Array.from({ length: 12 }, (_, i) => {
    const date = new Date(new Date().getFullYear(), i, 1);
    return date.toLocaleString('en-US', { month: 'long' });
  }), []);

  const handleEdit = (job: Job) => {
    setJobToEdit(job);
    // Smoothly scroll the edit form into view
    setTimeout(() => {
      if (formTopRef.current) {
        formTopRef.current.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }
      // Also scroll parent scrollable container and window
      window.scrollTo({ top: 0, behavior: 'smooth' });
      const mainContainer = document.querySelector('main');
      if (mainContainer) {
        mainContainer.scrollTo({ top: 0, behavior: 'smooth' });
      }
    }, 20);
  };

  const handleFormSubmit = (jobData: Omit<Job, 'id' | 'date' | 'amount'> & { amount?: number }, dateString?: string): boolean => {
    if (jobToEdit) {
      let newDate = jobToEdit.date;
      if (dateString) {
          const [year, month, day] = dateString.split('-').map(Number);
          newDate = new Date(jobToEdit.date);
          newDate.setFullYear(year, month - 1, day);
      }
      const updatedJob = { ...jobToEdit, ...jobData, date: newDate };
      onUpdateJob(updatedJob);
      setRecentlyUpdatedJobId(updatedJob.id);
      setJobToEdit(null);
      return true;
    } else {
      const success = onAddJob(jobData);
      if (success) {
        setJobToEdit(null);
        setCurrentPage(1);
      }
      return success;
    }
  };
  
  const handleCancelEdit = () => {
    setJobToEdit(null);
  }

  const handlePasteHistoryClick = async () => {
    setClipboardError(null);
    setPasteParseResult(null);

    if (!navigator?.clipboard?.readText) {
      setClipboardError('Automatic clipboard access is not available in this browser. Paste your TSV data below to preview and register it.');
      setIsPasteModalOpen(true);
      return;
    }

    try {
      const clipboardText = await navigator.clipboard.readText();
      const parsed = parseHistoryTsv(clipboardText, jobs);
      setPasteParseResult(parsed);
      setIsPasteModalOpen(true);
    } catch {
      setClipboardError('Clipboard access was blocked by the browser. Paste your TSV data below to preview and register it.');
      setIsPasteModalOpen(true);
    }
  };

  const handleManualTsvParse = (rawTsv: string) => {
    setClipboardError(null);
    const parsed = parseHistoryTsv(rawTsv, jobs);
    setPasteParseResult(parsed);
  };

  const handleConfirmPasteHistory = (entriesToRegister: ParsedTsvProduction[]) => {
    if (entriesToRegister.length === 0) {
      setIsPasteModalOpen(false);
      return;
    }

    onAddJobsBatch(
      entriesToRegister.map((entry) => ({
        productionId: entry.productionId,
        amount: entry.amount,
        category: entry.category,
        productionType: 'Regular',
        description: entry.description,
      }))
    );

    setCurrentPage(1);
    setIsPasteModalOpen(false);
    setPasteParseResult(null);
    setClipboardError(null);
  };

  const handleClosePasteModal = () => {
    setIsPasteModalOpen(false);
    setPasteParseResult(null);
    setClipboardError(null);
  };

  const handleGoalsSave = () => {
    onMonthlyGoalsChange(modalGoals);
    if (city !== modalCity) {
      onCityChange(modalCity);
    }
    setIsGoalsModalOpen(false);
  };

  useEffect(() => {
    if (isGoalsModalOpen) {
        setModalCity(city);
        setModalGoals(monthlyGoals);
        // If the goal modal opens, default to the current year
        setSelectedYear(new Date().getFullYear());
    }
  }, [city, monthlyGoals, isGoalsModalOpen]);

  const inputBaseClasses = "mt-1 block w-full px-3.5 py-2 bg-white border border-slate-300 rounded-xl text-slate-800 placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-indigo-500 focus:border-indigo-500 sm:text-sm transition-all shadow-xs";

  // Dynamic years list starting from 2025 up to currentYear + 2
  const yearsToShow = useMemo(() => {
    const currentYear = new Date().getFullYear();
    const startYear = 2025;
    const endYear = Math.max(currentYear + 2, startYear);
    const years = [];
    for (let y = startYear; y <= endYear; y++) {
      years.push(y);
    }
    return years;
  }, []);


  return (
    <div className="space-y-8">
      <div ref={formTopRef} className="-mt-4 pt-4">
        <JobForm 
          key={jobToEdit ? jobToEdit.id : 'new-job'}
          onSubmit={handleFormSubmit} 
          jobToEdit={jobToEdit} 
          onCancelEdit={handleCancelEdit}
        />
      </div>

      <TimeControl jobs={jobs} jobAddedSignal={jobAddedSignal} importSignal={importSignal} />

       <div className="bg-white/85 shadow-md shadow-slate-200/50 border border-slate-200/90 rounded-2xl p-6 backdrop-blur-md">
            <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center mb-6 gap-3">
                <div>
                  <h2 className="text-xl font-bold text-slate-900 tracking-tight">Progress Overview</h2>
                </div>
                <button 
                    onClick={() => setIsGoalsModalOpen(true)}
                    className="justify-center py-2 px-4 border border-slate-300 rounded-xl shadow-xs text-xs font-semibold text-slate-700 bg-white hover:bg-slate-50 hover:border-slate-400 focus:outline-none focus:ring-2 focus:ring-indigo-500 transition-all cursor-pointer"
                >
                    Set Goals
                </button>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-8">
                <div className="space-y-2 bg-slate-50/80 p-4 rounded-xl border border-slate-200/80">
                    <div className="flex items-center justify-between">
                      <h3 className="text-sm font-semibold text-slate-700">Monthly Progress</h3>
                      <span className="text-xs text-slate-500 font-mono">Goal: {formatCurrency(currentMonthlyGoal)}</span>
                    </div>
                    <ProgressBar 
                        value={financials.monthlyIncome} 
                        max={currentMonthlyGoal}
                        markerPosition={financials.monthlyOnTrackPercentage}
                        isOnTrack={financials.isMonthlyOnTrack}
                    />
                    <div className="text-lg">
                        <span className="font-semibold text-slate-800 font-mono">
                            <AnimatedNumber value={financials.monthlyIncome} formatter={formatCurrency} />
                            <span className="text-slate-500 font-normal text-xs ml-2 font-sans">
                                (<AnimatedNumber value={financials.monthlyIncome * exchangeRate} formatter={formatPLN} />)
                            </span>
                        </span>
                    </div>
                </div>
                
                <div className="space-y-2 bg-slate-50/80 p-4 rounded-xl border border-slate-200/80">
                    <div className="flex items-center justify-between">
                      <h3 className="text-sm font-semibold text-slate-700">Daily Target</h3>
                      <span className="text-xs text-slate-500 font-mono">Goal: {formatCurrency(financials.dailyTarget)}</span>
                    </div>
                     {financials.isTodayWorkingDay ? (
                        <ProgressBar 
                            value={financials.dailyIncome} 
                            max={financials.dailyTarget}
                            markerPosition={financials.dailyOnTrackPercentage}
                            isOnTrack={financials.isDailyOnTrack}
                        />
                    ) : (
                        <div className="relative pt-4 pb-3">
                            <div className="relative w-full bg-slate-100 rounded-full h-2.5 overflow-hidden ring-1 ring-slate-200">
                                <div 
                                    className="bg-gradient-to-r from-emerald-500 to-teal-500 h-2.5 rounded-full transition-all duration-500"
                                    style={{ width: financials.dailyIncome > 0 ? '100%' : '0%' }}
                                ></div>
                            </div>
                            <div className="text-xs font-mono font-bold text-emerald-600 w-auto text-right absolute right-0 top-0">
                                Bonus Day
                            </div>
                        </div>
                    )}
                    <div className="text-lg">
                         <span className="font-semibold text-slate-800 font-mono">
                            <AnimatedNumber value={financials.dailyIncome} formatter={formatCurrency} />
                            <span className="text-slate-500 font-normal text-xs ml-2 font-sans">
                                (<AnimatedNumber value={financials.dailyIncome * exchangeRate} formatter={formatPLN} />)
                            </span>
                         </span>
                    </div>
                </div>
            </div>
            <div className="mt-8 border-t border-slate-200/80 pt-6 grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3 text-center">
                <div className="bg-slate-50/80 p-3 rounded-xl border border-slate-200/80">
                    <p className="text-[11px] uppercase tracking-wider text-slate-500 font-semibold mb-1">Monthly Goal</p>
                    <p className="text-base font-mono font-bold text-indigo-600">{formatCurrency(currentMonthlyGoal)}</p>
                </div>
                <div className="bg-slate-50/80 p-3 rounded-xl border border-slate-200/80">
                    <p className="text-[11px] uppercase tracking-wider text-slate-500 font-semibold mb-1">Monthly Estimation</p>
                    <p className={`text-base font-mono font-bold ${financials.estimatedIncome < currentMonthlyGoal ? 'text-rose-600' : 'text-emerald-600'}`}>
                        {formatCurrency(financials.estimatedIncome)}
                    </p>
                </div>
                <div className="bg-slate-50/80 p-3 rounded-xl border border-slate-200/80">
                    <p className="text-[11px] uppercase tracking-wider text-slate-500 font-semibold mb-1">Monthly Deviation</p>
                    <p className={`text-base font-mono font-bold ${financials.monthlyDeviation < 0 ? 'text-rose-600' : 'text-emerald-600'}`}>
                        {formatCurrency(financials.monthlyDeviation)}
                    </p>
                </div>
                <div className="bg-slate-50/80 p-3 rounded-xl border border-slate-200/80">
                    <p className="text-[11px] uppercase tracking-wider text-slate-500 font-semibold mb-1">Daily Goal</p>
                    <p className="text-base font-mono font-bold text-indigo-600">{formatCurrency(financials.dailyTarget)}</p>
                </div>
                <div className="bg-slate-50/80 p-3 rounded-xl border border-slate-200/80">
                    <p className="text-[11px] uppercase tracking-wider text-slate-500 font-semibold mb-1">Daily Deviation</p>
                    <p className={`text-base font-mono font-bold ${financials.dailyDeviation < 0 ? 'text-rose-600' : 'text-emerald-600'}`}>
                        {formatCurrency(financials.dailyDeviation)}
                    </p>
                </div>
                <div className="bg-slate-50/80 p-3 rounded-xl border border-slate-200/80">
                    <p className="text-[11px] uppercase tracking-wider text-slate-500 font-semibold mb-1">Working Days</p>
                    <p className="text-base font-mono font-bold text-slate-800">
                        {financials.totalWorkingDays} <span className="text-slate-500 text-xs font-normal">({financials.remainingWorkingDays})</span>
                    </p>
                </div>
            </div>
        </div>

      <StatsView jobs={jobs} notes={notes} holidayData={holidayData} />

      <JobsTable 
        jobs={paginatedJobs} 
        onEdit={handleEdit} 
        onDelete={onDeleteJob} 
        recentlyUpdatedJobId={recentlyUpdatedJobId}
        onExportData={onExportData}
        onImportData={onImportData}
        currentPage={currentPage}
        totalPages={totalPages}
        onPageChange={setCurrentPage}
       />
      
      {isGoalsModalOpen && (
        <div className="fixed inset-0 bg-slate-900/40 backdrop-blur-sm flex items-center justify-center z-50 transition-opacity duration-300">
             <div className="bg-white border border-slate-200/90 rounded-2xl shadow-2xl p-6 sm:p-8 w-full max-w-5xl mx-4 transform transition-all duration-300 max-h-[90vh] overflow-y-auto">
                <div className="flex justify-between items-center mb-6">
                    <div>
                      <h2 className="text-xl font-bold text-slate-900 tracking-tight">Set Financial Goals</h2>
                    </div>
                    <button onClick={() => setIsGoalsModalOpen(false)} className="w-8 h-8 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-500 hover:text-slate-800 flex items-center justify-center transition-colors text-lg cursor-pointer">&times;</button>
                </div>
                <div className="space-y-6">
                    <div>
                        <label htmlFor="modalCity" className="block text-xs font-semibold uppercase tracking-wider text-slate-600 mb-1.5">Your City (for holidays & timezone)</label>
                        <input
                            type="text"
                            id="modalCity"
                            value={modalCity}
                            onChange={(e) => setModalCity(e.target.value)}
                            className={inputBaseClasses}
                        />
                         {holidayError && <p className="text-rose-600 text-xs mt-1">{holidayError}</p>}
                    </div>

                    <div className="flex justify-center">
                        <div className="flex space-x-1 bg-slate-100 p-1 rounded-xl border border-slate-200">
                            {yearsToShow.map(year => (
                                <button
                                    key={year}
                                    onClick={() => setSelectedYear(year)}
                                    className={`px-4 py-1.5 text-xs font-semibold rounded-lg transition-all ${
                                        selectedYear === year ? 'bg-indigo-600 text-white shadow-xs' : 'text-slate-600 hover:text-slate-900'
                                    }`}
                                >
                                    {year}
                                </button>
                            ))}
                        </div>
                    </div>

                    <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
                        {monthsOfYear.map((monthName, index) => {
                            // Removed index-based placeholder logic for 2025 to show full history
                            const monthNumber = index + 1;
                            const monthKey = `${selectedYear}-${String(monthNumber).padStart(2, '0')}`;
                            
                            const now = new Date();
                            const currentRealMonthIndex = now.getMonth();
                            const currentRealYear = now.getFullYear();

                            const goalForMonth = modalGoals[monthKey] || 0;
                            const incomeForMonth = monthlyIncomes[monthKey] || 0;
                            
                            const isComplete = goalForMonth > 0 && incomeForMonth >= goalForMonth;
                            const rawPercentage = goalForMonth > 0 ? (incomeForMonth / goalForMonth) * 100 : 0;
                            const barPercentage = Math.min(rawPercentage, 100);
                            const isPastMonth = selectedYear < currentRealYear || (selectedYear === currentRealYear && index < currentRealMonthIndex);

                            let progressBarColorClass = 'bg-gradient-to-r from-indigo-500 to-indigo-600';
                            let textColorClass = 'text-indigo-600';

                            if (isComplete) {
                                progressBarColorClass = 'bg-gradient-to-r from-emerald-500 to-teal-500';
                                textColorClass = 'text-emerald-600';
                            } else if (isPastMonth) {
                                progressBarColorClass = 'bg-gradient-to-r from-rose-500 to-rose-600';
                                textColorClass = 'text-rose-600';
                            }
                            
                            const cardContainerClasses = `p-4 rounded-xl space-y-3 bg-slate-50/90 border border-slate-200/80 hover:border-slate-300 transition-all`;

                            return (
                                <div key={monthKey} className={cardContainerClasses}>
                                    <h3 className={`font-semibold text-slate-800 text-sm`}>{monthName}</h3>
                                    
                                    <div>
                                        <div className="relative">
                                            <span className="absolute inset-y-0 left-0 pl-3 flex items-center text-slate-400 text-sm">$</span>
                                            <input
                                                type="number"
                                                id={`goal-${monthKey}`}
                                                value={goalForMonth === 0 ? '' : goalForMonth}
                                                onChange={e => {
                                                    const newGoal = Number(e.target.value);
                                                    const newGoals = { ...modalGoals };
                                                    if (newGoal > 0) {
                                                        newGoals[monthKey] = newGoal;
                                                    } else {
                                                        delete newGoals[monthKey];
                                                    }
                                                    setModalGoals(newGoals);
                                                }}
                                                className={`${inputBaseClasses} pl-7`}
                                                placeholder="Set Goal"
                                                min="0"
                                            />
                                        </div>
                                    </div>
                                    
                                    <div>
                                        <div className="flex justify-between items-baseline mb-1.5">
                                            <p className="text-xs text-slate-500">
                                                Earned: <span className="font-semibold font-mono text-slate-800">{formatCurrency(incomeForMonth)}</span>
                                            </p>
                                            <p className={`text-xs font-mono font-bold transition-opacity duration-200 ${goalForMonth > 0 ? `opacity-100 ${textColorClass}` : 'opacity-0'}`}>
                                                {Math.floor(rawPercentage)}%
                                            </p>
                                        </div>
                                        <div className="w-full bg-slate-200 rounded-full h-1.5 overflow-hidden">
                                            <div
                                                className={`${progressBarColorClass} h-1.5 rounded-full transition-all duration-300`}
                                                style={{ width: `${barPercentage}%` }}
                                            ></div>
                                        </div>
                                    </div>
                                </div>
                            );
                        })}
                    </div>
                </div>
                <div className="mt-8 pt-4 border-t border-slate-200 flex justify-end space-x-3">
                    <button onClick={() => setIsGoalsModalOpen(false)} className="px-4 py-2 bg-white hover:bg-slate-50 text-slate-700 rounded-xl text-xs font-semibold border border-slate-300 transition-all cursor-pointer">
                        Cancel
                    </button>
                    <button onClick={handleGoalsSave} disabled={isLoadingHolidays} className="px-5 py-2 rounded-xl text-xs font-semibold text-white bg-indigo-600 hover:bg-indigo-700 shadow-md shadow-indigo-500/20 disabled:bg-slate-200 disabled:text-slate-400 transition-all cursor-pointer">
                        {isLoadingHolidays ? 'Loading...' : 'Save Changes'}
                    </button>
                </div>
            </div>
        </div>
      )}

      {/* Floating Paste History Button (positioned above Transcripts Reviews FAB) */}
      <button
        type="button"
        onClick={(e) => {
          handlePasteHistoryClick();
          e.currentTarget.blur();
        }}
        className={`group fixed bottom-24 right-6 w-14 h-14 rounded-full shadow-lg shadow-emerald-500/25 flex items-center justify-center transition-all duration-300 hover:scale-105 shrink-0 bg-emerald-600 text-white hover:bg-emerald-700 z-40 cursor-pointer ${
          isPasteModalOpen ? 'scale-0 opacity-0 pointer-events-none' : 'scale-100 opacity-100'
        }`}
        aria-label="Paste history"
        title="Paste history"
      >
        <ClipboardPaste className="w-6 h-6" />
        <span className="pointer-events-none absolute right-16 whitespace-nowrap px-2.5 py-1 rounded-lg bg-slate-900/90 text-white text-xs font-medium shadow-md opacity-0 translate-x-1 group-hover:opacity-100 group-hover:translate-x-0 transition-all duration-200">
          Paste history
        </span>
      </button>

      <PasteHistoryModal
        isOpen={isPasteModalOpen}
        parseResult={pasteParseResult}
        clipboardError={clipboardError}
        onClose={handleClosePasteModal}
        onConfirm={handleConfirmPasteHistory}
        onManualParse={handleManualTsvParse}
      />
    </div>
  );
};

export default EntriesView;
