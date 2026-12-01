export type ScenarioId = 'conservative' | 'base' | 'growth' | 'custom';

export interface CapexItem {
  id: string;
  label: string;
  detail: string;
  amount: number;
  enabled: boolean;
}

export interface FinancialAssumptions {
  paidFamilies: number; // Gia đình đặt gói Bạn đồng hành (30 - 150 mục tiêu)
  freeAppFamilies: number; // Hộ dùng App miễn phí (xem quảng cáo trên màn hình Con cháu)
  sessionDurationHours: 1 | 2 | 3; // Thời lượng trung bình mỗi buổi đồng hành (1h, 2h hoặc 3h · 120k/giờ)
  combo12SharePct: number; // % chọn Combo 12 buổi, phần còn lại Combo 8 buổi
  platformTakeRatePct: number; // % hoa hồng An Niên thu từ gói Bạn đồng hành (mặc định 20%, CTV nhận 80%)
  adRevenuePerFreeFamily: number; // VNĐ / hộ dùng App miễn phí / tháng (native ads y tế + affiliate)
  fixedMonthlyOpex: number; // Tổng chi phí cố định hàng tháng (VNĐ)
  capexItems: CapexItem[];
}

export interface MonthlyProjectionPoint {
  month: number;
  label: string;
  paidFamilies: number;
  freeFamilies: number;
  gmv: number;
  netRevenue: number;
  companionNetRevenue: number;
  adRevenue: number;
  totalCost: number;
  netProfit: number;
  cumulativeCashflow: number; // Tính sau khi đã chi CAPEX ban đầu
}

export interface FinancialProjection {
  // Unit economics
  sessionDurationHours: 1 | 2 | 3;
  sessionServiceFee: number;
  combo8Price: number;
  combo12Price: number;
  avgPackagePrice: number;
  avgSessionsPerFamily: number;
  avgPlatformCommissionPerSession: number;
  avgCompanionPayoutPerSession: number;
  avgCompanionHourlyRate: number;
  companionPayoutPerFamily: number;
  platformNetPerPaidFamily: number;
  variableCostPerPaidFamily: number;
  variableCostPerFreeFamily: number;
  contributionPerPaidFamily: number;
  contributionPerFreeFamily: number;

  // Monthly steady-state P&L (at current slider values)
  gmvMonthly: number;
  companionPayoutMonthly: number;
  companionNetRevenueMonthly: number;
  adRevenueMonthly: number;
  totalNetRevenueMonthly: number;
  miniInsurancePerPaidFamily: number;
  miniInsuranceMonthly: number; // Quỹ bảo hiểm mini 2.000đ/buổi (gia đình trả, tách biệt doanh thu)
  freeQuotaInsuranceSponsorMonthly: number; // Nền tảng tài trợ 2.000đ × 4 tuần = 8.000đ/GĐ/tháng cho suất 2h miễn phí/tuần
  variableCostPaidMonthly: number;
  variableCostFreeMonthly: number;
  totalVariableCostMonthly: number;
  fixedOpexBreakdown: Array<{ label: string; detail: string; amount: number }>;
  totalOperatingCostMonthly: number;
  monthlyNetProfit: number;
  profitMarginOnNetRevPct: number;
  profitMarginOnGmvPct: number;

  // Break-even analysis
  canBreakEven: boolean;
  breakEvenPaidFamilies: number | null;
  familiesToBreakEvenDelta: number | null; // >0 nghĩa là còn thiếu bao nhiêu GĐ, <=0 là đã vượt hòa vốn

  // Initial Startup Capital (Vốn ban đầu)
  totalCapex: number;
  peakOperatingBurn: number; // Lỗ vận hành lũy kế lớn nhất trước khi dòng tiền dương
  safetyBuffer: number; // Quỹ dự phòng an toàn 1,5 tháng định phí
  recommendedStartupCapital: number;

  // 12-Month Roadmap
  twelveMonthSeries: MonthlyProjectionPoint[];
  operationalBreakEvenMonth: number | null; // Tháng đầu tiên có lãi vận hành (netProfit >= 0)
  paybackMonth: number | null; // Tháng hoàn đủ vốn CAPEX + lỗ lũy kế (nếu trong 12 tháng)
  estimatedPaybackMonthsTotal: number | null; // Ước tính tổng số tháng hoàn vốn kể cả khi > 12 tháng
  year1TotalGmv: number;
  year1TotalNetRevenue: number;
  year1TotalOperatingProfit: number;
  year1TotalMiniInsurance: number;
}

