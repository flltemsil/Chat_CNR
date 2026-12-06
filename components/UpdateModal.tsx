import React, { useState } from 'react';
import { Sparkles, RefreshCw, CheckCircle2, ArrowRight, X } from 'lucide-react';
import { UpdateInfo, updateService } from '../services/updateService';
import { APP_VERSION } from '../version';

interface UpdateModalProps {
  isOpen: boolean;
  updateInfo: UpdateInfo | null;
  onClose: () => void;
  theme?: 'dark' | 'light';
  language?: string;
}

export const UpdateModal: React.FC<UpdateModalProps> = ({
  isOpen,
  updateInfo,
  onClose,
  theme = 'dark',
  language = 'tr'
}) => {
  const [isUpdating, setIsUpdating] = useState(false);
  const isTr = language === 'tr';

  if (!isOpen || !updateInfo) return null;

  const isDark = theme === 'dark';
  const targetVersion = updateInfo.version || APP_VERSION;
  const notes = updateInfo.releaseNotes && updateInfo.releaseNotes.length > 0
    ? updateInfo.releaseNotes
    : [
        isTr ? 'Arayüz ve dokunmatik kontroller güncellendi.' : 'UI and touch controls updated.',
        isTr ? 'Performans ve kararlılık iyileştirildi.' : 'Performance and stability improved.',
        isTr ? 'Önbellek yönetimi optimize edildi.' : 'Cache handling optimized.'
      ];

  const handleUpdate = async () => {
    setIsUpdating(true);
    try {
      await updateService.applyUpdate();
    } catch (e) {
      console.error('Update apply error:', e);
      window.location.reload();
    }
  };

  return (
    <div className="fixed inset-0 z-[250] flex items-center justify-center p-4 bg-black/70 backdrop-blur-md">
      <div
        className={`w-full max-w-md border rounded-3xl p-6 shadow-2xl flex flex-col relative overflow-hidden backdrop-blur-2xl ${
          isDark ? 'bg-[#10141f]/90 border-white/[0.09] text-white' : 'bg-white/92 border-slate-200/90 text-slate-900'
        }`}
      >
        <div className="flex items-start justify-between mb-4">
          <div className="flex items-center gap-3">
            <div className="w-11 h-11 rounded-2xl bg-blue-600/15 border border-blue-500/25 flex items-center justify-center text-blue-500 shrink-0">
              <Sparkles size={20} />
            </div>
            <div>
              <div className={`flex items-center gap-2 text-xs ${isDark ? 'text-zinc-400' : 'text-slate-500'}`}>
                <span className="font-semibold text-blue-500">{isTr ? 'Güncelleme' : 'Update'}</span>
                <span>·</span>
                <span className="tabular-nums font-mono">
                  v{APP_VERSION} → <strong className={isDark ? 'text-white' : 'text-slate-900'}>v{targetVersion}</strong>
                </span>
              </div>
              <h2 className="text-lg font-bold mt-0.5">
                {isTr ? 'Yeni Sürüm Hazır' : 'New Version Ready'}
              </h2>
            </div>
          </div>
          <button
            onClick={onClose}
            className={`p-1.5 rounded-xl transition-colors ${
              isDark ? 'text-zinc-400 hover:bg-white/[0.06]' : 'text-slate-500 hover:bg-slate-100'
            }`}
          >
            <X size={18} />
          </button>
        </div>

        <p className={`text-xs leading-relaxed mb-4 ${isDark ? 'text-zinc-400' : 'text-slate-600'}`}>
          {isTr
            ? 'CNR güncel sürümüyle yenilendi. Web ve mobil oturumlarda güncel deneyimi kullanmak için yenileyebilirsiniz.'
            : 'CNR has been updated with the latest release. Refresh to apply the latest changes.'}
        </p>

        {/* Release notes */}
        <div
          className={`border rounded-2xl p-4 mb-5 space-y-2.5 max-h-48 overflow-y-auto custom-scrollbar ${
            isDark ? 'bg-white/[0.03] border-white/[0.08]' : 'bg-slate-50/85 border-slate-200'
          }`}
        >
          <div className="text-xs font-semibold text-blue-500 flex items-center gap-1.5">
            <CheckCircle2 size={13} />
            {isTr ? 'Değişiklik Notları' : 'Release Notes'}
          </div>
          {notes.map((note, idx) => (
            <div key={idx} className="flex items-start gap-2 text-xs">
              <span className="text-blue-500 font-bold shrink-0 mt-0.5">•</span>
              <span className={isDark ? 'text-zinc-300' : 'text-slate-700'}>{note}</span>
            </div>
          ))}
        </div>

        {/* Action Buttons */}
        <div className="flex flex-col sm:flex-row gap-2.5">
          <button
            onClick={handleUpdate}
            disabled={isUpdating}
            className="flex-1 py-2.5 px-4 bg-blue-600 hover:bg-blue-500 text-white rounded-xl text-sm font-semibold flex items-center justify-center gap-2 transition-colors disabled:opacity-50"
          >
            {isUpdating ? (
              <>
                <RefreshCw size={15} className="animate-spin" />
                <span>{isTr ? 'Yenileniyor...' : 'Updating...'}</span>
              </>
            ) : (
              <>
                <span>{isTr ? 'Şimdi Güncelle' : 'Update Now'}</span>
                <ArrowRight size={15} />
              </>
            )}
          </button>
          <button
            onClick={onClose}
            disabled={isUpdating}
            className={`py-2.5 px-4 rounded-xl text-sm font-semibold transition-colors border ${
              isDark
                ? 'bg-white/[0.04] hover:bg-white/[0.08] text-zinc-300 border-white/[0.08]'
                : 'bg-white hover:bg-slate-100 text-slate-700 border-slate-200'
            }`}
          >
            {isTr ? 'Daha Sonra' : 'Later'}
          </button>
        </div>
      </div>
    </div>
  );
};
