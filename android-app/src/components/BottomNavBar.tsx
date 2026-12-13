import React from 'react';
import { Home, Users, Package, FileBarChart, Settings } from 'lucide-react';
import { i18n } from '../services/i18n';

export type MainNavTab = 'dashboard' | 'customers' | 'stock' | 'reports' | 'settings';

interface BottomNavBarProps {
  currentTab: MainNavTab;
  onTabChange: (tab: MainNavTab) => void;
  pendingDueCount?: number;
  lowStockCount?: number;
  isBackupOverdue?: boolean;
}

export const BottomNavBar: React.FC<BottomNavBarProps> = ({
  currentTab,
  onTabChange,
  pendingDueCount = 0,
  lowStockCount = 0,
  isBackupOverdue = false,
}) => {
  const tabs = [
    {
      id: 'dashboard' as MainNavTab,
      label: i18n.t('nav_dashboard'),
      icon: Home,
      badge: 0,
    },
    {
      id: 'customers' as MainNavTab,
      label: i18n.t('nav_customers'),
      icon: Users,
      badge: pendingDueCount > 0 ? pendingDueCount : 0,
      badgeColor: 'bg-rose-500 text-white',
    },
    {
      id: 'stock' as MainNavTab,
      label: i18n.t('nav_stock'),
      icon: Package,
      badge: lowStockCount > 0 ? lowStockCount : 0,
      badgeColor: 'bg-amber-500 text-white',
    },
    {
      id: 'reports' as MainNavTab,
      label: i18n.t('nav_reports'),
      icon: FileBarChart,
      badge: isBackupOverdue ? '!' : 0,
      badgeColor: 'bg-amber-500 text-white',
    },
    {
      id: 'settings' as MainNavTab,
      label: i18n.t('nav_settings'),
      icon: Settings,
      badge: 0,
    },
  ];

  return (
    <div className="fixed bottom-0 inset-x-0 z-40 flex justify-center pointer-events-none">
      <nav
        aria-label="Bottom Navigation"
        className="w-full max-w-[430px] mx-auto h-16 bg-white border-t border-slate-200/90 flex items-center justify-around px-2 shadow-lg shadow-slate-900/5 pointer-events-auto"
      >
        {tabs.map(tab => {
          const Icon = tab.icon;
          const isActive = currentTab === tab.id;

          return (
            <button
              key={tab.id}
              onClick={() => onTabChange(tab.id)}
              className={`flex flex-col items-center justify-center flex-1 py-1 px-2 rounded-2xl relative transition-all duration-200 group cursor-pointer ${
                isActive
                  ? 'text-[#EA580C]'
                  : 'text-[#64748B] hover:text-[#0F172A] hover:bg-slate-50'
              }`}
            >
              <div className="relative">
                <div
                  className={`p-1.5 rounded-xl transition-all ${
                    isActive
                      ? 'bg-orange-50 text-[#EA580C] scale-105 shadow-xs'
                      : 'text-[#64748B] group-hover:scale-105'
                  }`}
                >
                  <Icon className="w-5 h-5 stroke-[2.2]" />
                </div>

                {Boolean(tab.badge) && (
                  <span
                    className={`absolute -top-1 -right-2 text-[10px] font-black px-1.5 py-0.2 rounded-full min-w-[18px] text-center shadow-xs animate-in zoom-in-75 duration-150 ${tab.badgeColor}`}
                  >
                    {tab.badge}
                  </span>
                )}
              </div>

              <span
                className={`text-[11px] mt-0.5 tracking-tight transition-all ${
                  isActive ? 'font-black text-[#EA580C]' : 'font-semibold text-[#64748B]'
                }`}
              >
                {tab.label}
              </span>

              {/* Active Bottom Indicator Pill */}
              {isActive && (
                <span className="w-4 h-1 bg-[#EA580C] rounded-full mt-0.5 animate-in fade-in duration-200" />
              )}
            </button>
          );
        })}
      </nav>
    </div>
  );
};
