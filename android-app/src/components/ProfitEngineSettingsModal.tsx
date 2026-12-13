import React, { useState } from 'react';
import { Percent, DollarSign, Layers, Check, X, ShieldAlert, Sparkles, TrendingUp, Sliders } from 'lucide-react';
import { LocalKhataStorage } from '../services/storage';
import { ProfitCalculationMode } from '../types';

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
    <div className="fixed inset-0 z-50 bg-black/70 backdrop-blur-xs flex flex-col justify-end sm:justify-center items-center sm:p-4 animate-fade-overlay">
      <div className="bg-white w-full sm:max-w-lg sm:rounded-2xl rounded-t-2xl shadow-2xl overflow-hidden flex flex-col max-h-[92vh] animate-sheet-up border border-slate-200">
        {/* Header */}
        <div className="bg-gradient-to-r from-slate-900 via-slate-800 to-slate-900 text-white p-5 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-orange-500/20 text-orange-400 flex items-center justify-center border border-orange-500/30">
              <Sliders className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-base font-black tracking-tight">Profit Margin Settings</h2>
              <p className="text-xs text-slate-300">Configure your store's estimated profit margin</p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="w-8 h-8 rounded-full bg-slate-700/60 hover:bg-slate-700 text-slate-300 hover:text-white flex items-center justify-center transition-colors"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-5 space-y-5">
          {/* Engine Modes */}
          <div className="space-y-2.5">
            <label className="block text-xs font-black uppercase tracking-wider text-slate-600">
              Select Calculation Mode
            </label>

            {/* Mode A: Custom Margin */}
            <button
              type="button"
              onClick={() => setMode('CUSTOM_MARGIN')}
              className={`w-full p-3.5 rounded-2xl border text-left transition-all ${
                mode === 'CUSTOM_MARGIN'
                  ? 'border-[#EA580C] bg-orange-50/60 text-orange-950 ring-2 ring-orange-400/40'
                  : 'border-slate-200 bg-white hover:bg-slate-50 text-slate-700'
              }`}
            >
              <div className="flex items-start justify-between">
                <div className="flex items-center gap-2.5">
                  <div className={`w-8 h-8 rounded-xl flex items-center justify-center font-black ${
                    mode === 'CUSTOM_MARGIN' ? 'bg-[#EA580C] text-white' : 'bg-slate-100 text-slate-600'
                  }`}>
                    <Percent className="w-4 h-4" />
                  </div>
                  <div>
                    <h3 className="text-sm font-black text-slate-900">Custom Retail Margin (%)</h3>
                    <p className="text-xs text-slate-500 mt-0.5">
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
              className={`w-full p-3.5 rounded-2xl border text-left transition-all ${
                mode === 'ITEMIZED_COGS'
                  ? 'border-emerald-600 bg-emerald-50/60 text-emerald-950 ring-2 ring-emerald-400/40'
                  : 'border-slate-200 bg-white hover:bg-slate-50 text-slate-700'
              }`}
            >
              <div className="flex items-start justify-between">
                <div className="flex items-center gap-2.5">
                  <div className={`w-8 h-8 rounded-xl flex items-center justify-center font-black ${
                    mode === 'ITEMIZED_COGS' ? 'bg-emerald-600 text-white' : 'bg-slate-100 text-slate-600'
                  }`}>
                    <Layers className="w-4 h-4" />
                  </div>
                  <div>
                    <h3 className="text-sm font-black text-slate-900">True Itemized COGS Margin</h3>
                    <p className="text-xs text-slate-500 mt-0.5">
                      Actual Selling Price minus Purchase Cost from stock items sold. Most accurate for barcode/POS.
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
              className={`w-full p-3.5 rounded-2xl border text-left transition-all ${
                mode === 'CASH_REALIZATION'
                  ? 'border-blue-600 bg-blue-50/60 text-blue-950 ring-2 ring-blue-400/40'
                  : 'border-slate-200 bg-white hover:bg-slate-50 text-slate-700'
              }`}
            >
              <div className="flex items-start justify-between">
                <div className="flex items-center gap-2.5">
                  <div className={`w-8 h-8 rounded-xl flex items-center justify-center font-black ${
                    mode === 'CASH_REALIZATION' ? 'bg-blue-600 text-white' : 'bg-slate-100 text-slate-600'
                  }`}>
                    <DollarSign className="w-4 h-4" />
                  </div>
                  <div>
                    <h3 className="text-sm font-black text-slate-900">Net Realized Cash Inflow</h3>
                    <p className="text-xs text-slate-500 mt-0.5">
                      Pure cash flow collected: Customer receipts & counter cash minus supplier payments.
                    </p>
                  </div>
                </div>
                {mode === 'CASH_REALIZATION' && (
                  <div className="w-5 h-5 rounded-full bg-blue-600 text-white flex items-center justify-center shrink-0">
                    <Check className="w-3 h-3 stroke-[3]" />
                  </div>
                )}
              </div>
            </button>
          </div>

          {/* Margin Configuration Slider & Presets */}
          <div className="bg-slate-50 p-4 rounded-2xl border border-slate-200 space-y-4">
            <div className="flex items-center justify-between">
              <div>
                <span className="text-xs font-black uppercase tracking-wider text-slate-700">
                  Target Profit Margin %
                </span>
                <p className="text-[11px] text-slate-500">Benchmark markup used for formula & fallback estimations</p>
              </div>
              <div className="px-3 py-1 bg-white rounded-xl border border-slate-300 font-black text-base text-[#EA580C] shadow-2xs">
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
                <span>5% (Thin Margin / Wholesale)</span>
                <span>20% (Kirana Avg)</span>
                <span>60% (High Retail)</span>
              </div>
            </div>

            {/* Trade Category Quick Presets */}
            <div>
              <span className="text-[10px] font-black uppercase tracking-wider text-slate-500 mb-2 block">
                Trade Category Presets
              </span>
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                {PRESET_MARGINS.map(preset => (
                  <button
                    key={preset.label}
                    type="button"
                    onClick={() => setMarginPercent(preset.percent)}
                    className={`px-2.5 py-1.5 rounded-xl border text-xs font-bold transition-all text-left flex items-center justify-between ${
                      marginPercent === preset.percent
                        ? 'border-[#EA580C] bg-orange-50 text-[#EA580C]'
                        : 'border-slate-200 bg-white hover:bg-slate-100 text-slate-700'
                    }`}
                  >
                    <span className="truncate">{preset.label}</span>
                    <span className="font-black shrink-0 ml-1">{preset.percent}%</span>
                  </button>
                ))}
              </div>
            </div>
          </div>
        </div>

        {/* Footer */}
        <div className="p-4 bg-slate-50 border-t border-slate-200 grid grid-cols-2 gap-3">
          <button
            type="button"
            onClick={onClose}
            className="py-3 rounded-xl border border-slate-300 hover:bg-slate-100 text-slate-700 font-bold text-xs active:scale-95 transition-all"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={handleSave}
            className="py-3 rounded-xl bg-[#EA580C] hover:bg-[#F97316] text-white font-black text-xs shadow-md shadow-orange-500/20 active:scale-95 transition-all"
          >
            Save & Apply
          </button>
        </div>
      </div>
    </div>
  );
};

