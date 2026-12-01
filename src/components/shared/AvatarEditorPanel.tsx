import React, { useRef, useState } from 'react';
import {
  Camera,
  Check,
  Loader2,
  RotateCcw,
  Upload,
  UserRound,
} from 'lucide-react';
import { useAnNhien } from '../../context/AnNhienContext';
import { ASSETS } from '../../data/initialData';
import { SafeImage } from '../SafeImage';

interface AvatarEditorPanelProps {
  onDone: () => void;
}

const PRESET_AVATARS: Array<{ id: string; label: string; src: string }> = [
  { id: 'ong-ba', label: 'Ông / Bà', src: ASSETS.avatarElder },
  { id: 'gia-dinh', label: 'Con cháu', src: ASSETS.avatarBuu },
  { id: 'chau-nho', label: 'Cháu nhỏ', src: ASSETS.avatarAn },
  { id: 'minh-anh', label: 'Minh Anh', src: ASSETS.companionMinhAnh },
  { id: 'quoc-bao', label: 'Quốc Bảo', src: ASSETS.companionQuocBao },
  { id: 'thao-vy', label: 'Thảo Vy', src: ASSETS.companionThaoVy },
];

export function getNameInitials(name?: string | null): string {
  const clean = (name ?? '').trim();
  if (!clean) return 'AN';
  const words = clean.split(/\s+/).filter(Boolean);
  if (words.length === 1) return words[0].slice(0, 2).toUpperCase();
  return `${words[0][0] ?? ''}${words[words.length - 1][0] ?? ''}`.toUpperCase();
}

/**
 * Center-crops any uploaded image into a crisp 256×256 JPEG data URL
 * so avatars remain sharp, lightweight (< 120KB), and fast to sync.
 */
function compressImageFileToSquareAvatar(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    if (!file.type.startsWith('image/')) {
      reject(new Error('Vui lòng chọn tệp hình ảnh (JPG, PNG hoặc WebP).'));
      return;
    }
    if (file.size > 12 * 1024 * 1024) {
      reject(new Error('Ảnh quá lớn (tối đa 12MB). Vui lòng chọn ảnh nhẹ hơn.'));
      return;
    }

    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Không thể đọc tệp ảnh này.'));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error('Tệp ảnh bị lỗi hoặc không được hỗ trợ.'));
      img.onload = () => {
        const targetSize = 256;
        const canvas = document.createElement('canvas');
        canvas.width = targetSize;
        canvas.height = targetSize;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          reject(new Error('Trình duyệt không hỗ trợ xử lý ảnh lúc này.'));
          return;
        }

        const minSide = Math.min(img.width, img.height);
        const sx = Math.max(0, (img.width - minSide) / 2);
        const sy = Math.max(0, (img.height - minSide) / 2);

        ctx.fillStyle = '#FAF6EE';
        ctx.fillRect(0, 0, targetSize, targetSize);
        ctx.drawImage(img, sx, sy, minSide, minSide, 0, 0, targetSize, targetSize);

        const dataUrl = canvas.toDataURL('image/jpeg', 0.84);
        if (dataUrl.length > 420000) {
          resolve(canvas.toDataURL('image/jpeg', 0.68));
        } else {
          resolve(dataUrl);
        }
      };
      img.src = String(reader.result || '');
    };
    reader.readAsDataURL(file);
  });
}

