import React, { useState } from 'react';
import {
  KeyRound,
  UserCheck,
  X,
  Copy,
  Check,
  MessageCircle,
  AlertCircle,
  CheckCircle2,
  Lock,
  ArrowRight,
  FileQuestion,
} from 'lucide-react';
import { AuthService } from '../services/authService';
import { LocalKhataStorage } from '../services/storage';

interface PinRecoveryModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSuccess: () => void;
}

export const PinRecoveryModal: React.FC<PinRecoveryModalProps> = ({
  isOpen,
  onClose,
  onSuccess,
}) => {
  const [activeTab, setActiveTab] = useState<'RECOVERY_KEY' | 'STORE_DETAILS'>('RECOVERY_KEY');

  // Option A: Recovery Key Form
  const [recoveryKeyInput, setRecoveryKeyInput] = useState('');
  const [keyVerified, setKeyVerified] = useState(false);

  // Option B: Store Owner Details Form
  const [ownerNameInput, setOwnerNameInput] = useState('');
  const [storePhoneInput, setStorePhoneInput] = useState('');
  const [detailsVerified, setDetailsVerified] = useState(false);

  // Step 2: Set New PIN
  const [newPin, setNewPin] = useState('');
  const [confirmPin, setConfirmPin] = useState('');
  const [formError, setFormError] = useState<string | null>(null);

  // Step 3: Success with New Key
  const [freshRecoveryKey, setFreshRecoveryKey] = useState<string | null>(null);
  const [copiedKey, setCopiedKey] = useState(false);

  if (!isOpen) return null;

  const profile = LocalKhataStorage.getBusinessProfile();
  const hasProfileDetails = Boolean(profile.ownerName?.trim() || profile.phone?.trim());

  // Handle Option A: Verify Recovery Key
  const handleVerifyKey = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);

    const formattedKey = recoveryKeyInput.trim().toUpperCase();
    if (!formattedKey) {
      setFormError('Please enter your 8-character Recovery Key.');
      return;
    }

    const isValid = await AuthService.verifyRecoveryKey(formattedKey);
    if (isValid) {
      setKeyVerified(true);
      setFormError(null);
    } else {
      setFormError('Invalid Recovery Key. Please double check the characters.');
    }
  };

  // Handle Option B: Verify Store Owner Details
  const handleVerifyOwnerDetails = (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);

    if (!hasProfileDetails) {
      setFormError('No owner details found in store profile to verify against.');
      return;
    }

    const cleanInputName = ownerNameInput.trim().toLowerCase();
    const cleanProfileName = (profile.ownerName || '').trim().toLowerCase();

    const cleanInputPhone = storePhoneInput.replace(/\D/g, '');
    const cleanProfilePhone = (profile.phone || '').replace(/\D/g, '');

    const nameMatches = cleanInputName && cleanProfileName && cleanInputName === cleanProfileName;
    const phoneMatches =
      cleanInputPhone &&
      cleanProfilePhone &&
      (cleanInputPhone === cleanProfilePhone ||
        cleanInputPhone.endsWith(cleanProfilePhone) ||
        cleanProfilePhone.endsWith(cleanInputPhone));

    if (nameMatches && phoneMatches) {
      setDetailsVerified(true);
      setFormError(null);
    } else {
      setFormError('Proprietor Name or Mobile Number does not match the store profile.');
    }
  };

  // Save New PIN and Generate Fresh Key
  const handleSaveNewPin = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);

    if (!/^\d{4}$/.test(newPin)) {
      setFormError('PIN must be exactly 4 digits (0-9).');
      return;
    }
    if (newPin !== confirmPin) {
      setFormError('PIN confirmation does not match.');
      return;
    }

    const newKey = await AuthService.setStorePin(newPin);
    setFreshRecoveryKey(newKey || 'AK-RESET-OK');
  };

  const handleCopyKey = () => {
    if (!freshRecoveryKey) return;
    navigator.clipboard.writeText(freshRecoveryKey);
    setCopiedKey(true);
    setTimeout(() => setCopiedKey(false), 2500);
  };

  const handleShareKeyWhatsApp = () => {
    if (!freshRecoveryKey) return;
    const message = encodeURIComponent(
      `🔐 *Apna Khata Store PIN Recovery Key*\n\n` +
        `Store: *${profile.businessName || 'My Kirana Store'}*\n` +
        `Master Recovery Key: *${freshRecoveryKey}*\n\n` +
        `Keep this key private and secure. It can be used to reset your 4-digit App Lock PIN if forgotten.`
    );
    window.open(`https://wa.me/?text=${message}`, '_blank');
  };

  const isVerified = keyVerified || detailsVerified;

  return (
    <div className="fixed inset-0 z-50 bg-black/70 backdrop-blur-xs flex items-center justify-center p-4 select-none font-['Inter',sans-serif]">
      <div className="bg-white rounded-2xl max-w-md w-full p-6 text-slate-900 shadow-2xl border border-slate-200 animate-slide-fade-up space-y-4">
        {/* Header */}
        <div className="flex items-center justify-between pb-3 border-b border-slate-100">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-xl bg-orange-100 text-[#EA580C] flex items-center justify-center">
              <KeyRound className="w-4 h-4" />
            </div>
            <div>
              <h3 className="font-extrabold text-base text-slate-900">Forgot Store PIN?</h3>
              <p className="text-[11px] text-slate-500">Offline Owner Verification & PIN Reset</p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="w-8 h-8 rounded-full bg-slate-100 hover:bg-slate-200 text-slate-600 flex items-center justify-center text-xs font-bold cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Error Banner */}
        {formError && (
          <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-xs font-semibold flex items-center gap-2">
            <AlertCircle className="w-4 h-4 shrink-0 text-rose-500" />
            <span>{formError}</span>
          </div>
        )}

        {/* STEP 3: SUCCESS CONFIRMATION WITH NEW RECOVERY KEY */}
        {freshRecoveryKey ? (
          <div className="space-y-4 py-2">
            <div className="p-4 rounded-2xl bg-emerald-50 border border-emerald-200 text-center space-y-2">
              <CheckCircle2 className="w-10 h-10 text-emerald-600 mx-auto" />
              <h4 className="font-black text-sm text-emerald-950">PIN Reset Successfully!</h4>
              <p className="text-xs text-emerald-800">
                Your new 4-digit Store PIN is active. We have issued a fresh Master Recovery Key:
              </p>

              {/* Master Recovery Key Box */}
              <div className="py-2.5 px-4 bg-white rounded-xl border border-emerald-300 font-mono font-black text-lg tracking-wider text-slate-900 inline-block shadow-2xs">
                {freshRecoveryKey}
              </div>
            </div>

            <div className="grid grid-cols-2 gap-2.5">
              <button
                type="button"
                onClick={handleCopyKey}
                className="py-2.5 px-3 rounded-xl border border-slate-200 hover:bg-slate-50 text-slate-700 text-xs font-bold flex items-center justify-center gap-1.5 transition-all cursor-pointer"
              >
                {copiedKey ? (
                  <>
                    <Check className="w-3.5 h-3.5 text-emerald-600" />
                    <span>Copied!</span>
                  </>
                ) : (
                  <>
                    <Copy className="w-3.5 h-3.5" />
                    <span>Copy Key</span>
                  </>
                )}
              </button>

              <button
                type="button"
                onClick={handleShareKeyWhatsApp}
                className="py-2.5 px-3 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold flex items-center justify-center gap-1.5 transition-all cursor-pointer shadow-xs"
              >
                <MessageCircle className="w-3.5 h-3.5" />
                <span>Save to WhatsApp</span>
              </button>
            </div>

            <button
              type="button"
              onClick={onSuccess}
              className="w-full py-3 bg-[#EA580C] hover:bg-[#C2410C] text-white text-xs font-black rounded-xl shadow-md shadow-orange-500/20 active:scale-95 transition-all flex items-center justify-center gap-2 cursor-pointer"
            >
              <span>Unlock Store Now</span>
              <ArrowRight className="w-4 h-4" />
            </button>
          </div>
        ) : isVerified ? (
          /* STEP 2: ENTER NEW 4-DIGIT PIN */
          <form onSubmit={handleSaveNewPin} className="space-y-4 py-1">
            <div className="p-3 rounded-xl bg-orange-50 border border-orange-200 text-xs text-orange-950 font-medium">
              Identity verified. Please set your new 4-digit Owner PIN.
            </div>

            <div>
              <label className="text-xs font-bold text-slate-700 block mb-1">
                Enter New 4-Digit PIN *
              </label>
              <input
                type="password"
                maxLength={4}
                required
                autoFocus
                value={newPin}
                onChange={e => setNewPin(e.target.value.replace(/\D/g, ''))}
                placeholder="••••"
                className="w-full h-11 px-3 bg-slate-50 border border-slate-200 rounded-xl text-center font-mono font-bold text-lg tracking-widest focus:bg-white focus:border-[#EA580C] outline-hidden"
              />
            </div>

            <div>
              <label className="text-xs font-bold text-slate-700 block mb-1">
                Confirm New PIN *
              </label>
              <input
                type="password"
                maxLength={4}
                required
                value={confirmPin}
                onChange={e => setConfirmPin(e.target.value.replace(/\D/g, ''))}
                placeholder="••••"
                className="w-full h-11 px-3 bg-slate-50 border border-slate-200 rounded-xl text-center font-mono font-bold text-lg tracking-widest focus:bg-white focus:border-[#EA580C] outline-hidden"
              />
            </div>

            <button
              type="submit"
              className="w-full py-3 bg-[#EA580C] hover:bg-[#C2410C] text-white text-xs font-black rounded-xl shadow-md shadow-orange-500/20 active:scale-95 transition-all cursor-pointer"
            >
              Save New PIN & Continue
            </button>
          </form>
        ) : (
          /* STEP 1: VERIFICATION TABS */
          <div className="space-y-4">
            {/* Tabs Selector */}
            <div className="grid grid-cols-2 gap-2 bg-slate-100 p-1 rounded-xl">
              <button
                type="button"
                onClick={() => {
                  setActiveTab('RECOVERY_KEY');
                  setFormError(null);
                }}
                className={`py-2 px-2.5 rounded-lg text-xs font-bold transition-all flex items-center justify-center gap-1.5 cursor-pointer ${
                  activeTab === 'RECOVERY_KEY'
                    ? 'bg-white text-slate-900 shadow-2xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                <KeyRound className="w-3.5 h-3.5 text-[#EA580C]" />
                <span>Recovery Key</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  setActiveTab('STORE_DETAILS');
                  setFormError(null);
                }}
                className={`py-2 px-2.5 rounded-lg text-xs font-bold transition-all flex items-center justify-center gap-1.5 cursor-pointer ${
                  activeTab === 'STORE_DETAILS'
                    ? 'bg-white text-slate-900 shadow-2xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                <UserCheck className="w-3.5 h-3.5 text-[#EA580C]" />
                <span>Owner Details</span>
              </button>
            </div>

            {/* TAB A: RECOVERY KEY */}
            {activeTab === 'RECOVERY_KEY' && (
              <form onSubmit={handleVerifyKey} className="space-y-3.5">
                <div>
                  <label className="text-xs font-bold text-slate-700 block mb-1">
                    Master Recovery Key (Format: AK-XXXX-XX)
                  </label>
                  <input
                    type="text"
                    required
                    autoFocus
                    value={recoveryKeyInput}
                    onChange={e => setRecoveryKeyInput(e.target.value.toUpperCase())}
                    placeholder="AK-XXXX-XX"
                    className="w-full h-11 px-3.5 bg-slate-50 border border-slate-200 rounded-xl font-mono font-bold text-sm tracking-wider uppercase focus:bg-white focus:border-[#EA580C] outline-hidden"
                  />
                  <p className="text-[11px] text-slate-400 mt-1">
                    Enter the 8-character recovery key given when you created your PIN.
                  </p>
                </div>

                <button
                  type="submit"
                  className="w-full py-3 bg-[#EA580C] hover:bg-[#C2410C] text-white text-xs font-black rounded-xl shadow-md shadow-orange-500/20 active:scale-95 transition-all cursor-pointer"
                >
                  Verify Key & Reset PIN
                </button>
              </form>
            )}

            {/* TAB B: STORE OWNER DETAILS */}
            {activeTab === 'STORE_DETAILS' && (
              hasProfileDetails ? (
                <form onSubmit={handleVerifyOwnerDetails} className="space-y-3.5">
                  <div>
                    <label className="text-xs font-bold text-slate-700 block mb-1">
                      Proprietor / Owner Name *
                    </label>
                    <input
                      type="text"
                      required
                      autoFocus
                      value={ownerNameInput}
                      onChange={e => setOwnerNameInput(e.target.value)}
                      placeholder="e.g. Rajesh Sahoo"
                      className="w-full h-10 px-3.5 bg-slate-50 border border-slate-200 rounded-xl text-xs font-semibold text-slate-800 focus:bg-white focus:border-[#EA580C] outline-hidden"
                    />
                  </div>

                  <div>
                    <label className="text-xs font-bold text-slate-700 block mb-1">
                      Store Mobile Number *
                    </label>
                    <input
                      type="tel"
                      required
                      value={storePhoneInput}
                      onChange={e => setStorePhoneInput(e.target.value)}
                      placeholder="e.g. 9861012345"
                      className="w-full h-10 px-3.5 bg-slate-50 border border-slate-200 rounded-xl text-xs font-semibold text-slate-800 focus:bg-white focus:border-[#EA580C] outline-hidden"
                    />
                  </div>

                  <p className="text-[11px] text-slate-400">
                    Details must match the owner name and phone number saved in Store Profile.
                  </p>

                  <button
                    type="submit"
                    className="w-full py-3 bg-[#EA580C] hover:bg-[#C2410C] text-white text-xs font-black rounded-xl shadow-md shadow-orange-500/20 active:scale-95 transition-all cursor-pointer"
                  >
                    Verify Store Identity & Reset PIN
                  </button>
                </form>
              ) : (
                <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 text-center space-y-2">
                  <FileQuestion className="w-8 h-8 text-slate-400 mx-auto" />
                  <p className="text-xs font-bold text-slate-800">No Store Profile Configured</p>
                  <p className="text-[11px] text-slate-500 leading-relaxed">
                    No owner name or phone was saved in your business profile. If you have forgotten both your PIN and your Recovery Key, you can restore your data using an exported <code>.json</code> or <code>.akbackup</code> backup file.
                  </p>
                </div>
              )
            )}
          </div>
        )}
      </div>
    </div>
  );
};
