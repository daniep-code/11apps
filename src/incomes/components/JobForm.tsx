
import React, { useState, useEffect, useRef } from 'react';
import { ClipboardPaste } from 'lucide-react';
import { Job, Category } from '../types';
import { CATEGORIES } from '../constants';

interface JobFormProps {
  onSubmit: (job: Omit<Job, 'id' | 'date' | 'amount'> & { amount?: number }, dateString?: string) => boolean;
  jobToEdit: Job | null;
  onCancelEdit: () => void;
  onPasteHistory?: () => void;
}

const JobForm: React.FC<JobFormProps> = ({ onSubmit, jobToEdit, onCancelEdit, onPasteHistory }) => {
  const [productionId, setProductionId] = useState('');
  const [amount, setAmount] = useState<number | ''>('');
  const [description, setDescription] = useState('');
  const [category, setCategory] = useState<Category>(CATEGORIES[0]);
  const [date, setDate] = useState('');
  const [duplicateError, setDuplicateError] = useState(false);
  const submitButtonRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (jobToEdit) {
      setProductionId(jobToEdit.productionId);
      setAmount(jobToEdit.amount);
      setCategory(jobToEdit.category);
      setDescription(jobToEdit.description || '');
      const d = jobToEdit.date;
      const year = d.getFullYear();
      const month = String(d.getMonth() + 1).padStart(2, '0');
      const day = String(d.getDate()).padStart(2, '0');
      setDate(`${year}-${month}-${day}`);
    } else {
      resetForm();
    }
  }, [jobToEdit]);

  const resetForm = () => {
    setProductionId('');
    setAmount('');
    setDescription('');
    setCategory(CATEGORIES[0]);
    setDate('');
    setDuplicateError(false);
  };

  const handleCategoryChange = (e: React.ChangeEvent<HTMLSelectElement>) => {
      const newCat = e.target.value as Category;
      setCategory(newCat);
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    // Allow negative amounts only for the "Other" category
    const isAmountValid = category === Category.OTHER ? amount !== '' : (amount !== '' && amount >= 0);
    const isValid = productionId && isAmountValid;
    
    if (isValid) {
      const success = onSubmit({ 
        productionId, 
        amount: Number(amount) || 0, 
        category,
        productionType: jobToEdit?.productionType || 'Regular',
        description,
     }, jobToEdit ? date : undefined);
      
      if (success) {
        if (!jobToEdit) {
          resetForm();
        }
      } else {
        if (!jobToEdit) {
            setDuplicateError(true);
        }
      }
    }
    
    if (submitButtonRef.current) {
        submitButtonRef.current.blur();
    }
  };

  const handleProductionIdChange = (e: React.ChangeEvent<HTMLInputElement>) => {
      setProductionId(e.target.value);
      if (duplicateError) {
          setDuplicateError(false);
      }
  };

  const formContainerClasses = `p-6 rounded-2xl transition-all duration-300 ease-in-out backdrop-blur-md ${
    jobToEdit
      ? 'bg-white/95 border-2 border-indigo-500 animate-pulse-edit shadow-xl shadow-indigo-500/10'
      : 'bg-white/85 shadow-md shadow-slate-200/50 border border-slate-200/90'
  }`;
  
  const inputBaseClasses = "mt-1.5 block w-full px-3.5 py-2.5 bg-white border border-slate-300/90 rounded-xl text-slate-800 placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-indigo-500 focus:border-indigo-500 sm:text-sm transition-all shadow-xs";
  const selectBaseClasses = "mt-1.5 block w-full pl-3.5 pr-9 py-2.5 bg-white border border-slate-300/90 rounded-xl text-slate-800 focus:outline-none focus:ring-2 focus:ring-indigo-500 focus:border-indigo-500 sm:text-sm transition-all shadow-xs cursor-pointer";
  
  if (!jobToEdit) {
    return (
        <div className={formContainerClasses}>
            <div className="mb-4">
              <h2 className="text-xl font-bold text-slate-900 tracking-tight">Add a New Production</h2>
            </div>
            <form onSubmit={handleSubmit}>
                <div className="flex flex-col md:flex-row flex-wrap items-start md:items-end gap-4">
                    <div className="w-full md:w-auto">
                       <label htmlFor="category" className="block text-xs font-semibold uppercase tracking-wider text-slate-600">Category</label>
                        <select
                            id="category"
                            value={category}
                            onChange={handleCategoryChange}
                            className={selectBaseClasses}
                        >
                            {CATEGORIES.map((cat) => (
                                <option key={cat} value={cat}>{cat}</option>
                            ))}
                        </select>
                    </div>

                    <div className="w-full md:w-auto flex-grow">
                        <label htmlFor="productionId" className="block text-xs font-semibold uppercase tracking-wider text-slate-600">Production ID</label>
                        <input
                            type="text"
                            id="productionId"
                            value={productionId}
                            onChange={handleProductionIdChange}
                            className={`${inputBaseClasses} ${duplicateError ? 'border-rose-500 ring-rose-500' : ''}`}
                            required
                        />
                    </div>

                    <div className="w-full md:w-32">
                        <label htmlFor="amount" className="block text-xs font-semibold uppercase tracking-wider text-slate-600">$ Amount</label>
                        <input
                            type="number"
                            id="amount"
                            value={amount}
                            onChange={(e) => setAmount(e.target.value === '' ? '' : Number(e.target.value))}
                            className={inputBaseClasses}
                            required
                            min={category === Category.OTHER ? undefined : "0"}
                            step="0.01"
                        />
                    </div>
                    
                    <div className="w-full md:w-auto flex-grow">
                        <label htmlFor="description" className="block text-xs font-semibold uppercase tracking-wider text-slate-600">Description</label>
                        <input
                            type="text"
                            id="description"
                            value={description}
                            onChange={(e) => setDescription(e.target.value)}
                            className={inputBaseClasses}
                            placeholder="Optional"
                        />
                    </div>
                    
                    <div className="w-full md:w-auto flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5">
                        <button
                            ref={submitButtonRef}
                            type="submit"
                            className="w-full sm:w-auto justify-center py-2.5 px-5 rounded-xl shadow-md shadow-indigo-500/20 text-xs font-semibold text-white bg-indigo-600 hover:bg-indigo-700 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-offset-white focus:ring-indigo-500 transition-all cursor-pointer whitespace-nowrap"
                        >
                            Add Production
                        </button>
                        {onPasteHistory && (
                            <button
                                type="button"
                                onClick={(e) => {
                                    onPasteHistory();
                                    e.currentTarget.blur();
                                }}
                                className="w-full sm:w-auto inline-flex items-center justify-center gap-1.5 py-2.5 px-4 border border-slate-300 rounded-xl shadow-xs text-xs font-semibold text-slate-700 bg-white hover:bg-slate-50 hover:border-slate-400 focus:outline-none focus:ring-2 focus:ring-indigo-500 transition-all cursor-pointer whitespace-nowrap"
                            >
                                <ClipboardPaste className="w-3.5 h-3.5 text-indigo-600" />
                                Paste history
                            </button>
                        )}
                    </div>
                </div>
                
                {duplicateError && (
                    <p className="mt-2 text-xs font-medium text-rose-600">Oops! This ID is already in use. Please check and try again.</p>
                )}
            </form>
        </div>
    );
  }

  return (
    <div className={formContainerClasses}>
      <div className="mb-4">
        <h2 className="text-xl font-bold text-slate-900 tracking-tight">Edit Production</h2>
      </div>
      <form onSubmit={handleSubmit}>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label htmlFor="category" className="block text-xs font-semibold uppercase tracking-wider text-slate-600">Category</label>
              <select
                  id="category"
                  value={category}
                  onChange={handleCategoryChange}
                  className={selectBaseClasses}
              >
                  {CATEGORIES.map((cat) => (
                  <option key={cat} value={cat}>{cat}</option>
                  ))}
              </select>
            </div>
            
            <div>
              <label htmlFor="productionId" className="block text-xs font-semibold uppercase tracking-wider text-slate-600">Production ID</label>
              <input
                  type="text"
                  id="productionId"
                  value={productionId}
                  onChange={handleProductionIdChange}
                  className={`${inputBaseClasses} ${duplicateError ? 'border-rose-500 ring-rose-500' : ''}`}
                  required
              />
            </div>

            <div>
              <label htmlFor="amount" className="block text-xs font-semibold uppercase tracking-wider text-slate-600">$ Amount</label>
              <input
                  type="number"
                  id="amount"
                  value={amount}
                  onChange={(e) => setAmount(e.target.value === '' ? '' : Number(e.target.value))}
                  className={inputBaseClasses}
                  required
                  min={category === Category.OTHER ? undefined : "0"}
                  step="0.01"
              />
            </div>
            {jobToEdit && (
                <div>
                    <label htmlFor="date" className="block text-xs font-semibold uppercase tracking-wider text-slate-600">Date</label>
                    <input
                        type="date"
                        id="date"
                        value={date}
                        onChange={(e) => setDate(e.target.value)}
                        className={inputBaseClasses}
                        required
                    />
                </div>
            )}
        </div>

        <div className="mt-4">
          <label htmlFor="description" className="block text-xs font-semibold uppercase tracking-wider text-slate-600">Description</label>
          <input
              type="text"
              id="description"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              className={inputBaseClasses}
              placeholder="Optional details about the production"
          />
        </div>

        <div className="mt-6 flex flex-col sm:flex-row sm:items-center sm:gap-3">
            <button
            ref={submitButtonRef}
            type="submit"
            className="w-full sm:w-auto flex-grow justify-center py-2.5 px-5 rounded-xl shadow-md shadow-indigo-500/20 text-xs font-semibold text-white bg-indigo-600 hover:bg-indigo-700 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-offset-white focus:ring-indigo-500 transition-all cursor-pointer"
            >
            Update Production
            </button>
            <button
            type="button"
            onClick={onCancelEdit}
            className="w-full sm:w-auto mt-2 sm:mt-0 justify-center py-2.5 px-5 border border-slate-300 rounded-xl shadow-xs text-xs font-semibold text-slate-700 bg-white hover:bg-slate-50 hover:border-slate-400 focus:outline-none focus:ring-2 focus:ring-indigo-500 transition-all cursor-pointer"
            >
            Cancel
            </button>
        </div>

        {duplicateError && (
            <p className="mt-4 text-xs font-medium text-rose-600">Oops! This ID is already in use. Please check and try again.</p>
        )}
      </form>
    </div>
  );
};

export default JobForm;
