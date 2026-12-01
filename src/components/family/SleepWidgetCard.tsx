import React, { useEffect, useMemo, useState } from 'react';
import { Check, Clock, Moon, SlidersHorizontal, Sun } from 'lucide-react';
import { useAnNhien } from '../../context/AnNhienContext';
import type { SleepQuality } from '../../types/annhien';

function formatHoursMinutes(totalMinutes: number): string {
  const safe = Math.max(0, Math.round(totalMinutes));
  const hrs = Math.floor(safe / 60);
  const mins = safe % 60;
  return `${hrs}g ${String(mins).padStart(2, '0')}p`;
}

function qualityText(q: SleepQuality): { label: string; colorClass: string } {
  if (q === 'good') return { label: 'Ngủ đủ giấc', colorClass: 'text-[#3D6B59]' };
  if (q === 'fair') return { label: 'Tạm ổn', colorClass: 'text-[#A6834B]' };
  return { label: 'Ngủ hơi ít', colorClass: 'text-[#B85A32]' };
}

export const SleepWidgetCard: React.FC = () => {
  const { appMode, sleepTracker, toggleElderSleep, updateTodaySleepLog } = useAnNhien();
  const history = sleepTracker.history;
  const todayLog = history[history.length - 1];
  const hasHistory = history.length > 0;

  const [selectedDayId, setSelectedDayId] = useState<string>(todayLog?.id ?? '');
  const [editing, setEditing] = useState(false);
  const [bedInput, setBedInput] = useState(todayLog?.bedTime ?? '21:45');
  const [wakeInput, setWakeInput] = useState(todayLog?.wakeTime ?? '05:30');
  const [nowTick, setNowTick] = useState(() => Date.now());

  useEffect(() => {
    if (!history.some((d) => d.id === selectedDayId) && todayLog) {
      setSelectedDayId(todayLog.id);
    }
  }, [history, selectedDayId, todayLog]);

  useEffect(() => {
    if (todayLog) {
      setBedInput(todayLog.bedTime);
      setWakeInput(todayLog.wakeTime);
    }
  }, [todayLog?.bedTime, todayLog?.wakeTime]);

  useEffect(() => {
    if (!sleepTracker.isSleeping) return;
    setNowTick(Date.now());
    const id = window.setInterval(() => setNowTick(Date.now()), 15000);
    return () => window.clearInterval(id);
  }, [sleepTracker.isSleeping]);

  const liveElapsedMinutes = useMemo(() => {
    if (!sleepTracker.isSleeping || !sleepTracker.sleepStartedAt) return 0;
    const diffMs = Math.max(0, nowTick - new Date(sleepTracker.sleepStartedAt).getTime());
    return Math.floor(diffMs / 60000);
  }, [sleepTracker.isSleeping, sleepTracker.sleepStartedAt, nowTick]);

  const sleepStartClock = useMemo(() => {
    if (!sleepTracker.sleepStartedAt) return todayLog?.bedTime ?? '21:45';
    return new Date(sleepTracker.sleepStartedAt).toLocaleTimeString('vi-VN', {
      hour: '2-digit',
      minute: '2-digit',
      hour12: false,
    });
  }, [sleepTracker.sleepStartedAt, todayLog?.bedTime]);

  const weeklyAvgMinutes = useMemo(() => {
    if (history.length === 0) return 0;
    const sum = history.reduce((acc, item) => acc + item.durationMinutes, 0);
    return Math.round(sum / history.length);
  }, [history]);

  const selectedDay = useMemo(
    () => history.find((d) => d.id === selectedDayId) ?? todayLog,
    [history, selectedDayId, todayLog]
  );

  const goalMinutes = Math.round(sleepTracker.goalHours * 60);
  const progressRatio = Math.min(
    1,
    (todayLog?.durationMinutes ?? 0) / Math.max(1, goalMinutes)
  );
  const progressPct = Math.round(progressRatio * 100);
  const ringCircumference = 2 * Math.PI * 19;
  const maxBarMinutes = 570; // 9h30 visual scale
  const goalLinePercent = Math.min(92, Math.round((goalMinutes / maxBarMinutes) * 100));

  const todayQuality = qualityText(todayLog?.quality ?? 'good');
  const selectedQuality = qualityText(selectedDay?.quality ?? 'good');

  const handleSaveEdit = (e: React.FormEvent) => {
    e.preventDefault();
    updateTodaySleepLog(bedInput, wakeInput);
    setEditing(false);
  };

  return (
    <section
      aria-label="Theo dõi thời gian giấc ngủ Ông Mai Thái Sơn"
      className="card-elevated rounded-2xl overflow-hidden"
    >
      {/* Part 1: Warm Editorial Sleep Status Hero */}
      <div
        className={`p-4 space-y-3 transition-colors duration-200 ${
          sleepTracker.isSleeping
            ? 'bg-gradient-to-br from-[#231E1A] via-[#2C2621] to-[#1A1714] text-[#F6F2EA]'
            : 'bg-gradient-to-br from-[#FFFDFA] via-[#FAF4EA] to-[#F3EADD] text-[#1F1C19]'
        }`}
      >
        <div className="flex items-start justify-between gap-3">
          <div className="space-y-1 min-w-0">
            <div className="flex items-center gap-2.5">
              <div
                className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 border ${
                  sleepTracker.isSleeping
                    ? 'bg-white/8 text-[#D8B986] border-[#D8B986]/25'
                    : 'bg-[#FFFDFA] text-[#B85A32] border-[#E5DDD0]'
                }`}
              >
                {sleepTracker.isSleeping ? (
                  <Moon className="w-4.5 h-4.5 stroke-[1.8]" />
                ) : (
                  <Sun className="w-4.5 h-4.5 stroke-[1.8]" />
                )}
              </div>
              <div className="min-w-0">
                <p
                  className={`text-[10.5px] font-bold uppercase tracking-[0.06em] ${
                    sleepTracker.isSleeping ? 'text-[#C8BDAF]' : 'text-[#8B7355]'
                  }`}
                >
                  {appMode === 'demo' ? 'Giấc ngủ Ông Sơn' : 'Nhật ký giấc ngủ gia đình'}
                </p>
                <p
                  className={`text-xs font-bold truncate mt-0.5 ${
                    sleepTracker.isSleeping
                      ? 'text-[#D8B986]'
                      : hasHistory
                        ? todayQuality.colorClass
                        : 'text-[#5A534B]'
                  }`}
                >
                  {sleepTracker.isSleeping
                    ? 'Đang ngủ yên giấc'
                    : hasHistory
                      ? `Đã thức dậy · ${todayQuality.label}`
                      : 'Chưa có dữ liệu giấc ngủ'}
                </p>
              </div>
            </div>

            <div className="pt-1 flex items-baseline gap-2">
              <span className="text-[26px] font-extrabold leading-none tracking-tight tabular-nums">
                {sleepTracker.isSleeping
                  ? formatHoursMinutes(liveElapsedMinutes)
                  : formatHoursMinutes(todayLog?.durationMinutes ?? 0)}
              </span>
              <span
                className={`text-xs font-medium ${
                  sleepTracker.isSleeping ? 'text-[#C8BDAF]' : 'text-[#5A534B]'
                }`}
              >
                {sleepTracker.isSleeping
                  ? 'đã ngủ tính đến lúc này'
                  : hasHistory
                    ? 'đêm qua'
                    : 'chưa ghi nhận'}
              </span>
            </div>
          </div>

          {/* Goal Completion Ring */}
          <div className="flex flex-col items-center shrink-0">
            <div className="relative w-12 h-12 flex items-center justify-center">
              <svg
                viewBox="0 0 46 46"
                className="w-12 h-12 -rotate-90"
                aria-label={`Đạt ${progressPct}% mục tiêu giấc ngủ`}
              >
                <circle
                  cx="23"
                  cy="23"
                  r="19"
                  fill="none"
                  stroke={sleepTracker.isSleeping ? 'rgba(255,255,255,0.14)' : '#E5DDD0'}
                  strokeWidth="4"
                />
                <circle
                  cx="23"
                  cy="23"
                  r="19"
                  fill="none"
                  stroke={sleepTracker.isSleeping ? '#D8B986' : '#3D6B59'}
                  strokeWidth="4"
                  strokeLinecap="round"
                  strokeDasharray={ringCircumference}
                  strokeDashoffset={ringCircumference * (1 - progressRatio)}
                  className="transition-all duration-300"
                />
              </svg>
              <span className="absolute text-[11px] font-extrabold tabular-nums">
                {progressPct}%
              </span>
            </div>
            <span
              className={`text-[10px] font-semibold mt-0.5 tabular-nums ${
                sleepTracker.isSleeping ? 'text-[#C8BDAF]' : 'text-[#7A6F63]'
              }`}
            >
              Mục tiêu {sleepTracker.goalHours}g
            </span>
          </div>
        </div>

        {/* Bedtime / Wake-time metadata + Quick Controls */}
        <div
          className={`pt-2.5 border-t flex items-center justify-between gap-2 flex-wrap ${
            sleepTracker.isSleeping ? 'border-white/12' : 'border-[#E5DDD0]'
          }`}
        >
          <div
            className={`text-xs font-semibold flex items-center gap-1.5 tabular-nums ${
              sleepTracker.isSleeping ? 'text-[#E5DDD0]' : 'text-[#5A534B]'
            }`}
          >
            <Clock className="w-3.5 h-3.5 shrink-0 opacity-80" />
            {sleepTracker.isSleeping ? (
              <span>Bắt đầu ngủ lúc {sleepStartClock}</span>
            ) : todayLog ? (
              <span>
                Đi ngủ {todayLog.bedTime} · Dậy {todayLog.wakeTime}
              </span>
            ) : (
              <span>Chưa lưu giờ ngủ · Bấm “Chỉnh giờ” để nhập</span>
            )}
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            {!sleepTracker.isSleeping && (
              <button
                type="button"
                onClick={() => setEditing((v) => !v)}
                className="min-h-[36px] px-2.5 rounded-xl bg-[#FFFDFA] hover:bg-[#EFE9DF] border border-[#E5DDD0] text-[#5A534B] text-[11px] font-bold flex items-center gap-1 transition-colors whitespace-nowrap"
              >
                <SlidersHorizontal className="w-3 h-3" />
                <span>Chỉnh giờ</span>
              </button>
            )}
            <button
              type="button"
              onClick={toggleElderSleep}
              className={`min-h-[36px] px-3 rounded-xl text-[11px] font-bold flex items-center gap-1.5 transition-colors whitespace-nowrap ${
                sleepTracker.isSleeping
                  ? 'bg-[#D8B986] hover:bg-[#CCA86F] text-[#1F1C19]'
                  : 'bg-[#1F1C19] hover:bg-[#342F2A] text-[#FFFDFA]'
              }`}
            >
              {sleepTracker.isSleeping ? (
                <>
                  <Sun className="w-3.5 h-3.5" />
                  <span>Đã thức dậy</span>
                </>
              ) : (
                <>
                  <Moon className="w-3.5 h-3.5" />
                  <span>Đang đi ngủ</span>
                </>
              )}
            </button>
          </div>
        </div>

        {/* Optional inline time editor */}
        {editing && !sleepTracker.isSleeping && (
          <form
            onSubmit={handleSaveEdit}
            className="rounded-xl bg-[#FFFDFA] border border-[#E5DDD0] p-3 space-y-2.5 text-[#1F1C19]"
          >
            <div className="grid grid-cols-2 gap-2.5">
              <div>
                <label className="block text-[11px] font-semibold text-[#5A534B] mb-1">
                  Giờ đi ngủ
                </label>
                <input
                  type="time"
                  value={bedInput}
                  onChange={(e) => setBedInput(e.target.value)}
                  className="w-full min-h-[38px] rounded-lg border border-[#DDD4C6] bg-[#F6F2EA] px-2.5 text-xs font-bold tabular-nums focus:outline-none focus:border-[#A6834B]"
                />
              </div>
              <div>
                <label className="block text-[11px] font-semibold text-[#5A534B] mb-1">
                  Giờ thức dậy
                </label>
                <input
                  type="time"
                  value={wakeInput}
                  onChange={(e) => setWakeInput(e.target.value)}
                  className="w-full min-h-[38px] rounded-lg border border-[#DDD4C6] bg-[#F6F2EA] px-2.5 text-xs font-bold tabular-nums focus:outline-none focus:border-[#A6834B]"
                />
              </div>
            </div>
            <div className="flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => setEditing(false)}
                className="min-h-[36px] px-3 rounded-lg text-xs font-semibold text-[#5A534B] hover:bg-[#EFE9DF]"
              >
                Hủy
              </button>
              <button
                type="submit"
                className="min-h-[36px] px-3.5 rounded-lg bg-[#3D6B59] hover:bg-[#2F5747] text-white text-xs font-bold flex items-center gap-1"
              >
                <Check className="w-3.5 h-3.5" />
                <span>Lưu giờ ngủ</span>
              </button>
            </div>
          </form>
        )}
      </div>

      {/* Part 2: Interactive 7-Day Sleep History Chart */}
      <div className="p-4 bg-[#FFFDFA] space-y-3 border-t border-[#EFE9DF]">
        <div className="flex items-center justify-between gap-2">
          <h3 className="text-xs font-bold text-[#1F1C19]">
            Biểu đồ giấc ngủ 7 ngày
          </h3>
          <span className="text-xs font-semibold text-[#5A534B] tabular-nums">
            TB {formatHoursMinutes(weeklyAvgMinutes)}/đêm
          </span>
        </div>

        {selectedDay && (
          <div className="flex items-center justify-between gap-2 text-xs pb-2 border-b border-[#EFE9DF]">
            <div className="flex items-center gap-1.5 min-w-0 truncate text-[#5A534B] font-semibold tabular-nums">
              <span className="font-bold text-[#1F1C19]">
                {selectedDay.dayLabel} ({selectedDay.dateShort})
              </span>
              <span aria-hidden="true">·</span>
              <span>
                {selectedDay.bedTime} – {selectedDay.wakeTime}
              </span>
            </div>
            <div className="flex items-center gap-1.5 shrink-0 tabular-nums">
              <span className="font-bold text-[#1F1C19]">
                {formatHoursMinutes(selectedDay.durationMinutes)}
              </span>
              <span aria-hidden="true" className="text-[#C8BFB2]">
                ·
              </span>
              <span className={`font-bold ${selectedQuality.colorClass}`}>
                {selectedQuality.label}
              </span>
            </div>
          </div>
        )}

        {!hasHistory ? (
          <div className="rounded-xl bg-[#F6F2EA] border border-dashed border-[#DDD4C6] px-3.5 py-5 text-center space-y-1">
            <p className="text-xs font-bold text-[#1F1C19]">
              Chưa có nhật ký giấc ngủ nào
            </p>
            <p className="text-[11px] text-[#5A534B] leading-relaxed">
              Bấm “Đang đi ngủ” hoặc “Chỉnh giờ” ở trên để bắt đầu ghi nhận giấc ngủ hằng đêm.
            </p>
          </div>
        ) : (
          <div className="relative pt-3 pb-1">
            <div
              className="pointer-events-none absolute inset-x-0 border-t border-dashed border-[#CFC3B0]"
              style={{ bottom: `calc(28px + ${goalLinePercent * 0.72}px)` }}
              aria-hidden="true"
            >
              <span className="absolute -top-3.5 right-0 text-[10px] font-semibold text-[#8B7355] bg-[#FFFDFA] pl-1 tabular-nums">
                7,5g
              </span>
            </div>

            <div
              className="grid grid-cols-7 gap-1.5 items-end"
              role="listbox"
              aria-label="Chọn ngày xem chi tiết giấc ngủ"
            >
              {history.map((day) => {
                const isSelected = selectedDay?.id === day.id;
                const pct = Math.max(
                  20,
                  Math.min(100, Math.round((day.durationMinutes / maxBarMinutes) * 100))
                );
                const barHeightPx = Math.round(pct * 0.72);
                const barColor =
                  day.quality === 'good'
                    ? isSelected
                      ? 'bg-[#3D6B59]'
                      : 'bg-[#3D6B59]/60 group-hover:bg-[#3D6B59]/85'
                    : day.quality === 'fair'
                      ? isSelected
                        ? 'bg-[#A6834B]'
                        : 'bg-[#A6834B]/65 group-hover:bg-[#A6834B]/85'
                      : isSelected
                        ? 'bg-[#B85A32]'
                        : 'bg-[#B85A32]/65 group-hover:bg-[#B85A32]/85';

                return (
                  <button
                    key={day.id}
                    type="button"
                    role="option"
                    aria-selected={isSelected}
                    onClick={() => setSelectedDayId(day.id)}
                    className={`group flex flex-col items-center justify-end gap-1.5 min-h-[104px] pt-2 pb-1 rounded-xl transition-colors ${
                      isSelected ? 'bg-[#F6F2EA]' : 'hover:bg-[#FAF7F1]'
                    }`}
                  >
                    <span
                      className={`text-[10px] font-bold tabular-nums transition-opacity ${
                        isSelected
                          ? 'text-[#1F1C19] opacity-100'
                          : 'text-[#8B7355] opacity-0 group-hover:opacity-100'
                      }`}
                    >
                      {(day.durationMinutes / 60).toFixed(1)}g
                    </span>
                    <div className="w-full flex items-end justify-center h-[72px]">
                      <div
                        className={`w-5 sm:w-6 rounded-t-lg rounded-b-xs transition-all duration-200 ${barColor}`}
                        style={{ height: `${barHeightPx}px` }}
                      />
                    </div>
                    <span
                      className={`text-[11px] tabular-nums leading-none ${
                        isSelected
                          ? 'font-bold text-[#1F1C19]'
                          : 'font-semibold text-[#7A6F63]'
                      }`}
                    >
                      {day.dayLabel}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>
        )}
      </div>
    </section>
  );
};
