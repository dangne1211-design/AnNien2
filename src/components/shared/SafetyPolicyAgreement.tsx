import React from 'react';
import { Check, Scale, ShieldCheck } from 'lucide-react';
import { PRICING_CONFIG } from '../../data/initialData';

interface SafetyPolicyAgreementProps {
  audience: 'family' | 'volunteer';
  checked: boolean;
  onChange: (checked: boolean) => void;
  highlightError?: boolean;
}

const FAMILY_RULES = [
  {
    title: 'Phạm vi dịch vụ & ranh giới an toàn',
    text: 'Cộng tác viên là bạn đồng hành tinh thần (trò chuyện, đi dạo, đọc báo, mua đồ nhẹ); không thay thế điều dưỡng/bác sĩ và không thực hiện tiêm thuốc, can thiệp y tế chuyên môn hay việc nhà nặng.',
  },
  {
    title: `Bảo hiểm mini chuyến đi (+${PRICING_CONFIG.miniInsuranceFeePerSession.toLocaleString('vi-VN')}đ/buổi)`,
    text: `Mỗi buổi đồng hành tự động kích hoạt bảo hiểm tai nạn & trách nhiệm dân sự mini 2.000đ bảo vệ hai chiều. Riêng suất ưu đãi ${PRICING_CONFIG.weeklyFreeSeniorHours} giờ miễn phí mỗi tuần hoàn toàn 0đ — An Niên tài trợ trọn gói bảo hiểm. Gia đình cam kết cung cấp đúng bệnh nền và số liên hệ khẩn cấp.`,
  },
  {
    title: 'Trách nhiệm tài sản & ứng xử tôn trọng',
    text: 'Không giao tiền mặt giá trị lớn, thẻ ngân hàng hoặc giấy tờ tài sản cho CTV. Gia đình có trách nhiệm đảm bảo môi trường đón tiếp lịch sự, an toàn cho sinh viên.',
  },
  {
    title: 'Tuân thủ pháp luật Việt Nam',
    text: 'Mọi hành vi xâm phạm thân thể, quấy rối, lừa đảo hoặc cố ý gây thiệt hại đều được lưu nhật ký GPS/thời gian trên hệ thống An Niên và chuyển cơ quan chức năng xử lý theo Bộ luật Dân sự & Hình sự hiện hành.',
  },
];

const VOLUNTEER_RULES = [
  {
    title: 'An toàn & tuyệt đối tuân thủ ranh giới',
    text: 'Không tự ý cấp thuốc ngoài hướng dẫn của gia đình, không thực hiện thủ thuật y tế chuyên môn và không đưa người cao tuổi đi khỏi lộ trình đã thống nhất.',
  },
  {
    title: `Bảo hiểm mini an toàn (${PRICING_CONFIG.miniInsuranceFeePerSession.toLocaleString('vi-VN')}đ/buổi đã kích hoạt)`,
    text: 'Mỗi ca đồng hành được bảo vệ bởi bảo hiểm mini 2.000đ cho rủi ro sự cố/tai nạn trên đường và trong ca. Khi phát hiện nguy cơ, CTV có quyền bấm nút báo động ẩn SOS ngay lập tức.',
  },
  {
    title: 'Bảo mật thông tin & minh bạch tài sản',
    text: 'Giữ bí mật tuyệt đối địa chỉ nhà, hình ảnh và hồ sơ sức khỏe của người cao tuổi; không nhận giữ tài sản lớn và luôn xuất hóa đơn rõ ràng khi đi mua đồ cùng cụ.',
  },
  {
    title: 'Trách nhiệm pháp lý, công ích tự động 3h đầu tuần & thù lao 5 hạng CTV',
    text: `Mọi Người cao tuổi đều được đối đãi công bằng như nhau (thẻ ca không hiển thị nhãn công ích hay tiền). ${PRICING_CONFIG.weeklyCommunityCtvHours} giờ đồng hành đầu tiên mỗi tuần của CTV tự động tính công ích miễn phí (tích điểm CTXH); từ giờ thứ ${PRICING_CONFIG.weeklyCommunityCtvHours + 1} trở đi tự động tổng kết tại Ví Thu Nhập theo 5 hạng mức từ Đồng đến Kim Cương trên đơn giá ${PRICING_CONFIG.hourlyRate.toLocaleString('vi-VN')}đ/giờ: Đồng nhận 40% (48k/h · nền tảng 60%), Bạc 48% (57,6k/h · 52%), Vàng 56% (67,2k/h · 44%), Bạch Kim 64% (76,8k/h · 36%) và Kim Cương 70% (84k/h · nền tảng 30%). CTV chịu trách nhiệm trước pháp luật Việt Nam về tính trung thực và hành vi trong ca làm việc.`,
  },
];

