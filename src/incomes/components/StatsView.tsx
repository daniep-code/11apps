
import React, { useMemo, useState } from 'react';
import { Job, Category, Note, HolidayData } from '../types';
import { CATEGORIES, CATEGORY_BAR_STYLES } from '../constants';
import { BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, LineChart, Line, ReferenceLine } from 'recharts';
import { TrendingUp, TrendingDown, Minus, Eye, EyeOff } from 'lucide-react';
import AnimatedNumber from './AnimatedNumber';

type ChartView = 'daily' | 'monthly' | 'annual';
type TimeRange = 'last30' | 'last90' | 'lastYear' | 'all';

const formatCurrency = (amount: number) => {
    return new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD' }).format(amount);
}

const formatDateLabel = (dateString: string, view: ChartView): string => {
    if (view === 'daily' && dateString.includes('-')) {
        const parts = dateString.split('-');
        if (parts.length === 3) {
            return `${parts[2]}/${parts[1]}`;
        }
    }
    if (view === 'monthly' && dateString.includes('-')) {
        const parts = dateString.split('-');
        if (parts.length === 2) {
            const date = new Date(parseInt(parts[0]), parseInt(parts[1]) - 1);
            return date.toLocaleString('default', { month: 'short', year: '2-digit' });
        }
    }
    return dateString;
};


