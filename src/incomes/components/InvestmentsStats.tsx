import React, { useMemo, useState, useEffect } from 'react';
import { BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, LineChart, Line, Legend } from 'recharts';
import AnimatedNumber from './AnimatedNumber';

type ChartView = 'monthly' | 'annual';
type TimeRange = 'last3Months' | 'last6Months' | 'last12Months' | 'all';
type DisplayMode = 'amount' | 'percentage';

interface AllocationData {
  id: string;
  name: string;
  amount: number;
  percentage: number;
  isLocked: boolean;
}

interface MonthlyAllocation {
  dateKey: string; // e.g. "2024_0" for Jan 2024
  year: number;
  month: number;
  allocations: AllocationData[];
}

const formatCurrency = (amount: number) => {
    return new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD' }).format(amount);
}

const formatDateLabel = (dateString: string, view: ChartView): string => {
    if (view === 'monthly' && dateString.includes('-')) {
        const parts = dateString.split('-');
        if (parts.length === 2) {
            const date = new Date(parseInt(parts[0]), parseInt(parts[1]) - 1);
            return date.toLocaleString('default', { month: 'short', year: '2-digit' });
        }
    }
    return dateString;
};

// Generate distinct colors for generic allocations
const getAllocationBarStyle = (index: number) => {
  const styles = [
    { fill: "rgba(59, 130, 246, 0.4)", stroke: "#3b82f6" }, // Blue
    { fill: "rgba(245, 158, 11, 0.4)", stroke: "#f59e0b" }, // Amber
    { fill: "rgba(244, 63, 94, 0.4)", stroke: "#f43f5e" }, // Rose
    { fill: "rgba(168, 85, 247, 0.4)", stroke: "#a855f7" }, // Purple
    { fill: "rgba(99, 102, 241, 0.4)", stroke: "#6366f1" }, // Indigo
    { fill: "rgba(16, 185, 129, 0.4)", stroke: "#10b981" }, // Emerald
    { fill: "rgba(20, 184, 166, 0.4)", stroke: "#14b8a6" }, // Teal
    { fill: "rgba(6, 182, 212, 0.4)", stroke: "#06b6d4" }, // Cyan
    { fill: "rgba(14, 165, 233, 0.4)", stroke: "#0ea5e9" }, // Sky
    { fill: "rgba(132, 204, 22, 0.4)", stroke: "#84cc16" }, // Lime
    { fill: "rgba(217, 70, 239, 0.4)", stroke: "#d946ef" }, // Fuchsia
    { fill: "rgba(249, 115, 22, 0.4)", stroke: "#f97316" }, // Orange
    { fill: "rgba(156, 163, 175, 0.4)", stroke: "#9ca3af" }, // Gray
  ];
  return styles[index % styles.length];
};

