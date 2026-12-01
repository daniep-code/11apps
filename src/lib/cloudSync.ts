import { 
  doc, 
  getDoc, 
  setDoc, 
  deleteDoc, 
  collection, 
  getDocs, 
  onSnapshot 
} from 'firebase/firestore';
import { auth, db } from './firebase';

export enum OperationType {
  CREATE = 'create',
  UPDATE = 'update',
  DELETE = 'delete',
  LIST = 'list',
  GET = 'get',
  WRITE = 'write',
}

export interface FirestoreErrorInfo {
  error: string;
  operationType: OperationType;
  path: string | null;
  authInfo: {
    userId?: string | null;
    email?: string | null;
    emailVerified?: boolean | null;
    isAnonymous?: boolean | null;
    tenantId?: string | null;
    providerInfo?: {
      providerId?: string | null;
      email?: string | null;
    }[];
  };
}

export function logFirestoreError(error: unknown, operationType: OperationType, path: string | null): FirestoreErrorInfo {
  const message = error instanceof Error ? error.message : String(error);
  const errInfo: FirestoreErrorInfo = {
    error: message,
    authInfo: {
      userId: auth.currentUser?.uid,
      email: auth.currentUser?.email,
      emailVerified: auth.currentUser?.emailVerified,
      isAnonymous: auth.currentUser?.isAnonymous,
      tenantId: auth.currentUser?.tenantId,
      providerInfo: auth.currentUser?.providerData?.map(provider => ({
        providerId: provider.providerId,
        email: provider.email,
      })) || []
    },
    operationType,
    path
  };
  const isPermissionError =
    message.includes('Missing or insufficient permissions') ||
    message.includes('permission-denied');
  if (isPermissionError) {
    console.error('Firestore Error:', JSON.stringify(errInfo));
  } else {
    console.warn('[CloudSync] Firestore notice:', operationType, path, message);
  }
  return errInfo;
}

export interface CloudIncomesPayload {
  jobs: any[];
  notes: any[];
  monthlyGoals: Record<string, number>;
  city: string;
  allocationsByMonth: Record<string, any[]>;
  updatedAt: string;
}

// Timeout wrapper so cloud writes NEVER freeze or hang indefinitely
const withTimeout = <T>(promise: Promise<T>, ms = 12000): Promise<T> => {
  return Promise.race([
    promise,
    new Promise<T>((_, reject) => 
      setTimeout(() => reject(new Error('Cloud operation timed out')), ms)
    )
  ]);
};

// Deep sanitize to prevent Firestore "Unsupported field value: undefined" errors
export function sanitizeForFirestore<T>(data: T): T {
  if (data === undefined) return null as any;
  return JSON.parse(JSON.stringify(data, (_key, value) => {
    return value === undefined ? null : value;
  }));
}

// Utility to read all local allocations from localStorage
export const getAllLocalAllocations = (): Record<string, any[]> => {
  const result: Record<string, any[]> = {};
  try {
    for (let i = 0; i < localStorage.length; i++) {
      const key = localStorage.key(i);
      if (key && key.startsWith('incomeTracker_allocations_')) {
        const val = localStorage.getItem(key);
        if (val) {
          result[key] = JSON.parse(val);
        }
      }
    }
  } catch (err) {
    console.error('Error reading local allocations', err);
  }
  return result;
};

// Circuit Breaker for Quota Exceeded (resource-exhausted)
let isQuotaBlocked = false;

function checkAndHandleQuotaError(err: any): boolean {
  if (
    err?.code === 'resource-exhausted' ||
    err?.message?.includes('Quota limit exceeded') ||
    err?.message?.includes('resource-exhausted')
  ) {
    console.warn('[CloudSync] Firestore daily quota reached. Operating in local mode.');
    isQuotaBlocked = true;
    setSyncStatus('quota-exceeded');
    return true;
  }
  return false;
}

// Helper to notify sync status
export type SyncStatus = 'synced' | 'saving' | 'error' | 'quota-exceeded';
let currentSyncStatus: SyncStatus = 'synced';
let safetyTimer: any = null;
const syncListeners = new Set<(status: SyncStatus) => void>();

export const getSyncStatus = () => currentSyncStatus;

