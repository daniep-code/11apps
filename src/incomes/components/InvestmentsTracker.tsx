import React, { useState, useEffect, useMemo, useRef } from 'react';
import { Lock, Unlock, Plus, Trash2, ChevronLeft, ChevronRight, GripVertical, Percent } from 'lucide-react';
import { Reorder } from 'motion/react';
import { Allocation, Job } from '../types';

import InvestmentsStats from './InvestmentsStats';
import { auth } from '../../lib/firebase';
import { saveMonthAllocationsToCloud } from '../../lib/cloudSync';

interface InvestmentsTrackerProps {
  jobs: Job[];
  exchangeRate: number;
}

const InvestmentsTracker: React.FC<InvestmentsTrackerProps> = ({ jobs, exchangeRate }) => {
  const [selectedDate, setSelectedDate] = useState(() => new Date());

  const totalIncome = useMemo(() => {
    return jobs
      .filter(job => {
        const d = job.date instanceof Date ? job.date : new Date(job.date);
        return !isNaN(d.getTime()) && d.getFullYear() === selectedDate.getFullYear() && d.getMonth() === selectedDate.getMonth();
      })
      .reduce((sum, job) => sum + (Number(job.amount) || 0), 0);
  }, [jobs, selectedDate]);
  const getStorageKey = (date: Date) => `incomeTracker_allocations_${date.getFullYear()}_${date.getMonth()}`;

  const [allocations, setAllocations] = useState<Allocation[]>(() => {
    try {
      const saved = localStorage.getItem(getStorageKey(new Date()));
      if (saved) return JSON.parse(saved);
    } catch (e) {
      console.error('Error parsing allocations', e);
    }
    return [];
  });

  const currentKey = getStorageKey(selectedDate);
  const loadedKeyRef = useRef(currentKey);
  const hasUserMutatedAllocations = useRef(false);
  const isRemoteAllocationSync = useRef(false);

  // Load allocations when selected month changes
  useEffect(() => {
    const key = getStorageKey(selectedDate);
    try {
        const saved = localStorage.getItem(key);
        if (saved) {
            setAllocations(JSON.parse(saved));
        } else {
            setAllocations([]);
        }
    } catch (e) {
        console.error('Error parsing allocations', e);
        setAllocations([]);
    }
    loadedKeyRef.current = key;
  }, [selectedDate]);

  // React to cloud-synced allocations arriving asynchronously on a new device
  useEffect(() => {
    const handleRemoteAllocations = () => {
      const key = getStorageKey(selectedDate);
      try {
        const saved = localStorage.getItem(key);
        const next: Allocation[] = saved ? JSON.parse(saved) : [];
        setAllocations(prev => {
          if (JSON.stringify(prev) === JSON.stringify(next)) return prev;
          isRemoteAllocationSync.current = true;
          return next;
        });
      } catch (e) {
        console.error('Error syncing remote allocations', e);
      }
    };
    window.addEventListener('allocations_updated', handleRemoteAllocations);
    return () => window.removeEventListener('allocations_updated', handleRemoteAllocations);
  }, [selectedDate]);

  useEffect(() => {
    const key = getStorageKey(selectedDate);
    if (loadedKeyRef.current === key) {
      if (isRemoteAllocationSync.current) {
        isRemoteAllocationSync.current = false;
        return;
      }
      localStorage.setItem(key, JSON.stringify(allocations));
      window.dispatchEvent(new Event('allocations_updated'));
      if (auth.currentUser && hasUserMutatedAllocations.current) {
        saveMonthAllocationsToCloud(auth.currentUser.uid, key, allocations);
      }
    }
  }, [allocations]);

  // Patch existing locked allocations that might be missing the lockedExchangeRate
  useEffect(() => {
    setAllocations(prev => {
      let needsUpdate = false;
      const updated = prev.map(a => {
        if (a.isLocked && !a.lockedExchangeRate) {
          needsUpdate = true;
          return { ...a, lockedExchangeRate: exchangeRate };
        }
        return a;
      });
      return needsUpdate ? updated : prev;
    });
  }, [exchangeRate]);

  // When total income changes, we need to adjust amounts for unlocked items and percentages for locked items
  useEffect(() => {
    setAllocations(prev => {
      if (!prev || prev.length === 0) return prev;
      const newTotal = totalIncome;
      return prev.map(alloc => {
        if (alloc.isLocked) {
          // Locked: Amount stays same, percentage recalculates based on new total
          const newPercentage = newTotal > 0 ? (alloc.amount / newTotal) * 100 : 0;
          return { ...alloc, percentage: newPercentage };
        } else {
          // Unlocked: Percentage stays same, amount recalculates based on new total
          const newAmount = (alloc.percentage / 100) * newTotal;
          return { ...alloc, amount: newAmount };
        }
      });
    });
  }, [totalIncome]);

  const handleCopyFromPreviousMonth = () => {
    const prevMonthDate = new Date(selectedDate.getFullYear(), selectedDate.getMonth() - 1, 1);
    const key = getStorageKey(prevMonthDate);
    const saved = localStorage.getItem(key);
    if (saved) {
        try {
            const parsed = JSON.parse(saved);
            // Replace the IDs with new ones to avoid conflicts
            const newAllocations = parsed.map((a: Allocation, idx: number) => ({
                ...a,
                id: Date.now().toString() + idx
            }));
            
            hasUserMutatedAllocations.current = true;
            // Re-calculate based on current totalIncome if totalIncome > 0
            if (totalIncome > 0) {
               const adjusted = newAllocations.map((alloc: Allocation) => {
                  if (alloc.isLocked) {
                      const newPercentage = (alloc.amount / totalIncome) * 100;
                      return { ...alloc, percentage: newPercentage };
                  } else {
                      const newAmount = (alloc.percentage / 100) * totalIncome;
                      return { ...alloc, amount: newAmount };
                  }
               });
               setAllocations(adjusted);
            } else {
               setAllocations(newAllocations);
            }

        } catch (e) {
            console.error('Failed to parse previous month data');
        }
    }
  };

  const handleAddAllocation = () => {
    const newAlloc: Allocation = {
      id: Date.now().toString(),
      name: '',
      amount: 0,
      percentage: 0,
      isLocked: false
    };
    hasUserMutatedAllocations.current = true;
    setAllocations([...allocations, newAlloc]);
  };

  const handleUpdate = (id: string, field: 'name' | 'amount' | 'percentage' | 'isLocked', value: any) => {
    hasUserMutatedAllocations.current = true;
    setAllocations(prev => prev.map(alloc => {
      if (alloc.id !== id) return alloc;

      const updated = { ...alloc, [field]: value };

      if (field === 'isLocked') {
         if (value === true) {
             updated.lockedExchangeRate = exchangeRate;
         } else {
             updated.lockedExchangeRate = undefined;
         }
         return updated;
      }

      if (field === 'amount') {
        updated.percentage = totalIncome > 0 ? (updated.amount / totalIncome) * 100 : 0;
      }

      if (field === 'percentage') {
        updated.amount = (updated.percentage / 100) * totalIncome;
      }

      return updated;
    }));
  };

  const handleDelete = (id: string) => {
    hasUserMutatedAllocations.current = true;
    setAllocations(prev => prev.filter(alloc => alloc.id !== id));
  };

  const handleFillRemaining = (id: string) => {
    const currentRemaining = totalIncome - allocations.reduce((sum, a) => sum + (a.amount || 0), 0);
    if (currentRemaining <= 0) return;
    
    hasUserMutatedAllocations.current = true;
    setAllocations(prev => prev.map(alloc => {
      if (alloc.id === id) {
        const newAmount = (alloc.amount || 0) + currentRemaining;
        const newPercentage = totalIncome > 0 ? (newAmount / totalIncome) * 100 : 0;
        return { ...alloc, amount: newAmount, percentage: newPercentage };
      }
      return alloc;
    }));
  };

  const totalAllocatedAmount = allocations.reduce((sum, a) => sum + (a.amount || 0), 0);
  const totalAllocatedPercentage = allocations.reduce((sum, a) => sum + (a.percentage || 0), 0);
  const remainingAmount = totalIncome - totalAllocatedAmount;

  const formatCurrency = (amt: number) => new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD' }).format(amt);

  const monthNames = [
    "January", "February", "March", "April", "May", "June",
    "July", "August", "September", "October", "November", "December"
  ];
  const currentMonthName = monthNames[selectedDate.getMonth()];
  const currentYear = selectedDate.getFullYear();

  const handlePrevMonth = () => {
    setSelectedDate(prev => new Date(prev.getFullYear(), prev.getMonth() - 1, 1));
  };

  const handleNextMonth = () => {
    setSelectedDate(prev => new Date(prev.getFullYear(), prev.getMonth() + 1, 1));
  };

  const handleMonthChange = (e: React.ChangeEvent<HTMLSelectElement>) => {
    const newMonth = parseInt(e.target.value, 10);
    setSelectedDate(prev => new Date(prev.getFullYear(), newMonth, 1));
  };

  const handleYearChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const newYear = parseInt(e.target.value, 10);
    if (!isNaN(newYear) && newYear > 2000 && newYear < 2100) {
      setSelectedDate(prev => new Date(newYear, prev.getMonth(), 1));
    }
  };

  // Generate Year options
  const years = Array.from({length: 10}, (_, i) => new Date().getFullYear() - 5 + i);

  return (
    <>
      <div className="bg-white/85 shadow-md shadow-slate-200/50 border border-slate-200/90 rounded-2xl p-6 backdrop-blur-md w-full mt-6">
        <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between mb-6 gap-3">
          <div>
            <h2 className="text-xl font-bold text-slate-900 tracking-tight">
              {currentMonthName} {currentYear}
            </h2>
            <p className="text-xs text-slate-500">Allocate your monthly income across categories</p>
          </div>
          <div className="flex items-center gap-2">
            <button
              onClick={handlePrevMonth}
              className="p-2 text-slate-500 hover:text-slate-800 hover:bg-slate-100 rounded-xl transition-colors focus:outline-none focus:ring-0 outline-none cursor-pointer"
              title="Previous Month"
            >
              <ChevronLeft className="w-5 h-5" />
            </button>
            <div className="flex items-center gap-1.5">
               <select
                  value={selectedDate.getMonth()}
                  onChange={handleMonthChange}
                  className="bg-white border border-slate-300 outline-none focus:ring-2 focus:ring-emerald-500 text-slate-800 text-xs font-semibold rounded-xl block pl-3 pr-8 py-1.5 cursor-pointer shadow-xs"
                >
                  {monthNames.map((month, index) => (
                    <option key={month} value={index}>{month}</option>
                  ))}
                </select>
                <select
                  value={selectedDate.getFullYear()}
                  onChange={(e) => handleYearChange((e as any))}
                  className="bg-white border border-slate-300 outline-none focus:ring-2 focus:ring-emerald-500 text-slate-800 text-xs font-semibold rounded-xl block pl-3 pr-8 py-1.5 cursor-pointer shadow-xs"
                >
                  {years.map((y) => (
                    <option key={y} value={y}>{y}</option>
                  ))}
                </select>
            </div>
            <button
              onClick={handleNextMonth}
              className="p-2 text-slate-500 hover:text-slate-800 hover:bg-slate-100 rounded-xl transition-colors focus:outline-none focus:ring-0 outline-none cursor-pointer"
              title="Next Month"
            >
              <ChevronRight className="w-5 h-5" />
            </button>
          </div>
        </div>

        <div className="bg-slate-50/80 rounded-xl p-4 mb-6 flex justify-between items-center border border-slate-200/80">
          <div>
            <p className="text-xs uppercase font-semibold tracking-wider text-slate-500 mb-0.5">Total Income to Allocate</p>
            <p className="text-2xl font-bold font-mono text-slate-900">{formatCurrency(totalIncome)}</p>
          </div>
          <div className="text-right">
            <p className="text-xs uppercase font-semibold tracking-wider text-slate-500 mb-0.5">Remaining Unallocated</p>
            <p className={`text-xl font-bold font-mono ${remainingAmount < 0 ? 'text-rose-600' : 'text-emerald-600'}`}>
              {formatCurrency(remainingAmount)}
            </p>
          </div>
        </div>

        <div className="space-y-3">
          <div className="w-full overflow-x-auto pb-2">
            <div className="min-w-[680px]">
              {/* Header row */}
              <div className="investments-grid-header mb-2 px-3.5 text-xs font-semibold uppercase tracking-wider text-slate-500">
                <div></div>
                <div>Item Name</div>
                <div>Amount ($)</div>
                <div>Amount (PLN)</div>
                <div>Percentage (%)</div>
                <div className="text-center"></div>
              </div>

              <Reorder.Group
                axis="y"
                values={allocations}
                onReorder={(nextOrder) => {
                  hasUserMutatedAllocations.current = true;
                  setAllocations(nextOrder);
                }}
                className="space-y-3"
              >
              {allocations.map(alloc => (
                <Reorder.Item 
                  key={alloc.id} 
                  value={alloc} 
                  className="investments-grid-row bg-slate-50/70 hover:bg-slate-50 p-3.5 rounded-xl border border-slate-200/80 hover:border-slate-300 transition-all shadow-xs"
                >
                  {/* Drag Handle */}
                  <div className="flex justify-center items-center cursor-grab active:cursor-grabbing text-slate-400 hover:text-slate-600">
                    <GripVertical className="w-4 h-4" />
                  </div>

                  {/* Name */}
                  <div className="min-w-0">
                    <input 
                      type="text" 
                      value={alloc.name || ''}
                      onChange={(e) => handleUpdate(alloc.id, 'name', e.target.value)}
                      className="w-full min-w-[150px] bg-white border border-slate-300 rounded-xl py-2 px-3 text-slate-800 placeholder-slate-400 text-xs font-medium focus:outline-none focus:ring-2 focus:ring-emerald-500 shadow-xs"
                      placeholder="e.g. Emergency Fund"
                    />
                  </div>

                  {/* Amount */}
                  <div className="min-w-0">
                    <div className="relative">
                      <span className="absolute inset-y-0 left-0 pl-3 flex items-center text-slate-400 text-xs">$</span>
                      <input 
                        type="number" 
                        value={!alloc.amount ? '' : Number(alloc.amount.toFixed(2))}
                        onChange={(e) => handleUpdate(alloc.id, 'amount', Number(e.target.value))}
                        className={`w-full bg-white border ${alloc.isLocked ? 'border-emerald-500/60 bg-emerald-50/20' : 'border-slate-300'} rounded-xl py-2 pl-7 pr-3 text-slate-800 font-mono text-xs focus:outline-none focus:ring-2 focus:ring-emerald-500 shadow-xs`}
                        placeholder="0.00"
                      />
                    </div>
                  </div>

                  {/* Amount PLN */}
                  <div className="min-w-0">
                    <div className="relative">
                      <input 
                        type="number" 
                        value={!alloc.amount ? '' : Number((alloc.amount * (alloc.isLocked && alloc.lockedExchangeRate ? alloc.lockedExchangeRate : exchangeRate || 1)).toFixed(2))}
                        onChange={(e) => handleUpdate(alloc.id, 'amount', Number(e.target.value) / (alloc.isLocked && alloc.lockedExchangeRate ? alloc.lockedExchangeRate : exchangeRate || 1))}
                        className={`w-full bg-white border ${alloc.isLocked ? 'border-emerald-500/60 bg-emerald-50/20' : 'border-slate-300'} rounded-xl py-2 pl-3 pr-8 text-slate-800 font-mono text-xs focus:outline-none focus:ring-2 focus:ring-emerald-500 shadow-xs`}
                        placeholder="0.00"
                      />
                      <span className="absolute inset-y-0 right-0 pr-3 flex items-center text-slate-400 text-xs">zł</span>
                    </div>
                  </div>

                  {/* Percentage */}
                  <div className="min-w-0">
                    <div className="relative">
                      <input 
                        type="number" 
                        value={!alloc.percentage ? '' : Number(alloc.percentage.toFixed(2))}
                        onChange={(e) => handleUpdate(alloc.id, 'percentage', Number(e.target.value))}
                        className="w-full bg-white border border-slate-300 rounded-xl py-2 px-3 pr-8 text-slate-800 font-mono text-xs focus:outline-none focus:ring-2 focus:ring-emerald-500 shadow-xs disabled:bg-slate-100 disabled:text-slate-400"
                        placeholder="0"
                        disabled={alloc.isLocked}
                      />
                      <span className="absolute inset-y-0 right-0 pr-3 flex items-center text-slate-400 text-xs">%</span>
                    </div>
                  </div>

                  {/* Actions: Lock, Percent, Delete */}
                  <div className="flex items-center justify-end gap-1.5">
                    <button
                      onClick={() => handleUpdate(alloc.id, 'isLocked', !alloc.isLocked)}
                      className={`p-2 rounded-xl flex items-center gap-1.5 transition-colors cursor-pointer ${alloc.isLocked ? 'bg-emerald-50 text-emerald-600 border border-emerald-200 hover:bg-emerald-100' : 'text-slate-400 hover:bg-slate-200/60 hover:text-slate-700'}`}
                      title={alloc.isLocked ? "Unlock amount" : "Lock amount to prevent shifting with income"}
                    >
                      {alloc.isLocked ? <Lock className="w-4 h-4" /> : <Unlock className="w-4 h-4" />}
                    </button>

                    <button
                      onClick={() => handleFillRemaining(alloc.id)}
                      className="p-2 text-slate-400 hover:text-emerald-600 hover:bg-slate-200/60 rounded-xl transition-colors cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed disabled:hover:bg-transparent disabled:hover:text-slate-400"
                      title="Add remaining unallocated amount"
                      disabled={remainingAmount <= 0 || alloc.isLocked}
                    >
                      <Percent className="w-4 h-4" />
                    </button>

                    <button
                      onClick={() => handleDelete(alloc.id)}
                      className="p-2 text-slate-400 hover:text-rose-600 hover:bg-slate-200/60 rounded-xl transition-colors cursor-pointer"
                      title="Delete category"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </Reorder.Item>
              ))}
              </Reorder.Group>
            </div>
          </div>
          
          {allocations.length === 0 && (
            <div className="text-center py-8 text-slate-400 text-xs border border-dashed border-slate-300 rounded-xl">
              No allocations added yet. Click 'Add Item' to get started.
            </div>
          )}
        </div>

        <div className="mt-6 flex flex-col sm:flex-row justify-between items-center border-t border-slate-200/80 pt-6 gap-4">
          <div className="flex items-center gap-3 w-full sm:w-auto">
              <button
                onClick={handleAddAllocation}
                className="flex items-center gap-2 px-4 py-2.5 bg-emerald-600 text-white text-xs font-semibold rounded-xl hover:bg-emerald-700 shadow-md shadow-emerald-500/20 transition-all flex-1 sm:flex-none justify-center cursor-pointer"
              >
                <Plus className="w-4 h-4" /> Add Item
              </button>
              <button
                onClick={handleCopyFromPreviousMonth}
                className="flex items-center gap-2 px-4 py-2.5 bg-white border border-slate-300 text-slate-700 text-xs font-semibold rounded-xl hover:bg-slate-50 hover:border-slate-400 transition-all flex-1 sm:flex-none justify-center shadow-xs cursor-pointer"
              >
                Copy Previous Month
              </button>
          </div>

          <div className="text-right text-xs w-full sm:w-auto mt-2 sm:mt-0">
            <p className="text-slate-500 font-medium">
              Total Allocated: <span className={`font-bold font-mono text-sm ${totalAllocatedPercentage > 100 ? 'text-rose-600' : 'text-slate-800'}`}>{(totalAllocatedPercentage || 0).toFixed(1)}%</span>
            </p>
          </div>
        </div>
      </div>
      
    <div className="mt-6">
      <InvestmentsStats />
    </div>
  </>
);
};

export default InvestmentsTracker;
