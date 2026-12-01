import React, { useRef, useState, useMemo, useEffect } from 'react';
import { Project, GlossaryTerm } from '../types';
import { v4 as uuidv4 } from 'uuid';
import { Trash2, Plus, Upload, Search, AlertTriangle, X, AlertCircle } from 'lucide-react';
import * as XLSX from 'xlsx';

interface ProjectSettingsProps {
  project: Project;
  onUpdate: (project: Project) => void;
  onDelete: (id: string) => void;
}

export function sortGlossaryAlphabetically(terms: GlossaryTerm[]): GlossaryTerm[] {
  return [...terms].sort((a, b) => {
    const valA = (a.english || '').trim();
    const valB = (b.english || '').trim();
    if (!valA && !valB) return 0;
    if (!valA) return 1;
    if (!valB) return -1;
    return valA.localeCompare(valB, undefined, { sensitivity: 'base', numeric: true });
  });
}

export function ProjectSettings({ project, onUpdate, onDelete }: ProjectSettingsProps) {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [searchTerm, setSearchTerm] = useState('');
  const [showDeleteConfirm, setShowDeleteConfirm] = useState(false);

  // Modal state for adding a new term
  const [isAddModalOpen, setIsAddModalOpen] = useState(false);
  const [modalSource, setModalSource] = useState('');
  const [modalTarget, setModalTarget] = useState('');
  const [modalError, setModalError] = useState<string | null>(null);
  const [highlightedTermId, setHighlightedTermId] = useState<string | null>(null);

  // Filter to show only duplicates
  const [filterDuplicatesOnly, setFilterDuplicatesOnly] = useState(false);

  const handleChange = (field: keyof Project, value: any) => {
    onUpdate({ ...project, [field]: value });
  };

  // Keyboard escape listener for modal
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && isAddModalOpen) {
        setIsAddModalOpen(false);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isAddModalOpen]);

  // Compute duplicate occurrences for the left column (case-insensitive, trimmed)
  const duplicateCounts = useMemo(() => {
    const map = new Map<string, number>();
    for (const term of project.glossary) {
      const key = (term.english || '').trim().toLowerCase();
      if (key) {
        map.set(key, (map.get(key) || 0) + 1);
      }
    }
    return map;
  }, [project.glossary]);

  const duplicateKeys = useMemo(() => {
    const keys: string[] = [];
    duplicateCounts.forEach((count, key) => {
      if (count > 1) {
        keys.push(key);
      }
    });
    return keys;
  }, [duplicateCounts]);

  // Check if current text in modal matches an existing term
  const isModalSourceDuplicate = useMemo(() => {
    const key = modalSource.trim().toLowerCase();
    if (!key) return false;
    return project.glossary.some(t => (t.english || '').trim().toLowerCase() === key);
  }, [modalSource, project.glossary]);

  // Sort glossary alphabetically by left column (english)
  const sortedGlossary = useMemo(() => {
    return sortGlossaryAlphabetically(project.glossary);
  }, [project.glossary]);

  // Filtered glossary for search and duplicates filter
  const filteredGlossary = useMemo(() => {
    let list = sortedGlossary;

    if (filterDuplicatesOnly) {
      list = list.filter(t => {
        const key = (t.english || '').trim().toLowerCase();
        return key ? (duplicateCounts.get(key) || 0) > 1 : false;
      });
    }

    if (searchTerm.trim()) {
      const q = searchTerm.toLowerCase();
      list = list.filter(t =>
        (t.english || '').toLowerCase().includes(q) ||
        (t.spanish || '').toLowerCase().includes(q)
      );
    }

    return list;
  }, [sortedGlossary, filterDuplicatesOnly, searchTerm, duplicateCounts]);

  // Open modal for adding term
  const handleOpenAddModal = () => {
    setModalSource('');
    setModalTarget('');
    setModalError(null);
    setIsAddModalOpen(true);
  };

  // Submit term from modal: adds and sorts alphabetically
  const handleSaveModalTerm = (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    const trimmedSource = modalSource.trim();
    if (!trimmedSource) {
      setModalError('Please enter a source term.');
      return;
    }

    const newId = uuidv4();
    const newTerm: GlossaryTerm = {
      id: newId,
      english: trimmedSource,
      spanish: modalTarget.trim()
    };

    // Sort into alphabetical position
    const updatedGlossary = sortGlossaryAlphabetically([...project.glossary, newTerm]);
    handleChange('glossary', updatedGlossary);

    // Close modal & highlight new row
    setIsAddModalOpen(false);
    setModalSource('');
    setModalTarget('');
    setModalError(null);

    setHighlightedTermId(newId);
    setTimeout(() => {
      setHighlightedTermId(prev => (prev === newId ? null : prev));
    }, 3000);
  };

  const updateGlossaryTerm = (id: string, field: keyof GlossaryTerm, value: string) => {
    const updated = project.glossary.map(t => t.id === id ? { ...t, [field]: value } : t);
    handleChange('glossary', updated);
  };

  // When user finishes typing in the left column, re-sort alphabetically on blur
  const handleBlurSort = () => {
    const sorted = sortGlossaryAlphabetically(project.glossary);
    const orderChanged = sorted.some((t, i) => t.id !== project.glossary[i]?.id);
    if (orderChanged) {
      handleChange('glossary', sorted);
    }
  };

  const removeGlossaryTerm = (id: string) => {
    handleChange('glossary', project.glossary.filter(t => t.id !== id));
  };

  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onload = (event) => {
      try {
        const data = new Uint8Array(event.target?.result as ArrayBuffer);
        const workbook = XLSX.read(data, { type: 'array' });
        const firstSheetName = workbook.SheetNames[0];
        const worksheet = workbook.Sheets[firstSheetName];
        const json = XLSX.utils.sheet_to_json(worksheet, { header: 1 }) as any[][];
        
        let newTerms = json
          .filter(row => row.length >= 2 && row[0] && row[1])
          .map(row => ({
            id: uuidv4(),
            english: String(row[0]).trim(),
            spanish: String(row[1]).trim()
          }));

        if (newTerms.length > 0) {
          // Check if first row is header
          const firstRow = newTerms[0];
          const isHeader = 
            firstRow.english.toLowerCase().includes('original') || 
            firstRow.english.toLowerCase() === 'english' || 
            firstRow.english.toLowerCase() === 'inglés' ||
            firstRow.english.toLowerCase() === 'palabra';
            
          if (isHeader) {
            newTerms.shift();
          }
          // Combine and sort alphabetically
          const sorted = sortGlossaryAlphabetically([...project.glossary, ...newTerms]);
          handleChange('glossary', sorted);
        }
      } catch (error) {
        console.error("Error parsing excel:", error);
        alert("There was an error reading the Excel file.");
      }
    };
    reader.readAsArrayBuffer(file);
    if (fileInputRef.current) fileInputRef.current.value = '';
  };

  return (
    <div className="max-w-3xl space-y-8 overflow-y-auto h-full pb-12 px-1 -mx-1">
      <div>
        <h2 className="text-2xl font-bold text-slate-900 mb-6">Project Settings</h2>
        
        <div className="space-y-4">
          <div>
            <label className="block text-sm font-medium text-slate-700 mb-1">
              Project Name <span className="text-red-500">*</span>
            </label>
            <input
              type="text"
              value={project.name}
              onChange={(e) => handleChange('name', e.target.value)}
              placeholder="Enter project name..."
              className="w-full px-3 py-2 bg-white border border-slate-300 rounded-md focus:outline-none focus:border-indigo-500 focus:ring-1 focus:ring-indigo-500"
            />
          </div>

          <div>
            <label className="block text-sm font-medium text-slate-700 mb-1">
              Target Language <span className="text-red-500">*</span>
            </label>
            <select
              value={project.dialect}
              onChange={(e) => handleChange('dialect', e.target.value)}
              className="w-full px-3 py-2 bg-white border border-slate-300 rounded-md focus:outline-none focus:border-indigo-500 focus:ring-1 focus:ring-indigo-500"
            >
              <option value="" disabled>Select a language...</option>
              <option value="ar">Arabic</option>
              <option value="zh">Chinese</option>
              <option value="fr">French</option>
              <option value="de">German</option>
              <option value="hi">Hindi</option>
              <option value="it">Italian</option>
              <option value="ja">Japanese</option>
              <option value="ko">Korean</option>
              <option value="pl">Polish</option>
              <option value="pt">Portuguese</option>
              <option value="ru">Russian</option>
              <option value="es-ES">Spain Spanish (es-ES)</option>
              <option value="es-419">Latin American Spanish (es-419)</option>
              <option value="tr">Turkish</option>
              <option value="uk">Ukrainian</option>
            </select>
          </div>

          <div>
            <label className="block text-sm font-medium text-slate-700 mb-1">Description / Context</label>
            <textarea
              value={project.description}
              onChange={(e) => handleChange('description', e.target.value)}
              rows={4}
              placeholder="e.g., Comedy series about a group of friends in New York. Casual and sarcastic tone."
              className="w-full px-3 py-2 bg-white border border-slate-300 rounded-md focus:outline-none focus:border-indigo-500 focus:ring-1 focus:ring-indigo-500"
            />
          </div>
        </div>
      </div>

      <div className="pt-2">
        {showDeleteConfirm ? (
          <div className="bg-red-50 border border-red-200 rounded-lg p-4">
            <div className="flex items-start gap-3 mb-4">
              <AlertTriangle className="w-5 h-5 text-red-600 shrink-0 mt-0.5" />
              <div>
                <h4 className="text-sm font-bold text-red-800">Delete this project?</h4>
                <p className="text-sm text-red-700 mt-1">
                  This action cannot be undone. All translations, glossary terms, and project settings will be permanently lost.
                </p>
              </div>
            </div>
            <div className="flex items-center gap-3 ml-8">
              <button
                onClick={() => onDelete(project.id)}
                className="px-4 py-2 bg-red-600 text-white text-sm font-medium rounded-md hover:bg-red-700 transition-colors shadow-sm"
              >
                Yes, delete project
              </button>
              <button
                onClick={() => setShowDeleteConfirm(false)}
                className="px-4 py-2 bg-white border border-slate-300 text-slate-700 text-sm font-medium rounded-md hover:bg-slate-50 transition-colors shadow-sm"
              >
                Cancel
              </button>
            </div>
          </div>
        ) : (
          <button
            onClick={() => setShowDeleteConfirm(true)}
            className="flex items-center gap-2 px-4 py-2 border border-red-200 text-red-600 text-sm font-medium rounded-md hover:bg-red-50 transition-colors bg-white shadow-sm"
          >
            <Trash2 className="w-4 h-4" /> Delete Project
          </button>
        )}
      </div>

      {/* Glossary Section */}
      <div className="pt-6 border-t border-slate-200">
        <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
          <div className="flex items-center gap-3">
            <h3 className="text-lg font-semibold text-slate-900">Glossary</h3>
            
            {/* When duplicates exist: clean button with triangle icon to filter duplicates */}
            {duplicateKeys.length > 0 && (
              <button
                type="button"
                onClick={() => setFilterDuplicatesOnly(prev => !prev)}
                className={`inline-flex items-center gap-1.5 text-xs font-semibold px-2.5 py-1 rounded-md border transition-all cursor-pointer shadow-2xs ${
                  filterDuplicatesOnly
                    ? 'bg-amber-500 text-white border-amber-600 shadow-xs'
                    : 'bg-amber-100 hover:bg-amber-200 text-amber-900 border-amber-300'
                }`}
                title={filterDuplicatesOnly ? 'Click to show all terms' : 'Click to filter duplicates'}
              >
                <AlertTriangle className={`w-3.5 h-3.5 ${filterDuplicatesOnly ? 'text-white' : 'text-amber-600'}`} />
                <span>
                  {duplicateKeys.length} {duplicateKeys.length === 1 ? 'duplicate' : 'duplicates'}
                </span>
              </button>
            )}
          </div>

          <div className="flex items-center gap-3">
            <div className="relative">
              <Search className="w-4 h-4 absolute left-2.5 top-1/2 -translate-y-1/2 text-slate-400" />
              <input
                type="text"
                placeholder="Search term..."
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                className="pl-8 pr-3 py-1.5 bg-white text-sm border border-slate-300 rounded-md focus:outline-none focus:border-indigo-500 focus:ring-1 focus:ring-indigo-500 w-44"
              />
              {searchTerm && (
                <button
                  onClick={() => setSearchTerm('')}
                  className="absolute right-2 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
            </div>

            <input
              type="file"
              accept=".xlsx, .xls, .csv"
              className="hidden"
              ref={fileInputRef}
              onChange={handleFileUpload}
            />
            <button
              onClick={() => fileInputRef.current?.click()}
              className="flex items-center gap-1.5 px-3 py-1.5 bg-white border border-slate-300 rounded-md text-sm text-slate-700 hover:bg-slate-50 font-medium transition-colors shadow-2xs"
            >
              <Upload className="w-4 h-4 text-slate-500" /> Import Excel/CSV
            </button>
            <button
              onClick={handleOpenAddModal}
              className="flex items-center gap-1.5 px-3 py-1.5 bg-indigo-600 hover:bg-indigo-700 text-white rounded-md text-sm font-medium transition-colors shadow-2xs cursor-pointer"
            >
              <Plus className="w-4 h-4" /> Add Term
            </button>
          </div>
        </div>

        {/* Glossary Terms List */}
        <div className="space-y-2.5">
          {filteredGlossary.map((term) => {
            const key = (term.english || '').trim().toLowerCase();
            const count = key ? (duplicateCounts.get(key) || 0) : 0;
            const isDuplicate = count > 1;
            const isRecentlyAdded = highlightedTermId === term.id;

            return (
              <div
                key={term.id}
                className={`flex items-center gap-3 p-1.5 rounded-lg transition-all ${
                  isRecentlyAdded
                    ? 'ring-2 ring-emerald-500 bg-emerald-50/70 border border-emerald-300 shadow-xs'
                    : isDuplicate
                    ? 'bg-amber-50/80 border border-amber-300 shadow-2xs'
                    : 'bg-white border border-slate-200 hover:border-slate-300'
                }`}
              >
                {/* Left Column (Source / English) - painted yellow if duplicate */}
                <div className="flex-1">
                  <input
                    type="text"
                    placeholder="Source (e.g., 'cool')"
                    value={term.english}
                    onChange={(e) => updateGlossaryTerm(term.id, 'english', e.target.value)}
                    onBlur={handleBlurSort}
                    className={`w-full px-3 py-2 text-sm rounded-md focus:outline-none transition-colors ${
                      isDuplicate
                        ? 'bg-amber-50/50 border border-amber-400 text-amber-950 font-medium focus:border-amber-500 focus:ring-1 focus:ring-amber-400'
                        : 'bg-white border border-slate-300 focus:border-indigo-500 focus:ring-1 focus:ring-indigo-500'
                    }`}
                  />
                </div>

                <span className="text-slate-400 font-bold shrink-0">→</span>

                {/* Right Column (Target / Translation) */}
                <div className="flex-1">
                  <input
                    type="text"
                    placeholder="Target (e.g., 'awesome / great (depends on context)')"
                    value={term.spanish}
                    onChange={(e) => updateGlossaryTerm(term.id, 'spanish', e.target.value)}
                    className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-md focus:outline-none focus:border-indigo-500 focus:ring-1 focus:ring-indigo-500"
                  />
                </div>

                {/* Remove Term Button */}
                <button
                  type="button"
                  onClick={() => removeGlossaryTerm(term.id)}
                  title="Delete term"
                  className="p-2 text-slate-400 hover:text-red-500 hover:bg-red-50 rounded-md transition-colors shrink-0 cursor-pointer"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
            );
          })}

          {project.glossary.length === 0 && (
            <div className="text-center py-8 bg-slate-50 rounded-lg border border-dashed border-slate-300">
              <p className="text-sm font-medium text-slate-600">No terms in the glossary</p>
              <p className="text-xs text-slate-400 mt-1 mb-4">Add reference words manually or import an Excel/CSV file.</p>
              <button
                onClick={handleOpenAddModal}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-indigo-600 hover:bg-indigo-700 text-white rounded-md text-sm font-medium transition-colors shadow-2xs cursor-pointer"
              >
                <Plus className="w-4 h-4" /> Add Term
              </button>
            </div>
          )}

          {project.glossary.length > 0 && filteredGlossary.length === 0 && (
            <div className="text-center py-6 bg-slate-50 rounded-lg border border-slate-200">
              <p className="text-sm text-slate-500 italic">
                {filterDuplicatesOnly
                  ? 'No duplicate terms found in the glossary.'
                  : 'No terms found matching your search.'}
              </p>
              {filterDuplicatesOnly && (
                <button
                  onClick={() => setFilterDuplicatesOnly(false)}
                  className="mt-2 text-xs font-semibold text-indigo-600 hover:text-indigo-800 underline cursor-pointer"
                >
                  Show all terms
                </button>
              )}
            </div>
          )}
        </div>
      </div>

      {/* Modal for adding a new term */}
      {isAddModalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 backdrop-blur-xs p-4 overflow-y-auto"
          onClick={(e) => {
            if (e.target === e.currentTarget) setIsAddModalOpen(false);
          }}
        >
          <div
            className="bg-white rounded-xl shadow-2xl border border-slate-200 w-full max-w-lg overflow-hidden animate-in fade-in zoom-in-95 duration-150"
            role="dialog"
            aria-modal="true"
          >
            <form onSubmit={handleSaveModalTerm}>
              {/* Modal Header */}
              <div className="flex items-center justify-between px-6 py-4 border-b border-slate-100 bg-slate-50/60">
                <div className="flex items-center gap-3">
                  <div className="w-9 h-9 rounded-lg bg-indigo-50 border border-indigo-100 flex items-center justify-center text-indigo-600">
                    <Plus className="w-5 h-5" />
                  </div>
                  <div>
                    <h3 className="text-base font-bold text-slate-900">Add Term</h3>
                    <p className="text-xs text-slate-500">Automatically sorted alphabetically by the left column</p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setIsAddModalOpen(false)}
                  className="p-1.5 text-slate-400 hover:text-slate-600 rounded-lg hover:bg-slate-100 transition-colors cursor-pointer"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              {/* Modal Body */}
              <div className="p-6 space-y-4">
                {modalError && (
                  <div className="p-3 bg-red-50 border border-red-200 rounded-lg text-sm text-red-700 flex items-center gap-2">
                    <AlertCircle className="w-4 h-4 text-red-500 shrink-0" />
                    <span>{modalError}</span>
                  </div>
                )}

                <div>
                  <label className="block text-sm font-semibold text-slate-800 mb-1.5">
                    Source Term (Left column) <span className="text-red-500">*</span>
                  </label>
                  <input
                    type="text"
                    autoFocus
                    value={modalSource}
                    onChange={(e) => {
                      setModalSource(e.target.value);
                      if (modalError) setModalError(null);
                    }}
                    placeholder="e.g., cool, standby, high priority..."
                    className="w-full px-3.5 py-2.5 bg-white border border-slate-300 rounded-lg text-slate-900 placeholder-slate-400 focus:outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-100 transition-all font-medium text-sm"
                  />
                  <p className="text-xs text-slate-500 mt-1">
                    This word determines its alphabetical order in the glossary.
                  </p>
                </div>

                {/* Duplicate Note in Modal if already present */}
                {isModalSourceDuplicate && (
                  <div className="p-3 bg-amber-50 border border-amber-300 rounded-lg flex items-start gap-2.5 text-xs text-amber-900">
                    <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
                    <div>
                      <p className="font-bold text-amber-900">Duplicate word detected</p>
                      <p className="mt-0.5 text-amber-800">
                        The term <span className="font-bold underline">{modalSource.trim()}</span> already exists in the left column. If added, both entries will be highlighted in yellow in the glossary.
                      </p>
                    </div>
                  </div>
                )}

                <div>
                  <label className="block text-sm font-semibold text-slate-800 mb-1.5">
                    Target Translation (Right column)
                  </label>
                  <input
                    type="text"
                    value={modalTarget}
                    onChange={(e) => setModalTarget(e.target.value)}
                    placeholder="e.g., awesome, on hold, high priority (depends on context)"
                    className="w-full px-3.5 py-2.5 bg-white border border-slate-300 rounded-lg text-slate-900 placeholder-slate-400 focus:outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-100 transition-all text-sm"
                  />
                </div>
              </div>

              {/* Modal Footer */}
              <div className="flex items-center justify-end gap-3 px-6 py-4 border-t border-slate-100 bg-slate-50/60">
                <button
                  type="button"
                  onClick={() => setIsAddModalOpen(false)}
                  className="px-4 py-2 border border-slate-300 text-slate-700 text-sm font-medium rounded-lg hover:bg-slate-100 transition-colors shadow-2xs cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={!modalSource.trim()}
                  className="flex items-center gap-1.5 px-4 py-2 bg-indigo-600 hover:bg-indigo-700 disabled:opacity-50 disabled:cursor-not-allowed text-white text-sm font-medium rounded-lg transition-colors shadow-2xs cursor-pointer"
                >
                  <Plus className="w-4 h-4" />
                  <span>Add Term</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
