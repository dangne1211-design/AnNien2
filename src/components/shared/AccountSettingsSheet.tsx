import React, { useState } from 'react';
import {
  ArrowLeftRight,
  Camera,
  Check,
  ChevronRight,
  Database,
  FileText,
  GraduationCap,
  Loader2,
  Lock,
  LogOut,
  Monitor,
  Pencil,
  RotateCcw,
  Shield,
  ShieldCheck,
  Smartphone,
  UserPlus,
  UserRound,
  Users,
  X,
} from 'lucide-react';
import { useAnNhien } from '../../context/AnNhienContext';
import { useAuth } from '../../context/AuthContext';
import { formatPhoneDisplay } from '../../lib/phoneContacts';
import { UserRole } from '../../types/annhien';
import { SafeImage } from '../SafeImage';
import { AnimatedBottomSheet } from './AnNienMotion';
import { AvatarEditorPanel, getNameInitials } from './AvatarEditorPanel';
import { PWAInstallButton } from './PWAInstallButton';

interface AccountSettingsSheetProps {
  open: boolean;
  onClose: () => void;
  onRequestAdminPin: () => void;
}

const ROLE_LIST: Array<{
  id: UserRole;
  label: string;
  sub: string;
  icon: React.ComponentType<{ className?: string }>;
}> = [
  { id: 'senior', label: 'Người cao tuổi', sub: 'Giao diện chữ lớn cho Người cao tuổi', icon: UserRound },
  { id: 'family', label: 'Con cháu (Gia đình)', sub: 'Giám sát, Locket & đặt lịch', icon: Users },
  { id: 'volunteer', label: 'CTV Sinh viên', sub: '3h công ích, GPS & 5 hạng Đồng→Kim Cương', icon: GraduationCap },
  { id: 'admin', label: 'Quản trị viên (Admin)', sub: 'Tài chính, đối soát QR & vận hành', icon: ShieldCheck },
];