export const SafetyPolicyAgreement: React.FC<SafetyPolicyAgreementProps> = ({
  audience,
  checked,
  onChange,
  highlightError = false,
}) => {
  const isFamily = audience === 'family';
  const rules = isFamily ? FAMILY_RULES : VOLUNTEER_RULES;

  return (
    <section
      className={`rounded-2xl p-4 space-y-3 border transition-colors ${
        highlightError && !checked
          ? 'bg-[#FDF4F4] border-[#D32F2F]'
          : checked
            ? 'bg-[#F4FAF4] border-[#2E7D32]/35'
            : 'bg-[#FAF7F2] border-[#DFD4C4]'
      }`}
    >
      <div className="flex items-start justify-between gap-2">
        <div className="flex items-start gap-2 min-w-0">
          <div
            className={`w-8 h-8 rounded-xl flex items-center justify-center shrink-0 mt-0.5 ${
              checked
                ? 'bg-[#2E7D32] text-white'
                : highlightError
                  ? 'bg-[#D32F2F] text-white'
                  : 'bg-[#231F1C] text-[#F5C689]'
            }`}
          >
            <Scale className="w-4 h-4" />
          </div>
          <div className="min-w-0">
            <h3 className="text-xs font-extrabold text-[#231F1C] leading-snug">
              {isFamily
                ? 'Thông báo & Quy định An toàn, Trách nhiệm và Pháp luật (Gia đình)'
                : 'Quy định An toàn, Trách nhiệm và Pháp luật (Cộng tác viên)'}
            </h3>
            <p className="text-[11px] text-[#6B6257] mt-0.5 flex items-center gap-1">
              <ShieldCheck className="w-3.5 h-3.5 text-[#2E7D32] shrink-0" />
              <span>
                Bắt buộc đọc & đồng ý trước khi{' '}
                {isFamily ? 'đặt lịch Bạn đồng hành' : 'nhận ca / Check-in GPS'}
              </span>
            </p>
          </div>
        </div>
      </div>

      <ul className="space-y-2 text-[11px] text-[#3A342E] leading-relaxed">
        {rules.map((item, idx) => (
          <li key={item.title} className="flex items-start gap-2">
            <span className="font-extrabold text-[#8A7152] tabular-nums shrink-0">
              {idx + 1}.
            </span>
            <span>
              <strong className="text-[#231F1C]">{item.title}:</strong> {item.text}
            </span>
          </li>
        ))}
      </ul>

      <button
        type="button"
        role="checkbox"
        aria-checked={checked}
        onClick={() => onChange(!checked)}
        className={`w-full min-h-[46px] rounded-xl px-3 py-2.5 border text-left flex items-start gap-2.5 transition-colors ${
          checked
            ? 'bg-white border-[#2E7D32] text-[#231F1C]'
            : highlightError
              ? 'bg-white border-[#D32F2F] text-[#B71C1C]'
              : 'bg-white border-[#DDD3C4] hover:border-[#B08347] text-[#231F1C]'
        }`}
      >
        <span
          className={`mt-0.5 w-5 h-5 rounded-md flex items-center justify-center shrink-0 border transition-colors ${
            checked
              ? 'bg-[#2E7D32] border-[#2E7D32] text-white'
              : highlightError
                ? 'bg-white border-[#D32F2F] text-transparent'
                : 'bg-white border-[#BEB4A6] text-transparent'
          }`}
        >
          <Check className="w-3.5 h-3.5" />
        </span>
        <span className="text-xs font-bold leading-snug">
          {isFamily
            ? 'Tôi đã đọc, hiểu rõ và đồng ý với quy định an toàn, trách nhiệm, phí bảo hiểm mini 2.000đ/buổi và điều khoản pháp luật của An Niên.'
            : 'Tôi đã đọc, hiểu rõ và cam kết tuân thủ quy định an toàn, trách nhiệm, quyền lợi bảo hiểm mini 2.000đ/buổi và pháp luật Việt Nam trong suốt ca đồng hành.'}
        </span>
      </button>

      {highlightError && !checked && (
        <p className="text-[11px] font-bold text-[#D32F2F]">
          Vui lòng tích đồng ý quy định an toàn và pháp luật trước khi tiếp tục.
        </p>
      )}
    </section>
  );
};
