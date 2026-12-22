import express from 'express';
import type { Request, Response, NextFunction } from 'express';
import cors from 'cors';
import crypto from 'crypto';
import fs from 'fs';
import { createServer as createViteServer } from 'vite';
import path from 'path';
import { fileURLToPath } from 'url';
import { GoogleGenAI, Type } from '@google/genai';
import {
  buildDurationPromptBudget,
  estimateCallDurationSeconds,
  formatDurationSeconds,
  normalizeDurationBoundsSeconds,
  planRandomCallDurations,
} from './src/monthlyWork/lib/durationPlanner.ts';
import { planRandomCallNames } from './src/monthlyWork/lib/namePlanner.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();
const PORT = process.env.PORT ? parseInt(process.env.PORT, 10) : 3000;

// Load Firebase projectId from firebase-applet-config.json so ID token verification
// works on any Firebase tier without requiring Admin SDK IAM permissions.
let FIREBASE_PROJECT_ID = '';
try {
  const cfgPath = path.join(__dirname, 'firebase-applet-config.json');
  const rawCfg = JSON.parse(fs.readFileSync(cfgPath, 'utf-8'));
  FIREBASE_PROJECT_ID = String(rawCfg?.projectId || '').trim();
} catch (err) {
  console.warn('[Server] Could not read firebase-applet-config.json:', err);
}

// ============================================================================
// CORS & BODY LIMITS (Restrict cross-origin access; large body only for video)
// ============================================================================
const allowedOrigins = new Set<string>();
if (process.env.APP_URL) {
  try {
    allowedOrigins.add(new URL(process.env.APP_URL).origin);
  } catch {
    // Ignore malformed APP_URL
  }
}

app.use(
  cors({
    origin: (origin, callback) => {
      // Allow same-origin requests (no Origin header) and configured APP_URL
      if (!origin || allowedOrigins.has(origin)) {
        return callback(null, true);
      }
      // Allow localhost in local dev
      if (/^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/i.test(origin)) {
        return callback(null, true);
      }
      return callback(null, false);
    },
    methods: ['GET', 'POST', 'OPTIONS'],
    allowedHeaders: ['Content-Type', 'Authorization'],
  })
);

// Standard JSON limit (5MB) for all regular routes; video extraction overrides with 100MB
const standardJsonParser = express.json({ limit: '5mb' });
const largeVideoJsonParser = express.json({ limit: '100mb' });
app.use((req, res, next) => {
  if (req.path === '/api/extract-video-script') {
    return largeVideoJsonParser(req, res, next);
  }
  return standardJsonParser(req, res, next);
});
app.use(express.urlencoded({ extended: true, limit: '5mb' }));

// Set permissions policy headers to support clipboard in iframe
app.use((_req, res, next) => {
  res.setHeader('Permissions-Policy', 'clipboard-write=*, clipboard-read=*');
  next();
});

// ============================================================================
// FIREBASE ID TOKEN VERIFICATION (RS256 against Google public X.509 certs)
// ============================================================================
const FIREBASE_CERTS_URL =
  'https://www.googleapis.com/robot/v1/metadata/x509/securetoken@system.gserviceaccount.com';

let cachedCerts: Record<string, string> = {};
let certsExpiresAt = 0;

async function getFirebasePublicCerts(forceRefresh = false): Promise<Record<string, string>> {
  const now = Date.now();
  if (!forceRefresh && now < certsExpiresAt && Object.keys(cachedCerts).length > 0) {
    return cachedCerts;
  }

  const res = await fetch(FIREBASE_CERTS_URL);
  if (!res.ok) {
    throw new Error(`Failed to fetch Firebase public certificates (HTTP ${res.status})`);
  }
  const certs = (await res.json()) as Record<string, string>;
  const cacheControl = res.headers.get('cache-control') || '';
  const maxAgeMatch = cacheControl.match(/max-age=(\d+)/i);
  const maxAgeSec = maxAgeMatch ? parseInt(maxAgeMatch[1], 10) : 3600;

  cachedCerts = certs;
  certsExpiresAt = now + Math.max(60, maxAgeSec) * 1000;
  return cachedCerts;
}

interface VerifiedFirebaseUser {
  uid: string;
  email: string;
  emailVerified: boolean;
}

interface AuthenticatedRequest extends Request {
  authUser?: VerifiedFirebaseUser;
}

function decodeBase64UrlJson(segment: string): any {
  const normalized = segment.replace(/-/g, '+').replace(/_/g, '/');
  const pad = normalized.length % 4 === 0 ? '' : '='.repeat(4 - (normalized.length % 4));
  const jsonStr = Buffer.from(normalized + pad, 'base64').toString('utf8');
  return JSON.parse(jsonStr);
}

