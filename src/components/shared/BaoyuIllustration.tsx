import React, { useState } from 'react';
import welcomeHeroImg from '../../assets/images/baoyu_welcome_hero_1796037146887.jpg';
import seniorMorningImg from '../../assets/images/baoyu_senior_morning_1796037149455.jpg';
import familyBridgeImg from '../../assets/images/baoyu_family_bridge_1796037151927.jpg';
import volunteerCompanionImg from '../../assets/images/baoyu_volunteer_companion_1796037153347.jpg';
import adminStewardImg from '../../assets/images/baoyu_admin_steward_1796037154067.jpg';

export type BaoyuArtworkKey =
  | 'welcome'
  | 'senior'
  | 'family'
  | 'volunteer'
  | 'admin';

const ARTWORK_REGISTRY: Record<
  BaoyuArtworkKey,
  { src: string; alt: string; caption: string }
> = {
  welcome: {
    src: welcomeHeroImg,
    alt: 'Minh họa cụ ông và sinh viên trò chuyện bên tách trà dưới hiên nhà ấm nắng',
    caption: 'Đồng hành bằng sự lắng nghe chân thành',
  },
  senior: {
    src: seniorMorningImg,
    alt: 'Minh họa ấm trà buổi sáng, tờ báo và cặp kính lão trên khay gỗ',
    caption: 'Nhịp sống sáng an hòa',
  },
  family: {
    src: familyBridgeImg,
    alt: 'Minh họa mái ấm kết nối với bức thư gia đình qua nhành lá dịu',
    caption: 'Nhịp cầu gắn kết hai thế hệ',
  },
  volunteer: {
    src: volunteerCompanionImg,
    alt: 'Minh họa sinh viên mang bình nước và sách bước trên con phố rợp bóng cây',
    caption: 'Mỗi giờ đồng hành là một niềm vui sẻ chia',
  },
  admin: {
    src: adminStewardImg,
    alt: 'Minh họa sổ đối soát, la bàn và biểu tượng che chở trên giấy ngà',
    caption: 'Điều phối minh bạch và chuẩn mực',
  },
};

interface BaoyuIllustrationProps {
  artwork: BaoyuArtworkKey;
  aspectClassName?: string;
  className?: string;
  nightMode?: boolean;
  caption?: string;
  showCaption?: boolean;
}

export const BaoyuIllustration: React.FC<BaoyuIllustrationProps> = ({
  artwork,
  aspectClassName = 'aspect-[16/9]',
  className = '',
  nightMode = false,
  caption,
  showCaption = false,
}) => {
  const [failed, setFailed] = useState(false);
  const entry = ARTWORK_REGISTRY[artwork];
  const resolvedCaption = caption ?? entry.caption;

  return (
    <figure className={`w-full overflow-hidden ${className}`}>
      <div
        className={`relative w-full ${aspectClassName} overflow-hidden rounded-[20px] border transition-colors ${
          nightMode
            ? 'bg-[#25201C] border-[#3B332C]'
            : 'bg-[#F6F2EA] border-[#E8E0D3]'
        }`}
      >
        {!failed ? (
          <img
            src={entry.src}
            alt={entry.alt}
            loading="eager"
            referrerPolicy="no-referrer"
            onError={() => setFailed(true)}
            className={`w-full h-full object-cover object-center transition-opacity duration-300 ${
              nightMode ? 'opacity-85 brightness-90 contrast-105' : 'opacity-100'
            }`}
          />
        ) : (
          <div className="w-full h-full flex flex-col items-center justify-center px-6 text-center bg-gradient-to-br from-[#F6F2EA] via-[#EFE8DC] to-[#E9DFCE]">
            <span className="font-editorial text-lg font-semibold text-[#1F1C19]">
              An Niên
            </span>
            <span className="text-xs text-[#5A534B] mt-1">{resolvedCaption}</span>
          </div>
        )}
      </div>
      {showCaption && (
        <figcaption
          className={`mt-2 text-[11px] font-medium tracking-[0.01em] ${
            nightMode ? 'text-[#B9AFA2]' : 'text-[#6A6258]'
          }`}
        >
          {resolvedCaption}
        </figcaption>
      )}
    </figure>
  );
};
