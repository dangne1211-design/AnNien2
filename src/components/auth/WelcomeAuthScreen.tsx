import React, { useState } from 'react';
import { motion } from 'motion/react';
import {
  ArrowRight,
  ChevronRight,
  Loader2,
  Lock,
  LogIn,
  LogOut,
  ShieldCheck,
} from 'lucide-react';
import { useAnNhien } from '../../context/AnNhienContext';
import { useAuth } from '../../context/AuthContext';
import { ASSETS } from '../../data/initialData';
import { UserRole } from '../../types/annhien';
import { SafeImage } from '../SafeImage';
import {
  BrandLogoMark,
  EASE_SMOOTH,
  SPRING_GENTLE,
  StaggerGroup,
  StaggerItem,
} from '../shared/AnNienMotion';
import { PWAInstallButton } from '../shared/PWAInstallButton';

interface WelcomeAuthScreenProps {
  mode: 'login' | 'onboarding' | 'admin_gate';
  onEnterDemo: () => void;
  onSelectRole: (role: UserRole) => Promise<void>;
  onOpenAdminPin: () => void;
}

const ONBOARDING_ROLES: Array<{
  id: UserRole;
  index: string;
  title: string;
  desc: string;
  requiresPin?: boolean;
}> = [
  {
    id: 'senior',
    index: '01',
    title: 'Người cao tuổi',
    desc: 'Chữ lớn dễ đọc, hộp thuốc 4 buổi, Locket giọng nói hai chiều và gọi SOS 3 giây.',
  },
  {
    id: 'family',
    index: '02',
    title: 'Con cháu (Gia đình)',
    desc: 'Theo dõi sức khỏe từ xa, đồng bộ khay thuốc, đặt bạn đồng hành và thanh toán VietQR.',
  },
  {
    id: 'volunteer',
    index: '03',
    title: 'Cộng tác viên Sinh viên',
    desc: 'Nhận mọi ca bình đẳng, tích giờ công ích, Check-in GPS và lộ trình 5 hạng thù lao.',
  },
  {
    id: 'admin',
    index: '04',
    title: 'Quản trị viên (Admin)',
    desc: 'Đối soát tài chính VietQR, duyệt chi CTV, Lá chắn Đánh giá và trung tâm SOS.',
  },
];

