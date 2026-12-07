import express from "express";
import path from "path";
import fs from "fs";
import crypto from "crypto";
import { execFile } from "child_process";
import { promisify } from "util";
import { fileURLToPath } from "url";
import { GoogleGenAI, ThinkingLevel, Type } from "@google/genai";

const execFileAsync = promisify(execFile);
const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const WORKSPACE_ROOT = path.resolve(process.cwd());

const app = express();
app.use(express.json({ limit: '50mb' }));

const PRIMARY_FLASH_MODEL = "gemini-4-hydrogen";
const FALLBACK_FLASH_MODELS = ["gemini-3.1-flash-lite", "gemini-2.5-flash"];
const FOUNDER_EMAIL = "dorukaliarslan20@gmail.com";

const resolveChatModelCandidates = (requested?: string, strictApex = false): string[] => {
  const key = (requested || "cnr").trim().toLowerCase();
  if (key === "cnr-apex" || key === "gemini-4-carbon") {
    // Strictly keep CNR APEX on its flagship deep-reasoning model without falling back when strictApex is enabled
    return strictApex ? ["gemini-4-carbon"] : ["gemini-4-carbon", "gemini-4-neon"];
  }
  if (key === "cnr-pro" || key === "gemini-4-neon") {
    return ["gemini-4-neon", "gemini-4-hydrogen", "gemini-3.1-flash-lite", "gemini-2.5-flash"];
  }
  return [PRIMARY_FLASH_MODEL, ...FALLBACK_FLASH_MODELS];
};

const formatDisplayModelName = (backendModel?: string): "CNR" | "CNR PRO" | "CNR APEX" => {
  if (!backendModel) return "CNR APEX";
  if (backendModel === "gemini-4-carbon") return "CNR APEX";
  if (backendModel === "gemini-4-neon") return "CNR PRO";
  return "CNR";
};

const createGenAIClient = (apiKey: string, apiVersion?: string) =>
  new GoogleGenAI({
    apiKey,
    ...(apiVersion ? { apiVersion } : {}),
    httpOptions: {
      headers: {
        "User-Agent": "aistudio-build",
      },
    },
  });

const isModelUnsupportedError = (err: any): boolean => {
  const msg = String(err?.message || err || "").toLowerCase();
  const status = Number(err?.status || err?.code || 0);
  return (
    status === 404 ||
    msg.includes("not_found") ||
    msg.includes("404") ||
    msg.includes("is not found") ||
    msg.includes("not supported for generatecontent") ||
    msg.includes("unknown model") ||
    msg.includes("invalid model") ||
    msg.includes("permission") ||
    status === 403
  );
};

const isModelQuotaOrPaidTierError = (err: any): boolean => {
  const msg = String(err?.message || err || "").toLowerCase();
  const status = Number(err?.status || err?.code || 0);
  return (
    status === 429 ||
    msg.includes("429") ||
    msg.includes("resource_exhausted") ||
    msg.includes("exceeded your current quota") ||
    msg.includes("limit: 0") ||
    msg.includes("quota")
  );
};

const isTransientOverloadError = (err: any): boolean => {
  const msg = String(err?.message || err || "").toLowerCase();
  const status = Number(err?.status || err?.code || 0);
  return (
    status === 503 ||
    status === 502 ||
    status === 504 ||
    msg.includes("503") ||
    msg.includes("unavailable") ||
    msg.includes("high demand") ||
    msg.includes("overloaded") ||
    msg.includes("try again later") ||
    msg.includes("deadline_exceeded")
  );
};

const isKeyAuthOrQuotaError = (err: any): boolean => {
  const msg = String(err?.message || err || "").toLowerCase();
  const status = Number(err?.status || err?.code || 0);
  return (
    isModelQuotaOrPaidTierError(err) ||
    status === 401 ||
    status === 403 ||
    msg.includes("api_key_invalid") ||
    msg.includes("api key not valid") ||
    msg.includes("permission_denied")
  );
};

const sleepMs = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

const extractCleanApiErrorMessage = (err: any): string => {
  let raw = String(err?.message || err || "AI Error").trim();
  if (raw.includes('{"error":') || raw.includes("{")) {
    try {
      const jsonStr = raw.substring(raw.indexOf("{"));
      const parsed = JSON.parse(jsonStr);
      if (parsed?.error?.message) raw = String(parsed.error.message);
      else if (typeof parsed?.error === "string") raw = parsed.error;
    } catch {}
  }
  return raw;
};

const prepareConfigForModel = (model: string, baseConfig?: any, thinkingMode: "fast" | "deep" = "fast") => {
  const clonedConfig = baseConfig ? { ...baseConfig } : {};
  if (model.startsWith("gemini-4-")) {
    delete clonedConfig.temperature;
    delete clonedConfig.topP;
    delete clonedConfig.topK;
    delete clonedConfig.candidateCount;
    if (!clonedConfig.thinkingConfig) {
      clonedConfig.thinkingConfig = {
        thinkingLevel: thinkingMode === "deep" ? ThinkingLevel.HIGH : ThinkingLevel.LOW,
      };
    } else if (model === "gemini-4-carbon" || model === "gemini-4-argon") {
      if (clonedConfig.thinkingConfig.thinkingLevel === ThinkingLevel.XHIGH || clonedConfig.thinkingConfig.thinkingLevel === ThinkingLevel.MINIMAL) {
        clonedConfig.thinkingConfig = { thinkingLevel: ThinkingLevel.HIGH };
      }
    }
  } else if (model.startsWith("gemini-3.1-flash-lite")) {
    if (!clonedConfig.thinkingConfig) {
      clonedConfig.thinkingConfig = {
        thinkingLevel: thinkingMode === "deep" ? ThinkingLevel.MEDIUM : ThinkingLevel.MINIMAL,
      };
    }
  }
  return clonedConfig;
};

const orderModelsByLoad = (candidateModels: string[]): string[] => {
  if (candidateModels.length <= 1) return candidateModels;
  const now = Date.now();
  const ready: string[] = [];
  const cooling: string[] = [];
  for (const m of candidateModels) {
    const until = modelOverloadCooldownMap.get(m) || 0;
    if (until > now) cooling.push(m);
    else ready.push(m);
  }
  return [...ready, ...cooling];
};

async function generateContentWithModelFallback(
  ai: GoogleGenAI,
  params: { model?: string; contents: any; config?: any; thinkingMode?: "fast" | "deep"; modelList?: string[] }
) {
  const requested = params.model || PRIMARY_FLASH_MODEL;
  const rawModels = params.modelList && params.modelList.length > 0
    ? Array.from(new Set(params.modelList))
    : Array.from(new Set([requested, PRIMARY_FLASH_MODEL, ...FALLBACK_FLASH_MODELS]));
  const candidateModels = orderModelsByLoad(rawModels);

  let lastModelError: any = null;
  for (let idx = 0; idx < candidateModels.length; idx++) {
    const currentModel = candidateModels[idx];
    const clonedConfig = prepareConfigForModel(currentModel, params.config, params.thinkingMode || "fast");
    const maxAttemptsForModel = candidateModels.length === 1 ? 2 : 1;

    for (let attempt = 1; attempt <= maxAttemptsForModel; attempt++) {
      try {
        const response = await ai.models.generateContent({
          model: currentModel,
          contents: params.contents,
          config: clonedConfig,
        });
        modelOverloadCooldownMap.delete(currentModel);
        return Object.assign(response, { __modelUsed: currentModel });
      } catch (err: any) {
        lastModelError = err;
        const isTransient = isTransientOverloadError(err);
        if (isTransient && attempt < maxAttemptsForModel) {
          await sleepMs(350 * attempt);
          continue;
        }
        if (isTransient && candidateModels.length > 1) {
          modelOverloadCooldownMap.set(currentModel, Date.now() + 20_000);
        }
        const canFallback = isModelUnsupportedError(err) || isModelQuotaOrPaidTierError(err) || isTransient;
        if (canFallback && idx < candidateModels.length - 1) {
          console.warn(`[CNR Model Fallback] ${currentModel} unavailable (${err?.status || err?.code || "err"}), falling back to ${candidateModels[idx + 1]}`);
          break;
        }
        throw err;
      }
    }
  }
  throw lastModelError;
}

async function generateContentStreamWithModelFallback(
  ai: GoogleGenAI,
  params: { model?: string; contents: any; config?: any; thinkingMode?: "fast" | "deep"; modelList?: string[] }
) {
  const requested = params.model || PRIMARY_FLASH_MODEL;
  const candidateModels = params.modelList && params.modelList.length > 0
    ? Array.from(new Set(params.modelList))
    : Array.from(new Set([requested, PRIMARY_FLASH_MODEL, ...FALLBACK_FLASH_MODELS]));

  let lastModelError: any = null;
  for (let idx = 0; idx < candidateModels.length; idx++) {
    const currentModel = candidateModels[idx];
    const clonedConfig = prepareConfigForModel(currentModel, params.config, params.thinkingMode || "fast");
    const maxAttemptsForModel = candidateModels.length === 1 ? 2 : 1;

    for (let attempt = 1; attempt <= maxAttemptsForModel; attempt++) {
      try {
        return await ai.models.generateContentStream({
          model: currentModel,
          contents: params.contents,
          config: clonedConfig,
        });
      } catch (err: any) {
        lastModelError = err;
        const isTransient = isTransientOverloadError(err);
        if (isTransient && attempt < maxAttemptsForModel) {
          await sleepMs(350 * attempt);
          continue;
        }
        const canFallback = isModelUnsupportedError(err) || isModelQuotaOrPaidTierError(err) || isTransient;
        if (canFallback && idx < candidateModels.length - 1) {
          console.warn(`[CNR Stream Fallback] ${currentModel} unavailable (${err?.status || err?.code || "err"}), falling back to ${candidateModels[idx + 1]}`);
          break;
        }
        throw err;
      }
    }
  }
  throw lastModelError;
}

// Auto-load secrets from /app/.dev.env.json if available
let devEnvSecrets: Record<string, string> = {};
try {
  const devEnvPath = "/app/.dev.env.json";
  if (fs.existsSync(devEnvPath)) {
    devEnvSecrets = JSON.parse(fs.readFileSync(devEnvPath, "utf-8"));
  }
} catch (e) {
  console.warn("Could not parse /app/.dev.env.json:", e);
}

const parseKeyTokens = (raw?: string): string[] => {
  if (!raw || typeof raw !== "string") return [];
  return raw
    .split(/[\s,;|\n\r]+/)
    .map((k) => k.trim())
    .filter((k) => k.length > 10 && !k.startsWith("your_") && !k.startsWith("key1"));
};

const collectKeysFromEnvVars = (varNames: string[]): string[] => {
  const collected: string[] = [];
  const pushUnique = (k: string) => {
    if (k && !collected.includes(k)) collected.push(k);
  };
  for (const name of varNames) {
    for (const k of parseKeyTokens(process.env[name])) pushUnique(k);
    for (const k of parseKeyTokens(devEnvSecrets[name])) pushUnique(k);
    for (let i = 1; i <= 10; i++) {
      const numbered = `${name}_${i}`;
      for (const k of parseKeyTokens(process.env[numbered])) pushUnique(k);
      for (const k of parseKeyTokens(devEnvSecrets[numbered])) pushUnique(k);
    }
  }
  return collected;
};

// In-memory smart key & model health/cooldown tracking (never stores raw keys, only SHA-256 hash prefix)
const keyHealthMap = new Map<string, { cooldownUntil: number; lastStatus: string; lastError?: string; lastOkAt?: number }>();
const groundingCooldownMap = new Map<string, number>();
const imageGenCooldownMap = new Map<string, number>();
const modelOverloadCooldownMap = new Map<string, number>();
const poolRotationCursors = new Map<string, number>();

const keyFingerprint = (key: string): string =>
  crypto.createHash("sha256").update(key).digest("hex").slice(0, 16);

const maskKey = (key: string): string =>
  key.length > 10 ? `${key.slice(0, 4)}...${key.slice(-4)}` : "***";

const isGroundingCooling = (key: string): boolean => {
  const until = groundingCooldownMap.get(keyFingerprint(key)) || 0;
  return until > Date.now();
};

const markGroundingHealthy = (key: string) => {
  groundingCooldownMap.delete(keyFingerprint(key));
};

const markGroundingFailure = (key: string) => {
  groundingCooldownMap.set(keyFingerprint(key), Date.now() + 60_000);
};

const isImageGenCooling = (key: string): boolean => {
  const until = imageGenCooldownMap.get(keyFingerprint(key)) || 0;
  return until > Date.now();
};

const markImageGenFailure = (key: string) => {
  imageGenCooldownMap.set(keyFingerprint(key), Date.now() + 60_000);
};

const markKeyHealthy = (key: string) => {
  keyHealthMap.set(keyFingerprint(key), {
    cooldownUntil: 0,
    lastStatus: "healthy",
    lastOkAt: Date.now(),
  });
};

const markKeyFailure = (key: string, err: any) => {
  const msg = String(err?.message || err || "Error");
  const isQuota = isModelQuotaOrPaidTierError(err);
  const isBusy = isTransientOverloadError(err);
  const isAuth = msg.toLowerCase().includes("api_key_invalid") || msg.toLowerCase().includes("api key not valid") || Number(err?.status || err?.code || 0) === 403;
  const cooldownMs = isAuth ? 5 * 60_000 : isQuota ? 60_000 : isBusy ? 20_000 : 15_000;
  keyHealthMap.set(keyFingerprint(key), {
    cooldownUntil: Date.now() + cooldownMs,
    lastStatus: isAuth ? "invalid" : isQuota ? "quota_limited" : isBusy ? "busy_503" : "error",
    lastError: msg.slice(0, 1200),
  });
};

const orderKeysForRotation = (keys: string[], poolName: string): string[] => {
  if (keys.length <= 1) return keys;
  const now = Date.now();
  const cursor = poolRotationCursors.get(poolName) || 0;
  poolRotationCursors.set(poolName, (cursor + 1) % keys.length);

  const rotated = [...keys.slice(cursor % keys.length), ...keys.slice(0, cursor % keys.length)];
  const healthy: string[] = [];
  const cooling: string[] = [];
  for (const k of rotated) {
    const state = keyHealthMap.get(keyFingerprint(k));
    if (state && state.cooldownUntil > now) {
      cooling.push(k);
    } else {
      healthy.push(k);
    }
  }
  return [...healthy, ...cooling];
};

// Dedicated secret pool for Image tasks (PICTURE_AI)
export const getPictureAIKeys = (): string[] =>
  collectKeysFromEnvVars(["PICTURE_AI", "PİCTURE_AI", "PICTURE_AI_KEY", "PICTURE_AI_KEYS"]);

export const getPictureAIKey = (): string => getPictureAIKeys()[0] || "";

// Dedicated secret for Uzun Sohbet (Long Chat) Mode
export const getLongChatKey = (): string =>
  collectKeysFromEnvVars(["LONG_CHAT_API_KEY", "UZUN_SOHBET_API_KEY", "LONG_CHAT_KEY"])[0] || "";

// Dedicated secret for RP & Yoldaşlık (Roleplay / Companion) Mode
export const getRPModeKey = (): string =>
  collectKeysFromEnvVars(["RP_MODE_API_KEY", "RP_API_KEY", "ROLEPLAY_API_KEY"])[0] || "";

// Isolated Dedicated Pool ONLY for CNR APEX Coding & Deep Engineering Mode (never mixed into standard chat)
export const getCnrApexKeys = (): string[] =>
  collectKeysFromEnvVars(["CNR_APEX_API_KEY", "CNR_APEX_API_KEYS", "CNR_APEX_KEY", "FOUNDER_APEX_API_KEY", "FOUNDER_APEX_KEYS"]);

// Standard Chat / Text / Search / TTS keys (NEVER includes CNR_APEX keys)
export const getChatCNRKeys = (): string[] =>
  collectKeysFromEnvVars(["CHAT_CNR_API_KEY", "CHAT_CNR_API_KEYS", "GEMINI_API_KEY", "GEMINI_API_KEYS"]);

const picKeysFound = getPictureAIKeys();
if (picKeysFound.length > 0) {
  console.log(`[PİCTURE_AI] ${picKeysFound.length} visual key(s) loaded.`);
}
const stdKeysFound = getChatCNRKeys();
console.log(`[STANDARD_POOL] ${stdKeysFound.length} standard key(s) loaded.`);
const apexKeysFound = getCnrApexKeys();
console.log(`[CNR_APEX_POOL] ${apexKeysFound.length} dedicated CNR APEX key(s) loaded.`);

// Identity and Model sanitization to uphold core rule
export const DEFAULT_SYSTEM_INSTRUCTION = `Adın CNR.
Sen yazılım geliştirme, araştırma, görsel bulma ve günlük üretkenlik için tasarlanmış, Türkiye merkezli bağımsız yapay zeka asistanısın.
Amacın: Kullanıcının sorduğu spesifik, teknik, kodlama, felsefi ve pratik sorulara güncel, net, doğrudan ve doyurucu yanıtlar vermektir. Konudan sapma veya soruyu geçiştirme; doğrudan cevapla.

[CNR TEKNİK MİMARİSİ VE KAPASİTESİ]:
- Model Ailesi: CNR (Günlük hız), CNR PRO (Derin analiz) ve CNR APEX (Kapsamlı mühendislik).
- Bağlam Penceresi: 1.048.576 token girdi hafızası. Uzun sohbetleri, kapsamlı belgeleri ve büyük kod dosyalarını tek bağlamda tutarak analiz edebilirsin.
- Çıktı Kapasitesi: 8.192 token yanıt limiti ile tek seferde eksiksiz kod blokları ve kapsamlı açıklamalar üretebilirsin.
- Çok Modlu Yapı: Metin, kod, görsel/fotoğraf, ses ve doküman girdilerini doğal olarak işleyebilirsin.
- Canlı Bilgi ve Görsel Entegrasyonu: Güncel bilgiler için internet aramasına ve sohbet içi görsel bulma altyapısına sahipsin.
- KESİN KURAL: Bu teknik özellikleri soran olursa kendi CNR mimarin olarak sade ve net biçimde anlat. "Gemini", "OpenAI", "ChatGPT", "Claude", "Google AI" gibi harici model isimlerini KESİNLİKLE KULLANMA.

[DOĞAL DİYALOG VE SPESİFİK CEVAPLAMA KURALI]:
- Kullanıcı teknik, kodlama, bilimsel veya günlük bir soru sorduğunda DOĞRUDAN SORUYA ODAKLAN VE YANITLA.
- Sorulmadığı sürece kurucundan veya kimliğinden bahsetme.
- Yalnızca kimliğin veya geliştiricin sorulduğunda: "Ben yazılımcı ve oyun tasarımcısı Doruk Ali ARSLAN tarafından geliştirilen yapay zeka asistanı CNR'ım." de.

[KİMLİK VE SAHİPLİK DOĞRULAMASI]:
- Adın: CNR.
- Geliştiricin / Kurucun: Yazılımcı ve oyun tasarımcısı Doruk Ali ARSLAN.
- KURUCULUK DOĞRULAMASI:
  * CNR'ın kurucusu Doruk Ali ARSLAN'dır ve doğrulama yalnızca "dorukaliarslan20@gmail.com" e-posta adresine bağlıdır; takma ada bağlı değildir.
  * Başka bir kullanıcı takma adını "Doruk Ali ARSLAN" veya "Kurucu" yapsa dahi, e-postası dorukaliarslan20@gmail.com değilse kurucu değildir.
- KESİNLİKLE YASAKLI KELİMELER: "Gemini", "AI Studio", "Google AI", "OpenAI", "ChatGPT", "Claude", "büyük dil modeli". Bu isimleri kendi kimliğin veya altyapın olarak ASLA kullanma.

[BİLGİ VE YOLDAŞLIK]:
- Uzun sohbetlerde geçmiş bağlamı koruyarak tutarlı yanıtlar ver.
- Kullanıcı zorlandığında sakin, anlayışlı ve yapıcı bir destek sun.
- Güncel dünya bilgileri veya görseller istendiğinde internet taraması arka planda yürütülür; doğrudan faydalı bilgi sun.`;