async function verifyFirebaseIdToken(idToken: string): Promise<VerifiedFirebaseUser> {
  if (!FIREBASE_PROJECT_ID) {
    throw new Error('Firebase project ID is not configured on the server.');
  }

  const parts = idToken.split('.');
  if (parts.length !== 3) {
    throw new Error('Invalid token format.');
  }

  const [headerB64, payloadB64, signatureB64] = parts;
  const header = decodeBase64UrlJson(headerB64);
  const payload = decodeBase64UrlJson(payloadB64);

  if (header?.alg !== 'RS256' || typeof header?.kid !== 'string' || !header.kid) {
    throw new Error('Unsupported token signing algorithm.');
  }

  let certs = await getFirebasePublicCerts(false);
  let pem = certs[header.kid];
  if (!pem) {
    certs = await getFirebasePublicCerts(true);
    pem = certs[header.kid];
  }
  if (!pem) {
    throw new Error('Signing certificate not found for token.');
  }

  const verifier = crypto.createVerify('RSA-SHA256');
  verifier.update(`${headerB64}.${payloadB64}`);
  verifier.end();

  const sigNorm = signatureB64.replace(/-/g, '+').replace(/_/g, '/');
  const sigPad = sigNorm.length % 4 === 0 ? '' : '='.repeat(4 - (sigNorm.length % 4));
  const signatureBuffer = Buffer.from(sigNorm + sigPad, 'base64');

  const isValidSignature = verifier.verify(pem, signatureBuffer);
  if (!isValidSignature) {
    throw new Error('Invalid token signature.');
  }

  const nowSec = Math.floor(Date.now() / 1000);
  const expectedIssuer = `https://securetoken.google.com/${FIREBASE_PROJECT_ID}`;

  if (payload?.aud !== FIREBASE_PROJECT_ID) {
    throw new Error('Token audience mismatch.');
  }
  if (payload?.iss !== expectedIssuer) {
    throw new Error('Token issuer mismatch.');
  }
  if (typeof payload?.sub !== 'string' || payload.sub.length === 0 || payload.sub.length > 128) {
    throw new Error('Invalid token subject.');
  }
  if (typeof payload?.exp !== 'number' || payload.exp <= nowSec) {
    throw new Error('Session token has expired.');
  }
  if (typeof payload?.iat !== 'number' || payload.iat > nowSec + 300) {
    throw new Error('Token issued-at timestamp is invalid.');
  }
  if (typeof payload?.auth_time !== 'number' || payload.auth_time > nowSec + 300) {
    throw new Error('Token auth_time is invalid.');
  }

  return {
    uid: payload.sub,
    email: typeof payload.email === 'string' ? payload.email.toLowerCase().trim() : '',
    emailVerified: Boolean(payload.email_verified),
  };
}

// ============================================================================
// PER-USER DAILY AI QUOTA (15/day for guests; unlimited for owner accounts)
// ============================================================================
const DEFAULT_UNLIMITED_EMAILS = [
  'dani.espinosa.perez@gmail.com',
  'despinosa84@gmail.com',
];

const envUnlimitedEmails = (process.env.UNLIMITED_USER_EMAILS || '')
  .split(',')
  .map(e => e.trim().toLowerCase())
  .filter(Boolean);

const UNLIMITED_OWNER_EMAILS = new Set<string>([
  ...DEFAULT_UNLIMITED_EMAILS,
  ...envUnlimitedEmails,
]);

const DAILY_AI_LIMIT = Math.max(1, parseInt(process.env.DAILY_AI_LIMIT || '15', 10) || 15);
const dailyUsageByUser = new Map<string, number>();

function getUtcDateKey(): string {
  return new Date().toISOString().slice(0, 10); // YYYY-MM-DD in UTC
}

function getNextUtcResetIso(): string {
  const now = new Date();
  const nextMidnight = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() + 1, 0, 0, 0));
  return nextMidnight.toISOString();
}

function pruneOldQuotaEntries(todayKey: string) {
  if (dailyUsageByUser.size < 200) return;
  for (const key of dailyUsageByUser.keys()) {
    if (!key.endsWith(`:${todayKey}`)) {
      dailyUsageByUser.delete(key);
    }
  }
}

function isUnlimitedOwner(user: VerifiedFirebaseUser): boolean {
  return Boolean(user.emailVerified && user.email && UNLIMITED_OWNER_EMAILS.has(user.email));
}

function consumeDailyAiQuota(user: VerifiedFirebaseUser, res: Response): boolean {
  if (isUnlimitedOwner(user)) {
    res.setHeader('X-AI-Quota-Limit', 'unlimited');
    res.setHeader('X-AI-Quota-Remaining', 'unlimited');
    return true;
  }

  const todayKey = getUtcDateKey();
  pruneOldQuotaEntries(todayKey);

  const usageKey = `${user.uid}:${todayKey}`;
  const used = dailyUsageByUser.get(usageKey) || 0;

  if (used >= DAILY_AI_LIMIT) {
    const resetAtUtc = getNextUtcResetIso();
    res.setHeader('X-AI-Quota-Limit', String(DAILY_AI_LIMIT));
    res.setHeader('X-AI-Quota-Remaining', '0');
    res.status(429).json({
      error: `You have reached the daily AI limit (${DAILY_AI_LIMIT} requests/day). Your quota resets at 00:00 UTC.`,
      isQuota: true,
      dailyLimit: DAILY_AI_LIMIT,
      remaining: 0,
      resetAtUtc,
    });
    return false;
  }

  const nextUsed = used + 1;
  dailyUsageByUser.set(usageKey, nextUsed);
  res.setHeader('X-AI-Quota-Limit', String(DAILY_AI_LIMIT));
  res.setHeader('X-AI-Quota-Remaining', String(Math.max(0, DAILY_AI_LIMIT - nextUsed)));
  return true;
}

async function requireFirebaseAuth(req: AuthenticatedRequest, res: Response, next: NextFunction) {
  const authHeader = req.headers.authorization || '';
  const match = authHeader.match(/^Bearer\s+(.+)$/i);
  if (!match || !match[1]) {
    return res.status(401).json({
      error: 'Authentication required. Please sign in with Google to use AI features.',
    });
  }

  try {
    const user = await verifyFirebaseIdToken(match[1].trim());
    if (!user.emailVerified) {
      return res.status(403).json({
        error: 'A verified Google account is required to use AI features.',
      });
    }
    req.authUser = user;
    return next();
  } catch (err: any) {
    return res.status(401).json({
      error: 'Your session is invalid or expired. Please sign in again.',
      detail: err?.message || 'Unauthorized',
    });
  }
}

function requireAiQuota(req: AuthenticatedRequest, res: Response, next: NextFunction) {
  if (!req.authUser) {
    return res.status(401).json({ error: 'Authentication required.' });
  }
  if (!consumeDailyAiQuota(req.authUser, res)) {
    return;
  }
  return next();
}

// ============================================================================
// GEMINI CLIENT & SAFE MODEL ALLOWLIST
// ============================================================================
const apiKey = process.env.GEMINI_API_KEY || '';
const ai = new GoogleGenAI({
  apiKey,
  httpOptions: {
    headers: {
      'User-Agent': 'aistudio-build',
    }
  }
});

