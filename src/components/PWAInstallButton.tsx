import React, { useState } from 'react';
import { Download, Smartphone, Share, X } from 'lucide-react';
import { usePWAInstall } from '../hooks/usePWAInstall';

export const PWAInstallButton: React.FC = () => {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [showIOSGuide, setShowIOSGuide] = useState(false);

  if (isInstalled) {
    return null;
  }

  if (isInstallable) {
    return (
      <button
        type="button"
        id="btn-pwa-install"
        onClick={install}
        className="bg-emerald-500/15 hover:bg-emerald-500/25 border border-emerald-500/40 text-emerald-400 px-2.5 py-1 rounded text-[10px] font-bold uppercase tracking-wider flex items-center gap-1.5 transition-all active:scale-95 cursor-pointer"
        title="Instaliraj aplikaciju na uređaj"
      >
        <Download className="w-3 h-3" />
        <span className="hidden sm:inline">Install App</span>
        <span className="sm:hidden">Install</span>
      </button>
    );
  }

  if (isIOS) {
    return (
      <>
        <button
          type="button"
          id="btn-pwa-install-ios"
          onClick={() => setShowIOSGuide(true)}
          className="bg-emerald-500/15 hover:bg-emerald-500/25 border border-emerald-500/40 text-emerald-400 px-2.5 py-1 rounded text-[10px] font-bold uppercase tracking-wider flex items-center gap-1.5 transition-all active:scale-95 cursor-pointer"
          title="Instaliraj na iPhone / iPad"
        >
          <Smartphone className="w-3 h-3" />
          <span>Install</span>
        </button>

        {showIOSGuide && (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-xs">
            <div className="w-full max-w-sm rounded-xl bg-[#0E0E10] border border-[#27272a] p-5 shadow-2xl">
              <div className="flex items-center justify-between border-b border-zinc-800 pb-3 mb-3">
                <h3 className="text-xs font-bold uppercase tracking-wider text-white font-mono flex items-center gap-2">
                  <Smartphone className="w-4 h-4 text-emerald-400" />
                  Instalacija na iPhone / iPad
                </h3>
                <button
                  type="button"
                  onClick={() => setShowIOSGuide(false)}
                  className="text-zinc-500 hover:text-white p-1 rounded transition-colors cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
              <ol className="space-y-2.5 text-xs text-zinc-300 leading-relaxed normal-case tracking-normal">
                <li className="flex items-start gap-2">
                  <span className="font-mono text-emerald-400 font-bold">1.</span>
                  <span>
                    Dodirnite <strong className="text-white inline-flex items-center gap-1">Share <Share className="w-3 h-3 inline text-emerald-400" /></strong> dugme u donjoj traci Safari pretraživača.
                  </span>
                </li>
                <li className="flex items-start gap-2">
                  <span className="font-mono text-emerald-400 font-bold">2.</span>
                  <span>
                    Skrolujte nadole i izaberite <strong className="text-white">Add to Home Screen</strong> (Dodaj na početni ekran).
                  </span>
                </li>
              </ol>
              <button
                type="button"
                onClick={() => setShowIOSGuide(false)}
                className="mt-4 w-full rounded-lg bg-zinc-900 hover:bg-zinc-800 border border-zinc-800 py-2 text-xs font-mono font-bold text-zinc-200 transition-colors cursor-pointer"
              >
                Zatvori
              </button>
            </div>
          </div>
        )}
      </>
    );
  }

  return null;
};
