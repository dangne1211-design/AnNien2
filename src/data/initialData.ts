import type {
  CompanionProfile,
  CompanionShift,
  LocketPost,
  MedicalID,
  MedicationSlot,
  PaymentTransaction,
  PayoutRequest,
  Reminder,
  SeniorDisplaySettings,
  SessionDurationHours,
  ShiftReport,
  SleepTrackerState,
  VolunteerProfile,
} from '../types/annhien';
import { evaluateCtvTier, type CtvTierEvaluation } from '../lib/ctvTiers';

export const ASSETS = {
  logo: '/assets/aistudio/Screenshot_2026-11-21_112323_670299d3.png',
  avatarElder: 'photo://avatar-elder',
  avatarBuu: 'photo://avatar-buu',
  avatarAn: 'photo://avatar-an',
  companionMinhAnh: 'photo://companion-minh-anh',
  companionQuocBao: 'photo://companion-quoc-bao',
  companionThaoVy: 'photo://companion-thao-vy',
  morningTea: 'photo://morning-tea',
  companionWalk: 'photo://companion-walk',
} as const;

export const ALLOWED_SESSION_DURATIONS: readonly SessionDurationHours[] = [1, 2, 3];

export const PRICING_CONFIG = {
  hourlyRate: 120_000,
  sessionHours: 2 as SessionDurationHours,
  sessionServicePrice: 240_000, // 120.000đ × 2 giờ (mặc định)
  platformCommissionRate: 0.52, // Mức khởi điểm Hạng Bạc của CTV mẫu (52% nền tảng / 48% CTV; dải 5 hạng: Đồng 60% → Kim Cương 30%)
  platformCommissionPerHour: 62_400, // 52% × 120.000đ (Hạng Bạc)
  platformCommissionPerSession: 124_800, // 52% × 240.000đ (buổi 2h Hạng Bạc)
  companionHourlyRate: 57_600, // 48% × 120.000đ (Hạng Bạc; dải 5 hạng: 48.000đ → 84.000đ/giờ)
  companionPayoutPerSession: 115_200, // 48% × 240.000đ (buổi 2h Hạng Bạc)
  miniInsuranceFeePerSession: 2_000, // +2.000đ/buổi bảo hiểm mini an toàn
  familyTotalPerSession: 242_000, // 240.000đ + 2.000đ bảo hiểm mini (buổi 2h mặc định)
  weeklyFreeSeniorHours: 2, // Ưu đãi 2 giờ miễn phí mỗi tuần cho người cao tuổi (0đ)
  weeklyCommunityCtvHours: 3, // 3 giờ đồng hành đầu tiên mỗi tuần của CTV tự động tính công ích miễn phí (tích điểm CTXH)
} as const;

export function normalizeSessionDuration(raw: unknown): SessionDurationHours {
  const num = Number(raw);
  if (num === 1) return 1;
  if (num === 3) return 3;
  return 2;
}

export interface SessionPricingBreakdown {
  durationHours: SessionDurationHours;
  sessionsCount: number;
  totalHours: number;
  platformCommissionRate: number;
  ctvShareRate: number;
  serviceAmountPerSession: number;
  insuranceFeePerSession: number;
  familyTotalPerSession: number;
  platformCommissionPerSession: number;
  companionPayoutPerSession: number;
  serviceAmount: number;
  insuranceAmount: number;
  platformCommission: number;
  companionPayout: number;
  totalAmount: number;
}

export function calculateSessionPricing(
  rawDurationHours: unknown,
  sessionsCount = 1,
  isFreeQuota = false,
  customPlatformCommissionRate?: number
): SessionPricingBreakdown {
  const durationHours = normalizeSessionDuration(rawDurationHours);
  const safeSessions = Math.max(1, Math.round(Number(sessionsCount) || 1));
  const totalHours = durationHours * safeSessions;
  const resolvedCommissionRate =
    typeof customPlatformCommissionRate === 'number' &&
    Number.isFinite(customPlatformCommissionRate)
      ? Math.min(0.7, Math.max(0.15, customPlatformCommissionRate))
      : PRICING_CONFIG.platformCommissionRate;
  const ctvShareRate = Math.round((1 - resolvedCommissionRate) * 100) / 100;

  const serviceAmountPerSession = isFreeQuota
    ? 0
    : PRICING_CONFIG.hourlyRate * durationHours;
  const insuranceFeePerSession = PRICING_CONFIG.miniInsuranceFeePerSession;
  const platformCommissionPerSession = isFreeQuota
    ? 0
    : Math.round(serviceAmountPerSession * resolvedCommissionRate);
  const companionPayoutPerSession = isFreeQuota
    ? 0
    : serviceAmountPerSession - platformCommissionPerSession;
  const familyTotalPerSession = isFreeQuota
    ? 0
    : serviceAmountPerSession + insuranceFeePerSession;

  const serviceAmount = serviceAmountPerSession * safeSessions;
  const insuranceAmount = insuranceFeePerSession * safeSessions;
  const platformCommission = platformCommissionPerSession * safeSessions;
  const companionPayout = companionPayoutPerSession * safeSessions;
  const totalAmount = isFreeQuota ? 0 : serviceAmount + insuranceAmount;

  return {
    durationHours,
    sessionsCount: safeSessions,
    totalHours,
    platformCommissionRate: resolvedCommissionRate,
    ctvShareRate,
    serviceAmountPerSession,
    insuranceFeePerSession,
    familyTotalPerSession,
    platformCommissionPerSession,
    companionPayoutPerSession,
    serviceAmount,
    insuranceAmount,
    platformCommission,
    companionPayout,
    totalAmount,
  };
}

