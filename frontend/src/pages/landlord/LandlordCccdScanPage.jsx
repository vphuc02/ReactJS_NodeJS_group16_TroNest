import React from 'react';
import { CccdScanSection } from '../../components/profile/CccdScanSection';

export const LandlordCccdScanPage = () => {
  return (
    <div className="space-y-6">
      <div>
        <span className="text-[11px] font-bold tracking-widest uppercase text-[#A67C52]">
          KÊNH QUẢN TRỊ CHỦ TRỌ
        </span>
        <h1 className="font-serif text-3xl font-bold text-[#1C1B19] mt-1 mb-0">
          Scan CCCD
        </h1>
      </div>

      <CccdScanSection />
    </div>
  );
};
