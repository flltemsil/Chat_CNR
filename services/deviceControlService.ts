export type DeviceActionType =
  | "open_url"
  | "search_youtube"
  | "search_google"
  | "open_maps"
  | "open_app"
  | "set_timer"
  | "media_control"
  | "volume_control"
  | "workspace_action"
  | "chat_fallback";

export interface DeviceIntentResult {
  action: DeviceActionType;
  url?: string;
  appName?: string;
  query?: string;
  timerSeconds?: number;
  mediaCommand?: string;
  volumeCommand?: "up" | "down" | "mute";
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

export async function pingLocalBridge(token?: string): Promise<{ connected: boolean; platform?: string }> {
  const pairingToken = token || getOrCreateBridgeToken();
  try {
    const res = await fetch(`${BRIDGE_URL}/ping`, {
      method: "GET",
      headers: { Authorization: `Bearer ${pairingToken}` },
      signal: AbortSignal.timeout(1200),
    });
    if (!res.ok) return { connected: false };
    const data = await res.json();
    return { connected: !!data?.ok, platform: data?.platform };
  } catch {
    return { connected: false };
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
      signal: AbortSignal.timeout(2500),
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
      utterance.rate = 1.06;
      utterance.onend = () => resolve();
      utterance.onerror = () => resolve();
      window.speechSynthesis.speak(utterance);
      // Safety resolve in case browser speechSynthesis stalls
      setTimeout(resolve, 4000);
    } catch {
      resolve();
    }
  });
}

// Detects "Hey CNR" and its common Turkish/English speech-to-text transcriptions
const WAKE_WORD_REGEX =
  /\b(?:hey|ey|selam|merhaba|alo)?\s*(?:cnr|c\.?\s*n\.?\s*r\.?|cener|cenere|ce\s*ne\s*re|cene\s*re)\b[,:\s.!?-]*/i;

export function detectHeyCnrTrigger(transcript: string): { triggered: boolean; command: string } {
  const trimmed = (transcript || "").trim();
  if (!trimmed) return { triggered: false, command: "" };

  const match = WAKE_WORD_REGEX.exec(trimmed);
  if (!match) {
    return { triggered: false, command: "" };
  }

  // Must actually include a wake prefix OR start directly with cnr/cener
  const matchedChunk = match[0].toLowerCase();
  const hasExplicitWake = /^(?:hey|ey|selam|merhaba|alo)\b/.test(matchedChunk) || match.index === 0;
  if (!hasExplicitWake) {
    return { triggered: false, command: "" };
  }

  const afterWake = trimmed.slice(match.index + match[0].length).trim();
  return { triggered: true, command: afterWake };
}

function isSafeHttpsUrl(raw?: string): boolean {
  if (!raw) return false;
  try {
    const u = new URL(raw);
    return u.protocol === "https:" || u.protocol === "http:";
  } catch {
    return false;
  }
}