export function getTimeRangesForDuration(durationHours: SessionDurationHours): string[] {
  if (durationHours === 1) {
    return ['08:30 - 09:30', '15:00 - 16:00', '16:30 - 17:30'];
  }
  if (durationHours === 3) {
    return ['08:30 - 11:30', '14:30 - 17:30', '15:30 - 18:30'];
  }
  return ['08:30 - 10:30', '15:00 - 17:00', '16:30 - 18:30'];
}

export const BANK_RECEIVING_ACCOUNT = {
  bankName: 'Vietcombank · CN TP.HCM',
  bankShort: 'VCB',
  accountNumber: '1038 2468 9999',
  accountNumberRaw: '103824689999',
  accountHolder: 'CONG TY TNHH AN NIEN CARE',
} as const;

export const VIETNAM_BANKS = [
  'MB Bank',
  'Vietcombank',
  'Techcombank',
  'BIDV',
  'ACB',
  'TPBank',
  'Ví MoMo',
] as const;

export const CTV_DEFAULT_BANK = {
  bankName: 'MB Bank',
  accountNumber: '0932614209',
  accountHolder: 'NGUYEN MINH ANH',
} as const;

export const VOLUNTEER_BASE_COMPLETED_EARNINGS = 806_400; // 7 buổi 2h lịch sử ở Hạng Bạc (7 × 115.200đ)

export const MEDICAL_ID_ONG_BA: MedicalID = {
  fullName: 'Ông Mai Thái Sơn',
  age: 74,
  bloodType: 'O+',
  conditions: 'Cao huyết áp (đang uống thuốc đều)',
  allergies: 'Không có dị ứng đã ghi nhận',
  emergencyContactName: 'Anh Mai Bửu',
  emergencyContactRelation: 'Con trai ruột',
  emergencyContactPhone: '0908 421 890',
  address: '142/8 Võ Văn Tần, Phường 6, Quận 3, TP.HCM',
};

export const INITIAL_LOCKET_POSTS: LocketPost[] = [
  {
    id: 'locket-1',
    imageUrl: 'photo://locket-pho',
    caption:
      'Bố ơi, hai cha con đang ăn phở trưa nè! Cuối tuần con đưa Ân sang thăm bố, bố nhớ uống thuốc huyết áp đúng giờ nha bố.',
    senderName: 'Anh Bửu',
    senderRelation: 'Con trai',
    senderAvatar: ASSETS.avatarBuu,
    createdAt: '09:15 hôm nay',
  },
  {
    id: 'locket-2',
    imageUrl: 'photo://locket-drawing',
    caption:
      'Ông nội ơi, con mới vẽ bức tranh công viên nhiều hoa lắm! Chủ nhật con mang sang tặng ông nội treo phòng khách nhé.',
    senderName: 'Cháu Ân',
    senderRelation: 'Cháu nội',
    senderAvatar: ASSETS.avatarAn,
    createdAt: 'Hôm qua, 19:40',
    isFavorite: true,
    favoritedAtMs: Date.now() - 3600_000,
    favoritedAtLabel: '19:45 hôm qua',
    favoritedByRole: 'senior',
    favoritedByName: 'Ông Sơn',
  },
];

export const INITIAL_REMINDERS: Reminder[] = [
  {
    id: 'rem-1',
    time: '07:30',
    title: 'Đo huyết áp buổi sáng',
    note: 'Ngồi nghỉ 5 phút trước khi đo',
    category: 'activity',
    completed: true,
    completedAt: '07:38',
    addedBy: 'Anh Bửu',
  },
  {
    id: 'rem-2',
    time: '10:00',
    title: 'Uống thuốc huyết áp',
    note: '1 viên Amlodipin sau khi ăn sáng',
    category: 'medicine',
    completed: false,
    addedBy: 'Anh Bửu',
  },
  {
    id: 'rem-3',
    time: '12:00',
    title: 'Ăn trưa & uống nước ấm',
    note: 'Hâm nóng canh bí đỏ trong tủ lạnh',
    category: 'meal',
    completed: false,
    addedBy: 'Anh Bửu',
  },
  {
    id: 'rem-4',
    time: '17:30',
    title: 'Uống thuốc bổ tim mạch',
    note: '1 viên màu trắng nhỏ',
    category: 'medicine',
    completed: false,
    addedBy: 'Anh Bửu',
  },
];

export const DEFAULT_SENIOR_DISPLAY_SETTINGS: SeniorDisplaySettings = {
  fontScale: 'normal',
  themeMode: 'warm',
  voiceSpeed: 'normal',
};

