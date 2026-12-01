import {
  AlignmentType,
  BorderStyle,
  Document,
  Footer,
  Header,
  HeadingLevel,
  Packer,
  PageBreak,
  PageNumber,
  Paragraph,
  ShadingType,
  Table,
  TableCell,
  TableRow,
  TextRun,
  VerticalAlign,
  WidthType,
} from 'docx';
import {
  BANK_RECEIVING_ACCOUNT,
  buildMonthlyPackages,
  calculateSessionPricing,
  PRICING_CONFIG,
  VOLUNTEER_BASE_COMPLETED_EARNINGS,
} from '../data/initialData';
import {
  CTV_FLEET_MIX_BY_SCENARIO,
  CTV_TIERS,
} from './ctvTiers';
import {
  calculateFinancialProjection,
  calculateRevenueDetails,
  COMBO_12_PRICE,
  COMBO_8_PRICE,
  createDefaultAssumptions,
  DEFAULT_CAPEX_ITEMS,
  FinancialAssumptions,
  formatVndCompact,
  formatVndFull,
  FREE_WEEKLY_INSURANCE_SPONSOR_PER_FAMILY_MONTH,
  HOURLY_SERVICE_RATE,
  MINI_INSURANCE_PER_SESSION,
  SCENARIO_PRESETS,
  ScenarioId,
  VARIABLE_COST_FREE_PER_FAMILY,
  VARIABLE_COST_PAID_BREAKDOWN,
} from './financialModel';

const ADMIN_FINANCE_STORAGE_KEY = 'annhien_financial_model_v4';

export interface AdminFinanceSnapshot {
  scenario: ScenarioId;
  scenarioLabel: string;
  isCustomized: boolean;
  assumptions: FinancialAssumptions;
}

export function loadAdminFinanceSnapshot(): AdminFinanceSnapshot {
  const defaultAssumptions = createDefaultAssumptions('base');
  if (typeof window === 'undefined') {
    return {
      scenario: 'base',
      scenarioLabel: 'Mặc định · Cơ sở (80 GĐ)',
      isCustomized: false,
      assumptions: defaultAssumptions,
    };
  }
  try {
    const raw = window.localStorage.getItem(ADMIN_FINANCE_STORAGE_KEY);
    if (!raw) {
      return {
        scenario: 'base',
        scenarioLabel: 'Mặc định · Cơ sở (80 GĐ)',
        isCustomized: false,
        assumptions: defaultAssumptions,
      };
    }
    const parsed = JSON.parse(raw) as {
      scenario?: ScenarioId;
      assumptions?: Partial<FinancialAssumptions>;
    };
    if (!parsed.assumptions) {
      return {
        scenario: 'base',
        scenarioLabel: 'Mặc định · Cơ sở (80 GĐ)',
        isCustomized: false,
        assumptions: defaultAssumptions,
      };
    }
    const savedDuration = parsed.assumptions.sessionDurationHours;
    const normalizedDuration: 1 | 2 | 3 =
      savedDuration === 1 ? 1 : savedDuration === 3 ? 3 : 2;
    const merged: FinancialAssumptions = {
      ...defaultAssumptions,
      ...parsed.assumptions,
      sessionDurationHours: normalizedDuration,
      capexItems:
        Array.isArray(parsed.assumptions.capexItems) &&
        parsed.assumptions.capexItems.length > 0
          ? parsed.assumptions.capexItems
          : defaultAssumptions.capexItems,
    };
    const scenario: ScenarioId = parsed.scenario ?? 'custom';
    const presetLabel =
      scenario === 'custom'
        ? `Tùy chỉnh Admin · ${merged.paidFamilies} GĐ`
        : `Admin đang chọn · ${SCENARIO_PRESETS[scenario].label}`;
    return {
      scenario,
      scenarioLabel: presetLabel,
      isCustomized: true,
      assumptions: merged,
    };
  } catch {
    return {
      scenario: 'base',
      scenarioLabel: 'Mặc định · Cơ sở (80 GĐ)',
      isCustomized: false,
      assumptions: defaultAssumptions,
    };
  }
}

export function getAdminFinanceExportSummary(): {
  scenarioLabel: string;
  isCustomized: boolean;
  paidFamilies: number;
  freeAppFamilies: number;
  sessionDurationHours: 1 | 2 | 3;
  platformTakeRatePct: number;
} {
  const snap = loadAdminFinanceSnapshot();
  return {
    scenarioLabel: snap.scenarioLabel,
    isCustomized: snap.isCustomized,
    paidFamilies: snap.assumptions.paidFamilies,
    freeAppFamilies: snap.assumptions.freeAppFamilies,
    sessionDurationHours: snap.assumptions.sessionDurationHours,
    platformTakeRatePct: snap.assumptions.platformTakeRatePct,
  };
}

export type WordExportSectionId =
  | 'overview'
  | 'role_senior'
  | 'role_family'
  | 'role_volunteer'
  | 'role_admin'
  | 'pricing_incentives'
  | 'cashflow_finance'
  | 'safety_legal'
  | 'tech_ai_db'
  | 'user_guide';

export interface WordExportSectionMeta {
  id: WordExportSectionId;
  chapterNum: string;
  title: string;
  summary: string;
  tableCount: number;
}

export const WORD_EXPORT_SECTIONS: WordExportSectionMeta[] = [
  {
    id: 'overview',
    chapterNum: '01',
    title: 'Tổng quan Dự án, Bài toán & Định vị An Niên',
    summary: 'Tầm nhìn, chân dung 4 vai trò, an toàn cộng đồng & 8 điểm khác biệt cốt lõi',
    tableCount: 1,
  },
  {
    id: 'role_senior',
    chapterNum: '02',
    title: 'Vai trò 1: Người cao tuổi',
    summary: 'Locket TTS/STT, nhắc thuốc, giấc ngủ, Bạn bè cùng tuổi QR, 3 chế độ riêng tư & SOS',
    tableCount: 3,
  },
  {
    id: 'role_family',
    chapterNum: '03',
    title: 'Vai trò 2: Con cháu (Gia đình)',
    summary: 'AI Tóm tắt tuần, Sleep Widget, giám sát bạn cùng tuổi, xác minh 2 chiều & VietQR',
    tableCount: 3,
  },
  {
    id: 'role_volunteer',
    chapterNum: '04',
    title: 'Vai trò 3: Cộng tác viên Sinh viên (CTV)',
    summary: '5 hạng Đồng→Kim Cương, 3h công ích/tuần, GPS Check-in, Ví Thu Nhập & Lá chắn sao',
    tableCount: 3,
  },
  {
    id: 'role_admin',
    chapterNum: '05',
    title: 'Vai trò 4: Quản trị viên (Admin)',
    summary: 'Mã PIN Admin, Tài chính 5 hạng CTV, Đối soát QR, Duyệt chi, Kiểm duyệt & Trọng tài',
    tableCount: 2,
  },
  {
    id: 'pricing_incentives',
    chapterNum: '06',
    title: 'Biểu phí 120k/giờ, 5 Hạng CTV (60%→30%) & Ưu đãi Hai chiều',
    summary: 'Ma trận 5 hạng Đồng→Kim Cương (48k–84k/h), ca 1h/2h/3h, suất 2h 0đ & 3h công ích',
    tableCount: 4,
  },
  {
    id: 'cashflow_finance',
    chapterNum: '07',
    title: 'Dòng tiền VietQR, Ví CTV & Mô hình Hòa vốn',
    summary: 'Chu trình 6 bước, CAPEX, 3 kịch bản (hoa hồng bình quân 54%/47%/43%) + Cấu hình Admin',
    tableCount: 4,
  },
  {
    id: 'safety_legal',
    chapterNum: '08',
    title: 'An toàn SOS, Chống lừa đảo Cộng đồng, BH Mini & Pháp lý',
    summary: 'SOS 2 chiều, bảo vệ 3 tầng bạn cùng tuổi, Fair-Rating Shield, BH 2.000đ & pháp lý',
    tableCount: 3,
  },
  {
    id: 'tech_ai_db',
    chapterNum: '09',
    title: 'Kiến trúc Kỹ thuật, AI Gemini, PWA & 17 bảng Cloud SQL',
    summary: 'React/Express, motion/react, PWA, Maps Grounding, Firebase Auth & 17 bảng PostgreSQL',
    tableCount: 3,
  },
  {
    id: 'user_guide',
    chapterNum: '10',
    title: 'Hướng dẫn Sử dụng & Kịch bản Demo 4 Vai trò',
    summary: 'Kịch bản thực hành 10 bước xuyên suốt 4 vai trò, cộng đồng an toàn & xuất Word',
    tableCount: 1,
  },
];

export const ALL_WORD_SECTION_IDS: WordExportSectionId[] = WORD_EXPORT_SECTIONS.map(
  (s) => s.id
);

export const PITCH_WORD_SECTION_IDS: WordExportSectionId[] = [
  'overview',
  'role_senior',
  'role_family',
  'role_volunteer',
  'role_admin',
  'pricing_incentives',
  'cashflow_finance',
  'safety_legal',
];

// Brand colors (hex without # for docx)
const COLOR_DARK = '231F1C';
const COLOR_TERRACOTTA = 'C84B1B';
const COLOR_GREEN = '2E7D32';
const COLOR_GOLD = '8A6126';
const COLOR_MUTED = '5A5248';
const COLOR_BORDER = 'DED5C8';
const COLOR_ZEBRA = 'FAF8F4';
const COLOR_CALLOUT_BG = 'FBF6EE';
const COLOR_GREEN_BG = 'F2F9F3';

const FONT_FAMILY = 'Calibri';

function h1(text: string, pageBreakBefore = false): Paragraph {
  return new Paragraph({
    heading: HeadingLevel.HEADING_1,
    pageBreakBefore,
    spacing: { before: pageBreakBefore ? 80 : 320, after: 140 },
    border: {
      bottom: {
        color: COLOR_TERRACOTTA,
        space: 6,
        style: BorderStyle.SINGLE,
        size: 12,
      },
    },
    children: [
      new TextRun({
        text,
        bold: true,
        size: 30, // 15pt
        color: COLOR_DARK,
        font: FONT_FAMILY,
      }),
    ],
  });
}

function h2(text: string): Paragraph {
  return new Paragraph({
    heading: HeadingLevel.HEADING_2,
    spacing: { before: 240, after: 100 },
    children: [
      new TextRun({
        text,
        bold: true,
        size: 24, // 12pt
        color: COLOR_TERRACOTTA,
        font: FONT_FAMILY,
      }),
    ],
  });
}

function h3(text: string): Paragraph {
  return new Paragraph({
    heading: HeadingLevel.HEADING_3,
    spacing: { before: 160, after: 60 },
    children: [
      new TextRun({
        text,
        bold: true,
        size: 22, // 11pt
        color: COLOR_DARK,
        font: FONT_FAMILY,
      }),
    ],
  });
}

function para(text: string, opts?: { boldPrefix?: string; italic?: boolean; color?: string }): Paragraph {
  const children: TextRun[] = [];
  if (opts?.boldPrefix) {
    children.push(
      new TextRun({
        text: opts.boldPrefix,
        bold: true,
        size: 21,
        color: COLOR_DARK,
        font: FONT_FAMILY,
      })
    );
  }
  children.push(
    new TextRun({
      text,
      italics: opts?.italic,
      size: 21, // 10.5pt
      color: opts?.color ?? '2B2623',
      font: FONT_FAMILY,
    })
  );
  return new Paragraph({
    spacing: { before: 40, after: 100, line: 276 },
    children,
  });
}

function bullet(title: string, detail?: string): Paragraph {
  const children: TextRun[] = [
    new TextRun({
      text: '•  ',
      bold: true,
      size: 21,
      color: COLOR_TERRACOTTA,
      font: FONT_FAMILY,
    }),
  ];
  if (detail) {
    children.push(
      new TextRun({
        text: `${title}: `,
        bold: true,
        size: 21,
        color: COLOR_DARK,
        font: FONT_FAMILY,
      }),
      new TextRun({
        text: detail,
        size: 21,
        color: '2B2623',
        font: FONT_FAMILY,
      })
    );
  } else {
    children.push(
      new TextRun({
        text: title,
        size: 21,
        color: '2B2623',
        font: FONT_FAMILY,
      })
    );
  }
  return new Paragraph({
    indent: { left: 320, hanging: 180 },
    spacing: { before: 30, after: 70, line: 272 },
    children,
  });
}

function calloutBox(
  title: string,
  lines: string[],
  tone: 'warm' | 'green' = 'warm'
): Table {
  const bg = tone === 'green' ? COLOR_GREEN_BG : COLOR_CALLOUT_BG;
  const borderColor = tone === 'green' ? 'A8D5AC' : 'DFC8A6';
  const titleColor = tone === 'green' ? COLOR_GREEN : COLOR_GOLD;

  return new Table({
    width: { size: 100, type: WidthType.PERCENTAGE },
    borders: {
      top: { style: BorderStyle.SINGLE, size: 6, color: borderColor },
      bottom: { style: BorderStyle.SINGLE, size: 6, color: borderColor },
      left: { style: BorderStyle.SINGLE, size: 6, color: borderColor },
      right: { style: BorderStyle.SINGLE, size: 6, color: borderColor },
    },
    rows: [
      new TableRow({
        children: [
          new TableCell({
            shading: { type: ShadingType.CLEAR, fill: bg },
            margins: { top: 140, bottom: 140, left: 200, right: 200 },
            children: [
              new Paragraph({
                spacing: { after: 70 },
                children: [
                  new TextRun({
                    text: title,
                    bold: true,
                    size: 21,
                    color: titleColor,
                    font: FONT_FAMILY,
                  }),
                ],
              }),
              ...lines.map(
                (line) =>
                  new Paragraph({
                    spacing: { before: 20, after: 45, line: 264 },
                    children: [
                      new TextRun({
                        text: line,
                        size: 20,
                        color: COLOR_DARK,
                        font: FONT_FAMILY,
                      }),
                    ],
                  })
              ),
            ],
          }),
        ],
      }),
    ],
  });
}

function spacer(pts = 120): Paragraph {
  return new Paragraph({
    spacing: { before: 0, after: pts },
    children: [],
  });
}

function styledTable(
  headers: string[],
  rows: string[][],
  opts?: { colWidthsPct?: number[]; rightAlignCols?: number[] }
): Table {
  const rightSet = new Set(opts?.rightAlignCols ?? []);
  const widths =
    opts?.colWidthsPct ??
    headers.map(() => Math.floor(100 / Math.max(1, headers.length)));

  const tableBorders = {
    top: { style: BorderStyle.SINGLE, size: 6, color: COLOR_BORDER },
    bottom: { style: BorderStyle.SINGLE, size: 8, color: COLOR_DARK },
    left: { style: BorderStyle.SINGLE, size: 4, color: COLOR_BORDER },
    right: { style: BorderStyle.SINGLE, size: 4, color: COLOR_BORDER },
    insideHorizontal: { style: BorderStyle.SINGLE, size: 4, color: COLOR_BORDER },
    insideVertical: { style: BorderStyle.SINGLE, size: 4, color: COLOR_BORDER },
  };

  const headerRow = new TableRow({
    tableHeader: true,
    children: headers.map(
      (label, colIdx) =>
        new TableCell({
          width: { size: widths[colIdx], type: WidthType.PERCENTAGE },
          shading: { type: ShadingType.CLEAR, fill: COLOR_DARK },
          verticalAlign: VerticalAlign.CENTER,
          margins: { top: 110, bottom: 110, left: 120, right: 120 },
          children: [
            new Paragraph({
              alignment: rightSet.has(colIdx)
                ? AlignmentType.RIGHT
                : AlignmentType.LEFT,
              children: [
                new TextRun({
                  text: label,
                  bold: true,
                  size: 19, // 9.5pt
                  color: 'FFFFFF',
                  font: FONT_FAMILY,
                }),
              ],
            }),
          ],
        })
    ),
  });

  const dataRows = rows.map(
    (row, rowIdx) =>
      new TableRow({
        children: row.map(
          (cellText, colIdx) =>
            new TableCell({
              width: { size: widths[colIdx], type: WidthType.PERCENTAGE },
              shading:
                rowIdx % 2 === 1
                  ? { type: ShadingType.CLEAR, fill: COLOR_ZEBRA }
                  : undefined,
              verticalAlign: VerticalAlign.TOP,
              margins: { top: 90, bottom: 90, left: 120, right: 120 },
              children: cellText.split('\n').map(
                (line, lineIdx, arr) =>
                  new Paragraph({
                    alignment: rightSet.has(colIdx)
                      ? AlignmentType.RIGHT
                      : AlignmentType.LEFT,
                    spacing: {
                      before: lineIdx === 0 ? 0 : 40,
                      after: lineIdx === arr.length - 1 ? 0 : 40,
                      line: 252,
                    },
                    children: [
                      new TextRun({
                        text: line,
                        bold: colIdx === 0,
                        size: 19,
                        color: COLOR_DARK,
                        font: FONT_FAMILY,
                      }),
                    ],
                  })
              ),
            })
        ),
      })
  );

  return new Table({
    width: { size: 100, type: WidthType.PERCENTAGE },
    borders: tableBorders,
    rows: [headerRow, ...dataRows],
  });
}

