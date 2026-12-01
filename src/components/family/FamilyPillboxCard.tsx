import React, { useMemo, useState } from 'react';
import {
  Check,
  Clock,
  CloudSun,
  Edit3,
  Moon,
  Pill,
  Plus,
  Sun,
  Sunset,
  Trash2,
  X,
} from 'lucide-react';
import type {
  MedicationPill,
  MedicationSessionId,
  MedicationSlot,
  PillColor,
  PillShape,
} from '../../types/annhien';
import { AnimatedBottomSheet } from '../shared/AnNienMotion';
import {
  describePillAppearance,
  PILL_COLOR_OPTIONS,
  PILL_SHAPE_OPTIONS,
  PillVisual,
} from '../shared/PillVisual';

interface FamilyPillboxCardProps {
  slots: MedicationSlot[];
  onAddPill: (sessionId: MedicationSessionId, pill: Omit<MedicationPill, 'id'>) => void;
  onUpdatePill: (
    sessionId: MedicationSessionId,
    pillId: string,
    updates: Partial<Omit<MedicationPill, 'id'>>
  ) => void;
  onRemovePill: (sessionId: MedicationSessionId, pillId: string) => void;
  onUpdateSlotTime: (sessionId: MedicationSessionId, time: string) => void;
  /** When embedded inside the unified Thuốc & Nhắc việc hub, omit outer card box to prevent nested cards */
  embedded?: boolean;
  elderShortName?: string;
}

const SESSION_SHORT: Record<
  MedicationSessionId,
  { short: string; icon: React.ComponentType<{ className?: string }> }
> = {
  morning: { short: 'Sáng', icon: Sun },
  noon: { short: 'Trưa', icon: CloudSun },
  afternoon: { short: 'Chiều', icon: Sunset },
  evening: { short: 'Tối', icon: Moon },
};