export const INITIAL_MEDICATION_SLOTS: MedicationSlot[] = [
  {
    id: 'morning',
    label: 'Buổi Sáng',
    time: '07:30',
    taken: true,
    takenAt: '07:42',
    pills: [
      {
        id: 'pill-m1',
        name: 'Amlodipin 5mg (Huyết áp)',
        dosage: '1 viên',
        timingNote: 'Sau ăn sáng 15 phút',
        shape: 'round',
        color: 'white',
      },
      {
        id: 'pill-m2',
        name: 'Dầu cá Omega-3 tim mạch',
        dosage: '1 viên',
        timingNote: 'Uống cùng nước ấm',
        shape: 'capsule',
        color: 'yellow',
      },
    ],
  },
  {
    id: 'noon',
    label: 'Buổi Trưa',
    time: '12:00',
    taken: false,
    pills: [
      {
        id: 'pill-n1',
        name: 'Vitamin B tổng hợp',
        dosage: '1 viên',
        timingNote: 'Sau ăn trưa 20 phút',
        shape: 'oval',
        color: 'orange',
      },
      {
        id: 'pill-n2',
        name: 'Hoạt huyết dưỡng não',
        dosage: '1 viên',
        timingNote: 'Uống với ly nước ấm',
        shape: 'round',
        color: 'green',
      },
    ],
  },
  {
    id: 'afternoon',
    label: 'Buổi Chiều',
    time: '17:00',
    taken: false,
    pills: [
      {
        id: 'pill-a1',
        name: 'Bổ khớp Glucosamine',
        dosage: '1 viên',
        timingNote: 'Sau bữa ăn nhẹ buổi chiều',
        shape: 'capsule',
        color: 'blue',
      },
    ],
  },
  {
    id: 'evening',
    label: 'Buổi Tối',
    time: '20:30',
    taken: false,
    pills: [
      {
        id: 'pill-e1',
        name: 'Magie B6 hỗ trợ ngủ ngon',
        dosage: '1 viên',
        timingNote: 'Trước khi đi ngủ 30 phút',
        shape: 'round',
        color: 'pink',
      },
    ],
  },
];

export const COMPANION_PROFILES: CompanionProfile[] = [
  {
    id: 'ctv-minh-anh',
    name: 'Nguyễn Minh Anh',
    university: 'ĐH KHXH&NV TP.HCM',
    major: 'Tâm lý học · Năm 3',
    year: 'Năm 3',
    avatar: ASSETS.companionMinhAnh,
    rating: 4.9,
    reviewCount: 38,
    completedShifts: 23,
    totalHours: 46, // Hạng Bạc (52% nền tảng / 48% CTV = 57,6k/h · còn 4h lên Hạng Vàng)
    verifiedDocs: ['CCCD đã xác thực', 'Thẻ sinh viên', 'Chứng chỉ sơ cứu'],
    specialties: ['Trò chuyện', 'Đi dạo công viên', 'Đọc báo & nghe nhạc'],
    bio: 'Kiên nhẫn, lễ phép, thích lắng nghe chuyện xưa và biết chơi cờ tướng cơ bản cùng các cụ.',
    phone: '0932 614 209',
  },
  {
    id: 'ctv-quoc-bao',
    name: 'Trần Quốc Bảo',
    university: 'ĐH Y Dược TP.HCM',
    major: 'Điều dưỡng · Năm 4',
    year: 'Năm 4',
    avatar: ASSETS.companionQuocBao,
    rating: 5.0,
    reviewCount: 64,
    completedShifts: 93,
    totalHours: 186, // Hạng Kim Cương (30% nền tảng / 70% CTV = 84k/h)
    verifiedDocs: ['CCCD đã xác thực', 'Thẻ sinh viên', 'Chứng chỉ sơ cứu'],
    specialties: ['Đi dạo công viên', 'Đi siêu thị', 'Hỗ trợ điện thoại'],
    bio: 'Hiểu tâm lý người lớn tuổi, cẩn thận khi đi cùng cụ ra ngoài và hướng dẫn dùng Zalo rất dễ hiểu.',
    phone: '0918 503 771',
  },
  {
    id: 'ctv-thao-vy',
    name: 'Lê Thảo Vy',
    university: 'ĐH Sư phạm TP.HCM',
    major: 'Giáo dục Đặc biệt · Năm 3',
    year: 'Năm 3',
    avatar: ASSETS.companionThaoVy,
    rating: 4.8,
    reviewCount: 9,
    completedShifts: 8,
    totalHours: 16, // Hạng Đồng (60% nền tảng / 40% CTV = 48k/h · còn 4h lên Hạng Bạc)
    verifiedDocs: ['CCCD đã xác thực', 'Thẻ sinh viên', 'Chứng chỉ sơ cứu'],
    specialties: ['Trò chuyện', 'Đi siêu thị', 'Đọc sách & Chơi cờ'],
    bio: 'Giọng nói nhẹ nhàng, vui vẻ, từng tham gia nhiều chiến dịch chăm sóc tinh thần người cao tuổi.',
    phone: '0974 288 615',
  },
];

export function getCompanionTierEvaluation(
  companionId: string,
  overrideHours?: number,
  overrideRating?: number
): CtvTierEvaluation {
  const comp =
    COMPANION_PROFILES.find((c) => c.id === companionId) ?? COMPANION_PROFILES[0];
  const hours =
    typeof overrideHours === 'number' && Number.isFinite(overrideHours)
      ? overrideHours
      : comp.totalHours;
  const rating =
    typeof overrideRating === 'number' && Number.isFinite(overrideRating)
      ? overrideRating
      : comp.rating;
  return evaluateCtvTier(hours, rating);
}

