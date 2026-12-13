import React, { useState, useEffect } from 'react';
import { QrCode, X, Copy, Check, Sparkles } from 'lucide-react';
import { BusinessProfile } from '../types';
import { generateQrCodeDataUrl, generateUpiUri } from '../services/pdfReport';
import { ModalHeader } from './ModalHeader';

interface UpiPaymentQrModalProps {
  profile: BusinessProfile;
  initialAmount?: number;
  customerName?: string;
  onClose: () => void;
}

export const UpiPaymentQrModal: React.FC<UpiPaymentQrModalProps> = ({
  profile,
  initialAmount,
  customerName,
  onClose,
}) => {
  const [amount, setAmount] = useState<string>(initialAmount ? initialAmount.toString() : '');
  const [qrDataUrl, setQrDataUrl] = useState<string>('');
  const [copied, setCopied] = useState(false);

  const numAmount = parseFloat(amount) || undefined;
  const upiId = profile.upiId || 'shop@upi';

  useEffect(() => {
    const uri = generateUpiUri(upiId, profile.businessName, numAmount, 'INR');
    generateQrCodeDataUrl(uri).then(url => setQrDataUrl(url));
  }, [upiId, profile.businessName, amount]);

  const handleCopyUpi = () => {
    navigator.clipboard.writeText(upiId);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/70 backdrop-blur-xs flex flex-col justify-end sm:justify-center items-center sm:p-4 animate-fade-overlay">
      <div className="bg-white w-full sm:max-w-sm sm:rounded-xl rounded-t-xl shadow-2xl overflow-hidden flex flex-col max-h-[92vh] animate-sheet-up border border-slate-200">
        <ModalHeader
          title={profile.businessName || 'UPI Payment QR'}
          subtitle={customerName ? `Customer: ${customerName}` : 'Instant zero-fee store settlement'}
          onBack={onClose}
          onClose={onClose}
          variant="success"
        />

        <div className="p-6 text-slate-900 space-y-4 overflow-y-auto scroll-left text-center">

        {/* Amount Input on QR */}
        <div className="relative max-w-[200px] mx-auto">
          <span className="absolute left-3 top-1/2 -translate-y-1/2 text-sm font-bold text-slate-400">
            {profile.currencySymbol || '₹'}
          </span>
          <input
            type="number"
            step="any"
            value={amount}
            onChange={e => setAmount(e.target.value)}
            placeholder="Enter Amount"
            className="w-full pl-8 pr-3 py-2 text-center text-lg font-black rounded-xl border border-slate-300 focus:outline-none focus:ring-2 focus:ring-emerald-500"
          />
        </div>

        {/* The Dynamic QR Code */}
        <div className="p-3 bg-slate-50 rounded-2xl border-2 border-emerald-500/30 inline-block shadow-inner mx-auto">
          {qrDataUrl ? (
            <img
              src={qrDataUrl}
              alt="Scan to Pay UPI QR"
              className="w-52 h-52 mx-auto rounded-lg"
            />
          ) : (
            <div className="w-52 h-52 flex items-center justify-center text-xs text-slate-400">
              Generating QR...
            </div>
          )}
        </div>

        <div>
          <p className="text-xs font-extrabold text-slate-800 flex items-center justify-center gap-1">
            <Sparkles className="w-3.5 h-3.5 text-amber-500" />
            <span>Scan with any UPI App</span>
          </p>
          <p className="text-[11px] text-slate-400 mt-0.5">Google Pay, PhonePe, Paytm, BHIM</p>
        </div>

        {/* UPI ID Copy Strip */}
        <div className="p-2.5 rounded-xl bg-slate-100 flex items-center justify-between text-xs font-mono">
          <span className="truncate max-w-[200px] text-slate-700">{upiId}</span>
          <button
            onClick={handleCopyUpi}
            className="flex items-center gap-1 text-[11px] font-bold text-blue-600 hover:text-blue-800 px-2 py-0.5 rounded bg-white shadow-xs"
          >
            {copied ? <Check className="w-3 h-3 text-emerald-600" /> : <Copy className="w-3 h-3" />}
            <span>{copied ? 'Copied' : 'Copy'}</span>
          </button>
        </div>
        </div>
      </div>
    </div>
  );
};
