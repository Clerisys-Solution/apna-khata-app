import React, { useState } from 'react';
import { X, Search, Check, MapPin } from 'lucide-react';
import { INDIAN_STATES_AND_UTS, IndianStatePos } from '../data/indianStates';

interface StatePosSelectorModalProps {
  selectedCode: string;
  onSelect: (state: IndianStatePos) => void;
  onClose: () => void;
}

export const StatePosSelectorModal: React.FC<StatePosSelectorModalProps> = ({
  selectedCode,
  onSelect,
  onClose,
}) => {
  const [query, setQuery] = useState('');

  const cleanSelected = selectedCode ? selectedCode.trim().padStart(2, '0') : '';

  const filtered = INDIAN_STATES_AND_UTS.filter(
    s =>
      s.code.includes(query.trim()) ||
      s.name.toLowerCase().includes(query.toLowerCase().trim())
  );

  return (
    <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-3 sm:p-4 animate-in fade-in duration-150">
      <div className="bg-white rounded-xl max-w-md w-full max-h-[85vh] flex flex-col shadow-2xl border border-[#E2E8F0] overflow-hidden">
        {/* Header */}
        <div className="p-4 border-b border-slate-100 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <div className="p-2 rounded-xl bg-orange-50 text-[#EA580C]">
              <MapPin className="w-5 h-5" />
            </div>
            <div>
              <h3 className="font-extrabold text-base text-[#0F172A]">
                Select State / Place of Supply (POS)
              </h3>
              <p className="text-xs text-[#64748B]">
                Official 2-digit GST state codes (38 States & UTs)
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-full hover:bg-slate-100 text-[#64748B] transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Search Bar */}
        <div className="p-3 border-b border-slate-100 bg-slate-50">
          <div className="relative">
            <Search className="w-4 h-4 text-[#94A3B8] absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              autoFocus
              value={query}
              onChange={e => setQuery(e.target.value)}
              placeholder="Search by state name or 2-digit code (e.g. 29 or Karnataka)..."
              className="w-full pl-9 pr-3 py-2 text-xs rounded-xl bg-white border border-[#CBD5E1] text-[#0F172A] placeholder-[#64748B] focus:outline-none focus:ring-2 focus:ring-[#EA580C] font-semibold"
            />
          </div>
        </div>

        {/* List of States */}
        <div className="p-2 overflow-y-auto divide-y divide-slate-100 flex-1">
          {filtered.length === 0 ? (
            <div className="py-8 text-center text-xs text-[#64748B]">
              No state or UT matches "{query}"
            </div>
          ) : (
            filtered.map(s => {
              const isSelected = s.code === cleanSelected;
              return (
                <button
                  key={s.code}
                  type="button"
                  onClick={() => {
                    onSelect(s);
                    onClose();
                  }}
                  className={`w-full p-3 rounded-xl flex items-center justify-between text-left transition-all ${
                    isSelected
                      ? 'bg-orange-50 text-[#EA580C] font-extrabold'
                      : 'hover:bg-slate-50 text-[#0F172A]'
                  }`}
                >
                  <div className="flex items-center gap-3">
                    <span
                      className={`font-mono font-black text-xs px-2.5 py-1 rounded-lg border ${
                        isSelected
                          ? 'bg-[#EA580C] text-white border-orange-500'
                          : 'bg-slate-100 text-[#334155] border-slate-200'
                      }`}
                    >
                      {s.code}
                    </span>
                    <span className="text-sm font-semibold">{s.name}</span>
                  </div>

                  {isSelected && (
                    <Check className="w-4 h-4 text-[#EA580C] stroke-[2.5]" />
                  )}
                </button>
              );
            })
          )}
        </div>

        {/* Footer */}
        <div className="p-3 border-t border-slate-100 bg-slate-50 text-[11px] text-[#64748B] text-center">
          Mandatory statutory classification under Section 10/12 of the IGST Act
        </div>
      </div>
    </div>
  );
};
