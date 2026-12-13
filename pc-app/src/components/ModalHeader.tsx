import React from 'react';
import { ArrowLeft, X } from 'lucide-react';
import { useModalScrollLock } from '../hooks/useModalScrollLock';

interface ModalHeaderProps {
  title: string;
  subtitle?: string;
  onBack?: () => void;
  onClose?: () => void;
  variant?: 'primary' | 'danger' | 'success' | 'dark';
}

export const ModalHeader: React.FC<ModalHeaderProps> = ({
  title,
  subtitle,
  onBack,
  onClose,
}) => {
  useModalScrollLock(true);
  const handleClose = onClose || onBack;

  return (
    <div className="px-6 py-4 border-b border-slate-100 flex items-center justify-between bg-white shrink-0">
      <div className="flex items-center gap-3 min-w-0">
        {onBack && onClose && onBack !== onClose && (
          <button
            type="button"
            onClick={onBack}
            className="w-8 h-8 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-600 flex items-center justify-center transition-colors cursor-pointer shrink-0"
            title="Go Back"
          >
            <ArrowLeft className="w-4 h-4" />
          </button>
        )}
        <div className="min-w-0">
          <h3 className="text-base sm:text-lg font-bold text-slate-900 tracking-tight leading-snug truncate">
            {title}
          </h3>
          {subtitle && (
            <p className="text-xs text-slate-500 font-medium truncate mt-0.5">
              {subtitle}
            </p>
          )}
        </div>
      </div>

      {handleClose && (
        <button
          type="button"
          onClick={handleClose}
          className="w-8 h-8 rounded-full bg-slate-100 hover:bg-slate-200 text-slate-400 hover:text-slate-700 flex items-center justify-center transition-colors cursor-pointer shrink-0 ml-3"
          title="Close"
          aria-label="Close"
        >
          <X className="w-4 h-4" />
        </button>
      )}
    </div>
  );
};
