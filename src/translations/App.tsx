import React, { useState, useEffect, useRef } from 'react';
import { useProjects } from './store';
import { Sidebar } from './components/Sidebar';
import { ProjectSettings, sortGlossaryAlphabetically } from './components/ProjectSettings';
import { TranslationWorkspace } from './components/TranslationWorkspace';
import { Settings, Languages, Menu, Upload, Plus, CheckCircle2, AlertCircle, X } from 'lucide-react';
import { ElevenLabsLogo } from './components/Icons';
import { Project } from './types';

interface NotificationState {
  type: 'success' | 'error' | 'info';
  message: string;
}

export default function App() {
  const { projects, addProject, updateProject, updateProjectFunctional, deleteProject, mergeProjects } = useProjects();
  const [activeProjectId, setActiveProjectId] = useState<string | null>(() => {
    const saved = localStorage.getItem('ttool_active_project_id');
    if (saved && projects.some(p => p.id === saved)) return saved;
    return projects[0]?.id || null;
  });
  const [activeTab, setActiveTab] = useState<'workspace' | 'settings'>(() => {
    const saved = localStorage.getItem('ttool_active_tab');
    return (saved === 'workspace' || saved === 'settings') ? saved : 'workspace';
  });
  const [isSidebarOpen, setIsSidebarOpen] = useState(true);
  const [notification, setNotification] = useState<NotificationState | null>(null);
  const notificationTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const showNotification = (type: NotificationState['type'], message: string) => {
    setNotification({ type, message });
    if (notificationTimerRef.current) clearTimeout(notificationTimerRef.current);
    notificationTimerRef.current = setTimeout(() => {
      setNotification(null);
    }, 5500);
  };

  useEffect(() => {
    return () => {
      if (notificationTimerRef.current) clearTimeout(notificationTimerRef.current);
    };
  }, []);

  // Automatically select a valid project whenever cloud projects finish loading or active project is deleted
  useEffect(() => {
    if (projects.length === 0) {
      if (activeProjectId !== null) setActiveProjectId(null);
      return;
    }

    if (!activeProjectId || !projects.some(p => p.id === activeProjectId)) {
      const saved = localStorage.getItem('ttool_active_project_id');
      if (saved && projects.some(p => p.id === saved)) {
        setActiveProjectId(saved);
      } else {
        setActiveProjectId(projects[0].id);
      }
    }
  }, [projects, activeProjectId]);

  useEffect(() => {
    if (activeProjectId) {
      localStorage.setItem('ttool_active_project_id', activeProjectId);
    } else {
      localStorage.removeItem('ttool_active_project_id');
    }
  }, [activeProjectId]);

  useEffect(() => {
    localStorage.setItem('ttool_active_tab', activeTab);
  }, [activeTab]);

  const handleExportData = () => {
    let chatMessages: any[] = [];
    try {
      chatMessages = JSON.parse(localStorage.getItem('ttool_chat_messages') || '[]');
    } catch {
      chatMessages = [];
    }
    const data = {
      projects,
      chatMessages
    };
    const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `ttool-backup-${new Date().toISOString().split('T')[0]}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleImportData = (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = (e) => {
      try {
        const raw = e.target?.result as string;
        const data = JSON.parse(raw);
        let projectsToImport: any[] = [];

        if (Array.isArray(data)) {
          projectsToImport = data;
        } else if (data && Array.isArray(data.projects)) {
          projectsToImport = data.projects;
        } else if (data && typeof data === 'object' && (data.id || data.tasks || data.name)) {
          projectsToImport = [data];
        }

        if (projectsToImport.length > 0) {
          const imported = mergeProjects(projectsToImport);
          const totalTasks = imported.reduce((acc, p) => acc + (p.tasks?.length || 0), 0);
          const firstId = imported[0]?.id;
          if (firstId) {
            setActiveProjectId(firstId);
            setActiveTab('workspace');
          }
          showNotification(
            'success',
            `Imported ${imported.length} project(s) and ${totalTasks} translation(s). Saving to cloud...`
          );
        } else {
          showNotification('error', 'No valid projects found in this JSON file.');
        }

        if (data && Array.isArray(data.chatMessages)) {
          try {
            const existingMessages = JSON.parse(localStorage.getItem('ttool_chat_messages') || '[]');
            const mergedMessages = [...existingMessages];
            data.chatMessages.forEach((msg: any) => {
              if (msg && !mergedMessages.some((m: any) => m.id === msg.id)) {
                mergedMessages.push(msg);
              }
            });
            localStorage.setItem('ttool_chat_messages', JSON.stringify(mergedMessages));
            window.dispatchEvent(new Event('ttool_chat_updated'));
          } catch {
            // Ignore chat storage quota issues
          }
        }
      } catch (err) {
        console.error('Import data error:', err);
        showNotification('error', 'Failed to import data. Please select a valid JSON backup file.');
      }
    };
    reader.onerror = () => {
      showNotification('error', 'Could not read the selected file. Please try again.');
    };
    reader.readAsText(file);
    event.target.value = '';
  };

  const activeProject = projects.find(p => p.id === activeProjectId);

  const sortActiveProjectGlossary = () => {
    if (activeProject) {
      const sortedGlossary = sortGlossaryAlphabetically(activeProject.glossary);
      updateProject({ ...activeProject, glossary: sortedGlossary });
    }
  };

  const handleTabChange = (tab: 'workspace' | 'settings') => {
    if (tab === 'workspace') {
      if (!activeProject?.name.trim() || !activeProject?.dialect) {
        showNotification('info', 'Please fill in the Project Name and Target Language before continuing.');
        return;
      }
    }
    if (activeTab === 'settings' && tab !== 'settings') {
      sortActiveProjectGlossary();
    }
    setActiveTab(tab);
  };

  const handleProjectSelect = (id: string) => {
    const projectToSelect = projects.find(p => p.id === id);
    if (activeTab === 'workspace') {
      if (!projectToSelect?.name.trim() || !projectToSelect?.dialect) {
        setActiveTab('settings');
      }
    }
    if (activeTab === 'settings') {
      sortActiveProjectGlossary();
    }
    setActiveProjectId(id);
  };

  const handleAddProject = (project: Project) => {
    addProject(project);
    setActiveProjectId(project.id);
    setActiveTab('settings');
  };

  const handleCreateFirstProject = () => {
    const newProject: Project = {
      id: Math.random().toString(36).substring(7),
      name: `Project ${projects.length + 1}`,
      description: '',
      dialect: 'es-ES',
      glossary: [],
      tasks: []
    };
    handleAddProject(newProject);
  };

  const handleDeleteProject = (id: string) => {
    deleteProject(id);
    setActiveProjectId(projects.find(p => p.id !== id)?.id || null);
    setActiveTab('workspace');
  };

  const handleTriggerNewTranslation = () => {
    const input = document.getElementById('hidden-file-upload') as HTMLInputElement | null;
    if (input) {
      input.click();
    } else {
      showNotification('error', 'Select or create a project before uploading a translation.');
    }
  };

  return (
    <div className="flex h-screen bg-slate-200 font-sans overflow-hidden">
      <div className={`transition-all duration-300 ease-in-out shrink-0 overflow-hidden ${isSidebarOpen ? 'w-64' : 'w-0'}`}>
        <Sidebar
          projects={projects}
          activeProjectId={activeProjectId}
          onSelectProject={handleProjectSelect}
          onAddProject={handleAddProject}
          onExportData={handleExportData}
          onImportData={handleImportData}
        />
      </div>
      
      <main className="flex-1 flex flex-col min-w-0 overflow-hidden relative">
        {notification && (
          <div
            className={`fixed top-4 right-4 z-50 max-w-md flex items-center gap-3 px-4 py-3 rounded-xl shadow-lg border text-sm font-medium ${
              notification.type === 'success'
                ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
                : notification.type === 'error'
                ? 'bg-rose-50 border-rose-200 text-rose-900'
                : 'bg-indigo-50 border-indigo-200 text-indigo-900'
            }`}
          >
            {notification.type === 'success' ? (
              <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
            ) : (
              <AlertCircle className={`w-4 h-4 shrink-0 ${notification.type === 'error' ? 'text-rose-600' : 'text-indigo-600'}`} />
            )}
            <span className="flex-1">{notification.message}</span>
            <button
              onClick={() => setNotification(null)}
              className="p-0.5 rounded hover:bg-black/5 transition-colors"
              aria-label="Close notification"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        )}

        {activeProject ? (
          <>
            <header className="bg-white border-b border-slate-200 px-6 py-4 flex items-center justify-between shrink-0">
              <div className="flex items-center gap-6">
                <button 
                  onClick={() => setIsSidebarOpen(!isSidebarOpen)}
                  className="p-2 -ml-2 text-slate-500 hover:text-slate-800 rounded-md hover:bg-slate-100 transition-colors"
                  title="Toggle Sidebar"
                >
                  <Menu className="w-5 h-5" />
                </button>
                <div className="flex items-center gap-6">
                  <button
                    onClick={() => handleTabChange('workspace')}
                    className={`flex items-center gap-2 text-sm font-medium pb-4 -mb-4 border-b-2 transition-colors ${
                      activeTab === 'workspace' ? 'border-indigo-600 text-indigo-600' : 'border-transparent text-slate-500 hover:text-slate-800'
                    }`}
                  >
                    <Languages className="w-4 h-4" /> Workspace
                  </button>
                  <button
                    onClick={() => handleTabChange('settings')}
                    className={`flex items-center gap-2 text-sm font-medium pb-4 -mb-4 border-b-2 transition-colors ${
                      activeTab === 'settings' ? 'border-indigo-600 text-indigo-600' : 'border-transparent text-slate-500 hover:text-slate-800'
                    }`}
                  >
                    <Settings className="w-4 h-4" /> Project Settings
                  </button>
                </div>
              </div>

              <button
                onClick={handleTriggerNewTranslation}
                className="flex items-center gap-2 px-4 py-2 bg-indigo-600 text-white rounded-md text-sm font-medium hover:bg-indigo-700 transition-colors shadow-sm"
              >
                <Upload className="w-4 h-4" /> New translation
              </button>
            </header>
            
            <div className="flex-1 overflow-hidden p-8">
              <TranslationWorkspace 
                key={activeProject.id}
                project={activeProject} 
                isHidden={activeTab !== 'workspace'}
                onUpdateProject={updateProject} 
                onUpdateProjectFunctional={updateProjectFunctional} 
                onTaskAdded={() => setActiveTab('workspace')}
              />
              {activeTab === 'settings' && (
                <ProjectSettings project={activeProject} onUpdate={updateProject} onDelete={handleDeleteProject} />
              )}
            </div>
          </>
        ) : (
          <div className="flex-1 flex flex-col items-center justify-center text-center p-8 relative">
            <div className="absolute top-4 left-4">
              <button 
                onClick={() => setIsSidebarOpen(!isSidebarOpen)}
                className="p-2 text-slate-500 hover:text-slate-800 rounded-md hover:bg-slate-300 transition-colors"
                title="Toggle Sidebar"
              >
                <Menu className="w-5 h-5" />
              </button>
            </div>
            <ElevenLabsLogo className="w-16 h-16 text-slate-300 mb-4" />
            <h2 className="text-2xl font-bold text-slate-900 mb-2">Welcome to TTool</h2>
            <p className="text-slate-500 max-w-md mb-8">
              Create a new project to start translating and generating dubbing alternatives.
            </p>
            <button
              onClick={handleCreateFirstProject}
              className="flex items-center gap-2 px-6 py-3 bg-indigo-600 text-white rounded-lg font-medium hover:bg-indigo-700 transition-colors shadow-sm"
            >
              <Plus className="w-5 h-5" />
              Create Project
            </button>
          </div>
        )}
      </main>
    </div>
  );
}
