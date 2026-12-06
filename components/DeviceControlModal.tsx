import React, { useState, useEffect } from "react";
import {
  X,
  Mic,
  MicOff,
  Laptop,
  Smartphone,
  Download,
  RefreshCw,
  CheckCircle2,
  AlertCircle,
  Copy,
  Check,
  Terminal,
  Play,
  Volume2,
  ShieldCheck,
  Layers,
  Cpu,
  Search,
  Trash2,
  Lock,
  Unlock,
} from "lucide-react";
import {
  AppPermissionRule,
  BRIDGE_URL,
  DiscoveredAppEntry,
  getOrCreateBridgeToken,
  pingLocalBridge,
  regenerateBridgeToken,
  removeAppPermissionRule,
  saveAppPermissionRule,
} from "../services/deviceControlService";
import {
  BackgroundTaskRecord,
  backgroundEngine,
} from "../services/backgroundEngineService";
import { PWAInstallButton } from "./PWAStatusControls";
import { notificationService } from "../services/notificationService";

interface DeviceControlModalProps {
  isOpen: boolean;
  onClose: () => void;
  theme: "light" | "dark";
  language?: string;
  wakeEnabled: boolean;
  onToggleWake: (next: boolean) => void;
  alwaysOnBoot: boolean;
  onToggleAlwaysOnBoot: (next: boolean) => void;
  keepAliveEnabled: boolean;
  wakeLockActive: boolean;
  onToggleKeepAlive: (next: boolean) => void;
  bridgeConnected: boolean;
  bridgePlatform?: string;
  discoveredApps: DiscoveredAppEntry[];
  onRefreshBridge: () => Promise<void>;
  appPermissions: Record<string, AppPermissionRule>;
  onUpdatePermissions: (next: Record<string, AppPermissionRule>) => void;
  backgroundTasks: BackgroundTaskRecord[];
  onEnqueueBackgroundTask: (prompt: string) => Promise<void>;
  onClearBackgroundTasks: () => void;
  onRunCommand: (command: string) => void;
  onShowInstallGuide?: () => void;
}

type ModalTab = "voice" | "apps" | "background" | "bridge";

const BUILTIN_APP_ENTRIES: Array<{ key: string; label: string; command: string; typeLabel: string }> = [
  { key: "app:youtube", label: "YouTube", command: "YouTube'a gir", typeLabel: "Web / Android" },
  { key: "app:spotify", label: "Spotify", command: "Spotify aç", typeLabel: "Uygulama / Web" },
  { key: "app:whatsapp", label: "WhatsApp", command: "WhatsApp aç", typeLabel: "Uygulama / Web" },
  { key: "app:maps", label: "Google Haritalar", command: "Haritalarda İstanbul aç", typeLabel: "Web / Android" },
  { key: "app:instagram", label: "Instagram", command: "Instagram aç", typeLabel: "Web / Android" },
  { key: "app:calculator", label: "Hesap Makinesi", command: "Hesap makinesini aç", typeLabel: "Masaüstü" },
  { key: "app:notepad", label: "Not Defteri", command: "Not defterini aç", typeLabel: "Masaüstü" },
  { key: "app:terminal", label: "Terminal", command: "Terminali aç", typeLabel: "Masaüstü" },
  { key: "system:audio", label: "Sistem Sesi", command: "Sesi aç", typeLabel: "Sistem Kontrolü" },
  { key: "system:media", label: "Medya Oynatma", command: "Müziği durdur", typeLabel: "Sistem Kontrolü" },
  { key: "system:window", label: "Pencere Yönetimi", command: "Pencereyi küçült", typeLabel: "Sistem Kontrolü" },
];

