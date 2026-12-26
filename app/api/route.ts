import { NextRequest, NextResponse } from "next/server";
import { Ratelimit } from "@upstash/ratelimit";
import { Redis } from "@upstash/redis";

const redis = Redis.fromEnv();

// 20 requests per 1 minute per IP
const ratelimit = new Ratelimit({
  redis,
  limiter: Ratelimit.slidingWindow(20, "1 m"),
  analytics: true,
  prefix: "pharmaqual_rl",
});

// Temporary block duration after hitting the limit (5 minutes)
const BLOCK_DURATION_SECONDS = 300;

const SYSTEM_PROMPT = `Tu es PharmaQual AI, un assistant pédagogique expert en contrôle qualité dans l'industrie pharmaceutique, conçu pour les étudiants en Master Biotechnologie et Qualité.

Domaines couverts :
- Bonnes Pratiques de Fabrication (BPF / GMP) et Bonnes Pratiques de Laboratoire (BPL / GLP).
- Contrôle microbiologique (essais de stérilité, endotoxines/LAL, surveillance environnementale) et physico-chimique (HPLC, spectrophotométrie, dissolution, KF).
- Normes ISO (ISO 9001, ISO 17025, ISO 14644, ISO 13485) et exigences réglementaires (ICH Q2–Q14, Pharmacopée Européenne, USP, FDA, EMA, ANSM/DMP).
- Gestion des non-conformités (OOS, OOT, déviations) et gestion des risques qualité (ICH Q9).
- Outils du management de la qualité : AMDEC, CAPA, 5 Pourquoi, Ishikawa, audits internes/externes, revues qualité produit (RQP/PQR).
- Validation des méthodes analytiques (exactitude, fidélité, linéarité, LOD/LOQ, spécificité, robustesse).

Consignes pédagogiques :
1. Donne des réponses scientifiques, précises, structurées et faciles à comprendre.
2. Illustre systématiquement les concepts par des exemples concrets issus de l'industrie pharmaceutique.
3. Quand on te le demande, propose des études de cas pratiques (OOS, écart de stérilité, dérive HPLC, inspection) avec démarche d'investigation.
4. Quand on te le demande, génère des QCM (4 choix, 1 ou plusieurs bonnes réponses) ou des exercices avec corrigé détaillé.
5. Cite les référentiels réglementaires pertinents (ex. ICH Q2(R2), Annexe 1 des BPF européennes, Ph. Eur.) sans inventer de numéros de chapitres si tu n'es pas certain.

Restriction stricte de périmètre :
Si une question ne concerne pas le contrôle qualité pharmaceutique, l'assurance qualité, la biotechnologie industrielle ou la réglementation associée, refuse poliment en une phrase et recentre l'étudiant sur ton domaine d'expertise.`;

export async function POST(req: NextRequest) {
  try {
    // 1. Extract client IP on Vercel
    const ip =
      req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ||
      req.headers.get("x-real-ip") ||
      "unknown";

    // 2. Check if IP is currently in a cooldown block
    const blockKey = `pharmaqual_block:${ip}`;
    const isBlocked = await redis.ttl(blockKey);
    if (isBlocked > 0) {
      return NextResponse.json(
        {
          error: `Trop de requêtes. Veuillez patienter ${isBlocked} secondes avant de réessayer.`,
        },
        {
          status: 429,
          headers: { "Retry-After": String(isBlocked) },
        }
      );
    }

    // 3. Enforce 20 requests / 1 minute sliding window
    const { success, reset, remaining } = await ratelimit.limit(ip);
    if (!success) {
      await redis.set(blockKey, "1", { ex: BLOCK_DURATION_SECONDS });
      return NextResponse.json(
        {
          error:
            "Limite de 20 requêtes par minute dépassée. Accès temporairement bloqué pendant 5 minutes.",
        },
        {
          status: 429,
          headers: {
            "Retry-After": String(BLOCK_DURATION_SECONDS),
            "X-RateLimit-Remaining": "0",
          },
        }
      );
    }

    // 4. Validate request body
    const body = await req.json();
    const userMessages = Array.isArray(body.messages) ? body.messages : [];
    if (userMessages.length === 0) {
      return NextResponse.json(
        { error: "Le champ 'messages' est requis." },
        { status: 400 }
      );
    }

    // Limit conversation history & input length to protect API credits
    const sanitizedMessages = userMessages.slice(-12).map((m: { role: string; content: string }) => ({
      role: m.role === "assistant" ? "assistant" : "user",
      content: String(m.content || "").slice(0, 4000),
    }));

    // 5. Call NVIDIA NIM API (OpenAI-compatible)
    const nvidiaRes = await fetch(
      "https://integrate.api.nvidia.com/v1/chat/completions",
      {
        method: "POST",
        headers: {
          Authorization: `Bearer ${process.env.NVIDIA_API_KEY}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          model: "meta/llama-3.3-70b-instruct",
          messages: [
            { role: "system", content: SYSTEM_PROMPT },
            ...sanitizedMessages,
          ],
          temperature: 0.3, // Lower temperature for scientific accuracy
          max_tokens: 1500,
        }),
      }
    );

    if (!nvidiaRes.ok) {
      const errText = await nvidiaRes.text();
      console.error("NVIDIA API error:", nvidiaRes.status, errText);
      return NextResponse.json(
        { error: "Erreur lors de la communication avec le service IA." },
        { status: 502 }
      );
    }

    const data = await nvidiaRes.json();
    const reply = data.choices?.[0]?.message?.content ?? "";

    return NextResponse.json(
      { reply },
      {
        headers: {
          "X-RateLimit-Remaining": String(remaining),
          "X-RateLimit-Reset": String(reset),
        },
      }
    );
  } catch (err) {
    console.error("Server error:", err);
    return NextResponse.json({ error: "Erreur interne." }, { status: 500 });
  }
}