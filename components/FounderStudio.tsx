import React, { useState, useEffect, useCallback } from 'react';
import Markdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import {
  Terminal,
  FolderTree,
  FileCode2,
  Play,
  RotateCcw,
  CheckCircle2,
  AlertTriangle,
  ArrowLeft,
  Sparkles,
  Search,
  History,
  Check,
  Copy,
  Loader2,
  ChevronDown,
  ChevronRight,
  Cpu,
  Save,
  RefreshCw,
  Activity,
} from 'lucide-react';
import { auth } from '../firebase';
import { FounderPatch, UserProfile } from '../types';

interface FounderStudioProps {
  user: UserProfile;
  theme: 'light' | 'dark';
  onExit: () => void;
}

interface WorkspaceFileEntry {
  path: string;
  size: number;
}

interface FounderSnapshot {
  id: string;
  createdAt: string;
  summary: string;
  files: { path: string; hadOriginal: boolean }[];
}

interface FounderTurn {
  id: string;
  prompt: string;
  explanation: string;
  patches: FounderPatch[];
  modelUsed?: string;
  timestamp: Date;
}

export const FounderStudio: React.FC<FounderStudioProps> = ({ user, theme, onExit }) => {
  const isDark = theme === 'dark';

  const [files, setFiles] = useState<WorkspaceFileEntry[]>([]);
  const [fileFilter, setFileFilter] = useState('');
  const [isLoadingFiles, setIsLoadingFiles] = useState(false);

  const [selectedContextPaths, setSelectedContextPaths] = useState<string[]>([
    'api/index.ts',
    'App.tsx',
  ]);
  const [previewPath, setPreviewPath] = useState<string | null>(null);
  const [previewContent, setPreviewContent] = useState<string>('');
  const [isLoadingPreview, setIsLoadingPreview] = useState(false);

  const [selectedModel, setSelectedModel] = useState<string>('cnr-apex');
  const [promptInput, setPromptInput] = useState('');
  const [isGenerating, setIsGenerating] = useState(false);
  const [turns, setTurns] = useState<FounderTurn[]>([]);
  const [selectedPatchKeys, setSelectedPatchKeys] = useState<Record<string, boolean>>({});
  const [expandedPatchKeys, setExpandedPatchKeys] = useState<Record<string, boolean>>({});

  const [isApplying, setIsApplying] = useState(false);
  const [isCheckingTypes, setIsCheckingTypes] = useState(false);
  const [checkResult, setCheckResult] = useState<{
    ok: boolean;
    output: string;
    message?: string;
    readOnly?: boolean;
  } | null>(null);

  const [isVerifyingApi, setIsVerifyingApi] = useState(false);
  const [apiReport, setApiReport] = useState<{
    checkedAt: string;
    summary: {
      standardTotal: number;
      standardHealthy: number;
      apexTotal: number;
      apexHealthy: number;
      allHealthy: boolean;
    };
    results: Array<{
      pool: string;
      keyMasked: string;
      model: string;
      searchTested: boolean;
      status: string;
      latencyMs: number;
      error?: string;
    }>;
  } | null>(null);

  const [showHistory, setShowHistory] = useState(false);
  const [snapshots, setSnapshots] = useState<FounderSnapshot[]>([]);
  const [isRollingBack, setIsRollingBack] = useState<string | null>(null);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const [studioError, setStudioError] = useState<string | null>(null);

  const getAuthHeaders = useCallback(async () => {
    const token = await auth.currentUser?.getIdToken();
    if (!token) {
      throw new Error('Firebase oturum doğrulama anahtarı alınamadı.');
    }
    return {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`,
    };
  }, []);

  const loadFiles = useCallback(async () => {
    setIsLoadingFiles(true);
    setStudioError(null);
    try {
      const headers = await getAuthHeaders();
      const res = await fetch('/api/founder/files', { headers });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Dosya listesi alınamadı.');
      setFiles(Array.isArray(data.files) ? data.files : []);
    } catch (err: any) {
      setStudioError(err.message || 'Çalışma alanı dosyaları yüklenemedi.');
    } finally {
      setIsLoadingFiles(false);
    }
  }, [getAuthHeaders]);

  const loadSnapshots = useCallback(async () => {
    try {
      const headers = await getAuthHeaders();
      const res = await fetch('/api/founder/history', { headers });
      const data = await res.json();
      if (res.ok && Array.isArray(data.snapshots)) {
        setSnapshots(data.snapshots);
      }
    } catch {}
  }, [getAuthHeaders]);

  useEffect(() => {
    loadFiles();
    loadSnapshots();
  }, [loadFiles, loadSnapshots]);

  const handleInspectFile = async (relPath: string) => {
    setPreviewPath(relPath);
    setIsLoadingPreview(true);
    try {
      const headers = await getAuthHeaders();
      const res = await fetch(`/api/founder/file?path=${encodeURIComponent(relPath)}`, { headers });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Dosya okunamadı.');
      setPreviewContent(data.content || '');
    } catch (err: any) {
      setPreviewContent(`// Okuma hatası: ${err.message}`);
    } finally {
      setIsLoadingPreview(false);
    }
  };

  const toggleContextPath = (relPath: string) => {
    setSelectedContextPaths((prev) => {
      if (prev.includes(relPath)) {
        return prev.filter((p) => p !== relPath);
      }
      if (prev.length >= 6) {
        return [...prev.slice(1), relPath];
      }
      return [...prev, relPath];
    });
  };

  const handleGenerateCode = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    if (!promptInput.trim() || isGenerating) return;

    const taskPrompt = promptInput.trim();
    setIsGenerating(true);
    setStudioError(null);
    setCheckResult(null);

    try {
      const historyPayload = turns.slice(-4).flatMap((t) => [
        { role: 'user', text: t.prompt },
        { role: 'model', text: t.explanation },
      ]);

      const headers = await getAuthHeaders();
      const res = await fetch('/api/founder/code-assist', {
        method: 'POST',
        headers,
        body: JSON.stringify({
          prompt: taskPrompt,
          targetFiles: selectedContextPaths,
          model: selectedModel,
          history: historyPayload,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'Kod üretimi başarısız oldu.');
      }

      const turnId = `turn_${Date.now()}`;
      const patches: FounderPatch[] = Array.isArray(data.patches) ? data.patches : [];

      const defaultSelected: Record<string, boolean> = {};
      const defaultExpanded: Record<string, boolean> = {};
      patches.forEach((p, idx) => {
        const key = `${turnId}_${idx}`;
        defaultSelected[key] = true;
        defaultExpanded[key] = idx === 0;
      });
      setSelectedPatchKeys((prev) => ({ ...prev, ...defaultSelected }));
      setExpandedPatchKeys((prev) => ({ ...prev, ...defaultExpanded }));

      setTurns((prev) => [
        ...prev,
        {
          id: turnId,
          prompt: taskPrompt,
          explanation: data.explanation || '',
          patches,
          modelUsed: data.modelUsed,
          timestamp: new Date(),
        },
      ]);
      setPromptInput('');
    } catch (err: any) {
      setStudioError(err.message || 'Kod oluşturulamadı.');
    } finally {
      setIsGenerating(false);
    }
  };

  const handleApplyPatches = async (turn: FounderTurn) => {
    const patchesToApply = turn.patches.filter((_, idx) => selectedPatchKeys[`${turn.id}_${idx}`]);
    if (patchesToApply.length === 0) return;

    setIsApplying(true);
    setStudioError(null);
    setCheckResult(null);

    try {
      const headers = await getAuthHeaders();
      const res = await fetch('/api/founder/apply', {
        method: 'POST',
        headers,
        body: JSON.stringify({
          patches: patchesToApply,
          summary: turn.prompt.slice(0, 80),
        }),
      });
      const data = await res.json();

      if (!res.ok || data.readOnlyEnvironment) {
        if (data.readOnlyEnvironment) {
          setCheckResult({
            ok: false,
            readOnly: true,
            output: data.message || data.error || 'Salt okunur sunucu ortamı.',
            message: 'Üretim ortamında dosya diski salt okunurdur; üretilen kodları kopyalayarak uygulayabilirsiniz.',
          });
          await loadSnapshots();
          return;
        }
        throw new Error(data.error || 'Yamalar uygulanamadı.');
      }

      const modifiedCount = Array.isArray(data.modifiedFiles) ? data.modifiedFiles.length : patchesToApply.length;
      setCheckResult({
        ok: !!data.typeCheckOk,
        output: data.typeCheckOutput || (data.typeCheckOk ? 'TypeScript doğrulaması hatasız geçti.' : ''),
        message: `${modifiedCount} dosya başarıyla güncellendi (Yedek ID: ${data.snapshotId}).`,
      });
      await loadFiles();
      await loadSnapshots();
      if (previewPath && patchesToApply.some((p) => p.path === previewPath)) {
        await handleInspectFile(previewPath);
      }
    } catch (err: any) {
      setStudioError(err.message || 'Yama uygulanırken hata oluştu.');
    } finally {
      setIsApplying(false);
    }
  };

  const handleRunTypeCheck = async () => {
    setIsCheckingTypes(true);
    setCheckResult(null);
    try {
      const headers = await getAuthHeaders();
      const res = await fetch('/api/founder/check', { method: 'POST', headers });
      const data = await res.json();
      setCheckResult({
        ok: !!data.ok,
        output: data.output || 'Doğrulama tamamlandı.',
        message: data.ok ? 'TypeScript derleme kontrolü temiz.' : 'Tip hataları tespit edildi.',
      });
    } catch (err: any) {
      setCheckResult({ ok: false, output: err.message || 'Kontrol çalıştırılamadı.' });
    } finally {
      setIsCheckingTypes(false);
    }
  };

  const handleVerifyGoogleApi = async () => {
    setIsVerifyingApi(true);
    setStudioError(null);
    try {
      const headers = await getAuthHeaders();
      const res = await fetch('/api/system/verify-google', { method: 'POST', headers });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Google API doğrulaması başarısız.');
      setApiReport(data);
    } catch (err: any) {
      setStudioError(err.message || 'Canlı API kontrolü çalıştırılamadı.');
    } finally {
      setIsVerifyingApi(false);
    }
  };

  const handleRollback = async (snapshotId: string) => {
    setIsRollingBack(snapshotId);
    setStudioError(null);
    try {
      const headers = await getAuthHeaders();
      const res = await fetch('/api/founder/rollback', {
        method: 'POST',
        headers,
        body: JSON.stringify({ snapshotId }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Geri alma başarısız.');
      const restoredList = Array.isArray(data.restoredFiles) ? data.restoredFiles : [];
      setCheckResult({
        ok: true,
        output: `Geri yüklenen dosyalar: ${restoredList.join(', ')}`,
        message: 'Önceki yedek başarıyla geri yüklendi.',
      });
      await loadFiles();
      if (previewPath) await handleInspectFile(previewPath);
    } catch (err: any) {
      setStudioError(err.message);
    } finally {
      setIsRollingBack(null);
    }
  };

  const handleCopyCode = async (key: string, text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedKey(key);
      setTimeout(() => setCopiedKey(null), 1800);
    } catch {}
  };

  const filteredFiles = files.filter(
    (f) => !fileFilter.trim() || f.path.toLowerCase().includes(fileFilter.trim().toLowerCase())
  );

  return (
    <div
      className={`flex flex-col h-[100dvh] w-full font-['Plus_Jakarta_Sans',sans-serif] transition-colors ${
        isDark ? 'cnr-ambient-dark text-zinc-100' : 'cnr-ambient-light text-slate-900'
      }`}
    >
      {/* Top Studio Header */}
      <header
        className={`h-14 sm:h-16 px-3 sm:px-5 border-b flex items-center justify-between gap-3 shrink-0 backdrop-blur-2xl ${
          isDark ? 'bg-[#0b0e16]/75 border-white/[0.08]' : 'bg-white/75 border-slate-200/80'
        }`}
      >
        <div className="flex items-center gap-2.5 sm:gap-3 min-w-0">
          <button
            type="button"
            onClick={onExit}
            className={`px-2.5 py-1.5 rounded-xl border text-xs font-semibold flex items-center gap-1.5 transition-colors shrink-0 ${
              isDark
                ? 'bg-white/[0.04] border-white/[0.08] hover:bg-white/[0.08] text-zinc-200'
                : 'bg-slate-100/80 border-slate-200/80 hover:bg-slate-200/70 text-slate-800'
            }`}
          >
            <ArrowLeft size={14} />
            <span className="hidden sm:inline">Sohbete Dön</span>
          </button>

          <div className="w-8 h-8 rounded-xl bg-amber-500/12 border border-amber-500/25 flex items-center justify-center text-amber-500 shrink-0">
            <Terminal size={15} />
          </div>

          <div className="min-w-0">
            <div className="flex items-center gap-2 min-w-0">
              <h1 className="font-semibold text-sm sm:text-[15px] tracking-tight truncate">
                CNR Kod Stüdyosu
              </h1>
              <span className={`hidden md:inline text-xs truncate ${isDark ? 'text-zinc-500' : 'text-slate-500'}`}>
                · {user.email}
              </span>
            </div>
            <p className={`text-[11px] truncate hidden sm:block ${isDark ? 'text-zinc-500' : 'text-slate-500'}`}>
              Normal sohbetten izole geliştirme, dosya yaması ve doğrulama ortamı
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <select
            value={selectedModel}
            onChange={(e) => setSelectedModel(e.target.value)}
            className={`h-8 px-2.5 rounded-xl border text-xs font-semibold outline-none backdrop-blur-md whitespace-nowrap shrink-0 ${
              isDark
                ? 'bg-white/[0.05] border-white/[0.08] text-amber-400'
                : 'bg-white/80 border-slate-200 text-amber-700'
            }`}
            title="Model Seçimi"
          >
            <option value="cnr-apex">CNR APEX (Özel Anahtar)</option>
            <option value="cnr-pro">CNR PRO</option>
            <option value="cnr">CNR (Hızlı)</option>
          </select>

          <button
            type="button"
            onClick={handleVerifyGoogleApi}
            disabled={isVerifyingApi}
            className={`h-8 px-2.5 sm:px-3 rounded-xl border text-xs font-semibold flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0 ${
              isDark
                ? 'bg-white/[0.04] border-white/[0.08] hover:bg-white/[0.08] text-zinc-200'
                : 'bg-white/80 border-slate-200 hover:bg-slate-100 text-slate-800'
            }`}
            title="Tüm API anahtarlarını ve Google aramayı canlı test et"
          >
            {isVerifyingApi ? <Loader2 size={13} className="animate-spin" /> : <Activity size={13} className="text-blue-400" />}
            <span className="hidden md:inline">API Kontrol</span>
          </button>

          <button
            type="button"
            onClick={handleRunTypeCheck}
            disabled={isCheckingTypes}
            className={`h-8 px-2.5 sm:px-3 rounded-xl border text-xs font-semibold flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0 ${
              isDark
                ? 'bg-white/[0.04] border-white/[0.08] hover:bg-white/[0.08] text-zinc-200'
                : 'bg-white/80 border-slate-200 hover:bg-slate-100 text-slate-800'
            }`}
          >
            {isCheckingTypes ? <Loader2 size={13} className="animate-spin" /> : <Play size={13} className="text-emerald-500" />}
            <span className="hidden sm:inline">tsc Kontrol</span>
          </button>

          <button
            type="button"
            onClick={() => {
              setShowHistory((v) => !v);
              loadSnapshots();
            }}
            className={`h-8 px-2.5 sm:px-3 rounded-xl border text-xs font-semibold flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0 ${
              showHistory
                ? 'bg-amber-500 text-zinc-950 border-amber-400'
                : isDark
                  ? 'bg-white/[0.04] border-white/[0.08] hover:bg-white/[0.08] text-zinc-200'
                  : 'bg-white/80 border-slate-200 hover:bg-slate-100 text-slate-800'
            }`}
          >
            <History size={13} />
            <span className="hidden sm:inline tabular-nums">Yedekler ({snapshots.length})</span>
          </button>
        </div>
      </header>

      {/* Main Split Workspace */}
      <div className="flex-1 flex flex-col lg:flex-row min-h-0 overflow-hidden">
        {/* Left Pane: Workspace File Tree + File Inspector */}
        <aside
          className={`w-full lg:w-[336px] xl:w-[372px] border-b lg:border-b-0 lg:border-r flex flex-col max-h-[38dvh] lg:max-h-none min-h-0 backdrop-blur-xl ${
            isDark ? 'bg-[#0b0e16]/65 border-white/[0.08]' : 'bg-white/70 border-slate-200/80'
          }`}
        >
          <div className={`p-3 border-b space-y-2 ${isDark ? 'border-white/[0.06]' : 'border-slate-200/70'}`}>
            <div className="flex items-center justify-between">
              <span className={`text-xs font-semibold flex items-center gap-1.5 ${isDark ? 'text-zinc-300' : 'text-slate-700'}`}>
                <FolderTree size={14} className="text-amber-500" />
                Proje Dosyaları ({filteredFiles.length})
              </span>
              <button
                type="button"
                onClick={loadFiles}
                className={`p-1.5 rounded-lg transition-colors ${isDark ? 'hover:bg-white/[0.06] text-zinc-400 hover:text-white' : 'hover:bg-slate-100 text-slate-500 hover:text-slate-900'}`}
                title="Yenile"
              >
                <RefreshCw size={13} className={isLoadingFiles ? 'animate-spin' : ''} />
              </button>
            </div>
            <div
              className={`flex items-center gap-2 px-2.5 py-1.5 rounded-xl border ${
                isDark ? 'bg-white/[0.04] border-white/[0.08]' : 'bg-white/80 border-slate-200'
              }`}
            >
              <Search size={13} className="text-zinc-500 shrink-0" />
              <input
                type="text"
                value={fileFilter}
                onChange={(e) => setFileFilter(e.target.value)}
                placeholder="Dosya ara (örn: App.tsx)..."
                className="w-full bg-transparent text-xs outline-none"
              />
            </div>
            <p className={`text-[11px] tabular-nums ${isDark ? 'text-zinc-500' : 'text-slate-500'}`}>
              Bağlam için en fazla 6 dosya seçin · {selectedContextPaths.length}/6 seçili
            </p>
          </div>

          {/* File list */}
          <div className="flex-1 overflow-y-auto p-2 space-y-0.5 custom-scrollbar">
            {filteredFiles.map((f) => {
              const isSelected = selectedContextPaths.includes(f.path);
              const isInspecting = previewPath === f.path;
              return (
                <div
                  key={f.path}
                  className={`flex items-center gap-2 px-2 py-1.5 rounded-xl text-xs transition-colors cursor-pointer ${
                    isInspecting
                      ? isDark
                        ? 'bg-amber-500/15 text-amber-300'
                        : 'bg-amber-50 text-amber-900'
                      : isDark
                        ? 'hover:bg-white/[0.04] text-zinc-300'
                        : 'hover:bg-slate-100/80 text-slate-700'
                  }`}
                >
                  <input
                    type="checkbox"
                    checked={isSelected}
                    onChange={() => toggleContextPath(f.path)}
                    className="accent-amber-500 rounded shrink-0"
                    title="Modele bağlam olarak ver"
                  />
                  <button
                    type="button"
                    onClick={() => handleInspectFile(f.path)}
                    className="flex-1 flex items-center justify-between gap-2 text-left min-w-0 font-mono text-[11.5px]"
                  >
                    <span className="truncate flex items-center gap-1.5">
                      <FileCode2 size={13} className="text-zinc-500 shrink-0" />
                      {f.path}
                    </span>
                    <span className="text-[10px] text-zinc-500 shrink-0 tabular-nums">
                      {Math.max(1, Math.round(f.size / 1024))}KB
                    </span>
                  </button>
                </div>
              );
            })}
          </div>

          {/* File Inspector Preview */}
          {previewPath && (
            <div className="h-44 lg:h-56 border-t border-white/[0.08] flex flex-col bg-[#07090e]/95 text-zinc-200">
              <div className="px-3 py-1.5 border-b border-white/[0.07] flex items-center justify-between text-[11px] font-mono">
                <span className="truncate text-amber-400">{previewPath}</span>
                <button
                  type="button"
                  onClick={() => setPreviewPath(null)}
                  className="text-zinc-500 hover:text-white text-[10px]"
                >
                  Gizle
                </button>
              </div>
              <pre className="flex-1 overflow-auto p-3 text-[11px] font-mono leading-relaxed text-zinc-300 custom-scrollbar">
                {isLoadingPreview ? 'Yükleniyor...' : previewContent}
              </pre>
            </div>
          )}
        </aside>

        {/* Right Pane: Self-Coding Prompt & Diff Patch Workspace */}
        <section className="flex-1 flex flex-col min-h-0 overflow-hidden relative">
          {/* History Rollback Overlay Bar */}
          {showHistory && (
            <div
              className={`border-b p-4 max-h-64 overflow-y-auto custom-scrollbar backdrop-blur-xl ${
                isDark ? 'bg-[#0e1118]/90 border-white/[0.08]' : 'bg-amber-50/75 border-amber-200'
              }`}
            >
              <div className="flex items-center justify-between mb-3">
                <h3 className="text-xs font-semibold text-amber-500 flex items-center gap-1.5">
                  <History size={14} /> Yedek Noktaları ve Geri Alma
                </h3>
                <button
                  type="button"
                  onClick={() => setShowHistory(false)}
                  className="text-xs text-zinc-500 hover:text-white"
                >
                  Kapat
                </button>
              </div>
              {snapshots.length === 0 ? (
                <p className="text-xs text-zinc-500">Henüz yama geçmişi bulunmuyor.</p>
              ) : (
                <div className="space-y-2">
                  {snapshots.map((snap) => (
                    <div
                      key={snap.id}
                      className={`p-2.5 rounded-xl border flex items-center justify-between gap-3 ${
                        isDark ? 'bg-white/[0.03] border-white/[0.08]' : 'bg-white/90 border-slate-200'
                      }`}
                    >
                      <div className="min-w-0">
                        <p className="text-xs font-semibold truncate">{snap.summary || snap.id}</p>
                        <p className="text-[11px] text-zinc-500 truncate">
                          {new Date(snap.createdAt).toLocaleString('tr-TR')} ·{' '}
                          {snap.files.map((f) => f.path).join(', ')}
                        </p>
                      </div>
                      <button
                        type="button"
                        disabled={isRollingBack === snap.id}
                        onClick={() => handleRollback(snap.id)}
                        className="px-3 py-1.5 rounded-lg bg-amber-500/15 hover:bg-amber-500/25 text-amber-400 border border-amber-500/30 text-xs font-semibold flex items-center gap-1.5 shrink-0"
                      >
                        <RotateCcw size={12} />
                        <span>{isRollingBack === snap.id ? 'Geri Alınıyor...' : 'Geri Al'}</span>
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* Status, API Health & tsc Banner */}
          {(studioError || checkResult || apiReport) && (
            <div className="px-4 pt-3 space-y-2 shrink-0">
              {studioError && (
                <div className="p-3 rounded-xl border border-red-500/30 bg-red-500/10 backdrop-blur-md text-red-400 text-xs flex items-center gap-2">
                  <AlertTriangle size={15} className="shrink-0" />
                  <span>{studioError}</span>
                </div>
              )}
              {apiReport && (
                <div
                  className={`p-3.5 rounded-xl border backdrop-blur-xl text-xs space-y-2.5 ${
                    isDark ? 'bg-[#10141f]/85 border-white/[0.08]' : 'bg-white/85 border-slate-200'
                  }`}
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2 font-semibold">
                      {apiReport.summary.allHealthy ? (
                        <CheckCircle2 size={15} className="text-emerald-500" />
                      ) : (
                        <AlertTriangle size={15} className="text-amber-500" />
                      )}
                      <span>Canlı API ve Anahtar Havuzu Raporu</span>
                      <span className={`font-normal tabular-nums ${isDark ? 'text-zinc-400' : 'text-slate-500'}`}>
                        · Standart {apiReport.summary.standardHealthy}/{apiReport.summary.standardTotal} · CNR APEX {apiReport.summary.apexHealthy}/{apiReport.summary.apexTotal}
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={() => setApiReport(null)}
                      className={`text-[11px] ${isDark ? 'text-zinc-400 hover:text-white' : 'text-slate-500 hover:text-slate-900'}`}
                    >
                      Gizle
                    </button>
                  </div>
                  {apiReport.results.length === 0 ? (
                    <p className="text-amber-400">
                      Test edilecek anahtar bulunamadı. Settings &gt; Secrets üzerinden CHAT_CNR_API_KEY ve CNR_APEX_API_KEY ekleyin.
                    </p>
                  ) : (
                    <div className="overflow-x-auto">
                      <table className="w-full text-left border-collapse text-[11.5px] tabular-nums">
                        <thead>
                          <tr className={`border-b ${isDark ? 'border-white/[0.07] text-zinc-400' : 'border-slate-200 text-slate-500'}`}>
                            <th className="py-1.5 pr-3 font-medium">Havuz</th>
                            <th className="py-1.5 pr-3 font-medium">Anahtar</th>
                            <th className="py-1.5 pr-3 font-medium">Web Arama</th>
                            <th className="py-1.5 pr-3 font-medium">Durum</th>
                            <th className="py-1.5 text-right font-medium">Süre</th>
                          </tr>
                        </thead>
                        <tbody>
                          {apiReport.results.map((r, i) => (
                            <tr key={`${r.keyMasked}-${i}`} className={`border-b last:border-b-0 ${isDark ? 'border-white/[0.04]' : 'border-slate-100'}`}>
                              <td className="py-1.5 pr-3 font-medium">{r.pool === 'cnr-apex' ? 'CNR APEX' : r.pool === 'media' ? 'Görsel' : 'Standart'}</td>
                              <td className="py-1.5 pr-3 font-mono">{r.keyMasked}</td>
                              <td className="py-1.5 pr-3">{r.searchTested ? 'Doğrulandı' : 'Temel'}</td>
                              <td className={`py-1.5 pr-3 font-medium ${r.status === 'healthy' ? 'text-emerald-500' : 'text-red-400'}`}>
                                {r.status === 'healthy' ? 'Sağlıklı' : r.status === 'quota_limited' ? 'Kota Dolu' : 'Hata'}
                                {r.error ? ` — ${r.error}` : ''}
                              </td>
                              <td className="py-1.5 text-right font-mono">{r.latencyMs}ms</td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )}
                </div>
              )}
              {checkResult && (
                <div
                  className={`p-3 rounded-xl border backdrop-blur-md text-xs space-y-1.5 ${
                    checkResult.ok
                      ? 'border-emerald-500/30 bg-emerald-500/10 text-emerald-400'
                      : 'border-amber-500/30 bg-amber-500/10 text-amber-300'
                  }`}
                >
                  <div className="flex items-center gap-2 font-semibold">
                    {checkResult.ok ? <CheckCircle2 size={15} /> : <AlertTriangle size={15} />}
                    <span>{checkResult.message || (checkResult.ok ? 'Başarılı' : 'Uyarı')}</span>
                  </div>
                  {checkResult.output && (
                    <pre className="text-[11px] font-mono opacity-90 whitespace-pre-wrap max-h-32 overflow-y-auto custom-scrollbar">
                      {checkResult.output}
                    </pre>
                  )}
                </div>
              )}
            </div>
          )}

          {/* Turns / Generated Patches Stream */}
          <div className="flex-1 overflow-y-auto p-4 sm:p-6 space-y-6 custom-scrollbar">
            {turns.length === 0 ? (
              <div className="max-w-2xl mx-auto py-8 sm:py-14 space-y-6">
                <div className="space-y-2.5">
                  <div className="flex items-center gap-2 text-xs font-medium text-amber-500">
                    <Cpu size={14} />
                    <span>Kurucu Geliştirme Ortamı · {selectedModel === 'cnr-apex' ? 'CNR APEX İzole Havuz' : selectedModel === 'cnr-pro' ? 'CNR PRO' : 'CNR'}</span>
                  </div>
                  <h2 className="text-2xl sm:text-3xl font-bold tracking-tight [text-wrap:balance]">
                    CNR Kod Üretimi ve Güncelleme
                  </h2>
                  <p className={`text-sm leading-relaxed ${isDark ? 'text-zinc-400' : 'text-slate-600'}`}>
                    Sol panelden bağlam dosyalarını seçin ve yapmak istediğiniz değişikliği tarif edin. Varsayılan CNR APEX modu yalnızca özel CNR_APEX_API_KEY havuzuyla çalışır.
                  </p>
                </div>

                <div className="grid sm:grid-cols-2 gap-3">
                  {[
                    {
                      title: 'API Uç Noktası Ekle',
                      prompt: 'api/index.ts içine sistem sağlığını ve önbellek durumunu döndüren güvenli bir endpoint ekle.',
                    },
                    {
                      title: 'Arayüz Bileşeni Geliştir',
                      prompt: 'MessageItem.tsx içinde kod blokları için tek tıkla kopyalama görünümünü iyileştir.',
                    },
                  ].map((preset) => (
                    <button
                      key={preset.title}
                      type="button"
                      onClick={() => setPromptInput(preset.prompt)}
                      className={`p-4 rounded-2xl border backdrop-blur-xl text-left transition-colors ${
                        isDark
                          ? 'bg-[#111520]/70 border-white/[0.08] hover:border-amber-500/40'
                          : 'bg-white/75 border-slate-200/80 hover:border-amber-400 shadow-2xs'
                      }`}
                    >
                      <p className="text-xs font-semibold text-amber-500 mb-1">{preset.title}</p>
                      <p className={`text-xs leading-relaxed ${isDark ? 'text-zinc-400' : 'text-slate-600'}`}>{preset.prompt}</p>
                    </button>
                  ))}
                </div>
              </div>
            ) : (
              <div className="max-w-4xl mx-auto space-y-6">
                {turns.map((turn) => (
                  <div
                    key={turn.id}
                    className={`rounded-2xl border p-4 sm:p-5 space-y-4 backdrop-blur-xl ${
                      isDark ? 'bg-[#10141f]/75 border-white/[0.08]' : 'bg-white/80 border-slate-200/80 shadow-xs'
                    }`}
                  >
                    <div className={`flex items-start justify-between gap-3 border-b pb-3 ${isDark ? 'border-white/[0.06]' : 'border-slate-200/70'}`}>
                      <div>
                        <span className="text-[11px] font-medium text-amber-500">
                          Görev
                        </span>
                        <p className="text-sm font-semibold mt-0.5">{turn.prompt}</p>
                      </div>
                      {turn.modelUsed && (
                        <span className={`text-[11px] font-mono shrink-0 ${isDark ? 'text-zinc-400' : 'text-slate-500'}`}>
                          {turn.modelUsed}
                        </span>
                      )}
                    </div>

                    {turn.explanation && (
                      <div className={`markdown-body prose ${isDark ? 'prose-invert' : ''} max-w-none text-sm`}>
                        <Markdown remarkPlugins={[remarkGfm]}>{turn.explanation}</Markdown>
                      </div>
                    )}

                    {turn.patches.length > 0 && (
                      <div className="space-y-3 pt-2">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <span className="text-xs font-semibold text-zinc-400">
                            Üretilen Kod Yamaları ({turn.patches.length})
                          </span>
                          <button
                            type="button"
                            disabled={isApplying}
                            onClick={() => handleApplyPatches(turn)}
                            className="px-4 py-2 rounded-xl bg-amber-500 hover:bg-amber-400 text-zinc-950 font-semibold text-xs flex items-center gap-2 transition-colors disabled:opacity-50"
                          >
                            {isApplying ? <Loader2 size={14} className="animate-spin" /> : <Save size={14} />}
                            <span>Seçili Yamaları Uygula</span>
                          </button>
                        </div>

                        {turn.patches.map((patch, idx) => {
                          const key = `${turn.id}_${idx}`;
                          const isChecked = !!selectedPatchKeys[key];
                          const isExpanded = !!expandedPatchKeys[key];
                          return (
                            <div
                              key={key}
                              className={`rounded-xl border overflow-hidden ${
                                isDark ? 'bg-[#090c12]/80 border-white/[0.08]' : 'bg-slate-50/85 border-slate-200'
                              }`}
                            >
                              <div className={`px-3 py-2.5 flex items-center justify-between gap-2 ${isDark ? 'bg-white/[0.03]' : 'bg-slate-100/70'}`}>
                                <div className="flex items-center gap-2 min-w-0">
                                  <input
                                    type="checkbox"
                                    checked={isChecked}
                                    onChange={() =>
                                      setSelectedPatchKeys((prev) => ({ ...prev, [key]: !prev[key] }))
                                    }
                                    className="accent-amber-500 shrink-0"
                                  />
                                  <button
                                    type="button"
                                    onClick={() =>
                                      setExpandedPatchKeys((prev) => ({ ...prev, [key]: !prev[key] }))
                                    }
                                    className="flex items-center gap-1.5 text-left min-w-0 font-mono text-xs font-semibold"
                                  >
                                    {isExpanded ? <ChevronDown size={14} /> : <ChevronRight size={14} />}
                                    <span className="truncate text-amber-400">{patch.path}</span>
                                  </button>
                                  <span
                                    className={`text-[10px] font-semibold px-1.5 py-0.5 rounded ${
                                      patch.action === 'create'
                                        ? 'bg-emerald-500/15 text-emerald-400'
                                        : 'bg-blue-500/15 text-blue-400'
                                    }`}
                                  >
                                    {patch.action === 'create' ? 'Yeni' : 'Güncelle'}
                                  </span>
                                </div>

                                <button
                                  type="button"
                                  onClick={() => handleCopyCode(key, patch.content)}
                                  className="px-2 py-1 rounded text-[11px] flex items-center gap-1 text-zinc-400 hover:text-white hover:bg-white/[0.06] transition-colors shrink-0"
                                >
                                  {copiedKey === key ? <Check size={12} className="text-emerald-400" /> : <Copy size={12} />}
                                  <span>{copiedKey === key ? 'Kopyalandı' : 'Kodu Kopyala'}</span>
                                </button>
                              </div>
                              {patch.summary && (
                                <p className={`px-3 py-1.5 text-xs border-t ${isDark ? 'text-zinc-400 border-white/[0.06]' : 'text-slate-600 border-slate-200/70'}`}>
                                  {patch.summary}
                                </p>
                              )}
                              {isExpanded && (
                                <pre className="p-3 text-[11.5px] font-mono leading-relaxed overflow-auto max-h-96 border-t border-white/[0.06] text-zinc-200 bg-[#07090e] custom-scrollbar">
                                  {patch.content}
                                </pre>
                              )}
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Prompt Composer */}
          <form
            onSubmit={handleGenerateCode}
            className={`p-3 sm:p-4 border-t shrink-0 backdrop-blur-2xl ${
              isDark ? 'bg-[#0b0e16]/75 border-white/[0.08]' : 'bg-white/75 border-slate-200/80'
            }`}
          >
            <div className="max-w-4xl mx-auto flex flex-col sm:flex-row gap-2.5">
              <textarea
                value={promptInput}
                onChange={(e) => setPromptInput(e.target.value)}
                rows={2}
                placeholder="Yapılacak değişikliği veya yeni özelliği yazın..."
                className={`flex-1 rounded-xl border px-3.5 py-2.5 text-sm outline-none resize-none backdrop-blur-md ${
                  isDark
                    ? 'bg-white/[0.04] border-white/[0.08] text-white focus:border-amber-500/50'
                    : 'bg-white/85 border-slate-200 text-slate-900 focus:border-amber-500'
                }`}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && !e.shiftKey) {
                    e.preventDefault();
                    handleGenerateCode();
                  }
                }}
              />
              <button
                type="submit"
                disabled={isGenerating || !promptInput.trim()}
                className="px-5 py-2.5 rounded-xl bg-amber-500 hover:bg-amber-400 disabled:opacity-40 text-zinc-950 font-semibold text-sm flex items-center justify-center gap-2 transition-colors shrink-0"
              >
                {isGenerating ? <Loader2 size={16} className="animate-spin" /> : <Sparkles size={16} />}
                <span>{isGenerating ? 'Hazırlanıyor...' : 'Kod Üret'}</span>
              </button>
            </div>
          </form>
        </section>
      </div>
    </div>
  );
};

export default FounderStudio;