function buildCoverAndToc(
  selectedMeta: WordExportSectionMeta[]
): Array<Paragraph | Table> {
  const todayStr = new Date().toLocaleDateString('vi-VN', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
  });

  return [
    spacer(400),
    new Paragraph({
      alignment: AlignmentType.CENTER,
      spacing: { after: 100 },
      children: [
        new TextRun({
          text: 'NỀN TẢNG CHĂM SÓC TINH THẦN & BẠN ĐỒNG HÀNH TUỔI VÀNG',
          bold: true,
          size: 22,
          color: COLOR_TERRACOTTA,
          font: FONT_FAMILY,
        }),
      ],
    }),
    new Paragraph({
      alignment: AlignmentType.CENTER,
      spacing: { after: 160 },
      children: [
        new TextRun({
          text: 'AN NIÊN',
          bold: true,
          size: 72, // 36pt
          color: COLOR_DARK,
          font: FONT_FAMILY,
        }),
      ],
    }),
    new Paragraph({
      alignment: AlignmentType.CENTER,
      spacing: { after: 360 },
      children: [
        new TextRun({
          text: 'HỒ SƠ ĐẶC TẢ CHỨC NĂNG CHI TIẾT, MÔ HÌNH TÀI CHÍNH,\nQUY TRÌNH AN TOÀN & KIẾN TRÚC KỸ THUẬT TOÀN DIỆN',
          bold: true,
          size: 26,
          color: COLOR_MUTED,
          font: FONT_FAMILY,
        }),
      ],
    }),
    styledTable(
      ['Thông tin hồ sơ', 'Nội dung chi tiết'],
      [
        ['Tên sản phẩm', 'An Niên — Ứng dụng Chăm sóc Tinh thần & Kết nối Bạn đồng hành Người cao tuổi'],
        ['Phạm vi tài liệu', 'Tổng hợp 4-trong-1: Hồ sơ Đề án Khởi nghiệp · Đặc tả Sản phẩm (PRD) · Hướng dẫn 4 Vai trò · Kiến trúc Kỹ thuật'],
        ['Hệ sinh thái vai trò', '4 vai trò đồng bộ thời gian thực: (1) Người cao tuổi · (2) Con cháu · (3) CTV Sinh viên · (4) Quản trị viên (Admin)'],
        [
          'Biểu phí & 5 Hạng CTV',
          `${formatVndFull(HOURLY_SERVICE_RATE)}/giờ đồng giá cho Gia đình · Thời lượng 1h (120k) / 2h (240k) / 3h (360k) + 2.000đ/buổi BH mini · 5 hạng CTV xét theo giờ + sao: Đồng (NT 60% / CTV 40% · 48k/h) → Bạc (52%/48% · 57,6k/h) → Vàng (44%/56% · 67,2k/h) → Bạch Kim (36%/64% · 76,8k/h) → Kim Cương (NT 30% / CTV 70% · 84k/h)`,
        ],
        [
          'Chính sách ưu đãi hai chiều',
          `Người cao tuổi: Miễn phí ${PRICING_CONFIG.weeklyFreeSeniorHours} giờ/tuần (0đ, tài trợ BH mini 2.000đ) · CTV: Nhận mọi ca bình đẳng (ẩn nhãn công ích & tiền trên thẻ ca), ${PRICING_CONFIG.weeklyCommunityCtvHours} giờ đầu tuần tự động tính công ích (CTXH), từ giờ thứ 4 tự động tổng kết thù lao theo hạng CTV (40%–70%) tại Ví`,
        ],
        ['Công nghệ nền tảng', 'React 19 · TypeScript · Tailwind CSS · motion/react · PWA Offline · Express · Gemini AI & Google Maps Grounding · Firebase Auth · 17 bảng Cloud SQL PostgreSQL'],
        ['Ngày xuất bản tài liệu', `${todayStr} (Đồng bộ trực tiếp tính năng thực tế & cấu hình tài chính đang lưu ở Admin)`],
      ],
      { colWidthsPct: [30, 70] }
    ),
    spacer(280),
    new Paragraph({
      spacing: { before: 120, after: 100 },
      children: [
        new TextRun({
          text: `MỤC LỤC TỔNG QUAN (${selectedMeta.length} CHƯƠNG ĐÃ CHỌN)`,
          bold: true,
          size: 23,
          color: COLOR_DARK,
          font: FONT_FAMILY,
        }),
      ],
    }),
    styledTable(
      ['Chương', 'Nội dung chính', 'Phạm vi chi tiết'],
      selectedMeta.map((sec) => [
        `Chương ${sec.chapterNum}`,
        sec.title,
        sec.summary,
      ]),
      { colWidthsPct: [15, 42, 43] }
    ),
    new Paragraph({ children: [new PageBreak()] }),
  ];
}

function buildOverviewChapter(pageBreakBefore: boolean): Array<Paragraph | Table> {
  return [
    h1('CHƯƠNG 1: TỔNG QUAN DỰ ÁN, BÀI TOÁN XÃ HỘI & ĐỊNH VỊ AN NIÊN', pageBreakBefore),
    h2('1.1. Bối cảnh & Bài toán cốt lõi tại Việt Nam'),
    para(
      'Việt Nam đang bước vào giai đoạn già hóa dân số nhanh thuộc nhóm đầu châu Á. Tại các đô thị lớn như TP.HCM và Hà Nội, hàng trăm nghìn người cao tuổi sống một mình ban ngày trong khi con cháu bận rộn công việc hoặc sinh sống xa nhà. Nhu cầu lớn nhất của các cụ không chỉ là chăm sóc y tế chuyên sâu mà là sự bầu bạn tinh thần mỗi ngày, cảm giác được lắng nghe, nhắc nhở uống thuốc đúng giờ và kết nối thường xuyên với con cháu.'
    ),
    para(
      'Ở chiều ngược lại, lực lượng sinh viên đại học có thời gian linh hoạt, năng lượng tích cực và nhu cầu vừa tích lũy điểm rèn luyện / giờ Công tác xã hội (CTXH), vừa có thêm thu nhập minh bạch, an toàn với ranh giới công việc rõ ràng.'
    ),
    h2('1.2. Định vị sản phẩm An Niên'),
    calloutBox(
      'ĐỊNH VỊ KHÁC BIỆT CỦA AN NIÊN',
      [
        'An Niên KHÔNG phải ứng dụng giúp việc nhà theo giờ hay điều dưỡng y tế chuyên môn. An Niên là nền tảng chăm sóc tinh thần và kết nối Bạn đồng hành tuổi vàng giữa 4 chủ thể: Người cao tuổi — Con cháu — Sinh viên CTV — Quản trị viên.',
        'Điểm đột phá của mô hình kinh doanh là chính sách ưu đãi hai chiều tự cân bằng đi kèm nguyên tắc đối đãi bình đẳng: Người cao tuổi được tặng 2 giờ miễn phí mỗi tuần (0đ, nền tảng tài trợ bảo hiểm mini 2.000đ) để hình thành thói quen sử dụng, được vận hành bền vững từ quỹ 3 giờ công ích tự động đầu tuần của sinh viên CTV (ẩn hoàn toàn nhãn miễn phí/tiền trên thẻ ca, chỉ tổng kết tại Ví Thu Nhập từ giờ thứ 4 trở đi theo 5 hạng CTV từ Đồng 40% · 48k/h đến Kim Cương 70% · 84k/h).',
      ],
      'warm'
    ),
    spacer(120),
    h2('1.3. Hệ sinh thái 4 vai trò đồng bộ xuyên suốt'),
    styledTable(
      ['Vai trò', 'Đối tượng điển hình', 'Mục tiêu sử dụng chính', 'Đồng bộ xuyên suốt'],
      [
        [
          '1. Người cao tuổi',
          'Ông Mai Thái Sơn (74 tuổi, sống tại Q.3, TP.HCM)',
          'Giao diện chữ siêu lớn, Locket ảnh/thoại, nhắc thuốc, giấc ngủ, kết nối Bạn bè cùng tuổi an toàn (QR/gợi ý gia đình), bạn đồng hành & SOS 3 giây.',
          'Đồng bộ tức thì với Con cháu (Locket, thuốc, giấc ngủ, bạn cùng tuổi, SOS) và Admin (SOS, báo cáo an toàn).',
        ],
        [
          '2. Con cháu (Gia đình)',
          'Anh Bửu (Con trai) & Cháu Ân (Cháu nội)',
          'Theo dõi an toàn từ xa, AI Tóm tắt tuần, Locket Ảnh/Voice, đặt 2h miễn phí hoặc gói 1h/2h/3h VietQR, giám sát bạn cùng tuổi của cha mẹ & xác minh đánh giá CTV.',
          'Đồng bộ trực tiếp với Người cao tuổi (Locket, nhắc giờ, gợi ý bạn), CTV (ca mới, đánh giá 2 chiều) & Admin (biên lai QR, báo cáo).',
        ],
        [
          '3. CTV Sinh viên',
          'Nguyễn Minh Anh (SV ĐH KHXH&NV)',
          'Nhận mọi ca bình đẳng (3h đầu tuần tự tính công ích CTXH, từ giờ thứ 4 tính theo 5 hạng CTV 48k–84k/giờ tại Ví), Check-in GPS, báo cáo tinh thần, Lá chắn Đánh giá Công bằng & rút tiền Ví.',
          'Đồng bộ với Gia đình (Check-in GPS, báo cáo tinh thần, đối chiếu đánh giá) & Admin (lệnh rút tiền, khiếu nại sao, báo động ẩn).',
        ],
        [
          '4. Quản trị viên (Admin)',
          'Ban Điều hành & Kế toán An Niên (Khóa mã PIN)',
          'Mô phỏng tài chính hòa vốn (1h/2h/3h · 5 hạng CTV), đối soát VietQR, duyệt chi/hoàn ví CTV, kiểm duyệt an toàn bạn cùng tuổi, trọng tài khiếu nại đánh giá CTV, SOS & sổ bảo hiểm.',
          'Giám sát và kiểm soát trạng thái toàn bộ 3 vai trò còn lại trên cùng nguồn 17 bảng dữ liệu Cloud SQL.',
        ],
      ],
      { colWidthsPct: [16, 20, 34, 30] }
    ),
    spacer(120),
    h2('1.4. Tám giá trị khác biệt cốt lõi'),
    bullet('Thiết kế trợ năng chuyên biệt cho người 70+ tuổi', 'Cỡ chữ 18–26px, nút chạm lớn tối thiểu 56–64px, độ tương phản cao, hiệu ứng chuyển cảnh motion/react mượt mà và Skeleton Loader ấm áp khi tải dữ liệu.'),
    bullet('Locket Gia đình hai chiều kèm AI Giọng nói', 'Con cháu gửi Ảnh + Voice/Text; Người cao tuổi bấm 1 chạm để nghe giọng AI đọc ấm áp và giữ nút ghi âm trả lời (AI tự chuyển thành văn bản gửi lại Con cháu).'),
    bullet('Kết nối Bạn bè cùng tuổi an toàn chống lừa đảo 3 tầng', 'Mặc định ẩn khỏi tìm kiếm người lạ; chỉ kết bạn khi gặp mặt quét mã QR trực tiếp hoặc qua gợi ý đã xác minh từ con cháu, có tin nhắn thoại cỡ lớn và báo cáo an toàn 1 chạm về Admin.'),
    bullet('Vòng lặp thói quen 2h miễn phí ↔ 3h công ích CTV', 'Giảm rào cản dùng thử của người cao tuổi xuống 0đ mà không đốt vốn trợ giá nhân sự, vẫn đảm bảo đối đãi bình đẳng tuyệt đối trên từng ca.'),
    bullet('Minh bạch tài chính 120k/giờ & lộ trình 5 hạng CTV (Đồng 60% → Kim Cương 30%)', 'Gia đình luôn trả đồng giá 120k/giờ (linh hoạt 1h/2h/3h); CTV thăng hạng theo tổng giờ & điểm sao để tăng thu nhập từ 48.000đ/giờ (40%) lên 84.000đ/giờ (70%) kèm Ví Thu Nhập rút tiền qua API.'),
    bullet('Lá chắn Đánh giá Công bằng (Fair-Rating Shield) bảo vệ CTV', 'Sinh viên bị chấm sao thấp thiếu khách quan có quyền gửi khiếu nại kèm bằng chứng GPS/hoạt động để Admin mở đối chiếu 2 chiều với Gia đình và phục hồi điểm đánh giá.'),
    bullet('Bảo hiểm mini 2.000đ/buổi & Ranh giới việc làm rõ ràng', 'Tự động kích hoạt mã bảo hiểm cho mọi chuyến đi (An Niên tài trợ trên suất miễn phí/công ích) cùng quy định cam kết pháp lý bắt buộc hai chiều.'),
    bullet('Cài đặt PWA ngoại tuyến, Dùng thử tức thì & 17 bảng Cloud SQL', 'Hỗ trợ cài đặt trực tiếp lên màn hình chính điện thoại (PWA), dùng thử ngay 4 vai trò hoặc đăng nhập Google để đồng bộ bền vững lên Cloud SQL PostgreSQL.'),
  ];
}

