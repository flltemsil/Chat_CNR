import React, { useState } from 'react';
import {
  X,
  Bell,
  Send,
  CheckCircle2,
  Clock,
  Volume2
} from 'lucide-react';
import { notificationService } from '../services/notificationService';
import { Language } from '../types';

interface BroadcastNotificationModalProps {
  isOpen: boolean;
  onClose: () => void;
  theme?: 'dark' | 'light';
  language?: Language;
  userCount: number;
}

export const BroadcastNotificationModal: React.FC<BroadcastNotificationModalProps> = ({
  isOpen,
  onClose,
  theme = 'dark',
  language = 'tr',
  userCount,
}) => {
  const isTr = language === 'tr';
  const isDark = theme === 'dark';
  const defaultTitle = isTr ? 'CNR Aylık Duyuru' : 'CNR Monthly Update';
  const defaultMsg = isTr
    ? 'Yeni model güncellemeleri, sohbet içi görsel arama ve iyileştirmeler yayında.'
    : 'New model updates, inline image lookup, and workspace improvements are available.';

  const [title, setTitle] = useState(defaultTitle);
  const [message, setMessage] = useState(defaultMsg);
  const [notifType, setNotifType] = useState<'monthly' | 'announcement'>('monthly');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  if (!isOpen) return null;

  const presets = [
    {
      label: isTr ? 'Aylık Hatırlatıcı' : 'Monthly Reminder',
      type: 'monthly' as const,
      title: isTr ? 'CNR Aylık Duyuru' : 'CNR Monthly Update',
      msg: isTr
        ? 'Yeni güncellemeler, web arama geliştirmeleri ve arka plan bildirim desteği yayında.'
        : 'New updates, web search enhancements, and background response alerts are now live.',
    },
    {
      label: isTr ? 'Sürüm Duyurusu' : 'Release Announcement',
      type: 'announcement' as const,
      title: isTr ? 'CNR Yeni Sürüm Yayında' : 'CNR New Version Released',
      msg: isTr
        ? 'Uygulamaya CNR, CNR PRO ve CNR APEX seçenekleri ile yenilenmiş çalışma alanı eklendi.'
        : 'Updated workspace with CNR, CNR PRO, and CNR APEX options is now live.',
    },
    {
      label: isTr ? 'PRO Bilgilendirmesi' : 'PRO Overview',
      type: 'monthly' as const,
      title: isTr ? 'CNR PRO Erişimi' : 'CNR PRO Access',
      msg: isTr
        ? 'Derin araştırma ve öncelikli yanıt kapasitesi için CNR PRO seçeneklerini inceleyebilirsiniz.'
        : 'Explore CNR PRO for deeper reasoning and priority response capacity.',
    },
  ];

  const handleSend = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim() || !message.trim()) return;

    setIsSubmitting(true);
    try {
      await notificationService.sendBroadcastNotification(
        title.trim(),
        message.trim(),
        notifType,
        'dorukaliarslan20@gmail.com',
        'all'
      );
      setSuccessMsg(
        isTr
          ? `Bildirim ${userCount} kayıtlı kullanıcıya yayınlandı.`
          : `Notification sent to ${userCount} registered users.`
      );
      setTimeout(() => {
        setSuccessMsg(null);
        onClose();
      }, 2500);
    } catch (err: any) {
      console.error(err);
      alert((isTr ? 'Bildirim gönderilirken bir hata oluştu: ' : 'Error sending notification: ') + (err.message || ''));
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleTestLocal = () => {
    notificationService.requestPermission().then((granted) => {
      if (granted) {
        notificationService.showLocalNotification(title, {
          body: message,
        });
      } else {
        alert(
          isTr
            ? 'Tarayıcı bildirim izni verilmedi. Lütfen tarayıcı ayarlarından izin verin.'
            : 'Notification permission not granted. Please enable notifications in browser settings.'
        );
      }
    });
  };

  return (
    <div
      id="broadcast-notif-modal-backdrop"
      className="fixed inset-0 z-[230] flex items-center justify-center p-3 sm:p-4 bg-black/70 backdrop-blur-md"
    >
      <div
        id="broadcast-notif-modal-container"
        className={`w-full max-w-lg max-h-[90vh] overflow-y-auto custom-scrollbar border rounded-3xl p-5 sm:p-6 shadow-2xl flex flex-col backdrop-blur-2xl ${
          isDark
            ? 'bg-[#10141f]/90 border-white/[0.09] text-white'
            : 'bg-white/92 border-slate-200/90 text-slate-900'
        }`}
      >
        {/* Header */}
        <div className={`flex items-center justify-between pb-4 border-b ${isDark ? 'border-white/[0.07]' : 'border-slate-200/80'}`}>
          <div className="flex items-center gap-2.5">
            <div className="p-2 rounded-xl bg-amber-500/12 text-amber-500">
              <Bell size={18} />
            </div>
            <div>
              <h2 className="text-base font-bold">
                {isTr ? 'Genel Bildirim Yayınla' : 'Broadcast Notification'}
              </h2>
              <p className="text-xs text-zinc-500 tabular-nums">
                {isTr
                  ? `${userCount} kayıtlı kullanıcıya gönderilecek`
                  : `Will be delivered to ${userCount} registered users`}
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            className={`p-2 rounded-xl transition-colors ${
              isDark
                ? 'text-zinc-400 hover:bg-white/[0.06] hover:text-white'
                : 'text-slate-500 hover:bg-slate-100 hover:text-slate-900'
            }`}
          >
            <X size={18} />
          </button>
        </div>

        {/* Informative Explanation */}
        <div className="py-4">
          <div className="p-3.5 rounded-2xl bg-blue-500/10 border border-blue-500/20 text-blue-400 text-xs flex items-start gap-2.5">
            <Clock size={15} className="shrink-0 mt-0.5" />
            <div className="space-y-1">
              <p className="font-semibold">
                {isTr ? 'Aylık Bildirim Döngüsü' : 'Monthly Notification Cycle'}
              </p>
              <p className="leading-relaxed opacity-90 text-[11px]">
                {isTr
                  ? 'Kullanıcılar uygulamayı açtıklarında 30 gün geçmişse sistem hatırlatıcıyı tetikler. Buradan doğrudan da duyuru yayınlayabilirsiniz.'
                  : 'Monthly reminders trigger every 30 days on visit, or you can broadcast an announcement directly from here.'}
              </p>
            </div>
          </div>
        </div>

        {/* Presets */}
        <div className="space-y-2 mb-4">
          <label className="text-xs font-medium text-zinc-500 block">
            {isTr ? 'Hazır Şablonlar' : 'Quick Presets'}
          </label>
          <div className="flex flex-wrap gap-2">
            {presets.map((p, idx) => (
              <button
                key={idx}
                type="button"
                onClick={() => {
                  setTitle(p.title);
                  setMessage(p.msg);
                  setNotifType(p.type);
                }}
                className={`text-xs px-3 py-1.5 rounded-xl border transition-colors ${
                  title === p.title
                    ? 'bg-amber-500/15 border-amber-500/40 text-amber-400 font-semibold'
                    : isDark
                    ? 'bg-white/[0.04] border-white/[0.08] text-zinc-400 hover:text-zinc-200'
                    : 'bg-slate-50 border-slate-200 text-slate-700 hover:bg-slate-100'
                }`}
              >
                {p.label}
              </button>
            ))}
          </div>
        </div>

        {/* Form */}
        <form onSubmit={handleSend} className="space-y-4">
          <div className="space-y-1.5">
            <label className="text-xs font-semibold text-zinc-400">
              {isTr ? 'Bildirim Başlığı' : 'Notification Title'}
            </label>
            <input
              type="text"
              required
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder={isTr ? 'Örn: CNR Güncellemesi' : 'e.g. CNR Update'}
              className={`w-full px-4 py-2.5 rounded-xl text-sm border transition-colors focus:outline-none focus:border-amber-500/60 ${
                isDark
                  ? 'bg-white/[0.04] border-white/[0.08] text-white'
                  : 'bg-white border-slate-200 text-slate-900'
              }`}
            />
          </div>

          <div className="space-y-1.5">
            <label className="text-xs font-semibold text-zinc-400">
              {isTr ? 'Bildirim Mesajı' : 'Notification Message'}
            </label>
            <textarea
              required
              rows={3}
              value={message}
              onChange={(e) => setMessage(e.target.value)}
              placeholder={
                isTr
                  ? 'Kullanıcılara iletilecek mesajı yazın...'
                  : 'Write your broadcast message...'
              }
              className={`w-full px-4 py-2.5 rounded-xl text-sm border transition-colors resize-none focus:outline-none focus:border-amber-500/60 ${
                isDark
                  ? 'bg-white/[0.04] border-white/[0.08] text-white'
                  : 'bg-white border-slate-200 text-slate-900'
              }`}
            />
          </div>

          <div className="flex flex-col sm:flex-row items-center justify-between gap-3 pt-2">
            <button
              type="button"
              onClick={handleTestLocal}
              className={`w-full sm:w-auto px-4 py-2.5 rounded-xl border text-xs font-semibold flex items-center justify-center gap-1.5 transition-colors ${
                isDark
                  ? 'border-white/[0.08] bg-white/[0.04] text-zinc-300 hover:bg-white/[0.08]'
                  : 'border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100'
              }`}
            >
              <Volume2 size={14} />
              <span>{isTr ? 'Cihazımda Test Et' : 'Test Locally'}</span>
            </button>

            <button
              type="submit"
              disabled={isSubmitting || !title.trim() || !message.trim()}
              className="w-full sm:w-auto px-5 py-2.5 rounded-xl bg-amber-500 hover:bg-amber-400 text-zinc-950 font-semibold text-xs flex items-center justify-center gap-2 transition-colors disabled:opacity-40"
            >
              <Send size={14} />
              <span>
                {isSubmitting
                  ? (isTr ? 'Gönderiliyor...' : 'Sending...')
                  : (isTr ? 'Tüm Kullanıcılara Gönder' : 'Send to All Users')}
              </span>
            </button>
          </div>
        </form>

        {successMsg && (
          <div className="mt-4 p-3 rounded-2xl bg-emerald-500/15 border border-emerald-500/30 text-emerald-400 text-xs flex items-center gap-2">
            <CheckCircle2 size={15} />
            <span>{successMsg}</span>
          </div>
        )}
      </div>
    </div>
  );
};
