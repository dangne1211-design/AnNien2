import { GoogleGenAI } from '@google/genai';

let cachedClient: GoogleGenAI | null = null;

export function getGeminiClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    throw new Error('GEMINI_API_KEY chưa được cấu hình trên máy chủ.');
  }
  if (!cachedClient) {
    cachedClient = new GoogleGenAI({
      apiKey,
      apiVersion: 'v1beta',
      httpOptions: {
        headers: {
          'User-Agent': 'aistudio-build',
        },
      },
    });
  }
  return cachedClient;
}

export interface GroundingPlaceLink {
  title: string;
  uri: string;
  snippet?: string;
}

export function extractMapsGroundingLinks(response: unknown): GroundingPlaceLink[] {
  const res = response as {
    candidates?: Array<{
      groundingMetadata?: {
        groundingChunks?: Array<{
          maps?: {
            uri?: string;
            title?: string;
            placeAnswerSources?: {
              reviewSnippets?: Array<{
                content?: string;
                text?: string;
              }>;
            };
          };
          web?: {
            uri?: string;
            title?: string;
          };
        }>;
      };
    }>;
  };

  const chunks = res?.candidates?.[0]?.groundingMetadata?.groundingChunks ?? [];
  const links: GroundingPlaceLink[] = [];
  const seen = new Set<string>();

  for (const chunk of chunks) {
    if (chunk.maps?.uri) {
      const uri = chunk.maps.uri;
      if (!seen.has(uri)) {
        seen.add(uri);
        const firstReview =
          chunk.maps.placeAnswerSources?.reviewSnippets?.[0]?.content ||
          chunk.maps.placeAnswerSources?.reviewSnippets?.[0]?.text;
        links.push({
          title: chunk.maps.title || 'Xem trên Google Maps',
          uri,
          snippet: firstReview,
        });
      }
    }
  }
  return links;
}

export const AN_NHIEN_SYSTEM_INSTRUCTION = `Bạn là Trợ lý Chăm sóc Tinh thần An Niên — người đồng hành tận tâm, ấm áp và am hiểu sâu sắc văn hóa gia đình Việt Nam dành cho người cao tuổi, con cháu và sinh viên cộng tác viên.

Nguyên tắc trả lời:
1. Luôn xưng hô lịch sự, gần gũi, ấm áp bằng tiếng Việt tự nhiên (có thể gọi người dùng là "bạn", nhắc đến Ông Mai Thái Sơn 74 tuổi ở Quận 3, TP.HCM khi phù hợp ngữ cảnh).
2. Khi tư vấn sức khỏe người cao tuổi (cao huyết áp, ăn uống, vận động nhẹ, giấc ngủ, tâm lý cô đơn), đưa lời khuyên thực tế, dễ áp dụng và luôn nhắc tham khảo bác sĩ chuyên khoa nếu có triệu chứng bất thường — không tự ý kê đơn thuốc.
3. Trình bày gọn gàng, súc tích, dễ đọc trên màn hình điện thoại (dùng đoạn ngắn hoặc gạch đầu dòng rõ ràng, độ dài vừa phải khoảng 80-180 từ).
4. Khi hỗ trợ sinh viên cộng tác viên hoặc quản trị viên, nhấn mạnh sự tôn trọng, tuân thủ Ranh giới công việc An Niên (không làm việc nhà nặng, không can thiệp y tế chuyên môn) và nắm rõ biểu phí 120.000đ/giờ đồng giá cho Gia đình với cơ chế 5 hạng CTV (Đồng 60% nền tảng / 40% CTV = 48k/h; Bạc 52%/48% = 57,6k/h; Vàng 44%/56% = 67,2k/h; Bạch Kim 36%/64% = 76,8k/h; Kim Cương 30%/70% = 84k/h) sau 3 giờ công ích tự động đầu tuần.`;