export const onSyncStatusChange = (cb: (status: SyncStatus) => void) => {
  syncListeners.add(cb);
  cb(currentSyncStatus);
  return () => {
    syncListeners.delete(cb);
  };
};

const setSyncStatus = (status: SyncStatus) => {
  currentSyncStatus = status;
  if (safetyTimer) clearTimeout(safetyTimer);

  // Guarantee UI never remains stuck on 'saving'
  if (status === 'saving') {
    safetyTimer = setTimeout(() => {
      if (currentSyncStatus === 'saving') {
        setSyncStatus(isQuotaBlocked ? 'quota-exceeded' : 'synced');
      }
    }, 25000);
  }

  syncListeners.forEach(cb => cb(status));
};

// Debounce timer maps
const timers: Record<string, any> = {};

// ============================================================================
// TRANSLATIONS CANONICALIZATION & SUBCOLLECTION SYNC (v2)
// Stores project metadata in /users/{uid}/translations/{projectId}
// and each task in /users/{uid}/translations/{projectId}/tasks/{taskId}
// so individual documents stay small (< 1MB) and never trigger mid-write clobbering.
// ============================================================================

function stripRowTransientFields(row: any) {
  return {
    id: String(row?.id || ''),
    original: String(row?.original || ''),
    speaker: row?.speaker ? String(row.speaker) : '',
    timeSource: row?.timeSource ? String(row.timeSource) : '',
    timeDub: row?.timeDub ? String(row.timeDub) : '',
    currentTranslation: String(row?.currentTranslation || ''),
    option1: row?.option1 ?? null,
    option2: row?.option2 ?? null,
    option3: row?.option3 ?? null,
    finalTranslation: String(row?.finalTranslation || ''),
  };
}

function canonicalizeTask(task: any) {
  return {
    id: String(task?.id || ''),
    name: String(task?.name || 'Untitled'),
    customName: task?.customName ? String(task.customName) : null,
    createdAt: typeof task?.createdAt === 'number' ? task.createdAt : 0,
    rows: Array.isArray(task?.rows) ? task.rows.map(stripRowTransientFields) : [],
  };
}

function canonicalizeProjectMeta(project: any) {
  const tasks = Array.isArray(project?.tasks) ? project.tasks : [];
  return {
    id: String(project?.id || ''),
    name: String(project?.name || ''),
    description: String(project?.description || ''),
    dialect: String(project?.dialect || 'es-ES'),
    glossary: Array.isArray(project?.glossary)
      ? project.glossary.map((g: any) => ({
          id: String(g?.id || ''),
          english: String(g?.english || ''),
          spanish: String(g?.spanish || ''),
        }))
      : [],
    taskIds: tasks.map((t: any) => String(t?.id || '')).filter(Boolean),
  };
}

export function getCanonicalProjectsJson(projects: any[]): string {
  const normalized = (Array.isArray(projects) ? projects : [])
    .filter(p => p && p.id)
    .map(p => ({
      ...canonicalizeProjectMeta(p),
      tasks: (Array.isArray(p.tasks) ? p.tasks : [])
        .filter((t: any) => t && t.id)
        .map(canonicalizeTask),
    }));
  return JSON.stringify(normalized);
}

// Per-entity sync state to perform minimal dirty-only writes & prevent echo loops
let syncedUserId: string | null = null;
let syncedProjectMetaMap = new Map<string, string>(); // projectId -> canonical meta JSON
let syncedTaskMap = new Map<string, Map<string, string>>(); // projectId -> (taskId -> canonical task JSON)
let syncedProjectUpdatedAt = new Map<string, string>(); // projectId -> updatedAt string
let migratedProjectIds = new Set<string>(); // projects confirmed stored with storageVersion: 2

let isWritingTranslations = false;
let lastLocalTranslationWriteAt = 0;
let pendingTranslationPayload: { userId: string; projects: any[] } | null = null;
let queuedTranslationPayload: { userId: string; projects: any[]; forceAll?: boolean } | null = null;

function resetTranslationSyncState(userId: string | null) {
  if (syncedUserId === userId) return;
  syncedUserId = userId;
  syncedProjectMetaMap = new Map();
  syncedTaskMap = new Map();
  syncedProjectUpdatedAt = new Map();
  migratedProjectIds = new Set();
  pendingTranslationPayload = null;
  queuedTranslationPayload = null;
}