export function matchFastDeviceCommand(rawCommand: string, language = "tr"): DeviceIntentResult | null {
  const cmd = (rawCommand || "").trim();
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
        query: q,
        url: `https://www.youtube.com/results?search_query=${encodeURIComponent(q)}`,
        spokenReply: language === "tr" ? `YouTube'da ${q} açılıyor.` : `Searching YouTube for ${q}.`,
        requiresBridge: false,
      };
    }
  }

  if (/\byoutube(?:'a|'e|'ya|a|e)?\s*(gir|aç|git|başlat)?\b/i.test(lower) && !/\bnedir\b|\bkimdir\b|\bnasıl\b/i.test(lower)) {
    return {
      action: "open_url",
      appName: "youtube",
      url: "https://www.youtube.com",
      spokenReply: language === "tr" ? "YouTube açılıyor." : "Opening YouTube.",
      requiresBridge: false,
    };
  }

  // 2. Google Search
  const googleMatch = cmd.match(/google(?:'da|'de|da|de)?\s+(.+?)\s*(?:ara|bul|arat|aç)$/i);
  if (googleMatch && googleMatch[1]) {
    const q = googleMatch[1].trim();
    return {
      action: "search_google",
      query: q,
      url: `https://www.google.com/search?q=${encodeURIComponent(q)}`,
      spokenReply: language === "tr" ? `Google'da ${q} aranıyor.` : `Searching Google for ${q}.`,
      requiresBridge: false,
    };
  }

  // 3. Google Maps
  const mapsMatch = cmd.match(/(?:harita|haritalar|maps|yol tarifi)(?:'da|'de|'ta|'te)?\s+(.+?)(?:\s+(?:aç|göster|bul))?$/i);
  if (mapsMatch && mapsMatch[1]) {
    const q = mapsMatch[1].trim();
    return {
      action: "open_maps",
      appName: "maps",
      query: q,
      url: `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(q)}`,
      spokenReply: language === "tr" ? `Haritalarda ${q} açılıyor.` : `Opening Maps for ${q}.`,
      requiresBridge: false,
    };
  }

  // 4. Known apps & web destinations
  const appShortcuts: Array<{ regex: RegExp; appName: string; url: string; labelTr: string; labelEn: string; bridgePreferred?: boolean }> = [
    { regex: /\bspotify(?:'a|'ı|yı|a)?\s*(gir|aç|başlat|çal)?\b/i, appName: "spotify", url: "https://open.spotify.com", labelTr: "Spotify", labelEn: "Spotify", bridgePreferred: true },
    { regex: /\bwhatsapp(?:'a|'ı|a)?\s*(gir|aç|başlat)?\b/i, appName: "whatsapp", url: "https://web.whatsapp.com", labelTr: "WhatsApp", labelEn: "WhatsApp" },
    { regex: /\binstagram(?:'a|'ı|a)?\s*(gir|aç)?\b/i, appName: "instagram", url: "https://www.instagram.com", labelTr: "Instagram", labelEn: "Instagram" },
    { regex: /\bgmail(?:'e|'i|e)?\s*(gir|aç)?\b/i, appName: "gmail", url: "https://mail.google.com", labelTr: "Gmail", labelEn: "Gmail" },
    { regex: /\bgithub(?:'a|'ı|a)?\s*(gir|aç)?\b/i, appName: "github", url: "https://github.com", labelTr: "GitHub", labelEn: "GitHub" },
    { regex: /\bnetflix(?:'e|'i|e)?\s*(gir|aç)?\b/i, appName: "netflix", url: "https://www.netflix.com", labelTr: "Netflix", labelEn: "Netflix" },
    { regex: /\btwitch(?:'e|'i|e)?\s*(gir|aç)?\b/i, appName: "twitch", url: "https://www.twitch.tv", labelTr: "Twitch", labelEn: "Twitch" },
    { regex: /\b(?:hesap makinesi|calculator)(?:ni|nı)?\s*(?:aç|başlat)?\b/i, appName: "calculator", url: "", labelTr: "Hesap makinesi", labelEn: "Calculator", bridgePreferred: true },
    { regex: /\b(?:not defteri|notepad|notlar)(?:ni|nı)?\s*(?:aç|başlat)?\b/i, appName: "notepad", url: "", labelTr: "Not defteri", labelEn: "Notepad", bridgePreferred: true },
    { regex: /\b(?:terminal|komut satırı|cmd)(?:i|ı)?\s*(?:aç|başlat)?\b/i, appName: "terminal", url: "", labelTr: "Terminal", labelEn: "Terminal", bridgePreferred: true },
  ];

  for (const item of appShortcuts) {
    if (item.regex.test(lower) && !/\bnedir\b|\bkimdir\b|\bnasıl\b/i.test(lower)) {
      if (item.bridgePreferred && !item.url) {
        return {
          action: "open_app",
          appName: item.appName,
          spokenReply: language === "tr" ? `${item.labelTr} başlatılıyor.` : `Opening ${item.labelEn}.`,
          requiresBridge: true,
        };
      }
      return {
        action: "open_url",
        appName: item.appName,
        url: item.url,
        spokenReply: language === "tr" ? `${item.labelTr} açılıyor.` : `Opening ${item.labelEn}.`,
        requiresBridge: false,
      };
    }
  }

  // 5. Timers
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

  // 6. OS Volume via local bridge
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

  // 7. Workspace controls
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

  return null;
}

export async function resolveDeviceIntent(
  command: string,
  language = "tr",
  bridgeConnected = false
): Promise<DeviceIntentResult> {
  const fastMatch = matchFastDeviceCommand(command, language);
  if (fastMatch) return fastMatch;

  try {
    const res = await fetch("/api/device-intent", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ command, language, bridgeConnected }),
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

export async function executeDeviceIntent(
  intent: DeviceIntentResult,
  rawCommand: string,
  options: { bridgeConnected: boolean; language: string }
): Promise<DeviceExecutionOutcome> {
  const { bridgeConnected, language } = options;

  // Speak short confirmation immediately without blocking the command launch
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

  if (intent.action === "volume_control" || intent.action === "open_app") {
    if (bridgeConnected) {
      const ok = await sendToLocalBridge({
        action: intent.action,
        appName: intent.appName,
        volumeCommand: intent.volumeCommand,
      });
      if (ok) {
        return {
          executed: true,
          usedBridge: true,
          message: intent.spokenReply,
        };
      }
    }
    if (intent.url && isSafeHttpsUrl(intent.url)) {
      const win = window.open(intent.url, "_blank", "noopener,noreferrer");
      return {
        executed: !!win,
        usedBridge: false,
        popupBlocked: !win,
        pendingUrl: !win ? intent.url : undefined,
        message: !win ? "Tarayıcı açılır pencere izni bekliyor." : intent.spokenReply,
      };
    }
    return {
      executed: false,
      usedBridge: false,
      message: "Bu işlem için Yerel Cihaz Köprüsü bağlantısı gereklidir.",
    };
  }

  // URL / Search / Maps actions
  const targetUrl = intent.url && isSafeHttpsUrl(intent.url) ? intent.url : undefined;
  if (targetUrl) {
    // Prefer local OS bridge when paired because it bypasses browser popup blockers and opens native browser/app directly
    if (bridgeConnected) {
      const ok = await sendToLocalBridge({
        action: intent.action,
        url: targetUrl,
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

    const opened = window.open(targetUrl, "_blank", "noopener,noreferrer");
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
      pendingUrl: targetUrl,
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