function buildSeniorRoleChapter(pageBreakBefore: boolean): Array<Paragraph | Table> {
  return [
    h1('CHƯƠNG 2: CHI TIẾT CHỨC NĂNG VAI TRÒ 1 — NGƯỜI CAO TUỔI', pageBreakBefore),
    para(
      'Giao diện Người cao tuổi được tối ưu theo tiêu chuẩn trợ năng cao tuổi trên khung màn hình di động 402×812px: bố cục 1 cột dọc rõ ràng, không dùng thanh tab phức tạp ở đáy (nhường toàn bộ vùng ngón cái dưới cùng cho nút SOS khẩn cấp), mọi nội dung quan trọng đều có nút bấm lớn và phản hồi rõ ràng.'
    ),
    h2('2.1. Danh mục 10 mô-đun chức năng trên màn hình Người cao tuổi'),
    styledTable(
      ['STT', 'Mô-đun chức năng', 'Mô tả chi tiết & Hành vi tương tác', 'Tác động đồng bộ sang vai trò khác'],
      [
        [
          '1',
          'Header Chào hỏi, Đồng hồ & Pin máy',
          'Hiển thị ảnh đại diện Ông Mai Thái Sơn, lời chào theo buổi (Sáng/Chiều/Tối), ngày thứ tiếng Việt cỡ lớn, đồng hồ thời gian thực và mức pin.',
          'Mức pin và vị trí nhà riêng hiển thị trực tiếp trên Dashboard của Con cháu.',
        ],
        [
          '2',
          'Thẻ Locket Gia đình đa phương tiện & Phản hồi thoại 2 chiều',
          'Hiển thị ảnh lớn nhất từ Anh Bửu/Cháu Ân kèm lời nhắn chữ to. Hỗ trợ chuyển xem ảnh trước/sau, bấm "Nghe lời nhắn" (phát trực tiếp file ghi âm của con cháu hoặc gọi API Gemini TTS đọc truyền cảm), và nút "Ghi âm trả lời con cháu" (ghi âm qua micro hoặc tạo mẫu nhanh, tự chuyển giọng nói thành văn bản qua Gemini STT).',
          'Phản hồi thoại và bản chép lời hiển thị ngay trong mục "Lời nhắn thoại mới từ Ông Sơn" ở màn hình Con cháu kèm nút nghe lại.',
        ],
        [
          '3',
          'Lịch nhắc uống thuốc & sinh hoạt 1 chạm',
          'Danh sách việc cần làm theo giờ (uống thuốc huyết áp, đi dạo, ăn bữa nhẹ). Mỗi thẻ có nút lớn "Bấm khi Ông đã làm xong", chuyển sang màu xanh an toàn kèm giờ xác nhận chính xác.',
          'Cập nhật tức thì vòng tròn tỷ lệ tuân thủ uống thuốc trên Dashboard Con cháu và dữ liệu đầu vào cho AI Tóm tắt tuần.',
        ],
        [
          '4',
          'Nút trạng thái Giấc ngủ (Đang ngủ / Đã thức)',
          'Một nút bật/tắt cỡ lớn giúp Cụ báo chuẩn bị đi ngủ hoặc vừa thức dậy, ghi nhận thời điểm bắt đầu/kết thúc giấc ngủ.',
          'Đồng bộ trực tiếp với Widget Giấc ngủ 7 ngày kiểu Widgetable bên màn hình Con cháu.',
        ],
        [
          '5',
          'Thẻ Bạn đồng hành hôm nay & Màn hình chi tiết',
          'Hiển thị ảnh, tên, trường đại học của CTV sắp đến/đang ở cùng, khung giờ, danh sách hoạt động dự kiến và thông báo trấn an chữ lớn: xác nhận suất ưu đãi 2 giờ miễn phí tuần này (An Niên tài trợ bảo hiểm) hoặc Anh Bửu đã thanh toán QR — Ông không cần trả tiền mặt.',
          'Tự động cập nhật khi Con cháu đặt lịch mới hoặc khi CTV bấm Check-in GPS tại nhà cụ.',
        ],
        [
          '6',
          'Gọi nhanh 1 chạm cho Con cháu & CTV',
          'Hai nút gọi điện cỡ lớn cho Anh Bửu và Bạn đồng hành, mở màn hình cuộc gọi mô phỏng trực quan có đồng hồ đếm giây và nút tắt loa/kết thúc.',
          'Giúp cụ liên lạc tức thì mà không phải tìm danh bạ điện thoại.',
        ],
        [
          '7',
          'Trợ lý Sức khỏe AI An Niên (có Google Maps Grounding)',
          'Nút đen nổi bật "Hỏi Trợ lý An Niên" mở khung trò chuyện AI với gợi ý sẵn (bài tập thở nhẹ, món ăn tốt cho huyết áp, tìm công viên/nhà thuốc gần Quận 3 kèm liên kết bản đồ Google Maps xác thực).',
          'Sử dụng ngữ cảnh riêng dành cho người cao tuổi: câu trả lời ngắn gọn, ấm áp, dễ hiểu.',
        ],
        [
          '8',
          'Nút Khẩn cấp SOS giữ 3 giây & Thẻ ID Y tế',
          'Ghim cố định dưới đáy màn hình. Yêu cầu nhấn giữ đủ 3 giây (có thanh tiến độ trực quan) để tránh bấm nhầm. Khi kích hoạt, phát cảnh báo SOS toàn hệ thống và mở ngay Thẻ ID Y tế (Nhóm máu O+, bệnh nền cao huyết áp, dị ứng, địa chỉ và SĐT Anh Bửu) cho người xung quanh hỗ trợ.',
          'Bật biểu ngữ đỏ khẩn cấp kèm huy hiệu SOS trên cả màn hình Con cháu và Trung tâm SOS của Admin.',
        ],
        [
          '9',
          'Kết nối Bạn bè cùng tuổi an toàn (Safe Peer Connections)',
          'Mặc định ẩn khỏi tìm kiếm người lạ. Cụ kết nối bạn cùng tuổi qua 2 nguồn an toàn: (a) Quét/nhập mã QR gặp mặt trực tiếp tại công viên (AN-XXXX) hoặc (b) Chấp nhận lời gợi ý bạn từ Con cháu. Hỗ trợ gửi tin nhắn thoại/chữ cỡ lớn, nghe lời chào bằng AI TTS và bấm "Báo cáo an toàn" 1 chạm nếu có dấu hiệu bất thường.',
          'Danh sách bạn mới hiển thị ngay trên thẻ giám sát của Con cháu để xác nhận hoặc chặn; báo cáo an toàn đẩy thẳng về Trung tâm Kiểm duyệt của Admin.',
        ],
        [
          '10',
          'Kết nối Gia đình qua SĐT / Mã mời / QR & Quyền riêng tư',
          'Cho phép xem mã mời cá nhân, quét QR kết nối thành viên gia đình hoặc chọn 1 trong 3 mức độ bảo vệ quyền riêng tư khi người khác tìm bằng số điện thoại.',
          'Đồng bộ trạng thái lời mời kết bạn gia đình và chính sách bảo vệ tài khoản giữa các thành viên đã đăng nhập.',
        ],
      ],
      { colWidthsPct: [6, 22, 42, 30] }
    ),
    spacer(120),
    h2('2.2. Luồng tương tác an toàn không tiền mặt cho Người cao tuổi'),
    styledTable(
      ['Tình huống buổi đồng hành', 'Thông điệp hiển thị trên màn hình Người cao tuổi', 'Ý nghĩa tâm lý & chống gian lận'],
      [
        [
          'Buổi dùng suất ưu đãi 2h miễn phí/tuần',
          '“Suất ưu đãi 2 giờ miễn phí tuần này · An Niên tài trợ bảo hiểm · Ông không cần trả tiền”',
          'Xóa bỏ tâm lý e ngại tốn tiền của người cao tuổi, khuyến khích cụ đón nhận dịch vụ đều đặn.',
        ],
        [
          'Buổi trả phí đã thanh toán VietQR',
          '“Anh Bửu đã thanh toán & bảo hiểm an toàn · Ông không cần trả thêm tiền mặt”',
          'Ngăn chặn tuyệt đối rủi ro thu thêm tiền mặt ngoài luồng hoặc hiểu nhầm giữa cụ và CTV.',
        ],
        [
          'Buổi đang chờ Admin đối soát QR',
          '“Anh Bửu đã chuyển khoản QR cho buổi hôm nay · Ông không cần đưa tiền mặt cho cháu”',
          'Đảm bảo cụ vẫn yên tâm tiếp đón CTV ngay cả khi giao dịch vừa mới chuyển khoản xong.',
        ],
      ],
      { colWidthsPct: [24, 42, 34] }
    ),
    spacer(120),
    h2('2.3. Ba chế độ Quyền riêng tư Kết nối & Nguồn kết bạn cùng tuổi an toàn'),
    styledTable(
      ['Cơ chế bảo vệ', 'Chế độ / Nguồn kết nối', 'Nguyên tắc hoạt động chống làm phiền & lừa đảo'],
      [
        [
          'Quyền riêng tư tìm kiếm',
          'Mặc định: Ẩn khỏi tìm kiếm người lạ (hide_from_stranger_search = true)',
          'Không ai có thể tự tìm kiếm ngẫu nhiên hồ sơ người cao tuổi theo tên hoặc khu vực để nhắn tin tiếp cận.',
        ],
        [
          'Chế độ kết nối 1',
          'Cân bằng — Cho phép lời chào qua SĐT (balanced_greeting)',
          'Người có sẵn số điện thoại chỉ được gửi 1 lời chào giới thiệu ngắn; phải có sự đồng ý mới được kết nối.',
        ],
        [
          'Chế độ kết nối 2',
          'Chỉ nhận qua Mã mời hoặc quét QR trực tiếp (invite_qr_only)',
          'Chặn hoàn toàn tìm kiếm theo số điện thoại; chỉ kết nối khi trao đổi trực tiếp mã mời hoặc quét mã QR AN-XXXX.',
        ],
        [
          'Chế độ kết nối 3',
          'Chỉ kết nối khi Gia đình xác nhận (family_verified_only)',
          'Mức bảo vệ cao nhất cho cụ dễ nhầm lẫn: mọi kết nối bạn bè mới đều cần Con cháu kiểm tra và xác nhận.',
        ],
      ],
      { colWidthsPct: [22, 32, 46] }
    ),
  ];
}

function buildFamilyRoleChapter(pageBreakBefore: boolean): Array<Paragraph | Table> {
  return [
    h1('CHƯƠNG 3: CHI TIẾT CHỨC NĂNG VAI TRÒ 2 — CON CHÁU (GIA ĐÌNH)', pageBreakBefore),
    para(
      'Giao diện Con cháu được tổ chức thành 3 tab tập trung ở thanh điều hướng đáy: Tổng quan — Locket & Nhắc — Bạn đồng hành. Toàn bộ thông số sức khỏe, vị trí, giấc ngủ, hóa đơn thanh toán và báo cáo cảm xúc được trình bày trực quan giúp con cháu bận rộn nắm bắt tình hình cha mẹ chỉ trong 30 giây.'
    ),
    h2('3.1. Tab 1 — Tổng quan giám sát (Dashboard)'),
    bullet('Tóm tắt tuần thông minh AI (Gemini)', 'Tổng hợp tự động từ tỷ lệ uống thuốc, lịch sử giấc ngủ, phản hồi Locket và báo cáo tâm trạng từ CTV để xuất ra tiêu đề tổng quan, nhận định nề nếp, điểm sáng tinh thần và 3 gợi ý lịch sinh hoạt cho tuần tiếp theo.'),
    bullet('Thẻ Pin máy & Vòng tròn tiến độ uống thuốc', 'Hiển thị phần trăm pin điện thoại Ông Sơn, trạng thái Wi-Fi nhà và biểu đồ vòng tròn SVG tiến độ hoàn thành lịch uống thuốc theo thời gian thực.'),
    bullet('Widget theo dõi giấc ngủ 7 ngày (Sleep Widget)', 'Lấy cảm hứng từ Widgetable: hiển thị trạng thái trực tiếp (Đang ngủ + bộ đếm phút hoặc Đã thức), chất lượng giấc ngủ (Ngủ đủ giấc / Tạm ổn / Ngủ hơi ít), mục tiêu giờ ngủ, biểu đồ cột 7 ngày bấm xem từng ngày và biểu mẫu chỉnh sửa giờ ngủ/thức.'),
    bullet('Hộp thoại phản hồi từ Ông Sơn', 'Hiển thị các lời nhắn thoại mới nhất Người cao tuổi gửi từ Locket kèm bản chép lời và nút phát âm thanh trực tiếp (hỗ trợ phát lại bản ghi gốc hoặc giọng đọc AI).'),
    bullet('Bản đồ vùng an toàn quanh nhà & Trạng thái Check-in GPS', 'Hiển thị vị trí nhà riêng (Quận 3, gần CV Tao Đàn), khoảng cách từ Anh Bửu và biểu ngữ xanh xác nhận ngay khi CTV bấm Check-in GPS tại nhà cụ.'),
    bullet('Danh sách tuân thủ thuốc & Báo cáo tinh thần kèm Đánh giá vòng kín', 'Xem từng mốc giờ thuốc đã uống hay đang chờ; đọc báo cáo cảm xúc của CTV sau ca, chấm điểm 1–5 sao (nếu chấm ≤ 3 sao yêu cầu chọn lý do cụ thể để đảm bảo công bằng), gửi lời cảm ơn nhanh và tích chọn "Ưu tiên đặt lại tháng sau" để ghim CTV quen lên đầu danh sách đặt lịch.'),
    bullet('Giám sát & Gợi ý Bạn bè cùng tuổi cho cha mẹ (FamilyPeerSafetyCard)', 'Xem toàn bộ danh sách bạn cùng tuổi Ông Sơn vừa kết nối qua QR hoặc gợi ý, gắn nhãn "Gia đình đã xác nhận quen biết", chặn & báo cáo kết nối khả nghi chỉ với 1 chạm, hoặc chủ động gửi lời gợi ý bạn hàng xóm có cùng sở thích (Cờ tướng, Dưỡng sinh, Đọc báo).'),
    bullet('Xác minh 2 chiều khi CTV khiếu nại đánh giá sao thấp', 'Khi Admin mở yêu cầu đối chiếu lại một đánh giá sao thấp, thẻ thông báo hiển thị ngay trên Dashboard Con cháu kèm bằng chứng GPS/hoạt động của buổi đồng hành để gia đình xác nhận giữ nguyên hoặc điều chỉnh lại số sao nếu trước đó bấm nhầm.'),
    bullet('Kết nối thành viên Gia đình & Làm mới dữ liệu mượt mà', 'Quản lý kết nối giữa các thành viên gia đình qua Mã mời/QR/SĐT và nút làm mới dữ liệu tích hợp Skeleton Loader ấm áp bằng motion/react.'),

    h2('3.2. Tab 2 — Locket Gia đình & Tạo lịch nhắc giờ'),
    bullet('Gửi khoảnh khắc Locket đa phương tiện', 'Chọn người gửi (Anh Bửu hoặc Cháu Ân), tải ảnh từ thiết bị, nhập lời nhắn hoặc chọn 1 trong 3 mẫu lời nhắn nhanh.'),
    bullet('Ghi âm lời nhắn thoại & Tạo giọng nói mẫu AI', 'Cho phép ghi âm trực tiếp bằng micro (tối đa 60 giây, tự động chuyển giọng nói thành văn bản qua Gemini STT để điền caption), nghe lại trước khi gửi, hoặc bấm "Tạo nhanh voice AI" trong trường hợp không tiện dùng micro. Khoảnh khắc đã gửi kèm nút nghe lại ngay trong danh sách.'),
    bullet('Tạo lịch nhắc giờ mới đồng bộ tức thì', 'Chọn giờ nhắc, phân loại (Thuốc / Vận động / Ăn uống), tiêu đề và ghi chú vị trí để đẩy thẳng sang màn hình Người cao tuổi.'),

    h2('3.3. Tab 3 — Đặt Bạn đồng hành, Ưu đãi 2h Miễn phí & Thanh toán VietQR'),
    styledTable(
      ['Bước trong quy trình đặt lịch', 'Chi tiết chức năng & Ràng buộc nghiệp vụ'],
      [
        [
          'Bước 1: Thẻ Ưu đãi 2 giờ miễn phí/tuần & Chọn thời lượng 1h / 2h / 3h',
          'Hiển thị thanh tiến độ hạn mức tuần (Còn X/2h) và bộ chọn thời lượng linh hoạt 1 giờ (120k) · 2 giờ (240k, mặc định) · 3 giờ (360k). Ở chế độ miễn phí tuần, gia đình có thể chọn 1 giờ (còn dư 1h) hoặc 2 giờ (0đ — An Niên tài trợ bảo hiểm mini 2.000đ); chọn 3 giờ hoặc chế độ trả phí sẽ tính theo đơn giá 120.000đ/giờ + 2.000đ BH/buổi.',
        ],
        [
          'Bước 2: Chọn hoạt động, ngày hẹn & khung giờ tự động',
          'Tích chọn đa mục tiêu (Trò chuyện, Đi dạo công viên, Đọc báo & nghe nhạc, Chơi cờ tướng, Đi siêu thị mua đồ nhẹ, Hỗ trợ dùng điện thoại/Zalo), chọn ngày hẹn và khung giờ tự động điều chỉnh theo thời lượng 1h, 2h hoặc 3h đã chọn.',
        ],
        [
          'Bước 3: Cam kết An toàn, Trách nhiệm & Pháp luật bắt buộc',
          'Gia đình bắt buộc đọc và tích xác nhận 4 điều khoản an toàn (ranh giới dịch vụ, bảo hiểm mini 2.000đ / tài trợ 0đ suất tuần, bảo vệ tài sản và tuân thủ pháp luật) mới được kích hoạt đặt lịch.',
        ],
        [
          'Bước 4: Chọn Sinh viên đã xác minh',
          'Danh sách CTV đã kiểm duyệt 100% CCCD, Thẻ sinh viên và Chứng chỉ sơ cứu; CTV quen được gia đình đánh dấu "Ưu tiên đặt lại" sẽ tự động ghim lên vị trí đầu tiên.',
        ],
        [
          'Bước 5A: Xác nhận ngay 0đ (nếu dùng suất miễn phí 1h hoặc 2h)',
          'Bỏ qua bước quét QR, hệ thống trừ đúng 1 giờ hoặc 2 giờ vào hạn mức tuần trên máy chủ, tạo lịch hẹn trạng thái đã xác nhận và mở ngay Biên lai điện tử 0đ kèm mã bảo hiểm BH-FREE-... do An Niên tài trợ.',
        ],
        [
          'Bước 5B: Cửa sổ Thanh toán VietQR (nếu đặt ca trả phí 1h / 2h / 3h)',
          'Cho phép chọn thanh toán 1 buổi lẻ (1h: 122.000đ · 2h: 242.000đ · 3h: 362.000đ) hoặc Trọn gói tháng Combo 8 / Combo 12 buổi tự động nhân theo thời lượng đã chọn. Sinh mã VietQR động theo số tiền và mã nội dung chuyển khoản (AN26-XXXX), nút sao chép nhanh STK & nội dung CK. Khi bấm xác nhận, tạo giao dịch chờ Admin đối soát và mở Biên lai điện tử.',
        ],
        [
          'Mục con 2: Theo dõi & Lịch sử CTV',
          'Chuyển đổi ngay ở đầu tab Bạn đồng hành giữa "Đặt lịch mới" và "Theo dõi & Lịch sử". Hiển thị thanh tiến trình 4 bước của ca hiện tại (Đã đặt → Đã nhận → Check-in GPS → Hoàn thành), bản đồ khu vực trực quan kèm tọa độ GPS thật/sai số/khoảng cách khi CTV Check-in, và toàn bộ lịch sử đặt kèm lọc trạng thái, mở nhanh Biên lai, xem Báo cáo cuối buổi và nút "Đặt lại nhanh".',
        ],
      ],
      { colWidthsPct: [30, 70] }
    ),
    spacer(120),
    h2('3.4. Quyền lợi & Bảng so sánh 2 chế độ đặt lịch của Gia đình'),
    styledTable(
      ['Tiêu chí', 'Suất Ưu đãi 2 giờ miễn phí/tuần', 'Ca trả phí linh hoạt 1h / 2h / 3h (120.000đ/giờ)'],
      [
        ['Hạn mức áp dụng', '2 giờ mỗi tuần / người cao tuổi (đặt 1 buổi 2h hoặc 2 buổi 1h)', 'Không giới hạn buổi lẻ (1h/2h/3h) hoặc gói Combo 8 / 12 buổi'],
        ['Phí dịch vụ Gia đình trả', '0đ (Miễn phí 100%)', '1h: 120.000đ · 2h: 240.000đ · 3h: 360.000đ (nhân số buổi Combo)'],
        ['Bảo hiểm mini 2.000đ/buổi', '0đ — An Niên tài trợ toàn bộ 2.000đ', '+2.000đ/buổi (Combo 8: +16.000đ · Combo 12: +24.000đ)'],
        ['Thao tác thanh toán', 'Xác nhận ngay 1 chạm, không cần quét VietQR', 'Chuyển khoản VietQR theo mã nội dung CK & đối soát Admin'],
        ['Biên lai & Mã bảo hiểm', 'Biên lai 0đ xác nhận tức thì (mã BH-FREE-...)', 'Biên lai điện tử VietQR (mã BH-AN26-...)'],
      ],
      { colWidthsPct: [24, 38, 38] }
    ),
    spacer(120),
    h2('3.5. Vai trò Giám sát Cộng đồng & Xác minh 2 chiều của Gia đình'),
    styledTable(
      ['Tình huống phối hợp', 'Công cụ trên màn hình Con cháu', 'Kết quả đồng bộ hệ thống'],
      [
        [
          'Ông/Bà kết bạn mới cùng tuổi',
          'Thẻ Giám sát Bạn bè cùng tuổi: bấm "Xác nhận quen biết" hoặc "Chặn & Báo cáo" kèm lý do.',
          'Cập nhật huy hiệu đã gia đình xác nhận bên màn hình Người cao tuổi, hoặc gỡ kết nối và đẩy phiếu kiểm duyệt lên Admin.',
        ],
        [
          'Gợi ý bạn cùng khu vực/sở thích',
          'Biểu mẫu Gợi ý bạn cùng tuổi: nhập tên, tuổi, khu vực, sở thích và lời giới thiệu của con cháu.',
          'Gửi thẻ gợi ý an toàn trực tiếp sang màn hình Người cao tuổi để cụ chọn Đồng ý hoặc Bỏ qua.',
        ],
        [
          'Đối chiếu đánh giá sao thấp CTV',
          'Phiếu xác minh 2 chiều từ Admin hiển thị bằng chứng GPS & hoạt động ca; chọn "Điều chỉnh do bấm nhầm" hoặc "Giữ nguyên đánh giá".',
          'Phản hồi của Gia đình đồng bộ trực tiếp về bảng Trọng tài của Admin để ra phán quyết cuối cùng công bằng cho cả hai bên.',
        ],
      ],
      { colWidthsPct: [24, 38, 38] }
    ),
  ];
}