async function runTranslationSyncBatch(
  userId: string,
  projects: any[],
  forceAll = false
): Promise<boolean> {
  if (!userId || isQuotaBlocked) return false;
  resetTranslationSyncState(userId);

  if (isWritingTranslations) {
    queuedTranslationPayload = {
      userId,
      projects,
      forceAll: forceAll || queuedTranslationPayload?.forceAll,
    };
    return true;
  }

  isWritingTranslations = true;
  setSyncStatus('saving');
  let hadError = false;

  try {
    const validProjects = (Array.isArray(projects) ? projects : []).filter(p => p && p.id);
    const currentProjectIds = new Set<string>();

    for (const p of validProjects) {
      const projectId = String(p.id);
      currentProjectIds.add(projectId);

      const cleanMeta = canonicalizeProjectMeta(p);
      const metaJson = JSON.stringify(cleanMeta);
      const tasks = (Array.isArray(p.tasks) ? p.tasks : []).filter((t: any) => t && t.id);

      const isAlreadyMigrated = migratedProjectIds.has(projectId);
      const prevTaskHashes = syncedTaskMap.get(projectId) || new Map<string, string>();
      const nextTaskHashes = new Map<string, string>(prevTaskHashes);
      const currentTaskIds = new Set<string>();

      let projectHasTaskChanges = false;
      const now = new Date().toISOString();

      // 1. Write only new/modified tasks (or all tasks if migrating from v1 or forceAll)
      const tasksToWrite: Array<{ taskId: string; taskObj: any; taskJson: string }> = [];
      for (const t of tasks) {
        const taskId = String(t.id);
        currentTaskIds.add(taskId);
        const cleanTask = canonicalizeTask(t);
        const taskJson = JSON.stringify(cleanTask);

        if (forceAll || !isAlreadyMigrated || prevTaskHashes.get(taskId) !== taskJson) {
          tasksToWrite.push({ taskId, taskObj: cleanTask, taskJson });
        }
      }

      // Write tasks in small parallel batches of 5 for speed without overwhelming Firestore
      for (let i = 0; i < tasksToWrite.length; i += 5) {
        const batch = tasksToWrite.slice(i, i + 5);
        await Promise.all(
          batch.map(async ({ taskId, taskObj, taskJson }) => {
            const taskPath = `users/${userId}/translations/${projectId}/tasks/${taskId}`;
            try {
              const taskRef = doc(db, 'users', userId, 'translations', projectId, 'tasks', taskId);
              await withTimeout(
                setDoc(taskRef, sanitizeForFirestore({ ...taskObj, updatedAt: now })),
                15000
              );
              nextTaskHashes.set(taskId, taskJson);
              projectHasTaskChanges = true;
            } catch (err: any) {
              if (checkAndHandleQuotaError(err)) throw err;
              logFirestoreError(err, OperationType.WRITE, taskPath);
              hadError = true;
            }
          })
        );
      }

      // 2. Delete tasks removed from this project
      for (const oldTaskId of Array.from(prevTaskHashes.keys())) {
        if (!currentTaskIds.has(oldTaskId)) {
          const taskPath = `users/${userId}/translations/${projectId}/tasks/${oldTaskId}`;
          try {
            await withTimeout(
              deleteDoc(doc(db, 'users', userId, 'translations', projectId, 'tasks', oldTaskId)),
              10000
            );
            nextTaskHashes.delete(oldTaskId);
            projectHasTaskChanges = true;
          } catch (err: any) {
            if (checkAndHandleQuotaError(err)) throw err;
            logFirestoreError(err, OperationType.DELETE, taskPath);
            hadError = true;
          }
        }
      }

      syncedTaskMap.set(projectId, nextTaskHashes);

      // 3. Write project metadata doc only if meta changed, tasks changed, or migrating to v2
      const metaChanged = forceAll || !isAlreadyMigrated || syncedProjectMetaMap.get(projectId) !== metaJson;
      if (metaChanged || projectHasTaskChanges) {
        const projectPath = `users/${userId}/translations/${projectId}`;
        try {
          const projectRef = doc(db, 'users', userId, 'translations', projectId);
          await withTimeout(
            setDoc(
              projectRef,
              sanitizeForFirestore({
                ...cleanMeta,
                tasks: [], // Tasks live in subcollection in v2 to stay well under 1MB
                storageVersion: 2,
                updatedAt: now,
              })
            ),
            15000
          );
          syncedProjectMetaMap.set(projectId, metaJson);
          syncedProjectUpdatedAt.set(projectId, now);
          migratedProjectIds.add(projectId);
        } catch (err: any) {
          if (checkAndHandleQuotaError(err)) throw err;
          logFirestoreError(err, OperationType.WRITE, projectPath);
          hadError = true;
        }
      }
    }

    // 4. Delete projects removed locally (and their task subcollection docs)
    for (const oldProjectId of Array.from(syncedProjectMetaMap.keys())) {
      if (!currentProjectIds.has(oldProjectId)) {
        const projectPath = `users/${userId}/translations/${oldProjectId}`;
        try {
          const tasksCol = collection(db, 'users', userId, 'translations', oldProjectId, 'tasks');
          const taskSnap = await withTimeout(getDocs(tasksCol), 10000);
          await Promise.all(
            taskSnap.docs.map(d =>
              withTimeout(deleteDoc(d.ref), 10000).catch(() => {})
            )
          );
          await withTimeout(deleteDoc(doc(db, 'users', userId, 'translations', oldProjectId)), 10000);
          syncedProjectMetaMap.delete(oldProjectId);
          syncedTaskMap.delete(oldProjectId);
          syncedProjectUpdatedAt.delete(oldProjectId);
          migratedProjectIds.delete(oldProjectId);
        } catch (err: any) {
          if (checkAndHandleQuotaError(err)) throw err;
          logFirestoreError(err, OperationType.DELETE, projectPath);
          hadError = true;
        }
      }
    }

    lastLocalTranslationWriteAt = Date.now();
    return !hadError;
  } catch (err: any) {
    if (!checkAndHandleQuotaError(err)) {
      console.warn('[CloudSync] Translations sync error:', err?.message || err);
      hadError = true;
    }
    return false;
  } finally {
    isWritingTranslations = false;
    lastLocalTranslationWriteAt = Date.now();

    if (queuedTranslationPayload && !isQuotaBlocked) {
      const next = queuedTranslationPayload;
      queuedTranslationPayload = null;
      void runTranslationSyncBatch(next.userId, next.projects, Boolean(next.forceAll));
    } else if (!isQuotaBlocked) {
      setSyncStatus(hadError ? 'error' : 'synced');
    }
  }
}

