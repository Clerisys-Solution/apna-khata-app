import React from 'react';

export interface TabItemConfig {
  id: string;
  label: string;
  icon?: React.ReactNode;
  badge?: number | string;
}

interface UnifiedSegmentedTabBarProps {
  tabs: TabItemConfig[];
  activeTabId: string;
  onTabChange: (id: string) => void;
  className?: string;
}

/**
 * UnifiedSegmentedTabBar:
 * Symmetrical 50/50 segmented tab bar with fixed 46px track,
 * #EEF2F6 slate background, 1px solid #E2E8F0 border, 12px radius,
 * and 4px padding. Active tab has white background, 9px radius,
 * subtle shadow, #EA580C icon, and bold #0F172A text.
 */
export const UnifiedSegmentedTabBar: React.FC<UnifiedSegmentedTabBarProps> = ({
  tabs,
  activeTabId,
  onTabChange,
  className = '',
}) => {
  const triggerHaptic = () => {
    if (typeof window !== 'undefined' && 'vibrate' in navigator) {
      try {
        navigator.vibrate(10);
      } catch {
        // Ignore vibration errors
      }
    }
  };

  return (
    <div
      role="tablist"
      className={`h-[46px] w-full p-1 bg-[#EEF2F6] rounded-xl border border-[#E2E8F0] flex items-center select-none ${className}`}
    >
      {tabs.map((tab) => {
        const isSelected = tab.id === activeTabId;
        return (
          <button
            key={tab.id}
            role="tab"
            type="button"
            aria-selected={isSelected}
            onClick={() => {
              if (!isSelected) {
                triggerHaptic();
                onTabChange(tab.id);
              }
            }}
            className={`flex-1 h-full rounded-[9px] text-[13px] transition-all flex items-center justify-center gap-2 px-2 ${
              isSelected
                ? 'bg-white text-[#0F172A] font-bold shadow-[0_2px_4px_rgba(0,0,0,0.05)]'
                : 'text-[#64748B] hover:text-[#0F172A] font-semibold bg-transparent'
            }`}
          >
            {tab.icon && (
              <span className={`shrink-0 ${isSelected ? 'text-[#EA580C]' : 'text-[#64748B]'}`}>
                {tab.icon}
              </span>
            )}
            <span className="truncate">{tab.label}</span>
            {tab.badge !== undefined && tab.badge !== null && (
              <span
                className={`text-[10px] font-extrabold px-1.5 py-0.2 rounded-full ${
                  isSelected
                    ? 'bg-[#EA580C] text-white'
                    : 'bg-[#CBD5E1] text-[#334155]'
                }`}
              >
                {tab.badge}
              </span>
            )}
          </button>
        );
      })}
    </div>
  );
};
