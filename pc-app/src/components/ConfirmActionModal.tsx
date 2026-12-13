import React from 'react';
import { Trash2, AlertTriangle } from 'lucide-react';
import { useModalScrollLock } from '../hooks/useModalScrollLock';

export interface ConfirmActionModalProps {
  isOpen: boolean;
  title: string;
  description: string;
  confirmLabel?: string;
  cancelLabel?: string;
  isDestructive?: boolean;
  onConfirm: () => void;
  onClose?: () => void;
  onCancel?: () => void;
}

export const ConfirmActionModal: React.FC<ConfirmActionModalProps> = ({
  isOpen,
  title,
  description,
  confirmLabel = 'Confirm',
  cancelLabel = 'Cancel',
  isDestructive = false,
  onConfirm,
  onClose,
  onCancel,
}) => {
  useModalScrollLock(isOpen);
  if (!isOpen) return null;
  const handleClose = onCancel || onClose || (() => {});

  return (
    <div className="fixed inset-0 z-50 bg-slate-900/40 backdrop-blur-[2px] flex items-center justify-center p-4 animate-in fade-in duration-150">
      <div className="bg-white w-full max-w-sm rounded-2xl p-6 shadow-2xl border border-slate-200/80 flex flex-col items-center text-center">
        <div className={`w-12 h-12 rounded-xl flex items-center justify-center mb-3 ${
          isDestructive ? 'bg-rose-50 text-rose-600' : 'bg-orange-50 text-orange-600'
        }`}>
          {isDestructive ? <Trash2 className="w-6 h-6"/> : <AlertTriangle className="w-6 h-6"/>}
        </div>

        <h3 className="text-base font-bold text-slate-900 mb-1">{title}</h3>
        <p className="text-xs text-slate-500 leading-relaxed mb-5 px-1">{description}</p>

        <div className="grid grid-cols-2 gap-3 w-full">
          <button
            type="button"
            onClick={handleClose}
            className="py-2.5 px-4 text-xs font-medium text-slate-700 bg-white border border-slate-200 hover:bg-slate-50 rounded-xl transition-colors cursor-pointer"
          >
            {cancelLabel}
          </button>
          <button
            type="button"
            onClick={() => {
              onConfirm();
              handleClose();
            }}
            className={`py-2.5 px-4 text-xs font-medium text-white rounded-xl shadow-xs transition-all active:scale-95 cursor-pointer ${
              isDestructive
                ? 'bg-rose-600 hover:bg-rose-700'
                : 'bg-orange-600 hover:bg-orange-700'
            }`}
          >
            {confirmLabel}
          </button>
        </div>
      </div>
    </div>
  );
};

