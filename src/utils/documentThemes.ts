import { DogRecord } from '../data/registryData';
import { BREED_IMAGES } from './breedImages';
import type {
  BreedDocumentTemplate,
  CertificateLayoutOffsets,
  DocumentFormatKind,
  DocumentTier,
  DynamicContentConfig,
} from './dynamicContent';
import { DEFAULT_CERTIFICATE_OFFSETS } from './dynamicContent';

export type { DocumentTier, DocumentFormatKind };

export interface TierThemePalette {
  id: DocumentTier;
  label: string;
  shortLabel: string;
  badgeText: string;
  // Paper certificate backdrop & border palette
  paperBgStart: string;
  paperBgMid: string;
  paperBgEnd: string;
  borderOuter: string;
  borderInner: string;
  borderAccent: string;
  inkPrimary: string;
  inkSecondary: string;
  inkMuted: string;
  accentText: string;
  accentLight: string;
  accentDark: string;
  cardBg: string;
  cardBorder: string;
  headerBgStart: string;
  headerBgEnd: string;
  headerText: string;
  headerSubtext: string;
  // PVC metallic palette
  pvcBgStart: string;
  pvcBgMid: string;
  pvcBgEnd: string;
  pvcBorder: string;
  pvcAccent: string;
  pvcText: string;
  pvcMuted: string;
  // UI Badge styling
  uiBadgeClass: string;
  uiCardRingClass: string;
}

export const TIER_THEMES: Record<DocumentTier, TierThemePalette> = {
  ORO: {
    id: 'ORO',
    label: 'Nivel Oro (Dorado)',
    shortLabel: 'ORO',
    badgeText: 'CERTIFICACIÓN NIVEL ORO',
    paperBgStart: '#FFFDF5',
    paperBgMid: '#F9EBC5',
    paperBgEnd: '#E7C873',
    borderOuter: '#9A7214',
    borderInner: '#D4AF37',
    borderAccent: '#FCE588',
    inkPrimary: '#1A1305',
    inkSecondary: '#5A410B',
    inkMuted: '#785E24',
    accentText: '#8C6209',
    accentLight: '#FFE885',
    accentDark: '#6B4907',
    cardBg: 'rgba(255, 252, 240, 0.86)',
    cardBorder: '#D4AF37',
    headerBgStart: '#181206',
    headerBgEnd: '#2F220A',
    headerText: '#FFE885',
    headerSubtext: '#E6C260',
    pvcBgStart: '#1C1406',
    pvcBgMid: '#36270B',
    pvcBgEnd: '#140E04',
    pvcBorder: '#E7C254',
    pvcAccent: '#FFE885',
    pvcText: '#FFF8DF',
    pvcMuted: '#DFC78B',
    uiBadgeClass: 'bg-gradient-to-r from-[#8C6209] via-[#D4AF37] to-[#FFE885] text-black border-[#FFE885]',
    uiCardRingClass: 'border-[#D4AF37] shadow-[0_0_40px_rgba(212,175,55,0.28)]',
  },
  PLATA: {
    id: 'PLATA',
    label: 'Nivel Plata (Plateado)',
    shortLabel: 'PLATA',
    badgeText: 'CERTIFICACIÓN NIVEL PLATA',
    paperBgStart: '#FFFFFF',
    paperBgMid: '#E9EEF4',
    paperBgEnd: '#C8D3DF',
    borderOuter: '#475569',
    borderInner: '#94A3B8',
    borderAccent: '#E2E8F0',
    inkPrimary: '#0F172A',
    inkSecondary: '#334155',
    inkMuted: '#64748B',
    accentText: '#334155',
    accentLight: '#F1F5F9',
    accentDark: '#1E293B',
    cardBg: 'rgba(255, 255, 255, 0.88)',
    cardBorder: '#94A3B8',
    headerBgStart: '#1E293B',
    headerBgEnd: '#334155',
    headerText: '#F8FAFC',
    headerSubtext: '#CBD5E1',
    pvcBgStart: '#1B222C',
    pvcBgMid: '#3B4758',
    pvcBgEnd: '#121820',
    pvcBorder: '#CBD5E1',
    pvcAccent: '#F1F5F9',
    pvcText: '#F8FAFC',
    pvcMuted: '#CBD5E1',
    uiBadgeClass: 'bg-gradient-to-r from-[#64748B] via-[#CBD5E1] to-[#F8FAFC] text-slate-950 border-slate-200',
    uiCardRingClass: 'border-slate-300 shadow-[0_0_40px_rgba(148,163,184,0.28)]',
  },
  BRONCE: {
    id: 'BRONCE',
    label: 'Nivel Bronce (Cobrizo)',
    shortLabel: 'BRONCE',
    badgeText: 'CERTIFICACIÓN NIVEL BRONCE',
    paperBgStart: '#FFF9F4',
    paperBgMid: '#F1DAC6',
    paperBgEnd: '#D4A57B',
    borderOuter: '#6D3710',
    borderInner: '#B86E35',
    borderAccent: '#ECC39D',
    inkPrimary: '#241206',
    inkSecondary: '#663412',
    inkMuted: '#874D24',
    accentText: '#7C3E14',
    accentLight: '#F6D3B3',
    accentDark: '#52280A',
    cardBg: 'rgba(255, 248, 241, 0.86)',
    cardBorder: '#C07A42',
    headerBgStart: '#231207',
    headerBgEnd: '#46250E',
    headerText: '#F7D2AE',
    headerSubtext: '#DEA471',
    pvcBgStart: '#241308',
    pvcBgMid: '#4A2812',
    pvcBgEnd: '#170B04',
    pvcBorder: '#D48A4D',
    pvcAccent: '#F7CCA3',
    pvcText: '#FFF3E8',
    pvcMuted: '#DEB38E',
    uiBadgeClass: 'bg-gradient-to-r from-[#7C3E14] via-[#CD7F32] to-[#F3C59B] text-black border-[#F3C59B]',
    uiCardRingClass: 'border-[#CD7F32] shadow-[0_0_40px_rgba(205,127,50,0.28)]',
  },
};