export const FamilyPillboxCard: React.FC<FamilyPillboxCardProps> = ({
  slots,
  onAddPill,
  onUpdatePill,
  onRemovePill,
  onUpdateSlotTime,
  embedded = false,
  elderShortName = 'Ông Sơn',
}) => {
  const [editorOpen, setEditorOpen] = useState(false);
  const [selectedSession, setSelectedSession] = useState<MedicationSessionId>('noon');
  const [editingPillId, setEditingPillId] = useState<string | null>(null);

  const [pillName, setPillName] = useState('');
  const [pillDosage, setPillDosage] = useState('1 viên');
  const [pillTimingNote, setPillTimingNote] = useState('Sau ăn 15 phút');
  const [pillShape, setPillShape] = useState<PillShape>('round');
  const [pillColor, setPillColor] = useState<PillColor>('white');

  const takenCount = useMemo(() => slots.filter((s) => s.taken).length, [slots]);
  const totalPills = useMemo(
    () => slots.reduce((sum, s) => sum + s.pills.length, 0),
    [slots]
  );

  const activeSlot = useMemo(
    () => slots.find((s) => s.id === selectedSession) ?? slots[0],
    [slots, selectedSession]
  );

  const resetForm = () => {
    setEditingPillId(null);
    setPillName('');
    setPillDosage('1 viên');
    setPillTimingNote('Sau ăn 15 phút');
    setPillShape('round');
    setPillColor('white');
  };

  const handleStartEditPill = (pill: MedicationPill) => {
    setEditingPillId(pill.id);
    setPillName(pill.name);
    setPillDosage(pill.dosage);
    setPillTimingNote(pill.timingNote);
    setPillShape(pill.shape);
    setPillColor(pill.color);
  };

  const handleSubmitPill = (e: React.FormEvent) => {
    e.preventDefault();
    if (!pillName.trim()) return;
    if (editingPillId) {
      onUpdatePill(selectedSession, editingPillId, {
        name: pillName.trim(),
        dosage: pillDosage.trim() || '1 viên',
        timingNote: pillTimingNote.trim() || 'Uống cùng nước ấm',
        shape: pillShape,
        color: pillColor,
      });
    } else {
      onAddPill(selectedSession, {
        name: pillName.trim(),
        dosage: pillDosage.trim() || '1 viên',
        timingNote: pillTimingNote.trim() || 'Uống cùng nước ấm',
        shape: pillShape,
        color: pillColor,
      });
    }
    resetForm();
  };

  const nextPending = useMemo(
    () => slots.find((s) => !s.taken && s.pills.length > 0),
    [slots]
  );

  const innerContent = (
    <div className="space-y-3.5">
      {embedded ? (
        <div className="flex items-center justify-between gap-2">
          <p className="text-xs text-[#5A534B] tabular-nums">
            Đã uống <strong className="text-[#3D6B59]">{takenCount}/4 buổi</strong> ·{' '}
            {totalPills} loại thuốc · Đồng bộ trực tiếp
          </p>
          <button
            type="button"
            onClick={() => {
              resetForm();
              setEditorOpen(true);
            }}
            className="min-h-[36px] px-3 rounded-xl bg-[#F6F2EA] hover:bg-[#EFE9DF] border border-[#E5DDD0] text-[#1F1C19] text-xs font-bold flex items-center gap-1.5 whitespace-nowrap shrink-0 transition-colors"
          >
            <Edit3 className="w-3.5 h-3.5 text-[#B85A32] stroke-[1.8] shrink-0" />
            <span>Thêm / Sửa</span>
          </button>
        </div>
      ) : (
        <div className="flex items-start justify-between gap-2">
          <div className="min-w-0">
            <p className="text-[10.5px] font-bold uppercase tracking-[0.07em] text-[#8B7355] flex items-center gap-1.5">
              <Pill className="w-3.5 h-3.5 text-[#B85A32] stroke-[1.8]" />
              <span>Hộp thuốc 4 buổi</span>
            </p>
            <h2 className="font-serif-editorial text-[17px] font-bold text-[#1F1C19] leading-tight truncate mt-0.5">
              Đơn thuốc của {elderShortName}
            </h2>
            <p className="text-[11px] text-[#5A534B] tabular-nums mt-0.5">
              Đã uống <strong className="text-[#3D6B59]">{takenCount}/4 buổi</strong> ·{' '}
              {totalPills} loại thuốc · Đồng bộ trực tiếp
            </p>
          </div>

          <button
            type="button"
            onClick={() => {
              resetForm();
              setEditorOpen(true);
            }}
            className="min-h-[36px] px-3 rounded-xl bg-[#F6F2EA] hover:bg-[#EFE9DF] border border-[#E5DDD0] text-[#1F1C19] text-xs font-bold flex items-center gap-1.5 whitespace-nowrap shrink-0 transition-colors"
          >
            <Edit3 className="w-3.5 h-3.5 text-[#B85A32] stroke-[1.8] shrink-0" />
            <span>Thêm / Sửa</span>
          </button>
        </div>
      )}

      {/* 4-Session Sync Status Grid */}
      <div className="grid grid-cols-4 gap-2 tabular-nums">
        {slots.map((slot) => {
          const meta = SESSION_SHORT[slot.id];
          const Icon = meta.icon;
          return (
            <button
              key={slot.id}
              type="button"
              onClick={() => {
                setSelectedSession(slot.id);
                resetForm();
                setEditorOpen(true);
              }}
              className={`rounded-xl p-2.5 border text-left space-y-1 transition-colors min-h-[78px] ${
                slot.taken
                  ? 'bg-[#EEF4F1] border-[#C9DDD3]'
                  : 'bg-[#FAF6EE] border-[#E5DDD0] hover:border-[#CFC3B0]'
              }`}
            >
              <div className="flex items-center justify-between gap-1">
                <Icon
                  className={`w-3.5 h-3.5 stroke-[1.8] shrink-0 ${
                    slot.taken ? 'text-[#3D6B59]' : 'text-[#B85A32]'
                  }`}
                />
                {slot.taken ? (
                  <span className="w-4 h-4 rounded-full bg-[#3D6B59] text-white flex items-center justify-center">
                    <Check className="w-2.5 h-2.5 stroke-[3]" />
                  </span>
                ) : (
                  <Clock className="w-3.5 h-3.5 text-[#9C9286]" />
                )}
              </div>
              <p className="text-xs font-bold text-[#1F1C19] leading-none">
                {meta.short}
              </p>
              <p
                className={`text-[10.5px] font-semibold leading-tight truncate ${
                  slot.taken ? 'text-[#3D6B59]' : 'text-[#5A534B]'
                }`}
              >
                {slot.taken ? `Xong ${slot.takenAt ?? slot.time}` : slot.time}
              </p>
              <p className="text-[10px] text-[#7A6F63] leading-none">
                {slot.pills.length} loại thuốc
              </p>
            </button>
          );
        })}
      </div>

      {/* Compact Summary of Upcoming / Pending Pills */}
      {!nextPending ? (
        <p className="text-xs font-semibold text-[#3D6B59] bg-[#EEF4F1] border border-[#C9DDD3] rounded-xl px-3 py-2.5">
          {elderShortName} đã hoàn thành đủ cả 4 buổi uống thuốc hôm nay.
        </p>
      ) : (
        <div className="pt-2.5 border-t border-[#EFE9DF] space-y-2">
          <div className="flex items-center justify-between gap-2 text-xs">
            <span className="font-bold text-[#1F1C19]">
              Kế tiếp: {nextPending.label} ({nextPending.time})
            </span>
            <span className="font-semibold text-[#B85A32] whitespace-nowrap">
              Đang chờ uống
            </span>
          </div>
          <div className="divide-y divide-[#F2ECE2]">
            {nextPending.pills.map((pill) => (
              <div key={pill.id} className="py-1.5 first:pt-0 last:pb-0 flex items-center gap-2.5">
                <PillVisual shape={pill.shape} color={pill.color} size="sm" />
                <div className="min-w-0 flex-1">
                  <p className="text-xs font-bold text-[#1F1C19] truncate">
                    {pill.name}
                  </p>
                  <p className="text-[11px] text-[#5A534B] truncate">
                    {describePillAppearance(pill.dosage, pill.shape, pill.color)} ·{' '}
                    {pill.timingNote}
                  </p>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );

  return (
    <>
      {embedded ? (
        innerContent
      ) : (
        <section className="card-elevated rounded-2xl p-4">{innerContent}</section>
      )}

      {/* Family Prescription Manager Bottom Sheet */}
      <AnimatedBottomSheet
        open={editorOpen}
        onClose={() => {
          setEditorOpen(false);
          resetForm();
        }}
        ariaLabel="Quản lý đơn thuốc 4 buổi cho Ông"
        zIndexClass="z-40"
        backdropClass="bg-black/50 backdrop-blur-xs"
        sheetClassName="w-full max-h-[90%] overflow-y-auto no-scrollbar bg-[#F6F2EA] text-[#1F1C19] rounded-t-3xl p-5 space-y-4 shadow-2xl border-t border-[#E5DDD0]"
      >
        <div className="w-10 h-1.5 bg-[#D4CBBF] rounded-full mx-auto" />

        <div className="flex items-start justify-between gap-2">
          <div>
            <h3 className="font-serif-editorial text-lg font-bold text-[#1F1C19]">
              Quản lý Hộp Thuốc 4 Buổi
            </h3>
            <p className="text-xs text-[#5A534B] mt-0.5">
              Mọi thay đổi hình dáng &amp; màu viên thuốc sẽ đồng bộ tức thì lên máy {elderShortName}.
            </p>
          </div>
          <button
            type="button"
            onClick={() => {
              setEditorOpen(false);
              resetForm();
            }}
            aria-label="Đóng quản lý đơn thuốc"
            className="min-w-[44px] min-h-[44px] rounded-xl bg-[#EFE9DF] hover:bg-[#E5DDD0] flex items-center justify-center shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Session Selector Tabs */}
        <div className="grid grid-cols-4 gap-1 bg-[#EFE9DF] border border-[#E5DDD0] p-1 rounded-xl">
          {slots.map((slot) => {
            const active = slot.id === selectedSession;
            return (
              <button
                key={slot.id}
                type="button"
                onClick={() => {
                  setSelectedSession(slot.id);
                  resetForm();
                }}
                className={`min-h-[40px] rounded-lg text-xs font-bold transition-colors whitespace-nowrap ${
                  active
                    ? 'bg-[#FFFDFA] text-[#1F1C19] shadow-2xs'
                    : 'text-[#5A534B] hover:text-[#1F1C19]'
                }`}
              >
                {SESSION_SHORT[slot.id].short} ({slot.pills.length})
              </button>
            );
          })}
        </div>

        {/* Scheduled Time for Selected Session */}
        {activeSlot && (
          <div className="flex items-center justify-between gap-3 bg-[#FFFDFA] rounded-xl border border-[#E5DDD0] px-3.5 py-2.5">
            <div>
              <p className="text-xs font-bold text-[#1F1C19]">
                Giờ uống {activeSlot.label}
              </p>
              <p className="text-[11px] text-[#5A534B]">
                {activeSlot.taken
                  ? `Đã uống lúc ${activeSlot.takenAt ?? activeSlot.time}`
                  : 'Chưa uống hôm nay'}
              </p>
            </div>
            <input
              type="time"
              value={activeSlot.time}
              onChange={(e) => onUpdateSlotTime(activeSlot.id, e.target.value)}
              aria-label={`Giờ uống ${activeSlot.label}`}
              className="min-h-[38px] rounded-lg border border-[#DDD4C6] bg-[#F6F2EA] px-2.5 text-xs font-bold text-[#1F1C19] tabular-nums"
            />
          </div>
        )}

        {/* Current Pills in Selected Session */}
        {activeSlot && (
          <div className="space-y-2">
            <p className="text-xs font-bold text-[#5A534B]">
              Danh sách thuốc trong {activeSlot.label} ({activeSlot.pills.length})
            </p>
            {activeSlot.pills.length === 0 ? (
              <p className="text-xs text-[#7A6F63] bg-[#FFFDFA] rounded-xl border border-dashed border-[#DDD4C6] p-3 text-center">
                Chưa có thuốc nào trong {activeSlot.label}. Thêm viên thuốc bên dưới.
              </p>
            ) : (
              <div className="space-y-2">
                {activeSlot.pills.map((pill) => {
                  const isEditingThis = editingPillId === pill.id;
                  return (
                    <div
                      key={pill.id}
                      className={`rounded-xl p-3 border flex items-center gap-3 ${
                        isEditingThis
                          ? 'bg-[#F8ECE5] border-[#B85A32]'
                          : 'bg-[#FFFDFA] border-[#E5DDD0]'
                      }`}
                    >
                      <PillVisual shape={pill.shape} color={pill.color} size="md" />
                      <div className="min-w-0 flex-1">
                        <p className="text-xs font-bold text-[#1F1C19] truncate">
                          {pill.name}
                        </p>
                        <p className="text-[11px] font-semibold text-[#B85A32] truncate">
                          {describePillAppearance(pill.dosage, pill.shape, pill.color)}
                        </p>
                        <p className="text-[11px] text-[#5A534B] truncate">
                          {pill.timingNote}
                        </p>
                      </div>
                      <div className="flex items-center gap-1 shrink-0">
                        <button
                          type="button"
                          onClick={() => handleStartEditPill(pill)}
                          aria-label={`Sửa ${pill.name}`}
                          className="min-w-[38px] min-h-[38px] rounded-lg bg-[#F6F2EA] hover:bg-[#EFE9DF] text-[#1F1C19] flex items-center justify-center"
                        >
                          <Edit3 className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            if (editingPillId === pill.id) resetForm();
                            onRemovePill(activeSlot.id, pill.id);
                          }}
                          aria-label={`Xóa ${pill.name}`}
                          className="min-w-[38px] min-h-[38px] rounded-lg bg-[#FBF0EF] hover:bg-[#F5D6D3] text-[#B92B27] flex items-center justify-center"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        )}

        {/* Add / Edit Pill Form */}
        <form
          onSubmit={handleSubmitPill}
          className="rounded-2xl bg-[#FFFDFA] border border-[#E5DDD0] p-4 space-y-3"
        >
          <div className="flex items-center justify-between gap-2">
            <h4 className="text-xs font-bold text-[#1F1C19]">
              {editingPillId
                ? `Chỉnh sửa thuốc (${activeSlot?.label})`
                : `Thêm thuốc vào ${activeSlot?.label}`}
            </h4>
            {editingPillId && (
              <button
                type="button"
                onClick={resetForm}
                className="text-[11px] font-bold text-[#5A534B] underline"
              >
                Hủy sửa
              </button>
            )}
          </div>

          <div className="rounded-xl bg-[#F6F2EA] border border-[#E5DDD0] p-2.5 flex items-center gap-3">
            <PillVisual shape={pillShape} color={pillColor} size="md" />
            <div className="min-w-0">
              <p className="text-[11px] font-semibold text-[#7A6F63]">
                Hiển thị trên máy {elderShortName}:
              </p>
              <p className="text-xs font-bold text-[#1F1C19] truncate">
                {pillName.trim() || 'Tên thuốc mẫu'} ·{' '}
                <span className="text-[#B85A32]">
                  {describePillAppearance(pillDosage || '1 viên', pillShape, pillColor)}
                </span>
              </p>
            </div>
          </div>

          <div className="space-y-2">
            <input
              type="text"
              required
              value={pillName}
              onChange={(e) => setPillName(e.target.value)}
              placeholder="Tên thuốc (VD: Amlodipin 5mg huyết áp)"
              className="w-full min-h-[42px] rounded-xl border border-[#DDD4C6] bg-[#F6F2EA] px-3 text-xs font-semibold text-[#1F1C19] focus:border-[#B85A32] focus:outline-none"
            />
            <div className="grid grid-cols-2 gap-2">
              <input
                type="text"
                value={pillDosage}
                onChange={(e) => setPillDosage(e.target.value)}
                placeholder="Liều (VD: 1 viên)"
                className="w-full min-h-[42px] rounded-xl border border-[#DDD4C6] bg-[#F6F2EA] px-3 text-xs font-semibold text-[#1F1C19] focus:border-[#B85A32] focus:outline-none"
              />
              <input
                type="text"
                value={pillTimingNote}
                onChange={(e) => setPillTimingNote(e.target.value)}
                placeholder="Cách uống (VD: Sau ăn)"
                className="w-full min-h-[42px] rounded-xl border border-[#DDD4C6] bg-[#F6F2EA] px-3 text-xs font-semibold text-[#1F1C19] focus:border-[#B85A32] focus:outline-none"
              />
            </div>
          </div>

          <div className="space-y-1.5">
            <p className="text-[11px] font-bold text-[#5A534B]">Hình dáng viên thuốc</p>
            <div className="grid grid-cols-3 gap-2">
              {PILL_SHAPE_OPTIONS.map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => setPillShape(opt.id)}
                  className={`min-h-[38px] rounded-xl border text-xs font-bold transition-colors ${
                    pillShape === opt.id
                      ? 'bg-[#F8ECE5] border-[#B85A32] text-[#9D4925]'
                      : 'bg-[#F6F2EA] border-[#E5DDD0] text-[#5A534B]'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>

          <div className="space-y-1.5">
            <p className="text-[11px] font-bold text-[#5A534B]">Màu sắc viên thuốc</p>
            <div className="grid grid-cols-3 gap-2">
              {PILL_COLOR_OPTIONS.map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => setPillColor(opt.id)}
                  className={`min-h-[38px] px-2.5 rounded-xl border text-xs font-bold flex items-center gap-2 transition-colors ${
                    pillColor === opt.id
                      ? 'bg-[#F8ECE5] border-[#B85A32] text-[#1F1C19]'
                      : 'bg-[#F6F2EA] border-[#E5DDD0] text-[#5A534B]'
                  }`}
                >
                  <span
                    className={`w-4 h-4 rounded-full border shrink-0 ${opt.swatchClass}`}
                  />
                  <span className="truncate">{opt.label}</span>
                </button>
              ))}
            </div>
          </div>

          <button
            type="submit"
            className="w-full min-h-[46px] rounded-xl bg-[#3D6B59] hover:bg-[#2F5747] text-white text-xs font-bold flex items-center justify-center gap-1.5 transition-colors"
          >
            {editingPillId ? (
              <>
                <Check className="w-4 h-4 stroke-[2.5]" />
                <span>Lưu thay đổi viên thuốc</span>
              </>
            ) : (
              <>
                <Plus className="w-4 h-4 stroke-[2.5]" />
                <span>Thêm vào {activeSlot?.label}</span>
              </>
            )}
          </button>
        </form>
      </AnimatedBottomSheet>
    </>
  );
};