export const INITIAL_SHIFTS: CompanionShift[] = [
  {
    id: 'shift-ong-ba-today',
    elderName: 'Ông Mai Thái Sơn',
    elderAge: 74,
    district: 'Quận 3, TP.HCM',
    address: '142/8 Võ Văn Tần, P.6, Quận 3',
    dateLabel: 'Hôm nay',
    timeRange: '15:00 - 17:00',
    compensation: PRICING_CONFIG.companionPayoutPerSession,
    activities: ['Trò chuyện', 'Đi dạo công viên Tao Đàn', 'Nghe nhạc Trịnh'],
    notes: 'Ông thích nghe nhạc Trịnh Công Sơn, đi bộ chậm rãi và tránh chỗ nắng gắt. Nhắc ông uống nước ấm sau khi đi dạo.',
    companionId: 'ctv-minh-anh',
    status: 'upcoming',
    shiftType: 'paid',
    isFreeWeeklyQuota: false,
    durationHours: 2,
    packageName: 'Combo 8 buổi/tháng',
    insuranceFee: PRICING_CONFIG.miniInsuranceFeePerSession,
    familyTotalPaid: PRICING_CONFIG.familyTotalPerSession,
    platformCommission: PRICING_CONFIG.platformCommissionPerSession,
    familyPolicyAccepted: true,
    volunteerPolicyAccepted: false,
    paymentStatus: 'verified',
    paymentCode: 'AN26-8412',
  },
  {
    id: 'shift-cong-ich-ba-lan',
    elderName: 'Bà Nguyễn Thị Lan',
    elderAge: 76,
    district: 'Quận 3, TP.HCM',
    address: '88/12 Nguyễn Đình Chiểu, P.6, Quận 3',
    dateLabel: 'Hôm nay',
    timeRange: '17:30 - 18:30',
    compensation: 0,
    activities: ['Trò chuyện', 'Đọc báo & Nghe radio'],
    notes: 'Bà thích trò chuyện chuyện gia đình, nghe đài phát thanh và đọc báo sáng. Nhắc bà uống nước ấm và ngồi ở phòng khách thoáng mát.',
    companionId: 'ctv-minh-anh',
    status: 'available',
    shiftType: 'community',
    isFreeWeeklyQuota: true,
    durationHours: 1,
    packageName: 'Suất ưu đãi 2h miễn phí/tuần',
    insuranceFee: PRICING_CONFIG.miniInsuranceFeePerSession,
    familyTotalPaid: 0,
    platformCommission: 0,
    familyPolicyAccepted: true,
    volunteerPolicyAccepted: false,
    paymentStatus: 'verified',
    paymentCode: 'FREE-WK-01',
  },
  {
    id: 'shift-ba-hoa',
    elderName: 'Bà Trần Thị Hoa',
    elderAge: 71,
    district: 'Quận Phú Nhuận, TP.HCM',
    address: '56 Phan Xích Long, P.2, Phú Nhuận',
    dateLabel: 'Ngày mai',
    timeRange: '08:00 - 10:00',
    compensation: PRICING_CONFIG.companionPayoutPerSession,
    activities: ['Đi siêu thị Co.opmart', 'Trò chuyện'],
    notes: 'Bà hay mua trái cây tươi buổi sáng, cần người đi cùng xách đồ nhẹ và đọc kỹ hạn sử dụng.',
    companionId: 'ctv-minh-anh',
    status: 'available',
    shiftType: 'paid',
    isFreeWeeklyQuota: false,
    durationHours: 2,
    packageName: 'Combo 12 buổi/tháng',
    insuranceFee: PRICING_CONFIG.miniInsuranceFeePerSession,
    familyTotalPaid: PRICING_CONFIG.familyTotalPerSession,
    platformCommission: PRICING_CONFIG.platformCommissionPerSession,
    familyPolicyAccepted: true,
    volunteerPolicyAccepted: false,
    paymentStatus: 'pending_verification',
    paymentCode: 'AN26-8419',
  },
  {
    id: 'shift-ong-tu',
    elderName: 'Ông Lê Văn Tư',
    elderAge: 78,
    district: 'Quận 10, TP.HCM',
    address: '214 Sư Vạn Hạnh, P.9, Quận 10',
    dateLabel: 'Thứ Bảy',
    timeRange: '16:00 - 18:00',
    compensation: PRICING_CONFIG.companionPayoutPerSession,
    activities: ['Đọc báo & Chơi cờ', 'Trò chuyện'],
    notes: 'Ông hơi nặng tai bên trái, cần nói chậm rõ tiếng. Ông rất thích đánh cờ tướng vào buổi chiều.',
    companionId: 'ctv-minh-anh',
    status: 'available',
    shiftType: 'paid',
    isFreeWeeklyQuota: false,
    durationHours: 2,
    packageName: 'Combo 8 buổi/tháng',
    insuranceFee: PRICING_CONFIG.miniInsuranceFeePerSession,
    familyTotalPaid: PRICING_CONFIG.familyTotalPerSession,
    platformCommission: PRICING_CONFIG.platformCommissionPerSession,
    familyPolicyAccepted: true,
    volunteerPolicyAccepted: false,
    paymentStatus: 'verified',
    paymentCode: 'AN26-8395',
  },
];

export const INITIAL_PAYMENTS: PaymentTransaction[] = [
  {
    id: 'pay-init-1',
    paymentCode: 'AN26-8412',
    shiftId: 'shift-ong-ba-today',
    elderName: 'Ông Mai Thái Sơn',
    companionId: 'ctv-minh-anh',
    companionName: 'Nguyễn Minh Anh',
    packageName: 'Combo 8 buổi/tháng',
    paymentMode: 'single_session',
    sessionsCount: 1,
    durationHours: 2,
    serviceAmount: 240_000,
    insuranceAmount: 2_000,
    platformCommission: 124_800,
    companionPayout: 115_200,
    totalAmount: 242_000,
    method: 'vietqr',
    status: 'verified',
    createdAt: '08:45 hôm nay',
    verifiedAt: '08:48 hôm nay',
  },
  {
    id: 'pay-init-2',
    paymentCode: 'AN26-8419',
    shiftId: 'shift-ba-hoa',
    elderName: 'Bà Trần Thị Hoa',
    companionId: 'ctv-minh-anh',
    companionName: 'Nguyễn Minh Anh',
    packageName: 'Combo 12 buổi/tháng',
    paymentMode: 'single_session',
    sessionsCount: 1,
    durationHours: 2,
    serviceAmount: 240_000,
    insuranceAmount: 2_000,
    platformCommission: 124_800,
    companionPayout: 115_200,
    totalAmount: 242_000,
    method: 'vietqr',
    status: 'pending_verification',
    createdAt: '10:12 hôm nay',
  },
];