export const WelcomeAuthScreen: React.FC<WelcomeAuthScreenProps> = ({
  mode,
  onEnterDemo,
  onSelectRole,
  onOpenAdminPin,
}) => {
  const { user, authError, signInWithGoogle, signOut } = useAuth();
  const { isDesktopLayout } = useAnNhien();
  const [signingIn, setSigningIn] = useState(false);
  const [savingRole, setSavingRole] = useState<UserRole | null>(null);

  const handleGoogleSignIn = async () => {
    setSigningIn(true);
    try {
      await signInWithGoogle();
    } finally {
      setSigningIn(false);
    }
  };

  const handleRolePick = async (role: UserRole) => {
    setSavingRole(role);
    try {
      await onSelectRole(role);
    } finally {
      setSavingRole(null);
    }
  };

  if (mode === 'admin_gate') {
    return (
      <div className="h-full flex flex-col justify-between bg-[#F6F2EA] px-5 py-6 overflow-y-auto no-scrollbar">
        <StaggerGroup
          className={`space-y-6 pt-2 ${isDesktopLayout ? 'max-w-[540px] mx-auto w-full my-auto' : ''}`}
        >
          <StaggerItem className="flex items-center justify-between gap-2 pb-3.5 border-b border-[#E5DDD0]">
            <div className="flex items-center gap-2.5 min-w-0">
              <BrandLogoMark size="sm" surface="light" alt="Logo An Niên" />
              <span className="font-editorial text-xl font-semibold text-[#1F1C19]">
                An Niên
              </span>
            </div>
            <button
              type="button"
              onClick={signOut}
              className="min-h-[38px] px-3 rounded-xl border border-[#DDD4C6] bg-[#FFFDFA] hover:bg-[#EFE9DF] text-xs font-semibold text-[#1F1C19] flex items-center gap-1.5 whitespace-nowrap"
            >
              <LogOut className="w-3.5 h-3.5 stroke-[1.75]" />
              <span>Đăng xuất</span>
            </button>
          </StaggerItem>

          <StaggerItem>
            <figure className="relative aspect-[16/9] w-full rounded-[20px] overflow-hidden border border-[#E5DDD0]">
              <SafeImage
                src={ASSETS.morningTea}
                alt="Không gian sáng bình yên của An Niên"
                className="w-full h-full object-cover"
              />
            </figure>
          </StaggerItem>

          <StaggerItem className="bg-[#FFFDFA] rounded-[20px] border border-[#E5DDD0] p-5 space-y-3.5">
            <div className="flex items-center gap-2 text-xs font-semibold text-[#8B7355]">
              <Lock className="w-3.5 h-3.5 stroke-[1.75]" />
              <span>Xác thực bảo mật hai lớp</span>
            </div>
            <h1 className="font-editorial text-[22px] font-semibold text-[#1F1C19] leading-snug">
              Khu vực Quản trị viên
            </h1>
            <p className="text-[13px] text-[#5A534B] leading-relaxed">
              Tài khoản <strong className="text-[#1F1C19]">{user?.email}</strong> đang giữ quyền Quản trị. Vui lòng nhập mã PIN 6 chữ số để mở khóa phiên làm việc hôm nay.
            </p>
            <button
              type="button"
              onClick={onOpenAdminPin}
              className="w-full min-h-[48px] rounded-xl bg-[#1F1C19] hover:bg-[#35302B] text-[#FFFDFA] text-sm font-semibold flex items-center justify-center gap-2"
            >
              <ShieldCheck className="w-4 h-4 text-[#D8B986] stroke-[1.75]" />
              <span>Nhập mã PIN Quản trị</span>
            </button>
          </StaggerItem>

          <StaggerItem className="space-y-2.5 pt-1">
            <p className="text-xs font-medium text-[#5A534B]">
              Hoặc chuyển sang vai trò người dùng khác
            </p>
            <div className="grid grid-cols-3 gap-2">
              {(['senior', 'family', 'volunteer'] as const).map((r) => (
                <button
                  key={r}
                  type="button"
                  disabled={savingRole !== null}
                  onClick={() => void handleRolePick(r)}
                  className="min-h-[44px] rounded-xl bg-[#FFFDFA] border border-[#E5DDD0] text-xs font-semibold text-[#1F1C19] hover:bg-[#EFE9DF] whitespace-nowrap"
                >
                  {r === 'senior' ? 'Người cao tuổi' : r === 'family' ? 'Con cháu' : 'CTV'}
                </button>
              ))}
            </div>
          </StaggerItem>
        </StaggerGroup>

        <p className="text-[11px] text-center text-[#786F65] pt-5">
          Mã PIN được xác thực hoàn toàn trên máy chủ bảo mật An Niên
        </p>
      </div>
    );
  }

  if (mode === 'onboarding') {
    return (
      <div className="h-full flex flex-col bg-[#F6F2EA] overflow-y-auto no-scrollbar px-5 py-6">
        <StaggerGroup
          className={`flex flex-col flex-1 ${
            isDesktopLayout ? 'max-w-[940px] w-full mx-auto justify-center py-6' : ''
          }`}
          staggerDelay={0.045}
        >
          <StaggerItem className="flex items-center justify-between gap-2 pb-4 border-b border-[#E5DDD0]">
            <div className="flex items-center gap-2.5 min-w-0">
              <div className="w-9 h-9 rounded-full overflow-hidden border border-[#DDD4C6] shrink-0">
                <SafeImage
                  src={user?.photoURL || ''}
                  alt={user?.displayName || 'Người dùng'}
                  className="w-full h-full object-cover"
                />
              </div>
              <div className="min-w-0">
                <p className="text-[11px] font-medium text-[#8B7355] truncate">
                  Xin chào, {user?.displayName || 'bạn'}
                </p>
                <p className="text-xs font-semibold text-[#1F1C19] truncate">
                  {user?.email}
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={signOut}
              className="min-h-[38px] px-3 rounded-xl bg-[#FFFDFA] hover:bg-[#EFE9DF] border border-[#E5DDD0] text-[11px] font-semibold text-[#1F1C19] flex items-center gap-1.5 shrink-0 whitespace-nowrap"
            >
              <LogOut className="w-3.5 h-3.5 stroke-[1.75]" />
              <span>Đăng xuất</span>
            </button>
          </StaggerItem>

          <StaggerItem className={isDesktopLayout ? 'py-7 space-y-2 max-w-[680px]' : 'py-5 space-y-1.5'}>
            <p className="text-[11px] font-semibold tracking-[0.06em] uppercase text-[#8B7355]">
              Tài khoản độc lập · Không bắt buộc liên kết
            </p>
            <h1
              className={`font-editorial font-semibold text-[#1F1C19] leading-snug ${
                isDesktopLayout ? 'text-[32px]' : 'text-[24px]'
              }`}
            >
              Bạn sử dụng An Niên với vai trò nào?
            </h1>
            <p className="text-[13px] text-[#5A534B] leading-relaxed">
              Tài khoản Google này hoạt động hoàn toàn độc lập ngay sau khi chọn vai trò, không bắt buộc liên kết với người dùng khác lúc khởi tạo. Bạn có thể tự kết nối gia đình hoặc đổi vai trò bất cứ lúc nào.
            </p>
          </StaggerItem>

          {isDesktopLayout ? (
            <div className="grid grid-cols-2 gap-4">
              {ONBOARDING_ROLES.map((item) => {
                const isBusy = savingRole === item.id;
                return (
                  <StaggerItem key={item.id}>
                    <motion.button
                      type="button"
                      disabled={savingRole !== null}
                      whileHover={{ y: -2 }}
                      whileTap={{ scale: 0.99 }}
                      transition={{ duration: 0.14, ease: EASE_SMOOTH }}
                      onClick={() => void handleRolePick(item.id)}
                      className="w-full h-full min-h-[122px] text-left p-5 rounded-[22px] bg-[#FFFDFA] hover:bg-[#FAF5ED] border border-[#E5DDD0] hover:border-[#C8B89F] flex items-start gap-4 transition-colors"
                    >
                      <span className="font-editorial text-2xl font-semibold text-[#A6834B] w-9 shrink-0 tabular-nums leading-none pt-0.5">
                        {isBusy ? (
                          <Loader2 className="w-5 h-5 animate-spin text-[#B85A32]" />
                        ) : (
                          item.index
                        )}
                      </span>
                      <div className="flex-1 min-w-0">
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-[16px] font-bold text-[#1F1C19] truncate">
                            {item.title}
                          </span>
                          <ChevronRight className="w-4 h-4 text-[#9C9286] shrink-0 stroke-[1.75]" />
                        </div>
                        <p className="text-[13px] text-[#5A534B] leading-relaxed mt-1.5">
                          {item.desc}
                        </p>
                      </div>
                    </motion.button>
                  </StaggerItem>
                );
              })}
            </div>
          ) : (
            <div className="bg-[#FFFDFA] rounded-[20px] border border-[#E5DDD0] divide-y divide-[#ECE5D8] overflow-hidden">
              {ONBOARDING_ROLES.map((item) => {
                const isBusy = savingRole === item.id;
                return (
                  <StaggerItem key={item.id}>
                    <motion.button
                      type="button"
                      disabled={savingRole !== null}
                      whileTap={{ scale: 0.99 }}
                      transition={{ duration: 0.14, ease: EASE_SMOOTH }}
                      onClick={() => void handleRolePick(item.id)}
                      className="w-full min-h-[76px] text-left px-4 py-3.5 hover:bg-[#FAF6EE] flex items-center gap-3.5 transition-colors"
                    >
                      <span className="font-editorial text-lg font-semibold text-[#A6834B] w-7 shrink-0 tabular-nums">
                        {isBusy ? (
                          <Loader2 className="w-4 h-4 animate-spin text-[#B85A32]" />
                        ) : (
                          item.index
                        )}
                      </span>
                      <div className="flex-1 min-w-0">
                        <div className="flex items-center gap-1.5">
                          <span className="text-[14px] font-semibold text-[#1F1C19] truncate">
                            {item.title}
                          </span>
                          {item.requiresPin && (
                            <Lock className="w-3.5 h-3.5 text-[#8B7355] shrink-0 stroke-[1.75]" />
                          )}
                        </div>
                        <p className="text-[12px] text-[#5A534B] leading-relaxed mt-0.5">
                          {item.desc}
                        </p>
                      </div>
                      <ChevronRight className="w-4 h-4 text-[#9C9286] shrink-0 stroke-[1.75]" />
                    </motion.button>
                  </StaggerItem>
                );
              })}
            </div>
          )}

          <StaggerItem>
            <p className="text-[12px] text-center text-[#786F65] pt-6">
              Dữ liệu tài khoản này hoàn toàn tách biệt với chế độ Xem thử Demo và các tài khoản khác.
            </p>
          </StaggerItem>
        </StaggerGroup>
      </div>
    );
  }

  // Dedicated Desktop Split Editorial Cover Page — Balanced & Eye-Soothing
  if (isDesktopLayout) {
    return (
      <div className="h-full w-full bg-gradient-to-b from-[#F4EFE6] to-[#EFE8DC] overflow-y-auto px-6 lg:px-10 py-6 flex flex-col">
        <StaggerGroup
          className="my-auto mx-auto w-full max-w-[1040px] grid grid-cols-12 gap-7 lg:gap-8 items-stretch"
          staggerDelay={0.05}
        >
          {/* Left Column (7 cols): Balanced Documentary Photo & Editorial Principles */}
          <div className="col-span-7 flex flex-col justify-between gap-5">
            <StaggerItem>
              <figure className="relative aspect-[16/9] max-h-[295px] w-full rounded-[22px] overflow-hidden border border-[#E3D9CA] bg-[#E9E1D5]">
                <SafeImage
                  src="photo://companion-walk"
                  alt="Ông Sơn đi dạo buổi sáng cùng bạn đồng hành sinh viên tại công viên TP.HCM"
                  className="w-full h-full object-cover"
                />
                <figcaption className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-[#1F1C19]/68 via-[#1F1C19]/20 to-transparent px-5 pt-10 pb-3.5 text-[12.5px] font-medium text-[#FAF6EE]/95">
                  Buổi sáng đi dạo công viên cùng bạn đồng hành sinh viên · TP. Hồ Chí Minh
                </figcaption>
              </figure>
            </StaggerItem>

            <StaggerItem className="space-y-2 px-0.5">
              <h1 className="font-editorial text-[30px] xl:text-[34px] font-semibold tracking-[-0.015em] text-[#2B2622] leading-[1.22]">
                Bạn đồng hành tuổi vàng, an yên mỗi ngày.
              </h1>
              <p className="text-[13.5px] text-[#635B52] leading-[1.65] max-w-[580px]">
                Kết nối sinh viên xác minh danh tính đến trò chuyện, nhắc thuốc và chăm sóc tinh thần cho Ông Bà, minh bạch từng giờ tới gia đình.
              </p>
            </StaggerItem>

            <StaggerItem className="grid grid-cols-2 gap-4 p-4 rounded-[20px] bg-[#FAF6EE]/85 border border-[#E5DBCC]">
              <div className="flex items-baseline gap-2.5">
                <span className="font-editorial text-sm font-semibold text-[#9E7B46] tabular-nums shrink-0">
                  01
                </span>
                <div className="min-w-0">
                  <p className="text-[12.5px] font-semibold text-[#2B2622] leading-snug">
                    Ưu đãi đồng hành mỗi tuần · Bảo hiểm hai chiều
                  </p>
                  <p className="text-[11.5px] text-[#6B6258] mt-1 leading-relaxed">
                    An Niên tài trợ bảo hiểm chuyến đi, đối soát minh bạch qua VietQR.
                  </p>
                </div>
              </div>
              <div className="flex items-baseline gap-2.5 border-l border-[#EAE0D2] pl-4">
                <span className="font-editorial text-sm font-semibold text-[#456F5D] tabular-nums shrink-0">
                  02
                </span>
                <div className="min-w-0">
                  <p className="text-[12.5px] font-semibold text-[#2B2622] leading-snug">
                    Sinh viên xác minh 100% · GPS &amp; SOS 3 giây
                  </p>
                  <p className="text-[11.5px] text-[#6B6258] mt-1 leading-relaxed">
                    Hộp thuốc trực quan 4 buổi đồng bộ trực tiếp sang máy Con cháu.
                  </p>
                </div>
              </div>
            </StaggerItem>
          </div>

          {/* Right Column (5 cols): Flush-Aligned, Gentle Sign-In Card */}
          <StaggerItem className="col-span-5 flex">
            <div className="w-full h-full bg-[#FCF9F3] rounded-[24px] border border-[#E5DBCC] p-7 flex flex-col justify-between gap-5 shadow-[0_14px_36px_-22px_rgba(43,38,34,0.14)]">
              <div className="space-y-5">
                <div className="flex items-center justify-between pb-4 border-b border-[#EDE4D7]">
                  <div className="flex items-center gap-3">
                    <BrandLogoMark size="md" surface="light" alt="Logo An Niên" />
                    <div>
                      <p className="font-editorial text-[22px] font-semibold text-[#2B2622] leading-none">
                        An Niên
                      </p>
                      <p className="text-xs text-[#7A7065] mt-1">
                        Không gian web cho máy tính
                      </p>
                    </div>
                  </div>
                  <span className="text-[11px] font-semibold text-[#8E7B62]">
                    TP.HCM
                  </span>
                </div>

                <div className="space-y-1.5">
                  <h2 className="text-[17px] font-bold text-[#2B2622]">
                    Đăng nhập tài khoản độc lập
                  </h2>
                  <p className="text-[12.5px] text-[#635B52] leading-relaxed">
                    Mỗi tài khoản Google tự chọn 1 vai trò riêng (Ông/Bà, Con cháu, CTV hoặc Quản trị), không bắt buộc liên kết ngay khi bắt đầu.
                  </p>
                </div>

                {authError && (
                  <motion.p
                    initial={{ opacity: 0, y: -4 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ duration: 0.2, ease: EASE_SMOOTH }}
                    className="text-xs font-medium text-[#A9322E] bg-[#FAF0EE] border border-[#C96B67]/30 rounded-xl px-3.5 py-2.5 text-center"
                  >
                    {authError}
                  </motion.p>
                )}

                <div className="space-y-2.5 pt-1">
                  <motion.button
                    type="button"
                    disabled={signingIn}
                    whileTap={{ scale: 0.985 }}
                    transition={SPRING_GENTLE}
                    onClick={handleGoogleSignIn}
                    className="w-full min-h-[50px] rounded-2xl bg-[#2F2A25] hover:bg-[#3F3933] disabled:opacity-60 text-[#FCF9F3] text-[13.5px] font-semibold flex items-center justify-center gap-2.5 shadow-[0_8px_20px_-12px_rgba(47,42,37,0.38)] transition-colors whitespace-nowrap"
                  >
                    {signingIn ? (
                      <>
                        <Loader2 className="w-4 h-4 animate-spin text-[#DFC394]" />
                        <span>Đang mở đăng nhập Google...</span>
                      </>
                    ) : (
                      <>
                        <LogIn className="w-4 h-4 text-[#DFC394] stroke-[1.75]" />
                        <span>Đăng nhập bằng Google</span>
                      </>
                    )}
                  </motion.button>

                  <button
                    type="button"
                    onClick={onEnterDemo}
                    className="w-full min-h-[46px] rounded-2xl bg-[#F4EDE2] hover:bg-[#ECE2D3] border border-[#DFD4C4] text-[#2F2A25] text-[13px] font-semibold flex items-center justify-center gap-2 transition-colors whitespace-nowrap"
                  >
                    <span>Xem thử Demo (4 vai trò dữ liệu mẫu)</span>
                    <ArrowRight className="w-4 h-4 text-[#A95734] stroke-[2]" />
                  </button>
                </div>
              </div>

              <div className="pt-4 border-t border-[#EDE4D7]">
                <PWAInstallButton variant="full" alwaysShowGuideFallback />
              </div>
            </div>
          </StaggerItem>
        </StaggerGroup>
      </div>
    );
  }

  // Default Mobile / Phone Frame: mode === 'login' — Baoyu Warm Editorial Cover Page
  return (
    <div className="h-full flex flex-col justify-between bg-[#F6F2EA] px-5 py-5 overflow-y-auto no-scrollbar">
      <StaggerGroup className="space-y-5" staggerDelay={0.05}>
        {/* Editorial Masthead */}
        <StaggerItem className="flex items-center justify-between pb-3 border-b border-[#E5DDD0]">
          <div className="flex items-center gap-2.5">
            <BrandLogoMark size="xs" surface="light" alt="Logo An Niên" />
            <span className="font-editorial text-xl font-semibold tracking-tight text-[#1F1C19]">
              An Niên
            </span>
          </div>
          <span className="text-[11px] font-medium text-[#7A7065]">
            TP. Hồ Chí Minh
          </span>
        </StaggerItem>

        {/* Authentic Documentary Photography Hero */}
        <StaggerItem>
          <figure className="relative aspect-[4/3] w-full rounded-[22px] overflow-hidden border border-[#E5DDD0] bg-[#EAE3D8]">
            <SafeImage
              src="photo://companion-walk"
              alt="Ông Sơn đi dạo buổi sáng cùng bạn đồng hành sinh viên tại công viên TP.HCM"
              className="w-full h-full object-cover"
            />
            <figcaption className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/70 via-black/25 to-transparent px-4 pt-8 pb-3 text-[12px] font-medium text-white/95">
              Buổi sáng đi dạo công viên cùng bạn đồng hành sinh viên · Quận 3
            </figcaption>
          </figure>
        </StaggerItem>

        {/* Refined Editorial Headline & Subhead */}
        <StaggerItem className="space-y-2 px-0.5">
          <h1 className="font-editorial text-[26px] font-semibold tracking-[-0.015em] text-[#1F1C19] leading-[1.24]">
            Bạn đồng hành tuổi vàng, an yên mỗi ngày.
          </h1>
          <p className="text-[13px] text-[#5A534B] leading-[1.6]">
            Kết nối sinh viên xác minh danh tính đến trò chuyện, nhắc thuốc và chăm sóc tinh thần cho Ông Bà, minh bạch từng giờ tới gia đình.
          </p>
        </StaggerItem>

        {/* Quiet Editorial Principles — Hairline Divided, Zero Static Pill Clutter */}
        <StaggerItem>
          <div className="border-t border-b border-[#E5DDD0] divide-y divide-[#EAE2D6]">
            <div className="py-3 flex items-baseline gap-3">
              <span className="font-editorial text-sm font-semibold text-[#A6834B] tabular-nums shrink-0">
                01
              </span>
              <div className="min-w-0">
                <p className="text-[12.5px] font-semibold text-[#1F1C19]">
                  Ưu đãi đồng hành mỗi tuần · Bảo hiểm mini hai chiều
                </p>
                <p className="text-[11.5px] text-[#5A534B] mt-0.5 leading-relaxed">
                  An Niên tài trợ bảo hiểm chuyến đi, đối soát không tiền mặt qua VietQR.
                </p>
              </div>
            </div>
            <div className="py-3 flex items-baseline gap-3">
              <span className="font-editorial text-sm font-semibold text-[#3D6B59] tabular-nums shrink-0">
                02
              </span>
              <div className="min-w-0">
                <p className="text-[12.5px] font-semibold text-[#1F1C19]">
                  Sinh viên xác minh 100% · Check-in GPS &amp; SOS 3 giây
                </p>
                <p className="text-[11.5px] text-[#5A534B] mt-0.5 leading-relaxed">
                  Hộp thuốc trực quan 4 buổi đồng bộ trực tiếp sang máy Con cháu.
                </p>
              </div>
            </div>
          </div>
        </StaggerItem>

        {authError && (
          <motion.p
            initial={{ opacity: 0, y: -4 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.2, ease: EASE_SMOOTH }}
            className="text-xs font-medium text-[#B92B27] bg-[#FBF0EF] border border-[#B92B27]/25 rounded-xl px-3.5 py-2.5 text-center"
          >
            {authError}
          </motion.p>
        )}

        {/* Primary CTA: Real User Sign In */}
        <StaggerItem className="space-y-2.5">
          <motion.button
            type="button"
            disabled={signingIn}
            whileTap={{ scale: 0.985 }}
            transition={SPRING_GENTLE}
            onClick={handleGoogleSignIn}
            className="w-full min-h-[50px] rounded-2xl bg-[#1F1C19] hover:bg-[#342F2A] disabled:opacity-60 text-[#FFFDFA] text-[13.5px] font-semibold flex items-center justify-center gap-2.5 shadow-[0_8px_20px_-10px_rgba(31,28,25,0.45)] whitespace-nowrap"
          >
            {signingIn ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin text-[#D8B986]" />
                <span>Đang mở đăng nhập Google...</span>
              </>
            ) : (
              <>
                <LogIn className="w-4 h-4 text-[#D8B986] stroke-[1.75]" />
                <span>Đăng nhập bằng Google</span>
              </>
            )}
          </motion.button>

          <button
            type="button"
            onClick={onEnterDemo}
            className="w-full min-h-[46px] rounded-2xl bg-[#FFFDFA] hover:bg-[#EFE9DF] border border-[#DDD4C6] text-[#1F1C19] text-[12.5px] font-semibold flex items-center justify-center gap-2 transition-colors whitespace-nowrap"
          >
            <span>Xem thử Demo (dữ liệu mẫu riêng)</span>
            <ArrowRight className="w-3.5 h-3.5 text-[#B85A32] stroke-[2]" />
          </button>
        </StaggerItem>
      </StaggerGroup>

      {/* Quiet Bottom Utility: PWA Install */}
      <motion.div
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        transition={{ duration: 0.25, delay: 0.16, ease: EASE_SMOOTH }}
        className="pt-4 mt-4 border-t border-[#E5DDD0]"
      >
        <PWAInstallButton variant="full" alwaysShowGuideFallback />
      </motion.div>
    </div>
  );
};
