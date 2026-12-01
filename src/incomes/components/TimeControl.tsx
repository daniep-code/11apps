
import React, { useState, useEffect, useMemo, useRef } from 'react';
import { createPortal } from 'react-dom';
import { Play, Pause, Square, BarChart3, X } from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';
import { Job, TimeLog } from '../types';
import { BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, Cell, LineChart, Line } from 'recharts';
import { getLocalDateString } from '../utils';

interface TimeControlProps {
  jobs: Job[];
  jobAddedSignal?: number;
  importSignal?: number;
}

type AnalyticsView = 'daily' | 'monthly' | 'yearly';
type AnalyticsRange = 'last30' | 'last90' | 'lastYear' | 'all';

const formatCurrency = (amount: number) => {
  return new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD' }).format(amount);
};

const TimeControl: React.FC<TimeControlProps> = ({ jobs, jobAddedSignal = 0, importSignal = 0 }) => {
  const [effectiveSeconds, setEffectiveSeconds] = useState(0);
  const [totalSeconds, setTotalSeconds] = useState(0);
  const [status, setStatus] = useState<'idle' | 'running' | 'paused'>('idle');
  const [showModal, setShowModal] = useState(false);
  const [analyticsView, setAnalyticsView] = useState<AnalyticsView>('daily');
  const [analyticsRange, setAnalyticsRange] = useState<AnalyticsRange>('last30');

  const [timeLogs, setTimeLogs] = useState<TimeLog[]>(() => {
    const saved = localStorage.getItem('incomeTracker_timeLogs');
    return saved ? JSON.parse(saved) : [];
  });

  useEffect(() => {
    if (importSignal > 0) {
      const saved = localStorage.getItem('incomeTracker_timeLogs');
      if (saved) {
        setTimeLogs(JSON.parse(saved));
      }
    }
  }, [importSignal]);

  const getTodayDate = () => getLocalDateString();

  const saveToLogs = (date: string, eff: number, tot: number) => {
    if (eff === 0 && tot === 0) return;
    
    setTimeLogs(prev => {
      const newLogs = [...prev];
      const logIndex = newLogs.findIndex(log => log.date === date);
      if (logIndex >= 0) {
        newLogs[logIndex].effectiveTime += eff;
        newLogs[logIndex].totalTime += tot;
      } else {
        newLogs.push({ date, effectiveTime: eff, totalTime: tot });
      }
      localStorage.setItem('incomeTracker_timeLogs', JSON.stringify(newLogs));
      return newLogs;
    });
  };

  useEffect(() => {
    const savedSession = localStorage.getItem('incomeTracker_currentSession');
    const today = getTodayDate();

    if (savedSession) {
      const session = JSON.parse(savedSession);
      const now = Date.now();
      const diff = Math.floor((now - session.lastUpdate) / 1000);
      
      if (session.date !== today) {
        saveToLogs(session.date, session.eff, session.tot);
        setEffectiveSeconds(0);
        setTotalSeconds(0);
        setStatus(session.stat);
      } else {
        if (session.stat === 'running') {
          setEffectiveSeconds(session.eff + diff);
          setTotalSeconds(session.tot + diff);
          setStatus('running');
        } else if (session.stat === 'paused') {
          setEffectiveSeconds(session.eff);
          setTotalSeconds(session.tot + diff);
          setStatus('paused');
        } else {
          setEffectiveSeconds(session.eff);
          setTotalSeconds(session.tot);
          setStatus('idle');
        }
      }
    }
  }, []);

  useEffect(() => {
    const session = {
      eff: effectiveSeconds,
      tot: totalSeconds,
      stat: status,
      lastUpdate: Date.now(),
      date: getTodayDate()
    };
    localStorage.setItem('incomeTracker_currentSession', JSON.stringify(session));
  }, [effectiveSeconds, totalSeconds, status]);

  const lastTickRef = useRef<number>(Date.now());

  useEffect(() => {
    let interval: NodeJS.Timeout;
    lastTickRef.current = Date.now();
    
    const tick = () => {
      const now = Date.now();
      const delta = Math.floor((now - lastTickRef.current) / 1000);
      
      if (delta >= 1) {
        const today = getTodayDate();
        const savedSession = localStorage.getItem('incomeTracker_currentSession');
        const sessionDate = savedSession ? JSON.parse(savedSession).date : today;

        if (sessionDate && sessionDate !== today) {
          // Midnight reset occurred
          setEffectiveSeconds(prevEff => {
            setTotalSeconds(prevTot => {
              saveToLogs(sessionDate, prevEff, prevTot);
              return 0;
            });
            return 0;
          });
        } else {
          if (status === 'running') {
            setEffectiveSeconds(prev => prev + delta);
            setTotalSeconds(prev => prev + delta);
          } else if (status === 'paused') {
            setTotalSeconds(prev => prev + delta);
          }
        }
        
        lastTickRef.current += delta * 1000;
      }
    };

    interval = setInterval(tick, 1000);
    return () => clearInterval(interval);
  }, [status]);

  useEffect(() => {
    if (jobAddedSignal > 0 && status !== 'running') {
      setStatus('running');
    }
  }, [jobAddedSignal]);

  const handlePlay = () => {
    setStatus('running');
  };

  const handlePause = () => {
    setStatus('paused');
  };

  const handleStop = () => {
    setStatus('idle');
  };

  const todayIncomePerHour = useMemo(() => {
    const today = getTodayDate();
    const todayJobs = jobs.filter(job => getLocalDateString(new Date(job.date)) === today);
    const totalIncome = todayJobs.reduce((sum, job) => sum + job.amount, 0);
    
    const todayLog = timeLogs.find(log => log.date === today);
    const totalEffectiveSeconds = (todayLog?.effectiveTime || 0) + effectiveSeconds;
    
    const effectiveHours = totalEffectiveSeconds / 3600;
    return effectiveHours > 0 ? totalIncome / effectiveHours : 0;
  }, [jobs, timeLogs, effectiveSeconds]);

  const formatTime = (seconds: number) => {
    const h = Math.floor(seconds / 3600);
    const m = Math.floor((seconds % 3600) / 60);
    const s = seconds % 60;
    return `${h.toString().padStart(2, '0')}:${m.toString().padStart(2, '0')}:${s.toString().padStart(2, '0')}`;
  };

  const chartData = useMemo(() => {
    const today = getTodayDate();
    const combinedLogs = [...timeLogs];
    
    const todayLogIndex = combinedLogs.findIndex(log => log.date === today);
    if (todayLogIndex >= 0) {
      combinedLogs[todayLogIndex] = {
        ...combinedLogs[todayLogIndex],
        effectiveTime: combinedLogs[todayLogIndex].effectiveTime + effectiveSeconds,
        totalTime: combinedLogs[todayLogIndex].totalTime + totalSeconds
      };
    } else {
      combinedLogs.push({
        date: today,
        effectiveTime: effectiveSeconds,
        totalTime: totalSeconds
      });
    }

    // Filter by range
    let rangeStartDate: Date;
    const now = new Date();
    // Use start of day for range comparison to avoid filtering out "today"
    const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    
    switch (analyticsRange) {
      case 'last30':
        rangeStartDate = new Date(startOfToday);
        rangeStartDate.setDate(rangeStartDate.getDate() - 30);
        break;
      case 'last90':
        rangeStartDate = new Date(startOfToday);
        rangeStartDate.setDate(rangeStartDate.getDate() - 90);
        break;
      case 'lastYear':
        rangeStartDate = new Date(startOfToday);
        rangeStartDate.setFullYear(rangeStartDate.getFullYear() - 1);
        break;
      case 'all':
      default:
        rangeStartDate = new Date(0);
    }

    const filteredLogs = combinedLogs.filter(log => new Date(log.date) >= rangeStartDate);

    // Group by view
    const aggregated: { [key: string]: { effective: number, total: number, income: number } } = {};

    filteredLogs.forEach(log => {
      const date = new Date(log.date);
      let key: string;

      if (analyticsView === 'daily') {
        key = log.date;
      } else if (analyticsView === 'monthly') {
        key = `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}`;
      } else {
        key = String(date.getFullYear());
      }

      if (!aggregated[key]) aggregated[key] = { effective: 0, total: 0, income: 0 };
      aggregated[key].effective += log.effectiveTime;
      aggregated[key].total += log.totalTime;

      // Add income for this day
      const dayJobs = jobs.filter(job => {
        const jobDate = getLocalDateString(new Date(job.date));
        return jobDate === log.date;
      });
      aggregated[key].income += dayJobs.reduce((sum, job) => sum + job.amount, 0);
    });

    return Object.entries(aggregated).map(([key, data]) => {
      let displayDate = key;
      if (analyticsView === 'daily') {
        const date = new Date(key);
        displayDate = `${date.getDate()}/${date.getMonth() + 1}`;
      } else if (analyticsView === 'monthly') {
        const [y, m] = key.split('-');
        const date = new Date(parseInt(y), parseInt(m) - 1);
        displayDate = date.toLocaleString('default', { month: 'short', year: '2-digit' });
      }

      const effectiveHours = data.effective / 3600;
      const incomePerHour = effectiveHours > 0 ? (data.income / effectiveHours) : 0;

      return {
        name: displayDate,
        effectiveHours: Number(effectiveHours.toFixed(2)),
        totalHours: Number((data.total / 3600).toFixed(2)),
        effectiveSeconds: data.effective,
        totalSeconds: data.total,
        incomePerHour: Number(incomePerHour.toFixed(2)),
        cappedIncomePerHour: Math.min(Number(incomePerHour.toFixed(2)), 100),
        totalIncome: data.income,
        rawKey: key
      };
    }).sort((a, b) => a.rawKey.localeCompare(b.rawKey));
  }, [timeLogs, jobs, effectiveSeconds, totalSeconds, analyticsView, analyticsRange]);

  const formatDuration = (seconds: number) => {
    const h = Math.floor(seconds / 3600);
    const m = Math.floor((seconds % 3600) / 60);
    
    if (h > 0) {
      return `${h}h ${m}m`;
    }
    return `${m}m`;
  };

  const CustomTooltip = ({ active, payload, label }: any) => {
    if (active && payload && payload.length) {
      return (
        <div className="bg-white/95 p-3.5 border border-slate-200 rounded-xl shadow-xl text-xs backdrop-blur-md min-w-[190px]">
          <p className="font-semibold mb-2.5 text-slate-800 border-b border-slate-100 pb-1.5">{label}</p>
          <div className="space-y-2">
            {payload.map((entry: any, index: number) => {
              const isIncome = entry.dataKey === 'incomePerHour' || entry.dataKey === 'cappedIncomePerHour';
              const rawSeconds = entry.dataKey === 'effectiveHours' 
                ? entry.payload.effectiveSeconds 
                : entry.payload.totalSeconds;

              const displayValue = entry.dataKey === 'cappedIncomePerHour' 
                ? formatCurrency(entry.payload.incomePerHour) 
                : (isIncome ? formatCurrency(entry.value) : formatDuration(rawSeconds));

              return (
                <div key={index} className="flex flex-col gap-0.5">
                  <div className="flex items-center justify-between gap-4">
                    <div className="flex items-center gap-2">
                      <div className="w-2 h-2 rounded-full" style={{ backgroundColor: entry.stroke || entry.fill }} />
                      <span className="text-slate-500">{entry.name}:</span>
                    </div>
                    <span className="font-mono text-slate-900 font-semibold">
                      {displayValue}
                    </span>
                  </div>
                  {isIncome && (
                    <div className="flex items-center justify-between gap-4 pl-4 text-[10px]">
                      <span className="text-slate-400 italic">Period Total:</span>
                      <span className="text-slate-600 font-mono">
                        {formatCurrency(entry.payload.totalIncome)}
                      </span>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      );
    }
    return null;
  };

  const axisColor = '#64748b';
  const gridColor = '#e2e8f0';

  return (
    <div className="bg-white/85 border border-slate-200/90 rounded-2xl p-5 mb-6 backdrop-blur-md shadow-md shadow-slate-200/50 overflow-hidden relative">
      {status === 'running' && (
        <div className="absolute top-0 left-0 right-0 h-0.5 bg-gradient-to-r from-emerald-500 via-indigo-500 to-emerald-500 animate-pulse" />
      )}
      <div className="flex flex-col sm:flex-row items-center justify-between gap-6 sm:gap-4">
        <div className="flex flex-col sm:flex-row items-center gap-4 sm:gap-8 w-full sm:w-auto">
          <div className="flex flex-col items-center sm:items-start w-full sm:w-auto">
            <div className="flex items-center gap-1.5 mb-1">
              <span className={`w-2 h-2 rounded-full ${status === 'running' ? 'bg-emerald-500 animate-ping' : status === 'paused' ? 'bg-amber-500' : 'bg-slate-400'}`} />
              <span className="text-[11px] uppercase tracking-wider text-slate-500 font-semibold">Effective Time</span>
            </div>
            <span className="text-2xl sm:text-3xl font-mono font-bold text-emerald-600 tracking-tight tabular-nums">
              {formatTime(effectiveSeconds)}
            </span>
          </div>
          <div className="h-px w-full bg-slate-200 block sm:hidden" />
          <div className="h-10 w-px bg-slate-200 hidden sm:block" />
          <div className="flex flex-col items-center sm:items-start w-full sm:w-auto">
            <span className="text-[11px] uppercase tracking-wider text-slate-500 font-semibold mb-1">Total Time</span>
            <span className="text-2xl sm:text-3xl font-mono font-bold text-slate-800 tracking-tight tabular-nums">
              {formatTime(totalSeconds)}
            </span>
          </div>
          <div className="h-px w-full bg-slate-200 block sm:hidden" />
          <div className="h-10 w-px bg-slate-200 hidden sm:block" />
          <div className="flex flex-col items-center sm:items-start w-full sm:w-auto">
            <span className="text-[11px] uppercase tracking-wider text-slate-500 font-semibold mb-1">Income / Hour</span>
            <span className="text-2xl sm:text-3xl font-mono font-bold text-amber-600 tracking-tight tabular-nums">
              {formatCurrency(todayIncomePerHour)}
            </span>
          </div>
        </div>

        <div className="flex items-center justify-center w-full sm:w-auto gap-3 mt-1 sm:mt-0">
          {status === 'running' ? (
            <button
              onClick={handlePause}
              className="p-3 rounded-xl bg-amber-50 text-amber-600 hover:bg-amber-100 transition-all border border-amber-200 shadow-xs"
              title="Pause Effective Time"
            >
              <Pause size={18} fill="currentColor" />
            </button>
          ) : (
            <button
              onClick={handlePlay}
              className="p-3 rounded-xl bg-emerald-50 text-emerald-600 hover:bg-emerald-100 transition-all border border-emerald-200 shadow-xs"
              title="Start Timer"
            >
              <Play size={18} fill="currentColor" />
            </button>
          )}
          
          <button
            onClick={handleStop}
            disabled={status === 'idle'}
            className={`p-3 rounded-xl transition-all border ${
              status === 'idle' 
                ? 'bg-slate-100 text-slate-400 border-slate-200 cursor-not-allowed' 
                : 'bg-rose-50 text-rose-600 hover:bg-rose-100 border-rose-200 shadow-xs'
            }`}
            title="Stop and Save Session"
          >
            <Square size={18} fill={status === 'idle' ? 'none' : 'currentColor'} />
          </button>

          <button
            onClick={() => setShowModal(!showModal)}
            className={`p-3 rounded-xl transition-all border ${
              showModal 
                ? 'bg-indigo-600 text-white border-indigo-600 shadow-md shadow-indigo-500/20' 
                : 'bg-indigo-50 text-indigo-600 hover:bg-indigo-100 border-indigo-200'
            }`}
            title={showModal ? "Hide Analytics" : "View Analytics"}
          >
            <BarChart3 size={18} />
          </button>
        </div>
      </div>

      <AnimatePresence>
        {showModal && (
          <motion.div
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: 'auto', opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
            transition={{ duration: 0.3, ease: 'easeInOut' }}
          >
            <div className="mt-8 pt-8 border-t border-slate-200">
              <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4 mb-8">
                <div>
                  <h2 className="text-xl font-bold text-slate-900 tracking-tight">Time & Income Analytics</h2>
                </div>

                <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2 w-full sm:w-auto">
                  <div className="w-full sm:w-auto">
                    <select
                      value={analyticsRange}
                      onChange={(e) => setAnalyticsRange(e.target.value as AnalyticsRange)}
                      className="w-full pl-3.5 pr-8 py-1.5 bg-white border border-slate-300 rounded-xl text-slate-800 focus:outline-none focus:ring-2 focus:ring-indigo-500 sm:text-sm transition-all shadow-xs cursor-pointer"
                    >
                      <option value="all">All data</option>
                      <option value="last30">Last 30 days</option>
                      <option value="last90">Last 90 days</option>
                      <option value="lastYear">Last year</option>
                    </select>
                  </div>

                  <div className="flex space-x-1 bg-slate-100 p-1 rounded-xl border border-slate-200">
                    {(['daily', 'monthly', 'yearly'] as AnalyticsView[]).map(v => (
                      <button
                        key={v}
                        onClick={() => setAnalyticsView(v)}
                        className={`px-3 py-1 text-xs font-semibold rounded-lg transition-all capitalize flex-1 sm:flex-none ${
                          analyticsView === v ? 'bg-indigo-600 text-white shadow-xs' : 'text-slate-600 hover:text-slate-900'
                        }`}
                      >
                        {v === 'daily' ? 'Day' : v === 'monthly' ? 'Month' : 'Year'}
                      </button>
                    ))}
                  </div>
                </div>
              </div>

              <div className="space-y-12">
                {chartData.length > 0 ? (
                  <>
                    <div className="h-[350px] w-full">
                      <h3 className="text-sm font-semibold text-slate-800 mb-6 flex items-center gap-2">
                        <div className="w-2.5 h-2.5 rounded-full bg-emerald-500" />
                        Effective vs Total Hours
                      </h3>
                      <ResponsiveContainer width="100%" height="100%">
                        <BarChart data={chartData} margin={{ top: 5, right: 20, left: 40, bottom: 40 }}>
                          <CartesianGrid strokeDasharray="3 3" stroke={gridColor} vertical={false} />
                          <XAxis 
                            dataKey="name" 
                            stroke={axisColor} 
                            fontSize={12}
                            tickLine={false}
                            axisLine={false}
                            tickMargin={10}
                          />
                          <YAxis 
                            stroke={axisColor} 
                            fontSize={12}
                            tickLine={false}
                            axisLine={false}
                            tickFormatter={(value) => `${value}h`}
                          />
                          <Tooltip content={<CustomTooltip />} cursor={{ fill: 'rgba(0, 0, 0, 0.03)' }} />
                          <Bar 
                            dataKey="effectiveHours" 
                            name="Effective" 
                            fill="rgba(16, 185, 129, 0.6)" 
                            stroke="#059669" 
                            strokeWidth={1}
                            radius={[6, 6, 0, 0]} 
                            barSize={analyticsView === 'yearly' ? 60 : undefined} 
                          />
                          <Bar 
                            dataKey="totalHours" 
                            name="Total" 
                            fill="rgba(99, 102, 241, 0.6)" 
                            stroke="#4f46e5" 
                            strokeWidth={1}
                            radius={[6, 6, 0, 0]} 
                            barSize={analyticsView === 'yearly' ? 60 : undefined} 
                          />
                        </BarChart>
                      </ResponsiveContainer>
                    </div>

                    <div className="h-[350px] w-full">
                      <h3 className="text-sm font-semibold text-slate-800 mb-6 flex items-center gap-2">
                        <div className="w-2.5 h-2.5 rounded-full bg-amber-500" />
                        Income per Effective Hour
                      </h3>
                      <ResponsiveContainer width="100%" height="100%">
                        <BarChart data={chartData} margin={{ top: 5, right: 20, left: 40, bottom: 40 }}>
                          <CartesianGrid strokeDasharray="3 3" stroke={gridColor} vertical={false} />
                          <XAxis 
                            dataKey="name" 
                            stroke={axisColor} 
                            fontSize={12}
                            tickLine={false}
                            axisLine={false}
                            tickMargin={10}
                          />
                          <YAxis 
                            stroke={axisColor} 
                            fontSize={12}
                            tickLine={false}
                            axisLine={false}
                            tickFormatter={(value) => formatCurrency(value)}
                            domain={[0, 100]}
                            allowDataOverflow={true}
                          />
                          <Tooltip content={<CustomTooltip />} cursor={{ fill: 'rgba(0, 0, 0, 0.03)' }} />
                          <Bar 
                            dataKey="cappedIncomePerHour" 
                            name="Income/h" 
                            fill="rgba(245, 158, 11, 0.6)" 
                            stroke="#d97706" 
                            strokeWidth={1}
                            radius={[6, 6, 0, 0]} 
                            barSize={analyticsView === 'yearly' ? 60 : undefined} 
                          >
                            {chartData.map((entry, index) => (
                              <Cell 
                                key={`cell-${index}`} 
                                fill={entry.incomePerHour > 100 ? 'rgba(244, 63, 94, 0.6)' : 'rgba(245, 158, 11, 0.6)'}
                                stroke={entry.incomePerHour > 100 ? '#e11d48' : '#d97706'}
                              />
                            ))}
                          </Bar>
                        </BarChart>
                      </ResponsiveContainer>
                    </div>
                  </>
                ) : (
                  <div className="h-[300px] flex flex-col items-center justify-center text-slate-400 bg-slate-50 rounded-2xl border border-slate-200">
                    <BarChart3 size={48} className="mb-4 opacity-20" />
                    <p className="text-sm">No data available for the selected range.</p>
                  </div>
                )}
              </div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
};

export default TimeControl;
