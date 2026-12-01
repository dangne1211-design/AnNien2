import React, { useEffect, useRef, useState } from 'react';
import { Loader2, RotateCcw, Send, X } from 'lucide-react';
import { useAnNhien } from '../../context/AnNhienContext';
import { AnimatedBottomSheet, BrandLogoMark } from '../shared/AnNienMotion';

const ROLE_PROMPTS = {
  senior: [
    'Gợi ý bài tập thở nhẹ buổi sáng',
    'Chiều nay nên ăn món gì tốt cho huyết áp?',
    'Kể một câu chuyện ngắn vui vẻ giúp thư giãn',
  ],
  family: [
    'Thực đơn 1 ngày ít muối cho người cao huyết áp',
    'Cách động viên bố khi bố ít muốn ra ngoài',
    'Gợi ý lịch sinh hoạt nhẹ nhàng cuối tuần cho Ông Sơn',
  ],
  volunteer: [
    'Gợi ý 3 chủ đề trò chuyện ấm áp với cụ 74 tuổi',
    'Cách nhắc cụ uống nước và vận động nhẹ khéo léo',
    'Xử lý thế nào nếu gia đình nhờ việc ngoài ranh giới?',
  ],
  admin: [
    'Phân tích điểm hòa vốn với giá 120k/giờ, 5 hạng CTV (Đồng 60% → Kim Cương 30%) và ưu đãi 2h miễn phí/tuần',
    'Quy trình xử lý quỹ bảo hiểm mini 2.000đ/buổi khi có sự cố',
    'Cách tối ưu tỷ lệ giữ chân CTV sinh viên tại TP.HCM',
  ],
};