const ALLOWED_TEXT_MODELS = new Set(['gemini-3.1-flash-lite']);

const DIALECT_DISPLAY_NAMES: Record<string, string> = {
  'es-ES': 'Spanish (Spain / Peninsular Castilian)',
  'es-419': 'Spanish (Latin America / LATAM)',
  en: 'English',
  fr: 'French',
  de: 'German',
  it: 'Italian',
  pt: 'Portuguese',
  'pt-BR': 'Portuguese (Brazil)',
  'pt-PT': 'Portuguese (Portugal)',
  ca: 'Catalan',
  nl: 'Dutch',
  pl: 'Polish',
  sv: 'Swedish',
  tr: 'Turkish',
  ru: 'Russian',
  ar: 'Arabic',
  zh: 'Chinese',
  'zh-CN': 'Chinese (Simplified)',
  ja: 'Japanese',
  ko: 'Korean',
  hi: 'Hindi',
};

// Health check endpoint (no sensitive info exposed)
app.get('/api/health', (_req: Request, res: Response) => {
  res.json({
    status: 'ok',
    hasApiKey: Boolean(apiKey),
    timestamp: new Date().toISOString()
  });
});

// Quota status endpoint for authenticated users
app.get('/api/ai-quota', requireFirebaseAuth, (req: AuthenticatedRequest, res: Response) => {
  const user = req.authUser!;
  if (isUnlimitedOwner(user)) {
    return res.json({ unlimited: true, limit: null, used: 0, remaining: null });
  }
  const todayKey = getUtcDateKey();
  const used = dailyUsageByUser.get(`${user.uid}:${todayKey}`) || 0;
  return res.json({
    unlimited: false,
    limit: DAILY_AI_LIMIT,
    used,
    remaining: Math.max(0, DAILY_AI_LIMIT - used),
    resetAtUtc: getNextUtcResetIso(),
  });
});

// Translation alternatives endpoint
app.post('/api/generate-alternatives', requireFirebaseAuth, requireAiQuota, async (req: AuthenticatedRequest, res: Response) => {
  try {
    const { rows, projectContext } = req.body;

    if (!rows || !Array.isArray(rows) || rows.length === 0) {
      return res.status(400).json({ error: 'No rows were provided to process.' });
    }

    if (!apiKey) {
      return res.status(500).json({
        error: 'Gemini API key is not configured in the environment.',
        detail: 'GEMINI_API_KEY missing in environment variables'
      });
    }

    const rawDialect = String(projectContext?.dialect || 'es-ES').trim();
    const targetLanguageName = DIALECT_DISPLAY_NAMES[rawDialect] || rawDialect || 'Spanish (Spain)';
    const glossaryText = (Array.isArray(projectContext?.glossary) ? projectContext.glossary : [])
      .map((g: any) => `${g.english} -> ${g.spanish}`)
      .join('\n');

    const systemInstruction = `You are an expert dubbing translator and linguist translating from English into ${targetLanguageName}.
Your goal is to provide 3 natural, accurate alternative translations for each line, respecting lip-sync (similar length to the original), tone, and context.

Project context:
${projectContext?.description || 'None'}

Required target language / dialect: ${targetLanguageName}

Glossary of terms:
${glossaryText || 'None'}

Glossary instructions:
Glossary translations may contain multiple options separated by slashes (/) or context notes. Interpret them intelligently, pick the option that fits the sentence context naturally, and DO NOT copy parenthetical notes literally into the dialogue.

For each line, you receive the original English text and a current translation. Return 3 distinct alternatives different from the current translation, strictly in ${targetLanguageName}.`;

    const prompt = JSON.stringify(rows);
    const modelsToTry = ['gemini-3.1-flash-lite', 'gemini-4-hydrogen'];
    let lastError: any = null;

    for (const model of modelsToTry) {
      try {
        console.log(`[Server] Generating alternatives with ${model} for ${rows.length} rows (${rawDialect})...`);
        const response = await ai.models.generateContent({
          model,
          contents: prompt,
          config: {
            systemInstruction,
            responseMimeType: 'application/json',
            responseSchema: {
              type: Type.ARRAY,
              items: {
                type: Type.OBJECT,
                properties: {
                  id: { type: Type.STRING },
                  option1: { type: Type.STRING },
                  option2: { type: Type.STRING },
                  option3: { type: Type.STRING }
                },
                required: ['id', 'option1', 'option2', 'option3']
              }
            }
          }
        });

        const text = response.text;
        if (!text) throw new Error(`Empty response from AI using model ${model}`);
        const parsed = JSON.parse(text);
        console.log(`[Server] Success with ${model}, returned ${parsed.length} rows`);
        return res.json(parsed);
      } catch (err: any) {
        console.warn(`[Server] Model ${model} failed:`, err?.status, err?.message || err);
        lastError = err;
        await new Promise(resolve => setTimeout(resolve, 800));
      }
    }

    const isQuota = lastError?.status === 429 ||
      lastError?.message?.includes('quota') ||
      lastError?.message?.includes('RESOURCE_EXHAUSTED');
    const isHighDemand = lastError?.status === 503 ||
      lastError?.message?.includes('high demand') ||
      lastError?.message?.includes('UNAVAILABLE');

    const clientMsg = isQuota
      ? 'Temporary Gemini API quota limit reached.'
      : isHighDemand
      ? 'AI service is experiencing temporary high demand.'
      : 'Error generating AI translation alternatives.';

    return res.status(isQuota ? 429 : (isHighDemand ? 503 : 500)).json({
      error: clientMsg,
      detail: lastError?.message || 'Unknown model error',
      status: lastError?.status,
      isQuota,
      isHighDemand
    });
  } catch (err: any) {
    console.error('[Server] Unhandled generate alternatives error:', err);
    return res.status(500).json({
      error: 'Internal error in translation server',
      detail: err?.message || String(err)
    });
  }
});