export const INBR_ALL_BREEDS: string[] = [
  'Exotic Bull',
  'American Bully',
  'American Bully XL',
  'Nano Bull',
  'Bulldog Francés',
  'Bulldog Inglés',
  'Cane Corso Italiano',
  'Pastor Alemán',
  'Pastor Belga Malinois',
  'American Pit Bull Terrier (APBT)',
  'Doberman Pinscher',
  'Rottweiler',
  'Spitz Alemán',
  'Shar Pei',
  'Chihuahua',
  'Pug',
  'Boxer',
  'Boston Terrier',
  'Akita',
  'Husky Siberiano',
  'Dachshund',
  'French Poodle',
  'Schnauzer',
  'Shih Tzu',
  'Golden Retriever',
  'Yorkshire Terrier',
  'Dogo Argentino',
];

export function normalizeBreedTemplateKey(breed?: string | null): string {
  const clean = (breed || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toUpperCase()
    .replace(/[^A-Z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '');
  if (!clean || clean === 'SIN_ESPECIFICAR' || clean === 'TODAS' || clean === 'GLOBAL') {
    return 'GLOBAL';
  }
  if (clean.includes('FRENCH_BULLDOG') || clean.includes('BULLDOG_FRANCES')) return 'BULLDOG_FRANCES';
  if (clean.includes('ENGLISH_BULLDOG') || clean.includes('BULLDOG_INGLES')) return 'BULLDOG_INGLES';
  if (clean.includes('EXOTIC')) return 'EXOTIC_BULL';
  if (clean.includes('NANO')) return 'NANO_BULL';
  if (clean.includes('BULLY') && clean.includes('XL')) return 'AMERICAN_BULLY_XL';
  if (clean.includes('BULLY')) return 'AMERICAN_BULLY';
  if (clean.includes('PIT_BULL') || clean.includes('APBT')) return 'AMERICAN_PIT_BULL_TERRIER_APBT';
  if (clean.includes('POMERAN') || clean.includes('SPITZ')) return 'SPITZ_ALEMAN';
  return clean;
}

export function resolveDogLevel(dog?: Partial<DogRecord> | null): DocumentTier {
  if (!dog) return 'ORO';

  const rawExplicit =
    dog.level ||
    dog.extraFields?.NIVEL ||
    dog.extraFields?.LEVEL ||
    dog.extraFields?.CATEGORIA ||
    dog.extraFields?.PAQUETE ||
    '';
  const explicitUpper = String(rawExplicit).toUpperCase().trim();
  if (explicitUpper.includes('ORO') || explicitUpper.includes('GOLD')) return 'ORO';
  if (explicitUpper.includes('PLATA') || explicitUpper.includes('SILVER')) return 'PLATA';
  if (explicitUpper.includes('BRONCE') || explicitUpper.includes('BRONZE')) return 'BRONCE';

  const titlesText = Array.isArray(dog.titles) ? dog.titles.join(' ').toUpperCase() : '';
  const sourceText = `${dog.sourceTable || ''} ${dog.variety || ''} ${dog.tableCategory || ''}`.toUpperCase();
  const regUpper = (dog.regNumber || '').toUpperCase().trim();
  const pts = Number(dog.points || 0);

  if (
    titlesText.includes('ORO') ||
    titlesText.includes('GOLD') ||
    titlesText.includes('GR CH') ||
    titlesText.includes('SUPREME') ||
    sourceText.includes('ORO') ||
    sourceText.includes('EDICION_ESPECIAL') ||
    sourceText.includes('EDICIÓN ESPECIAL') ||
    dog.status === 'CHAMPION' ||
    pts >= 100
  ) {
    return 'ORO';
  }

  if (
    titlesText.includes('PLATA') ||
    titlesText.includes('SILVER') ||
    sourceText.includes('PLATA') ||
    sourceText.includes('PERMANENTE') ||
    sourceText.includes('HOMOLOG') ||
    pts >= 30 ||
    /^B\d/.test(regUpper)
  ) {
    // Note: Sasha (B10343) carries explicit ORO via preset; other B* default cleanly unless explicit level is set
    return 'PLATA';
  }

  if (
    titlesText.includes('BRONCE') ||
    titlesText.includes('BRONZE') ||
    sourceText.includes('BRONCE') ||
    sourceText.includes('CAMADA') ||
    /^F1/i.test(regUpper) ||
    /^C\d/i.test(regUpper)
  ) {
    return 'BRONCE';
  }

  return 'ORO';
}

export function resolveDocumentBackground(
  content: DynamicContentConfig,
  breed: string | undefined | null,
  tier: DocumentTier,
  format: DocumentFormatKind
): string {
  const breedKey = normalizeBreedTemplateKey(breed);
  const breedTpl: BreedDocumentTemplate | undefined =
    breedKey !== 'GLOBAL' ? content.breedTemplates?.[breedKey] : undefined;

  // 1. Breed + Tier + Format
  const breedTierBg = breedTpl?.backgrounds?.[tier]?.[format];
  if (breedTierBg) return breedTierBg;

  // 2. Global Tier + Format
  const globalTierBg = content.tierBackgrounds?.[tier]?.[format];
  if (globalTierBg) return globalTierBg;

  // 3. Legacy single-URL fields (only when tier is not overriding or user explicitly set them without tier split)
  if (format === 'front' && content.certificateBackgroundUrl) return content.certificateBackgroundUrl;
  if (format === 'back' && content.certBackBackgroundUrl) return content.certBackBackgroundUrl;
  if (format === 'pvc' && content.pvcBackgroundUrl) return content.pvcBackgroundUrl;
  if (format === 'litter' && content.litterBackgroundUrl) return content.litterBackgroundUrl;

  return '';
}

export function resolveBreedOffsets(
  content: DynamicContentConfig,
  breed?: string | null
): CertificateLayoutOffsets {
  const breedKey = normalizeBreedTemplateKey(breed);
  const breedOffsets =
    breedKey !== 'GLOBAL' ? content.breedTemplates?.[breedKey]?.offsets : undefined;
  return {
    ...DEFAULT_CERTIFICATE_OFFSETS,
    ...(content.certificateOffsets || {}),
    ...(breedOffsets || {}),
  };
}

/**
 * Exact SASHA (B10343) flagship specimen + 14 Peru Genogram ancestors
 */
export const SASHA_SPECIMEN_PRESET: DogRecord = {
  regNumber: 'B10343',
  microchip: 'PER-00007176999',
  name: 'SASHA',
  breed: 'Exotic Bull',
  variety: 'Exotic Standard',
  gender: 'Hembra',
  dob: '12/11/2024',
  color: 'Blue Tricolor Merle',
  owner: 'Carlos Gerardo Calva Calva',
  breeder: 'Carlos Calva',
  country: 'Perú',
  sire: 'HAZZAN',
  sireReg: 'PER-00000605',
  dam: 'MOLY',
  damReg: 'PER-MOLY-01',
  dna: 'XXX',
  level: 'ORO',
  points: 120,
  titles: ['REGISTRO OFICIAL', 'NIVEL ORO'],
  imageUrl: BREED_IMAGES.exoticBull,
  status: 'ACTIVE_VALIDATED',
  sourceTable: 'Registros Perú',
  tableCategory: 'OFICIAL',
  genogram: {
    sire: {
      name: 'HAZZAN',
      reg: 'PER-00000605',
      titles: ['EXOTIC BULL'],
      sire: {
        name: 'TABU KENNEL MR',
        reg: 'INBR-PER-GEN2-01',
        titles: [],
        sire: 'BAPE INTERSTATE',
        dam: 'JB LEMON HAZE',
      },
      dam: {
        name: 'TABU KENNEL TAZMY',
        reg: 'INBR-PER-GEN2-02',
        titles: [],
        sire: 'DEVIL TAZMARIA',
        dam: 'MULA MUSCLEBULLZ',
      },
    },
    dam: {
      name: 'MOLY',
      reg: 'PER-MOLY-01',
      titles: ['EXOTIC BULL'],
      sire: {
        name: 'MUSTANG RODRIGO BULLS',
        reg: 'INBR-PER-GEN2-03',
        titles: [],
        sire: 'EQUILIBRIO BUGATTI',
        dam: 'COCA BULLS SOSHI',
      },
      dam: {
        name: 'SUNAMI RODRIGO BULLS',
        reg: 'INBR-PER-GEN2-04',
        titles: [],
        sire: 'BAMBU KENNEL BILLS',
        dam: 'CHA CHA',
      },
    },
  },
};

export const SASHA_GENOGRAM_RECORDS: DogRecord[] = [
  SASHA_SPECIMEN_PRESET,
  {
    regNumber: 'PER-00000605',
    storageKey: 'GENOREF-SASHA-HAZZAN',
    isGenogramRef: true,
    tableCategory: 'GENOGRAMA',
    sourceTable: 'Genograma Perú',
    microchip: 'PER-00000605',
    name: 'HAZZAN',
    breed: 'Exotic Bull',
    variety: 'Base Genograma',
    gender: 'Macho',
    dob: 'SIN FECHA',
    color: 'Lilac and White',
    owner: 'David Vargas Donayr',
    breeder: 'Tabu Kennel',
    country: 'Perú',
    sire: 'TABU KENNEL MR',
    sireReg: '—',
    dam: 'TABU KENNEL TAZMY',
    damReg: '—',
    dna: 'XXX',
    points: 0,
    titles: ['SASHA PERU GENO'],
    imageUrl: BREED_IMAGES.exoticBull,
    status: 'ACTIVE_VALIDATED',
  },
  {
    regNumber: 'PER-MOLY-01',
    storageKey: 'GENOREF-SASHA-MOLY',
    isGenogramRef: true,
    tableCategory: 'GENOGRAMA',
    sourceTable: 'Genograma Perú',
    microchip: 'XXX',
    name: 'MOLY',
    breed: 'Exotic Bull',
    variety: 'Base Genograma',
    gender: 'Hembra',
    dob: 'SIN FECHA',
    color: 'Tricolor Merle',
    owner: 'Carlos Calva',
    breeder: 'Rodrigo Bulls',
    country: 'Perú',
    sire: 'MUSTANG RODRIGO BULLS',
    sireReg: '—',
    dam: 'SUNAMI RODRIGO BULLS',
    damReg: '—',
    dna: 'XXX',
    points: 0,
    titles: ['SASHA PERU GENO'],
    imageUrl: BREED_IMAGES.exoticBull,
    status: 'ACTIVE_VALIDATED',
  },
  {
    regNumber: '',
    storageKey: 'GENOREF-SASHA-TABUMR',
    isGenogramRef: true,
    tableCategory: 'GENOGRAMA',
    sourceTable: 'Genograma Perú',
    microchip: 'XXX',
    name: 'TABU KENNEL MR',
    breed: 'Exotic Bull',
    variety: 'Base Genograma',
    gender: 'Macho',
    dob: 'SIN FECHA',
    color: 'Exotic Standard',
    owner: 'Tabu Kennel',
    breeder: 'Tabu Kennel',
    country: 'Perú',
    sire: 'BAPE INTERSTATE',
    sireReg: '—',
    dam: 'JB LEMON HAZE',
    damReg: '—',
    points: 0,
    titles: ['SASHA PERU GENO'],
    imageUrl: BREED_IMAGES.exoticBull,
    status: 'ACTIVE_VALIDATED',
  },
  {
    regNumber: '',
    storageKey: 'GENOREF-SASHA-TABUTAZMY',
    isGenogramRef: true,
    tableCategory: 'GENOGRAMA',
    sourceTable: 'Genograma Perú',
    microchip: 'XXX',
    name: 'TABU KENNEL TAZMY',
    breed: 'Exotic Bull',
    variety: 'Base Genograma',
    gender: 'Hembra',
    dob: 'SIN FECHA',
    color: 'Exotic Standard',
    owner: 'Tabu Kennel',
    breeder: 'Tabu Kennel',
    country: 'Perú',
    sire: 'DEVIL TAZMARIA',
    sireReg: '—',
    dam: 'MULA MUSCLEBULLZ',
    damReg: '—',
    points: 0,
    titles: ['SASHA PERU GENO'],
    imageUrl: BREED_IMAGES.exoticBull,
    status: 'ACTIVE_VALIDATED',
  },
  {
    regNumber: '',
    storageKey: 'GENOREF-SASHA-MUSTANG',
    isGenogramRef: true,
    tableCategory: 'GENOGRAMA',
    sourceTable: 'Genograma Perú',
    microchip: 'XXX',
    name: 'MUSTANG RODRIGO BULLS',
    breed: 'Exotic Bull',
    variety: 'Base Genograma',
    gender: 'Macho',
    dob: 'SIN FECHA',
    color: 'Exotic Standard',
    owner: 'Rodrigo Bulls',
    breeder: 'Rodrigo Bulls',
    country: 'Perú',
    sire: 'EQUILIBRIO BUGATTI',
    sireReg: '—',
    dam: 'COCA BULLS SOSHI',
    damReg: '—',
    points: 0,
    titles: ['SASHA PERU GENO'],
    imageUrl: BREED_IMAGES.exoticBull,
    status: 'ACTIVE_VALIDATED',
  },
  {
    regNumber: '',
    storageKey: 'GENOREF-SASHA-SUNAMI',
    isGenogramRef: true,
    tableCategory: 'GENOGRAMA',
    sourceTable: 'Genograma Perú',
    microchip: 'XXX',
    name: 'SUNAMI RODRIGO BULLS',
    breed: 'Exotic Bull',
    variety: 'Base Genograma',
    gender: 'Hembra',
    dob: 'SIN FECHA',
    color: 'Exotic Standard',
    owner: 'Rodrigo Bulls',
    breeder: 'Rodrigo Bulls',
    country: 'Perú',
    sire: 'BAMBU KENNEL BILLS',
    sireReg: '—',
    dam: 'CHA CHA',
    damReg: '—',
    points: 0,
    titles: ['SASHA PERU GENO'],
    imageUrl: BREED_IMAGES.exoticBull,
    status: 'ACTIVE_VALIDATED',
  },
  ...[
    { name: 'BAPE INTERSTATE', gender: 'Macho' as const },
    { name: 'JB LEMON HAZE', gender: 'Hembra' as const },
    { name: 'DEVIL TAZMARIA', gender: 'Macho' as const },
    { name: 'MULA MUSCLEBULLZ', gender: 'Hembra' as const },
    { name: 'EQUILIBRIO BUGATTI', gender: 'Macho' as const },
    { name: 'COCA BULLS SOSHI', gender: 'Hembra' as const },
    { name: 'BAMBU KENNEL BILLS', gender: 'Macho' as const },
    { name: 'CHA CHA', gender: 'Hembra' as const },
  ].map((g3, i) => ({
    regNumber: '',
    storageKey: `GENOREF-SASHA-G3-${i}`,
    isGenogramRef: true,
    tableCategory: 'GENOGRAMA' as const,
    sourceTable: 'Genograma Perú',
    microchip: 'XXX',
    name: g3.name,
    breed: 'Exotic Bull',
    variety: 'Base Genograma',
    gender: g3.gender,
    dob: 'SIN FECHA',
    color: 'Exotic Standard',
    owner: 'Linaje Certificado INBR',
    breeder: 'Linaje Certificado INBR',
    country: 'Perú',
    sire: 'SIN REGISTRO',
    sireReg: '—',
    dam: 'SIN REGISTRO',
    damReg: '—',
    points: 0,
    titles: ['SASHA PERU GENO'],
    imageUrl: BREED_IMAGES.exoticBull,
    status: 'ACTIVE_VALIDATED' as const,
  })),
];