export const INITIAL_PAYOUTS: PayoutRequest[] = [
  {
    id: 'payout-init-1',
    companionId: 'ctv-minh-anh',
    companionName: 'Nguyễn Minh Anh',
    bankName: 'MB Bank',
    accountNumber: '0932614209',
    accountHolder: 'NGUYEN MINH ANH',
    amount: 115_200,
    status: 'pending',
    referenceCode: 'ANP-20261123-1024',
    createdAt: '09:30 hôm nay',
  },
  {
    id: 'payout-init-2',
    companionId: 'ctv-minh-anh',
    companionName: 'Nguyễn Minh Anh',
    bankName: 'MB Bank',
    accountNumber: '0932614209',
    accountHolder: 'NGUYEN MINH ANH',
    amount: 345_600,
    status: 'paid',
    referenceCode: 'FT261118004192',
    createdAt: '18/11 · 17:20',
    processedAt: '18/11 · 18:05',
  },
];

export const LOW_RATING_REASONS: string[] = [
  'Đến trễ hơn giờ hẹn',
  'Chưa hoàn thành đủ hoạt động đã đăng ký',
  'Giao tiếp / thái độ chưa phù hợp với ông bà',
  'Bấm nhầm hoặc hiểu lầm về giờ giấc / lịch trình',
  'Lý do khác cần trao đổi thêm',
];

export const FRIEND_GREETING_PRESETS: string[] = [
  'Chào bác, cháu là người nhà ở Quận 3 xin kết nối giữ liên lạc ạ!',
  'Mình là bạn cũ hội hưu trí Tao Đàn, kết bạn trò chuyện nhé!',
  'Em là người quen anh Bửu giới thiệu, kết bạn trên An Niên nhé!',
];

export const INITIAL_REPORTS: ShiftReport[] = [
  {
    id: 'rep-prev-1',
    shiftId: 'shift-prev-0',
    companionId: 'ctv-minh-anh',
    companionName: 'Nguyễn Minh Anh',
    companionAvatar: ASSETS.companionMinhAnh,
    elderName: 'Ông Mai Thái Sơn',
    mood: 'happy',
    completedActivities: ['Đi dạo công viên Tao Đàn', 'Trò chuyện', 'Nghe nhạc Trịnh'],
    note: 'Hôm nay Ông Sơn rất vui, đi dạo nhẹ nhàng được 20 phút dưới bóng cây mát rồi về nhà nghe 3 bài nhạc Trịnh và kể chuyện thời trẻ. Ông uống đủ nước và tinh thần phấn khởi.',
    submittedAt: 'Hôm kia, 17:08',
    durationHours: 2,
  },
  {
    id: 'rep-fair-demo',
    shiftId: 'shift-prev-fair',
    companionId: 'ctv-minh-anh',
    companionName: 'Nguyễn Minh Anh',
    companionAvatar: ASSETS.companionMinhAnh,
    elderName: 'Ông Mai Thái Sơn',
    mood: 'calm',
    completedActivities: ['Đọc báo sáng', 'Tập thở nhẹ tại nhà', 'Nhắc uống nước ấm'],
    note: 'Hôm đó trời đổ mưa lớn lúc 15:10 nên em và Ông Sơn thống nhất không ra công viên Tao Đàn để tránh cảm lạnh, chuyển sang đọc báo sáng, tập thở nhẹ trong nhà và uống trà gừng ấm đủ 2 tiếng.',
    submittedAt: '3 ngày trước, 17:05',
    durationHours: 2,
    familyRating: 2,
    originalFamilyRating: 2,
    familyRatingReason: 'Chưa hoàn thành đủ hoạt động đã đăng ký',
    familyThankYou: 'Không thấy ảnh đi dạo công viên như lịch đặt nên hơi lo.',
    ratingShieldStatus: 'normal',
    preferredRebook: false,
  },
];

export const INITIAL_RATING_DISPUTES: import('../types/annhien').RatingDispute[] = [];

export const INITIAL_VOLUNTEER_PROFILE: VolunteerProfile = {
  id: 'ctv-minh-anh',
  name: 'Nguyễn Minh Anh',
  university: 'Đại học KHXH&NV — ĐHQG TP.HCM',
  major: 'Khoa Tâm lý học · Năm 3',
  studentId: '2256010142',
  avatar: ASSETS.companionMinhAnh,
  totalHours: 46,
  effectiveRating: 4.75,
  tierId: 'silver',
  platformCommissionPct: 52,
  ctvSharePct: 48,
  ctvHourlyRate: 57_600,
  nextRankHours: 50,
  rankTitle: 'Hạng Bạc (CTV Tin cậy)',
  nextRankTitle: 'Hạng Vàng (CTV Tận tâm)',
  certificateCode: 'AN-2026-KHXHNV-0418',
  joinedDate: '12/03/2025',
};

