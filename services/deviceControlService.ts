export type DeviceActionType =
  | "open_url"
  | "search_youtube"
  | "search_google"
  | "open_maps"
  | "open_app"
  | "focus_app"
  | "close_app"
  | "window_control"
  | "set_timer"
  | "media_control"
  | "volume_control"
  | "system_action"
  | "workspace_action"
  | "chat_fallback";

export interface DiscoveredAppEntry {
  id: string;
  name: string;
  launchType?: string;
}

export interface UniversalAppEntry {
  id: string;
  label: string;
  aliases: string[];
  webUrl?: string;
  androidPackage?: string;
  androidActionIntent?: string;
  desktopBridgePreferred?: boolean;
  category: "media" | "social" | "productivity" | "shopping" | "system";
}

export interface DeviceIntentResult {
  action: DeviceActionType;
  url?: string;
  appName?: string;
  appId?: string;
  androidPackage?: string;
  androidIntentUri?: string;
  query?: string;
  timerSeconds?: number;
  mediaCommand?: string;
  volumeCommand?: "up" | "down" | "mute";
  windowCommand?: "minimize" | "maximize" | "close" | "focus_cnr";
  systemCommand?: "lock_screen" | "screenshot";
  workspaceCommand?: string;
  spokenReply: string;
  requiresBridge: boolean;
}

export interface DeviceExecutionOutcome {
  executed: boolean;
  usedBridge: boolean;
  popupBlocked?: boolean;
  pendingUrl?: string;
  message: string;
  workspaceCommand?: string;
  timerSeconds?: number;
  timerLabel?: string;
  chatFallbackCommand?: string;
}

export const BRIDGE_URL = "http://127.0.0.1:47291";
const BRIDGE_TOKEN_STORAGE_KEY = "cnr_device_bridge_token";
const WAKE_ENABLED_STORAGE_KEY = "cnr_hey_cnr_wake_enabled";