async function loadTranslationsFromCloud(userId: string): Promise<any[]> {
  resetTranslationSyncState(userId);
  const colPath = `users/${userId}/translations`;
  const colRef = collection(db, 'users', userId, 'translations');

  const snap = await withTimeout(getDocs(colRef), 15000);
  if (snap.empty) {
    return [];
  }

  const nextMetaMap = new Map<string, string>();
  const nextTaskMap = new Map<string, Map<string, string>>();
  const nextUpdatedAtMap = new Map<string, string>();
  const nextMigrated = new Set<string>();

  const loadedProjects = await Promise.all(
    snap.docs.map(async (projectDoc) => {
      const raw = projectDoc.data() as any;
      const projectId = String(raw?.id || projectDoc.id);
      const tasksCol = collection(db, 'users', userId, 'translations', projectId, 'tasks');

      let subTasks: any[] = [];
      try {
        const taskSnap = await withTimeout(getDocs(tasksCol), 15000);
        subTasks = taskSnap.docs.map(td => {
          const tdData = td.data() as any;
          return {
            ...tdData,
            id: String(tdData?.id || td.id),
          };
        });
      } catch (err: any) {
        if (checkAndHandleQuotaError(err)) throw err;
        logFirestoreError(err, OperationType.LIST, `${colPath}/${projectId}/tasks`);
      }

      // Combine subcollection tasks with any legacy v1 inline tasks
      const taskById = new Map<string, any>();
      const legacyTasks = Array.isArray(raw?.tasks) ? raw.tasks : [];
      for (const lt of legacyTasks) {
        if (lt && lt.id) {
          taskById.set(String(lt.id), lt);
        }
      }
      for (const st of subTasks) {
        if (st && st.id) {
          taskById.set(String(st.id), st);
        }
      }

      // Order tasks according to taskIds, then createdAt
      const orderedTasks: any[] = [];
      const seenTaskIds = new Set<string>();
      const taskIdsOrder = Array.isArray(raw?.taskIds) ? raw.taskIds : [];
      for (const tid of taskIdsOrder) {
        const key = String(tid);
        if (taskById.has(key) && !seenTaskIds.has(key)) {
          orderedTasks.push(taskById.get(key));
          seenTaskIds.add(key);
        }
      }
      const remaining = Array.from(taskById.values())
        .filter(t => !seenTaskIds.has(String(t.id)))
        .sort((a, b) => (Number(a?.createdAt) || 0) - (Number(b?.createdAt) || 0));
      orderedTasks.push(...remaining);

      const projectObj = {
        id: projectId,
        name: String(raw?.name || ''),
        description: String(raw?.description || ''),
        dialect: String(raw?.dialect || 'es-ES'),
        glossary: Array.isArray(raw?.glossary) ? raw.glossary : [],
        tasks: orderedTasks.map(t => ({
          id: String(t.id),
          name: String(t.name || 'Untitled'),
          ...(t.customName ? { customName: String(t.customName) } : {}),
          createdAt: typeof t.createdAt === 'number' ? t.createdAt : Date.now(),
          rows: Array.isArray(t.rows)
            ? t.rows.map((r: any) => ({
                ...r,
                isTranslating: false,
              }))
            : [],
        })),
      };

      const cleanMeta = canonicalizeProjectMeta(projectObj);
      nextMetaMap.set(projectId, JSON.stringify(cleanMeta));
      if (raw?.updatedAt) {
        nextUpdatedAtMap.set(projectId, String(raw.updatedAt));
      }
      if (raw?.storageVersion === 2 && legacyTasks.length === 0) {
        nextMigrated.add(projectId);
      }

      const taskHashMap = new Map<string, string>();
      for (const t of projectObj.tasks) {
        taskHashMap.set(t.id, JSON.stringify(canonicalizeTask(t)));
      }
      nextTaskMap.set(projectId, taskHashMap);

      return projectObj;
    })
  );

  syncedProjectMetaMap = nextMetaMap;
  syncedTaskMap = nextTaskMap;
  syncedProjectUpdatedAt = nextUpdatedAtMap;
  migratedProjectIds = nextMigrated;

  return loadedProjects;
}