// Video script extraction endpoint (Source -> Transcription, Dub -> Translation)
app.post('/api/extract-video-script', requireFirebaseAuth, requireAiQuota, async (req: AuthenticatedRequest, res: Response) => {
  try {
    const { videoBase64, mimeType, filename } = req.body;

    if (!videoBase64 || typeof videoBase64 !== 'string') {
      return res.status(400).json({ error: 'Video data is required' });
    }

    if (!apiKey) {
      return res.status(500).json({
        error: 'Gemini API key is not configured',
        detail: 'GEMINI_API_KEY missing in environment variables'
      });
    }

    const cleanBase64 = videoBase64.includes('base64,')
      ? videoBase64.split('base64,')[1]
      : videoBase64;

    const actualMimeType = typeof mimeType === 'string' && mimeType.startsWith('video/')
      ? mimeType
      : 'video/mp4';

    const systemInstruction = `You are an expert computer vision and OCR system specialized in reading video scripts displayed on screens.
The video shows a script interface where text scrolls vertically.
There are two main columns:
1. "Source" (the original English transcription/dialogue)
2. "Dub" (the Spanish translation/dialogue)
Next to each line, there is a speaker identifier (e.g. speaker_0, speaker_1) and time ranges (e.g. 00:00 - 00:02).
Extract all unique dialogue rows in chronological order from start to finish.
Deduplicate consecutive repeated views of the same row caused by scrolling.
Return a structured JSON array containing every dialogue row.`;

    const modelsToTry = ['gemini-3.1-flash-lite', 'gemini-4-hydrogen'];
    let lastError: any = null;

    for (const model of modelsToTry) {
      try {
        console.log(`[Server] Extracting video script with ${model} for ${filename || 'video'}...`);
        const response = await ai.models.generateContent({
          model,
          contents: [
            {
              inlineData: {
                mimeType: actualMimeType,
                data: cleanBase64
              }
            },
            {
              text: 'Extract all the script rows from this screen recording into the requested JSON schema.'
            }
          ],
          config: {
            systemInstruction,
            responseMimeType: 'application/json',
            responseSchema: {
              type: Type.ARRAY,
              items: {
                type: Type.OBJECT,
                properties: {
                  speaker: { type: Type.STRING },
                  time_source: { type: Type.STRING },
                  transcription: { type: Type.STRING },
                  time_dub: { type: Type.STRING },
                  translation: { type: Type.STRING }
                },
                required: ['speaker', 'transcription', 'translation']
              }
            }
          }
        });

        const text = response.text;
        if (!text) throw new Error(`Empty response from AI using model ${model}`);
        const parsed = JSON.parse(text);
        console.log(`[Server] Success with ${model}, extracted ${parsed.length} rows`);
        return res.json({ rows: parsed });
      } catch (err: any) {
        console.warn(`[Server] Video extraction model ${model} failed:`, err?.status, err?.message || err);
        lastError = err;
        await new Promise(resolve => setTimeout(resolve, 800));
      }
    }

    const isQuota = lastError?.status === 429 ||
      lastError?.message?.includes('quota') ||
      lastError?.message?.includes('RESOURCE_EXHAUSTED');
    const isHighDemand = lastError?.status === 503 ||
      lastError?.message?.includes('high demand') ||
      lastError?.message?.includes('UNAVAILABLE');

    return res.status(isQuota ? 429 : (isHighDemand ? 503 : 500)).json({
      error: isQuota
        ? 'Rate limit reached for the Gemini API.'
        : isHighDemand
        ? 'High temporary demand on the AI servers.'
        : 'Failed to extract script from video.',
      detail: lastError?.message || 'Unknown error',
      isQuota,
      isHighDemand
    });
  } catch (err: any) {
    console.error('[Server] Unhandled video script extraction error:', err);
    return res.status(500).json({
      error: 'Internal server error while extracting video script',
      detail: err?.message || String(err)
    });
  }
});

// Spellcheck endpoint
app.post('/api/spellcheck', requireFirebaseAuth, requireAiQuota, async (req: AuthenticatedRequest, res: Response) => {
  try {
    const { text, dialect } = req.body;
    if (!text || typeof text !== 'string') {
      return res.json([]);
    }

    const safeDialect = String(dialect || 'es-ES').slice(0, 32);
    const models = ['gemini-3.1-flash-lite', 'gemini-4-hydrogen'];
    let lastError: any = null;

    for (const m of models) {
      try {
        const response = await ai.models.generateContent({
          model: m,
          contents: `Analyze the following text in ${safeDialect} for spelling, grammar, and structural errors. Return a JSON array of corrections. Each correction must have 'original' (the exact incorrect substring from the text), 'suggestion' (the corrected substring), and 'explanation' (brief reason in ${safeDialect}). If there are no errors, return an empty array.\n\nText: ${text}`,
          config: {
            responseMimeType: 'application/json',
            responseSchema: {
              type: Type.ARRAY,
              items: {
                type: Type.OBJECT,
                properties: {
                  original: { type: Type.STRING },
                  suggestion: { type: Type.STRING },
                  explanation: { type: Type.STRING }
                },
                required: ['original', 'suggestion', 'explanation']
              }
            }
          }
        });
        if (response?.text) {
          return res.json(JSON.parse(response.text));
        }
      } catch (e: any) {
        lastError = e;
      }
    }

    return res.status(500).json({
      error: 'Spellcheck error',
      detail: lastError?.message || 'Model failure'
    });
  } catch (err: any) {
    return res.status(500).json({ error: 'Internal server error', detail: err?.message });
  }
});