export const UNIVERSAL_APP_CATALOG: UniversalAppEntry[] = [
  // Media & Entertainment
  { id: "youtube", label: "YouTube", aliases: ["youtube", "yutub", "yu tub"], webUrl: "https://www.youtube.com", androidPackage: "com.google.android.youtube", category: "media" },
  { id: "ytmusic", label: "YouTube Music", aliases: ["youtube music", "yt music", "youtube müzik"], webUrl: "https://music.youtube.com", androidPackage: "com.google.android.apps.youtube.music", category: "media" },
  { id: "spotify", label: "Spotify", aliases: ["spotify", "spotifay"], webUrl: "https://open.spotify.com", androidPackage: "com.spotify.music", desktopBridgePreferred: true, category: "media" },
  { id: "netflix", label: "Netflix", aliases: ["netflix", "netfliks"], webUrl: "https://www.netflix.com", androidPackage: "com.netflix.mediaclient", category: "media" },
  { id: "twitch", label: "Twitch", aliases: ["twitch", "tiviç", "tvic"], webUrl: "https://www.twitch.tv", androidPackage: "tv.twitch.android.app", category: "media" },
  { id: "disney", label: "Disney+", aliases: ["disney", "disney plus", "disney+"], webUrl: "https://www.disneyplus.com", androidPackage: "com.disney.disneyplus", category: "media" },
  { id: "primevideo", label: "Prime Video", aliases: ["prime video", "amazon prime"], webUrl: "https://www.primevideo.com", androidPackage: "com.amazon.avod.thirdpartyclient", category: "media" },
  { id: "soundcloud", label: "SoundCloud", aliases: ["soundcloud"], webUrl: "https://soundcloud.com", androidPackage: "com.soundcloud.android", category: "media" },
  { id: "shazam", label: "Shazam", aliases: ["shazam", "şazam"], webUrl: "https://www.shazam.com", androidPackage: "com.shazam.android", category: "media" },

  // Social & Messaging
  { id: "whatsapp", label: "WhatsApp", aliases: ["whatsapp", "vatsap", "watsap", "wp"], webUrl: "https://web.whatsapp.com", androidPackage: "com.whatsapp", category: "social" },
  { id: "instagram", label: "Instagram", aliases: ["instagram", "insta", "instigram"], webUrl: "https://www.instagram.com", androidPackage: "com.instagram.android", category: "social" },
  { id: "tiktok", label: "TikTok", aliases: ["tiktok", "tik tok"], webUrl: "https://www.tiktok.com", androidPackage: "com.zhiliaoapp.musically", category: "social" },
  { id: "telegram", label: "Telegram", aliases: ["telegram", "telgram"], webUrl: "https://web.telegram.org", androidPackage: "org.telegram.messenger", category: "social" },
  { id: "discord", label: "Discord", aliases: ["discord", "diskord"], webUrl: "https://discord.com/app", androidPackage: "com.discord", desktopBridgePreferred: true, category: "social" },
  { id: "x", label: "X (Twitter)", aliases: ["twitter", "x", "iks"], webUrl: "https://x.com", androidPackage: "com.twitter.android", category: "social" },
  { id: "facebook", label: "Facebook", aliases: ["facebook", "feysbuk"], webUrl: "https://www.facebook.com", androidPackage: "com.facebook.katana", category: "social" },
  { id: "snapchat", label: "Snapchat", aliases: ["snapchat", "snepçet", "snap"], webUrl: "https://web.snapchat.com", androidPackage: "com.snapchat.android", category: "social" },
  { id: "reddit", label: "Reddit", aliases: ["reddit", "redit"], webUrl: "https://www.reddit.com", androidPackage: "com.reddit.frontpage", category: "social" },
  { id: "linkedin", label: "LinkedIn", aliases: ["linkedin", "linked in"], webUrl: "https://www.linkedin.com", androidPackage: "com.linkedin.android", category: "social" },
  { id: "pinterest", label: "Pinterest", aliases: ["pinterest"], webUrl: "https://www.pinterest.com", androidPackage: "com.pinterest", category: "social" },

  // Google & Productivity
  { id: "maps", label: "Google Haritalar", aliases: ["haritalar", "harita", "google maps", "maps"], webUrl: "https://www.google.com/maps", androidPackage: "com.google.android.apps.maps", category: "productivity" },
  { id: "gmail", label: "Gmail", aliases: ["gmail", "e-posta", "eposta", "mail"], webUrl: "https://mail.google.com", androidPackage: "com.google.android.gm", category: "productivity" },
  { id: "chrome", label: "Chrome", aliases: ["chrome", "krom", "tarayıcı"], webUrl: "https://www.google.com", androidPackage: "com.android.chrome", category: "productivity" },
  { id: "drive", label: "Google Drive", aliases: ["drive", "google drive"], webUrl: "https://drive.google.com", androidPackage: "com.google.android.apps.docs", category: "productivity" },
  { id: "translate", label: "Google Çeviri", aliases: ["çeviri", "translate", "google çeviri"], webUrl: "https://translate.google.com", androidPackage: "com.google.android.apps.translate", category: "productivity" },
  { id: "calendar", label: "Takvim", aliases: ["takvim", "calendar"], webUrl: "https://calendar.google.com", androidPackage: "com.google.android.calendar", category: "productivity" },
  { id: "meet", label: "Google Meet", aliases: ["meet", "google meet"], webUrl: "https://meet.google.com", androidPackage: "com.google.android.apps.meetings", category: "productivity" },
  { id: "zoom", label: "Zoom", aliases: ["zoom"], webUrl: "https://zoom.us/join", androidPackage: "us.zoom.videomeetings", category: "productivity" },
  { id: "github", label: "GitHub", aliases: ["github", "git hub"], webUrl: "https://github.com", androidPackage: "com.github.android", category: "productivity" },
  { id: "notion", label: "Notion", aliases: ["notion", "noşın"], webUrl: "https://www.notion.so", androidPackage: "notion.id", category: "productivity" },
  { id: "canva", label: "Canva", aliases: ["canva", "kanva"], webUrl: "https://www.canva.com", androidPackage: "com.canva.editor", category: "productivity" },
  { id: "capcut", label: "CapCut", aliases: ["capcut", "kapkat"], webUrl: "https://www.capcut.com", androidPackage: "com.lemon.lvoverseas", category: "productivity" },
  { id: "steam", label: "Steam", aliases: ["steam", "stim"], webUrl: "https://store.steampowered.com", androidPackage: "com.valvesoftware.android.steam.community", desktopBridgePreferred: true, category: "productivity" },

  // Shopping & Daily Turkish Apps
  { id: "trendyol", label: "Trendyol", aliases: ["trendyol", "trend yol"], webUrl: "https://www.trendyol.com", androidPackage: "trendyol.com", category: "shopping" },
  { id: "hepsiburada", label: "Hepsiburada", aliases: ["hepsiburada", "hepsi burada"], webUrl: "https://www.hepsiburada.com", androidPackage: "com.pozitron.hepsiburada", category: "shopping" },
  { id: "amazon", label: "Amazon", aliases: ["amazon"], webUrl: "https://www.amazon.com.tr", androidPackage: "com.amazon.mShop.android.shopping", category: "shopping" },
  { id: "sahibinden", label: "Sahibinden", aliases: ["sahibinden"], webUrl: "https://www.sahibinden.com", androidPackage: "com.sahibinden", category: "shopping" },
  { id: "getir", label: "Getir", aliases: ["getir"], webUrl: "https://getir.com", androidPackage: "com.getir", category: "shopping" },
  { id: "yemeksepeti", label: "Yemeksepeti", aliases: ["yemeksepeti", "yemek sepeti"], webUrl: "https://www.yemeksepeti.com", androidPackage: "com.inovel.app.yemeksepeti", category: "shopping" },
  { id: "edevlet", label: "e-Devlet", aliases: ["e-devlet", "edevlet", "e devlet"], webUrl: "https://www.turkiye.gov.tr", androidPackage: "tr.gov.turkiye.edevlet.kapisi", category: "shopping" },
  { id: "playstore", label: "Play Store", aliases: ["play store", "google play", "mağaza"], webUrl: "https://play.google.com/store", androidPackage: "com.android.vending", category: "shopping" },

  // System & Utilities
  { id: "calculator", label: "Hesap Makinesi", aliases: ["hesap makinesi", "calculator", "hesap"], androidPackage: "com.google.android.calculator", desktopBridgePreferred: true, category: "system" },
  { id: "notepad", label: "Notlar / Not Defteri", aliases: ["not defteri", "notepad", "notlar", "keep"], webUrl: "https://keep.google.com", androidPackage: "com.google.android.keep", desktopBridgePreferred: true, category: "system" },
  { id: "terminal", label: "Terminal", aliases: ["terminal", "komut satırı", "cmd"], desktopBridgePreferred: true, category: "system" },
  { id: "settings", label: "Cihaz Ayarları", aliases: ["ayarlar", "sistem ayarları", "settings"], androidActionIntent: "intent:#Intent;action=android.settings.SETTINGS;end", desktopBridgePreferred: true, category: "system" },
  { id: "camera", label: "Kamera", aliases: ["kamera", "camera", "fotoğraf çek"], androidActionIntent: "intent:#Intent;action=android.media.action.IMAGE_CAPTURE;end", category: "system" },
  { id: "phone", label: "Telefon", aliases: ["telefon", "arama", "rehber"], androidActionIntent: "tel:", category: "system" },
  { id: "messages", label: "Mesajlar", aliases: ["mesajlar", "sms"], androidActionIntent: "sms:", category: "system" },
  { id: "clock", label: "Saat / Alarm", aliases: ["saat", "alarm", "alarmlar"], androidActionIntent: "intent:#Intent;action=android.intent.action.SHOW_ALARMS;end", androidPackage: "com.google.android.deskclock", category: "system" },
  { id: "files", label: "Dosyalar", aliases: ["dosyalar", "dosya gezgini", "files"], androidPackage: "com.google.android.apps.nbu.files", desktopBridgePreferred: true, category: "system" },
  { id: "photos", label: "Fotoğraflar / Galeri", aliases: ["fotoğraflar", "galeri", "photos"], webUrl: "https://photos.google.com", androidPackage: "com.google.android.apps.photos", category: "system" },
];