export const flushPendingTranslationsSync = () => {
  if (!pendingTranslationPayload || isQuotaBlocked) return;
  const payload = pendingTranslationPayload;
  pendingTranslationPayload = null;
  if (timers[`trans_${payload.userId}`]) {
    clearTimeout(timers[`trans_${payload.userId}`]);
    delete timers[`trans_${payload.userId}`];
  }
  void runTranslationSyncBatch(payload.userId, payload.projects, false);
};

export const saveTranslationsToCloud = (
  userId: string,
  projects: any[],
  options?: { immediate?: boolean }
) => {
  if (!userId || isQuotaBlocked) return;

  if (timers[`trans_${userId}`]) {
    clearTimeout(timers[`trans_${userId}`]);
    delete timers[`trans_${userId}`];
  }

  if (options?.immediate) {
    pendingTranslationPayload = null;
    void runTranslationSyncBatch(userId, projects, false);
    return;
  }

  pendingTranslationPayload = { userId, projects };
  timers[`trans_${userId}`] = setTimeout(() => {
    delete timers[`trans_${userId}`];
    const payload = pendingTranslationPayload;
    pendingTranslationPayload = null;
    if (payload) {
      void runTranslationSyncBatch(payload.userId, payload.projects, false);
    }
  }, 1500);
};

