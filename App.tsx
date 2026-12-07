import React, { useState, useRef, useEffect, useMemo } from "react";
import { chatCNRService } from "./services/chatCNRService";
import {
  Message,
  ChatSession,
  Language,
  BackgroundJob,
} from "./types";
import { translations } from "./translations";
import MessageItem from "./components/MessageItem";
import ProfileModal from "./components/ProfileModal";
import { CameraModal } from "./components/CameraModal";
import { FounderStudio } from "./components/FounderStudio";
import { UserDetailModal } from "./components/UserDetailModal";
import { BroadcastNotificationModal } from "./components/BroadcastNotificationModal";
import { NotificationCenterModal } from "./components/NotificationCenterModal";
import { profileService } from "./services/profileService";
import { notificationService } from "./services/notificationService";
import { AppNotification } from "./types";
import { UpdateModal } from "./components/UpdateModal";
import { DeviceControlModal } from "./components/DeviceControlModal";
import { OfflineIndicator, PWAInstallButton } from "./components/PWAStatusControls";
import { updateService, UpdateInfo } from "./services/updateService";
import { APP_VERSION } from "./version";
import { locationService, UserLocation } from "./services/locationService";
import {
  BackgroundTaskRecord,
  backgroundEngine,
  isAlwaysOnListenBootEnabled,
  isBackgroundKeepAliveEnabled,
  loadBackgroundTasks,
  saveAlwaysOnListenBootEnabled,
  saveBackgroundTasks,
} from "./services/backgroundEngineService";
import {
  DiscoveredAppEntry,
  detectHeyCnrTrigger,
  executeDeviceIntent,
  fetchInstalledAppsFromBridge,
  isAndroidDevice,
  isWakeEnabledSaved,
  matchFastDeviceCommand,
  pingLocalBridge,
  playWakeChime,
  resolveDeviceIntent,
  saveWakeEnabled,
  sendToLocalBridge,
  speakImmediate,
} from "./services/deviceControlService";
import {
  Menu,
  Plus,
  Trash2,
  X,
  MessageSquare,
  Settings,
  Mic,
  Volume2,
  VolumeX,
  Camera,
  Send,
  User,
  LogOut,
  Shield,
  Users,
  Sparkles,
  Check,
  ExternalLink,
  Heart,
  Cpu,
  Download,
  Smartphone,
  Brain,
  Sun,
  Moon,
  Monitor,
  AlertTriangle,
  Bell,
  Share2,
  Zap,
  Search,
  Mail,
  Crown,
  Activity,
  RefreshCw,
  Image as ImageIcon,
  Globe,
  Code2,
  ArrowUpRight,
  Terminal,
  Square,
  Loader2,
  Radio,
  Timer,
  Sliders,
} from "lucide-react";
import { motion, AnimatePresence } from "motion/react";
import {
  auth,
  db,
  signInWithGooglePopup,
  signInWithGoogleRedirect,
  checkRedirectResult,
  logout,
  onAuthStateChanged,
  collection,
  doc,
  setDoc,
  getDoc,
  onSnapshot,
  query,
  orderBy,
  Timestamp,
  deleteDoc,
  getDocs,
  increment,
  serverTimestamp,
  updateDoc,
} from "./firebase";
import { UserProfile } from "./types";

const OWNER_EMAIL = "dorukaliarslan20@gmail.com";
const BANNED_EMAILS = ["b4164370@gmail.com"];
const STORAGE_KEY = "chat_cnr_sessions_v2";
const USER_KEY = "chat_cnr_user_v2";

const LIMITS = {
  MESSAGES: 250,
  IMAGES: 2,
};

// Error Handling Spec for Firestore Operations
enum OperationType {
  CREATE = "create",
  UPDATE = "update",
  DELETE = "delete",
  LIST = "list",
  GET = "get",
  WRITE = "write",
}

interface FirestoreErrorInfo {
  error: string;
  operationType: OperationType;
  path: string | null;
  authInfo: {
    userId: string | undefined;
    email: string | null | undefined;
    emailVerified: boolean | undefined;
    isAnonymous: boolean | undefined;
    tenantId: string | null | undefined;
    providerInfo: {
      providerId: string;
      displayName: string | null;
      email: string | null;
      photoUrl: string | null;
    }[];
  };
}

const handleFirestoreError = (
  error: unknown,
  operationType: OperationType,
  path: string | null,
) => {
  const errInfo: FirestoreErrorInfo = {
    error: error instanceof Error ? error.message : String(error),
    authInfo: {
      userId: auth.currentUser?.uid,
      email: auth.currentUser?.email,
      emailVerified: auth.currentUser?.emailVerified,
      isAnonymous: auth.currentUser?.isAnonymous,
      tenantId: auth.currentUser?.tenantId,
      providerInfo:
        auth.currentUser?.providerData.map((provider) => ({
          providerId: provider.providerId,
          displayName: provider.displayName,
          email: provider.email,
          photoUrl: provider.photoURL,
        })) || [],
    },
    operationType,
    path,
  };
  console.error("Firestore Error: ", JSON.stringify(errInfo));
  // Not throwing to prevent app crash loop. Unhandled errors should just gracefully fail.
};

// Helper to clean undefined values for Firestore
const cleanForFirestore = (obj: any) => {
  const cleaned = { ...obj };
  Object.keys(cleaned).forEach((key) => {
    if (cleaned[key] === undefined) {
      delete cleaned[key];
    }
  });
  return cleaned;
};

// Security Guard: Prevents unauthorized access for banned users
const SecurityGuard: React.FC<{
  children: React.ReactNode;
  user: { name: string; email: string } | null;
}> = ({ children, user }) => {
  const isBanned = user?.email && BANNED_EMAILS.includes(user.email);

  if (isBanned) {
    return (
      <div className="min-h-screen cnr-ambient-dark flex items-center justify-center p-6 text-center font-['Plus_Jakarta_Sans',sans-serif]">
        <div className="max-w-md w-full space-y-6 bg-[#10141f]/80 backdrop-blur-2xl border border-white/[0.08] rounded-3xl p-8 shadow-2xl">
          <div className="w-16 h-16 bg-red-500/15 border border-red-500/25 rounded-2xl flex items-center justify-center mx-auto">
            <Shield size={32} className="text-red-400" />
          </div>
          <div className="space-y-3">
            <h1 className="text-2xl font-bold text-white tracking-tight">
              Erişim Engellendi
            </h1>
            <p className="text-sm text-zinc-400 leading-relaxed">
              Hesabınız sistem kurallarına aykırı kullanım nedeniyle devre dışı bırakılmıştır.
            </p>
            {user?.email && (
              <div className="bg-red-500/10 border border-red-500/20 p-3.5 rounded-xl">
                <p className="text-red-400 text-xs font-medium">
                  Etkilenen hesap: {user.email}
                </p>
              </div>
            )}
          </div>
          <button
            onClick={() => auth.signOut()}
            className="w-full bg-white/[0.08] hover:bg-white/[0.12] border border-white/[0.08] text-white font-semibold py-3 rounded-xl transition-colors"
          >
            Çıkış Yap
          </button>
        </div>
      </div>
    );
  }

  return <>{children}</>;
};

// Simple Error Boundary Wrapper
const App: React.FC = () => {
  console.log("App component: Initializing");
  const [error, setError] = useState<any>(null);
  const [user, setUser] = useState<UserProfile | null>(null);
  const [isAuthLoading, setIsAuthLoading] = useState(true);
  const [isLoginLoading, setIsLoginLoading] = useState(false);
  const [installPrompt, setInstallPrompt] = useState<any>(null);
  const [isInstallable, setIsInstallable] = useState(false);
  const isAuthLoadingRef = useRef(true);
  const [debugStatus, setDebugStatus] = useState<string | null>(null);
  const [loginError, setLoginError] = useState<string | null>(null);
  const [installGuide, setInstallGuide] = useState<'ios' | 'android' | 'windows' | null>(null);

  const [language, setLanguage] = useState<Language>(() => {
    try {
      const saved = localStorage.getItem("chat_cnr_lang") as Language;
      if (saved) return saved;
      // Auto-detect browser language if not saved
      if (typeof navigator !== 'undefined' && navigator.language) {
        const browserLang = navigator.language.split('-')[0].toLowerCase();
        const supported: Language[] = ["tr", "en", "de", "es", "fr", "it", "ru"];
        if (supported.includes(browserLang as Language)) {
          return browserLang as Language;
        }
      }
      return "tr";
    } catch (e) {
      return "tr";
    }
  });

  useEffect(() => {
    const handler = (e: any) => {
      e.preventDefault();
      setInstallPrompt(e);
      setIsInstallable(true);
    };
    window.addEventListener("beforeinstallprompt", handler);
    return () => window.removeEventListener("beforeinstallprompt", handler);
  }, []);

  useEffect(() => {
    console.log("App: Auth loading state", isAuthLoading);
  }, [isAuthLoading, user]);

  useEffect(() => {
    // Health check - silent on initial load
    fetch("/api/health")
      .then((r) => (r.ok ? r.json() : null))
      .catch(() => null);
  }, []);

  const setAuthLoading = (val: boolean) => {
    setIsAuthLoading(val);
    isAuthLoadingRef.current = val;
  };

  const handleInstallClick = async () => {
    if (window.self !== window.top) {
      alert("Kurulum yapabilmek için lütfen uygulamayı tarayıcınızın yeni sekmesinde açın.");
      return;
    }
    if (!installPrompt) {
      setInstallGuide('android');
      return;
    }
    try {
      installPrompt.prompt();
      const { outcome } = await installPrompt.userChoice;
      if (outcome === "accepted") {
        setIsInstallable(false);
      }
    } catch (e) {
      console.error("Install prompt error:", e);
      setInstallGuide('android');
    }
  };

  useEffect(() => {
    // Auth timeout to prevent infinite loading screen
    const timeout = setTimeout(() => {
      if (isAuthLoadingRef.current) {
        console.warn("Auth loading timed out. Forcing load state.");
        setAuthLoading(false);
      }
    }, 5000); // 5 saniyeye düşürüldü

    // Check redirect result first (useful for mobile)
    checkRedirectResult().catch((err) => {
      console.warn("Redirect check result info:", err);
      if (err.code === "auth/unauthorized-domain") {
        setLoginError(
          `Bu alan adı (${window.location.hostname}) Firebase Console > Authentication > Settings > Authorized Domains listesine eklenmelidir.`
        );
      }
    });

    const unsubscribe = onAuthStateChanged(auth, async (firebaseUser) => {
      console.log("Auth state changed:", firebaseUser?.email);
      // Removed clearTimeout(timeout) so it is guaranteed to unlock if operations hang within auth check
      try {
        if (firebaseUser) {
          const profile = await profileService.getProfile(firebaseUser.uid);
          if (profile) {
            setUser(profile);
            // Update last login (non-blocking)
            profileService
              .updateProfile(firebaseUser.uid, { lastLogin: new Date() })
              .catch((e) => console.error("Update profile error", e));
          } else {
            const role = firebaseUser.email === OWNER_EMAIL ? "admin" : "user";
            const newProfile = await profileService.createUserProfile(
              firebaseUser.uid,
              firebaseUser.email || "",
              firebaseUser.displayName || "Kullanıcı",
              role,
            );
            setUser(newProfile);
          }
        } else {
          setUser(null);
        }
      } catch (err: any) {
        console.error("Auth state processing error:", err);
        if (firebaseUser) {
          console.log("Fallback: providing basic profile from auth token.");
          const fallbackProfile = {
            uid: firebaseUser.uid,
            email: firebaseUser.email || "",
            name: firebaseUser.displayName || "Kullanıcı",
            role: firebaseUser.email === OWNER_EMAIL ? "admin" : "user",
            interests: [],
            bio: "",
            phone: "",
            lastLogin: new Date(),
            updatedAt: new Date(),
          } as UserProfile;
          setUser(fallbackProfile);
          setLoginError(
            `Profil çevrimdışı/sınırlı modda yüklendi (${err.message}).`,
          );
        } else {
          setLoginError(`Giriş başarısız oldu: ${err.message}`);
          setUser(null);
        }
      } finally {
        setAuthLoading(false);
        clearTimeout(timeout);
      }
    });

    return () => {
      unsubscribe();
      clearTimeout(timeout);
    };
  }, []);

  if (isAuthLoading) {
    return (
      <div className="min-h-screen cnr-ambient-dark flex items-center justify-center">
        <div className="w-9 h-9 border-2 border-white/10 border-t-blue-500 rounded-full animate-spin"></div>
      </div>
    );
  }

  if (error) {
    return (
      <div className="flex flex-col items-center justify-center h-screen cnr-ambient-dark text-white p-6 text-center">
        <div className="w-14 h-14 bg-red-500/15 border border-red-500/25 rounded-2xl flex items-center justify-center mb-5">
          <X size={28} className="text-red-400" />
        </div>
        <h1 className="text-2xl font-bold mb-2">Bir şeyler ters gitti</h1>
        <p className="text-zinc-400 text-sm mb-6 max-w-md">
          Uygulama başlatılırken bir hata oluştu. Lütfen sayfayı yenilemeyi deneyin.
        </p>
        <div className="bg-[#10141f]/80 backdrop-blur-xl p-4 rounded-2xl text-left mb-6 w-full max-w-lg overflow-auto border border-red-500/25">
          <p className="text-xs text-zinc-400 mb-2 font-semibold">
            Hata Detayı:
          </p>
          <code className="text-xs text-red-400 whitespace-pre-wrap">
            {typeof error === "object"
              ? JSON.stringify(error, Object.getOwnPropertyNames(error), 2)
              : error?.toString()}
          </code>
        </div>
        <div className="flex gap-3">
          <button
            onClick={() => window.location.reload()}
            className="px-6 py-2.5 bg-white/[0.08] hover:bg-white/[0.12] border border-white/[0.08] rounded-xl font-semibold text-sm transition-colors"
          >
            Yeniden Dene
          </button>
          <button
            onClick={() => {
              try {
                localStorage.clear();
              } catch {}
              window.location.reload();
            }}
            className="px-6 py-2.5 bg-red-600 hover:bg-red-500 rounded-xl font-semibold text-sm transition-colors"
          >
            Sıfırla ve Yenile
          </button>
        </div>
      </div>
    );
  }

  if (!user) {
    return (
      <div className="min-h-screen cnr-ambient-dark text-zinc-100 flex flex-col items-center justify-center p-4 sm:p-6 font-['Plus_Jakarta_Sans',sans-serif] relative overflow-y-auto custom-scrollbar">
        <motion.div
          initial={{ opacity: 0, y: 14 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.45, ease: [0.22, 1, 0.36, 1] }}
          className="w-full max-w-5xl grid md:grid-cols-12 gap-10 lg:gap-14 items-center relative z-10 py-8 md:py-16"
        >
          {/* Left Side: Brand & Overview */}
          <div className="md:col-span-7 space-y-8 text-center md:text-left">
            <div className="flex items-center justify-center md:justify-start gap-3">
              <div className="w-10 h-10 bg-blue-600/90 rounded-xl flex items-center justify-center border border-blue-400/25 shadow-sm">
                <Cpu size={20} className="text-white" />
              </div>
              <h1 className="text-2xl font-bold text-white tracking-tight">
                CNR
              </h1>
            </div>

            <div className="space-y-4">
              <h2 className="text-3xl sm:text-4xl lg:text-5xl font-bold text-white leading-[1.14] tracking-tight [text-wrap:balance]">
                Hızlı yanıt, canlı web araması ve odaklı yapay zeka çalışma alanı
              </h2>
              <p className="text-zinc-400 text-base sm:text-lg leading-relaxed max-w-xl mx-auto md:mx-0">
                Gerçek zamanlı web doğrulama, sohbet içi görsel arama, derin analiz ve kodlama desteği tek bir düzenli çalışma alanında.
              </p>
            </div>

            <div className="divide-y divide-white/[0.08] border-y border-white/[0.08] max-w-lg mx-auto md:mx-0 text-left">
              <div className="py-3.5 flex items-center justify-between gap-4">
                <div className="flex items-center gap-3">
                  <Zap size={16} className="text-blue-400 shrink-0" />
                  <span className="text-sm font-semibold text-zinc-200">CNR ve CNR PRO Modelleri</span>
                </div>
                <span className="text-xs text-zinc-500 font-medium">Hız ve derin analiz seçimi</span>
              </div>
              <div className="py-3.5 flex items-center justify-between gap-4">
                <div className="flex items-center gap-3">
                  <Globe size={16} className="text-emerald-400 shrink-0" />
                  <span className="text-sm font-semibold text-zinc-200">Canlı Web ve Görsel Arama</span>
                </div>
                <span className="text-xs text-zinc-500 font-medium">Doğrulanmış güncel kaynaklar</span>
              </div>
              <div className="py-3.5 flex items-center justify-between gap-4">
                <div className="flex items-center gap-3">
                  <Shield size={16} className="text-zinc-300 shrink-0" />
                  <span className="text-sm font-semibold text-zinc-200">Google Hesabı ile Senkron</span>
                </div>
                <span className="text-xs text-zinc-500 font-medium">Oturumlar ve kişisel hafıza</span>
              </div>
            </div>
          </div>

          {/* Right Side: Single-Elevation Glass Auth Card */}
          <div className="md:col-span-5 bg-[#10141f]/75 backdrop-blur-2xl border border-white/[0.09] rounded-3xl p-6 sm:p-8 space-y-6 shadow-2xl">
            <div className="space-y-1.5">
              <h3 className="text-lg font-bold text-white tracking-tight">
                Çalışma Alanına Giriş
              </h3>
              <p className="text-sm text-zinc-400">
                Devam etmek için Google hesabınızla bağlanın.
              </p>
            </div>

            {loginError && (
              <div className="bg-red-500/10 border border-red-500/25 text-red-400 text-xs sm:text-sm p-3.5 rounded-xl leading-relaxed">
                {loginError}
              </div>
            )}

            <div className="space-y-3">
              <button
                disabled={isLoginLoading}
                onClick={async (e) => {
                  e.preventDefault();
                  if (isLoginLoading) return;
                  setLoginError(null);

                  setIsLoginLoading(true);
                  try {
                    await signInWithGooglePopup();
                  } catch (err: any) {
                    console.error("Login error:", err);
                    if (err.code === "auth/popup-blocked") {
                      try {
                        await signInWithGoogleRedirect();
                        return;
                      } catch (redirectErr: any) {
                        setLoginError(`Giriş başlatılamadı: ${redirectErr.message}`);
                      }
                    } else if (err.code === "auth/unauthorized-domain") {
                      const currentHost = window.location.hostname;
                      setLoginError(
                        `Bu alan adı (${currentHost}) Firebase Console > Authentication > Settings > Authorized Domains listesine eklenmelidir.`
                      );
                    } else if (err.code === "auth/popup-closed-by-user") {
                      setLoginError("Giriş penceresi kapatıldı.");
                    } else if (err.code === "auth/network-request-failed") {
                      setLoginError("Bağlantı hatası veya güvenlik kısıtlaması oluştu. Lütfen bağlantınızı kontrol edip tekrar deneyin.");
                    } else {
                      setLoginError(
                        `Giriş başarısız: ${err.message || "Bilinmeyen hata"}.`,
                      );
                    }
                  } finally {
                    setIsLoginLoading(false);
                  }
                }}
                className="w-full flex items-center justify-center gap-3 bg-white hover:bg-zinc-100 disabled:opacity-50 text-zinc-950 font-bold py-3.5 px-4 rounded-xl transition-colors active:scale-[0.99] group text-sm"
              >
                {isLoginLoading ? (
                  <div className="w-4 h-4 border-2 border-zinc-950 border-t-transparent rounded-full animate-spin"></div>
                ) : (
                  <img
                    src="https://www.google.com/favicon.ico"
                    className="w-5 h-5 rounded-full"
                    alt="Google"
                  />
                )}
                <span>
                  {isLoginLoading 
                    ? (language === 'de' ? "Anmelden..." : (language === 'tr' ? "Giriş Yapılıyor..." : "Signing in...")) 
                    : (language === 'de' ? "Mit Google starten" : (language === 'tr' ? "Google ile Başlat" : "Start with Google"))}
                </span>
                <ExternalLink
                  size={15}
                  className="ml-auto opacity-60 group-hover:translate-x-0.5 transition-transform"
                />
              </button>

              <button
                disabled={isLoginLoading}
                onClick={async (e) => {
                  e.preventDefault();
                  if (isLoginLoading) return;
                  setLoginError(null);

                  setIsLoginLoading(true);
                  try {
                    await signInWithGoogleRedirect();
                  } catch (err: any) {
                    console.error("Redirect login error:", err);
                    setLoginError(`Mobil giriş başlatılamadı: ${err.message}`);
                    setIsLoginLoading(false);
                  }
                }}
                className="w-full flex items-center justify-center gap-2.5 py-3 px-4 rounded-xl transition-colors border border-white/[0.08] hover:border-white/[0.16] bg-white/[0.04] hover:bg-white/[0.08] text-zinc-200 text-sm font-semibold active:scale-[0.99]"
              >
                <Smartphone size={16} className="text-zinc-400" />
                <span>
                  {language === 'de' ? "Anmelden (Mobil - Falls Popup blockiert)" : (language === 'tr' ? "Giriş Yap (Mobil - Popup Açılmazsa)" : "Sign In (Mobile Fallback)")}
                </span>
              </button>
            </div>

            <div className="relative pt-1">
              <div className="absolute inset-0 flex items-center">
                <div className="w-full border-t border-white/[0.08]"></div>
              </div>
              <div className="relative flex justify-center text-[11px]">
                <span className="bg-[#121622] px-3 text-zinc-400 font-medium rounded-md">
                  Uygulama Kurulumu
                </span>
              </div>
            </div>

            <div className="grid grid-cols-3 gap-2.5">
              <button
                onClick={
                  isInstallable
                    ? handleInstallClick
                    : () => setInstallGuide('windows')
                }
                className={`flex flex-col items-center justify-center gap-1.5 ${isInstallable ? "bg-blue-600/15 border-blue-500/30 text-blue-300" : "bg-white/[0.04] border-white/[0.08] text-zinc-300"} hover:bg-white/[0.08] border py-3 px-2 rounded-xl transition-colors`}
              >
                <Download size={16} className={isInstallable ? "text-blue-400" : "text-zinc-400"} />
                <span className="text-[11px] font-semibold text-center">
                  {isInstallable ? "EXE Yükle" : "Windows"}
                </span>
              </button>

              <button
                onClick={
                  isInstallable
                    ? handleInstallClick
                    : () => setInstallGuide('android')
                }
                className={`flex flex-col items-center justify-center gap-1.5 ${isInstallable ? "bg-blue-600/15 border-blue-500/30 text-blue-300" : "bg-white/[0.04] border-white/[0.08] text-zinc-300"} hover:bg-white/[0.08] border py-3 px-2 rounded-xl transition-colors`}
              >
                <Smartphone size={16} className={isInstallable ? "text-blue-400" : "text-zinc-400"} />
                <span className="text-[11px] font-semibold text-center">
                  {isInstallable ? "APK Yükle" : "Android"}
                </span>
              </button>

              <button
                onClick={() => setInstallGuide('ios')}
                className="flex flex-col items-center justify-center gap-1.5 bg-white/[0.04] border-white/[0.08] hover:bg-white/[0.08] border py-3 px-2 rounded-xl transition-colors text-zinc-300"
              >
                <Smartphone size={16} className="text-zinc-400" />
                <span className="text-[11px] font-semibold text-center">
                  iOS
                </span>
              </button>
            </div>

            <p className="text-[11px] text-center text-zinc-500 pt-1">
              © 2026 CNR
            </p>
          </div>
        </motion.div>

        <AnimatePresence>
          {installGuide && (
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm"
              onClick={() => setInstallGuide(null)}
            >
              <motion.div
                initial={{ scale: 0.95, opacity: 0 }}
                animate={{ scale: 1, opacity: 1 }}
                exit={{ scale: 0.95, opacity: 0 }}
                onClick={(e) => e.stopPropagation()}
                className="bg-[#10141f]/90 backdrop-blur-2xl border border-white/[0.09] rounded-3xl p-6 md:p-8 max-w-md w-full shadow-2xl relative"
              >
                <button
                  onClick={() => setInstallGuide(null)}
                  className="absolute top-4 right-4 text-zinc-400 hover:text-white bg-white/[0.06] p-2 rounded-full transition-colors"
                >
                  <X size={18} />
                </button>

                <div className="flex justify-center mb-5">
                  <div className="w-14 h-14 bg-blue-600/90 rounded-2xl flex items-center justify-center shadow-sm">
                    <Smartphone size={28} className="text-white" />
                  </div>
                </div>

                <h3 className="text-xl font-bold text-white text-center mb-5 tracking-tight">
                  {installGuide === 'ios' ? 'iOS Kurulum Rehberi' : installGuide === 'android' ? 'Android Kurulum Rehberi' : 'Windows Kurulum Rehberi'}
                </h3>

                <div className="space-y-4 text-zinc-300">
                  {installGuide === 'ios' && (
                    <>
                      {window.self !== window.top && (
                        <div className="bg-orange-500/10 border border-orange-500/20 text-orange-400 p-4 rounded-xl text-sm font-medium mb-4">
                          ÖNEMLİ: Uygulama şu an önizleme penceresinde. Kurulum yapabilmek için önce sağ üstteki "Open in New Tab" ikonuna tıklayıp yeni sekmeye geçmelisiniz.
                        </div>
                      )}
                      <ol className="list-decimal pl-5 space-y-3 font-medium">
                        <li>Uygulamayı <span className="text-white font-bold">Safari</span> tarayıcısında açın.</li>
                        <li>Tarayıcının alt (veya üst) kısmında bulunan <span className="text-blue-400 font-bold">Paylaş (Kareden çıkan ok)</span> ikonuna dokunun.</li>
                        <li>Açılan menüyü aşağı kaydırarak <span className="text-white font-bold">"Ana Ekrana Ekle" (Add to Home Screen)</span> seçeneğine dokunun.</li>
                        <li>Sağ üst köşedeki <span className="text-blue-400 font-bold">Ekle</span> butonuna basın.</li>
                      </ol>
                      <p className="text-sm text-zinc-500 mt-4 text-center">Artık uygulama telefonunuzda normal bir App gibi çalışacaktır!</p>
                    </>
                  )}
                  {installGuide === 'android' && (
                    <>
                      {window.self !== window.top && (
                        <div className="bg-orange-500/10 border border-orange-500/20 text-orange-400 p-4 rounded-xl text-sm font-medium mb-4">
                          ÖNEMLİ: Uygulama şu an önizleme penceresinde. Kurulum yapabilmek için önce sağ üstteki "Open in New Tab" ikonuna tıklayıp yeni sekmeye geçmelisiniz.
                        </div>
                      )}
                      <ol className="list-decimal pl-5 space-y-3 font-medium">
                        <li>Uygulamayı <span className="text-white font-bold">Google Chrome</span> tarayıcısında açın.</li>
                        <li>Tarayıcının sağ üst köşesindeki <span className="text-blue-400 font-bold">Üç Nokta (⋮)</span> ikonuna dokunun.</li>
                        <li>Açılan menüden <span className="text-white font-bold">"Uygulamayı Yükle"</span> veya <span className="text-white font-bold">"Ana Ekrana Ekle"</span> seçeneğine dokunun.</li>
                        <li>Ekrana gelen onay penceresinde <span className="text-blue-400 font-bold">Yükle</span> butonuna basın.</li>
                      </ol>
                    </>
                  )}
                  {installGuide === 'windows' && (
                    <>
                      {window.self !== window.top && (
                        <div className="bg-orange-500/10 border border-orange-500/20 text-orange-400 p-4 rounded-xl text-sm font-medium mb-4">
                          ÖNEMLİ: Uygulama şu an önizleme penceresinde. Kurulum yapabilmek için önce sağ üstteki "Open in New Tab" ikonuna tıklayıp yeni sekmeye geçmelisiniz.
                        </div>
                      )}
                      <ol className="list-decimal pl-5 space-y-3 font-medium">
                        <li>Uygulamayı <span className="text-white font-bold">Google Chrome</span> veya <span className="text-white font-bold">Edge</span> tarayıcısında açın.</li>
                        <li>Tarayıcının adres çubuğunun en sağında bulunan <span className="text-blue-400 font-bold">Uygulamayı Yükle (İndirme İkonu)</span> düğmesine tıklayın.</li>
                        <li>Veya sağ üstteki <span className="text-blue-400 font-bold">Üç Nokta (⋮)</span> menüsünden "Uygulamayı Yükle" seçeneğini seçin.</li>
                      </ol>
                      <p className="text-sm text-zinc-500 mt-4 text-center">Uygulama masaüstünüze bir EXE kısayolu olarak eklenecektir.</p>
                    </>
                  )}
                </div>

                <button
                  onClick={() => setInstallGuide(null)}
                  className="w-full mt-8 bg-white hover:bg-zinc-200 text-black font-bold py-4 rounded-xl transition-colors"
                >
                  Anladım
                </button>
              </motion.div>
            </motion.div>
          )}
        </AnimatePresence>
      </div>
    );
  }

  return (
    <SecurityGuard user={user}>
      <ChatApp user={user} setUser={setUser} language={language} setLanguage={setLanguage} />
    </SecurityGuard>
  );
};

