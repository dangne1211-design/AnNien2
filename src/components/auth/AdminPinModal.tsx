import React, { useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { Eye, EyeOff, KeyRound, Loader2, Lock, ShieldCheck, X } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { EASE_SMOOTH, SPRING_SHEET } from '../shared/AnNienMotion';

interface AdminPinModalProps {
  open: boolean;
  onClose: () => void;
  onUnlocked: (adminToken: string) => void;
}

export const AdminPinModal: React.FC<AdminPinModalProps> = ({
  open,
  onClose,
  onUnlocked,
}) => {
  const { getIdToken } = useAuth();
  const getIdTokenRef = useRef(getIdToken);
  getIdTokenRef.current = getIdToken;

  const [statusLoading, setStatusLoading] = useState(true);
  const [needsSetup, setNeedsSetup] = useState(false);
  const [pin, setPin] = useState('');
  const [confirmPin, setConfirmPin] = useState('');
  const [showPin, setShowPin] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    let cancelled = false;
    setPin('');
    setConfirmPin('');
    setShowPin(false);
    setError(null);
    setStatusLoading(true);

    const checkStatus = async () => {
      try {
        const res = await fetch('/api/admin/pin-status');
        const data = await res.json().catch(() => ({}));
        if (!cancelled) {
          if (!res.ok) {
            setNeedsSetup(false);
            setError(data?.error || 'Không thể kiểm tra trạng thái mã PIN.');
          } else {
            setNeedsSetup(!data?.configured);
          }
          setStatusLoading(false);
        }
      } catch {
        if (!cancelled) {
          setNeedsSetup(false);
          setError('Lỗi kết nối máy chủ bảo mật. Vui lòng thử lại.');
          setStatusLoading(false);
        }
      }
    };

    void checkStatus();
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => {
      cancelled = true;
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [open, onClose]);

  const sanitizePin = (val: string) => val.replace(/\D/g, '').slice(0, 6);

  const postPinRequest = async (endpoint: string, token: string) => {
    return fetch(endpoint, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({ pin, persistRole: true }),
    });
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (pin.length !== 6) {
      setError('Vui lòng nhập đủ 6 chữ số mã PIN.');
      return;
    }

    if (needsSetup && pin !== confirmPin) {
      setError('Hai lần nhập mã PIN chưa khớp nhau.');
      return;
    }

    setSubmitting(true);
    try {
      let token = await getIdTokenRef.current(false);
      if (!token) {
        token = await getIdTokenRef.current(true);
      }
      if (!token) {
        setError('Phiên đăng nhập Google chưa sẵn sàng. Vui lòng đăng xuất và đăng nhập lại.');
        return;
      }

      const endpoint = needsSetup ? '/api/admin/pin-setup' : '/api/admin/pin-verify';
      let res = await postPinRequest(endpoint, token);

      // If Firebase ID token expired (401 from auth middleware), retry once with a fresh token
      if (res.status === 401) {
        const firstData = await res.clone().json().catch(() => ({}));
        const isAuthTokenError =
          typeof firstData?.error === 'string' &&
          (firstData.error.includes('Phiên đăng nhập') ||
            firstData.error.includes('đăng nhập Google'));
        if (isAuthTokenError) {
          const freshToken = await getIdTokenRef.current(true);
          if (freshToken && freshToken !== token) {
            res = await postPinRequest(endpoint, freshToken);
          }
        }
      }

      const data = await res.json().catch(() => ({}));

      if (!res.ok) {
        if (data?.needsSetup) {
          setNeedsSetup(true);
        }
        setError(data?.error || 'Mã PIN không hợp lệ.');
        return;
      }

      if (typeof data?.adminToken === 'string') {
        onUnlocked(data.adminToken);
      } else {
        setError('Không nhận được mã phiên Quản trị từ máy chủ.');
      }
    } catch {
      setError('Không thể kết nối máy chủ xác thực PIN. Vui lòng thử lại.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          role="dialog"
          aria-modal="true"
          aria-label="Xác thực mã PIN Quản trị viên"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.18, ease: EASE_SMOOTH }}
          className="fixed inset-0 z-50 bg-black/55 backdrop-blur-[2px] flex items-center justify-center p-4 overflow-y-auto"
          onClick={onClose}
        >
          <motion.div
            initial={{ opacity: 0, y: 20, scale: 0.96 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 14, scale: 0.97 }}
            transition={SPRING_SHEET}
            className="w-full max-w-[376px] bg-[#FAF9F6] rounded-3xl border border-[#E7DFD3] shadow-2xl overflow-hidden my-auto"
            onClick={(e) => e.stopPropagation()}
          >
        <div className="px-5 py-4 bg-[#231F1C] text-[#FAF9F6] flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-9 h-9 rounded-xl bg-[#3A332D] flex items-center justify-center shrink-0">
              {needsSetup ? (
                <KeyRound className="w-4 h-4 text-[#F5C689]" />
              ) : (
                <Lock className="w-4 h-4 text-[#F5C689]" />
              )}
            </div>
            <div className="min-w-0">
              <h2 className="text-sm font-extrabold truncate">
                {needsSetup ? 'Thiết lập mã PIN Quản trị' : 'Xác thực Quản trị viên'}
              </h2>
              <p className="text-[11px] text-[#D8C5A8] truncate">
                Bảo vệ Tài chính, Đối soát QR & Duyệt chi CTV
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="min-w-[38px] min-h-[38px] rounded-xl bg-white/10 hover:bg-white/20 flex items-center justify-center text-white shrink-0"
            aria-label="Đóng cửa sổ mã PIN"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5">
          {statusLoading ? (
            <div className="py-8 flex flex-col items-center justify-center gap-2 text-xs text-[#615A52]">
              <Loader2 className="w-5 h-5 animate-spin text-[#B08347]" />
              <span>Đang kiểm tra cấu hình bảo mật máy chủ...</span>
            </div>
          ) : (
            <form onSubmit={handleSubmit} className="space-y-4">
              <p className="text-xs text-[#5C5852] leading-relaxed">
                {needsSetup
                  ? 'Đây là lần đầu kích hoạt quyền Quản trị viên. Hãy tạo mã PIN 6 chữ số riêng của bạn; mã PIN sẽ được mã hóa an toàn trên máy chủ.'
                  : 'Nhập mã PIN bảo mật 6 chữ số để mở khóa màn hình Quản trị viên (Admin).'}
              </p>

              <div className="space-y-2.5">
                <div>
                  <div className="flex items-center justify-between mb-1">
                    <label
                      htmlFor="admin-pin-input"
                      className="block text-[11px] font-bold text-[#615A52]"
                    >
                      {needsSetup ? 'Tạo mã PIN 6 chữ số' : 'Mã PIN 6 chữ số'}
                    </label>
                    <button
                      type="button"
                      onClick={() => setShowPin((prev) => !prev)}
                      className="inline-flex items-center gap-1 text-[11px] font-bold text-[#8A7152] hover:text-[#231F1C]"
                    >
                      {showPin ? (
                        <>
                          <EyeOff className="w-3.5 h-3.5" />
                          <span>Ẩn PIN</span>
                        </>
                      ) : (
                        <>
                          <Eye className="w-3.5 h-3.5" />
                          <span>Hiện PIN</span>
                        </>
                      )}
                    </button>
                  </div>
                  <input
                    id="admin-pin-input"
                    type={showPin ? 'text' : 'password'}
                    inputMode="numeric"
                    pattern="[0-9]*"
                    autoComplete="one-time-code"
                    maxLength={6}
                    value={pin}
                    onChange={(e) => setPin(sanitizePin(e.target.value))}
                    placeholder="••••••"
                    autoFocus
                    className="w-full min-h-[50px] rounded-xl bg-white border border-[#DFD6C8] px-4 text-center text-2xl font-extrabold tracking-[0.45em] text-[#231F1C] tabular-nums"
                  />
                </div>

                {needsSetup && (
                  <div>
                    <label
                      htmlFor="admin-pin-confirm"
                      className="block text-[11px] font-bold text-[#615A52] mb-1"
                    >
                      Xác nhận lại mã PIN 6 chữ số
                    </label>
                    <input
                      id="admin-pin-confirm"
                      type={showPin ? 'text' : 'password'}
                      inputMode="numeric"
                      pattern="[0-9]*"
                      autoComplete="one-time-code"
                      maxLength={6}
                      value={confirmPin}
                      onChange={(e) => setConfirmPin(sanitizePin(e.target.value))}
                      placeholder="••••••"
                      className="w-full min-h-[50px] rounded-xl bg-white border border-[#DFD6C8] px-4 text-center text-2xl font-extrabold tracking-[0.45em] text-[#231F1C] tabular-nums"
                    />
                  </div>
                )}
              </div>

              {error && (
                <p className="text-xs font-semibold text-[#D32F2F] bg-[#FDECEC] border border-[#D32F2F]/20 rounded-xl px-3 py-2.5">
                  {error}
                </p>
              )}

              <button
                type="submit"
                disabled={submitting || pin.length !== 6}
                className="w-full min-h-[48px] rounded-xl bg-[#231F1C] hover:bg-[#3A332E] disabled:opacity-50 text-white text-sm font-bold flex items-center justify-center gap-2 transition-colors whitespace-nowrap"
              >
                {submitting ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    <span>Đang xác thực...</span>
                  </>
                ) : (
                  <>
                    <ShieldCheck className="w-4 h-4 text-[#F5C689]" />
                    <span>{needsSetup ? 'Lưu mã PIN & Vào Admin' : 'Mở khóa Quản trị viên'}</span>
                  </>
                )}
              </button>
            </form>
          )}
        </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
};
