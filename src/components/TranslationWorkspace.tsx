import React, { useState, useId } from 'react';
import Papa from 'papaparse';
import { 
  Project, 
  TranslationTask, 
  TranslationRow, 
  Alternative 
} from '../types';
import { 
  Upload, 
  Film, 
  FileSpreadsheet, 
  Sparkles, 
  Plus, 
  Search, 
  Filter, 
  Eye, 
  FileText, 
  Download, 
  Trash2, 
  Clock, 
  Mic, 
  ChevronDown, 
  Check, 
  Loader2,
  TableProperties,
  ArrowRight
} from 'lucide-react';
import { FinalTranslationEditor } from './FinalTranslationEditor';
import { generateAlternativesApi } from '../lib/gemini';

interface TranslationWorkspaceProps {
  key?: React.Key;
  project: Project;
  onUpdateProject: (updated: Project) => void;
  onUpdateProjectFunctional: (updater: (prev: Project[]) => Project[]) => void;
  onTaskAdded?: () => void;
}

export function TranslationWorkspace({
  project,
  onUpdateProject,
  onTaskAdded,
}: TranslationWorkspaceProps) {
  const [activeTaskId, setActiveTaskId] = useState<string>(() => {
    return project.tasks[0]?.id || '';
  });

  const [viewMode, setViewMode] = useState<'table' | 'reader' | 'editor'>('table');
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedSpeaker, setSelectedSpeaker] = useState<string>('all');
  const [loadingRowAlternativesId, setLoadingRowAlternativesId] = useState<string | null>(null);



  const currentTask = project.tasks.find(t => t.id === activeTaskId) || project.tasks[0];

  // Helper to update current task rows
  const handleUpdateRows = (newRows: TranslationRow[]) => {
    if (!currentTask) return;
    const updatedTasks = project.tasks.map(t => 
      t.id === currentTask.id ? { ...t, rows: newRows } : t
    );
    onUpdateProject({ ...project, tasks: updatedTasks });
  };

  const handleRowChange = (id: string, field: keyof TranslationRow, value: any) => {
    if (!currentTask) return;
    const updatedRows = currentTask.rows.map(r => {
      if (r.id === id) {
        return { ...r, [field]: value, isModified: true };
      }
      return r;
    });
    handleUpdateRows(updatedRows);
  };

  const handleGenerateAlternatives = async (row: TranslationRow) => {
    setLoadingRowAlternativesId(row.id);
    try {
      const alternatives = await generateAlternativesApi({
        transcription: row.transcription,
        currentTranslation: row.translation,
        speaker: row.speaker,
        timeSource: row.timeSource,
        dialect: project.dialect,
        glossary: project.glossary,
        projectContext: project.description,
      });

      const updatedRows = currentTask.rows.map(r => {
        if (r.id === row.id) {
          return { ...r, alternatives };
        }
        return r;
      });
      handleUpdateRows(updatedRows);
    } catch (e) {
      console.error(e);
    } finally {
      setLoadingRowAlternativesId(null);
    }
  };

  const handleSelectAlternative = (rowId: string, altText: string) => {
    const updatedRows = currentTask.rows.map(r => {
      if (r.id === rowId) {
        return { ...r, translation: altText, selectedAlternative: altText, isModified: true };
      }
      return r;
    });
    handleUpdateRows(updatedRows);
  };

  const handleAddNewRow = () => {
    if (!currentTask) return;
    const newRow: TranslationRow = {
      id: `row-${Date.now()}`,
      speaker: 'Speaker 1',
      timeSource: '00:00:00 - 00:00:00',
      transcription: '',
      timeDub: '00:00:00 - 00:00:00',
      translation: '',
    };
    handleUpdateRows([...currentTask.rows, newRow]);
  };

  const handleDeleteRow = (id: string) => {
    if (!currentTask) return;
    handleUpdateRows(currentTask.rows.filter(r => r.id !== id));
  };

  // File Upload Handlers (CSV or Video)
  const handleFileUpload = (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (!file) return;

    const fileNameLower = file.name.toLowerCase();

    if (fileNameLower.endsWith('.csv')) {
      Papa.parse(file, {
        header: true,
        skipEmptyLines: true,
        complete: (results) => {
          const rows: TranslationRow[] = results.data.map((item: any, idx: number) => {
            return {
              id: `row-${Date.now()}-${idx}`,
              speaker: item.speaker || item.Speaker || item.SPEAKER || `Speaker ${idx % 2 + 1}`,
              timeSource: item.time_source || item.time || item.Time || item.timestamp || '00:00:00 - 00:00:00',
              transcription: item.transcription || item.source || item.Source || item.text || '',
              timeDub: item.time_dub || item.time_source || item.time || '00:00:00 - 00:00:00',
              translation: item.translation || item.dub || item.Dub || '',
            };
          });

          const newTask: TranslationTask = {
            id: `task-${Date.now()}`,
            name: file.name.replace(/\.[^/.]+$/, ''),
            createdAt: new Date().toISOString(),
            rows,
          };

          onUpdateProject({
            ...project,
            tasks: [newTask, ...project.tasks],
          });
          setActiveTaskId(newTask.id);
          onTaskAdded?.();
        },
      });
    } else if (
      fileNameLower.endsWith('.mp4') || 
      fileNameLower.endsWith('.mov') || 
      fileNameLower.endsWith('.webm') || 
      fileNameLower.endsWith('.mkv')
    ) {
      const newTask: TranslationTask = {
        id: `task-${Date.now()}`,
        name: file.name.replace(/\.[^/.]+$/, ''),
        createdAt: new Date().toISOString(),
        videoFileName: file.name,
        videoFileSize: file.size,
        rows: [
          {
            id: `row-${Date.now()}-1`,
            speaker: 'Speaker 1',
            timeSource: '00:00:00 - 00:00:05',
            transcription: '',
            timeDub: '00:00:00 - 00:00:05',
            translation: '',
          }
        ],
      };

      onUpdateProject({
        ...project,
        tasks: [newTask, ...project.tasks],
      });
      setActiveTaskId(newTask.id);
      onTaskAdded?.();
    } else {
      alert('Formato no soportado. Por favor sube un archivo CSV o un video.');
    }

    event.target.value = '';
  };

  const handleExportCsv = () => {
    if (!currentTask) return;
    const csvData = currentTask.rows.map(r => ({
      speaker: r.speaker,
      time_source: r.timeSource,
      transcription: r.transcription,
      time_dub: r.timeDub,
      translation: r.translation,
    }));
    const csvStr = Papa.unparse(csvData);
    const blob = new Blob([csvStr], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${currentTask.name.replace(/\s+/g, '_')}_doblaje.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  // Speakers list for filter
  const speakers = currentTask ? Array.from(new Set(currentTask.rows.map(r => r.speaker).filter(Boolean))) : [];

  // Filtered rows
  const filteredRows = (currentTask?.rows || []).filter(r => {
    const matchesSpeaker = selectedSpeaker === 'all' || r.speaker === selectedSpeaker;
    const matchesSearch = 
      r.transcription.toLowerCase().includes(searchQuery.toLowerCase()) ||
      r.translation.toLowerCase().includes(searchQuery.toLowerCase()) ||
      r.speaker.toLowerCase().includes(searchQuery.toLowerCase());
    return matchesSpeaker && matchesSearch;
  });

  // Highlight glossary words in text
  const renderSourceWithGlossaryHighlights = (text: string) => {
    if (!project.glossary || project.glossary.length === 0) return text;

    let segments: React.ReactNode[] = [text];

    project.glossary.forEach(term => {
      const newSegments: React.ReactNode[] = [];
      const regex = new RegExp(`(${term.source})`, 'gi');

      segments.forEach(seg => {
        if (typeof seg === 'string') {
          const parts = seg.split(regex);
          parts.forEach((part, i) => {
            if (part.toLowerCase() === term.source.toLowerCase()) {
              newSegments.push(
                <span
                  key={`${term.id}-${i}`}
                  className="bg-amber-100 text-amber-900 border-b border-amber-400 font-medium px-1 rounded-xs cursor-help"
                  title={`Glosario: ${term.target}${term.notes ? ` (${term.notes})` : ''}`}
                >
                  {part}
                </span>
              );
            } else {
              newSegments.push(part);
            }
          });
        } else {
          newSegments.push(seg);
        }
      });

      segments = newSegments;
    });

    return segments;
  };

  const getSpeakerColor = (speaker: string) => {
    const colors = [
      'bg-blue-100 text-blue-800 border-blue-200',
      'bg-purple-100 text-purple-800 border-purple-200',
      'bg-emerald-100 text-emerald-800 border-emerald-200',
      'bg-amber-100 text-amber-800 border-amber-200',
      'bg-rose-100 text-rose-800 border-rose-200',
    ];
    let hash = 0;
    for (let i = 0; i < speaker.length; i++) {
      hash = speaker.charCodeAt(i) + ((hash << 5) - hash);
    }
    return colors[Math.abs(hash) % colors.length];
  };

  return (
    <div className="h-full flex flex-col space-y-4">
      {/* Hidden file upload trigger */}
      <input
        type="file"
        id="hidden-file-upload"
        accept=".csv,.mp4,.mov,.webm,.mkv"
        onChange={handleFileUpload}
        className="hidden"
      />

      {/* Top Workspace Toolbar */}
      <div className="bg-white rounded-xl shadow-xs border border-slate-200 p-4 flex items-center justify-between flex-wrap gap-4">
        {/* Task Switcher & Info */}
        <div className="flex items-center gap-3">
          <div className="w-9 h-9 rounded-lg bg-indigo-50 border border-indigo-200 flex items-center justify-center text-indigo-600">
            <Film className="w-5 h-5" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <select
                value={activeTaskId}
                onChange={e => setActiveTaskId(e.target.value)}
                className="font-bold text-slate-900 text-sm bg-transparent border-0 focus:ring-0 cursor-pointer pr-8 hover:text-indigo-600 transition-colors"
              >
                {project.tasks.map(t => (
                  <option key={t.id} value={t.id}>
                    {t.name}
                  </option>
                ))}
              </select>
              {currentTask?.videoFileName && (
                <span className="text-[11px] font-semibold px-2 py-0.5 rounded-full bg-blue-50 text-blue-700 border border-blue-200">
                  {currentTask.videoFileName}
                </span>
              )}
            </div>
            <div className="text-xs text-slate-500">
              {currentTask?.rows.length || 0} líneas de diálogo • Dialecto: <span className="font-semibold text-slate-700">{project.dialect}</span>
            </div>
          </div>
        </div>

        {/* View Mode Switcher */}
        <div className="flex items-center bg-slate-100 p-1 rounded-lg border border-slate-200">
          <button
            onClick={() => setViewMode('table')}
            className={`flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-medium transition-all ${
              viewMode === 'table'
                ? 'bg-white text-slate-900 shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <TableProperties className="w-3.5 h-3.5 text-indigo-600" />
            Tabla Detallada
          </button>
          <button
            onClick={() => setViewMode('reader')}
            className={`flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-medium transition-all ${
              viewMode === 'reader'
                ? 'bg-white text-slate-900 shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <Eye className="w-3.5 h-3.5 text-indigo-600" />
            Modo Atril
          </button>
          <button
            onClick={() => setViewMode('editor')}
            className={`flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-medium transition-all ${
              viewMode === 'editor'
                ? 'bg-white text-slate-900 shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <FileText className="w-3.5 h-3.5 text-indigo-600" />
            Guion Final
          </button>
        </div>

        {/* Actions: Export & Add Row */}
        <div className="flex items-center gap-2">
          <button
            onClick={handleExportCsv}
            className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 transition-colors shadow-2xs"
            title="Descargar guion en CSV"
          >
            <Download className="w-3.5 h-3.5 text-slate-500" />
            Exportar CSV
          </button>

          <button
            onClick={handleAddNewRow}
            className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-indigo-700 bg-indigo-50 border border-indigo-200 rounded-lg hover:bg-indigo-100 transition-colors"
          >
            <Plus className="w-3.5 h-3.5" />
            Añadir fila
          </button>
        </div>
      </div>

      {/* Main Workspace Body */}
      {viewMode === 'editor' && currentTask ? (
        <div className="flex-1 overflow-hidden">
          <FinalTranslationEditor
            rows={currentTask.rows}
            dialect={project.dialect}
            glossary={project.glossary}
            taskName={currentTask.name}
            onUpdateRowsText={handleUpdateRows}
          />
        </div>
      ) : (
        <div className="flex-1 flex flex-col bg-white rounded-xl shadow-xs border border-slate-200 overflow-hidden">
          {/* Filters & Search sub-bar */}
          <div className="p-3 border-b border-slate-200 bg-slate-50/70 flex items-center justify-between flex-wrap gap-3">
            <div className="flex items-center gap-3 flex-1 min-w-[280px]">
              <div className="relative flex-1 max-w-md">
                <Search className="w-4 h-4 absolute left-3 top-2.5 text-slate-400" />
                <input
                  type="text"
                  placeholder="Buscar en el original, traducción o locutor..."
                  value={searchQuery}
                  onChange={e => setSearchQuery(e.target.value)}
                  className="w-full pl-9 pr-3 py-1.5 bg-white border border-slate-200 rounded-lg text-xs text-slate-800 placeholder-slate-400 focus:outline-none focus:border-indigo-500"
                />
              </div>

              {speakers.length > 0 && (
                <div className="flex items-center gap-1.5 text-xs">
                  <Filter className="w-3.5 h-3.5 text-slate-400" />
                  <select
                    value={selectedSpeaker}
                    onChange={e => setSelectedSpeaker(e.target.value)}
                    className="px-2.5 py-1.5 bg-white border border-slate-200 rounded-lg text-xs text-slate-700 focus:outline-none focus:border-indigo-500"
                  >
                    <option value="all">Todos los locutores</option>
                    {speakers.map(s => (
                      <option key={s} value={s}>{s}</option>
                    ))}
                  </select>
                </div>
              )}
            </div>

            <div className="text-xs text-slate-400">
              Mostrando {filteredRows.length} de {currentTask?.rows.length || 0} líneas
            </div>
          </div>

          {/* Table View */}
          {viewMode === 'table' ? (
            <div className="flex-1 overflow-auto">
              <table className="w-full text-left border-collapse">
                <thead className="bg-slate-100/80 sticky top-0 z-10 border-b border-slate-200 text-[11px] font-semibold text-slate-600 uppercase tracking-wider">
                  <tr>
                    <th className="py-2.5 px-3 w-16 text-center">#</th>
                    <th className="py-2.5 px-3 w-36">Timecode</th>
                    <th className="py-2.5 px-3 w-32">Locutor</th>
                    <th className="py-2.5 px-4 w-5/12">Original (Source)</th>
                    <th className="py-2.5 px-4 w-5/12">Doblaje (Dub / Traducción)</th>
                    <th className="py-2.5 px-3 w-28 text-center">Acciones</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-xs text-slate-800">
                  {filteredRows.length === 0 ? (
                    <tr>
                      <td colSpan={6} className="py-12 text-center text-slate-400">
                        No hay líneas de diálogo para mostrar.
                      </td>
                    </tr>
                  ) : (
                    filteredRows.map((row, idx) => {
                      const isGeneratingThis = loadingRowAlternativesId === row.id;

                      return (
                        <tr key={row.id} className="hover:bg-slate-50/80 transition-colors group">
                          {/* Row Number */}
                          <td className="py-3 px-3 text-center text-slate-400 font-mono text-[11px]">
                            {idx + 1}
                          </td>

                          {/* Timecodes */}
                          <td className="py-3 px-3">
                            <div className="font-mono text-[11px] text-slate-600">
                              <input
                                type="text"
                                value={row.timeDub}
                                onChange={e => handleRowChange(row.id, 'timeDub', e.target.value)}
                                className="w-full bg-transparent hover:bg-white focus:bg-white focus:outline-none px-1 rounded border border-transparent focus:border-slate-300"
                              />
                            </div>
                          </td>

                          {/* Speaker */}
                          <td className="py-3 px-3">
                            <span className={`inline-block px-2.5 py-1 rounded-md text-[11px] font-medium border ${getSpeakerColor(row.speaker)}`}>
                              <input
                                type="text"
                                value={row.speaker}
                                onChange={e => handleRowChange(row.id, 'speaker', e.target.value)}
                                className="bg-transparent border-0 p-0 focus:outline-none w-20 truncate"
                              />
                            </span>
                          </td>

                          {/* Source Transcription */}
                          <td className="py-3 px-4 text-slate-800 leading-relaxed font-sans">
                            <div className="whitespace-pre-wrap select-text">
                              {renderSourceWithGlossaryHighlights(row.transcription)}
                            </div>
                          </td>

                          {/* Dub Translation & Alternatives */}
                          <td className="py-3 px-4">
                            <textarea
                              rows={2}
                              value={row.translation}
                              onChange={e => handleRowChange(row.id, 'translation', e.target.value)}
                              className="w-full p-2 bg-slate-50/60 hover:bg-white focus:bg-white border border-slate-200 rounded-lg text-xs leading-relaxed text-slate-900 focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500 resize-none transition-all"
                              placeholder="Traducción sincronizada..."
                            />

                            {/* Alternatives Pills if generated */}
                            {row.alternatives && row.alternatives.length > 0 && (
                              <div className="mt-2 space-y-1.5">
                                <span className="text-[10px] font-semibold text-indigo-700 uppercase tracking-wider flex items-center gap-1">
                                  <Sparkles className="w-3 h-3" /> Alternativas de sincro:
                                </span>
                                <div className="flex flex-col gap-1">
                                  {row.alternatives.map((alt, aIdx) => (
                                    <button
                                      key={aIdx}
                                      onClick={() => handleSelectAlternative(row.id, alt.text)}
                                      className={`text-left p-1.5 rounded-md text-[11px] transition-colors border flex items-start justify-between gap-2 ${
                                        row.translation === alt.text
                                          ? 'bg-emerald-50 border-emerald-300 text-emerald-900 font-medium'
                                          : 'bg-indigo-50/50 hover:bg-indigo-100/60 border-indigo-200/60 text-indigo-900'
                                      }`}
                                    >
                                      <div>
                                        <span className="font-semibold text-[10px] uppercase mr-1.5 px-1 py-0.2 bg-white rounded border border-indigo-200">
                                          {alt.label || `Opción ${aIdx + 1}`}
                                        </span>
                                        <span>{alt.text}</span>
                                        {alt.rationale && (
                                          <div className="text-[10px] text-slate-500 italic mt-0.5">{alt.rationale}</div>
                                        )}
                                      </div>
                                      {row.translation === alt.text && (
                                        <Check className="w-3.5 h-3.5 text-emerald-600 shrink-0 mt-0.5" />
                                      )}
                                    </button>
                                  ))}
                                </div>
                              </div>
                            )}
                          </td>

                          {/* Row Actions */}
                          <td className="py-3 px-3 text-center">
                            <div className="flex items-center justify-center gap-1">
                              <button
                                onClick={() => handleGenerateAlternatives(row)}
                                disabled={isGeneratingThis}
                                className="p-1.5 text-indigo-600 hover:text-indigo-800 hover:bg-indigo-50 rounded-lg transition-colors"
                                title="Generar 3 alternativas con IA"
                              >
                                {isGeneratingThis ? (
                                  <Loader2 className="w-4 h-4 animate-spin text-indigo-600" />
                                ) : (
                                  <Sparkles className="w-4 h-4" />
                                )}
                              </button>

                              <button
                                onClick={() => handleDeleteRow(row.id)}
                                className="p-1.5 text-slate-400 hover:text-rose-600 hover:bg-rose-50 rounded-lg transition-colors opacity-0 group-hover:opacity-100"
                                title="Eliminar fila"
                              >
                                <Trash2 className="w-4 h-4" />
                              </button>
                            </div>
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>
          ) : (
            /* Reader / Teleprompter View */
            <div className="flex-1 overflow-auto p-8 space-y-6 max-w-3xl mx-auto">
              <div className="text-center pb-4 border-b border-slate-100">
                <span className="text-xs font-bold uppercase tracking-wider text-indigo-600 bg-indigo-50 px-2.5 py-1 rounded-full">
                  Modo Atril de Doblaje
                </span>
                <h3 className="text-xl font-bold text-slate-900 mt-2">{currentTask?.name}</h3>
                <p className="text-xs text-slate-500 mt-1">
                  Texto optimizado para lectura sincronizada de actores de doblaje
                </p>
              </div>

              <div className="space-y-6">
                {filteredRows.map((row, idx) => (
                  <div key={row.id} className="p-5 bg-slate-50 rounded-xl border border-slate-200 space-y-2 hover:bg-indigo-50/20 transition-colors">
                    <div className="flex items-center justify-between text-xs font-mono text-slate-500">
                      <span className={`px-2 py-0.5 rounded font-sans font-semibold ${getSpeakerColor(row.speaker)}`}>
                        {row.speaker}
                      </span>
                      <span className="flex items-center gap-1">
                        <Clock className="w-3.5 h-3.5 text-slate-400" />
                        {row.timeDub}
                      </span>
                    </div>

                    <div className="text-base text-slate-900 font-medium leading-relaxed">
                      {row.translation}
                    </div>

                    <div className="text-xs text-slate-400 italic pt-1 border-t border-slate-200/60">
                      Original: {row.transcription}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      )}

    </div>
  );
}