function buildVolunteerRoleChapter(pageBreakBefore: boolean): Array<Paragraph | Table> {
  return [
    h1('CHƯƠNG 4: CHI TIẾT CHỨC NĂNG VAI TRÒ 3 — CỘNG TÁC VIÊN SINH VIÊN (CTV)', pageBreakBefore),
    para(
      'Giao diện Cộng tác viên Sinh viên gồm 4 tab điều hướng đáy: Ca đồng hành — Thực hiện ca — Ví thu nhập — Hồ sơ & CTXH, đi kèm nút truy cập nhanh số dư Ví và nút Báo động an toàn ẩn (im lặng) luôn sẵn sàng trên thanh tiêu đề.'
    ),
    h2('4.1. Cơ chế Công ích tự động 3 giờ đầu tuần & Nguyên tắc đối đãi bình đẳng'),
    calloutBox(
      'QUY CHẾ ĐỐI ĐÃI BÌNH ĐẲNG & TỰ ĐỘNG PHÂN BỔ 3 GIỜ CÔNG ÍCH/TUẦN',
      [
        'Để mọi Người cao tuổi đều nhận được sự tận tâm như nhau và tránh tuyệt đối sự phân biệt giữa ca miễn phí và ca trả phí, hệ thống ẨN hoàn toàn nhãn công ích và số tiền thù lao trên từng thẻ ca đồng hành cũng như màn hình thực hiện ca.',
        'Sinh viên CTV nhận mọi ca đồng hành bình thường (không khóa ca). Khi hoàn thành báo cáo cuối buổi, 3 giờ đầu tiên trong tuần sẽ được máy chủ tự động ghi nhận vào mốc công ích (tích điểm CTXH); từ giờ thứ 4 trở đi tự động tính thù lao theo hạng mức hiện tại của CTV (Đồng 40% = 48.000đ/h · Bạc 48% = 57.600đ/h · Vàng 56% = 67.200đ/h · Bạch Kim 64% = 76.800đ/h · Kim Cương 70% = 84.000đ/h) và tổng kết minh bạch trong Ví Thu Nhập.',
        'Trường hợp ca đồng hành vượt qua ranh giới mốc 3 giờ (ví dụ CTV Hạng Bạc đang có 2/3h và hoàn thành ca 2 giờ), hệ thống tự động tách ca đó thành +1 giờ công ích (đạt 3/3h) và +1 giờ tính lương (+57.600đ vào Ví Thu Nhập).',
      ],
      'green'
    ),
    spacer(120),
    h2('4.2. Chi tiết 4 Tab nghiệp vụ của Cộng tác viên'),
    styledTable(
      ['Tab nghiệp vụ', 'Các tính năng chi tiết & Logic xử lý'],
      [
        [
          'Tab 1: Ca đồng hành',
          '• Thẻ tiến độ Giờ công ích tuần (X/3 giờ) hiển thị nhẹ nhàng, tự động hiển thị mức thù lao theo hạng CTV hiện tại sau mốc 3h đầu tuần.\n• Bộ lọc 3 trạng thái: Ca của bạn / Ca mới gần đây / Đã xong.\n• Toàn bộ thẻ ca đồng nhất 100%: chỉ hiển thị thời gian, thông tin Người cao tuổi, quận/huyện, thời lượng (giờ), hoạt động, lưu ý chăm sóc và trạng thái bảo hiểm mini 2 chiều (ẩn hoàn toàn nhãn công ích và số tiền).\n• Cam kết An toàn & Pháp lý CTV bắt buộc tích trước khi bấm "Nhận ca đồng hành".',
        ],
        [
          'Tab 2: Thực hiện ca (Active Shift)',
          '• Tóm tắt thông tin Người cao tuổi, địa chỉ nhà, thời lượng ca và xác nhận bảo hiểm mini đã kích hoạt (không hiển thị tiền hay phân loại công ích).\n• Khối Check-in GPS & Check-out GPS tại nhà Người cao tuổi kèm đồng hồ đếm thời lượng ca theo từng giây (HH:MM:SS); yêu cầu đã đồng ý quy định an toàn trước Check-in.\n• Bảng Ranh giới công việc An Niên (liệt kê rõ Việc được làm & Việc KHÔNG làm để bảo vệ sinh viên).\n• Biểu mẫu Báo cáo tinh thần cuối buổi: chọn tâm trạng (Vui vẻ / Bình thường / Hơi mệt), tích hoạt động đã thực hiện, chọn 1 trong 3 mẫu ghi chú nhanh và gửi trực tiếp về Dashboard gia đình. Gửi báo cáo sẽ tự động cộng giờ vào mốc 3h công ích tuần, tổng kết thù lao theo hạng CTV vào Ví và tự động thăng hạng nếu đạt mốc giờ + sao mới.',
        ],
        [
          'Tab 3: Ví Thu Nhập & Rút tiền API',
          `• Là nơi duy nhất tổng kết chi tiết tiến độ Công ích tuần (X/3h tự động), bậc hạng hiện tại (% CTV / % Nền tảng, đơn giá giờ) và thù lao sau khi hoàn thành ca: Thẻ Số dư khả dụng cỡ lớn, Tổng tích lũy trọn đời, số ca đang chờ quyết toán (ẩn tiền trước khi hoàn thành), Tổng đã rút thành công và Tiền đang chờ chuyển khoản.\n• Nút đồng bộ lại số dư trực tiếp từ máy chủ (GET /api/wallet/summary) kèm thẻ đối chiếu nhanh 5 hạng Đồng → Kim Cương.\n• Lịch sử giao dịch hợp nhất có bộ lọc (Tất cả / Tiền vào (+) / Rút tiền (-)): các ca chưa hoàn thành hiển thị "Chờ quyết toán", các ca đã xong hiển thị minh bạch số giờ CTXH (+h CTXH), tách tự động hoặc tiền lương theo hạng và lệnh rút tiền.\n• Cửa sổ Rút tiền kết nối API chi trả (POST /api/payouts): chọn 7 ngân hàng Việt Nam/Ví MoMo, kiểm tra định dạng STK (6–24 chữ số), tên chủ tài khoản, hạn mức tối thiểu 50.000đ và không vượt số dư khả dụng, 3 nút chọn nhanh theo thù lao 1 buổi / 2 buổi của hạng hiện tại & "Rút tất cả".`,
        ],
        [
          'Tab 4: Hồ sơ, 5 Hạng CTV & Chứng nhận',
          '• Hồ sơ xác minh sinh viên (Huy hiệu hạng hiện tại, điểm sao uy tín được bảo vệ, CCCD, Thẻ SV, Chứng chỉ sơ cứu, MSSV, chuyên ngành).\n• Thẻ Lộ trình 5 Hạng mức CTV (Đồng → Bạc → Vàng → Bạch Kim → Kim Cương): hiển thị tỷ lệ chia sẻ hiện tại (% CTV / % Nền tảng), đơn giá/giờ (48k–84k/h), thanh tiến độ kép (Tổng giờ tích lũy + Ngưỡng sao tối thiểu), cảnh báo hướng dẫn nếu đủ giờ nhưng vướng điều kiện sao (liên kết thẳng Lá chắn Đánh giá Công bằng) và bảng 5 hạng minh bạch.\n• Mục Đánh giá & Bảo vệ uy tín CTV (Fair-Rating Shield) kèm phản hồi từ gia đình và huy hiệu Ưu tiên đặt lại.\n• Xem trước Giấy chứng nhận hoạt động cộng đồng & điểm rèn luyện có Logo An Niên, tổng giờ CTXH, danh hiệu hạng CTV, mã xác thực số và nút tải PDF.',
        ],
      ],
      { colWidthsPct: [24, 76] }
    ),
    spacer(120),
    h2('4.3. Cách tính số dư Ví Thu Nhập CTV (Cơ chế bảo toàn kép)'),
    styledTable(
      ['Chỉ số Ví Thu Nhập', 'Công thức tính chuẩn xác (Đồng bộ Client & Server)'],
      [
        [
          'Tổng tích lũy trọn đời',
          `Thu nhập lịch sử nền (${formatVndFull(VOLUNTEER_BASE_COMPLETED_EARNINGS)} theo Hạng Bạc) + Tổng thù lao đã quyết toán theo hạng CTV của tất cả ca hoàn thành báo cáo (sau mốc 3h công ích đầu tuần).`,
        ],
        [
          'Ca đang chờ quyết toán',
          'Hiển thị số lượng ca và tổng số giờ đang Sắp tới hoặc Đang Check-in (chỉ tự động tính toán và phân bổ CTXH / thù lao theo hạng 48k–84k/giờ sau khi nộp báo cáo cuối buổi để giữ đối đãi công bằng).',
        ],
        [
          'Đang chờ chuyển khoản',
          'Tổng giá trị các lệnh rút tiền ở trạng thái Chờ Admin duyệt chi (đã trừ trước khỏi số dư khả dụng để chống rút trùng).',
        ],
        [
          'Số dư khả dụng có thể rút',
          'MAX(0, Tổng tích lũy trọn đời − Tổng đã chi trả thành công − Tổng lệnh rút đang chờ duyệt). Nếu Admin từ chối lệnh rút, số tiền tự động hoàn lại vào Số dư khả dụng.',
        ],
      ],
      { colWidthsPct: [28, 72] }
    ),
    spacer(120),
    h2('4.4. Lá chắn Đánh giá Công bằng CTV (Fair-Rating Shield)'),
    para(
      'Nhằm bảo vệ uy tín và tâm lý sinh viên trước các đánh giá sao thấp do bấm nhầm, kỳ vọng vượt ranh giới công việc (ví dụ yêu cầu dọn dẹp nặng) hoặc thiếu khách quan, An Niên tích hợp quy trình khiếu nại và đối chiếu 2 chiều ngay trong Tab Hồ sơ & CTXH:'
    ),
    styledTable(
      ['Giai đoạn xử lý', 'Trạng thái hệ thống', 'Hành động của CTV & Bằng chứng tự động đính kèm'],
      [
        [
          '1. Gửi khiếu nại đánh giá thấp',
          'submitted (Đang chờ xem xét)',
          'Áp dụng cho mọi báo cáo bị chấm ≤ 3 sao. CTV nhập giải trình và gửi; hệ thống tự động đóng gói bằng chứng GPS Check-in/Check-out, khoảng cách đến nhà cụ, thời lượng ca và danh sách hoạt động đã hoàn thành.',
        ],
        [
          '2. Đối chiếu xác minh 2 chiều',
          'rechecking (Đang xác minh 2 chiều)',
          'Khi Admin mở đối chiếu, cả CTV lẫn Gia đình đều nhận phiếu xác nhận song song (ctv_recheck_status & family_recheck_status) để bổ sung thông tin minh bạch trước khi chốt kết quả.',
        ],
        [
          '3. Phán quyết cuối cùng từ Admin',
          'restored / adjusted / upheld',
          '• Phục hồi (restored): Gỡ đánh giá bất công về mức công bằng (5★) kèm nhãn "Đã bảo vệ bởi Fair-Rating Shield".\n• Điều chỉnh (adjusted): Cập nhật điểm sao mới theo thỏa thuận 2 chiều.\n• Giữ nguyên (upheld): Giữ điểm gốc kèm góp ý giúp CTV cải thiện nghiệp vụ.',
        ],
      ],
      { colWidthsPct: [24, 24, 52] }
    ),
  ];
}