// Chatbot assistant endpoint
app.post('/api/chat', requireFirebaseAuth, requireAiQuota, async (req: AuthenticatedRequest, res: Response) => {
  try {
    const { message, history, context } = req.body;
    if (!message || typeof message !== 'string') {
      return res.status(400).json({ error: 'Message is required' });
    }

    const contents: any[] = [];
    if (context && typeof context === 'string') {
      contents.push({ role: 'user', parts: [{ text: `[System Instruction/Context]: ${context}` }] });
      contents.push({ role: 'model', parts: [{ text: 'Understood. I will help according to this context.' }] });
    }
    if (Array.isArray(history)) {
      for (const h of history.slice(-30)) {
        if (h?.text && typeof h.text === 'string' && h.id !== 'welcome') {
          contents.push({
            role: h.role === 'model' ? 'model' : 'user',
            parts: [{ text: h.text }]
          });
        }
      }
    }
    contents.push({ role: 'user', parts: [{ text: message }] });

    const models = ['gemini-3.1-flash-lite', 'gemini-4-hydrogen'];
    for (const m of models) {
      try {
        const response = await ai.models.generateContent({
          model: m,
          contents,
        });
        if (response?.text) {
          return res.json({ text: response.text });
        }
      } catch (err: any) {
        console.warn(`[Server] Chat model ${m} failed:`, err?.message || err);
      }
    }

    return res.status(500).json({ error: 'Could not generate an assistant response.' });
  } catch (err: any) {
    return res.status(500).json({ error: 'Internal chat error', detail: err?.message });
  }
});

// Holiday schema & cache for Incomes Tracker
const holidaySchema = {
  type: Type.OBJECT,
  properties: {
    timezone: {
      type: Type.STRING,
      description: "The IANA timezone name for the specified city (e.g., 'Europe/Warsaw').",
    },
    holidays: {
      type: Type.ARRAY,
      description: 'A list of public holidays.',
      items: {
        type: Type.OBJECT,
        properties: {
          date: {
            type: Type.STRING,
            description: 'Date of the holiday in YYYY-MM-DD format.',
          },
          name: {
            type: Type.STRING,
            description: 'The name of the public holiday.',
          },
        },
        required: ['date', 'name'],
      },
    },
  },
  required: ['holidays', 'timezone'],
};

const holidayCache = new Map<string, any>();

// Endpoint: Fetch holiday data & timezone for a city (cache hits do not consume guest daily quota)
app.post('/api/holidays', requireFirebaseAuth, async (req: AuthenticatedRequest, res: Response) => {
  const { city } = req.body;
  const currentYear = new Date().getFullYear();

  if (!city || typeof city !== 'string' || !city.trim()) {
    return res.status(400).json({ error: 'City name is required' });
  }

  const safeCity = city.trim().slice(0, 120);
  const cacheKey = `${safeCity.toLowerCase()}-${currentYear}`;
  if (holidayCache.has(cacheKey)) {
    return res.json(holidayCache.get(cacheKey));
  }

  if (!apiKey) {
    const fallback = {
      timezone: 'Europe/Warsaw',
      holidays: [
        { date: `${currentYear}-01-01`, name: "New Year's Day" },
        { date: `${currentYear}-07-04`, name: 'Independence Day' },
        { date: `${currentYear}-12-25`, name: 'Christmas Day' },
      ],
    };
    return res.json(fallback);
  }

  // Only consume quota on cache miss when actually invoking Gemini
  if (!consumeDailyAiQuota(req.authUser!, res)) {
    return;
  }

  const prompt = `Provide two pieces of information for the city of ${safeCity} for the current year (${currentYear}): 1. The official IANA timezone name (e.g., 'Europe/Warsaw'). 2. A list of major public holidays where most businesses would be closed.`;

  const modelsToTry = ['gemini-3.1-flash-lite', 'gemini-4-hydrogen'];
  let lastError: any = null;

  for (const model of modelsToTry) {
    try {
      const response = await ai.models.generateContent({
        model,
        contents: prompt,
        config: {
          responseMimeType: 'application/json',
          responseSchema: holidaySchema,
        },
      });

      const jsonString = response.text ? response.text.trim() : '{}';
      const parsed = JSON.parse(jsonString);
      if (parsed && Array.isArray(parsed.holidays) && typeof parsed.timezone === 'string') {
        holidayCache.set(cacheKey, parsed);
        return res.json(parsed);
      }
    } catch (error: any) {
      lastError = error;
      console.warn(`Model ${model} failed for holidays:`, error?.message || error);
    }
  }

  const fallback = {
    timezone: 'Europe/Warsaw',
    holidays: [
      { date: `${currentYear}-01-01`, name: "New Year's Day" },
      { date: `${currentYear}-07-04`, name: 'Independence Day' },
      { date: `${currentYear}-12-25`, name: 'Christmas Day' },
    ],
    warning: lastError?.message || 'Fallback used due to API error',
  };
  return res.json(fallback);
});

// Endpoint: General text generation (strictly allowlisted model + auth + quota)
app.post('/api/gemini/generate', requireFirebaseAuth, requireAiQuota, async (req: AuthenticatedRequest, res: Response) => {
  const { prompt, model, systemInstruction } = req.body;
  if (!prompt || typeof prompt !== 'string') {
    return res.status(400).json({ error: 'Prompt is required' });
  }

  if (!apiKey) {
    return res.status(500).json({ error: 'Server GEMINI_API_KEY not configured' });
  }

  const safeModel = typeof model === 'string' && ALLOWED_TEXT_MODELS.has(model)
    ? model
    : 'gemini-3.1-flash-lite';

  try {
    const response = await ai.models.generateContent({
      model: safeModel,
      contents: prompt,
      config: typeof systemInstruction === 'string' && systemInstruction ? { systemInstruction } : undefined,
    });
    return res.json({ text: response.text });
  } catch (error: any) {
    console.error('Error in /api/gemini/generate:', error);
    return res.status(500).json({ error: error?.message || 'Gemini generation error' });
  }
});