export const HOURLY_SERVICE_RATE = 120_000;
export const SESSION_DURATION_HOURS = 2;
export const SESSION_SERVICE_FEE = HOURLY_SERVICE_RATE * SESSION_DURATION_HOURS; // 240.000đ/buổi 2 giờ
export const MINI_INSURANCE_PER_SESSION = 2_000; // +2.000đ/buổi bảo vệ rủi ro hai chiều
export const FREE_WEEKLY_INSURANCE_SPONSOR_PER_FAMILY_MONTH = 8_000; // 2.000đ × 4 tuần (nền tảng tài trợ bảo hiểm cho suất 2h miễn phí/tuần)

export const COMBO_8_PRICE = SESSION_SERVICE_FEE * 8; // 1.920.000đ/tháng
export const COMBO_12_PRICE = SESSION_SERVICE_FEE * 12; // 2.880.000đ/tháng

export const VARIABLE_COST_PAID_BREAKDOWN = {
  aiAndCloud: 12_000, // Gemini AI (Tóm tắt tuần, TTS, chuyển giọng nói) + Cloud SQL/Storage
  insuranceAndCare: 25_000, // Hỗ trợ CSKH khẩn cấp & giám sát an toàn ca
  paymentAndBonus: 20_000, // Phí cổng thanh toán/chuyển khoản & quỹ thưởng CTV xuất sắc
  freeWeeklyInsuranceSponsor: FREE_WEEKLY_INSURANCE_SPONSOR_PER_FAMILY_MONTH, // Tài trợ BH mini 2k × 4 tuần cho ưu đãi 2h miễn phí/tuần (nhân sự từ 3h công ích CTV)
} as const;

export const VARIABLE_COST_FREE_PER_FAMILY = 2_500; // Chi phí AI/Cloud/Locket cho mỗi hộ dùng App miễn phí

export const DEFAULT_CAPEX_ITEMS: CapexItem[] = [
  {
    id: 'capex-legal',
    label: 'Pháp lý, giấy phép & thương hiệu',
    detail: 'Thành lập công ty TNHH, đăng ký nhãn hiệu An Niên, hợp đồng mẫu CTV & gia đình',
    amount: 15_000_000,
    enabled: true,
  },
  {
    id: 'capex-product',
    label: 'Hoàn thiện sản phẩm & phát hành App',
    detail: 'Đóng gói PWA / App Store & CH Play, tên miền, bảo mật dữ liệu y tế',
    amount: 35_000_000,
    enabled: true,
  },
  {
    id: 'capex-training',
    label: 'Tuyển dụng & đào tạo sơ cứu CTV lứa đầu',
    detail: 'Xác minh CCCD/lý lịch 30 sinh viên, lớp sơ cứu cơ bản & kỹ năng giao tiếp người cao tuổi',
    amount: 18_000_000,
    enabled: true,
  },
  {
    id: 'capex-kit',
    label: 'Đồng phục CTV & bộ quà khai trương',
    detail: 'Áo đồng phục, thẻ đeo định danh QR, sổ sức khỏe giấy tặng 50 gia đình đầu tiên',
    amount: 12_000_000,
    enabled: true,
  },
  {
    id: 'capex-launch-mkt',
    label: 'Marketing ra mắt nội thành TP.HCM',
    detail: 'Truyền thông khu vực Q.3, Q.1, Phú Nhuận, hợp tác hội người cao tuổi & phòng khám',
    amount: 30_000_000,
    enabled: true,
  },
];

export const SCENARIO_PRESETS: Record<
  Exclude<ScenarioId, 'custom'>,
  {
    id: Exclude<ScenarioId, 'custom'>;
    label: string;
    subtitle: string;
    assumptions: Omit<FinancialAssumptions, 'capexItems'>;
  }
