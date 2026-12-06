import React, { useState } from 'react';
import { X, User, Save, Heart, Info, Phone, ShieldCheck, Cpu, Brain, Trash2, Plus } from 'lucide-react';
import { UserProfile, Language } from '../types';
import { profileService } from '../services/profileService';
import { motion, AnimatePresence } from 'motion/react';
import { translations } from '../translations';

interface ProfileModalProps {
  user: UserProfile;
  isOpen: boolean;
  onClose: () => void;
  onUpdate: (updatedProfile: UserProfile) => void;
  language?: Language;
  theme?: 'light' | 'dark';
}

const ProfileModal: React.FC<ProfileModalProps> = ({ user, isOpen, onClose, onUpdate, language = 'tr', theme = 'dark' }) => {
  const t = translations[language] || translations.tr;
  const isDark = theme === 'dark';
  const [name, setName] = useState(user.name);
  const [bio, setBio] = useState(user.bio || '');
  const [phone, setPhone] = useState(user.phone || '');
  const [interestInput, setInterestInput] = useState('');
  const [interests, setInterests] = useState<string[]>(user.interests || []);
  const [isSaving, setIsSaving] = useState(false);
  const [manualFact, setManualFact] = useState('');

  if (!isOpen) return null;

  const handleAddManualFact = (e: React.FormEvent) => {
    e.preventDefault();
    if (manualFact.trim()) {
      const trimmed = manualFact.trim();
      setBio(prev => {
        const text = prev.trim();
        if (!text) {
          return `- ${trimmed}`;
        }
        return `${text}\n- ${trimmed}`;
      });
      setManualFact('');
    }
  };

  const handleResetMemory = () => {
    if (confirm(language === 'tr' ? "Sohbet hafızasını sıfırlamak istiyor musunuz? Bu işlem geri alınamaz." : "Are you sure you want to clear your AI memory? This cannot be undone.")) {
      setBio('');
      setInterests([]);
    }
  };

  const handleAddInterest = (e: React.FormEvent) => {
    e.preventDefault();
    if (interestInput.trim() && !interests.includes(interestInput.trim())) {
      setInterests([...interests, interestInput.trim()]);
      setInterestInput('');
    }
  };

  const handleRemoveInterest = (interest: string) => {
    setInterests(interests.filter(i => i !== interest));
  };

  const handleSave = async () => {
    setIsSaving(true);
    try {
      const updates = {
        name,
        bio,
        phone,
        interests,
      };
      await profileService.updateProfile(user.uid, updates);
      onUpdate({ ...user, ...updates });
      onClose();
    } catch (error) {
      console.error("Save error:", error);
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-[200] flex items-center justify-center p-4 bg-black/70 backdrop-blur-md">
      <motion.div
        initial={{ opacity: 0, scale: 0.96, y: 12 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        className={`w-full max-w-lg rounded-3xl border shadow-2xl overflow-hidden backdrop-blur-2xl ${
          isDark ? 'bg-[#10141f]/90 border-white/[0.09] text-zinc-100' : 'bg-white/92 border-slate-200/90 text-slate-900'
        }`}
      >
        <div className={`flex items-center justify-between px-6 py-5 border-b ${isDark ? 'border-white/[0.07]' : 'border-slate-200/80'}`}>
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 bg-blue-600/12 rounded-xl flex items-center justify-center border border-blue-500/20">
              <ShieldCheck size={20} className="text-blue-500" />
            </div>
            <div>
              <h2 className="text-base font-bold tracking-tight">{t.identityManagement}</h2>
              <p className={`text-xs ${isDark ? 'text-zinc-400' : 'text-slate-500'}`}>{t.secureProfileSettings}</p>
            </div>
          </div>
          <button
            onClick={onClose}
            className={`p-2 rounded-xl transition-colors ${isDark ? 'hover:bg-white/[0.06] text-zinc-400 hover:text-white' : 'hover:bg-slate-100 text-slate-500 hover:text-slate-900'}`}
          >
            <X size={18} />
          </button>
        </div>

        <div className="p-6 space-y-6 max-h-[65vh] overflow-y-auto custom-scrollbar">
          {/* Ad Soyad */}
          <div className="space-y-2">
            <label className={`text-xs font-semibold flex items-center gap-1.5 ${isDark ? 'text-zinc-300' : 'text-slate-700'}`}>
              <User size={13} className="text-blue-500" /> {t.fullName}
            </label>
            <input
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              className={`w-full border rounded-xl px-4 py-3 text-sm font-medium focus:outline-none focus:border-blue-500/60 transition-colors ${
                isDark ? 'bg-white/[0.04] border-white/[0.08] text-white' : 'bg-slate-50 border-slate-200 text-slate-900'
              }`}
              placeholder={t.fullName}
            />
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="space-y-2">
              <label className={`text-xs font-semibold flex items-center gap-1.5 ${isDark ? 'text-zinc-300' : 'text-slate-700'}`}>
                <Phone size={13} className="text-blue-500" /> {t.contactLine}
              </label>
              <input
                type="tel"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                className={`w-full border rounded-xl px-4 py-3 text-sm font-medium focus:outline-none focus:border-blue-500/60 transition-colors ${
                  isDark ? 'bg-white/[0.04] border-white/[0.08] text-white' : 'bg-slate-50 border-slate-200 text-slate-900'
                }`}
                placeholder="05xx"
              />
            </div>

            <div className="space-y-2">
              <label className={`text-xs font-semibold flex items-center gap-1.5 ${isDark ? 'text-zinc-300' : 'text-slate-700'}`}>
                <Heart size={13} className="text-rose-500" /> {t.interests}
              </label>
              <form onSubmit={handleAddInterest} className="flex gap-2">
                <input
                  type="text"
                  value={interestInput}
                  onChange={(e) => setInterestInput(e.target.value)}
                  className={`flex-1 border rounded-xl px-4 py-3 text-sm font-medium focus:outline-none focus:border-blue-500/60 transition-colors ${
                    isDark ? 'bg-white/[0.04] border-white/[0.08] text-white' : 'bg-slate-50 border-slate-200 text-slate-900'
                  }`}
                  placeholder={language === 'tr' ? 'Ekleyip Enter’a basın...' : 'Add & press Enter...'}
                />
              </form>
            </div>
          </div>

          {/* Bio */}
          <div className="space-y-2">
            <label className={`text-xs font-semibold flex items-center gap-1.5 ${isDark ? 'text-zinc-300' : 'text-slate-700'}`}>
              <Info size={13} className="text-blue-500" /> {t.bio}
            </label>
            <textarea
              value={bio}
              onChange={(e) => setBio(e.target.value)}
              rows={3}
              className={`w-full border rounded-xl px-4 py-3 text-sm font-medium focus:outline-none focus:border-blue-500/60 transition-colors resize-none leading-relaxed ${
                isDark ? 'bg-white/[0.04] border-white/[0.08] text-white' : 'bg-slate-50 border-slate-200 text-slate-900'
              }`}
              placeholder={t.visionPlaceholder}
            />
          </div>

          {/* Installation Guide */}
          <div className={`p-4 border rounded-2xl space-y-2 ${isDark ? 'bg-blue-500/[0.06] border-blue-500/20' : 'bg-blue-50/70 border-blue-200/80'}`}>
            <div className="flex items-center gap-2">
              <Cpu size={15} className="text-blue-500" />
              <h4 className="text-xs font-semibold">{t.installApp}</h4>
            </div>
            <p className={`text-xs leading-relaxed ${isDark ? 'text-zinc-400' : 'text-slate-600'}`}>
              {t.installGuide}
            </p>
          </div>

          {/* AI Chat Memory Section */}
          <div className={`space-y-4 pt-5 border-t ${isDark ? 'border-white/[0.07]' : 'border-slate-200/80'}`}>
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2.5">
                <div className="w-9 h-9 rounded-xl bg-violet-500/12 flex items-center justify-center border border-violet-500/20">
                  <Brain size={16} className="text-violet-400" />
                </div>
                <div>
                  <h4 className="text-xs font-semibold">
                    {language === 'tr' ? 'Sohbet Hafızası' : 'Chat Memory'}
                  </h4>
                  <span className="text-[11px] text-emerald-500 font-medium">
                    {language === 'tr' ? 'Otomatik öğrenme etkin' : 'Active memory sync'}
                  </span>
                </div>
              </div>

              <button
                type="button"
                onClick={handleResetMemory}
                className="flex items-center gap-1.5 bg-red-500/10 hover:bg-red-500/20 text-red-400 border border-red-500/20 px-3 py-1.5 rounded-xl text-xs font-semibold transition-colors"
                title={language === 'tr' ? 'Hafızayı sıfırla' : 'Reset memory'}
              >
                <Trash2 size={12} />
                {language === 'tr' ? 'Sıfırla' : 'Reset'}
              </button>
            </div>

            <p className={`text-xs leading-relaxed ${isDark ? 'text-zinc-400' : 'text-slate-600'}`}>
              {language === 'tr'
                ? 'CNR, konuştuğunuz konuları ve tercihlerinizi özetleyerek sonraki yanıtlarda bağlam olarak kullanır.'
                : 'CNR summarizes key topics and preferences so future replies stay aligned with your context.'}
            </p>

            {/* Manual Fact Training */}
            <form onSubmit={handleAddManualFact} className="space-y-1.5">
              <label className={`text-xs font-medium ${isDark ? 'text-zinc-400' : 'text-slate-600'}`}>
                {language === 'tr' ? 'Hafızaya Not Ekle' : 'Add Memory Note'}
              </label>
              <div className="flex gap-2">
                <input
                  type="text"
                  value={manualFact}
                  onChange={(e) => setManualFact(e.target.value)}
                  className={`flex-1 border rounded-xl px-4 py-2.5 text-xs font-medium focus:outline-none focus:border-violet-500/50 transition-colors ${
                    isDark ? 'bg-white/[0.04] border-white/[0.08] text-white' : 'bg-slate-50 border-slate-200 text-slate-900'
                  }`}
                  placeholder={language === 'tr' ? 'Örn: TypeScript projelerinde sade stil tercih ederim...' : 'e.g., Prefer concise TypeScript examples...'}
                />
                <button
                  type="submit"
                  className="bg-violet-600 hover:bg-violet-500 text-white px-3.5 rounded-xl transition-colors flex items-center justify-center"
                >
                  <Plus size={15} />
                </button>
              </div>
            </form>
          </div>

          {/* Interests Display */}
          <div className="space-y-3">
            <div className="flex flex-wrap gap-2">
              <AnimatePresence mode="popLayout">
                {interests.map((interest) => (
                  <motion.div
                    key={interest}
                    initial={{ opacity: 0, scale: 0.9 }}
                    animate={{ opacity: 1, scale: 1 }}
                    exit={{ opacity: 0, scale: 0.9 }}
                    className={`group flex items-center gap-2 border px-3 py-1.5 rounded-xl text-xs font-medium transition-colors ${
                      isDark
                        ? 'bg-blue-500/10 border-blue-500/20 text-blue-300'
                        : 'bg-blue-50 border-blue-200 text-blue-700'
                    }`}
                  >
                    {interest}
                    <button onClick={() => handleRemoveInterest(interest)} className="hover:text-red-500 transition-colors opacity-60 group-hover:opacity-100">
                      <X size={13} />
                    </button>
                  </motion.div>
                ))}
              </AnimatePresence>
              {interests.length === 0 && (
                <div className={`w-full py-3.5 px-4 border border-dashed rounded-xl text-center ${isDark ? 'border-white/[0.08]' : 'border-slate-200'}`}>
                  <p className="text-xs text-zinc-500">{t.noData}</p>
                </div>
              )}
            </div>
          </div>
        </div>

        <div className={`px-6 py-4 border-t flex gap-3 ${isDark ? 'bg-black/25 border-white/[0.07]' : 'bg-slate-50/75 border-slate-200/80'}`}>
          <button
            onClick={onClose}
            className={`flex-1 px-5 py-3 rounded-xl font-semibold text-sm border transition-colors ${
              isDark
                ? 'bg-white/[0.04] hover:bg-white/[0.08] text-zinc-300 border-white/[0.08]'
                : 'bg-white hover:bg-slate-100 text-slate-700 border-slate-200'
            }`}
          >
            {t.cancel}
          </button>
          <button
            onClick={handleSave}
            disabled={isSaving}
            className="flex-1 flex items-center justify-center gap-2 px-5 py-3 bg-blue-600 hover:bg-blue-500 disabled:opacity-50 text-white rounded-xl font-semibold text-sm transition-colors"
          >
            {isSaving ? (
              <div className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin" />
            ) : (
              <><Save size={16} /> {t.update}</>
            )}
          </button>
        </div>
      </motion.div>
    </div>
  );
};

export default ProfileModal;