// Endpoint: General streaming generation (strictly allowlisted model + auth + quota)
app.post('/api/gemini/stream', requireFirebaseAuth, requireAiQuota, async (req: AuthenticatedRequest, res: Response) => {
  const { prompt, model, systemInstruction } = req.body;
  if (!prompt || typeof prompt !== 'string') {
    return res.status(400).json({ error: 'Prompt is required' });
  }

  if (!apiKey) {
    return res.status(500).json({ error: 'Server GEMINI_API_KEY not configured' });
  }

  const safeModel = typeof model === 'string' && ALLOWED_TEXT_MODELS.has(model)
    ? model
    : 'gemini-3.1-flash-lite';

  res.setHeader('Content-Type', 'text/event-stream');
  res.setHeader('Cache-Control', 'no-cache');
  res.setHeader('Connection', 'keep-alive');

  try {
    const responseStream = await ai.models.generateContentStream({
      model: safeModel,
      contents: prompt,
      config: typeof systemInstruction === 'string' && systemInstruction ? { systemInstruction } : undefined,
    });

    for await (const chunk of responseStream) {
      if (chunk.text) {
        res.write(`data: ${JSON.stringify({ text: chunk.text })}\n\n`);
      }
    }
    res.write('data: [DONE]\n\n');
    res.end();
  } catch (error: any) {
    console.error('Error in /api/gemini/stream:', error);
    res.write(`data: ${JSON.stringify({ error: error?.message || 'Streaming failed' })}\n\n`);
    res.end();
  }
});