export const subscribeTranslationsCloud = (
  userId: string,
  onData: (projects: any[]) => void
) => {
  if (!userId) return () => {};
  resetTranslationSyncState(userId);

  let isCancelled = false;
  let initialLoadCompleted = false;
  const colPath = `users/${userId}/translations`;
  const colRef = collection(db, 'users', userId, 'translations');

  // 1. Initial clean load from Firestore (projects + tasks subcollections)
  loadTranslationsFromCloud(userId)
    .then((cloudProjects) => {
      initialLoadCompleted = true;
      if (isCancelled) return;
      // Do not clobber if the user already started editing/importing before initial fetch returned
      if (isWritingTranslations || pendingTranslationPayload !== null) {
        return;
      }
      if (cloudProjects.length > 0) {
        try {
          localStorage.setItem('dubbing_projects', JSON.stringify(cloudProjects));
        } catch (e) {
          console.warn('localStorage cache skipped (quota or unavailable):', e);
        }
        onData(cloudProjects);
      }
      setSyncStatus('synced');
    })
    .catch((err) => {
      initialLoadCompleted = true;
      if (!checkAndHandleQuotaError(err)) {
        logFirestoreError(err, OperationType.LIST, colPath);
        setSyncStatus('synced');
      }
    });

  // 2. Real-time listener ONLY for remote changes from OTHER devices
  const unsubscribe = onSnapshot(
    colRef,
    async (snapshot) => {
      if (isCancelled || !initialLoadCompleted) return;

      // CRITICAL: Never react to our own local optimistic writes or mid-save snapshots
      if (snapshot.metadata.hasPendingWrites) return;
      if (
        isWritingTranslations ||
        pendingTranslationPayload !== null ||
        queuedTranslationPayload !== null ||
        Date.now() - lastLocalTranslationWriteAt < 3500
      ) {
        return;
      }

      // Check if remote collection actually differs from what we last synced/loaded
      const remoteDocs = snapshot.docs;
      if (remoteDocs.length === 0 && syncedProjectUpdatedAt.size === 0) {
        return;
      }

      let hasRemoteDiff = remoteDocs.length !== syncedProjectUpdatedAt.size;
      if (!hasRemoteDiff) {
        for (const d of remoteDocs) {
          const raw = d.data() as any;
          const pid = String(raw?.id || d.id);
          const remoteUpdatedAt = String(raw?.updatedAt || '');
          if (!syncedProjectUpdatedAt.has(pid) || syncedProjectUpdatedAt.get(pid) !== remoteUpdatedAt) {
            hasRemoteDiff = true;
            break;
          }
        }
      }

      if (!hasRemoteDiff) {
        return;
      }

      try {
        const cloudProjects = await loadTranslationsFromCloud(userId);
        if (isCancelled || isWritingTranslations || pendingTranslationPayload !== null) return;
        try {
          localStorage.setItem('dubbing_projects', JSON.stringify(cloudProjects));
        } catch (e) {
          console.warn('localStorage cache skipped (quota or unavailable):', e);
        }
        onData(cloudProjects);
        setSyncStatus('synced');
      } catch (err) {
        if (!checkAndHandleQuotaError(err)) {
          logFirestoreError(err, OperationType.LIST, colPath);
        }
      }
    },
    (err) => {
      if (!checkAndHandleQuotaError(err)) {
        logFirestoreError(err, OperationType.LIST, colPath);
        setSyncStatus('synced');
      }
    }
  );

  return () => {
    isCancelled = true;
    unsubscribe();
  };
};

// ============================================================================
// MANUAL FULL PUSH & INCOMES SYNC
// ============================================================================

export const pushAllLocalDataToCloud = async (userId: string) => {
  if (!userId || isQuotaBlocked) return false;
  setSyncStatus('saving');

  try {
    // 1. Incomes
    const localJobsStr = localStorage.getItem('incomeTracker_jobs');
    const localNotesStr = localStorage.getItem('incomeTracker_notes');
    const localGoalsStr = localStorage.getItem('incomeTracker_monthlyGoals');
    const localCityStr = localStorage.getItem('incomeTracker_city');
    const localAllocations = getAllLocalAllocations();

    const localJobs = localJobsStr ? JSON.parse(localJobsStr) : [];
    const localNotes = localNotesStr ? JSON.parse(localNotesStr) : [];
    const localGoals = localGoalsStr ? JSON.parse(localGoalsStr) : {};
    const localCity = localCityStr ? JSON.parse(localCityStr) : '';

    if (localJobs.length > 0 || localNotes.length > 0 || Object.keys(localAllocations).length > 0) {
      const incomesRef = doc(db, 'users', userId, 'data', 'incomes');
      await withTimeout(setDoc(incomesRef, sanitizeForFirestore({
        jobs: localJobs,
        notes: localNotes,
        monthlyGoals: localGoals,
        city: localCity,
        allocationsByMonth: localAllocations,
        updatedAt: new Date().toISOString()
      }), { merge: true }), 10000);
    }

    // 2. Translations (v2 subcollection-safe push)
    const localProjectsStr = localStorage.getItem('dubbing_projects');
    if (localProjectsStr) {
      const localProjects = JSON.parse(localProjectsStr);
      if (Array.isArray(localProjects) && localProjects.length > 0) {
        await runTranslationSyncBatch(userId, localProjects, true);
      }
    }

    if (!isQuotaBlocked) {
      setSyncStatus('synced');
    }
    return true;
  } catch (err: any) {
    if (!checkAndHandleQuotaError(err)) {
      console.warn('pushAllLocalDataToCloud timed out or errored:', err?.message || err);
      setSyncStatus('error');
    }
    return false;
  }
};

