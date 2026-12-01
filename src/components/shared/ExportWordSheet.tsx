import React, { useMemo, useState } from 'react';
import {
  Check,
  Download,
  FileText,
  Loader2,
  X,
} from 'lucide-react';
import { useAnNhien } from '../../context/AnNhienContext';
import {
  ALL_WORD_SECTION_IDS,
  downloadAnNienWordDoc,
  getAdminFinanceExportSummary,
  PITCH_WORD_SECTION_IDS,
  WORD_EXPORT_SECTIONS,
  WordExportSectionId,
} from '../../lib/wordDocumentBuilder';
import { AnimatedBottomSheet } from './AnNienMotion';

interface ExportWordSheetProps {
  open: boolean;
  onClose: () => void;
}

export const ExportWordSheet: React.FC<ExportWordSheetProps> = ({
  open,
  onClose,
}) => {
  const { showToast } = useAnNhien();
  const [selectedIds, setSelectedIds] = useState<WordExportSectionId[]>(
    ALL_WORD_SECTION_IDS
  );
  const [isExporting, setIsExporting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const selectedCount = selectedIds.length;
  const totalTables = useMemo(
    () =>
      WORD_EXPORT_SECTIONS.filter((s) => selectedIds.includes(s.id)).reduce(
        (sum, s) => sum + s.tableCount,
        0
      ),
    [selectedIds]
  );

  const adminFinanceSummary = useMemo(
    () => (open ? getAdminFinanceExportSummary() : null),
    [open]
  );
  const includesFinanceChapter = selectedIds.includes('cashflow_finance');

  const toggleSection = (id: WordExportSectionId) => {
    setErrorMsg(null);
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  };

  const applyPreset = (mode: 'all' | 'pitch') => {
    setErrorMsg(null);
    setSelectedIds(mode === 'all' ? ALL_WORD_SECTION_IDS : PITCH_WORD_SECTION_IDS);
  };

  const handleDownload = async () => {
    if (isExporting) return;
    if (selectedIds.length === 0) {
      setErrorMsg('Vui lòng chọn ít nhất 1 chương để xuất tài liệu Word.');
      return;
    }
    setErrorMsg(null);
    setIsExporting(true);
    try {
      const fileName = await downloadAnNienWordDoc(selectedIds);
      showToast(`Đã tải xuống ${fileName}`, 'safe');
      onClose();
    } catch {
      setErrorMsg('Không thể tạo tệp Word lúc này. Vui lòng thử lại.');
    } finally {
      setIsExporting(false);
    }
  };

  const isAllSelected = selectedIds.length === ALL_WORD_SECTION_IDS.length;
  const isPitchSelected =
    selectedIds.length === PITCH_WORD_SECTION_IDS.length &&
    PITCH_WORD_SECTION_IDS.every((id) => selectedIds.includes(id));

  return (
    <AnimatedBottomSheet
      open={open}
      onClose={() => !isExporting && onClose()}
      ariaLabel="Xuất hồ sơ chi tiết An Niên dạng Microsoft Word"
      sheetClassName="w-full max-h-[90%] bg-[#FAF9F6] rounded-t-[28px] border-t border-[#E6DDD0] shadow-2xl flex flex-col overflow-hidden"
    >
        {/* Drag Handle */}
        <div className="pt-2.5 pb-1 bg-white flex justify-center shrink-0">
          <div className="w-10 h-1.5 rounded-full bg-[#DDD5C9]" aria-hidden="true" />
        </div>

        {/* Header */}
        <div className="px-4 pb-3 pt-1 bg-white border-b border-[#EAE2D6] flex items-center justify-between gap-2 shrink-0">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-9 h-9 rounded-xl bg-[#231F1C] text-[#F5C689] flex items-center justify-center shrink-0">
              <FileText className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <h2 className="text-sm font-extrabold text-[#231F1C] truncate">
                Xuất Hồ sơ Chức năng Word (.docx)
              </h2>
              <p className="text-[11px] text-[#615A52] tabular-nums truncate">
                {selectedCount}/{WORD_EXPORT_SECTIONS.length} chương · {totalTables} bảng biểu · Mở trực tiếp bằng Word
              </p>
            </div>
          </div>
          <button
            type="button"
            disabled={isExporting}
            onClick={onClose}
            className="min-w-[44px] min-h-[44px] rounded-xl bg-[#F3EFE8] text-[#231F1C] flex items-center justify-center shrink-0 disabled:opacity-50"
            aria-label="Đóng bảng xuất tài liệu Word"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Scrollable Content */}
        <div className="flex-1 overflow-y-auto no-scrollbar px-4 py-3.5 space-y-3">
          {/* Quick Presets */}
          <div className="grid grid-cols-2 gap-1.5 bg-[#EFEAE2] p-1 rounded-xl">
            <button
              type="button"
              onClick={() => applyPreset('all')}
              className={`min-h-[40px] px-2 rounded-lg text-xs font-extrabold transition-colors whitespace-nowrap ${
                isAllSelected
                  ? 'bg-white text-[#231F1C] shadow-2xs'
                  : 'text-[#615A52]'
              }`}
            >
              Đầy đủ 10 chương
            </button>
            <button
              type="button"
              onClick={() => applyPreset('pitch')}
              className={`min-h-[40px] px-2 rounded-lg text-xs font-extrabold transition-colors whitespace-nowrap ${
                isPitchSelected
                  ? 'bg-white text-[#231F1C] shadow-2xs'
                  : 'text-[#615A52]'
              }`}
            >
              Đề án & Tài chính (8 chương)
            </button>
          </div>

          <p className="text-[11px] text-[#615A52] leading-relaxed">
            Tệp <strong className="text-[#231F1C]">.docx</strong> gồm Trang bìa, Mục lục,
            Heading 1–3 chuẩn Word, đầy đủ tính năng mới (5 hạng CTV Đồng→Kim Cương, Bạn bè cùng
            tuổi, Lá chắn CTV, PIN Admin, PWA, 17 bảng Cloud SQL) và mô hình{' '}
            <strong className="text-[#231F1C] tabular-nums">
              120k/giờ · Đồng 60% → KC 30% · 1h/2h/3h
            </strong>
            .
          </p>

          {includesFinanceChapter && adminFinanceSummary && (
            <div className="bg-[#F2F9F3] border border-[#2E7D32]/20 rounded-xl px-3 py-2.5">
              <p className="text-[11px] font-extrabold text-[#2E7D32]">
                Chương 7 đồng bộ 3 kịch bản chuẩn (30/80/150 GĐ) + Cấu hình Admin
              </p>
              <p className="text-[11px] text-[#3E4A3F] mt-0.5 tabular-nums leading-snug">
                {adminFinanceSummary.scenarioLabel} · {adminFinanceSummary.paidFamilies} GĐ trả phí ·{' '}
                {adminFinanceSummary.freeAppFamilies} hộ Free · {adminFinanceSummary.sessionDurationHours}h/buổi ·{' '}
                {adminFinanceSummary.platformTakeRatePct}% hoa hồng
              </p>
            </div>
          )}

          {/* 10 Selectable Chapters */}
          <div className="bg-white rounded-2xl border border-[#E7DFD3] divide-y divide-[#F0EAE0] overflow-hidden">
            {WORD_EXPORT_SECTIONS.map((sec) => {
              const checked = selectedIds.includes(sec.id);
              return (
                <button
                  key={sec.id}
                  type="button"
                  role="checkbox"
                  aria-checked={checked}
                  onClick={() => toggleSection(sec.id)}
                  className="w-full min-h-[54px] px-3.5 py-2.5 text-left flex items-start gap-2.5 hover:bg-[#FAF7F2]/80 transition-colors"
                >
                  <span
                    className={`mt-0.5 w-5 h-5 rounded-md flex items-center justify-center shrink-0 border transition-colors ${
                      checked
                        ? 'bg-[#2E7D32] border-[#2E7D32] text-white'
                        : 'bg-white border-[#C8BFB2] text-transparent'
                    }`}
                  >
                    <Check className="w-3.5 h-3.5" />
                  </span>
                  <div className="flex-1 min-w-0">
                    <p className="text-xs font-extrabold text-[#231F1C] leading-snug">
                      <span className="text-[#B08347] tabular-nums mr-1">
                        {sec.chapterNum}.
                      </span>
                      {sec.title}
                    </p>
                    <p className="text-[11px] text-[#615A52] mt-0.5 leading-snug">
                      {sec.summary} · {sec.tableCount} bảng
                    </p>
                  </div>
                </button>
              );
            })}
          </div>

          {errorMsg && (
            <p className="text-xs font-bold text-[#D32F2F] bg-[#FDECEC] border border-[#D32F2F]/20 rounded-xl px-3 py-2">
              {errorMsg}
            </p>
          )}
        </div>

        {/* Sticky Bottom CTA */}
        <div className="p-4 bg-white border-t border-[#EAE2D6] shrink-0 space-y-2">
          <button
            type="button"
            onClick={handleDownload}
            disabled={isExporting || selectedCount === 0}
            className="w-full min-h-[48px] rounded-xl bg-[#2E7D32] hover:bg-[#256628] disabled:opacity-50 active:scale-[0.98] transition-all text-white text-sm font-extrabold flex items-center justify-center gap-2 shadow-sm"
          >
            {isExporting ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin shrink-0" />
                <span>Đang đóng gói tệp Word (.docx)...</span>
              </>
            ) : (
              <>
                <Download className="w-4 h-4 shrink-0" />
                <span className="tabular-nums">
                  Tải file Word (.docx) · {selectedCount} chương
                </span>
              </>
            )}
          </button>
        </div>
    </AnimatedBottomSheet>
  );
};
