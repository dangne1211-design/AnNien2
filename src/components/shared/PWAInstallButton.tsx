import React, { useEffect, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { Download, PlusSquare, Share, Smartphone, WifiOff, X } from 'lucide-react';
import { useOnlineStatus, usePWAInstall } from '../../hooks/usePWAInstall';
import { EASE_SMOOTH, SPRING_SHEET } from './AnNienMotion';

interface PWAInstallButtonProps {
  variant?: 'compact' | 'full';
  alwaysShowGuideFallback?: boolean;
}

export const PWAInstallButton: React.FC<PWAInstallButtonProps> = ({
  variant = 'compact',
  alwaysShowGuideFallback = false,
}) => {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [showGuide, setShowGuide] = useState(false);

  useEffect(() => {
    if (!showGuide) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setShowGuide(false);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [showGuide]);

  if (isInstalled) {
    return null;
  }

  const handleClick = async () => {
    if (isInstallable) {
      await install();
      return;
    }
    setShowGuide(true);
  };

  const shouldRender = isInstallable || isIOS || alwaysShowGuideFallback;
  if (!shouldRender) {
    return null;
  }

  const buttonClasses =
    variant === 'full'
      ? 'w-full min-h-[46px] px-4 rounded-xl bg-[#FAF3E8] hover:bg-[#F3E6D3] border border-[#E2D1B8] text-[#231F1C] text-xs font-bold flex items-center justify-center gap-2 transition-colors whitespace-nowrap'
      : 'min-h-[36px] px-3 py-1.5 rounded-xl bg-white hover:bg-[#FAF7F2] border border-[#DDD3C4] text-xs font-bold text-[#231F1C] flex items-center gap-1.5 shadow-2xs transition-colors whitespace-nowrap shrink-0';

  return (
    <>
      <button type="button" onClick={handleClick} className={buttonClasses}>
        {isInstallable ? (
          <Download className="w-4 h-4 text-[#C84B1B] shrink-0" />
        ) : (
          <Smartphone className="w-4 h-4 text-[#C84B1B] shrink-0" />
        )}
        <span>
          {isInstallable
            ? 'Cài đặt App An Niên'
            : isIOS
              ? 'Cài lên iPhone / iPad'
              : 'Hướng dẫn cài ra màn hình chính'}
        </span>
      </button>

      <AnimatePresence>
        {showGuide && (
          <motion.div
            role="dialog"
            aria-modal="true"
            aria-label="Hướng dẫn cài đặt ứng dụng An Niên"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.18, ease: EASE_SMOOTH }}
            className="fixed inset-0 z-50 bg-black/50 backdrop-blur-[2px] flex items-end sm:items-center justify-center p-3"
            onClick={() => setShowGuide(false)}
          >
            <motion.div
              initial={{ opacity: 0, y: 24, scale: 0.98 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: 20, scale: 0.98 }}
              transition={SPRING_SHEET}
              className="w-full max-w-[374px] bg-[#FAF9F6] rounded-3xl border border-[#E7DFD3] p-5 shadow-2xl space-y-4"
              onClick={(e) => e.stopPropagation()}
            >
            <div className="flex items-start justify-between gap-3">
              <div>
                <h3 className="text-base font-extrabold text-[#231F1C]">
                  Cài đặt ứng dụng An Niên
                </h3>
                <p className="text-xs text-[#615A52] mt-0.5">
                  Mở toàn màn hình như app thật, không thanh địa chỉ trình duyệt.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowGuide(false)}
                className="min-w-[40px] min-h-[40px] rounded-xl bg-[#EFEAE2] flex items-center justify-center text-[#231F1C]"
                aria-label="Đóng hướng dẫn"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {isIOS ? (
              <ol className="space-y-2.5 text-xs text-[#231F1C]">
                <li className="bg-white rounded-xl border border-[#EAE4DB] p-3 flex items-start gap-2.5">
                  <Share className="w-4 h-4 text-[#C84B1B] shrink-0 mt-0.5" />
                  <span>
                    <strong>Bước 1:</strong> Mở bằng trình duyệt <strong>Safari</strong>, bấm biểu tượng <strong>Chia sẻ</strong> ở thanh dưới màn hình.
                  </span>
                </li>
                <li className="bg-white rounded-xl border border-[#EAE4DB] p-3 flex items-start gap-2.5">
                  <PlusSquare className="w-4 h-4 text-[#2E7D32] shrink-0 mt-0.5" />
                  <span>
                    <strong>Bước 2:</strong> Cuộn xuống chọn <strong>Thêm vào Màn hình chính</strong> (Add to Home Screen) rồi bấm <strong>Thêm</strong>.
                  </span>
                </li>
              </ol>
            ) : (
              <ol className="space-y-2.5 text-xs text-[#231F1C]">
                <li className="bg-white rounded-xl border border-[#EAE4DB] p-3">
                  <strong>Trên Android (Chrome):</strong> Bấm biểu tượng menu <strong>⋮</strong> góc trên phải → chọn <strong>Cài đặt ứng dụng</strong> hoặc <strong>Thêm vào màn hình chính</strong>.
                </li>
                <li className="bg-white rounded-xl border border-[#EAE4DB] p-3">
                  <strong>Trên iPhone (Safari):</strong> Bấm nút <strong>Chia sẻ</strong> ở đáy màn hình → chọn <strong>Thêm vào Màn hình chính</strong>.
                </li>
              </ol>
            )}

            <button
              type="button"
              onClick={() => setShowGuide(false)}
              className="w-full min-h-[46px] rounded-xl bg-[#231F1C] text-white text-xs font-bold"
            >
              Đã hiểu
            </button>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </>
  );
};

export const OfflineIndicator: React.FC = () => {
  const isOnline = useOnlineStatus();

  if (isOnline) return null;

  return (
    <div
      role="status"
      aria-live="polite"
      className="bg-[#7A5016] text-[#FAF9F6] px-4 py-2 text-[11px] font-semibold flex items-center justify-center gap-2 shrink-0"
    >
      <WifiOff className="w-3.5 h-3.5 shrink-0" />
      <span>Đang ngoại tuyến — Hiển thị dữ liệu đã lưu trên máy</span>
    </div>
  );
};
