import React from 'react';
import { X, Star } from 'lucide-react';
import { MyReviewSection } from '../profile/MyReviewSection';

export const PlatformReviewModal = ({ isOpen, onClose, onSaved }) => {
  if (!isOpen) return null;

  return (
    <div
      className="fixed inset-0 z-50 bg-black/55 backdrop-blur-xs flex items-center justify-center p-4"
      onClick={onClose}
    >
      <div
        className="bg-white w-full max-w-lg rounded-3xl border border-[#E6DFD3] shadow-2xl p-6 sm:p-7 space-y-5 max-h-[90vh] overflow-y-auto"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-3 pb-3 border-b border-[#E6DFD3]">
          <div>
            <span className="text-[11px] font-bold uppercase tracking-wider text-[#A67C52] flex items-center gap-1.5">
              <Star className="w-3.5 h-3.5 fill-[#A67C52]" />
              <span>Cộng Đồng TroNest</span>
            </span>
            <h3 className="font-serif text-2xl font-bold text-[#1C1B19] mt-0.5 mb-0">
              Đánh Giá Trải Nghiệm TroNest
            </h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Đóng"
            className="p-2 rounded-xl text-[#6E6A63] hover:text-[#1C1B19] hover:bg-[#FAF7F2] transition-colors cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <MyReviewSection
          inModal
          onCancel={onClose}
          onSaved={(saved) => {
            onSaved?.(saved);
            onClose();
          }}
        />
      </div>
    </div>
  );
};

