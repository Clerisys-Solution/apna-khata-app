import React, { useState, useEffect } from 'react';
import { AlertTriangle, Bell, X, Package, ArrowRight } from 'lucide-react';
import { LocalNotificationItem } from '../services/notificationService';

interface NotificationToastProps {
  onNavigateToStock?: () => void;
}

export const NotificationToast: React.FC<NotificationToastProps> = ({ onNavigateToStock }) => {
  const [activeAlert, setActiveAlert] = useState<LocalNotificationItem | null>(null);

  useEffect(() => {
    const handleNotification = (e: Event) => {
      const customEvent = e as CustomEvent<LocalNotificationItem>;
      if (customEvent.detail) {
        setActiveAlert(customEvent.detail);
      }
    };

    window.addEventListener('low-stock-system-notification', handleNotification);
    return () => {
      window.removeEventListener('low-stock-system-notification', handleNotification);
    };
  }, []);

  useEffect(() => {
    if (activeAlert) {
      const timer = setTimeout(() => {
        setActiveAlert(null);
      }, 6000);
      return () => clearTimeout(timer);
    }
  }, [activeAlert]);

  if (!activeAlert) return null;

  return (
    <div className="fixed top-16 sm:top-20 right-3 sm:right-6 z-50 max-w-sm w-full animate-in slide-in-from-top-4 duration-300 pointer-events-auto">
      <div className="bg-slate-900 dark:bg-[#1C2541] text-white p-4 rounded-2xl shadow-2xl border-2 border-amber-500/80 backdrop-blur-md flex items-start gap-3">
        {/* Animated Warning Icon Badge */}
        <div className="p-2.5 rounded-xl bg-amber-500/20 text-amber-400 border border-amber-500/40 shrink-0 animate-pulse">
          <AlertTriangle className="w-5 h-5" />
        </div>

        {/* Content */}
        <div className="flex-1 min-w-0">
          <div className="flex items-center justify-between gap-1">
            <span className="text-[10px] font-black uppercase tracking-wider text-amber-400 flex items-center gap-1">
              <Bell className="w-3 h-3" /> System Stock Alert
            </span>
            <button
              onClick={() => setActiveAlert(null)}
              className="text-slate-400 hover:text-white p-1 rounded-md transition-colors"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          <h4 className="text-xs font-bold text-white mt-0.5 truncate">
            {activeAlert.title}
          </h4>

          <p className="text-[11px] text-slate-300 mt-1 leading-snug">
            {activeAlert.body}
          </p>

          {onNavigateToStock && (
            <button
              onClick={() => {
                setActiveAlert(null);
                onNavigateToStock();
              }}
              className="mt-2 text-[10px] font-bold text-amber-300 hover:text-amber-200 flex items-center gap-1 transition-colors"
            >
              <span>Manage Inventory</span>
              <ArrowRight className="w-3 h-3" />
            </button>
          )}
        </div>
      </div>
    </div>
  );
};
