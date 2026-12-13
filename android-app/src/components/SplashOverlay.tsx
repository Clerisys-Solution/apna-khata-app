import React, { useState, useEffect } from 'react';

interface SplashOverlayProps {
  onComplete?: () => void;
}

export const SplashOverlay: React.FC<SplashOverlayProps> = ({ onComplete }) => {
  const [shouldRender, setShouldRender] = useState(() => {
    if (typeof window === 'undefined') return false;
    return !sessionStorage.getItem('ak_splash_shown');
  });
  const [isFadingOut, setIsFadingOut] = useState(false);

  useEffect(() => {
    if (!shouldRender) return;

    // Mark as shown in this cold session
    try {
      sessionStorage.setItem('ak_splash_shown', 'true');
    } catch {
      // Storage might be blocked in strict private browsing
    }

    // Start fade-out at 1.8s
    const fadeTimer = setTimeout(() => {
      setIsFadingOut(true);
    }, 1800);

    // Unmount completely after 1.8s + 0.3s (2.1s total)
    const unmountTimer = setTimeout(() => {
      setShouldRender(false);
      onComplete?.();
    }, 2100);

    return () => {
      clearTimeout(fadeTimer);
      clearTimeout(unmountTimer);
    };
  }, [shouldRender, onComplete]);

  if (!shouldRender) return null;

  return (
    <div
      className={`fixed inset-0 z-[99999] flex flex-col items-center justify-center select-none pointer-events-auto transition-opacity duration-300 ease-out ${
        isFadingOut ? 'opacity-0 pointer-events-none' : 'opacity-100'
      }`}
      style={{
        backgroundColor: '#FFFFFF',
        backgroundImage: 'radial-gradient(circle at 50% 45%, rgba(234, 88, 12, 0.08) 0%, rgba(255, 255, 255, 0) 70%)',
      }}
    >
      <style>{`
        @keyframes splashSpringIn {
          0% {
            opacity: 0;
            transform: scale(0.65) translateY(12px);
          }
          65% {
            opacity: 1;
            transform: scale(1.05) translateY(-2px);
          }
          100% {
            opacity: 1;
            transform: scale(1) translateY(0);
          }
        }
        @keyframes splashPulse {
          0% {
            box-shadow: 0 10px 25px -4px rgba(234, 88, 12, 0.4);
            transform: scale(1);
          }
          100% {
            box-shadow: 0 16px 32px -2px rgba(234, 88, 12, 0.6);
            transform: scale(1.03);
          }
        }
        @keyframes splashFadeUp {
          0% {
            opacity: 0;
            transform: translateY(10px);
          }
          100% {
            opacity: 1;
            transform: translateY(0);
          }
        }
        @keyframes splashProgress {
          0% {
            width: 0%;
          }
          35% {
            width: 45%;
          }
          75% {
            width: 85%;
          }
          100% {
            width: 100%;
          }
        }
        .animate-splash-spring {
          animation: splashSpringIn 0.7s cubic-bezier(0.16, 1, 0.3, 1) forwards;
        }
        .animate-splash-pulse {
          animation: splashPulse 1.8s ease-in-out infinite alternate;
        }
        .animate-splash-text-1 {
          opacity: 0;
          animation: splashFadeUp 0.6s cubic-bezier(0.16, 1, 0.3, 1) 0.25s forwards;
        }
        .animate-splash-text-2 {
          opacity: 0;
          animation: splashFadeUp 0.6s cubic-bezier(0.16, 1, 0.3, 1) 0.4s forwards;
        }
        .animate-splash-bar {
          opacity: 0;
          animation: splashFadeUp 0.6s cubic-bezier(0.16, 1, 0.3, 1) 0.5s forwards;
        }
        .animate-splash-fill {
          width: 0%;
          animation: splashProgress 1.6s cubic-bezier(0.4, 0, 0.2, 1) 0.1s forwards;
        }
      `}</style>

      {/* Centered Logo Badge */}
      <div className="flex flex-col items-center">
        <div className="w-[88px] h-[88px] rounded-2xl bg-[#EA580C] shadow-lg shadow-orange-500/30 flex items-center justify-center animate-splash-spring overflow-hidden border border-orange-400/30">
          <div className="w-full h-full flex items-center justify-center animate-splash-pulse">
            <svg
              className="w-11 h-11 text-white"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2.3"
              strokeLinecap="round"
              strokeLinejoin="round"
            >
              <path d="M2 3h6a4 4 0 0 1 4 4v14a3 3 0 0 0-3-3H2z" />
              <path d="M22 3h-6a4 4 0 0 0-4 4v14a3 3 0 0 1 3-3h7z" />
            </svg>
          </div>
        </div>

        {/* Brand Typography */}
        <div className="mt-5 text-center flex flex-col items-center">
          <h1 className="text-3xl font-extrabold tracking-tight text-slate-900 animate-splash-text-1">
            Apna Khata
          </h1>
          <p className="mt-1 text-sm font-medium text-slate-500 animate-splash-text-2">
            100% Offline Retail Ledger &amp; Stock
          </p>
        </div>

        {/* Progress Bar & Micro Label */}
        <div className="mt-8 flex flex-col items-center animate-splash-bar">
          <div className="w-48 h-1.5 rounded-full bg-orange-100 overflow-hidden relative">
            <div className="h-full bg-gradient-to-r from-orange-500 to-[#EA580C] rounded-full animate-splash-fill shadow-xs" />
          </div>
          <span className="mt-2.5 text-[11px] font-semibold text-slate-400 tracking-wide">
            Securing offline ledger...
          </span>
        </div>
      </div>
    </div>
  );
};
