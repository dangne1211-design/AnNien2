import photoLocketPho from './images/photo_locket_pho_1796040931974.jpg';
import photoLocketDrawing from './images/photo_locket_drawing_1796040934366.jpg';
import photoPortraitBuu from './images/photo_portrait_buu_1796040935211.jpg';
import photoPortraitAn from './images/photo_portrait_an_1796040935143.jpg';
import photoPortraitMinhAnh from './images/photo_portrait_minh_anh_1796040936748.jpg';
import photoPortraitOngSon from './images/photo_portrait_ong_son_1796040937042.jpg';
import photoMorningTeaPorch from './images/photo_morning_tea_porch_1796043266386.jpg';
import photoCompanionWalkPark from './images/photo_companion_walk_park_1796043269281.jpg';
import photoPortraitQuocBao from './images/photo_portrait_quoc_bao_1796043270510.jpg';
import photoPortraitThaoVy from './images/photo_portrait_thao_vy_1796043270926.jpg';

export const REAL_PHOTOS = {
  locketPho: photoLocketPho,
  locketDrawing: photoLocketDrawing,
  avatarBuu: photoPortraitBuu,
  avatarAn: photoPortraitAn,
  companionMinhAnh: photoPortraitMinhAnh,
  companionQuocBao: photoPortraitQuocBao,
  companionThaoVy: photoPortraitThaoVy,
  avatarElder: photoPortraitOngSon,
  morningTea: photoMorningTeaPorch,
  companionWalk: photoCompanionWalkPark,
} as const;

const PHOTO_TOKEN_MAP: Record<string, string> = {
  'photo://locket-pho': photoLocketPho,
  'photo://locket-drawing': photoLocketDrawing,
  'photo://avatar-buu': photoPortraitBuu,
  'photo://avatar-an': photoPortraitAn,
  'photo://companion-minh-anh': photoPortraitMinhAnh,
  'photo://companion-quoc-bao': photoPortraitQuocBao,
  'photo://companion-thao-vy': photoPortraitThaoVy,
  'photo://avatar-elder': photoPortraitOngSon,
  'photo://morning-tea': photoMorningTeaPorch,
  'photo://companion-walk': photoCompanionWalkPark,
};

/**
 * Resolves semantic photo tokens (safe for server/DB storage) and automatically
 * upgrades legacy empty seed image fields for core family/companion portraits.
 */
export function resolveRealPhoto(src?: string, altHint?: string): string {
  const trimmed = (src ?? '').trim();
  if (trimmed) {
    return PHOTO_TOKEN_MAP[trimmed] ?? trimmed;
  }

  const hint = (altHint ?? '').toLowerCase();
  if (!hint) return '';

  if (hint.includes('minh anh')) return photoPortraitMinhAnh;
  if (hint.includes('quốc bảo') || hint.includes('quoc bao')) return photoPortraitQuocBao;
  if (hint.includes('thảo vy') || hint.includes('thao vy')) return photoPortraitThaoVy;
  if (hint.includes('anh bửu') || hint.includes('mai bửu')) return photoPortraitBuu;
  if (hint.includes('cháu ân') || hint === 'ân') return photoPortraitAn;
  if (hint.includes('thái sơn') || hint.includes('ông sơn') || hint.includes('ông ba')) {
    return photoPortraitOngSon;
  }

  return '';
}

/**
 * Resolves Locket post photo URL, upgrading legacy seeded posts whose imageUrl
 * may have been saved as empty string in an existing database.
 */
export function resolveLocketPostPhoto(post: {
  id: string;
  imageUrl?: string;
  caption?: string;
}): string {
  const resolved = resolveRealPhoto(post.imageUrl);
  if (resolved) return resolved;

  const captionLower = (post.caption ?? '').toLowerCase();
  if (post.id === 'locket-1' || captionLower.includes('ăn phở')) {
    return photoLocketPho;
  }
  if (post.id === 'locket-2' || captionLower.includes('vẽ bức tranh')) {
    return photoLocketDrawing;
  }

  return '';
}