export function getOrCreateBridgeToken(): string {
  try {
    const existing = localStorage.getItem(BRIDGE_TOKEN_STORAGE_KEY);
    if (existing && existing.length >= 12) return existing;
    const arr = new Uint8Array(16);
    crypto.getRandomValues(arr);
    const token = Array.from(arr, (b) => b.toString(16).padStart(2, "0")).join("");
    localStorage.setItem(BRIDGE_TOKEN_STORAGE_KEY, token);
    return token;
  } catch {
    return "cnr-local-bridge-token";
  }
}

export function regenerateBridgeToken(): string {
  try {
    localStorage.removeItem(BRIDGE_TOKEN_STORAGE_KEY);
  } catch {}
  return getOrCreateBridgeToken();
}

export function isWakeEnabledSaved(): boolean {
  try {
    return localStorage.getItem(WAKE_ENABLED_STORAGE_KEY) === "true";
  } catch {
    return false;
  }
}

export function saveWakeEnabled(enabled: boolean): void {
  try {
    localStorage.setItem(WAKE_ENABLED_STORAGE_KEY, enabled ? "true" : "false");
  } catch {}
}

export async function pingLocalBridge(token?: string): Promise<{ connected: boolean; platform?: string; appCount?: number }> {
  const pairingToken = token || getOrCreateBridgeToken();
  try {
    const res = await fetch(`${BRIDGE_URL}/ping`, {
      method: "GET",
      headers: { Authorization: `Bearer ${pairingToken}` },
      signal: AbortSignal.timeout(1300),
    });
    if (!res.ok) return { connected: false };
    const data = await res.json();
    return {
      connected: !!data?.ok,
      platform: data?.platform,
      appCount: typeof data?.appCount === "number" ? data.appCount : undefined,
    };
  } catch {
    return { connected: false };
  }
}

export async function fetchInstalledAppsFromBridge(token?: string): Promise<DiscoveredAppEntry[]> {
  const pairingToken = token || getOrCreateBridgeToken();
  try {
    const res = await fetch(`${BRIDGE_URL}/apps`, {
      method: "GET",
      headers: { Authorization: `Bearer ${pairingToken}` },
      signal: AbortSignal.timeout(2500),
    });
    if (!res.ok) return [];
    const data = await res.json();
    return Array.isArray(data?.apps) ? data.apps : [];
  } catch {
    return [];
  }
}

