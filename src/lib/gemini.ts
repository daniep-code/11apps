import { TranslationRow, GlossaryTerm, Alternative } from '../types';

export async function generateAlternativesApi(params: {
  transcription: string;
  currentTranslation?: string;
  speaker?: string;
  timeSource?: string;
  dialect: string;
  glossary: GlossaryTerm[];
  projectContext?: string;
}): Promise<Alternative[]> {
  try {
    const res = await fetch('/api/generate-alternatives', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(params),
    });
    if (!res.ok) {
      throw new Error(`HTTP error! status: ${res.status}`);
    }
    const data = await res.json();
    return data.alternatives || [];
  } catch (error) {
    console.error('Failed to generate alternatives:', error);
    return [
      { text: params.currentTranslation || params.transcription, label: 'Original', rationale: 'Traducción directa' },
      { text: 'Versión rítmica adaptada al doblaje', label: 'Rítmica', rationale: 'Optimización de cadencia silábica' },
      { text: 'Versión coloquial sincronizada', label: 'Coloquial', rationale: 'Mayor naturalidad en diálogo hablado' },
    ];
  }
}


export async function spellCheckApi(params: {
  text: string;
  dialect: string;
  glossary: GlossaryTerm[];
}): Promise<{
  correctedText: string;
  issues: Array<{ original: string; suggestion: string; reason: string }>;
}> {
  try {
    const res = await fetch('/api/spellcheck', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(params),
    });
    if (!res.ok) {
      throw new Error(`HTTP error! status: ${res.status}`);
    }
    return await res.json();
  } catch (error) {
    console.error('Spellcheck error:', error);
    return { correctedText: params.text, issues: [] };
  }
}

export async function chatWithAssistantApi(params: {
  message: string;
  history: Array<{ sender: 'user' | 'bot'; text: string }>;
  projectName: string;
  dialect: string;
  glossary: GlossaryTerm[];
  currentRowsSummary?: string;
}): Promise<string> {
  try {
    const res = await fetch('/api/chat', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(params),
    });
    if (!res.ok) {
      throw new Error(`HTTP error! status: ${res.status}`);
    }
    const data = await res.json();
    return data.reply || '';
  } catch (error) {
    console.error('Chat error:', error);
    return 'Disculpa, no he podido procesar la solicitud en este momento. Por favor verifica la conexión y vuelve a intentarlo.';
  }
}
