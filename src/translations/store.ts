import { useState, useEffect, useRef } from 'react';
import { v4 as uuidv4 } from 'uuid';
import { Project, TranslationTask, TranslationRow, GlossaryTerm } from './types';
import { auth, onAuthStateChanged } from '../lib/firebase';
import {
  saveTranslationsToCloud,
  subscribeTranslationsCloud,
  flushPendingTranslationsSync,
  getCanonicalProjectsJson,
} from '../lib/cloudSync';

function normalizeRow(row: any): TranslationRow {
  return {
    id: String(row?.id || uuidv4()),
    original: String(row?.original ?? row?.transcription ?? ''),
    speaker: row?.speaker ? String(row.speaker) : undefined,
    timeSource: row?.timeSource ? String(row.timeSource) : undefined,
    timeDub: row?.timeDub ? String(row.timeDub) : undefined,
    currentTranslation: String(row?.currentTranslation ?? row?.translation ?? ''),
    option1: row?.option1 || undefined,
    option2: row?.option2 || undefined,
    option3: row?.option3 || undefined,
    finalTranslation: String(row?.finalTranslation ?? row?.currentTranslation ?? row?.translation ?? ''),
    isTranslating: false,
    isCopied: Boolean(row?.isCopied),
  };
}

function normalizeTask(task: any): TranslationTask {
  return {
    id: String(task?.id || uuidv4()),
    name: String(task?.name || 'Untitled Translation'),
    customName: task?.customName ? String(task.customName) : undefined,
    createdAt: typeof task?.createdAt === 'number' ? task.createdAt : Date.now(),
    rows: Array.isArray(task?.rows) ? task.rows.map(normalizeRow) : [],
  };
}

function normalizeGlossaryTerm(term: any): GlossaryTerm {
  return {
    id: String(term?.id || uuidv4()),
    english: String(term?.english || ''),
    spanish: String(term?.spanish || ''),
  };
}

export function normalizeProject(project: any): Project {
  return {
    id: String(project?.id || uuidv4()),
    name: String(project?.name || ''),
    description: String(project?.description || ''),
    dialect: (project?.dialect ? String(project.dialect) : 'es-ES') as Project['dialect'],
    glossary: Array.isArray(project?.glossary)
      ? project.glossary.filter((g: any) => g && (g.english || g.spanish)).map(normalizeGlossaryTerm)
      : [],
    tasks: Array.isArray(project?.tasks) ? project.tasks.map(normalizeTask) : [],
  };
}

