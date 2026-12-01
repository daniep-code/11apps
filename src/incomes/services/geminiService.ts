import { HolidayData } from '../types';
import { authFetch } from '../../lib/authFetch';

/**
 * Fetches holiday and timezone data for a given city via the server-side Gemini endpoint.
 */
export async function fetchHolidayData(city: string): Promise<HolidayData> {
  const currentYear = new Date().getFullYear();

  try {
    const response = await authFetch('/api/holidays', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ city }),
    });

    if (!response.ok) {
      throw new Error(`Server returned status ${response.status}`);
    }

    const data = await response.json();

    if (data && Array.isArray(data.holidays) && typeof data.timezone === 'string') {
      return data as HolidayData;
    }

    throw new Error('Invalid holiday data structure received from server');
  } catch (error) {
    console.warn('Could not fetch holiday data from server, using fallback defaults:', error);
    return {
      timezone: Intl.DateTimeFormat().resolvedOptions().timeZone,
      holidays: [
        { date: `${currentYear}-01-01`, name: "New Year's Day" },
        { date: `${currentYear}-07-04`, name: 'Independence Day' },
        { date: `${currentYear}-12-25`, name: 'Christmas Day' },
      ],
    };
  }
}

/**
 * Client helper to generate text via server-side Gemini API.
 */
export async function generateContent(prompt: string, systemInstruction?: string): Promise<string> {
  const response = await authFetch('/api/gemini/generate', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ prompt, systemInstruction }),
  });

  if (!response.ok) {
    const err = await response.json().catch(() => ({ error: 'Request failed' }));
    throw new Error(err.error || `Server error: ${response.status}`);
  }

  const data = await response.json();
  return data.text || '';
}

/**
 * Client helper to stream text from server-side Gemini SSE stream.
 */
export async function* streamContent(
  prompt: string,
  systemInstruction?: string
): AsyncGenerator<string, void, unknown> {
  const response = await authFetch('/api/gemini/stream', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ prompt, systemInstruction }),
  });

  if (!response.ok || !response.body) {
    throw new Error(`Failed to initiate stream: ${response.status}`);
  }

  const reader = response.body.getReader();
  const decoder = new TextDecoder('utf-8');
  let buffer = '';

  while (true) {
    const { done, value } = await reader.read();
    if (done) break;

    buffer += decoder.decode(value, { stream: true });
    const lines = buffer.split('\n');
    buffer = lines.pop() || '';

    for (const line of lines) {
      const trimmed = line.trim();
      if (!trimmed.startsWith('data: ')) continue;
      const jsonStr = trimmed.slice(6);
      if (jsonStr === '[DONE]') return;

      try {
        const parsed = JSON.parse(jsonStr);
        if (parsed.error) throw new Error(parsed.error);
        if (parsed.text) yield parsed.text;
      } catch (e) {
        if (e instanceof Error && e.message !== 'JSON.parse') {
          throw e;
        }
      }
    }
  }
}
