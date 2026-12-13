import React from 'react';
import { MessageCircle, ChevronRight, Phone } from 'lucide-react';
import { formatIndianFull } from '../services/currencyFormatter';
import { SupplierWithBalance } from '../types';

export interface SupplierListTileProps {
  index?: number;
  rank?: number;
  name?: string;
  category?: string;
  phone?: string;
  balanceDue?: number;
  supplier?: SupplierWithBalance;
  currencySymbol?: string;
  totalPayableSum?: number;
  onSelect?: (supplier: SupplierWithBalance) => void;
  onOpenPassbook?: () => void;
  onWhatsApp?: (supplier: SupplierWithBalance, e?: React.MouseEvent) => void;
  onWhatsAppRemind?: () => void;
  onEdit?: (supplier: SupplierWithBalance, e: React.MouseEvent) => void;
  onDelete?: (supplier: SupplierWithBalance, e: React.MouseEvent) => void;
}

export const SupplierListTile: React.FC<SupplierListTileProps> = ({
  index,
  rank,
  name,
  category,
  phone,
  balanceDue,
  supplier,
  onSelect,
  onOpenPassbook,
  onWhatsApp,
  onWhatsAppRemind,
}) => {
  const effectiveIndex = index ?? rank ?? 1;
  const effectiveName = name ?? supplier?.name ?? 'Supplier';
  const effectiveCategory = category ?? supplier?.companyName;
  const effectivePhone = phone ?? supplier?.phone;
  const effectiveBalanceDue = balanceDue ?? supplier?.balanceDue ?? 0;
  const isSettled = effectiveBalanceDue <= 0;

  const handlePassbook = () => {
    if (onOpenPassbook) onOpenPassbook();
    else if (onSelect && supplier) onSelect(supplier);
  };

  const handleWhatsApp = (e: React.MouseEvent) => {
    e.stopPropagation();
    if (onWhatsAppRemind) onWhatsAppRemind();
    else if (onWhatsApp && supplier) onWhatsApp(supplier, e);
  };

  return (
    <div 
      onClick={handlePassbook}
      className="bg-white rounded-2xl p-4 border border-slate-200/80 shadow-xs mb-3 transition-all hover:border-slate-300 cursor-pointer"
    >
      <div className="flex items-start justify-between gap-3">
        {/* Index & Identity */}
        <div className="flex items-center gap-3 min-w-0">
          <div className="w-8 h-8 rounded-xl bg-slate-100 text-slate-600 font-black text-xs flex items-center justify-center shrink-0">
            #{effectiveIndex}
          </div>
          <div className="min-w-0">
            <h4 className="text-sm font-black text-slate-900 truncate">{effectiveName}</h4>
            <div className="flex items-center gap-2 mt-0.5 text-slate-400 text-xs font-medium">
              {effectiveCategory && <span className="truncate">{effectiveCategory}</span>}
              {effectiveCategory && effectivePhone && <span>&bull;</span>}
              {effectivePhone && (
                <span className="flex items-center gap-1 font-mono text-[11px] shrink-0">
                  <Phone className="w-3 h-3"/>
                  {effectivePhone}
                </span>
              )}
            </div>
          </div>
        </div>

        {/* Balance Badge */}
        <div className="text-right shrink-0">
          <div className={`text-sm font-black tabular-nums ${isSettled ? 'text-emerald-600' : 'text-rose-600'}`}>
            {formatIndianFull(Math.abs(effectiveBalanceDue))}
          </div>
          <span className={`text-[10px] font-black uppercase tracking-wider block mt-0.5 ${
            isSettled ? 'text-emerald-500' : 'text-rose-400'
          }`}>
            {isSettled ? 'Settled' : 'You Owe'}
          </span>
        </div>
      </div>

      {/* Action Strip: Clean Quick Actions Only */}
      <div className="flex items-center justify-between pt-3 mt-3 border-t border-slate-100 gap-2">
        {effectivePhone ? (
          <button
            type="button"
            onClick={handleWhatsApp}
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-emerald-50 hover:bg-emerald-100 text-emerald-700 text-xs font-bold transition-all active:scale-95"
          >
            <MessageCircle className="w-3.5 h-3.5 text-emerald-600"/>
            <span>WhatsApp</span>
          </button>
        ) : (
          <div className="text-[11px] font-semibold text-slate-400">
            {isSettled ? 'Account cleared' : 'Outstanding due'}
          </div>
        )}

        <button
          type="button"
          onClick={handlePassbook}
          className="flex items-center gap-1.5 px-4 py-1.5 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold transition-all active:scale-95 shadow-xs"
        >
          <span>Passbook</span>
          <ChevronRight className="w-3.5 h-3.5"/>
        </button>
      </div>
    </div>
  );
};
