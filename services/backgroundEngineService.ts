import { notificationService } from './notificationService';

export type BackgroundTaskStatus = 'queued' | 'running' | 'completed' | 'failed';

export interface BackgroundTaskRecord {
  id: string;
  serverJobId?: string;
  prompt: string;
  title: string;
  status: BackgroundTaskStatus;
  resultText?: string;
  error?: string;
  createdAt: number;
  updatedAt: number;
  notified?: boolean;
}

const BG_TASKS_KEY = 'cnr_background_tasks_v1';
const BG_KEEPALIVE_ENABLED_KEY = 'cnr_background_keepalive_enabled';
const AUTO_LISTEN_ON_BOOT_KEY = 'cnr_always_on_listen_boot';

export function isBackgroundKeepAliveEnabled(): boolean {
  try {
    return localStorage.getItem(BG_KEEPALIVE_ENABLED_KEY) === 'true';
  } catch {
    return false;
  }
}

export function saveBackgroundKeepAliveEnabled(enabled: boolean): void {
  try {
    localStorage.setItem(BG_KEEPALIVE_ENABLED_KEY, enabled ? 'true' : 'false');
  } catch {}
}

export function isAlwaysOnListenBootEnabled(): boolean {
  try {
    const val = localStorage.getItem(AUTO_LISTEN_ON_BOOT_KEY);
    // Default false until user enables Hey CNR or Always-On Background
    return val === 'true';
  } catch {
    return false;
  }
}

export function saveAlwaysOnListenBootEnabled(enabled: boolean): void {
  try {
    localStorage.setItem(AUTO_LISTEN_ON_BOOT_KEY, enabled ? 'true' : 'false');
  } catch {}
}