export const saveIncomesToCloud = (
  userId: string, 
  data: { 
    jobs: any[]; 
    notes: any[]; 
    monthlyGoals: Record<string, number>; 
    city: string; 
    allocationsByMonth?: Record<string, any[]>; 
  }
) => {
  if (!userId || isQuotaBlocked) return;

  if (timers[`incomes_${userId}`]) {
    clearTimeout(timers[`incomes_${userId}`]);
  }

  timers[`incomes_${userId}`] = setTimeout(async () => {
    try {
      setSyncStatus('saving');
      const docRef = doc(db, 'users', userId, 'data', 'incomes');
      const serializedJobs = (data.jobs || []).map(j => ({
        ...j,
        date: j.date instanceof Date ? j.date.toISOString() : j.date
      }));
      const serializedNotes = (data.notes || []).map(n => ({
        ...n,
        date: n.date instanceof Date ? n.date.toISOString() : n.date
      }));

      const payload: Partial<CloudIncomesPayload> = {
        jobs: serializedJobs,
        notes: serializedNotes,
        monthlyGoals: data.monthlyGoals || {},
        city: data.city || '',
        updatedAt: new Date().toISOString()
      };

      if (data.allocationsByMonth) {
        payload.allocationsByMonth = data.allocationsByMonth;
      }

      await withTimeout(setDoc(docRef, sanitizeForFirestore(payload), { merge: true }), 10000);
      setSyncStatus('synced');
    } catch (err: any) {
      if (!checkAndHandleQuotaError(err)) {
        logFirestoreError(err, OperationType.WRITE, `users/${userId}/data/incomes`);
        setSyncStatus('synced');
      }
    }
  }, 1200);
};

export const saveMonthAllocationsToCloud = async (userId: string, monthKey: string, allocations: any[]) => {
  if (!userId || !monthKey || isQuotaBlocked) return;
  setSyncStatus('saving');
  try {
    const docRef = doc(db, 'users', userId, 'data', 'incomes');
    await withTimeout(setDoc(docRef, sanitizeForFirestore({
      allocationsByMonth: {
        [monthKey]: allocations
      },
      updatedAt: new Date().toISOString()
    }), { merge: true }), 10000);
    setSyncStatus('synced');
  } catch (err: any) {
    if (!checkAndHandleQuotaError(err)) {
      logFirestoreError(err, OperationType.WRITE, `users/${userId}/data/incomes`);
      setSyncStatus('synced');
    }
  }
};