interface ChatAppProps {
  user: UserProfile;
  setUser: React.Dispatch<React.SetStateAction<any>>;
  language: Language;
  setLanguage: React.Dispatch<React.SetStateAction<Language>>;
}

const ChatApp: React.FC<ChatAppProps> = ({ user, setUser, language, setLanguage }) => {
  console.log("ChatApp: Initializing for user", user?.email);

  const [input, setInput] = useState("");
  const [isSidebarOpen, setIsSidebarOpen] = useState(false);
  const [isSettingsOpen, setIsSettingsOpen] = useState(false);
  const [isProfileOpen, setIsProfileOpen] = useState(false);
  const [isCameraOpen, setIsCameraOpen] = useState(false);
  const [shareDialogUrl, setShareDialogUrl] = useState<string | null>(null);

  // Live Update States
  const [isUpdateModalOpen, setIsUpdateModalOpen] = useState(false);
  const [updateInfo, setUpdateInfo] = useState<UpdateInfo | null>(null);
  const [isCheckingUpdate, setIsCheckingUpdate] = useState(false);
  const [updateCheckToast, setUpdateCheckToast] = useState<string | null>(null);

  const [dailyUsage, setDailyUsage] = useState({ messages: 0, images: 0 });
  const [isRecording, setIsRecording] = useState(false);
  const [isAutoSpeak, setIsAutoSpeak] = useState(false);
  const [voiceMode, setVoiceMode] = useState<"fast" | "quality">(() => {
    try {
      return (localStorage.getItem("chat_cnr_voice_mode") as "fast" | "quality") || "fast";
    } catch {
      return "fast";
    }
  });
  const [isChatMode, setIsChatMode] = useState(() => {
    try {
      return localStorage.getItem("chat_cnr_chat_mode") === "true";
    } catch (e) {
      return false;
    }
  });
  const [selectedImage, setSelectedImage] = useState<string | null>(null);
  
  // Studio & Model States
  const isFounder = (user?.email || "").trim().toLowerCase() === OWNER_EMAIL;
  const [workspaceMode, setWorkspaceMode] = useState<'chat' | 'founder'>('chat');
  const [selectedModel, setSelectedModel] = useState<"cnr" | "cnr-pro" | "cnr-apex">("cnr");
  const [isModelDropdownOpen, setIsModelDropdownOpen] = useState(false);
  const [isSearchActive, setIsSearchActive] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");
  const [imageFilter, setImageFilter] = useState(false);
  const [isActivityOpen, setIsActivityOpen] = useState(false);
  const [isLibraryOpen, setIsLibraryOpen] = useState(false);

  // Hey CNR & Device Control States
  const [isDeviceControlModalOpen, setIsDeviceControlModalOpen] = useState(false);
  const [alwaysOnBoot, setAlwaysOnBoot] = useState<boolean>(() => isAlwaysOnListenBootEnabled());
  const [wakeEnabled, setWakeEnabled] = useState<boolean>(() => isWakeEnabledSaved() || isAlwaysOnListenBootEnabled());
  const [wakePhase, setWakePhase] = useState<"idle" | "starting" | "listening" | "awaiting_command" | "executing" | "error">("idle");
  const [wakeStatusText, setWakeStatusText] = useState<string | null>(null);
  const [pendingBlockedUrl, setPendingBlockedUrl] = useState<{ url: string; label: string } | null>(null);
  const [bridgeConnected, setBridgeConnected] = useState(false);
  const [bridgePlatform, setBridgePlatform] = useState<string | undefined>(undefined);
  const [discoveredApps, setDiscoveredApps] = useState<DiscoveredAppEntry[]>([]);
  const [keepAliveEnabled, setKeepAliveEnabled] = useState<boolean>(() => isBackgroundKeepAliveEnabled());
  const [wakeLockActive, setWakeLockActive] = useState<boolean>(false);
  const [backgroundTasks, setBackgroundTasks] = useState<BackgroundTaskRecord[]>(() => loadBackgroundTasks());
  const [activeTimer, setActiveTimer] = useState<{ remainingSec: number; label: string } | null>(null);

  const wakeEnabledRef = useRef(wakeEnabled);
  wakeEnabledRef.current = wakeEnabled;
  const discoveredAppsRef = useRef(discoveredApps);
  discoveredAppsRef.current = discoveredApps;
  const wakeRecognitionRef = useRef<any>(null);
  const awaitingCommandRef = useRef(false);
  const awaitingTimeoutRef = useRef<number | null>(null);
  const lastWakeCmdAtRef = useRef(0);
  const pausedForManualMicRef = useRef(false);
  const ttsEchoIgnoreUntilRef = useRef(0);
  const resumeWakeListenerRef = useRef<() => void>(() => {});
  const executeVoiceCommandRef = useRef<(cmd: string) => void>(() => {});

  // Internal Geolocation & Location Awareness (Seamless background support)
  const [currentLocation, setCurrentLocation] = useState<UserLocation | null>(() => locationService.getCachedLocation());

  useEffect(() => {
    // Cache pending shareId from URL immediately on boot
    try {
      const urlParams = new URLSearchParams(window.location.search);
      const shareId = urlParams.get("shareId");
      if (shareId) {
        sessionStorage.setItem("pending_share_id", shareId);
      }
    } catch (e) {}

    // Seamlessly pre-warm location in background
    if (navigator.geolocation && !currentLocation) {
      locationService.getCurrentLocation(false).then((loc) => {
        setCurrentLocation(loc);
      }).catch(() => {});
    }
  }, []);

  const [themeMode, setThemeMode] = useState<"auto" | "light" | "dark">(() => {
    try {
      return (
        (localStorage.getItem("chat_cnr_theme_mode") as
          | "auto"
          | "light"
          | "dark") || "auto"
      );
    } catch {
      return "auto";
    }
  });

  const getAutoTheme = () => {
    const hour = new Date().getHours();
    return hour >= 6 && hour <= 19 ? "light" : "dark";
  };

  const [theme, setTheme] = useState<"light" | "dark">(
    themeMode === "auto" ? getAutoTheme() : themeMode,
  );

  useEffect(() => {
    if (themeMode !== "auto") {
      setTheme(themeMode);
      return;
    }
    setTheme(getAutoTheme());
    const interval = setInterval(() => {
      setTheme(getAutoTheme());
    }, 60000);
    return () => clearInterval(interval);
  }, [themeMode]);

  const handleThemeModeToggle = () => {
    const nextMode =
      themeMode === "auto" ? "light" : themeMode === "light" ? "dark" : "auto";
    setThemeMode(nextMode);
    try {
      localStorage.setItem("chat_cnr_theme_mode", nextMode);
    } catch (e) {}
  };

  const t = translations[language] || translations.tr;
  const [sessions, setSessions] = useState<ChatSession[]>([]);
  const [activeSessionId, setActiveSessionId] = useState<string | null>(null);
  const sessionInitRef = useRef(false);

  // Chat Conversation Mode: "standard" | "long_chat" | "rp_mode"
  const [conversationMode, setConversationMode] = useState<"standard" | "long_chat" | "rp_mode">(() => {
    try {
      return (localStorage.getItem("chat_cnr_conversation_mode") as "standard" | "long_chat" | "rp_mode") || "standard";
    } catch {
      return "standard";
    }
  });

  useEffect(() => {
    try {
      localStorage.setItem("chat_cnr_conversation_mode", conversationMode);
    } catch {}
  }, [conversationMode]);

  // Dedicated API Keys for Long Chat and RP Mode
  const [longChatApiKey, setLongChatApiKey] = useState(() => {
    try {
      return localStorage.getItem("chat_cnr_long_chat_api_key") || "";
    } catch {
      return "";
    }
  });

  const [rpModeApiKey, setRpModeApiKey] = useState(() => {
    try {
      return localStorage.getItem("chat_cnr_rp_mode_api_key") || "";
    } catch {
      return "";
    }
  });

  const [serverKeysStatus, setServerKeysStatus] = useState<{
    pictureAI?: { connected: boolean; keyMasked?: string | null; target: string };
    longChat?: { connected: boolean; keyMasked?: string | null; target: string };
    rpMode?: { connected: boolean; keyMasked?: string | null; target: string };
  }>({});

  useEffect(() => {
    chatCNRService.getKeysStatus().then((status) => {
      setServerKeysStatus(status);
    }).catch(() => {});
  }, []);

  const [isDeepMode, setIsDeepMode] = useState(() => {
    try {
      return localStorage.getItem("chat_cnr_deep_mode") === "true";
    } catch (e) {
      return false;
    }
  });
  const [isLoading, setIsLoading] = useState(false);
  const [showUpgradeAnimation, setShowUpgradeAnimation] = useState(false);
  const initialProStatus = useRef<boolean | null>(null);
  const prevIsProRef = useRef<boolean | null>(null);
  const [showProWelcome, setShowProWelcome] = useState(false);
  const [edgeGlow, setEdgeGlow] = useState(false);
  const proAnimTimerRef = useRef<number | null>(null);
  const edgeGlowTimerRef = useRef<number | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [allUsers, setAllUsers] = useState<any[]>([]);
  const [isAdminPanelOpen, setIsAdminPanelOpen] = useState(false);
  const [selectedUserForDetail, setSelectedUserForDetail] = useState<any | null>(null);
  const [isUserDetailOpen, setIsUserDetailOpen] = useState(false);
  const [isBroadcastModalOpen, setIsBroadcastModalOpen] = useState(false);
  const [isNotificationCenterOpen, setIsNotificationCenterOpen] = useState(false);
  const [broadcastNotifications, setBroadcastNotifications] = useState<AppNotification[]>([]);
  const [deletingSessionId, setDeletingSessionId] = useState<string | null>(
    null,
  );
  const [activeJobs, setActiveJobs] = useState<Record<string, BackgroundJob>>({});
  const [unreadCompletedSessions, setUnreadCompletedSessions] = useState<Record<string, boolean>>({});
  const [completionBanner, setCompletionBanner] = useState<{
    sessionId: string;
    title: string;
    preview: string;
  } | null>(null);
  const activeSessionIdRef = useRef<string | null>(null);
  const jobAbortControllersRef = useRef<Record<string, AbortController>>({});

  useEffect(() => {
    activeSessionIdRef.current = activeSessionId;
    if (activeSessionId && typeof document !== "undefined" && document.visibilityState === "visible") {
      setUnreadCompletedSessions((prev) => {
        if (!prev[activeSessionId]) return prev;
        const next = { ...prev };
        delete next[activeSessionId];
        return next;
      });
    }
  }, [activeSessionId]);

  useEffect(() => {
    const handleVisibilityChange = () => {
      if (document.visibilityState === "visible" && activeSessionIdRef.current) {
        const currentId = activeSessionIdRef.current;
        setUnreadCompletedSessions((prev) => {
          if (!prev[currentId]) return prev;
          const next = { ...prev };
          delete next[currentId];
          return next;
        });
      }
    };
    document.addEventListener("visibilitychange", handleVisibilityChange);
    return () => document.removeEventListener("visibilitychange", handleVisibilityChange);
  }, []);

  useEffect(() => {
    const unreadCount = Object.keys(unreadCompletedSessions).length;
    document.title = unreadCount > 0 ? `(${unreadCount}) CNR` : "CNR";
  }, [unreadCompletedSessions]);

  const activeSessionJob = activeSessionId ? activeJobs[activeSessionId] || null : null;

  // Subscribe to live update notifications
  useEffect(() => {
    const unsubscribe = updateService.subscribe((info) => {
      setUpdateInfo(info);
      setIsUpdateModalOpen(true);
    });
    return () => unsubscribe();
  }, []);

  useEffect(() => {
    if (!user) return;
    const fetchUsage = async () => {
      const dateStr = new Date().toISOString().split("T")[0];
      const usageRef = doc(db, "users", user.uid, "usage", dateStr);
      try {
        const docSnap = await getDoc(usageRef);
        if (docSnap.exists()) {
          setDailyUsage({
            messages: docSnap.data()?.messages || 0,
            images: docSnap.data()?.images || 0,
          });
        } else {
          setDailyUsage({ messages: 0, images: 0 });
        }
      } catch (err) {
        handleFirestoreError(
          err,
          OperationType.GET,
          `users/${user.uid}/usage/current`,
        );
      }
    };
    fetchUsage();
  }, [user]);

  const incrementUsage = async (type: "messages" | "images") => {
    if (!user) return;
    const dateStr = new Date().toISOString().split("T")[0];
    const usageRef = doc(db, "users", user.uid, "usage", dateStr);

    try {
      await setDoc(
        usageRef,
        {
          [type]: increment(1),
          updatedAt: serverTimestamp(),
        },
        { merge: true },
      );
    } catch (err) {
      handleFirestoreError(
        err,
        OperationType.UPDATE,
        `users/${user.uid}/usage/current`,
      );
    }
  };

  const checkLimit = (type: "messages" | "images") => {
    if (user?.email === OWNER_EMAIL) return true;
    const limit = type === "messages" ? LIMITS.MESSAGES : LIMITS.IMAGES;
    const current =
      type === "messages" ? dailyUsage.messages : dailyUsage.images;

    if (current >= limit) {
      alert(
        `Günlük ${type === "messages" ? "mesaj" : "görsel"} sınırınıza ulaştınız (${limit}). Lütfen yarın tekrar deneyin.`,
      );
      return false;
    }
    return true;
  };

  useEffect(() => {
    if (isAdminPanelOpen) {
      const fetchAllUsers = async () => {
        const q = query(collection(db, "users"));
        try {
          const snapshot = await getDocs(q);
          const now = Date.now();
          const users = snapshot.docs.map((docSnap) => {
            const data = docSnap.data();
            let isPro = !!data.isPro;
            let proExpiresAt = data.proExpiresAt ? (data.proExpiresAt.toDate ? data.proExpiresAt.toDate() : new Date(data.proExpiresAt)) : null;

            // If Pro is active on a non-admin, check if 1 month has passed or legacy without expiry
            if (isPro && data.role !== 'admin') {
              if (proExpiresAt && proExpiresAt.getTime() <= now) {
                isPro = false;
                proExpiresAt = null;
                setDoc(doc(db, "users", docSnap.id), { isPro: false, proExpiresAt: null }, { merge: true }).catch(console.error);
              } else if (!proExpiresAt) {
                isPro = false;
                setDoc(doc(db, "users", docSnap.id), { isPro: false, proExpiresAt: null }, { merge: true }).catch(console.error);
              }
            }

            return {
              ...data,
              uid: docSnap.id,
              isPro,
              proExpiresAt,
              dailyVisits: data.dailyVisits || {},
              todayVisits: data.todayVisits || 0,
              lastVisitDate: data.lastVisitDate || '',
              totalVisits: data.totalVisits || 0,
              lastActive: data.lastActive,
              lastLogin: data.lastLogin
            };
          });
          setAllUsers(users);
        } catch (err) {
          handleFirestoreError(err, OperationType.LIST, `users`);
        }
      };
      fetchAllUsers();
    }
  }, [isAdminPanelOpen]);

  useEffect(() => {
    if (!user?.uid) return;
    const unsubscribe = onSnapshot(doc(db, "users", user.uid), (docSnap) => {
      if (docSnap.exists()) {
        const data = docSnap.data();
        setUser(prev => {
          if (!prev) return prev;
          let newIsPro = data.isPro || false;
          let newProExpiresAt = data.proExpiresAt ? (data.proExpiresAt.toDate ? data.proExpiresAt.toDate() : new Date(data.proExpiresAt)) : null;
          
          if (newIsPro && data.role !== 'admin') {
            let isExpired = false;
            if (newProExpiresAt) {
              if (newProExpiresAt.getTime() <= Date.now()) {
                isExpired = true;
              }
            } else {
              isExpired = true;
            }

            if (isExpired) {
              newIsPro = false;
              newProExpiresAt = null;
              setDoc(doc(db, "users", user.uid), { isPro: false, proExpiresAt: null }, { merge: true }).catch(console.error);
            }
          }

          // If something changed, return new object
          if (prev.isPro !== newIsPro || prev.role !== data.role || prev.name !== data.name) {
            return {
              ...prev,
              role: data.role,
              isPro: newIsPro,
              proExpiresAt: newProExpiresAt
            };
          }
          return prev;
        });
      }
    });
    return () => unsubscribe();
  }, [user?.uid]);

  useEffect(() => {
    if (!user) return;
    const updatePresence = async () => {
      try {
        await updateDoc(doc(db, "users", user.uid), {
          isOnline: true,
          lastActive: serverTimestamp()
        });
      } catch (err) {}
    };
    updatePresence();
    const interval = setInterval(updatePresence, 120000); // 2 minutes
    return () => clearInterval(interval);
  }, [user]);

  // Track daily visit count for the active user
  const visitRecordedRef = useRef(false);
  useEffect(() => {
    if (!user?.uid || visitRecordedRef.current) return;
    visitRecordedRef.current = true;

    const recordDailyVisit = async () => {
      try {
        const todayStr = new Date().toISOString().split("T")[0];
        await updateDoc(doc(db, "users", user.uid), {
          [`dailyVisits.${todayStr}`]: increment(1),
          lastVisitDate: todayStr,
          totalVisits: increment(1),
          isOnline: true,
          lastActive: serverTimestamp(),
        });
      } catch (err) {
        console.warn("Daily visit counter notice:", err);
      }
    };

    recordDailyVisit();
  }, [user?.uid]);

  // Monthly notification check and real-time broadcast subscription
  useEffect(() => {
    if (!user?.uid) return;

    // Check if 30 days have passed for the monthly notification
    notificationService.checkAndTriggerMonthlyNotification(user).catch(console.warn);

    // Subscribe to broadcast announcements
    const unsubscribe = notificationService.subscribeToBroadcasts((notifs) => {
      setBroadcastNotifications(notifs);
    });

    return () => {
      if (unsubscribe) unsubscribe();
    };
  }, [user?.uid]);

  // Handle PRO toggle for a specific user from list or detail modal
  const handleToggleProForUser = async (targetUser: any) => {
    try {
      if (targetUser.isPro) {
        await setDoc(doc(db, "users", targetUser.uid), { isPro: false, proExpiresAt: null }, { merge: true });
        alert(`${targetUser.name} kullanıcısının PRO üyeliği kapatıldı!`);
        const updated = { ...targetUser, isPro: false, proExpiresAt: null };
        setAllUsers((prev) => prev.map((p) => (p.uid === targetUser.uid ? updated : p)));
        setSelectedUserForDetail((prev: any) => (prev && prev.uid === targetUser.uid ? updated : prev));
        if (targetUser.uid === user.uid) {
          setUser((prev: any) => (prev ? { ...prev, isPro: false, proExpiresAt: null } : prev));
        }
      } else {
        const expiryDate = new Date();
        expiryDate.setDate(expiryDate.getDate() + 30);
        await setDoc(doc(db, "users", targetUser.uid), { isPro: true, proExpiresAt: expiryDate }, { merge: true });
        alert(`${targetUser.name} kullanıcısı 1 aylığına PRO yapıldı! (30 gün sonra otomatik olarak kapanacaktır)`);
        const updated = { ...targetUser, isPro: true, proExpiresAt: expiryDate };
        setAllUsers((prev) => prev.map((p) => (p.uid === targetUser.uid ? updated : p)));
        setSelectedUserForDetail((prev: any) => (prev && prev.uid === targetUser.uid ? updated : prev));
        if (targetUser.uid === user.uid) {
          setUser((prev: any) => (prev ? { ...prev, isPro: true, proExpiresAt: expiryDate } : prev));
        }
      }
    } catch (err) {
      console.error(err);
      alert("Hata oluştu.");
    }
  };

  const activeSession = useMemo(() => {
    if (!activeSessionId) return null;
    const session = sessions.find((s) => s.id === activeSessionId);
    return session || null;
  }, [sessions, activeSessionId]);

  useEffect(() => {
    if (!user) return;

    const fetchSessions = async () => {
      let importedSharedId: string | null = null;
      const urlParams = new URLSearchParams(window.location.search);
      let shareId = urlParams.get("shareId");
      if (!shareId) {
        try {
          shareId = sessionStorage.getItem("pending_share_id");
          if (shareId) sessionStorage.removeItem("pending_share_id");
        } catch (e) {}
      }

      if (shareId) {
        window.history.replaceState({}, document.title, window.location.pathname);
        try {
          const sharedDoc = await getDoc(doc(db, "shared_sessions", shareId));
          if (sharedDoc.exists()) {
            const sharedData = sharedDoc.data();
            // Assign a new ID to user to avoid collision
            const newSessionId = `shared_${Date.now()}`;
            const newSession = {
              id: newSessionId,
              title: `[Paylaşılan] ${sharedData.title || "Sohbet"}`,
              createdAt: serverTimestamp(),
              updatedAt: serverTimestamp(),
              messages: [],
            };
            await setDoc(doc(db, "users", user.uid, "sessions", newSessionId), newSession);
            
            // Add messages
            if (sharedData.messages && Array.isArray(sharedData.messages)) {
                for (const msg of sharedData.messages) {
                   const msgId = msg.id || Date.now().toString() + Math.random().toString(36).substring(7);
                   await setDoc(doc(db, "users", user.uid, "sessions", newSessionId, "messages", msgId), {
                      ...msg,
                      id: msgId,
                      timestamp: msg.timestamp || serverTimestamp()
                   });
                }
            }
            importedSharedId = newSessionId;
            alert(language === 'tr' ? "Paylaşılan sohbet hesabınıza aktarıldı!" : "Shared chat imported to your account!");
          } else {
             alert(language === 'tr' ? "Paylaşılan sohbet bulunamadı veya silinmiş." : "Shared chat not found or deleted.");
          }
        } catch (err: any) {
          console.error("Shared chat error:", err);
        }
      }

      const q = query(
        collection(db, "users", user.uid, "sessions"),
        orderBy("updatedAt", "desc"),
      );

      try {
        const snapshot = await getDocs(q);
        console.log("ChatApp: Sessions fetched", snapshot.size);
        const fetchedSessions = snapshot.docs.map((doc) => ({
          id: doc.id,
          title: doc.data()?.title || "Yeni Sohbet",
          ...doc.data(),
          updatedAt: doc.data()?.updatedAt?.toDate() || new Date(),
          createdAt: doc.data()?.createdAt?.toDate() || new Date(),
          messages: [],
        })) as ChatSession[];

        if (importedSharedId) {
           setSessions(fetchedSessions);
           setActiveSessionId(importedSharedId);
        } else if (!activeSessionId) {
           setSessions(fetchedSessions);
           const hasInitialized = sessionStorage.getItem("session_initialized");
           if (!hasInitialized) {
             sessionStorage.setItem("session_initialized", "true");
             const newId = Date.now().toString();
             const newSession = {
               id: newId,
               userId: user.uid,
               title: "Yeni Sohbet",
               createdAt: serverTimestamp(),
               updatedAt: serverTimestamp(),
             };
             const newLocalSession: ChatSession = {
               id: newId,
               title: "Yeni Sohbet",
               updatedAt: new Date(),
               messages: [],
             };
             setSessions(prev => [newLocalSession, ...prev]);
             setActiveSessionId(newId);
             setDoc(doc(db, "users", user.uid, "sessions", newId), newSession).catch(err => {
                console.error("Error creating new session on load:", err);
             });
           } else if (fetchedSessions.length > 0) {
             setActiveSessionId(fetchedSessions[0].id);
           }
        } else {
           setSessions(fetchedSessions);
        }
      } catch (err) {
        handleFirestoreError(
          err,
          OperationType.LIST,
          `users/${user.uid}/sessions`,
        );
      }
    };
    fetchSessions();
  }, [user.uid]);

  useEffect(() => {
    if (activeSessionId && user) {
      const fetchMessages = async () => {
        const q = query(
          collection(
            db,
            "users",
            user.uid,
            "sessions",
            activeSessionId,
            "messages",
          ),
          orderBy("timestamp", "asc"),
        );

        try {
          const snapshot = await getDocs(q);
          console.log("ChatApp: Messages fetched", snapshot.size);
          const fetchedMessages = snapshot.docs.map((doc) => ({
            id: doc.id,
            ...doc.data(),
            timestamp: doc.data()?.timestamp?.toDate() || new Date(),
          })) as Message[];

          setSessions((prev) =>
            prev.map((s) => {
              if (!s || s.id !== activeSessionId) return s;
              const fetchedIds = new Set(fetchedMessages.map((m) => m.id));
              const unsyncedLocal = (s.messages || []).filter((m) => !fetchedIds.has(m.id));
              return { ...s, messages: [...fetchedMessages, ...unsyncedLocal] };
            }),
          );
        } catch (err) {
          handleFirestoreError(
            err,
            OperationType.LIST,
            `users/${user.uid}/sessions/${activeSessionId}/messages`,
          );
        }
      };

      fetchMessages();
    }
  }, [activeSessionId, user.uid]);

  const fileInputRef = useRef<HTMLInputElement>(null);
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const recognitionRef = useRef<any>(null);
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const messagesEndRef = useRef<HTMLDivElement>(null);

  const audioContextRef = useRef<AudioContext | null>(null);

  const playPCM = async (base64Data: string) => {
    try {
      if (!audioContextRef.current) {
        audioContextRef.current = new (
          window.AudioContext || (window as any).webkitAudioContext
        )({ sampleRate: 24000 });
      }

      const ctx = audioContextRef.current;
      const binaryString = window.atob(base64Data);
      const bytes = new Uint8Array(binaryString.length);
      for (let i = 0; i < binaryString.length; i++) {
        bytes[i] = binaryString.charCodeAt(i);
      }

      // PCM is 16-bit little-endian
      const int16Data = new Int16Array(bytes.buffer);
      const float32Data = new Float32Array(int16Data.length);
      for (let i = 0; i < int16Data.length; i++) {
        float32Data[i] = int16Data[i] / 32768.0;
      }

      const audioBuffer = ctx.createBuffer(1, float32Data.length, 24000);
      audioBuffer.getChannelData(0).set(float32Data);

      const source = ctx.createBufferSource();
      source.buffer = audioBuffer;
      source.connect(ctx.destination);
      source.start();
    } catch (err) {
      console.error("Audio Playback Error:", err);
    }
  };

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(sessions));
    } catch {}
  }, [sessions]);

  useEffect(() => {
    try {
      localStorage.setItem("chat_cnr_chat_mode", isChatMode.toString());
    } catch {}
  }, [isChatMode]);

  useEffect(() => {
    try {
      localStorage.setItem("chat_cnr_deep_mode", isDeepMode.toString());
    } catch {}
  }, [isDeepMode]);

  useEffect(() => {
    try {
      if (user) {
        localStorage.setItem(USER_KEY, JSON.stringify(user));
      } else {
        localStorage.removeItem(USER_KEY);
      }
    } catch {}
  }, [user]);

  const triggerProTransition = (openWelcome = true) => {
    if (proAnimTimerRef.current) window.clearTimeout(proAnimTimerRef.current);
    if (edgeGlowTimerRef.current) window.clearTimeout(edgeGlowTimerRef.current);
    setShowUpgradeAnimation(true);
    setEdgeGlow(true);
    proAnimTimerRef.current = window.setTimeout(() => {
      setShowUpgradeAnimation(false);
      if (openWelcome) {
        setShowProWelcome(true);
      }
      edgeGlowTimerRef.current = window.setTimeout(() => {
        setEdgeGlow(false);
      }, 2200);
    }, 1850);
  };

  useEffect(() => {
    if (!user) return;
    if (initialProStatus.current === null) {
      initialProStatus.current = user.isPro || false;
    }
    const wasPro = prevIsProRef.current;
    prevIsProRef.current = !!user.isPro;

    if (user.isPro) {
      try {
        const welcomeKey = `pro_welcome_seen_v3_${user.uid}`;
        const upgradedLive = wasPro === false;
        if (upgradedLive || (initialProStatus.current === true && localStorage.getItem(welcomeKey) !== "true")) {
          localStorage.setItem(welcomeKey, "true");
          triggerProTransition(true);
        }
      } catch {}
    }
  }, [user?.isPro, user?.uid]);

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [activeSession?.messages, activeSessionJob?.status, activeSessionJob?.text]);

  const createNewSession = async () => {
    const newId = Date.now().toString();
    const newSession = {
      id: newId,
      userId: user.uid,
      title: "Yeni Sohbet",
      createdAt: Timestamp.now(),
      updatedAt: Timestamp.now(),
    };

    const newLocalSession: ChatSession = {
      id: newId,
      title: "Yeni Sohbet",
      updatedAt: new Date(),
      messages: [],
    };

    // Add locally immediately
    setSessions((prev) => [newLocalSession, ...prev]);
    setActiveSessionId(newId);

    try {
      await setDoc(doc(db, "users", user.uid, "sessions", newId), newSession);
    } catch (err) {
      handleFirestoreError(
        err,
        OperationType.WRITE,
        `users/${user.uid}/sessions/${newId}`,
      );
    }

    setActiveSessionId(newId);
    setIsSidebarOpen(false);
  };

  const handleLogout = async () => {
    if (confirm("Çıkış yapmak istediğinize emin misiniz?")) {
      await logout();
    }
  };

  const handleCameraCapture = (base64Image: string) => {
    const img = new Image();
    img.onload = () => {
      const canvas = document.createElement("canvas");
      let width = img.width;
      let height = img.height;

      const MAX_DIMENSION = 512;
      if (width > height && width > MAX_DIMENSION) {
        height *= MAX_DIMENSION / width;
        width = MAX_DIMENSION;
      } else if (height > MAX_DIMENSION) {
        width *= MAX_DIMENSION / height;
        height = MAX_DIMENSION;
      }

      canvas.width = width;
      canvas.height = height;
      const ctx = canvas.getContext("2d");
      ctx?.drawImage(img, 0, 0, width, height);

      const resizedBase64 = canvas.toDataURL(
        "image/jpeg",
        0.5,
      );
      setSelectedImage(resizedBase64);
    };
    img.src = base64Image;
  };

  const handleImageSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      const reader = new FileReader();
      reader.onload = (ev) => {
        const img = new Image();
        img.onload = () => {
          const canvas = document.createElement("canvas");
          let width = img.width;
          let height = img.height;

          const MAX_DIMENSION = 512; // Very safe max dimension for Firestore 1MB limit
          if (width > height && width > MAX_DIMENSION) {
            height *= MAX_DIMENSION / width;
            width = MAX_DIMENSION;
          } else if (height > MAX_DIMENSION) {
            width *= MAX_DIMENSION / height;
            height = MAX_DIMENSION;
          }

          canvas.width = Math.floor(width);
          canvas.height = Math.floor(height);

          const ctx = canvas.getContext("2d");
          if (ctx) {
            ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
            // Compress image aggressively to fit within Firestore limit
            const compressedDataUrl = canvas.toDataURL("image/jpeg", 0.5);
            console.log(
              "Compressed image size (bytes):",
              compressedDataUrl.length,
            );
            if (compressedDataUrl.length > 1000000) {
              alert(
                "Görsel sıkıştırıldıktan sonra bile çok büyük (1MB sınırını aşıyor). Lütfen daha düşük çözünürlüklü bir dosya seçin.",
              );
              return;
            }
            setSelectedImage(compressedDataUrl);
          } else {
            console.warn("Canvas context failed, using original");
            const raw = ev.target?.result as string;
            if (raw.length > 1000000) {
              alert(
                "Cihazınız görseli sıkıştıramadı ve orijinal boyutu 1MB sınırını aşıyor. Lütfen daha küçük bir dosya seçin.",
              );
              return;
            }
            setSelectedImage(raw); // fallback
          }
        };
        img.onerror = () => {
          console.error("Failed to load image for compression");
          const raw = ev.target?.result as string;
          if (raw.length > 1000000) {
            alert("Görsel yüklenemedi ve boyutu çok büyük (1MB sınırı).");
            return;
          }
          setSelectedImage(raw);
        };
        img.src = ev.target?.result as string;
      };
      reader.readAsDataURL(file);
    }
  };

  const toggleRecording = () => {
    if (isRecording) {
      recognitionRef.current?.stop();
      return;
    }

    const SpeechRecognition =
      (window as any).SpeechRecognition ||
      (window as any).webkitSpeechRecognition;
    if (!SpeechRecognition) {
      setWakeStatusText("Tarayıcınız ses tanımayı desteklemiyor.");
      return;
    }

    // Pause continuous Hey CNR listener briefly so Chrome/Android does not collide on the mic
    void backgroundEngine.suspendAudioFocusForMic();
    let hadWakeActive = false;
    if (wakeRecognitionRef.current) {
      hadWakeActive = true;
      pausedForManualMicRef.current = true;
      try {
        wakeRecognitionRef.current.onstart = null;
        wakeRecognitionRef.current.onresult = null;
        wakeRecognitionRef.current.onerror = null;
        wakeRecognitionRef.current.onend = null;
        wakeRecognitionRef.current.abort?.();
        wakeRecognitionRef.current.stop?.();
      } catch {}
      wakeRecognitionRef.current = null;
    }

    const recognition = new SpeechRecognition();
    const voiceLangMap: Record<string, string> = {
      tr: "tr-TR",
      en: "en-US",
      es: "es-ES",
      de: "de-DE",
      fr: "fr-FR",
      it: "it-IT",
      ru: "ru-RU",
    };
    recognition.lang = voiceLangMap[language] || "tr-TR";
    recognition.continuous = false;
    recognition.interimResults = false;

    recognition.onstart = () => setIsRecording(true);
    recognition.onerror = () => {
      setIsRecording(false);
      pausedForManualMicRef.current = false;
      resumeWakeListenerRef.current();
    };
    recognition.onend = () => {
      setIsRecording(false);
      pausedForManualMicRef.current = false;
      resumeWakeListenerRef.current();
    };
    recognition.onresult = (event: any) => {
      const transcript = event.results[0][0].transcript;
      const wakeHit = detectHeyCnrTrigger(transcript);
      if (wakeHit.triggered && wakeHit.command) {
        executeVoiceCommandRef.current(wakeHit.command);
        return;
      }
      if (matchFastDeviceCommand(transcript, language, discoveredAppsRef.current)) {
        executeVoiceCommandRef.current(transcript);
        return;
      }
      setInput(transcript);
      handleSend(null, transcript);
    };

    recognitionRef.current = recognition;
    const startManual = () => {
      try {
        recognition.start();
      } catch {
        setIsRecording(false);
        pausedForManualMicRef.current = false;
        resumeWakeListenerRef.current();
      }
    };
    if (hadWakeActive) {
      window.setTimeout(startManual, 140);
    } else {
      startManual();
    }
  };

  const refreshBridgeAndApps = async () => {
    const status = await pingLocalBridge();
    setBridgeConnected(status.connected);
    setBridgePlatform(status.platform);
    if (status.connected) {
      const apps = await fetchInstalledAppsFromBridge();
      setDiscoveredApps(apps);
    } else {
      setDiscoveredApps([]);
    }
  };

  // Detect local Desktop Bridge on boot, restore Wake Lock & Background Task Polling
  useEffect(() => {
    void refreshBridgeAndApps();

    const unsubWakeLock = backgroundEngine.onWakeLockChange((active) => {
      setWakeLockActive(active);
    });

    if (keepAliveEnabled) {
      void backgroundEngine.enableKeepAlive(() => {
        try { window.focus(); } catch {}
        setWakeEnabled(true);
        saveWakeEnabled(true);
      });
    }

    const onVisibilityOrFocus = () => {
      if (document.visibilityState === "visible") {
        void backgroundEngine.reacquireOnVisible();
        void backgroundEngine.syncPendingTasks(language).then((updated) => {
          setBackgroundTasks(updated);
        });
        if (wakeEnabledRef.current && !pausedForManualMicRef.current && !wakeRecognitionRef.current) {
          resumeWakeListenerRef.current();
        }
      }
    };
    document.addEventListener("visibilitychange", onVisibilityOrFocus);
    window.addEventListener("focus", onVisibilityOrFocus);

    return () => {
      unsubWakeLock();
      document.removeEventListener("visibilitychange", onVisibilityOrFocus);
      window.removeEventListener("focus", onVisibilityOrFocus);
    };
  }, []);

  // Poll pending server background tasks while any job is queued/running
  useEffect(() => {
    const hasPending = backgroundTasks.some(
      (t) => t.status === "queued" || t.status === "running"
    );
    if (!hasPending) return;
    const timer = window.setInterval(() => {
      void backgroundEngine.syncPendingTasks(language).then((updated) => {
        setBackgroundTasks(updated);
      });
    }, 3000);
    return () => window.clearInterval(timer);
  }, [backgroundTasks, language]);

  useEffect(() => {
    if (!activeTimer) return;
    if (activeTimer.remainingSec <= 0) {
      playWakeChime();
      void speakImmediate(language === "tr" ? "Zamanlayıcı süresi doldu." : "Timer finished.", language);
      notificationService.showLocalNotification("CNR Zamanlayıcı", {
        body: activeTimer.label || (language === "tr" ? "Süre doldu." : "Time is up."),
      });
      setActiveTimer(null);
      return;
    }
    const id = window.setTimeout(() => {
      setActiveTimer((prev) => (prev ? { ...prev, remainingSec: prev.remainingSec - 1 } : null));
    }, 1000);
    return () => window.clearTimeout(id);
  }, [activeTimer, language]);

  const handleToggleKeepAlive = async (next: boolean) => {
    setKeepAliveEnabled(next);
    if (next) {
      await backgroundEngine.enableKeepAlive(() => {
        try { window.focus(); } catch {}
        setWakeEnabled(true);
        saveWakeEnabled(true);
      });
      if (notificationService.isSupported() && Notification.permission === "default") {
        void notificationService.requestPermission();
      }
    } else {
      await backgroundEngine.disableKeepAlive();
    }
  };

  const handleToggleAlwaysOnBoot = (next: boolean) => {
    setAlwaysOnBoot(next);
    saveAlwaysOnListenBootEnabled(next);
    if (next && !wakeEnabled) {
      handleToggleWake(true);
    }
  };

  const handleToggleWake = (next: boolean) => {
    if (next) {
      // Preserve synchronous user-gesture activation and prevent background audio focus from muting mic
      void backgroundEngine.suspendAudioFocusForMic();
      setWakePhase("starting");
      setWakeStatusText(language === "tr" ? "Mikrofon açılıyor..." : "Opening microphone...");
      if (wakeEnabledRef.current) {
        resumeWakeListenerRef.current();
      } else {
        setWakeEnabled(true);
      }
      saveWakeEnabled(true);
    } else {
      setWakeEnabled(false);
      saveWakeEnabled(false);
      awaitingCommandRef.current = false;
      setWakePhase("idle");
      setWakeStatusText(null);
      void backgroundEngine.resumeAudioFocusAfterMic();
      try {
        wakeRecognitionRef.current?.abort?.();
        wakeRecognitionRef.current?.stop?.();
      } catch {}
      wakeRecognitionRef.current = null;
    }
  };

  const handleEnqueueBackgroundTask = async (prompt: string) => {
    const task = await backgroundEngine.enqueueServerBackgroundTask(
      prompt,
      language,
      selectedModel
    );
    setBackgroundTasks(loadBackgroundTasks());
    if (task.status === "failed") {
      setWakeStatusText(task.error || "Arka plan görevi başlatılamadı.");
    } else {
      setWakeStatusText(language === "tr" ? `Arka plan görevi başlatıldı: ${task.title}` : `Background task queued: ${task.title}`);
    }
  };

  const handleClearBackgroundTasks = () => {
    saveBackgroundTasks([]);
    setBackgroundTasks([]);
  };

  const applyOutcomeSideEffects = (
    outcome: Awaited<ReturnType<typeof executeDeviceIntent>>,
    intent: Awaited<ReturnType<typeof resolveDeviceIntent>>,
    clean: string
  ) => {
    setWakeStatusText(outcome.message);

    if (intent.spokenReply && intent.action !== "chat_fallback") {
      ttsEchoIgnoreUntilRef.current = Date.now() + 1400;
    }

    if (outcome.workspaceCommand) {
      if (outcome.workspaceCommand === "dark_theme") {
        setThemeMode("dark");
        try { localStorage.setItem("chat_cnr_theme_mode", "dark"); } catch {}
      } else if (outcome.workspaceCommand === "light_theme") {
        setThemeMode("light");
        try { localStorage.setItem("chat_cnr_theme_mode", "light"); } catch {}
      } else if (outcome.workspaceCommand === "new_chat") {
        createNewSession();
      } else if (outcome.workspaceCommand === "founder_studio" && isFounder) {
        setWorkspaceMode("founder");
      } else if (outcome.workspaceCommand === "mute_voice") {
        setIsAutoSpeak(false);
      }
    }

    if (outcome.timerSeconds && outcome.timerSeconds > 0) {
      setActiveTimer({ remainingSec: outcome.timerSeconds, label: outcome.timerLabel || clean });
    }

    if (outcome.popupBlocked && outcome.pendingUrl) {
      setPendingBlockedUrl({ url: outcome.pendingUrl, label: intent.appName || "Bağlantıyı Aç" });
    }

    if (outcome.chatFallbackCommand) {
      handleSend(null, outcome.chatFallbackCommand);
    }
  };

  const handleDeviceVoiceCommand = async (rawCommand: string) => {
    const clean = (rawCommand || "").trim();
    if (!clean) return;

    setWakePhase("executing");
    setWakeStatusText(clean);
    setPendingBlockedUrl(null);

    try {
      const intent = await resolveDeviceIntent(
        clean,
        language,
        bridgeConnected,
        discoveredAppsRef.current
      );
      const outcome = await executeDeviceIntent(intent, clean, {
        bridgeConnected,
        language,
      });
      applyOutcomeSideEffects(outcome, intent, clean);
    } catch {
      // If device intent fails or cannot execute as an app command, send automatically to chat
      void handleSend(null, clean);
    } finally {
      setTimeout(() => {
        setWakePhase(wakeEnabledRef.current ? "listening" : "idle");
      }, 900);
      setTimeout(() => {
        setWakeStatusText((prev) => (prev === clean ? null : prev));
      }, 5000);
    }
  };

  executeVoiceCommandRef.current = handleDeviceVoiceCommand;

  // Auto-bring CNR to foreground when "Hey CNR" wake word is detected
  const bringAppToForegroundOnWake = () => {
    try {
      window.focus();
    } catch {}
    if (typeof document !== "undefined" && document.visibilityState === "hidden") {
      if (bridgeConnected) {
        void sendToLocalBridge({ action: "window_control", windowCommand: "focus_cnr" });
      }
      notificationService.showLocalNotification("Hey CNR Dinliyor", {
        body: language === "tr" ? "Komutunuz bekleniyor..." : "Listening for your command...",
        tag: "hey-cnr-wake",
      });
    }
  };

  // Continuous "Hey CNR" Wake-Word Engine
  useEffect(() => {
    if (!wakeEnabled || !user) {
      setWakePhase("idle");
      void backgroundEngine.resumeAudioFocusAfterMic();
      return;
    }

    const SpeechRecognition =
      (window as any).SpeechRecognition ||
      (window as any).webkitSpeechRecognition;
    if (!SpeechRecognition) {
      setWakePhase("error");
      setWakeStatusText("Tarayıcınız ses tanımayı desteklemiyor.");
      setWakeEnabled(false);
      saveWakeEnabled(false);
      return;
    }

    void backgroundEngine.suspendAudioFocusForMic();

    const isAndroid = isAndroidDevice();
    let stopped = false;
    let restartTimer: number | null = null;
    let backoffMs = 180;
    // Android uses exact proven config as manual mic (continuous=false, interimResults=false, maxAlternatives=1).
    // Desktop starts with interimResults=true for low latency and auto-falls back to simpleMode on any error.
    let simpleMode = isAndroid;
    let emptyCyclesWithoutResult = 0;
    let lastChunkText = "";
    let lastChunkAt = 0;
    let pendingInterimCommand = "";
    let startingSince = Date.now();
    let hasStartedCycle = false;
    const voiceLangMap: Record<string, string> = {
      tr: "tr-TR",
      en: "en-US",
      es: "es-ES",
      de: "de-DE",
      fr: "fr-FR",
      it: "it-IT",
      ru: "ru-RU",
    };

    const clearAwaitingPrompt = () => {
      awaitingCommandRef.current = false;
      pendingInterimCommand = "";
      if (awaitingTimeoutRef.current) {
        window.clearTimeout(awaitingTimeoutRef.current);
        awaitingTimeoutRef.current = null;
      }
    };

    const armAwaitingPrompt = () => {
      awaitingCommandRef.current = true;
      setWakePhase("awaiting_command");
      setWakeStatusText(language === "tr" ? "Dinliyorum..." : "Listening...");
      playWakeChime();
      if (awaitingTimeoutRef.current) {
        window.clearTimeout(awaitingTimeoutRef.current);
      }
      awaitingTimeoutRef.current = window.setTimeout(() => {
        clearAwaitingPrompt();
        setWakePhase(wakeEnabledRef.current ? "listening" : "idle");
        setWakeStatusText((prev) =>
          prev === "Dinliyorum..." || prev === "Listening..." ? null : prev
        );
      }, 8500);
    };

    const scheduleRestart = (delayMs?: number) => {
      if (stopped || !wakeEnabledRef.current || pausedForManualMicRef.current) return;
      if (restartTimer) window.clearTimeout(restartTimer);
      restartTimer = window.setTimeout(() => {
        restartTimer = null;
        startListener();
      }, delayMs ?? backoffMs);
    };

    const startListener = () => {
      if (stopped || !wakeEnabledRef.current || pausedForManualMicRef.current) return;

      const prev = wakeRecognitionRef.current;
      if (prev) {
        try {
          prev.onstart = null;
          prev.onresult = null;
          prev.onerror = null;
          prev.onend = null;
          prev.abort?.();
        } catch {}
        wakeRecognitionRef.current = null;
        // Wait 160ms so OS/browser mic hardware finishes releasing previous instance before re-opening
        scheduleRestart(160);
        return;
      }

      try {
        startingSince = Date.now();
        hasStartedCycle = false;
        const rec = new SpeechRecognition();
        rec.lang = voiceLangMap[language] || "tr-TR";
        rec.continuous = false;
        rec.interimResults = !simpleMode;
        rec.maxAlternatives = 1;
        wakeRecognitionRef.current = rec;
        pendingInterimCommand = "";
        let gotResultInCycle = false;

        rec.onstart = () => {
          backoffMs = 180;
          hasStartedCycle = true;
          if (!stopped) {
            setWakePhase(awaitingCommandRef.current ? "awaiting_command" : "listening");
            setWakeStatusText((prev) =>
              prev && (prev.includes("Mikrofon açılıyor") || prev.includes("Opening microphone") || prev.includes("yeniden deneniyor") || prev.includes("bağlantısı yenileniyor"))
                ? null
                : prev
            );
          }
        };

        rec.onresult = (event: any) => {
          if (stopped) return;
          if (Date.now() < ttsEchoIgnoreUntilRef.current) return;
          gotResultInCycle = true;
          emptyCyclesWithoutResult = 0;

          for (let i = event.resultIndex; i < event.results.length; i++) {
            const result = event.results[i];
            const chosenTranscript = String(result?.[0]?.transcript || "").trim();
            if (!chosenTranscript) continue;

            const now = Date.now();
            let wakeHit = detectHeyCnrTrigger(chosenTranscript);

            // Handle split utterances across restart boundaries ("Hey" -> "CNR YouTube aç")
            if (!wakeHit.triggered && lastChunkText && now - lastChunkAt < 3500) {
              const combinedHit = detectHeyCnrTrigger(`${lastChunkText} ${chosenTranscript}`);
              if (combinedHit.triggered) {
                wakeHit = combinedHit;
                lastChunkText = "";
              }
            }

            if (result.isFinal) {
              lastChunkText = chosenTranscript;
              lastChunkAt = now;
            }

            if (wakeHit.triggered) {
              lastChunkText = "";
              bringAppToForegroundOnWake();
              if (wakeHit.command) {
                if (!result.isFinal) {
                  pendingInterimCommand = wakeHit.command;
                  setWakeStatusText(wakeHit.command);
                  continue;
                }
                if (now - lastWakeCmdAtRef.current < 1000) continue;
                lastWakeCmdAtRef.current = now;
                clearAwaitingPrompt();
                executeVoiceCommandRef.current(wakeHit.command);
              } else if (!awaitingCommandRef.current) {
                armAwaitingPrompt();
              }
              continue;
            }

            if (awaitingCommandRef.current) {
              if (!result.isFinal) {
                pendingInterimCommand = chosenTranscript;
                setWakeStatusText(chosenTranscript);
                continue;
              }
              if (now - lastWakeCmdAtRef.current < 1000) continue;
              lastWakeCmdAtRef.current = now;
              clearAwaitingPrompt();
              executeVoiceCommandRef.current(chosenTranscript);
              continue;
            }

            // Show subtle live heard preview on final speech so user immediately sees mic is hearing them
            if (result.isFinal) {
              const previewLabel = language === "tr"
                ? `Duyuldu: "${chosenTranscript.slice(0, 44)}"`
                : `Heard: "${chosenTranscript.slice(0, 44)}"`;
              setWakeStatusText(previewLabel);
              window.setTimeout(() => {
                setWakeStatusText((curr) => (curr === previewLabel ? null : curr));
              }, 2600);
            }
          }
        };

        rec.onerror = (evt: any) => {
          const errCode = String(evt?.error || "");
          if (errCode === "not-allowed" || errCode === "service-not-allowed") {
            stopped = true;
            setWakeEnabled(false);
            saveWakeEnabled(false);
            setWakePhase("error");
            setWakeStatusText(
              language === "tr"
                ? "Mikrofon izni kapalı. Cihaz/tarayıcı ayarlarından mikrofon izni verin."
                : "Microphone permission denied. Enable microphone in system settings."
            );
            return;
          }
          if (errCode === "audio-capture") {
            simpleMode = true;
            backoffMs = Math.min(Math.max(backoffMs * 2, 650), 3200);
            setWakePhase("error");
            setWakeStatusText(
              language === "tr"
                ? "Mikrofon meşgul veya erişilemedi — yeniden deneniyor..."
                : "Microphone busy or unavailable — retrying..."
            );
            return;
          }
          if (errCode === "network") {
            simpleMode = true;
            backoffMs = Math.min(Math.max(backoffMs * 2, 700), 3500);
            setWakePhase("error");
            setWakeStatusText(
              language === "tr"
                ? "Ses tanıma bağlantısı yenileniyor..."
                : "Reconnecting speech service..."
            );
            return;
          }
          if (errCode === "aborted") {
            simpleMode = true;
            backoffMs = 260;
          }
        };

        rec.onend = () => {
          if (wakeRecognitionRef.current === rec) {
            wakeRecognitionRef.current = null;
          }
          if (!gotResultInCycle) {
            emptyCyclesWithoutResult += 1;
            if (emptyCyclesWithoutResult >= 2 && !simpleMode) {
              simpleMode = true;
            }
          }

          // Flush interim spoken command if Android/Chrome ended the recognizer before marking isFinal
          const leftover = pendingInterimCommand.trim();
          pendingInterimCommand = "";
          if (leftover && !stopped && Date.now() - lastWakeCmdAtRef.current > 1000) {
            lastWakeCmdAtRef.current = Date.now();
            clearAwaitingPrompt();
            executeVoiceCommandRef.current(leftover);
          }

          if (!stopped && wakeEnabledRef.current && !pausedForManualMicRef.current) {
            const delay = awaitingCommandRef.current ? 90 : backoffMs;
            scheduleRestart(delay);
          }
        };

        rec.start();
      } catch {
        simpleMode = true;
        backoffMs = Math.min(Math.max(backoffMs * 2, 450), 3000);
        scheduleRestart(450);
      }
    };

    resumeWakeListenerRef.current = () => scheduleRestart(180);
    startListener();

    // Watchdog: auto-revive listener if OS audio focus change left it detached or stuck starting
    const watchdog = window.setInterval(() => {
      if (
        !stopped &&
        wakeEnabledRef.current &&
        !pausedForManualMicRef.current &&
        document.visibilityState === "visible"
      ) {
        if (!wakeRecognitionRef.current && !restartTimer) {
          startListener();
        } else if (wakeRecognitionRef.current && !hasStartedCycle && Date.now() - startingSince > 8000) {
          startListener();
        }
      }
    }, 3500);

    return () => {
      stopped = true;
      window.clearInterval(watchdog);
      resumeWakeListenerRef.current = () => {};
      if (restartTimer) window.clearTimeout(restartTimer);
      if (awaitingTimeoutRef.current) {
        window.clearTimeout(awaitingTimeoutRef.current);
      }
      const active = wakeRecognitionRef.current;
      if (active) {
        try {
          active.onstart = null;
          active.onresult = null;
          active.onerror = null;
          active.onend = null;
          active.abort?.();
          active.stop?.();
        } catch {}
        wakeRecognitionRef.current = null;
      }
    };
  }, [wakeEnabled, language, user]);

  const lastSentMessageRef = useRef<string>("");

  const handleFeedback = async (messageId: string, feedback: 'useful' | 'wrong' | 'improve') => {
    if (!activeSessionId || !user) return;
    
    // Optimistic UI update
    setSessions(prev => 
      prev.map(s => 
        s.id === activeSessionId 
          ? {
              ...s,
              messages: s.messages.map(m => 
                m.id === messageId ? { ...m, feedback } : m
              )
            }
          : s
      )
    );

    try {
      const sessionRef = doc(db, "users", user.uid, "sessions", activeSessionId);
      const sessionDoc = await getDoc(sessionRef);
      if (sessionDoc.exists()) {
        const data = sessionDoc.data();
        const updatedMessages = (data.messages || []).map((m: any) => 
          m.id === messageId ? { ...m, feedback } : m
        );
        await setDoc(sessionRef, { messages: updatedMessages }, { merge: true });
      }
    } catch (error) {
      console.error("Geri bildirim kaydedilemedi:", error);
      // If needed, we could revert the optimistic update here
    }
  };

  const handleStopGeneration = (sessionId: string) => {
    const controller = jobAbortControllersRef.current[sessionId];
    if (controller) {
      controller.abort();
      delete jobAbortControllersRef.current[sessionId];
    }
    setActiveJobs((prev) => {
      if (!prev[sessionId]) return prev;
      const next = { ...prev };
      delete next[sessionId];
      return next;
    });
  };

  const handleSend = async (
    e?: React.FormEvent | null,
    overrideInput?: string,
  ) => {
    if (e) e.preventDefault();

    const rawText = overrideInput || input;
    const wakeTyped = detectHeyCnrTrigger(rawText);
    if (!overrideInput && wakeTyped.triggered && wakeTyped.command) {
      setInput("");
      await handleDeviceVoiceCommand(wakeTyped.command);
      return;
    }

    if (!checkLimit("messages")) return;
    const text = rawText;
    if (!text.trim() && !selectedImage) return;

    const imageToSend = selectedImage;
    lastSentMessageRef.current = text;
    const userMsg: Message = {
      id: Date.now().toString(),
      role: "user",
      text: text.trim(),
      imageUrl: imageToSend || undefined,
      timestamp: new Date(),
    };

    let targetSessionId = activeSessionId;
    let currentSessions = sessions;

    if (!activeSession) {
      targetSessionId = Date.now().toString();
      const newSessionInfo = {
        id: targetSessionId,
        userId: user ? user.uid : "anonymous",
        title: text.trim().substring(0, 30) || "Yeni Sohbet",
        createdAt: Timestamp.now(),
        updatedAt: Timestamp.now(),
      };

      const newLocalSession = {
        id: targetSessionId,
        title: newSessionInfo.title,
        updatedAt: new Date(),
        messages: [],
      };

      currentSessions = [newLocalSession, ...sessions];
      setSessions(currentSessions);
      setActiveSessionId(targetSessionId);
      activeSessionIdRef.current = targetSessionId;

      try {
        setDoc(doc(db, "sessions", targetSessionId), newSessionInfo);
      } catch (err) {}
    }

    const activeLocalSession = currentSessions.find((s) => s.id === targetSessionId);
    if (!activeLocalSession || !targetSessionId) return;

    const historySnapshot = [...(activeLocalSession.messages || [])];
    const resolvedTitle =
      activeLocalSession.title === "Yeni Sohbet"
        ? text.trim().slice(0, 30) + (text.trim().length > 30 ? "..." : "")
        : activeLocalSession.title || "Sohbet";

    const updatedMessages = [...historySnapshot, userMsg];

    setSessions((prev) =>
      prev.map((s) =>
        s.id === targetSessionId
          ? {
              ...s,
              messages: updatedMessages,
              updatedAt: new Date(),
              title: resolvedTitle,
            }
          : s,
      ),
    );

    setInput("");
    setSelectedImage(null);
    setError(null);

    const modelMsgId = (Date.now() + 1).toString();
    const abortController = new AbortController();
    if (jobAbortControllersRef.current[targetSessionId]) {
      jobAbortControllersRef.current[targetSessionId].abort();
    }
    jobAbortControllersRef.current[targetSessionId] = abortController;

    setActiveJobs((prev) => ({
      ...prev,
      [targetSessionId!]: {
        sessionId: targetSessionId!,
        messageId: modelMsgId,
        text: "",
        sources: [],
        status: "thinking",
        startedAt: Date.now(),
      },
    }));

    const clearJob = () => {
      delete jobAbortControllersRef.current[targetSessionId!];
      setActiveJobs((prev) => {
        if (!prev[targetSessionId!]) return prev;
        const next = { ...prev };
        delete next[targetSessionId!];
        return next;
      });
    };

    try {
      // Persist user message and session metadata asynchronously so network/Firestore latency never delays AI responses
      void (async () => {
        try {
          await setDoc(
            doc(
              db,
              "users",
              user.uid,
              "sessions",
              targetSessionId!,
              "messages",
              userMsg.id,
            ),
            cleanForFirestore({
              ...userMsg,
              timestamp: Timestamp.now(),
            }),
          );
        } catch (err) {
          handleFirestoreError(
            err,
            OperationType.WRITE,
            `users/${user.uid}/sessions/${targetSessionId}/messages/${userMsg.id}`,
          );
        }
      })();

      void (async () => {
        try {
          await setDoc(
            doc(db, "users", user.uid, "sessions", targetSessionId!),
            {
              updatedAt: serverTimestamp(),
              title: resolvedTitle,
            },
            { merge: true },
          );
        } catch (err) {
          handleFirestoreError(
            err,
            OperationType.UPDATE,
            `users/${user.uid}/sessions/${targetSessionId}`,
          );
        }
      })();

      void incrementUsage("messages").catch(() => {});

      let locationToPass = currentLocation;
      const isLocationQuery = /neredeyim|nerede|konum|neresi|nereye|yakın|eczane|hava durumu|hastane|kafe|restoran|harita|bölge/i.test(text);
      if (isLocationQuery && !locationToPass && typeof navigator !== "undefined" && navigator.geolocation) {
        try {
          locationToPass = await Promise.race([
            locationService.getCurrentLocation(false),
            new Promise<null>((resolve) => setTimeout(() => resolve(null), 1500)),
          ]);
          if (locationToPass) setCurrentLocation(locationToPass);
        } catch {}
      }

      let finalResponseText = "";
      let finalSources: any[] = [];
      let finalGrounded = false;
      let finalImageUrl: string | undefined = undefined;
      let finalImages: any[] | undefined = undefined;
      let lastSpokenIndex = 0;

      const stream = chatCNRService.sendMessageStream(
        userMsg.text,
        historySnapshot,
        imageToSend || undefined,
        user.name,
        user.email,
        isChatMode,
        user.role,
        user,
        language,
        isDeepMode,
        selectedModel,
        false,
        "standard",
        longChatApiKey,
        rpModeApiKey,
        locationToPass,
        abortController.signal
      );

      if (isAutoSpeak && voiceMode === "fast" && "speechSynthesis" in window) {
        window.speechSynthesis.cancel();
      }

      for await (const chunk of stream) {
        if (!chunk) continue;

        const chunkText = chunk.text || "";
        const chunkSources = chunk.sources || [];
        const chunkGrounded = !!chunk.grounded;
        if (chunk.imageUrl) finalImageUrl = chunk.imageUrl;
        if (chunk.images && chunk.images.length > 0) {
          finalImages = chunk.images;
          if (!finalImageUrl) finalImageUrl = chunk.images[0]?.url;
        }

        finalResponseText = chunkText;
        finalSources = chunkSources;
        finalGrounded = chunkGrounded;

        if (isAutoSpeak && voiceMode === "fast" && "speechSynthesis" in window && activeSessionIdRef.current === targetSessionId) {
          const sentenceRegex = /([.?!:])\s/g;
          let match;
          let sentenceEnd = -1;
          while ((match = sentenceRegex.exec(finalResponseText)) !== null) {
            sentenceEnd = match.index + match[1].length;
          }
          if (sentenceEnd > lastSpokenIndex) {
            const sentence = finalResponseText.slice(lastSpokenIndex, sentenceEnd).trim();
            if (sentence) {
              const utterance = new SpeechSynthesisUtterance(sentence);
              const voiceLangMap: Record<string, string> = {
                tr: "tr-TR", en: "en-US", es: "es-ES", de: "de-DE", fr: "fr-FR", it: "it-IT", ru: "ru-RU"
              };
              utterance.lang = voiceLangMap[language] || "tr-TR";
              window.speechSynthesis.speak(utterance);
              lastSpokenIndex = sentenceEnd;
            }
          }
        }

        setActiveJobs((prev) => {
          const existing = prev[targetSessionId!];
          if (!existing) return prev;
          return {
            ...prev,
            [targetSessionId!]: {
              ...existing,
              text: chunkText || existing.text,
              sources: finalSources,
              grounded: finalGrounded,
              imageUrl: finalImageUrl,
              images: finalImages,
              status: chunkText.trim() || (finalImages && finalImages.length > 0) ? "streaming" : existing.status,
            },
          };
        });
      }

      if (!finalResponseText.trim() && !(finalImages && finalImages.length > 0)) {
        throw new Error(
          "Yapay zeka şu an yanıt veremiyor. Sunucu boş bir yanıt döndürdü. Lütfen tekrar deneyin.",
        );
      }

      clearJob();

      const finalModelMsg: Message = {
        id: modelMsgId,
        role: "model",
        text: finalResponseText,
        sources: finalSources,
        timestamp: new Date(),
        isDeep: isDeepMode,
        grounded: finalGrounded,
        imageUrl: finalImageUrl,
        images: finalImages,
      };

      setSessions((prev) =>
        prev.map((s) =>
          s.id === targetSessionId
            ? {
                ...s,
                messages: s.messages.some((m) => m.id === modelMsgId)
                  ? s.messages.map((m) => (m.id === modelMsgId ? finalModelMsg : m))
                  : [...(s.messages || []), finalModelMsg],
                updatedAt: new Date(),
              }
            : s,
        ),
      );

      void (async () => {
        try {
          await setDoc(
            doc(
              db,
              "users",
              user.uid,
              "sessions",
              targetSessionId!,
              "messages",
              modelMsgId,
            ),
            cleanForFirestore({
              id: modelMsgId,
              role: "model",
              text: finalResponseText,
              sources: finalSources,
              isDeep: isDeepMode,
              grounded: finalGrounded,
              imageUrl: finalImageUrl,
              images: finalImages,
              timestamp: Timestamp.now(),
            }),
          );
        } catch (err) {
          handleFirestoreError(
            err,
            OperationType.WRITE,
            `users/${user.uid}/sessions/${targetSessionId}/messages/${modelMsgId}`,
          );
        }
      })();

      // Background completion notification if user switched chat or tab/window
      const switchedSession = targetSessionId !== activeSessionIdRef.current;
      const tabHidden = typeof document !== "undefined" && document.visibilityState === "hidden";
      if (switchedSession || tabHidden) {
        setUnreadCompletedSessions((prev) => ({ ...prev, [targetSessionId!]: true }));
        const previewSnippet = finalResponseText.replace(/\s+/g, " ").trim().slice(0, 110);
        setCompletionBanner({
          sessionId: targetSessionId,
          title: resolvedTitle,
          preview: previewSnippet,
        });
        notificationService.showLocalNotification(
          language === "tr" ? `CNR — Yanıt Hazır (${resolvedTitle})` : `CNR — Response Ready (${resolvedTitle})`,
          {
            body: previewSnippet || (language === "tr" ? "Yanıt tamamlandı, görüntülemek için tıklayın." : "Response complete, click to view."),
            tag: `cnr-job-${targetSessionId}`,
            onClick: () => {
              setWorkspaceMode("chat");
              setActiveSessionId(targetSessionId!);
              setCompletionBanner(null);
            },
          }
        );
      }

      // Background Preference Learning
      const currentMessagesCount = historySnapshot.length + 2;
      if (currentMessagesCount > 0 && currentMessagesCount % 2 === 0) {
        (async () => {
          try {
            const combinedHistory = [
              ...historySnapshot,
              userMsg,
              finalModelMsg,
            ];
            const res = await fetch("/api/analyze-preferences", {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({
                history: combinedHistory,
                currentBio: user.bio,
                currentInterests: user.interests,
                userApiKey: (() => { try { return localStorage.getItem("CHAT_CNR_USER_API_KEY"); } catch { return null; } })(),
              }),
            });
            if (res.ok) {
              const result = await res.json();
              if (result.bio || result.interests) {
                const updates: any = {};
                if (result.bio && result.bio !== user.bio)
                  updates.bio = result.bio;
                if (result.interests && Array.isArray(result.interests))
                  updates.interests = result.interests;

                if (Object.keys(updates).length > 0) {
                  await profileService.updateProfile(user.uid, updates);
                  setUser((prev: any) => ({ ...prev, ...updates }));
                }
              }
            }
          } catch (err) {
            console.warn("Background profile learning failed", err);
          }
        })();
      }

      if (isAutoSpeak && activeSessionIdRef.current === targetSessionId) {
        if (voiceMode === "fast") {
          if ("speechSynthesis" in window) {
            const remaining = finalResponseText.slice(lastSpokenIndex).trim();
            if (remaining) {
              const utterance = new SpeechSynthesisUtterance(remaining);
              const voiceLangMap: Record<string, string> = {
                tr: "tr-TR", en: "en-US", es: "es-ES", de: "de-DE", fr: "fr-FR", it: "it-IT", ru: "ru-RU"
              };
              utterance.lang = voiceLangMap[language] || "tr-TR";
              window.speechSynthesis.speak(utterance);
            }
          }
        } else {
          try {
            const audioBase64 = await chatCNRService.textToSpeech(
              finalResponseText,
              language,
            );
            if (audioBase64) {
              playPCM(audioBase64);
            } else {
              throw new Error("TTS fallback");
            }
          } catch {
            if ("speechSynthesis" in window) {
              window.speechSynthesis.cancel();
              const utterance = new SpeechSynthesisUtterance(finalResponseText);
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
              window.speechSynthesis.speak(utterance);
            }
          }
        }
      }
    } catch (err: any) {
      clearJob();
      if (err?.name === "AbortError") {
        return;
      }

      let errorMessage = err.message || "Bilinmeyen hata";
      let errorType = "";
      try {
        if (errorMessage.includes("{")) {
          const jsonStr = errorMessage.substring(errorMessage.indexOf("{"));
          const parsed = JSON.parse(jsonStr);
          if (parsed.error?.message) errorMessage = parsed.error.message;
          else if (parsed.error && typeof parsed.error === "string")
            errorMessage = parsed.error;
          if (parsed.errorType) errorType = parsed.errorType;
        }
      } catch {}

      if (
        errorType === "QUOTA_EXCEEDED" ||
        errorMessage.includes("429") ||
        errorMessage.includes("quota") ||
        errorMessage.includes("RESOURCE_EXHAUSTED")
      ) {
        setError(
          t.quotaExceeded ||
            `Günlük kullanım limitine veya sunucu yoğunluğuna ulaşıldı. Lütfen kısa bir süre sonra tekrar deneyin veya sistem yöneticisi ile iletişime geçin.`,
        );
      } else if (
        errorType === "SERVER_BUSY" ||
        errorMessage.includes("503") ||
        errorMessage.includes("UNAVAILABLE") ||
        errorMessage.toLowerCase().includes("high demand")
      ) {
        setError(
          "Yapay zeka sunucularında geçici yoğunluk yaşanıyor. Lütfen birkaç saniye sonra tekrar deneyin.",
        );
      } else if (errorMessage === "API_KEY_MISSING") {
        setError(
          "Sunucu bağlantısında teknik bir yapılandırma sorunu oluştu. Lütfen sistem yöneticisi ile iletişime geçin.",
        );
      } else if (
        errorType === "API_KEY_INVALID" ||
        errorMessage.includes("API key not valid") ||
        errorMessage.includes("API_KEY_INVALID") ||
        errorMessage === "INVALID_API_KEY_FORMAT" ||
        errorMessage.includes("invalid-api-key") ||
        errorMessage.toLowerCase().includes("invalid key")
      ) {
        setError(
          `Sunucu kimlik doğrulaması sırasında geçici bir sorun oluştu. Lütfen sayfayı yenileyip tekrar deneyin.`,
        );
      } else {
        console.error("Chat Error:", errorMessage);
        setError(
          `Yanıt alınırken bir sorun oluştu: ${errorMessage}. Lütfen bağlantınızı kontrol edip tekrar deneyin.`,
        );
      }
    }
  };

  if (isFounder && workspaceMode === "founder") {
    return (
      <FounderStudio
        user={user}
        theme={theme}
        onExit={() => setWorkspaceMode("chat")}
      />
    );
  }

  return (
    <div
      className={`flex h-[100dvh] overflow-hidden font-['Plus_Jakarta_Sans',sans-serif] transition-colors duration-300 ${
        theme === "dark" ? "cnr-ambient-dark text-zinc-100" : "cnr-ambient-light text-slate-900"
      }`}
    >
      {/* Sidebar */}
      <aside
        className={`fixed inset-y-0 left-0 z-[60] w-[85vw] max-w-[300px] lg:w-[276px] transition-transform duration-300 ease-out lg:relative lg:translate-x-0 backdrop-blur-2xl ${
          isSidebarOpen ? "translate-x-0 shadow-2xl" : "-translate-x-full"
        } ${
          theme === "dark"
            ? "bg-[#0b0e16]/75 border-r border-white/[0.08]"
            : "bg-white/75 border-r border-slate-200/80"
        }`}
      >
        <div className="flex flex-col h-full overflow-hidden pt-[env(safe-area-inset-top,0)] pb-[env(safe-area-inset-bottom,0)]">
          <div className={`px-4 sm:px-5 h-14 sm:h-16 border-b flex items-center justify-between ${theme === "dark" ? "border-white/[0.07]" : "border-slate-200/75"}`}>
            <div className="flex items-center gap-2.5">
              <div className="w-8 h-8 rounded-xl bg-blue-600/90 flex items-center justify-center shrink-0">
                <Cpu size={17} className="text-white" />
              </div>
              <h1 className={`font-bold text-base tracking-tight ${theme === "dark" ? "text-white" : "text-slate-900"}`}>CNR</h1>
            </div>
            <button
              onClick={() => setIsSidebarOpen(false)}
              className={`p-2 rounded-lg transition-colors lg:hidden active:scale-95 ${theme === "dark" ? "hover:bg-white/[0.06] text-zinc-400 hover:text-white" : "hover:bg-slate-100 text-slate-600"}`}
              title="Kapat"
              aria-label="Kapat"
            >
              <X size={18} />
            </button>
          </div>

          <div className="p-3.5 space-y-2">
            <button
              id="new-chat-btn"
              onClick={createNewSession}
              className="w-full flex items-center justify-center gap-2 bg-blue-600 hover:bg-blue-500 text-white py-2.5 px-4 rounded-xl font-semibold transition-colors active:scale-[0.99]"
            >
              <Plus size={17} />
              <span className="text-sm">{t.newChat || (language === 'de' ? "Neuer Chat" : (language === 'tr' ? "Yeni Sohbet" : "New Chat"))}</span>
            </button>

            {isFounder && (
              <button
                type="button"
                onClick={() => {
                  setWorkspaceMode("founder");
                  if (window.innerWidth < 1024) setIsSidebarOpen(false);
                }}
                className={`w-full flex items-center justify-center gap-2 py-2 px-3 rounded-xl border text-xs font-semibold transition-colors ${
                  theme === "dark"
                    ? "bg-amber-500/10 border-amber-500/25 text-amber-400 hover:bg-amber-500/18"
                    : "bg-amber-50/80 border-amber-200 text-amber-800 hover:bg-amber-100/80"
                }`}
              >
                <Terminal size={14} />
                <span>Kod Stüdyosu</span>
              </button>
            )}
          </div>

          <div className="flex-1 overflow-y-auto px-3.5 py-1 custom-scrollbar space-y-5">
            <div className="space-y-1">
              {isSearchActive ? (
                <div className={`flex items-center gap-2 px-3 py-2 rounded-xl border ${theme === "dark" ? "bg-white/[0.04] border-white/[0.08]" : "bg-white/80 border-slate-200"}`}>
                  <Search size={15} className="opacity-50" />
                  <input
                    autoFocus
                    type="text"
                    placeholder={t.searchPlaceholder || (language === 'de' ? "Suchen..." : "Ara...")}
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    className="bg-transparent border-none outline-none text-[13px] w-full"
                  />
                  <button onClick={() => { setIsSearchActive(false); setSearchQuery(""); }}><X size={14} className="opacity-50 hover:opacity-100"/></button>
                </div>
              ) : (
                <button onClick={() => setIsSearchActive(true)} className={`w-full flex items-center gap-2.5 py-2 px-3 rounded-xl text-[13px] font-medium transition-colors border ${theme === "dark" ? "border-white/[0.07] bg-white/[0.03] text-zinc-400 hover:text-zinc-200 hover:border-white/[0.14]" : "border-slate-200/80 bg-white/70 text-slate-600 hover:text-slate-900"}`}>
                  <Search size={14} className="opacity-70" />
                  <span className="truncate">{t.searchChats || (language === 'de' ? "In Chats suchen..." : (language === 'tr' ? "Sohbetlerde ara..." : "Search chats..."))}</span>
                </button>
              )}
            </div>

            {/* PRO Bilgi ve İletişim Kartı */}
            <div className={`p-3 rounded-2xl border transition-colors ${
              theme === "dark"
                ? "bg-amber-500/[0.06] border-amber-500/20 text-zinc-200"
                : "bg-amber-50/75 border-amber-200/80 text-slate-800"
            }`}>
              <div className="flex items-center justify-between gap-2 mb-1.5">
                <div className="flex items-center gap-1.5">
                  <Crown size={14} className="text-amber-500 shrink-0" />
                  <span className="text-xs font-semibold text-amber-500">
                    {user?.isPro ? (t.proCardTitleActive || "CNR PRO Aktif") : (t.proCardTitleInactive || "CNR PRO")}
                  </span>
                </div>
                {user?.isPro && (
                  <span className="text-[11px] font-medium text-amber-500">
                    {t.proActiveBadge || "Aktif"}
                  </span>
                )}
              </div>

              <p className={`text-[11px] leading-relaxed mb-2.5 ${theme === "dark" ? "text-zinc-400" : "text-slate-600"}`}>
                {user?.isPro ? (
                  <>{t.proCardDescActive || "Üyeliğinizi yenilemek veya destek almak için iletişime geçebilirsiniz:"}</>
                ) : (
                  <>{t.proCardDescInactive || "CNR PRO erişimi için dorukaliarslan20@gmail.com adresiyle iletişime geçebilirsiniz."}</>
                )}
              </p>

              <a
                href="https://mail.google.com/mail/?view=cm&fs=1&to=dorukaliarslan20@gmail.com&su=CNR%20Pro%20%C3%9Cyelik%20Talebi&body=Merhaba,%20CNR%20Pro%20%C3%BCyeli%C4%9Fi%20almak%20istiyorum."
                target="_blank"
                rel="noopener noreferrer"
                className="w-full flex items-center justify-center gap-1.5 py-1.5 px-3 rounded-xl text-xs font-semibold transition-colors bg-amber-500 hover:bg-amber-400 text-zinc-950"
              >
                <Mail size={13} />
                <span>{t.writeWithGmail || "Gmail ile Yaz"}</span>
                <ExternalLink size={11} className="opacity-70 ml-auto" />
              </a>
            </div>

            <div className="space-y-1">
              <div className={`text-[11px] font-semibold mb-2 px-2 flex items-center justify-between ${theme === "dark" ? "text-zinc-500" : "text-slate-500"}`}>
                <span>{t.sessions || "Oturumlar"}</span>
                <span className="tabular-nums text-[11px] opacity-80">{sessions.filter(s => s && s.id).length}</span>
              </div>
              <div className="space-y-1">
                <AnimatePresence mode="popLayout">
                  {sessions
                    .filter((s) => s && s.id)
                    .filter((s) => !searchQuery || (s.title && s.title.toLowerCase().includes(searchQuery.toLowerCase())))
                    .filter((s) => !imageFilter || (s.messages && s.messages.some(m => !!m.imageUrl || (m.images && m.images.length > 0))))
                    .map((session) => {
                      const isSessionRunning = !!activeJobs[session.id];
                      const hasUnread = !!unreadCompletedSessions[session.id];
                      return (
                      <motion.div
                        key={session.id}
                        initial={{ opacity: 0, y: 4 }}
                        animate={{ opacity: 1, y: 0 }}
                        exit={{ opacity: 0, scale: 0.96 }}
                        transition={{ duration: 0.15 }}
                        onClick={() => {
                          setActiveSessionId(session.id);
                          setCompletionBanner((prev) => (prev?.sessionId === session.id ? null : prev));
                          if (window.innerWidth < 1024) setIsSidebarOpen(false);
                        }}
                        className={`group relative flex items-center gap-2.5 px-3 py-2.5 rounded-xl cursor-pointer transition-colors border ${
                          activeSessionId === session.id
                            ? theme === "dark"
                              ? "bg-white/[0.08] border-white/[0.12] text-white"
                              : "bg-blue-50/90 border-blue-200 text-blue-900"
                            : theme === "dark"
                              ? "border-transparent hover:bg-white/[0.04] text-zinc-400 hover:text-zinc-200"
                              : "border-transparent hover:bg-slate-100/80 text-slate-600 hover:text-slate-900"
                        }`}
                      >
                        {isSessionRunning ? (
                          <Loader2 size={15} className="flex-shrink-0 text-blue-500 animate-spin" />
                        ) : (
                          <MessageSquare size={15} className={`flex-shrink-0 ${activeSessionId === session.id ? "text-blue-500" : "opacity-50"}`} />
                        )}
                        <span className="flex-1 text-[13px] font-medium truncate pr-6">
                          {session.title}
                        </span>
                        {hasUnread && !isSessionRunning && (
                          <span className="w-2 h-2 rounded-full bg-blue-500 shrink-0" />
                        )}
                        <button
                          onClick={(e) => {
                            e.stopPropagation();
                            setDeletingSessionId(session.id);
                          }}
                          className={`absolute right-2 p-1 rounded-md opacity-80 lg:opacity-0 lg:group-hover:opacity-100 transition-opacity ${
                            theme === "dark"
                              ? "hover:bg-red-500/20 text-zinc-400 hover:text-red-400"
                              : "hover:bg-red-50 text-slate-400 hover:text-red-600"
                          }`}
                          title={t.delete || (language === 'de' ? "Löschen" : "Sil")}
                        >
                          <Trash2 size={12} />
                        </button>
                      </motion.div>
                      );
                    })}
                </AnimatePresence>
              </div>
            </div>
          </div>

          {/* User Profile Section */}
          <div className={`p-3.5 border-t ${theme === "dark" ? "border-white/[0.07] bg-black/20" : "border-slate-200/75 bg-slate-50/60"}`}>
            <button
              onClick={() => setIsProfileOpen(true)}
              className={`w-full flex items-center justify-between p-2.5 rounded-xl transition-colors ${theme === "dark" ? "hover:bg-white/[0.05] border border-transparent hover:border-white/[0.08]" : "hover:bg-white border border-transparent hover:border-slate-200"}`}
            >
              <div className="flex items-center gap-2.5">
                <div className={`w-8 h-8 rounded-lg flex items-center justify-center overflow-hidden border ${theme === "dark" ? "bg-white/[0.06] border-white/[0.08] text-zinc-300" : "bg-white border-slate-200 text-slate-600"}`}>
                  {user?.photoUrl ? <img src={user.photoUrl} alt="User" className="w-full h-full object-cover" /> : <User size={15} />}
                </div>
                <div className="flex flex-col items-start min-w-0">
                  <p className={`text-xs font-semibold truncate max-w-[130px] ${theme === "dark" ? "text-zinc-100" : "text-slate-900"}`}>
                    {user?.name || (language === 'de' ? "Benutzer" : (language === 'tr' ? "Kullanıcı" : "User"))}
                  </p>
                  <p className="text-[11px] text-zinc-500">
                    {t.profile || "Profil Ayarları"}
                  </p>
                </div>
              </div>
              <Settings size={15} className="text-zinc-500" />
            </button>
            <div className={`mt-2 pt-2 border-t flex items-center justify-between px-2 text-[11px] ${theme === "dark" ? "border-white/[0.06] text-zinc-500" : "border-slate-200/75 text-slate-500"}`}>
              <span className="flex items-center gap-1.5 font-mono tabular-nums">
                <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 inline-block"></span>
                v{APP_VERSION}
              </span>
              <button
                onClick={() => setIsSettingsOpen(true)}
                className="hover:text-blue-400 transition-colors font-medium"
              >
                {t.liveRelease || "Canlı Sürüm"}
              </button>
            </div>
          </div>
        </div>
      </aside>

      {/* Main Content Split Container */}
      <div
        className={`flex-1 flex min-w-0 relative overflow-hidden bg-transparent transition-shadow duration-700 ${
          edgeGlow ? "ring-1 ring-inset ring-amber-400/35 shadow-[inset_0_0_48px_rgba(245,158,11,0.12)]" : ""
        }`}
      >
        {/* Chat Area */}
        <div className="flex-1 flex flex-col min-w-0 relative z-10 bg-transparent">
          {/* Mobile Overlay */}
          {isSidebarOpen && (
            <div
              className="fixed inset-0 bg-black/55 backdrop-blur-xs z-[55] lg:hidden"
              onClick={() => setIsSidebarOpen(false)}
            />
          )}

          {/* Offline Indicator */}
          <OfflineIndicator theme={theme} language={language} />

          {/* Header */}
          <header className={`h-14 sm:h-16 flex items-center justify-between px-3 sm:px-6 sticky top-0 z-40 border-b transition-colors pt-[env(safe-area-inset-top,0)] backdrop-blur-2xl ${
            theme === "dark"
              ? "bg-[#0b0e16]/70 border-white/[0.08] text-zinc-100"
              : "bg-white/70 border-slate-200/80 text-slate-900"
          }`}>
            <div className="flex items-center gap-2.5 sm:gap-3 min-w-0">
              <button
                onClick={() => setIsSidebarOpen(true)}
                className={`p-2 rounded-lg transition-colors flex-shrink-0 lg:hidden ${
                  theme === "dark" ? "text-zinc-300 hover:bg-white/[0.06]" : "text-slate-600 hover:bg-slate-100"
                }`}
                aria-label="Menüyü Aç"
              >
                <Menu size={19} />
              </button>

              <div className="flex items-center gap-2 min-w-0">
                <span className="lg:hidden font-bold text-sm tracking-tight">CNR</span>
                <span className={`hidden lg:inline-block text-sm font-semibold truncate max-w-[260px] ${theme === "dark" ? "text-zinc-200" : "text-slate-800"}`}>
                  {activeSession?.title || "Yeni Sohbet"}
                </span>
              </div>

              {/* Active Model Selector */}
              <div className="relative">
                <button
                  type="button"
                  onClick={() => setIsModelDropdownOpen(!isModelDropdownOpen)}
                  className={`flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl border text-xs font-semibold transition-colors ${
                    theme === "dark"
                      ? "bg-white/[0.05] border-white/[0.08] text-zinc-200 hover:border-white/[0.16]"
                      : "bg-white/80 border-slate-200/90 text-slate-700 hover:border-slate-300"
                  }`}
                >
                  <Zap size={12} className="text-blue-500" />
                  <span>{selectedModel === "cnr" ? "CNR" : selectedModel === "cnr-pro" ? "CNR PRO" : "CNR APEX"}</span>
                </button>
                {isModelDropdownOpen && (
                  <div
                    className={`absolute left-0 mt-1.5 w-60 rounded-2xl border p-1.5 shadow-2xl z-50 backdrop-blur-2xl ${
                      theme === "dark" ? "bg-[#10141f]/95 border-white/[0.09] text-zinc-100" : "bg-white/95 border-slate-200/90 text-slate-900"
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() => {
                        setSelectedModel("cnr");
                        setIsModelDropdownOpen(false);
                      }}
                      className={`w-full text-left px-3 py-2 rounded-xl text-xs flex items-center justify-between transition-colors ${
                        selectedModel === "cnr"
                          ? "bg-blue-600/15 text-blue-400 font-semibold"
                          : theme === "dark" ? "hover:bg-white/[0.06] text-zinc-300" : "hover:bg-slate-100 text-slate-700"
                      }`}
                    >
                      <div>
                        <div>CNR</div>
                        <div className="text-[11px] opacity-65 font-normal">Günlük hız ve dengeli yanıtlar</div>
                      </div>
                      {selectedModel === "cnr" && <Check size={13} />}
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        const wasPro = selectedModel === "cnr-pro";
                        setSelectedModel("cnr-pro");
                        setIsModelDropdownOpen(false);
                        if (!wasPro) {
                          triggerProTransition(true);
                        }
                      }}
                      className={`w-full text-left px-3 py-2 rounded-xl text-xs flex items-center justify-between transition-colors ${
                        selectedModel === "cnr-pro"
                          ? "bg-amber-500/15 text-amber-400 font-semibold"
                          : theme === "dark" ? "hover:bg-white/[0.06] text-zinc-300" : "hover:bg-slate-100 text-slate-700"
                      }`}
                    >
                      <div>
                        <div>CNR PRO</div>
                        <div className="text-[11px] opacity-65 font-normal">Derin analiz ve akıl yürütme</div>
                      </div>
                      {selectedModel === "cnr-pro" && <Check size={13} />}
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setSelectedModel("cnr-apex");
                        setIsModelDropdownOpen(false);
                      }}
                      className={`w-full text-left px-3 py-2 rounded-xl text-xs flex items-center justify-between transition-colors ${
                        selectedModel === "cnr-apex"
                          ? "bg-amber-500/15 text-amber-400 font-semibold"
                          : theme === "dark" ? "hover:bg-white/[0.06] text-zinc-300" : "hover:bg-slate-100 text-slate-700"
                      }`}
                    >
                      <div>
                        <div>CNR APEX</div>
                        <div className="text-[11px] opacity-65 font-normal">Özel anahtar · Gelişmiş mühendislik</div>
                      </div>
                      {selectedModel === "cnr-apex" && <Check size={13} />}
                    </button>
                  </div>
                )}
              </div>
            </div>

            <div className="flex items-center gap-1 sm:gap-1.5 relative z-50">
              <PWAInstallButton
                theme={theme}
                language={language}
                compact
              />
              {isFounder && (
                <button
                  type="button"
                  onClick={() => setWorkspaceMode("founder")}
                  className="hidden sm:flex items-center gap-1.5 px-2.5 h-8 rounded-xl bg-amber-500/12 hover:bg-amber-500/20 border border-amber-500/25 text-amber-400 text-xs font-semibold transition-colors whitespace-nowrap shrink-0"
                  title="Kurucu Kodlama Stüdyosu (CNR APEX)"
                >
                  <Terminal size={13} />
                  <span>Kod Stüdyosu</span>
                </button>
              )}
              {user?.role === 'admin' && (
                <button
                  onClick={() => setIsAdminPanelOpen(true)}
                  className={`w-8 h-8 sm:w-9 sm:h-9 rounded-lg flex items-center justify-center transition-colors ${
                    theme === "dark" ? "text-zinc-400 hover:bg-zinc-800 hover:text-zinc-100" : "text-zinc-600 hover:bg-zinc-100 hover:text-zinc-900"
                  }`}
                  title={t.userList || "Kişiler"}
                >
                  <Users size={16} />
                </button>
              )}
              {activeSession && (
                <button
                  onClick={async () => {
                    try {
                      let msgs = activeSession.messages || [];
                      if (!msgs.length) {
                        try {
                          const q = query(
                            collection(db, "users", user.uid, "sessions", activeSession.id, "messages"),
                            orderBy("timestamp", "asc")
                          );
                          const snap = await getDocs(q);
                          msgs = snap.docs.map(d => ({ id: d.id, ...d.data() })) as any;
                        } catch (e) {
                          console.warn("Could not fetch messages for share:", e);
                        }
                      }

                      const cleanMessages = msgs.map(m => ({
                        id: m.id || String(Date.now()) + Math.random().toString(36).substring(7),
                        role: (m as any).role || (m as any).sender || "user",
                        text: m.text || "",
                        timestamp: m.timestamp instanceof Date 
                          ? m.timestamp.toISOString() 
                          : (typeof m.timestamp === 'object' && (m.timestamp as any)?.toDate 
                              ? (m.timestamp as any).toDate().toISOString() 
                              : String(m.timestamp || new Date().toISOString())),
                        imageUrl: m.imageUrl || null,
                        images: m.images || [],
                        sources: m.sources || [],
                        grounded: !!m.grounded
                      }));

                      await setDoc(doc(db, "shared_sessions", activeSession.id), {
                        id: activeSession.id,
                        title: activeSession.title || "Sohbet",
                        creatorEmail: user?.email || "",
                        creatorName: user?.name || "Kullanıcı",
                        createdAt: serverTimestamp(),
                        messages: cleanMessages
                      });

                      const shareUrl = `${window.location.origin}/?shareId=${activeSession.id}`;
                      setShareDialogUrl(shareUrl);
                    } catch (err: any) {
                      console.error("Share error:", err);
                      alert(language === 'de' ? "Freigabe fehlgeschlagen: " + err.message : (language === 'tr' ? "Paylaşım başarısız oldu: " + err.message : "Share failed: " + err.message));
                    }
                  }}
                  className={`w-8 h-8 sm:w-9 sm:h-9 rounded-lg flex items-center justify-center transition-colors ${
                    theme === "dark" ? "text-zinc-400 hover:bg-zinc-800 hover:text-blue-400" : "text-zinc-600 hover:bg-zinc-100 hover:text-blue-600"
                  }`}
                  title={t.shareChat || (language === 'de' ? "Teilen" : (language === 'tr' ? "Paylaş" : "Share"))}
                >
                  <Share2 size={16} />
                </button>
              )}

              <button
                onClick={() => setIsAutoSpeak(!isAutoSpeak)}
                className={`w-8 h-8 sm:w-9 sm:h-9 rounded-lg flex items-center justify-center transition-colors shrink-0 ${
                  isAutoSpeak 
                    ? "bg-blue-500/15 text-blue-400" 
                    : theme === "dark" 
                      ? "text-zinc-400 hover:bg-zinc-800 hover:text-zinc-100" 
                      : "text-zinc-600 hover:bg-zinc-100 hover:text-zinc-900"
                }`}
                title={isAutoSpeak ? t.voiceResponseOn : t.voiceResponseOff}
              >
                {isAutoSpeak ? <Volume2 size={16} /> : <VolumeX size={16} />}
              </button>
              <button
                id="header-notification-bell-btn"
                onClick={() => setIsNotificationCenterOpen(true)}
                className={`w-8 h-8 sm:w-9 sm:h-9 rounded-lg flex items-center justify-center transition-colors relative shrink-0 ${
                  theme === "dark" ? "text-zinc-400 hover:bg-zinc-800 hover:text-zinc-100" : "text-zinc-600 hover:bg-zinc-100 hover:text-zinc-900"
                }`}
                title={t.notifications || "Bildirimler"}
              >
                <Bell size={16} />
                {broadcastNotifications.length > 0 && (
                  <span className="absolute top-1.5 right-1.5 w-1.5 h-1.5 rounded-full bg-amber-500" />
                )}
              </button>
              <button
                onClick={() => setIsSettingsOpen(true)}
                className={`w-8 h-8 sm:w-9 sm:h-9 rounded-lg flex items-center justify-center transition-colors shrink-0 ${
                  theme === "dark" ? "text-zinc-400 hover:bg-zinc-800 hover:text-zinc-100" : "text-zinc-600 hover:bg-zinc-100 hover:text-zinc-900"
                }`}
                title={t.settings}
              >
                <Settings size={16} />
              </button>
            </div>
          </header>

          {/* Messages Area */}
          <main className={`overflow-y-auto custom-scrollbar relative z-10 px-3 sm:px-6 md:px-8 ${(!activeSession || (activeSession.messages && activeSession.messages.length === 0)) ? "flex-1 flex flex-col justify-center py-6 sm:py-10" : "flex-1 py-4 sm:py-6 space-y-4"} bg-transparent`}>
            <div className="max-w-3xl mx-auto w-full">
              {completionBanner && completionBanner.sessionId !== activeSessionId && (
                <div className="mb-4 p-3 rounded-xl border border-blue-500/30 bg-blue-500/10 flex items-center justify-between gap-3">
                  <div className="min-w-0">
                    <p className="text-xs font-bold text-blue-400 truncate">
                      {language === "tr" ? `Arka plan yanıtı hazır: ${completionBanner.title}` : `Background response ready: ${completionBanner.title}`}
                    </p>
                    <p className="text-[11px] text-zinc-400 truncate">{completionBanner.preview}</p>
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    <button
                      type="button"
                      onClick={() => {
                        setActiveSessionId(completionBanner.sessionId);
                        setCompletionBanner(null);
                      }}
                      className="px-3 py-1.5 rounded-lg bg-blue-600 hover:bg-blue-500 text-white text-xs font-bold transition-colors"
                    >
                      {language === "tr" ? "Sohbete Git" : "Open Chat"}
                    </button>
                    <button
                      type="button"
                      onClick={() => setCompletionBanner(null)}
                      className="p-1 text-zinc-400 hover:text-white"
                    >
                      <X size={14} />
                    </button>
                  </div>
                </div>
              )}

              {(!activeSession || (activeSession.messages && activeSession.messages.length === 0)) && !activeSessionJob && (
                <motion.div initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.3 }} className="flex flex-col w-full space-y-6">
                  <div className="space-y-2">
                    <h1 className="text-2xl sm:text-4xl font-bold tracking-tight [text-wrap:balance]">
                      <span className={theme === "dark" ? "text-white" : "text-zinc-900"}>
                        {t.welcomeHello || "Merhaba"}{user?.name ? `, ${user.name.split(' ')[0]}` : ''}
                      </span>
                    </h1>
                    <p className={`text-sm sm:text-base ${theme === "dark" ? "text-zinc-400" : "text-zinc-600"}`}>
                      {t.welcomeWhereToStart || "Nereden başlayalım?"}
                    </p>
                  </div>

                  {/* Executive 2x2 Action Starter Grid */}
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <button
                      type="button"
                      onClick={() => {
                        setInput(language === "tr" ? "İstanbul Boğazı gün batımı fotoğrafı göster" : "Show me photos of the Bosphorus sunset");
                        textareaRef.current?.focus();
                      }}
                      className={`group text-left p-4 rounded-2xl border backdrop-blur-xl transition-colors flex items-start justify-between gap-3 ${
                        theme === "dark"
                          ? "bg-[#111520]/70 border-white/[0.08] hover:border-white/[0.16] hover:bg-[#151a28]/80"
                          : "bg-white/75 border-slate-200/80 hover:border-slate-300 shadow-2xs"
                      }`}
                    >
                      <div className="space-y-1">
                        <div className="flex items-center gap-2 text-sm font-semibold">
                          <ImageIcon size={16} className="text-amber-500" />
                          <span>{t.welcomeCard1Title || "Google ile Görsel Bul"}</span>
                        </div>
                        <p className={`text-xs leading-relaxed ${theme === "dark" ? "text-zinc-400" : "text-slate-600"}`}>
                          {t.welcomeCard1Desc || "Sohbette istediğiniz görseli sorun, uygun sonuçları anında görelim."}
                        </p>
                      </div>
                      <ArrowUpRight size={15} className="text-zinc-500 group-hover:text-zinc-300 shrink-0 mt-0.5" />
                    </button>

                    <button
                      type="button"
                      onClick={() => {
                        setInput(language === "tr" ? "Kodumu analiz et ve performansını iyileştir: " : "Analyze my code and optimize its performance: ");
                        textareaRef.current?.focus();
                      }}
                      className={`group text-left p-4 rounded-2xl border backdrop-blur-xl transition-colors flex items-start justify-between gap-3 ${
                        theme === "dark"
                          ? "bg-[#111520]/70 border-white/[0.08] hover:border-white/[0.16] hover:bg-[#151a28]/80"
                          : "bg-white/75 border-slate-200/80 hover:border-slate-300 shadow-2xs"
                      }`}
                    >
                      <div className="space-y-1">
                        <div className="flex items-center gap-2 text-sm font-semibold">
                          <Code2 size={16} className="text-blue-500" />
                          <span>{t.welcomeCard2Title || "Kod Analizi"}</span>
                        </div>
                        <p className={`text-xs leading-relaxed ${theme === "dark" ? "text-zinc-400" : "text-slate-600"}`}>
                          {t.welcomeCard2Desc || "Kod bloklarını inceleyin, hataları ayıklayın ve sadeleştirin."}
                        </p>
                      </div>
                      <ArrowUpRight size={15} className="text-zinc-500 group-hover:text-zinc-300 shrink-0 mt-0.5" />
                    </button>

                    <button
                      type="button"
                      onClick={() => {
                        setIsDeepMode(true);
                        textareaRef.current?.focus();
                      }}
                      className={`group text-left p-4 rounded-2xl border backdrop-blur-xl transition-colors flex items-start justify-between gap-3 ${
                        theme === "dark"
                          ? "bg-[#111520]/70 border-white/[0.08] hover:border-white/[0.16] hover:bg-[#151a28]/80"
                          : "bg-white/75 border-slate-200/80 hover:border-slate-300 shadow-2xs"
                      }`}
                    >
                      <div className="space-y-1">
                        <div className="flex items-center gap-2 text-sm font-semibold">
                          <Brain size={16} className="text-indigo-400" />
                          <span>{t.deepMode || "Derin Araştırma"}</span>
                        </div>
                        <p className={`text-xs leading-relaxed ${theme === "dark" ? "text-zinc-400" : "text-slate-600"}`}>
                          {t.deepModeDesc || "Karmaşık sorular için çok adımlı analiz modunu etkinleştirir."}
                        </p>
                      </div>
                      <ArrowUpRight size={15} className="text-zinc-500 group-hover:text-zinc-300 shrink-0 mt-0.5" />
                    </button>

                    <button
                      type="button"
                      onClick={() => {
                        setInput(language === "tr" ? "Bugünkü güncel teknoloji ve ekonomi gelişmelerini özetle" : "Summarize today's latest technology and market news");
                        textareaRef.current?.focus();
                      }}
                      className={`group text-left p-4 rounded-2xl border backdrop-blur-xl transition-colors flex items-start justify-between gap-3 ${
                        theme === "dark"
                          ? "bg-[#111520]/70 border-white/[0.08] hover:border-white/[0.16] hover:bg-[#151a28]/80"
                          : "bg-white/75 border-slate-200/80 hover:border-slate-300 shadow-2xs"
                      }`}
                    >
                      <div className="space-y-1">
                        <div className="flex items-center gap-2 text-sm font-semibold">
                          <Globe size={16} className="text-emerald-500" />
                          <span>{t.welcomeCard4Title || "Canlı Web Bilgisi"}</span>
                        </div>
                        <p className={`text-xs leading-relaxed ${theme === "dark" ? "text-zinc-400" : "text-slate-600"}`}>
                          {t.welcomeCard4Desc || "Güncel web kaynaklarını doğrudan sohbette doğrulanmış bağlantılarla okuyun."}
                        </p>
                      </div>
                      <ArrowUpRight size={15} className="text-zinc-500 group-hover:text-zinc-300 shrink-0 mt-0.5" />
                    </button>
                  </div>

                  {/* Compact PRO Strip */}
                  <div
                    className={`px-4 py-3 rounded-2xl border backdrop-blur-xl flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 ${
                      theme === "dark"
                        ? "bg-[#111520]/70 border-white/[0.08] text-zinc-300"
                        : "bg-amber-50/75 border-amber-200/80 text-slate-800"
                    }`}
                  >
                    <div className="flex items-center gap-3">
                      <Crown size={16} className="text-amber-500 shrink-0" />
                      <p className="text-xs leading-relaxed">
                        <span className="font-semibold text-amber-500 mr-1.5">CNR PRO:</span>
                        {user?.isPro
                          ? (t.proActiveRenewalNotice || "Üyeliğiniz aktif.")
                          : (t.proMembershipNotice || "PRO erişimi için dorukaliarslan20@gmail.com adresiyle iletişime geçebilirsiniz.")}
                      </p>
                    </div>
                    <a
                      href="https://mail.google.com/mail/?view=cm&fs=1&to=dorukaliarslan20@gmail.com&su=CNR%20Pro%20%C3%9Cyelik%20Talebi&body=Merhaba,%20CNR%20Pro%20%C3%BCyeli%C4%9Fi%20almak%20istiyorum."
                      target="_blank"
                      rel="noopener noreferrer"
                      className="w-full sm:w-auto shrink-0 flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold bg-amber-500 hover:bg-amber-400 text-zinc-950 transition-colors"
                    >
                      <Mail size={13} />
                      <span>{t.writeWithGmail || "Gmail ile Yaz"}</span>
                    </a>
                  </div>
                </motion.div>
              )}

              {activeSession && activeSession.messages && activeSession.messages.length > 0 && (
                <div className="space-y-2">
                  <AnimatePresence mode="popLayout">
                    {activeSession.messages.map((msg) => (
                      <MessageItem
                        key={msg.id}
                        message={msg}
                        themeColor="blue"
                        appearance={theme}
                        language={language}
                        onFeedback={handleFeedback}
                      />
                    ))}
                  </AnimatePresence>
                </div>
              )}

              {activeSessionJob && (activeSessionJob.status === "thinking" && !activeSessionJob.text && !(activeSessionJob.images && activeSessionJob.images.length > 0)) && (
                <div className="flex items-center gap-3 py-4 px-2 text-xs text-zinc-400">
                  <div className="w-7 h-7 rounded-lg bg-zinc-900 border border-zinc-800 flex items-center justify-center">
                    <Loader2 size={14} className="text-blue-500 animate-spin" />
                  </div>
                  <span className="font-medium">
                    {language === "tr" ? "CNR düşünüyor ve web verilerini tarıyor..." : "CNR is thinking and checking live web sources..."}
                  </span>
                </div>
              )}

              {activeSessionJob && (activeSessionJob.text || (activeSessionJob.images && activeSessionJob.images.length > 0)) && (
                <MessageItem
                  key={activeSessionJob.messageId}
                  message={{
                    id: activeSessionJob.messageId,
                    role: "model",
                    text: activeSessionJob.text,
                    sources: activeSessionJob.sources,
                    imageUrl: activeSessionJob.imageUrl,
                    images: activeSessionJob.images,
                    grounded: activeSessionJob.grounded,
                    isDeep: isDeepMode,
                    timestamp: new Date(),
                  }}
                  themeColor="blue"
                  appearance={theme}
                  isStreaming={true}
                  language={language}
                />
              )}

              {error && (
                <motion.div
                  initial={{ opacity: 0, y: 10 }}
                  animate={{ opacity: 1, y: 0 }}
                  className={`mt-6 p-4 rounded-2xl flex flex-col items-center gap-3 border backdrop-blur-xl ${theme === "dark" ? "bg-red-500/[0.08] border-red-500/25 text-red-400" : "bg-red-50/90 border-red-200 text-red-600"}`}
                >
                  <div className="flex items-center gap-3 text-sm font-medium w-full">
                    <AlertTriangle size={18} className="shrink-0" />
                    <div className="flex-1">
                      <p className="font-semibold text-xs mb-0.5">
                        {t.errorNotification}
                      </p>
                      <span className="text-xs opacity-90">{error}</span>
                    </div>
                  </div>
                  <button
                    onClick={() => {
                      setError(null);
                      handleSend(undefined, lastSentMessageRef.current);
                    }}
                    className="self-end px-4 py-2 bg-red-500/15 hover:bg-red-500/25 text-red-400 rounded-xl font-semibold transition-colors text-xs border border-red-500/25"
                  >
                    {t.reconnect}
                  </button>
                </motion.div>
              )}
              <div ref={messagesEndRef} className="h-12" />
            </div>
          </main>

          {/* Footer */}
          <footer className={`px-3 sm:px-6 md:px-8 transition-colors duration-200 py-2.5 sm:py-3.5 pb-[max(env(safe-area-inset-bottom,0px),0.75rem)] border-t backdrop-blur-2xl ${
            theme === "dark" ? "bg-[#0b0e16]/70 border-white/[0.08]" : "bg-white/70 border-slate-200/80"
          }`}>

            <div className="max-w-3xl mx-auto w-full">
              {selectedImage && (
                <motion.div
                  initial={{ opacity: 0, scale: 0.94, y: 8 }}
                  animate={{ opacity: 1, scale: 1, y: 0 }}
                  className="mb-2.5 relative inline-block group"
                >
                  <img
                    src={selectedImage}
                    alt="Seçilen"
                    className={`h-20 w-20 sm:h-24 sm:w-24 object-cover rounded-xl border ${theme === "dark" ? "border-blue-500/40" : "border-blue-300"}`}
                  />
                  <button
                    onClick={() => setSelectedImage(null)}
                    className="absolute -top-2 -right-2 bg-zinc-900 text-white rounded-full p-1 shadow-md transition-transform hover:scale-110 border border-zinc-700"
                  >
                    <X size={12} />
                  </button>
                </motion.div>
              )}

              {(wakeEnabled || wakeStatusText || pendingBlockedUrl || activeTimer) && (
                <div
                  className={`mb-2.5 px-3.5 py-2 rounded-2xl border backdrop-blur-xl flex flex-wrap items-center justify-between gap-2 text-xs ${
                    theme === "dark"
                      ? "bg-[#10141f]/85 border-white/[0.09] text-zinc-200"
                      : "bg-white/85 border-slate-200/90 text-slate-800 shadow-2xs"
                  }`}
                >
                  <div className="flex items-center gap-2 min-w-0">
                    <Radio
                      size={14}
                      className={
                        wakePhase === "error"
                          ? "text-red-400 shrink-0"
                          : wakePhase === "starting"
                            ? "text-amber-400 animate-pulse shrink-0"
                            : wakeEnabled
                              ? "text-emerald-400 animate-pulse shrink-0"
                              : "text-zinc-400 shrink-0"
                      }
                    />
                    <span className="font-semibold shrink-0">
                      {wakePhase === "error"
                        ? "Mikrofon Sorunu"
                        : wakePhase === "starting"
                          ? "Mikrofon Açılıyor"
                          : wakePhase === "awaiting_command"
                            ? "Hey CNR Dinliyor"
                            : wakePhase === "executing"
                              ? "Komut Uygulanıyor"
                              : wakeEnabled
                                ? "Hey CNR Dinliyor"
                                : "Cihaz Kontrolü"}
                    </span>
                    {wakeStatusText && (
                      <span className={`truncate ${theme === "dark" ? "text-zinc-400" : "text-slate-600"}`}>
                        · {wakeStatusText}
                      </span>
                    )}
                    {activeTimer && (
                      <span className="flex items-center gap-1 font-mono tabular-nums text-amber-400 shrink-0">
                        <Timer size={12} />
                        {Math.floor(activeTimer.remainingSec / 60)}:{String(activeTimer.remainingSec % 60).padStart(2, "0")}
                      </span>
                    )}
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    {pendingBlockedUrl && (
                      <a
                        href={pendingBlockedUrl.url}
                        target="_blank"
                        rel="noopener noreferrer"
                        onClick={() => setPendingBlockedUrl(null)}
                        className="px-2.5 py-1 rounded-lg bg-blue-600 hover:bg-blue-500 text-white text-[11px] font-semibold whitespace-nowrap"
                      >
                        Aç ({pendingBlockedUrl.label})
                      </a>
                    )}
                    {wakePhase === "error" && (
                      <button
                        type="button"
                        onClick={() => handleToggleWake(true)}
                        className="px-2.5 py-1 rounded-lg bg-blue-600 hover:bg-blue-500 text-white text-[11px] font-semibold whitespace-nowrap"
                      >
                        Tekrar Dene
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => setIsSettingsOpen(true)}
                      className={`text-[11px] font-medium hover:underline ${theme === "dark" ? "text-zinc-400" : "text-slate-600"}`}
                    >
                      Ayarlar
                    </button>
                    {wakeEnabled && (
                      <button
                        type="button"
                        onClick={() => handleToggleWake(false)}
                        className="text-[11px] font-medium text-red-400 hover:underline"
                      >
                        Durdur
                      </button>
                    )}
                  </div>
                </div>
              )}

              <form onSubmit={handleSend} className="flex gap-2 relative">
                <div
                  className={`flex-1 border rounded-2xl p-2 sm:p-2.5 flex flex-col transition-colors duration-150 relative backdrop-blur-xl ${
                    theme === "dark"
                      ? "bg-[#121622]/75 border-white/[0.09] focus-within:border-blue-500/50"
                      : "bg-white/85 border-slate-200/90 focus-within:border-blue-500/50 shadow-2xs"
                  }`}
                >
                  <div className="flex items-end gap-2 px-1.5">
                    <textarea
                      ref={textareaRef}
                      value={input}
                      onChange={(e) => setInput(e.target.value)}
                      placeholder={t.inputPlaceholder}
                      rows={1}
                      className={`flex-1 bg-transparent border-none focus:ring-0 focus:outline-none py-1.5 resize-none min-h-[36px] max-h-36 sm:max-h-48 custom-scrollbar text-[14px] sm:text-[15px] font-medium leading-relaxed placeholder:text-zinc-500 disabled:opacity-50 ${theme === "dark" ? "text-white" : "text-slate-900"}`}
                      onKeyDown={(e) => {
                        if (e.key === "Enter" && !e.shiftKey) {
                          e.preventDefault();
                          handleSend();
                        }
                      }}
                    />
                  </div>

                  {/* Toolbar row */}
                  <div className={`flex items-center justify-between mt-1.5 pt-1.5 border-t px-1 gap-1.5 ${theme === "dark" ? "border-white/[0.07]" : "border-slate-200/70"}`}>
                    <div className="flex items-center gap-1 overflow-x-auto">
                      <button
                        type="button"
                        onClick={() => fileInputRef.current?.click()}
                        className={`w-8 h-8 rounded-lg flex items-center justify-center transition-colors shrink-0 ${
                          theme === "dark" ? "text-zinc-400 hover:bg-zinc-800 hover:text-zinc-100" : "text-zinc-500 hover:bg-zinc-200 hover:text-zinc-800"
                        }`}
                        title={t.attachFile || "Dosya Ekle"}
                      >
                        <Plus size={17} />
                      </button>
                      <input
                        type="file"
                        ref={fileInputRef}
                        onChange={handleImageSelect}
                        accept="image/*"
                        className="hidden"
                      />
                      <button
                        type="button"
                        onClick={() => setIsCameraOpen(true)}
                        className={`w-8 h-8 rounded-lg flex items-center justify-center transition-colors shrink-0 ${
                          theme === "dark" ? "text-zinc-400 hover:bg-zinc-800 hover:text-zinc-100" : "text-zinc-500 hover:bg-zinc-200 hover:text-zinc-800"
                        }`}
                        title={t.takePhoto || "Kamera"}
                      >
                        <Camera size={16} />
                      </button>

                      <button
                        type="button"
                        onClick={() => setIsDeepMode(!isDeepMode)}
                        className={`h-8 px-2.5 rounded-lg flex items-center gap-1.5 text-xs font-semibold border transition-colors shrink-0 ${
                          isDeepMode
                            ? "bg-indigo-500/15 border-indigo-500/35 text-indigo-400"
                            : theme === "dark"
                              ? "border-transparent text-zinc-400 hover:bg-zinc-800 hover:text-zinc-200"
                              : "border-transparent text-zinc-600 hover:bg-zinc-200/70 hover:text-zinc-900"
                        }`}
                        title={t.deepModeDesc || "Derin Araştırma Modu"}
                      >
                        <Brain size={14} />
                        <span className="hidden sm:inline">{language === "tr" ? "Derin" : "Deep"}</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => setIsChatMode(!isChatMode)}
                        className={`h-8 px-2.5 rounded-lg flex items-center gap-1.5 text-xs font-semibold border transition-colors shrink-0 ${
                          isChatMode
                            ? "bg-emerald-500/15 border-emerald-500/35 text-emerald-400"
                            : theme === "dark"
                              ? "border-transparent text-zinc-400 hover:bg-zinc-800 hover:text-zinc-200"
                              : "border-transparent text-zinc-600 hover:bg-zinc-200/70 hover:text-zinc-900"
                        }`}
                        title={language === "tr" ? "Samimi Sohbet Modu" : "Chat Mode"}
                      >
                        <MessageSquare size={14} />
                        <span className="hidden sm:inline">{language === "tr" ? "Sohbet" : "Chat"}</span>
                      </button>
                    </div>

                    <div className="flex items-center gap-1.5 shrink-0">
                      <button
                        type="button"
                        onClick={toggleRecording}
                        className={`w-8 h-8 rounded-lg flex items-center justify-center transition-colors shrink-0 ${
                          isRecording
                            ? "bg-red-500/15 text-red-500 animate-pulse"
                            : theme === "dark"
                              ? "text-zinc-400 hover:bg-zinc-800 hover:text-zinc-100"
                              : "text-zinc-500 hover:bg-zinc-200 hover:text-zinc-800"
                        }`}
                        title={t.voiceInput || "Sesli Konuş"}
                      >
                        <Mic size={16} />
                      </button>

                      {activeSessionJob && activeSessionId ? (
                        <button
                          type="button"
                          onClick={() => handleStopGeneration(activeSessionId)}
                          className="w-8 h-8 rounded-lg flex items-center justify-center transition-colors shrink-0 bg-red-500/20 hover:bg-red-500/30 text-red-400 border border-red-500/30"
                          title={language === "tr" ? "Durdur" : "Stop"}
                        >
                          <Square size={13} fill="currentColor" />
                        </button>
                      ) : (
                        <button
                          type="submit"
                          disabled={!input.trim() && !selectedImage}
                          className={`w-8 h-8 rounded-lg flex items-center justify-center transition-colors shrink-0 disabled:opacity-35 ${
                            input.trim() || selectedImage
                              ? "bg-blue-600 hover:bg-blue-500 text-white"
                              : theme === "dark" ? "bg-zinc-800 text-zinc-500" : "bg-zinc-200 text-zinc-500"
                          }`}
                          title={t.send || "Gönder"}
                        >
                          <Send size={15} />
                        </button>
                      )}
                    </div>
                  </div>
                </div>
              </form>
            </div>
          </footer>
        </div>

        
        {/* Activity Modal */}
        {isActivityOpen && (
          <div className="fixed inset-0 z-[200] flex items-center justify-center p-4 bg-black/70 backdrop-blur-md">
            <div className={`w-full max-w-md border rounded-3xl p-6 shadow-2xl backdrop-blur-2xl ${theme === "dark" ? "bg-[#10141f]/90 border-white/[0.09] text-white" : "bg-white/92 border-slate-200/90 text-slate-900"}`}>
              <div className="flex justify-between items-center mb-6">
                <h2 className="text-lg font-bold flex items-center gap-2">
                  <Activity size={18} className="text-blue-500" />
                  {language === 'de' ? "Aktivitätsübersicht" : (language === 'tr' ? "Etkinlik Özeti" : "Activity Summary")}
                </h2>
                <button onClick={() => setIsActivityOpen(false)} className={`p-2 rounded-xl ${theme === "dark" ? "hover:bg-white/[0.06]" : "hover:bg-slate-100"}`}><X size={18} /></button>
              </div>

              <div className="grid grid-cols-2 gap-3.5 mb-5">
                <div className={`p-4 rounded-2xl border ${theme === "dark" ? "bg-white/[0.03] border-white/[0.08]" : "bg-slate-50 border-slate-200"} flex flex-col items-center justify-center`}>
                   <div className="text-3xl font-bold text-blue-500 tabular-nums">{sessions.length}</div>
                   <div className="text-xs opacity-70 mt-1">{language === 'de' ? "Chats" : (language === 'tr' ? "Sohbet" : "Chats")}</div>
                </div>
                <div className={`p-4 rounded-2xl border ${theme === "dark" ? "bg-white/[0.03] border-white/[0.08]" : "bg-slate-50 border-slate-200"} flex flex-col items-center justify-center`}>
                   <div className="text-3xl font-bold text-indigo-400 tabular-nums">
                     {sessions.reduce((acc, curr) => acc + (curr.messages?.length || 0), 0)}
                   </div>
                   <div className="text-xs opacity-70 mt-1">{language === 'de' ? "Gesamtnachrichten" : (language === 'tr' ? "Toplam Mesaj" : "Total Messages")}</div>
                </div>
              </div>

              <div className={`text-xs p-3.5 rounded-xl border ${theme === "dark" ? "bg-white/[0.03] border-white/[0.07] text-zinc-300" : "bg-blue-50/70 border-blue-200 text-blue-900"}`}>
                <p>
                  {language === 'de'
                    ? `Ihr CNR-Bereich läuft auf der Stufe ${user?.isPro ? "PRO" : "Standard"}.`
                    : (language === 'tr'
                      ? `CNR deneyiminiz ${user?.isPro ? "PRO" : "Standart"} seviyesinde devam ediyor.`
                      : `Your CNR workspace is active on the ${user?.isPro ? "PRO" : "Standard"} tier.`)}
                </p>
              </div>
            </div>
          </div>
        )}

        {/* Library Modal */}
        {isLibraryOpen && (
          <div className="fixed inset-0 z-[200] flex items-center justify-center p-4 bg-black/70 backdrop-blur-md">
            <div className={`w-full max-w-2xl h-[70vh] border rounded-3xl p-6 shadow-2xl flex flex-col backdrop-blur-2xl ${theme === "dark" ? "bg-[#10141f]/90 border-white/[0.09] text-white" : "bg-white/92 border-slate-200/90 text-slate-900"}`}>
              <div className="flex justify-between items-center mb-6">
                <h2 className="text-lg font-bold flex items-center gap-2">
                  <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" className="text-indigo-400"><rect x="3" y="3" width="7" height="7" rx="1"/><rect x="14" y="3" width="7" height="7" rx="1"/><rect x="14" y="14" width="7" height="7" rx="1"/><rect x="3" y="14" width="7" height="7" rx="1"/></svg>
                  {language === 'de' ? "Bibliothek" : (language === 'tr' ? "Kitaplık" : "Library")}
                </h2>
                <button onClick={() => setIsLibraryOpen(false)} className={`p-2 rounded-xl ${theme === "dark" ? "hover:bg-white/[0.06]" : "hover:bg-slate-100"}`}><X size={18} /></button>
              </div>

              <div className={`flex-1 flex flex-col items-center justify-center text-center p-8 rounded-2xl border ${theme === "dark" ? "bg-white/[0.03] border-white/[0.08]" : "bg-slate-50 border-slate-200"}`}>
                 <Sparkles size={38} className="text-zinc-500 mb-3 opacity-60" />
                 <h3 className="text-base font-semibold mb-2">
                   {language === 'de' ? "Ihre Bibliothek bald hier" : (language === 'tr' ? "Kitaplık Yakında Hazır" : "Library Coming Soon")}
                 </h3>
                 <p className="text-xs opacity-75 max-w-sm leading-relaxed">
                   {language === 'de'
                     ? "Das Bibliotheksmodul für gespeicherte Chats und Prompts wird bald verfügbar sein."
                     : (language === 'tr'
                       ? "Favori sohbetlerinizi ve özel istemlerinizi toplayabileceğiniz kitaplık yakında eklenecek."
                       : "A space to organize saved chats and custom prompts will be available soon.")}
                 </p>
              </div>
            </div>
          </div>
        )}

        {/* Delete Confirmation Modal */}
        {deletingSessionId && (
          <div className="fixed inset-0 z-[200] flex items-center justify-center p-4 bg-black/70 backdrop-blur-md">
            <div
              className={`w-full max-w-sm border rounded-3xl p-6 shadow-2xl backdrop-blur-2xl ${theme === "dark" ? "bg-[#10141f]/90 border-white/[0.09] text-white" : "bg-white/92 border-slate-200/90 text-slate-900"}`}
            >
              <div className="w-12 h-12 bg-red-500/15 border border-red-500/25 rounded-2xl flex items-center justify-center mb-4">
                <Trash2 size={22} className="text-red-500" />
              </div>
              <h2 className="text-lg font-bold mb-1.5">
                {language === 'de' ? "Chat löschen" : (language === 'tr' ? "Sohbeti Sil" : "Delete Chat")}
              </h2>
              <p className={`text-xs leading-relaxed mb-6 ${theme === "dark" ? "text-zinc-400" : "text-slate-600"}`}>
                {language === 'de'
                  ? "Sind Sie sicher, dass Sie diesen Chat und alle Nachrichten löschen möchten? Dies kann nicht rückgängig gemacht werden."
                  : (language === 'tr'
                    ? "Bu sohbeti ve tüm mesajlarını silmek istediğinize emin misiniz? Bu işlem geri alınamaz."
                    : "Are you sure you want to delete this chat and all its messages? This action cannot be undone.")}
              </p>

              <div className="flex gap-3">
                <button
                  onClick={() => setDeletingSessionId(null)}
                  className={`flex-1 py-2.5 rounded-xl text-sm font-semibold transition-colors border ${theme === "dark" ? "bg-white/[0.05] hover:bg-white/[0.09] border-white/[0.08] text-zinc-300" : "bg-slate-100 hover:bg-slate-200 border-slate-200 text-slate-700"}`}
                >
                  {t.cancel || (language === 'de' ? "Abbrechen" : (language === 'tr' ? "Vazgeç" : "Cancel"))}
                </button>
                <button
                  onClick={async () => {
                    const id = deletingSessionId;
                    setDeletingSessionId(null);
                    try {
                      setSessions((prev) => prev.filter((s) => s.id !== id));
                      if (activeSessionId === id) {
                        setActiveSessionId(null);
                      }
                      await deleteDoc(
                        doc(db, "users", user.uid, "sessions", id),
                      );
                    } catch (err) {
                      handleFirestoreError(
                        err,
                        OperationType.DELETE,
                        `users/${user.uid}/sessions/${id}`,
                      );
                    }
                  }}
                  className="flex-1 py-2.5 rounded-xl bg-red-600 hover:bg-red-500 text-white text-sm font-semibold transition-colors"
                >
                  {language === 'de' ? "Ja, löschen" : (language === 'tr' ? "Evet, Sil" : "Yes, Delete")}
                </button>
              </div>
            </div>
          </div>
        )}

        {/* Admin Panel Modal */}
        {isAdminPanelOpen && user?.role === 'admin' && (
          <div className="fixed inset-0 z-[100] flex items-center justify-center p-3 sm:p-4 bg-black/70 backdrop-blur-md">
            <div
              className={`w-full max-w-lg border rounded-3xl p-4 sm:p-6 shadow-2xl flex flex-col max-h-[90dvh] backdrop-blur-2xl ${theme === "dark" ? "bg-[#10141f]/90 border-white/[0.09] text-white" : "bg-white/92 border-slate-200/90 text-slate-900"}`}
            >
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-4 sm:mb-5">
                <div>
                  <h2 className="text-base sm:text-lg font-bold flex items-center gap-2">
                    <Users size={18} className="text-amber-500" />
                    Kullanıcı Listesi
                  </h2>
                  <p className="text-xs text-zinc-500 mt-0.5">Detayları görmek için kullanıcıya tıklayın</p>
                </div>
                <div className="flex items-center gap-1.5 sm:gap-2 self-end sm:self-auto">
                  <button
                    onClick={async () => {
                      try {
                        await updateService.publishVersionToAllUsers(APP_VERSION);
                        alert(`v${APP_VERSION} sürümü tüm kullanıcılara yayınlandı.`);
                      } catch (e: any) {
                        alert('Yayınlama hatası: ' + e?.message);
                      }
                    }}
                    className="px-2.5 sm:px-3 py-1.5 text-xs font-semibold bg-blue-600 hover:bg-blue-500 text-white rounded-xl transition-colors flex items-center gap-1.5"
                    title={`v${APP_VERSION} sürümünü tüm kullanıcılara yayınla`}
                  >
                    <Sparkles size={13} />
                    <span>v{APP_VERSION} Yayınla</span>
                  </button>
                  <button
                    onClick={() => setIsBroadcastModalOpen(true)}
                    className="px-2.5 sm:px-3 py-1.5 text-xs font-semibold bg-amber-500 text-zinc-950 rounded-xl hover:bg-amber-400 transition-colors flex items-center gap-1.5"
                    title="Tüm kullanıcılara bildirim gönder"
                  >
                    <Bell size={13} />
                    <span>Bildirim</span>
                  </button>
                  <button
                    onClick={() => {
                      if (typeof (window as any).triggerUpdate === 'function') {
                        (window as any).triggerUpdate();
                      } else {
                        alert('Güncelleme servisi henüz aktif değil.');
                      }
                    }}
                    className={`px-2.5 py-1.5 text-xs font-semibold rounded-xl border transition-colors ${theme === "dark" ? "bg-white/[0.05] text-zinc-300 border-white/[0.08] hover:bg-white/[0.09]" : "bg-slate-100 text-slate-700 border-slate-200 hover:bg-slate-200"}`}
                    title="Güncellemeyi Test Et"
                  >
                    Test
                  </button>
                  <button
                    onClick={() => setIsAdminPanelOpen(false)}
                    className={`p-1.5 sm:p-2 rounded-xl transition-colors ${theme === "dark" ? "text-zinc-400 hover:bg-white/[0.06]" : "text-slate-500 hover:bg-slate-100"}`}
                  >
                    <X size={18} />
                  </button>
                </div>
              </div>

              <div className="space-y-2.5 flex-1 overflow-y-auto custom-scrollbar pr-1">
                {allUsers.length > 0 ? (
                  allUsers.map((u, i) => {
                    let isUserOnline = false;
                    if (u.isOnline && u.lastActive) {
                      const lastActiveTime = u.lastActive.toDate ? u.lastActive.toDate().getTime() : new Date(u.lastActive).getTime();
                      isUserOnline = (new Date().getTime() - lastActiveTime) < 3 * 60 * 1000;
                    }

                    const todayStr = new Date().toISOString().split("T")[0];
                    const userTodayVisits =
                      u.dailyVisits && typeof u.dailyVisits[todayStr] === "number"
                        ? u.dailyVisits[todayStr]
                        : u.lastVisitDate === todayStr
                        ? u.todayVisits || 1
                        : 0;

                    return (
                    <div
                      key={u.uid || i}
                      onClick={() => {
                        setSelectedUserForDetail(u);
                        setIsUserDetailOpen(true);
                      }}
                      className={`group flex items-center justify-between p-3.5 rounded-2xl border transition-colors cursor-pointer ${
                        theme === "dark"
                          ? "bg-white/[0.03] hover:bg-white/[0.06] border-white/[0.08] hover:border-amber-500/35"
                          : "bg-slate-50/85 hover:bg-slate-100 border-slate-200 hover:border-amber-400/50"
                      }`}
                    >
                      <div className="flex items-center gap-3 min-w-0 pr-2">
                        <div className="w-10 h-10 rounded-xl bg-blue-600 flex items-center justify-center text-white font-bold text-sm shrink-0">
                          {u.name ? u.name[0].toUpperCase() : 'U'}
                        </div>
                        <div className="min-w-0">
                          <p className="font-semibold text-sm flex items-center gap-1.5 truncate">
                            <span>{u.name}</span>
                            {u.uid === user.uid && (
                              <span className="text-[11px] font-medium text-blue-400">
                                · Sen
                              </span>
                            )}
                          </p>
                          <p className="text-xs text-zinc-500 truncate">{u.email}</p>
                          <p className="text-[11px] text-zinc-500 mt-0.5 tabular-nums">
                            Bugün {userTodayVisits} giriş
                          </p>
                        </div>
                      </div>

                      <div className="flex flex-col items-end gap-1.5 shrink-0">
                        <div className="flex items-center gap-1.5">
                          <span className={`w-2 h-2 rounded-full ${isUserOnline ? "bg-emerald-500" : "bg-zinc-500"}`} />
                          <span className={`text-[11px] font-medium ${isUserOnline ? "text-emerald-500" : "text-zinc-500"}`}>
                            {isUserOnline ? (language === 'tr' ? 'Çevrimiçi' : 'Online') : (language === 'tr' ? 'Çevrimdışı' : 'Offline')}
                          </span>
                        </div>

                        <div className="flex items-center gap-2">
                          {u.isPro && (
                            <span className="text-[11px] font-medium text-amber-400 whitespace-nowrap tabular-nums">
                              {(() => {
                                if (!u.proExpiresAt) return "PRO";
                                const exp = u.proExpiresAt.toDate ? u.proExpiresAt.toDate() : new Date(u.proExpiresAt);
                                const diffDays = Math.max(0, Math.ceil((exp.getTime() - Date.now()) / (1000 * 60 * 60 * 24)));
                                return `${diffDays} gün`;
                              })()}
                            </span>
                          )}
                          <button
                            onClick={(e) => {
                              e.stopPropagation();
                              handleToggleProForUser(u);
                            }}
                            className={`px-2.5 py-1 text-[11px] font-semibold rounded-lg border transition-colors cursor-pointer ${
                              u.isPro
                                ? "bg-amber-500/15 text-amber-300 hover:bg-red-500/15 hover:text-red-400 border-amber-500/30 hover:border-red-500/30"
                                : theme === "dark"
                                  ? "bg-white/[0.05] hover:bg-amber-500/15 text-zinc-300 hover:text-amber-400 border-white/[0.08] hover:border-amber-500/30"
                                  : "bg-white hover:bg-amber-50 text-slate-700 hover:text-amber-700 border-slate-200"
                            }`}
                            title={u.isPro ? "PRO üyeliğini kapat" : "1 aylığına PRO tanımla"}
                          >
                            {u.isPro ? t.proTurnOff : t.proTurnOn}
                          </button>
                        </div>
                      </div>
                    </div>
                  )})
                ) : (
                  <p className="text-center text-zinc-500 py-8 text-sm">{t.noData}</p>
                )}
              </div>
            </div>
          </div>
        )}

        {/* User Detail & Visit Inspection Modal */}
        <UserDetailModal
          isOpen={isUserDetailOpen}
          user={selectedUserForDetail}
          onClose={() => {
            setIsUserDetailOpen(false);
            setSelectedUserForDetail(null);
          }}
          onTogglePro={handleToggleProForUser}
          theme={theme}
          language={language}
        />

        {/* Broadcast / Monthly Notification Modal */}
        <BroadcastNotificationModal
          isOpen={isBroadcastModalOpen}
          onClose={() => setIsBroadcastModalOpen(false)}
          theme={theme}
          language={language}
          userCount={allUsers.length || 1}
        />

        {/* Notification Center Modal */}
        <NotificationCenterModal
          isOpen={isNotificationCenterOpen}
          onClose={() => setIsNotificationCenterOpen(false)}
          user={user}
          notifications={broadcastNotifications}
          theme={theme}
          language={language}
        />

        {isSettingsOpen && (
          <div className="fixed inset-0 z-[100] flex items-center justify-center p-4 bg-black/70 backdrop-blur-md">
            <div
              className={`w-full max-w-md border rounded-3xl shadow-2xl overflow-hidden flex flex-col max-h-[90vh] backdrop-blur-2xl ${theme === "dark" ? "bg-[#10141f]/90 border-white/[0.09] text-white" : "bg-white/92 border-slate-200/90 text-slate-900"}`}
            >
              <div className={`flex items-center justify-between p-6 border-b ${theme === "dark" ? "border-white/[0.07]" : "border-slate-200/80"}`}>
                <h2 className="text-lg font-bold flex items-center gap-2">
                  <Settings size={18} className="text-blue-500" />
                  {t.settings}
                </h2>
                <button
                  onClick={() => setIsSettingsOpen(false)}
                  className={`p-2 rounded-xl transition-colors ${theme === "dark" ? "text-zinc-400 hover:bg-white/[0.06]" : "text-slate-500 hover:bg-slate-100"}`}
                >
                  <X size={18} />
                </button>
              </div>

              <div className="p-6 space-y-6 overflow-y-auto custom-scrollbar">
                {/* Hey CNR Settings (Replaced name editor) */}
                <div className="space-y-3">
                  <label
                    className={`block text-xs font-semibold ml-1 ${theme === "dark" ? "text-zinc-400" : "text-slate-500"}`}
                  >
                    Hey CNR Ayarları
                  </label>
                  <div
                    className={`border rounded-2xl p-4 space-y-4 ${theme === "dark" ? "bg-white/[0.03] border-white/[0.08]" : "bg-slate-50/85 border-slate-200"}`}
                  >
                    <div className="flex items-center justify-between gap-3">
                      <div className="flex items-center gap-3 min-w-0">
                        <Radio
                          size={18}
                          className={
                            wakePhase === "error"
                              ? "text-red-400 shrink-0"
                              : wakeEnabled
                                ? "text-emerald-500 shrink-0"
                                : theme === "dark"
                                  ? "text-zinc-400 shrink-0"
                                  : "text-slate-500 shrink-0"
                          }
                        />
                        <div className="min-w-0">
                          <p className="text-sm font-semibold">Hey CNR Sesli Erişim</p>
                          <p className={`text-[11px] truncate ${theme === "dark" ? "text-zinc-400" : "text-slate-500"}`}>
                            {wakePhase === "error"
                              ? (wakeStatusText || "Mikrofon izni veya cihaz kontrolü gerekiyor")
                              : wakePhase === "starting"
                                ? "Mikrofon başlatılıyor..."
                                : wakeEnabled
                                  ? "Dinliyor — komut veya sohbet sorusu söyleyebilirsiniz"
                                  : "Kapalı — tek dokunuşla sürekli dinlemeyi açın"}
                          </p>
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => handleToggleWake(!wakeEnabled)}
                        aria-label="Hey CNR Sesli Erişim"
                        className={`w-11 h-6 rounded-full transition-colors relative shrink-0 ${wakeEnabled ? "bg-emerald-500" : theme === "dark" ? "bg-zinc-700" : "bg-slate-300"}`}
                      >
                        <div
                          className={`absolute top-1 w-4 h-4 bg-white rounded-full transition-all ${wakeEnabled ? "right-1" : "left-1"}`}
                        />
                      </button>
                    </div>

                    <div className={`pt-3 border-t flex items-center justify-between gap-3 ${theme === "dark" ? "border-white/[0.06]" : "border-slate-200/80"}`}>
                      <div>
                        <p className="text-sm font-medium">Açılışta Otomatik Başlat</p>
                        <p className={`text-[11px] ${theme === "dark" ? "text-zinc-400" : "text-slate-500"}`}>
                          Uygulama açıldığında Hey CNR otomatik hazır olur
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => handleToggleAlwaysOnBoot(!alwaysOnBoot)}
                        aria-label="Açılışta Otomatik Başlat"
                        className={`w-11 h-6 rounded-full transition-colors relative shrink-0 ${alwaysOnBoot ? "bg-blue-600" : theme === "dark" ? "bg-zinc-700" : "bg-slate-300"}`}
                      >
                        <div
                          className={`absolute top-1 w-4 h-4 bg-white rounded-full transition-all ${alwaysOnBoot ? "right-1" : "left-1"}`}
                        />
                      </button>
                    </div>

                    <div className={`pt-3 border-t flex items-center justify-between gap-3 ${theme === "dark" ? "border-white/[0.06]" : "border-slate-200/80"}`}>
                      <div>
                        <p className="text-sm font-medium">Arka Plan &amp; Ekran Kilidi Servisi</p>
                        <p className={`text-[11px] ${theme === "dark" ? "text-zinc-400" : "text-slate-500"}`}>
                          Ekran açık tutma ve arka plan görev takibi
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => { void handleToggleKeepAlive(!keepAliveEnabled); }}
                        aria-label="Arka Plan Servisi"
                        className={`w-11 h-6 rounded-full transition-colors relative shrink-0 ${keepAliveEnabled ? "bg-blue-600" : theme === "dark" ? "bg-zinc-700" : "bg-slate-300"}`}
                      >
                        <div
                          className={`absolute top-1 w-4 h-4 bg-white rounded-full transition-all ${keepAliveEnabled ? "right-1" : "left-1"}`}
                        />
                      </button>
                    </div>

                    <button
                      type="button"
                      onClick={() => {
                        setIsSettingsOpen(false);
                        setIsDeviceControlModalOpen(true);
                      }}
                      className={`w-full flex items-center justify-center gap-2 py-2.5 rounded-xl text-xs font-semibold transition-colors border ${
                        theme === "dark"
                          ? "bg-white/[0.05] hover:bg-white/[0.09] text-zinc-200 border-white/[0.08]"
                          : "bg-white hover:bg-slate-100 text-slate-800 border-slate-200"
                      }`}
                    >
                      <Sliders size={14} className="text-blue-500" />
                      Uygulamalar, Köprü ve Sistem İzinleri
                    </button>
                  </div>
                </div>

                {/* Language Selector */}
                <div className="space-y-3">
                  <label
                    className={`block text-xs font-semibold ml-1 ${theme === "dark" ? "text-zinc-400" : "text-slate-500"}`}
                  >
                    {t.language}
                  </label>
                  <div
                    className={`border rounded-2xl p-3 grid grid-cols-2 gap-2 ${theme === "dark" ? "bg-white/[0.03] border-white/[0.08]" : "bg-slate-50/85 border-slate-200"}`}
                  >
                    {[
                      { id: "tr", label: "Türkçe", icon: "🇹🇷" },
                      { id: "en", label: "English", icon: "🇺🇸" },
                      { id: "es", label: "Español", icon: "🇪🇸" },
                      { id: "de", label: "Deutsch", icon: "🇩🇪" },
                      { id: "fr", label: "Français", icon: "🇫🇷" },
                      { id: "it", label: "Italiano", icon: "🇮🇹" },
                      { id: "ru", label: "Русский", icon: "🇷🇺" },
                    ].map((lang) => (
                      <button
                        key={lang.id}
                        onClick={() => {
                          setLanguage(lang.id as Language);
                          try {
                            localStorage.setItem("chat_cnr_lang", lang.id);
                          } catch {}
                        }}
                        className={`flex items-center gap-2.5 p-2.5 rounded-xl border text-left transition-colors ${
                          language === lang.id
                            ? "bg-blue-600/15 border-blue-500/40 text-blue-400"
                            : theme === "dark"
                              ? "bg-white/[0.03] border-white/[0.07] text-zinc-400 hover:border-white/[0.14]"
                              : "bg-white border-slate-200 text-slate-600 hover:bg-slate-50"
                        }`}
                      >
                        <span className="text-base">{lang.icon}</span>
                        <span className="text-xs font-semibold">{lang.label}</span>
                      </button>
                    ))}
                  </div>
                </div>

                <div className="space-y-3">
                  <label
                    className={`block text-xs font-semibold ml-1 ${theme === "dark" ? "text-zinc-400" : "text-slate-500"}`}
                  >
                    {t.diagnosticTitle || "Sistem Kontrolü"}
                  </label>
                  <div
                    className={`border rounded-2xl p-4 ${theme === "dark" ? "bg-white/[0.03] border-white/[0.08]" : "bg-slate-50/85 border-slate-200"}`}
                  >
                    <div className="flex items-center justify-center">
                      <button
                        onClick={async () => {
                          const btn = document.getElementById("test-api-btn");
                          if (btn) btn.innerText = "...";
                          try {
                            const result = await chatCNRService.sendMessage(
                              "Merhaba, sistem testi.",
                              [],
                              undefined,
                              "System",
                              "test@test.com",
                              false,
                              "user",
                              undefined,
                              language,
                            );
                            alert(
                              (language === "tr" ? "Bağlantı Başarılı: " : "Connection Successful: ") +
                                result.text.substring(0, 60) +
                                "...",
                            );
                          } catch (err: any) {
                            alert(
                              (language === "tr" ? "Bağlantı Hatası: " : "Connection Error: ") +
                                (err.message || "Unknown error"),
                            );
                          } finally {
                            if (btn)
                              btn.innerText =
                                language === "tr"
                                  ? "Bağlantıyı Test Et"
                                  : "Test Connection";
                          }
                        }}
                        id="test-api-btn"
                        className={`px-4 py-2 rounded-xl text-xs font-semibold border transition-colors ${
                          theme === "dark"
                            ? "bg-white/[0.06] hover:bg-white/[0.1] border-white/[0.08] text-white"
                            : "bg-white hover:bg-slate-100 border-slate-200 text-slate-800"
                        }`}
                      >
                        {language === "tr" ? "Bağlantıyı Test Et" : "Test Connection"}
                      </button>
                    </div>
                  </div>
                </div>

                <div className="space-y-3">
                  <label
                    className={`block text-xs font-semibold ml-1 ${theme === "dark" ? "text-zinc-400" : "text-slate-500"}`}
                  >
                    {language === "de" ? "Gefahrenzone" : (language === "tr" ? "Veri Sıfırlama" : "Reset Data")}
                  </label>
                  <div
                    className={`border rounded-2xl p-4 space-y-3 ${theme === "dark" ? "bg-red-500/[0.06] border-red-500/20" : "bg-red-50/80 border-red-200"}`}
                  >
                    <p className="text-xs text-red-400 leading-relaxed">
                      {language === "de"
                        ? "Dadurch wird Ihr gesamter Chatverlauf gelöscht und die lokalen Anwendungsdaten zurückgesetzt."
                        : language === "tr"
                          ? "Bu işlem tüm sohbet geçmişinizi silecek ve yerel uygulama verilerini sıfırlayacaktır."
                          : "This will delete all your chat history and reset local application data."}
                    </p>
                    <button
                      onClick={async () => {
                        if (window.confirm(language === "de" ? "System zurücksetzen?" : (language === "tr" ? "Sistemi ve sohbet geçmişini sıfırlamak istiyor musunuz?" : "Reset system and history?"))) {
                          try {
                            try {
                              localStorage.removeItem("CHAT_CNR_EXHAUSTED_KEYS");
                              localStorage.removeItem("CHAT_CNR_KEY_INDEX");
                              localStorage.removeItem("CHAT_CNR_LAST_USAGE_DATE");
                            } catch {}

                            for (const session of sessions) {
                              await deleteDoc(
                                doc(
                                  db,
                                  "users",
                                  user.uid,
                                  "sessions",
                                  session.id,
                                ),
                              );
                            }

                            window.location.reload();
                          } catch (err) {
                            alert("Error.");
                          }
                        }
                      }}
                      className="w-full py-2.5 bg-red-600 hover:bg-red-500 text-white rounded-xl text-xs font-semibold transition-colors"
                    >
                      {language === "de"
                        ? "System & Verlauf zurücksetzen"
                        : language === "tr"
                          ? "Sistemi ve Geçmişi Sıfırla"
                          : "Reset System & History"}
                    </button>
                  </div>
                </div>

                <div className="space-y-3">
                  <label
                    className={`block text-xs font-semibold ml-1 ${theme === "dark" ? "text-zinc-400" : "text-slate-500"}`}
                  >
                    {language === "de" ? "Einstellungen" : (language === "tr" ? "Tercihler" : "Preferences")}
                  </label>
                  <div className="space-y-2">
                    <div
                      className={`flex items-center justify-between p-4 border rounded-2xl ${theme === "dark" ? "bg-white/[0.03] border-white/[0.08]" : "bg-slate-50/85 border-slate-200"}`}
                    >
                      <div className="flex items-center gap-3">
                        <Volume2
                          size={17}
                          className={theme === "dark" ? "text-zinc-400" : "text-slate-500"}
                        />
                        <span className="text-sm font-medium">
                          {language === "de"
                            ? "Automatische Sprachausgabe"
                            : language === "tr"
                              ? "Otomatik Seslendirme"
                              : "Auto Voice Response"}
                        </span>
                      </div>
                      <button
                        onClick={() => setIsAutoSpeak(!isAutoSpeak)}
                        className={`w-11 h-6 rounded-full transition-colors relative ${isAutoSpeak ? "bg-blue-600" : theme === "dark" ? "bg-zinc-700" : "bg-slate-300"}`}
                      >
                        <div
                          className={`absolute top-1 w-4 h-4 bg-white rounded-full transition-all ${isAutoSpeak ? "right-1" : "left-1"}`}
                        />
                      </button>
                    </div>

                    <div
                      className={`flex items-center justify-between p-4 border rounded-2xl ${theme === "dark" ? "bg-white/[0.03] border-white/[0.08]" : "bg-slate-50/85 border-slate-200"}`}
                    >
                      <div className="flex items-center gap-3">
                        <Volume2
                          size={17}
                          className={theme === "dark" ? "text-zinc-400" : "text-slate-500"}
                        />
                        <div className="flex flex-col">
                          <span className="text-sm font-medium">
                            {language === "de" ? "Sprachmodus" : (language === "tr" ? "Ses Modu" : "Voice Mode")}
                          </span>
                          <span className="text-[11px] text-zinc-500">
                            {language === "de"
                              ? "Schnell oder KI-Stimme"
                              : language === "tr"
                                ? "Cihaz sesi veya yapay zeka sesi"
                                : "Device voice or AI voice"}
                          </span>
                        </div>
                      </div>
                      <select
                        value={voiceMode}
                        onChange={(e) => {
                          setVoiceMode(e.target.value as "fast" | "quality");
                          try {
                            localStorage.setItem("chat_cnr_voice_mode", e.target.value);
                          } catch {}
                        }}
                        className={`text-xs p-2 rounded-xl outline-none transition-colors border font-medium ${
                          theme === "dark"
                            ? "bg-white/[0.05] border-white/[0.09] text-zinc-200"
                            : "bg-white border-slate-200 text-slate-800"
                        }`}
                      >
                        <option value="fast">{language === "de" ? "Schnell" : (language === "tr" ? "Hızlı" : "Fast")}</option>
                        <option value="quality">{language === "de" ? "Qualität" : (language === "tr" ? "Kaliteli" : "Quality")}</option>
                      </select>
                    </div>

                    <div
                      className={`flex items-center justify-between p-4 border rounded-2xl ${theme === "dark" ? "bg-white/[0.03] border-white/[0.08]" : "bg-slate-50/85 border-slate-200"}`}
                    >
                      <div className="flex items-center gap-3">
                        <MessageSquare
                          size={17}
                          className={theme === "dark" ? "text-zinc-400" : "text-slate-500"}
                        />
                        <div className="flex flex-col">
                          <span className="text-sm font-medium">
                            {language === "de" ? "Freundschaftsmodus" : (language === "tr" ? "Sohbet Modu" : "Chat Mode")}
                          </span>
                          <span className="text-[11px] text-zinc-500">
                            {language === "de"
                              ? "Natürlicher Gesprächston"
                              : language === "tr"
                                ? "Doğal ve samimi konuşma tonu"
                                : "Natural conversational tone"}
                          </span>
                        </div>
                      </div>
                      <button
                        onClick={() => setIsChatMode(!isChatMode)}
                        className={`w-11 h-6 rounded-full transition-colors relative ${isChatMode ? "bg-blue-600" : theme === "dark" ? "bg-zinc-700" : "bg-slate-300"}`}
                      >
                        <div
                          className={`absolute top-1 w-4 h-4 bg-white rounded-full transition-all ${isChatMode ? "right-1" : "left-1"}`}
                        />
                      </button>
                    </div>

                    <div
                      className={`flex items-center justify-between p-4 border rounded-2xl ${theme === "dark" ? "bg-white/[0.03] border-white/[0.08]" : "bg-slate-50/85 border-slate-200"}`}
                    >
                      <div className="flex items-center gap-3">
                        <div className={theme === "dark" ? "text-zinc-400" : "text-slate-500"}>
                          {themeMode === "light" ? (
                            <Sun size={17} />
                          ) : themeMode === "dark" ? (
                            <Moon size={17} />
                          ) : (
                            <Monitor size={17} />
                          )}
                        </div>
                        <span className="text-sm font-medium">
                          {t.appearance || (language === "tr" ? "Görünüm" : "Appearance")}
                        </span>
                      </div>
                      <button
                        onClick={handleThemeModeToggle}
                        className="px-3.5 py-1.5 text-xs font-semibold bg-blue-500/12 text-blue-400 rounded-xl hover:bg-blue-500/20 transition-colors"
                      >
                        {themeMode === "auto"
                          ? language === "de" ? "Auto" : (language === "tr" ? "Otomatik" : "Auto")
                          : themeMode === "dark"
                            ? language === "de" ? "Dunkel" : (language === "tr" ? "Koyu" : "Dark")
                            : language === "de" ? "Hell" : (language === "tr" ? "Açık" : "Light")}
                      </button>
                    </div>

                  </div>
                </div>

                {/* Sürüm & Canlı Güncelleme */}
                <div className="space-y-3">
                  <label
                    className={`block text-xs font-semibold ml-1 ${theme === "dark" ? "text-zinc-400" : "text-slate-500"}`}
                  >
                    {language === "de" ? "Version & Live-Updates" : (language === "tr" ? "Sürüm ve Güncellemeler" : "Version & Updates")}
                  </label>
                  <div
                    className={`border rounded-2xl p-4 space-y-3 ${theme === "dark" ? "bg-white/[0.03] border-white/[0.08]" : "bg-slate-50/85 border-slate-200"}`}
                  >
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-2.5">
                        <div className="p-2 rounded-xl bg-blue-500/12 text-blue-500">
                          <Sparkles size={17} />
                        </div>
                        <div>
                          <p className="text-sm font-semibold flex items-center gap-1.5">
                            <span>CNR</span>
                            <span className="text-xs text-zinc-400 font-mono tabular-nums">
                              · v{APP_VERSION}
                            </span>
                          </p>
                          <p className={`text-[11px] ${theme === "dark" ? "text-zinc-400" : "text-slate-600"}`}>
                            {language === "tr" ? "Web ve mobil senkron sürüm" : "Synced web & mobile release"}
                          </p>
                        </div>
                      </div>
                      <button
                        onClick={async () => {
                          setIsCheckingUpdate(true);
                          setUpdateCheckToast(null);
                          try {
                            const newInfo = await updateService.checkForUpdates(true);
                            if (newInfo) {
                              setUpdateInfo(newInfo);
                              setIsUpdateModalOpen(true);
                            } else {
                              setUpdateCheckToast(
                                language === "tr"
                                  ? `En güncel sürümü kullanıyorsunuz (v${APP_VERSION})`
                                  : `You are on the latest version (v${APP_VERSION})`
                              );
                              setTimeout(() => setUpdateCheckToast(null), 4000);
                            }
                          } catch (err) {
                            setUpdateCheckToast(
                              language === "tr" ? "Kontrol tamamlandı" : "Check complete"
                            );
                            setTimeout(() => setUpdateCheckToast(null), 3000);
                          } finally {
                            setIsCheckingUpdate(false);
                          }
                        }}
                        disabled={isCheckingUpdate}
                        className="px-3 py-1.5 text-xs font-semibold bg-blue-600 hover:bg-blue-500 text-white rounded-xl transition-colors flex items-center gap-1.5 disabled:opacity-50"
                      >
                        <RefreshCw size={13} className={isCheckingUpdate ? "animate-spin" : ""} />
                        <span>
                          {isCheckingUpdate
                            ? (language === "tr" ? "Denetleniyor..." : "Checking...")
                            : (language === "tr" ? "Denetle" : "Check")}
                        </span>
                      </button>
                    </div>

                    {updateCheckToast && (
                      <div className="p-2.5 rounded-xl bg-emerald-500/10 border border-emerald-500/20 text-emerald-400 text-xs font-medium text-center">
                        {updateCheckToast}
                      </div>
                    )}

                    <div className={`pt-2 border-t flex items-center justify-between text-xs text-zinc-500 ${theme === "dark" ? "border-white/[0.06]" : "border-slate-200"}`}>
                      <span>{language === "tr" ? "Önbellek temizliği:" : "Cache reset:"}</span>
                      <button
                        onClick={() => updateService.applyUpdate()}
                        className="text-blue-400 hover:underline text-xs font-medium"
                      >
                        {language === "tr" ? "Önbelleği Boşalt ve Yenile" : "Clear Cache & Reload"}
                      </button>
                    </div>
                  </div>
                </div>

                <div
                  className={`pt-4 border-t ${theme === "dark" ? "border-white/[0.07]" : "border-slate-200"}`}
                >
                  <button
                    onClick={handleLogout}
                    className="w-full flex items-center justify-center gap-2 text-red-400 hover:bg-red-500/10 p-3.5 rounded-2xl font-semibold text-sm transition-colors"
                  >
                    <LogOut size={17} />
                    {t.logout}
                  </button>
                </div>
              </div>
            </div>
          </div>
        )}
      </div>{" "}
      {/* Close Chat Area */}
      {/* User Profile Modal */}
      <ProfileModal
        user={user}
        isOpen={isProfileOpen}
        onClose={() => setIsProfileOpen(false)}
        onUpdate={(updated) => setUser(updated)}
        language={language}
        theme={theme}
      />

      <CameraModal
        isOpen={isCameraOpen}
        onClose={() => setIsCameraOpen(false)}
        onCapture={handleCameraCapture}
        theme={theme}
      />

      {shareDialogUrl && (
        <div className="fixed inset-0 z-[100] flex items-center justify-center p-4 bg-black/70 backdrop-blur-md">
          <div className={`w-full max-w-md p-6 rounded-3xl shadow-2xl border backdrop-blur-2xl ${theme === "dark" ? "bg-[#10141f]/90 border-white/[0.09] text-white" : "bg-white/92 border-slate-200/90 text-slate-900"}`}>
            <h3 className="text-lg font-bold mb-2">
              {language === 'tr' ? "Sohbet Paylaşımı" : "Share Chat"}
            </h3>
            <p className={`mb-4 text-xs ${theme === "dark" ? "text-zinc-400" : "text-slate-600"}`}>
              {language === 'tr' ? "Bağlantıyı kopyalayarak bu sohbeti paylaşabilirsiniz." : "Copy the link to share this chat."}
            </p>
            <div className="flex items-center gap-2 mb-5">
              <input
                type="text"
                readOnly
                value={shareDialogUrl}
                onClick={(e) => (e.target as HTMLInputElement).select()}
                className={`flex-1 p-3 rounded-xl border text-xs outline-none ${theme === "dark" ? "bg-white/[0.04] border-white/[0.08] text-zinc-300" : "bg-slate-50 border-slate-200 text-slate-700"}`}
              />
              <button
                onClick={async () => {
                  try {
                    await navigator.clipboard.writeText(shareDialogUrl);
                    alert(language === 'tr' ? "Kopyalandı." : "Copied.");
                  } catch (e) {
                    try {
                      const textArea = document.createElement("textarea");
                      textArea.value = shareDialogUrl;
                      document.body.appendChild(textArea);
                      textArea.focus();
                      textArea.select();
                      document.execCommand('copy');
                      document.body.removeChild(textArea);
                      alert(language === 'tr' ? "Kopyalandı." : "Copied.");
                    } catch (err) {
                      alert(language === 'tr' ? "Lütfen bağlantıyı elle kopyalayın." : "Please copy manually.");
                    }
                  }
                }}
                className="px-4 py-3 bg-blue-600 hover:bg-blue-500 text-white rounded-xl text-xs font-semibold transition-colors"
              >
                {language === 'tr' ? "Kopyala" : "Copy"}
              </button>
            </div>
            <button
              onClick={() => setShareDialogUrl(null)}
              className={`w-full py-2.5 rounded-xl text-sm font-semibold transition-colors border ${theme === "dark" ? "bg-white/[0.05] hover:bg-white/[0.09] border-white/[0.08] text-white" : "bg-slate-100 hover:bg-slate-200 border-slate-200 text-slate-900"}`}
            >
              {language === 'tr' ? "Kapat" : "Close"}
            </button>
          </div>
        </div>
      )}

      <audio ref={audioRef} className="hidden" />

      <AnimatePresence>
        {showUpgradeAnimation && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0, transition: { duration: 0.35 } }}
            onClick={() => {
              if (proAnimTimerRef.current) window.clearTimeout(proAnimTimerRef.current);
              setShowUpgradeAnimation(false);
              setShowProWelcome(true);
            }}
            className="fixed inset-0 z-[200] bg-[#070a12]/90 backdrop-blur-2xl flex flex-col items-center justify-center overflow-hidden cursor-pointer select-none"
          >
            {/* Subtle luminous radial glow */}
            <motion.div
              initial={{ opacity: 0, scale: 0.7 }}
              animate={{ opacity: [0, 0.9, 0.55], scale: [0.7, 1.08, 1] }}
              transition={{ duration: 1.5, ease: "easeOut" }}
              className="pointer-events-none absolute w-[420px] h-[420px] rounded-full bg-radial from-amber-400/20 via-blue-500/10 to-transparent blur-3xl"
            />
            <div className="relative z-10 flex flex-col items-center justify-center space-y-4 text-center px-6">
              <motion.div
                initial={{ opacity: 0, scale: 0.92, y: 10 }}
                animate={{ opacity: 1, scale: 1, y: 0 }}
                transition={{ duration: 0.5, ease: [0.16, 1, 0.3, 1] }}
                className="flex items-baseline gap-2.5"
              >
                <span className="text-4xl md:text-5xl font-bold text-white tracking-tight">
                  CNR
                </span>
                <span className="text-4xl md:text-5xl font-bold text-amber-400 tracking-tight">
                  PRO
                </span>
              </motion.div>

              <motion.div
                initial={{ opacity: 0, scaleX: 0.3 }}
                animate={{ opacity: 1, scaleX: 1 }}
                transition={{ delay: 0.25, duration: 0.6, ease: "easeOut" }}
                className="w-28 h-[2px] rounded-full bg-gradient-to-r from-transparent via-amber-400/80 to-transparent"
              />

              <motion.p
                initial={{ opacity: 0, y: 6 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: 0.45, duration: 0.45 }}
                className="text-sm md:text-base text-zinc-300 font-medium tracking-wide"
              >
                {t.proAnimAiActive}
              </motion.p>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      <AnimatePresence>
        {showProWelcome && (
          <div
            className="fixed inset-0 z-[150] flex items-center justify-center p-4 bg-black/60 backdrop-blur-md"
            onClick={() => setShowProWelcome(false)}
          >
            <motion.div
              initial={{ opacity: 0, scale: 0.95, y: 12 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.96, y: 8 }}
              transition={{ duration: 0.25 }}
              onClick={(e) => e.stopPropagation()}
              className="w-full max-w-md p-6 sm:p-7 rounded-3xl shadow-2xl bg-[#10141f]/95 backdrop-blur-2xl border border-amber-500/25 relative text-center"
            >
              <div className="flex justify-center mb-4">
                <div className="w-12 h-12 bg-amber-500/15 border border-amber-500/30 rounded-2xl flex items-center justify-center">
                  <Sparkles className="text-amber-400 w-6 h-6" />
                </div>
              </div>

              <h2 className="text-xl font-bold text-white mb-1.5 tracking-tight">
                {t.proWelcomeTitle}
              </h2>
              <p className="text-zinc-400 text-xs sm:text-sm mb-5 leading-relaxed">
                {t.proWelcomeSubtitle}
              </p>

              <div className="grid grid-cols-3 gap-2 mb-5 text-left">
                <div className="p-3 rounded-2xl bg-white/[0.03] border border-white/[0.07]">
                  <Cpu size={16} className="text-amber-400 mb-1.5" />
                  <p className="text-[11px] font-semibold text-zinc-200 leading-tight">{t.proFeature1Title}</p>
                </div>
                <div className="p-3 rounded-2xl bg-white/[0.03] border border-white/[0.07]">
                  <Zap size={16} className="text-blue-400 mb-1.5" />
                  <p className="text-[11px] font-semibold text-zinc-200 leading-tight">{t.proFeature2Title}</p>
                </div>
                <div className="p-3 rounded-2xl bg-white/[0.03] border border-white/[0.07]">
                  <Search size={16} className="text-emerald-400 mb-1.5" />
                  <p className="text-[11px] font-semibold text-zinc-200 leading-tight">{t.proFeature3Title}</p>
                </div>
              </div>

              <button
                type="button"
                onClick={() => setShowProWelcome(false)}
                className="w-full py-2.5 bg-amber-400 text-zinc-950 hover:bg-amber-300 rounded-xl font-semibold text-sm transition-colors flex items-center justify-center"
              >
                {t.proWelcomeStartBtn}
              </button>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* Universal Live Update Modal for Web, Mobile & APK */}
      <UpdateModal
        isOpen={isUpdateModalOpen}
        updateInfo={updateInfo}
        onClose={() => setIsUpdateModalOpen(false)}
        theme={theme}
        language={language}
      />

      {/* Hey CNR & Device Control Modal */}
      <DeviceControlModal
        isOpen={isDeviceControlModalOpen}
        onClose={() => setIsDeviceControlModalOpen(false)}
        theme={theme}
        language={language}
        wakeEnabled={wakeEnabled}
        wakePhase={wakePhase}
        wakeStatusText={wakeStatusText}
        onToggleWake={handleToggleWake}
        alwaysOnBoot={alwaysOnBoot}
        onToggleAlwaysOnBoot={handleToggleAlwaysOnBoot}
        keepAliveEnabled={keepAliveEnabled}
        wakeLockActive={wakeLockActive}
        onToggleKeepAlive={(next) => {
          void handleToggleKeepAlive(next);
        }}
        bridgeConnected={bridgeConnected}
        bridgePlatform={bridgePlatform}
        discoveredApps={discoveredApps}
        onRefreshBridge={refreshBridgeAndApps}
        backgroundTasks={backgroundTasks}
        onEnqueueBackgroundTask={handleEnqueueBackgroundTask}
        onClearBackgroundTasks={handleClearBackgroundTasks}
        onRunCommand={(cmd) => {
          void handleDeviceVoiceCommand(cmd);
        }}
      />

    </div>
  );
};

export default App;
