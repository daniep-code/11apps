import React, { useState } from 'react';
import { 
  Folder, 
  Plus, 
  Download, 
  Upload, 
  Languages, 
  Sparkles,
  ChevronRight,
  Film
} from 'lucide-react';
import { Project } from '../types';
import { ElevenLabsLogo } from './Icons';

interface SidebarProps {
  projects: Project[];
  activeProjectId: string | null;
  onSelectProject: (id: string) => void;
  onAddProject: (project: Project) => void;
  onExportData: () => void;
  onImportData: (event: React.ChangeEvent<HTMLInputElement>) => void;
}

export function Sidebar({
  projects,
  activeProjectId,
  onSelectProject,
  onAddProject,
  onExportData,
  onImportData,
}: SidebarProps) {
  const [isCreating, setIsCreating] = useState(false);
  const [newProjectName, setNewProjectName] = useState('');
  const [newProjectDialect, setNewProjectDialect] = useState('es-ES');
  const [newProjectDesc, setNewProjectDesc] = useState('');

  const handleCreate = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newProjectName.trim()) return;

    const newProject: Project = {
      id: `proj-${Date.now()}`,
      name: newProjectName.trim(),
      description: newProjectDesc.trim(),
      dialect: newProjectDialect,
      glossary: [],
      tasks: [],
    };

    onAddProject(newProject);
    setNewProjectName('');
    setNewProjectDesc('');
    setIsCreating(false);
  };

  return (
    <aside className="w-64 h-full bg-slate-900 text-slate-200 flex flex-col border-r border-slate-800 select-none">
      {/* Brand Header */}
      <div className="p-4 border-b border-slate-800/80 flex items-center justify-between">
        <div className="flex items-center gap-2.5">
          <div className="w-8 h-8 rounded-lg bg-indigo-600/30 border border-indigo-500/40 flex items-center justify-center text-indigo-400">
            <ElevenLabsLogo className="w-5 h-5 text-indigo-400" />
          </div>
          <div>
            <div className="font-bold text-sm tracking-tight text-white flex items-center gap-1.5">
              Doblaje IA <span className="text-[10px] font-semibold px-1.5 py-0.2 bg-indigo-500/20 text-indigo-300 rounded border border-indigo-400/30">PRO</span>
            </div>
            <div className="text-[11px] text-slate-400">TTool Audiovisual</div>
          </div>
        </div>
      </div>

      {/* Projects List Header & Add Button */}
      <div className="p-3 border-b border-slate-800/60 flex items-center justify-between">
        <span className="text-[11px] font-semibold text-slate-400 uppercase tracking-wider">
          Proyectos ({projects.length})
        </span>
        <button
          onClick={() => setIsCreating(true)}
          className="p-1 rounded-md text-slate-300 hover:text-white hover:bg-slate-800 transition-colors"
          title="Nuevo proyecto"
        >
          <Plus className="w-4 h-4" />
        </button>
      </div>

      {/* Quick Project Creation Form Modal/Inline */}
      {isCreating && (
        <form onSubmit={handleCreate} className="p-3 bg-slate-800/90 border-b border-slate-700 space-y-2">
          <div className="text-xs font-semibold text-indigo-300 flex items-center gap-1">
            <Sparkles className="w-3.5 h-3.5" /> Nuevo Proyecto
          </div>
          <input
            type="text"
            required
            autoFocus
            placeholder="Nombre del proyecto..."
            value={newProjectName}
            onChange={e => setNewProjectName(e.target.value)}
            className="w-full px-2.5 py-1.5 bg-slate-950 border border-slate-700 rounded text-xs text-white placeholder-slate-500 focus:outline-none focus:border-indigo-500"
          />
          <select
            value={newProjectDialect}
            onChange={e => setNewProjectDialect(e.target.value)}
            className="w-full px-2 py-1.5 bg-slate-950 border border-slate-700 rounded text-xs text-slate-200 focus:outline-none focus:border-indigo-500"
          >
            <option value="es-ES">Español (España / Castellano)</option>
            <option value="es-LA">Español (Latinoamérica Neutral)</option>
            <option value="es-MX">Español (México)</option>
            <option value="es-AR">Español (Argentina)</option>
            <option value="es-CO">Español (Colombia)</option>
          </select>
          <div className="flex gap-2 pt-1">
            <button
              type="submit"
              className="flex-1 py-1 px-2 bg-indigo-600 hover:bg-indigo-500 text-white rounded text-xs font-medium"
            >
              Crear
            </button>
            <button
              type="button"
              onClick={() => setIsCreating(false)}
              className="py-1 px-2 bg-slate-700 hover:bg-slate-600 text-slate-300 rounded text-xs"
            >
              Cancelar
            </button>
          </div>
        </form>
      )}

      {/* Project list scrollable */}
      <div className="flex-1 overflow-y-auto p-2 space-y-1">
        {projects.length === 0 ? (
          <div className="py-8 px-4 text-center text-xs text-slate-500">
            No hay proyectos todavía. Crea uno para comenzar.
          </div>
        ) : (
          projects.map(proj => {
            const isActive = proj.id === activeProjectId;
            const taskCount = proj.tasks?.length || 0;

            return (
              <button
                key={proj.id}
                onClick={() => onSelectProject(proj.id)}
                className={`w-full text-left p-2.5 rounded-lg transition-all flex items-center justify-between group ${
                  isActive
                    ? 'bg-indigo-600/20 text-white border border-indigo-500/40 shadow-xs'
                    : 'text-slate-400 hover:bg-slate-800/60 hover:text-slate-200'
                }`}
              >
                <div className="flex items-center gap-2.5 min-w-0">
                  <div className={`p-1.5 rounded-md shrink-0 ${isActive ? 'bg-indigo-600 text-white' : 'bg-slate-800 text-slate-400 group-hover:text-slate-300'}`}>
                    <Film className="w-3.5 h-3.5" />
                  </div>
                  <div className="min-w-0">
                    <div className="text-xs font-medium truncate text-white">{proj.name}</div>
                    <div className="text-[10px] text-slate-400 flex items-center gap-1.5 mt-0.5">
                      <span className="font-mono bg-slate-800 px-1 rounded text-slate-300">{proj.dialect}</span>
                      <span>•</span>
                      <span>{taskCount} {taskCount === 1 ? 'guion' : 'guiones'}</span>
                    </div>
                  </div>
                </div>

                <ChevronRight className={`w-3.5 h-3.5 shrink-0 ${isActive ? 'text-indigo-400' : 'text-slate-600 opacity-0 group-hover:opacity-100'}`} />
              </button>
            );
          })
        )}
      </div>

      {/* Data Export / Import Tools */}
      <div className="p-3 border-t border-slate-800/80 bg-slate-950/40 space-y-1.5">
        <input
          type="file"
          id="ttool-import-file"
          accept=".json"
          onChange={onImportData}
          className="hidden"
        />
        
        <button
          onClick={onExportData}
          className="w-full flex items-center gap-2 px-2.5 py-1.5 rounded-md text-xs text-slate-400 hover:text-white hover:bg-slate-800/70 transition-colors"
          title="Exportar todos los proyectos y mensajes en JSON"
        >
          <Download className="w-3.5 h-3.5" />
          <span>Exportar datos (Backup)</span>
        </button>

        <button
          onClick={() => document.getElementById('ttool-import-file')?.click()}
          className="w-full flex items-center gap-2 px-2.5 py-1.5 rounded-md text-xs text-slate-400 hover:text-white hover:bg-slate-800/70 transition-colors"
          title="Importar proyectos desde archivo JSON"
        >
          <Upload className="w-3.5 h-3.5" />
          <span>Restaurar datos</span>
        </button>
      </div>
    </aside>
  );
}