export const AssistantDrawer: React.FC = () => {
  const {
    activeRole,
    chatOpen,
    setChatOpen,
    chatMessages,
    chatLoading,
    sendChatMessage,
    clearChatHistory,
  } = useAnNhien();

  const [input, setInput] = useState('');
  const scrollRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (chatOpen && scrollRef.current) {
      scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
    }
  }, [chatOpen, chatMessages.length, chatLoading]);

  useEffect(() => {
    if (!chatOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setChatOpen(false);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [chatOpen, setChatOpen]);

  const isSenior = activeRole === 'senior';

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!input.trim() || chatLoading) return;
    const text = input;
    setInput('');
    await sendChatMessage(text, { useMapsGrounding: false });
  };

  const handleQuickPrompt = async (prompt: string) => {
    if (chatLoading) return;
    await sendChatMessage(prompt, { useMapsGrounding: false });
  };

  return (
    <AnimatedBottomSheet
      open={chatOpen}
      onClose={() => setChatOpen(false)}
      ariaLabel="Trợ lý Chăm sóc An Niên"
      backdropClass="bg-[#231F1C]/45 backdrop-blur-xs"
      sheetClassName="w-full h-[86%] bg-[#FAF9F6] rounded-t-[30px] border-t border-[#E6DDD0] shadow-2xl flex flex-col overflow-hidden"
    >
        {/* Drag Handle */}
        <div className="pt-2.5 pb-1 bg-white flex justify-center shrink-0">
          <div className="w-10 h-1.5 rounded-full bg-[#DDD5C9]" aria-hidden="true" />
        </div>

        {/* Header */}
        <div className="px-4 pb-3 pt-1 bg-white border-b border-[#EAE2D6] flex items-center justify-between gap-2 shrink-0">
          <div className="flex items-center gap-2.5 min-w-0">
            <BrandLogoMark
              size="md"
              surface="light"
              alt="Logo An Niên"
            />
            <div className="min-w-0">
              <h2 className="text-sm font-extrabold text-[#231F1C] truncate">
                Góc hỏi đáp An Niên
              </h2>
              <p className="text-[11px] text-[#615A52] truncate">
                Gợi ý chuyện ăn uống, nghỉ ngơi &amp; đồng hành mỗi ngày
              </p>
            </div>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={clearChatHistory}
              title="Làm mới cuộc trò chuyện"
              className="min-w-[40px] min-h-[40px] rounded-xl bg-[#F3EFE8] text-[#615A52] hover:text-[#231F1C] flex items-center justify-center transition-colors"
              aria-label="Làm mới cuộc trò chuyện"
            >
              <RotateCcw className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={() => setChatOpen(false)}
              className="min-w-[40px] min-h-[40px] rounded-xl bg-[#F3EFE8] text-[#231F1C] hover:bg-[#E7DFD3] flex items-center justify-center transition-colors"
              aria-label="Đóng trợ lý"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Scrollable Multi-turn Messages */}
        <div
          ref={scrollRef}
          className="flex-1 overflow-y-auto no-scrollbar px-4 py-4 space-y-3.5"
        >
          {chatMessages.map((msg) => {
            const isUser = msg.sender === 'user';
            return (
              <div
                key={msg.id}
                className={`flex flex-col ${isUser ? 'items-end' : 'items-start'}`}
              >
                <div
                  className={`max-w-[88%] rounded-2xl px-3.5 py-2.5 whitespace-pre-wrap leading-relaxed ${
                    isSenior ? 'text-[16px]' : 'text-[13.5px]'
                  } ${
                    isUser
                      ? 'bg-[#231F1C] text-[#FAF9F6] rounded-br-md'
                      : 'bg-white text-[#231F1C] border border-[#E7DFD3] rounded-bl-md shadow-2xs'
                  }`}
                >
                  {msg.content}
                </div>
              </div>
            );
          })}

          {chatLoading && (
            <div className="flex items-center gap-2 text-xs font-semibold text-[#615A52] bg-white border border-[#E7DFD3] rounded-2xl px-3.5 py-2.5 w-fit">
              <Loader2 className="w-4 h-4 animate-spin text-[#FF8A5B]" />
              <span>An Niên đang suy nghĩ...</span>
            </div>
          )}
        </div>

        {/* Quick Prompts */}
        <div className="px-4 py-2 border-t border-[#EFE9E0] bg-[#FAF9F6] flex gap-1.5 overflow-x-auto no-scrollbar shrink-0">
          {ROLE_PROMPTS[activeRole].map((prompt) => (
            <button
              type="button"
              key={prompt}
              onClick={() => handleQuickPrompt(prompt)}
              disabled={chatLoading}
              className="min-h-[34px] text-[11.5px] font-semibold text-[#4A433C] bg-white border border-[#E5DDD1] hover:border-[#FF8A5B] px-3 py-1.5 rounded-xl whitespace-nowrap shrink-0 transition-colors"
            >
              {prompt}
            </button>
          ))}
        </div>

        {/* Input Composer */}
        <form
          onSubmit={handleSubmit}
          className="px-3.5 py-3 bg-white border-t border-[#EAE2D6] shrink-0"
        >
          <div className="flex items-center gap-2">
            <input
              type="text"
              value={input}
              onChange={(e) => setInput(e.target.value)}
              placeholder="Hỏi về chăm sóc sức khỏe, dinh dưỡng, trò chuyện..."
              className={`flex-1 min-h-[44px] rounded-xl border border-[#DDD4C7] bg-[#FAF9F6] px-3.5 focus:outline-none focus:border-[#FF8A5B] ${
                isSenior ? 'text-base' : 'text-sm'
              }`}
            />
            <button
              type="submit"
              disabled={chatLoading || !input.trim()}
              className="min-w-[44px] min-h-[44px] rounded-xl bg-[#231F1C] hover:bg-[#3A332E] disabled:opacity-45 text-white flex items-center justify-center transition-colors shrink-0"
              aria-label="Gửi tin nhắn"
            >
              <Send className="w-4 h-4" />
            </button>
          </div>
        </form>
    </AnimatedBottomSheet>
  );
};
