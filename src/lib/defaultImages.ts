import heroStorefrontImg from '../assets/images/hero_kdkmp_storefront_1798813437472.jpg';
import prodBerasImg from '../assets/images/prod_beras_sphp_1798813438736.jpg';
import prodLpgImg from '../assets/images/prod_lpg_melon_1798813436748.jpg';
import prodMinyakImg from '../assets/images/prod_minyak_goreng_1798813437329.jpg';
import prodTelurImg from '../assets/images/prod_telur_ayam_1798813437472.jpg';
import prodPupukImg from '../assets/images/prod_pupuk_tani_1798813437208.jpg';
import type {MartProduct} from './bridgeApi';

export const HERO_BANNER_IMAGE = heroStorefrontImg;

export interface ImagePreset {
  id: string;
  label: string;
  url: string;
}

export const PRODUCT_IMAGE_PRESETS: ImagePreset[] = [
  {id: 'beras', label: 'Beras', url: prodBerasImg},
  {id: 'lpg', label: 'Gas LPG 3kg', url: prodLpgImg},
  {id: 'minyak', label: 'Minyak Goreng', url: prodMinyakImg},
  {id: 'telur', label: 'Telur Ayam', url: prodTelurImg},
  {id: 'pupuk', label: 'Pupuk Pertanian', url: prodPupukImg},
];

export function getSmartDefaultProductImage(
  product: Pick<MartProduct, 'name' | 'sku' | 'category'>
): string {
  const text = `${product.name} ${product.sku} ${product.category}`.toLowerCase();
  if (/\b(beras|sphp|padi|gabah)\b/.test(text)) return prodBerasImg;
  if (/\b(lpg|elpiji|melon|gas)\b/.test(text)) return prodLpgImg;
  if (/\b(minyak|minyakita|goreng)\b/.test(text)) return prodMinyakImg;
  if (/\b(telur|telor|egg)\b/.test(text)) return prodTelurImg;
  if (/\b(pupuk|urea|npk|phonska|petroganik|organik|za)\b/.test(text)) return prodPupukImg;
  return '';
}

export type ResolvedPhotoSource = 'admin' | 'server' | 'preset' | 'none';

export interface ResolvedProductPhoto {
  url: string;
  source: ResolvedPhotoSource;
}

export function resolveProductPhoto(
  product: Pick<MartProduct, 'id' | 'sku' | 'name' | 'category' | 'photoUrl'>,
  overrides: Record<string, string>
): ResolvedProductPhoto {
  const byId = overrides[product.id];
  if (byId) return {url: byId, source: 'admin'};

  const bySku = product.sku ? overrides[product.sku] : undefined;
  if (bySku) return {url: bySku, source: 'admin'};

  if (product.photoUrl) return {url: product.photoUrl, source: 'server'};

  const smart = getSmartDefaultProductImage(product);
  if (smart) return {url: smart, source: 'preset'};

  return {url: '', source: 'none'};
}