export function useProjects() {
  const [projects, setProjects] = useState<Project[]>(() => {
    const saved = localStorage.getItem('dubbing_projects');
    if (saved) {
      try {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed)) {
          return parsed.filter(Boolean).map(normalizeProject);
        }
      } catch (e) {
        console.warn('Could not parse local dubbing_projects:', e);
      }
    }
    return [];
  });

  const isRemoteUpdate = useRef(false);
  const lastSavedCanonical = useRef<string>('');
  const hasUserMutated = useRef(false);
  const saveImmediateNext = useRef(false);

  // Subscribe to cloud changes when authenticated
  useEffect(() => {
    let unsubscribeSnapshot: (() => void) | null = null;

    const unsubscribeAuth = onAuthStateChanged(auth, (user) => {
      if (unsubscribeSnapshot) {
        unsubscribeSnapshot();
        unsubscribeSnapshot = null;
      }

      if (user) {
        unsubscribeSnapshot = subscribeTranslationsCloud(user.uid, (cloudProjects) => {
          const normalized = cloudProjects.map(normalizeProject);
          const canonical = getCanonicalProjectsJson(normalized);

          if (canonical !== lastSavedCanonical.current) {
            isRemoteUpdate.current = true;
            lastSavedCanonical.current = canonical;
            setProjects(normalized);
          }
        });
      }
    });

    const handleBeforeUnload = () => {
      flushPendingTranslationsSync();
    };
    window.addEventListener('beforeunload', handleBeforeUnload);

    return () => {
      window.removeEventListener('beforeunload', handleBeforeUnload);
      flushPendingTranslationsSync();
      unsubscribeAuth();
      if (unsubscribeSnapshot) unsubscribeSnapshot();
    };
  }, []);

  // Persist changes locally and to cloud automatically
  useEffect(() => {
    try {
      localStorage.setItem('dubbing_projects', JSON.stringify(projects));
    } catch (e) {
      console.warn('Could not persist projects to localStorage (possibly quota exceeded):', e);
    }

    const canonical = getCanonicalProjectsJson(projects);

    // Skip cloud write if this state update came from an incoming cloud load/snapshot
    if (isRemoteUpdate.current) {
      isRemoteUpdate.current = false;
      lastSavedCanonical.current = canonical;
      return;
    }

    // CRITICAL: NEVER overwrite cloud with initial local state on new device mount
    if (!hasUserMutated.current) {
      return;
    }

    // Skip cloud write if canonical content is unchanged (e.g. only isTranslating/isCopied toggled)
    if (canonical === lastSavedCanonical.current) {
      saveImmediateNext.current = false;
      return;
    }

    lastSavedCanonical.current = canonical;
    const immediate = saveImmediateNext.current;
    saveImmediateNext.current = false;

    if (auth.currentUser) {
      saveTranslationsToCloud(auth.currentUser.uid, projects, { immediate });
    }
  }, [projects]);

  const addProject = (project: Project) => {
    hasUserMutated.current = true;
    const normalized = normalizeProject(project);
    setProjects(prev => [...prev, normalized]);
  };

  const updateProject = (updated: Project) => {
    hasUserMutated.current = true;
    setProjects(prev => prev.map(p => (p.id === updated.id ? updated : p)));
  };

  const updateProjectFunctional = (id: string, updater: (p: Project) => Project) => {
    hasUserMutated.current = true;
    setProjects(prev => prev.map(p => (p.id === id ? updater(p) : p)));
  };

  const deleteProject = (id: string) => {
    hasUserMutated.current = true;
    saveImmediateNext.current = true;
    setProjects(prev => prev.filter(p => p.id !== id));
  };

  const mergeProjects = (rawImportedProjects: any[]): Project[] => {
    const normalizedImported = rawImportedProjects
      .filter(p => p && typeof p === 'object')
      .map(normalizeProject);

    if (normalizedImported.length === 0) return [];

    hasUserMutated.current = true;
    saveImmediateNext.current = true;

    setProjects(prev => {
      const newProjects = [...prev];

      normalizedImported.forEach(importedProject => {
        const existingIndex = newProjects.findIndex(p => p.id === importedProject.id);
        if (existingIndex === -1) {
          newProjects.push(importedProject);
        } else {
          const existingProject = newProjects[existingIndex];

          // Merge tasks
          const mergedTasks = [...(existingProject.tasks || [])];
          importedProject.tasks.forEach(importedTask => {
            const existingTaskIndex = mergedTasks.findIndex(t => t.id === importedTask.id);
            if (existingTaskIndex === -1) {
              mergedTasks.push(importedTask);
            } else {
              const existingTask = mergedTasks[existingTaskIndex];
              const mergedRows = [...(existingTask.rows || [])];
              importedTask.rows.forEach(importedRow => {
                const existingRowIdx = mergedRows.findIndex(r => r.id === importedRow.id);
                if (existingRowIdx === -1) {
                  mergedRows.push(importedRow);
                } else {
                  const cur = mergedRows[existingRowIdx];
                  mergedRows[existingRowIdx] = {
                    ...cur,
                    option1: cur.option1 || importedRow.option1,
                    option2: cur.option2 || importedRow.option2,
                    option3: cur.option3 || importedRow.option3,
                    finalTranslation: cur.finalTranslation || importedRow.finalTranslation,
                  };
                }
              });
              mergedTasks[existingTaskIndex] = {
                ...existingTask,
                customName: existingTask.customName || importedTask.customName,
                rows: mergedRows,
              };
            }
          });

          // Merge glossary
          const mergedGlossary = [...(existingProject.glossary || [])];
          importedProject.glossary.forEach(importedTerm => {
            if (
              !mergedGlossary.some(
                g =>
                  g.id === importedTerm.id ||
                  (g.english && importedTerm.english && g.english.toLowerCase() === importedTerm.english.toLowerCase())
              )
            ) {
              mergedGlossary.push(importedTerm);
            }
          });

          newProjects[existingIndex] = {
            ...existingProject,
            name: existingProject.name || importedProject.name,
            description: existingProject.description || importedProject.description,
            dialect: existingProject.dialect || importedProject.dialect,
            tasks: mergedTasks,
            glossary: mergedGlossary,
          };
        }
      });

      return newProjects;
    });

    return normalizedImported;
  };

  return { projects, addProject, updateProject, updateProjectFunctional, deleteProject, mergeProjects };
}