const InvestmentsStats: React.FC = () => {
    const [view, setView] = useState<ChartView>('monthly');
    const [selectedItem, setSelectedItem] = useState<string | 'all'>('all');
    const [timeRange, setTimeRange] = useState<TimeRange>('last6Months');
    const [displayMode, setDisplayMode] = useState<DisplayMode>('amount');
    const [monthlyData, setMonthlyData] = useState<MonthlyAllocation[]>([]);

    useEffect(() => {
        const loadAllAllocations = () => {
            const data: MonthlyAllocation[] = [];
            for (let i = 0; i < localStorage.length; i++) {
                const key = localStorage.key(i);
                if (key && key.startsWith('incomeTracker_allocations_')) {
                    const parts = key.replace('incomeTracker_allocations_', '').split('_');
                    if (parts.length === 2) {
                        const year = parseInt(parts[0], 10);
                        const month = parseInt(parts[1], 10);
                        try {
                            const value = localStorage.getItem(key);
                            if (value) {
                                const parsed = JSON.parse(value) as AllocationData[];
                                data.push({
                                    dateKey: key,
                                    year,
                                    month,
                                    allocations: parsed
                                });
                            }
                        } catch (e) {
                            console.error('Error parsing allocation for key', key);
                        }
                    }
                }
            }
            // Sort chronologically
            data.sort((a, b) => {
                if (a.year !== b.year) return a.year - b.year;
                return a.month - b.month;
            });
            setMonthlyData(data);
        };

        // Listen to storage events and custom allocations_updated event
        window.addEventListener('storage', loadAllAllocations);
        window.addEventListener('allocations_updated', loadAllAllocations);
        loadAllAllocations();
        
        // Also poll just in case because local storage updates in same window don't trigger 'storage' event
        const intervalId = setInterval(loadAllAllocations, 2000);
        return () => {
            window.removeEventListener('storage', loadAllAllocations);
            window.removeEventListener('allocations_updated', loadAllAllocations);
            clearInterval(intervalId);
        };
    }, []);

    const chartData = useMemo(() => {
        if (monthlyData.length === 0) {
            return { monthly: [], annual: [], allItemNames: [] };
        }

        const today = new Date();
        const currentYear = today.getFullYear();
        const currentMonth = today.getMonth();

        let rangeStartYear = currentYear;
        let rangeStartMonth = currentMonth;

        if (timeRange === 'last3Months') {
            rangeStartMonth -= 2;
            if (rangeStartMonth < 0) {
                rangeStartMonth += 12;
                rangeStartYear -= 1;
            }
        } else if (timeRange === 'last6Months') {
            rangeStartMonth -= 5; // current month and 5 previous
            if (rangeStartMonth < 0) {
                rangeStartMonth += 12;
                rangeStartYear -= 1;
            }
        } else if (timeRange === 'last12Months') {
            rangeStartMonth -= 11;
            if (rangeStartMonth < 0) {
                rangeStartMonth += 12;
                rangeStartYear -= 1;
            }
        } else {
            // 'all'
            rangeStartYear = monthlyData[0].year;
            rangeStartMonth = monthlyData[0].month;
        }

        const allNamesSet = new Set<string>();
        monthlyData.forEach(md => {
            md.allocations.forEach(a => {
                 if (a.name) allNamesSet.add(a.name);
            });
        });
        const allItemNames = Array.from(allNamesSet);

        const generateTimeline = (viewType: ChartView) => {
            const timeline = [];
            let iterYear = rangeStartYear;
            let iterMonth = viewType === 'monthly' ? rangeStartMonth : 0;
            
            while (iterYear < currentYear || (iterYear === currentYear && (viewType === 'annual' ? true : iterMonth <= currentMonth))) {
                const point: any = {};
                
                if (viewType === 'monthly') {
                    const key = `${iterYear}-${String(iterMonth + 1).padStart(2, '0')}`;
                    point.name = key;
                    const match = monthlyData.find(md => md.year === iterYear && md.month === iterMonth);
                    
                    let total = 0;
                    if (match) {
                        match.allocations.forEach(a => {
                            total += a.amount;
                            if (selectedItem === 'all') {
                                if (a.name) point[a.name] = (point[a.name] || 0) + a.amount;
                            }
                        });
                        
                        if (selectedItem !== 'all') {
                            const found = match.allocations.find(a => a.name === selectedItem);
                            point.amount = found ? found.amount : 0;
                        }
                    }
                    point._total = total;
                    timeline.push(point);
                    
                    iterMonth++;
                    if (iterMonth > 11) {
                        iterMonth = 0;
                        iterYear++;
                    }
                } else if (viewType === 'annual') {
                    if (iterYear > currentYear) break;
                    const key = `${iterYear}`;
                    point.name = key;
                    
                    let total = 0;
                    const matches = monthlyData.filter(md => md.year === iterYear);
                    matches.forEach(match => {
                        match.allocations.forEach(a => {
                            total += a.amount;
                            if (selectedItem === 'all') {
                                if (a.name) point[a.name] = (point[a.name] || 0) + a.amount;
                            }
                        });
                        
                        if (selectedItem !== 'all') {
                             const found = match.allocations.find(a => a.name === selectedItem);
                             point.amount = (point.amount || 0) + (found ? found.amount : 0);
                        }
                    });
                    point._total = total;
                    
                    timeline.push(point);
                    iterYear++;
                }
            }

            if (displayMode === 'percentage') {
                timeline.forEach(point => {
                    const t = point._total;
                    if (t > 0) {
                        if (selectedItem === 'all') {
                            allItemNames.forEach(name => {
                                if (point[name]) point[name] = Number(((point[name] / t) * 100).toFixed(2));
                            });
                        } else {
                            if (point.amount) point.amount = Number(((point.amount / t) * 100).toFixed(2));
                        }
                    } else {
                        if (selectedItem === 'all') {
                            allItemNames.forEach(name => {
                                if (point[name]) point[name] = 0;
                            });
                        } else {
                            point.amount = 0;
                        }
                    }
                });
            }

            return timeline;
        };

        return {
            monthly: generateTimeline('monthly'),
            annual: generateTimeline('annual'),
            allItemNames
        };
    }, [monthlyData, selectedItem, timeRange, displayMode]);
    
    const currentData = chartData[view];
    const isAllItems = selectedItem === 'all';
    const ChartComponent = view === 'monthly' && !isAllItems ? LineChart : BarChart;
    const accentColor = '#6366f1';

    const valueFormatter = (val: number) => displayMode === 'amount' ? formatCurrency(val) : `${val.toFixed(1)}%`;

    const renderTooltip = ({ active, payload, label }: any) => {
        if (active && payload && payload.length) {
            let formattedLabel = formatDateLabel(label, view);
            const containerClasses = "bg-white p-3.5 border border-slate-200/90 rounded-xl shadow-xl text-xs backdrop-blur-sm max-w-xs pointer-events-none";
            
            if (isAllItems) {
                const total = payload.reduce((sum: number, entry: any) => sum + entry.value, 0);
                const displayedPayload = payload.filter((p: any) => p.value > 0).sort((a: any, b: any) => b.value - a.value);

                if (total === 0) {
                    return (
                        <div className={containerClasses}>
                            <p className="font-bold mb-2 text-slate-800">{formattedLabel}</p>
                            <p className="text-slate-500">No investments recorded.</p>
                        </div>
                    );
                }

                return (
                    <div className={containerClasses}>
                        <p className="font-bold mb-2 text-slate-800">{formattedLabel}</p>
                        <ul className="space-y-1.5">
                            {displayedPayload.map((entry: any, index: number) => {
                                const itemIndex = chartData.allItemNames.indexOf(entry.name);
                                const bgColor = itemIndex !== -1 ? getAllocationBarStyle(itemIndex).stroke : (entry.stroke || entry.fill);
                                return (
                                <li key={`item-${index}`} className="flex items-center justify-between gap-4">
                                    <div className="flex items-center gap-2">
                                        <span className="block w-2.5 h-2.5 rounded-full" style={{ backgroundColor: bgColor }}></span>
                                        <span className="text-slate-600 font-medium">{entry.name}:</span>
                                    </div>
                                    <span className="font-mono font-semibold text-slate-800">
                                        {valueFormatter(entry.value)}
                                    </span>
                                </li>
                                );
                            })}
                        </ul>
                        <div className="border-t border-slate-200 mt-2.5 pt-2 flex items-center justify-between font-bold text-slate-900">
                            <span>Total:</span>
                            <span className="font-mono text-emerald-600">
                                {valueFormatter(total)}
                            </span>
                        </div>
                    </div>
                );
            }
            
            return (
                <div className={containerClasses}>
                    <p className="font-bold text-slate-800 mb-2">{formattedLabel}</p>
                    <p style={{color: payload[0].value > 0 ? (payload[0].stroke || accentColor) : '#64748b'}} className="font-semibold font-mono">
                        {displayMode === 'amount' ? 'Amount: ' : 'Percentage: '} {valueFormatter(payload[0].value)}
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
                    <h2 className="text-xl font-bold text-slate-900 tracking-tight">Investments Statistics</h2>
                 </div>
                <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2 w-full sm:w-auto">
                     <div className="w-full sm:w-auto">
                         <label htmlFor="inv-time-range-filter" className="sr-only">Filter by time range</label>
                         <select
                            id="inv-time-range-filter"
                            value={timeRange}
                            onChange={(e) => {
                                setTimeRange(e.currentTarget.value as TimeRange);
                                e.currentTarget.blur();
                            }}
                            className="w-full h-full pl-3.5 pr-8 py-1.5 bg-white border border-slate-300 rounded-xl text-slate-800 focus:outline-none focus:ring-2 focus:ring-emerald-500 text-xs font-medium transition-all shadow-xs cursor-pointer"
                        >
                            <option value="last3Months">Last 3 Months</option>
                            <option value="last6Months">Last 6 Months</option>
                            <option value="last12Months">Last 12 Months</option>
                            <option value="all">All data</option>
                        </select>
                    </div>

                    <div className="w-full sm:w-auto">
                         <label htmlFor="inv-item-filter" className="sr-only">Filter by item</label>
                         <select
                            id="inv-item-filter"
                            value={selectedItem}
                            onChange={(e) => {
                                setSelectedItem(e.currentTarget.value);
                                e.currentTarget.blur();
                            }}
                            className="w-full h-full pl-3.5 pr-8 py-1.5 bg-white border border-slate-300 rounded-xl text-slate-800 focus:outline-none focus:ring-2 focus:ring-emerald-500 text-xs font-medium transition-all shadow-xs cursor-pointer"
                        >
                            <option value="all">All Items</option>
                            {chartData.allItemNames.map(name => (
                                <option key={name} value={name}>{name}</option>
                            ))}
                        </select>
                    </div>

                    <div className="flex space-x-1 bg-slate-100 p-1 rounded-xl border border-slate-200">
                        {(['monthly', 'annual'] as ChartView[]).map(v => (
                            <button
                                key={v}
                                onClick={() => setView(v)}
                                className={`px-3 py-1 text-xs font-semibold rounded-lg transition-all capitalize flex-1 sm:flex-none cursor-pointer ${
                                    view === v ? 'bg-emerald-600 text-white shadow-xs' : 'text-slate-600 hover:text-slate-900'
                                }`}
                            >
                                {v === 'monthly' ? 'Month' : 'Year'}
                            </button>
                        ))}
                    </div>
                </div>
            </div>

            {currentData.length > 0 ? (
                <div style={{ width: '100%', height: 380 }}>
                    <ResponsiveContainer width="100%" height="100%">
                        <ChartComponent data={currentData} margin={{ top: 5, right: 20, left: 20, bottom: 20 }}>
                            <CartesianGrid strokeDasharray="3 3" stroke={gridColor} vertical={false} />
                            <XAxis 
                                dataKey="name" 
                                stroke={axisColor}
                                tickFormatter={(value) => formatDateLabel(value, view)}
                                tick={{ fill: axisColor, fontSize: 11 }}
                                tickLine={{ stroke: axisColor }}
                                axisLine={{ stroke: axisColor }}
                                minTickGap={20}
                                tickMargin={10}
                            />
                            <YAxis 
                                stroke={axisColor}
                                tickFormatter={(value) => displayMode === 'amount' ? formatCurrency(value) : `${value}%`}
                                tick={{ fill: axisColor, fontSize: 11 }}
                                tickLine={{ stroke: axisColor }}
                                axisLine={{ stroke: axisColor }}
                                width={80}
                                domain={[0, 'auto']}
                            />
                            <Tooltip content={renderTooltip} cursor={{fill: 'rgba(99, 102, 241, 0.04)'}} isAnimationActive={false} wrapperStyle={{ pointerEvents: 'none' }} />
                            {isAllItems ? (
                                <>
                                    {chartData.allItemNames.map((name, index) => {
                                       const style = getAllocationBarStyle(index);
                                       return view === 'monthly' ? (
                                           <Bar key={name} dataKey={name as any} stackId="a" fill={style.fill} stroke={style.stroke} strokeWidth={1} radius={[4, 4, 0, 0]} />
                                       ) : (
                                           <Bar key={name} dataKey={name as any} stackId="a" fill={style.fill} stroke={style.stroke} strokeWidth={1} radius={[4, 4, 0, 0]} />
                                       )
                                    })}
                                </>
                            ) : (
                                view === 'monthly' ? (
                                    <Line 
                                        type="monotone" 
                                        dataKey="amount" 
                                        stroke={accentColor} 
                                        strokeWidth={2.5}
                                        dot={{ r: 4, fill: '#fff', strokeWidth: 2, stroke: accentColor }}
                                        activeDot={{ r: 7, fill: accentColor, stroke: 'rgba(99, 102, 241, 0.25)', strokeWidth: 6 }}
                                    />
                                ) : (
                                    <Bar dataKey="amount" fill="rgba(99, 102, 241, 0.4)" stroke="#6366f1" strokeWidth={1} radius={[4, 4, 0, 0]} />
                                )
                            )}
                        </ChartComponent>
                    </ResponsiveContainer>
                </div>
            ) : (
                <div className="h-[380px] flex items-center justify-center bg-slate-50 rounded-xl border border-slate-200/80">
                    <p className="text-slate-400 text-xs">No investment data available for this timeframe.</p>
                </div>
            )}
            
            {currentData.length > 0 && (
                <div className="mt-4 flex justify-center">
                    <div className="flex bg-slate-100 p-1 rounded-xl border border-slate-200">
                        <button
                            onClick={() => setDisplayMode('amount')}
                            className={`px-4 py-1.5 text-xs font-semibold rounded-lg transition-all cursor-pointer ${
                                displayMode === 'amount' ? 'bg-emerald-600 text-white shadow-xs' : 'text-slate-600 hover:text-slate-900'
                            }`}
                        >
                            Amount ($)
                        </button>
                        <button
                            onClick={() => setDisplayMode('percentage')}
                            className={`px-4 py-1.5 text-xs font-semibold rounded-lg transition-all cursor-pointer ${
                                displayMode === 'percentage' ? 'bg-emerald-600 text-white shadow-xs' : 'text-slate-600 hover:text-slate-900'
                            }`}
                        >
                            Percentage (%)
                        </button>
                    </div>
                </div>
            )}
        </div>
    );
};

export default InvestmentsStats;
