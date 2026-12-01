import { authFetch } from '../../lib/authFetch';

export interface GeneratedAlternativeRow {
  id: string;
  option1: string;
  option2: string;
  option3: string;
}

export interface TranslationApiError extends Error {
  detail?: string;
  isQuota?: boolean;
  status?: number;
}

export async function generateAlternatives(
  rows: { id: string; original: string; current: string }[],
  projectContext: { description: string; dialect: string; glossary: { english: string; spanish: string }[] }
): Promise<GeneratedAlternativeRow[]> {
  try {
    const response = await authFetch('/api/generate-alternatives', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ rows, projectContext }),
    });

    const data = await response.json().catch(() => null);

    if (!response.ok) {
      const err = new Error(data?.error || `Server error (${response.status})`) as TranslationApiError;
      err.detail = data?.detail || `HTTP code ${response.status}`;
      err.isQuota = Boolean(data?.isQuota || response.status === 429);
      err.status = response.status;
      throw err;
    }

    if (!Array.isArray(data)) {
      const err = new Error('Server response format is unexpected') as TranslationApiError;
      err.detail = typeof data === 'object' ? JSON.stringify(data) : String(data);
      throw err;
    }

    return data;
  } catch (error: any) {
    if (error.detail !== undefined) {
      throw error;
    }
    const netErr = new Error('Could not connect to translation server') as TranslationApiError;
    netErr.detail = error?.message || 'Network error or server unavailable';
    netErr.status = 0;
    throw netErr;
  }
}

export interface ExtractedScriptRow {
  speaker: string;
  time_source?: string;
  transcription: string;
  time_dub?: string;
  translation: string;
}

export async function extractVideoScript(
  videoBase64: string,
  mimeType: string,
  filename: string
): Promise<ExtractedScriptRow[]> {
  try {
    const response = await authFetch('/api/extract-video-script', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ videoBase64, mimeType, filename }),
    });

    const data = await response.json().catch(() => null);

    if (!response.ok) {
      const err = new Error(data?.error || `Server error (${response.status})`) as TranslationApiError;
      err.detail = data?.detail || `HTTP code ${response.status}`;
      err.isQuota = Boolean(data?.isQuota || response.status === 429);
      err.status = response.status;
      throw err;
    }

    if (!data?.rows || !Array.isArray(data.rows)) {
      const err = new Error('No script rows found in video') as TranslationApiError;
      err.detail = 'Video did not return expected rows';
      throw err;
    }

    return data.rows;
  } catch (error: any) {
    if (error.detail !== undefined) {
      throw error;
    }
    const netErr = new Error('Could not connect to video processing server') as TranslationApiError;
    netErr.detail = error?.message || 'Network error or file too large';
    netErr.status = 0;
    throw netErr;
  }
}

export interface SpellCheckCorrection {
  original: string;
  suggestion: string;
  explanation: string;
}

export async function checkSpelling(text: string, dialect: string): Promise<SpellCheckCorrection[]> {
  try {
    const response = await authFetch('/api/spellcheck', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ text, dialect }),
    });

    const data = await response.json().catch(() => null);
    if (!response.ok) {
      throw new Error(data?.detail || data?.error || `Error ${response.status}`);
    }

    return Array.isArray(data) ? data : [];
  } catch (err: any) {
    console.error('Spellcheck error:', err);
    throw err;
  }
}

export async function sendChatMessage(
  message: string,
  history: Array<{ id: string; role: 'user' | 'model'; text: string }>,
  context?: string
): Promise<string> {
  const response = await authFetch('/api/chat', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ message, history, context }),
  });

  const data = await response.json().catch(() => null);
  if (!response.ok) {
    throw new Error(data?.error || 'Failed to communicate with AI assistant');
  }

  return data?.text || '';
}

// Fallback stub for legacy imports
export const ai = {
  models: {
    generateContent: async () => {
      throw new Error('Please use backend API endpoints via lib/gemini');
    }
  },
  chats: {
    create: () => {
      throw new Error('Please use sendChatMessage from lib/gemini');
    }
  }
};