export function buildMonthlyPackages(durationHours: SessionDurationHours = 2) {
  const safeDuration = normalizeSessionDuration(durationHours);
  const combo8Pricing = calculateSessionPricing(safeDuration, 8, false);
  const combo12Pricing = calculateSessionPricing(safeDuration, 12, false);
  const sessionPriceLabel = combo8Pricing.serviceAmountPerSession.toLocaleString('vi-VN');

  return [
    {
      id: 'combo-8',
      name: 'Combo 8 buổi/tháng',
      sessions: 8,
      durationHours: safeDuration,
      frequency: `2 buổi / tuần · ${safeDuration} giờ / buổi`,
      price: combo8Pricing.serviceAmount,
      insuranceTotal: combo8Pricing.insuranceAmount,
      totalWithInsurance: combo8Pricing.totalAmount,
      pricePerShift: `${sessionPriceLabel}đ/buổi (120k/giờ) + 2k BH`,
      highlight: 'Phổ biến · Đã gồm bảo hiểm mini 2k/buổi',
    },
    {
      id: 'combo-12',
      name: 'Combo 12 buổi/tháng',
      sessions: 12,
      durationHours: safeDuration,
      frequency: `3 buổi / tuần · ${safeDuration} giờ / buổi`,
      price: combo12Pricing.serviceAmount,
      insuranceTotal: combo12Pricing.insuranceAmount,
      totalWithInsurance: combo12Pricing.totalAmount,
      pricePerShift: `${sessionPriceLabel}đ/buổi (120k/giờ) + 2k BH`,
      highlight: 'Đồng hành đều đặn · Bảo vệ 12 chuyến',
    },
  ];
}

export const MONTHLY_PACKAGES = buildMonthlyPackages(2);

export const BOOKING_ACTIVITIES = [
  'Trò chuyện',
  'Đi dạo công viên',
  'Đi siêu thị',
  'Đọc báo & Chơi cờ',
  'Nghe nhạc & Tập thở',
];

export const INITIAL_SLEEP_TRACKER: SleepTrackerState = {
  isSleeping: false,
  sleepStartedAt: null,
  goalHours: 7.5,
  history: [
    {
      id: 'sleep-mon',
      dayLabel: 'T2',
      dateShort: '15/11',
      bedTime: '21:40',
      wakeTime: '05:25',
      durationMinutes: 465,
      quality: 'good',
    },
    {
      id: 'sleep-tue',
      dayLabel: 'T3',
      dateShort: '16/11',
      bedTime: '22:15',
      wakeTime: '05:05',
      durationMinutes: 410,
      quality: 'short',
    },
    {
      id: 'sleep-wed',
      dayLabel: 'T4',
      dateShort: '17/11',
      bedTime: '21:30',
      wakeTime: '05:20',
      durationMinutes: 470,
      quality: 'good',
    },
    {
      id: 'sleep-thu',
      dayLabel: 'T5',
      dateShort: '18/11',
      bedTime: '21:50',
      wakeTime: '05:10',
      durationMinutes: 440,
      quality: 'fair',
    },
    {
      id: 'sleep-fri',
      dayLabel: 'T6',
      dateShort: '19/11',
      bedTime: '21:30',
      wakeTime: '05:35',
      durationMinutes: 485,
      quality: 'good',
    },
    {
      id: 'sleep-sat',
      dayLabel: 'T7',
      dateShort: '20/11',
      bedTime: '22:05',
      wakeTime: '05:15',
      durationMinutes: 430,
      quality: 'short',
    },
    {
      id: 'sleep-today',
      dayLabel: 'CN',
      dateShort: 'Hôm nay',
      bedTime: '21:45',
      wakeTime: '05:30',
      durationMinutes: 465,
      quality: 'good',
    },
  ],
};

export interface DemoDirectoryUser {
  uid: string;
  displayName: string;
  role: 'senior' | 'family';
  normalizedPhone: string;
  inviteCode: string;
  privacyMode: 'balanced_greeting' | 'invite_qr_only' | 'family_verified_only';
  defaultRelation: string;
}

export const DEMO_APP_PHONE_DIRECTORY: DemoDirectoryUser[] = [
  {
    uid: 'demo-user-chi-lan',
    displayName: 'Chị Mai Phương Lan',
    role: 'family',
    normalizedPhone: '0909345678',
    inviteCode: 'AN-LAN82',
    privacyMode: 'balanced_greeting',
    defaultRelation: 'Con gái',
  },
  {
    uid: 'demo-user-chu-hung',
    displayName: 'Ông Trần Văn Hùng',
    role: 'senior',
    normalizedPhone: '0912678456',
    inviteCode: 'AN-HUNG9',
    privacyMode: 'balanced_greeting',
    defaultRelation: 'Bạn hưu trí',
  },
  {
    uid: 'demo-user-chau-vy',
    displayName: 'Nguyễn Thảo Vy (Cháu ngoại)',
    role: 'family',
    normalizedPhone: '0987456123',
    inviteCode: 'AN-VY204',
    privacyMode: 'balanced_greeting',
    defaultRelation: 'Cháu',
  },
  {
    uid: 'demo-user-ba-hoa',
    displayName: 'Bà Lê Thị Hoa',
    role: 'senior',
    normalizedPhone: '0938221199',
    inviteCode: 'AN-HOA77',
    privacyMode: 'invite_qr_only',
    defaultRelation: 'Hàng xóm Quận 3',
  },
];

