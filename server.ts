import 'dotenv/config';
import express from 'express';
import http from 'http';
import path from 'path';
import { fileURLToPath } from 'url';
import { GoogleGenAI, Type, ThinkingLevel } from '@google/genai';
import { registerOfficialFootballProxyRoutes } from './src/server/officialFootballProxy';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;
const MODEL_NAME = 'gemini-4-hydrogen';

function getGeminiClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    throw new Error('GEMINI_API_KEY is not configured on the server.');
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

async function generateWithRetry<T>(fn: () => Promise<T>, retries = 2): Promise<T> {
  let lastError: unknown;
  for (let attempt = 0; attempt <= retries; attempt++) {
    try {
      return await fn();
    } catch (err) {
      lastError = err;
      if (attempt < retries) {
        await new Promise((r) => setTimeout(r, 600 * (attempt + 1)));
      }
    }
  }
  throw lastError;
}

async function startServer() {
  const app = express();
  const httpServer = http.createServer(app);
  app.use(express.json({ limit: '4mb' }));

  app.get('/api/health', (_req, res) => {
    res.json({ ok: true, service: 'global-touchline' });
  });

  // 1. AI Natural-Language Scouting Search
  app.post('/api/scout/search', async (req, res) => {
    try {
      const { query, language, clubContext, candidates } = req.body as {
        query: string;
        language: 'id' | 'en';
        clubContext: {
          clubName: string;
          tier: string;
          formation: string;
          mentality: string;
          transferBudgetIdr: number;
          wageRemainingIdr: number;
        };
        candidates: Array<{
          id: string;
          name: string;
          clubName: string;
          tier: string;
          age: number;
          position: string;
          nationality: string;
          ca: number;
          dynamicPa: number;
          marketValue: number;
          wageWeekly: number;
          avgRating: number;
          goals: number;
          assists: number;
          topAttributes: Record<string, number>;
        }>;
      };

      if (!query || !Array.isArray(candidates) || candidates.length === 0) {
        return res.status(400).json({
          error:
            language === 'id'
              ? 'Kueri scouting dan daftar kandidat pemain wajib diisi.'
              : 'Scouting query and candidate list are required.',
        });
      }

      const ai = getGeminiClient();
      const langLabel = language === 'id' ? 'Bahasa Indonesia' : 'English';

      const systemInstruction = `You are the Head of Recruitment & Data Scouting for ${clubContext.clubName} (${clubContext.tier}) in the Indonesian Football Pyramid (Liga 1, Liga 2, Liga Nusantara).
Respond strictly in ${langLabel} using realistic football scouting terminology.
Evaluate ONLY players present in the provided candidate list. Never invent player IDs.
Pick the best 4 to 6 matches for the manager's scouting request, factoring in tactical fit (${clubContext.formation}, ${clubContext.mentality}), dynamic potential, age curve, and transfer budget (IDR ${clubContext.transferBudgetIdr}).`;

      const prompt = `Manager Scouting Brief: "${query}"
Club Context: ${JSON.stringify(clubContext)}
Candidate Pool (${candidates.length} players):
${JSON.stringify(candidates)}`;

      const response = await generateWithRetry(() =>
        ai.models.generateContent({
          model: MODEL_NAME,
          contents: prompt,
          config: {
            systemInstruction,
            thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
            responseMimeType: 'application/json',
            responseSchema: {
              type: Type.OBJECT,
              properties: {
                scoutHeadline: { type: Type.STRING },
                marketOverview: { type: Type.STRING },
                recommendations: {
                  type: Type.ARRAY,
                  items: {
                    type: Type.OBJECT,
                    properties: {
                      playerId: { type: Type.STRING },
                      tacticalFitScore: { type: Type.INTEGER },
                      hiddenGemScore: { type: Type.INTEGER },
                      recommendedRole: { type: Type.STRING },
                      recommendedBidIdr: { type: Type.NUMBER },
                      verdictTag: { type: Type.STRING },
                      summary: { type: Type.STRING },
                      strengths: {
                        type: Type.ARRAY,
                        items: { type: Type.STRING },
                      },
                      risks: {
                        type: Type.ARRAY,
                        items: { type: Type.STRING },
                      },
                    },
                    required: [
                      'playerId',
                      'tacticalFitScore',
                      'hiddenGemScore',
                      'recommendedRole',
                      'recommendedBidIdr',
                      'verdictTag',
                      'summary',
                      'strengths',
                      'risks',
                    ],
                  },
                },
              },
              required: ['scoutHeadline', 'marketOverview', 'recommendations'],
            },
          },
        }),
      );

      const parsed = JSON.parse((response.text ?? '{}').trim());
      res.json(parsed);
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : 'AI scouting search failed';
      console.error('[API /api/scout/search]', err);
      res.status(500).json({ error: message });
    }
  });

  // 2. Deep AI Player Dossier
  app.post('/api/scout/dossier', async (req, res) => {
    try {
      const { player, clubContext, language } = req.body as {
        player: Record<string, unknown>;
        clubContext: Record<string, unknown>;
        language: 'id' | 'en';
      };

      const ai = getGeminiClient();
      const langLabel = language === 'id' ? 'Bahasa Indonesia' : 'English';

      const systemInstruction = `You are a Chief Football Scout & Tactical Analyst in Indonesian professional football (Liga 1, Liga 2, Liga Nusantara).
Write a concise, insightful scouting dossier strictly in ${langLabel}.
Use realistic tactical role analysis, dynamic potential projection, and financial valuation advice in IDR.`;

      const prompt = `Analyze this player for our club:
Club & Tactical System: ${JSON.stringify(clubContext)}
Player Profile: ${JSON.stringify(player)}`;

      const response = await generateWithRetry(() =>
        ai.models.generateContent({
          model: MODEL_NAME,
          contents: prompt,
          config: {
            systemInstruction,
            thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
            responseMimeType: 'application/json',
            responseSchema: {
              type: Type.OBJECT,
              properties: {
                verdict: { type: Type.STRING },
                tacticalFitScore: { type: Type.INTEGER },
                bestRole: { type: Type.STRING },
                bestDuty: { type: Type.STRING },
                projectionSummary: { type: Type.STRING },
                strengths: { type: Type.ARRAY, items: { type: Type.STRING } },
                weaknesses: { type: Type.ARRAY, items: { type: Type.STRING } },
                negotiationAdvice: { type: Type.STRING },
                estimatedFairValueIdr: { type: Type.NUMBER },
              },
              required: [
                'verdict',
                'tacticalFitScore',
                'bestRole',
                'bestDuty',
                'projectionSummary',
                'strengths',
                'weaknesses',
                'negotiationAdvice',
                'estimatedFairValueIdr',
              ],
            },
          },
        }),
      );

      const parsed = JSON.parse((response.text ?? '{}').trim());
      res.json(parsed);
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : 'AI dossier generation failed';
      console.error('[API /api/scout/dossier]', err);
      res.status(500).json({ error: message });
    }
  });

  // 3. Post-Match AI Tactical Analytics Review
  app.post('/api/analytics/match-review', async (req, res) => {
    try {
      const { matchSummary, language } = req.body as {
        matchSummary: Record<string, unknown>;
        language: 'id' | 'en';
      };

      const ai = getGeminiClient();
      const langLabel = language === 'id' ? 'Bahasa Indonesia' : 'English';

      const systemInstruction = `You are a Head of Match Performance & Tactical Analytics.
Analyze the post-match statistical metrics (xG, possession, PPDA, progressive passes, shots, ratings, formations) and write a sharp, actionable tactical debrief strictly in ${langLabel}.`;

      const prompt = `Match Performance Data: ${JSON.stringify(matchSummary)}`;

      const response = await generateWithRetry(() =>
        ai.models.generateContent({
          model: MODEL_NAME,
          contents: prompt,
          config: {
            systemInstruction,
            thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
            responseMimeType: 'application/json',
            responseSchema: {
              type: Type.OBJECT,
              properties: {
                headline: { type: Type.STRING },
                tacticalSummary: { type: Type.STRING },
                whatWorked: { type: Type.ARRAY, items: { type: Type.STRING } },
                areasToFix: { type: Type.ARRAY, items: { type: Type.STRING } },
                manOfTheMatchNote: { type: Type.STRING },
                nextMatchAdvice: { type: Type.STRING },
              },
              required: [
                'headline',
                'tacticalSummary',
                'whatWorked',
                'areasToFix',
                'manOfTheMatchNote',
                'nextMatchAdvice',
              ],
            },
          },
        }),
      );

      const parsed = JSON.parse((response.text ?? '{}').trim());
      res.json(parsed);
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : 'AI match review failed';
      console.error('[API /api/analytics/match-review]', err);
      res.status(500).json({ error: message });
    }
  });

  // 4. Deep Tactical Timeline Turning-Point Notes (On-Demand Gemini Analysis)
  app.post('/api/analytics/timeline-notes', async (req, res) => {
    try {
      const { lang = 'id', timelinePayload } = req.body ?? {};
      const ai = getGeminiClient();
      const langLabel = lang === 'en' ? 'English' : 'Indonesian (Bahasa Indonesia)';

      const systemInstruction = `You are a Senior Tactical Match Analyst for modern football.
Given a chronological match event log, tactical shifts, xG curve, and 5-minute momentum bins, identify 3 to 5 decisive tactical turning points.
For each turning point, provide the exact minute, which side ('home', 'away', or 'both'), a concise headline title, the tactical effect on space/pressing/xG, and one concrete counter-tactical recommendation.
Respond strictly in ${langLabel}.`;

      const prompt = `Chronological Match Timeline & Telemetry: ${JSON.stringify(timelinePayload)}`;

      const response = await generateWithRetry(() =>
        ai.models.generateContent({
          model: MODEL_NAME,
          contents: prompt,
          config: {
            systemInstruction,
            thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
            responseMimeType: 'application/json',
            responseSchema: {
              type: Type.OBJECT,
              properties: {
                notes: {
                  type: Type.ARRAY,
                  items: {
                    type: Type.OBJECT,
                    properties: {
                      minute: { type: Type.INTEGER },
                      side: { type: Type.STRING, enum: ['home', 'away', 'both'] },
                      title: { type: Type.STRING },
                      tacticalEffect: { type: Type.STRING },
                      counterIdea: { type: Type.STRING },
                    },
                    required: ['minute', 'side', 'title', 'tacticalEffect', 'counterIdea'],
                  },
                },
              },
              required: ['notes'],
            },
          },
        }),
      );

      const parsed = JSON.parse((response.text ?? '{}').trim());
      res.json(parsed);
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : 'AI timeline notes failed';
      console.error('[API /api/analytics/timeline-notes]', err);
      res.status(500).json({ error: message });
    }
  });

  // 5. Hybrid Tactical AI Advisor (Strictly Grounded in Actual Game & Match Engine Telemetry)
  app.post('/api/tactical-advisor', async (req, res) => {
    try {
      const { question, language = 'id', groundedContext } = req.body as {
        question: string;
        language: 'id' | 'en';
        groundedContext: Record<string, unknown>;
      };

      if (!question || typeof question !== 'string' || !question.trim() || !groundedContext) {
        return res.status(400).json({
          error:
            language === 'id'
              ? 'Pertanyaan taktik dan konteks data aktual klub wajib disertakan.'
              : 'Tactical question and actual club telemetry context are required.',
        });
      }

      const ai = getGeminiClient();
      const langLabel = language === 'en' ? 'English' : 'Bahasa Indonesia';

      const systemInstruction = `You are the Elite Tactical AI Advisor & Head of Football Analysis for the user's club.
Respond strictly in ${langLabel}.
CRITICAL ZERO-HALLUCINATION RULES:
1. You MUST ONLY cite match statistics, player attributes, player names, role suitability scores, match results, events, and opponent tendencies that are EXPLICITLY PRESENT in the provided groundedContext JSON.
2. NEVER invent, estimate, or fabricate any number, match result, attribute, event, or opponent stat not present in groundedContext.
3. If groundedContext does not contain enough match history, scouting data, or specific event data to answer part of the question, you MUST explicitly state in dataSufficiencyNote and diagnosis that the available game data is currently insufficient, and explain what needs to be played or scouted.
4. Provide crisp, practical football coaching intelligence covering: diagnosis, supportingEvidence (exact facts from JSON), recommendation (specific actionable tactical change), tradeOffs (real risks/consequences), and alternatives (1-3 alternative adjustments).`;

      const prompt = `Manager Question: "${question.trim()}"

Verified Actual Game Data (groundedContext):
${JSON.stringify(groundedContext)}`;

      const response = await generateWithRetry(() =>
        ai.models.generateContent({
          model: MODEL_NAME,
          contents: prompt,
          config: {
            systemInstruction,
            thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
            responseMimeType: 'application/json',
            responseSchema: {
              type: Type.OBJECT,
              properties: {
                diagnosis: { type: Type.STRING },
                supportingEvidence: {
                  type: Type.ARRAY,
                  items: { type: Type.STRING },
                },
                recommendation: { type: Type.STRING },
                tradeOffs: {
                  type: Type.ARRAY,
                  items: { type: Type.STRING },
                },
                alternatives: {
                  type: Type.ARRAY,
                  items: { type: Type.STRING },
                },
                dataSufficiencyNote: { type: Type.STRING },
              },
              required: [
                'diagnosis',
                'supportingEvidence',
                'recommendation',
                'tradeOffs',
                'alternatives',
              ],
            },
          },
        }),
      );

      const parsed = JSON.parse((response.text ?? '{}').trim());
      res.json({ source: 'GEMINI_AI', ...parsed });
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : 'Tactical AI Advisor request failed';
      console.error('[API /api/tactical-advisor]', err);
      res.status(500).json({ error: message });
    }
  });

  registerOfficialFootballProxyRoutes(app);

  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        allowedHosts: true,
        ws: { server: httpServer },
        hmr: process.env.DISABLE_HMR === 'true' ? false : { server: httpServer },
      },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  httpServer.listen(PORT, '0.0.0.0', () => {
    console.log(`Global Touchline server running on http://localhost:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('[Global Touchline] Failed to start server:', err);
  process.exit(1);
});