const StatsView: React.FC<{ jobs: Job[]; notes: Note[]; holidayData: HolidayData | null }> = ({ jobs, notes, holidayData }) => {
    const [view, setView] = useState<ChartView>('daily');
    const [selectedCategory, setSelectedCategory] = useState<Category | 'all'>('all');
    const [timeRange, setTimeRange] = useState<TimeRange>('last30');
    const [showHistoricalAvg, setShowHistoricalAvg] = useState(false);
    const [showCurrentYearAvg, setShowCurrentYearAvg] = useState(false);

    const chartData = useMemo(() => {
        if (jobs.length === 0) {
            return { daily: [], monthly: [], annual: [] };
        }

        const earliestJobDate = jobs.reduce((min, p) => p.date < min ? p.date : min, jobs[0].date);
        const today = new Date();

        let rangeStartDate: Date;
        switch (timeRange) {
            case 'last30':
                rangeStartDate = new Date();
                rangeStartDate.setDate(rangeStartDate.getDate() - 30);
                break;
            case 'last90':
                rangeStartDate = new Date();
                rangeStartDate.setDate(rangeStartDate.getDate() - 90);
                break;
            case 'lastYear':
                rangeStartDate = new Date();
                rangeStartDate.setFullYear(rangeStartDate.getFullYear() - 1);
                break;
            case 'all':
            default:
                rangeStartDate = new Date(earliestJobDate);
        }

        const jobsInDateRange = jobs.filter(job => job.date >= rangeStartDate);

        const dailyAggregated: { [key: string]: any } = {};
        const monthlyAggregated: { [key: string]: any } = {};
        const annualAggregated: { [key: string]: any } = {};

        jobsInDateRange.forEach(job => {
            const date = job.date;
            const dayKey = `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
            const monthKey = `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}`;
            const yearKey = String(date.getFullYear());
            
            const processAggregation = (map: any, key: string) => {
                if (!map[key]) map[key] = {};
                if (selectedCategory === 'all') {
                    map[key][job.category] = (map[key][job.category] || 0) + job.amount;
                } else if (job.category === selectedCategory) {
                    map[key].income = (map[key].income || 0) + job.amount;
                }
            };
            processAggregation(dailyAggregated, dayKey);
            processAggregation(monthlyAggregated, monthKey);
            processAggregation(annualAggregated, yearKey);
        });

        const generateFullTimeline = (
            aggregatedMap: { [key: string]: any },
            viewType: ChartView,
            start: Date,
            end: Date
        ) => {
            const timeline = [];
            const iterDate = new Date(start);

            if (viewType === 'daily') iterDate.setHours(0, 0, 0, 0);
            if (viewType === 'monthly') iterDate.setDate(1);
            if (viewType === 'annual') {
                iterDate.setDate(1);
                iterDate.setMonth(0);
            }

            while (iterDate <= end) {
                let key: string;
                if (viewType === 'daily') {
                    key = `${iterDate.getFullYear()}-${String(iterDate.getMonth() + 1).padStart(2, '0')}-${String(iterDate.getDate()).padStart(2, '0')}`;
                } else if (viewType === 'monthly') {
                    key = `${iterDate.getFullYear()}-${String(iterDate.getMonth() + 1).padStart(2, '0')}`;
                } else {
                    key = String(iterDate.getFullYear());
                }

                const dataForPeriod = aggregatedMap[key] || {};
                const point: { name: string, [key: string]: any } = { name: key };

                if (selectedCategory === 'all') {
                    CATEGORIES.forEach(cat => {
                        point[cat] = dataForPeriod[cat] || 0;
                    });
                } else {
                    point.income = dataForPeriod.income || 0;
                }
                timeline.push(point);

                if (viewType === 'daily') {
                    iterDate.setDate(iterDate.getDate() + 1);
                } else if (viewType === 'monthly') {
                    iterDate.setMonth(iterDate.getMonth() + 1);
                } else {
                    iterDate.setFullYear(iterDate.getFullYear() + 1);
                }
            }
            return timeline;
        };

        return {
            daily: generateFullTimeline(dailyAggregated, 'daily', rangeStartDate, today),
            monthly: generateFullTimeline(monthlyAggregated, 'monthly', rangeStartDate, today),
            annual: generateFullTimeline(annualAggregated, 'annual', rangeStartDate, today),
        };
    }, [jobs, selectedCategory, timeRange]);
    
    const currentData = chartData[view];
    const isAllCategories = selectedCategory === 'all';
    const ChartComponent = view === 'daily' && !isAllCategories ? LineChart : BarChart;
    const accentColor = '#6366f1';

    const metrics = useMemo(() => {
        if (!jobs || jobs.length === 0) return null;

        const today = new Date();
        today.setHours(23, 59, 59, 999);

        const earliestJobDate = jobs.reduce((min, j) => j.date < min ? j.date : min, jobs[0].date);
        
        const timezone = holidayData?.timezone || Intl.DateTimeFormat().resolvedOptions().timeZone;
        const holidayDateStrings = new Set((holidayData?.holidays || []).map(h => h.date));
        
        const getWorkingDaysBetween = (start: Date, end: Date) => {
            let count = 0;
            const current = new Date(start);
            current.setHours(12, 0, 0, 0); // avoid DST issues
            const endT = new Date(end);
            endT.setHours(23, 59, 59, 999);
            
            const formatter = new Intl.DateTimeFormat('en-US', {
                timeZone: timezone,
                year: 'numeric', month: '2-digit', day: '2-digit',
                weekday: 'short'
            });

            while (current <= endT) {
                const parts = formatter.formatToParts(current);
                const mapped = Object.fromEntries(parts.map(p => [p.type, p.value]));
                
                if (mapped.weekday !== 'Sat' && mapped.weekday !== 'Sun') {
                    const dateStr = `${mapped.year}-${mapped.month}-${mapped.day}`;
                    if (!holidayDateStrings.has(dateStr)) {
                        count++;
                    }
                }
                current.setDate(current.getDate() + 1);
            }
            return count;
        };
        
        const getPastDateByWorkingDays = (end: Date, workingDaysToCount: number) => {
            const current = new Date(end);
            current.setHours(12, 0, 0, 0); // avoid DST issues
            let count = 0;
            
            const formatter = new Intl.DateTimeFormat('en-US', {
                timeZone: timezone,
                year: 'numeric', month: '2-digit', day: '2-digit',
                weekday: 'short'
            });

            while (count < workingDaysToCount) {
                const parts = formatter.formatToParts(current);
                const mapped = Object.fromEntries(parts.map(p => [p.type, p.value]));
                
                if (mapped.weekday !== 'Sat' && mapped.weekday !== 'Sun') {
                    const dateStr = `${mapped.year}-${mapped.month}-${mapped.day}`;
                    if (!holidayDateStrings.has(dateStr)) {
                        count++;
                    }
                }
                
                if (count < workingDaysToCount) {
                    current.setDate(current.getDate() - 1);
                }
            }
            
            const result = new Date(current);
            result.setHours(0, 0, 0, 0);
            return result;
        };

        // Historical Average Monthly
        const monthsDiff = (today.getFullYear() - earliestJobDate.getFullYear()) * 12 + (today.getMonth() - earliestJobDate.getMonth()) + 1;
        const totalHistoricalIncome = jobs.reduce((sum, j) => sum + j.amount, 0);
        const historicalMonthlyAvg = totalHistoricalIncome / Math.max(1, monthsDiff);
        const historicalWorkingDays = getWorkingDaysBetween(earliestJobDate, today);
        const historicalDailyAvg = totalHistoricalIncome / Math.max(1, historicalWorkingDays);

        // Current Year Average Monthly
        const currentYear = today.getFullYear();
        const currentYearJobs = jobs.filter(j => j.date.getFullYear() === currentYear);
        const totalCurrentYearIncome = currentYearJobs.reduce((sum, j) => sum + j.amount, 0);
        const currentYearMonths = today.getMonth() + 1;
        const currentYearMonthlyAvg = totalCurrentYearIncome / Math.max(1, currentYearMonths);
        const currentYearStart = new Date(currentYear, 0, 1);
        // Ensure start date doesn't precede the earliest job date for the year's actual range if desired, 
        // but traditionally we count from Jan 1st to today.
        const currentYearWorkingDays = getWorkingDaysBetween(currentYearStart, today);
        const currentYearDailyAvg = totalCurrentYearIncome / Math.max(1, currentYearWorkingDays);

        // Last 30 Working Days
        const last30End = new Date(today);
        const last30Start = getPastDateByWorkingDays(last30End, 30);

        // Prev 30 Working Days
        const prev30End = new Date(last30Start);
        prev30End.setMilliseconds(prev30End.getMilliseconds() - 1);
        const prev30Start = getPastDateByWorkingDays(prev30End, 30);

        // Last Year Same 30 Working Days
        const lastYearSame30End = new Date(today);
        lastYearSame30End.setFullYear(lastYearSame30End.getFullYear() - 1);
        const lastYearSame30Start = getPastDateByWorkingDays(lastYearSame30End, 30);

        const last30Income = jobs.filter(j => j.date >= last30Start && j.date <= last30End).reduce((sum, j) => sum + j.amount, 0);
        const prev30Income = jobs.filter(j => j.date >= prev30Start && j.date <= prev30End).reduce((sum, j) => sum + j.amount, 0);
        const lastYearSame30Income = jobs.filter(j => j.date >= lastYearSame30Start && j.date <= lastYearSame30End).reduce((sum, j) => sum + j.amount, 0);
        
        const calculatePercentageChange = (current: number, previous: number) => {
            if (previous === 0) return current > 0 ? 100 : 0;
            return ((current - previous) / previous) * 100;
        };

        return {
            historicalMonthlyAvg,
            historicalDailyAvg,
            currentYearMonthlyAvg,
            currentYearDailyAvg,
            last30Income,
            prev30Income,
            lastYearSame30Income,
            prev30Change: calculatePercentageChange(last30Income, prev30Income),
            lastYearSame30Change: calculatePercentageChange(last30Income, lastYearSame30Income),
        };
    }, [jobs, holidayData]);

    const renderMetric = (
        title: string, 
        mainValue?: number, 
        previousValue?: number, 
        percentage?: number,
        visibilityProps?: { isVisible: boolean; onToggle: () => void; color: string },
        dualValues?: { daily: number; monthly: number }
    ) => {
        const isComparison = percentage !== undefined;
        const isPositive = isComparison && percentage > 0;
        const isNegative = isComparison && percentage < 0;

        return (
            <div className="bg-slate-50/80 rounded-xl p-4 border border-slate-200/60 flex flex-col justify-between shadow-sm shadow-slate-100">
                <div className="flex flex-row justify-between items-start mb-3">
                    <p className="text-[11px] font-bold text-slate-500 uppercase tracking-wide leading-tight">{title}</p>
                    {visibilityProps && (
                        <button 
                            onClick={visibilityProps.onToggle}
                            className={`p-1 rounded-md transition-colors ${visibilityProps.isVisible ? 'bg-slate-200 text-slate-700' : 'text-slate-400 hover:bg-slate-100 hover:text-slate-600'}`}
                            title={visibilityProps.isVisible ? "Hide in chart" : "Show in chart"}
                        >
                            {visibilityProps.isVisible ? <Eye size={14} color={visibilityProps.color} /> : <EyeOff size={14} />}
                        </button>
                    )}
                </div>
                {dualValues ? (
                    <div className="flex flex-col gap-1.5 mt-auto">
                        <div className="flex justify-between items-end border-b border-slate-200/50 pb-1.5">
                            <span className="text-xs text-slate-500 font-medium">Daily</span>
                            <span className="text-sm font-bold text-slate-900 font-mono">{formatCurrency(dualValues.daily)}</span>
                        </div>
                        <div className="flex justify-between items-end">
                            <span className="text-xs text-slate-500 font-medium">Monthly</span>
                            <span className="text-sm font-bold text-slate-900 font-mono">{formatCurrency(dualValues.monthly)}</span>
                        </div>
                    </div>
                ) : (
                    <>
                        <div className="flex items-end justify-between gap-2">
                            <p className="text-xl font-bold text-slate-900 font-mono tracking-tight">
                                {formatCurrency(mainValue!)}
                            </p>
                            {isComparison && (
                                <div className={`flex flex-shrink-0 items-center gap-1 text-xs font-semibold px-2 py-1 rounded-full ${
                                    isPositive ? 'bg-emerald-100 text-emerald-700' : 
                                    isNegative ? 'bg-rose-100 text-rose-700' : 'bg-slate-200 text-slate-600'
                                }`}>
                                    {isPositive ? <TrendingUp size={12} strokeWidth={3} /> : 
                                     isNegative ? <TrendingDown size={12} strokeWidth={3} /> : 
                                     <Minus size={12} strokeWidth={3} />}
                                    <span>{Math.abs(percentage).toFixed(1)}%</span>
                                </div>
                            )}
                        </div>
                        {isComparison && (
                            <p className="text-[10px] text-slate-400 mt-2 font-medium">
                                Prev: {formatCurrency(previousValue!)}
                            </p>
                        )}
                    </>
                )}
            </div>
        );
    };

    const renderTooltip = ({ active, payload, label }: any) => {
        if (active && payload && payload.length) {
            let formattedLabel = formatDateLabel(label, view);

            // Add weekday name for Daily view
            if (view === 'daily' && typeof label === 'string' && label.includes('-')) {
                const parts = label.split('-');
                if (parts.length === 3) {
                    const date = new Date(parseInt(parts[0]), parseInt(parts[1]) - 1, parseInt(parts[2]));
                    const weekday = date.toLocaleDateString('en-US', { weekday: 'long' });
                    formattedLabel = `${weekday}, ${parts[2]}/${parts[1]}`;
                }
            }

            const containerClasses = "bg-white p-3.5 border border-slate-200/90 rounded-xl shadow-xl text-xs backdrop-blur-sm max-w-xs pointer-events-none";
            
            // Check for notes associated with this date (only for daily view)
            const relevantNotes = view === 'daily' 
                ? notes.filter(n => {
                    const noteDate = `${n.date.getFullYear()}-${String(n.date.getMonth() + 1).padStart(2, '0')}-${String(n.date.getDate()).padStart(2, '0')}`;
                    return noteDate === label;
                }) 
                : [];

            if (isAllCategories) {
                const total = payload.reduce((sum, entry) => sum + entry.value, 0);
                const displayedPayload = payload.filter(p => p.value > 0).reverse();

                if (total === 0 && relevantNotes.length === 0) {
                    return (
                        <div className={containerClasses}>
                            <p className="font-bold mb-2 text-slate-800">{formattedLabel}</p>
                            <p className="text-slate-500">No income recorded.</p>
                        </div>
                    );
                }

                return (
                    <div className={containerClasses}>
                        <p className="font-bold mb-2 text-slate-800">{formattedLabel}</p>
                        {relevantNotes.length > 0 && (
                            <div className="mb-3 border-b border-slate-200 pb-2">
                                {relevantNotes.map(note => (
                                    <p key={note.id} className="text-indigo-600 italic mb-1">"{note.description}"</p>
                                ))}
                            </div>
                        )}
                        {total > 0 ? (
                            <>
                                <ul className="space-y-1.5">
                                    {displayedPayload.map((entry, index) => (
                                        <li key={`item-${index}`} className="flex items-center justify-between gap-4">
                                            <div className="flex items-center gap-2">
                                                <span className="block w-2.5 h-2.5 rounded-full" style={{ backgroundColor: CATEGORY_BAR_STYLES[entry.name as Category]?.stroke }}></span>
                                                <span className="text-slate-600 font-medium">{entry.name}:</span>
                                            </div>
                                            <span className="font-mono font-semibold text-slate-800">
                                                {formatCurrency(entry.value)}
                                            </span>
                                        </li>
                                    ))}
                                </ul>
                                <div className="border-t border-slate-200 mt-2.5 pt-2 flex items-center justify-between font-bold text-slate-900">
                                    <span>Total:</span>
                                    <span className="font-mono text-indigo-600">
                                        {formatCurrency(total)}
                                    </span>
                                </div>
                            </>
                        ) : (
                            <p className="text-slate-400 text-xs">No income, just notes.</p>
                        )}
                    </div>
                );
            }
            
            // Single category view
            return (
                <div className={containerClasses}>
                    <p className="font-bold text-slate-800 mb-2">{formattedLabel}</p>
                     {relevantNotes.length > 0 && (
                        <div className="mb-2 border-b border-slate-200 pb-2">
                            {relevantNotes.map(note => (
                                <p key={note.id} className="text-indigo-600 italic mb-1">"{note.description}"</p>
                            ))}
                        </div>
                    )}
                    <p style={{color: payload[0].value > 0 ? (payload[0].stroke || accentColor) : '#64748b'}} className="font-semibold font-mono">
                        Income: {formatCurrency(payload[0].value)}
                    </p>
                </div>
            );
        }
        return null;
    };
    
    const axisColor = '#64748b';
    const gridColor = '#e2e8f0';

    return (
        <div className="bg-white/85 shadow-md shadow-slate-200/50 border border-slate-200/90 rounded-2xl p-6 backdrop-blur-md">
             <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4 mb-6">
                 <div>
                    <h2 className="text-xl font-bold text-slate-900 tracking-tight">Income Statistics</h2>
                 </div>
                <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2 w-full sm:w-auto">
                     <div className="w-full sm:w-auto">
                         <label htmlFor="time-range-filter" className="sr-only">Filter by time range</label>
                         <select
                            id="time-range-filter"
                            value={timeRange}
                            onChange={(e) => {
                                setTimeRange(e.currentTarget.value as TimeRange);
                                e.currentTarget.blur();
                            }}
                            className="w-full h-full pl-3.5 pr-8 py-1.5 bg-white border border-slate-300 rounded-xl text-slate-800 focus:outline-none focus:ring-2 focus:ring-indigo-500 text-xs font-medium transition-all shadow-xs cursor-pointer"
                        >
                            <option value="all">All data</option>
                            <option value="last30">Last 30 days</option>
                            <option value="last90">Last 90 days</option>
                            <option value="lastYear">Last year</option>
                        </select>
                    </div>

                    <div className="w-full sm:w-auto">
                         <label htmlFor="category-filter" className="sr-only">Filter by category</label>
                         <select
                            id="category-filter"
                            value={selectedCategory}
                            onChange={(e) => {
                                setSelectedCategory(e.currentTarget.value as Category | 'all');
                                e.currentTarget.blur();
                            }}
                            className="w-full h-full pl-3.5 pr-8 py-1.5 bg-white border border-slate-300 rounded-xl text-slate-800 focus:outline-none focus:ring-2 focus:ring-indigo-500 text-xs font-medium transition-all shadow-xs cursor-pointer"
                        >
                            <option value="all">All Categories</option>
                            {CATEGORIES.map(cat => (
                                <option key={cat} value={cat}>{cat}</option>
                            ))}
                        </select>
                    </div>

                    <div className="flex space-x-1 bg-slate-100 p-1 rounded-xl border border-slate-200">
                        {(['daily', 'monthly', 'annual'] as ChartView[]).map(v => (
                            <button
                                key={v}
                                onClick={() => setView(v)}
                                className={`px-3 py-1 text-xs font-semibold rounded-lg transition-all capitalize flex-1 sm:flex-none cursor-pointer ${
                                    view === v ? 'bg-indigo-600 text-white shadow-xs' : 'text-slate-600 hover:text-slate-900'
                                }`}
                            >
                                {v === 'daily' ? 'Day' : v === 'monthly' ? 'Month' : 'Year'}
                            </button>
                        ))}
                    </div>
                </div>
            </div>

            {currentData.length > 0 ? (
                <div style={{ width: '100%', height: 350 }}>
                    <ResponsiveContainer>
                        <ChartComponent data={currentData} margin={{ top: 5, right: 20, left: 60, bottom: 10 }}>
                            <CartesianGrid strokeDasharray="3 3" stroke={gridColor} />
                            <XAxis 
                                dataKey="name" 
                                stroke={axisColor} 
                                fontSize={11} 
                                tickFormatter={(value) => formatDateLabel(value, view)}
                                tickMargin={10}
                            />
                            <YAxis 
                                stroke={axisColor} 
                                fontSize={11} 
                                tickFormatter={(value) => formatCurrency(value as number)} 
                                domain={[0, 'auto']}
                                allowDataOverflow={true}
                            />
                            <Tooltip content={renderTooltip} cursor={{ fill: 'rgba(99, 102, 241, 0.04)' }} isAnimationActive={false} wrapperStyle={{ pointerEvents: 'none' }}/>
                            {isAllCategories ? (
                                CATEGORIES.map(cat => (
                                    <Bar
                                        key={cat}
                                        dataKey={cat as any}
                                        stackId="a"
                                        name={cat}
                                        fill={CATEGORY_BAR_STYLES[cat].fill}
                                        stroke={CATEGORY_BAR_STYLES[cat].stroke}
                                        strokeWidth={1}
                                        radius={[4, 4, 0, 0]}
                                    />
                                ))
                            ) : (
                                ChartComponent === LineChart ? 
                                <Line type="monotone" dataKey="income" stroke={accentColor} strokeWidth={2.5} activeDot={{ r: 7, stroke: 'rgba(99, 102, 241, 0.25)', strokeWidth: 6 }} dot={{stroke: accentColor, strokeWidth: 2, r: 4, fill: '#fff'}} /> :
                                <Bar
                                    dataKey="income"
                                    name={selectedCategory}
                                    fill={CATEGORY_BAR_STYLES[selectedCategory as Category].fill}
                                    stroke={CATEGORY_BAR_STYLES[selectedCategory as Category].stroke}
                                    strokeWidth={1}
                                    radius={[4, 4, 0, 0]}
                                />
                            )}
                            {showHistoricalAvg && metrics && view !== 'annual' && (
                                <ReferenceLine 
                                    y={view === 'daily' ? metrics.historicalDailyAvg : metrics.historicalMonthlyAvg} 
                                    stroke="#8b5cf6" 
                                    strokeDasharray="4 4" 
                                    label={{ position: 'insideTopLeft', value: 'Historical Avg', fill: '#8b5cf6', fontSize: 11, fontWeight: 'bold' }} 
                                />
                            )}
                            {showCurrentYearAvg && metrics && view !== 'annual' && (
                                <ReferenceLine 
                                    y={view === 'daily' ? metrics.currentYearDailyAvg : metrics.currentYearMonthlyAvg} 
                                    stroke="#f59e0b" 
                                    strokeDasharray="4 4" 
                                    label={{ position: 'insideTopRight', value: `${new Date().getFullYear()} Avg`, fill: '#f59e0b', fontSize: 11, fontWeight: 'bold' }} 
                                />
                            )}
                        </ChartComponent>
                    </ResponsiveContainer>
                </div>
            ) : (
                 <div className="flex items-center justify-center h-80 bg-slate-50 rounded-xl border border-slate-200/80">
                    <p className="text-slate-400 text-xs">No data available for the selected category and period.</p>
                </div>
            )}

            {metrics && (
                <div className="mt-0 pt-6 border-t border-slate-200/80 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                    {renderMetric("Historical Avg", undefined, undefined, undefined, { isVisible: showHistoricalAvg, onToggle: () => setShowHistoricalAvg(!showHistoricalAvg), color: '#8b5cf6' }, { daily: metrics.historicalDailyAvg, monthly: metrics.historicalMonthlyAvg })}
                    {renderMetric(`${new Date().getFullYear()} Avg`, undefined, undefined, undefined, { isVisible: showCurrentYearAvg, onToggle: () => setShowCurrentYearAvg(!showCurrentYearAvg), color: '#f59e0b' }, { daily: metrics.currentYearDailyAvg, monthly: metrics.currentYearMonthlyAvg })}
                    {renderMetric("Last 30 Working Days vs Prev", metrics.last30Income, metrics.prev30Income, metrics.prev30Change)}
                    {renderMetric("Last 30 Working Days vs Last Yr", metrics.last30Income, metrics.lastYearSame30Income, metrics.lastYearSame30Change)}
                </div>
            )}
        </div>
    );
};

export default StatsView;