function buildAdminRoleChapter(pageBreakBefore: boolean): Array<Paragraph | Table> {
  return [
    h1('CHƯƠNG 5: CHI TIẾT CHỨC NĂNG VAI TRÒ 4 — QUẢN TRỊ VIÊN (ADMIN)', pageBreakBefore),
    para(
      'Vai trò Quản trị viên được bảo vệ bằng lớp khóa Mã PIN riêng biệt (lưu băm an toàn trong bảng app_security_settings) và tổ chức thành 3 tab chuyên sâu: Tài chính — Đối soát (có bộ đếm việc chờ xử lý) — Vận hành (có cờ cảnh báo SOS, kiểm duyệt bạn cùng tuổi và trọng tài khiếu nại đánh giá CTV).'
    ),
    h2('5.1. Chi tiết 3 Tab điều hành của Quản trị viên'),
    styledTable(
      ['Tab Quản trị', 'Các công cụ & Chức năng chi tiết'],
      [
        [
          'Tab 1: Tài chính & Kinh doanh (Business Finance)',
          '• Bộ lọc xem theo cụm (Tất cả / Vốn ban đầu / Doanh thu / Hòa vốn) và 3 kịch bản mẫu 1 chạm (Thận trọng 30 GĐ · hoa hồng bình quân 54% · Cơ sở 80 GĐ · 47% · Tăng trưởng 150 GĐ · 43%) lưu cấu hình tự động vào trình duyệt và đồng bộ thẳng vào file Word xuất ra.\n• Bộ chọn thời lượng trung bình mỗi buổi (1 giờ / 2 giờ / 3 giờ ở đơn giá 120k/giờ) cùng 6 thanh trượt mô phỏng tức thì: Quy mô Gia đình trả phí (30–150 GĐ), Hộ dùng App miễn phí (100–1.500 hộ), Hoa hồng bình quân 5 hạng CTV (dải 20%–60% kèm 5 nút chạm nhanh từng hạng Đồng 60% → Kim Cương 30%), Doanh thu quảng cáo/hộ Free, Tỷ lệ chọn Combo 12, và Định phí OPEX cố định hàng tháng.\n• Quản trị Vốn khởi nghiệp (CAPEX): cho phép bật/tắt từng hạng mục đầu tư ban đầu để tính tổng vốn khuyến nghị (CAPEX + Lỗ lũy kế ban đầu + Quỹ dự phòng 1,5 tháng).\n• Báo cáo Thu – Chi chi tiết: phân tách Doanh thu Phí Bạn đồng hành (Combo 8 vs Combo 12), 3 kênh Quảng cáo App miễn phí, Quỹ Bảo hiểm mini thu hộ, Khoản tài trợ BH mini cho suất 2h miễn phí/tuần, Biến phí, Định phí và Lợi nhuận EBITDA.\n• Biểu đồ tương tác SVG: Đường điểm hòa vốn theo quy mô (30–150 GĐ) và Biểu đồ dòng tiền lũy kế 12 tháng xác định tháng hòa vốn vận hành & tháng hoàn vốn đầu tư.',
        ],
        [
          'Tab 2: Đối soát QR & Duyệt chi CTV',
          '• Thẻ tổng quan dòng tiền: Tổng thu VietQR đã đối soát, Hoa hồng 5 hạng, Quỹ BH mini, Số dư ví CTV và số lượng giao dịch chờ duyệt.\n• Hàng đợi Đối soát VietQR từ Gia đình: lọc Tất cả / Chờ đối soát; hiển thị rõ tỷ lệ % thực tế theo hạng CTV của từng giao dịch (Nền tảng 30%–60% / CTV 40%–70%, BH mini) và giao dịch Ưu đãi 2h miễn phí (0đ · BH tài trợ 2.000đ). Bấm "Xác nhận đã nhận tiền VietQR" sẽ lập tức cập nhật dấu đã đối soát trên biên lai bên màn hình Gia đình.\n• Hàng đợi Duyệt chi yêu cầu rút tiền CTV: hiển thị ngân hàng, STK, chủ TK, số tiền rút (48k–84k/h theo 5 hạng). Hỗ trợ 2 thao tác: "Duyệt & Chi trả" hoặc "Từ chối & Hoàn ví" kèm lý do cụ thể.',
        ],
        [
          'Tab 3: Vận hành, An toàn Cộng đồng, Trọng tài CTV & SOS',
          '• Trung tâm Cảnh báo SOS hai chiều: hiển thị trạng thái An toàn hoặc Báo động đỏ kèm nguồn tín hiệu (Nút SOS Người cao tuổi hay Báo động ẩn im lặng của CTV), thời gian, địa chỉ và nút "Xác nhận tổng đài đã xử lý & Đóng cảnh báo SOS".\n• Kiểm duyệt An toàn Bạn bè cùng tuổi (AdminPeerSafetySection): quản lý danh sách báo cáo nghi ngờ từ Người cao tuổi & Gia đình; xem chi tiết khu vực/lý do và quyết định "Khóa tài khoản vi phạm" (blocked) hoặc "Bác bỏ báo cáo" (dismissed) kèm ghi chú quản trị.\n• Trọng tài Khiếu nại Đánh giá CTV (AdminRatingDisputesSection): xem bằng chứng GPS/hoạt động, gửi yêu cầu xác minh 2 chiều tới Gia đình & CTV, theo dõi phản hồi hai phía và ban hành phán quyết Phục hồi / Điều chỉnh / Giữ nguyên sao (đồng bộ trực tiếp sang ngưỡng sao xét hạng CTV).\n• Sổ Bảo hiểm chuyến & Tuân thủ pháp lý: kê khai từng ca theo gia đình trả, huy hiệu hạng CTV, tỷ lệ % thực tế nền tảng/CTV (hoặc tài trợ BH -2k / +h CTXH 0đ), và tình trạng ký xác nhận quy định pháp lý của cả hai bên.\n• Tích hợp nút đổi Mã PIN Admin và thẻ xuất nhanh Hồ sơ Tài liệu Word (.docx).',
        ],
      ],
      { colWidthsPct: [24, 76] }
    ),
    spacer(120),
    h2('5.2. Ma trận Bảo mật Truy cập & Kiểm duyệt Trọng tài của Quản trị viên'),
    styledTable(
      ['Lớp quản trị', 'Cơ chế kiểm soát', 'Tác động đồng bộ toàn nền tảng'],
      [
        [
          'Khóa Mã PIN Admin (AdminPinModal)',
          'Thiết lập lần đầu và lưu bản băm kèm muối (admin_pin_hash / admin_pin_salt) gắn email quản trị trên máy chủ; hỗ trợ xác thực và đổi PIN.',
          'Ngăn người cao tuổi hoặc người không có thẩm quyền truy cập nhầm vào số liệu tài chính, duyệt chi ví và bảng kiểm duyệt.',
        ],
        [
          'Kiểm duyệt An toàn Cộng đồng',
          'Tiếp nhận phiếu safety_reports từ cả Người cao tuổi và Gia đình; chuyển trạng thái open → blocked hoặc dismissed.',
          'Khóa tức thì đối tượng khả nghi khỏi danh sách bạn bè của Người cao tuổi, bảo vệ người cao tuổi khỏi lừa đảo.',
        ],
        [
          'Trọng tài Fair-Rating Shield',
          'Tiếp nhận phiếu rating_disputes kèm bằng chứng GPS; kích hoạt xác minh 2 chiều và chốt điểm final_rating.',
          'Cập nhật tức thì điểm đánh giá và huy hiệu bảo vệ trên Hồ sơ CTV và Lịch sử báo cáo của Gia đình.',
        ],
      ],
      { colWidthsPct: [25, 37, 38] }
    ),
  ];
}

function buildPricingAndIncentivesChapter(pageBreakBefore: boolean): Array<Paragraph | Table> {
  const baseBlendedTakeRate =
    CTV_FLEET_MIX_BY_SCENARIO.base.blendedPlatformTakeRatePct / 100;
  const baseBlendedCtvSharePct =
    100 - CTV_FLEET_MIX_BY_SCENARIO.base.blendedPlatformTakeRatePct;
  const p1h = calculateSessionPricing(1, 1, false, baseBlendedTakeRate);
  const p2h = calculateSessionPricing(2, 1, false, baseBlendedTakeRate);
  const p3h = calculateSessionPricing(3, 1, false, baseBlendedTakeRate);
  const pkgs1h = buildMonthlyPackages(1);
  const pkgs2h = buildMonthlyPackages(2);
  const pkgs3h = buildMonthlyPackages(3);

  const tierMatrixRows = CTV_TIERS.map((tier) => [
    tier.name,
    tier.minHours === 0
      ? '0 – 19 giờ\n(Mới xác minh)'
      : `${tier.maxHours !== null ? `${tier.minHours} – ${tier.maxHours}` : `≥ ${tier.minHours}`} giờ\n& ≥ ${tier.minRating.toFixed(2).replace(/0$/, '')}★`,
    `${tier.platformCommissionPct}%\n(${formatVndFull(tier.platformHourlyCommission)}/h)`,
    `${tier.ctvSharePct}%\n(${formatVndFull(tier.ctvHourlyRate)}/h)`,
    `1h: ${formatVndFull(tier.ctvHourlyRate)}\n2h: ${formatVndFull(tier.ctvHourlyRate * 2)}\n3h: ${formatVndFull(tier.ctvHourlyRate * 3)}`,
    tier.marketBenchmarkNote,
  ]);

  const pkgRows = [
    ...pkgs1h.map((pkg) => [
      `${pkg.name} (1h/buổi)`,
      `${pkg.sessions} buổi (${pkg.sessions * 1} giờ)`,
      formatVndFull(pkg.price),
      formatVndFull(pkg.insuranceTotal),
      formatVndFull(pkg.totalWithInsurance),
      formatVndFull(Math.round(pkg.price * baseBlendedTakeRate)),
      formatVndFull(Math.round(pkg.price * (1 - baseBlendedTakeRate))),
    ]),
    ...pkgs2h.map((pkg) => [
      `${pkg.name} (2h · mặc định)`,
      `${pkg.sessions} buổi (${pkg.sessions * 2} giờ)`,
      formatVndFull(pkg.price),
      formatVndFull(pkg.insuranceTotal),
      formatVndFull(pkg.totalWithInsurance),
      formatVndFull(Math.round(pkg.price * baseBlendedTakeRate)),
      formatVndFull(Math.round(pkg.price * (1 - baseBlendedTakeRate))),
    ]),
    ...pkgs3h.map((pkg) => [
      `${pkg.name} (3h/buổi)`,
      `${pkg.sessions} buổi (${pkg.sessions * 3} giờ)`,
      formatVndFull(pkg.price),
      formatVndFull(pkg.insuranceTotal),
      formatVndFull(pkg.totalWithInsurance),
      formatVndFull(Math.round(pkg.price * baseBlendedTakeRate)),
      formatVndFull(Math.round(pkg.price * (1 - baseBlendedTakeRate))),
    ]),
  ];

  return [
    h1(
      'CHƯƠNG 6: BIỂU PHÍ 120.000đ/GIỜ, HỆ THỐNG 5 HẠNG CTV (60%→30%) & ƯU ĐÃI HAI CHIỀU',
      pageBreakBefore
    ),
    h2('6.1. Hệ thống 5 Hạng mức CTV từ Đồng đến Kim Cương (Phù hợp thị trường Việt Nam)'),
    para(
      'An Niên giữ nguyên đơn giá minh bạch 120.000đ/giờ đồng giá cho Gia đình dù đặt CTV ở bất kỳ bậc hạng nào, đồng thời áp dụng cơ chế chia sẻ lũy tiến 5 hạng từ Đồng đến Kim Cương dựa trên hai tiêu chí: Tổng giờ đồng hành tích lũy và Điểm đánh giá sao được bảo vệ (Fair-Rating Shield). Càng gắn bó lâu dài và giữ chất lượng chăm sóc cao, phí hoa hồng nền tảng càng giảm từ 60% xuống còn 30% và thu nhập thực nhận của sinh viên tăng từ 48.000đ/giờ lên 84.000đ/giờ — vượt trội mặt bằng việc làm thêm phổ thông tại Việt Nam (25.000đ–35.000đ/giờ) và cạnh tranh trực tiếp với gia sư chất lượng cao (70.000đ–90.000đ/giờ).'
    ),
    styledTable(
      [
        'Hạng CTV',
        'Điều kiện xét hạng (Giờ + Sao)',
        'Nền tảng thu',
        'CTV thực nhận',
        'Thu nhập CTV (1h / 2h / 3h)',
        'Định vị thị trường việc làm Việt Nam',
      ],
      tierMatrixRows,
      { colWidthsPct: [14, 16, 14, 14, 18, 24], rightAlignCols: [2, 3] }
    ),
    spacer(140),
    h2('6.2. Ma trận đơn giá 120.000đ/giờ theo thời lượng linh hoạt 1h / 2h / 3h'),
    para(
      `Gia đình chọn linh hoạt 1 giờ, 2 giờ (mặc định) hoặc 3 giờ trên mỗi buổi với đơn giá không đổi 120.000đ/giờ + 2.000đ/buổi bảo hiểm mini. Bảng dưới đây minh họa mức phân bổ ở tỷ lệ bình quân đội ngũ kịch bản Mục tiêu (${CTV_FLEET_MIX_BY_SCENARIO.base.blendedPlatformTakeRatePct}% nền tảng / ${baseBlendedCtvSharePct}% CTV) và biên độ thực tế từ Hạng Đồng đến Hạng Kim Cương:`
    ),
    styledTable(
      ['Khoản mục chi phí / Doanh thu', 'Buổi 1 giờ', 'Buổi 2 giờ (Mặc định)', 'Buổi 3 giờ', 'Biên độ 5 hạng (Đồng → Kim Cương)'],
      [
        [
          'Phí dịch vụ cơ bản (120.000đ/giờ)',
          formatVndFull(p1h.serviceAmountPerSession),
          formatVndFull(p2h.serviceAmountPerSession),
          formatVndFull(p3h.serviceAmountPerSession),
          'Đồng giá mọi hạng CTV cho Gia đình',
        ],
        [
          `Hoa hồng nền tảng (Bình quân ${CTV_FLEET_MIX_BY_SCENARIO.base.blendedPlatformTakeRatePct}%)`,
          formatVndFull(p1h.platformCommissionPerSession),
          formatVndFull(p2h.platformCommissionPerSession),
          formatVndFull(p3h.platformCommissionPerSession),
          'Đồng 60% (72k/h) → Kim Cương 30% (36k/h)',
        ],
        [
          `Thù lao thực nhận CTV (Bình quân ${baseBlendedCtvSharePct}%)`,
          formatVndFull(p1h.companionPayoutPerSession),
          formatVndFull(p2h.companionPayoutPerSession),
          formatVndFull(p3h.companionPayoutPerSession),
          'Đồng 40% (48k/h) → Kim Cương 70% (84k/h)',
        ],
        [
          'Phí Bảo hiểm mini an toàn chuyến đi',
          `+${formatVndFull(p1h.insuranceFeePerSession)}`,
          `+${formatVndFull(p2h.insuranceFeePerSession)}`,
          `+${formatVndFull(p3h.insuranceFeePerSession)}`,
          'Cố định 2.000đ/buổi tách riêng doanh thu',
        ],
        [
          'Tổng thanh toán của Gia đình',
          formatVndFull(p1h.familyTotalPerSession),
          formatVndFull(p2h.familyTotalPerSession),
          formatVndFull(p3h.familyTotalPerSession),
          'Chuyển khoản VietQR · Không tiền mặt',
        ],
      ],
      { colWidthsPct: [28, 14, 17, 14, 27], rightAlignCols: [1, 2, 3] }
    ),
    spacer(140),
    h2('6.3. Bảng giá buổi lẻ (1h / 2h / 3h), suất miễn phí tuần và gói Combo hàng tháng'),
    styledTable(
      [
        'Gói dịch vụ',
        'Thời lượng',
        'Tiền dịch vụ',
        'BH mini',
        'Tổng trả',
        `Nền tảng (${CTV_FLEET_MIX_BY_SCENARIO.base.blendedPlatformTakeRatePct}% BQ)`,
        `Trả CTV (${baseBlendedCtvSharePct}% BQ)`,
      ],
      [
        [
          'Suất Ưu đãi miễn phí/tuần',
          '1h hoặc 2h / tuần',
          '0đ',
          '0đ (Tài trợ 2k)',
          '0đ',
          '-2.000đ (BH)',
          '0đ (+CTXH)',
        ],
        [
          'Buổi lẻ 1 giờ',
          '1 buổi (1 giờ)',
          formatVndFull(p1h.serviceAmountPerSession),
          formatVndFull(p1h.insuranceFeePerSession),
          formatVndFull(p1h.familyTotalPerSession),
          formatVndFull(p1h.platformCommissionPerSession),
          formatVndFull(p1h.companionPayoutPerSession),
        ],
        [
          'Buổi lẻ 2 giờ (Mặc định)',
          '1 buổi (2 giờ)',
          formatVndFull(p2h.serviceAmountPerSession),
          formatVndFull(p2h.insuranceFeePerSession),
          formatVndFull(p2h.familyTotalPerSession),
          formatVndFull(p2h.platformCommissionPerSession),
          formatVndFull(p2h.companionPayoutPerSession),
        ],
        [
          'Buổi lẻ 3 giờ',
          '1 buổi (3 giờ)',
          formatVndFull(p3h.serviceAmountPerSession),
          formatVndFull(p3h.insuranceFeePerSession),
          formatVndFull(p3h.familyTotalPerSession),
          formatVndFull(p3h.platformCommissionPerSession),
          formatVndFull(p3h.companionPayoutPerSession),
        ],
        ...pkgRows,
      ],
      { colWidthsPct: [21, 13, 13, 11, 14, 14, 14], rightAlignCols: [2, 3, 4, 5, 6] }
    ),
    spacer(140),
    h2('6.4. Cơ chế Kinh tế của Chính sách Ưu đãi Hai chiều (2h miễn phí ↔ 3h công ích)'),
    styledTable(
      ['Chiều ưu đãi / Ràng buộc', 'Quy định áp dụng', 'Động lực hành vi & Hiệu quả kinh tế'],
      [
        [
          'Chiều cầu: Người cao tuổi & Gia đình',
          `Mỗi người cao tuổi được tặng ${PRICING_CONFIG.weeklyFreeSeniorHours} giờ đồng hành miễn phí mỗi tuần (100% 0đ). An Niên tài trợ trọn gói phí bảo hiểm mini 2.000đ/buổi.`,
          'Phá bỏ hoàn toàn rào cản chi phí ban đầu và tâm lý ngại làm phiền con cháu của người lớn tuổi; tạo thói quen gặp bạn đồng hành hàng tuần rồi nâng cấp tự nhiên lên Combo 8 / 12 buổi.',
        ],
        [
          'Chiều cung: Cộng tác viên Sinh viên',
          `Mỗi CTV nhận mọi ca đồng hành bình đẳng (ẩn nhãn công ích & tiền trên thẻ ca); ${PRICING_CONFIG.weeklyCommunityCtvHours} giờ đầu tiên mỗi tuần tự động tính công ích miễn phí (tích điểm CTXH và cấp Giấy chứng nhận điểm rèn luyện), từ giờ thứ 4 trở đi tự động tổng kết thù lao theo 5 hạng CTV (Đồng 48k/h → Kim Cương 84k/h) trong Ví Thu Nhập.`,
          'Cung cấp nguồn nhân sự 0đ lương dồi dào (3h/CTV/tuần > 2h/cụ/tuần) để phục vụ các suất miễn phí, đồng thời tạo động lực gắn bó lâu dài (vừa tăng tổng giờ thăng hạng lên Kim Cương 70%, vừa chống bỏ ngang sau vài ca).',
        ],
        [
          'Điểm cân bằng tài chính của An Niên',
          `Chi phí tài trợ thực tế của nền tảng chỉ còn phí bảo hiểm mini: 2.000đ × 4 tuần = ${formatVndFull(FREE_WEEKLY_INSURANCE_SPONSOR_PER_FAMILY_MONTH)}/gia đình/tháng, được bù đắp vững chắc bởi biên hoa hồng lũy tiến 60%→30% (bình quân 43%–54%).`,
          'Tỷ suất chi phí thu hút và giữ chân khách hàng (CAC/Retention) cực thấp; CTV mới (Đồng 60%) bù đắp chi phí đào tạo/kiểm duyệt ban đầu, còn CTV kỳ cựu (Kim Cương 30%) tối ưu chất lượng giữ chân gia đình.',
        ],
      ],
      { colWidthsPct: [22, 36, 42] }
    ),
  ];
}