> = {
  conservative: {
    id: 'conservative',
    label: 'Thận trọng · 30 GĐ',
    subtitle:
      'Giai đoạn khởi chạy 3–4 tháng đầu tại Q.3 (120k/h · Hoa hồng BQ 54% từ đội ngũ chủ yếu Hạng Đồng–Bạc)',
    assumptions: {
      paidFamilies: 30,
      freeAppFamilies: 180,
      sessionDurationHours: 2,
      combo12SharePct: 25,
      platformTakeRatePct: 54,
      adRevenuePerFreeFamily: 15_000,
      fixedMonthlyOpex: 24_000_000,
    },
  },
  base: {
    id: 'base',
    label: 'Cơ sở · 80 GĐ',
    subtitle:
      'Quy mô ổn định 4–5 quận nội thành TP.HCM (120k/h · Hoa hồng BQ 47% theo cơ cấu 5 hạng Đồng → Kim Cương)',
    assumptions: {
      paidFamilies: 80,
      freeAppFamilies: 450,
      sessionDurationHours: 2,
      combo12SharePct: 35,
      platformTakeRatePct: 47,
      adRevenuePerFreeFamily: 18_000,
      fixedMonthlyOpex: 30_000_000,
    },
  },
  growth: {
    id: 'growth',
    label: 'Tăng trưởng · 150 GĐ',
    subtitle:
      'Quy mô mở rộng toàn nội thành (120k/h · Hoa hồng BQ 43% khi nhiều CTV thăng hạng Vàng–Kim Cương)',
    assumptions: {
      paidFamilies: 150,
      freeAppFamilies: 850,
      sessionDurationHours: 2,
      combo12SharePct: 40,
      platformTakeRatePct: 43,
      adRevenuePerFreeFamily: 22_000,
      fixedMonthlyOpex: 36_000_000,
    },
  },
};

export function createDefaultAssumptions(
  preset: Exclude<ScenarioId, 'custom'> = 'base'
): FinancialAssumptions {
  return {
    ...SCENARIO_PRESETS[preset].assumptions,
    capexItems: DEFAULT_CAPEX_ITEMS.map((item) => ({ ...item })),
  };
}

