import { useState, useEffect, useCallback } from 'react';
import { Project, TranslationRow, GlossaryTerm } from './types';

const STORAGE_KEY = 'dubbing_projects';

const INITIAL_PROJECTS: Project[] = [
  {
    id: 'demo-dubbing-project',
    name: 'Doblaje IA Pro - Demo Video',
    description: 'Transcripción y doblaje sincronizado de video explicativo de finanzas y negocios',
    dialect: 'es-ES',
    glossary: [
      { id: 'g1', source: 'momentum', target: 'impulso / inercia', notes: 'Mantener sensación de velocidad' },
      { id: 'g2', source: 'counterintuitive', target: 'contradictorio', notes: 'Alternativa: poco intuitivo' },
      { id: 'g3', source: 'friction', target: 'fricción / resistencia', notes: 'Dificultad percibida por el usuario' },
      { id: 'g4', source: 'offer', target: 'oferta / propuesta', notes: 'Propuesta de valor o producto' },
    ],
    tasks: [
      {
        id: 'task-prueba-1',
        name: 'Prueba 1 - Video Script',
        createdAt: new Date().toISOString(),
        videoFileName: 'prueba 1.mp4',
        videoFileSize: 9.9 * 1024 * 1024,
        rows: [
          {
            id: 'row-1',
            speaker: 'Speaker 1',
            timeSource: '00:00:00 - 00:00:03',
            transcription: 'Your first point here is: make money easy,',
            timeDub: '00:00:00 - 00:00:03',
            translation: 'Tu primer punto aquí es: «haz que ganar dinero sea fácil»,',
            alternatives: [
              { text: 'Tu primer punto aquí es: «haz que ganar dinero sea fácil»,', label: 'Precisa', rationale: 'Traducción natural con comillas angulares' },
              { text: 'Lo primero que planteas es: haz dinero de forma sencilla,', label: 'Rítmica', rationale: 'Mejor ajuste silábico a la voz original' },
              { text: 'Tu primera clave: que ganar pasta no cueste trabajo,', label: 'Coloquial', rationale: 'Registro informal peninsular' }
            ]
          },
          {
            id: 'row-2',
            speaker: 'Speaker 1',
            timeSource: '00:00:03 - 00:00:07',
            transcription: 'which sounds counterintuitive because most people think making money is hard.',
            timeDub: '00:00:03 - 00:00:07',
            translation: 'lo cual suena contradictorio porque la mayoría piensa que ganar dinero es difícil.',
            alternatives: [
              { text: 'lo cual suena contradictorio porque la mayoría piensa que ganar dinero es difícil.', label: 'Precisa', rationale: 'Mantiene término de glosario "contradictorio"' },
              { text: 'algo que choca, ya que casi todo el mundo cree que generar ingresos cuesta la vida.', label: 'Expresiva', rationale: 'Mayor énfasis dramático' },
              { text: 'lo que resulta poco intuitivo, pues se suele pensar que lucrarse es complicadísimo.', label: 'Formal', rationale: 'Registro profesional' }
            ]
          },
          {
            id: 'row-3',
            speaker: 'Speaker 2',
            timeSource: '00:00:07 - 00:00:12',
            transcription: 'Exactly. The friction is what stops 90% of beginners before they even launch.',
            timeDub: '00:00:07 - 00:00:12',
            translation: 'Exacto. La fricción es lo que detiene al 90% de los principiantes antes de empezar.',
            alternatives: [
              { text: 'Exacto. La fricción es lo que detiene al 90% de los principiantes antes de empezar.', label: 'Directa', rationale: 'Sincronización exacta con pausa verbal' },
              { text: 'Tal cual. Es esa fricción la que frena al noventa por ciento antes de arrancar.', label: 'Rítmica', rationale: 'Cadencia fluida con fonemas labiales coincidentes' }
            ]
          },
          {
            id: 'row-4',
            speaker: 'Speaker 2',
            timeSource: '00:00:12 - 00:00:17',
            transcription: 'If you simplify the offer and the distribution channel, momentum builds rapidly.',
            timeDub: '00:00:12 - 00:00:17',
            translation: 'Si simplificas la oferta y el canal de distribución, el impulso crece con rapidez.',
            alternatives: [
              { text: 'Si simplificas la oferta y el canal de distribución, el impulso crece con rapidez.', label: 'Glosario', rationale: 'Respeta términos "oferta" e "impulso"' },
              { text: 'Al hacer más simple la propuesta y el canal, la inercia positiva se dispara.', label: 'Dinámica', rationale: 'Terminología empresarial moderna' }
            ]
          },
          {
            id: 'row-5',
            speaker: 'Speaker 1',
            timeSource: '00:00:17 - 00:00:22',
            transcription: "So let's break down the three actionable steps anyone can execute this week.",
            timeDub: '00:00:17 - 00:00:22',
            translation: 'Así que desglosaremos los tres pasos prácticos que cualquiera puede aplicar esta semana.',
            alternatives: [
              { text: 'Así que desglosaremos los tres pasos prácticos que cualquiera puede aplicar esta semana.', label: 'Estándar', rationale: 'Tono cercano y directo' },
              { text: 'Veamos paso a paso estas tres acciones que cualquiera puede poner en marcha hoy mismo.', label: 'Rítmica', rationale: 'Optimizado para movimiento labial final' }
            ]
          }
        ]
      }
    ]
  }
];

export function useProjects() {
  const [projects, setProjects] = useState<Project[]>(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEY);
      if (saved) {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed) && parsed.length > 0) {
          return parsed;
        }
      }
    } catch (e) {
      console.error('Error loading projects from storage:', e);
    }
    return INITIAL_PROJECTS;
  });

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(projects));
    } catch (e) {
      console.error('Error saving projects to storage:', e);
    }
  }, [projects]);

  const addProject = useCallback((project: Project) => {
    setProjects(prev => [project, ...prev]);
  }, []);

  const updateProject = useCallback((updatedProject: Project) => {
    setProjects(prev => prev.map(p => p.id === updatedProject.id ? updatedProject : p));
  }, []);

  const updateProjectFunctional = useCallback((updater: (prev: Project[]) => Project[]) => {
    setProjects(prev => updater(prev));
  }, []);

  const deleteProject = useCallback((id: string) => {
    setProjects(prev => prev.filter(p => p.id !== id));
  }, []);

  const mergeProjects = useCallback((newProjects: Project[]) => {
    setProjects(prev => {
      const map = new Map<string, Project>();
      prev.forEach(p => map.set(p.id, p));
      newProjects.forEach(p => map.set(p.id, p));
      return Array.from(map.values());
    });
  }, []);

  return {
    projects,
    addProject,
    updateProject,
    updateProjectFunctional,
    deleteProject,
    mergeProjects,
  };
}