function buildCashflowAndFinanceChapter(pageBreakBefore: boolean): Array<Paragraph | Table> {
  const projConservative = calculateFinancialProjection(
    createDefaultAssumptions('conservative')
  );
  const projBase = calculateFinancialProjection(createDefaultAssumptions('base'));
  const projGrowth = calculateFinancialProjection(createDefaultAssumptions('growth'));
  const adminSnap = loadAdminFinanceSnapshot();
  const projAdmin = calculateFinancialProjection(adminSnap.assumptions);
  const baseRevDetails = calculateRevenueDetails(createDefaultAssumptions('base'));
  const adminRevDetails = calculateRevenueDetails(adminSnap.assumptions);

  const totalDefaultCapex = DEFAULT_CAPEX_ITEMS.reduce(
    (sum, item) => sum + item.amount,
    0
  );
  const enabledAdminCapexCount = adminSnap.assumptions.capexItems.filter(
    (c) => c.enabled
  ).length;
  const adminColLabel = adminSnap.isCustomized
    ? `Admin hiện tại (${adminSnap.assumptions.paidFamilies} GĐ · ${adminSnap.assumptions.sessionDurationHours}h)`
    : 'Admin (Mặc định 80 GĐ · 2h)';

  return [
    h1('CHƯƠNG 7: DÒNG TIỀN VIETQR, VÍ CTV & MÔ HÌNH TÀI CHÍNH HÒA VỐN', pageBreakBefore),
    h2('7.1. Chu trình dòng tiền khép kín 6 bước'),
    bullet('Bước 1 — Gia đình đặt lịch & thanh toán', `Chuyển khoản VietQR vào tài khoản công ty (${BANK_RECEIVING_ACCOUNT.bankName} · STK ${BANK_RECEIVING_ACCOUNT.accountNumber} · ${BANK_RECEIVING_ACCOUNT.accountHolder}) kèm mã nội dung tự động AN26-XXXX, hoặc kích hoạt suất ưu đãi 2h miễn phí (0đ).`),
    bullet('Bước 2 — Cấp biên lai điện tử & mã bảo hiểm', 'Hệ thống sinh tức thì biên lai điện tử kèm mã bảo hiểm chuyến BH-AN26-XXXX (hoặc BH-FREE-XXXX) và đồng bộ sang Người cao tuổi để xác nhận không dùng tiền mặt.'),
    bullet('Bước 3 — Admin đối soát tiền vào', 'Kế toán kiểm tra sao kê và bấm xác nhận trong Tab Đối soát; dấu "Admin đã đối soát" cập nhật ngay sang biên lai của Gia đình.'),
    bullet('Bước 4 — CTV thực hiện ca & nộp báo cáo cuối buổi', 'CTV nhận và thực hiện mọi ca bình đẳng (ẩn tiền/nhãn công ích). Ngay khi CTV hoàn thành Check-in/Check-out GPS và gửi Báo cáo tinh thần, máy chủ tự động tính 3 giờ đầu tuần vào công ích (CTXH) và cộng thù lao theo đúng hạng CTV hiện tại (Đồng 40% · 48k/h → Kim Cương 70% · 84k/h) cho các giờ từ giờ thứ 4 trở đi vào Số dư khả dụng của Ví Thu Nhập.'),
    bullet('Bước 5 — CTV gửi lệnh rút tiền qua API thanh toán', 'CTV nhập tài khoản ngân hàng hoặc Ví MoMo (tối thiểu 50.000đ). Hệ thống trừ trước số dư khả dụng và tạo lệnh Chờ duyệt chi.'),
    bullet('Bước 6 — Admin duyệt chi hoặc từ chối hoàn ví', 'Admin xác nhận giải ngân (cấp mã lệnh chi) hoặc từ chối kèm lý do để hoàn nguyên 100% số tiền về lại Ví Thu Nhập của CTV.'),

    h2('7.2. Cơ cấu vốn đầu tư ban đầu (CAPEX) mặc định'),
    styledTable(
      ['Hạng mục CAPEX', 'Nội dung chi tiết', 'Ngân sách dự kiến'],
      [
        ...DEFAULT_CAPEX_ITEMS.map((item) => [
          item.label,
          item.detail,
          formatVndFull(item.amount),
        ]),
        [
          'TỔNG VỐN ĐẦU TƯ BAN ĐẦU (CAPEX)',
          'Chưa bao gồm quỹ dự phòng vận hành 1,5 tháng & lỗ lũy kế giai đoạn tăng trưởng đầu',
          formatVndFull(totalDefaultCapex),
        ],
      ],
      { colWidthsPct: [28, 52, 20], rightAlignCols: [2] }
    ),
    spacer(140),
    h2('7.3. Đối chiếu 3 Kịch bản chuẩn (30 / 80 / 150 GĐ) & Cấu hình Admin hiện tại'),
    para(
      `Các chỉ số của 3 kịch bản chuẩn được tính trực tiếp ở thời lượng 2 giờ/buổi, đơn giá ${formatVndFull(HOURLY_SERVICE_RATE)}/giờ (Combo 8: ${formatVndCompact(COMBO_8_PRICE)}, Combo 12: ${formatVndCompact(COMBO_12_PRICE)}) với tỷ lệ hoa hồng bình quân theo cơ cấu đội ngũ 5 hạng CTV (Thận trọng: ${SCENARIO_PRESETS.conservative.assumptions.platformTakeRatePct}% khi phần lớn CTV ở Đồng/Bạc; Cơ sở: ${SCENARIO_PRESETS.base.assumptions.platformTakeRatePct}% khi đội ngũ cân bằng Bạc/Vàng; Tăng trưởng: ${SCENARIO_PRESETS.growth.assumptions.platformTakeRatePct}% khi nhiều CTV lên Vàng/Bạch Kim/Kim Cương), biến phí trả phí ${formatVndFull(projBase.variableCostPerPaidFamily)}/GĐ/tháng cùng biến phí hộ Free ${formatVndFull(VARIABLE_COST_FREE_PER_FAMILY)}/tháng. Cột ngoài cùng đồng bộ trực tiếp từ cấu hình Admin đang lưu trong ứng dụng.`
    ),
    styledTable(
      [
        'Chỉ tiêu tài chính hàng tháng',
        SCENARIO_PRESETS.conservative.label,
        SCENARIO_PRESETS.base.label,
        SCENARIO_PRESETS.growth.label,
        adminColLabel,
      ],
      [
        [
          'Thời lượng buổi & Hoa hồng BQ',
          `2h/buổi · ${SCENARIO_PRESETS.conservative.assumptions.platformTakeRatePct}%`,
          `2h/buổi · ${SCENARIO_PRESETS.base.assumptions.platformTakeRatePct}%`,
          `2h/buổi · ${SCENARIO_PRESETS.growth.assumptions.platformTakeRatePct}%`,
          `${adminSnap.assumptions.sessionDurationHours}h/buổi · ${adminSnap.assumptions.platformTakeRatePct}%`,
        ],
        [
          'Gia đình trả phí / Hộ App Free',
          `${SCENARIO_PRESETS.conservative.assumptions.paidFamilies} GĐ / ${SCENARIO_PRESETS.conservative.assumptions.freeAppFamilies} hộ`,
          `${SCENARIO_PRESETS.base.assumptions.paidFamilies} GĐ / ${SCENARIO_PRESETS.base.assumptions.freeAppFamilies} hộ`,
          `${SCENARIO_PRESETS.growth.assumptions.paidFamilies} GĐ / ${SCENARIO_PRESETS.growth.assumptions.freeAppFamilies} hộ`,
          `${adminSnap.assumptions.paidFamilies} GĐ / ${adminSnap.assumptions.freeAppFamilies} hộ`,
        ],
        [
          'Tổng giá trị giao dịch (GMV/tháng)',
          formatVndCompact(projConservative.gmvMonthly),
          formatVndCompact(projBase.gmvMonthly),
          formatVndCompact(projGrowth.gmvMonthly),
          formatVndCompact(projAdmin.gmvMonthly),
        ],
        [
          'Chi trả CTV / tháng',
          formatVndCompact(projConservative.companionPayoutMonthly),
          formatVndCompact(projBase.companionPayoutMonthly),
          formatVndCompact(projGrowth.companionPayoutMonthly),
          formatVndCompact(projAdmin.companionPayoutMonthly),
        ],
        [
          'Doanh thu ròng Phí dịch vụ',
          formatVndCompact(projConservative.companionNetRevenueMonthly),
          formatVndCompact(projBase.companionNetRevenueMonthly),
          formatVndCompact(projGrowth.companionNetRevenueMonthly),
          formatVndCompact(projAdmin.companionNetRevenueMonthly),
        ],
        [
          'Doanh thu Quảng cáo App miễn phí',
          formatVndCompact(projConservative.adRevenueMonthly),
          formatVndCompact(projBase.adRevenueMonthly),
          formatVndCompact(projGrowth.adRevenueMonthly),
          formatVndCompact(projAdmin.adRevenueMonthly),
        ],
        [
          'Tổng Doanh thu ròng (DV + QC)',
          formatVndCompact(projConservative.totalNetRevenueMonthly),
          formatVndCompact(projBase.totalNetRevenueMonthly),
          formatVndCompact(projGrowth.totalNetRevenueMonthly),
          formatVndCompact(projAdmin.totalNetRevenueMonthly),
        ],
        [
          'Quỹ Bảo hiểm mini thu hộ',
          formatVndCompact(projConservative.miniInsuranceMonthly),
          formatVndCompact(projBase.miniInsuranceMonthly),
          formatVndCompact(projGrowth.miniInsuranceMonthly),
          formatVndCompact(projAdmin.miniInsuranceMonthly),
        ],
        [
          'Tài trợ BH suất 2h miễn phí',
          formatVndCompact(projConservative.freeQuotaInsuranceSponsorMonthly),
          formatVndCompact(projBase.freeQuotaInsuranceSponsorMonthly),
          formatVndCompact(projGrowth.freeQuotaInsuranceSponsorMonthly),
          formatVndCompact(projAdmin.freeQuotaInsuranceSponsorMonthly),
        ],
        [
          'Tổng Biến phí + Định phí OPEX',
          formatVndCompact(projConservative.totalOperatingCostMonthly),
          formatVndCompact(projBase.totalOperatingCostMonthly),
          formatVndCompact(projGrowth.totalOperatingCostMonthly),
          formatVndCompact(projAdmin.totalOperatingCostMonthly),
        ],
        [
          'Lợi nhuận ròng trước thuế (EBITDA)',
          `${projConservative.monthlyNetProfit >= 0 ? '+' : ''}${formatVndCompact(projConservative.monthlyNetProfit)}`,
          `${projBase.monthlyNetProfit >= 0 ? '+' : ''}${formatVndCompact(projBase.monthlyNetProfit)}`,
          `${projGrowth.monthlyNetProfit >= 0 ? '+' : ''}${formatVndCompact(projGrowth.monthlyNetProfit)}`,
          `${projAdmin.monthlyNetProfit >= 0 ? '+' : ''}${formatVndCompact(projAdmin.monthlyNetProfit)}`,
        ],
        [
          'Điểm hòa vốn (Số GĐ tối thiểu)',
          projConservative.breakEvenPaidFamilies
            ? `${projConservative.breakEvenPaidFamilies} GĐ`
            : 'Chưa hòa vốn',
          projBase.breakEvenPaidFamilies
            ? `${projBase.breakEvenPaidFamilies} GĐ`
            : 'Chưa hòa vốn',
          projGrowth.breakEvenPaidFamilies
            ? `${projGrowth.breakEvenPaidFamilies} GĐ`
            : 'Chưa hòa vốn',
          projAdmin.breakEvenPaidFamilies
            ? `${projAdmin.breakEvenPaidFamilies} GĐ`
            : 'Chưa hòa vốn',
        ],
        [
          'Tổng vốn khuyến nghị chuẩn bị',
          formatVndCompact(projConservative.recommendedStartupCapital),
          formatVndCompact(projBase.recommendedStartupCapital),
          formatVndCompact(projGrowth.recommendedStartupCapital),
          formatVndCompact(projAdmin.recommendedStartupCapital),
        ],
      ],
      { colWidthsPct: [28, 17, 17, 17, 21], rightAlignCols: [1, 2, 3, 4] }
    ),
    spacer(140),
    h2('7.4. Chi tiết Cấu hình Tài chính Thực tế đang lưu ở Admin & Lộ trình 12 tháng'),
    calloutBox(
      adminSnap.isCustomized
        ? `ĐỒNG BỘ TRỰC TIẾP CẤU HÌNH ADMIN: ${adminSnap.scenarioLabel.toUpperCase()}`
        : `ĐANG SỬ DỤNG CẤU HÌNH MẶC ĐỊNH: KỊCH BẢN CƠ SỞ (80 GĐ · 2h/BUỔI · ${SCENARIO_PRESETS.base.assumptions.platformTakeRatePct}% BQ)`,
      [
        adminSnap.isCustomized
          ? 'Các con số trong bảng dưới đây được trích xuất tự động từ bộ tham số mà Quản trị viên vừa thiết lập tại Tab Tài chính & Kinh doanh của ứng dụng.'
          : 'Thiết bị hiện tại chưa có tùy chỉnh riêng trong Tab Tài chính Admin, do đó hệ thống tự động sử dụng kịch bản Cơ sở (80 GĐ · 2h/buổi) để đảm bảo tài liệu đầy đủ số liệu.',
        `Thông số đang áp dụng: ${adminSnap.assumptions.paidFamilies} GĐ trả phí · ${adminSnap.assumptions.freeAppFamilies} hộ Free · ${adminSnap.assumptions.sessionDurationHours} giờ/buổi (${formatVndFull(projAdmin.sessionServiceFee)}/buổi) · Hoa hồng ${adminSnap.assumptions.platformTakeRatePct}% · Tỷ lệ Combo 12: ${adminSnap.assumptions.combo12SharePct}% · Định phí OPEX: ${formatVndFull(adminSnap.assumptions.fixedMonthlyOpex)}/tháng.`,
      ],
      'green'
    ),
    spacer(100),
    styledTable(
      ['Hạng mục đánh giá theo cấu hình Admin', 'Giá trị thực tế', 'Diễn giải vận hành & Dòng tiền'],
      [
        [
          'Giá gói Combo 8 / Combo 12 (theo thời lượng chọn)',
          `${formatVndFull(projAdmin.combo8Price)} / ${formatVndFull(projAdmin.combo12Price)}`,
          `Đơn giá ${formatVndFull(HOURLY_SERVICE_RATE)}/giờ × ${projAdmin.sessionDurationHours}h/buổi · Thù lao CTV ${formatVndFull(projAdmin.avgCompanionHourlyRate)}/giờ.`,
        ],
        [
          'CAPEX đang bật / Quỹ dự phòng / Tổng vốn khuyến nghị',
          `${formatVndCompact(projAdmin.totalCapex)} / ${formatVndCompact(projAdmin.safetyBuffer)} / ${formatVndCompact(projAdmin.recommendedStartupCapital)}`,
          `Đang bật ${enabledAdminCapexCount}/${adminSnap.assumptions.capexItems.length} hạng mục CAPEX; lỗ vận hành lũy kế đỉnh ${formatVndCompact(projAdmin.peakOperatingBurn)}.`,
        ],
        [
          'Tổng GMV & Doanh thu ròng Năm 1 (12 tháng)',
          `${formatVndCompact(projAdmin.year1TotalGmv)} / ${formatVndCompact(projAdmin.year1TotalNetRevenue)}`,
          `Quỹ Bảo hiểm mini thu hộ cả năm: ${formatVndCompact(projAdmin.year1TotalMiniInsurance)} (tách biệt hoàn toàn khỏi doanh thu).`,
        ],
        [
          'Lợi nhuận vận hành lũy kế Năm 1',
          `${projAdmin.year1TotalOperatingProfit >= 0 ? '+' : ''}${formatVndCompact(projAdmin.year1TotalOperatingProfit)}`,
          `Biên lợi nhuận ròng tháng ổn định: ${projAdmin.profitMarginOnNetRevPct.toFixed(1)}% trên Doanh thu ròng.`,
        ],
        [
          'Mốc hòa vốn vận hành & Hoàn vốn đầu tư',
          `${projAdmin.operationalBreakEvenMonth ? `Tháng ${projAdmin.operationalBreakEvenMonth}` : 'Chưa đạt trong 12T'} / ${projAdmin.paybackMonth ? `Tháng ${projAdmin.paybackMonth}` : projAdmin.estimatedPaybackMonthsTotal ? `~Tháng ${projAdmin.estimatedPaybackMonthsTotal}` : 'Cần tối ưu thêm'}`,
          'Mô phỏng đường cong tăng trưởng S-curve từ Tháng 1 (24% quy mô) đến Tháng 12 (115% quy mô mục tiêu).',
        ],
      ],
      { colWidthsPct: [32, 26, 42] }
    ),
    spacer(140),
    h2('7.5. Cơ cấu 3 kênh Quảng cáo tự nhiên trên App miễn phí'),
    para(
      'Quảng cáo chỉ hiển thị chọn lọc, lịch sự trên màn hình Con cháu của các hộ dùng App miễn phí (Locket & nhắc thuốc), tuyệt đối không làm phiền hay gây bấm nhầm trên màn hình Người cao tuổi.'
    ),
    styledTable(
      ['Kênh quảng cáo tự nhiên', 'Tỷ trọng', 'Vị trí hiển thị', 'Cơ sở (450 hộ)', `Admin (${adminSnap.assumptions.freeAppFamilies} hộ)`],
      baseRevDetails.adChannels.map((ch, idx) => [
        ch.label,
        `${ch.sharePct}%`,
        ch.placement,
        formatVndFull(ch.monthlyRevenue),
        formatVndFull(adminRevDetails.adChannels[idx]?.monthlyRevenue ?? ch.monthlyRevenue),
      ]),
      { colWidthsPct: [24, 10, 32, 17, 17], rightAlignCols: [1, 3, 4] }
    ),
  ];
}