export const AccountSettingsSheet: React.FC<AccountSettingsSheetProps> = ({
  open,
  onClose,
  onRequestAdminPin,
}) => {
  const {
    appMode,
    enterDemoMode,
    exitDemoMode,
    viewLayout,
    canUseDesktopLayout,
    setViewLayout,
    activeRole,
    accountRole,
    isVerifiedAdmin,
    selectAccountRole,
    seedRealAccountWithSampleData,
    setWordExportOpen,
    setConnectionsSheetOpen,
    myPhoneNumber,
    friends,
    incomingRequests,
    resetDemo,
    userProfile,
  } = useAnNhien();
  const { user, signOut } = useAuth();
  const [showPrivacy, setShowPrivacy] = useState(false);
  const [showAvatarEditor, setShowAvatarEditor] = useState(false);
  const [showRoleChanger, setShowRoleChanger] = useState(false);
  const [switchingRole, setSwitchingRole] = useState<UserRole | null>(null);
  const [seedingSample, setSeedingSample] = useState(false);

  const effectiveRole: UserRole =
    appMode === 'real' ? (accountRole ?? activeRole) : activeRole;
  const currentRoleMeta =
    ROLE_LIST.find((r) => r.id === effectiveRole) ?? ROLE_LIST[0];
  const CurrentRoleIcon = currentRoleMeta.icon;

  const handleCloseSheet = () => {
    setShowPrivacy(false);
    setShowAvatarEditor(false);
    setShowRoleChanger(false);
    onClose();
  };

  const handleRoleSwitch = async (role: UserRole) => {
    if (role === effectiveRole) {
      setShowRoleChanger(false);
      handleCloseSheet();
      return;
    }
    setSwitchingRole(role);
    try {
      await selectAccountRole(role);
      setShowRoleChanger(false);
      handleCloseSheet();
    } finally {
      setSwitchingRole(null);
    }
  };

  const resolvedDisplayName =
    userProfile.displayName || user?.displayName || 'Khách trải nghiệm Demo';
  const resolvedPhotoUrl = userProfile.photoUrl || '';

  return (
    <AnimatedBottomSheet
      open={open}
      onClose={handleCloseSheet}
      ariaLabel="Tài khoản và Cài đặt An Niên"
      backdropClass="bg-black/50 backdrop-blur-[2px]"
      sheetClassName="w-full max-h-[88%] bg-[#FAF9F6] rounded-t-3xl border-t border-[#E6DDD0] shadow-2xl flex flex-col overflow-hidden"
    >
        <div className="w-10 h-1.5 rounded-full bg-[#D5CBBF] mx-auto mt-2.5 mb-1 shrink-0" />

        <div className="px-4 py-3 border-b border-[#EAE2D6] flex items-center justify-between gap-2 shrink-0">
          <div>
            <h2 className="text-base font-extrabold text-[#231F1C]">
              {showPrivacy
                ? 'Chính sách Bảo mật & Quyền riêng tư'
                : showAvatarEditor
                  ? 'Chỉnh sửa ảnh đại diện & tên'
                  : 'Tài khoản & Cài đặt'}
            </h2>
            <p className="text-[11px] text-[#615A52]">
              {showPrivacy
                ? 'Minh bạch dữ liệu người dùng An Niên'
                : showAvatarEditor
                  ? 'Tải ảnh từ máy, chọn ảnh mẫu hoặc khôi phục từ Google'
                  : appMode === 'demo'
                    ? 'Chế độ Xem thử Demo (dữ liệu mẫu riêng)'
                    : 'Tài khoản độc lập · Dữ liệu tách biệt theo tài khoản'}
            </p>
          </div>
          <button
            type="button"
            onClick={() => {
              if (showPrivacy) {
                setShowPrivacy(false);
              } else if (showAvatarEditor) {
                setShowAvatarEditor(false);
              } else {
                handleCloseSheet();
              }
            }}
            className="min-w-[40px] min-h-[40px] rounded-xl bg-[#EFEAE2] flex items-center justify-center text-[#231F1C]"
            aria-label="Đóng cài đặt"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto no-scrollbar px-4 py-4 space-y-5">
          {showPrivacy ? (
            <div className="space-y-4 text-xs text-[#231F1C] leading-relaxed">
              <div className="space-y-1">
                <h3 className="font-extrabold text-sm">1. Dữ liệu tài khoản & Đăng nhập</h3>
                <p className="text-[#5C5852]">
                  An Niên sử dụng xác thực Google (Firebase Authentication) để nhận diện tài khoản (tên hiển thị, email, ảnh đại diện). Hộp thuốc 4 buổi, cài đặt hiển thị, Locket, lịch hẹn và giao dịch được lưu tách biệt theo từng tài khoản trên cơ sở dữ liệu thời gian thực Cloud Firestore và bảo vệ bằng quy tắc phân quyền nghiêm ngặt.
                </p>
              </div>
              <div className="space-y-1 border-t border-[#EAE2D6] pt-3">
                <h3 className="font-extrabold text-sm">2. Quyền định vị GPS (Chỉ dùng khi Check-in)</h3>
                <p className="text-[#5C5852]">
                  Ứng dụng chỉ yêu cầu tọa độ GPS của thiết bị tại đúng thời điểm Cộng tác viên bấm nút “Check-in GPS” tại nhà người cao tuổi để xác nhận an toàn cho gia đình và kích hoạt bảo hiểm mini 2.000đ/buổi. An Niên không theo dõi vị trí ngầm khi đóng ứng dụng.
                </p>
              </div>
              <div className="space-y-1 border-t border-[#EAE2D6] pt-3">
                <h3 className="font-extrabold text-sm">3. Micro, Ảnh Locket &amp; Góc hỏi đáp</h3>
                <p className="text-[#5C5852]">
                  Ảnh chụp và lời nhắn thoại trên Locket chỉ chia sẻ giữa người cao tuổi và thành viên gia đình. Nội dung hỏi đáp hoặc chép lời thoại được gửi qua máy chủ bảo mật của An Niên và không tiết lộ khóa bảo mật hay bán cho bên thứ ba.
                </p>
              </div>
              <div className="space-y-1 border-t border-[#EAE2D6] pt-3">
                <h3 className="font-extrabold text-sm">4. Quyền kiểm soát & Xóa dữ liệu cá nhân</h3>
                <p className="text-[#5C5852]">
                  Người dùng có thể đăng xuất bất kỳ lúc nào hoặc bấm “Đặt lại toàn bộ dữ liệu” ngay trong màn hình Tài khoản để xóa sạch lịch sử ca, Locket, tin nhắn và khôi phục trạng thái ban đầu trên máy chủ.
                </p>
              </div>

              <button
                type="button"
                onClick={() => setShowPrivacy(false)}
                className="w-full min-h-[46px] rounded-xl bg-[#231F1C] text-white text-xs font-bold"
              >
                Quay lại Tài khoản
              </button>
            </div>
          ) : showAvatarEditor ? (
            <AvatarEditorPanel onDone={() => setShowAvatarEditor(false)} />
          ) : (
            <>
              {/* Profile Summary with 1-Tap Avatar & Display Name Editor */}
              <div className="flex items-center gap-3.5 pb-4 border-b border-[#EAE2D6]">
                <button
                  type="button"
                  onClick={() => setShowAvatarEditor(true)}
                  aria-label="Đổi ảnh đại diện"
                  className="relative w-14 h-14 rounded-full overflow-visible shrink-0 group"
                >
                  <div className="w-14 h-14 rounded-full overflow-hidden border border-[#E2D9CB] bg-[#F3E9DC] flex items-center justify-center">
                    {resolvedPhotoUrl ? (
                      <SafeImage
                        src={resolvedPhotoUrl}
                        alt={resolvedDisplayName}
                        className="w-full h-full object-cover"
                      />
                    ) : (
                      <span className="text-base font-extrabold text-[#B85A32]">
                        {getNameInitials(resolvedDisplayName)}
                      </span>
                    )}
                  </div>
                  <span className="absolute -bottom-0.5 -right-0.5 w-6 h-6 rounded-full bg-[#231F1C] group-hover:bg-[#B85A32] text-white border-2 border-[#FAF9F6] flex items-center justify-center transition-colors">
                    <Camera className="w-3 h-3" />
                  </span>
                </button>

                <div className="min-w-0 flex-1">
                  <p className="text-sm font-extrabold text-[#231F1C] truncate">
                    {resolvedDisplayName}
                  </p>
                  <p className="text-xs text-[#615A52] truncate mt-0.5">
                    {userProfile.email || user?.email || 'Chưa đăng nhập tài khoản Google'}
                  </p>
                </div>

                <button
                  type="button"
                  onClick={() => setShowAvatarEditor(true)}
                  className="min-h-[40px] px-3 rounded-xl bg-white hover:bg-[#FAF5ED] border border-[#DFD5C7] text-xs font-extrabold text-[#231F1C] flex items-center gap-1.5 whitespace-nowrap shrink-0 transition-colors"
                >
                  <Pencil className="w-3.5 h-3.5 text-[#B85A32]" />
                  <span>Đổi ảnh</span>
                </button>
              </div>

              {/* Family & Friend Phone Connections — Strictly for Senior & Family roles */}
              {(activeRole === 'senior' || activeRole === 'family') && (
                <div className="space-y-2">
                  <p className="text-xs font-extrabold text-[#615A52]">
                    Kết nối gia đình & Danh bạ
                  </p>
                  <button
                    type="button"
                    onClick={() => {
                      onClose();
                      setConnectionsSheetOpen(true);
                    }}
                    className="w-full min-h-[62px] px-3.5 py-3 rounded-2xl bg-[#FFF6EE] hover:bg-[#FFECDC] border border-[#F2CEB6] flex items-center justify-between gap-3 text-left transition-colors"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <div className="w-9 h-9 rounded-xl bg-[#C84B1B]/12 text-[#C84B1B] flex items-center justify-center shrink-0">
                        <UserPlus className="w-4 h-4" />
                      </div>
                      <div className="min-w-0">
                        <p className="text-xs font-extrabold text-[#231F1C] truncate">
                          Kết bạn qua SĐT & Gợi ý từ danh bạ
                        </p>
                        <p className="text-[11px] text-[#615A52] truncate mt-0.5 tabular-nums">
                          {myPhoneNumber
                            ? `SĐT của bạn: ${formatPhoneDisplay(myPhoneNumber)} · ${friends.length} bạn bè`
                            : `Chưa lưu SĐT · ${friends.length} bạn bè đã kết nối`}
                        </p>
                      </div>
                    </div>
                    <div className="flex items-center gap-1.5 shrink-0">
                      {incomingRequests.length > 0 && (
                        <span className="min-w-[20px] h-[20px] px-1.5 rounded-full bg-[#D32F2F] text-white text-[10px] font-extrabold flex items-center justify-center tabular-nums">
                          {incomingRequests.length}
                        </span>
                      )}
                      <ChevronRight className="w-4 h-4 text-[#9C9489]" />
                    </div>
                  </button>
                </div>
              )}

              {/* Single-Role Card + Collapsible Role Switcher */}
              <div className="space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <p className="text-xs font-extrabold text-[#615A52]">
                    {appMode === 'real'
                      ? 'Vai trò của tài khoản này'
                      : 'Vai trò đang xem trong Demo'}
                  </p>
                  {appMode === 'real' && (
                    <button
                      type="button"
                      onClick={() => setShowRoleChanger((v) => !v)}
                      className="text-xs font-bold text-[#C84B1B] hover:underline"
                    >
                      {showRoleChanger ? 'Thu gọn' : 'Đổi vai trò'}
                    </button>
                  )}
                </div>

                {appMode === 'real' && !showRoleChanger ? (
                  <div className="bg-white rounded-2xl border border-[#E6DDD0] p-3.5 space-y-3">
                    <div className="flex items-center gap-3">
                      <div className="w-10 h-10 rounded-xl bg-[#FAF5ED] border border-[#E6DDD0] text-[#C84B1B] flex items-center justify-center shrink-0">
                        <CurrentRoleIcon className="w-5 h-5" />
                      </div>
                      <div className="min-w-0 flex-1">
                        <p className="text-xs font-extrabold text-[#231F1C] truncate">
                          {currentRoleMeta.label}
                        </p>
                        <p className="text-[11px] text-[#615A52] truncate mt-0.5">
                          {currentRoleMeta.sub}
                        </p>
                      </div>
                      <Check className="w-4 h-4 text-[#2E7D32] shrink-0" />
                    </div>
                    <button
                      type="button"
                      onClick={() => setShowRoleChanger(true)}
                      className="w-full min-h-[42px] px-3 rounded-xl bg-[#FAF5ED] hover:bg-[#F3EADF] border border-[#E6DDD0] text-xs font-bold text-[#231F1C] flex items-center justify-center gap-1.5 transition-colors"
                    >
                      <ArrowLeftRight className="w-3.5 h-3.5 text-[#C84B1B]" />
                      <span>Đổi sang vai trò khác khi cần</span>
                    </button>
                  </div>
                ) : (
                  <div className="divide-y divide-[#EFEAE2] bg-white rounded-2xl border border-[#E6DDD0] overflow-hidden">
                    {ROLE_LIST.map((item) => {
                      const Icon = item.icon;
                      const isCurrent = effectiveRole === item.id;
                      const isAdminLocked =
                        appMode === 'real' && item.id === 'admin' && !isVerifiedAdmin;
                      return (
                        <button
                          key={item.id}
                          type="button"
                          disabled={switchingRole !== null}
                          onClick={() => void handleRoleSwitch(item.id)}
                          className={`w-full min-h-[56px] px-3.5 py-2.5 flex items-center justify-between gap-3 text-left transition-colors ${
                            isCurrent
                              ? 'bg-[#FAF5ED]'
                              : isAdminLocked
                                ? 'bg-[#F8F5EE] opacity-80 hover:bg-[#F3EFE6]'
                                : 'hover:bg-[#FAF9F6]'
                          }`}
                        >
                          <div className="flex items-center gap-3 min-w-0">
                            <Icon
                              className={`w-4 h-4 shrink-0 ${
                                isCurrent ? 'text-[#C84B1B]' : 'text-[#615A52]'
                              }`}
                            />
                            <div className="min-w-0">
                              <p className="text-xs font-extrabold text-[#231F1C] truncate">
                                {item.label}
                              </p>
                              <p className="text-[11px] text-[#615A52] truncate">
                                {isAdminLocked
                                  ? 'Chỉ tài khoản Quản trị được cấp quyền'
                                  : item.sub}
                              </p>
                            </div>
                          </div>
                          {isCurrent ? (
                            <Check className="w-4 h-4 text-[#2E7D32] shrink-0" />
                          ) : isAdminLocked ? (
                            <Lock className="w-4 h-4 text-[#8B7355] shrink-0" />
                          ) : (
                            <ChevronRight className="w-4 h-4 text-[#9C9489] shrink-0" />
                          )}
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>

              {/* Display Mode Switcher (Phone Frame vs Full-Screen Desktop Workspace) */}
              {canUseDesktopLayout && (
                <div className="space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <p className="text-xs font-extrabold text-[#615A52]">
                      Giao diện hiển thị
                    </p>
                    <span className="text-[11px] font-semibold text-[#8B7355]">
                      Tự ghi nhớ trên thiết bị này
                    </span>
                  </div>
                  <div className="grid grid-cols-2 gap-2.5">
                    <button
                      type="button"
                      onClick={() => {
                        if (viewLayout !== 'phone') {
                          setViewLayout('phone');
                        }
                      }}
                      className={`p-3 rounded-2xl border text-left transition-colors flex flex-col gap-1.5 ${
                        viewLayout === 'phone'
                          ? 'bg-[#231F1C] border-[#231F1C] text-[#FFFDFA]'
                          : 'bg-white hover:bg-[#FAF5ED] border-[#E6DDD0] text-[#231F1C]'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <Smartphone
                          className={`w-4 h-4 ${
                            viewLayout === 'phone' ? 'text-[#F5C689]' : 'text-[#B85A32]'
                          }`}
                        />
                        {viewLayout === 'phone' && (
                          <Check className="w-3.5 h-3.5 text-[#F5C689]" />
                        )}
                      </div>
                      <p className="text-xs font-extrabold leading-tight">
                        Khung Điện thoại
                      </p>
                      <p
                        className={`text-[11px] leading-snug ${
                          viewLayout === 'phone' ? 'text-[#DED5C8]' : 'text-[#615A52]'
                        }`}
                      >
                        Mặc định · Mô phỏng di động gọn gàng
                      </p>
                    </button>

                    <button
                      type="button"
                      onClick={() => {
                        if (viewLayout !== 'desktop') {
                          setViewLayout('desktop');
                        }
                      }}
                      className={`p-3 rounded-2xl border text-left transition-colors flex flex-col gap-1.5 ${
                        viewLayout === 'desktop'
                          ? 'bg-[#231F1C] border-[#231F1C] text-[#FFFDFA]'
                          : 'bg-white hover:bg-[#FAF5ED] border-[#E6DDD0] text-[#231F1C]'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <Monitor
                          className={`w-4 h-4 ${
                            viewLayout === 'desktop' ? 'text-[#F5C689]' : 'text-[#B85A32]'
                          }`}
                        />
                        {viewLayout === 'desktop' && (
                          <Check className="w-3.5 h-3.5 text-[#F5C689]" />
                        )}
                      </div>
                      <p className="text-xs font-extrabold leading-tight">
                        Giao diện Máy tính
                      </p>
                      <p
                        className={`text-[11px] leading-snug ${
                          viewLayout === 'desktop' ? 'text-[#DED5C8]' : 'text-[#615A52]'
                        }`}
                      >
                        Toàn màn hình · Ẩn khung điện thoại
                      </p>
                    </button>
                  </div>
                </div>
              )}

              {/* App Installation & Export Tools */}
              <div className="space-y-2">
                <p className="text-xs font-extrabold text-[#615A52]">Ứng dụng & Tài liệu</p>
                <div className="space-y-2">
                  <PWAInstallButton variant="full" alwaysShowGuideFallback />
                  <button
                    type="button"
                    onClick={() => {
                      onClose();
                      setWordExportOpen(true);
                    }}
                    className="w-full min-h-[46px] px-4 rounded-xl bg-white hover:bg-[#FAF5ED] border border-[#E6DDD0] text-xs font-bold text-[#231F1C] flex items-center justify-between gap-2"
                  >
                    <span className="flex items-center gap-2">
                      <FileText className="w-4 h-4 text-[#B08347]" />
                      <span>Xuất hồ sơ chức năng dạng Word (.docx)</span>
                    </span>
                    <ChevronRight className="w-4 h-4 text-[#9C9489]" />
                  </button>
                </div>
              </div>

              {/* Privacy, Mode & Account Actions */}
              <div className="space-y-2">
                <p className="text-xs font-extrabold text-[#615A52]">
                  Quyền riêng tư & Phiên làm việc
                </p>
                <div className="divide-y divide-[#EFEAE2] bg-white rounded-2xl border border-[#E6DDD0] overflow-hidden">
                  <button
                    type="button"
                    onClick={() => setShowPrivacy(true)}
                    className="w-full min-h-[48px] px-3.5 flex items-center justify-between text-xs font-bold text-[#231F1C] hover:bg-[#FAF9F6]"
                  >
                    <span className="flex items-center gap-2.5">
                      <Shield className="w-4 h-4 text-[#2E7D32]" />
                      <span>Chính sách Bảo mật & Quyền riêng tư</span>
                    </span>
                    <ChevronRight className="w-4 h-4 text-[#9C9489]" />
                  </button>

                  {appMode === 'real' ? (
                    <button
                      type="button"
                      onClick={() => {
                        enterDemoMode();
                        onClose();
                      }}
                      className="w-full min-h-[48px] px-3.5 flex items-center justify-between text-xs font-bold text-[#231F1C] hover:bg-[#FAF9F6]"
                    >
                      <span className="flex items-center gap-2.5">
                        <ArrowLeftRight className="w-4 h-4 text-[#B08347]" />
                        <span>Xem thử chế độ Demo riêng (không ảnh hưởng tài khoản)</span>
                      </span>
                      <ChevronRight className="w-4 h-4 text-[#9C9489]" />
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={() => {
                        exitDemoMode();
                        onClose();
                      }}
                      className="w-full min-h-[48px] px-3.5 flex items-center justify-between text-xs font-bold text-[#231F1C] hover:bg-[#FAF9F6]"
                    >
                      <span className="flex items-center gap-2.5">
                        <ArrowLeftRight className="w-4 h-4 text-[#C84B1B]" />
                        <span>Thoát Demo · Quay về tài khoản độc lập</span>
                      </span>
                      <ChevronRight className="w-4 h-4 text-[#9C9489]" />
                    </button>
                  )}

                  {appMode === 'real' && (
                    <button
                      type="button"
                      disabled={seedingSample}
                      onClick={async () => {
                        setSeedingSample(true);
                        try {
                          const ok = await seedRealAccountWithSampleData();
                          if (ok) onClose();
                        } finally {
                          setSeedingSample(false);
                        }
                      }}
                      className="w-full min-h-[48px] px-3.5 flex items-center justify-between text-xs font-bold text-[#231F1C] hover:bg-[#FAF9F6] disabled:opacity-60"
                    >
                      <span className="flex items-center gap-2.5">
                        {seedingSample ? (
                          <Loader2 className="w-4 h-4 animate-spin text-[#B85A32]" />
                        ) : (
                          <Database className="w-4 h-4 text-[#3D6B59]" />
                        )}
                        <span>
                          {seedingSample
                            ? 'Đang nạp bộ dữ liệu khởi đầu...'
                            : 'Nạp bộ dữ liệu khởi đầu mẫu (Cloud Firestore)'}
                        </span>
                      </span>
                      <ChevronRight className="w-4 h-4 text-[#9C9489]" />
                    </button>
                  )}

                  <button
                    type="button"
                    onClick={() => {
                      resetDemo();
                      onClose();
                    }}
                    className="w-full min-h-[48px] px-3.5 flex items-center justify-between text-xs font-bold text-[#615A52] hover:bg-[#FAF9F6]"
                  >
                    <span className="flex items-center gap-2.5">
                      <RotateCcw className="w-4 h-4" />
                      <span>
                        {appMode === 'real'
                          ? 'Xóa toàn bộ dữ liệu tài khoản (về trống)'
                          : 'Đặt lại dữ liệu mẫu Demo'}
                      </span>
                    </span>
                    <ChevronRight className="w-4 h-4 text-[#9C9489]" />
                  </button>
                </div>
              </div>

              {user && (
                <button
                  type="button"
                  onClick={async () => {
                    onClose();
                    await signOut();
                  }}
                  className="w-full min-h-[48px] rounded-xl bg-[#FDF2F2] hover:bg-[#FBE4E4] border border-[#D32F2F]/25 text-[#D32F2F] text-xs font-extrabold flex items-center justify-center gap-2"
                >
                  <LogOut className="w-4 h-4" />
                  <span>Đăng xuất tài khoản Google</span>
                </button>
              )}
            </>
          )}
        </div>
    </AnimatedBottomSheet>
  );
};
