import React, { useState, useEffect } from 'react';
import {
  X,
  Bell,
  CheckCircle2,
  AlertCircle,
  Calendar,
} from 'lucide-react';
import { notificationService } from '../services/notificationService';
import { AppNotification, Language, UserProfile } from '../types';

interface NotificationCenterModalProps {
  isOpen: boolean;
  onClose: () => void;
  user: UserProfile | null;
  notifications: AppNotification[];
  theme?: 'dark' | 'light';
  language?: Language;
}

export const NotificationCenterModal: React.FC<NotificationCenterModalProps> = ({
  isOpen,
  onClose,
  notifications,
  theme = 'dark',
  language = 'tr',
}) => {
  const isTr = language === 'tr';
  const isDark = theme === 'dark';
  const [permission, setPermission] = useState<NotificationPermission>(() =>
    notificationService.getPermissionStatus()
  );
  const [monthlyReminderEnabled, setMonthlyReminderEnabled] = useState(() => {
    try {
      return localStorage.getItem('chat_cnr_monthly_reminders') !== 'false';
    } catch {
      return true;
    }
  });
  const [feedback, setFeedback] = useState<string | null>(null);

  useEffect(() => {
    if (isOpen) {
      setPermission(notificationService.getPermissionStatus());
    }
  }, [isOpen]);

  if (!isOpen) return null;

  const handleEnableNotifications = async () => {
    const granted = await notificationService.requestPermission();
    setPermission(notificationService.getPermissionStatus());
    if (granted) {
      setFeedback(
        isTr
          ? 'Tarayıcı bildirimleri etkinleştirildi.'
          : 'Browser notifications enabled.'
      );
      notificationService.showLocalNotification(
        isTr ? 'CNR Bildirimleri Aktif' : 'CNR Notifications Enabled',
        {
          body: isTr
            ? 'Arka plan yanıtları ve sistem duyuruları için bildirimler açıldı.'
            : 'Notifications are now enabled for background replies and updates.',
        }
      );
    } else {
      setFeedback(
        isTr
          ? 'Bildirim izni verilmedi. Tarayıcı ayarlarından izin verebilirsiniz.'
          : 'Notification permission denied. You can enable it in browser settings.'
      );
    }
    setTimeout(() => setFeedback(null), 4000);
  };

  const toggleMonthlyReminder = (checked: boolean) => {
    setMonthlyReminderEnabled(checked);
    try {
      localStorage.setItem('chat_cnr_monthly_reminders', checked.toString());
    } catch {}
    if (checked && permission !== 'granted') {
      handleEnableNotifications();
    }
  };

  return (
    <div
      id="notification-center-modal-backdrop"
      className="fixed inset-0 z-[210] flex items-center justify-center p-3 sm:p-4 bg-black/70 backdrop-blur-md"
    >
      <div
        id="notification-center-modal-container"
        className={`w-full max-w-md max-h-[85vh] overflow-y-auto custom-scrollbar border rounded-3xl p-5 sm:p-6 shadow-2xl flex flex-col backdrop-blur-2xl ${
          isDark
            ? 'bg-[#10141f]/90 border-white/[0.09] text-white'
            : 'bg-white/92 border-slate-200/90 text-slate-900'
        }`}
      >
        {/* Header */}
        <div className={`flex items-center justify-between pb-4 border-b ${isDark ? 'border-white/[0.07]' : 'border-slate-200/80'}`}>
          <div className="flex items-center gap-2.5">
            <div className="p-2 rounded-xl bg-blue-500/12 text-blue-500">
              <Bell size={18} />
            </div>
            <div>
              <h2 className="text-base font-bold">
                {isTr ? 'Bildirim Merkezi' : 'Notification Center'}
              </h2>
              <p className="text-xs text-zinc-500">
                {isTr ? 'Duyurular ve arka plan bildirimleri' : 'Announcements & background alerts'}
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

        {/* Permission Status Box */}
        <div className="py-4 space-y-3">
          <div
            className={`p-4 rounded-2xl border flex items-center justify-between gap-3 ${
              permission === 'granted'
                ? 'bg-emerald-500/10 border-emerald-500/25 text-emerald-400'
                : 'bg-amber-500/10 border-amber-500/25 text-amber-400'
            }`}
          >
            <div className="flex items-center gap-3">
              {permission === 'granted' ? <CheckCircle2 size={18} /> : <AlertCircle size={18} />}
              <div>
                <p className="text-xs font-semibold">
                  {permission === 'granted'
                    ? (isTr ? 'Bildirimler Etkin' : 'Notifications Active')
                    : (isTr ? 'Bildirim İzni Gerekli' : 'Permission Required')}
                </p>
                <p className="text-[11px] opacity-85 mt-0.5">
                  {permission === 'granted'
                    ? (isTr
                        ? 'Tarayıcı bildirimleri açık.'
                        : 'Browser notifications are active.')
                    : (isTr
                        ? 'Arka plan yanıtları için tarayıcı izni verin.'
                        : 'Allow browser notifications for background replies.')}
                </p>
              </div>
            </div>

            {permission !== 'granted' && (
              <button
                type="button"
                onClick={handleEnableNotifications}
                className="px-3 py-1.5 rounded-xl bg-amber-500 hover:bg-amber-400 text-zinc-950 text-xs font-semibold transition-colors shrink-0"
              >
                {isTr ? 'İzin Ver' : 'Allow'}
              </button>
            )}
          </div>

          {/* Monthly reminder toggle */}
          <div
            className={`p-4 rounded-2xl border flex items-center justify-between gap-3 ${
              isDark ? 'bg-white/[0.03] border-white/[0.08]' : 'bg-slate-50/85 border-slate-200'
            }`}
          >
            <div className="space-y-0.5">
              <div className="flex items-center gap-1.5">
                <Calendar size={14} className="text-blue-500" />
                <span className="text-xs font-semibold">
                  {isTr ? 'Aylık Duyuru Bildirimleri' : 'Monthly Reminder Notifications'}
                </span>
              </div>
              <p className="text-[11px] text-zinc-500 leading-relaxed">
                {isTr
                  ? 'Yeni sürüm ve özellik güncellemeleri hakkında aylık özet al.'
                  : 'Receive monthly summaries about releases and updates.'}
              </p>
            </div>

            <button
              type="button"
              onClick={() => toggleMonthlyReminder(!monthlyReminderEnabled)}
              className={`w-11 h-6 rounded-full transition-colors relative p-0.5 shrink-0 ${
                monthlyReminderEnabled ? 'bg-blue-600' : isDark ? 'bg-zinc-700' : 'bg-slate-300'
              }`}
            >
              <div
                className={`w-5 h-5 rounded-full bg-white transition-transform shadow-sm ${
                  monthlyReminderEnabled ? 'translate-x-5' : 'translate-x-0'
                }`}
              />
            </button>
          </div>

          {feedback && (
            <div className="p-3 rounded-xl bg-emerald-500/15 border border-emerald-500/30 text-emerald-400 text-xs flex items-center gap-2">
              <CheckCircle2 size={15} />
              <span>{feedback}</span>
            </div>
          )}
        </div>

        {/* Recent Notifications List */}
        <div className="flex-1 space-y-2.5 pb-2">
          <span className="text-xs font-medium text-zinc-500 block">
            {isTr ? `Son Bildirimler (${notifications.length})` : `Recent Notifications (${notifications.length})`}
          </span>

          {notifications.length > 0 ? (
            <div className="space-y-2.5 max-h-[260px] overflow-y-auto custom-scrollbar pr-1">
              {notifications.map((n) => (
                <div
                  key={n.id}
                  className={`p-3 rounded-2xl border transition-colors ${
                    n.type === 'monthly'
                      ? 'bg-amber-500/5 border-amber-500/20'
                      : isDark
                      ? 'bg-white/[0.03] border-white/[0.07]'
                      : 'bg-white border-slate-200/80'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2 mb-1">
                    <span className="text-xs font-semibold flex items-center gap-1.5">
                      <span className={`w-2 h-2 rounded-full ${n.type === 'monthly' ? 'bg-amber-400' : 'bg-blue-500'}`} />
                      {n.title}
                    </span>
                    <span className="text-[11px] text-zinc-500 tabular-nums">
                      {n.createdAt ? new Date(n.createdAt).toLocaleDateString(isTr ? 'tr-TR' : 'en-US') : ''}
                    </span>
                  </div>
                  <p className={`text-xs leading-relaxed ${isDark ? 'text-zinc-400' : 'text-slate-600'}`}>{n.message}</p>
                </div>
              ))}
            </div>
          ) : (
            <div className={`p-8 text-center rounded-2xl border border-dashed ${isDark ? 'border-white/[0.08]' : 'border-slate-200'}`}>
              <Bell size={24} className="mx-auto text-zinc-500 mb-2 opacity-60" />
              <p className={`text-xs font-medium ${isDark ? 'text-zinc-400' : 'text-slate-600'}`}>
                {isTr ? 'Henüz bildirim bulunmuyor' : 'No notifications yet'}
              </p>
            </div>
          )}
        </div>

        {/* Footer */}
        <div className={`pt-4 border-t flex justify-end ${isDark ? 'border-white/[0.07]' : 'border-slate-200/80'}`}>
          <button
            onClick={onClose}
            className={`px-4 py-2 rounded-xl text-xs font-semibold transition-colors ${
              isDark
                ? 'bg-white/[0.06] hover:bg-white/[0.1] text-zinc-200'
                : 'bg-slate-100 hover:bg-slate-200 text-slate-800'
            }`}
          >
            {isTr ? 'Kapat' : 'Close'}
          </button>
        </div>
      </div>
    </div>
  );
};
