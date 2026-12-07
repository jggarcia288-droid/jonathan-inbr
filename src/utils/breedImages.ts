import americanBullyImg from '../assets/images/american_bully_breed_1795757734284.jpg';
import exoticBullImg from '../assets/images/exotic_bull_breed_1795757734201.jpg';
import frenchBulldogImg from '../assets/images/french_bulldog_breed_1795757735140.jpg';
import englishBulldogImg from '../assets/images/english_bulldog_breed_1795757735186.jpg';
import caneCorsoImg from '../assets/images/cane_corso_breed_1795757736072.jpg';
import pastorBelgaMalinoisImg from '../assets/images/pastor_belga_malinois_1795757736600.jpg';
import pastorAlemanImg from '../assets/images/pastor_aleman_breed_1795757736441.jpg';
import dobermanImg from '../assets/images/doberman_pinscher_breed_1795757737198.jpg';
import rottweilerImg from '../assets/images/rottweiler_breed_1795757738221.jpg';
import apbtImg from '../assets/images/american_pitbull_terrier_1795757739252.jpg';
import nanoBullImg from '../assets/images/nano_bull_special_1795757766482.jpg';
import heroBannerImg from '../assets/images/inbr_hero_banner_1795757740124.jpg';

export const BREED_IMAGES = {
  americanBully: americanBullyImg,
  exoticBull: exoticBullImg,
  frenchBulldog: frenchBulldogImg,
  englishBulldog: englishBulldogImg,
  caneCorso: caneCorsoImg,
  pastorBelgaMalinois: pastorBelgaMalinoisImg,
  pastorAleman: pastorAlemanImg,
  doberman: dobermanImg,
  rottweiler: rottweilerImg,
  apbt: apbtImg,
  nanoBull: nanoBullImg,
  heroBanner: heroBannerImg,
} as const;

const REG_PREFIX_BREED_MAP: Array<[RegExp, string]> = [
  [/^SH(?:\d|[-_\s]+[A-Z0-9])/i, 'Shar Pei'],
  [/^(?:BF|FB)(?:\d|[-_\s]+[A-Z0-9])/i, 'Bulldog Francés'],
  [/^BI(?:\d|[-_\s]+[A-Z0-9])/i, 'Bulldog Inglés'],
  [/^PA(?:\d|[-_\s]+[A-Z0-9])/i, 'Pastor Alemán'],
  [/^(?:PBM|BM|PB)(?:\d|[-_\s]+[A-Z0-9])/i, 'Pastor Belga Malinois'],
  [/^(?:POB|PM)(?:\d|[-_\s]+[A-Z0-9])/i, 'Spitz Alemán'],
  [/^CC(?:\d|[-_\s]+[A-Z0-9])/i, 'Cane Corso Italiano'],
  [/^DB(?:\d|[-_\s]+[A-Z0-9])/i, 'Doberman Pinscher'],
  [/^(?:RW|RT)(?:\d|[-_\s]+[A-Z0-9])/i, 'Rottweiler'],
  [/^(?:AP|PT)(?:\d|[-_\s]+[A-Z0-9])/i, 'American Pit Bull Terrier (APBT)'],
  [/^NB(?:\d|[-_\s]+[A-Z0-9])/i, 'Nano Bull'],
  [/^(?:EB|EX)(?:\d|[-_\s]+[A-Z0-9])/i, 'Exotic Bull'],
  [/^AB(?:\d|[-_\s]+[A-Z0-9])/i, 'American Bully'],
  [/^XL(?:\d|[-_\s]+[A-Z0-9])/i, 'American Bully XL'],
  [/^CH(?:\d|[-_\s]+[A-Z0-9])/i, 'Chihuahua'],
  [/^PG(?:\d|[-_\s]+[A-Z0-9])/i, 'Pug'],
  [/^BX(?:\d|[-_\s]+[A-Z0-9])/i, 'Boxer'],
  [/^BT(?:\d|[-_\s]+[A-Z0-9])/i, 'Boston Terrier'],
  [/^AK(?:\d|[-_\s]+[A-Z0-9])/i, 'Akita'],
  [/^HK(?:\d|[-_\s]+[A-Z0-9])/i, 'Husky Siberiano'],
];

export function inferBreedFromRegNumber(regNumber?: string | null): string | null {
  if (!regNumber) return null;
  const cleaned = regNumber
    .replace(/\*/g, '')
    .trim()
    .toUpperCase()
    .replace(/^(?:INBR|REG)[-_\s:]*/i, '')
    .trim();
  if (!cleaned) return null;

  for (const [pattern, breed] of REG_PREFIX_BREED_MAP) {
    if (pattern.test(cleaned)) {
      return breed;
    }
  }
  return null;
}

