import 'dotenv/config';
import express from 'express';
import path from 'path';
import { fileURLToPath } from 'url';
import { GoogleGenAI, Type } from '@google/genai';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();
app.use(express.json({ limit: '100kb' }));

interface DoctorSummary {
  id: string;
  name: string;
  specialty: string;
}

function getGeminiClient(): GoogleGenAI | null {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey) {
    return null;
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

app.get('/api/health', (_req, res) => {
  res.json({
    ok: true,
    aiConfigured: Boolean(process.env.GEMINI_API_KEY?.trim()),
    model: 'gemini-4-hydrogen',
  });
});

app.post('/api/ai/triage', async (req, res) => {
  const { symptoms, doctors } = req.body as {
    symptoms?: unknown;
    doctors?: unknown;
  };

  if (typeof symptoms !== 'string' || symptoms.trim().length < 5 || symptoms.trim().length > 600) {
    res.status(400).json({
      error: 'Please enter 5 to 600 characters describing your symptoms or visit goal.',
    });
    return;
  }

  const safeDoctors: DoctorSummary[] = Array.isArray(doctors)
    ? doctors
        .filter(
          (d): d is DoctorSummary =>
            typeof d === 'object' &&
            d !== null &&
            typeof (d as DoctorSummary).id === 'string' &&
            typeof (d as DoctorSummary).name === 'string' &&
            typeof (d as DoctorSummary).specialty === 'string'
        )
        .slice(0, 20)
    : [];

  const ai = getGeminiClient();
  if (!ai) {
    res.status(503).json({
      error:
        'Gemini API key is not configured on the server. Add GEMINI_API_KEY in Settings > Secrets to use the AI visit assistant.',
      code: 'MISSING_API_KEY',
    });
    return;
  }

  const doctorContext =
    safeDoctors.length > 0
      ? safeDoctors.map((d) => `- id: "${d.id}", name: "${d.name}", specialty: "${d.specialty}"`).join('\n')
      : '- No doctors listed; recommend general primary care specialty.';

  const prompt = `Patient description: "${symptoms.trim()}"

Available clinic physicians:
${doctorContext}

Recommend the best matching specialty and physician from the list above, write a concise 1-sentence urgency note (remind the patient to call emergency services for severe chest pain, breathing trouble, or emergencies), draft a clear 1-2 sentence "formattedReason" suitable for the clinic appointment booking form (under 300 characters), and list 2-3 short preparation items.`;

  const callGeminiWithRetry = async () => {
    const maxAttempts = 3;
    let lastErr: unknown;
    for (let attempt = 1; attempt <= maxAttempts; attempt += 1) {
      try {
        return await ai.models.generateContent({
          model: 'gemini-4-hydrogen',
          contents: prompt,
          config: {
            systemInstruction:
              'You are a helpful clinic intake assistant. You do not diagnose conditions or prescribe treatments. You only help patients match their visit goal to a clinic specialty/doctor and prepare a concise booking reason.',
            responseMimeType: 'application/json',
            responseSchema: {
              type: Type.OBJECT,
              properties: {
                recommendedSpecialty: {
                  type: Type.STRING,
                  description: 'Best matching medical specialty from the clinic list.',
                },
                suggestedDoctorId: {
                  type: Type.STRING,
                  description: 'Matching doctor id from the provided list, or empty string if none.',
                },
                urgencyNote: {
                  type: Type.STRING,
                  description: 'Non-diagnostic scheduling urgency guidance.',
                },
                formattedReason: {
                  type: Type.STRING,
                  description: 'Concise booking reason text (10-300 characters) for the appointment form.',
                },
                prepChecklist: {
                  type: Type.ARRAY,
                  items: { type: Type.STRING },
                  description: '2-3 practical items to bring or note before the visit.',
                },
              },
              required: [
                'recommendedSpecialty',
                'suggestedDoctorId',
                'urgencyNote',
                'formattedReason',
                'prepChecklist',
              ],
            },
          },
        });
      } catch (err) {
        lastErr = err;
        const msg = err instanceof Error ? err.message : String(err);
        const isTransient =
          msg.includes('503') ||
          msg.includes('UNAVAILABLE') ||
          msg.includes('429') ||
          msg.includes('high demand');
        if (!isTransient || attempt === maxAttempts) {
          throw err;
        }
        await new Promise((resolve) => setTimeout(resolve, attempt * 750));
      }
    }
    throw lastErr;
  };

  try {
    const response = await callGeminiWithRetry();

    const rawText = (response.text ?? '').trim();
    if (!rawText) {
      res.status(502).json({ error: 'Gemini returned an empty response. Please try again.' });
      return;
    }

    const parsed = JSON.parse(rawText) as {
      recommendedSpecialty: string;
      suggestedDoctorId: string;
      urgencyNote: string;
      formattedReason: string;
      prepChecklist: string[];
    };

    res.json({
      recommendedSpecialty: parsed.recommendedSpecialty || 'Family Medicine',
      suggestedDoctorId: parsed.suggestedDoctorId || '',
      urgencyNote:
        parsed.urgencyNote ||
        'Schedule a standard clinic appointment. Seek urgent care for severe or sudden symptoms.',
      formattedReason: (parsed.formattedReason || symptoms.trim()).slice(0, 480),
      prepChecklist: Array.isArray(parsed.prepChecklist)
        ? parsed.prepChecklist.slice(0, 4)
        : ['Current medication list', 'Photo ID and insurance card'],
      disclaimer:
        'AI-assisted intake guidance via live Gemini API (gemini-4-hydrogen). Not a medical diagnosis.',
      source: 'gemini-api',
      model: 'gemini-4-hydrogen',
    });
  } catch (err) {
    const rawMessage = err instanceof Error ? err.message : 'Failed to reach Gemini API.';
    let cleanMessage = rawMessage;
    try {
      const parsedErr = JSON.parse(rawMessage) as { error?: { message?: string } };
      if (parsedErr?.error?.message) {
        cleanMessage = parsedErr.error.message;
      }
    } catch {
      // keep rawMessage
    }
    res.status(503).json({
      error: `The Gemini AI assistant is temporarily busy (${cleanMessage}). Please try again in a moment, or select a physician directly below.`,
    });
  }
});

async function startServer() {
  const isProd = process.env.NODE_ENV === 'production';

  if (!isProd) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  const port = Number(process.env.PORT) || 3000;
  app.listen(port, '0.0.0.0', () => {
    console.log(`Serene Health Clinic server listening on http://0.0.0.0:${port}`);
  });
}

void startServer();