function buildSafetyAndLegalChapter(pageBreakBefore: boolean): Array<Paragraph | Table> {
  return [
    h1('CHƯƠNG 8: AN TOÀN SOS HAI CHIỀU, CHỐNG LỪA ĐẢO CỘNG ĐỒNG, BH MINI & PHÁP LÝ', pageBreakBefore),
    h2('8.1. Quy trình xử lý Cảnh báo Khẩn cấp SOS Hai chiều'),
    styledTable(
      ['Kênh cảnh báo', 'Cách kích hoạt & Thiết kế bảo vệ', 'Phản ứng tức thời toàn hệ thống'],
      [
        [
          'SOS Công khai (Từ Người cao tuổi)',
          'Nút đỏ lớn cố định dưới đáy màn hình Người cao tuổi. Bắt buộc nhấn giữ đủ 3 giây (có thanh tiến độ đếm ngược) để tránh chạm nhầm.',
          '1. Mở ngay Thẻ ID Y tế toàn màn hình (Nhóm máu, bệnh nền, dị ứng, SĐT Anh Bửu).\n2. Đẩy biểu ngữ đỏ khẩn cấp lên màn hình Con cháu và Trung tâm SOS của Admin kèm địa chỉ nhà.\n3. Cho phép Con cháu xác nhận "Đã liên hệ" hoặc Admin bấm "Đã điều phối".',
        ],
        [
          'Báo động ẩn im lặng (Từ Cộng tác viên)',
          'Biểu tượng chiếc khiên kín đáo ở thanh tiêu đề và liên kết cuối trang thực hiện ca. Bảng hỗ trợ kích hoạt hoàn toàn IM LẶNG (không phát âm thanh báo động trên điện thoại) để đảm bảo an toàn thân thể cho sinh viên trong tình huống nhạy cảm.',
          '1. Gửi cảnh báo ẩn tức thì về Trung tâm SOS của Admin và màn hình giám sát kèm tọa độ GPS & thời điểm kích hoạt.\n2. Admin lập tức gọi điện kiểm tra hoặc điều phối hỗ trợ đến địa chỉ ca.',
        ],
      ],
      { colWidthsPct: [22, 38, 40] }
    ),
    spacer(140),
    h2('8.2. Chính sách Bảo hiểm Mini 2.000đ/buổi & Ranh giới Công việc'),
    styledTable(
      ['Hạng mục bảo vệ', 'Quy định chi tiết'],
      [
        [
          'Quỹ Bảo hiểm mini chuyến đi',
          `Mức phí ${formatVndFull(MINI_INSURANCE_PER_SESSION)}/buổi tự động kích hoạt mã bảo hiểm tai nạn & trách nhiệm dân sự hai chiều. Với ca trả phí, gia đình thanh toán tách biệt ngoài phí dịch vụ; với suất ưu đãi 2h miễn phí/tuần và ca công ích CTV, An Niên tài trợ 100% khoản 2.000đ này.`,
        ],
        [
          'Việc CTV ĐƯỢC LÀM',
          'Trò chuyện, lắng nghe, đọc báo, chơi cờ; đi dạo công viên nhẹ nhàng hoặc đi siêu thị cùng cụ (xuất hóa đơn rõ ràng); nhắc uống nước ấm, hướng dẫn dùng điện thoại/Zalo; ghi nhận tâm trạng và gửi báo cáo cho gia đình.',
        ],
        [
          'Việc CTV KHÔNG LÀM',
          'Không dọn dẹp nhà cửa nặng, giặt giũ hoặc nấu ăn quy mô lớn; không tiêm thuốc, thay băng hay can thiệp y tế chuyên môn; không tự ý cấp thuốc ngoài hướng dẫn; không cầm giữ tiền mặt lớn, thẻ ngân hàng hay giấy tờ tài sản.',
        ],
        [
          'Cam kết Pháp lý bắt buộc trước hành động',
          'Hệ thống chặn thao tác đặt lịch của Gia đình và chặn nhận ca / Check-in GPS của CTV nếu chưa đọc và tích đồng ý 4 điều khoản An toàn, Bảo mật, Tài sản và Tuân thủ Bộ luật Dân sự & Hình sự Việt Nam. Toàn bộ nhật ký GPS, thời gian và giao dịch đều được lưu làm bằng chứng đối chiếu.',
        ],
      ],
      { colWidthsPct: [28, 72] }
    ),
    spacer(140),
    h2('8.3. Phòng chống Lừa đảo Cộng đồng Người cao tuổi (3 tầng) & Bảo vệ Quyền lợi CTV'),
    styledTable(
      ['Cơ chế bảo vệ cộng đồng', 'Biện pháp kỹ thuật & Quy trình thực thi', 'Rủi ro được triệt tiêu'],
      [
        [
          'Tầng 1: Ẩn tìm kiếm lạ & 3 chế độ riêng tư',
          'Mặc định tắt tìm kiếm công khai (hide_from_stranger_search = true). Chỉ cho phép kết bạn cùng tuổi bằng quét QR gặp mặt trực tiếp hoặc qua gợi ý của Con cháu; áp dụng 3 mức riêng tư (balanced_greeting, invite_qr_only, family_verified_only).',
          'Chặn kẻ xấu quét danh sách người cao tuổi để kết bạn, mời chào thực phẩm chức năng giả hoặc lừa chuyển tiền.',
        ],
        [
          'Tầng 2: Gia đình giám sát & xác nhận bạn mới',
          'Mọi bạn cùng tuổi mới kết nối của cha mẹ đều hiện trên màn hình Con cháu với trạng thái Chưa xác nhận / Đã xác nhận / Đã chặn kèm quyền báo cáo ngay.',
          'Con cháu kịp thời nhận biết và ngăn chặn ngay khi xuất hiện tài khoản lạ bất thường.',
        ],
        [
          'Tầng 3: Kiểm duyệt báo cáo tại Admin',
          'Phiếu safety_reports từ Người cao tuổi hoặc Gia đình gửi thẳng về Trung tâm Kiểm duyệt Admin để khóa vĩnh viễn tài khoản vi phạm.',
          'Loại bỏ triệt để tài khoản xấu ra khỏi toàn bộ cộng đồng An Niên.',
        ],
        [
          'Lá chắn Đánh giá Công bằng CTV',
          'Đánh giá ≤ 3 sao bắt buộc nêu lý do; CTV được gửi khiếu nại kèm bằng chứng GPS/hoạt động để Admin kích hoạt đối chiếu 2 chiều và phục hồi điểm đánh giá nếu thiếu khách quan.',
          'Bảo vệ sinh viên trước áp lực sai ranh giới công việc hoặc đánh giá bấm nhầm, giữ tỷ lệ gắn bó CTV cao.',
        ],
      ],
      { colWidthsPct: [24, 42, 34] }
    ),
  ];
}

function buildTechAiDbChapter(pageBreakBefore: boolean): Array<Paragraph | Table> {
  return [
    h1('CHƯƠNG 9: KIẾN TRÚC KỸ THUẬT, AI GEMINI, PWA & 17 BẢNG CLOUD SQL', pageBreakBefore),
    h2('9.1. Tổng quan Kiến trúc Hệ thống Full-Stack & Trải nghiệm PWA'),
    para(
      'An Niên vận hành theo kiến trúc Full-Stack thống nhất: giao diện React 19 + TypeScript + Tailwind CSS v4 + motion/react chạy mượt trên khung di động 402×812px và hỗ trợ cài đặt ứng dụng PWA ngoại tuyến, kết nối máy chủ Express TypeScript đảm nhiệm REST API, proxy Google Gemini AI (kèm Google Maps Grounding), xác thực Firebase Auth và đồng bộ dữ liệu bền vững lên 17 bảng Cloud SQL PostgreSQL qua Drizzle ORM.'
    ),
    styledTable(
      ['Tầng kiến trúc', 'Công nghệ sử dụng', 'Vai trò & Trách nhiệm chính'],
      [
        [
          'Giao diện & Chuyển cảnh (Frontend)',
          'React 19 · TypeScript · Tailwind CSS v4 · motion/react · Lucide Icons · docx',
          'Hiển thị 4 vai trò đồng bộ qua Context trung tâm; chuyển trang/tab mượt bằng motion/react; Skeleton Loader thống nhất có hiệu ứng shimmer ấm khi đồng bộ/làm mới; xuất tệp Word (.docx) chuẩn OpenXML và hỗ trợ Dùng thử cục bộ.',
        ],
        [
          'Ứng dụng Web Tiến bộ (PWA)',
          'Web App Manifest · Service Worker (sw.js) · PwaInstallBanner',
          'Cho phép cài đặt An Niên trực tiếp lên màn hình chính iOS/Android với biểu tượng riêng, tối ưu bộ nhớ đệm tài nguyên tĩnh và duy trì khả năng mở nhanh khi mạng yếu.',
        ],
        [
          'Máy chủ API (Backend)',
          'Node.js · Express · tsx · @google/genai',
          'Cung cấp REST API cho ca đồng hành, thanh toán VietQR, ví rút tiền, báo cáo, Locket, giấc ngủ, SOS, kết nối bạn bè cùng tuổi, khiếu nại đánh giá CTV, mã PIN Admin và 4 tuyến AI Gemini.',
        ],
        [
          'Xác thực & Bảo mật Admin',
          'Firebase Authentication (Google Sign-In) · Firebase Admin SDK · Admin PIN Hash',
          'Đăng nhập 1 chạm bằng Google, cấp JWT Bearer Token xác minh phía máy chủ, cô lập dữ liệu theo tài khoản và bổ sung lớp khóa Mã PIN băm an toàn cho khu vực Quản trị viên.',
        ],
        [
          'Cơ sở dữ liệu bền vững',
          'Google Cloud SQL (PostgreSQL) + Drizzle ORM',
          'Lưu trữ chuẩn hóa 17 bảng dữ liệu quan hệ, sử dụng truy vấn tham số hóa hoàn toàn và tự động khởi tạo dữ liệu mẫu đầy đủ cho tài khoản mới.',
        ],
      ],
      { colWidthsPct: [22, 32, 46] }
    ),
    spacer(140),
    h2('9.2. Đặc tả 4 Năng lực AI Gemini & Google Maps Grounding'),
    styledTable(
      ['Tính năng AI Gemini', 'Tuyến API máy chủ', 'Vai trò sử dụng & Giá trị mang lại'],
      [
        [
          '1. Trợ lý AI Đa vai trò + Google Maps Grounding',
          'POST /api/ai/chat',
          'Hỗ trợ trò chuyện đa lượt tùy biến giọng điệu theo đúng vai trò đang mở: ấm áp dễ hiểu cho Người cao tuổi, tư vấn dinh dưỡng/lịch sinh hoạt cho Con cháu, xử lý tình huống ranh giới cho CTV, và phân tích hòa vốn 120k/h · 5 hạng CTV (60%→30%) cho Admin. Tích hợp Google Maps Grounding (lưu tại grounding_links_json) để trả về địa điểm công viên, nhà thuốc, phòng khám kèm liên kết bản đồ xác thực.',
        ],
        [
          '2. Đọc giọng nói truyền cảm (TTS)',
          'POST /api/ai/tts',
          'Chuyển lời nhắn văn bản trên Locket và lời chào bạn cùng tuổi thành tệp âm thanh WAV giọng đọc tiếng Việt ấm áp giúp Người cao tuổi nghe chỉ với 1 chạm, đồng thời hỗ trợ Con cháu tạo voice mẫu khi không tiện ghi âm.',
        ],
        [
          '3. Chuyển giọng nói thành văn bản (STT)',
          'POST /api/ai/transcribe',
          'Tự động chép lời bản ghi âm của Người cao tuổi và Con cháu thành văn bản tiếng Việt chính xác để hiển thị kèm trên thẻ Locket, hỗ trợ Con cháu đọc nhanh ngay cả khi đang ở cuộc họp.',
        ],
        [
          '4. Tóm tắt tuần thông minh AI',
          'POST /api/ai/weekly-summary',
          'Phân tích tổng hợp tỷ lệ uống thuốc, lịch sử giấc ngủ 7 ngày, tâm trạng từ báo cáo CTV và nhật ký Locket để trả về bản tin tuần cấu trúc JSON gồm tiêu đề, đánh giá nề nếp, điểm sáng tinh thần và 3 khuyến nghị tuần tới.',
        ],
      ],
      { colWidthsPct: [24, 24, 52] }
    ),
    spacer(140),
    h2('9.3. Lược đồ 17 Bảng dữ liệu Cloud SQL PostgreSQL & Bảo vệ phía Máy chủ'),
    styledTable(
      ['Nhóm bảng Cloud SQL (17 bảng)', 'Tên bảng chính xác trong schema.ts', 'Dữ liệu lưu trữ & Ràng buộc nghiệp vụ'],
      [
        [
          '1. Định danh, Trạng thái & Bảo mật (3 bảng)',
          'users · user_states · app_security_settings',
          'Lưu hồ sơ người dùng, quyền riêng tư kết nối (hide_from_stranger_search, qr_pair_code, friend_invite_code, connection_privacy_mode), trạng thái SOS, giấc ngủ, 2 cột hạn mức tuần (weekly_free_hours_used & weekly_community_hours), tổng giờ tích lũy xét 5 hạng CTV và mã PIN Admin băm an toàn (admin_pin_hash / admin_pin_salt).',
        ],
        [
          '2. Locket, Nhắc việc & Trợ lý AI (4 bảng)',
          'locket_posts · locket_replies · reminders · chat_messages',
          'Lưu khoảnh khắc ảnh/caption/voice từ gia đình, chuỗi phản hồi thoại hai chiều của Người cao tuổi, lịch nhắc thuốc/sinh hoạt và lịch sử hội thoại AI kèm đường dẫn Google Maps Grounding (grounding_links_json).',
        ],
        [
          '3. Ca đồng hành, Báo cáo & Lá chắn CTV (3 bảng)',
          'companion_shifts · shift_reports · rating_disputes',
          'Lưu toàn bộ ca đồng hành (duration_hours 1/2/3h, shift_type, is_free_weekly_quota, phí bảo hiểm, hoa hồng theo 5 hạng CTV 60%→30%, GPS Check-in/out), báo cáo cảm xúc kèm trạng thái bảo vệ sao (rating_shield_status) và phiếu khiếu nại đánh giá đối chiếu 2 chiều.',
        ],
        [
          '4. Thanh toán VietQR & Ví CTV (2 bảng)',
          'payment_transactions · payout_requests',
          'Lưu giao dịch VietQR & biên lai 0đ ưu đãi tuần (kèm trạng thái đối soát Admin) và toàn bộ lệnh rút tiền về ngân hàng/MoMo của CTV kèm mã lệnh chi hoặc lý do hoàn ví.',
        ],
        [
          '5. Cộng đồng Bạn bè & Kiểm duyệt (5 bảng)',
          'friend_connections · peer_friends · peer_messages · peer_suggestions · safety_reports',
          'Lưu kết nối thành viên gia đình qua mã mời/QR/SĐT, danh sách bạn bè cùng tuổi an toàn, tin nhắn thoại/chữ giữa bạn cao tuổi, lời gợi ý bạn từ Con cháu và phiếu báo cáo vi phạm cho Admin xử lý.',
        ],
      ],
      { colWidthsPct: [24, 30, 46] }
    ),
    spacer(100),
    calloutBox(
      '6 NGUYÊN TẮC BẢO MẬT & TOÀN VẸN DỮ LIỆU PHÍA MÁY CHỦ',
      [
        '1. Xác thực & phân tách dữ liệu người dùng: Mọi API ghi dữ liệu yêu cầu Firebase ID Token hợp lệ trong Authorization Bearer Header; người dùng chỉ truy cập và sửa đổi dữ liệu thuộc tài khoản của chính mình.',
        '2. Xác thực hạn mức tuần & tự động quyết toán 5 hạng CTV phía máy chủ: Máy chủ trực tiếp kiểm tra hạn mức 2h miễn phí/tuần của gia đình trước khi cấp suất 0đ, đồng thời tự động phân bổ 3 giờ đồng hành đầu tuần của CTV vào weekly_community_hours và tính thù lao theo hạng CTV hiện tại (48k–84k/giờ) từ giờ thứ 4 khi nộp báo cáo cuối buổi.',
        '3. Tính toán biểu phí & hạng CTV phía máy chủ: Máy chủ xác thực chặt chẽ thời lượng buổi thuộc tập hợp {1, 2, 3} giờ và tự đánh giá hạng CTV (Đồng 60% → Kim Cương 30%) từ dữ liệu giờ + sao trong DB để tính hoa hồng, thù lao CTV và bảo hiểm mini 2.000đ/buổi thay vì tin cậy con số gửi lên từ trình duyệt.',
        '4. Bảo vệ chống rút quá số dư ví: API rút tiền tính lại toàn bộ tổng tích lũy, đã rút và lệnh đang chờ ngay từ cơ sở dữ liệu trước khi chấp nhận lệnh rút mới.',
        '5. Băm mã PIN Admin & Bảo vệ quyền riêng tư kết nối: Mã PIN Quản trị viên được băm kèm muối mật mã trước khi lưu vào app_security_settings; tài khoản người cao tuổi mặc định bật cờ hide_from_stranger_search.',
        '6. Bảo vệ khóa API & Chống SQL Injection: Khóa Gemini API lưu hoàn toàn trong biến môi trường máy chủ; mọi truy vấn 17 bảng Cloud SQL đi qua Drizzle ORM tham số hóa.',
      ],
      'warm'
    ),
  ];
}

