import React from 'react';
import { ArrowLeft, X } from 'lucide-react';

interface ModalHeaderProps {
  title: string;
  subtitle?: string;
  onBack: () => void;
  onClose?: () => void;
  variant?: 'primary' | 'danger' | 'success' | 'dark';
}

export const ModalHeader: React.FC<ModalHeaderProps> = ({
  title,
  subtitle,
  onBack,
  onClose,
  variant = 'primary',
}) => {
  const handleClose = onClose || onBack;

  const bgStyles = {
    primary: 'bg-[#EA580C] text-white',
    danger: 'bg-red-600 text-white',
    success: 'bg-emerald-600 text-white',
    dark: 'bg-slate-900 text-white',
  }[variant];

  return (
    <div className={`px-4 py-3.5 flex items-center justify-between shadow-md shrink-0 ${bgStyles}`}>
      {/* Leading Back Button */}
      <button
        type="button"
        onClick={onBack}
        className="w-9 h-9 rounded-full bg-white/15 hover:bg-white/25 active:scale-90 flex items-center justify-center transition-all focus:outline-none"
        title="Go Back"
        aria-label="Go Back"
      >
        <ArrowLeft className="w-5 h-5 text-white" />
      </button>

      {/* Title & Subtitle */}
      <div className="flex-1 text-center px-2 min-w-0">
        <h3 className="text-base font-black tracking-tight leading-tight truncate">
          {title}
        </h3>
        {subtitle && (
          <p className="text-[11px] font-medium opacity-85 truncate mt-0.5">
            {subtitle}
          </p>
        )}
      </div>

      {/* Trailing Close Button */}
      <button
        type="button"
        onClick={handleClose}
        className="w-9 h-9 rounded-full bg-white/15 hover:bg-white/25 active:scale-90 flex items-center justify-center transition-all focus:outline-none"
        title="Close"
        aria-label="Close"
      >
        <X className="w-5 h-5 text-white" />
      </button>
    </div>
  );
};
