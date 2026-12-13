import React, { useEffect } from 'react';
import { BookOpen } from 'lucide-react';

interface CinematicSplashScreenProps {
  onComplete: () => void;
  onSkip?: () => void;
}

export const CinematicSplashScreen: React.FC<CinematicSplashScreenProps> = ({
  onComplete,
  onSkip,
}) => {
  const handleExit = onSkip || onComplete;

  useEffect(() => {
    // Ultra-fast silent splash (under 500ms) for smooth visual hydration
    const timer = setTimeout(() => {
      onComplete();
    }, 450);

    return () => clearTimeout(timer);
  }, [onComplete]);

  return (
    <div
      onClick={handleExit}
      className="fixed inset-0 z-[100] bg-white flex flex-col items-center justify-between p-6 select-none animate-fade-overlay cursor-pointer"
    >
      <div className="w-full flex justify-end">
        <button
          type="button"
          onClick={handleExit}
          className="text-xs text-slate-400 hover:text-slate-600 px-3 py-1 rounded-full bg-slate-50"
        >
          Skip
        </button>
      </div>

      <div className="flex flex-col items-center text-center space-y-4">
        <div className="w-20 h-20 rounded-2xl bg-gradient-to-tr from-[#EA580C] to-[#FB923C] flex items-center justify-center shadow-lg shadow-orange-500/25">
          <BookOpen className="w-10 h-10 text-white stroke-[2.2]" />
        </div>

        <div>
          <h1 className="text-2xl font-black text-slate-900 tracking-tight">
            Apna Khata
          </h1>
          <p className="text-xs font-semibold text-[#EA580C] tracking-wide mt-1">
            Digital Ledger &amp; Khata Book
          </p>
        </div>
      </div>

      <div className="text-[11px] font-medium text-slate-400 pb-4">
        100% Offline &bull; Safe Local Storage
      </div>
    </div>
  );
};