export function calculateFinancialProjection(
  assumptions: FinancialAssumptions
): FinancialProjection {
  const sessionDurationHours: 1 | 2 | 3 =
    assumptions.sessionDurationHours === 1
      ? 1
      : assumptions.sessionDurationHours === 3
        ? 3
        : 2;
  const sessionServiceFee = HOURLY_SERVICE_RATE * sessionDurationHours;
  const combo8Price = sessionServiceFee * 8;
  const combo12Price = sessionServiceFee * 12;

  const combo12Share = Math.min(1, Math.max(0, assumptions.combo12SharePct / 100));
  const combo8Share = 1 - combo12Share;
  const takeRate = Math.min(0.65, Math.max(0.15, assumptions.platformTakeRatePct / 100));

  // Unit economics per paid family
  const avgPackagePrice = Math.round(
    combo8Share * combo8Price + combo12Share * combo12Price
  );
  const avgSessionsPerFamily = combo8Share * 8 + combo12Share * 12;
  const platformNetPerPaidFamily = Math.round(avgPackagePrice * takeRate);
  const companionPayoutPerFamily = avgPackagePrice - platformNetPerPaidFamily;
  const avgPlatformCommissionPerSession = Math.round(
    platformNetPerPaidFamily / Math.max(1, avgSessionsPerFamily)
  );
  const avgCompanionPayoutPerSession = Math.round(
    companionPayoutPerFamily / Math.max(1, avgSessionsPerFamily)
  );
  const avgCompanionHourlyRate = Math.round(
    avgCompanionPayoutPerSession / sessionDurationHours
  );

  const variableCostPerPaidFamily =
    VARIABLE_COST_PAID_BREAKDOWN.aiAndCloud +
    VARIABLE_COST_PAID_BREAKDOWN.insuranceAndCare +
    VARIABLE_COST_PAID_BREAKDOWN.paymentAndBonus +
    VARIABLE_COST_PAID_BREAKDOWN.freeWeeklyInsuranceSponsor;
  const variableCostPerFreeFamily = VARIABLE_COST_FREE_PER_FAMILY;

  const contributionPerPaidFamily = platformNetPerPaidFamily - variableCostPerPaidFamily;
  const contributionPerFreeFamily =
    assumptions.adRevenuePerFreeFamily - variableCostPerFreeFamily;

  // Monthly steady-state figures
  const gmvMonthly = assumptions.paidFamilies * avgPackagePrice;
  const companionPayoutMonthly = assumptions.paidFamilies * companionPayoutPerFamily;
  const companionNetRevenueMonthly = assumptions.paidFamilies * platformNetPerPaidFamily;
  const adRevenueMonthly =
    assumptions.freeAppFamilies * assumptions.adRevenuePerFreeFamily;
  const totalNetRevenueMonthly = companionNetRevenueMonthly + adRevenueMonthly;
  const miniInsurancePerPaidFamily = Math.round(
    avgSessionsPerFamily * MINI_INSURANCE_PER_SESSION
  );
  const miniInsuranceMonthly = assumptions.paidFamilies * miniInsurancePerPaidFamily;
  const freeQuotaInsuranceSponsorMonthly =
    assumptions.paidFamilies * FREE_WEEKLY_INSURANCE_SPONSOR_PER_FAMILY_MONTH;

  const variableCostPaidMonthly = assumptions.paidFamilies * variableCostPerPaidFamily;
  const variableCostFreeMonthly = assumptions.freeAppFamilies * variableCostPerFreeFamily;
  const totalVariableCostMonthly = variableCostPaidMonthly + variableCostFreeMonthly;

  // Fixed monthly OPEX breakdown (lean HCMC startup ratios)
  const opex = assumptions.fixedMonthlyOpex;
  const staffCost = Math.round((opex * 0.58) / 500_000) * 500_000;
  const marketingCost = Math.round((opex * 0.21) / 500_000) * 500_000;
  const infraCost = Math.round((opex * 0.07) / 500_000) * 500_000;
  const adminCost = Math.max(0, opex - staffCost - marketingCost - infraCost);

  const fixedOpexBreakdown = [
    {
      label: 'Nhân sự vận hành tinh gọn',
      detail: '1 Điều phối CTV + 1 CSKH/Kinh doanh + phụ cấp sinh hoạt Founder',
      amount: staffCost,
    },
    {
      label: 'Marketing & thu hút gia đình mới',
      detail: 'Quảng cáo khu vực nội thành, giới thiệu qua cộng đồng chung cư',
      amount: marketingCost,
    },
    {
      label: 'Hạ tầng máy chủ nền & bản đồ',
      detail: 'Cloud Run, Cloud SQL, Google Maps API, sao lưu & tên miền',
      amount: infraCost,
    },
    {
      label: 'Văn phòng chia sẻ & Kế toán thuế',
      detail: 'Chỗ ngồi Co-working Q.3, dịch vụ kế toán, hóa đơn điện tử & dự phòng',
      amount: adminCost,
    },
  ];

  const totalOperatingCostMonthly = opex + totalVariableCostMonthly;
  const monthlyNetProfit = totalNetRevenueMonthly - totalOperatingCostMonthly;
  const profitMarginOnNetRevPct =
    totalNetRevenueMonthly > 0
      ? (monthlyNetProfit / totalNetRevenueMonthly) * 100
      : 0;
  const profitMarginOnGmvPct =
    gmvMonthly > 0 ? (monthlyNetProfit / gmvMonthly) * 100 : 0;

  // Break-even paid families (after net ad contribution from free app users)
  const netAdContributionMonthly =
    assumptions.freeAppFamilies * contributionPerFreeFamily;
  const fixedRemainingForCompanion = opex - netAdContributionMonthly;

  let canBreakEven = true;
  let breakEvenPaidFamilies: number | null = null;
  let familiesToBreakEvenDelta: number | null = null;

  if (fixedRemainingForCompanion <= 0) {
    breakEvenPaidFamilies = 0;
    familiesToBreakEvenDelta = -assumptions.paidFamilies;
  } else if (contributionPerPaidFamily <= 0) {
    canBreakEven = false;
    breakEvenPaidFamilies = null;
    familiesToBreakEvenDelta = null;
  } else {
    breakEvenPaidFamilies = Math.ceil(
      fixedRemainingForCompanion / contributionPerPaidFamily
    );
    familiesToBreakEvenDelta = breakEvenPaidFamilies - assumptions.paidFamilies;
  }

  // Initial CAPEX
  const totalCapex = assumptions.capexItems.reduce(
    (sum, item) => sum + (item.enabled ? item.amount : 0),
    0
  );

  // 12-Month Growth Simulation (ramping from early launch toward target scale)
  // Smooth S-curve factors from Month 1 (24% of target) to Month 10 (100%) and Month 12 (115%)
  const rampFactors = [
    0.24, 0.34, 0.45, 0.57, 0.68, 0.78, 0.86, 0.92, 0.97, 1.0, 1.08, 1.15,
  ];
  // Fixed OPEX starts slightly leaner in months 1-3 (82%-92%) before reaching 100%
  const opexFactors = [
    0.82, 0.86, 0.9, 0.95, 0.98, 1.0, 1.0, 1.0, 1.0, 1.0, 1.02, 1.04,
  ];

  let cumulativeCashflow = -totalCapex;
  let operatingCumulative = 0;
  let lowestOperatingCumulative = 0;
  let operationalBreakEvenMonth: number | null = null;
  let paybackMonth: number | null = null;
  let year1TotalGmv = 0;
  let year1TotalNetRevenue = 0;
  let year1TotalOperatingProfit = 0;
  let year1TotalMiniInsurance = 0;

  const twelveMonthSeries: MonthlyProjectionPoint[] = rampFactors.map((factor, idx) => {
    const monthNum = idx + 1;
    const paidF = Math.max(8, Math.round(assumptions.paidFamilies * factor));
    const freeF = Math.max(40, Math.round(assumptions.freeAppFamilies * factor));

    const gmv = paidF * avgPackagePrice;
    const compNet = paidF * platformNetPerPaidFamily;
    const adRev = freeF * assumptions.adRevenuePerFreeFamily;
    const netRev = compNet + adRev;

    const varCost =
      paidF * variableCostPerPaidFamily + freeF * variableCostPerFreeFamily;
    const monthFixedOpex = Math.round(opex * opexFactors[idx]);
    const totalCost = monthFixedOpex + varCost;
    const netProfit = netRev - totalCost;

    operatingCumulative += netProfit;
    if (operatingCumulative < lowestOperatingCumulative) {
      lowestOperatingCumulative = operatingCumulative;
    }

    cumulativeCashflow += netProfit;

    if (operationalBreakEvenMonth === null && netProfit >= 0) {
      operationalBreakEvenMonth = monthNum;
    }
    if (paybackMonth === null && cumulativeCashflow >= 0) {
      paybackMonth = monthNum;
    }

    year1TotalGmv += gmv;
    year1TotalNetRevenue += netRev;
    year1TotalOperatingProfit += netProfit;
    year1TotalMiniInsurance += paidF * miniInsurancePerPaidFamily;

    return {
      month: monthNum,
      label: `T${monthNum}`,
      paidFamilies: paidF,
      freeFamilies: freeF,
      gmv,
      netRevenue: netRev,
      companionNetRevenue: compNet,
      adRevenue: adRev,
      totalCost,
      netProfit,
      cumulativeCashflow,
    };
  });

  const peakOperatingBurn = Math.abs(Math.round(lowestOperatingCumulative));
  // Safety buffer: 1.5 months of lean fixed OPEX to avoid cashflow crunch
  const safetyBuffer = Math.round((opex * 1.5) / 1_000_000) * 1_000_000;
  const recommendedStartupCapital = totalCapex + peakOperatingBurn + safetyBuffer;

  // Estimate payback months total even if beyond Month 12
  let estimatedPaybackMonthsTotal: number | null = paybackMonth;
  const month12Point = twelveMonthSeries[twelveMonthSeries.length - 1];
  if (
    estimatedPaybackMonthsTotal === null &&
    month12Point &&
    month12Point.netProfit > 0
  ) {
    const remainingDeficit = Math.abs(month12Point.cumulativeCashflow);
    const extraMonths = Math.ceil(remainingDeficit / month12Point.netProfit);
    estimatedPaybackMonthsTotal = 12 + extraMonths;
  }

  return {
    sessionDurationHours,
    sessionServiceFee,
    combo8Price,
    combo12Price,
    avgPackagePrice,
    avgSessionsPerFamily,
    avgPlatformCommissionPerSession,
    avgCompanionPayoutPerSession,
    avgCompanionHourlyRate,
    companionPayoutPerFamily,
    platformNetPerPaidFamily,
    variableCostPerPaidFamily,
    variableCostPerFreeFamily,
    contributionPerPaidFamily,
    contributionPerFreeFamily,
    gmvMonthly,
    companionPayoutMonthly,
    companionNetRevenueMonthly,
    adRevenueMonthly,
    totalNetRevenueMonthly,
    miniInsurancePerPaidFamily,
    miniInsuranceMonthly,
    freeQuotaInsuranceSponsorMonthly,
    variableCostPaidMonthly,
    variableCostFreeMonthly,
    totalVariableCostMonthly,
    fixedOpexBreakdown,
    totalOperatingCostMonthly,
    monthlyNetProfit,
    profitMarginOnNetRevPct,
    profitMarginOnGmvPct,
    canBreakEven,
    breakEvenPaidFamilies,
    familiesToBreakEvenDelta,
    totalCapex,
    peakOperatingBurn,
    safetyBuffer,
    recommendedStartupCapital,
    twelveMonthSeries,
    operationalBreakEvenMonth,
    paybackMonth,
    estimatedPaybackMonthsTotal,
    year1TotalGmv,
    year1TotalNetRevenue,
    year1TotalOperatingProfit,
    year1TotalMiniInsurance,
  };
}

