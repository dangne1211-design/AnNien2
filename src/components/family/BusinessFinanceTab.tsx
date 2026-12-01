import React, { useEffect, useMemo, useState } from 'react';
import { motion } from 'motion/react';
import {
  AlertTriangle,
  BarChart3,
  Check,
  CheckCircle2,
  Coins,
  Crosshair,
  Megaphone,
  RotateCcw,
  SlidersHorizontal,
  TrendingUp,
  Users,
  Wallet,
} from 'lucide-react';
import {
  CTV_FLEET_MIX_BY_SCENARIO,
  CTV_TIERS,
} from '../../lib/ctvTiers';
import {
  calculateBreakEvenScaleCurve,
  calculateFinancialProjection,
  calculateRevenueDetails,
  createDefaultAssumptions,
  FinancialAssumptions,
  formatVndCompact,
  formatVndFull,
  HOURLY_SERVICE_RATE,
  MINI_INSURANCE_PER_SESSION,
  SCENARIO_PRESETS,
  ScenarioId,
  VARIABLE_COST_FREE_PER_FAMILY,
  VARIABLE_COST_PAID_BREAKDOWN,
} from '../../lib/financialModel';
import { AnimatedTabPanel, SPRING_SNAPPY } from '../shared/AnNienMotion';

const FINANCE_STORAGE_KEY = 'annhien_financial_model_v4';

type FinanceSectionFilter = 'all' | 'capital' | 'revenue' | 'breakeven';
const FINANCE_SECTION_ORDER: readonly FinanceSectionFilter[] = [
  'all',
  'capital',
  'revenue',
  'breakeven',
];

interface SavedFinanceState {
  scenario: ScenarioId;
  assumptions: FinancialAssumptions;
}

function loadSavedFinanceState(): SavedFinanceState {
  if (typeof window === 'undefined') {
    return { scenario: 'base', assumptions: createDefaultAssumptions('base') };
  }
  try {
    const raw = window.localStorage.getItem(FINANCE_STORAGE_KEY);
    if (!raw) {
      return { scenario: 'base', assumptions: createDefaultAssumptions('base') };
    }
    const parsed = JSON.parse(raw) as Partial<SavedFinanceState>;
    const defaults = createDefaultAssumptions('base');
    if (!parsed.assumptions) {
      return { scenario: 'base', assumptions: defaults };
    }
    const savedDuration = parsed.assumptions.sessionDurationHours;
    const normalizedDuration: 1 | 2 | 3 =
      savedDuration === 1 ? 1 : savedDuration === 3 ? 3 : 2;
    return {
      scenario: parsed.scenario ?? 'custom',
      assumptions: {
        ...defaults,
        ...parsed.assumptions,
        sessionDurationHours: normalizedDuration,
        capexItems:
          Array.isArray(parsed.assumptions.capexItems) &&
          parsed.assumptions.capexItems.length > 0
            ? parsed.assumptions.capexItems
            : defaults.capexItems,
      },
    };
  } catch {
    return { scenario: 'base', assumptions: createDefaultAssumptions('base') };
  }
}