export const subscribeIncomesCloud = (
  userId: string,
  onData: (data: {
    jobs: any[];
    notes: any[];
    monthlyGoals: Record<string, number>;
    city: string;
    allocationsByMonth: Record<string, any[]>;
  }) => void
) => {
  if (!userId) return () => {};

  const docRef = doc(db, 'users', userId, 'data', 'incomes');

  // Initial fetch with timeout
  withTimeout(getDoc(docRef), 10000).then(async (snap) => {
    if (snap.exists()) {
      const cloudData = snap.data() as CloudIncomesPayload;
      const parsedJobs = (cloudData.jobs || []).map(j => ({
        ...j,
        date: new Date(j.date),
        productionType: j.productionType || 'Regular'
      }));
      const parsedNotes = (cloudData.notes || []).map(n => ({
        ...n,
        date: new Date(n.date)
      }));

      try {
        localStorage.setItem('incomeTracker_jobs', JSON.stringify(parsedJobs));
        localStorage.setItem('incomeTracker_notes', JSON.stringify(parsedNotes));
        localStorage.setItem('incomeTracker_monthlyGoals', JSON.stringify(cloudData.monthlyGoals || {}));
        localStorage.setItem('incomeTracker_city', JSON.stringify(cloudData.city || ''));
        if (cloudData.allocationsByMonth) {
          Object.entries(cloudData.allocationsByMonth).forEach(([k, v]) => {
            localStorage.setItem(k, JSON.stringify(v));
          });
          window.dispatchEvent(new Event('allocations_updated'));
        }
      } catch (e) {
        console.error('Error caching cloud to localStorage', e);
      }

      onData({
        jobs: parsedJobs,
        notes: parsedNotes,
        monthlyGoals: cloudData.monthlyGoals || {},
        city: cloudData.city || '',
        allocationsByMonth: cloudData.allocationsByMonth || {}
      });
      setSyncStatus('synced');
      return;
    }
  }).catch(err => {
    if (!checkAndHandleQuotaError(err)) {
      logFirestoreError(err, OperationType.GET, `users/${userId}/data/incomes`);
    }
    setSyncStatus('synced');
  });

  // Real-time listener for live sync
  return onSnapshot(docRef, async (snapshot) => {
    if (snapshot.metadata.hasPendingWrites) return;
    if (snapshot.exists()) {
      const cloudData = snapshot.data() as CloudIncomesPayload;
      
      const parsedJobs = (cloudData.jobs || []).map(j => ({
        ...j,
        date: new Date(j.date),
        productionType: j.productionType || 'Regular'
      }));

      const parsedNotes = (cloudData.notes || []).map(n => ({
        ...n,
        date: new Date(n.date)
      }));

      // Avoid echo loop ONLY if ALL synced fields (jobs, notes, goals, city, allocations) are already identical
      const localSnapshot = JSON.stringify({
        jobs: localStorage.getItem('incomeTracker_jobs') || '[]',
        notes: localStorage.getItem('incomeTracker_notes') || '[]',
        monthlyGoals: localStorage.getItem('incomeTracker_monthlyGoals') || '{}',
        city: localStorage.getItem('incomeTracker_city') || '""',
        allocations: getAllLocalAllocations(),
      });
      const incomingAllocations = cloudData.allocationsByMonth || {};
      const mergedIncomingAllocations = {
        ...getAllLocalAllocations(),
        ...incomingAllocations,
      };
      const cloudSnapshot = JSON.stringify({
        jobs: JSON.stringify(parsedJobs),
        notes: JSON.stringify(parsedNotes),
        monthlyGoals: JSON.stringify(cloudData.monthlyGoals || {}),
        city: JSON.stringify(cloudData.city || ''),
        allocations: mergedIncomingAllocations,
      });

      if (localSnapshot === cloudSnapshot) {
        setSyncStatus('synced');
        return;
      }

      // Write to localStorage for offline cache
      try {
        localStorage.setItem('incomeTracker_jobs', JSON.stringify(parsedJobs));
        localStorage.setItem('incomeTracker_notes', JSON.stringify(parsedNotes));
        localStorage.setItem('incomeTracker_monthlyGoals', JSON.stringify(cloudData.monthlyGoals || {}));
        localStorage.setItem('incomeTracker_city', JSON.stringify(cloudData.city || ''));
        
        if (cloudData.allocationsByMonth) {
          Object.entries(cloudData.allocationsByMonth).forEach(([k, v]) => {
            localStorage.setItem(k, JSON.stringify(v));
          });
          window.dispatchEvent(new Event('allocations_updated'));
        }
      } catch (e) {
        console.error('Error syncing cloud to localStorage', e);
      }

      onData({
        jobs: parsedJobs,
        notes: parsedNotes,
        monthlyGoals: cloudData.monthlyGoals || {},
        city: cloudData.city || '',
        allocationsByMonth: cloudData.allocationsByMonth || {}
      });
      setSyncStatus('synced');
    }
  }, (err) => {
    if (!checkAndHandleQuotaError(err)) {
      logFirestoreError(err, OperationType.GET, `users/${userId}/data/incomes`);
      setSyncStatus('synced');
    }
  });
};