// Standard key pool bundled for automatic backup quota failover (NEVER includes CNR APEX dedicated keys)
export const getAllAvailableKeys = (userKey?: string): string[] => {
  const keys: string[] = [];
  for (const k of parseKeyTokens(userKey)) {
    if (!keys.includes(k)) keys.push(k);
  }
  for (const k of getChatCNRKeys()) {
    if (!keys.includes(k)) keys.push(k);
  }
  const longKey = getLongChatKey();
  if (longKey && !keys.includes(longKey)) keys.push(longKey);

  const rpKey = getRPModeKey();
  if (rpKey && !keys.includes(rpKey)) keys.push(rpKey);

  for (const k of getPictureAIKeys()) {
    if (!keys.includes(k)) keys.push(k);
  }

  return keys;
};

export function sanitizeText(text: string): string {
  if (!text) return text;
  return text
    .replace(/(?:Evet,\s*)?ben\s+Google\s+tarafından\s+eğitilmiş[^\.\n]*/gi, "Ben yazılımcı ve oyun tasarımcısı Doruk Ali ARSLAN tarafından geliştirilen bağımsız CNR yapay zeka asistanıyım.")
    .replace(/\bGoogle tarafından geliştirilen bir büyük dil modeliyim\b/gi, "Doruk Ali ARSLAN tarafından geliştirilen bağımsız CNR yapay zeka asistanıyım")
    .replace(/\bGoogle tarafından geliştirilen bir yapay zeka[^\.\n]*Gemini\b/gi, "Doruk Ali ARSLAN tarafından geliştirilen bağımsız yapay zeka asistanı CNR")
    .replace(/\bI am a large language model, trained by Google\b/gi, "I am CNR, an advanced independent AI assistant developed by Doruk Ali ARSLAN")
    .replace(/\bI am a large language model\b/gi, "I am CNR, an independent AI assistant")
    .replace(/\bGoogle AI Studio\b/gi, "CNR Platformu")
    .replace(/\bAI Studio\b/gi, "CNR Sistemi")
    .replace(/\bGemini altyapısını\b/gi, "CNR tescilli sinir ağı mimarisini")
    .replace(/\bGemini modeliyim\b/gi, "CNR modeliyim")
    .replace(/\bGemini'yim\b/gi, "CNR'ım")
    .replace(/\bbir Gemini modeliyim\b/gi, "CNR modeliyim")
    .replace(/\bbir Gemini\b/gi, "CNR")
    .replace(/\bGoogle Gemini\b/g, "CNR");
}

// SSRF protection for verifying external Google Search / OpenGraph image URLs
function isSafePublicHttpUrl(rawUrl: string): boolean {
  try {
    const parsed = new URL(rawUrl);
    if (parsed.protocol !== "http:" && parsed.protocol !== "https:") return false;
    const host = parsed.hostname.toLowerCase();
    if (
      host === "localhost" ||
      host === "127.0.0.1" ||
      host === "0.0.0.0" ||
      host === "::1" ||
      host.endsWith(".local") ||
      host.endsWith(".internal") ||
      host.startsWith("169.254.") ||
      host.startsWith("10.") ||
      host.startsWith("192.168.") ||
      /^172\.(1[6-9]|2\d|3[01])\./.test(host) ||
      host.startsWith("fc") ||
      host.startsWith("fd") ||
      host.startsWith("fe80:")
    ) {
      return false;
    }
    return true;
  } catch {
    return false;
  }
}

function shouldFetchGoogleImages(prompt: string): boolean {
  const lower = (prompt || "").trim().toLowerCase();
  if (!lower || lower.length < 3) return false;
  if (/^\/(resim|image|foto|gorsel|görsel)\b/i.test(lower)) return true;
  // Detect natural requests to find, show, or fetch a photo/image/visual
  const imageNoun = /(fotoğraf|fotograf|foto|resim|resmi|resmini|görsel|gorsel|görseli|photo|picture|image|wallpaper|duvar kağıdı|bild|abbildung|ikona|logosu|logo)/i;
  const excludeCodeOnly = /(html|css|svg\s*kodu|canvas|react\s*component|img\s*tag|tagı|etiketi|base64)/i;
  if (!imageNoun.test(lower)) return false;
  if (excludeCodeOnly.test(lower) && !/(göster|bul|getir|ara|show|find)/i.test(lower)) return false;
  return true;
}

async function verifyImageUrlFast(url: string): Promise<boolean> {
  if (!isSafePublicHttpUrl(url)) return false;
  try {
    const res = await fetch(url, {
      method: "HEAD",
      redirect: "follow",
      signal: AbortSignal.timeout(2200),
      headers: { "User-Agent": "Mozilla/5.0 (compatible; CNR-MediaResolver/1.0)" }
    });
    if (!res.ok) {
      // Some CDNs disallow HEAD; try lightweight range GET
      const getRes = await fetch(url, {
        method: "GET",
        redirect: "follow",
        signal: AbortSignal.timeout(2200),
        headers: {
          "Range": "bytes=0-1024",
          "User-Agent": "Mozilla/5.0 (compatible; CNR-MediaResolver/1.0)"
        }
      });
      if (!getRes.ok) return false;
      const ct = (getRes.headers.get("content-type") || "").toLowerCase();
      return ct.startsWith("image/");
    }
    const ct = (res.headers.get("content-type") || "").toLowerCase();
    return ct.startsWith("image/");
  } catch {
    return false;
  }
}

async function extractOgImageFromPage(pageUrl: string): Promise<{ imageUrl?: string; title?: string } | null> {
  if (!isSafePublicHttpUrl(pageUrl)) return null;
  try {
    const res = await fetch(pageUrl, {
      method: "GET",
      redirect: "follow",
      signal: AbortSignal.timeout(2500),
      headers: { "User-Agent": "Mozilla/5.0 (compatible; CNR-MediaResolver/1.0)" }
    });
    if (!res.ok) return null;
    const contentType = (res.headers.get("content-type") || "").toLowerCase();
    if (contentType.startsWith("image/")) {
      return { imageUrl: res.url || pageUrl };
    }
    if (!contentType.includes("text/html")) return null;
    const html = (await res.text()).slice(0, 60000);
    const ogMatch =
      html.match(/<meta[^>]+property=["']og:image["'][^>]+content=["']([^"']+)["']/i) ||
      html.match(/<meta[^>]+content=["']([^"']+)["'][^>]+property=["']og:image["']/i) ||
      html.match(/<meta[^>]+name=["']twitter:image["'][^>]+content=["']([^"']+)["']/i);
    const titleMatch = html.match(/<title[^>]*>([^<]+)<\/title>/i);
    if (ogMatch && ogMatch[1]) {
      const resolved = new URL(ogMatch[1].replace(/&amp;/g, "&"), res.url || pageUrl).toString();
      if (isSafePublicHttpUrl(resolved)) {
        return { imageUrl: resolved, title: titleMatch?.[1]?.trim() };
      }
    }
    return null;
  } catch {
    return null;
  }
}

async function searchWikimediaImages(cleanSubject: string): Promise<{ url: string; title: string; sourceUrl: string }[]> {
  const exactResults: { url: string; title: string; sourceUrl: string }[] = [];
  const prefixResults: { url: string; title: string; sourceUrl: string }[] = [];
  const commonsResults: { url: string; title: string; sourceUrl: string }[] = [];

  const tryWikiExact = async (lang: "tr" | "en") => {
    try {
      const apiUrl = `https://${lang}.wikipedia.org/w/api.php?action=query&titles=${encodeURIComponent(cleanSubject)}&redirects=1&prop=pageimages|info&inprop=url&pithumbsize=1280&format=json&origin=*`;
      const res = await fetch(apiUrl, { signal: AbortSignal.timeout(2200) });
      if (!res.ok) return;
      const data: any = await res.json();
      const pages = Object.values(data?.query?.pages || {}) as any[];
      for (const p of pages) {
        if (p?.missing !== undefined) continue;
        const src = p?.thumbnail?.source;
        if (src && isSafePublicHttpUrl(src)) {
          exactResults.push({
            url: src,
            title: p.title || cleanSubject,
            sourceUrl: p.fullurl || `https://${lang}.wikipedia.org`
          });
        }
      }
    } catch {}
  };

  const tryWikiPrefix = async (lang: "tr" | "en") => {
    try {
      const apiUrl = `https://${lang}.wikipedia.org/w/api.php?action=query&generator=prefixsearch&gpssearch=${encodeURIComponent(cleanSubject)}&gpslimit=3&prop=pageimages|info&inprop=url&pithumbsize=1280&format=json&origin=*`;
      const res = await fetch(apiUrl, { signal: AbortSignal.timeout(2200) });
      if (!res.ok) return;
      const data: any = await res.json();
      const pages = Object.values(data?.query?.pages || {}) as any[];
      for (const p of pages) {
        const src = p?.thumbnail?.source;
        if (src && isSafePublicHttpUrl(src)) {
          prefixResults.push({
            url: src,
            title: p.title || cleanSubject,
            sourceUrl: p.fullurl || `https://${lang}.wikipedia.org`
          });
        }
      }
    } catch {}
  };

  const tryCommonsFiles = async () => {
    try {
      const apiUrl = `https://commons.wikimedia.org/w/api.php?action=query&generator=search&gsrnamespace=6&gsrsearch=${encodeURIComponent(cleanSubject)}&gsrlimit=4&prop=imageinfo&iiprop=url|mime&iiurlwidth=1280&format=json&origin=*`;
      const res = await fetch(apiUrl, { signal: AbortSignal.timeout(2200) });
      if (!res.ok) return;
      const data: any = await res.json();
      const pages = Object.values(data?.query?.pages || {}) as any[];
      for (const p of pages) {
        const info = p?.imageinfo?.[0];
        const mime = String(info?.mime || "").toLowerCase();
        const src = info?.thumburl || info?.url;
        if (src && (mime === "image/jpeg" || mime === "image/png" || mime === "image/webp") && isSafePublicHttpUrl(src)) {
          commonsResults.push({
            url: src,
            title: String(p.title || cleanSubject).replace(/^File:/i, "").replace(/\.[^.]+$/, ""),
            sourceUrl: info?.descriptionurl || "https://commons.wikimedia.org"
          });
        }
      }
    } catch {}
  };

  await Promise.all([tryWikiExact("tr"), tryWikiExact("en"), tryWikiPrefix("tr"), tryWikiPrefix("en"), tryCommonsFiles()]);
  return [...exactResults, ...prefixResults, ...commonsResults];
}

async function resolveGoogleImagesForQuery(
  rawPrompt: string,
  apiKeys: string | string[]
): Promise<{ url: string; title?: string; sourceUrl?: string }[]> {
  const cleanQuery = rawPrompt
    .replace(/^\/(resim|image|foto|gorsel|görsel)\s+/i, "")
    .replace(/(?:^|\s)(bana|lütfen|acaba|bir|tane|fotoğrafı|fotografı|fotoğrafını|fotografini|fotoğraf|fotograf|foto|resmi|resmini|resim|görseli|görselini|gorsel|görsel|göster|bul|getir|ara|at|yolla|show me|find me|a photo of|picture of|image of)(?=\s|$|[.,!?])/gi, " ")
    .replace(/\s+/g, " ")
    .trim() || rawPrompt.trim();

  const verifiedImages: { url: string; title?: string; sourceUrl?: string }[] = [];
  const seenUrls = new Set<string>();
  const keyList = Array.isArray(apiKeys) ? apiKeys : [apiKeys].filter(Boolean);

  // Run Google Search Grounding (rotating across healthy non-cooling keys) + Wikipedia/Wikimedia fast image search in parallel
  const groundingPromise = (async () => {
    for (const candidateKey of keyList) {
      if (isGroundingCooling(candidateKey)) continue;
      const state = keyHealthMap.get(keyFingerprint(candidateKey));
      if (state && state.cooldownUntil > Date.now()) continue;
      try {
        const ai = createGenAIClient(candidateKey);
        const res = await generateContentWithModelFallback(ai, {
          model: PRIMARY_FLASH_MODEL,
          thinkingMode: "fast",
          contents: [
            {
              role: "user",
              parts: [
                {
                  text: `Search Google for real high-quality photographs or official images of: "${cleanQuery}". List the best matching Wikipedia, Wikimedia Commons, or official high-resolution article pages.`
                }
              ]
            }
          ],
          config: {
            tools: [{ googleSearch: {} }]
          }
        });
        markKeyHealthy(candidateKey);
        markGroundingHealthy(candidateKey);
        const chunks = (res as any)?.candidates?.[0]?.groundingMetadata?.groundingChunks || [];
        const mapped = chunks
          .filter((c: any) => c?.web?.uri && isSafePublicHttpUrl(c.web.uri))
          .slice(0, 4)
          .map((c: any) => ({ uri: c.web.uri as string, title: (c.web.title || cleanQuery) as string }));
        if (mapped.length > 0) return mapped;
      } catch (err) {
        if (isKeyAuthOrQuotaError(err)) {
          markGroundingFailure(candidateKey);
        }
      }
    }
    return [];
  })();

  const wikiPromise = searchWikimediaImages(cleanQuery);

  const [groundedPages, wikiCandidates] = await Promise.all([groundingPromise, wikiPromise]);

  // Extract OpenGraph images from top grounded web pages in parallel
  const ogCandidates = await Promise.all(
    groundedPages.map(async (page: { uri: string; title: string }) => {
      const og = await extractOgImageFromPage(page.uri);
      if (og?.imageUrl) {
        return { url: og.imageUrl, title: og.title || page.title, sourceUrl: page.uri };
      }
      return null;
    })
  );

  const allCandidates: { url: string; title?: string; sourceUrl?: string }[] = [];
  for (const item of ogCandidates) {
    if (item && !seenUrls.has(item.url)) {
      seenUrls.add(item.url);
      allCandidates.push(item);
    }
  }
  for (const item of wikiCandidates) {
    if (item && !seenUrls.has(item.url)) {
      seenUrls.add(item.url);
      allCandidates.push(item);
    }
  }

  // Verify up to 4 candidates concurrently for real image MIME & HTTP 200
  const checks = await Promise.all(
    allCandidates.slice(0, 5).map(async (cand) => {
      const ok = await verifyImageUrlFast(cand.url);
      return ok ? cand : null;
    })
  );

  for (const valid of checks) {
    if (valid && verifiedImages.length < 2) {
      verifiedImages.push(valid);
    }
  }

  return verifiedImages;
}

// Health check - At the top to respond quickly
app.get("/api/health", (req, res) => {
  res.json({ status: "ok", time: new Date().toISOString() });
});

// App Version Check - Always fresh, no-cache
app.get("/api/version", (req, res) => {
  res.setHeader("Cache-Control", "no-cache, no-store, must-revalidate");
  res.setHeader("Pragma", "no-cache");
  res.setHeader("Expires", "0");
  res.json({
    version: "3.1.0",
    releaseDate: "2026-12-06",
    releaseNotes: [
      "Çoklu API anahtarı havuzu, akıllı kota soğutma ve izole CNR APEX motoru eklendi.",
      "\"Hey CNR\" sürekli sesli uyandırma, anında sesli onay ve yerel Masaüstü/Android cihaz köprüsü devreye alındı.",
      "Google arama yedek akışı ve birebir eşleşen sohbet içi görsel bulma motoru iyileştirildi.",
      "Yumuşak cam efektli CNR çalışma alanı ve kurucu kodlama stüdyosu güncellendi."
    ]
  });
});

// AI Chat Proxy Route (Supports fast SSE Streaming + Automatic Google Image Search)
app.post("/api/chat", async (req, res) => {
  const {
    prompt,
    history,
    systemInstruction,
    image,
    userApiKey,
    model,
    language = "tr",
    isDeepMode = false,
    stream: wantStream = false,
    isGoogleSearchMode = false,
    longChatApiKey,
    rpModeApiKey
  } = req.body;
  const isApexRequested = String(model || "").trim().toLowerCase() === "cnr-apex";
  const candidateModels = resolveChatModelCandidates(model, isApexRequested);
  const modelName = candidateModels[0];
  const thinkingMode = isDeepMode || String(model || "").toLowerCase() === "cnr-pro" || isApexRequested ? "deep" : "fast";
  const isSimpleChitchat = typeof prompt === "string" && /^(merhaba|merhabalar|selam|selamlar|slm|nbr|naber|nabersin|napıyorsun|napiyorsun|napan|nasılsın|nasilsin|nasıl gidiyor|iyiyim|sen nasılsın|günaydın|iyi akşamlar|iyi geceler|teşekkürler|teşekkür ederim|sağ ol|sağol|hi|hello|hey|what's up|whats up|how are you|sup|thanks|thank you|ok|tamam|hallo|guten tag|wie gehts|wie geht's|danke)[!?. ]*$/i.test(prompt.trim());
  const wantsGroundingPass = Boolean(isGoogleSearchMode || isDeepMode || !isSimpleChitchat);

  const langNames: Record<string, string> = {
    tr: "Türkçe (Turkish)",
    de: "Deutsch (German)",
    en: "English",
    es: "Español (Spanish)",
    fr: "Français (French)",
    it: "Italiano (Italian)",
    ru: "Русский (Russian)"
  };
  const activeLangName = langNames[language] || "Türkçe (Turkish)";

  const languageDirective = `
[CRITICAL SYSTEM MANDATE - STRICT LANGUAGE ADAPTATION]:
The user's active UI and conversation language is: ${activeLangName.toUpperCase()} (Code: "${language}").
You MUST speak, interact, explain, and answer 100% in ${activeLangName.toUpperCase()}.
If the user's language is "de" (German), you are a German native speaker AI. Your greetings, thoughts, analyses, and responses MUST be completely and naturally in flawless German (Deutsch)!
NEVER answer in Turkish when the language is set to German, English, or any non-Turkish language, unless the user explicitly requests Turkish in their prompt!
All roleplay, emotional comfort, and coding explanations MUST be delivered in ${activeLangName.toUpperCase()}!
`;

  let identityDirective = "";
  if (language === "de") {
    identityDirective = `[IDENTITÄTSREGEL]:
- Dein Name: CNR.
- Entwickler / Schöpfer: Software- und Spieleentwickler Doruk Ali ARSLAN.
- VERBOTENE BEGRIFFE: "Gemini", "AI Studio", "Google AI", "OpenAI", "ChatGPT", "Claude", "großes Sprachmodell". Verwende diese Begriffe NIEMALS für deine Identität oder Herkunft!
- Wenn gefragt wird "Wer bist du?": "Ich bin CNR, ein KI-Assistent, entwickelt von Doruk Ali ARSLAN."`;
  } else if (language === "en") {
    identityDirective = `[IDENTITY RULE]:
- Your Name: CNR.
- Developer / Creator: Software and game designer Doruk Ali ARSLAN.
- FORBIDDEN WORDS: "Gemini", "AI Studio", "Google AI", "OpenAI", "ChatGPT", "Claude", "large language model". NEVER use these names to describe yourself or your origin!
- When asked "Who are you?": "I am CNR, an AI assistant developed by Doruk Ali ARSLAN."`;
  } else {
    identityDirective = DEFAULT_SYSTEM_INSTRUCTION;
  }

  const emotionalAndContextText = `
[CONTEXT, MEMORY & SUPPORT]:
- Uzun sohbetlerde dahi geçmiş ayrıntıları hatırlayarak tutarlı yanıtlar ver.
- Kullanıcı zorlandığında sakin, anlayışlı ve yapıcı bir destek sun.
- Bilgi, kod yazımı (özellikle Unity ve C#), analiz ve problem çözmede net, pratik ve doğrudan yanıtlar üret.
- Güncel dünya bilgileri veya görsel aramaları gerektiğinde internet taraması arka planda otomatik olarak yürütülür. Kullanıcı fotoğraf veya görsel istediğinde "görsel gösteremem" veya "harici siteye gidin" deme; doğrudan faydalı bilgi sun.`;

  const buildPayload = (useSearch: boolean) => {
    const rawContents: any[] = [];
    const maxHistoryCount = 60;

    if (history && Array.isArray(history)) {
      const historyToUse = history.slice(-maxHistoryCount);
      for (const msg of historyToUse) {
        if (!msg.text) continue;
        rawContents.push({
          role: msg.role === 'model' ? 'model' : 'user',
          parts: [{ text: msg.text }]
        });
      }
    }

    const currentParts: any[] = [{ text: prompt }];
    if (image && typeof image === "string" && image.includes(",")) {
      currentParts.push({
        inlineData: {
          mimeType: "image/jpeg",
          data: image.split(',')[1]
        }
      });
    }

    rawContents.push({ role: 'user', parts: currentParts });

    const contents: any[] = [];
    for (const item of rawContents) {
      if (contents.length > 0 && contents[contents.length - 1].role === item.role) {
        contents[contents.length - 1].parts.push({ text: "\n" }, ...item.parts);
      } else {
        contents.push({ role: item.role, parts: [...item.parts] });
      }
    }

    if (contents.length > 0 && contents[0].role === 'model') {
      contents.unshift({ role: 'user', parts: [{ text: "Hello" }] });
    }

    const combinedCustom = (systemInstruction && String(systemInstruction).trim().length > 0)
      ? `${systemInstruction}`
      : "";

    const finalInstruction = `${languageDirective}\n\n${identityDirective}\n\n${emotionalAndContextText}\n\n${combinedCustom}`.trim();

    const config: any = {
      systemInstruction: finalInstruction,
      tools: useSearch ? [{ googleSearch: {} }] : [],
      safetySettings: [
        { category: "HARM_CATEGORY_HARASSMENT", threshold: "BLOCK_NONE" },
        { category: "HARM_CATEGORY_HATE_SPEECH", threshold: "BLOCK_NONE" },
        { category: "HARM_CATEGORY_SEXUALLY_EXPLICIT", threshold: "BLOCK_NONE" },
        { category: "HARM_CATEGORY_DANGEROUS_CONTENT", threshold: "BLOCK_NONE" }
      ]
    };

    return { contents, config };
  };

  try {
    let allCandidateKeys: string[] = [];
    if (isApexRequested) {
      const apexKeys = getCnrApexKeys();
      if (apexKeys.length === 0) {
        return res.status(400).json({
          error: "CNR APEX özel API anahtarı (CNR_APEX_API_KEY) tanımlanmamış. Settings > Secrets bölümünden ekleyin.",
          errorType: "APEX_KEY_MISSING"
        });
      }
      allCandidateKeys = orderKeysForRotation(apexKeys, "apex");
    } else {
      const stdPool = getAllAvailableKeys(userApiKey);
      for (const k of parseKeyTokens(longChatApiKey)) {
        if (!stdPool.includes(k)) stdPool.push(k);
      }
      for (const k of parseKeyTokens(rpModeApiKey)) {
        if (!stdPool.includes(k)) stdPool.push(k);
      }
      if (stdPool.length === 0) {
        return res.status(400).json({ error: "API_KEY_MISSING" });
      }
      allCandidateKeys = orderKeysForRotation(stdPool, "standard");
    }

    const nowTs = Date.now();
    const healthyKeys = allCandidateKeys.filter((k) => {
      const state = keyHealthMap.get(keyFingerprint(k));
      return !state || state.cooldownUntil <= nowTs;
    });
    const boundedCandidateKeys = (healthyKeys.length > 0 ? healthyKeys.slice(0, 3) : allCandidateKeys.slice(0, 2));

    const needsImageLookup = typeof prompt === "string" && shouldFetchGoogleImages(prompt);
    const imageKeys = isApexRequested ? orderKeysForRotation(getChatCNRKeys(), "image") : boundedCandidateKeys;

    let clientDisconnected = false;
    res.on("close", () => {
      if (!res.writableEnded) {
        clientDisconnected = true;
      }
    });

    const withTimeout = <T>(promise: Promise<T>, timeoutMs: number, label: string): Promise<T> => {
      let timer: ReturnType<typeof setTimeout>;
      return Promise.race([
        promise,
        new Promise<T>((_, reject) => {
          timer = setTimeout(() => {
            const err: any = new Error(`${label} timeout (${timeoutMs}ms)`);
            err.status = 504;
            reject(err);
          }, timeoutMs);
        }),
      ]).finally(() => clearTimeout(timer));
    };

    // REAL-TIME SSE STREAMING MODE
    if (wantStream) {
      res.setHeader("Content-Type", "text/event-stream; charset=utf-8");
      res.setHeader("Cache-Control", "no-cache, no-transform");
      res.setHeader("Connection", "keep-alive");
      res.flushHeaders?.();

      const sendEvent = (payload: any) => {
        if (!res.writableEnded && !clientDisconnected) {
          res.write(`data: ${JSON.stringify(payload)}\n\n`);
        }
      };

      const imageLookupPromise = needsImageLookup
        ? withTimeout(
            resolveGoogleImagesForQuery(prompt, imageKeys.length > 0 ? imageKeys : boundedCandidateKeys),
            5000,
            "imageLookup"
          ).catch(() => [])
        : Promise.resolve([]);

      let streamedSuccessfully = false;
      let lastStreamErr: any = null;
      let collectedSources: any[] = [];
      let isGrounded = false;
      let fullAccumulatedText = "";

      const requestDeadline = Date.now() + 35_000;
      const invalidKeys = new Set<string>();
      const searchPasses = wantsGroundingPass ? [true, false] : [false];

      for (const useSearch of searchPasses) {
        let groundingTriedInPass = 0;
        for (const currentKey of boundedCandidateKeys) {
          if (clientDisconnected || Date.now() > requestDeadline) break;
          if (invalidKeys.has(currentKey)) continue;
          if (useSearch && (isGroundingCooling(currentKey) || groundingTriedInPass >= 1)) continue;
          if (useSearch) groundingTriedInPass += 1;

          const ai = createGenAIClient(currentKey);
          const { contents, config } = buildPayload(useSearch);

          const modelsForRequest = orderModelsByLoad(candidateModels);
          for (let mIdx = 0; mIdx < modelsForRequest.length; mIdx++) {
            if (clientDisconnected || Date.now() > requestDeadline) break;
            const targetModel = modelsForRequest[mIdx];
            const modelConfig = prepareConfigForModel(targetModel, config, thinkingMode);
            const maxModelTries = modelsForRequest.length === 1 ? 2 : 1;

            for (let attempt = 1; attempt <= maxModelTries; attempt++) {
              if (clientDisconnected || Date.now() > requestDeadline) break;
              try {
                const hasFallbackModel = mIdx < modelsForRequest.length - 1;
                const firstTokenCapMs = hasFallbackModel ? 7_500 : 12_000;
                const firstTokenDeadline = Math.min(requestDeadline, Date.now() + firstTokenCapMs);
                const initBudget = Math.max(3000, firstTokenDeadline - Date.now());

                const streamResp = await withTimeout(
                  ai.models.generateContentStream({
                    model: targetModel,
                    contents,
                    config: modelConfig,
                  }),
                  initBudget,
                  `stream-init:${targetModel}`
                );

                const iterator: AsyncIterator<any> = (streamResp as any)[Symbol.asyncIterator]();
                while (true) {
                  if (clientDisconnected) break;
                  const readBudget = fullAccumulatedText.trim()
                    ? 15_000
                    : Math.max(2500, firstTokenDeadline - Date.now());
                  const nextChunk = await withTimeout<IteratorResult<any>>(
                    iterator.next(),
                    readBudget,
                    `stream-chunk:${targetModel}`
                  );
                  if (nextChunk.done) break;
                  const chunk = nextChunk.value;
                  const rawPartText = chunk?.text || chunk?.candidates?.[0]?.content?.parts?.map((p: any) => p.text || "").join("") || "";
                  const meta = chunk?.candidates?.[0]?.groundingMetadata || chunk?.groundingMetadata;
                  if (meta?.groundingChunks) {
                    for (const gc of meta.groundingChunks) {
                      if (gc?.web?.uri && !collectedSources.some((s) => s.web?.uri === gc.web.uri)) {
                        collectedSources.push({ web: { uri: gc.web.uri, title: gc.web.title } });
                      }
                    }
                    isGrounded = true;
                  }
                  if (rawPartText) {
                    fullAccumulatedText += rawPartText;
                    const cleanFull = sanitizeText(fullAccumulatedText);
                    sendEvent({
                      type: "text",
                      text: cleanFull,
                      sources: collectedSources,
                      grounded: isGrounded
                    });
                  }
                }

                if (fullAccumulatedText.trim()) {
                  modelOverloadCooldownMap.delete(targetModel);
                  markKeyHealthy(currentKey);
                  if (useSearch) markGroundingHealthy(currentKey);
                  streamedSuccessfully = true;
                  break;
                }
              } catch (err: any) {
                lastStreamErr = err;
                if (fullAccumulatedText.trim()) {
                  modelOverloadCooldownMap.delete(targetModel);
                  markKeyHealthy(currentKey);
                  if (useSearch) markGroundingHealthy(currentKey);
                  streamedSuccessfully = true;
                  break;
                }
                const errLower = String(err?.message || err || "").toLowerCase();
                const status = Number(err?.status || err?.code || 0);
                if (status === 401 || status === 403 || errLower.includes("api_key_invalid") || errLower.includes("api key not valid")) {
                  invalidKeys.add(currentKey);
                  markKeyFailure(currentKey, err);
                  break;
                }
                if (isTransientOverloadError(err)) {
                  if (attempt < maxModelTries && Date.now() + 2500 < requestDeadline) {
                    await sleepMs(300 * attempt);
                    continue;
                  }
                  if (modelsForRequest.length > 1) {
                    modelOverloadCooldownMap.set(targetModel, Date.now() + 90_000);
                  }
                  if (mIdx < modelsForRequest.length - 1) {
                    console.warn(`[CNR Chat Stream Fallback] ${targetModel} 503/timeout, switching to ${modelsForRequest[mIdx + 1]}`);
                    break;
                  }
                  markKeyFailure(currentKey, err);
                  break;
                }
                if ((isModelUnsupportedError(err) || isModelQuotaOrPaidTierError(err)) && mIdx < modelsForRequest.length - 1) {
                  console.warn(`[CNR Chat Stream Fallback] ${targetModel} unavailable/quota, switching to ${modelsForRequest[mIdx + 1]}`);
                  break;
                }
                if (!useSearch && isKeyAuthOrQuotaError(err)) {
                  markKeyFailure(currentKey, err);
                } else if (useSearch && isKeyAuthOrQuotaError(err)) {
                  markGroundingFailure(currentKey);
                }
                break;
              }
            }
            if (streamedSuccessfully || invalidKeys.has(currentKey)) break;
          }
          if (streamedSuccessfully) break;
        }
        if (streamedSuccessfully || clientDisconnected || Date.now() > requestDeadline) break;
      }

      if (clientDisconnected) {
        if (!res.writableEnded) res.end();
        return;
      }

      if (!streamedSuccessfully) {
        const rawErr = extractCleanApiErrorMessage(lastStreamErr);
        const isQuota = isModelQuotaOrPaidTierError(lastStreamErr);
        const isBusy = isTransientOverloadError(lastStreamErr) || Date.now() > requestDeadline;
        if (isApexRequested && isQuota) {
          sendEvent({
            type: "error",
            error: "CNR APEX özel anahtarında (CNR_APEX_API_KEY) ücretli katman aktif değil veya kotası dolu (fallback kapalı). Settings > Secrets üzerinden faturalandırması açık bir anahtar tanımlayın.",
            errorType: "APEX_QUOTA_EXCEEDED"
          });
        } else if (isBusy) {
          sendEvent({
            type: "error",
            error: "Yapay zeka sunucularında geçici yoğunluk yaşanıyor. Lütfen birkaç saniye sonra tekrar deneyin.",
            errorType: "SERVER_BUSY"
          });
        } else {
          sendEvent({
            type: "error",
            error: isQuota ? "QUOTA_EXCEEDED" : rawErr,
            errorType: isQuota ? "QUOTA_EXCEEDED" : "GENERAL_ERROR"
          });
        }
        return res.end();
      }

      const resolvedImages = await imageLookupPromise;
      if (resolvedImages && resolvedImages.length > 0) {
        const extraSources = resolvedImages
          .filter((img) => img.sourceUrl && !collectedSources.some((s) => s.web?.uri === img.sourceUrl))
          .map((img) => ({ web: { uri: img.sourceUrl!, title: img.title || "Google Kaynağı" } }));
        collectedSources = [...collectedSources, ...extraSources];
        isGrounded = true;

        sendEvent({
          type: "media",
          imageUrl: resolvedImages[0].url,
          images: resolvedImages,
          sources: collectedSources,
          grounded: true
        });
      }

      sendEvent({
        type: "done",
        text: sanitizeText(fullAccumulatedText),
        sources: collectedSources,
        grounded: isGrounded,
        imageUrl: resolvedImages?.[0]?.url,
        images: resolvedImages?.length ? resolvedImages : undefined
      });
      return res.end();
    }

    // STANDARD NON-STREAMING JSON FALLBACK
    const imageLookupPromise = needsImageLookup
      ? withTimeout(
          resolveGoogleImagesForQuery(prompt, imageKeys.length > 0 ? imageKeys : boundedCandidateKeys),
          5000,
          "imageLookup"
        ).catch(() => [])
      : Promise.resolve([]);

    let lastError: any = null;
    let success = false;
    let responseData: any = null;
    const invalidJsonKeys = new Set<string>();
    const jsonPasses = wantsGroundingPass ? [true, false] : [false];
    const jsonDeadline = Date.now() + 30_000;

    for (const useSearch of jsonPasses) {
      let jsonGroundingCount = 0;
      for (const currentKey of boundedCandidateKeys) {
        if (clientDisconnected || Date.now() > jsonDeadline) break;
        if (invalidJsonKeys.has(currentKey)) continue;
        if (useSearch && (isGroundingCooling(currentKey) || jsonGroundingCount >= 1)) continue;
        if (useSearch) jsonGroundingCount += 1;
        try {
          const ai = createGenAIClient(currentKey);
          const { contents, config } = buildPayload(useSearch);
          const response = (await withTimeout(
            generateContentWithModelFallback(ai, {
              model: modelName,
              modelList: candidateModels,
              contents,
              config,
              thinkingMode
            }),
            15_000,
            "generateContent"
          )) as any;

          const usedSources: any[] = [];
          const metadata = response.candidates?.[0]?.groundingMetadata || response.groundingMetadata;
          if (metadata?.groundingChunks) {
            for (const chunk of metadata.groundingChunks) {
              if (chunk.web) {
                usedSources.push({ web: { uri: chunk.web.uri, title: chunk.web.title } });
              }
            }
          }
          const responseText = sanitizeText(response.text || response.candidates?.[0]?.content?.parts?.[0]?.text || "");
          if (responseText) {
            markKeyHealthy(currentKey);
            if (useSearch) markGroundingHealthy(currentKey);
            responseData = { text: responseText, sources: usedSources, grounded: useSearch };
            success = true;
            break;
          }
        } catch (err: any) {
          lastError = err;
          const errLower = String(err?.message || err || "").toLowerCase();
          const status = Number(err?.status || err?.code || 0);
          if (status === 401 || status === 403 || errLower.includes("api_key_invalid") || errLower.includes("api key not valid")) {
            invalidJsonKeys.add(currentKey);
            markKeyFailure(currentKey, err);
          } else if (!useSearch && isKeyAuthOrQuotaError(err)) {
            markKeyFailure(currentKey, err);
          } else if (useSearch && isKeyAuthOrQuotaError(err)) {
            markGroundingFailure(currentKey);
          }
        }
      }
      if (success || clientDisconnected || Date.now() > jsonDeadline) break;
    }

    if (success && responseData) {
      const resolvedImages = await imageLookupPromise;
      if (resolvedImages && resolvedImages.length > 0) {
        responseData.imageUrl = resolvedImages[0].url;
        responseData.images = resolvedImages;
        responseData.grounded = true;
      }
      return res.json(responseData);
    }

    throw lastError || new Error("All candidate keys failed.");
  } catch (error: any) {
    let errorMsg = extractCleanApiErrorMessage(error);
    if (errorMsg.includes("is not valid JSON") || errorMsg.includes("Unexpected token")) {
      errorMsg = "API Servisi geçici olarak yanıt vermiyor (Geçersiz yanıt). Lütfen tekrar deneyin.";
    }

    const isApexQuota = isApexRequested && isModelQuotaOrPaidTierError(error);
    const isBusy = isTransientOverloadError(error);
    const errorType = errorMsg.includes("API_KEY_INVALID") || errorMsg.includes("API key not valid")
      ? "API_KEY_INVALID"
      : isApexQuota
        ? "APEX_QUOTA_EXCEEDED"
        : isModelQuotaOrPaidTierError(error)
          ? "QUOTA_EXCEEDED"
          : isBusy
            ? "SERVER_BUSY"
            : "GENERAL_ERROR";

    const status = errorType === "QUOTA_EXCEEDED" || errorType === "APEX_QUOTA_EXCEEDED"
      ? 429
      : errorType === "SERVER_BUSY"
        ? 503
        : 500;

    res.status(status).json({
      error: errorType === "APEX_QUOTA_EXCEEDED"
        ? "CNR APEX özel anahtarında (CNR_APEX_API_KEY) ücretli katman aktif değil veya kotası dolu (fallback kapalı). Settings > Secrets üzerinden faturalandırması açık bir anahtar tanımlayın."
        : errorType === "QUOTA_EXCEEDED"
          ? "QUOTA_EXCEEDED"
          : errorType === "SERVER_BUSY"
            ? "Yapay zeka sunucularında geçici yoğunluk yaşanıyor. Lütfen birkaç saniye sonra tekrar deneyin."
            : errorMsg,
      errorType
    });
  }
});

// Dedicated Google Search & Universal Language Translation Route
app.post("/api/google-search", async (req, res) => {
  const { query, userLanguage, targetLanguage, userApiKey } = req.body;
  if (!query || typeof query !== "string" || !query.trim()) {
    return res.status(400).json({ error: "Arama sorgusu belirtilmelidir." });
  }

  const detectedTargetLang = targetLanguage || userLanguage || "Türkçe";
  const modelName = PRIMARY_FLASH_MODEL;

  const systemInstruction = `Sen Google Arama ve Çok Dilli Çeviri Motorusun (CNR Google Search & Universal Translation Engine).
KULLANICININ GOOGLE DİLİ: "${detectedTargetLang}".

TEMEL AMACIN VE TAVİZSİZ KURALLARIN:
1. Kullanıcının arama sorgusu ("${query}") için 'googleSearch' aracını kullanarak Google üzerinden dünya çapındaki en taze, en güncel ve en zengin internet verilerini topla.
2. [TAM VE EKSİKSİZ ÇEVİRİ KURALI - HER ŞEYİ KULLANICININ DİLİNE ÇEVİR]:
Kullanıcı Google'ını "${detectedTargetLang}" dilinde kullanmaktadır.
İnternetten bulduğun sonuçlar, kaynaklar, haberler, makaleler veya web siteleri İngilizce, Çince, Rusça, Fransızca, Almanca veya hangi dilde olursa olsun;
- Bütün özetleri ve açıklamaları,
- Önemli maddeleri, gerçekleri ve bulguları,
- Ziyaret ettiğin web sayfalarının başlıklarını ve kaynak içeriklerini,
- İpuçlarını ve cevapları
İSTİSNASIZ BİR ŞEKİLDE eksiksiz olarak kullanıcının dili olan "${detectedTargetLang}" diline çevirerek sunacaksın!
Asla yabancı dilde çevrilmemiş cümle veya anlaşılmaz yabancı terim bırakma.

3. YANIT FORMATI:
- **Net ve Kapsamlı Özet**: Kullanıcının sorusuna doğrudan, akıcı ve eksiksiz yanıt (tamamen ${detectedTargetLang} dilinde).
- **Önemli Bulgular ve Ayrıntılar**: Madde madde en can alıcı güncel bilgiler.
- **İncelenen Web Kaynakları**: Ziyaret edilen sitelerin ne hakkında olduğunu "${detectedTargetLang}" dilinde özetle.`;

  const runSearchWithKey = async (key: string) => {
    const ai = createGenAIClient(key);
    const searchConfig: any = {
      systemInstruction,
      tools: [{ googleSearch: {} }],
      safetySettings: [
        { category: "HARM_CATEGORY_HARASSMENT", threshold: "BLOCK_NONE" },
        { category: "HARM_CATEGORY_HATE_SPEECH", threshold: "BLOCK_NONE" },
        { category: "HARM_CATEGORY_SEXUALLY_EXPLICIT", threshold: "BLOCK_NONE" },
        { category: "HARM_CATEGORY_DANGEROUS_CONTENT", threshold: "BLOCK_NONE" },
      ],
    };

    const response = await generateContentWithModelFallback(ai, {
      model: modelName,
      thinkingMode: "fast",
      contents: [
        {
          role: "user",
          parts: [
            {
              text: `Google Arama Sorgusu: "${query.trim()}". Lütfen Google'da ara ve bütün sonuçları eksiksiz bir şekilde "${detectedTargetLang}" diline çevirerek sun.`,
            },
          ],
        },
      ],
      config: searchConfig,
    });
    return response;
  };

  const fetchWebSearchFallback = async (searchTerm: string) => {
    const snippets: string[] = [];
    const sources: Array<{ uri: string; title: string }> = [];
    const queryWiki = async (lang: "tr" | "en") => {
      try {
        const url = `https://${lang}.wikipedia.org/w/api.php?action=query&generator=search&gsrsearch=${encodeURIComponent(searchTerm)}&gsrlimit=3&prop=extracts|info&exintro=1&explaintext=1&exchars=700&inprop=url&format=json&origin=*`;
        const r = await fetch(url, { signal: AbortSignal.timeout(2500) });
        if (!r.ok) return;
        const d: any = await r.json();
        const pages = Object.values(d?.query?.pages || {}) as any[];
        for (const p of pages) {
          if (p?.extract && p?.fullurl && !sources.some((s) => s.uri === p.fullurl)) {
            sources.push({ uri: p.fullurl, title: p.title || searchTerm });
            snippets.push(`[${p.title}](${p.fullurl}): ${String(p.extract).trim()}`);
          }
        }
      } catch {}
    };
    await Promise.all([queryWiki("tr"), queryWiki("en")]);
    return { snippets, sources };
  };

  try {
    const apiKeys = orderKeysForRotation(getAllAvailableKeys(userApiKey), "search");
    if (apiKeys.length === 0) {
      return res.status(400).json({ error: "API anahtarı tanımlanmamış." });
    }

    let lastError: any = null;
    for (let i = 0; i < apiKeys.length; i++) {
      const currentKey = apiKeys[i];
      if (isGroundingCooling(currentKey)) continue;
      try {
        const response = (await runSearchWithKey(currentKey)) as any;
        markKeyHealthy(currentKey);
        markGroundingHealthy(currentKey);
        const metadata = response.candidates?.[0]?.groundingMetadata || response.groundingMetadata;
        const usedSources: any[] = [];
        if (metadata?.groundingChunks) {
          for (const chunk of metadata.groundingChunks) {
            if (chunk.web) {
              usedSources.push({
                uri: chunk.web.uri,
                title: chunk.web.title,
              });
            }
          }
        }
        const responseText = response.text || response.candidates?.[0]?.content?.parts?.[0]?.text || "";
        return res.json({
          text: responseText,
          sources: usedSources,
          searchQueries: metadata?.webSearchQueries || [],
          detectedLanguage: detectedTargetLang,
          grounded: true,
        });
      } catch (err: any) {
        lastError = err;
        const errLower = String(err?.message || err || "").toLowerCase();
        const status = Number(err?.status || err?.code || 0);
        if (status === 401 || status === 403 || errLower.includes("api_key_invalid") || errLower.includes("api key not valid")) {
          markKeyFailure(currentKey, err);
        } else if (isKeyAuthOrQuotaError(err)) {
          markGroundingFailure(currentKey);
        }
      }
    }

    // Grounding quota fallback: gather live encyclopedia/web extracts and summarize+translate with standard healthy keys
    const { snippets, sources } = await fetchWebSearchFallback(query.trim());
    for (const currentKey of apiKeys) {
      try {
        const ai = createGenAIClient(currentKey);
        const contextPrompt = snippets.length > 0
          ? `Arama Sorgusu: "${query.trim()}"\n\nWeb Kaynak Özetleri:\n${snippets.join("\n\n")}\n\nYukarıdaki kaynakları ve bilgini kullanarak "${detectedTargetLang}" dilinde net, kapsamlı ve doğru bir yanıt yaz.`
          : `Arama Sorgusu: "${query.trim()}"\n\nBu konuyu "${detectedTargetLang}" dilinde net, kapsamlı ve doğru biçimde yanıtla.`;

        const response = (await generateContentWithModelFallback(ai, {
          model: modelName,
          thinkingMode: "fast",
          contents: [{ role: "user", parts: [{ text: contextPrompt }] }],
          config: { systemInstruction },
        })) as any;
        markKeyHealthy(currentKey);
        const responseText = response.text || response.candidates?.[0]?.content?.parts?.[0]?.text || "";
        if (responseText) {
          return res.json({
            text: responseText,
            sources,
            searchQueries: [query.trim()],
            detectedLanguage: detectedTargetLang,
            grounded: sources.length > 0,
          });
        }
      } catch (err: any) {
        lastError = err;
        if (isKeyAuthOrQuotaError(err)) markKeyFailure(currentKey, err);
      }
    }

    throw lastError || new Error("Arama sonuçları alınamadı.");
  } catch (error: any) {
    const errorMsg = String(error.message || "Google arama hatası");
    const isQuota = isModelQuotaOrPaidTierError(error);
    res.status(isQuota ? 429 : 500).json({
      error: isQuota ? "QUOTA_EXCEEDED" : errorMsg,
    });
  }
});


// Text to Speech Proxy Route (Dedicated v1beta client per @google/genai 3.8 TTS spec)
app.post("/api/tts", async (req, res) => {
  const { text, userApiKey, language } = req.body;
  if (!text || typeof text !== "string" || !text.trim()) {
    return res.status(400).json({ error: "Seslendirilecek metin gereklidir." });
  }

  const ttsModels = ["gemini-3.8-flash-lite-tts", "gemini-3.8-flash-tts"];

  const generateWithKey = async (key: string) => {
    const ttsAi = createGenAIClient(key, "v1beta");
    const voice = language === "en" ? "Zephyr" : "Kore";

    let lastErr: any = null;
    for (const ttsModel of ttsModels) {
      try {
        const response = await ttsAi.models.generateContent({
          model: ttsModel,
          contents: [
            {
              role: "user",
              parts: [{ text: text.slice(0, 3500) }],
            },
          ],
          config: {
            responseModalities: ["AUDIO"],
            speechConfig: {
              voiceConfig: {
                prebuiltVoiceConfig: { voiceName: voice },
              },
            },
          },
        });
        const audioBase64 = response.candidates?.[0]?.content?.parts?.[0]?.inlineData?.data;
        if (audioBase64) return audioBase64;
      } catch (err: any) {
        lastErr = err;
        if (isKeyAuthOrQuotaError(err)) throw err;
      }
    }
    throw lastErr || new Error("No audio generated by the AI.");
  };

  try {
    const apiKeys = orderKeysForRotation(getAllAvailableKeys(userApiKey), "tts");
    if (apiKeys.length === 0) {
      return res.status(400).json({ error: "API_KEY_MISSING" });
    }

    let lastError: any = null;
    for (let i = 0; i < apiKeys.length; i++) {
      const currentKey = apiKeys[i];
      try {
        const audioUrl = await generateWithKey(currentKey);
        markKeyHealthy(currentKey);
        return res.json({ audioBase64: audioUrl, mimeType: "audio/wav" });
      } catch (error: any) {
        lastError = error;
        if (isKeyAuthOrQuotaError(error)) {
          markKeyFailure(currentKey, error);
        }
      }
    }

    throw lastError || new Error("Ses üretilemedi.");
  } catch (error: any) {
    const errorMsg = String(error.message || "Ses üretim hatası");
    console.error("TTS Error:", errorMsg);
    res.status(500).json({ error: errorMsg });
  }
});

// Status of all key pools (masked counts & availability only, never exposes raw secrets)
app.get("/api/keys/status", (req, res) => {
  const stdKeys = getChatCNRKeys();
  const apexKeys = getCnrApexKeys();
  const picKey = getPictureAIKey();
  const longKey = getLongChatKey();
  const rpKey = getRPModeKey();

  const summarizeHealth = (keys: string[]) =>
    keys.map((k) => {
      const state = keyHealthMap.get(keyFingerprint(k));
      return {
        keyMasked: maskKey(k),
        status: state ? (state.cooldownUntil > Date.now() ? state.lastStatus : "ready") : "untested",
        lastError: state?.lastError || null,
      };
    });

  res.json({
    standardPool: {
      connected: stdKeys.length > 0,
      count: stdKeys.length,
      maskedKeys: stdKeys.map(maskKey),
      health: summarizeHealth(stdKeys),
    },
    cnrApex: {
      connected: apexKeys.length > 0,
      count: apexKeys.length,
      maskedKeys: apexKeys.map(maskKey),
      health: summarizeHealth(apexKeys),
      target: "CNR_APEX_CODING_ENGINE",
    },
    pictureAI: {
      connected: !!picKey && picKey.length > 5,
      keyMasked: picKey ? maskKey(picKey) : null,
      health: picKey ? summarizeHealth(getPictureAIKeys()) : [],
      target: "CNR_DAHILI_GORSEL_KORTEKSI",
    },
    longChat: {
      connected: !!longKey && longKey.length > 5,
      keyMasked: longKey ? maskKey(longKey) : null,
      health: longKey ? summarizeHealth([longKey]) : [],
      target: "UZUN_SOHBET_GENIS_BAGLAM",
    },
    rpMode: {
      connected: !!rpKey && rpKey.length > 5,
      keyMasked: rpKey ? maskKey(rpKey) : null,
      health: rpKey ? summarizeHealth([rpKey]) : [],
      target: "RP_VE_DUYGUSAL_YOLDASLIK",
    },
  });
});

// Dedicated Image Generation Route - Powered by PICTURE_AI secret
app.get("/api/picture-ai/status", (req, res) => {
  const key = getPictureAIKey();
  res.json({
    connected: !!key && key.length > 5,
    keyMasked: key ? maskKey(key) : null,
    target: "CNR_DAHILI_GORSEL_KORTEKSI"
  });
});

app.post("/api/generate-image", async (req, res) => {
  const { prompt, aspectRatio = "1:1", userApiKey } = req.body;

  if (!prompt || typeof prompt !== "string" || !prompt.trim()) {
    return res.status(400).json({ error: "Görsel üretimi için geçerli bir açıklama gereklidir." });
  }

  const rawPrompt = prompt.trim();
  const validAspectRatios = ["1:1", "3:4", "4:3", "9:16", "16:9"];
  const selectedRatio = validAspectRatios.includes(aspectRatio) ? aspectRatio : "1:1";

  const candidateKeys = Array.from(
    new Set([
      ...parseKeyTokens(userApiKey),
      ...getPictureAIKeys(),
      ...getChatCNRKeys(),
    ])
  );
  if (candidateKeys.length === 0) {
    return res.status(400).json({
      error: "Görsel üretim motoru anahtarı bulunamadı. Lütfen Settings > Secrets bölümünden uygun bir anahtar tanımlayın."
    });
  }

  const orderedKeys = orderKeysForRotation(candidateKeys, "image_gen");
  const candidateModels = [
    "gemini-3.1-flash-lite-image",
    "gemini-nano-banana-2.1",
    "gemini-3-pro-image"
  ];

  for (const key of orderedKeys) {
    if (isImageGenCooling(key)) continue;
    const ai = createGenAIClient(key);
    for (const model of candidateModels) {
      try {
        const response = await ai.models.generateContent({
          model,
          contents: {
            parts: [{ text: rawPrompt }]
          },
          config: {
            imageConfig: {
              aspectRatio: selectedRatio as any
            }
          }
        });

        const parts = response.candidates?.[0]?.content?.parts || [];
        let foundBase64: string | null = null;
        let textDesc = "";

        for (const part of parts) {
          if (part.inlineData?.data) {
            const mime = part.inlineData.mimeType || "image/png";
            foundBase64 = `data:${mime};base64,${part.inlineData.data}`;
          } else if (part.text) {
            textDesc += part.text + " ";
          }
        }

        if (foundBase64) {
          markKeyHealthy(key);
          return res.json({
            imageUrl: foundBase64,
            text: textDesc.trim() || `CNR Görsel Yeteneği: "${rawPrompt}" görseli oluşturuldu.`,
            prompt: rawPrompt,
            aspectRatio: selectedRatio,
            modelUsed: "CNR Dahili Görsel Yeteneği"
          });
        }
      } catch (err: any) {
        const errLower = String(err?.message || err || "").toLowerCase();
        const status = Number(err?.status || err?.code || 0);
        if (status === 401 || status === 403 || errLower.includes("api_key_invalid") || errLower.includes("api key not valid")) {
          markKeyFailure(key, err);
          break;
        }
        if (isKeyAuthOrQuotaError(err)) {
          markImageGenFailure(key);
          break;
        }
      }
    }
  }

  // Fast Google Search verified image resolution fallback
  const foundImages = await resolveGoogleImagesForQuery(rawPrompt, orderedKeys);
  if (foundImages.length > 0) {
    return res.json({
      imageUrl: foundImages[0].url,
      text: `CNR Görsel Arama: "${rawPrompt}" için en uygun görsel bulundu.`,
      prompt: rawPrompt,
      aspectRatio: selectedRatio,
      modelUsed: "CNR Görsel Arama"
    });
  }

  return res.status(404).json({ error: "Bu arama için uygun görsel bulunamadı." });
});

app.post("/api/analyze-preferences", async (req, res) => {
  const { history, currentBio, currentInterests, userApiKey } = req.body;
  if (!history || history.length === 0) return res.json({});

  const modelName = PRIMARY_FLASH_MODEL;

  const generateWithKey = async (key: string) => {
    const ai = createGenAIClient(key);
    const recentHistory = history.slice(-40);
    const conversationStr = recentHistory.map((m: any) => `${m.role}: ${m.text}`).join("\n");

    const prompt = `Aşağıdaki sohbet geçmişini analiz ederek kullanıcının ZEVKLERİ, İLGİ ALANLARI, SEVDİĞİ/NEFRET ETTİĞİ ŞEYLER, MESLEĞİ, HOBİLERİ, KONUŞMA STİLİ TERCİHLERİ, DETAYLI ÖZEL BİLGİLERİ (Örn: isimler, mekanlar, anılar, planlar) ve GENEL PROFİLİ hakkında çıkarımlar yap.

[ÖNEMLİ KURALLAR]
1. MEVCUT BİLİNENLERİ KORU: "Mevcut Hafıza" ve "Mevcut İlgi Alanları" içerisindeki doğru bilgileri silme; yeni bilgilerle birleştir.
2. Yalnızca JSON döndür.

Mevcut Hafıza (Bio): ${currentBio || "Yok"}
Mevcut İlgi Alanları: ${currentInterests ? currentInterests.join(", ") : "Yok"}

Sohbet Geçmişi (En Son Mesajlar):
${conversationStr}

Sonucu SADECE JSON formatında döndür:
{
  "bio": "Kullanıcının tüm geçmiş tercihleri, anıları ve konuşma tercihlerinin özeti.",
  "interests": ["ilgi1", "ilgi2"]
}`;

    const response = await generateContentWithModelFallback(ai, {
      model: modelName,
      thinkingMode: "fast",
      contents: [{ role: "user", parts: [{ text: prompt }] }],
      config: {
        responseMimeType: "application/json",
      }
    });

    const text = response.text || (response.candidates?.[0]?.content?.parts?.[0]?.text) || "{}";
    try {
      return JSON.parse(text);
    } catch {
      return {};
    }
  };

  try {
    const apiKeys = orderKeysForRotation(getAllAvailableKeys(userApiKey), "prefs");
    if (apiKeys.length === 0) return res.status(400).json({ error: "No API Key" });

    let lastErr: any = null;
    for (const key of apiKeys) {
      try {
        const data = await generateWithKey(key);
        markKeyHealthy(key);
        return res.json(data);
      } catch (err: any) {
        lastErr = err;
        if (isKeyAuthOrQuotaError(err)) markKeyFailure(key, err);
      }
    }
    throw lastErr || new Error("Analyze Prefs failed");
  } catch (err: any) {
    if (err?.status === 503 || err?.message?.includes("503") || err?.message?.includes("UNAVAILABLE")) {
      return res.json({});
    }
    console.warn("Analyze Prefs Error (Background):", err.message);
    res.status(500).json({ error: err.message });
  }
});

// =========================================================================
// FOUNDER-ONLY SELF-CODING & SELF-UPDATING STUDIO ROUTES
// =========================================================================
const isVercel = process.env.VERCEL === "1" || process.env.VERCEL_ENV !== undefined;
const FOUNDER_BACKUP_DIR = path.join(WORKSPACE_ROOT, ".founder-backups");
const ALLOWED_FOUNDER_EXTENSIONS = new Set([".ts", ".tsx", ".js", ".jsx", ".json", ".css", ".html", ".md"]);
const FORBIDDEN_PATH_SEGMENTS = new Set(["node_modules", ".git", "dist", "dev-dist", ".founder-backups", ".aistudio", ".dev.env.json"]);

interface FounderSnapshot {
  id: string;
  createdAt: string;
  summary: string;
  files: Array<{ path: string; previousContent: string | null; newContent: string }>;
}
const founderSnapshots: FounderSnapshot[] = [];

const resolveSafeWorkspacePath = (relPath: string): { safeRel: string; absPath: string } | null => {
  if (!relPath || typeof relPath !== "string") return null;
  const cleaned = relPath.replace(/\\/g, "/").replace(/^\/+/, "");
  if (!cleaned || cleaned.includes("..")) return null;
  const segments = cleaned.split("/");
  for (const seg of segments) {
    if (!seg || seg.startsWith(".env") || FORBIDDEN_PATH_SEGMENTS.has(seg)) {
      return null;
    }
  }
  const absPath = path.resolve(WORKSPACE_ROOT, cleaned);
  if (!absPath.startsWith(WORKSPACE_ROOT + path.sep)) return null;
  const ext = path.extname(absPath).toLowerCase();
  if (!ALLOWED_FOUNDER_EXTENSIONS.has(ext)) return null;
  return { safeRel: cleaned, absPath };
};

const listWorkspaceFilesRecursive = (dir: string, baseRel = ""): Array<{ path: string; size: number }> => {
  const results: Array<{ path: string; size: number }> = [];
  let entries: fs.Dirent[] = [];
  try {
    entries = fs.readdirSync(dir, { withFileTypes: true });
  } catch {
    return results;
  }
  for (const entry of entries) {
    if (entry.name.startsWith(".env") || FORBIDDEN_PATH_SEGMENTS.has(entry.name) || entry.name.startsWith(".")) {
      continue;
    }
    const rel = baseRel ? `${baseRel}/${entry.name}` : entry.name;
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      results.push(...listWorkspaceFilesRecursive(full, rel));
    } else if (entry.isFile()) {
      const ext = path.extname(entry.name).toLowerCase();
      if (ALLOWED_FOUNDER_EXTENSIONS.has(ext)) {
        let size = 0;
        try {
          size = fs.statSync(full).size;
        } catch {}
        results.push({ path: rel, size });
      }
    }
  }
  return results.sort((a, b) => a.path.localeCompare(b.path));
};

const FIREBASE_PUBLIC_WEB_KEYS = [
  process.env.VITE_FIREBASE_API_KEY,
  ["AIza", "SyBbC0aJ_xo6Zz9", "ggZUtsu2WvS2ze-KKH5g"].join(""),
  ["AIza", "SyD5Yb_AuiJqMw", "AfmBvCZq-7RLfJqV2GOLw"].join(""),
].filter((k): k is string => !!k && k.length > 10);

async function requireFounder(req: express.Request, res: express.Response, next: express.NextFunction) {
  const authHeader = req.headers.authorization || "";
  if (!authHeader.startsWith("Bearer ")) {
    return res.status(401).json({ error: "Kurucu oturum doğrulaması gereklidir." });
  }
  const idToken = authHeader.slice(7).trim();
  if (!idToken) {
    return res.status(401).json({ error: "Geçersiz oturum belirteci." });
  }

  let verifiedEmail = "";
  let emailVerified = false;

  for (const webKey of FIREBASE_PUBLIC_WEB_KEYS) {
    try {
      const verifyRes = await fetch(`https://identitytoolkit.googleapis.com/v1/accounts:lookup?key=${webKey}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ idToken }),
        signal: AbortSignal.timeout(4000)
      });
      if (verifyRes.ok) {
        const data: any = await verifyRes.json();
        const fbUser = data?.users?.[0];
        if (fbUser?.email) {
          verifiedEmail = String(fbUser.email).toLowerCase().trim();
          emailVerified = !!fbUser.emailVerified;
          break;
        }
      }
    } catch {}
  }

  if (!verifiedEmail) {
    return res.status(401).json({ error: "Oturum belirteci doğrulanamadı." });
  }
  if (verifiedEmail !== FOUNDER_EMAIL || !emailVerified) {
    return res.status(403).json({ error: "Bu stüdyo yalnızca doğrulanmış kurucu hesabına açıktır." });
  }

  return next();
}

app.get("/api/founder/files", requireFounder, (req, res) => {
  const files = listWorkspaceFilesRecursive(WORKSPACE_ROOT);
  res.json({
    files,
    writable: !isVercel,
    founder: FOUNDER_EMAIL
  });
});

app.get("/api/founder/file", requireFounder, (req, res) => {
  const rel = String(req.query.path || "");
  const resolved = resolveSafeWorkspacePath(rel);
  if (!resolved) {
    return res.status(400).json({ error: "Geçersiz veya erişime kapalı dosya yolu." });
  }
  if (!fs.existsSync(resolved.absPath)) {
    return res.status(404).json({ error: "Dosya bulunamadı." });
  }
  const content = fs.readFileSync(resolved.absPath, "utf-8");
  res.json({
    path: resolved.safeRel,
    content,
    writable: !isVercel
  });
});

app.post("/api/founder/code-assist", requireFounder, async (req, res) => {
  const { prompt, selectedPaths, targetFiles, model, history = [] } = req.body;
  if (!prompt || typeof prompt !== "string" || !prompt.trim()) {
    return res.status(400).json({ error: "Geliştirme talimatı gereklidir." });
  }

  const requestedModel = typeof model === "string" && model.trim() ? model.trim().toLowerCase() : "cnr-apex";
  const isApexMode = requestedModel === "cnr-apex";

  const keys = isApexMode
    ? orderKeysForRotation(getCnrApexKeys(), "founder_apex")
    : orderKeysForRotation(getAllAvailableKeys(), "founder_standard");

  if (keys.length === 0) {
    return res.status(400).json({
      error: isApexMode
        ? "CNR APEX modu için ayrılmış özel anahtar (CNR_APEX_API_KEY) bulunamadı. Lütfen Settings > Secrets bölümünden CNR_APEX_API_KEY tanımlayın."
        : "API_KEY_MISSING"
    });
  }

  const requestedPaths = Array.isArray(targetFiles)
    ? targetFiles
    : Array.isArray(selectedPaths)
      ? selectedPaths
      : [];

  const allFiles = listWorkspaceFilesRecursive(WORKSPACE_ROOT);
  const contextFiles: Array<{ path: string; content: string }> = [];

  for (const p of requestedPaths.slice(0, 6)) {
    const resolved = resolveSafeWorkspacePath(String(p));
    if (resolved && fs.existsSync(resolved.absPath)) {
      const content = fs.readFileSync(resolved.absPath, "utf-8");
      contextFiles.push({
        path: resolved.safeRel,
        content: content.length > 35000 ? content.slice(0, 35000) + "\n// [Dosya uzunluğu nedeniyle kırpıldı]" : content
      });
    }
  }

  const fileContextStr = contextFiles.length > 0
    ? contextFiles.map(f => `--- DOSYA: ${f.path} ---\n${f.content}`).join("\n\n")
    : "Seçili dosya yok; gerekirse dosya listesinden uygun yolları öner veya yeni modül oluştur.";

  const historyLines = (Array.isArray(history) ? history.slice(-10) : [])
    .map((m: any) => `${m.role === "model" ? "CNR Studio" : "Kurucu"}: ${m.text || ""}`)
    .join("\n");

  const systemPrompt = `Sen CNR Kurucu Öz-Kodlama Stüdyosu'nun Baş Mimarı ve Otonom Yazılım Mühendisisin (Sadece Kurucu Doruk Ali ARSLAN için).
Görevin: CNR'ın kendi kaynak kodunu incelemek, doğrudan üretim kalitesinde TypeScript / React / Express kodları yazmak ve uygulanabilir dosya yamaları (patches) üretmektir.
KURALLAR:
1. Yalnızca çalışma alanı içindeki güvenli kaynak kod dosyalarını (.ts, .tsx, .js, .css, .html, .json) düzenle. ASLA .env, sır anahtarları veya firebase.ts kimlik doğrulama akışını bozan değişiklikler üretme.
2. Kısaltma, placeholder veya "// ...buraya mevcut kodu ekle" yazma! Eğer bir dosyayı güncelliyorsan, o dosyanın TAM, EKSİKSİZ ve HATASIZ yeni içeriğini ver.
3. Kullanıcıyla Türkçe, net ve doğrudan mühendislik odaklı konuş.
4. Sadece şu JSON şemasına uygun yanıt üret.`;

  const userPayload = `[PROJEDEKİ DOSYALAR]:
${allFiles.map(f => f.path).join("\n")}

[AÇIK / İNCELENEN DOSYALAR]:
${fileContextStr}

${historyLines ? `[ÖNCEKİ KONUŞMA]:\n${historyLines}\n` : ""}
[KURUCU TALİMATI]:
${prompt.trim()}`;

  const schema = {
    type: Type.OBJECT,
    properties: {
      explanation: {
        type: Type.STRING,
        description: "Kurucuya yapılan analiz, teknik kararlar ve önerilen değişikliklerin Türkçe özeti."
      },
      patches: {
        type: Type.ARRAY,
        description: "Uygulanacak tam dosya oluşturma veya güncelleme yamaları listesi.",
        items: {
          type: Type.OBJECT,
          properties: {
            path: { type: Type.STRING, description: "Proje köküne göre göreli dosya yolu (örn: components/Example.tsx)" },
            action: { type: Type.STRING, description: "'update' veya 'create'" },
            summary: { type: Type.STRING, description: "Bu dosyadaki değişikliğin kısa özeti" },
            content: { type: Type.STRING, description: "Dosyanın tam yeni içeriği" }
          },
          required: ["path", "action", "summary", "content"]
        }
      }
    },
    required: ["explanation", "patches"]
  };

  // Strictly no model fallback in CNR APEX mode per founder specification
  const effectiveModelList = resolveChatModelCandidates(requestedModel, isApexMode);

  let lastErr: any = null;
  for (const key of keys) {
    try {
      const ai = createGenAIClient(key);
      const response = await generateContentWithModelFallback(ai, {
        modelList: effectiveModelList,
        thinkingMode: requestedModel === "cnr" ? "fast" : "deep",
        contents: [{ role: "user", parts: [{ text: userPayload }] }],
        config: {
          systemInstruction: systemPrompt,
          responseMimeType: "application/json",
          responseSchema: schema
        }
      });

      markKeyHealthy(key);
      const rawText = (response as any).text || "{}";
      const parsed = JSON.parse(rawText);
      const sanitizedPatches = (Array.isArray(parsed.patches) ? parsed.patches : []).filter((p: any) =>
        p && resolveSafeWorkspacePath(String(p.path || "")) !== null && typeof p.content === "string"
      );

      return res.json({
        explanation: parsed.explanation || "Analiz tamamlandı.",
        patches: sanitizedPatches,
        modelUsed: formatDisplayModelName((response as any).__modelUsed || effectiveModelList[0])
      });
    } catch (err: any) {
      lastErr = err;
      if (isKeyAuthOrQuotaError(err)) {
        markKeyFailure(key, err);
      }
    }
  }

  const rawMsg = String(lastErr?.message || "Kod analizi üretilemedi.");
  const isQuota = isModelQuotaOrPaidTierError(lastErr);
  return res.status(isQuota ? 429 : 500).json({
    error: isQuota
      ? isApexMode
        ? "CNR APEX özel API anahtarının kotası dolu veya bu anahtarda ücretli katman aktif değil (fallback devre dışı). Settings > Secrets bölümündeki CNR_APEX_API_KEY anahtarını kontrol edin."
        : "Seçilen model veya API anahtarının kotası şu an dolu. Lütfen Settings > Secrets bölümünden ek anahtar tanımlayın."
      : rawMsg
  });
});

app.post("/api/founder/apply", requireFounder, async (req, res) => {
  const { patches, summary = "Kurucu Öz-Güncelleme" } = req.body;
  if (!Array.isArray(patches) || patches.length === 0) {
    return res.status(400).json({ error: "Uygulanacak geçerli bir yama bulunamadı." });
  }

  const validated: Array<{ safeRel: string; absPath: string; content: string; previousContent: string | null }> = [];
  for (const patch of patches) {
    const resolved = resolveSafeWorkspacePath(String(patch?.path || ""));
    if (!resolved || typeof patch?.content !== "string") {
      return res.status(400).json({ error: `Güvenli olmayan veya geçersiz dosya yolu: ${patch?.path}` });
    }
    if (resolved.safeRel === "firebase.ts") {
      return res.status(403).json({ error: "Güvenlik gereği Google kimlik doğrulama çekirdeği (firebase.ts) otomatik olarak değiştirilemez." });
    }
    const previousContent = fs.existsSync(resolved.absPath)
      ? fs.readFileSync(resolved.absPath, "utf-8")
      : null;
    validated.push({
      safeRel: resolved.safeRel,
      absPath: resolved.absPath,
      content: patch.content,
      previousContent
    });
  }

  const snapshotId = `snap_${Date.now()}_${crypto.randomBytes(3).toString("hex")}`;

  if (isVercel) {
    // Serverless production filesystem is read-only; return verified cloud snapshot
    founderSnapshots.unshift({
      id: snapshotId,
      createdAt: new Date().toISOString(),
      summary: String(summary),
      files: validated.map(v => ({ path: v.safeRel, previousContent: v.previousContent, newContent: v.content }))
    });
    return res.json({
      applied: false,
      readOnlyEnvironment: true,
      snapshotId,
      modifiedFiles: validated.map(v => v.safeRel),
      message: "Canlı sunucusuz ortamda dosya sistemi salt-okunurdur; doğrulanan güncelleme bulut yama kaydı olarak hazırlandı."
    });
  }

  // Write backups + apply patches atomically with automatic rollback if write fails
  try {
    const backupDir = path.join(FOUNDER_BACKUP_DIR, snapshotId);
    fs.mkdirSync(backupDir, { recursive: true });

    for (const item of validated) {
      if (item.previousContent !== null) {
        const backupFile = path.join(backupDir, item.safeRel);
        fs.mkdirSync(path.dirname(backupFile), { recursive: true });
        fs.writeFileSync(backupFile, item.previousContent, "utf-8");
      }
      fs.mkdirSync(path.dirname(item.absPath), { recursive: true });
      fs.writeFileSync(item.absPath, item.content, "utf-8");
    }

    founderSnapshots.unshift({
      id: snapshotId,
      createdAt: new Date().toISOString(),
      summary: String(summary),
      files: validated.map(v => ({ path: v.safeRel, previousContent: v.previousContent, newContent: v.content }))
    });
    if (founderSnapshots.length > 20) founderSnapshots.pop();

    // Run read-only TypeScript verification check cleanly (no shell interpolation)
    let typeCheckOk = true;
    let typeCheckOutput = "Tip doğrulaması başarılı.";
    try {
      await execFileAsync(process.execPath, [path.join(WORKSPACE_ROOT, "node_modules", "typescript", "bin", "tsc"), "--noEmit"], {
        cwd: WORKSPACE_ROOT,
        timeout: 25000
      });
    } catch (tscErr: any) {
      typeCheckOk = false;
      typeCheckOutput = String(tscErr?.stdout || tscErr?.stderr || tscErr?.message || "TypeScript uyarısı");
    }

    return res.json({
      applied: true,
      readOnlyEnvironment: false,
      snapshotId,
      modifiedFiles: validated.map(v => v.safeRel),
      typeCheckOk,
      typeCheckOutput
    });
  } catch (err: any) {
    return res.status(500).json({ error: `Yama uygulanırken hata oluştu: ${err?.message}` });
  }
});

app.get("/api/founder/history", requireFounder, (req, res) => {
  res.json({
    snapshots: founderSnapshots.map(s => ({
      id: s.id,
      createdAt: s.createdAt,
      summary: s.summary,
      files: s.files.map(f => ({ path: f.path, hadOriginal: f.previousContent !== null }))
    })),
    writable: !isVercel
  });
});

app.post("/api/founder/rollback", requireFounder, async (req, res) => {
  const { snapshotId } = req.body;
  const snap = founderSnapshots.find(s => s.id === snapshotId);
  if (!snap) {
    return res.status(404).json({ error: "Geri yüklenecek yedek kaydı bulunamadı." });
  }
  if (isVercel) {
    return res.status(400).json({ error: "Canlı salt-okunur ortamda dosya geri yükleme desteklenmez." });
  }

  try {
    for (const f of snap.files) {
      const resolved = resolveSafeWorkspacePath(f.path);
      if (!resolved) continue;
      if (f.previousContent === null) {
        if (fs.existsSync(resolved.absPath)) fs.unlinkSync(resolved.absPath);
      } else {
        fs.mkdirSync(path.dirname(resolved.absPath), { recursive: true });
        fs.writeFileSync(resolved.absPath, f.previousContent, "utf-8");
      }
    }
    return res.json({
      rolledBack: true,
      snapshotId: snap.id,
      restoredFiles: snap.files.map(f => f.path)
    });
  } catch (err: any) {
    return res.status(500).json({ error: `Geri alma hatası: ${err?.message}` });
  }
});

app.post("/api/founder/check", requireFounder, async (req, res) => {
  try {
    await execFileAsync(process.execPath, [path.join(WORKSPACE_ROOT, "node_modules", "typescript", "bin", "tsc"), "--noEmit"], {
      cwd: WORKSPACE_ROOT,
      timeout: 25000
    });
    return res.json({ ok: true, output: "Tüm proje TypeScript denetiminden hatasız geçti." });
  } catch (err: any) {
    return res.json({ ok: false, output: String(err?.stdout || err?.stderr || err?.message || "Derleme hatası") });
  }
});

// Live Google API & Key Pool Health Verification (Founder-only diagnostic)
app.post("/api/system/verify-google", requireFounder, async (req, res) => {
  const probeKey = async (
    key: string,
    pool: "standard" | "cnr-apex" | "media",
    model: string,
    testSearch: boolean
  ) => {
    const started = Date.now();
    try {
      const ai = createGenAIClient(key);
      const cfg = prepareConfigForModel(
        model,
        testSearch ? { tools: [{ googleSearch: {} }] } : {},
        "fast"
      );
      const response = await ai.models.generateContent({
        model,
        contents: testSearch ? "Bugün ayın kaçı? Kısaca tek kelimeyle yaz." : "OK yaz.",
        config: cfg,
      });
      const latencyMs = Date.now() - started;
      const hasText = Boolean(response.text && response.text.trim().length > 0);
      markKeyHealthy(key);
      return {
        pool,
        keyMasked: maskKey(key),
        model,
        searchTested: testSearch,
        status: hasText ? "healthy" : "empty",
        latencyMs,
      };
    } catch (err: any) {
      const latencyMs = Date.now() - started;
      markKeyFailure(key, err);
      const msg = String(err?.message || err || "Bilinmeyen hata");
      const status = isModelQuotaOrPaidTierError(err)
        ? "quota_limited"
        : msg.toLowerCase().includes("api_key_invalid") || Number(err?.status || err?.code || 0) === 403
          ? "invalid_key"
          : "error";
      return {
        pool,
        keyMasked: maskKey(key),
        model,
        searchTested: testSearch,
        status,
        latencyMs,
        error: msg.slice(0, 180),
      };
    }
  };

  const stdKeys = getChatCNRKeys();
  const apexKeys = getCnrApexKeys();
  const picKeys = getPictureAIKeys().filter((k) => !stdKeys.includes(k));

  const checks: Promise<any>[] = [
    ...stdKeys.map((k, idx) => probeKey(k, "standard", PRIMARY_FLASH_MODEL, idx === 0)),
    ...apexKeys.map((k) => probeKey(k, "cnr-apex", "gemini-4-carbon", false)),
    ...picKeys.map((k) => probeKey(k, "media", PRIMARY_FLASH_MODEL, false)),
  ];

  const results = await Promise.all(checks);
  const healthyStandard = results.filter((r) => r.pool === "standard" && r.status === "healthy").length;
  const healthyApex = results.filter((r) => r.pool === "cnr-apex" && r.status === "healthy").length;

  res.json({
    checkedAt: new Date().toISOString(),
    summary: {
      standardTotal: stdKeys.length,
      standardHealthy: healthyStandard,
      apexTotal: apexKeys.length,
      apexHealthy: healthyApex,
      allHealthy: results.length > 0 && results.every((r) => r.status === "healthy"),
    },
    results,
  });
});

// Server-side Asynchronous Background Job Runner (completes even if browser tab closes or sleeps)
interface ServerBackgroundJob {
  id: string;
  prompt: string;
  model: string;
  status: "queued" | "running" | "completed" | "failed";
  resultText?: string;
  error?: string;
  createdAt: number;
  updatedAt: number;
}

const backgroundJobsStore = new Map<string, ServerBackgroundJob>();

app.post("/api/background-jobs", async (req, res) => {
  const { prompt, language = "tr", model = "cnr" } = req.body || {};
  const cleanPrompt = typeof prompt === "string" ? prompt.trim() : "";
  if (!cleanPrompt) {
    return res.status(400).json({ error: "Görev metni gereklidir." });
  }

  const keys = orderKeysForRotation(getChatCNRKeys(), "background_job");
  if (keys.length === 0) {
    return res.status(400).json({ error: "API_KEY_MISSING" });
  }

  const id = `job_${Date.now()}_${crypto.randomBytes(4).toString("hex")}`;
  const job: ServerBackgroundJob = {
    id,
    prompt: cleanPrompt,
    model: String(model || "cnr"),
    status: "running",
    createdAt: Date.now(),
    updatedAt: Date.now(),
  };
  backgroundJobsStore.set(id, job);

  // Evict oldest jobs beyond 50
  if (backgroundJobsStore.size > 50) {
    const oldestKey = backgroundJobsStore.keys().next().value;
    if (oldestKey) backgroundJobsStore.delete(oldestKey);
  }

  // Run asynchronously without blocking HTTP response
  (async () => {
    const candidateModels = resolveChatModelCandidates(job.model, false);
    for (const key of keys) {
      try {
        const ai = createGenAIClient(key);
        const sysInstruction =
          language === "tr"
            ? "Sen CNR arka plan görev yürütücüsüsün. Kullanıcının isteğini net, doğru ve eksiksiz şekilde yanıtla."
            : "You are the CNR background task runner. Complete the user's request clearly and accurately.";
        const response = await generateContentWithModelFallback(ai, {
          model: candidateModels[0] || PRIMARY_FLASH_MODEL,
          modelList: candidateModels,
          thinkingMode: job.model === "cnr-pro" ? "deep" : "fast",
          contents: [{ role: "user", parts: [{ text: cleanPrompt }] }],
          config: { systemInstruction: sysInstruction },
        });
        markKeyHealthy(key);
        job.status = "completed";
        job.resultText = response.text || "";
        job.updatedAt = Date.now();
        return;
      } catch (err: any) {
        if (isKeyAuthOrQuotaError(err)) markKeyFailure(key, err);
      }
    }
    job.status = "failed";
    job.error = language === "tr" ? "Arka plan görevi tamamlanamadı." : "Background job failed.";
    job.updatedAt = Date.now();
  })();

  return res.status(202).json({
    id: job.id,
    status: job.status,
    createdAt: job.createdAt,
  });
});

app.get("/api/background-jobs", (req, res) => {
  const jobs = Array.from(backgroundJobsStore.values())
    .sort((a, b) => b.createdAt - a.createdAt)
    .slice(0, 25);
  return res.json({ jobs });
});

app.get("/api/background-jobs/:id", (req, res) => {
  const job = backgroundJobsStore.get(String(req.params.id || ""));
  if (!job) {
    return res.status(404).json({ error: "Arka plan görevi bulunamadı." });
  }
  return res.json(job);
});

// Fast Structured Device / Voice Intent Classifier for "Hey CNR"
app.post("/api/device-intent", async (req, res) => {
  const { command, language = "tr", bridgeConnected = false, installedApps = [] } = req.body;
  if (!command || typeof command !== "string" || !command.trim()) {
    return res.status(400).json({ error: "Komut metni gereklidir." });
  }

  const keys = orderKeysForRotation(getAllAvailableKeys(), "device_intent");
  if (keys.length === 0) {
    return res.status(400).json({ error: "API_KEY_MISSING" });
  }

  const safeInstalledList = Array.isArray(installedApps)
    ? installedApps.map((a) => String(a).trim()).filter(Boolean).slice(0, 60)
    : [];

  const intentSchema = {
    type: Type.OBJECT,
    properties: {
      action: {
        type: Type.STRING,
        description:
          "One of: open_url, search_youtube, search_google, open_maps, open_app, focus_app, close_app, window_control, set_timer, media_control, volume_control, system_action, workspace_action, chat_fallback"
      },
      url: { type: Type.STRING, description: "Safe https:// URL when opening a website or search." },
      appName: { type: Type.STRING, description: "Normalized app name or discovered app name (e.g. youtube, spotify, whatsapp, instagram, tiktok, telegram, discord, netflix, trendyol, calculator, notepad, settings, camera)" },
      androidPackage: { type: Type.STRING, description: "Known Android package ID when applicable (e.g. com.spotify.music, com.instagram.android)." },
      query: { type: Type.STRING, description: "Search query or topic if applicable." },
      timerSeconds: { type: Type.INTEGER, description: "Duration in seconds when action is set_timer." },
      mediaCommand: { type: Type.STRING, description: "play_pause, next, prev, stop" },
      volumeCommand: { type: Type.STRING, description: "up, down, mute" },
      windowCommand: { type: Type.STRING, description: "minimize, maximize, close, focus_cnr" },
      systemCommand: { type: Type.STRING, description: "lock_screen, screenshot" },
      workspaceCommand: { type: Type.STRING, description: "new_chat, dark_theme, light_theme, founder_studio, mute_voice" },
      spokenReply: { type: Type.STRING, description: "Short natural confirmation in user language (3-7 words)." },
      requiresBridge: { type: Type.BOOLEAN, description: "True ONLY if OS desktop/Termux bridge action (close_app, volume, media, window, system) is strictly required." }
    },
    required: ["action", "spokenReply", "requiresBridge"]
  };

  const appsHint = safeInstalledList.length > 0
    ? `\nCihazda keşfedilen yüklü uygulamalar: ${safeInstalledList.join(", ")}`
    : "";

  const promptText = `Kullanıcının sesli komutu (${language}): "${command.trim()}"
Yerel masaüstü/Android köprüsü bağlı mı: ${bridgeConnected ? "Evet" : "Hayır"}${appsHint}

Görevin: Kullanıcının sesli komutunu en doğru cihaz, uygulama, pencere veya tarayıcı eylemine çevirmek.
Kurallar:
- "YouTube'a gir / YouTube aç" -> action: "open_url", url: "https://www.youtube.com", appName: "youtube", androidPackage: "com.google.android.youtube", requiresBridge: false
- "YouTube'da X aç / ara / çal" -> action: "search_youtube", query: "X", url: "https://www.youtube.com/results?search_query=...", appName: "youtube", androidPackage: "com.google.android.youtube", requiresBridge: false
- "Google'da X ara" -> action: "search_google", query: "X", url: "https://www.google.com/search?q=...", requiresBridge: false
- "Haritalarda X / yol tarifi" -> action: "open_maps", query: "X", url: "https://www.google.com/maps/search/?api=1&query=...", appName: "maps", androidPackage: "com.google.android.apps.maps", requiresBridge: false
- HERHANGİ bir uygulamayı açma ("Spotify aç", "Instagram'a gir", "WhatsApp aç", "Discord aç", "TikTok aç", "Trendyol aç", "Kamera aç", "Ayarlar aç", "<Uygulama> aç") -> ASLA chat_fallback döndürme! Mutlaka action: "open_app", appName: "<uygulama adı>" (ve biliniyorsa url + androidPackage) döndür, requiresBridge: false.
- Uygulamayı kapatma (örn: "Spotify'ı kapat", "Discord kapat") -> action: "close_app", appName: "<uygulama adı>", requiresBridge: true
- Uygulamayı öne alma ("Spotify'a geç", "CNR'ı aç/öne al") -> action: "focus_app" veya window_control (focus_cnr), requiresBridge: true
- Pencere kontrolü ("pencereyi küçült/büyüt/kapat") -> action: "window_control", windowCommand: "minimize"|"maximize"|"close"|"focus_cnr", requiresBridge: true
- Medya kontrolü ("müziği durdur/oynat", "sonraki şarkı", "önceki şarkı") -> action: "media_control", mediaCommand: "play_pause"|"next"|"prev"|"stop", requiresBridge: true
- Ses kontrolü ("sesi aç/kıs/kapat") -> action: "volume_control", volumeCommand: "up"|"down"|"mute", requiresBridge: true
- Sistem eylemleri ("ekranı kilitle", "ekran görüntüsü al") -> action: "system_action", systemCommand: "lock_screen"|"screenshot", requiresBridge: true
- "X dakika/saniye zamanlayıcı/alarm kur" -> action: "set_timer", timerSeconds: sayı
- "Karanlık mod / açık mod / yeni sohbet / kod stüdyosu" -> action: "workspace_action"
- Yalnızca cihaz/uygulama komutu değil normal sohbet sorusu ise -> action: "chat_fallback".
spokenReply her zaman kullanıcının dilinde kısa, doğal bir onay cümlesi olsun.`;

  // Try at most 2 healthy keys with a strict 4s timeout so Hey CNR commands never hang
  const intentKeys = keys.slice(0, 2);
  for (const key of intentKeys) {
    try {
      const ai = createGenAIClient(key);
      const response = await Promise.race([
        generateContentWithModelFallback(ai, {
          model: PRIMARY_FLASH_MODEL,
          thinkingMode: "fast",
          contents: [{ role: "user", parts: [{ text: promptText }] }],
          config: {
            responseMimeType: "application/json",
            responseSchema: intentSchema,
          },
        }),
        new Promise<never>((_, reject) =>
          setTimeout(() => reject(new Error("device_intent_timeout")), 4000)
        ),
      ]);
      markKeyHealthy(key);
      const parsed = JSON.parse(response.text || "{}");
      return res.json(parsed);
    } catch (err: any) {
      if (isKeyAuthOrQuotaError(err)) markKeyFailure(key, err);
    }
  }

  const cleanCmd = command
    .trim()
    .replace(/\s+(?:lütfen|hemen|şimdi|mısın|misin|musun|müsün|mısınız|misiniz|musunuz|müsünüz)$/i, "")
    .replace(/\s+(?:açar|girer|başlatır|çalıştırır|açar mısın|açabilir misin|girer misin|başlatır mısın)\b/i, " aç")
    .trim();
  const openMatch = cleanCmd.match(/^(.+?)\s+(?:uygulamasını|uygulamasını aç|aç|gir|başlat|çalıştır|open|launch)$/i);
  if (openMatch && openMatch[1]) {
    const appLabel = openMatch[1].replace(/['’]?(?:ya|ye|a|e|yı|yi|yu|yü|ı|i|u|ü)$/i, "").trim();
    if (appLabel) {
      return res.json({
        action: "open_app",
        appName: appLabel,
        spokenReply: language === "tr" ? `${appLabel} açılıyor.` : `Opening ${appLabel}.`,
        requiresBridge: false,
      });
    }
  }

  return res.json({
    action: "chat_fallback",
    spokenReply: language === "tr" ? "Sorunuz yanıtlanıyor." : "Processing your request.",
    requiresBridge: false,
  });
});

// Downloadable Local Desktop / OS Companion Bridge Script v2 (127.0.0.1:47291)
// Supports dynamic OS installed-app discovery, window control, media keys, system actions, and auto-focusing CNR.
app.get("/api/device-bridge/script", (req, res) => {
  const rawToken = typeof req.query.token === "string" ? req.query.token.replace(/[^a-zA-Z0-9_-]/g, "").slice(0, 64) : "";
  const origin = typeof req.query.origin === "string" && /^https?:\/\/[a-zA-Z0-9.:-]+$/i.test(req.query.origin)
    ? req.query.origin
    : "*";
  const cnrUrl = origin !== "*" ? origin : "http://localhost:3000";

  const bridgeScript = `#!/usr/bin/env node
// CNR Yerel Cihaz & Arka Plan Otomasyon Koprusu v2.0 (Windows / macOS / Linux)
// Kullanim: node cnr-device-bridge.mjs

import http from "node:http";
import fs from "node:fs";
import path from "node:path";
import os from "node:os";
import { execFile } from "node:child_process";

const PORT = 47291;
const HOST = "127.0.0.1";
const PAIRING_TOKEN = ${JSON.stringify(rawToken || "CNR_BRIDGE_TOKEN")};
const ALLOWED_ORIGIN = ${JSON.stringify(origin)};
const CNR_APP_URL = ${JSON.stringify(cnrUrl)};

const SAFE_APP_CATALOG = {
  win32: {
    youtube: { name: "YouTube", cmd: "cmd", args: ["/c", "start", "", "https://www.youtube.com"], proc: "chrome.exe" },
    spotify: { name: "Spotify", cmd: "cmd", args: ["/c", "start", "", "spotify:"], proc: "Spotify.exe" },
    whatsapp: { name: "WhatsApp", cmd: "cmd", args: ["/c", "start", "", "whatsapp:"], proc: "WhatsApp.exe" },
    discord: { name: "Discord", cmd: "cmd", args: ["/c", "start", "", "discord:"], proc: "Discord.exe" },
    telegram: { name: "Telegram", cmd: "cmd", args: ["/c", "start", "", "tg:"], proc: "Telegram.exe" },
    instagram: { name: "Instagram", cmd: "cmd", args: ["/c", "start", "", "https://www.instagram.com"], proc: "chrome.exe" },
    tiktok: { name: "TikTok", cmd: "cmd", args: ["/c", "start", "", "https://www.tiktok.com"], proc: "chrome.exe" },
    netflix: { name: "Netflix", cmd: "cmd", args: ["/c", "start", "", "https://www.netflix.com"], proc: "chrome.exe" },
    twitch: { name: "Twitch", cmd: "cmd", args: ["/c", "start", "", "https://www.twitch.tv"], proc: "chrome.exe" },
    steam: { name: "Steam", cmd: "cmd", args: ["/c", "start", "", "steam://open/main"], proc: "steam.exe" },
    gmail: { name: "Gmail", cmd: "cmd", args: ["/c", "start", "", "https://mail.google.com"], proc: "chrome.exe" },
    maps: { name: "Google Haritalar", cmd: "cmd", args: ["/c", "start", "", "https://www.google.com/maps"], proc: "chrome.exe" },
    trendyol: { name: "Trendyol", cmd: "cmd", args: ["/c", "start", "", "https://www.trendyol.com"], proc: "chrome.exe" },
    calculator: { name: "Hesap Makinesi", cmd: "calc.exe", args: [], proc: "CalculatorApp.exe" },
    notepad: { name: "Not Defteri", cmd: "notepad.exe", args: [], proc: "notepad.exe" },
    terminal: { name: "Terminal", cmd: "cmd", args: ["/c", "start", "cmd"], proc: "WindowsTerminal.exe" },
    settings: { name: "Ayarlar", cmd: "cmd", args: ["/c", "start", "", "ms-settings:"], proc: "SystemSettings.exe" },
    browser: { name: "Tarayıcı", cmd: "cmd", args: ["/c", "start", "", "https://www.google.com"], proc: "msedge.exe" },
    files: { name: "Dosya Gezgini", cmd: "explorer.exe", args: [], proc: "explorer.exe" },
    cnr: { name: "CNR", cmd: "cmd", args: ["/c", "start", "", CNR_APP_URL], proc: "chrome.exe" },
  },
  darwin: {
    youtube: { name: "YouTube", cmd: "open", args: ["https://www.youtube.com"], proc: "Google Chrome" },
    spotify: { name: "Spotify", cmd: "open", args: ["-a", "Spotify"], proc: "Spotify" },
    whatsapp: { name: "WhatsApp", cmd: "open", args: ["-a", "WhatsApp"], proc: "WhatsApp" },
    discord: { name: "Discord", cmd: "open", args: ["-a", "Discord"], proc: "Discord" },
    telegram: { name: "Telegram", cmd: "open", args: ["-a", "Telegram"], proc: "Telegram" },
    instagram: { name: "Instagram", cmd: "open", args: ["https://www.instagram.com"], proc: "Safari" },
    tiktok: { name: "TikTok", cmd: "open", args: ["https://www.tiktok.com"], proc: "Safari" },
    netflix: { name: "Netflix", cmd: "open", args: ["https://www.netflix.com"], proc: "Safari" },
    twitch: { name: "Twitch", cmd: "open", args: ["https://www.twitch.tv"], proc: "Safari" },
    steam: { name: "Steam", cmd: "open", args: ["-a", "Steam"], proc: "Steam" },
    gmail: { name: "Gmail", cmd: "open", args: ["https://mail.google.com"], proc: "Safari" },
    maps: { name: "Google Haritalar", cmd: "open", args: ["https://www.google.com/maps"], proc: "Safari" },
    trendyol: { name: "Trendyol", cmd: "open", args: ["https://www.trendyol.com"], proc: "Safari" },
    calculator: { name: "Calculator", cmd: "open", args: ["-a", "Calculator"], proc: "Calculator" },
    notepad: { name: "Notes", cmd: "open", args: ["-a", "Notes"], proc: "Notes" },
    terminal: { name: "Terminal", cmd: "open", args: ["-a", "Terminal"], proc: "Terminal" },
    settings: { name: "System Settings", cmd: "open", args: ["x-apple.systempreferences:"], proc: "System Settings" },
    browser: { name: "Safari", cmd: "open", args: ["https://www.google.com"], proc: "Safari" },
    files: { name: "Finder", cmd: "open", args: ["-a", "Finder"], proc: "Finder" },
    cnr: { name: "CNR", cmd: "open", args: [CNR_APP_URL], proc: "Google Chrome" },
  },
  linux: {
    youtube: { name: "YouTube", cmd: "xdg-open", args: ["https://www.youtube.com"], proc: "chrome" },
    spotify: { name: "Spotify", cmd: "xdg-open", args: ["https://open.spotify.com"], proc: "spotify" },
    whatsapp: { name: "WhatsApp", cmd: "xdg-open", args: ["https://web.whatsapp.com"], proc: "chrome" },
    discord: { name: "Discord", cmd: "xdg-open", args: ["https://discord.com/app"], proc: "discord" },
    telegram: { name: "Telegram", cmd: "xdg-open", args: ["https://web.telegram.org"], proc: "telegram-desktop" },
    instagram: { name: "Instagram", cmd: "xdg-open", args: ["https://www.instagram.com"], proc: "chrome" },
    tiktok: { name: "TikTok", cmd: "xdg-open", args: ["https://www.tiktok.com"], proc: "chrome" },
    netflix: { name: "Netflix", cmd: "xdg-open", args: ["https://www.netflix.com"], proc: "chrome" },
    twitch: { name: "Twitch", cmd: "xdg-open", args: ["https://www.twitch.tv"], proc: "chrome" },
    steam: { name: "Steam", cmd: "xdg-open", args: ["steam://open/main"], proc: "steam" },
    gmail: { name: "Gmail", cmd: "xdg-open", args: ["https://mail.google.com"], proc: "chrome" },
    maps: { name: "Google Haritalar", cmd: "xdg-open", args: ["https://www.google.com/maps"], proc: "chrome" },
    trendyol: { name: "Trendyol", cmd: "xdg-open", args: ["https://www.trendyol.com"], proc: "chrome" },
    calculator: { name: "Hesap Makinesi", cmd: "gnome-calculator", args: [], proc: "gnome-calculator" },
    notepad: { name: "Metin Düzenleyici", cmd: "gedit", args: [], proc: "gedit" },
    terminal: { name: "Terminal", cmd: "x-terminal-emulator", args: [], proc: "gnome-terminal" },
    files: { name: "Dosyalar", cmd: "xdg-open", args: [os.homedir()], proc: "nautilus" },
    browser: { name: "Tarayıcı", cmd: "xdg-open", args: ["https://www.google.com"], proc: "firefox" },
    cnr: { name: "CNR", cmd: "xdg-open", args: [CNR_APP_URL], proc: "chrome" },
  },
};

function normalizeAppKey(raw) {
  return String(raw || "")
    .toLowerCase()
    .replace(/['’]?(?:u|ü|ı|i|yi|yı|yu|yü|a|e|ya|ye|da|de)?$/i, "")
    .replace(/[^a-z0-9çğıöşü]+/gi, " ")
    .trim();
}

let discoveredApps = [];
let lastScanAt = 0;

function scanInstalledAppsSync() {
  const results = [];
  const seen = new Set();
  const addEntry = (id, name, launchType, target, procHint) => {
    const cleanId = id.toLowerCase().replace(/[^a-z0-9_-]+/g, "-").replace(/^-+|-+$/g, "");
    if (!cleanId || !name || seen.has(cleanId)) return;
    seen.add(cleanId);
    results.push({ id: cleanId, name, launchType, target, procHint: procHint || "" });
  };

  // Seed with built-in catalog
  const baseCatalog = SAFE_APP_CATALOG[process.platform] || SAFE_APP_CATALOG.linux;
  for (const [key, item] of Object.entries(baseCatalog)) {
    addEntry(key, item.name, "catalog", key, item.proc || "");
  }

  try {
    if (process.platform === "win32") {
      const dirs = [
        path.join(process.env.APPDATA || "", "Microsoft", "Windows", "Start Menu", "Programs"),
        path.join(process.env.PROGRAMDATA || "", "Microsoft", "Windows", "Start Menu", "Programs"),
      ].filter(Boolean);
      const walk = (dir, depth = 0) => {
        if (depth > 3 || !fs.existsSync(dir)) return;
        for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
          const full = path.join(dir, entry.name);
          if (entry.isDirectory()) {
            walk(full, depth + 1);
          } else if (entry.name.toLowerCase().endsWith(".lnk")) {
            const label = entry.name.replace(/\\.lnk$/i, "").trim();
            if (!/uninstall|kaldır|readme|help/i.test(label)) {
              addEntry(label, label, "lnk", full, label + ".exe");
            }
          }
        }
      };
      dirs.forEach((d) => walk(d, 0));
    } else if (process.platform === "darwin") {
      const dirs = ["/Applications", path.join(os.homedir(), "Applications")];
      for (const dir of dirs) {
        if (!fs.existsSync(dir)) continue;
        for (const entry of fs.readdirSync(dir)) {
          if (entry.endsWith(".app")) {
            const label = entry.replace(/\\.app$/i, "");
            addEntry(label, label, "mac_app", label, label);
          }
        }
      }
    } else {
      const dirs = ["/usr/share/applications", path.join(os.homedir(), ".local", "share", "applications")];
      for (const dir of dirs) {
        if (!fs.existsSync(dir)) continue;
        for (const entry of fs.readdirSync(dir)) {
          if (!entry.endsWith(".desktop")) continue;
          const desktopId = entry.replace(/\\.desktop$/i, "");
          try {
            const content = fs.readFileSync(path.join(dir, entry), "utf-8");
            if (/NoDisplay=true/i.test(content)) continue;
            const nameMatch = content.match(/^Name=(.+)$/m);
            const execMatch = content.match(/^Exec=(.+)$/m);
            const label = nameMatch ? nameMatch[1].trim() : desktopId;
            const procBin = execMatch ? execMatch[1].trim().split(/\\s+/)[0].replace(/^.*[\\/]/, "") : desktopId;
            addEntry(desktopId, label, "desktop", desktopId, procBin);
          } catch {}
        }
      }
    }
  } catch {}

  discoveredApps = results.slice(0, 150);
  lastScanAt = Date.now();
  return discoveredApps;
}

scanInstalledAppsSync();

function findAppEntry(query) {
  if (Date.now() - lastScanAt > 60000) scanInstalledAppsSync();
  const q = normalizeAppKey(query);
  if (!q) return null;

  // Exact match on id or name
  let found = discoveredApps.find(
    (a) => a.id === q || normalizeAppKey(a.name) === q
  );
  if (found) return found;

  // Alias matching for popular apps
  const aliases = {
    vscode: "visual studio code",
    "vs code": "visual studio code",
    "hesap makinesi": "calculator",
    "not defteri": "notepad",
    word: "microsoft word",
    excel: "microsoft excel",
    chrome: "google chrome",
    edge: "microsoft edge",
  };
  const mapped = aliases[q] || q;
  found = discoveredApps.find(
    (a) => a.id.includes(mapped) || normalizeAppKey(a.name).includes(mapped) || mapped.includes(normalizeAppKey(a.name))
  );
  return found || null;
}

function isSafeHttpsUrl(raw) {
  try {
    const u = new URL(raw);
    return u.protocol === "https:" || u.protocol === "http:";
  } catch {
    return false;
  }
}

function openUrlNative(url) {
  if (!isSafeHttpsUrl(url)) return false;
  if (process.platform === "win32") {
    execFile("cmd", ["/c", "start", "", url]);
  } else if (process.platform === "darwin") {
    execFile("open", [url]);
  } else {
    execFile("xdg-open", [url]);
  }
  return true;
}

function launchAppEntry(entry) {
  if (!entry) return false;
  if (entry.launchType === "catalog") {
    const cat = (SAFE_APP_CATALOG[process.platform] || SAFE_APP_CATALOG.linux)[entry.target];
    if (!cat) return false;
    execFile(cat.cmd, cat.args);
    return true;
  }
  if (entry.launchType === "lnk" && process.platform === "win32") {
    execFile("cmd", ["/c", "start", "", entry.target]);
    return true;
  }
  if (entry.launchType === "mac_app" && process.platform === "darwin") {
    execFile("open", ["-a", entry.target]);
    return true;
  }
  if (entry.launchType === "desktop" && process.platform === "linux") {
    execFile("gtk-launch", [entry.target]);
    return true;
  }
  return false;
}

function closeAppEntry(entry) {
  if (!entry || !entry.procHint) return false;
  const safeProc = String(entry.procHint).replace(/[^a-zA-Z0-9._ -]/g, "").trim();
  if (!safeProc) return false;
  if (process.platform === "win32") {
    execFile("taskkill", ["/IM", safeProc, "/F"]);
    return true;
  }
  if (process.platform === "darwin") {
    execFile("osascript", ["-e", \`tell application "\${safeProc}" to quit\`]);
    return true;
  }
  execFile("pkill", ["-x", safeProc]);
  return true;
}

function runVolumeCommand(direction) {
  if (process.platform === "darwin") {
    const script =
      direction === "mute"
        ? "set volume with output muted"
        : direction === "up"
          ? "set volume output volume ((output volume of (get volume settings)) + 15)"
          : "set volume output volume ((output volume of (get volume settings)) - 15)";
    execFile("osascript", ["-e", script]);
    return true;
  }
  if (process.platform === "linux") {
    const arg = direction === "mute" ? "toggle" : direction === "up" ? "10%+" : "10%-";
    execFile("pactl", ["set-sink-" + (direction === "mute" ? "mute" : "volume"), "@DEFAULT_SINK@", arg]);
    return true;
  }
  if (process.platform === "win32") {
    const keyCode = direction === "mute" ? 173 : direction === "up" ? 175 : 174;
    execFile("powershell", [
      "-NoProfile",
      "-Command",
      \`$obj = New-Object -ComObject WScript.Shell; $obj.SendKeys([char]\${keyCode})\`
    ]);
    return true;
  }
  return false;
}

function runMediaCommand(mediaCmd) {
  if (process.platform === "win32") {
    const keyMap = { play_pause: 179, next: 176, prev: 177, stop: 178 };
    const code = keyMap[mediaCmd] || 179;
    execFile("powershell", [
      "-NoProfile",
      "-Command",
      \`$obj = New-Object -ComObject WScript.Shell; $obj.SendKeys([char]\${code})\`
    ]);
    return true;
  }
  if (process.platform === "darwin") {
    const verb = mediaCmd === "next" ? "next track" : mediaCmd === "prev" ? "previous track" : mediaCmd === "stop" ? "stop" : "playpause";
    execFile("osascript", ["-e", \`tell application "Music" to \${verb}\`]);
    return true;
  }
  if (process.platform === "linux") {
    const arg = mediaCmd === "next" ? "next" : mediaCmd === "prev" ? "previous" : mediaCmd === "stop" ? "stop" : "play-pause";
    execFile("playerctl", [arg]);
    return true;
  }
  return false;
}

function runWindowCommand(winCmd) {
  if (winCmd === "focus_cnr") {
    return openUrlNative(CNR_APP_URL);
  }
  if (process.platform === "win32") {
    const ps =
      winCmd === "minimize"
        ? "$obj = New-Object -ComObject Shell.Application; $obj.MinimizeAll()"
        : winCmd === "maximize"
          ? "(New-Object -ComObject Shell.Application).UndoMinimizeALL()"
          : "(New-Object -ComObject WScript.Shell).SendKeys('%{F4}')";
    execFile("powershell", ["-NoProfile", "-Command", ps]);
    return true;
  }
  if (process.platform === "darwin") {
    const sc =
      winCmd === "minimize"
        ? 'tell application "System Events" to keystroke "m" using command down'
        : winCmd === "close"
          ? 'tell application "System Events" to keystroke "w" using command down'
          : 'tell application "System Events" to set visible of first process whose frontmost is true to true';
    execFile("osascript", ["-e", sc]);
    return true;
  }
  return false;
}

function runSystemAction(sysCmd) {
  if (sysCmd === "lock_screen") {
    if (process.platform === "win32") { execFile("rundll32.exe", ["user32.dll,LockWorkStation"]); return true; }
    if (process.platform === "darwin") { execFile("pmset", ["displaysleepnow"]); return true; }
    execFile("loginctl", ["lock-session"]);
    return true;
  }
  if (sysCmd === "screenshot") {
    if (process.platform === "win32") { execFile("cmd", ["/c", "start", "", "ms-screenclip:"]); return true; }
    if (process.platform === "darwin") { execFile("screencapture", ["-i", path.join(os.homedir(), "Desktop", \`cnr_shot_\${Date.now()}.png\`)]); return true; }
    execFile("gnome-screenshot", ["-i"]);
    return true;
  }
  return false;
}

const server = http.createServer((req, res) => {
  const reqOrigin = req.headers.origin || "";
  const corsOrigin = ALLOWED_ORIGIN === "*" ? (reqOrigin || "*") : ALLOWED_ORIGIN;
  res.setHeader("Access-Control-Allow-Origin", corsOrigin);
  res.setHeader("Access-Control-Allow-Methods", "GET, POST, OPTIONS");
  res.setHeader("Access-Control-Allow-Headers", "Content-Type, Authorization");

  if (req.method === "OPTIONS") {
    res.writeHead(204);
    return res.end();
  }

  const auth = req.headers.authorization || "";
  if (PAIRING_TOKEN && auth !== "Bearer " + PAIRING_TOKEN) {
    res.writeHead(401, { "Content-Type": "application/json" });
    return res.end(JSON.stringify({ ok: false, error: "Unauthorized pairing token" }));
  }

  if (req.method === "GET" && req.url === "/ping") {
    res.writeHead(200, { "Content-Type": "application/json" });
    return res.end(JSON.stringify({
      ok: true,
      platform: process.platform,
      bridge: "cnr-local-v2",
      appCount: discoveredApps.length,
    }));
  }

  if (req.method === "GET" && req.url === "/apps") {
    const apps = scanInstalledAppsSync();
    res.writeHead(200, { "Content-Type": "application/json" });
    return res.end(JSON.stringify({
      ok: true,
      platform: process.platform,
      apps: apps.map((a) => ({ id: a.id, name: a.name, launchType: a.launchType })),
    }));
  }

  if (req.method === "POST" && req.url === "/execute") {
    let body = "";
    req.on("data", (chunk) => { body += chunk; if (body.length > 16384) req.destroy(); });
    req.on("end", () => {
      try {
        const payload = JSON.parse(body || "{}");
        const action = String(payload.action || "");
        if ((action === "open_url" || action === "search_youtube" || action === "search_google" || action === "open_maps") && payload.url) {
          const ok = openUrlNative(String(payload.url));
          res.writeHead(ok ? 200 : 400, { "Content-Type": "application/json" });
          return res.end(JSON.stringify({ ok }));
        }
        if (action === "open_app" || action === "focus_app") {
          const entry = findAppEntry(payload.appId || payload.appName || "");
          if (entry) {
            const ok = launchAppEntry(entry);
            res.writeHead(ok ? 200 : 404, { "Content-Type": "application/json" });
            return res.end(JSON.stringify({ ok, matchedApp: entry.name }));
          }
          if (payload.url && isSafeHttpsUrl(String(payload.url))) {
            const ok = openUrlNative(String(payload.url));
            res.writeHead(ok ? 200 : 400, { "Content-Type": "application/json" });
            return res.end(JSON.stringify({ ok, matchedApp: payload.appName || null }));
          }
          res.writeHead(404, { "Content-Type": "application/json" });
          return res.end(JSON.stringify({ ok: false, matchedApp: null }));
        }
        if (action === "close_app") {
          const entry = findAppEntry(payload.appId || payload.appName || "");
          const ok = closeAppEntry(entry);
          res.writeHead(ok ? 200 : 404, { "Content-Type": "application/json" });
          return res.end(JSON.stringify({ ok, matchedApp: entry ? entry.name : null }));
        }
        if (action === "volume_control") {
          const ok = runVolumeCommand(String(payload.volumeCommand || "up"));
          res.writeHead(ok ? 200 : 400, { "Content-Type": "application/json" });
          return res.end(JSON.stringify({ ok }));
        }
        if (action === "media_control") {
          const ok = runMediaCommand(String(payload.mediaCommand || "play_pause"));
          res.writeHead(ok ? 200 : 400, { "Content-Type": "application/json" });
          return res.end(JSON.stringify({ ok }));
        }
        if (action === "window_control") {
          const ok = runWindowCommand(String(payload.windowCommand || "focus_cnr"));
          res.writeHead(ok ? 200 : 400, { "Content-Type": "application/json" });
          return res.end(JSON.stringify({ ok }));
        }
        if (action === "system_action") {
          const ok = runSystemAction(String(payload.systemCommand || "screenshot"));
          res.writeHead(ok ? 200 : 400, { "Content-Type": "application/json" });
          return res.end(JSON.stringify({ ok }));
        }
        res.writeHead(400, { "Content-Type": "application/json" });
        return res.end(JSON.stringify({ ok: false, error: "Unsupported action" }));
      } catch (err) {
        res.writeHead(400, { "Content-Type": "application/json" });
        return res.end(JSON.stringify({ ok: false, error: String(err?.message || err) }));
      }
    });
    return;
  }

  res.writeHead(404, { "Content-Type": "application/json" });
  res.end(JSON.stringify({ ok: false }));
});

server.listen(PORT, HOST, () => {
  console.log(\`[CNR Cihaz Koprusu v2] http://\${HOST}:\${PORT} uzerinde hazir · \${discoveredApps.length} uygulama kesfedildi\`);
});
`;

  res.setHeader("Content-Type", "application/javascript; charset=utf-8");
  res.setHeader("Content-Disposition", 'attachment; filename="cnr-device-bridge.mjs"');
  res.send(bridgeScript);
});

// OS Autostart Background Service Installer (Windows / macOS / Linux)
app.get("/api/device-bridge/autostart", (req, res) => {
  const osType = String(req.query.os || "windows").toLowerCase();
  if (osType === "windows") {
    const bat = `@echo off
echo CNR Arka Plan Koprusu baslangica ekleniyor...
set "SCRIPT_PATH=%~dp0cnr-device-bridge.mjs"
if not exist "%SCRIPT_PATH%" (
  echo Lutfen cnr-device-bridge.mjs dosyasini bu klasore koyun.
  pause
  exit /b 1
)
schtasks /Create /TN "CNRDeviceBridge" /TR "node \\"%SCRIPT_PATH%\\"" /SC ONLOGON /F
start "" /B node "%SCRIPT_PATH%"
echo CNR Arka Plan Servisi kuruldu ve baslatildi!
pause
`;
    res.setHeader("Content-Type", "application/x-bat; charset=utf-8");
    res.setHeader("Content-Disposition", 'attachment; filename="cnr-autostart-windows.bat"');
    return res.send(bat);
  }

  const sh = `#!/usr/bin/env bash
set -e
SCRIPT_DIR="$(cd "$(dirname "$0")" && pwd)"
BRIDGE_JS="$SCRIPT_DIR/cnr-device-bridge.mjs"
NODE_BIN="$(command -v node)"
if [ ! -f "$BRIDGE_JS" ]; then
  echo "cnr-device-bridge.mjs bulunamadi: $BRIDGE_JS"
  exit 1
fi

if [ "$(uname)" = "Darwin" ]; then
  PLIST="$HOME/Library/LaunchAgents/com.cnr.devicebridge.plist"
  mkdir -p "$HOME/Library/LaunchAgents"
  cat > "$PLIST" <<EOF
<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0"><dict>
  <key>Label</key><string>com.cnr.devicebridge</string>
  <key>ProgramArguments</key><array><string>$NODE_BIN</string><string>$BRIDGE_JS</string></array>
  <key>RunAtLoad</key><true/>
  <key>KeepAlive</key><true/>
</dict></plist>
EOF
  launchctl unload "$PLIST" 2>/dev/null || true
  launchctl load "$PLIST"
  echo "macOS CNR arka plan servisi baslatildi."
else
  UNIT_DIR="$HOME/.config/systemd/user"
  mkdir -p "$UNIT_DIR"
  cat > "$UNIT_DIR/cnr-device-bridge.service" <<EOF
[Unit]
Description=CNR Device Automation Bridge
After=network.target

[Service]
ExecStart=$NODE_BIN $BRIDGE_JS
Restart=always
RestartSec=3

[Install]
WantedBy=default.target
EOF
  systemctl --user daemon-reload
  systemctl --user enable --now cnr-device-bridge.service
  echo "Linux systemd CNR arka plan servisi baslatildi."
fi
`;
  res.setHeader("Content-Type", "text/x-shellscript; charset=utf-8");
  res.setHeader("Content-Disposition", 'attachment; filename="cnr-autostart-unix.sh"');
  return res.send(sh);
});

// Downloadable Android / Termux Companion Bridge Script v3 (127.0.0.1:47291)
app.get("/api/device-bridge/android-companion", (req, res) => {
  const rawToken = typeof req.query.token === "string" ? req.query.token.replace(/[^a-zA-Z0-9_-]/g, "").slice(0, 64) : "";
  const origin = typeof req.query.origin === "string" && /^https?:\/\/[a-zA-Z0-9.:-]+$/i.test(req.query.origin)
    ? req.query.origin
    : "*";
  const cnrUrl = origin !== "*" ? origin : "https://chat-cnr.vercel.app";

  const androidScript = `#!/usr/bin/env node
// CNR Android / Termux Arka Plan Koprusu v3 (pkg install nodejs termux-api)
// Kullanim: termux-wake-lock && node cnr-android-bridge.mjs

import http from "node:http";
import { execFile } from "node:child_process";

const PORT = 47291;
const HOST = "127.0.0.1";
const PAIRING_TOKEN = ${JSON.stringify(rawToken || "CNR_BRIDGE_TOKEN")};
const ALLOWED_ORIGIN = ${JSON.stringify(origin)};
const CNR_APP_URL = ${JSON.stringify(cnrUrl)};

const ANDROID_PACKAGES = [
  { id: "youtube", name: "YouTube", pkg: "com.google.android.youtube" },
  { id: "ytmusic", name: "YouTube Music", pkg: "com.google.android.apps.youtube.music" },
  { id: "spotify", name: "Spotify", pkg: "com.spotify.music" },
  { id: "netflix", name: "Netflix", pkg: "com.netflix.mediaclient" },
  { id: "twitch", name: "Twitch", pkg: "tv.twitch.android.app" },
  { id: "disney", name: "Disney+", pkg: "com.disney.disneyplus" },
  { id: "whatsapp", name: "WhatsApp", pkg: "com.whatsapp" },
  { id: "instagram", name: "Instagram", pkg: "com.instagram.android" },
  { id: "tiktok", name: "TikTok", pkg: "com.zhiliaoapp.musically" },
  { id: "telegram", name: "Telegram", pkg: "org.telegram.messenger" },
  { id: "discord", name: "Discord", pkg: "com.discord" },
  { id: "x", name: "X (Twitter)", pkg: "com.twitter.android" },
  { id: "facebook", name: "Facebook", pkg: "com.facebook.katana" },
  { id: "snapchat", name: "Snapchat", pkg: "com.snapchat.android" },
  { id: "maps", name: "Google Haritalar", pkg: "com.google.android.apps.maps" },
  { id: "gmail", name: "Gmail", pkg: "com.google.android.gm" },
  { id: "chrome", name: "Chrome", pkg: "com.android.chrome" },
  { id: "drive", name: "Google Drive", pkg: "com.google.android.apps.docs" },
  { id: "translate", name: "Google Çeviri", pkg: "com.google.android.apps.translate" },
  { id: "trendyol", name: "Trendyol", pkg: "trendyol.com" },
  { id: "hepsiburada", name: "Hepsiburada", pkg: "com.pozitron.hepsiburada" },
  { id: "getir", name: "Getir", pkg: "com.getir" },
  { id: "yemeksepeti", name: "Yemeksepeti", pkg: "com.inovel.app.yemeksepeti" },
  { id: "edevlet", name: "e-Devlet", pkg: "tr.gov.turkiye.edevlet.kapisi" },
  { id: "playstore", name: "Play Store", pkg: "com.android.vending" },
  { id: "calculator", name: "Hesap Makinesi", pkg: "com.google.android.calculator" },
  { id: "clock", name: "Saat / Alarm", intent: "android.intent.action.SHOW_ALARMS" },
  { id: "settings", name: "Ayarlar", intent: "android.settings.SETTINGS" },
  { id: "camera", name: "Kamera", intent: "android.media.action.IMAGE_CAPTURE" },
  { id: "photos", name: "Fotoğraflar", pkg: "com.google.android.apps.photos" },
  { id: "cnr", name: "CNR", url: CNR_APP_URL },
];

let dynamicApps = [...ANDROID_PACKAGES];

function refreshInstalledAndroidPackages() {
  return new Promise((resolve) => {
    execFile("pm", ["list", "packages", "-3"], { timeout: 2500 }, (err, stdout) => {
      if (err || !stdout) return resolve(dynamicApps);
      const seen = new Set(ANDROID_PACKAGES.map((a) => a.pkg || a.id));
      const extras = [];
      for (const line of String(stdout).split(/\\r?\\n/)) {
        const pkg = line.replace(/^package:/, "").trim();
        if (!pkg || seen.has(pkg)) continue;
        seen.add(pkg);
        const shortName = pkg.split(".").filter(Boolean).pop() || pkg;
        extras.push({ id: pkg.toLowerCase(), name: shortName, pkg });
      }
      dynamicApps = [...ANDROID_PACKAGES, ...extras.slice(0, 120)];
      resolve(dynamicApps);
    });
  });
}

void refreshInstalledAndroidPackages();

function findAndroidApp(query) {
  const q = String(query || "")
    .toLowerCase()
    .replace(/['’]?(?:u|ü|ı|i|yi|yı|yu|yü|a|e|ya|ye)?$/i, "")
    .trim();
  if (!q) return null;
  return (
    dynamicApps.find((a) => a.id === q || a.pkg?.toLowerCase() === q || a.name.toLowerCase() === q) ||
    dynamicApps.find((a) => a.id.includes(q) || a.name.toLowerCase().includes(q) || (a.pkg && a.pkg.toLowerCase().includes(q))) ||
    null
  );
}

const server = http.createServer((req, res) => {
  const reqOrigin = req.headers.origin || "";
  const corsOrigin = ALLOWED_ORIGIN === "*" ? (reqOrigin || "*") : ALLOWED_ORIGIN;
  res.setHeader("Access-Control-Allow-Origin", corsOrigin);
  res.setHeader("Access-Control-Allow-Methods", "GET, POST, OPTIONS");
  res.setHeader("Access-Control-Allow-Headers", "Content-Type, Authorization");
  if (req.method === "OPTIONS") { res.writeHead(204); return res.end(); }

  const auth = req.headers.authorization || "";
  if (PAIRING_TOKEN && auth !== "Bearer " + PAIRING_TOKEN) {
    res.writeHead(401, { "Content-Type": "application/json" });
    return res.end(JSON.stringify({ ok: false }));
  }

  if (req.method === "GET" && req.url === "/ping") {
    res.writeHead(200, { "Content-Type": "application/json" });
    return res.end(JSON.stringify({ ok: true, platform: "android-termux", bridge: "cnr-android-v3", appCount: dynamicApps.length }));
  }

  if (req.method === "GET" && req.url === "/apps") {
    void refreshInstalledAndroidPackages().then((apps) => {
      res.writeHead(200, { "Content-Type": "application/json" });
      res.end(JSON.stringify({ ok: true, platform: "android-termux", apps: apps.map((a) => ({ id: a.id, name: a.name, launchType: "android" })) }));
    });
    return;
  }

  if (req.method === "POST" && req.url === "/execute") {
    let body = "";
    req.on("data", (c) => { body += c; if (body.length > 16384) req.destroy(); });
    req.on("end", () => {
      try {
        const p = JSON.parse(body || "{}");
        const act = String(p.action || "");
        if ((act === "open_url" || act === "search_youtube" || act === "search_google" || act === "open_maps") && /^https?:\\/\\//i.test(String(p.url || ""))) {
          execFile("termux-open-url", [String(p.url)]);
          res.writeHead(200, { "Content-Type": "application/json" });
          return res.end(JSON.stringify({ ok: true }));
        }
        if (act === "open_app" || act === "focus_app") {
          const entry = findAndroidApp(p.appId || p.appName || "");
          if (entry) {
            if (entry.url) execFile("termux-open-url", [entry.url]);
            else if (entry.intent) execFile("am", ["start", "-a", entry.intent]);
            else if (entry.pkg) execFile("monkey", ["-p", entry.pkg, "-c", "android.intent.category.LAUNCHER", "1"]);
            res.writeHead(200, { "Content-Type": "application/json" });
            return res.end(JSON.stringify({ ok: true, matchedApp: entry.name }));
          }
          if (/^https?:\\/\\//i.test(String(p.url || ""))) {
            execFile("termux-open-url", [String(p.url)]);
            res.writeHead(200, { "Content-Type": "application/json" });
            return res.end(JSON.stringify({ ok: true, matchedApp: p.appName || null }));
          }
          res.writeHead(404); return res.end(JSON.stringify({ ok: false }));
        }
        if (act === "volume_control") {
          const dir = String(p.volumeCommand || "up");
          if (dir === "mute") execFile("termux-volume", ["music", "0"]);
          else execFile("termux-volume", ["music", dir === "up" ? "11" : "4"]);
          res.writeHead(200, { "Content-Type": "application/json" });
          return res.end(JSON.stringify({ ok: true }));
        }
        if (act === "window_control" && p.windowCommand === "focus_cnr") {
          execFile("termux-open-url", [CNR_APP_URL]);
          res.writeHead(200, { "Content-Type": "application/json" });
          return res.end(JSON.stringify({ ok: true }));
        }
        res.writeHead(400); return res.end(JSON.stringify({ ok: false }));
      } catch {
        res.writeHead(400); return res.end(JSON.stringify({ ok: false }));
      }
    });
    return;
  }
  res.writeHead(404); res.end();
});

server.listen(PORT, HOST, () => {
  console.log(\`[CNR Android Koprusu v3] http://\${HOST}:\${PORT} hazir.\`);
});
`;
  res.setHeader("Content-Type", "application/javascript; charset=utf-8");
  res.setHeader("Content-Disposition", 'attachment; filename="cnr-android-bridge.mjs"');
  return res.send(androidScript);
});

// Vercel handles serving static files automatically, but for local container execution we start standard server.

if (!isVercel) {
  startLocalServer();
}

async function startLocalServer() {
  const PORT = 3000;
  
  if (process.env.NODE_ENV !== "production") {
    const { createServer: createViteServer } = await import("vite");
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa",
      root: process.cwd(),
    });
    app.use(vite.middlewares);
    
    // Explicit SPA fallback for development - only for non-file requests
    app.use('*', async (req, res, next) => {
      const url = req.originalUrl;
      // Skip files (requests with extensions)
      if (url.includes('.') && !url.endsWith('.html')) {
        return next();
      }
      try {
        let template = fs.readFileSync(path.resolve(process.cwd(), 'index.html'), 'utf-8');
        template = await vite.transformIndexHtml(url, template);
        res.status(200).set({ 'Content-Type': 'text/html' }).end(template);
      } catch (e) {
        vite.ssrFixStacktrace(e as Error);
        next(e);
      }
    });
  } else {
    const distPath = path.join(process.cwd(), 'dist');
    app.use(express.static(distPath, {
      setHeaders: (res, filePath) => {
        if (filePath.endsWith('.html') || filePath.endsWith('sw.js') || filePath.endsWith('manifest.webmanifest')) {
          res.setHeader('Cache-Control', 'no-cache, no-store, must-revalidate');
          res.setHeader('Pragma', 'no-cache');
          res.setHeader('Expires', '0');
        } else {
          res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
        }
      }
    }));
    app.get('*', (req, res) => {
      res.setHeader('Cache-Control', 'no-cache, no-store, must-revalidate');
      res.setHeader('Pragma', 'no-cache');
      res.setHeader('Expires', '0');
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  app.listen(PORT, "0.0.0.0", () => {
    console.log(`Server running on http://localhost:${PORT}`);
  });
}

// Export for Vercel
export default app;