export async function sendToLocalBridge(payload: Record<string, any>, token?: string): Promise<boolean> {
  const pairingToken = token || getOrCreateBridgeToken();
  try {
    const res = await fetch(`${BRIDGE_URL}/execute`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${pairingToken}`,
      },
      body: JSON.stringify(payload),
      signal: AbortSignal.timeout(2800),
    });
    if (!res.ok) return false;
    const data = await res.json();
    return !!data?.ok;
  } catch {
    return false;
  }
}

export function playWakeChime(): void {
  try {
    const AudioCtx = window.AudioContext || (window as any).webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = "sine";
    osc.frequency.setValueAtTime(587.33, ctx.currentTime);
    osc.frequency.exponentialRampToValueAtTime(880, ctx.currentTime + 0.11);
    gain.gain.setValueAtTime(0.08, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.22);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + 0.24);
    setTimeout(() => {
      try { ctx.close(); } catch {}
    }, 350);
  } catch {}
}

export function speakImmediate(text: string, language = "tr"): Promise<void> {
  return new Promise((resolve) => {
    if (!text || !("speechSynthesis" in window)) {
      resolve();
      return;
    }
    try {
      window.speechSynthesis.cancel();
      const utterance = new SpeechSynthesisUtterance(text);
      const voiceLangMap: Record<string, string> = {
        tr: "tr-TR",
        en: "en-US",
        es: "es-ES",
        de: "de-DE",
        fr: "fr-FR",
        it: "it-IT",
        ru: "ru-RU",
      };
      utterance.lang = voiceLangMap[language] || "tr-TR";
      utterance.rate = 1.08;
      utterance.onend = () => resolve();
      utterance.onerror = () => resolve();
      window.speechSynthesis.speak(utterance);
      setTimeout(resolve, 3000);
    } catch {
      resolve();
    }
  });
}

// Comprehensive Turkish + English phonetic transcriptions of "Hey CNR"
const WAKE_WORD_REGEX =
  /(?:^|\s)(?:(?:hey|ey|he|e|selam|merhaba|alo)\s+)?(?:c[\s.-]*n[\s.-]*r|cnr|ce\s*ne\s*re|se\s*ne\s*re|cenere|cener|ce\s*ner|caner|cenar|çınar|cinar|çinar|ciner|ciener|siener|siner|senar|sener|şener|şinar|çener|ceneri|si\s*en\s*ar|ci\s*en\s*ar|ce\s*en\s*ar|ce\s*en\s*er|si\s*en\s*er)(?:['’]?(?:ye|ya|e|a|yi|yı|i|ı))?(?=$|[\s,.:;!?-])/i;

const PREFIXED_ONLY_WAKE_REGEX =
  /(?:^|\s)(?:hey|ey|he|e|selam|merhaba|alo|ok|tamam)\s+(?:c[\s.-]*n[\s.-]*r|cnn|cnn'e|cnr'a|cnr'ı|s[\s.-]*n[\s.-]*r|snr|senior|sinyor|siena|sena|sinan|sinir|tiner|sezar|ceren|cenk|cemer|cihan)(?=$|[\s,.:;!?-])/i;

export function detectHeyCnrTrigger(transcript: string): { triggered: boolean; command: string } {
  const trimmed = (transcript || "")
    .replace(/([a-zA-ZçğıöşüÇĞİÖŞÜ])['’](?=\s|$)/g, "$1")
    .trim();
  if (!trimmed) return { triggered: false, command: "" };

  const match = WAKE_WORD_REGEX.exec(trimmed) || PREFIXED_ONLY_WAKE_REGEX.exec(trimmed);
  if (!match) {
    return { triggered: false, command: "" };
  }

  const matchedText = match[0].trim().toLowerCase();
  const hasExplicitPrefix = /^(?:hey|ey|he|e|selam|merhaba|alo|ok|tamam)\b/.test(matchedText);
  const startsAtBeginning = match.index <= 1;

  // Avoid accidentally triggering mid-sentence unless preceded by a wake word ("hey cnr" etc.)
  if (!hasExplicitPrefix && !startsAtBeginning) {
    return { triggered: false, command: "" };
  }

  const afterWake = trimmed
    .slice(match.index + match[0].length)
    .replace(/^[,:.\s!?-]+/, "")
    .trim();

  return { triggered: true, command: afterWake };
}

export function isAndroidDevice(): boolean {
  if (typeof navigator === "undefined") return false;
  return /Android/i.test(navigator.userAgent || "");
}

function isSafeLaunchUri(raw?: string): boolean {
  if (!raw) return false;
  const lower = raw.trim().toLowerCase();
  return (
    lower.startsWith("https://") ||
    lower.startsWith("http://") ||
    lower.startsWith("intent:") ||
    lower.startsWith("tel:") ||
    lower.startsWith("sms:") ||
    lower.startsWith("market:")
  );
}

export function buildAndroidLaunchUri(entry: {
  webUrl?: string;
  androidPackage?: string;
  androidActionIntent?: string;
}, customUrl?: string): string | undefined {
  if (entry.androidActionIntent && isSafeLaunchUri(entry.androidActionIntent)) {
    return entry.androidActionIntent;
  }
  const targetHttp = customUrl || entry.webUrl;
  if (entry.androidPackage) {
    if (targetHttp && targetHttp.startsWith("https://")) {
      try {
        const u = new URL(targetHttp);
        const pathPart = `${u.host}${u.pathname}${u.search}`;
        return `intent://${pathPart}#Intent;scheme=https;package=${entry.androidPackage};S.browser_fallback_url=${encodeURIComponent(targetHttp)};end`;
      } catch {}
    }
    const storeFallback = encodeURIComponent(`https://play.google.com/store/apps/details?id=${entry.androidPackage}`);
    return `intent:#Intent;action=android.intent.action.MAIN;category=android.intent.category.LAUNCHER;package=${entry.androidPackage};S.browser_fallback_url=${storeFallback};end`;
  }
  return targetHttp;
}

export function openAndroidSystemAppSettings(packageName = "com.cnr.app"): boolean {
  if (!isAndroidDevice()) return false;
  const intentUri = `intent:#Intent;action=android.settings.APPLICATION_DETAILS_SETTINGS;data=package:${packageName};end`;
  try {
    window.location.assign(intentUri);
    return true;
  } catch {
    return false;
  }
}

