import React, { useState } from 'react';
import { 
  Project, 
  GlossaryTerm 
} from '../types';
import { 
  BookOpen, 
  Plus, 
  Trash2, 
  Search, 
  AlertTriangle, 
  ArrowDownAZ, 
  Check, 
  Save, 
  Settings as SettingsIcon,
  Globe
} from 'lucide-react';

export function sortGlossaryAlphabetically(glossary: GlossaryTerm[]): GlossaryTerm[] {
  return [...glossary].sort((a, b) => a.source.localeCompare(b.source, undefined, { sensitivity: 'base' }));
}

interface ProjectSettingsProps {
  project: Project;
  onUpdate: (updated: Project) => void;
  onDelete: (id: string) => void;
}

export function ProjectSettings({ project, onUpdate, onDelete }: ProjectSettingsProps) {
  const [name, setName] = useState(project.name);
  const [description, setDescription] = useState(project.description);
  const [dialect, setDialect] = useState(project.dialect);
  const [glossary, setGlossary] = useState<GlossaryTerm[]>(project.glossary || []);

  const [newSource, setNewSource] = useState('');
  const [newTarget, setNewTarget] = useState('');
  const [newNotes, setNewNotes] = useState('');
  const [searchQuery, setSearchQuery] = useState('');
  const [duplicateWarning, setDuplicateWarning] = useState<string | null>(null);
  const [savedSuccess, setSavedSuccess] = useState(false);

  const handleSaveGeneral = (e: React.FormEvent) => {
    e.preventDefault();
    onUpdate({
      ...project,
      name: name.trim(),
      description: description.trim(),
      dialect,
      glossary: sortGlossaryAlphabetically(glossary),
    });
    setSavedSuccess(true);
    setTimeout(() => setSavedSuccess(false), 2000);
  };

  const handleAddGlossaryTerm = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newSource.trim() || !newTarget.trim()) return;

    // Duplicate check (case-insensitive)
    const exists = glossary.some(
      g => g.source.trim().toLowerCase() === newSource.trim().toLowerCase()
    );

    if (exists) {
      setDuplicateWarning(`El término "${newSource.trim()}" ya existe en el glosario.`);
      return;
    }

    const newTerm: GlossaryTerm = {
      id: `term-${Date.now()}`,
      source: newSource.trim(),
      target: newTarget.trim(),
      notes: newNotes.trim() || undefined,
    };

    const updatedGlossary = sortGlossaryAlphabetically([...glossary, newTerm]);
    setGlossary(updatedGlossary);
    onUpdate({
      ...project,
      name,
      description,
      dialect,
      glossary: updatedGlossary,
    });

    setNewSource('');
    setNewTarget('');
    setNewNotes('');
    setDuplicateWarning(null);
  };

  const handleDeleteTerm = (id: string) => {
    const updated = glossary.filter(g => g.id !== id);
    setGlossary(updated);
    onUpdate({
      ...project,
      name,
      description,
      dialect,
      glossary: updated,
    });
  };

  const handleManualSort = () => {
    const sorted = sortGlossaryAlphabetically(glossary);
    setGlossary(sorted);
    onUpdate({
      ...project,
      name,
      description,
      dialect,
      glossary: sorted,
    });
  };

  const filteredGlossary = glossary.filter(g => 
    g.source.toLowerCase().includes(searchQuery.toLowerCase()) ||
    g.target.toLowerCase().includes(searchQuery.toLowerCase()) ||
    (g.notes && g.notes.toLowerCase().includes(searchQuery.toLowerCase()))
  );

  return (
    <div className="h-full overflow-y-auto space-y-6 max-w-4xl mx-auto pb-12">
      {/* General Settings */}
      <div className="bg-white rounded-xl shadow-xs border border-slate-200 p-6">
        <div className="flex items-center justify-between mb-4 pb-3 border-b border-slate-100">
          <div className="flex items-center gap-2.5">
            <SettingsIcon className="w-5 h-5 text-indigo-600" />
            <h3 className="font-semibold text-slate-900">Configuración del Proyecto</h3>
          </div>
          {savedSuccess && (
            <span className="flex items-center gap-1 text-xs font-medium text-emerald-600 animate-fade-in">
              <Check className="w-3.5 h-3.5" /> Cambios guardados
            </span>
          )}
        </div>

        <form onSubmit={handleSaveGeneral} className="space-y-4">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-semibold text-slate-700 uppercase tracking-wider mb-1.5">
                Nombre del Proyecto *
              </label>
              <input
                type="text"
                required
                value={name}
                onChange={e => setName(e.target.value)}
                className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg text-sm text-slate-800 focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 uppercase tracking-wider mb-1.5 flex items-center gap-1.5">
                <Globe className="w-3.5 h-3.5 text-indigo-600" />
                Dialecto / Idioma Objetivo *
              </label>
              <select
                value={dialect}
                onChange={e => setDialect(e.target.value)}
                className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg text-sm text-slate-800 focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500"
              >
                <option value="es-ES">Español (España - Peninsular / Castellano)</option>
                <option value="es-LA">Español (Latinoamérica - Neutral)</option>
                <option value="es-MX">Español (México)</option>
                <option value="es-AR">Español (Argentina)</option>
                <option value="es-CO">Español (Colombia)</option>
              </select>
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 uppercase tracking-wider mb-1.5">
              Descripción y Contexto de Doblaje
            </label>
            <textarea
              rows={2}
              value={description}
              onChange={e => setDescription(e.target.value)}
              placeholder="Ej: Serie documental, tono humorístico, registro informal, respetar jerga técnica..."
              className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg text-sm text-slate-800 focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500"
            />
          </div>

          <div className="flex justify-end pt-2">
            <button
              type="submit"
              className="flex items-center gap-1.5 px-4 py-2 bg-indigo-600 hover:bg-indigo-700 text-white rounded-lg text-xs font-medium transition-colors shadow-xs"
            >
              <Save className="w-3.5 h-3.5" />
              Guardar configuración
            </button>
          </div>
        </form>
      </div>

      {/* Glossary Management */}
      <div className="bg-white rounded-xl shadow-xs border border-slate-200 p-6 space-y-4">
        <div className="flex items-center justify-between flex-wrap gap-2 pb-3 border-b border-slate-100">
          <div className="flex items-center gap-2.5">
            <BookOpen className="w-5 h-5 text-indigo-600" />
            <div>
              <h3 className="font-semibold text-slate-900">Glosario Terminológico de Doblaje</h3>
              <p className="text-xs text-slate-500">
                Términos clave que la IA respetará obligatoriamente al generar alternativas y correcciones.
              </p>
            </div>
          </div>

          <button
            onClick={handleManualSort}
            className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-600 hover:text-slate-900 bg-slate-50 hover:bg-slate-100 border border-slate-200 rounded-lg transition-colors"
            title="Ordenar alfabéticamente"
          >
            <ArrowDownAZ className="w-3.5 h-3.5" />
            Ordenar A-Z
          </button>
        </div>

        {/* Add term form */}
        <form onSubmit={handleAddGlossaryTerm} className="p-4 bg-slate-50 rounded-xl border border-slate-200 space-y-3">
          <div className="text-xs font-semibold text-slate-700 flex items-center gap-1.5">
            <Plus className="w-4 h-4 text-indigo-600" />
            Añadir nuevo término
          </div>

          {duplicateWarning && (
            <div className="flex items-center gap-2 p-2.5 bg-amber-50 border border-amber-200 rounded-lg text-xs text-amber-800">
              <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0" />
              <span>{duplicateWarning}</span>
            </div>
          )}

          <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
            <div>
              <label className="block text-[11px] font-medium text-slate-600 mb-1">
                Término Original (Inglés) *
              </label>
              <input
                type="text"
                required
                placeholder="ej: momentum"
                value={newSource}
                onChange={e => {
                  setNewSource(e.target.value);
                  setDuplicateWarning(null);
                }}
                className="w-full px-3 py-1.5 bg-white border border-slate-300 rounded-lg text-xs text-slate-900 focus:outline-none focus:border-indigo-500"
              />
            </div>

            <div>
              <label className="block text-[11px] font-medium text-slate-600 mb-1">
                Traducción Oficial (Español) *
              </label>
              <input
                type="text"
                required
                placeholder="ej: impulso / inercia"
                value={newTarget}
                onChange={e => setNewTarget(e.target.value)}
                className="w-full px-3 py-1.5 bg-white border border-slate-300 rounded-lg text-xs text-slate-900 focus:outline-none focus:border-indigo-500"
              />
            </div>

            <div>
              <label className="block text-[11px] font-medium text-slate-600 mb-1">
                Notas / Contexto de sincronía
              </label>
              <input
                type="text"
                placeholder="ej: Mantener ritmo corto"
                value={newNotes}
                onChange={e => setNewNotes(e.target.value)}
                className="w-full px-3 py-1.5 bg-white border border-slate-300 rounded-lg text-xs text-slate-900 focus:outline-none focus:border-indigo-500"
              />
            </div>
          </div>

          <div className="flex justify-end pt-1">
            <button
              type="submit"
              className="flex items-center gap-1.5 px-3 py-1.5 bg-indigo-600 hover:bg-indigo-700 text-white rounded-lg text-xs font-medium transition-colors"
            >
              <Plus className="w-3.5 h-3.5" />
              Añadir al glosario
            </button>
          </div>
        </form>

        {/* Filter and terms list */}
        <div className="space-y-3">
          <div className="relative">
            <Search className="w-4 h-4 absolute left-3 top-2.5 text-slate-400" />
            <input
              type="text"
              placeholder="Buscar en el glosario..."
              value={searchQuery}
              onChange={e => setSearchQuery(e.target.value)}
              className="w-full pl-9 pr-3 py-1.5 bg-white border border-slate-200 rounded-lg text-xs text-slate-800 placeholder-slate-400 focus:outline-none focus:border-indigo-500"
            />
          </div>

          <div className="border border-slate-200 rounded-lg overflow-hidden divide-y divide-slate-100">
            {filteredGlossary.length === 0 ? (
              <div className="p-6 text-center text-xs text-slate-400">
                {searchQuery ? 'No se encontraron términos coincidentes.' : 'El glosario está vacío. Añade términos arriba.'}
              </div>
            ) : (
              filteredGlossary.map(term => (
                <div key={term.id} className="p-3 bg-white flex items-center justify-between hover:bg-slate-50 transition-colors">
                  <div className="grid grid-cols-1 md:grid-cols-3 gap-2 flex-1 mr-4 text-xs">
                    <div>
                      <span className="font-semibold text-slate-900 font-mono">{term.source}</span>
                    </div>
                    <div>
                      <span className="text-emerald-700 font-medium font-mono">{term.target}</span>
                    </div>
                    <div>
                      <span className="text-slate-400 italic text-[11px]">{term.notes || '—'}</span>
                    </div>
                  </div>

                  <button
                    onClick={() => handleDeleteTerm(term.id)}
                    className="p-1 text-slate-400 hover:text-rose-600 hover:bg-rose-50 rounded transition-colors"
                    title="Eliminar término"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              ))
            )}
          </div>
        </div>
      </div>

      {/* Danger Zone: Delete Project */}
      <div className="bg-rose-50/50 rounded-xl border border-rose-200 p-6 flex items-center justify-between">
        <div>
          <h4 className="text-sm font-semibold text-rose-900">Eliminar este proyecto</h4>
          <p className="text-xs text-rose-700 mt-0.5">
            Esta acción eliminará de forma irreversible las tareas, transcripciones y configuraciones de este proyecto.
          </p>
        </div>

        <button
          onClick={() => {
            if (confirm(`¿Estás seguro de que deseas eliminar el proyecto "${project.name}"?`)) {
              onDelete(project.id);
            }
          }}
          className="px-3.5 py-2 bg-rose-600 hover:bg-rose-700 text-white rounded-lg text-xs font-semibold transition-colors shrink-0 shadow-xs"
        >
          Eliminar Proyecto
        </button>
      </div>
    </div>
  );
}
