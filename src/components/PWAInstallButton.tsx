import React, { useEffect, useState } from 'react';
import { Download, Share, Smartphone, WifiOff, RefreshCw, Check } from 'lucide-react';
import { usePWAInstall } from '../hooks/usePWAInstall';

export function PWAInstallButton() {
  const { canInstall, isIOS, isInstalled, promptInstall } = usePWAInstall();
  const [iosTipOpen, setIosTipOpen] = useState(false);

  if (isInstalled) return null;

  if (canInstall) {
    return (
      <button
        type="button"
        onClick={promptInstall}
        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-semibold transition-colors"
      >
        <Download className="w-3.5 h-3.5" />
        Install App
      </button>
    );
  }

  if (isIOS) {
    return (
      <div className="relative">
        <button
          type="button"
          onClick={() => setIosTipOpen((v) => !v)}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-indigo-400/40 bg-indigo-500/10 text-indigo-400 text-xs font-semibold"
        >
          <Smartphone className="w-3.5 h-3.5" />
          Add to Home
        </button>
        {iosTipOpen && (
          <div className="absolute right-0 mt-2 w-64 rounded-2xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#131829] p-3 text-xs text-slate-600 dark:text-slate-300 shadow-2xl z-50">
            Tap <Share className="w-3.5 h-3.5 inline text-indigo-400 mx-0.5" /> in Safari and choose{' '}
            <strong className="text-slate-900 dark:text-white">Add to Home Screen</strong>.
          </div>
        )}
      </div>
    );
  }

  return null;
}

export function OfflineIndicator({
  pendingQueueCount = 0,
  onSyncPending,
  syncing = false,
}: {
  pendingQueueCount?: number;
  onSyncPending?: () => void;
  syncing?: boolean;
}) {
  const [isOffline, setIsOffline] = useState(
    typeof navigator !== 'undefined' ? !navigator.onLine : false
  );

  useEffect(() => {
    const goOffline = () => setIsOffline(true);
    const goOnline = () => setIsOffline(false);
    window.addEventListener('offline', goOffline);
    window.addEventListener('online', goOnline);
    return () => {
      window.removeEventListener('offline', goOffline);
      window.removeEventListener('online', goOnline);
    };
  }, []);

  if (!isOffline && pendingQueueCount === 0) return null;

  return (
    <div className="flex items-center gap-2">
      {isOffline && (
        <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-xl bg-amber-500/15 border border-amber-500/30 text-amber-400 text-xs font-semibold">
          <WifiOff className="w-3.5 h-3.5" />
          Offline Mode
        </span>
      )}
      {pendingQueueCount > 0 && (
        <button
          type="button"
          disabled={isOffline || syncing}
          onClick={onSyncPending}
          className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-xl bg-teal-500/15 border border-teal-500/30 text-teal-400 text-xs font-semibold hover:bg-teal-500/25 disabled:opacity-60"
        >
          {syncing ? (
            <RefreshCw className="w-3.5 h-3.5 animate-spin" />
          ) : (
            <Check className="w-3.5 h-3.5" />
          )}
          {pendingQueueCount} Queued Sync
        </button>
      )}
    </div>
  );
}