export const AvatarEditorPanel: React.FC<AvatarEditorPanelProps> = ({ onDone }) => {
  const { userProfile, updateUserProfile } = useAnNhien();
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const [draftName, setDraftName] = useState<string>(
    userProfile.displayName || userProfile.googleDisplayName || ''
  );
  const [draftPhoto, setDraftPhoto] = useState<string>(userProfile.photoUrl || '');
  const [processingFile, setProcessingFile] = useState(false);
  const [saving, setSaving] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    setErrorMsg(null);
    setProcessingFile(true);
    try {
      const compressed = await compressImageFileToSquareAvatar(file);
      setDraftPhoto(compressed);
    } catch (err: unknown) {
      setErrorMsg(err instanceof Error ? err.message : 'Không thể xử lý ảnh tải lên.');
    } finally {
      setProcessingFile(false);
    }
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);

    const cleanedName = draftName.trim().replace(/\s+/g, ' ');
    if (userProfile.isSignedIn || cleanedName.length > 0) {
      if (cleanedName.length < 2 || cleanedName.length > 60) {
        setErrorMsg('Tên hiển thị cần có từ 2 đến 60 ký tự.');
        return;
      }
    }

    setSaving(true);
    try {
      const res = await updateUserProfile({
        ...(cleanedName ? { displayName: cleanedName } : {}),
        photoUrl: draftPhoto,
      });
      if (!res.ok) {
        setErrorMsg(res.error || 'Chưa thể lưu thay đổi hồ sơ.');
        return;
      }
      onDone();
    } finally {
      setSaving(false);
    }
  };

  const canRestoreGooglePhoto = Boolean(
    userProfile.googlePhotoUrl && draftPhoto !== userProfile.googlePhotoUrl
  );
  const canRestoreGoogleName = Boolean(
    userProfile.googleDisplayName && draftName.trim() !== userProfile.googleDisplayName
  );

  return (
    <form onSubmit={handleSave} className="space-y-5">
      {/* Live Avatar Preview + Device Upload CTA */}
      <div className="bg-white rounded-2xl border border-[#E6DDD0] p-4 flex flex-col items-center gap-3.5 text-center">
        <div className="relative">
          <div className="w-24 h-24 rounded-full overflow-hidden border-2 border-[#DDD2C2] bg-[#F5EDE1] flex items-center justify-center shadow-xs">
            {draftPhoto ? (
              <SafeImage
                src={draftPhoto}
                alt={draftName || 'Ảnh đại diện'}
                className="w-full h-full object-cover"
              />
            ) : (
              <span className="text-2xl font-extrabold text-[#B85A32] tracking-tight">
                {getNameInitials(draftName || userProfile.googleDisplayName || 'AN')}
              </span>
            )}
          </div>
          <button
            type="button"
            disabled={processingFile || saving}
            onClick={() => fileInputRef.current?.click()}
            aria-label="Chọn ảnh từ thiết bị"
            className="absolute -bottom-1 -right-1 w-9 h-9 rounded-full bg-[#231F1C] hover:bg-[#3A332D] text-white border-2 border-white flex items-center justify-center shadow-sm transition-colors"
          >
            {processingFile ? (
              <Loader2 className="w-4 h-4 animate-spin" />
            ) : (
              <Camera className="w-4 h-4" />
            )}
          </button>
        </div>

        <input
          ref={fileInputRef}
          type="file"
          accept="image/jpeg,image/png,image/webp,image/*"
          onChange={handleFileChange}
          className="hidden"
        />

        <div className="w-full flex flex-wrap items-center justify-center gap-2">
          <button
            type="button"
            disabled={processingFile || saving}
            onClick={() => fileInputRef.current?.click()}
            className="min-h-[44px] px-4 rounded-xl bg-[#FFF3EB] hover:bg-[#FFE6D6] border border-[#F0C8AF] text-[#B85A32] text-xs font-extrabold flex items-center justify-center gap-2 transition-colors"
          >
            <Upload className="w-4 h-4 shrink-0" />
            <span>{processingFile ? 'Đang xử lý ảnh...' : 'Tải ảnh từ máy'}</span>
          </button>

          {canRestoreGooglePhoto && (
            <button
              type="button"
              disabled={saving}
              onClick={() => {
                setErrorMsg(null);
                setDraftPhoto(userProfile.googlePhotoUrl || '');
              }}
              className="min-h-[44px] px-3.5 rounded-xl bg-[#FAF8F4] hover:bg-[#EFE9DF] border border-[#E2D9CB] text-[#4A433C] text-xs font-bold flex items-center justify-center gap-1.5 transition-colors"
            >
              <RotateCcw className="w-3.5 h-3.5 shrink-0" />
              <span>Khôi phục ảnh Google</span>
            </button>
          )}
        </div>
      </div>

      {/* Curated Real Portrait Presets + Initials Monogram */}
      <div className="space-y-2.5">
        <p className="text-xs font-extrabold text-[#615A52]">
          Hoặc chọn nhanh ảnh đại diện có sẵn
        </p>
        <div className="grid grid-cols-4 gap-2.5">
          {PRESET_AVATARS.map((preset) => {
            const isSelected = draftPhoto === preset.src;
            return (
              <button
                key={preset.id}
                type="button"
                onClick={() => {
                  setErrorMsg(null);
                  setDraftPhoto(preset.src);
                }}
                className={`p-2 rounded-2xl border flex flex-col items-center gap-1.5 transition-all ${
                  isSelected
                    ? 'bg-[#FFF5EE] border-[#C84B1B] ring-1 ring-[#C84B1B]/30'
                    : 'bg-white border-[#E6DDD0] hover:bg-[#FAF6EF]'
                }`}
              >
                <div className="relative w-12 h-12 rounded-full overflow-hidden border border-[#E5DDD0]">
                  <SafeImage
                    src={preset.src}
                    alt={preset.label}
                    className="w-full h-full object-cover"
                  />
                  {isSelected && (
                    <span className="absolute inset-0 bg-[#231F1C]/35 flex items-center justify-center">
                      <Check className="w-5 h-5 text-white stroke-[3]" />
                    </span>
                  )}
                </div>
                <span className="text-[11px] font-bold text-[#3D3630] leading-tight truncate max-w-full">
                  {preset.label}
                </span>
              </button>
            );
          })}

          {/* Initials Monogram Option */}
          <button
            type="button"
            onClick={() => {
              setErrorMsg(null);
              setDraftPhoto('');
            }}
            className={`p-2 rounded-2xl border flex flex-col items-center gap-1.5 transition-all ${
              draftPhoto === ''
                ? 'bg-[#FFF5EE] border-[#C84B1B] ring-1 ring-[#C84B1B]/30'
                : 'bg-white border-[#E6DDD0] hover:bg-[#FAF6EF]'
            }`}
          >
            <div className="w-12 h-12 rounded-full bg-[#F3E9DC] border border-[#E2D4C0] flex items-center justify-center text-sm font-extrabold text-[#B85A32]">
              {getNameInitials(draftName || userProfile.googleDisplayName || 'AN')}
            </div>
            <span className="text-[11px] font-bold text-[#3D3630] leading-tight truncate max-w-full">
              Chữ cái tên
            </span>
          </button>
        </div>
      </div>

      {/* Display Name Field (Defaults to Google Account Name, Editable) */}
      <div className="space-y-2">
        <div className="flex items-center justify-between gap-2">
          <label
            htmlFor="annhien-profile-display-name"
            className="text-xs font-extrabold text-[#615A52]"
          >
            Tên hiển thị trên toàn ứng dụng
          </label>
          {canRestoreGoogleName && (
            <button
              type="button"
              onClick={() => setDraftName(userProfile.googleDisplayName || '')}
              className="text-[11px] font-bold text-[#B85A32] hover:underline"
            >
              Dùng lại tên Google
            </button>
          )}
        </div>
        <div className="relative">
          <UserRound className="w-4 h-4 text-[#8A7152] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            id="annhien-profile-display-name"
            type="text"
            value={draftName}
            onChange={(e) => {
              setErrorMsg(null);
              setDraftName(e.target.value);
            }}
            maxLength={60}
            placeholder={
              userProfile.googleDisplayName || 'Nhập tên của bạn (VD: Nguyễn Minh Khoa)'
            }
            className="w-full min-h-[48px] pl-10 pr-3.5 rounded-xl bg-white border border-[#DED4C6] focus:border-[#B85A32] focus:outline-none text-sm font-bold text-[#231F1C] placeholder:font-normal placeholder:text-[#9C9489]"
          />
        </div>
        <p className="text-[11px] text-[#6B6257] leading-snug">
          {userProfile.isSignedIn
            ? `Mặc định lấy theo tài khoản Google (${userProfile.googleDisplayName || userProfile.email}). Bạn có thể chỉnh sửa và lưu lại bất kỳ lúc nào.`
            : 'Bạn đang ở chế độ xem thử Demo — tên và ảnh sau khi lưu sẽ hiển thị ngay trên các màn hình.'}
        </p>
      </div>

      {errorMsg && (
        <p className="text-xs font-bold text-[#B91C1C] bg-[#FDF2F2] border border-[#F5C6C6] rounded-xl px-3.5 py-2.5">
          {errorMsg}
        </p>
      )}

      {/* Save & Cancel Controls */}
      <div className="grid grid-cols-2 gap-2.5 pt-1">
        <button
          type="button"
          disabled={saving}
          onClick={onDone}
          className="min-h-[48px] rounded-xl bg-[#EFEAE2] hover:bg-[#E5DDD0] text-[#231F1C] text-xs font-extrabold transition-colors"
        >
          Quay lại
        </button>
        <button
          type="submit"
          disabled={saving || processingFile}
          className="min-h-[48px] rounded-xl bg-[#2E7D32] hover:bg-[#256628] disabled:opacity-60 text-white text-xs font-extrabold flex items-center justify-center gap-2 transition-colors"
        >
          {saving ? (
            <>
              <Loader2 className="w-4 h-4 animate-spin" />
              <span>Đang lưu...</span>
            </>
          ) : (
            <>
              <Check className="w-4 h-4 stroke-[2.5]" />
              <span>Lưu thay đổi</span>
            </>
          )}
        </button>
      </div>
    </form>
  );
};
