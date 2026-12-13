import React, { useState, useRef } from 'react';
import {
  Camera,
  Image as ImageIcon,
  Plus,
  Trash2,
  X,
  ZoomIn,
  ZoomOut,
  RotateCcw,
  Calendar,
  AlertCircle,
  FileText,
  ChevronLeft,
  ChevronRight,
  Maximize2,
  CheckCircle2,
} from 'lucide-react';
import { TransactionProofImage } from '../types';
import { LocalKhataStorage } from '../services/storage';
import { ConfirmActionModal } from './ConfirmActionModal';

interface CustomerProofGalleryProps {
  customerId: string;
  customerName: string;
  currencySymbol?: string;
  onProofCountChange?: (count: number) => void;
}

export const CustomerProofGallery: React.FC<CustomerProofGalleryProps> = ({
  customerId,
  customerName,
  currencySymbol = '₹',
  onProofCountChange,
}) => {
  const [images, setImages] = useState<TransactionProofImage[]>(() =>
    LocalKhataStorage.getTransactionImages(customerId)
  );
  const [selectedImageIndex, setSelectedImageIndex] = useState<number | null>(null);
  const [isLightboxOpen, setIsLightboxOpen] = useState(false);
  const [zoomLevel, setZoomLevel] = useState(1);
  const [panOffset, setPanOffset] = useState({ x: 0, y: 0 });
  const [isDragging, setIsDragging] = useState(false);
  const [dragStart, setDragStart] = useState({ x: 0, y: 0 });

  // Add Proof Modal State
  const [showAddModal, setShowAddModal] = useState(false);
  const [pendingImageDataUrl, setPendingImageDataUrl] = useState<string | null>(null);
  const [proofType, setProofType] = useState<'GAVE' | 'GOT'>('GAVE');
  const [proofAmount, setProofAmount] = useState('');
  const [proofNotes, setProofNotes] = useState('');
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [isCompressing, setIsCompressing] = useState(false);
  const [confirmConfig, setConfirmConfig] = useState<{
    isOpen: boolean;
    title: string;
    description: string;
    confirmLabel?: string;
    isDestructive?: boolean;
    onConfirm: () => void;
  }>({
    isOpen: false,
    title: '',
    description: '',
    onConfirm: () => {},
  });

  const fileInputRef = useRef<HTMLInputElement>(null);
  const cameraInputRef = useRef<HTMLInputElement>(null);

  const refreshList = () => {
    const list = LocalKhataStorage.getTransactionImages(customerId);
    setImages(list);
    onProofCountChange?.(list.length);
  };

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    if (images.length >= 30) {
      setErrorMessage('Maximum limit of 30 proof photos per customer reached.');
      return;
    }

    try {
      setIsCompressing(true);
      const res = await LocalKhataStorage.compressAndWatermarkImage(
        file,
        {
          customerId,
          customerName,
          type: proofType,
          amount: parseFloat(proofAmount) || undefined,
        },
        1080,
        0.8
      );
      setPendingImageDataUrl(res.dataUrl);
      setShowAddModal(true);
      setErrorMessage(null);
    } catch (err) {
      console.error('Image compression failed', err);
      // Fallback
      const compressed = await LocalKhataStorage.compressImage(file, 1080, 0.8);
      setPendingImageDataUrl(compressed);
      setShowAddModal(true);
    } finally {
      setIsCompressing(false);
      if (e.target) e.target.value = '';
    }
  };

  const handleSaveProof = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!pendingImageDataUrl) return;

    const amt = parseFloat(proofAmount) || undefined;
    const sha256Hash = await LocalKhataStorage.calculateSha256(pendingImageDataUrl);

    const res = LocalKhataStorage.addTransactionImage({
      customerId,
      imagePath: pendingImageDataUrl,
      type: proofType,
      amount: amt,
      notes: proofNotes.trim() || undefined,
      sha256Hash,
      watermarked: true,
    });

    if (res.success) {
      refreshList();
      setShowAddModal(false);
      setPendingImageDataUrl(null);
      setProofAmount('');
      setProofNotes('');
      setErrorMessage(null);
    } else {
      setErrorMessage(res.error || 'Failed to save proof photo.');
    }
  };

  const handleDeletePhoto = (id: string, e?: React.MouseEvent) => {
    e?.stopPropagation();
    setConfirmConfig({
      isOpen: true,
      title: 'Delete Proof Photo?',
      description: 'Are you sure you want to delete this payment proof voucher permanently?',
      confirmLabel: 'Delete',
      isDestructive: true,
      onConfirm: () => {
        LocalKhataStorage.deleteTransactionImage(id);
        refreshList();
        if (selectedImageIndex !== null) {
          setIsLightboxOpen(false);
          setSelectedImageIndex(null);
        }
      },
    });
  };

  const openLightbox = (index: number) => {
    setSelectedImageIndex(index);
    setZoomLevel(1);
    setPanOffset({ x: 0, y: 0 });
    setIsLightboxOpen(true);
  };

  const handlePrevImage = (e: React.MouseEvent) => {
    e.stopPropagation();
    if (selectedImageIndex === null || images.length === 0) return;
    const nextIdx = (selectedImageIndex - 1 + images.length) % images.length;
    setSelectedImageIndex(nextIdx);
    setZoomLevel(1);
    setPanOffset({ x: 0, y: 0 });
  };

  const handleNextImage = (e: React.MouseEvent) => {
    e.stopPropagation();
    if (selectedImageIndex === null || images.length === 0) return;
    const nextIdx = (selectedImageIndex + 1) % images.length;
    setSelectedImageIndex(nextIdx);
    setZoomLevel(1);
    setPanOffset({ x: 0, y: 0 });
  };

  const handleMouseDown = (e: React.MouseEvent) => {
    if (zoomLevel <= 1) return;
    setIsDragging(true);
    setDragStart({ x: e.clientX - panOffset.x, y: e.clientY - panOffset.y });
  };

  const handleMouseMove = (e: React.MouseEvent) => {
    if (!isDragging || zoomLevel <= 1) return;
    setPanOffset({
      x: e.clientX - dragStart.x,
      y: e.clientY - dragStart.y,
    });
  };

  const handleMouseUp = () => {
    setIsDragging(false);
  };

  const activeImage = selectedImageIndex !== null ? images[selectedImageIndex] : null;

  return (
    <div className="bg-white rounded-xl p-4 sm:p-5 border border-[#E2E8F0] shadow-xs space-y-3.5">
      {/* Hidden File and Camera Inputs */}
      <input
        type="file"
        ref={fileInputRef}
        accept="image/*"
        onChange={handleFileChange}
        className="hidden"
      />
      <input
        type="file"
        ref={cameraInputRef}
        accept="image/*"
        capture="environment"
        onChange={handleFileChange}
        className="hidden"
      />

      {/* Header Row */}
      <div className="flex flex-wrap items-center justify-between gap-2.5 border-b border-slate-100 pb-3">
        <div className="flex items-center gap-2.5">
          <div className="p-2 rounded-xl bg-orange-50 text-[#EA580C]">
            <ImageIcon className="w-5 h-5" />
          </div>
          <div>
            <h3 className="font-extrabold text-sm sm:text-base text-[#0F172A] leading-tight">
              Proof of Bills &amp; Receipts
            </h3>
            <p className="text-xs text-[#64748B]">
              Offline multi-photo audit gallery for {customerName}
            </p>
          </div>
        </div>

        {/* Counter Badge & Upload Actions */}
        <div className="flex items-center gap-2">
          {/* Limit Badge: e.g. 14 / 30 Proof Photos */}
          <div
            className={`px-3 py-1 rounded-full text-xs font-bold border transition-colors ${
              images.length >= 30
                ? 'bg-rose-50 text-rose-700 border-rose-300'
                : images.length >= 25
                ? 'bg-amber-50 text-amber-700 border-amber-300'
                : 'bg-slate-100 text-[#0F172A] border-slate-200'
            }`}
          >
            <span className="font-mono font-black">{images.length}</span> / 30 Proof Photos
          </div>

          {/* Add Proof Action Buttons */}
          <button
            type="button"
            disabled={images.length >= 30 || isCompressing}
            onClick={() => fileInputRef.current?.click()}
            className="p-2 sm:px-3 sm:py-1.5 rounded-xl bg-[#EA580C] hover:bg-[#C2410C] text-white text-xs font-bold shadow-xs active:scale-95 disabled:opacity-50 disabled:pointer-events-none transition-all flex items-center gap-1.5"
            title="Upload bill photo from device"
          >
            <Plus className="w-4 h-4" />
            <span className="hidden sm:inline">Add Proof</span>
          </button>

          <button
            type="button"
            disabled={images.length >= 30 || isCompressing}
            onClick={() => cameraInputRef.current?.click()}
            className="p-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-[#0F172A] text-xs font-bold active:scale-95 disabled:opacity-50 disabled:pointer-events-none transition-all"
            title="Capture via Camera"
          >
            <Camera className="w-4 h-4 text-[#EA580C]" />
          </button>
        </div>
      </div>

      {/* Error or Limit Banner */}
      {errorMessage && (
        <div className="p-3 rounded-2xl bg-rose-50 border border-rose-200 text-rose-800 text-xs font-semibold flex items-center gap-2">
          <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" />
          <span>{errorMessage}</span>
        </div>
      )}

      {/* Loading Compression Indicator */}
      {isCompressing && (
        <div className="p-3 rounded-2xl bg-orange-50 border border-orange-200 text-[#EA580C] text-xs font-bold flex items-center gap-2 animate-pulse">
          <div className="w-3.5 h-3.5 border-2 border-[#EA580C] border-t-transparent rounded-full animate-spin" />
          <span>Optimizing &amp; compressing image locally (80% JPEG)...</span>
        </div>
      )}

      {/* Photo Grid or Empty State */}
      {images.length === 0 ? (
        <div className="py-8 px-4 rounded-2xl border border-dashed border-[#CBD5E1] bg-slate-50/50 flex flex-col items-center justify-center text-center">
          <div className="w-12 h-12 rounded-2xl bg-white border border-slate-200 flex items-center justify-center text-[#94A3B8] shadow-2xs mb-2">
            <ImageIcon className="w-6 h-6" />
          </div>
          <p className="font-bold text-sm text-[#0F172A]">No proof photos attached</p>
          <p className="text-xs text-[#64748B] mt-0.5 max-w-xs">
            Capture camera photos or attach bill receipts to maintain verifiable audit proof (up to 30 images).
          </p>
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            className="mt-3.5 px-4 py-2 rounded-xl bg-[#EA580C] hover:bg-[#C2410C] text-white text-xs font-bold shadow-xs active:scale-95 transition-all flex items-center gap-1.5"
          >
            <Camera className="w-4 h-4" />
            <span>Capture or Upload Bill</span>
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-3">
          {images.map((img, idx) => {
            const isGave = img.type === 'GAVE';
            const formattedDate = new Date(img.timestamp).toLocaleDateString('en-IN', {
              day: 'numeric',
              month: 'short',
            });
            const formattedTime = new Date(img.timestamp).toLocaleTimeString('en-IN', {
              hour: '2-digit',
              minute: '2-digit',
            });

            return (
              <div
                key={img.id}
                onClick={() => openLightbox(idx)}
                className="group relative rounded-2xl border border-[#E2E8F0] overflow-hidden bg-white shadow-2xs hover:shadow-md hover:border-[#EA580C]/50 transition-all cursor-pointer flex flex-col"
              >
                {/* Image Thumbnail Container */}
                <div className="aspect-[4/3] bg-slate-100 relative overflow-hidden flex items-center justify-center">
                  <img
                    src={img.imagePath}
                    alt="Transaction Proof"
                    className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-200"
                    loading="lazy"
                  />

                  {/* Type Badge Pill: "Gave / Due" (Red) vs "Got / Paid" (Green) */}
                  <div className="absolute top-2 left-2 z-10">
                    <span
                      className={`px-2 py-0.5 rounded-full text-[10px] font-black uppercase tracking-wider shadow-xs ${
                        isGave
                          ? 'bg-rose-600 text-white'
                          : 'bg-emerald-600 text-white'
                      }`}
                    >
                      {isGave ? 'Gave / Due' : 'Got / Paid'}
                    </span>
                  </div>

                  {/* Quick Delete on hover */}
                  <button
                    type="button"
                    onClick={e => handleDeletePhoto(img.id, e)}
                    className="absolute top-2 right-2 p-1.5 rounded-xl bg-black/60 hover:bg-rose-600 text-white opacity-0 group-hover:opacity-100 transition-opacity z-10 shadow-xs"
                    title="Delete photo"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>

                {/* Thumbnail Meta Info */}
                <div className="p-2.5 flex flex-col justify-between flex-1 bg-white">
                  <div className="flex items-center justify-between gap-1">
                    <span className="text-[11px] font-bold text-[#0F172A] truncate">
                      {img.amount !== undefined ? `${currencySymbol}${img.amount.toLocaleString('en-IN')}` : 'Proof Slip'}
                    </span>
                    <span className="text-[10px] text-[#64748B] shrink-0 font-medium">
                      {formattedDate}
                    </span>
                  </div>

                  {img.notes && (
                    <p className="text-[10px] text-[#64748B] truncate mt-0.5">
                      {img.notes}
                    </p>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* ======================================================== */}
      {/* ADD PROOF METADATA MODAL                                 */}
      {/* ======================================================== */}
      {showAddModal && pendingImageDataUrl && (
        <div className="fixed inset-0 z-50 bg-black/75 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-xl max-w-md w-full p-5 shadow-2xl space-y-4 animate-in fade-in zoom-in-95 duration-150">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <div className="flex items-center gap-2">
                <Camera className="w-5 h-5 text-[#EA580C]" />
                <h3 className="font-extrabold text-base text-[#0F172A]">Attach Proof Photo</h3>
              </div>
              <button
                type="button"
                onClick={() => {
                  setShowAddModal(false);
                  setPendingImageDataUrl(null);
                }}
                className="w-8 h-8 rounded-full bg-slate-100 hover:bg-slate-200 flex items-center justify-center text-[#64748B]"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Compressed Image Preview */}
            <div className="h-44 w-full rounded-2xl overflow-hidden bg-slate-100 border border-slate-200 relative flex items-center justify-center">
              <img
                src={pendingImageDataUrl}
                alt="Preview"
                className="w-full h-full object-contain"
              />
              <span className="absolute bottom-2 right-2 px-2 py-0.5 rounded-lg bg-black/60 text-white text-[10px] font-mono">
                Compressed 80% JPEG
              </span>
            </div>

            <form onSubmit={handleSaveProof} className="space-y-3.5">
              {/* Type Toggle: Gave (Debit) vs Got (Credit) */}
              <div>
                <label className="block text-xs font-bold text-[#334155] mb-1.5">
                  Proof Type *
                </label>
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => setProofType('GAVE')}
                    className={`py-2 px-3 rounded-xl text-xs font-extrabold transition-all border ${
                      proofType === 'GAVE'
                        ? 'bg-rose-50 border-rose-500 text-rose-700 shadow-xs'
                        : 'bg-white border-slate-200 text-slate-600 hover:bg-slate-50'
                    }`}
                  >
                    You Gave / Due Bill (Red)
                  </button>
                  <button
                    type="button"
                    onClick={() => setProofType('GOT')}
                    className={`py-2 px-3 rounded-xl text-xs font-extrabold transition-all border ${
                      proofType === 'GOT'
                        ? 'bg-emerald-50 border-emerald-500 text-emerald-700 shadow-xs'
                        : 'bg-white border-slate-200 text-slate-600 hover:bg-slate-50'
                    }`}
                  >
                    You Got / Paid Receipt (Green)
                  </button>
                </div>
              </div>

              {/* Linked Transaction Amount */}
              <div>
                <label className="block text-xs font-bold text-[#334155] mb-1">
                  Linked Amount ({currencySymbol})
                </label>
                <input
                  type="number"
                  step="any"
                  value={proofAmount}
                  onChange={e => setProofAmount(e.target.value)}
                  placeholder="e.g. 1200"
                  className="w-full px-3.5 py-2.5 rounded-xl border border-[#CBD5E1] text-[#0F172A] placeholder-[#64748B] text-sm font-semibold focus:outline-none focus:ring-2 focus:ring-[#EA580C]"
                />
              </div>

              {/* Notes / Invoice Number */}
              <div>
                <label className="block text-xs font-bold text-[#334155] mb-1">
                  Bill / Voucher Notes
                </label>
                <input
                  type="text"
                  value={proofNotes}
                  onChange={e => setProofNotes(e.target.value)}
                  placeholder="e.g. INV-101 Delivery slip signed by customer"
                  className="w-full px-3.5 py-2.5 rounded-xl border border-[#CBD5E1] text-[#0F172A] placeholder-[#64748B] text-sm focus:outline-none focus:ring-2 focus:ring-[#EA580C]"
                />
              </div>

              <div className="flex items-center gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => {
                    setShowAddModal(false);
                    setPendingImageDataUrl(null);
                  }}
                  className="flex-1 py-2.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-[#0F172A] text-xs font-bold transition-colors"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="flex-1 py-2.5 rounded-xl bg-[#EA580C] hover:bg-[#C2410C] text-white text-xs font-bold shadow-md shadow-orange-500/20 active:scale-95 transition-all flex items-center justify-center gap-1.5"
                >
                  <CheckCircle2 className="w-4 h-4" />
                  <span>Save to Gallery</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ======================================================== */}
      {/* FULL-SCREEN INTERACTIVE LIGHTBOX (PAN / ZOOM / DELETE)   */}
      {/* ======================================================== */}
      {isLightboxOpen && activeImage && (
        <div
          className="fixed inset-0 z-50 bg-black/95 backdrop-blur-md flex flex-col justify-between select-none animate-in fade-in duration-200"
          onMouseUp={handleMouseUp}
          onMouseLeave={handleMouseUp}
        >
          {/* Top Bar with Info & Controls */}
          <div className="px-4 py-3 bg-black/40 border-b border-white/10 flex items-center justify-between text-white z-20">
            <div className="flex items-center gap-3">
              <span
                className={`px-2.5 py-0.5 rounded-full text-xs font-black uppercase ${
                  activeImage.type === 'GAVE' ? 'bg-rose-600' : 'bg-emerald-600'
                }`}
              >
                {activeImage.type === 'GAVE' ? 'Gave / Due Bill' : 'Got / Paid Receipt'}
              </span>

              {activeImage.amount !== undefined && (
                <span className="font-extrabold text-sm sm:text-base">
                  {currencySymbol}{activeImage.amount.toLocaleString('en-IN')}
                </span>
              )}

              <span className="text-xs text-slate-400 hidden sm:inline">
                {new Date(activeImage.timestamp).toLocaleString('en-IN', {
                  dateStyle: 'medium',
                  timeStyle: 'short',
                })}
              </span>
            </div>

            {/* Action Buttons: Zoom, Delete, Close */}
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setZoomLevel(prev => Math.min(prev + 0.3, 3))}
                className="p-2 rounded-xl bg-white/10 hover:bg-white/20 text-white transition-colors"
                title="Zoom In"
              >
                <ZoomIn className="w-4 h-4" />
              </button>

              <button
                type="button"
                onClick={() => setZoomLevel(prev => Math.max(prev - 0.3, 0.7))}
                className="p-2 rounded-xl bg-white/10 hover:bg-white/20 text-white transition-colors"
                title="Zoom Out"
              >
                <ZoomOut className="w-4 h-4" />
              </button>

              <button
                type="button"
                onClick={() => {
                  setZoomLevel(1);
                  setPanOffset({ x: 0, y: 0 });
                }}
                className="p-2 rounded-xl bg-white/10 hover:bg-white/20 text-white transition-colors"
                title="Reset Zoom"
              >
                <RotateCcw className="w-4 h-4" />
              </button>

              <button
                type="button"
                onClick={() => handleDeletePhoto(activeImage.id)}
                className="p-2 rounded-xl bg-rose-600/80 hover:bg-rose-600 text-white transition-colors ml-1"
                title="Delete Photo"
              >
                <Trash2 className="w-4 h-4" />
              </button>

              <button
                type="button"
                onClick={() => setIsLightboxOpen(false)}
                className="p-2 rounded-xl bg-white/10 hover:bg-white/20 text-white transition-colors ml-1"
                title="Close"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
          </div>

          {/* Interactive Zoom / Pan Viewing Canvas */}
          <div
            className="flex-1 relative overflow-hidden flex items-center justify-center cursor-grab active:cursor-grabbing"
            onMouseDown={handleMouseDown}
            onMouseMove={handleMouseMove}
          >
            {/* Prev Image Arrow */}
            {images.length > 1 && (
              <button
                type="button"
                onClick={handlePrevImage}
                className="absolute left-4 top-1/2 -translate-y-1/2 p-3 rounded-full bg-white/15 hover:bg-white/30 text-white z-20 backdrop-blur-xs transition-all active:scale-95"
                title="Previous Image"
              >
                <ChevronLeft className="w-6 h-6" />
              </button>
            )}

            {/* Next Image Arrow */}
            {images.length > 1 && (
              <button
                type="button"
                onClick={handleNextImage}
                className="absolute right-4 top-1/2 -translate-y-1/2 p-3 rounded-full bg-white/15 hover:bg-white/30 text-white z-20 backdrop-blur-xs transition-all active:scale-95"
                title="Next Image"
              >
                <ChevronRight className="w-6 h-6" />
              </button>
            )}

            <img
              src={activeImage.imagePath}
              alt="Interactive Proof View"
              style={{
                transform: `scale(${zoomLevel}) translate(${panOffset.x / zoomLevel}px, ${panOffset.y / zoomLevel}px)`,
                transition: isDragging ? 'none' : 'transform 0.15s ease-out',
                maxWidth: '92vw',
                maxHeight: '82vh',
                objectFit: 'contain',
              }}
              draggable={false}
              className="rounded-xl shadow-2xl pointer-events-auto"
            />
          </div>

          {/* Bottom Bar: Index Indicator, Hash & Note Details */}
          <div className="px-4 py-3 bg-black/60 border-t border-white/10 flex flex-col sm:flex-row sm:items-center justify-between text-white text-xs gap-2 z-20">
            <div className="flex items-center gap-2 flex-wrap">
              {activeImage.notes ? (
                <span className="text-slate-300 font-medium">
                  {activeImage.notes}
                </span>
              ) : (
                <span className="text-slate-500 italic">No additional voucher notes</span>
              )}
              {activeImage.sha256Hash && (
                <span className="text-[10px] font-mono bg-white/10 px-2 py-0.5 rounded text-emerald-400">
                  SHA-256: {activeImage.sha256Hash.slice(0, 16)}...
                </span>
              )}
            </div>

            <div className="font-mono text-slate-400 text-right">
              {(selectedImageIndex ?? 0) + 1} of {images.length}
            </div>
          </div>
        </div>
      )}

      {/* Confirmation Modal */}
      <ConfirmActionModal
        isOpen={confirmConfig.isOpen}
        title={confirmConfig.title}
        description={confirmConfig.description}
        confirmLabel={confirmConfig.confirmLabel}
        isDestructive={confirmConfig.isDestructive}
        onConfirm={confirmConfig.onConfirm}
        onClose={() => setConfirmConfig(prev => ({ ...prev, isOpen: false }))}
      />
    </div>
  );
};
