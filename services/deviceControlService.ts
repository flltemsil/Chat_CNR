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

export type AppPermissionStatus = "always_allow" | "denied";

export interface AppPermissionRule {
  key: string;
  label: string;
  status: AppPermissionStatus;
  updatedAt: number;
}

export interface PendingPermissionPrompt {
  key: string;
  appLabel: string;
  actionLabel: string;
  intent: DeviceIntentResult;
  rawCommand: string;
}

export interface DeviceIntentResult {
  action: DeviceActionType;
  url?: string;
  appName?: string;
  appId?: string;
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
  needsPermission?: boolean;
  permissionPrompt?: PendingPermissionPrompt;
  message: string;
  workspaceCommand?: string;
  timerSeconds?: number;
  timerLabel?: string;
  chatFallbackCommand?: string;
}

export const BRIDGE_URL = "http://127.0.0.1:47291";
const BRIDGE_TOKEN_STORAGE_KEY = "cnr_device_bridge_token";
const WAKE_ENABLED_STORAGE_KEY = "cnr_hey_cnr_wake_enabled";
const APP_PERMISSIONS_STORAGE_KEY = "cnr_app_permissions_v1";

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

export function loadAppPermissions(): Record<string, AppPermissionRule> {
  try {
    const raw = localStorage.getItem(APP_PERMISSIONS_STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === "object" ? parsed : {};
  } catch {
    return {};
  }
}

export function saveAppPermissionRule(key: string, label: string, status: AppPermissionStatus): Record<string, AppPermissionRule> {
  const existing = loadAppPermissions();
  const next: Record<string, AppPermissionRule> = {
    ...existing,
    [key]: { key, label, status, updatedAt: Date.now() },
  };
  try {
    localStorage.setItem(APP_PERMISSIONS_STORAGE_KEY, JSON.stringify(next));
  } catch {}
  return next;
}

export function removeAppPermissionRule(key: string): Record<string, AppPermissionRule> {
  const existing = loadAppPermissions();
  const next = { ...existing };
  delete next[key];
  try {
    localStorage.setItem(APP_PERMISSIONS_STORAGE_KEY, JSON.stringify(next));
  } catch {}
  return next;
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
      utterance.rate = 1.06;
      utterance.onend = () => resolve();
      utterance.onerror = () => resolve();
      window.speechSynthesis.speak(utterance);
      setTimeout(resolve, 4000);
    } catch {
      resolve();
    }
  });
}

// Detects "Hey CNR" and common speech-to-text variants
const WAKE_WORD_REGEX =
  /\b(?:hey|ey|selam|merhaba|alo)?\s*(?:cnr|c\.?\s*n\.?\s*r\.?|cener|cenere|ce\s*ne\s*re|cene\s*re)\b[,:\s.!?-]*/i;

export function detectHeyCnrTrigger(transcript: string): { triggered: boolean; command: string } {
  const trimmed = (transcript || "").trim();
  if (!trimmed) return { triggered: false, command: "" };

  const match = WAKE_WORD_REGEX.exec(trimmed);
  if (!match) {
    return { triggered: false, command: "" };
  }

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
    return u.protocol === "https:" || u.protocol === "http:" || u.protocol === "intent:";
  } catch {
    return false;
  }
}

export function isAndroidDevice(): boolean {
  if (typeof navigator === "undefined") return false;
  return /Android/i.test(navigator.userAgent || "");
}

function buildAndroidIntentUrl(httpsUrl: string, appName?: string): string {
  if (!isAndroidDevice() || !httpsUrl.startsWith("https://")) return httpsUrl;
  const pkgMap: Record<string, string> = {
    youtube: "com.google.android.youtube",
    spotify: "com.spotify.music",
    whatsapp: "com.whatsapp",
    instagram: "com.instagram.android",
    maps: "com.google.android.apps.maps",
  };
  const pkg = appName ? pkgMap[appName.toLowerCase()] : undefined;
  if (!pkg) return httpsUrl;
  try {
    const parsed = new URL(httpsUrl);
    const pathAndQuery = `${parsed.host}${parsed.pathname}${parsed.search}`;
    return `intent://${pathAndQuery}#Intent;scheme=https;package=${pkg};S.browser_fallback_url=${encodeURIComponent(httpsUrl)};end`;
  } catch {
    return httpsUrl;
  }
}