function normalizeAppToken(raw: string): string {
  return String(raw || "")
    .toLowerCase()
    .replace(/['’]?(?:u|ü|ı|i|yi|yı|yu|yü|a|e|ya|ye|da|de|ta|te|na|ne|ni|nı)?$/i, "")
    .replace(/[^a-z0-9çğıöşü\s+-]+/gi, " ")
    .replace(/\s+/g, " ")
    .trim();
}

export function findCatalogApp(query: string): UniversalAppEntry | undefined {
  const norm = normalizeAppToken(query);
  if (!norm) return undefined;
  return UNIVERSAL_APP_CATALOG.find(
    (entry) =>
      entry.id === norm ||
      entry.label.toLowerCase() === norm ||
      entry.aliases.some((alias) => alias === norm || norm.includes(alias) || (norm.length >= 4 && alias.includes(norm)))
  );
}

export function matchFastDeviceCommand(
  rawCommand: string,
  language = "tr",
  discoveredApps: DiscoveredAppEntry[] = []
): DeviceIntentResult | null {
  const cmd = (rawCommand || "")
    .trim()
    .replace(/[.!?]+$/g, "")
    .replace(/\s+(?:lütfen|hemen|şimdi|acaba|bana)$/i, "")
    .replace(/\s+(?:açar\s*mısın(?:ız)?|açabilir\s*misin(?:iz)?|açar\s*misin(?:iz)?)$/i, " aç")
    .replace(/\s+(?:girer\s*misin(?:iz)?|girebilir\s*misin(?:iz)?)$/i, " gir")
    .replace(/\s+(?:başlatır\s*mısın(?:ız)?|çalıştırır\s*mısın(?:ız)?)$/i, " başlat")
    .replace(/\s+(?:kapatır\s*mısın(?:ız)?|kapatabilir\s*misin(?:iz)?)$/i, " kapat")
    .replace(/\s+(?:yükseltir\s*misin(?:iz)?|artırır\s*mısın(?:ız)?)$/i, " yükselt")
    .replace(/\s+(?:kısar\s*mısın(?:ız)?|azaltır\s*mısın(?:ız)?)$/i, " kıs")
    .trim();
  if (!cmd) return null;
  const lower = cmd.toLowerCase();

  // 1. YouTube search vs direct open
  const ytSearchMatch = cmd.match(/youtube(?:'da|'de|da|de|\s+üzerinde|\s+dan|\s+)?\s+(.+?)\s+(?:aç|ara|bul|oynat|çal|izle|gir|göster)$/i) ||
    cmd.match(/youtube(?:'da|'de|\s+ara|\s+aç)\s+(.+)$/i);
  if (ytSearchMatch && ytSearchMatch[1] && !/^(a|e|ye|ya)?\s*(gir|aç)$/i.test(ytSearchMatch[1].trim())) {
    const q = ytSearchMatch[1].replace(/\b(videosunu|şarkısını|müziğini|kanalını)\b/gi, "").trim();
    if (q) {
      return {
        action: "search_youtube",
        appName: "youtube",
        androidPackage: "com.google.android.youtube",
        query: q,
        url: `https://www.youtube.com/results?search_query=${encodeURIComponent(q)}`,
        spokenReply: language === "tr" ? `YouTube'da ${q} açılıyor.` : `Searching YouTube for ${q}.`,
        requiresBridge: false,
      };
    }
  }

  // 2. Spotify search
  const spotifySearchMatch = cmd.match(/spotify(?:'da|'de|da|de)?\s+(.+?)\s+(?:aç|ara|çal|oynat)$/i);
  if (spotifySearchMatch && spotifySearchMatch[1] && !/^(a|ı|yı)?\s*(aç|gir)$/i.test(spotifySearchMatch[1].trim())) {
    const q = spotifySearchMatch[1].replace(/\b(şarkısını|müziğini|albümünü|listesini)\b/gi, "").trim();
    if (q) {
      return {
        action: "open_url",
        appName: "spotify",
        androidPackage: "com.spotify.music",
        query: q,
        url: `https://open.spotify.com/search/${encodeURIComponent(q)}`,
        spokenReply: language === "tr" ? `Spotify'da ${q} açılıyor.` : `Opening ${q} on Spotify.`,
        requiresBridge: false,
      };
    }
  }

  // 3. Google Search
  const googleMatch = cmd.match(/google(?:'da|'de|da|de)?\s+(.+?)\s*(?:ara|bul|arat|aç)$/i);
  if (googleMatch && googleMatch[1]) {
    const q = googleMatch[1].trim();
    return {
      action: "search_google",
      appName: "google",
      query: q,
      url: `https://www.google.com/search?q=${encodeURIComponent(q)}`,
      spokenReply: language === "tr" ? `Google'da ${q} aranıyor.` : `Searching Google for ${q}.`,
      requiresBridge: false,
    };
  }

  // 4. Google Maps
  const mapsMatch = cmd.match(/(?:harita|haritalar|maps|yol tarifi)(?:'da|'de|'ta|'te)?\s+(.+?)(?:\s+(?:aç|göster|bul))?$/i);
  if (mapsMatch && mapsMatch[1]) {
    const q = mapsMatch[1].trim();
    return {
      action: "open_maps",
      appName: "maps",
      androidPackage: "com.google.android.apps.maps",
      query: q,
      url: `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(q)}`,
      spokenReply: language === "tr" ? `Haritalarda ${q} açılıyor.` : `Opening Maps for ${q}.`,
      requiresBridge: false,
    };
  }

  // 5. Close app command
  const closeMatch = cmd.match(/^(.+?)(?:'ı|'i|'u|'ü|yı|yi|yu|yü)?\s+(?:kapat|sonlandır|çık)$/i);
  if (closeMatch && closeMatch[1] && !/sesi|pencere/i.test(closeMatch[1])) {
    const targetName = normalizeAppToken(closeMatch[1]);
    const matchedDiscovered = discoveredApps.find(
      (a) => a.id === targetName || a.name.toLowerCase().includes(targetName)
    );
    const catalogHit = findCatalogApp(targetName);
    if (matchedDiscovered || catalogHit) {
      const label = matchedDiscovered?.name || catalogHit?.label || closeMatch[1].trim();
      return {
        action: "close_app",
        appId: matchedDiscovered?.id || catalogHit?.id,
        appName: label,
        spokenReply: language === "tr" ? `${label} kapatılıyor.` : `Closing ${label}.`,
        requiresBridge: true,
      };
    }
  }

  // 6. Window controls
  if (/\b(?:cnr(?:'ı|'i|yı)?\s*(?:aç|öne al|getir|odakla)|uygulamayı öne al)\b/i.test(lower)) {
    return {
      action: "window_control",
      windowCommand: "focus_cnr",
      appName: "cnr",
      spokenReply: language === "tr" ? "CNR öne getiriliyor." : "Focusing CNR.",
      requiresBridge: true,
    };
  }
  if (/\bpencereyi?\s*(?:küçült|alta al|simge durumuna)\b|\btüm pencereleri küçült\b/i.test(lower)) {
    return {
      action: "window_control",
      windowCommand: "minimize",
      spokenReply: language === "tr" ? "Pencereler küçültülüyor." : "Minimizing windows.",
      requiresBridge: true,
    };
  }
  if (/\bpencereyi?\s*(?:büyüt|tam ekran|geri getir)\b/i.test(lower)) {
    return {
      action: "window_control",
      windowCommand: "maximize",
      spokenReply: language === "tr" ? "Pencere büyütülüyor." : "Maximizing window.",
      requiresBridge: true,
    };
  }
  if (/\bpencereyi?\s*kapat\b/i.test(lower)) {
    return {
      action: "window_control",
      windowCommand: "close",
      spokenReply: language === "tr" ? "Aktif pencere kapatılıyor." : "Closing active window.",
      requiresBridge: true,
    };
  }

  // 7. System controls
  if (/\bekran\s*görüntüsü\s*(?:al|çek)\b|\bscreenshot\b/i.test(lower)) {
    return {
      action: "system_action",
      systemCommand: "screenshot",
      spokenReply: language === "tr" ? "Ekran görüntüsü aracı açılıyor." : "Opening screenshot tool.",
      requiresBridge: true,
    };
  }
  if (/\bekranı\s*kilitle\b|\bbilgisayarı\s*kilitle\b/i.test(lower)) {
    return {
      action: "system_action",
      systemCommand: "lock_screen",
      spokenReply: language === "tr" ? "Ekran kilitleniyor." : "Locking screen.",
      requiresBridge: true,
    };
  }

  // 8. Media playback controls
  if (/\b(?:müziği|şarkıyı|medyayı|videoyu)?\s*(?:durdur|duraklat|devam et|oynat|başlat)\b/i.test(lower)) {
    return {
      action: "media_control",
      mediaCommand: "play_pause",
      spokenReply: language === "tr" ? "Medya oynatma değiştiriliyor." : "Toggling media playback.",
      requiresBridge: true,
    };
  }
  if (/\b(?:sonraki|sıradaki)\s*(?:şarkı|parça|müzik)\b/i.test(lower)) {
    return {
      action: "media_control",
      mediaCommand: "next",
      spokenReply: language === "tr" ? "Sonraki parçaya geçiliyor." : "Skipping to next track.",
      requiresBridge: true,
    };
  }
  if (/\b(?:önceki)\s*(?:şarkı|parça|müzik)\b/i.test(lower)) {
    return {
      action: "media_control",
      mediaCommand: "prev",
      spokenReply: language === "tr" ? "Önceki parçaya dönülüyor." : "Going to previous track.",
      requiresBridge: true,
    };
  }

  // 9. Timers
  const timerMatch = cmd.match(/(\d+)\s*(saniye|sn|dakika|dk|saat)(?:lik)?\s*(?:zamanlayıcı|sayaç|alarm)?\s*(?:kur|başlat|ayarla)?/i);
  if (timerMatch && /(?:zamanlayıcı|sayaç|alarm|kur|başlat|ayarla)/i.test(lower)) {
    const num = Math.max(1, parseInt(timerMatch[1], 10));
    const unit = timerMatch[2].toLowerCase();
    const seconds = unit.startsWith("saat") ? num * 3600 : unit.startsWith("dak") || unit === "dk" ? num * 60 : num;
    return {
      action: "set_timer",
      timerSeconds: seconds,
      spokenReply: language === "tr" ? `${num} ${timerMatch[2]} zamanlayıcı kuruldu.` : `Timer set for ${num} ${unit}.`,
      requiresBridge: false,
    };
  }

  // 10. OS Volume
  if (/\bsesi\s*(?:aç|yükselt|artır|arttır)\b|\bses\s*artır\b/i.test(lower)) {
    return {
      action: "volume_control",
      volumeCommand: "up",
      spokenReply: language === "tr" ? "Ses yükseltiliyor." : "Turning volume up.",
      requiresBridge: true,
    };
  }
  if (/\bsesi\s*(?:kıs|azalt|düşür)\b/i.test(lower)) {
    return {
      action: "volume_control",
      volumeCommand: "down",
      spokenReply: language === "tr" ? "Ses kısılıyor." : "Turning volume down.",
      requiresBridge: true,
    };
  }
  if (/\bsesi\s*(?:kapat|sustur)\b/i.test(lower)) {
    return {
      action: "volume_control",
      volumeCommand: "mute",
      spokenReply: language === "tr" ? "Ses kapatılıyor." : "Muting volume.",
      requiresBridge: true,
    };
  }

  // 11. Workspace controls
  if (/\b(?:karanlık|koyu)\s*(?:mod|tema)(?:u|yı)?\s*(?:aç|yap)?\b/i.test(lower)) {
    return {
      action: "workspace_action",
      workspaceCommand: "dark_theme",
      spokenReply: language === "tr" ? "Koyu tema açılıyor." : "Switching to dark theme.",
      requiresBridge: false,
    };
  }
  if (/\b(?:açık|aydınlık|gündüz)\s*(?:mod|tema)(?:u|yı)?\s*(?:aç|yap)?\b/i.test(lower)) {
    return {
      action: "workspace_action",
      workspaceCommand: "light_theme",
      spokenReply: language === "tr" ? "Açık tema açılıyor." : "Switching to light theme.",
      requiresBridge: false,
    };
  }
  if (/\byeni\s*sohbet\s*(?:aç|başlat)?\b/i.test(lower)) {
    return {
      action: "workspace_action",
      workspaceCommand: "new_chat",
      spokenReply: language === "tr" ? "Yeni sohbet açılıyor." : "Starting a new chat.",
      requiresBridge: false,
    };
  }
  if (/\b(?:kod stüdyosu|kod yazma modu|apex stüdyo)(?:nu|nı)?\s*(?:aç|başlat)?\b/i.test(lower)) {
    return {
      action: "workspace_action",
      workspaceCommand: "founder_studio",
      spokenReply: language === "tr" ? "Kod stüdyosu açılıyor." : "Opening Code Studio.",
      requiresBridge: false,
    };
  }

  // 12. Match ANY app from UNIVERSAL_APP_CATALOG or Bridge Discovered Apps
  if (!/\bnedir\b|\bkimdir\b|\bnasıl\b|\bne zaman\b/i.test(lower)) {
    const openMatch = cmd.match(/^(.+?)\s+(?:uygulamasını|uygulamasını aç|aç|gir|başlat|çalıştır|open|launch)$/i);
    const candidatePhrase = openMatch ? openMatch[1] : cmd;
    const normCandidate = normalizeAppToken(candidatePhrase);

    // Check dynamic bridge-discovered apps first
    if (discoveredApps.length > 0 && openMatch) {
      const matchedDisc = discoveredApps.find(
        (a) =>
          a.id === normCandidate ||
          normalizeAppToken(a.name) === normCandidate ||
          normalizeAppToken(a.name).includes(normCandidate) ||
          (normCandidate.length >= 3 && a.id.includes(normCandidate))
      );
      if (matchedDisc) {
        return {
          action: "open_app",
          appId: matchedDisc.id,
          appName: matchedDisc.name,
          spokenReply: language === "tr" ? `${matchedDisc.name} açılıyor.` : `Opening ${matchedDisc.name}.`,
          requiresBridge: true,
        };
      }
    }

    // Check universal 50+ app catalog (works on Android, Desktop & Browser alike!)
    const catalogApp = findCatalogApp(candidatePhrase);
    if (catalogApp) {
      const hasWebOrAndroid = !!(catalogApp.webUrl || catalogApp.androidPackage || catalogApp.androidActionIntent);
      return {
        action: catalogApp.desktopBridgePreferred && !hasWebOrAndroid ? "open_app" : "open_url",
        appId: catalogApp.id,
        appName: catalogApp.label,
        url: catalogApp.webUrl,
        androidPackage: catalogApp.androidPackage,
        androidIntentUri: catalogApp.androidActionIntent,
        spokenReply: language === "tr" ? `${catalogApp.label} açılıyor.` : `Opening ${catalogApp.label}.`,
        requiresBridge: !!catalogApp.desktopBridgePreferred && !catalogApp.webUrl,
      };
    }

    // Universal catch-all for "<AnyAppName> aç" even if not in catalog!
    if (openMatch && normCandidate.length >= 2 && normCandidate.split(" ").length <= 3) {
      const cleanName = openMatch[1].replace(/['’]?(?:ya|ye|a|e|yı|yi|ı|i|yu|yü)$/i, "").trim();
      if (cleanName) {
        return {
          action: "open_app",
          appName: cleanName,
          url: isAndroidDevice()
            ? `https://play.google.com/store/search?q=${encodeURIComponent(cleanName)}&c=apps`
            : `https://www.google.com/search?q=${encodeURIComponent(cleanName)}`,
          spokenReply: language === "tr" ? `${cleanName} açılıyor.` : `Opening ${cleanName}.`,
          requiresBridge: false,
        };
      }
    }
  }

  return null;
}

export async function resolveDeviceIntent(
  command: string,
  language = "tr",
  bridgeConnected = false,
  discoveredApps: DiscoveredAppEntry[] = []
): Promise<DeviceIntentResult> {
  const fastMatch = matchFastDeviceCommand(command, language, discoveredApps);
  if (fastMatch) return fastMatch;

  try {
    const res = await fetch("/api/device-intent", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      signal: typeof AbortSignal !== "undefined" && AbortSignal.timeout ? AbortSignal.timeout(3800) : undefined,
      body: JSON.stringify({
        command,
        language,
        bridgeConnected,
        installedApps: discoveredApps.slice(0, 60).map((a) => a.name),
      }),
    });
    if (res.ok) {
      const data = await res.json();
      if (data?.action) return data as DeviceIntentResult;
    }
  } catch {}

  return {
    action: "chat_fallback",
    spokenReply: language === "tr" ? "Yanıt hazırlanıyor." : "Preparing response.",
    requiresBridge: false,
  };
}

function launchUriCrossPlatform(uri: string): boolean {
  if (!isSafeLaunchUri(uri)) return false;

  // Special Android/device URIs (intent://, tel:, sms:, market:) launch reliably via location.assign
  const isNativeScheme = /^(?:intent:|tel:|sms:|market:)/i.test(uri);
  if (isNativeScheme) {
    try {
      window.location.assign(uri);
      return true;
    } catch {
      return false;
    }
  }

  try {
    const win = window.open(uri, "_blank", "noopener,noreferrer");
    if (win) return true;
  } catch {}

  return false;
}

export async function executeDeviceIntent(
  intent: DeviceIntentResult,
  rawCommand: string,
  options: {
    bridgeConnected: boolean;
    language: string;
  }
): Promise<DeviceExecutionOutcome> {
  const { bridgeConnected, language } = options;

  // Speak short confirmation immediately without blocking launch
  if (intent.spokenReply && intent.action !== "chat_fallback") {
    void speakImmediate(intent.spokenReply, language);
  }

  if (intent.action === "chat_fallback") {
    return {
      executed: false,
      usedBridge: false,
      message: intent.spokenReply,
      chatFallbackCommand: rawCommand,
    };
  }

  if (intent.action === "workspace_action" && intent.workspaceCommand) {
    return {
      executed: true,
      usedBridge: false,
      message: intent.spokenReply,
      workspaceCommand: intent.workspaceCommand,
    };
  }

  if (intent.action === "set_timer" && intent.timerSeconds) {
    return {
      executed: true,
      usedBridge: false,
      message: intent.spokenReply,
      timerSeconds: intent.timerSeconds,
      timerLabel: rawCommand,
    };
  }

  if (
    intent.action === "volume_control" ||
    intent.action === "open_app" ||
    intent.action === "focus_app" ||
    intent.action === "close_app" ||
    intent.action === "media_control" ||
    intent.action === "window_control" ||
    intent.action === "system_action"
  ) {
    if (bridgeConnected) {
      const ok = await sendToLocalBridge({
        action: intent.action,
        appId: intent.appId,
        appName: intent.appName,
        volumeCommand: intent.volumeCommand,
        mediaCommand: intent.mediaCommand,
        windowCommand: intent.windowCommand,
        systemCommand: intent.systemCommand,
      });
      if (ok) {
        return {
          executed: true,
          usedBridge: true,
          message: intent.spokenReply,
        };
      }
    }

    // Android & Mobile fallback for ANY app (even when desktop/Termux bridge isn't running)
    const catalogMatch = intent.appName ? findCatalogApp(intent.appName) : undefined;
    const targetUri = isAndroidDevice()
      ? buildAndroidLaunchUri(
          {
            webUrl: intent.url || catalogMatch?.webUrl,
            androidPackage: intent.androidPackage || catalogMatch?.androidPackage,
            androidActionIntent: intent.androidIntentUri || catalogMatch?.androidActionIntent,
          },
          intent.url
        )
      : intent.url || catalogMatch?.webUrl;

    if (targetUri && isSafeLaunchUri(targetUri)) {
      const launched = launchUriCrossPlatform(targetUri);
      return {
        executed: launched,
        usedBridge: false,
        popupBlocked: !launched,
        pendingUrl: !launched ? targetUri : undefined,
        message: !launched
          ? (language === "tr" ? "Tarayıcı açılır pencere izni gerekiyor — açmak için dokunun." : "Popup blocked. Tap to open.")
          : intent.spokenReply,
      };
    }

    return {
      executed: false,
      usedBridge: false,
      message:
        language === "tr"
          ? "Bu masaüstü sistem işlemi için Yerel Cihaz Köprüsü çalıştırılmalıdır."
          : "Local Desktop Bridge is required for this system action.",
    };
  }

  // URL / Search / Maps / Catalog Web & Android actions
  const catalogMatch = intent.appName ? findCatalogApp(intent.appName) : undefined;
  const rawUrl = intent.url || catalogMatch?.webUrl;

  if (bridgeConnected && rawUrl && isSafeLaunchUri(rawUrl)) {
    const ok = await sendToLocalBridge({
      action: intent.action,
      url: rawUrl,
      appName: intent.appName,
    });
    if (ok) {
      return {
        executed: true,
        usedBridge: true,
        message: intent.spokenReply,
      };
    }
  }

  const finalUri = isAndroidDevice()
    ? buildAndroidLaunchUri(
        {
          webUrl: rawUrl,
          androidPackage: intent.androidPackage || catalogMatch?.androidPackage,
          androidActionIntent: intent.androidIntentUri || catalogMatch?.androidActionIntent,
        },
        rawUrl
      )
    : rawUrl;

  if (finalUri && isSafeLaunchUri(finalUri)) {
    const opened = launchUriCrossPlatform(finalUri);
    if (opened) {
      return {
        executed: true,
        usedBridge: false,
        message: intent.spokenReply,
      };
    }
    return {
      executed: false,
      usedBridge: false,
      popupBlocked: true,
      pendingUrl: finalUri,
      message: language === "tr" ? "Tarayıcı açılır pencereyi engelledi. Açmak için dokunun." : "Popup blocked by browser. Tap to open.",
    };
  }

  return {
    executed: false,
    usedBridge: false,
    message: intent.spokenReply,
    chatFallbackCommand: rawCommand,
  };
}
