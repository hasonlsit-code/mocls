export const OUTFITS = {
  original: { label: 'Bên đống lửa', detail: 'Phong cách ban đầu', base: '#879a82', sleeve: '#879a82', trim: '#ddc3a0', pants: '#2e3036', shoe: '#4b3425' },
  classic: { label: 'Đồng phục cổ điển', detail: 'Blazer vàng mật, cà vạt sọc và cặp da', base: '#b97742', sleeve: '#c18b54', trim: '#efc183', pants: '#46322a', shoe: '#dfd0b5' },
  varsity: { label: 'Varsity thể thao', detail: 'Áo khoác xanh đêm, viền bo và túi chéo', base: '#303b57', sleeve: '#e8cca0', trim: '#edaf6b', pants: '#39323a', shoe: '#34425f' },
  winter: { label: 'Mùa đông ấm áp', detail: 'Áo khoác caramel, khăn caro và ba lô', base: '#a96337', sleeve: '#bc7c49', trim: '#f2bf81', pants: '#443633', shoe: '#65473b' },
  academy: { label: 'Học viện tinh hoa', detail: 'Áo măng tô viền vàng, cà vạt đỏ và huy hiệu', base: '#4b3238', sleeve: '#523b3b', trim: '#dfa35f', pants: '#312830', shoe: '#44313b' },
  shadow: { label: 'Bóng đêm', detail: 'Áo choàng xám, viền ngọc và túi tiện ích', base: '#334146', sleeve: '#37454b', trim: '#64ddc2', pants: '#28353a', shoe: '#33484c' },
  scarlet: { label: 'Lữ khách áo đỏ', detail: 'Khăn đỏ, khuy đồng và thắt lưng dây thừng', base: '#483534', sleeve: '#6c483b', trim: '#e7a263', pants: '#3f2c32', shoe: '#513630' },
  neon: { label: 'Ninja công nghệ', detail: 'Áo choàng lệch vai với viền tím phát sáng', base: '#3c2d4b', sleeve: '#4c3c57', trim: '#d489ed', pants: '#372b43', shoe: '#463653' },
  streamer: { label: 'Gamer streamer', detail: 'Hoodie tím, họa tiết âm thanh và sneaker cao cổ', base: '#342442', sleeve: '#473151', trim: '#e18aef', pants: '#352840', shoe: '#51405e' },
} as const;

export const HAIR_STYLES = {
  parted: 'Rẽ ngôi', fluffy: 'Bồng nhẹ', textured: 'Xoăn nhẹ', wavy: 'Gợn sóng', short: 'Tóc ngắn', neat: 'Chải gọn', messy: 'Tóc xù',
} as const;

export const HATS = {
  none: 'Không đội', beanie: 'Mũ len', cap: 'Mũ lưỡi trai', bucket: 'Mũ bucket', beret: 'Mũ beret', hood: 'Mũ trùm', headphones: 'Tai nghe RGB',
} as const;

export const HAIR_COLORS = {
  '#211c22': 'Đen', '#402b25': 'Nâu đậm', '#754339': 'Nâu hạt dẻ', '#ab6442': 'Nâu đồng', '#cd9d62': 'Vàng mật', '#a497b1': 'Bạc tím',
} as const;

export type OutfitId = keyof typeof OUTFITS;
export type HairStyleId = keyof typeof HAIR_STYLES;
export type HatId = keyof typeof HATS;

export interface AvatarStyle {
  outfit: OutfitId;
  hair: HairStyleId;
  hairColor: string;
  hat: HatId;
}

type PreviousAvatar = { hairStyle?: string; hairColor?: string; accessory?: string; style?: AvatarStyle };
const HAIR_COLOR_PATTERN = /^#[\da-f]{6}$/i;

function isKey<T extends object>(choices: T, value: unknown): value is Extract<keyof T, string> {
  return typeof value === 'string' && Object.hasOwn(choices, value);
}

export function parseAvatarStyle(value: unknown): AvatarStyle | null {
  if (!value || typeof value !== 'object') return null;
  const { outfit, hair, hairColor, hat } = value as Partial<AvatarStyle>;
  if (!isKey(OUTFITS, outfit) || !isKey(HAIR_STYLES, hair) || !isKey(HATS, hat)) return null;
  if (typeof hairColor !== 'string' || !HAIR_COLOR_PATTERN.test(hairColor)) return null;
  return { outfit, hair, hairColor: hairColor.toLowerCase(), hat };
}

export function getAvatarStyle(config: PreviousAvatar | null | undefined): AvatarStyle {
  return parseAvatarStyle(config?.style) ?? {
    outfit: 'original',
    hair: isKey(HAIR_STYLES, config?.hairStyle) ? config.hairStyle : 'parted',
    hairColor: config?.hairColor && HAIR_COLOR_PATTERN.test(config.hairColor) ? config.hairColor.toLowerCase() : '#211c22',
    hat: config?.accessory === 'beanie' ? 'beanie' : 'none',
  };
}