export function formatVndCompact(amount: number): string {
  const abs = Math.abs(amount);
  const sign = amount < 0 ? '-' : '';
  if (abs >= 1_000_000_000) {
    return `${sign}${(abs / 1_000_000_000).toFixed(2).replace('.', ',')} tỷ`;
  }
  if (abs >= 1_000_000) {
    const millions = abs / 1_000_000;
    const formatted =
      millions >= 100
        ? Math.round(millions).toLocaleString('vi-VN')
        : millions.toFixed(1).replace('.', ',');
    return `${sign}${formatted} tr`;
  }
  if (abs >= 1_000) {
    return `${sign}${Math.round(abs / 1_000).toLocaleString('vi-VN')}k`;
  }
  return `${sign}${Math.round(abs).toLocaleString('vi-VN')}đ`;
}

export function formatVndFull(amount: number): string {
  const sign = amount < 0 ? '-' : '';
  return `${sign}${Math.abs(Math.round(amount)).toLocaleString('vi-VN')}đ`;
}

export interface BreakEvenScalePoint {
  paidFamilies: number;
  freeFamilies: number;
  companionNetRevenue: number;
  adRevenue: number;
  totalNetRevenue: number;
  totalCost: number;
  netProfit: number;
}

export interface BreakEvenCurveResult {
  points: BreakEvenScalePoint[];
  minFamilies: number;
  maxFamilies: number;
  freeToPaidRatio: number;
  exactBreakEvenFamilies: number | null;
  exactBreakEvenRevenue: number | null;
  maxYValue: number;
}