export const DEMO_DEVICE_CONTACTS: Array<{
  name: string;
  phone: string;
  normalizedPhone: string;
}> = [
  { name: 'Chị Lan (Con gái cả)', phone: '0909 345 678', normalizedPhone: '0909345678' },
  { name: 'Ông Hùng (CLB Cờ tướng)', phone: '0912 678 456', normalizedPhone: '0912678456' },
  { name: 'Cháu Vy (ĐH Kinh tế)', phone: '0987 456 123', normalizedPhone: '0987456123' },
  { name: 'Bà Hoa (Nhà đối diện)', phone: '0938 221 199', normalizedPhone: '0938221199' },
  { name: 'Bác sĩ Minh (Phòng khám Q3)', phone: '0903 777 210', normalizedPhone: '0903777210' },
  { name: 'Cô Tư (Tiệm tạp hóa)', phone: '0976 554 321', normalizedPhone: '0976554321' },
];

export const INITIAL_DEMO_CONNECTIONS = {
  myPhoneNumber: '0903124567',
  myInviteCode: 'AN-BUU86',
  connectionPrivacyMode: 'balanced_greeting' as const,
  friends: [
    {
      id: 'demo-conn-1',
      peerUid: 'demo-user-chi-lan',
      displayName: 'Chị Mai Phương Lan',
      role: 'family' as const,
      phoneNumber: '0909345678',
      maskedPhone: '090•••5678',
      relationLabel: 'Con gái',
      introGreeting: 'Chị Lan con gái cả ở Bình Thạnh đây, kết nối để cùng theo dõi lịch uống thuốc của bố nhé!',
      connectionChannel: 'invite_code' as const,
      status: 'accepted' as const,
      direction: 'accepted' as const,
      createdAtLabel: 'Hôm qua · 19:20',
    },
  ],
  incomingRequests: [
    {
      id: 'demo-conn-2',
      peerUid: 'demo-user-chu-hung',
      displayName: 'Ông Trần Văn Hùng',
      role: 'senior' as const,
      phoneNumber: '091•••8456',
      maskedPhone: '091•••8456',
      relationLabel: 'Bạn hưu trí',
      introGreeting: 'Tôi là Hùng hay đánh cờ tướng với bác Sơn ở công viên Tao Đàn, kết bạn hỏi thăm sức khỏe nhé!',
      connectionChannel: 'invite_code' as const,
      status: 'pending' as const,
      direction: 'incoming' as const,
      createdAtLabel: 'Hôm nay · 08:15',
    },
  ],
  outgoingRequests: [] as Array<{
    id: string;
    peerUid: string;
    displayName: string;
    role: 'senior' | 'family' | null;
    phoneNumber: string;
    maskedPhone: string;
    relationLabel: string;
    introGreeting?: string;
    connectionChannel?: 'invite_code' | 'qr_scan' | 'phone_greeting';
    status: 'pending' | 'accepted';
    direction: 'incoming' | 'outgoing' | 'accepted';
    createdAtLabel: string;
  }>,
};

// -----------------------------------------------------------------------------
// Safe Same-Age Peer Connections (Ẩn tìm kiếm lạ · QR gặp mặt · Gợi ý người thân)
// -----------------------------------------------------------------------------
export const PEER_QUICK_GREETINGS: string[] = [
  'Sáng nay bác có ra công viên Tao Đàn tập dưỡng sinh không?',
  'Chiều rảnh sang nhà tôi làm ván cờ tướng, uống trà sen nhé!',
  'Chúc bác một ngày mới thật nhiều sức khỏe và bình an!',
  'Bác ăn cơm trưa chưa? Hôm nay thời tiết dễ chịu quá!',
];

export const SAFETY_REPORT_REASONS: string[] = [
  'Có dấu hiệu lừa đảo / hỏi thông tin ngân hàng',
  'Gửi tin nhắn rác / quảng cáo thuốc không rõ nguồn gốc',
  'Giả mạo người quen hoặc làm phiền liên tục',
  'Tài khoản chưa rõ danh tính cần Admin kiểm tra',
];

export const INITIAL_PEER_PRIVACY_PROFILE = {
  hideFromStrangerSearch: true,
  verificationStatus: 'verified' as const,
  peerArea: 'Quận 3, TP.HCM',
  peerHobbies: ['Cờ tướng', 'Dưỡng sinh', 'Trà đạo'],
  qrPairCode: 'AN-3908',
};

export const VERIFIED_PEER_QR_DIRECTORY = [
  {
    peerId: 'peer-ong-hung',
    name: 'Ông Trần Văn Hùng',
    age: 73,
    area: 'Quận 3, TP.HCM',
    hobbies: ['Cờ tướng', 'Dưỡng sinh', 'Đọc báo sáng'],
    qrCode: 'AN-7429',
    verificationStatus: 'verified' as const,
    clubLabel: 'CLB Cờ tướng Công viên Tao Đàn',
  },
  {
    peerId: 'peer-ba-hoa',
    name: 'Bà Lê Thị Hoa',
    age: 70,
    area: 'Quận 3, TP.HCM',
    hobbies: ['Dưỡng sinh', 'Chăm cây cảnh', 'Nghe cải lương'],
    qrCode: 'AN-5183',
    verificationStatus: 'verified' as const,
    clubLabel: 'Nhóm Dưỡng sinh Võ Văn Tần',
  },
  {
    peerId: 'peer-ong-binh',
    name: 'Ông Phạm Quốc Bình',
    age: 75,
    area: 'Quận 3, TP.HCM',
    hobbies: ['Cờ tướng', 'Trà đạo', 'Chăm cây cảnh'],
    qrCode: 'AN-6904',
    verificationStatus: 'verified' as const,
    clubLabel: 'Hội Hưu trí Phường Võ Thị Sáu',
  },
  {
    peerId: 'peer-ba-lien',
    name: 'Bà Nguyễn Thị Liên',
    age: 71,
    area: 'Quận Phú Nhuận, TP.HCM',
    hobbies: ['Dưỡng sinh', 'Nấu ăn chay', 'Nghe cải lương'],
    qrCode: 'AN-8312',
    verificationStatus: 'verified' as const,
    clubLabel: 'CLB Dưỡng sinh Công viên Gia Định',
  },
  {
    peerId: 'peer-ong-tam',
    name: 'Ông Nguyễn Minh Tâm',
    age: 69,
    area: 'Quận 10, TP.HCM',
    hobbies: ['Cờ tướng', 'Câu cá'],
    qrCode: 'AN-4216',
    verificationStatus: 'pending' as const,
    clubLabel: 'Hồ sơ mới · Chờ Admin xác minh',
  },
];

