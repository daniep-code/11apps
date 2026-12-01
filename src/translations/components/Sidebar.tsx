import React from 'react';
import { Project } from '../types';
import { Plus, Download, Upload } from 'lucide-react';
import { v4 as uuidv4 } from 'uuid';
import { ElevenLabsLogo } from './Icons';

interface SidebarProps {
  projects: Project[];
  activeProjectId: string | null;
  onSelectProject: (id: string) => void;
  onAddProject: (project: Project) => void;
  onExportData: () => void;
  onImportData: (e: React.ChangeEvent<HTMLInputElement>) => void;
}

export function Sidebar({ projects, activeProjectId, onSelectProject, onAddProject, onExportData, onImportData }: SidebarProps) {
  const handleAdd = () => {
    const newProject: Project = {
      id: uuidv4(),
      name: '',
      description: '',
      dialect: 'es-ES',
      glossary: [],
      tasks: []
    };
    onAddProject(newProject);
  };

  return (
    <div className="w-64 bg-slate-900 text-slate-300 flex flex-col h-screen shrink-0">
      <div className="p-4 border-b border-slate-800 flex items-center justify-between">
        <h1 className="font-bold text-white text-lg flex items-center gap-2">
          Translation Tool
        </h1>
      </div>
      
      <div className="p-4 flex-1 overflow-y-auto">
        <div className="flex items-center justify-between mb-4">
          <h2 className="text-xs font-semibold uppercase tracking-wider text-slate-500">Projects</h2>
          <button onClick={handleAdd} className="hover:text-white transition-colors" title="New Project">
            <Plus className="w-4 h-4" />
          </button>
        </div>
        
        <div className="space-y-1">
          {projects.map(p => (
            <button
              key={p.id}
              onClick={() => onSelectProject(p.id)}
              className={`w-full text-left px-3 py-2 rounded-md text-sm transition-colors flex items-center justify-between group ${
                activeProjectId === p.id ? 'bg-indigo-600 text-white' : 'hover:bg-slate-800'
              }`}
            >
              <span className="truncate">{p.name || 'Untitled Project'}</span>
            </button>
          ))}
          {projects.length === 0 && (
            <p className="text-xs text-slate-500 italic px-2">No projects yet</p>
          )}
        </div>
      </div>

      <div className="p-4 border-t border-slate-800 space-y-2">
        <button
          onClick={onExportData}
          className="w-full flex items-center gap-2 px-3 py-2 text-sm text-slate-400 hover:text-white hover:bg-slate-800 rounded-md transition-colors"
        >
          <Download className="w-4 h-4" />
          Export Data
        </button>
        <label className="w-full flex items-center gap-2 px-3 py-2 text-sm text-slate-400 hover:text-white hover:bg-slate-800 rounded-md transition-colors cursor-pointer">
          <Upload className="w-4 h-4" />
          Import Data
          <input
            type="file"
            accept=".json"
            className="hidden"
            onChange={onImportData}
          />
        </label>
      </div>
    </div>
  );
}
