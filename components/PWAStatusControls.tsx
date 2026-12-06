import React, { useState } from 'react';
import { Download, WifiOff, Share, X, CheckCircle2 } from 'lucide-react';
import { useOnlineStatus, usePWAInstall } from '../services/usePWAInstall';

export const OfflineIndicator: React.FC<{ theme?: 'light' | 'dark'; language?: string }> = ({
  theme = 'dark',
  language = 'tr',
}) => {
  const isOnline = useOnlineStatus();
  if (isOnline) return null;

  return (
    <div
      role="status"
      className={`px-3 py-1.5 text-xs font-medium flex items-center justify-center gap-2 border-b ${
        theme === 'dark'
          ? 'bg-amber-950/90 border-amber-500/30 text-amber-200'
          : 'bg-amber-50 border-amber-200 text-amber-900'
      }`}
    >
      <WifiOff size={14} className="shrink-0" />
      <span>
        {language === 'tr'
          ? 'Çevrimdışı mod — önbellekteki sohbetler görüntülenebilir'
          : 'Offline mode — cached sessions remain readable'}
      </span>
    </div>
  );
};

export const PWAInstallButton: React.FC<{
  theme?: 'light' | 'dark';
  language?: string;
  compact?: boolean;
  onFallbackGuide?: () => void;
}> = ({ theme = 'dark', language = 'tr', compact = false, onFallbackGuide }) => {
  const { canInstall, isInstalled, isIOS, promptInstall } = usePWAInstall();
  const [showGuideModal, setShowGuideModal] = useState(false);

  if (isInstalled) {
    if (compact) return null;
    return (
      <div
        className={`px-3 py-2 rounded-xl border text-xs font-medium flex items-center gap-2 ${
          theme === 'dark'
            ? 'bg-emerald-500/10 border-emerald-500/25 text-emerald-400'
            : 'bg-emerald-50 border-emerald-200 text-emerald-700'
        }`}
      >
        <CheckCircle2 size={14} className="shrink-0" />
        <span>{language === 'tr' ? 'CNR Cihaz Uygulaması Olarak Kurulu' : 'Installed on Device'}</span>
      </div>
    );
  }

  const handleClick = async () => {
    if (canInstall) {
      await promptInstall();
      return;
    }
    if (onFallbackGuide) {
      onFallbackGuide();
      return;
    }
    setShowGuideModal(true);
  };

  if (compact && !canInstall && !isIOS) return null;

  return (
    <>
      <button
        type="button"
        onClick={handleClick}
        className={
          compact
            ? `flex items-center gap-1.5 px-2.5 h-9 rounded-xl border text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
                theme === 'dark'
                  ? 'bg-white/[0.04] border-white/[0.08] text-zinc-200 hover:bg-white/[0.09]'
                  : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-100'
              }`
            : `w-full flex items-center justify-center gap-2 px-4 min-h-[44px] rounded-xl text-xs font-semibold transition-colors bg-blue-600 hover:bg-blue-500 text-white`
        }
        title={language === 'tr' ? 'CNR Uygulamasını Cihaza Kur' : 'Install CNR App'}
      >
        {isIOS ? <Share size={14} /> : <Download size={14} />}
        <span>{language === 'tr' ? (compact ? 'Uygulamayı Kur' : 'Cihaza Uygulama Olarak Kur') : 'Install App'}</span>
      </button>

      {showGuideModal && (
        <div className="fixed inset-0 z-[190] flex items-center justify-center p-4 bg-black/65 backdrop-blur-md">
          <div
            className={`w-full max-w-sm rounded-3xl border p-5 shadow-2xl space-y-4 ${
              theme === 'dark'
                ? 'bg-[#10141f] border-white/[0.1] text-zinc-100'
                : 'bg-white border-slate-200 text-slate-900'
            }`}
          >
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-bold">
                {isIOS
                  ? (language === 'tr' ? 'iPhone / iPad Kurulumu' : 'Install on iOS')
                  : (language === 'tr' ? 'Cihaza Uygulama Kurulumu' : 'Install CNR App')}
              </h3>
              <button
                type="button"
                onClick={() => setShowGuideModal(false)}
                className="p-2 rounded-xl hover:bg-white/[0.06]"
              >
                <X size={16} />
              </button>
            </div>
            {isIOS ? (
              <ol className="list-decimal pl-5 space-y-2 text-xs leading-relaxed opacity-85">
                <li>{language === 'tr' ? 'Safari alt çubuğundaki Paylaş simgesine dokunun.' : 'Tap Share in Safari.'}</li>
                <li>{language === 'tr' ? '"Ana Ekrana Ekle" seçeneğini seçin.' : 'Select "Add to Home Screen".'}</li>
                <li>{language === 'tr' ? 'Sağ üstten "Ekle" butonuna basın.' : 'Tap "Add".'}</li>
              </ol>
            ) : (
              <ol className="list-decimal pl-5 space-y-2 text-xs leading-relaxed opacity-85">
                <li>{language === 'tr' ? 'CNR sekmesini Chrome veya Edge tarayıcısında bağımsız sekmede açın.' : 'Open CNR in Chrome or Edge in its own tab.'}</li>
                <li>{language === 'tr' ? 'Adres çubuğunun sağındaki "Yükle" simgesine veya menüden "Uygulamayı Yükle" seçeneğine tıklayın.' : 'Click the Install icon in the address bar or browser menu.'}</li>
                <li>{language === 'tr' ? 'Kurulduğunda masaüstü/telefon uygulaması gibi arka planda çalışacaktır.' : 'Once installed it runs cleanly as a standalone app.'}</li>
              </ol>
            )}
            <button
              type="button"
              onClick={() => setShowGuideModal(false)}
              className="w-full min-h-[44px] rounded-xl bg-blue-600 hover:bg-blue-500 text-white text-xs font-semibold"
            >
              {language === 'tr' ? 'Tamam' : 'Done'}
            </button>
          </div>
        </div>
      )}
    </>
  );
};