/**
 * Tính đường cong Điểm hòa vốn theo quy mô từ 30 đến 150 gia đình trả phí
 * (giữ nguyên tỷ lệ phễu hộ dùng App miễn phí / gia đình trả phí hiện tại).
 */
export function calculateBreakEvenScaleCurve(
  assumptions: FinancialAssumptions
): BreakEvenCurveResult {
  const minFamilies = 30;
  const maxFamilies = 150;
  const base = calculateFinancialProjection(assumptions);

  const freeToPaidRatio =
    assumptions.paidFamilies > 0
      ? assumptions.freeAppFamilies / assumptions.paidFamilies
      : 5;

  const scaleStops = [30, 45, 60, 75, 90, 105, 120, 135, 150];
  const points: BreakEvenScalePoint[] = scaleStops.map((paidF) => {
    const freeF = Math.round(paidF * freeToPaidRatio);
    const companionNetRevenue = paidF * base.platformNetPerPaidFamily;
    const adRevenue = freeF * assumptions.adRevenuePerFreeFamily;
    const totalNetRevenue = companionNetRevenue + adRevenue;
    const variableCost =
      paidF * base.variableCostPerPaidFamily +
      freeF * base.variableCostPerFreeFamily;
    const totalCost = assumptions.fixedMonthlyOpex + variableCost;
    const netProfit = totalNetRevenue - totalCost;
    return {
      paidFamilies: paidF,
      freeFamilies: freeF,
      companionNetRevenue,
      adRevenue,
      totalNetRevenue,
      totalCost,
      netProfit,
    };
  });

  // Exact linear intersection:
  // NetRev(x) = x * (platformNetPerPaid + r * adRevPerFree)
  // TotalCost(x) = FixedOpex + x * (varPaid + r * varFree)
  // Break-even: x * (contribPaid + r * contribFree) = FixedOpex
  const netMarginPerPaidWithFunnel =
    base.contributionPerPaidFamily +
    freeToPaidRatio * base.contributionPerFreeFamily;

  let exactBreakEvenFamilies: number | null = null;
  let exactBreakEvenRevenue: number | null = null;

  if (netMarginPerPaidWithFunnel > 0) {
    const exactX = assumptions.fixedMonthlyOpex / netMarginPerPaidWithFunnel;
    exactBreakEvenFamilies = Math.round(exactX * 10) / 10;
    const revPerUnit =
      base.platformNetPerPaidFamily +
      freeToPaidRatio * assumptions.adRevenuePerFreeFamily;
    exactBreakEvenRevenue = Math.round(exactX * revPerUnit);
  }

  const rawMaxY = Math.max(
    ...points.map((p) => Math.max(p.totalNetRevenue, p.totalCost)),
    assumptions.fixedMonthlyOpex * 1.25,
    40_000_000
  );
  const maxYValue = Math.ceil(rawMaxY / 10_000_000) * 10_000_000;

  return {
    points,
    minFamilies,
    maxFamilies,
    freeToPaidRatio,
    exactBreakEvenFamilies,
    exactBreakEvenRevenue,
    maxYValue,
  };
}