export function inferBreedFromSheetName(sheetName?: string | null): string | null {
  if (!sheetName) return null;
  const s = sheetName
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .trim();
  if (!s || /^(hoja|sheet|datos|base|registro|registros|inbr|export|tabla)/.test(s)) {
    return null;
  }
  if (s.includes('shar pei') || s.includes('sharpei')) return 'Shar Pei';
  if (s.includes('frances') || s.includes('french')) return 'Bulldog Francés';
  if (s.includes('ingles') || s.includes('english')) return 'Bulldog Inglés';
  if (s.includes('pastor aleman') || s.includes('german shepherd')) return 'Pastor Alemán';
  if (s.includes('malinois') || s.includes('mallinois') || s.includes('pastor belga')) return 'Pastor Belga Malinois';
  if (s.includes('spitz') || s.includes('pomeran')) return 'Spitz Alemán';
  if (s.includes('dachshund') || s.includes('salchicha')) return 'Dachshund';
  if (s.includes('cane corso')) return 'Cane Corso Italiano';
  if (s.includes('doberman')) return 'Doberman Pinscher';
  if (s.includes('rottweiler')) return 'Rottweiler';
  if (s.includes('pit bull') || s.includes('pitbull') || s.includes('apbt')) return 'American Pit Bull Terrier (APBT)';
  if (s.includes('nano bull')) return 'Nano Bull';
  if (s.includes('exotic')) return 'Exotic Bull';
  if (s.includes('american bully') || s === 'bully') return 'American Bully';
  if (s.includes('chihuahua')) return 'Chihuahua';
  if (s.includes('pug')) return 'Pug';
  if (s.includes('poodle') || s.includes('caniche')) return 'French Poodle';
  if (s.includes('schnauzer')) return 'Schnauzer';
  if (s.includes('shih tzu') || s.includes('shihtzu')) return 'Shih Tzu';
  if (s.includes('golden')) return 'Golden Retriever';
  if (s.includes('yorkshire')) return 'Yorkshire Terrier';
  if (s.includes('boxer')) return 'Boxer';
  if (s.includes('dogo argentino')) return 'Dogo Argentino';
  return null;
}

export function resolveOfficialBreed(
  regNumber?: string | null,
  rawBreed?: string | null,
  sheetName?: string | null
): string {
  const cleanedRaw = (rawBreed || '').replace(/\s+/g, ' ').trim();
  const upperRaw = cleanedRaw.toUpperCase();
  const isMissingRaw =
    !cleanedRaw ||
    upperRaw === 'SIN ESPECIFICAR' ||
    upperRaw === 'N/A' ||
    upperRaw === 'XXX' ||
    upperRaw === 'NO ESPECIFICADA' ||
    upperRaw === '-';

  const prefixBreed = inferBreedFromRegNumber(regNumber);
  if (prefixBreed) {
    const rawLooksWrongDefault =
      upperRaw === 'AMERICAN BULLY' || upperRaw === 'EXOTIC BULL';
    const prefixIsBully =
      prefixBreed.startsWith('American Bully') ||
      prefixBreed === 'Exotic Bull' ||
      prefixBreed === 'Nano Bull';
    if (isMissingRaw || (rawLooksWrongDefault && !prefixIsBully)) {
      return prefixBreed;
    }
    return cleanedRaw;
  }

  if (!isMissingRaw) {
    return cleanedRaw;
  }

  const sheetBreed = inferBreedFromSheetName(sheetName);
  if (sheetBreed) {
    return sheetBreed;
  }

  return 'SIN ESPECIFICAR';
}

export function getBreedImageByIdOrName(idOrName: string, regNumber?: string): string {
  const resolved = resolveOfficialBreed(regNumber, idOrName);
  const s = (resolved || idOrName || '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '');

  if (s.includes('pastor-aleman') || s.includes('pastor aleman') || s.includes('german shepherd')) {
    return BREED_IMAGES.pastorAleman;
  }
  if (s.includes('malinois') || s.includes('pastor-belga') || s.includes('pastor belga')) {
    return BREED_IMAGES.pastorBelgaMalinois;
  }
  if (s.includes('french') || s.includes('frances') || s.includes('bulldog franc')) {
    return BREED_IMAGES.frenchBulldog;
  }
  if (s.includes('english') || s.includes('ingles') || s.includes('bulldog ingl')) {
    return BREED_IMAGES.englishBulldog;
  }
  if (s.includes('cane-corso') || s.includes('cane corso')) {
    return BREED_IMAGES.caneCorso;
  }
  if (s.includes('doberman')) {
    return BREED_IMAGES.doberman;
  }
  if (s.includes('rottweiler')) {
    return BREED_IMAGES.rottweiler;
  }
  if (s.includes('pit') || s.includes('apbt')) {
    return BREED_IMAGES.apbt;
  }
  if (s.includes('nano')) {
    return BREED_IMAGES.nanoBull;
  }
  if (s.includes('exotic')) {
    return BREED_IMAGES.exoticBull;
  }
  if (s.includes('bully')) {
    return BREED_IMAGES.americanBully;
  }
  return '/logo-inbr.jpg';
}

export function isLegacyStockUrl(url?: string): boolean {
  if (!url) return true;
  return url.includes('images.unsplash.com');
}

const DEFAULT_BREED_STOCK_URLS = new Set<string>(Object.values(BREED_IMAGES));

export function hasRealSpecimenPhoto(url?: string | null): boolean {
  if (!url) return false;
  const trimmed = String(url).trim();
  if (!trimmed || trimmed === '/logo-inbr.jpg' || trimmed.includes('default-dog')) {
    return false;
  }
  if (isLegacyStockUrl(trimmed)) return false;
  if (DEFAULT_BREED_STOCK_URLS.has(trimmed)) return false;
  return true;
}
