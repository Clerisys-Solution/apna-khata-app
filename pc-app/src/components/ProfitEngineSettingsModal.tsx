import React, { useState } from 'react';
import { Percent, DollarSign, Layers, Check, X, Sliders } from 'lucide-react';
import { LocalKhataStorage } from '../services/storage';
import { ProfitCalculationMode } from '../types';
import { useModalScrollLock } from '../hooks/useModalScrollLock';

interface ProfitEngineSettingsModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSaved: () => void;
}

const PRESET_MARGINS = [
  { label: 'Wholesale / Mandi', percent: 8 },
  { label: 'Kirana / FMCG', percent: 18 },
  { label: 'Retail General', percent: 22 },
  { label: 'Apparel / Footwear', percent: 32 },
  { label: 'Bakery / Sweets', percent: 40 },
];

export const ProfitEngineSettingsModal: React.FC<ProfitEngineSettingsModalProps> = ({
  isOpen,
  onClose,
  onSaved,
}) => {
  useModalScrollLock(isOpen);
  if (!isOpen) return null;

  const profile = LocalKhataStorage.getBusinessProfile();

  const [mode, setMode] = useState<ProfitCalculationMode>(() => {
    if (profile.profitMode === 'ESTIMATED_MARGIN') return 'CUSTOM_MARGIN';
    if (profile.profitMode === 'REALIZED_CASH') return 'CASH_REALIZATION';
    return profile.profitMode || 'CUSTOM_MARGIN';
  });

  const [marginPercent, setMarginPercent] = useState<number>(() => {
    return profile.customMarginPercent || 20;
  });

  const handleSave = () => {
    const updated = {
      ...profile,
      profitMode: mode,
      customMarginPercent: Math.max(5, Math.min(60, Math.round(marginPercent))),
    };
    LocalKhataStorage.saveBusinessProfile(updated);
    onSaved();
    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 bg-slate-900/40 backdrop-blur-[2px] flex items-center justify-center p-4 animate-in fade-in duration-150">
      <div className="bg-white w-full max-w-lg rounded-2xl border border-slate-200/80 shadow-2xl overflow-hidden flex flex-col max-h-[90vh]">
        {/* Header */}
        <div className="px-6 py-4 border-b border-slate-100 flex items-center justify-between bg-white shrink-0">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-10 h-10 rounded-xl bg-orange-100 text-orange-600 flex items-center justify-center shrink-0">
              <Sliders className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <h2 className="text-lg font-semibold text-slate-900 leading-tight">Profit Margin Settings</h2>
              <p className="text-xs text-slate-500 mt-0.5">Configure your store's estimated gross margin</p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="w-8 h-8 rounded-full bg-slate-100 hover:bg-slate-200 text-slate-400 hover:text-slate-700 flex items-center justify-center transition-colors cursor-pointer"
            title="Close"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-6 space-y-5">
          {/* Engine Modes */}
          <div className="space-y-2.5">
            <label className="block text-xs font-bold uppercase tracking-wider text-slate-500">
              Calculation Mode
            </label>

            {/* Mode A: Custom Margin */}
            <button
              type="button"
              onClick={() => setMode('CUSTOM_MARGIN')}
              className={`w-full p-3.5 rounded-xl border text-left transition-all cursor-pointer ${
                mode === 'CUSTOM_MARGIN'
                  ? 'border-[#EA580C] bg-orange-50/70 text-orange-950 ring-2 ring-orange-500/20'
                  : 'border-slate-200 bg-white hover:bg-slate-50 text-slate-700'
              }`}
            >
              <div className="flex items-start justify-between">
                <div className="flex items-center gap-3">
                  <div
                    className={`w-8 h-8 rounded-lg flex items-center justify-center font-bold ${
                      mode === 'CUSTOM_MARGIN' ? 'bg-[#EA580C] text-white' : 'bg-slate-100 text-slate-600'
                    }`}
                  >
                    <Percent className="w-4 h-4" />
                  </div>
                  <div>
                    <h3 className="text-xs font-bold text-slate-900">Custom Retail Margin (%)</h3>
                    <p className="text-[11px] text-slate-500 mt-0.5 leading-snug">
                      Estimates profit as a configurable markup percentage of total gross sales volume.
                    </p>
                  </div>
                </div>
                {mode === 'CUSTOM_MARGIN' && (
                  <div className="w-5 h-5 rounded-full bg-[#EA580C] text-white flex items-center justify-center shrink-0">
                    <Check className="w-3 h-3 stroke-[3]" />
                  </div>
                )}
              </div>
            </button>

            {/* Mode B: Itemized COGS */}
            <button
              type="button"
              onClick={() => setMode('ITEMIZED_COGS')}
              className={`w-full p-3.5 rounded-xl border text-left transition-all cursor-pointer ${
                mode === 'ITEMIZED_COGS'
                  ? 'border-emerald-600 bg-emerald-50/60 text-emerald-950 ring-2 ring-emerald-500/20'
                  : 'border-slate-200 bg-white hover:bg-slate-50 text-slate-700'
              }`}
            >
              <div className="flex items-start justify-between">
                <div className="flex items-center gap-3">
                  <div
                    className={`w-8 h-8 rounded-lg flex items-center justify-center font-bold ${
                      mode === 'ITEMIZED_COGS' ? 'bg-emerald-600 text-white' : 'bg-slate-100 text-slate-600'
                    }`}
                  >
                    <Layers className="w-4 h-4" />
                  </div>
                  <div>
                    <h3 className="text-xs font-bold text-slate-900">True Itemized COGS Margin</h3>
                    <p className="text-[11px] text-slate-500 mt-0.5 leading-snug">
                      Actual selling price minus purchase cost from cataloged stock items.
                    </p>
                  </div>
                </div>
                {mode === 'ITEMIZED_COGS' && (
                  <div className="w-5 h-5 rounded-full bg-emerald-600 text-white flex items-center justify-center shrink-0">
                    <Check className="w-3 h-3 stroke-[3]" />
                  </div>
                )}
              </div>
            </button>

            {/* Mode C: Cash Realization */}
            <button
              type="button"
              onClick={() => setMode('CASH_REALIZATION')}
              className={`w-full p-3.5 rounded-xl border text-left transition-all cursor-pointer ${
                mode === 'CASH_REALIZATION'
                  ? 'border-orange-500 bg-orange-50/50 text-orange-950 ring-2 ring-orange-500/20'
                  : 'border-slate-200 bg-white hover:bg-slate-50 text-slate-700'
              }`}
            >
              <div className="flex items-start justify-between">
                <div className="flex items-center gap-3">
                  <div
                    className={`w-8 h-8 rounded-lg flex items-center justify-center font-bold ${
                      mode === 'CASH_REALIZATION' ? 'bg-orange-500 text-white' : 'bg-slate-100 text-slate-600'
                    }`}
                  >
                    <DollarSign className="w-4 h-4" />
                  </div>
                  <div>
                    <h3 className="text-xs font-bold text-slate-900">Net Realized Cash Inflow</h3>
                    <p className="text-[11px] text-slate-500 mt-0.5 leading-snug">
                      Pure cash flow collected: Customer receipts & counter cash minus supplier payments.
                    </p>
                  </div>
                </div>
                {mode === 'CASH_REALIZATION' && (
                  <div className="w-5 h-5 rounded-full bg-orange-500 text-white flex items-center justify-center shrink-0">
                    <Check className="w-3 h-3 stroke-[3]" />
                  </div>
                )}
              </div>
            </button>
          </div>

          {/* Margin Configuration Slider & Presets */}
          <div className="bg-slate-50 p-4 rounded-xl border border-slate-200 space-y-3.5">
            <div className="flex items-center justify-between">
              <div>
                <span className="text-xs font-bold text-slate-800">Target Profit Margin %</span>
                <p className="text-[11px] text-slate-500">Benchmark markup used for calculations</p>
              </div>
              <div className="px-3 py-1 bg-white rounded-lg border border-slate-200 font-extrabold text-sm text-[#EA580C] shadow-2xs">
                {marginPercent}%
              </div>
            </div>

            {/* Slider */}
            <div>
              <input
                type="range"
                min="5"
                max="60"
                step="1"
                value={marginPercent}
                onChange={e => setMarginPercent(Number(e.target.value))}
                className="w-full accent-[#EA580C] cursor-pointer h-2 bg-slate-200 rounded-lg appearance-none"
              />
              <div className="flex justify-between text-[10px] font-bold text-slate-400 mt-1">
                <span>5% (Wholesale)</span>
                <span>20% (Kirana Avg)</span>
                <span>60% (High Retail)</span>
              </div>
            </div>

            {/* Trade Category Quick Presets */}
            <div>
              <span className="text-[10px] font-bold uppercase tracking-wider text-slate-500 mb-1.5 block">
                Trade Presets
              </span>
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                {PRESET_MARGINS.map(preset => (
                  <button
                    key={preset.label}
                    type="button"
                    onClick={() => setMarginPercent(preset.percent)}
                    className={`px-2.5 py-1.5 rounded-lg border text-xs font-semibold transition-all text-left flex items-center justify-between cursor-pointer ${
                      marginPercent === preset.percent
                        ? 'border-[#EA580C] bg-orange-50 text-[#EA580C] font-bold'
                        : 'border-slate-200 bg-white hover:bg-slate-100 text-slate-700'
                    }`}
                  >
                    <span className="truncate">{preset.label}</span>
                    <span className="font-bold shrink-0 ml-1">{preset.percent}%</span>
                  </button>
                ))}
              </div>
            </div>
          </div>
        </div>

        {/* Footer */}
        <div className="p-4 bg-white border-t border-slate-100 grid grid-cols-2 gap-3 shrink-0">
          <button
            type="button"
            onClick={onClose}
            className="py-2.5 px-4 rounded-xl border border-slate-200 hover:bg-slate-50 text-slate-700 font-medium text-xs transition-colors cursor-pointer"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={handleSave}
            className="py-2.5 px-4 rounded-xl bg-orange-600 hover:bg-orange-700 text-white font-medium text-xs shadow-xs transition-all active:scale-95 cursor-pointer"
          >
            Save Changes
          </button>
        </div>
      </div>
    </div>
  );
};
