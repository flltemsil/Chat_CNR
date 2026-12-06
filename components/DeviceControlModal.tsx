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
} from "lucide-react";
import {
  BRIDGE_URL,
  getOrCreateBridgeToken,
  pingLocalBridge,
  regenerateBridgeToken,
} from "../services/deviceControlService";

interface DeviceControlModalProps {
  isOpen: boolean;
  onClose: () => void;
  theme: "light" | "dark";
  wakeEnabled: boolean;
  onToggleWake: (next: boolean) => void;
  bridgeConnected: boolean;
  bridgePlatform?: string;
  onBridgeStatusChange: (connected: boolean, platform?: string) => void;
  onRunCommand: (command: string) => void;
}

export const DeviceControlModal: React.FC<DeviceControlModalProps> = ({
  isOpen,
  onClose,
  theme,
  wakeEnabled,
  onToggleWake,
  bridgeConnected,
  bridgePlatform,
  onBridgeStatusChange,
  onRunCommand,
}) => {
  const isDark = theme === "dark";
  const [bridgeToken, setBridgeToken] = useState<string>(() => getOrCreateBridgeToken());
  const [isTestingBridge, setIsTestingBridge] = useState(false);
  const [micPermission, setMicPermission] = useState<string>("unknown");
  const [notifPermission, setNotifPermission] = useState<string>("default");
  const [copiedCmd, setCopiedCmd] = useState(false);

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

  const handleTestBridge = async () => {
    setIsTestingBridge(true);
    const status = await pingLocalBridge(bridgeToken);
    onBridgeStatusChange(status.connected, status.platform);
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
    "Google'da güncel haberleri ara",
    "Haritalarda İstanbul aç",
    "1 dakikalık zamanlayıcı kur",
    "Hesap makinesini aç",
  ];

  return (
    <div className="fixed inset-0 z-[130] flex items-center justify-center p-3 sm:p-5 bg-black/60 backdrop-blur-md">
      <div
        className={`w-full max-w-2xl max-h-[90dvh] overflow-y-auto custom-scrollbar rounded-3xl border shadow-2xl backdrop-blur-2xl ${
          isDark
            ? "bg-[#10141f]/95 border-white/[0.1] text-zinc-100"
            : "bg-white/95 border-slate-200/90 text-slate-900"
        }`}
      >
        {/* Header */}
        <div className={`px-5 py-4 border-b flex items-center justify-between gap-3 ${isDark ? "border-white/[0.08]" : "border-slate-200/80"}`}>
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-9 h-9 rounded-xl bg-blue-500/12 border border-blue-500/25 text-blue-500 flex items-center justify-center shrink-0">
              <Mic size={18} />
            </div>
            <div className="min-w-0">
              <h2 className="text-base font-bold tracking-tight truncate">
                Hey CNR · Cihaz ve Ses Kontrolü
              </h2>
              <p className={`text-xs truncate ${isDark ? "text-zinc-400" : "text-slate-500"}`}>
                İzin verilen cihazlarda sesli tetikleme, web yönlendirme ve yerel masaüstü köprüsü
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className={`p-2 rounded-xl transition-colors ${isDark ? "hover:bg-white/[0.06] text-zinc-400 hover:text-white" : "hover:bg-slate-100 text-slate-500 hover:text-slate-900"}`}
          >
            <X size={18} />
          </button>
        </div>

        <div className="p-5 space-y-5">
          {/* Wake Word Master Switch */}
          <div
            className={`p-4 rounded-2xl border flex items-center justify-between gap-4 ${
              isDark ? "bg-white/[0.03] border-white/[0.08]" : "bg-slate-50/80 border-slate-200"
            }`}
          >
            <div className="flex items-start gap-3">
              <div className={`p-2 rounded-xl mt-0.5 ${wakeEnabled ? "bg-emerald-500/15 text-emerald-500" : isDark ? "bg-white/[0.05] text-zinc-400" : "bg-slate-200 text-slate-500"}`}>
                {wakeEnabled ? <Mic size={18} /> : <MicOff size={18} />}
              </div>
              <div>
                <p className="text-sm font-semibold">
                  &quot;Hey CNR&quot; Sürekli Sesli Dinleme
                </p>
                <p className={`text-xs mt-0.5 leading-relaxed ${isDark ? "text-zinc-400" : "text-slate-600"}`}>
                  Açıkken &quot;Hey CNR YouTube&apos;a gir&quot; dediğinizde sesli onay verip işlemi anında başlatır.
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => onToggleWake(!wakeEnabled)}
              className={`px-4 py-2 rounded-xl text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
                wakeEnabled
                  ? "bg-emerald-500 hover:bg-emerald-400 text-zinc-950"
                  : "bg-blue-600 hover:bg-blue-500 text-white"
              }`}
            >
              {wakeEnabled ? "Dinlemeyi Durdur" : "Dinlemeyi Başlat"}
            </button>
          </div>

          {/* Device Permissions & Quick Test */}
          <div className="grid sm:grid-cols-2 gap-3">
            <div className={`p-4 rounded-2xl border space-y-2.5 ${isDark ? "bg-white/[0.03] border-white/[0.08]" : "bg-slate-50/80 border-slate-200"}`}>
              <div className="flex items-center gap-2 text-xs font-semibold">
                <ShieldCheck size={15} className="text-blue-500" />
                <span>Cihaz ve Tarayıcı İzinleri</span>
              </div>
              <div className="space-y-1.5 text-xs">
                <div className="flex items-center justify-between">
                  <span className={isDark ? "text-zinc-400" : "text-slate-600"}>Mikrofon</span>
                  <span className={micPermission === "granted" ? "text-emerald-500 font-medium" : "text-amber-500 font-medium"}>
                    {micPermission === "granted" ? "İzin Verildi" : micPermission === "denied" ? "Engelli" : "İstenecek"}
                  </span>
                </div>
                <div className="flex items-center justify-between">
                  <span className={isDark ? "text-zinc-400" : "text-slate-600"}>Bildirimler (Zamanlayıcı)</span>
                  <span className={notifPermission === "granted" ? "text-emerald-500 font-medium" : "text-zinc-400 font-medium"}>
                    {notifPermission === "granted" ? "Aktif" : "Opsiyonel"}
                  </span>
                </div>
                <div className="flex items-center justify-between">
                  <span className={isDark ? "text-zinc-400" : "text-slate-600"}>Sesli Geri Bildirim</span>
                  <span className="text-emerald-500 font-medium flex items-center gap-1">
                    <Volume2 size={12} /> Hazır
                  </span>
                </div>
              </div>
            </div>

            <div className={`p-4 rounded-2xl border space-y-2.5 ${isDark ? "bg-white/[0.03] border-white/[0.08]" : "bg-slate-50/80 border-slate-200"}`}>
              <div className="flex items-center gap-2 text-xs font-semibold">
                <Play size={15} className="text-blue-500" />
                <span>Hızlı Komut Denemesi</span>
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
                    className={`px-2.5 py-1.5 rounded-lg border text-[11px] font-medium transition-colors whitespace-nowrap ${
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

          {/* Local Desktop & Android Bridge */}
          <div className={`p-4 rounded-2xl border space-y-3.5 ${isDark ? "bg-white/[0.03] border-white/[0.08]" : "bg-slate-50/80 border-slate-200"}`}>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Laptop size={16} className="text-amber-500" />
                <span className="text-sm font-semibold">Yerel Masaüstü &amp; Android Köprüsü</span>
              </div>
              <div className="flex items-center gap-2">
                <span className={`text-xs font-medium flex items-center gap-1.5 ${bridgeConnected ? "text-emerald-500" : isDark ? "text-zinc-400" : "text-slate-500"}`}>
                  {bridgeConnected ? <CheckCircle2 size={14} /> : <AlertCircle size={14} />}
                  {bridgeConnected ? `Bağlı (${bridgePlatform || "Yerel"})` : "Bağlı Değil"}
                </span>
                <button
                  type="button"
                  onClick={handleTestBridge}
                  disabled={isTestingBridge}
                  className={`px-2.5 py-1 rounded-lg border text-[11px] font-semibold flex items-center gap-1 whitespace-nowrap ${
                    isDark ? "bg-white/[0.05] border-white/[0.09] hover:bg-white/[0.09]" : "bg-white border-slate-200 hover:bg-slate-100"
                  }`}
                >
                  <RefreshCw size={11} className={isTestingBridge ? "animate-spin" : ""} />
                  <span>Test Et</span>
                </button>
              </div>
            </div>

            <p className={`text-xs leading-relaxed ${isDark ? "text-zinc-400" : "text-slate-600"}`}>
              Tarayıcı açılır pencere engellerini aşmak, bilgisayarınızda ses seviyesini yönetmek ve Hesap Makinesi, Not Defteri, Spotify veya Terminal gibi masaüstü uygulamalarını doğrudan açmak için hafif yerel köprüyü indirin.
            </p>

            <div className={`p-3 rounded-xl border space-y-2 ${isDark ? "bg-[#090c14]/80 border-white/[0.07]" : "bg-white border-slate-200"}`}>
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                <span className={isDark ? "text-zinc-400" : "text-slate-600"}>
                  Yerel Adres: <span className="font-mono text-blue-400">{BRIDGE_URL}</span>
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

              <div className="flex flex-wrap items-center gap-2 pt-1">
                <a
                  href={scriptDownloadUrl}
                  download="cnr-device-bridge.mjs"
                  className="px-3.5 py-2 rounded-xl bg-blue-600 hover:bg-blue-500 text-white text-xs font-semibold flex items-center gap-1.5 transition-colors whitespace-nowrap"
                >
                  <Download size={13} />
                  <span>Köprü Betiğini İndir (.mjs)</span>
                </a>

                <button
                  type="button"
                  onClick={handleCopyCmd}
                  className={`px-3 py-2 rounded-xl border text-xs font-mono flex items-center gap-1.5 transition-colors whitespace-nowrap ${
                    isDark ? "bg-white/[0.04] border-white/[0.08] hover:bg-white/[0.08]" : "bg-slate-50 border-slate-200 hover:bg-slate-100"
                  }`}
                >
                  <Terminal size={12} className="text-amber-500" />
                  <span>{startCmd}</span>
                  {copiedCmd ? <Check size={12} className="text-emerald-500" /> : <Copy size={12} className="opacity-60" />}
                </button>
              </div>
            </div>

            <div className={`flex items-start gap-2.5 text-xs pt-1 ${isDark ? "text-zinc-400" : "text-slate-600"}`}>
              <Smartphone size={15} className="text-blue-400 shrink-0 mt-0.5" />
              <span>
                <strong>Android ve Mobil Web:</strong> Mobil tarayıcıdan YouTube, Haritalar, WhatsApp ve Spotify bağlantıları cihazda yüklü uygulamalara doğrudan derin bağlantı (deep link) ile yönlendirilir.
              </span>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

export default DeviceControlModal;