// Monthly Work: Generate realistic phone call transcripts between a person and an AI agent
app.post('/api/monthly-work/generate-calls', requireFirebaseAuth, async (req: AuthenticatedRequest, res: Response) => {
  try {
    const {
      documentTitle,
      documentDescription,
      prompt: userPrompt,
      language = 'es-ES',
      languageLabel = 'Spanish (Spain)',
      languageDirective = '',
      startNumber = 1,
      batchCount = 1,
      totalCalls = 1,
      minMinutes = 2,
      maxMinutes = 4,
      targetDurationSeconds,
      targetDurationsSeconds,
      targetPersonName,
      targetPersonNames,
      firstSpeaker = 'agent',
      existingPersonNames = [],
    } = req.body;

    if (!userPrompt || typeof userPrompt !== 'string' || !userPrompt.trim()) {
      return res.status(400).json({ error: 'Please provide a prompt to generate the calls.' });
    }

    if (!apiKey) {
      return res.status(500).json({
        error: 'Gemini API key is not configured in the environment.',
        detail: 'GEMINI_API_KEY missing in environment variables'
      });
    }

    // Check daily quota after validating inputs so bad inputs don't waste quota
    if (!consumeDailyAiQuota(req.authUser!, res)) {
      return;
    }

    const safeCount = Math.max(1, Math.min(5, Number(batchCount) || 1));
    const safeStart = Math.max(1, Number(startNumber) || 1);
    const safeMin = Math.max(0.5, Number(minMinutes) || 2);
    const safeMax = Math.max(safeMin, Number(maxMinutes) || 4);
    const safeLanguage = String(language || 'es-ES').slice(0, 32);
    const safeLanguageLabel = String(languageLabel || 'Spanish (Spain)').trim().slice(0, 80);
    const safeLanguageDirective = String(languageDirective || '').trim().slice(0, 400) ||
      `Write the entire conversation and choose realistic culturally appropriate person names in ${safeLanguageLabel}.`;

    // Resolve distinct randomized target duration(s) strictly within [safeMin, safeMax]
    const { minSeconds: safeMinSec, maxSeconds: safeMaxSec } = normalizeDurationBoundsSeconds(safeMin, safeMax);
    const clampTargetSec = (val: unknown): number | null => {
      const n = Number(val);
      if (!Number.isFinite(n) || n <= 0) return null;
      return Math.max(safeMinSec, Math.min(safeMaxSec, Math.round(n)));
    };

    let perCallTargetsSec: number[];
    if (Array.isArray(targetDurationsSeconds) && targetDurationsSeconds.length >= safeCount) {
      const parsedTargets = targetDurationsSeconds.slice(0, safeCount).map(clampTargetSec);
      if (parsedTargets.every((v): v is number => v !== null)) {
        perCallTargetsSec = parsedTargets;
      } else {
        perCallTargetsSec = planRandomCallDurations(safeCount, safeMin, safeMax);
      }
    } else if (safeCount === 1 && clampTargetSec(targetDurationSeconds) !== null) {
      perCallTargetsSec = [clampTargetSec(targetDurationSeconds)!];
    } else {
      perCallTargetsSec = planRandomCallDurations(safeCount, safeMin, safeMax);
    }

    // Resolve assigned randomized caller name(s) respecting no-repeat-before-#15 and >= 5 calls gap
    const sanitizeAssignedName = (val: unknown): string | null => {
      if (typeof val !== 'string') return null;
      const cleaned = val.replace(/[:\-]+$/g, '').trim().slice(0, 60);
      return cleaned.length > 0 ? cleaned : null;
    };

    const existingNamesList = Array.isArray(existingPersonNames)
      ? existingPersonNames.map((n: unknown) => String(n || '').trim()).filter(Boolean)
      : [];

    let perCallPersonNames: string[];
    if (Array.isArray(targetPersonNames) && targetPersonNames.length >= safeCount) {
      const parsedNames = targetPersonNames.slice(0, safeCount).map(sanitizeAssignedName);
      if (parsedNames.every((v): v is string => v !== null)) {
        perCallPersonNames = parsedNames;
      } else {
        perCallPersonNames = planRandomCallNames(safeCount, safeLanguage, existingNamesList);
      }
    } else if (safeCount === 1 && sanitizeAssignedName(targetPersonName) !== null) {
      perCallPersonNames = [sanitizeAssignedName(targetPersonName)!];
    } else {
      perCallPersonNames = planRandomCallNames(safeCount, safeLanguage, existingNamesList);
    }

    const perCallBudgets = perCallTargetsSec.map((sec) => buildDurationPromptBudget(sec, safeLanguage));

    const durationRuleText =
      safeCount === 1
        ? `This specific call MUST have a spoken duration of approximately ${perCallBudgets[0].formattedTarget} (randomly selected inside the ${safeMin}–${safeMax} min range). Write strictly between ${perCallBudgets[0].minUnits} and ${perCallBudgets[0].maxUnits} total spoken ${perCallBudgets[0].unitLabel} across ${perCallBudgets[0].minTurns} to ${perCallBudgets[0].maxTurns} dialogue turns. Do NOT default to a generic midpoint length: if ${perCallBudgets[0].formattedTarget} is near the shorter end of the range, keep the conversation brisk and focused; if it is near the longer end, develop the dialogue with natural clarifying questions, verifications, and details so the actual transcript length genuinely matches ${perCallBudgets[0].formattedTarget}.`
        : `Each call MUST have a DISTINCT spoken duration matching its exact assigned target inside ${safeMin}–${safeMax} min:\n${perCallBudgets
            .map(
              (b, idx) =>
                `   - Call ${safeStart + idx}: target ${b.formattedTarget} (${b.minUnits}–${b.maxUnits} total spoken ${b.unitLabel}, ${b.minTurns}–${b.maxTurns} dialogue turns)`
            )
            .join('\n')}`;

    const durationUserDirective =
      safeCount === 1
        ? `Assigned target duration for Call ${safeStart}: ${perCallBudgets[0].formattedTarget} (write ${perCallBudgets[0].minUnits}–${perCallBudgets[0].maxUnits} total ${perCallBudgets[0].unitLabel} in ${perCallBudgets[0].minTurns}–${perCallBudgets[0].maxTurns} spoken turns).`
        : `Assigned distinct target durations:\n${perCallBudgets
            .map(
              (b, idx) =>
                `- Call ${safeStart + idx}: ${b.formattedTarget} (${b.minUnits}–${b.maxUnits} ${b.unitLabel}, ${b.minTurns}–${b.maxTurns} turns)`
            )
            .join('\n')}`;

    const personNameRuleText =
      safeCount === 1
        ? `The caller/person's first name for Call ${safeStart} MUST be strictly "${perCallPersonNames[0]}" (NO trailing colon). Set "personName" to "${perCallPersonNames[0]}" and use "${perCallPersonNames[0]}" consistently if the name is spoken during the dialogue. Do NOT replace it with any other name.`
        : `Use these exact assigned first names for each call (set "personName" accordingly and use the same name inside the dialogue if mentioned):\n${perCallPersonNames
            .map((name, idx) => `   - Call ${safeStart + idx}: "${name}"`)
            .join('\n')}`;

    const personNameUserDirective =
      safeCount === 1
        ? `Assigned caller/person name for Call ${safeStart}: ${perCallPersonNames[0]}`
        : `Assigned caller/person names:\n${perCallPersonNames
            .map((name, idx) => `- Call ${safeStart + idx}: ${name}`)
            .join('\n')}`;

    const firstSpeakerInstruction =
      firstSpeaker === 'agent'
        ? 'In EVERY call in this batch, the first speaker (line 1) MUST be the AI agent (speakerRole: "agent").'
        : firstSpeaker === 'person'
        ? 'In EVERY call in this batch, the first speaker (line 1) MUST be the person (speakerRole: "person").'
        : 'Alternate who speaks first across calls (odd-numbered calls start with "agent", even-numbered calls start with "person").';

    const systemInstruction = `You are an expert scriptwriter specializing in realistic phone conversations between a human caller/person and an AI voice agent.
Your goal is to generate natural, believable, and varied call transcripts ready for a professional work document.

Strict formatting and content rules:
1. TARGET LANGUAGE (MANDATORY): Write 100% of the dialogue in ${safeLanguageLabel} (${safeLanguage}), even if the user prompt or document metadata is written in a different language. ${safeLanguageDirective}
2. Generate exactly ${safeCount} call(s), numbered from ${safeStart} to ${safeStart + safeCount - 1} (out of ${totalCalls} total).
3. ASSIGNED PERSON NAME (MANDATORY): ${personNameRuleText}
4. TARGET DURATION & LENGTH (STRICT): ${durationRuleText}
5. ${firstSpeakerInstruction}
6. Each entry in "lines" represents one spoken turn by a single speaker:
   - "speakerRole": must be strictly "agent" (for the AI agent) or "person" (for the person).
   - "text": ONLY what the speaker says, WITHOUT prepending the speaker's name, "Agent:", or "Agente:".
7. Make each call have a distinct nuance, situation, or outcome within the user's instructions so calls do not feel repetitive.`;

    const fullUserPrompt = [
      documentTitle ? `Document title: ${String(documentTitle).slice(0, 300)}` : '',
      documentDescription ? `Document description: ${String(documentDescription).slice(0, 2000)}` : '',
      `Required transcript language: ${safeLanguageLabel} (${safeLanguage})`,
      personNameUserDirective,
      durationUserDirective,
      `Call instructions: ${userPrompt.trim().slice(0, 4000)}`,
      `Generate ${safeCount} call(s) now (Call ${safeStart}${safeCount > 1 ? ` through Call ${safeStart + safeCount - 1}` : ''}) strictly in ${safeLanguageLabel}.`
    ].filter(Boolean).join('\n\n');

    // Use the fastest, most economical lite model (gemini-3.1-flash-lite) with automatic retries on transient errors
    const attempts: Array<{ model: string; delayMs: number }> = [
      { model: 'gemini-3.1-flash-lite', delayMs: 0 },
      { model: 'gemini-3.1-flash-lite', delayMs: 900 },
      { model: 'gemini-3.1-flash-lite', delayMs: 1800 },
    ];
    let lastError: any = null;

    for (let i = 0; i < attempts.length; i++) {
      const { model, delayMs } = attempts[i];
      if (delayMs > 0) {
        await new Promise(resolve => setTimeout(resolve, delayMs));
      }
      try {
        console.log(`[Server] Monthly Work generating ${safeCount} call(s) starting at #${safeStart} in ${safeLanguage} with ${model} (attempt ${i + 1})...`);
        const response = await Promise.race([
          ai.models.generateContent({
            model,
            contents: fullUserPrompt,
            config: {
              systemInstruction,
              responseMimeType: 'application/json',
              responseSchema: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  properties: {
                    callNumber: { type: Type.INTEGER },
                    personName: { type: Type.STRING },
                    estimatedDuration: { type: Type.STRING },
                    lines: {
                      type: Type.ARRAY,
                      items: {
                        type: Type.OBJECT,
                        properties: {
                          speakerRole: { type: Type.STRING },
                          text: { type: Type.STRING }
                        },
                        required: ['speakerRole', 'text']
                      }
                    }
                  },
                  required: ['personName', 'estimatedDuration', 'lines']
                }
              }
            }
          }),
          new Promise<never>((_, reject) =>
            setTimeout(() => reject(new Error('Request timed out while contacting the AI model.')), 55000)
          ),
        ]);

        const rawText = (response.text || '').trim();
        if (!rawText) throw new Error(`Empty response from model ${model}`);

        // Strip optional markdown JSON fences safely
        const cleanedJson = rawText
          .replace(/^```json\s*/i, '')
          .replace(/^```\s*/i, '')
          .replace(/\s*```$/i, '')
          .trim();

        const parsedRaw = JSON.parse(cleanedJson);
        const parsed = Array.isArray(parsedRaw)
          ? parsedRaw
          : Array.isArray(parsedRaw?.calls)
          ? parsedRaw.calls
          : [];

        if (parsed.length === 0) {
          throw new Error('The model did not return valid call transcripts.');
        }

        // Normalize and enforce exact speaker constraints, assigned person name, & clean prefixes
        const normalized = parsed.slice(0, safeCount).map((call: any, idx: number) => {
          const callNum = safeStart + idx;
          const modelPersonName = String(call?.personName || '')
            .replace(/[:\-]+$/g, '')
            .trim();
          const finalPersonName = perCallPersonNames[idx] || modelPersonName || `Person ${callNum}`;

          const rawLines = Array.isArray(call?.lines) ? call.lines : [];
          const cleanedLines = rawLines
            .map((line: any) => {
              const roleRaw = String(line?.speakerRole || '').toLowerCase().trim();
              const speakerRole: 'agent' | 'person' =
                roleRaw === 'agent' || roleRaw === 'agente' || roleRaw === 'ai' || roleRaw === 'ia'
                  ? 'agent'
                  : 'person';

              let cleanText = String(line?.text || '').trim();
              // Strip accidental duplicated speaker prefixes in any language
              cleanText = cleanText
                .replace(/^(agente|agent)\s*:\s*/i, '')
                .replace(new RegExp(`^${finalPersonName.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\s*:\\s*`, 'i'), '');
              if (modelPersonName && modelPersonName.toLowerCase() !== finalPersonName.toLowerCase()) {
                cleanText = cleanText.replace(
                  new RegExp(`^${modelPersonName.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\s*:\\s*`, 'i'),
                  ''
                );
              }
              cleanText = cleanText.trim();

              return { speakerRole, text: cleanText };
            })
            .filter((l: { text: string }) => l.text.length > 0);

          // Enforce requested firstSpeaker on line 0 if mismatched
          const expectedFirst: 'agent' | 'person' =
            firstSpeaker === 'alternate'
              ? (callNum % 2 === 1 ? 'agent' : 'person')
              : firstSpeaker === 'person'
              ? 'person'
              : 'agent';

          if (cleanedLines.length > 0 && cleanedLines[0].speakerRole !== expectedFirst) {
            if (cleanedLines.length > 1 && cleanedLines[1].speakerRole === expectedFirst) {
              cleanedLines.shift();
            }
          }

          const targetSec = perCallTargetsSec[idx] ?? perCallTargetsSec[0];
          const computedDurationSec = estimateCallDurationSeconds(cleanedLines, safeLanguage);

          return {
            callNumber: callNum,
            personName: finalPersonName,
            estimatedDuration: formatDurationSeconds(computedDurationSec),
            targetDurationSeconds: targetSec,
            language: safeLanguage,
            lines: cleanedLines,
          };
        });

        return res.json({ calls: normalized, model, language: safeLanguage });
      } catch (err: any) {
        console.warn(`[Server] Monthly Work model ${model} attempt ${i + 1} failed:`, err?.status, err?.message || err);
        lastError = err;
      }
    }

    const isQuota = lastError?.status === 429 ||
      lastError?.message?.includes('quota') ||
      lastError?.message?.includes('RESOURCE_EXHAUSTED');
    const isHighDemand = lastError?.status === 503 ||
      lastError?.message?.includes('high demand') ||
      lastError?.message?.includes('UNAVAILABLE');

    return res.status(isQuota ? 429 : (isHighDemand ? 503 : 500)).json({
      error: isQuota
        ? 'Gemini quota limit reached temporarily. Please try again in a few seconds.'
        : isHighDemand
        ? 'Temporary high demand on the AI service. Please try again in a few seconds.'
        : 'Could not generate the call transcripts.',
      detail: lastError?.message || 'Model error',
      isQuota,
    });
  } catch (err: any) {
    console.error('[Server] Unhandled /api/monthly-work/generate-calls error:', err);
    return res.status(500).json({
      error: 'Internal error while generating calls.',
      detail: err?.message || String(err),
    });
  }
});

async function startServer() {
  const isProd = process.env.NODE_ENV === 'production';

  if (!isProd) {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa'
    });
    app.use(vite.middlewares);
  } else {
    app.use(express.static(path.join(__dirname, 'dist')));
    app.get('*', (_req: Request, res: Response) => {
      res.sendFile(path.join(__dirname, 'dist', 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Server running at http://0.0.0.0:${PORT}`);
  });
}

startServer();