export const INITIAL_PEER_FRIENDS = [
  {
    id: 'pf-1',
    peerId: 'peer-ong-hung',
    name: 'Ông Trần Văn Hùng',
    age: 73,
    area: 'Quận 3, TP.HCM',
    hobbies: ['Cờ tướng', 'Dưỡng sinh', 'Đọc báo sáng'],
    connectionSource: 'family_suggested' as const,
    suggestedByName: 'Anh Bửu (Con trai)',
    familyReviewStatus: 'family_verified' as const,
    verificationStatus: 'verified' as const,
    lastGreetingText: 'Sáng mai 6 giờ gặp nhau ở ghế đá Tao Đàn tập dưỡng sinh bác Sơn nhé!',
    lastGreetingAt: 'Hôm nay · 07:40',
    connectedAtLabel: '12/11 · Gợi ý từ người thân',
  },
  {
    id: 'pf-2',
    peerId: 'peer-ba-hoa',
    name: 'Bà Lê Thị Hoa',
    age: 70,
    area: 'Quận 3, TP.HCM',
    hobbies: ['Dưỡng sinh', 'Chăm cây cảnh', 'Nghe cải lương'],
    connectionSource: 'qr_in_person' as const,
    familyReviewStatus: 'unreviewed' as const,
    verificationStatus: 'verified' as const,
    lastGreetingText: 'Chào bác Sơn, hôm qua gặp ở công viên vui quá, nhà tôi mới nở mấy chậu lan đẹp lắm!',
    lastGreetingAt: 'Hôm nay · 09:15',
    connectedAtLabel: 'Hôm nay · Quét QR gặp mặt trực tiếp',
  },
];

export const INITIAL_PEER_MESSAGES = [
  {
    id: 'pm-1',
    peerFriendId: 'pf-1',
    senderType: 'peer' as const,
    senderName: 'Ông Trần Văn Hùng',
    textContent: 'Sáng mai 6 giờ gặp nhau ở ghế đá Tao Đàn tập dưỡng sinh bác Sơn nhé!',
    isVoice: true,
    voiceDurationSec: 5,
    createdAtLabel: 'Hôm nay · 07:40',
  },
  {
    id: 'pm-2',
    peerFriendId: 'pf-1',
    senderType: 'senior' as const,
    senderName: 'Ông Mai Thái Sơn',
    textContent: 'Nhất trí bác Hùng ơi, tập xong mình làm ván cờ tướng rồi uống trà nhé!',
    isVoice: true,
    voiceDurationSec: 4,
    createdAtLabel: 'Hôm nay · 07:48',
  },
  {
    id: 'pm-3',
    peerFriendId: 'pf-2',
    senderType: 'peer' as const,
    senderName: 'Bà Lê Thị Hoa',
    textContent: 'Chào bác Sơn, hôm qua gặp ở công viên vui quá, nhà tôi mới nở mấy chậu lan đẹp lắm!',
    isVoice: true,
    voiceDurationSec: 6,
    createdAtLabel: 'Hôm nay · 09:15',
  },
];

export const INITIAL_PEER_SUGGESTIONS = [
  {
    id: 'ps-1',
    peerId: 'peer-ong-binh',
    name: 'Ông Phạm Quốc Bình',
    age: 75,
    area: 'Quận 3, TP.HCM',
    hobbies: ['Cờ tướng', 'Trà đạo', 'Chăm cây cảnh'],
    suggestedByName: 'Anh Bửu (Con trai)',
    note: 'Bố ơi, đây là bác Bình hàng xóm cũ cùng hội hưu trí Phường Võ Thị Sáu, rất thích đánh cờ tướng đó bố!',
    status: 'pending' as const,
    createdAtLabel: 'Hôm nay · 08:30',
  },
];

export const INITIAL_SAFETY_REPORTS = [
  {
    id: 'sr-1',
    targetPeerId: 'peer-ong-tam',
    targetName: 'Ông Nguyễn Minh Tâm',
    targetArea: 'Quận 10, TP.HCM',
    reportedByRole: 'family' as const,
    reportedByName: 'Anh Bửu (Gia đình Ông Sơn)',
    reason: 'Gửi tin nhắn rác / quảng cáo thuốc không rõ nguồn gốc',
    details: 'Tài khoản này chưa xác minh danh tính, có dấu hiệu mời chào mua thực phẩm chức năng giá cao.',
    status: 'open' as const,
    createdAtLabel: 'Hôm nay · 09:05',
  },
];