export const BusinessFinanceTab: React.FC = () => {
  const [initialState] = useState<SavedFinanceState>(() => loadSavedFinanceState());
  const [scenario, setScenario] = useState<ScenarioId>(initialState.scenario);
  const [assumptions, setAssumptions] = useState<FinancialAssumptions>(
    initialState.assumptions
  );
  const [sectionFilter, setSectionFilter] = useState<FinanceSectionFilter>('all');
  const [selectedScaleFamilies, setSelectedScaleFamilies] = useState<number>(90);
  const [selectedMonth, setSelectedMonth] = useState<number>(12);

  useEffect(() => {
    try {
      window.localStorage.setItem(
        FINANCE_STORAGE_KEY,
        JSON.stringify({ scenario, assumptions })
      );
    } catch {
      // Ignore storage quota errors
    }
  }, [scenario, assumptions]);

  const projection = useMemo(
    () => calculateFinancialProjection(assumptions),
    [assumptions]
  );

  const breakEvenCurve = useMemo(
    () => calculateBreakEvenScaleCurve(assumptions),
    [assumptions]
  );

  const revenueDetails = useMemo(
    () => calculateRevenueDetails(assumptions),
    [assumptions]
  );

  const applyPreset = (id: Exclude<ScenarioId, 'custom'>) => {
    setScenario(id);
    setAssumptions((prev) => ({
      ...SCENARIO_PRESETS[id].assumptions,
      capexItems: prev.capexItems,
    }));
    const targetScale =
      id === 'conservative' ? 30 : id === 'base' ? 90 : 150;
    setSelectedScaleFamilies(targetScale);
  };

  const updateField = <K extends keyof Omit<FinancialAssumptions, 'capexItems'>>(
    key: K,
    value: FinancialAssumptions[K]
  ) => {
    setScenario('custom');
    setAssumptions((prev) => ({ ...prev, [key]: value }));
  };

  const toggleCapexItem = (id: string) => {
    setAssumptions((prev) => ({
      ...prev,
      capexItems: prev.capexItems.map((item) =>
        item.id === id ? { ...item, enabled: !item.enabled } : item
      ),
    }));
  };

  const adjustCapexAmount = (id: string, deltaMillion: number) => {
    setAssumptions((prev) => ({
      ...prev,
      capexItems: prev.capexItems.map((item) =>
        item.id === id
          ? {
              ...item,
              amount: Math.max(0, item.amount + deltaMillion * 1_000_000),
            }
          : item
      ),
    }));
  };

  const handleReset = () => {
    setScenario('base');
    setAssumptions(createDefaultAssumptions('base'));
    setSelectedScaleFamilies(90);
    setSelectedMonth(12);
    try {
      window.localStorage.removeItem(FINANCE_STORAGE_KEY);
    } catch {
      // Ignore
    }
  };

  const isProfitable = projection.monthlyNetProfit >= 0;
  const activeMonthPoint =
    projection.twelveMonthSeries.find((m) => m.month === selectedMonth) ??
    projection.twelveMonthSeries[projection.twelveMonthSeries.length - 1];

  const inspectedScalePoint =
    breakEvenCurve.points.find((p) => p.paidFamilies === selectedScaleFamilies) ??
    breakEvenCurve.points[Math.floor(breakEvenCurve.points.length / 2)];

  // Revenue mix ratios for stacked horizontal bar
  const totalNetRev = Math.max(1, projection.totalNetRevenueMonthly);
  const compRevSharePct = Math.round(
    (projection.companionNetRevenueMonthly / totalNetRev) * 100
  );
  const adRevSharePct = Math.max(0, 100 - compRevSharePct);

  // Capital structure share percentages
  const totalCapitalSafe = Math.max(1, projection.recommendedStartupCapital);
  const capexSharePct = Math.round((projection.totalCapex / totalCapitalSafe) * 100);
  const burnSharePct = Math.round(
    (projection.peakOperatingBurn / totalCapitalSafe) * 100
  );
  const bufferSharePct = Math.max(0, 100 - capexSharePct - burnSharePct);

  // Chart scaling for 12-month bar chart
  const maxBarValue = useMemo(() => {
    const rawMax = Math.max(
      ...projection.twelveMonthSeries.map((m) =>
        Math.max(m.netRevenue, m.totalCost)
      ),
      10_000_000
    );
    return Math.ceil(rawMax / 10_000_000) * 10_000_000;
  }, [projection.twelveMonthSeries]);

  // SVG Break-Even Chart geometry (30 -> 150 families)
  const chartW = 320;
  const chartH = 176;
  const padL = 38;
  const padR = 14;
  const padT = 16;
  const padB = 28;
  const plotW = chartW - padL - padR;
  const plotH = chartH - padT - padB;

  const mapX = (families: number) => {
    const clamped = Math.min(150, Math.max(30, families));
    return padL + ((clamped - 30) / (150 - 30)) * plotW;
  };
  const mapY = (vnd: number) => {
    const clamped = Math.min(breakEvenCurve.maxYValue, Math.max(0, vnd));
    return padT + plotH - (clamped / breakEvenCurve.maxYValue) * plotH;
  };

  const firstPt = breakEvenCurve.points[0];
  const lastPt = breakEvenCurve.points[breakEvenCurve.points.length - 1];
  const revLinePoints = breakEvenCurve.points
    .map((p) => `${mapX(p.paidFamilies).toFixed(1)},${mapY(p.totalNetRevenue).toFixed(1)}`)
    .join(' ');
  const costLinePoints = breakEvenCurve.points
    .map((p) => `${mapX(p.paidFamilies).toFixed(1)},${mapY(p.totalCost).toFixed(1)}`)
    .join(' ');

  const beXVal = breakEvenCurve.exactBreakEvenFamilies;
  const beYVal = breakEvenCurve.exactBreakEvenRevenue;
  const beInRange =
    beXVal !== null && beYVal !== null && beXVal >= 30 && beXVal <= 150;

  // Shaded loss polygon (left of break-even) and profit polygon (right of break-even)
  const lossPolygonPoints = (() => {
    if (!firstPt || !lastPt) return '';
    if (beInRange && beXVal !== null && beYVal !== null) {
      return `${mapX(30).toFixed(1)},${mapY(firstPt.totalCost).toFixed(1)} ${mapX(beXVal).toFixed(1)},${mapY(beYVal).toFixed(1)} ${mapX(30).toFixed(1)},${mapY(firstPt.totalNetRevenue).toFixed(1)}`;
    }
    if (firstPt.totalNetRevenue < firstPt.totalCost && lastPt.totalNetRevenue < lastPt.totalCost) {
      return `${mapX(30).toFixed(1)},${mapY(firstPt.totalCost).toFixed(1)} ${mapX(150).toFixed(1)},${mapY(lastPt.totalCost).toFixed(1)} ${mapX(150).toFixed(1)},${mapY(lastPt.totalNetRevenue).toFixed(1)} ${mapX(30).toFixed(1)},${mapY(firstPt.totalNetRevenue).toFixed(1)}`;
    }
    return '';
  })();

  const profitPolygonPoints = (() => {
    if (!firstPt || !lastPt) return '';
    if (beInRange && beXVal !== null && beYVal !== null) {
      return `${mapX(beXVal).toFixed(1)},${mapY(beYVal).toFixed(1)} ${mapX(150).toFixed(1)},${mapY(lastPt.totalNetRevenue).toFixed(1)} ${mapX(150).toFixed(1)},${mapY(lastPt.totalCost).toFixed(1)}`;
    }
    if (firstPt.totalNetRevenue >= firstPt.totalCost && lastPt.totalNetRevenue >= lastPt.totalCost) {
      return `${mapX(30).toFixed(1)},${mapY(firstPt.totalNetRevenue).toFixed(1)} ${mapX(150).toFixed(1)},${mapY(lastPt.totalNetRevenue).toFixed(1)} ${mapX(150).toFixed(1)},${mapY(lastPt.totalCost).toFixed(1)} ${mapX(30).toFixed(1)},${mapY(firstPt.totalCost).toFixed(1)}`;
    }
    return '';
  })();

  const showCapital = sectionFilter === 'all' || sectionFilter === 'capital';
  const showRevenue = sectionFilter === 'all' || sectionFilter === 'revenue';
  const showBreakEven = sectionFilter === 'all' || sectionFilter === 'breakeven';

  // Comparison milestones for quick reference table
  const comparisonScales = [30, 75, 120, 150].map(
    (n) => breakEvenCurve.points.find((p) => p.paidFamilies === n)!
  );

  return (
    <div className="space-y-4">
      {/* Header & Scenario Switcher */}
      <section className="space-y-2.5">
        <div className="flex items-start justify-between gap-2">
          <div>
            <p className="text-[11px] font-semibold text-[#8A7152] tabular-nums">
              Đơn giá {(HOURLY_SERVICE_RATE / 1000).toLocaleString('vi-VN')}k/giờ ·{' '}
              {projection.sessionDurationHours}h/buổi · Hoa hồng {assumptions.platformTakeRatePct}% · BH mini {(MINI_INSURANCE_PER_SESSION / 1000).toLocaleString('vi-VN')}k/buổi
            </p>
            <h2 className="text-[17px] font-extrabold text-[#231F1C] mt-0.5 leading-snug">
              Tài chính và Kinh doanh
            </h2>
          </div>
          <button
            type="button"
            onClick={handleReset}
            className="min-h-[38px] px-2.5 py-1.5 rounded-xl bg-white border border-[#E5DDD0] text-xs font-bold text-[#615A52] hover:text-[#231F1C] flex items-center gap-1 shrink-0 transition-colors"
            title="Đặt lại giả định mặc định"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            <span>Mặc định</span>
          </button>
        </div>

        {/* 3 Preset Scenarios */}
        <div className="grid grid-cols-3 gap-1 p-1 bg-[#EAE4DB]/80 rounded-xl">
          {(['conservative', 'base', 'growth'] as const).map((id) => {
            const preset = SCENARIO_PRESETS[id];
            const active = scenario === id;
            return (
              <button
                key={id}
                type="button"
                onClick={() => applyPreset(id)}
                className={`relative min-h-[40px] px-2 py-1.5 rounded-lg text-[11px] font-bold transition-colors whitespace-nowrap ${
                  active
                    ? 'text-[#231F1C]'
                    : 'text-[#615A52] hover:text-[#231F1C]'
                }`}
              >
                {active && (
                  <motion.span
                    layoutId="finance-scenario-bg"
                    transition={SPRING_SNAPPY}
                    className="absolute inset-0 rounded-lg bg-white shadow-xs"
                    aria-hidden="true"
                  />
                )}
                <span className="relative z-10">{preset.label}</span>
              </button>
            );
          })}
        </div>

        {/* Quick Section Filter */}
        <div className="grid grid-cols-4 gap-1 p-1 bg-white border border-[#E7DFD3] rounded-xl">
          {(
            [
              { id: 'all', label: 'Tất cả' },
              { id: 'capital', label: 'Vốn ban đầu' },
              { id: 'revenue', label: 'Doanh thu' },
              { id: 'breakeven', label: 'Hòa vốn' },
            ] as const
          ).map((item) => {
            const isSelected = sectionFilter === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setSectionFilter(item.id)}
                className={`relative min-h-[36px] px-1.5 rounded-lg text-[11px] font-bold transition-colors whitespace-nowrap ${
                  isSelected
                    ? 'text-white'
                    : 'text-[#615A52] hover:text-[#231F1C]'
                }`}
              >
                {isSelected && (
                  <motion.span
                    layoutId="finance-section-filter-bg"
                    transition={SPRING_SNAPPY}
                    className="absolute inset-0 rounded-lg bg-[#231F1C]"
                    aria-hidden="true"
                  />
                )}
                <span className="relative z-10">{item.label}</span>
              </button>
            );
          })}
        </div>
      </section>

      {/* 1. KPI HERO CARD */}
      <section className="rounded-[24px] bg-gradient-to-br from-[#26211E] via-[#2F2823] to-[#3B3028] text-[#FAF9F6] p-4 space-y-3.5 shadow-[0_14px_30px_-14px_rgba(35,31,28,0.45)] border border-[#B08347]/35">
        <div className="flex items-start justify-between gap-2">
          <div>
            <p className="text-[11px] font-semibold text-[#D8C5A8]">
              Lợi nhuận ròng hàng tháng ({assumptions.paidFamilies} GĐ trả phí ·{' '}
              {assumptions.freeAppFamilies} hộ Free)
            </p>
            <p
              className={`text-[30px] font-extrabold tracking-tight leading-tight mt-1 tabular-nums ${
                isProfitable ? 'text-[#9FE2A4]' : 'text-[#FFB39A]'
              }`}
            >
              {isProfitable ? '+' : ''}
              {formatVndCompact(projection.monthlyNetProfit)}
              <span className="text-xs font-semibold text-[#D8CEC0] ml-1.5">
                / tháng
              </span>
            </p>
          </div>
          <div className="text-right shrink-0">
            <span
              className={`text-xs font-extrabold inline-flex items-center gap-1 ${
                isProfitable ? 'text-[#9FE2A4]' : 'text-[#FFB39A]'
              }`}
            >
              {isProfitable ? (
                <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
              ) : (
                <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
              )}
              <span>{isProfitable ? 'Đã có lãi' : 'Đang bù lỗ'}</span>
            </span>
            <p className="text-[11px] text-[#C8BDAF] mt-0.5 tabular-nums">
              Biên lãi {projection.profitMarginOnNetRevPct.toFixed(1).replace('.', ',')}%
            </p>
          </div>
        </div>

        <div className="border-t border-white/10 pt-3 grid grid-cols-3 gap-2.5">
          <div>
            <p className="text-[10px] text-[#C8BDAF]">Vốn ban đầu</p>
            <p className="text-base font-extrabold text-[#F5C689] tabular-nums mt-0.5">
              {formatVndCompact(projection.recommendedStartupCapital)}
            </p>
            <p className="text-[10px] text-[#B8ADA0] mt-0.5 tabular-nums">
              CAPEX {formatVndCompact(projection.totalCapex)}
            </p>
          </div>

          <div className="border-l border-white/10 pl-2.5">
            <p className="text-[10px] text-[#C8BDAF]">Doanh thu ròng</p>
            <p className="text-base font-extrabold text-white tabular-nums mt-0.5">
              {formatVndCompact(projection.totalNetRevenueMonthly)}
            </p>
            <p className="text-[10px] text-[#B8ADA0] mt-0.5 tabular-nums">
              QC {adRevSharePct}% · CTV {compRevSharePct}%
            </p>
          </div>

          <div className="border-l border-white/10 pl-2.5">
            <p className="text-[10px] text-[#C8BDAF]">Điểm hòa vốn</p>
            {breakEvenCurve.exactBreakEvenFamilies !== null ? (
              <>
                <p className="text-base font-extrabold text-[#9FE2A4] tabular-nums mt-0.5">
                  {Math.ceil(breakEvenCurve.exactBreakEvenFamilies)} GĐ
                </p>
                <p className="text-[10px] text-[#B8ADA0] mt-0.5 tabular-nums">
                  {assumptions.paidFamilies >=
                  Math.ceil(breakEvenCurve.exactBreakEvenFamilies)
                    ? `Vượt +${assumptions.paidFamilies - Math.ceil(breakEvenCurve.exactBreakEvenFamilies)} GĐ`
                    : `Thiếu ${Math.ceil(breakEvenCurve.exactBreakEvenFamilies) - assumptions.paidFamilies} GĐ`}
                </p>
              </>
            ) : (
              <>
                <p className="text-xs font-extrabold text-[#FFB39A] mt-0.5">
                  Chưa hòa vốn
                </p>
                <p className="text-[10px] text-[#B8ADA0] mt-0.5">
                  Cần tăng biên
                </p>
              </>
            )}
          </div>
        </div>
      </section>

      <AnimatedTabPanel
        tabKey={sectionFilter}
        tabOrder={FINANCE_SECTION_ORDER}
        className="space-y-4"
      >
      {/* 2. BIỂU ĐỒ ĐIỂM HÒA VỐN QUY MÔ 30–150 GIA ĐÌNH */}
      {showBreakEven && (
        <section className="card-elevated rounded-2xl p-4 space-y-3.5">
          <div className="flex items-start justify-between gap-2">
            <div>
              <h3 className="text-sm font-extrabold text-[#231F1C] flex items-center gap-2">
                <Crosshair className="w-4 h-4 text-[#E26B3B]" />
                <span>Biểu đồ Điểm hòa vốn (30 – 150 gia đình)</span>
              </h3>
              <p className="text-[11px] text-[#6B6257] mt-0.5">
                Giao điểm giữa Doanh thu ròng (Phí CTV + Quảng cáo) và Tổng chi phí vận hành
              </p>
            </div>
          </div>

          {/* Legend */}
          <div className="flex flex-wrap items-center gap-x-3.5 gap-y-1 text-[11px] font-semibold text-[#5A5248]">
            <span className="flex items-center gap-1.5">
              <span className="w-3 h-0.5 bg-[#2E7D32] inline-block rounded-full" />
              Doanh thu ròng
            </span>
            <span className="flex items-center gap-1.5">
              <span className="w-3 h-0.5 bg-[#D32F2F] inline-block rounded-full" />
              Tổng chi phí
            </span>
            <span className="flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded-full bg-[#E26B3B] inline-block" />
              Điểm hòa vốn
            </span>
          </div>

          {/* Crossing-Line Break-Even SVG */}
          <div className="rounded-xl bg-[#FAF8F4] border border-[#EAE2D6] p-2">
            <svg
              viewBox={`0 0 ${chartW} ${chartH}`}
              className="w-full h-auto overflow-visible"
              role="img"
              aria-label="Biểu đồ điểm hòa vốn từ 30 đến 150 gia đình"
            >
              {/* Horizontal grid lines + Y labels */}
              {[0, 0.25, 0.5, 0.75, 1].map((ratio) => {
                const yVal = breakEvenCurve.maxYValue * ratio;
                const yPos = mapY(yVal);
                return (
                  <g key={ratio}>
                    <line
                      x1={padL}
                      y1={yPos}
                      x2={chartW - padR}
                      y2={yPos}
                      stroke="#E7DFD3"
                      strokeWidth="1"
                      strokeDasharray={ratio === 0 ? undefined : '3 3'}
                    />
                    <text
                      x={padL - 5}
                      y={yPos + 3}
                      textAnchor="end"
                      fontSize="8.5"
                      fontWeight="600"
                      fill="#7A6F63"
                    >
                      {Math.round(yVal / 1_000_000)}tr
                    </text>
                  </g>
                );
              })}

              {/* Shaded Loss & Profit Areas */}
              {lossPolygonPoints && (
                <polygon points={lossPolygonPoints} fill="#D32F2F" fillOpacity="0.10" />
              )}
              {profitPolygonPoints && (
                <polygon points={profitPolygonPoints} fill="#2E7D32" fillOpacity="0.12" />
              )}

              {/* Current assumption vertical guide if inside 30-150 */}
              {assumptions.paidFamilies >= 30 && assumptions.paidFamilies <= 150 && (
                <line
                  x1={mapX(assumptions.paidFamilies)}
                  y1={padT}
                  x2={mapX(assumptions.paidFamilies)}
                  y2={padT + plotH}
                  stroke="#B08347"
                  strokeWidth="1.2"
                  strokeDasharray="3 2"
                />
              )}

              {/* Total Cost Line */}
              <polyline
                fill="none"
                stroke="#D32F2F"
                strokeWidth="2.2"
                strokeLinecap="round"
                strokeLinejoin="round"
                points={costLinePoints}
              />

              {/* Net Revenue Line */}
              <polyline
                fill="none"
                stroke="#2E7D32"
                strokeWidth="2.5"
                strokeLinecap="round"
                strokeLinejoin="round"
                points={revLinePoints}
              />

              {/* Selected inspected scale highlight vertical marker */}
              <line
                x1={mapX(inspectedScalePoint.paidFamilies)}
                y1={padT}
                x2={mapX(inspectedScalePoint.paidFamilies)}
                y2={padT + plotH}
                stroke="#231F1C"
                strokeOpacity="0.22"
                strokeWidth="1"
              />
              <circle
                cx={mapX(inspectedScalePoint.paidFamilies)}
                cy={mapY(inspectedScalePoint.totalNetRevenue)}
                r="3.5"
                fill="#2E7D32"
                stroke="#FFFFFF"
                strokeWidth="1.5"
              />
              <circle
                cx={mapX(inspectedScalePoint.paidFamilies)}
                cy={mapY(inspectedScalePoint.totalCost)}
                r="3.5"
                fill="#D32F2F"
                stroke="#FFFFFF"
                strokeWidth="1.5"
              />

              {/* Break-Even Intersection Dot + Label */}
              {beInRange && beXVal !== null && beYVal !== null && (
                <g>
                  <line
                    x1={mapX(beXVal)}
                    y1={mapY(beYVal)}
                    x2={mapX(beXVal)}
                    y2={padT + plotH}
                    stroke="#E26B3B"
                    strokeWidth="1.2"
                    strokeDasharray="2 2"
                  />
                  <circle
                    cx={mapX(beXVal)}
                    cy={mapY(beYVal)}
                    r="5"
                    fill="#E26B3B"
                    stroke="#FFFFFF"
                    strokeWidth="2"
                  />
                  <text
                    x={Math.min(chartW - padR - 36, Math.max(padL + 36, mapX(beXVal)))}
                    y={Math.max(padT + 10, mapY(beYVal) - 10)}
                    textAnchor="middle"
                    fontSize="9"
                    fontWeight="800"
                    fill="#C84B1B"
                  >
                    Hòa vốn: {Math.ceil(beXVal)} GĐ
                  </text>
                </g>
              )}

              {/* X-Axis Labels */}
              {[30, 60, 90, 120, 150].map((tick) => (
                <text
                  key={tick}
                  x={mapX(tick)}
                  y={chartH - 7}
                  textAnchor="middle"
                  fontSize="9"
                  fontWeight={tick === inspectedScalePoint.paidFamilies ? '800' : '600'}
                  fill={tick === inspectedScalePoint.paidFamilies ? '#231F1C' : '#7A6F63'}
                >
                  {tick} GĐ
                </text>
              ))}
            </svg>
          </div>

          {/* Tap Scale Selector (30 -> 150) */}
          <div className="space-y-2">
            <div className="grid grid-cols-5 gap-1">
              {[30, 60, 90, 120, 150].map((scaleVal) => {
                const active = inspectedScalePoint.paidFamilies === scaleVal;
                return (
                  <button
                    key={scaleVal}
                    type="button"
                    onClick={() => setSelectedScaleFamilies(scaleVal)}
                    className={`min-h-[38px] rounded-xl text-[11px] font-bold tabular-nums transition-colors ${
                      active
                        ? 'bg-[#231F1C] text-white'
                        : 'bg-[#F3EFE8] text-[#615A52] hover:bg-[#EAE2D6]'
                    }`}
                  >
                    {scaleVal} GĐ
                  </button>
                );
              })}
            </div>

            {/* Detail Box for Inspected Scale */}
            <div className="rounded-xl bg-[#FAF7F2] border border-[#EAE2D6] p-3 space-y-2 text-xs">
              <div className="flex items-center justify-between gap-2">
                <span className="font-extrabold text-[#231F1C] tabular-nums">
                  Mốc {inspectedScalePoint.paidFamilies} GĐ trả phí ·{' '}
                  {inspectedScalePoint.freeFamilies} hộ App miễn phí
                </span>
                <span
                  className={`font-extrabold tabular-nums ${
                    inspectedScalePoint.netProfit >= 0
                      ? 'text-[#2E7D32]'
                      : 'text-[#D32F2F]'
                  }`}
                >
                  {inspectedScalePoint.netProfit >= 0 ? 'Lãi +' : 'Lỗ '}
                  {formatVndCompact(inspectedScalePoint.netProfit)}
                </span>
              </div>
              <div className="grid grid-cols-3 gap-2 pt-1.5 border-t border-[#EAE2D6] text-[11px] tabular-nums">
                <div>
                  <p className="text-[#7A6F63]">Phí Bạn đồng hành</p>
                  <p className="font-bold text-[#E26B3B] mt-0.5">
                    {formatVndCompact(inspectedScalePoint.companionNetRevenue)}
                  </p>
                </div>
                <div>
                  <p className="text-[#7A6F63]">Quảng cáo App</p>
                  <p className="font-bold text-[#2E7D32] mt-0.5">
                    {formatVndCompact(inspectedScalePoint.adRevenue)}
                  </p>
                </div>
                <div>
                  <p className="text-[#7A6F63]">Tổng chi phí</p>
                  <p className="font-bold text-[#231F1C] mt-0.5">
                    {formatVndCompact(inspectedScalePoint.totalCost)}
                  </p>
                </div>
              </div>
            </div>
          </div>

          {/* Compact 4-Milestone Comparison Table (30 / 75 / 120 / 150 GĐ) */}
          <div className="overflow-x-auto">
            <table className="w-full text-[11px] tabular-nums border-collapse">
              <thead>
                <tr className="border-b border-[#E7DFD3] text-[#7A6F63]">
                  <th className="py-1.5 text-left font-bold">Quy mô</th>
                  <th className="py-1.5 text-right font-bold">Phí CTV</th>
                  <th className="py-1.5 text-right font-bold">Quảng cáo</th>
                  <th className="py-1.5 text-right font-bold">Chi phí</th>
                  <th className="py-1.5 text-right font-bold">Lãi/Lỗ</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#F2ECE3]">
                {comparisonScales.map((row) => (
                  <tr key={row.paidFamilies}>
                    <td className="py-2 font-extrabold text-[#231F1C]">
                      {row.paidFamilies} GĐ
                    </td>
                    <td className="py-2 text-right font-semibold text-[#4A433C]">
                      {formatVndCompact(row.companionNetRevenue)}
                    </td>
                    <td className="py-2 text-right font-semibold text-[#2E7D32]">
                      {formatVndCompact(row.adRevenue)}
                    </td>
                    <td className="py-2 text-right font-semibold text-[#615A52]">
                      {formatVndCompact(row.totalCost)}
                    </td>
                    <td
                      className={`py-2 text-right font-extrabold ${
                        row.netProfit >= 0 ? 'text-[#2E7D32]' : 'text-[#D32F2F]'
                      }`}
                    >
                      {row.netProfit >= 0 ? '+' : ''}
                      {formatVndCompact(row.netProfit)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}

      {/* 3. BẢNG DỰ TOÁN VỐN BAN ĐẦU (CAPEX + QUỸ BÙ LỖ + DỰ PHÒNG) */}
      {showCapital && (
        <section className="card-elevated rounded-2xl p-4 space-y-3.5">
          <div className="flex items-start justify-between gap-2">
            <div>
              <h3 className="text-sm font-extrabold text-[#231F1C] flex items-center gap-2">
                <Wallet className="w-4 h-4 text-[#B08347]" />
                <span>Bảng dự toán Vốn ban đầu</span>
              </h3>
              <p className="text-[11px] text-[#6B6257] mt-0.5">
                Bao gồm chi phí thiết lập ban đầu (CAPEX) và quỹ dự phòng tới khi có lãi
              </p>
            </div>
            <span className="text-sm font-extrabold text-[#E26B3B] tabular-nums shrink-0">
              {formatVndCompact(projection.recommendedStartupCapital)}
            </span>
          </div>

          {/* Capital Allocation Stacked Bar */}
          <div className="space-y-1.5">
            <div className="flex flex-wrap items-center justify-between gap-1 text-[10px] font-semibold text-[#615A52] tabular-nums">
              <span>Thiết lập ({capexSharePct}%)</span>
              <span>Bù lỗ đầu ({burnSharePct}%)</span>
              <span>Dự phòng ({bufferSharePct}%)</span>
            </div>
            <div className="h-2.5 w-full rounded-full overflow-hidden bg-[#EFEAE2] flex">
              <div
                className="h-full bg-[#B08347] transition-all duration-200"
                style={{ width: `${capexSharePct}%` }}
              />
              <div
                className="h-full bg-[#E26B3B] transition-all duration-200"
                style={{ width: `${burnSharePct}%` }}
              />
              <div
                className="h-full bg-[#2E7D32] transition-all duration-200"
                style={{ width: `${bufferSharePct}%` }}
              />
            </div>
          </div>

          {/* Itemized CAPEX Table */}
          <div className="divide-y divide-[#F0EAE0]">
            {assumptions.capexItems.map((item, idx) => {
              const itemShare =
                projection.totalCapex > 0 && item.enabled
                  ? Math.round((item.amount / projection.totalCapex) * 100)
                  : 0;
              return (
                <div
                  key={item.id}
                  className={`py-2.5 flex items-start justify-between gap-2 transition-opacity ${
                    item.enabled ? 'opacity-100' : 'opacity-50'
                  }`}
                >
                  <button
                    type="button"
                    onClick={() => toggleCapexItem(item.id)}
                    className="flex items-start gap-2.5 text-left min-w-0 flex-1"
                  >
                    <span
                      className={`mt-0.5 w-5 h-5 rounded-md flex items-center justify-center shrink-0 border transition-colors ${
                        item.enabled
                          ? 'bg-[#2E7D32] border-[#2E7D32] text-white'
                          : 'bg-white border-[#CFC6B8] text-transparent'
                      }`}
                    >
                      <Check className="w-3.5 h-3.5" />
                    </span>
                    <div className="min-w-0">
                      <p className="text-xs font-bold text-[#231F1C] leading-snug">
                        {idx + 1}. {item.label}{' '}
                        {item.enabled && (
                          <span className="text-[10px] font-semibold text-[#8A7152] tabular-nums">
                            · {itemShare}%
                          </span>
                        )}
                      </p>
                      <p className="text-[11px] text-[#7A6F63] leading-snug mt-0.5">
                        {item.detail}
                      </p>
                    </div>
                  </button>

                  <div className="flex items-center gap-1 shrink-0">
                    <button
                      type="button"
                      onClick={() => adjustCapexAmount(item.id, -5)}
                      disabled={!item.enabled || item.amount <= 0}
                      aria-label={`Giảm 5 triệu cho ${item.label}`}
                      className="w-7 h-7 rounded-lg bg-[#F3EFE8] hover:bg-[#E7DFD3] disabled:opacity-40 text-xs font-extrabold text-[#231F1C] flex items-center justify-center"
                    >
                      -
                    </button>
                    <span className="min-w-[46px] text-center text-xs font-extrabold text-[#231F1C] tabular-nums">
                      {formatVndCompact(item.amount)}
                    </span>
                    <button
                      type="button"
                      onClick={() => adjustCapexAmount(item.id, 5)}
                      disabled={!item.enabled}
                      aria-label={`Tăng 5 triệu cho ${item.label}`}
                      className="w-7 h-7 rounded-lg bg-[#F3EFE8] hover:bg-[#E7DFD3] disabled:opacity-40 text-xs font-extrabold text-[#231F1C] flex items-center justify-center"
                    >
                      +
                    </button>
                  </div>
                </div>
              );
            })}
          </div>

          {/* Summary Rows */}
          <div className="rounded-xl bg-[#FAF7F2] border border-[#EAE2D6] p-3 space-y-1.5 text-xs">
            <div className="flex items-center justify-between gap-2">
              <span className="text-[#615A52]">A. Tổng chi phí thiết lập (CAPEX)</span>
              <span className="font-bold text-[#231F1C] tabular-nums">
                {formatVndFull(projection.totalCapex)}
              </span>
            </div>
            <div className="flex items-center justify-between gap-2">
              <span className="text-[#615A52]">
                B. Quỹ bù lỗ vận hành giai đoạn đầu
              </span>
              <span className="font-bold text-[#231F1C] tabular-nums">
                {formatVndFull(projection.peakOperatingBurn)}
              </span>
            </div>
            <div className="flex items-center justify-between gap-2">
              <span className="text-[#615A52]">
                C. Quỹ dự phòng an toàn (1,5 tháng định phí)
              </span>
              <span className="font-bold text-[#231F1C] tabular-nums">
                {formatVndFull(projection.safetyBuffer)}
              </span>
            </div>
            <div className="pt-2 mt-1 border-t border-[#E5DCCF] flex items-center justify-between gap-2">
              <span className="font-extrabold text-[#231F1C]">
                Tổng vốn ban đầu cần chuẩn bị (A + B + C)
              </span>
              <span className="text-sm font-extrabold text-[#E26B3B] tabular-nums shrink-0">
                {formatVndFull(projection.recommendedStartupCapital)}
              </span>
            </div>
          </div>
        </section>
      )}

      {/* 4. DOANH THU DỰ KIẾN: PHÍ DỊCH VỤ BẠN ĐỒNG HÀNH & QUẢNG CÁO */}
      {showRevenue && (
        <section className="card-elevated rounded-2xl p-4 space-y-4">
          <div className="flex items-start justify-between gap-2">
            <div>
              <h3 className="text-sm font-extrabold text-[#231F1C] flex items-center gap-2">
                <Coins className="w-4 h-4 text-[#2E7D32]" />
                <span>Doanh thu dự kiến & Báo cáo Thu – Chi</span>
              </h3>
              <p className="text-[11px] text-[#6B6257] mt-0.5">
                Phân tách rõ Phí dịch vụ Bạn đồng hành và Quảng cáo App miễn phí
              </p>
            </div>
            <span className="text-xs font-extrabold text-[#231F1C] tabular-nums shrink-0">
              {formatVndCompact(projection.totalNetRevenueMonthly)}/th
            </span>
          </div>

          {/* Stacked Revenue Mix Bar */}
          <div className="space-y-1.5">
            <div className="flex items-center justify-between text-[11px] font-semibold text-[#615A52] tabular-nums">
              <span>Phí Bạn đồng hành ({compRevSharePct}%)</span>
              <span>Quảng cáo App ({adRevSharePct}%)</span>
            </div>
            <div className="h-2.5 w-full rounded-full overflow-hidden bg-[#EFEAE2] flex">
              <div
                className="h-full bg-[#E26B3B] transition-all duration-200"
                style={{ width: `${compRevSharePct}%` }}
              />
              <div
                className="h-full bg-[#2E7D32] transition-all duration-200"
                style={{ width: `${adRevSharePct}%` }}
              />
            </div>
          </div>

          {/* Part A: Companion Service Fee Table (Combo 8 vs Combo 12) */}
          <div className="space-y-2">
            <div className="flex items-center justify-between text-xs">
              <span className="font-extrabold text-[#231F1C] flex items-center gap-1.5">
                <Users className="w-3.5 h-3.5 text-[#E26B3B]" />
                <span>A. Phí dịch vụ Bạn đồng hành ({assumptions.platformTakeRatePct}%)</span>
              </span>
              <span className="font-extrabold text-[#E26B3B] tabular-nums">
                +{formatVndCompact(projection.companionNetRevenueMonthly)}
              </span>
            </div>

            <div className="overflow-x-auto rounded-xl border border-[#EFEAE2] bg-[#FAF8F4] px-2.5 py-1.5">
              <table className="w-full text-[11px] tabular-nums border-collapse">
                <thead>
                  <tr className="border-b border-[#EAE2D6] text-[#7A6F63]">
                    <th className="py-1.5 text-left font-bold">Gói dịch vụ</th>
                    <th className="py-1.5 text-right font-bold">Số GĐ</th>
                    <th className="py-1.5 text-right font-bold">GMV</th>
                    <th className="py-1.5 text-right font-bold">Trả CTV</th>
                    <th className="py-1.5 text-right font-bold">Thu ròng</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#EFEAE2]">
                  <tr>
                    <td className="py-2 font-bold text-[#231F1C]">
                      Combo 8 buổi ({projection.sessionDurationHours}h/buổi)
                      <span className="block text-[10px] font-medium text-[#7A6F63]">
                        {formatVndCompact(revenueDetails.combo8.price)}/tháng
                      </span>
                    </td>
                    <td className="py-2 text-right font-bold text-[#231F1C]">
                      {revenueDetails.combo8.families}
                    </td>
                    <td className="py-2 text-right text-[#615A52]">
                      {formatVndCompact(revenueDetails.combo8.gmv)}
                    </td>
                    <td className="py-2 text-right text-[#615A52]">
                      {formatVndCompact(revenueDetails.combo8.companionPayout)}
                    </td>
                    <td className="py-2 text-right font-extrabold text-[#E26B3B]">
                      +{formatVndCompact(revenueDetails.combo8.platformNet)}
                    </td>
                  </tr>
                  <tr>
                    <td className="py-2 font-bold text-[#231F1C]">
                      Combo 12 buổi ({projection.sessionDurationHours}h/buổi)
                      <span className="block text-[10px] font-medium text-[#7A6F63]">
                        {formatVndCompact(revenueDetails.combo12.price)}/tháng
                      </span>
                    </td>
                    <td className="py-2 text-right font-bold text-[#231F1C]">
                      {revenueDetails.combo12.families}
                    </td>
                    <td className="py-2 text-right text-[#615A52]">
                      {formatVndCompact(revenueDetails.combo12.gmv)}
                    </td>
                    <td className="py-2 text-right text-[#615A52]">
                      {formatVndCompact(revenueDetails.combo12.companionPayout)}
                    </td>
                    <td className="py-2 text-right font-extrabold text-[#E26B3B]">
                      +{formatVndCompact(revenueDetails.combo12.platformNet)}
                    </td>
                  </tr>
                </tbody>
              </table>
            </div>
          </div>

          {/* Part B: Free App Advertising Revenue Breakdown */}
          <div className="space-y-2">
            <div className="flex items-center justify-between text-xs">
              <span className="font-extrabold text-[#231F1C] flex items-center gap-1.5">
                <Megaphone className="w-3.5 h-3.5 text-[#2E7D32]" />
                <span>
                  B. Quảng cáo App miễn phí ({assumptions.freeAppFamilies.toLocaleString('vi-VN')} hộ)
                </span>
              </span>
              <span className="font-extrabold text-[#2E7D32] tabular-nums">
                +{formatVndCompact(projection.adRevenueMonthly)}
              </span>
            </div>

            <div className="divide-y divide-[#EFEAE2] rounded-xl border border-[#EFEAE2] bg-[#FAF8F4] px-3">
              {revenueDetails.adChannels.map((ch) => (
                <div
                  key={ch.id}
                  className="py-2 flex items-start justify-between gap-2.5 text-xs"
                >
                  <div className="min-w-0">
                    <p className="font-bold text-[#231F1C] leading-snug">
                      {ch.label}{' '}
                      <span className="text-[10px] font-semibold text-[#2E7D32] tabular-nums">
                        · {ch.sharePct}%
                      </span>
                    </p>
                    <p className="text-[11px] text-[#7A6F63] leading-snug mt-0.5">
                      {ch.placement}
                    </p>
                  </div>
                  <span className="font-extrabold text-[#2E7D32] tabular-nums shrink-0">
                    +{formatVndCompact(ch.monthlyRevenue)}
                  </span>
                </div>
              ))}
            </div>
          </div>

          {/* Part C: Operating Costs & Monthly Net Profit Ledger */}
          <div className="divide-y divide-[#F0EAE0] text-xs pt-1 border-t border-[#EAE2D6]">
            <div className="py-2 flex items-center justify-between gap-2">
              <span className="font-extrabold text-[#231F1C]">
                Tổng Doanh thu ròng (A + B)
              </span>
              <span className="text-sm font-extrabold text-[#231F1C] tabular-nums">
                {formatVndFull(projection.totalNetRevenueMonthly)}
              </span>
            </div>

            <div className="py-2 flex items-center justify-between gap-2 bg-[#F4FAF4] -mx-4 px-4">
              <div>
                <p className="font-bold text-[#2E7D32]">
                  Quỹ Bảo hiểm mini chuyến đi ({formatVndFull(MINI_INSURANCE_PER_SESSION)}/buổi)
                </p>
                <p className="text-[11px] text-[#526B55] tabular-nums">
                  Thu hộ gia đình {formatVndFull(projection.miniInsurancePerPaidFamily)}/GĐ/tháng · Tách riêng doanh thu, chi trả bảo vệ rủi ro (Năm 1: {formatVndCompact(projection.year1TotalMiniInsurance)})
                </p>
              </div>
              <span className="font-extrabold text-[#2E7D32] tabular-nums shrink-0">
                {formatVndCompact(projection.miniInsuranceMonthly)}
              </span>
            </div>

            <div className="py-2 flex items-center justify-between gap-2 bg-[#FFF9F0] -mx-4 px-4">
              <div>
                <p className="font-bold text-[#8A6126]">
                  Tài trợ BH mini suất 2h miễn phí/tuần ({formatVndFull(VARIABLE_COST_PAID_BREAKDOWN.freeWeeklyInsuranceSponsor)}/GĐ/tháng)
                </p>
                <p className="text-[11px] text-[#7A6340] tabular-nums">
                  4 buổi 2h miễn phí/tháng · Nhân sự 0đ từ quỹ 3h công ích/tuần của CTV · Đã tính trong biến phí
                </p>
              </div>
              <span className="font-extrabold text-[#8A6126] tabular-nums shrink-0">
                {formatVndCompact(projection.freeQuotaInsuranceSponsorMonthly)}
              </span>
            </div>

            <div className="py-2 flex items-center justify-between gap-2">
              <div>
                <p className="font-bold text-[#231F1C]">
                  Biến phí AI, Cloud, Bảo hiểm & Thanh toán
                </p>
                <p className="text-[11px] text-[#8E867B] tabular-nums">
                  {formatVndCompact(projection.variableCostPerPaidFamily)}/GĐ trả phí (AI{' '}
                  {formatVndCompact(VARIABLE_COST_PAID_BREAKDOWN.aiAndCloud)}, BH{' '}
                  {formatVndCompact(VARIABLE_COST_PAID_BREAKDOWN.insuranceAndCare)}, tài trợ 2h/tuần{' '}
                  {formatVndCompact(VARIABLE_COST_PAID_BREAKDOWN.freeWeeklyInsuranceSponsor)}, cổng{' '}
                  {formatVndCompact(VARIABLE_COST_PAID_BREAKDOWN.paymentAndBonus)}) ·{' '}
                  {formatVndCompact(VARIABLE_COST_FREE_PER_FAMILY)}/hộ Free
                </p>
              </div>
              <span className="font-bold text-[#B71C1C] tabular-nums shrink-0">
                -{formatVndFull(projection.totalVariableCostMonthly)}
              </span>
            </div>

            <div className="py-2 space-y-1.5">
              <div className="flex items-center justify-between gap-2">
                <p className="font-bold text-[#231F1C]">
                  Định phí vận hành cố định hàng tháng
                </p>
                <span className="font-bold text-[#B71C1C] tabular-nums shrink-0">
                  -{formatVndFull(assumptions.fixedMonthlyOpex)}
                </span>
              </div>
              <div className="pl-2.5 space-y-1 border-l border-[#EAE2D6]">
                {projection.fixedOpexBreakdown.map((row) => (
                  <div
                    key={row.label}
                    className="flex items-start justify-between gap-2 text-[11px]"
                  >
                    <span className="text-[#6B6257]">{row.label}</span>
                    <span className="font-semibold text-[#4A433C] tabular-nums shrink-0">
                      {formatVndCompact(row.amount)}
                    </span>
                  </div>
                ))}
              </div>
            </div>

            <div className="pt-3 flex items-center justify-between gap-2">
              <div>
                <p className="text-sm font-extrabold text-[#231F1C]">
                  Lợi nhuận ròng trước thuế (EBITDA)
                </p>
                <p className="text-[11px] text-[#6B6257] tabular-nums">
                  Lãi gộp sau biến phí:{' '}
                  {formatVndFull(projection.contributionPerPaidFamily)}/GĐ trả phí ·{' '}
                  {formatVndFull(projection.contributionPerFreeFamily)}/hộ Free
                </p>
              </div>
              <span
                className={`text-base font-extrabold tabular-nums shrink-0 ${
                  isProfitable ? 'text-[#2E7D32]' : 'text-[#D32F2F]'
                }`}
              >
                {isProfitable ? '+' : ''}
                {formatVndFull(projection.monthlyNetProfit)}
              </span>
            </div>
          </div>
        </section>
      )}

      {/* 5. INTERACTIVE ASSUMPTION SLIDERS */}
      <section className="card-elevated rounded-2xl p-4 space-y-4">
        <div className="flex items-center justify-between gap-2">
          <h3 className="text-sm font-extrabold text-[#231F1C] flex items-center gap-2">
            <SlidersHorizontal className="w-4 h-4 text-[#E26B3B]" />
            <span>Tùy chỉnh thông số mô phỏng</span>
          </h3>
          <span className="text-[11px] font-semibold text-[#8A7152]">
            Cập nhật tức thì
          </span>
        </div>

        <div className="space-y-3.5">
          {/* Slider 1: Paid Companion Families */}
          <div className="space-y-1.5">
            <div className="flex items-center justify-between text-xs">
              <label
                htmlFor="slider-paid-families"
                className="font-bold text-[#231F1C]"
              >
                Gia đình đặt gói Bạn đồng hành
              </label>
              <span className="font-extrabold text-[#E26B3B] tabular-nums">
                {assumptions.paidFamilies} gia đình
              </span>
            </div>
            <input
              id="slider-paid-families"
              type="range"
              min={30}
              max={150}
              step={5}
              value={Math.min(150, Math.max(30, assumptions.paidFamilies))}
              onChange={(e) => updateField('paidFamilies', Number(e.target.value))}
              className="w-full h-2 accent-[#E26B3B] cursor-pointer"
            />
            <div className="flex justify-between text-[10px] text-[#8A7E71] tabular-nums">
              <span>30 GĐ</span>
              <span>90 GĐ</span>
              <span>150 GĐ</span>
            </div>
          </div>

          {/* Slider 2: Free App Families */}
          <div className="space-y-1.5 pt-2 border-t border-[#F2ECE3]">
            <div className="flex items-center justify-between text-xs">
              <label
                htmlFor="slider-free-families"
                className="font-bold text-[#231F1C]"
              >
                Hộ dùng App miễn phí (xem quảng cáo)
              </label>
              <span className="font-extrabold text-[#2E7D32] tabular-nums">
                {assumptions.freeAppFamilies.toLocaleString('vi-VN')} hộ
              </span>
            </div>
            <input
              id="slider-free-families"
              type="range"
              min={100}
              max={1500}
              step={25}
              value={assumptions.freeAppFamilies}
              onChange={(e) => updateField('freeAppFamilies', Number(e.target.value))}
              className="w-full h-2 accent-[#2E7D32] cursor-pointer"
            />
          </div>

          {/* Selector: Session Duration 1h | 2h | 3h */}
          <div className="space-y-1.5 pt-2 border-t border-[#F2ECE3]">
            <div className="flex items-center justify-between text-xs gap-2">
              <span className="font-bold text-[#231F1C]">
                Thời lượng trung bình mỗi buổi
              </span>
              <span className="font-extrabold text-[#E26B3B] tabular-nums whitespace-nowrap">
                {projection.sessionDurationHours} giờ ·{' '}
                {formatVndCompact(projection.sessionServiceFee)}/buổi
              </span>
            </div>
            <div
              className="grid grid-cols-3 gap-1 bg-[#F3EFE8] p-1 rounded-xl"
              role="radiogroup"
              aria-label="Chọn thời lượng trung bình mỗi buổi"
            >
              {([1, 2, 3] as const).map((hours) => {
                const active = projection.sessionDurationHours === hours;
                const priceK = (hours * HOURLY_SERVICE_RATE) / 1000;
                return (
                  <button
                    key={hours}
                    type="button"
                    role="radio"
                    aria-checked={active}
                    onClick={() => updateField('sessionDurationHours', hours)}
                    className={`relative min-h-[44px] px-2 py-1 rounded-lg text-[11px] font-extrabold transition-colors whitespace-nowrap tabular-nums ${
                      active ? 'text-[#231F1C]' : 'text-[#615A52] hover:text-[#231F1C]'
                    }`}
                  >
                    {active && (
                      <motion.span
                        layoutId="finance-duration-bg"
                        transition={SPRING_SNAPPY}
                        className="absolute inset-0 rounded-lg bg-white shadow-2xs border border-[#E6DDD0]"
                        aria-hidden="true"
                      />
                    )}
                    <span className="relative z-10">
                      {hours} giờ ({priceK}k)
                    </span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Slider 3: Platform Take Rate (5-Tier CTV Blended 30%-60%) */}
          <div className="space-y-2 pt-2 border-t border-[#F2ECE3]">
            <div className="flex items-center justify-between text-xs gap-2">
              <label
                htmlFor="slider-take-rate"
                className="font-bold text-[#231F1C]"
              >
                Hoa hồng bình quân 5 hạng CTV (120k/giờ)
              </label>
              <span className="font-extrabold text-[#231F1C] tabular-nums whitespace-nowrap">
                {assumptions.platformTakeRatePct}% · CTV nhận{' '}
                {100 - assumptions.platformTakeRatePct}%
              </span>
            </div>
            <input
              id="slider-take-rate"
              type="range"
              min={20}
              max={60}
              step={1}
              value={assumptions.platformTakeRatePct}
              onChange={(e) =>
                updateField('platformTakeRatePct', Number(e.target.value))
              }
              className="w-full h-2 accent-[#231F1C] cursor-pointer"
            />
            <p className="text-[11px] text-[#6B6257] tabular-nums">
              Thù lao bình quân CTV: ~
              {formatVndFull(projection.avgCompanionPayoutPerSession)}/buổi{' '}
              {projection.sessionDurationHours}h (
              {formatVndFull(projection.avgCompanionHourlyRate)}/giờ) · Hoa hồng:{' '}
              {formatVndFull(projection.avgPlatformCommissionPerSession)}/buổi
            </p>

            {/* 5-Tier CTV Commission & Vietnam Wage Benchmark Reference Card */}
            <div className="rounded-xl bg-[#FAF7F2] border border-[#E6DDD0] p-2.5 space-y-2">
              <div className="flex items-center justify-between gap-2 text-[10.5px]">
                <span className="font-extrabold text-[#231F1C]">
                  Biểu hoa hồng 5 hạng CTV (Đồng 60% → Kim Cương 30%)
                </span>
                <span className="font-bold text-[#2E7D32] tabular-nums whitespace-nowrap">
                  Chuẩn VN: 48k–84k/h
                </span>
              </div>
              <div className="grid grid-cols-5 gap-1 text-center tabular-nums">
                {CTV_TIERS.map((tier) => (
                  <button
                    key={tier.id}
                    type="button"
                    onClick={() =>
                      updateField('platformTakeRatePct', tier.platformCommissionPct)
                    }
                    title={`Thử kịch bản 100% ${tier.name} (${tier.platformCommissionPct}% nền tảng)`}
                    className={`rounded-lg px-1 py-1.5 border transition-colors ${
                      assumptions.platformTakeRatePct === tier.platformCommissionPct
                        ? 'bg-[#231F1C] text-[#FAF9F6] border-[#231F1C]'
                        : 'bg-white text-[#231F1C] border-[#E4DACB] hover:border-[#B08347]'
                    }`}
                  >
                    <span className="block text-[9.5px] font-extrabold truncate">
                      {tier.shortName}
                    </span>
                    <span
                      className={`block text-[10px] font-extrabold mt-0.5 ${
                        assumptions.platformTakeRatePct === tier.platformCommissionPct
                          ? 'text-[#F5C689]'
                          : 'text-[#E26B3B]'
                      }`}
                    >
                      NT {tier.platformCommissionPct}%
                    </span>
                    <span
                      className={`block text-[9px] font-semibold ${
                        assumptions.platformTakeRatePct === tier.platformCommissionPct
                          ? 'text-[#9FE2A4]'
                          : 'text-[#2E7D32]'
                      }`}
                    >
                      {(tier.ctvHourlyRate / 1000).toLocaleString('vi-VN')}k/h
                    </span>
                  </button>
                ))}
              </div>
              <p className="text-[10px] text-[#6B6257] leading-snug tabular-nums">
                Bình quân đội ngũ theo kịch bản:{' '}
                <strong className="text-[#231F1C]">
                  Thận trọng {CTV_FLEET_MIX_BY_SCENARIO.conservative.blendedPlatformTakeRatePct}%
                </strong>{' '}
                ·{' '}
                <strong className="text-[#231F1C]">
                  Mục tiêu {CTV_FLEET_MIX_BY_SCENARIO.base.blendedPlatformTakeRatePct}%
                </strong>{' '}
                ·{' '}
                <strong className="text-[#231F1C]">
                  Mở rộng {CTV_FLEET_MIX_BY_SCENARIO.growth.blendedPlatformTakeRatePct}%
                </strong>{' '}
                (chạm từng bậc ở trên để mô phỏng nhanh).
              </p>
            </div>
          </div>

          {/* Slider 4: Ad Revenue per Free Family */}
          <div className="space-y-1.5 pt-2 border-t border-[#F2ECE3]">
            <div className="flex items-center justify-between text-xs">
              <label
                htmlFor="slider-ad-arpu"
                className="font-bold text-[#231F1C]"
              >
                Doanh thu quảng cáo / hộ dùng App miễn phí
              </label>
              <span className="font-extrabold text-[#2E7D32] tabular-nums">
                {formatVndFull(assumptions.adRevenuePerFreeFamily)}/tháng
              </span>
            </div>
            <input
              id="slider-ad-arpu"
              type="range"
              min={5000}
              max={40000}
              step={1000}
              value={assumptions.adRevenuePerFreeFamily}
              onChange={(e) =>
                updateField('adRevenuePerFreeFamily', Number(e.target.value))
              }
              className="w-full h-2 accent-[#2E7D32] cursor-pointer"
            />
          </div>

          {/* Slider 5: Combo 12 Share */}
          <div className="space-y-1.5 pt-2 border-t border-[#F2ECE3]">
            <div className="flex items-center justify-between text-xs">
              <label
                htmlFor="slider-combo12"
                className="font-bold text-[#231F1C]"
              >
                Tỷ lệ chọn Combo 12 buổi ({formatVndCompact(projection.combo12Price)})
              </label>
              <span className="font-extrabold text-[#231F1C] tabular-nums">
                {assumptions.combo12SharePct}% Combo 12 ·{' '}
                {100 - assumptions.combo12SharePct}% Combo 8
              </span>
            </div>
            <input
              id="slider-combo12"
              type="range"
              min={0}
              max={100}
              step={5}
              value={assumptions.combo12SharePct}
              onChange={(e) => updateField('combo12SharePct', Number(e.target.value))}
              className="w-full h-2 accent-[#B08347] cursor-pointer"
            />
          </div>

          {/* Slider 6: Fixed Monthly OPEX */}
          <div className="space-y-1.5 pt-2 border-t border-[#F2ECE3]">
            <div className="flex items-center justify-between text-xs">
              <label
                htmlFor="slider-fixed-opex"
                className="font-bold text-[#231F1C]"
              >
                Định phí vận hành cố định / tháng
              </label>
              <span className="font-extrabold text-[#B71C1C] tabular-nums">
                {formatVndCompact(assumptions.fixedMonthlyOpex)}
              </span>
            </div>
            <input
              id="slider-fixed-opex"
              type="range"
              min={20_000_000}
              max={80_000_000}
              step={2_000_000}
              value={assumptions.fixedMonthlyOpex}
              onChange={(e) => updateField('fixedMonthlyOpex', Number(e.target.value))}
              className="w-full h-2 accent-[#B71C1C] cursor-pointer"
            />
          </div>
        </div>
      </section>

      {/* 6. LỘ TRÌNH DÒNG TIỀN 12 THÁNG & THỜI ĐIỂM HOÀN VỐN */}
      {showBreakEven && (
        <section className="card-elevated rounded-2xl p-4 space-y-3.5">
          <div className="flex items-start justify-between gap-2">
            <div>
              <h3 className="text-sm font-extrabold text-[#231F1C] flex items-center gap-2">
                <TrendingUp className="w-4 h-4 text-[#E26B3B]" />
                <span>Lộ trình dòng tiền 12 tháng</span>
              </h3>
              <p className="text-[11px] text-[#6B6257] mt-0.5">
                Chạm vào từng tháng để xem tiến độ đạt hòa vốn & hoàn vốn đầu tư
              </p>
            </div>
            <BarChart3 className="w-4 h-4 text-[#8A7152] shrink-0 mt-0.5" />
          </div>

          <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] font-semibold text-[#5A5248] tabular-nums">
            <span>
              Hòa vốn vận hành:{' '}
              <strong className="text-[#2E7D32]">
                {projection.operationalBreakEvenMonth
                  ? `Tháng ${projection.operationalBreakEvenMonth}`
                  : 'Sau năm 1'}
              </strong>
            </span>
            <span aria-hidden="true">·</span>
            <span>
              Hoàn vốn ban đầu:{' '}
              <strong className="text-[#E26B3B]">
                {projection.estimatedPaybackMonthsTotal
                  ? `Khoảng tháng ${projection.estimatedPaybackMonthsTotal}`
                  : 'Cần mở rộng thêm'}
              </strong>
            </span>
          </div>

          <div className="space-y-2">
            <div className="flex items-center gap-4 text-[11px] font-semibold text-[#6B6257]">
              <span className="flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 rounded-xs bg-[#2E7D32] inline-block" />
                Doanh thu ròng
              </span>
              <span className="flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 rounded-xs bg-[#D8CBB8] inline-block" />
                Tổng chi phí
              </span>
            </div>

            <div
              className="grid grid-cols-12 gap-1 items-end h-32 pt-2 pb-1 border-b border-[#EFEAE2]"
              role="group"
              aria-label="Biểu đồ doanh thu và chi phí 12 tháng"
            >
              {projection.twelveMonthSeries.map((pt) => {
                const revHeightPct = Math.max(
                  6,
                  Math.min(100, (pt.netRevenue / maxBarValue) * 100)
                );
                const costHeightPct = Math.max(
                  6,
                  Math.min(100, (pt.totalCost / maxBarValue) * 100)
                );
                const isSelected = pt.month === activeMonthPoint.month;
                const isMonthProfitable = pt.netProfit >= 0;

                return (
                  <button
                    key={pt.month}
                    type="button"
                    onClick={() => setSelectedMonth(pt.month)}
                    className={`flex flex-col items-center justify-end h-full rounded-lg px-0.5 pt-1 transition-colors ${
                      isSelected ? 'bg-[#FFF3EC]' : 'hover:bg-[#FAF7F2]'
                    }`}
                    aria-label={`Tháng ${pt.month}: doanh thu ${formatVndCompact(pt.netRevenue)}, chi phí ${formatVndCompact(pt.totalCost)}`}
                  >
                    <div className="w-full flex-1 flex items-end justify-center gap-[2px]">
                      <div
                        className={`w-[42%] rounded-t-xs transition-all duration-200 ${
                          isMonthProfitable
                            ? isSelected
                              ? 'bg-[#256628]'
                              : 'bg-[#2E7D32]'
                            : isSelected
                              ? 'bg-[#E26B3B]'
                              : 'bg-[#FF8A5B]'
                        }`}
                        style={{ height: `${revHeightPct}%` }}
                      />
                      <div
                        className={`w-[42%] rounded-t-xs transition-all duration-200 ${
                          isSelected ? 'bg-[#B5A58E]' : 'bg-[#DDD3C4]'
                        }`}
                        style={{ height: `${costHeightPct}%` }}
                      />
                    </div>
                    <span
                      className={`text-[10px] mt-1 tabular-nums ${
                        isSelected
                          ? 'font-extrabold text-[#E26B3B]'
                          : 'font-semibold text-[#7A6F63]'
                      }`}
                    >
                      {pt.label}
                    </span>
                  </button>
                );
              })}
            </div>

            {activeMonthPoint && (
              <div className="rounded-xl bg-[#FAF7F2] border border-[#EAE2D6] p-3 space-y-2 text-xs">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-extrabold text-[#231F1C]">
                    Tháng {activeMonthPoint.month} · {activeMonthPoint.paidFamilies} GĐ trả phí ·{' '}
                    {activeMonthPoint.freeFamilies} hộ Free
                  </span>
                  <span
                    className={`font-extrabold tabular-nums ${
                      activeMonthPoint.netProfit >= 0
                        ? 'text-[#2E7D32]'
                        : 'text-[#D32F2F]'
                    }`}
                  >
                    {activeMonthPoint.netProfit >= 0 ? '+' : ''}
                    {formatVndCompact(activeMonthPoint.netProfit)}
                  </span>
                </div>
                <div className="grid grid-cols-3 gap-2 pt-1 border-t border-[#EAE2D6] text-[11px] tabular-nums">
                  <div>
                    <p className="text-[#7A6F63]">Doanh thu ròng</p>
                    <p className="font-bold text-[#231F1C] mt-0.5">
                      {formatVndCompact(activeMonthPoint.netRevenue)}
                    </p>
                  </div>
                  <div>
                    <p className="text-[#7A6F63]">Tổng chi phí</p>
                    <p className="font-bold text-[#231F1C] mt-0.5">
                      {formatVndCompact(activeMonthPoint.totalCost)}
                    </p>
                  </div>
                  <div>
                    <p className="text-[#7A6F63]">Dòng tiền lũy kế</p>
                    <p
                      className={`font-bold mt-0.5 ${
                        activeMonthPoint.cumulativeCashflow >= 0
                          ? 'text-[#2E7D32]'
                          : 'text-[#B71C1C]'
                      }`}
                    >
                      {activeMonthPoint.cumulativeCashflow >= 0 ? '+' : ''}
                      {formatVndCompact(activeMonthPoint.cumulativeCashflow)}
                    </p>
                  </div>
                </div>
              </div>
            )}

            <div className="grid grid-cols-3 gap-2 pt-1 text-center tabular-nums">
              <div className="rounded-xl bg-white border border-[#EFEAE2] p-2.5">
                <p className="text-[10px] font-semibold text-[#7A6F63]">GMV Năm 1</p>
                <p className="text-xs font-extrabold text-[#231F1C] mt-0.5">
                  {formatVndCompact(projection.year1TotalGmv)}
                </p>
              </div>
              <div className="rounded-xl bg-white border border-[#EFEAE2] p-2.5">
                <p className="text-[10px] font-semibold text-[#7A6F63]">Doanh thu Năm 1</p>
                <p className="text-xs font-extrabold text-[#E26B3B] mt-0.5">
                  {formatVndCompact(projection.year1TotalNetRevenue)}
                </p>
              </div>
              <div className="rounded-xl bg-white border border-[#EFEAE2] p-2.5">
                <p className="text-[10px] font-semibold text-[#7A6F63]">Lãi vận hành N1</p>
                <p
                  className={`text-xs font-extrabold mt-0.5 ${
                    projection.year1TotalOperatingProfit >= 0
                      ? 'text-[#2E7D32]'
                      : 'text-[#D32F2F]'
                  }`}
                >
                  {projection.year1TotalOperatingProfit >= 0 ? '+' : ''}
                  {formatVndCompact(projection.year1TotalOperatingProfit)}
                </p>
              </div>
            </div>
          </div>
        </section>
      )}
      </AnimatedTabPanel>
    </div>
  );
};
