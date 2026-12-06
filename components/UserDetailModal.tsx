import React, { useState } from 'react';
import {
  X,
  User,
  Mail,
  Clock,
  Crown,
  Activity,
  Bell,
  Send,
  CheckCircle2,
} from 'lucide-react';
import { UserProfile, Language } from '../types';
import { notificationService } from '../services/notificationService';
import { translations } from '../translations';

interface UserDetailModalProps {
  user: UserProfile | null;
  isOpen: boolean;
  onClose: () => void;
  onTogglePro: (user: UserProfile) => Promise<void>;
  theme?: 'dark' | 'light';
  language?: Language;
}

export const UserDetailModal: React.FC<UserDetailModalProps> = ({
  user,
  isOpen,
  onClose,
  onTogglePro,
  theme = 'dark',
  language = 'tr',
}) => {
  const t = translations[language] || translations.tr;
  const isDark = theme === 'dark';
  const [isSendingNotif, setIsSendingNotif] = useState(false);
  const [notifMessage, setNotifMessage] = useState('');
  const [notifSentSuccess, setNotifSentSuccess] = useState(false);
  const [isProLoading, setIsProLoading] = useState(false);

  if (!isOpen || !user) return null;

  const todayStr = new Date().toISOString().split('T')[0];
  const todayVisits =
    user.dailyVisits && typeof user.dailyVisits[todayStr] === 'number'
      ? user.dailyVisits[todayStr]
      : user.lastVisitDate === todayStr
      ? user.todayVisits || 1
      : 0;

  let isOnline = false;
  if (user.isOnline && user.lastActive) {
    const lastActiveTime = (user.lastActive as any).toDate
      ? (user.lastActive as any).toDate().getTime()
      : new Date(user.lastActive).getTime();
    isOnline = Date.now() - lastActiveTime < 3 * 60 * 1000;
  }

  const formatDateTime = (d: any) => {
    if (!d) return language === 'tr' ? 'Henüz kaydedilmedi' : 'Not recorded yet';
    const dateObj = d.toDate ? d.toDate() : new Date(d);
    return dateObj.toLocaleString(language === 'tr' ? 'tr-TR' : 'en-US', {
      day: '2-digit',
      month: 'long',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    });
  };

  const recentDays = Array.from({ length: 5 }, (_, i) => {
    const dt = new Date();
    dt.setDate(dt.getDate() - i);
    const dateKey = dt.toISOString().split('T')[0];
    const dayLabel =
      i === 0
        ? (language === 'tr' ? 'Bugün' : 'Today')
        : i === 1
        ? (language === 'tr' ? 'Dün' : 'Yesterday')
        : dt.toLocaleDateString(language === 'tr' ? 'tr-TR' : 'en-US', { weekday: 'short', day: 'numeric', month: 'numeric' });
    const count = user.dailyVisits?.[dateKey] || (dateKey === todayStr ? todayVisits : 0);
    return { dateKey, dayLabel, count };
  });

  const handleSendDirectNotification = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!notifMessage.trim()) return;
    setIsSendingNotif(true);
    try {
      await notificationService.sendBroadcastNotification(
        `CNR: ${user.name}`,
        notifMessage.trim(),
        'monthly',
        'dorukaliarslan20@gmail.com',
        user.uid
      );
      setNotifSentSuccess(true);
      setNotifMessage('');
      setTimeout(() => setNotifSentSuccess(false), 4000);
    } catch (err) {
      console.error('Failed to send notification to user:', err);
      alert(language === 'tr' ? 'Bildirim gönderilirken bir sorun oluştu.' : 'Failed to send notification.');
    } finally {
      setIsSendingNotif(false);
    }
  };

  const handleProClick = async () => {
    setIsProLoading(true);
    try {
      await onTogglePro(user);
    } finally {
      setIsProLoading(false);
    }
  };

  return (
    <div
      id="user-detail-modal-backdrop"
      className="fixed inset-0 z-[220] flex items-center justify-center p-3 sm:p-4 bg-black/70 backdrop-blur-md"
    >
      <div
        id="user-detail-modal-container"
        className={`w-full max-w-lg max-h-[90vh] overflow-y-auto custom-scrollbar border rounded-3xl p-5 sm:p-6 shadow-2xl flex flex-col backdrop-blur-2xl ${
          isDark
            ? 'bg-[#10141f]/90 border-white/[0.09] text-white'
            : 'bg-white/92 border-slate-200/90 text-slate-900'
        }`}
      >
        {/* Header */}
        <div className={`flex items-center justify-between pb-4 border-b ${isDark ? 'border-white/[0.07]' : 'border-slate-200/80'}`}>
          <div className="flex items-center gap-2.5">
            <div className="p-2 rounded-xl bg-blue-500/12 text-blue-500">
              <User size={18} />
            </div>
            <div>
              <h2 className="text-base font-bold">
                {language === 'tr' ? 'Kullanıcı Profili ve İstatistikler' : 'User Profile & Statistics'}
              </h2>
              <p className="text-xs text-zinc-500 font-mono">ID: {user.uid.slice(0, 10)}...</p>
            </div>
          </div>
          <button
            id="user-detail-close-btn"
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

        {/* User Identity Card */}
        <div className="py-5 flex flex-col sm:flex-row items-center sm:items-start gap-4">
          <div className="relative">
            <div className="w-14 h-14 rounded-2xl bg-blue-600 flex items-center justify-center text-white font-bold text-xl">
              {user.name ? user.name[0].toUpperCase() : 'U'}
            </div>
            <span
              className={`absolute -bottom-1 -right-1 w-3.5 h-3.5 rounded-full border-2 ${
                isDark ? 'border-[#10141f]' : 'border-white'
              } ${isOnline ? 'bg-emerald-500' : 'bg-zinc-500'}`}
              title={isOnline ? (language === 'tr' ? 'Çevrimiçi' : 'Online') : (language === 'tr' ? 'Çevrimdışı' : 'Offline')}
            />
          </div>

          <div className="flex-1 text-center sm:text-left space-y-1">
            <div className="flex flex-wrap items-center justify-center sm:justify-start gap-2">
              <h3 className="text-lg font-bold">{user.name}</h3>
              <span className={`text-xs font-medium ${isDark ? 'text-zinc-400' : 'text-slate-500'}`}>
                · {user.role === 'admin' ? t.adminKurucu : t.adminMember}
                {user.isPro ? ' · CNR PRO' : ''}
              </span>
            </div>

            <p className={`text-xs flex items-center justify-center sm:justify-start gap-1.5 ${isDark ? 'text-zinc-400' : 'text-slate-600'}`}>
              <Mail size={13} className="text-zinc-500" />
              <span>{user.email || (language === 'tr' ? 'E-posta bulunmuyor' : 'No email available')}</span>
            </p>

            <p className="text-[11px] text-zinc-500 flex items-center justify-center sm:justify-start gap-1.5 pt-0.5">
              <Clock size={12} />
              <span>
                {language === 'tr' ? 'Son Aktiflik:' : 'Last Active:'} {formatDateTime(user.lastActive || user.lastLogin)}
              </span>
            </p>
          </div>
        </div>

        {/* Today's Visits Stat Card */}
        <div
          className={`p-4 rounded-2xl border mb-4 ${
            isDark
              ? 'bg-white/[0.03] border-white/[0.08]'
              : 'bg-slate-50/85 border-slate-200'
          }`}
        >
          <div className="flex items-center justify-between gap-2 mb-2">
            <div className="flex items-center gap-2">
              <Activity size={15} className="text-blue-500" />
              <span className="text-xs font-semibold text-blue-500">
                {language === 'tr' ? 'Bugünkü Giriş Özeti' : "Today's Visit Summary"}
              </span>
            </div>
            <span className="text-[11px] font-medium text-zinc-500">
              {new Date().toLocaleDateString(language === 'tr' ? 'tr-TR' : 'en-US', { day: 'numeric', month: 'long', year: 'numeric' })}
            </span>
          </div>

          <div className="flex items-baseline gap-2.5 my-1.5">
            <span className="text-3xl font-bold text-blue-500 tabular-nums">
              {todayVisits}
            </span>
            <span className={`text-xs font-medium ${isDark ? 'text-zinc-400' : 'text-slate-600'}`}>
              {language === 'tr' ? 'oturum açma / ziyaret' : 'visits today'}
            </span>
          </div>

          <div className={`mt-3 pt-3 border-t ${isDark ? 'border-white/[0.06]' : 'border-slate-200/80'}`}>
            <span className="text-[11px] font-medium text-zinc-500 block mb-2">
              {language === 'tr' ? 'Son 5 Gün' : 'Last 5 Days'}
            </span>
            <div className="grid grid-cols-5 gap-2 text-center">
              {recentDays.map((d, i) => (
                <div
                  key={d.dateKey}
                  className={`p-2 rounded-xl border flex flex-col items-center justify-center ${
                    i === 0
                      ? 'bg-blue-600/12 border-blue-500/30 text-blue-400'
                      : isDark
                      ? 'bg-white/[0.03] border-white/[0.06] text-zinc-400'
                      : 'bg-white border-slate-200 text-slate-600'
                  }`}
                >
                  <span className="text-[10px] font-medium">{d.dayLabel}</span>
                  <span className="text-sm font-bold mt-0.5 tabular-nums">{d.count}</span>
                </div>
              ))}
            </div>
          </div>
        </div>

        {/* PRO Subscription Management Section */}
        <div
          className={`p-4 rounded-2xl border mb-4 space-y-3 ${
            isDark ? 'bg-white/[0.03] border-white/[0.08]' : 'bg-slate-50/85 border-slate-200'
          }`}
        >
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Crown size={16} className="text-amber-500" />
              <span className="text-sm font-semibold">
                {language === 'tr' ? 'CNR PRO Durumu' : 'CNR PRO Status'}
              </span>
            </div>
            <span className={`text-xs font-medium ${user.isPro ? 'text-amber-400' : 'text-zinc-500'}`}>
              {user.isPro
                ? (() => {
                    if (!user.proExpiresAt) return language === 'tr' ? 'Aktif PRO' : 'Active PRO';
                    const exp = (user.proExpiresAt as any).toDate
                      ? (user.proExpiresAt as any).toDate()
                      : new Date(user.proExpiresAt);
                    const diffDays = Math.max(0, Math.ceil((exp.getTime() - Date.now()) / (1000 * 60 * 60 * 24)));
                    return `PRO · ${diffDays} ${t.proDaysLeft}`;
                  })()
                : (language === 'tr' ? 'Standart Üye' : 'Standard Member')}
            </span>
          </div>

          <div className="flex items-center justify-between gap-3 pt-1">
            <p className={`text-xs leading-relaxed ${isDark ? 'text-zinc-400' : 'text-slate-600'}`}>
              {user.isPro
                ? (language === 'tr' ? 'Kullanıcı şu anda CNR PRO öncelikli erişim ve derin analiz özelliklerini kullanıyor.' : 'This user currently has CNR PRO priority access and deep reasoning enabled.')
                : (language === 'tr' ? '1 aylığına PRO tanımlayabilir veya istediğiniz zaman kapatabilirsiniz.' : 'Activate PRO for 1 month or disable it anytime.')}
            </p>
            <button
              id="user-detail-toggle-pro-btn"
              type="button"
              disabled={isProLoading}
              onClick={handleProClick}
              className={`px-3.5 py-2 rounded-xl text-xs font-semibold transition-colors shrink-0 ${
                user.isPro
                  ? 'bg-red-500/15 text-red-400 border border-red-500/30 hover:bg-red-500/25'
                  : 'bg-amber-500 hover:bg-amber-400 text-zinc-950'
              }`}
            >
              {isProLoading ? (language === 'tr' ? 'İşleniyor...' : 'Processing...') : user.isPro ? t.proTurnOff : t.proTurnOn}
            </button>
          </div>
        </div>

        {/* Send Direct Notification to this User */}
        <div
          className={`p-4 rounded-2xl border space-y-3 ${
            isDark ? 'bg-white/[0.03] border-white/[0.08]' : 'bg-slate-50/85 border-slate-200'
          }`}
        >
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Bell size={16} className="text-blue-500" />
              <span className="text-sm font-semibold">
                {language === 'tr' ? 'Kullanıcıya Bildirim Gönder' : 'Send Direct Notification'}
              </span>
            </div>
            <span className="text-[11px] text-zinc-500">
              Uygulama içi bildirim
            </span>
          </div>

          <form onSubmit={handleSendDirectNotification} className="space-y-2.5">
            <input
              type="text"
              value={notifMessage}
              onChange={(e) => setNotifMessage(e.target.value)}
              placeholder={language === 'tr' ? 'Bildirim mesajı yazın...' : 'Write a notification message...'}
              className={`w-full px-3.5 py-2.5 rounded-xl text-xs border transition-colors focus:outline-none focus:border-blue-500/60 ${
                isDark
                  ? 'bg-white/[0.04] border-white/[0.08] text-white placeholder:text-zinc-500'
                  : 'bg-white border-slate-200 text-slate-900 placeholder:text-slate-400'
              }`}
            />

            <div className="flex items-center justify-between gap-2">
              <button
                type="button"
                onClick={() =>
                  setNotifMessage(
                    language === 'tr'
                      ? 'CNR Hatırlatıcı: Yeni güncellemeler ve web arama iyileştirmeleri kullanıma hazır.'
                      : 'CNR Reminder: Latest updates and web search improvements are ready.'
                  )
                }
                className="text-xs text-blue-500 hover:underline font-medium"
              >
                + {language === 'tr' ? 'Şablon Ekle' : 'Insert Template'}
              </button>

              <button
                id="user-detail-send-notif-btn"
                type="submit"
                disabled={isSendingNotif || !notifMessage.trim()}
                className="flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl bg-blue-600 hover:bg-blue-500 text-white text-xs font-semibold transition-colors disabled:opacity-40"
              >
                <Send size={12} />
                <span>{isSendingNotif ? (language === 'tr' ? 'Gönderiliyor...' : 'Sending...') : (language === 'tr' ? 'Gönder' : 'Send')}</span>
              </button>
            </div>
          </form>

          {notifSentSuccess && (
            <div className="p-2.5 rounded-xl bg-emerald-500/15 border border-emerald-500/30 text-emerald-400 text-xs flex items-center gap-2">
              <CheckCircle2 size={14} />
              <span>{language === 'tr' ? 'Bildirim kullanıcıya iletildi.' : 'Notification sent.'}</span>
            </div>
          )}
        </div>

        {/* Footer Actions */}
        <div className={`pt-4 mt-2 flex items-center justify-between border-t ${isDark ? 'border-white/[0.07]' : 'border-slate-200/80'}`}>
          <a
            href={`mailto:${user.email}?subject=CNR%20Bilgi`}
            className={`text-xs font-semibold flex items-center gap-1.5 transition-colors ${isDark ? 'text-zinc-400 hover:text-white' : 'text-slate-600 hover:text-slate-900'}`}
          >
            <Mail size={13} />
            <span>{language === 'tr' ? 'E-posta Gönder' : 'Email Directly'}</span>
          </a>

          <button
            onClick={onClose}
            className={`px-4 py-2 rounded-xl text-xs font-semibold transition-colors ${
              isDark
                ? 'bg-white/[0.06] hover:bg-white/[0.1] text-zinc-200'
                : 'bg-slate-100 hover:bg-slate-200 text-slate-800'
            }`}
          >
            {t.close}
          </button>
        </div>
      </div>
    </div>
  );
};