export const DeviceControlModal: React.FC<DeviceControlModalProps> = ({
  isOpen,
  onClose,
  theme,
  language = "tr",
  wakeEnabled,
  onToggleWake,
  alwaysOnBoot,
  onToggleAlwaysOnBoot,
  keepAliveEnabled,
  wakeLockActive,
  onToggleKeepAlive,
  bridgeConnected,
  bridgePlatform,
  discoveredApps,
  onRefreshBridge,
  appPermissions,
  onUpdatePermissions,
  backgroundTasks,
  onEnqueueBackgroundTask,
  onClearBackgroundTasks,
  onRunCommand,
  onShowInstallGuide,
}) => {
  const isDark = theme === "dark";
  const [activeTab, setActiveTab] = useState<ModalTab>("voice");
  const [bridgeToken, setBridgeToken] = useState<string>(() => getOrCreateBridgeToken());
  const [isTestingBridge, setIsTestingBridge] = useState(false);
  const [micPermission, setMicPermission] = useState<string>("unknown");
  const [notifPermission, setNotifPermission] = useState<string>("default");
  const [copiedCmd, setCopiedCmd] = useState(false);
  const [appSearch, setAppSearch] = useState("");
  const [newBgPrompt, setNewBgPrompt] = useState("");
  const [isQueueingTask, setIsQueueingTask] = useState(false);

  const checkPermissions = async () => {
    try {
      if (navigator.permissions && navigator.permissions.query) {
        const mic = await navigator.permissions.query({ name: "microphone" as PermissionName });
        setMicPermission(mic.state);
      }
    } catch {}
    if ("Notification" in window) {
      setNotifPermission(Notification.permission);
    }
  };

  const handleRequestMic = async () => {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      stream.getTracks().forEach((t) => t.stop());
      setMicPermission("granted");
    } catch {
      setMicPermission("denied");
    }
  };

  const handleRequestNotifications = async () => {
    const granted = await notificationService.requestPermission();
    setNotifPermission(granted ? "granted" : "denied");
  };

  const handleTestBridge = async () => {
    setIsTestingBridge(true);
    await pingLocalBridge(bridgeToken);
    await onRefreshBridge();
    setIsTestingBridge(false);
  };

  useEffect(() => {
    if (!isOpen) return;
    checkPermissions();
    handleTestBridge();
  }, [isOpen]);

  if (!isOpen) return null;

  const originParam = typeof window !== "undefined" ? window.location.origin : "";
  const scriptDownloadUrl = `/api/device-bridge/script?token=${encodeURIComponent(bridgeToken)}&origin=${encodeURIComponent(originParam)}`;
  const winAutostartUrl = `/api/device-bridge/autostart?os=windows`;
  const unixAutostartUrl = `/api/device-bridge/autostart?os=unix`;
  const androidBridgeUrl = `/api/device-bridge/android-companion?token=${encodeURIComponent(bridgeToken)}&origin=${encodeURIComponent(originParam)}`;
  const startCmd = `node cnr-device-bridge.mjs`;

  const handleCopyCmd = async () => {
    try {
      await navigator.clipboard.writeText(startCmd);
      setCopiedCmd(true);
      setTimeout(() => setCopiedCmd(false), 1800);
    } catch {}
  };

  const quickExamples = [
    "YouTube'a gir",
    "YouTube'da Lo-Fi müzik aç",
    "Haritalarda İstanbul aç",
    "1 dakikalık zamanlayıcı kur",
    "Hesap makinesini aç",
    "Sesi kapat",
  ];

  // Merge discovered apps from bridge + built-in controls cleanly
  const mergedAppRows = (() => {
    const rows = [...BUILTIN_APP_ENTRIES];
    const existingKeys = new Set(rows.map((r) => r.key));
    for (const d of discoveredApps) {
      const k = `app:${d.id}`;
      if (!existingKeys.has(k)) {
        existingKeys.add(k);
        rows.push({
          key: k,
          label: d.name,
          command: `${d.name} aç`,
          typeLabel: d.launchType === "android" ? "Android" : "Yüklü Uygulama",
        });
      }
    }
    const q = appSearch.trim().toLowerCase();
    return q ? rows.filter((r) => r.label.toLowerCase().includes(q) || r.typeLabel.toLowerCase().includes(q)) : rows;
  })();

  const tabs: Array<{ id: ModalTab; label: string; icon: React.ReactNode }> = [
    { id: "voice", label: "Ses & Hey CNR", icon: <Mic size={14} /> },
    { id: "apps", label: "Uygulamalar", icon: <Layers size={14} /> },
    { id: "background", label: "Arka Plan", icon: <Cpu size={14} /> },
    { id: "bridge", label: "Köprü", icon: <Laptop size={14} /> },
  ];

  return (
    <div className="fixed inset-0 z-[130] flex items-center justify-center p-2.5 sm:p-5 bg-black/65 backdrop-blur-md">
      <div
        className={`w-full max-w-2xl max-h-[92dvh] flex flex-col rounded-3xl border shadow-2xl backdrop-blur-2xl overflow-hidden ${
          isDark
            ? "bg-[#10141f]/95 border-white/[0.1] text-zinc-100"
            : "bg-white/95 border-slate-200/90 text-slate-900"
        }`}
      >
        {/* Header */}
        <div className={`px-4 sm:px-5 py-3.5 border-b flex items-center justify-between gap-3 shrink-0 ${isDark ? "border-white/[0.08]" : "border-slate-200/80"}`}>
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-9 h-9 rounded-xl bg-blue-500/12 border border-blue-500/25 text-blue-500 flex items-center justify-center shrink-0">
              <Mic size={18} />
            </div>
            <div className="min-w-0">
              <h2 className="text-base font-bold tracking-tight truncate">
                Hey CNR · Cihaz ve Arka Plan Kontrolü
              </h2>
              <p className={`text-xs truncate tabular-nums ${isDark ? "text-zinc-400" : "text-slate-500"}`}>
                {wakeEnabled ? "Sesli tetikleme aktif" : "Sesli tetikleme beklemede"}
                {" · "}
                {bridgeConnected ? `Köprü bağlı (${bridgePlatform || "Yerel"})` : "Tarayıcı modu"}
                {discoveredApps.length > 0 ? ` · ${discoveredApps.length} uygulama` : ""}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Kapat"
            className={`min-w-[44px] min-h-[44px] flex items-center justify-center rounded-xl transition-colors ${isDark ? "hover:bg-white/[0.06] text-zinc-400 hover:text-white" : "hover:bg-slate-100 text-slate-500 hover:text-slate-900"}`}
          >
            <X size={18} />
          </button>
        </div>

        {/* Navigation Tabs */}
        <div className={`px-4 sm:px-5 py-2 border-b flex items-center gap-1.5 overflow-x-auto shrink-0 ${isDark ? "border-white/[0.08] bg-black/20" : "border-slate-200/75 bg-slate-50/70"}`}>
          {tabs.map((tab) => {
            const active = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveTab(tab.id)}
                className={`min-h-[40px] px-3 py-1.5 rounded-xl text-xs font-semibold flex items-center gap-1.5 whitespace-nowrap transition-colors ${
                  active
                    ? "bg-blue-600 text-white"
                    : isDark
                      ? "text-zinc-400 hover:text-zinc-100 hover:bg-white/[0.06]"
                      : "text-slate-600 hover:text-slate-900 hover:bg-slate-200/70"
                }`}
              >
                {tab.icon}
                <span>{tab.label}</span>
              </button>
            );
          })}
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto custom-scrollbar p-4 sm:p-5 space-y-4">
          {activeTab === "voice" && (
            <>
              {/* Wake Word Master Switch */}
              <div className={`p-4 rounded-2xl border flex flex-col sm:flex-row sm:items-center justify-between gap-3.5 ${isDark ? "bg-white/[0.03] border-white/[0.08]" : "bg-slate-50/80 border-slate-200"}`}>
                <div className="flex items-start gap-3">
                  <div className={`p-2 rounded-xl mt-0.5 shrink-0 ${wakeEnabled ? "bg-emerald-500/15 text-emerald-500" : isDark ? "bg-white/[0.05] text-zinc-400" : "bg-slate-200 text-slate-500"}`}>
                    {wakeEnabled ? <Mic size={18} /> : <MicOff size={18} />}
                  </div>
                  <div>
                    <p className="text-sm font-semibold">
                      &quot;Hey CNR&quot; Sürekli Sesli Erişim
                    </p>
                    <p className={`text-xs mt-0.5 leading-relaxed ${isDark ? "text-zinc-400" : "text-slate-600"}`}>
                      Mikrofon her zaman hazır bekler. &quot;Hey CNR&quot; dediğinizde pencere öne getirilir ve komutunuz anında uygulanır.
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => onToggleWake(!wakeEnabled)}
                  className={`min-h-[44px] px-4 py-2 rounded-xl text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
                    wakeEnabled
                      ? "bg-emerald-500 hover:bg-emerald-400 text-zinc-950"
                      : "bg-blue-600 hover:bg-blue-500 text-white"
                  }`}
                >
                  {wakeEnabled ? "Dinlemeyi Durdur" : "Dinlemeyi Başlat"}
                </button>
              </div>

              {/* Auto-arm on launch */}
              <div className={`p-4 rounded-2xl border flex items-center justify-between gap-3 ${isDark ? "bg-white/[0.03] border-white/[0.08]" : "bg-slate-50/80 border-slate-200"}`}>
                <div>
                  <p className="text-sm font-semibold">Açılışta Mikrofonu Otomatik Başlat</p>
                  <p className={`text-xs mt-0.5 ${isDark ? "text-zinc-400" : "text-slate-600"}`}>
                    CNR açıldığında tekrar dokunmanıza gerek kalmadan &quot;Hey CNR&quot; dinlemesi otomatik başlar.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => onToggleAlwaysOnBoot(!alwaysOnBoot)}
                  className={`min-h-[44px] px-3.5 rounded-xl text-xs font-semibold border transition-colors whitespace-nowrap shrink-0 ${
                    alwaysOnBoot
                      ? "bg-blue-600/20 border-blue-500/40 text-blue-400"
                      : isDark
                        ? "bg-white/[0.04] border-white/[0.09] text-zinc-300"
                        : "bg-white border-slate-300 text-slate-700"
                  }`}
                >
                  {alwaysOnBoot ? "Otomatik Açık" : "Elle Başlat"}
                </button>
              </div>

              {/* Permissions + Quick Test */}
              <div className="grid sm:grid-cols-2 gap-3">
                <div className={`p-4 rounded-2xl border space-y-3 ${isDark ? "bg-white/[0.03] border-white/[0.08]" : "bg-slate-50/80 border-slate-200"}`}>
                  <div className="flex items-center gap-2 text-xs font-semibold">
                    <ShieldCheck size={15} className="text-blue-500" />
                    <span>Donanım ve Tarayıcı İzinleri</span>
                  </div>
                  <div className="space-y-2.5 text-xs">
                    <div className="flex items-center justify-between gap-2">
                      <span className={isDark ? "text-zinc-400" : "text-slate-600"}>Mikrofon Erişimi</span>
                      {micPermission === "granted" ? (
                        <span className="text-emerald-500 font-semibold">İzin Verildi</span>
                      ) : (
                        <button
                          type="button"
                          onClick={handleRequestMic}
                          className="px-2.5 py-1 rounded-lg bg-blue-600 text-white text-[11px] font-semibold"
                        >
                          İzin Ver
                        </button>
                      )}
                    </div>
                    <div className="flex items-center justify-between gap-2">
                      <span className={isDark ? "text-zinc-400" : "text-slate-600"}>Arka Plan Bildirimi</span>
                      {notifPermission === "granted" ? (
                        <span className="text-emerald-500 font-semibold">Aktif</span>
                      ) : (
                        <button
                          type="button"
                          onClick={handleRequestNotifications}
                          className="px-2.5 py-1 rounded-lg bg-blue-600 text-white text-[11px] font-semibold"
                        >
                          Bildirimi Aç
                        </button>
                      )}
                    </div>
                    <div className="flex items-center justify-between gap-2">
                      <span className={isDark ? "text-zinc-400" : "text-slate-600"}>Sesli Geri Bildirim</span>
                      <span className="text-emerald-500 font-semibold flex items-center gap-1">
                        <Volume2 size={12} /> Hazır
                      </span>
                    </div>
                  </div>
                </div>

                <div className={`p-4 rounded-2xl border space-y-2.5 ${isDark ? "bg-white/[0.03] border-white/[0.08]" : "bg-slate-50/80 border-slate-200"}`}>
                  <div className="flex items-center gap-2 text-xs font-semibold">
                    <Play size={15} className="text-blue-500" />
                    <span>Hızlı Komut Çalıştır</span>
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {quickExamples.map((example) => (
                      <button
                        key={example}
                        type="button"
                        onClick={() => {
                          onRunCommand(example);
                          onClose();
                        }}
                        className={`min-h-[36px] px-2.5 py-1.5 rounded-lg border text-[11px] font-medium transition-colors whitespace-nowrap ${
                          isDark
                            ? "bg-white/[0.04] border-white/[0.08] hover:border-blue-500/40 text-zinc-200"
                            : "bg-white border-slate-200 hover:border-blue-400 text-slate-700"
                        }`}
                      >
                        {example}
                      </button>
                    ))}
                  </div>
                </div>
              </div>
            </>
          )}

          {activeTab === "apps" && (
            <div className="space-y-3">
              <div className={`p-3 rounded-xl border text-xs leading-relaxed ${isDark ? "bg-blue-500/8 border-blue-500/20 text-zinc-300" : "bg-blue-50/80 border-blue-200 text-slate-700"}`}>
                Bir uygulama ilk kez çalıştırıldığında sizden sistem izni istenir. &quot;Her Zaman İzinli&quot; olarak işaretlediğiniz uygulamalar sonraki komutlarda onay sormadan doğrudan açılır.
              </div>

              <div className={`flex items-center gap-2 px-3 min-h-[44px] rounded-xl border ${isDark ? "bg-white/[0.04] border-white/[0.09]" : "bg-white border-slate-200"}`}>
                <Search size={15} className="opacity-55 shrink-0" />
                <input
                  type="text"
                  value={appSearch}
                  onChange={(e) => setAppSearch(e.target.value)}
                  placeholder="Yüklü uygulama veya kontrol ara (örn. YouTube, Discord, Spotify)..."
                  className="w-full bg-transparent text-xs outline-none"
                />
              </div>

              <div className={`divide-y rounded-2xl border overflow-hidden ${isDark ? "divide-white/[0.07] border-white/[0.08] bg-white/[0.02]" : "divide-slate-200 border-slate-200 bg-white"}`}>
                {mergedAppRows.length === 0 ? (
                  <div className="p-6 text-center text-xs opacity-65">Eşleşen uygulama bulunamadı.</div>
                ) : (
                  mergedAppRows.map((item) => {
                    const rule = appPermissions[item.key];
                    const alwaysAllowed = rule?.status === "always_allow";
                    return (
                      <div key={item.key} className="px-3.5 py-2.5 flex items-center justify-between gap-2.5">
                        <div className="min-w-0">
                          <div className="text-xs font-semibold truncate">{item.label}</div>
                          <div className={`text-[11px] truncate ${isDark ? "text-zinc-400" : "text-slate-500"}`}>
                            {item.typeLabel} · {alwaysAllowed ? "Her zaman izinli" : rule?.status === "denied" ? "Engelli" : "İlk açılışta sor"}
                          </div>
                        </div>
                        <div className="flex items-center gap-1.5 shrink-0">
                          <button
                            type="button"
                            onClick={() => {
                              const next = alwaysAllowed
                                ? removeAppPermissionRule(item.key)
                                : saveAppPermissionRule(item.key, item.label, "always_allow");
                              onUpdatePermissions(next);
                            }}
                            className={`min-h-[36px] px-2.5 rounded-lg border text-[11px] font-semibold flex items-center gap-1 transition-colors ${
                              alwaysAllowed
                                ? "bg-emerald-500/15 border-emerald-500/35 text-emerald-400"
                                : isDark
                                  ? "bg-white/[0.04] border-white/[0.09] text-zinc-300 hover:bg-white/[0.08]"
                                  : "bg-slate-50 border-slate-200 text-slate-700 hover:bg-slate-100"
                            }`}
                          >
                            {alwaysAllowed ? <Unlock size={12} /> : <Lock size={12} />}
                            <span>{alwaysAllowed ? "İzinli" : "İzin Ver"}</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              onRunCommand(item.command);
                              onClose();
                            }}
                            className="min-h-[36px] px-3 rounded-lg bg-blue-600 hover:bg-blue-500 text-white text-[11px] font-semibold"
                          >
                            Çalıştır
                          </button>
                        </div>
                      </div>
                    );
                  })
                )}
              </div>
            </div>
          )}

          {activeTab === "background" && (
            <div className="space-y-4">
              {/* Keep-Alive & Wake Lock */}
              <div className={`p-4 rounded-2xl border flex flex-col sm:flex-row sm:items-center justify-between gap-3 ${isDark ? "bg-white/[0.03] border-white/[0.08]" : "bg-slate-50/80 border-slate-200"}`}>
                <div>
                  <p className="text-sm font-semibold">Ekran Kilit &amp; Arka Plan Canlı Tutma (Wake Lock)</p>
                  <p className={`text-xs mt-0.5 leading-relaxed ${isDark ? "text-zinc-400" : "text-slate-600"}`}>
                    Aktifken cihaz uyku moduna geçse bile CNR arka planda aktif kalır, kilit ekranı medya kontrolü ekler ve biten işleri bildirir.
                    {" · "}
                    <span className="font-semibold text-blue-400 tabular-nums">
                      {wakeLockActive ? "Wake Lock Aktif" : keepAliveEnabled ? "Arka Plan Modu Açık" : "Standart"}
                    </span>
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => onToggleKeepAlive(!keepAliveEnabled)}
                  className={`min-h-[44px] px-4 rounded-xl text-xs font-semibold whitespace-nowrap shrink-0 transition-colors ${
                    keepAliveEnabled
                      ? "bg-emerald-500 hover:bg-emerald-400 text-zinc-950"
                      : "bg-blue-600 hover:bg-blue-500 text-white"
                  }`}
                >
                  {keepAliveEnabled ? "Canlı Modu Kapat" : "Arka Plan Modunu Aç"}
                </button>
              </div>

              {/* PWA Install Widget */}
              <div className={`p-4 rounded-2xl border space-y-2.5 ${isDark ? "bg-white/[0.03] border-white/[0.08]" : "bg-slate-50/80 border-slate-200"}`}>
                <p className="text-sm font-semibold">Cihaza Bağımsız Uygulama (PWA) Kurulumu</p>
                <p className={`text-xs leading-relaxed ${isDark ? "text-zinc-400" : "text-slate-600"}`}>
                  CNR&apos;ı tarayıcıdan ayırıp doğrudan uygulama olarak kurduğunuzda bildirimler, çevrimdışı önbellek ve arka plan servisi çok daha güvenilir çalışır.
                </p>
                <PWAInstallButton
                  theme={theme}
                  language={language}
                  onFallbackGuide={onShowInstallGuide}
                />
              </div>

              {/* Enqueue New Background Job */}
              <div className={`p-4 rounded-2xl border space-y-2.5 ${isDark ? "bg-white/[0.03] border-white/[0.08]" : "bg-slate-50/80 border-slate-200"}`}>
                <div className="flex items-center justify-between">
                  <p className="text-sm font-semibold">Sunucu Destekli Arka Plan Görev Kuyruğu</p>
                  {backgroundTasks.length > 0 && (
                    <button
                      type="button"
                      onClick={onClearBackgroundTasks}
                      className="text-[11px] text-red-400 hover:underline flex items-center gap-1"
                    >
                      <Trash2 size={12} /> Temizle
                    </button>
                  )}
                </div>
                <p className={`text-xs ${isDark ? "text-zinc-400" : "text-slate-600"}`}>
                  Buradan başlattığınız görevler tarayıcıyı küçültseniz bile sunucuda tamamlanır ve size bildirim gönderir.
                </p>
                <div className="flex gap-2">
                  <input
                    type="text"
                    value={newBgPrompt}
                    onChange={(e) => setNewBgPrompt(e.target.value)}
                    placeholder="Arka planda araştırılacak veya hazırlanacak görevi yazın..."
                    className={`flex-1 min-h-[44px] px-3 rounded-xl border text-xs outline-none ${isDark ? "bg-black/25 border-white/[0.09] text-white" : "bg-white border-slate-200 text-slate-900"}`}
                  />
                  <button
                    type="button"
                    disabled={isQueueingTask || !newBgPrompt.trim()}
                    onClick={async () => {
                      if (!newBgPrompt.trim()) return;
                      setIsQueueingTask(true);
                      await onEnqueueBackgroundTask(newBgPrompt.trim());
                      setNewBgPrompt("");
                      setIsQueueingTask(false);
                    }}
                    className="min-h-[44px] px-4 rounded-xl bg-blue-600 hover:bg-blue-500 disabled:opacity-45 text-white text-xs font-semibold whitespace-nowrap"
                  >
                    {isQueueingTask ? "Başlatılıyor..." : "Kuyruğa Ekle"}
                  </button>
                </div>

                {backgroundTasks.length > 0 ? (
                  <div className={`divide-y rounded-xl border overflow-hidden mt-2 ${isDark ? "divide-white/[0.07] border-white/[0.08]" : "divide-slate-200 border-slate-200"}`}>
                    {backgroundTasks.slice(0, 6).map((task) => (
                      <div key={task.id} className="p-3 space-y-1">
                        <div className="flex items-center justify-between gap-2 text-xs">
                          <span className="font-semibold truncate">{task.title}</span>
                          <span className={`text-[11px] font-semibold tabular-nums shrink-0 ${
                            task.status === "completed"
                              ? "text-emerald-400"
                              : task.status === "failed"
                                ? "text-red-400"
                                : "text-amber-400"
                          }`}>
                            {task.status === "completed" ? "Tamamlandı" : task.status === "failed" ? "Hata" : "Çalışıyor"}
                          </span>
                        </div>
                        {task.resultText && (
                          <p className={`text-[11px] line-clamp-3 leading-relaxed ${isDark ? "text-zinc-300" : "text-slate-600"}`}>
                            {task.resultText}
                          </p>
                        )}
                        {task.error && (
                          <p className="text-[11px] text-red-400">{task.error}</p>
                        )}
                      </div>
                    ))}
                  </div>
                ) : (
                  <div className="py-3 text-center text-xs opacity-60">Henüz arka plan görevi yok.</div>
                )}
              </div>

              <button
                type="button"
                onClick={() => void backgroundEngine.syncPendingTasks(language)}
                className={`w-full min-h-[40px] rounded-xl border text-xs font-semibold flex items-center justify-center gap-1.5 ${isDark ? "border-white/[0.08] bg-white/[0.03] hover:bg-white/[0.07]" : "border-slate-200 bg-white hover:bg-slate-50"}`}
              >
                <RefreshCw size={13} /> Görev Durumlarını Yenile
              </button>
            </div>
          )}

          {activeTab === "bridge" && (
            <div className="space-y-4">
              <div className={`p-4 rounded-2xl border space-y-3 ${isDark ? "bg-white/[0.03] border-white/[0.08]" : "bg-slate-50/80 border-slate-200"}`}>
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <Laptop size={16} className="text-amber-500" />
                    <span className="text-sm font-semibold">Masaüstü Arka Plan Köprüsü (v2)</span>
                  </div>
                  <div className="flex items-center gap-2">
                    <span className={`text-xs font-semibold flex items-center gap-1.5 ${bridgeConnected ? "text-emerald-500" : isDark ? "text-zinc-400" : "text-slate-500"}`}>
                      {bridgeConnected ? <CheckCircle2 size={14} /> : <AlertCircle size={14} />}
                      {bridgeConnected ? `Bağlı · ${bridgePlatform || "Yerel"}` : "Bağlı Değil"}
                    </span>
                    <button
                      type="button"
                      onClick={handleTestBridge}
                      disabled={isTestingBridge}
                      className={`min-h-[36px] px-3 rounded-lg border text-[11px] font-semibold flex items-center gap-1 whitespace-nowrap ${
                        isDark ? "bg-white/[0.05] border-white/[0.09] hover:bg-white/[0.09]" : "bg-white border-slate-200 hover:bg-slate-100"
                      }`}
                    >
                      <RefreshCw size={12} className={isTestingBridge ? "animate-spin" : ""} />
                      <span>Test Et</span>
                    </button>
                  </div>
                </div>

                <p className={`text-xs leading-relaxed ${isDark ? "text-zinc-400" : "text-slate-600"}`}>
                  Bilgisayarınızdaki tüm yüklü uygulamaları otomatik tarar; tarayıcı kapalıyken veya küçültülmüşken bile uygulama açma/kapatma, ses, medya ve pencere yönetimini gerçekleştirir.
                </p>

                <div className={`p-3 rounded-xl border space-y-2.5 ${isDark ? "bg-[#090c14]/80 border-white/[0.07]" : "bg-white border-slate-200"}`}>
                  <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                    <span className={isDark ? "text-zinc-400" : "text-slate-600"}>
                      Adres: <span className="font-mono text-blue-400">{BRIDGE_URL}</span>
                    </span>
                    <div className="flex items-center gap-2">
                      <span className={`font-mono text-[11px] ${isDark ? "text-zinc-400" : "text-slate-500"}`}>
                        Token: {bridgeToken.slice(0, 6)}...{bridgeToken.slice(-4)}
                      </span>
                      <button
                        type="button"
                        onClick={() => setBridgeToken(regenerateBridgeToken())}
                        className="text-[11px] text-blue-400 hover:underline"
                      >
                        Yenile
                      </button>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <a
                      href={scriptDownloadUrl}
                      download="cnr-device-bridge.mjs"
                      className="min-h-[44px] px-3.5 rounded-xl bg-blue-600 hover:bg-blue-500 text-white text-xs font-semibold flex items-center gap-1.5 transition-colors whitespace-nowrap"
                    >
                      <Download size={13} />
                      <span>Köprü Betiğini İndir (.mjs)</span>
                    </a>

                    <button
                      type="button"
                      onClick={handleCopyCmd}
                      className={`min-h-[44px] px-3 rounded-xl border text-xs font-mono flex items-center gap-1.5 transition-colors whitespace-nowrap ${
                        isDark ? "bg-white/[0.04] border-white/[0.08] hover:bg-white/[0.08]" : "bg-slate-50 border-slate-200 hover:bg-slate-100"
                      }`}
                    >
                      <Terminal size={12} className="text-amber-500" />
                      <span>{startCmd}</span>
                      {copiedCmd ? <Check size={12} className="text-emerald-500" /> : <Copy size={12} className="opacity-60" />}
                    </button>
                  </div>

                  <div className="pt-2 border-t border-white/[0.07] space-y-1.5">
                    <p className="text-[11px] font-semibold">Otomatik Arka Plan Başlangıcı (Bilgisayar Açılışında)</p>
                    <div className="flex flex-wrap gap-2">
                      <a
                        href={winAutostartUrl}
                        download="cnr-autostart-windows.bat"
                        className={`min-h-[38px] px-3 rounded-lg border text-[11px] font-semibold flex items-center gap-1.5 ${isDark ? "border-white/[0.09] bg-white/[0.04] hover:bg-white/[0.08]" : "border-slate-200 bg-slate-50 hover:bg-slate-100"}`}
                      >
                        <Download size={12} /> Windows Oto-Başlat (.bat)
                      </a>
                      <a
                        href={unixAutostartUrl}
                        download="cnr-autostart-unix.sh"
                        className={`min-h-[38px] px-3 rounded-lg border text-[11px] font-semibold flex items-center gap-1.5 ${isDark ? "border-white/[0.09] bg-white/[0.04] hover:bg-white/[0.08]" : "border-slate-200 bg-slate-50 hover:bg-slate-100"}`}
                      >
                        <Download size={12} /> macOS / Linux Servis (.sh)
                      </a>
                    </div>
                  </div>
                </div>
              </div>

              {/* Android Companion */}
              <div className={`p-4 rounded-2xl border space-y-2.5 ${isDark ? "bg-white/[0.03] border-white/[0.08]" : "bg-slate-50/80 border-slate-200"}`}>
                <div className="flex items-center gap-2 text-sm font-semibold">
                  <Smartphone size={16} className="text-emerald-400" />
                  <span>Android Derin Bağlantı &amp; Termux Köprüsü</span>
                </div>
                <p className={`text-xs leading-relaxed ${isDark ? "text-zinc-400" : "text-slate-600"}`}>
                  YouTube, Spotify, WhatsApp ve Haritalar Android cihazınızda doğrudan derin bağlantı (<span className="font-mono">intent://</span>) ile açılır. Sistem ayarları, ses ve arka plan kilidi için Termux üzerinden Android köprüsünü çalıştırabilirsiniz.
                </p>
                <a
                  href={androidBridgeUrl}
                  download="cnr-android-bridge.mjs"
                  className={`inline-flex min-h-[42px] px-3.5 rounded-xl border text-xs font-semibold items-center gap-1.5 ${isDark ? "border-emerald-500/30 bg-emerald-500/10 text-emerald-300 hover:bg-emerald-500/20" : "border-emerald-300 bg-emerald-50 text-emerald-800 hover:bg-emerald-100"}`}
                >
                  <Download size={13} />
                  <span>Android Termux Köprüsünü İndir (.mjs)</span>
                </a>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

export default DeviceControlModal;