function buildUserGuideChapter(pageBreakBefore: boolean): Array<Paragraph | Table> {
  return [
    h1('CHƯƠNG 10: HƯỚNG DẪN SỬ DỤNG & KỊCH BẢN DEMO 4 VAI TRÒ (10 BƯỚC)', pageBreakBefore),
    para(
      'Người dùng có thể chuyển đổi mượt mà giữa 4 vai trò bằng thanh chọn vai trò ngay phía trên khung điện thoại (hiệu ứng chuyển cảnh motion/react) mà không cần đăng xuất. Dưới đây là kịch bản trình diễn khép kín 10 bước thể hiện trọn vẹn sức mạnh đồng bộ của An Niên:'
    ),
    styledTable(
      ['Bước', 'Vai trò thao tác', 'Hành động cụ thể', 'Kết quả đồng bộ kiểm chứng được'],
      [
        [
          '1',
          '2. Con cháu',
          'Mở tab Tổng quan → bấm "Tạo tóm tắt" trên thẻ AI Tóm tắt tuần; xem Widget giấc ngủ 7 ngày và thử nút làm mới (Skeleton Loader).',
          'Gemini AI trả về bản tổng hợp sức khỏe & gợi ý lịch sinh hoạt tuần tới cho Ông Sơn.',
        ],
        [
          '2',
          '2. Con cháu → 1. Người cao tuổi',
          'Vào tab Locket & Nhắc → tạo 1 khoảnh khắc kèm Voice hoặc thêm lịch nhắc uống thuốc → chuyển sang vai trò 1. Người cao tuổi.',
          'Ảnh/Voice xuất hiện ngay trên thẻ Locket chữ lớn; Người cao tuổi bấm nghe giọng đọc AI, ghi âm trả lời và tích xong lịch thuốc.',
        ],
        [
          '3',
          '2. Con cháu → 1. Người cao tuổi',
          'Vào tab Bạn đồng hành → tích Cam kết pháp lý → giữ chế độ "Dùng 2h miễn phí (0đ)" → bấm "Đặt miễn phí 2h (0đ)".',
          'Bỏ qua quét QR, xuất ngay Biên lai điện tử 0đ (BH tài trợ 2.000đ), hạn mức giảm còn 0/2h và Người cao tuổi thấy thông báo không cần trả tiền.',
        ],
        [
          '4',
          '2. Con cháu → 4. Admin',
          'Chuyển sang chế độ "Đặt ca trả phí (120k/h)" → chọn thời lượng 1h/2h/3h → đặt lịch qua VietQR → mở 4. Admin (nhập PIN) → Tab Đối soát → bấm "Xác nhận đã nhận tiền VietQR".',
          'Biên lai bên màn hình Gia đình chuyển sang trạng thái xanh "Admin đã đối soát & xác nhận thanh toán".',
        ],
        [
          '5',
          '3. CTV Sinh viên',
          'Mở Tab Ca đồng hành → xem thanh Giờ công ích tuần (0/3h) & thấy mọi thẻ ca đồng nhất không hiện nhãn công ích hay tiền → nhận ca bất kỳ → Check-in GPS & gửi Báo cáo cuối buổi → kiểm tra Tab Hồ sơ 5 Hạng CTV.',
          'Hệ thống tự động ghi nhận 3 giờ đầu tuần vào mốc 3/3h công ích (CTXH), tổng kết thù lao theo hạng CTV (Đồng 48k/h → Kim Cương 84k/h) từ giờ thứ 4 trong Ví và tự thăng hạng khi đủ giờ + sao.',
        ],
        [
          '6',
          '3. CTV → 4. Admin',
          'Mở Tab Ví Thu Nhập → bấm "Rút tiền" (chọn nhanh theo mức 1 buổi/2 buổi của hạng hiện tại về MB Bank) → sang 4. Admin → Tab Đối soát → bấm "Duyệt & Chi trả" (hoặc "Từ chối & Hoàn ví").',
          'Số dư khả dụng và lịch sử giao dịch của Ví CTV cập nhật tức thì kèm mã lệnh chi hoặc hoàn tiền về ví.',
        ],
        [
          '7',
          '1. Người cao tuổi → 2. Con cháu & 4. Admin',
          'Nhấn giữ nút đỏ SOS dưới đáy màn hình Người cao tuổi đủ 3 giây → kiểm tra Thẻ ID Y tế → chuyển sang Con cháu và Admin → Tab Vận hành.',
          'Biểu ngữ SOS đỏ hiển thị đồng thời trên cả Con cháu và Trung tâm SOS Admin; bấm "Đã điều phối" để đóng cảnh báo an toàn.',
        ],
        [
          '8',
          '1. Người cao tuổi ↔ 2. Con cháu → 4. Admin',
          'Mở mục Bạn bè cùng tuổi ở Người cao tuổi → chấp nhận gợi ý bạn hoặc quét mã QR gặp mặt → gửi tin nhắn thoại → sang Con cháu bấm "Xác nhận quen biết" hoặc thử "Báo cáo an toàn" để Admin xử lý.',
          'Chứng minh cơ chế chống lừa đảo 3 tầng: ẩn tìm kiếm người lạ, gia đình kiểm chứng và Admin kiểm duyệt khóa tài khoản vi phạm.',
        ],
        [
          '9',
          '2. Con cháu → 3. CTV → 4. Admin',
          'Con cháu chấm đánh giá ≤ 3 sao kèm lý do → sang 3. CTV (Tab Hồ sơ & CTXH) gửi khiếu nại Fair-Rating Shield kèm bằng chứng GPS → sang 4. Admin mở xác minh 2 chiều và chọn "Phục hồi đánh giá".',
          'Điểm đánh giá và huy hiệu bảo vệ công bằng đồng bộ ngược lại ngay cho CTV và Gia đình.',
        ],
        [
          '10',
          '4. Admin (Tài chính & Xuất Word)',
          'Tại Tab Tài chính Admin, thử đổi thời lượng buổi (1h/2h/3h) và thanh trượt quy mô gia đình → mở hộp thoại "Xuất file Word (.docx)" → tải tài liệu.',
          'Tệp Word (.docx) xuất ra đồng bộ cả 3 kịch bản chuẩn lẫn cấu hình tài chính Admin vừa tùy chỉnh kèm toàn bộ đặc tả mới nhất.',
        ],
      ],
      { colWidthsPct: [8, 20, 38, 34] }
    ),
    spacer(140),
    calloutBox(
      'LƯU Ý DÀNH CHO NGƯỜI CHỈNH SỬA TÀI LIỆU',
      [
        'Toàn bộ các chương và đề mục trong tệp Word này đã được gán chuẩn cấp Heading 1 / Heading 2 / Heading 3 của Microsoft Word. Bạn có thể mở bảng Navigation Pane (View → Navigation Pane) để nhảy nhanh giữa các chương, hoặc chèn thêm Mục lục tự động (References → Table of Contents) chỉ bằng 1 cú nhấp chuột.',
        'Mọi bảng biểu tài chính (bao gồm cấu hình thực tế đang lưu ở Admin) và biểu phí 120k/giờ đều có thể chỉnh sửa trực tiếp văn bản, phông chữ hoặc chèn thêm biểu đồ minh họa tùy theo yêu cầu trình bày của cuộc thi / nhà đầu tư.',
      ],
      'green'
    ),
  ];
}

export async function generateAnNienWordBlob(
  selectedSections: WordExportSectionId[]
): Promise<Blob> {
  const chosenSet = new Set(
    selectedSections.length > 0 ? selectedSections : ALL_WORD_SECTION_IDS
  );
  const selectedMeta = WORD_EXPORT_SECTIONS.filter((sec) => chosenSet.has(sec.id));

  const children: Array<Paragraph | Table> = [...buildCoverAndToc(selectedMeta)];

  const builders: Record<
    WordExportSectionId,
    (pageBreakBefore: boolean) => Array<Paragraph | Table>
  > = {
    overview: buildOverviewChapter,
    role_senior: buildSeniorRoleChapter,
    role_family: buildFamilyRoleChapter,
    role_volunteer: buildVolunteerRoleChapter,
    role_admin: buildAdminRoleChapter,
    pricing_incentives: buildPricingAndIncentivesChapter,
    cashflow_finance: buildCashflowAndFinanceChapter,
    safety_legal: buildSafetyAndLegalChapter,
    tech_ai_db: buildTechAiDbChapter,
    user_guide: buildUserGuideChapter,
  };

  selectedMeta.forEach((sec, idx) => {
    children.push(...builders[sec.id](idx > 0));
  });

  const doc = new Document({
    creator: 'An Niên Platform',
    title: 'An Niên — Hồ sơ Chức năng Chi tiết, Tài chính & Kiến trúc Hệ thống',
    description:
      'Tài liệu tổng hợp đầy đủ 4 vai trò, biểu phí 120k/h (1h/2h/3h · 5 hạng CTV Đồng 60% đến Kim Cương 30%), ưu đãi 2h miễn phí/tuần, 3h công ích CTV, Bạn bè cùng tuổi an toàn, Lá chắn Đánh giá Công bằng CTV, Mã PIN Admin, đồng bộ tài chính Admin, PWA, motion/react, Gemini AI + Maps Grounding và 17 bảng Cloud SQL.',
    styles: {
      default: {
        document: {
          run: {
            font: FONT_FAMILY,
            size: 21,
            color: '2B2623',
          },
        },
      },
    },
    sections: [
      {
        properties: {
          page: {
            size: {
              width: 11906, // A4 width in twips
              height: 16838, // A4 height in twips
            },
            margin: {
              top: 1260,
              right: 1180,
              bottom: 1260,
              left: 1180,
            },
          },
        },
        headers: {
          default: new Header({
            children: [
              new Paragraph({
                alignment: AlignmentType.RIGHT,
                border: {
                  bottom: {
                    color: COLOR_BORDER,
                    space: 4,
                    style: BorderStyle.SINGLE,
                    size: 6,
                  },
                },
                children: [
                  new TextRun({
                    text: 'AN NIÊN — Hồ sơ Chức năng, Tài chính & Kiến trúc Hệ thống',
                    italics: true,
                    size: 18,
                    color: COLOR_MUTED,
                    font: FONT_FAMILY,
                  }),
                ],
              }),
            ],
          }),
        },
        footers: {
          default: new Footer({
            children: [
              new Paragraph({
                alignment: AlignmentType.RIGHT,
                border: {
                  top: {
                    color: COLOR_BORDER,
                    space: 4,
                    style: BorderStyle.SINGLE,
                    size: 6,
                  },
                },
                children: [
                  new TextRun({
                    text: 'An Niên · Bản đặc tả chi tiết   |   Trang ',
                    size: 18,
                    color: COLOR_MUTED,
                    font: FONT_FAMILY,
                  }),
                  new TextRun({
                    children: [PageNumber.CURRENT],
                    bold: true,
                    size: 18,
                    color: COLOR_DARK,
                    font: FONT_FAMILY,
                  }),
                  new TextRun({
                    text: ' / ',
                    size: 18,
                    color: COLOR_MUTED,
                    font: FONT_FAMILY,
                  }),
                  new TextRun({
                    children: [PageNumber.TOTAL_PAGES],
                    bold: true,
                    size: 18,
                    color: COLOR_DARK,
                    font: FONT_FAMILY,
                  }),
                ],
              }),
            ],
          }),
        },
        children,
      },
    ],
  });

  return Packer.toBlob(doc);
}

export async function downloadAnNienWordDoc(
  selectedSections: WordExportSectionId[]
): Promise<string> {
  const blob = await generateAnNienWordBlob(selectedSections);
  const fileName =
    selectedSections.length === ALL_WORD_SECTION_IDS.length
      ? 'An_Nien_Ho_So_Chuc_Nang_Chi_Tiet.docx'
      : 'An_Nien_Ho_So_Tuy_Chon.docx';

  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = fileName;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  window.setTimeout(() => URL.revokeObjectURL(url), 4000);
  return fileName;
}