export interface RevenueChannelDetails {
  combo8: {
    families: number;
    price: number;
    gmv: number;
    companionPayout: number;
    platformNet: number;
  };
  combo12: {
    families: number;
    price: number;
    gmv: number;
    companionPayout: number;
    platformNet: number;
  };
  adChannels: Array<{
    id: string;
    label: string;
    placement: string;
    sharePct: number;
    monthlyRevenue: number;
  }>;
}

export function calculateRevenueDetails(
  assumptions: FinancialAssumptions
): RevenueChannelDetails {
  const sessionDurationHours: 1 | 2 | 3 =
    assumptions.sessionDurationHours === 1
      ? 1
      : assumptions.sessionDurationHours === 3
        ? 3
        : 2;
  const sessionServiceFee = HOURLY_SERVICE_RATE * sessionDurationHours;
  const combo8Price = sessionServiceFee * 8;
  const combo12Price = sessionServiceFee * 12;

  const takeRate = Math.min(0.65, Math.max(0.15, assumptions.platformTakeRatePct / 100));
  const combo12Families = Math.round(
    (assumptions.paidFamilies * assumptions.combo12SharePct) / 100
  );
  const combo8Families = Math.max(0, assumptions.paidFamilies - combo12Families);

  const combo8Gmv = combo8Families * combo8Price;
  const combo8Net = Math.round(combo8Gmv * takeRate);
  const combo12Gmv = combo12Families * combo12Price;
  const combo12Net = Math.round(combo12Gmv * takeRate);

  const totalAdRev = assumptions.freeAppFamilies * assumptions.adRevenuePerFreeFamily;
  const pharmacyRev = Math.round(totalAdRev * 0.45);
  const affiliateRev = Math.round(totalAdRev * 0.35);
  const clinicRev = Math.max(0, totalAdRev - pharmacyRev - affiliateRev);

  return {
    combo8: {
      families: combo8Families,
      price: combo8Price,
      gmv: combo8Gmv,
      companionPayout: combo8Gmv - combo8Net,
      platformNet: combo8Net,
    },
    combo12: {
      families: combo12Families,
      price: combo12Price,
      gmv: combo12Gmv,
      companionPayout: combo12Gmv - combo12Net,
      platformNet: combo12Net,
    },
    adChannels: [
      {
        id: 'ad-pharmacy',
        label: 'Banner nhà thuốc & phòng khám uy tín',
        placement: 'Thẻ gợi ý tinh tế trên màn hình Con cháu (không hiện bên Người cao tuổi)',
        sharePct: 45,
        monthlyRevenue: pharmacyRev,
      },
      {
        id: 'ad-affiliate',
        label: 'Tiếp thị liên kết sữa dinh dưỡng & máy đo huyết áp',
        placement: 'Hoa hồng 5–8% khi con cháu đặt mua sản phẩm chăm sóc sức khỏe',
        sharePct: 35,
        monthlyRevenue: affiliateRev,
      },
      {
        id: 'ad-checkup',
        label: 'Tài trợ gói khám tổng quát người cao tuổi',
        placement: 'Ưu đãi định kỳ từ bệnh viện, phòng khám đối tác tại TP.HCM',
        sharePct: 20,
        monthlyRevenue: clinicRev,
      },
    ],
  };
}