function normalizeAppToken(raw: string): string {
  return String(raw || "")
    .toLowerCase()
    .replace(/['’]?(?:u|ü|ı|i|yi|yı|yu|yü|a|e|ya|ye|da|de|ta|te)?$/i, "")
    .replace(/[^a-z0-9çğıöşü\s-]+/gi, " ")
    .trim();
}

export function matchFastDeviceCommand(
  rawCommand: string,
  language = "tr",
  discoveredApps: DiscoveredAppEntry[] = []
): DeviceIntentResult | null {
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
      appName: "google",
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

  // 4. Close app command
  const closeMatch = cmd.match(/^(.+?)(?:'ı|'i|'u|'ü|yı|yi|yu|yü)?\s+(?:kapat|sonlandır|çık)$/i);
  if (closeMatch && closeMatch[1] && !/sesi|pencere/i.test(closeMatch[1])) {
    const targetName = normalizeAppToken(closeMatch[1]);
    const matchedDiscovered = discoveredApps.find(
      (a) => a.id === targetName || a.name.toLowerCase().includes(targetName)
    );
    if (matchedDiscovered || /(spotify|discord|youtube|whatsapp|hesap makinesi|calculator|not defteri|notepad|terminal|chrome|edge)/i.test(targetName)) {
      const label = matchedDiscovered?.name || closeMatch[1].trim();
      return {
        action: "close_app",
        appId: matchedDiscovered?.id,
        appName: label,
        spokenReply: language === "tr" ? `${label} kapatılıyor.` : `Closing ${label}.`,
        requiresBridge: true,
      };
    }
  }

  // 5. Window controls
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

  // 6. System controls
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

  // 7. Media playback controls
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

  // 8. Known apps & dynamically discovered installed apps
  const appShortcuts: Array<{ regex: RegExp; appName: string; url: string; labelTr: string; labelEn: string; bridgePreferred?: boolean }> = [
    { regex: /\bspotify(?:'a|'ı|yı|a)?\s*(gir|aç|başlat|çal)?\b/i, appName: "spotify", url: "https://open.spotify.com", labelTr: "Spotify", labelEn: "Spotify", bridgePreferred: true },
    { regex: /\bwhatsapp(?:'a|'ı|a)?\s*(gir|aç|başlat)?\b/i, appName: "whatsapp", url: "https://web.whatsapp.com", labelTr: "WhatsApp", labelEn: "WhatsApp" },
    { regex: /\binstagram(?:'a|'ı|a)?\s*(gir|aç)?\b/i, appName: "instagram", url: "https://www.instagram.com", labelTr: "Instagram", labelEn: "Instagram" },
    { regex: /\bgmail(?:'e|'i|e)?\s*(gir|aç)?\b/i, appName: "gmail", url: "https://mail.google.com", labelTr: "Gmail", labelEn: "Gmail" },
    { regex: /\bgithub(?:'a|'ı|a)?\s*(gir|aç)?\b/i, appName: "github", url: "https://github.com", labelTr: "GitHub", labelEn: "GitHub" },
    { regex: /\bnetflix(?:'e|'i|e)?\s*(gir|aç)?\b/i, appName: "netflix", url: "https://www.netflix.com", labelTr: "Netflix", labelEn: "Netflix" },
    { regex: /\btwitch(?:'e|'i|e)?\s*(gir|aç)?\b/i, appName: "twitch", url: "https://www.twitch.tv", labelTr: "Twitch", labelEn: "Twitch" },
    { regex: /\b(?:hesap makinesi|calculator)(?:ni|nı)?\s*(?:aç|başlat)?\b/i, appName: "calculator", url: "", labelTr: "Hesap Makinesi", labelEn: "Calculator", bridgePreferred: true },
    { regex: /\b(?:not defteri|notepad|notlar)(?:ni|nı)?\s*(?:aç|başlat)?\b/i, appName: "notepad", url: "", labelTr: "Not Defteri", labelEn: "Notepad", bridgePreferred: true },
    { regex: /\b(?:terminal|komut satırı|cmd)(?:i|ı)?\s*(?:aç|başlat)?\b/i, appName: "terminal", url: "", labelTr: "Terminal", labelEn: "Terminal", bridgePreferred: true },
    { regex: /\b(?:ayarlar|sistem ayarları)(?:ı|i)?\s*(?:aç|başlat)?\b/i, appName: "settings", url: "", labelTr: "Ayarlar", labelEn: "Settings", bridgePreferred: true },
    { regex: /\b(?:dosya gezgini|dosyalar)(?:ni|nı)?\s*(?:aç|başlat)?\b/i, appName: "files", url: "", labelTr: "Dosya Gezgini", labelEn: "Files", bridgePreferred: true },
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

  // Dynamic match against installed desktop apps discovered by local bridge
  const openAppVerbMatch = cmd.match(/^(.+?)\s+(?:aç|başlat|çalıştır|gir|open|launch)$/i);
  if (openAppVerbMatch && openAppVerbMatch[1] && discoveredApps.length > 0) {
    const candidate = normalizeAppToken(openAppVerbMatch[1]);
    const matched = discoveredApps.find(
      (a) =>
        a.id === candidate ||
        normalizeAppToken(a.name) === candidate ||
        normalizeAppToken(a.name).includes(candidate) ||
        (candidate.length >= 3 && a.id.includes(candidate))
    );
    if (matched) {
      return {
        action: "open_app",
        appId: matched.id,
        appName: matched.name,
        spokenReply: language === "tr" ? `${matched.name} açılıyor.` : `Opening ${matched.name}.`,
        requiresBridge: true,
      };
    }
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

  // 10. OS Volume via local bridge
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

export function getPermissionMetadataForIntent(intent: DeviceIntentResult, language = "tr"): {
  requiresPermission: boolean;
  key: string;
  appLabel: string;
  actionLabel: string;
} {
  if (
    intent.action === "chat_fallback" ||
    intent.action === "set_timer" ||
    intent.action === "workspace_action"
  ) {
    return { requiresPermission: false, key: "", appLabel: "", actionLabel: "" };
  }

  if (intent.action === "volume_control") {
    return {
      requiresPermission: true,
      key: "system:audio",
      appLabel: language === "tr" ? "Sistem Sesi" : "System Audio",
      actionLabel: language === "tr" ? "Cihaz sesini yönetme" : "Control system volume",
    };
  }

  if (intent.action === "media_control") {
    return {
      requiresPermission: true,
      key: "system:media",
      appLabel: language === "tr" ? "Medya Oynatma" : "Media Controls",
      actionLabel: language === "tr" ? "Medya oynatmayı kontrol etme" : "Control media playback",
    };
  }

  if (intent.action === "window_control") {
    if (intent.windowCommand === "focus_cnr") {
      return { requiresPermission: false, key: "", appLabel: "", actionLabel: "" };
    }
    return {
      requiresPermission: true,
      key: "system:window",
      appLabel: language === "tr" ? "Pencere Yönetimi" : "Window Control",
      actionLabel: language === "tr" ? "Aktif pencereleri yönetme" : "Manage OS windows",
    };
  }

  if (intent.action === "system_action") {
    return {
      requiresPermission: true,
      key: `system:${intent.systemCommand || "system"}`,
      appLabel: intent.systemCommand === "lock_screen" ? (language === "tr" ? "Ekran Kilidi" : "Screen Lock") : (language === "tr" ? "Ekran Görüntüsü" : "Screenshot"),
      actionLabel: language === "tr" ? "Sistem eylemini çalıştırma" : "Run system action",
    };
  }

  const rawApp = (intent.appId || intent.appName || "web").toLowerCase().trim();
  const cleanId = rawApp.replace(/[^a-z0-9_-]+/g, "-");
  const friendlyLabel = intent.appName
    ? intent.appName.charAt(0).toUpperCase() + intent.appName.slice(1)
    : "Uygulama";

  const verb =
    intent.action === "close_app"
      ? (language === "tr" ? "uygulamasını kapatma" : "close app")
      : (language === "tr" ? "uygulamasını açma / kontrol etme" : "open & control app");

  return {
    requiresPermission: true,
    key: `app:${cleanId}`,
    appLabel: friendlyLabel,
    actionLabel: `${friendlyLabel} ${verb}`,
  };
}

export async function executeDeviceIntent(
  intent: DeviceIntentResult,
  rawCommand: string,
  options: {
    bridgeConnected: boolean;
    language: string;
    bypassPermissionOnce?: boolean;
  }
): Promise<DeviceExecutionOutcome> {
  const { bridgeConnected, language, bypassPermissionOnce = false } = options;

  // Check First-Run App / System Permission Gate
  const permMeta = getPermissionMetadataForIntent(intent, language);
  if (permMeta.requiresPermission && !bypassPermissionOnce) {
    const registry = loadAppPermissions();
    const rule = registry[permMeta.key];
    if (!rule || rule.status !== "always_allow") {
      if (rule?.status === "denied") {
        return {
          executed: false,
          usedBridge: false,
          message:
            language === "tr"
              ? `${permMeta.appLabel} için izin kapalı. Cihaz Kontrolü > Uygulamalar sekmesinden açabilirsiniz.`
              : `Permission for ${permMeta.appLabel} is denied.`,
        };
      }
      const askText =
        language === "tr"
          ? `${permMeta.appLabel} için sistem izni gerekiyor. İzin veriyor musunuz?`
          : `Permission needed for ${permMeta.appLabel}. Allow access?`;
      void speakImmediate(askText, language);
      return {
        executed: false,
        usedBridge: false,
        needsPermission: true,
        permissionPrompt: {
          key: permMeta.key,
          appLabel: permMeta.appLabel,
          actionLabel: permMeta.actionLabel,
          intent,
          rawCommand,
        },
        message: askText,
      };
    }
  }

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
    if (intent.url && isSafeHttpsUrl(intent.url)) {
      const target = buildAndroidIntentUrl(intent.url, intent.appName);
      const win = window.open(target, "_blank", "noopener,noreferrer");
      return {
        executed: !!win,
        usedBridge: false,
        popupBlocked: !win,
        pendingUrl: !win ? target : undefined,
        message: !win
          ? (language === "tr" ? "Tarayıcı açılır pencere izni bekliyor." : "Waiting for browser popup approval.")
          : intent.spokenReply,
      };
    }
    return {
      executed: false,
      usedBridge: false,
      message:
        language === "tr"
          ? "Bu sistem işlemi için Yerel Masaüstü / Android Köprüsü çalıştırılmalıdır."
          : "Local Desktop / Android Bridge is required for this system action.",
    };
  }

  // URL / Search / Maps actions
  const rawUrl = intent.url && isSafeHttpsUrl(intent.url) ? intent.url : undefined;
  if (rawUrl) {
    if (bridgeConnected) {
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

    const targetUrl = buildAndroidIntentUrl(rawUrl, intent.appName);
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