export function loadBackgroundTasks(): BackgroundTaskRecord[] {
  try {
    const raw = localStorage.getItem(BG_TASKS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.slice(0, 30) : [];
  } catch {
    return [];
  }
}

export function saveBackgroundTasks(tasks: BackgroundTaskRecord[]): void {
  try {
    localStorage.setItem(BG_TASKS_KEY, JSON.stringify(tasks.slice(0, 30)));
  } catch {}
}

class BackgroundEngineManager {
  private wakeLock: any = null;
  private keepAliveEnabled = false;
  private micAudioPriority = false;
  private keepAliveAudioCtx: AudioContext | null = null;
  private keepAliveSource: OscillatorNode | null = null;
  private listeners = new Set<(active: boolean) => void>();

  onWakeLockChange(cb: (active: boolean) => void): () => void {
    this.listeners.add(cb);
    return () => this.listeners.delete(cb);
  }

  private emitWakeLockState() {
    const active = !!this.wakeLock;
    this.listeners.forEach((cb) => {
      try { cb(active); } catch {}
    });
  }

  isWakeLockSupported(): boolean {
    return typeof navigator !== 'undefined' && 'wakeLock' in navigator;
  }

  isWakeLockActive(): boolean {
    return !!this.wakeLock;
  }

  async suspendAudioFocusForMic(): Promise<void> {
    this.micAudioPriority = true;
    try {
      if (this.keepAliveAudioCtx && this.keepAliveAudioCtx.state === 'running') {
        await this.keepAliveAudioCtx.suspend();
      }
      if (typeof navigator !== 'undefined' && 'mediaSession' in navigator) {
        navigator.mediaSession.playbackState = 'paused';
      }
    } catch {}
  }

  async resumeAudioFocusAfterMic(): Promise<void> {
    this.micAudioPriority = false;
    if (!this.keepAliveEnabled) return;
    try {
      if (this.keepAliveAudioCtx && this.keepAliveAudioCtx.state === 'suspended') {
        await this.keepAliveAudioCtx.resume();
      }
      if (typeof navigator !== 'undefined' && 'mediaSession' in navigator) {
        navigator.mediaSession.playbackState = 'playing';
      }
    } catch {}
  }

  async enableKeepAlive(onWakeCommand?: () => void): Promise<boolean> {
    this.keepAliveEnabled = true;
    saveBackgroundKeepAliveEnabled(true);

    let wakeGranted = false;
    try {
      if (this.isWakeLockSupported() && !this.wakeLock) {
        this.wakeLock = await (navigator as any).wakeLock.request('screen');
        wakeGranted = true;
        this.wakeLock.addEventListener?.('release', () => {
          this.wakeLock = null;
          this.emitWakeLockState();
        });
      }
    } catch {
      wakeGranted = false;
    }

    // Only activate silent WebAudio + MediaSession when mic SpeechRecognition is NOT actively capturing,
    // otherwise Android/Chrome routes audio focus into playback and mutes SpeechRecognition.
    try {
      if (!this.micAudioPriority && !this.keepAliveAudioCtx && typeof window !== 'undefined') {
        const AudioCtx = window.AudioContext || (window as any).webkitAudioContext;
        if (AudioCtx) {
          const ctx = new AudioCtx();
          const osc = ctx.createOscillator();
          const gain = ctx.createGain();
          osc.frequency.value = 120;
          gain.gain.value = 0.00001; // inaudible keep-alive signal
          osc.connect(gain);
          gain.connect(ctx.destination);
          osc.start();
          this.keepAliveAudioCtx = ctx;
          this.keepAliveSource = osc;
        }
      }
      if ('mediaSession' in navigator) {
        navigator.mediaSession.metadata = new MediaMetadata({
          title: 'CNR Arka Plan Asistanı',
          artist: 'Hey CNR Dinleme Aktif',
          album: 'CNR Sistem Servisi',
          artwork: [{ src: '/icon-192.png', sizes: '192x192', type: 'image/png' }],
        });
        navigator.mediaSession.playbackState = this.micAudioPriority ? 'paused' : 'playing';
        navigator.mediaSession.setActionHandler('play', () => {
          if (onWakeCommand) onWakeCommand();
        });
        navigator.mediaSession.setActionHandler('pause', () => {
          if (onWakeCommand) onWakeCommand();
        });
      }
    } catch {}

    this.emitWakeLockState();
    return wakeGranted;
  }

  async disableKeepAlive(): Promise<void> {
    this.keepAliveEnabled = false;
    saveBackgroundKeepAliveEnabled(false);

    try {
      if (this.wakeLock) {
        await this.wakeLock.release();
        this.wakeLock = null;
      }
    } catch {
      this.wakeLock = null;
    }

    try {
      this.keepAliveSource?.stop();
      this.keepAliveSource = null;
      await this.keepAliveAudioCtx?.close();
      this.keepAliveAudioCtx = null;
    } catch {
      this.keepAliveSource = null;
      this.keepAliveAudioCtx = null;
    }

    try {
      if ('mediaSession' in navigator) {
        navigator.mediaSession.playbackState = 'none';
      }
    } catch {}

    this.emitWakeLockState();
  }

  async reacquireOnVisible(): Promise<void> {
    if (!this.keepAliveEnabled) return;
    if (document.visibilityState !== 'visible') return;
    try {
      if (this.isWakeLockSupported() && !this.wakeLock) {
        this.wakeLock = await (navigator as any).wakeLock.request('screen');
        this.wakeLock.addEventListener?.('release', () => {
          this.wakeLock = null;
          this.emitWakeLockState();
        });
        this.emitWakeLockState();
      }
    } catch {}
  }

  async enqueueServerBackgroundTask(
    prompt: string,
    language = 'tr',
    model = 'cnr'
  ): Promise<BackgroundTaskRecord> {
    const cleanPrompt = prompt.trim();
    const localTask: BackgroundTaskRecord = {
      id: `bg_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
      prompt: cleanPrompt,
      title: cleanPrompt.slice(0, 42) + (cleanPrompt.length > 42 ? '...' : ''),
      status: 'queued',
      createdAt: Date.now(),
      updatedAt: Date.now(),
    };

    const existing = loadBackgroundTasks();
    saveBackgroundTasks([localTask, ...existing]);

    try {
      const res = await fetch('/api/background-jobs', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ prompt: cleanPrompt, language, model }),
      });
      if (res.ok) {
        const data = await res.json();
        const updated: BackgroundTaskRecord = {
          ...localTask,
          serverJobId: data.id,
          status: data.status || 'running',
          updatedAt: Date.now(),
        };
        saveBackgroundTasks([updated, ...existing]);
        return updated;
      }
    } catch {}

    const failedTask: BackgroundTaskRecord = {
      ...localTask,
      status: 'failed',
      error: 'Arka plan görevi sunucuya iletilemedi.',
      updatedAt: Date.now(),
    };
    saveBackgroundTasks([failedTask, ...existing]);
    return failedTask;
  }

  async syncPendingTasks(language = 'tr'): Promise<BackgroundTaskRecord[]> {
    const tasks = loadBackgroundTasks();
    const pending = tasks.filter(
      (t) => t.serverJobId && (t.status === 'queued' || t.status === 'running')
    );
    if (pending.length === 0) return tasks;

    let changed = false;
    const nextTasks = [...tasks];

    await Promise.all(
      pending.map(async (task) => {
        try {
          const res = await fetch(`/api/background-jobs/${encodeURIComponent(task.serverJobId!)}`);
          if (!res.ok) return;
          const remote = await res.json();
          const idx = nextTasks.findIndex((t) => t.id === task.id);
          if (idx === -1) return;

          if (remote.status !== task.status || remote.resultText !== task.resultText) {
            changed = true;
            const completedNow = remote.status === 'completed' && !task.notified;
            nextTasks[idx] = {
              ...task,
              status: remote.status,
              resultText: remote.resultText,
              error: remote.error,
              updatedAt: Date.now(),
              notified: completedNow ? true : task.notified,
            };

            if (completedNow && remote.resultText) {
              const snippet = String(remote.resultText).replace(/\s+/g, ' ').trim().slice(0, 120);
              notificationService.showLocalNotification(
                language === 'tr' ? `CNR Arka Plan Görevi Tamamlandı` : `CNR Background Task Completed`,
                {
                  body: `${task.title}: ${snippet}`,
                  tag: `cnr-bg-${task.id}`,
                }
              );
            }
          }
        } catch {}
      })
    );

    if (changed) {
      saveBackgroundTasks(nextTasks);
    }
    return nextTasks;
  }
}

export const backgroundEngine = new BackgroundEngineManager();
