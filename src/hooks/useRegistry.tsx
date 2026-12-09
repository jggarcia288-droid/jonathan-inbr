import React, { createContext, useContext, useState, useEffect, useCallback, useMemo } from 'react';
import { BREEDERS_DIRECTORY, DogRecord } from '../data/registryData';
import { supabase, SupabasePerro, searchDogInSupabase as libSearchDog } from '../lib/supabase';
import { getBreedImageByIdOrName, hasRealSpecimenPhoto, isLegacyStockUrl, resolveOfficialBreed } from '../utils/breedImages';
import { SASHA_GENOGRAM_RECORDS } from '../utils/documentThemes';

export { supabase };

export interface RegistryContextType {
  dogs: DogRecord[];
  genogramDogs: DogRecord[];
  allPedigreeDogs: DogRecord[];
  breeders: typeof BREEDERS_DIRECTORY;
  isLoadingSupabase: boolean;
  supabaseConnected: boolean;
  supabaseTotalCount: number;
  addDogsFromExcel: (newDogs: DogRecord[]) => Promise<{ count: number; supabaseSaved: number; errorMessage?: string }>;
  addBreedersFromExcel: (newBreeders: any[]) => { count: number };
  updateDogRecord: (regNumber: string, patch: Partial<DogRecord>) => Promise<{ success: boolean; error?: string }>;
  deleteDogRecord: (regNumber: string) => Promise<{ success: boolean; error?: string }>;
  cleanupTempFolios: () => Promise<{ success: boolean; deletedCount?: number; error?: string }>;
  clearAllDogs: () => Promise<{ success: boolean; error?: string }>;
  resetToDefaults: () => void;
  findDogByQuery: (query: string, options?: { includeGenogramRefs?: boolean }) => DogRecord | undefined;
  searchDogOnlineAndOffline: (query: string) => Promise<DogRecord | undefined>;
  crossReferenceDog: (dog: DogRecord) => DogRecord;
  totalCustomRecords: number;
  refreshFromSupabase: () => Promise<void>;
}

export const RegistryContext = createContext<RegistryContextType | undefined>(undefined);

const LOCAL_STORAGE_DOGS_KEY = 'inbr_registry_cache_v4';
const LEGACY_STORAGE_DOGS_KEYS = ['inbr_registry_cache_v3', 'inbr_custom_dogs_v2', 'inbr_custom_dogs', 'inbr_excel_dogs', 'inbr_dogs'];
const LOCAL_STORAGE_BREEDERS_KEY = 'inbr_custom_breeders_v2';

import { 
  buildEightGenPedigree,
  createAncestorLookup, 
  isPlaceholderAncestor, 
  normalizePedigreeAlnum, 
  normalizePedigreeText,
  isCamadaPuppyRecord 
} from '../utils/pedigreeResolver';

function hasRealMicrochip(chip?: string | null): boolean {
  if (!chip) return false;
  const c = chip.trim().toUpperCase();
  if (!c || c === 'XXX' || c === 'N/A' || c === 'NO' || c === 'NONE' || c === 'SIN CHIP' || c.startsWith('INBR-CHIP-')) {
    return false;
  }
  return c.replace(/\D/g, '').length >= 6;
}

function toStrictIsoDate(val?: string | null): string | null {
  if (!val) return null;
  const trimmed = String(val).trim();
  if (/^\d{4}-\d{2}-\d{2}$/.test(trimmed)) return trimmed;
  const isoPrefix = trimmed.match(/^(\d{4}-\d{2}-\d{2})T/);
  if (isoPrefix) return isoPrefix[1];
  return null;
}

function deterministicGenogramKey(d: Partial<DogRecord>): string {
  const seed = [
    normalizePedigreeText(d.name),
    normalizePedigreeText(d.sire),
    normalizePedigreeText(d.dam),
    normalizePedigreeText(d.breed),
    normalizePedigreeText(d.color),
    normalizePedigreeText(d.country),
  ].join('|');
  let hash = 2166136261;
  for (let i = 0; i < seed.length; i++) {
    hash ^= seed.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  const hex = (hash >>> 0).toString(16).toUpperCase().padStart(8, '0');
  let hash2 = 5381;
  for (let i = 0; i < seed.length; i++) {
    hash2 = (Math.imul(hash2, 33) ^ seed.charCodeAt(i)) >>> 0;
  }
  const hex2 = hash2.toString(16).toUpperCase().padStart(8, '0').slice(0, 4);
  return `GENOREF-${hex}${hex2}`;
}

function getDogStorageMapKey(d: Partial<DogRecord>): string {
  const rawKey = (d.storageKey || d.regNumber || '').replace(/\*/g, '').trim();
  const alnum = normalizePedigreeAlnum(rawKey);
  if (alnum) return alnum;
  if (d.isGenogramRef) {
    return normalizePedigreeAlnum(deterministicGenogramKey(d));
  }
  return '';
}

interface PerroMetadataJson {
  variety?: string;
  breeder?: string;
  country?: string;
  sireReg?: string;
  damReg?: string;
  points?: number;
  titles?: string[];
  dobRaw?: string;
  dna?: string;
  level?: 'ORO' | 'PLATA' | 'BRONCE';
  isGenogramRef?: boolean;
  displayReg?: string;
  sourceTable?: string;
  tableCategory?: 'OFICIAL' | 'CAMADA' | 'EDICION_ESPECIAL' | 'GENOGRAMA';
  extraFields?: Record<string, string>;
  genogram?: DogRecord['genogram'];
}

function parsePerroMetadata(raw?: string | null): PerroMetadataJson {
  if (!raw || typeof raw !== 'string') return {};
  const trimmed = raw.trim();
  if (!trimmed.startsWith('{')) return {};
  try {
    const parsed = JSON.parse(trimmed);
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch {
    return {};
  }
}

function serializePerroMetadata(d: Partial<DogRecord>): string {
  const payload: PerroMetadataJson = {
    variety: d.variety && d.variety !== 'Standard' ? d.variety : undefined,
    breeder: d.breeder || undefined,
    country: d.country || undefined,
    sireReg: d.sireReg && d.sireReg !== '—' ? d.sireReg : undefined,
    damReg: d.damReg && d.damReg !== '—' ? d.damReg : undefined,
    points: typeof d.points === 'number' && Number.isFinite(d.points) ? d.points : undefined,
    titles: Array.isArray(d.titles) && d.titles.length > 0 ? d.titles : undefined,
    dobRaw: d.dob && !toStrictIsoDate(d.dob) && d.dob !== 'SIN FECHA' ? d.dob : undefined,
    dna: d.dna && d.dna !== 'XXX' ? d.dna : d.dna === 'XXX' ? 'XXX' : undefined,
    level: d.level || undefined,
    isGenogramRef: d.isGenogramRef ? true : undefined,
    displayReg: d.isGenogramRef && d.regNumber ? d.regNumber : undefined,
    sourceTable: d.sourceTable || undefined,
    tableCategory: d.tableCategory || undefined,
    extraFields: d.extraFields && Object.keys(d.extraFields).length > 0 ? d.extraFields : undefined,
    genogram: d.genogram,
  };
  return JSON.stringify(payload);
}

function mergeDogRecords(a: DogRecord, b: DogRecord): DogRecord {
  const score = (d: DogRecord) => {
    let s = 0;
    if (!d.isGenogramRef) s += 12;
    if (hasRealMicrochip(d.microchip)) s += 10;
    if (!isPlaceholderAncestor(d.sire)) s += 4;
    if (!isPlaceholderAncestor(d.dam)) s += 4;
    if (d.owner && d.owner !== 'Criadero Oficial INBR') s += 2;
    if (d.dob && d.dob !== 'SIN FECHA') s += 2;
    if (d.genogram?.sire?.name || d.genogram?.dam?.name) s += 5;
    if (d.regNumber && !d.regNumber.includes('*')) s += 1;
    return s;
  };
  const [primary, secondary] = score(b) > score(a) ? [b, a] : [a, b];
  return {
    ...primary,
    microchip: hasRealMicrochip(primary.microchip) ? primary.microchip : secondary.microchip,
    dob: primary.dob && primary.dob !== 'SIN FECHA' ? primary.dob : secondary.dob,
    variety: primary.variety && primary.variety !== 'Standard' ? primary.variety : secondary.variety,
    sire: !isPlaceholderAncestor(primary.sire) ? primary.sire : secondary.sire,
    sireReg: !isPlaceholderAncestor(primary.sireReg) && primary.sireReg !== '—' ? primary.sireReg : secondary.sireReg,
    dam: !isPlaceholderAncestor(primary.dam) ? primary.dam : secondary.dam,
    damReg: !isPlaceholderAncestor(primary.damReg) && primary.damReg !== '—' ? primary.damReg : secondary.damReg,
    owner: primary.owner && primary.owner !== 'Criadero Oficial INBR' ? primary.owner : secondary.owner,
    breeder: primary.breeder && primary.breeder !== 'Criadero Oficial INBR' ? primary.breeder : secondary.breeder,
    country: primary.country || secondary.country,
    sourceTable: primary.sourceTable || secondary.sourceTable,
    tableCategory: primary.tableCategory || secondary.tableCategory,
    color: primary.color && primary.color !== 'Estándar Oficial' && primary.color !== 'SIN ESPECIFICAR' ? primary.color : secondary.color,
    points: primary.points > 0 ? primary.points : secondary.points,
    titles: primary.titles && primary.titles.length > 0 ? primary.titles : secondary.titles,
    dna: primary.dna && primary.dna !== 'XXX' ? primary.dna : secondary.dna || primary.dna,
    level: primary.level || secondary.level,
    imageUrl: hasRealSpecimenPhoto(primary.imageUrl)
      ? primary.imageUrl
      : hasRealSpecimenPhoto(secondary.imageUrl)
      ? secondary.imageUrl
      : primary.imageUrl || secondary.imageUrl,
    extraFields:
      primary.extraFields || secondary.extraFields
        ? { ...(secondary.extraFields || {}), ...(primary.extraFields || {}) }
        : undefined,
    genogram: primary.genogram || secondary.genogram,
  };
}

function isSyntheticOrPlaceholderFolio(d: Partial<DogRecord>): boolean {
  if (d.isGenogramRef) return true;
  const reg = (d.storageKey || d.regNumber || '').replace(/\*/g, '').trim().toUpperCase();
  if (!reg) return true;
  if (/^(SIN-FOLIO-|INBR-EXCEL-|INBR-TMP-|GENOREF-|REG-)/.test(reg)) return true;
  if (/^(SI|NO|UKC|ABKC|AKC|FCI|AEKC|XXX|N\/A|PENDIENTE.*|EN\s*TRAMITE.*|SIN\s*FOLIO.*|POR\s*REGISTRAR|NINGUNO)$/.test(reg)) {
    return true;
  }
  return false;
}

/**
 * Merges duplicate synthetic records (SIN-FOLIO-*, GENOREF-*, INBR-EXCEL-*, INBR-TMP-*, placeholder folios)
 * into their matching official registered record whenever name + chip, name + owner, or name + parents match.
 */
function deduplicateDogList(list: DogRecord[]): DogRecord[] {
  const byRegKey = new Map<string, DogRecord>();
  for (const raw of list) {
    if (!raw) continue;
    const key = getDogStorageMapKey(raw);
    if (!key) continue;
    const existing = byRegKey.get(key);
    byRegKey.set(key, existing ? mergeDogRecords(existing, raw) : raw);
  }

  const dedupedByReg = Array.from(byRegKey.values());
  const officials: DogRecord[] = [];
  const synthetics: DogRecord[] = [];

  for (const d of dedupedByReg) {
    if (isSyntheticOrPlaceholderFolio(d)) {
      synthetics.push(d);
    } else {
      officials.push(d);
    }
  }

  const byNameOfficials = new Map<string, number[]>();

  const getChipDigits = (chip?: string) => (hasRealMicrochip(chip) ? (chip || '').replace(/\D/g, '') : '');
  const isGenericName = (nameAlnum: string) =>
    !nameAlnum || nameAlnum.startsWith('EJEMPLAR') || nameAlnum.startsWith('CACHORRO') || nameAlnum.startsWith('ANCESTRO');
  const isGenericOwner = (ownerAlnum: string) =>
    !ownerAlnum || ownerAlnum === 'CRIADEROOFICIALINBR' || ownerAlnum === 'XXX' || ownerAlnum === 'CRIADEROAFILIADOINBR';

  officials.forEach((d, idx) => {
    const n = normalizePedigreeAlnum(d.name);
    if (isGenericName(n)) return;
    if (!byNameOfficials.has(n)) byNameOfficials.set(n, []);
    byNameOfficials.get(n)!.push(idx);
  });

  const keptSynthetics: DogRecord[] = [];
  const synChipSeen = new Map<string, number>();

  for (const syn of synthetics) {
    const n = normalizePedigreeAlnum(syn.name);
    const chip = getChipDigits(syn.microchip);
    const o = normalizePedigreeAlnum(syn.owner);
    const s = !isPlaceholderAncestor(syn.sire) ? normalizePedigreeAlnum(syn.sire) : '';
    const m = !isPlaceholderAncestor(syn.dam) ? normalizePedigreeAlnum(syn.dam) : '';

    let matchedOfficialIdx: number | undefined;
    const cands = !isGenericName(n) ? byNameOfficials.get(n) : undefined;
    if (cands && cands.length > 0) {
      if (chip.length >= 8) {
        matchedOfficialIdx = cands.find((idx) => getChipDigits(officials[idx].microchip) === chip);
      }
      if (matchedOfficialIdx === undefined && !isGenericOwner(o)) {
        matchedOfficialIdx = cands.find((idx) => normalizePedigreeAlnum(officials[idx].owner) === o);
      }
      if (matchedOfficialIdx === undefined && (s || m)) {
        matchedOfficialIdx = cands.find((idx) => {
          const op = !isPlaceholderAncestor(officials[idx].sire) ? normalizePedigreeAlnum(officials[idx].sire) : '';
          const om = !isPlaceholderAncestor(officials[idx].dam) ? normalizePedigreeAlnum(officials[idx].dam) : '';
          const direct =
            (s && op && (op === s || op.includes(s) || s.includes(op))) ||
            (m && om && (om === m || om.includes(m) || m.includes(om)));
          const swapped =
            s && m && op && om &&
            (op === m || op.includes(m) || m.includes(op)) &&
            (om === s || om.includes(s) || s.includes(om));
          return Boolean(direct || swapped);
        });
      }
      if (
        matchedOfficialIdx === undefined &&
        cands.length === 1 &&
        (syn.name || '').trim().split(/\s+/).length >= 2
      ) {
        matchedOfficialIdx = cands[0];
      }
    }

    if (matchedOfficialIdx !== undefined) {
      officials[matchedOfficialIdx] = mergeDogRecords(officials[matchedOfficialIdx], syn);
      continue;
    }

    // Also deduplicate two synthetic entries that share the exact same name + real chip
    if (!isGenericName(n) && chip.length >= 8) {
      const sk = `${n}__${chip}`;
      const prevIdx = synChipSeen.get(sk);
      if (prevIdx !== undefined) {
        keptSynthetics[prevIdx] = mergeDogRecords(keptSynthetics[prevIdx], syn);
        continue;
      }
      synChipSeen.set(sk, keptSynthetics.length);
    }

    keptSynthetics.push(syn);
  }

  return [...officials, ...keptSynthetics];
}

// Helper to convert a Supabase 'perros' row into the application's DogRecord format
export function mapSupabaseToDogRecord(p: SupabasePerro): DogRecord {
  const isFemale = p.sexo?.toUpperCase().includes('HEMBRA') || p.sexo?.toUpperCase() === 'F';
  const rawStorageReg = (p.numero_registro || '').replace(/\*/g, '').replace(/\s+/g, ' ').trim();
  const meta = parsePerroMetadata(p.paquete_vendido);
  const isGenogramRef =
    Boolean(meta.isGenogramRef) ||
    (p.tipo_registro || '').toUpperCase() === 'GENOGRAMA_REF' ||
    /^GENOREF-/i.test(rawStorageReg);

  const regTrimmed = isGenogramRef
    ? (meta.displayReg || (/^GENOREF-/i.test(rawStorageReg) ? '' : rawStorageReg))
    : rawStorageReg;

  const resolvedBreed = resolveOfficialBreed(regTrimmed || rawStorageReg, p.raza);
  const storedPhoto = Array.isArray(p.fotos) && p.fotos.length > 0 ? p.fotos[0] : '';
  const photo = storedPhoto && !isLegacyStockUrl(storedPhoto)
    ? storedPhoto
    : getBreedImageByIdOrName(resolvedBreed, regTrimmed || rawStorageReg);

  const rawSire = (p.id_padre || '').replace(/\s+/g, ' ').trim();
  const rawDam = (p.id_madre || '').replace(/\s+/g, ' ').trim();
  const sireName = !isPlaceholderAncestor(rawSire) ? rawSire : 'SIN REGISTRO';
  const damName = !isPlaceholderAncestor(rawDam) ? rawDam : 'SIN REGISTRO';

  const isCamada =
    !isGenogramRef &&
    (/^(?:CA|CU|CPR|CGTB|CKM|CTRI|SBCC|C)\d/i.test(regTrimmed) ||
      Boolean(p.tipo_registro && p.tipo_registro.toUpperCase().includes('CAMADA')));

  // Relational distinction: Resolving conflict where puppy was erroneously named after sire
  let resolvedName = (p.nombre || 'EJEMPLAR INBR').replace(/\s+/g, ' ').trim();
  if (
    isCamada &&
    (resolvedName.toUpperCase() === sireName.toUpperCase() ||
     resolvedName.toUpperCase() === damName.toUpperCase() ||
     !resolvedName ||
     resolvedName.toUpperCase() === 'EJEMPLAR INBR')
  ) {
    resolvedName = `CACHORRO ${regTrimmed}`;
  } else if (
    isCamada &&
    resolvedName.toUpperCase() === sireName.toUpperCase() &&
    sireName !== 'SIN REGISTRO'
  ) {
    resolvedName = `CACHORRO ${regTrimmed}`;
  }

  // Owner distinction: The owner is NEVER the father or mother dog
  let resolvedOwner = (p.propietario_nombre || '').replace(/\s+/g, ' ').trim();
  if (
    !resolvedOwner ||
    resolvedOwner.toUpperCase() === 'XXX' ||
    resolvedOwner.toUpperCase() === sireName.toUpperCase() ||
    resolvedOwner.toUpperCase() === damName.toUpperCase() ||
    resolvedOwner.toUpperCase() === 'CRIADOR AFILIADO INBR'
  ) {
    resolvedOwner = 'Criadero Oficial INBR';
  }

  const extractParentReg = (val: string): string => {
    if (!val || val === 'SIN REGISTRO') return '—';
    const cleaned = val.replace(/\*/g, '').trim().toUpperCase();
    if (/^(?:INBR[-_\s]?)?(?:REG[-_A-Z0-9]+|[A-Z]{1,4}[-_\s]?\d{3,})$/i.test(cleaned)) {
      return cleaned;
    }
    const parenMatch = cleaned.match(/\(([A-Z]{1,4}[-_\s]?\d{3,}|REG[-_A-Z0-9]+)\)/i);
    if (parenMatch) {
      return parenMatch[1].replace(/\s+/g, '').toUpperCase();
    }
    return '—';
  };
  const cleanSireReg = meta.sireReg || extractParentReg(sireName);
  const cleanDamReg = meta.damReg || extractParentReg(damName);

  const cleanChip = hasRealMicrochip(p.chip)
    ? p.chip!.trim()
    : p.chip && p.chip.trim().toUpperCase() !== 'XXX'
      ? p.chip.trim()
      : 'SIN MICROCHIP';

  const resolvedCountry = meta.country || 'México';
  const isSpecialEdition =
    !isGenogramRef &&
    (meta.tableCategory === 'EDICION_ESPECIAL' ||
      Boolean(p.tipo_registro && p.tipo_registro.toUpperCase().includes('ESPECIAL')) ||
      /(edicion\s*especial|special\s*edition|ed\.?\s*esp)/i.test(meta.sourceTable || ''));
  const resolvedTableCategory: DogRecord['tableCategory'] = isGenogramRef
    ? 'GENOGRAMA'
    : isSpecialEdition
    ? 'EDICION_ESPECIAL'
    : isCamada || meta.tableCategory === 'CAMADA'
    ? 'CAMADA'
    : 'OFICIAL';
  const resolvedSourceTable =
    meta.sourceTable ||
    (resolvedTableCategory === 'GENOGRAMA'
      ? `Genograma ${resolvedCountry}`
      : resolvedTableCategory === 'CAMADA'
      ? `Camada ${resolvedCountry}`
      : resolvedTableCategory === 'EDICION_ESPECIAL'
      ? `Edición Especial ${resolvedCountry}`
      : `Registros ${resolvedCountry}`);

  const resolvedDob = p.fecha_nac || meta.dobRaw || 'SIN FECHA';
  const resolvedTitles =
    Array.isArray(meta.titles) && meta.titles.length > 0
      ? meta.titles
      : isGenogramRef
      ? ['REFERENCIA GENOGRAMA']
      : resolvedTableCategory === 'EDICION_ESPECIAL'
      ? ['EDICIÓN ESPECIAL INBR']
      : isCamada
      ? ['REGISTRO DE CAMADA']
      : ['REGISTRO OFICIAL'];

  return {
    regNumber: regTrimmed,
    storageKey: rawStorageReg,
    isGenogramRef,
    sourceTable: resolvedSourceTable,
    tableCategory: resolvedTableCategory,
    microchip: cleanChip,
    name: resolvedName,
    breed: resolvedBreed,
    variety:
      meta.variety ||
      (isGenogramRef
        ? 'Base Genograma'
        : resolvedTableCategory === 'EDICION_ESPECIAL'
        ? 'Edición Especial'
        : isCamada
        ? 'Camada Registrada'
        : 'Standard'),
    gender: isFemale ? 'Hembra' : 'Macho',
    dob: resolvedDob,
    color: p.color && p.color.toUpperCase() !== 'XXX' ? p.color : 'Estándar Oficial',
    owner: resolvedOwner,
    breeder: meta.breeder || resolvedOwner || 'Criadero Registrado INBR',
    country: resolvedCountry,
    sire: sireName,
    sireReg: cleanSireReg,
    dam: damName,
    damReg: cleanDamReg,
    points: typeof meta.points === 'number' ? meta.points : 0,
    titles: resolvedTitles,
    dna: meta.dna || meta.extraFields?.DNA || meta.extraFields?.ADN || 'XXX',
    level: meta.level,
    imageUrl: photo,
    status: 'ACTIVE_VALIDATED' as any,
    extraFields: meta.extraFields,
    genogram: meta.genogram,
  };
}

/**
 * RegistryProvider manages state and keeps it in sync with Supabase
 */
export const RegistryProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [isLoadingSupabase, setIsLoadingSupabase] = useState<boolean>(true);
  const [supabaseConnected, setSupabaseConnected] = useState<boolean>(true);
  const [supabaseTotalCount, setSupabaseTotalCount] = useState<number>(0);

  const [allRecords, setAllRecords] = useState<DogRecord[]>(() => {
    const parsedList: DogRecord[] = [];
    if (typeof window !== 'undefined') {
      try {
        LEGACY_STORAGE_DOGS_KEYS.forEach((legacyKey) => {
          localStorage.removeItem(legacyKey);
        });
        const saved = localStorage.getItem(LOCAL_STORAGE_DOGS_KEY);
        if (saved) {
          const parsed = JSON.parse(saved);
          if (Array.isArray(parsed) && parsed.length > 0) {
            parsedList.push(...parsed);
          }
        }
      } catch (e) {
        console.warn('Error reading dogs from localStorage', e);
      }
    }
    return deduplicateDogList(parsedList);
  });

  const mergedRecordsWithPresets = useMemo(() => {
    // Seed SASHA (B10343) + Peru Genogram baseline if missing, then overlay all real Supabase records
    return deduplicateDogList([...SASHA_GENOGRAM_RECORDS, ...allRecords]);
  }, [allRecords]);

  const dogs = useMemo(() => mergedRecordsWithPresets.filter((d) => !d.isGenogramRef), [mergedRecordsWithPresets]);
  const genogramDogs = useMemo(() => mergedRecordsWithPresets.filter((d) => Boolean(d.isGenogramRef)), [mergedRecordsWithPresets]);
  const allPedigreeDogs = mergedRecordsWithPresets;

  const [breeders, setBreeders] = useState<typeof BREEDERS_DIRECTORY>(() => {
    if (typeof window !== 'undefined') {
      try {
        const saved = localStorage.getItem(LOCAL_STORAGE_BREEDERS_KEY);
        if (saved) {
          const parsed = JSON.parse(saved);
          if (Array.isArray(parsed) && parsed.length > 0) {
            return parsed;
          }
        }
      } catch (e) {
        console.warn('Error reading breeders from localStorage', e);
      }
    }
    return BREEDERS_DIRECTORY;
  });

  // Fetch all real dogs exclusively from Supabase 'perros' table
  const refreshFromSupabase = useCallback(async () => {
    setIsLoadingSupabase(true);
    try {
      let allFetchedDogs: SupabasePerro[] = [];
      let hadFetchError = false;
      const pageSize = 1000;
      let from = 0;
      let hasMore = true;

      while (hasMore) {
        const to = from + pageSize - 1;
        const { data, error } = await supabase
          .from('perros')
          .select('*')
          .order('created_at', { ascending: false })
          .order('numero_registro', { ascending: true })
          .range(from, to);

        if (error) {
          console.warn('Error fetching perros chunk from Supabase:', error);
          hadFetchError = true;
          break;
        }

        if (!data || data.length === 0) {
          break;
        }

        allFetchedDogs = allFetchedDogs.concat(data as SupabasePerro[]);

        if (data.length < pageSize) {
          hasMore = false;
        } else {
          from += pageSize;
        }
      }

      if (!hadFetchError) {
        const mappedRecords = allFetchedDogs.map(mapSupabaseToDogRecord);
        const merged = deduplicateDogList(mappedRecords);
        const officialCount = merged.filter((d) => !d.isGenogramRef).length;

        setAllRecords(merged);
        if (typeof window !== 'undefined') {
          try {
            if (merged.length > 0) {
              localStorage.setItem(LOCAL_STORAGE_DOGS_KEY, JSON.stringify(merged));
            } else {
              localStorage.removeItem(LOCAL_STORAGE_DOGS_KEY);
            }
          } catch {
            try {
              localStorage.removeItem(LOCAL_STORAGE_DOGS_KEY);
            } catch {}
          }
        }
        setSupabaseConnected(true);
        setSupabaseTotalCount(officialCount);
      }
    } catch (err) {
      console.warn('Error refreshing from Supabase:', err);
    } finally {
      setIsLoadingSupabase(false);
    }
  }, []);

  useEffect(() => {
    refreshFromSupabase();

    const registryChannel = supabase
      .channel('public_perros_sync')
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'perros' },
        (payload) => {
          if (payload.eventType === 'DELETE') {
            const oldReg = (payload.old as any)?.numero_registro;
            if (oldReg) {
              const oldAlnum = normalizePedigreeAlnum(oldReg);
              setAllRecords((prevDogs) =>
                prevDogs.filter((d) => getDogStorageMapKey(d) !== oldAlnum && normalizePedigreeAlnum(d.regNumber) !== oldAlnum)
              );
            } else {
              refreshFromSupabase();
            }
            return;
          }
          if (payload.new) {
            const mapped = mapSupabaseToDogRecord(payload.new as SupabasePerro);
            setAllRecords((prevDogs) => deduplicateDogList([...prevDogs, mapped]));
          }
        }
      )
      .subscribe();

    return () => {
      supabase.removeChannel(registryChannel);
    };
  }, [refreshFromSupabase]);

  // Persist local cache or clear when empty
  useEffect(() => {
    if (typeof window !== 'undefined') {
      try {
        if (allRecords.length > 0) {
          localStorage.setItem(LOCAL_STORAGE_DOGS_KEY, JSON.stringify(allRecords));
        } else {
          localStorage.removeItem(LOCAL_STORAGE_DOGS_KEY);
        }
      } catch {
        try {
          localStorage.removeItem(LOCAL_STORAGE_DOGS_KEY);
        } catch {}
      }
    }
  }, [allRecords]);

  useEffect(() => {
    if (typeof window !== 'undefined') {
      try {
        localStorage.setItem(LOCAL_STORAGE_BREEDERS_KEY, JSON.stringify(breeders));
      } catch (e) {}
    }
  }, [breeders]);

  const addDogsFromExcel = async (newDogs: DogRecord[]) => {
    const incomingCleanedRaw = newDogs
      .filter((d) => d && (d.regNumber || d.isGenogramRef))
      .map((d) => {
        if (d.isGenogramRef) {
          const storageKey = (d.storageKey || '').trim() || deterministicGenogramKey(d);
          return { ...d, isGenogramRef: true, storageKey };
        }
        return d;
      });

    // Separate existing official vs synthetic records so Front (official) and Back (genograma) Excel sheets enrich each other cleanly
    const existingOfficials = mergedRecordsWithPresets.filter((d) => !isSyntheticOrPlaceholderFolio(d));
    const existingSynthetics = mergedRecordsWithPresets.filter((d) => isSyntheticOrPlaceholderFolio(d));
    const existingOfficialByReg = new Map<string, DogRecord>();
    existingOfficials.forEach((d) => {
      const k = getDogStorageMapKey(d);
      if (k) existingOfficialByReg.set(k, d);
    });

    const isGenericName = (n: string) =>
      !n || n.startsWith('EJEMPLAR') || n.startsWith('CACHORRO') || n.startsWith('ANCESTRO');
    const isGenericOwner = (o: string) =>
      !o || o === 'CRIADEROOFICIALINBR' || o === 'XXX' || o === 'CRIADEROAFILIADOINBR';

    const matchByIdentity = (item: DogRecord, candidates: DogRecord[], sameNameCount: number): DogRecord | undefined => {
      if (!candidates || candidates.length === 0) return undefined;
      const chip = hasRealMicrochip(item.microchip) ? (item.microchip || '').replace(/\D/g, '') : '';
      if (chip.length >= 8) {
        const byChip = candidates.find((o) => (o.microchip || '').replace(/\D/g, '') === chip);
        if (byChip) return byChip;
      }
      const ownerAlnum = normalizePedigreeAlnum(item.owner);
      if (!isGenericOwner(ownerAlnum)) {
        const byOwner = candidates.find((o) => normalizePedigreeAlnum(o.owner) === ownerAlnum);
        if (byOwner) return byOwner;
      }
      const s = !isPlaceholderAncestor(item.sire) ? normalizePedigreeAlnum(item.sire) : '';
      const m = !isPlaceholderAncestor(item.dam) ? normalizePedigreeAlnum(item.dam) : '';
      if (s || m) {
        const byParent = candidates.find((o) => {
          const op = !isPlaceholderAncestor(o.sire) ? normalizePedigreeAlnum(o.sire) : '';
          const om = !isPlaceholderAncestor(o.dam) ? normalizePedigreeAlnum(o.dam) : '';
          const direct =
            (s && op && (op === s || op.includes(s) || s.includes(op))) ||
            (m && om && (om === m || om.includes(m) || m.includes(om)));
          const swapped =
            s && m && op && om &&
            (op === m || op.includes(m) || m.includes(op)) &&
            (om === s || om.includes(s) || s.includes(om));
          return Boolean(direct || swapped);
        });
        if (byParent) return byParent;
      }
      if (sameNameCount === 1 && (item.name || '').trim().split(/\s+/).length >= 2) {
        return candidates[0];
      }
      return undefined;
    };

    const existingSynByName = new Map<string, DogRecord[]>();
    existingSynthetics.forEach((d) => {
      const n = normalizePedigreeAlnum(d.name);
      if (isGenericName(n)) return;
      if (!existingSynByName.has(n)) existingSynByName.set(n, []);
      existingSynByName.get(n)!.push(d);
    });

    const incomingOfficials = incomingCleanedRaw.filter((d) => !isSyntheticOrPlaceholderFolio(d));
    const incomingSynthetics = incomingCleanedRaw.filter((d) => isSyntheticOrPlaceholderFolio(d));

    const mergedToUpsert: DogRecord[] = [];
    const matchedSynRegsToDelete = new Set<string>();

    // Pass 1: Process incoming official records, pulling any existing genogram/extraFields/photos on the same dog or superseded GENOREF-* row
    incomingOfficials.forEach((rawOfficial) => {
      const regKey = getDogStorageMapKey(rawOfficial);
      const existingSameReg = regKey ? existingOfficialByReg.get(regKey) : undefined;
      let merged = existingSameReg ? mergeDogRecords(rawOfficial, existingSameReg) : rawOfficial;

      const n = normalizePedigreeAlnum(merged.name);
      if (!isGenericName(n)) {
        const synCands = existingSynByName.get(n) || [];
        const matchedSyn = matchByIdentity(merged, synCands, synCands.length);
        if (matchedSyn) {
          merged = mergeDogRecords(merged, matchedSyn);
          const synStorageKey = (matchedSyn.storageKey || matchedSyn.regNumber || '').replace(/\*/g, '').trim().toUpperCase();
          if (synStorageKey) matchedSynRegsToDelete.add(synStorageKey);
        }
      }
      mergedToUpsert.push(merged);
    });

    // Build lookup of all official records (including just-processed incoming officials)
    const knownByName = new Map<string, DogRecord[]>();
    const combinedOfficialPool = deduplicateDogList([...existingOfficials, ...mergedToUpsert]);
    combinedOfficialPool.forEach((d) => {
      if (isSyntheticOrPlaceholderFolio(d)) return;
      const n = normalizePedigreeAlnum(d.name);
      if (isGenericName(n)) return;
      if (!knownByName.has(n)) knownByName.set(n, []);
      knownByName.get(n)!.push(d);
    });

    // Pass 2: Process incoming Genograma/Homologación rows WITHOUT folios:
    // If they match a registered official dog, merge their pedigree tree directly onto that official dog in Supabase (never creating a duplicate row!)
    incomingSynthetics.forEach((syn) => {
      const n = normalizePedigreeAlnum(syn.name);
      const cands = !isGenericName(n) ? knownByName.get(n) || [] : [];
      const matchedOfficial = matchByIdentity(syn, cands, cands.length);
      if (matchedOfficial) {
        const enrichedOfficial = mergeDogRecords(matchedOfficial, syn);
        mergedToUpsert.push(enrichedOfficial);
        const synKey = (syn.storageKey || syn.regNumber || '').replace(/\*/g, '').trim().toUpperCase();
        if (synKey && existingSynByName.get(n)?.some((es) => (es.storageKey || es.regNumber || '').toUpperCase() === synKey)) {
          matchedSynRegsToDelete.add(synKey);
        }
      } else {
        mergedToUpsert.push(syn);
      }
    });

    const incomingCleaned = mergedToUpsert;
    const addedCount = incomingCleanedRaw.length;

    setAllRecords((prevDogs) => deduplicateDogList([...prevDogs, ...incomingCleaned]));

    // Delete any matched superseded GENOREF-* / SIN-FOLIO-* rows from Supabase via service_role
    if (matchedSynRegsToDelete.size > 0) {
      const delList = Array.from(matchedSynRegsToDelete);
      try {
        let serverDeleted = false;
        try {
          const delRes = await fetch('/api/registry/batch-delete', {
            method: 'POST',
            cache: 'no-store',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ regs: delList }),
          });
          if (delRes.ok) {
            serverDeleted = true;
          }
        } catch {}

        if (!serverDeleted) {
          for (let i = 0; i < delList.length; i += 100) {
            const batch = delList.slice(i, i + 100);
            await supabase.from('perros').delete().in('numero_registro', batch);
          }
        }
        const delAlnumSet = new Set(delList.map((r) => normalizePedigreeAlnum(r)));
        setAllRecords((prev) => prev.filter((d) => !delAlnumSet.has(getDogStorageMapKey(d))));
      } catch (cleanupErr) {
        console.warn('Superseded synthetic cleanup warning:', cleanupErr);
      }
    }

    // Also clean up legacy INBR-EXCEL-*, INBR-TMP-*, SIN-FOLIO-*, and GENOREF-* ghost records matching incoming official chip + name
    const realChipFolioPairs = incomingCleaned
      .filter(
        (d) =>
          !isSyntheticOrPlaceholderFolio(d) &&
          hasRealMicrochip(d.microchip)
      )
      .map((d) => ({
        chip: d.microchip.trim(),
        nameAlnum: normalizePedigreeAlnum(d.name),
        newReg: d.regNumber.replace(/\*/g, '').trim().toUpperCase(),
      }));

    if (realChipFolioPairs.length > 0) {
      const chipsToCheck = realChipFolioPairs.map((p) => p.chip);
      try {
        const { data: ghostDupes } = await supabase
          .from('perros')
          .select('numero_registro, chip, nombre')
          .or('numero_registro.ilike.INBR-EXCEL-%,numero_registro.ilike.INBR-TMP-%,numero_registro.ilike.SIN-FOLIO-%,numero_registro.ilike.GENOREF-%')
          .in('chip', chipsToCheck);

        if (ghostDupes && ghostDupes.length > 0) {
          const regsToDelete = ghostDupes
            .filter((r: any) => {
              const rChip = (r.chip || '').trim();
              const rName = normalizePedigreeAlnum(r.nombre);
              return realChipFolioPairs.some(
                (p) =>
                  p.chip === rChip &&
                  (!p.nameAlnum || !rName || p.nameAlnum === rName || rName.startsWith('EJEMPLAR'))
              );
            })
            .map((r: any) => r.numero_registro)
            .filter(Boolean);
          if (regsToDelete.length > 0) {
            let serverDeleted = false;
            try {
              const delRes = await fetch('/api/registry/batch-delete', {
                method: 'POST',
                cache: 'no-store',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ regs: regsToDelete }),
              });
              if (delRes.ok) {
                serverDeleted = true;
              }
            } catch {}
            if (!serverDeleted) {
              await supabase.from('perros').delete().in('numero_registro', regsToDelete);
            }
            const deleteSet = new Set(regsToDelete.map((r: string) => normalizePedigreeAlnum(r)));
            setAllRecords((prev) => prev.filter((d) => !deleteSet.has(getDogStorageMapKey(d))));
          }
        }
      } catch (cleanupErr) {
        console.warn('Ghost cleanup warning:', cleanupErr);
      }
    }

    const dedupedRecordsMap = new Map<string, any>();
    incomingCleaned.forEach((d) => {
      const isGeno = Boolean(d.isGenogramRef);
      const rawKey = isGeno
        ? (d.storageKey || deterministicGenogramKey(d)).replace(/\*/g, '').trim().toUpperCase()
        : (d.regNumber || '').replace(/\*/g, '').trim().toUpperCase();
      if (!rawKey) return;
      const dbStorageReg = isGeno && !rawKey.startsWith('GENOREF-') ? `GENOREF-${rawKey}` : rawKey;

      const dbTipoRegistro = isGeno
        ? 'GENOGRAMA_REF'
        : d.tableCategory === 'CAMADA'
        ? 'CAMADA'
        : d.tableCategory === 'EDICION_ESPECIAL'
        ? 'EDICION_ESPECIAL'
        : 'EXCEL_IMPORT';

      const incoming: Record<string, any> = {
        numero_registro: dbStorageReg,
        nombre: (d.name || (isGeno ? 'ANCESTRO GENOGRAMA' : `EJEMPLAR ${dbStorageReg}`)).trim().toUpperCase(),
        raza: resolveOfficialBreed(isGeno ? d.regNumber || '' : dbStorageReg, d.breed),
        sexo: d.gender === 'Hembra' ? 'HEMBRA' : 'MACHO',
        color: d.color || '',
        fecha_nac: toStrictIsoDate(d.dob),
        chip: d.microchip ? d.microchip.trim() : null,
        id_padre: d.sire || null,
        id_madre: d.dam || null,
        propietario_nombre: d.owner || null,
        estado: 'APROBADO',
        tipo_registro: dbTipoRegistro,
        paquete_vendido: serializePerroMetadata(d),
      };
      if (hasRealSpecimenPhoto(d.imageUrl)) {
        incoming.fotos = [d.imageUrl];
      }
      const existing = dedupedRecordsMap.get(dbStorageReg);
      if (!existing) {
        dedupedRecordsMap.set(dbStorageReg, incoming);
      } else {
        dedupedRecordsMap.set(dbStorageReg, {
          ...existing,
          nombre: existing.nombre && !existing.nombre.startsWith('EJEMPLAR ') ? existing.nombre : incoming.nombre,
          raza: existing.raza && existing.raza !== 'SIN ESPECIFICAR' ? existing.raza : incoming.raza,
          fecha_nac: existing.fecha_nac || incoming.fecha_nac,
          chip: existing.chip || incoming.chip,
          color: existing.color && existing.color !== 'SIN ESPECIFICAR' ? existing.color : incoming.color,
          id_padre: existing.id_padre && existing.id_padre !== 'SIN REGISTRO' ? existing.id_padre : incoming.id_padre,
          id_madre: existing.id_madre && existing.id_madre !== 'SIN REGISTRO' ? existing.id_madre : incoming.id_madre,
          propietario_nombre:
            existing.propietario_nombre && existing.propietario_nombre !== 'Criadero Oficial INBR'
              ? existing.propietario_nombre
              : incoming.propietario_nombre,
          paquete_vendido: incoming.paquete_vendido || existing.paquete_vendido,
        });
      }
    });

    const recordsToInsert = Array.from(dedupedRecordsMap.values());

    const formatRlsError = (rawMsg?: string, serverNote?: string): string | undefined => {
      if (!rawMsg) return serverNote || rawMsg;
      if (/row-level security policy/i.test(rawMsg)) {
        const detail = serverNote ? ` (Detalle: ${serverNote})` : '';
        return `Supabase bloqueó la escritura por política de seguridad (RLS)${detail}. Si estás en el enlace publicado, configura SUPABASE_SERVICE_ROLE_KEY en Secrets y vuelve a publicar; si estás en desarrollo, recarga la página (Ctrl+F5).`;
      }
      return serverNote ? `${serverNote} — ${rawMsg}` : rawMsg;
    };

    const postChunkWithRetry = async (chunk: any[]) => {
      for (let attempt = 0; attempt < 2; attempt++) {
        try {
          const res = await fetch('/api/registry/batch-upsert', {
            method: 'POST',
            cache: 'no-store',
            credentials: 'same-origin',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ records: chunk }),
          });
          const ct = (res.headers.get('content-type') || '').toLowerCase();
          let json: any = null;
          if (ct.includes('application/json')) {
            try {
              json = await res.json();
            } catch {}
          } else {
            const textPreview = await res.text().catch(() => '');
            if (attempt === 0) {
              await new Promise((r) => setTimeout(r, 1200));
              continue;
            }
            const isAuthPage = /cookie_check|forbidden|accounts\.google/i.test(textPreview);
            return {
              ok: false,
              status: res.status,
              json: null,
              isHtml: true,
              note: isAuthPage
                ? 'Tu sesión de vista previa expiró (respondió página de verificación). Recarga la página con Ctrl+F5'
                : `El servidor respondió HTML (${res.status}) en lugar de JSON (puede estar reiniciando). Recarga con Ctrl+F5`,
            };
          }
          return { ok: res.ok, status: res.status, json, isHtml: false, note: undefined };
        } catch (err: any) {
          if (attempt === 0) {
            await new Promise((r) => setTimeout(r, 1200));
            continue;
          }
          return {
            ok: false,
            status: 0,
            json: null,
            isHtml: false,
            note: `Error de red llamando al servidor (${err?.message || 'Failed to fetch'})`,
          };
        }
      }
      return { ok: false, status: 0, json: null, isHtml: false, note: 'Sin respuesta del servidor' };
    };

    let supabaseSaved = 0;
    let firstSupabaseError: string | undefined;
    let lastServerNote: string | undefined;

    // 1. Primary path: byte-safe chunked server-side service_role upsert (/api/registry/batch-upsert)
    const serverChunks: any[][] = [];
    let currentChunk: any[] = [];
    let currentBytes = 0;
    const MAX_CHUNK_RECORDS = 40;
    const MAX_CHUNK_BYTES = 160 * 1024;
    for (const rec of recordsToInsert) {
      const recBytes = JSON.stringify(rec).length;
      if (
        currentChunk.length >= MAX_CHUNK_RECORDS ||
        (currentChunk.length > 0 && currentBytes + recBytes > MAX_CHUNK_BYTES)
      ) {
        serverChunks.push(currentChunk);
        currentChunk = [];
        currentBytes = 0;
      }
      currentChunk.push(rec);
      currentBytes += recBytes;
    }
    if (currentChunk.length > 0) {
      serverChunks.push(currentChunk);
    }

    const failedServerRecords: any[] = [];
    let abortAnonFallback = false;
    for (const chunk of serverChunks) {
      const result = await postChunkWithRetry(chunk);
      if (result.note && !lastServerNote) lastServerNote = result.note;

      if (result.ok && result.json) {
        if (typeof result.json.savedCount === 'number' && result.json.savedCount > 0) {
          supabaseSaved += result.json.savedCount;
          if (result.json.errorMessage && !firstSupabaseError) {
            firstSupabaseError = formatRlsError(result.json.errorMessage);
          }
          if (typeof result.json.totalInDb === 'number') setSupabaseTotalCount(result.json.totalInDb);
        } else {
          if (result.json.errorMessage && !firstSupabaseError) {
            firstSupabaseError = formatRlsError(result.json.errorMessage);
          }
          abortAnonFallback = true;
        }
      } else if (result.json && (result.status === 422 || result.status === 503 || result.json.code === 'MISSING_SERVICE_ROLE_KEY')) {
        firstSupabaseError =
          result.json.errorMessage ||
          result.json.error ||
          'Falta configurar SUPABASE_SERVICE_ROLE_KEY en Secrets del servidor.';
        abortAnonFallback = true;
        break;
      } else if (result.status === 404 || result.status === 0 || result.isHtml) {
        if (result.note && !firstSupabaseError) {
          firstSupabaseError = result.note;
        }
        failedServerRecords.push(...chunk);
      } else {
        const srvMsg = formatRlsError(
          result.json?.errorMessage || result.json?.error || `Error HTTP ${result.status} del servidor`,
          result.note
        );
        if (!firstSupabaseError) firstSupabaseError = srvMsg;
        abortAnonFallback = true;
        break;
      }
    }

    // 2. Direct Supabase fallback ONLY if server endpoint unreachable/HTML (keeps lastServerNote if RLS fails)
    if (failedServerRecords.length > 0 && !abortAnonFallback) {
      const batchSize = 100;
      try {
        for (let i = 0; i < failedServerRecords.length; i += batchSize) {
          const batch = failedServerRecords.slice(i, i + batchSize);
          const { error } = await supabase
            .from('perros')
            .upsert(batch, { onConflict: 'numero_registro' });
          if (error) {
            console.warn('Supabase batch upsert warning:', error);
            if (!firstSupabaseError || lastServerNote) {
              firstSupabaseError = formatRlsError(error.message, lastServerNote);
            }
            for (const singleRow of batch) {
              const { error: singleErr } = await supabase
                .from('perros')
                .upsert([singleRow], { onConflict: 'numero_registro' });
              if (!singleErr) {
                supabaseSaved += 1;
              } else if (!firstSupabaseError) {
                firstSupabaseError = formatRlsError(singleErr.message, lastServerNote);
              }
            }
          } else {
            supabaseSaved += batch.length;
          }
        }
      } catch (err: any) {
        console.warn('Network error saving to Supabase:', err);
        if (!firstSupabaseError) {
          firstSupabaseError = formatRlsError(err?.message || 'Error de red al guardar en Supabase', lastServerNote);
        }
      }
    }

    setSupabaseConnected(true);
    await refreshFromSupabase();

    return { count: addedCount, supabaseSaved, errorMessage: firstSupabaseError };
  };

  const addBreedersFromExcel = (newBreeders: any[]) => {
    const merged = [...newBreeders, ...breeders];
    setBreeders(merged);
    return { count: newBreeders.length };
  };

  const updateDogRecord = async (
    regNumber: string,
    patch: Partial<DogRecord>
  ): Promise<{ success: boolean; error?: string }> => {
    const targetReg = regNumber.replace(/\*/g, '').trim().toUpperCase();
    const targetAlnum = normalizePedigreeAlnum(targetReg);
    const nextReg = patch.regNumber
      ? patch.regNumber.replace(/\*/g, '').trim().toUpperCase()
      : targetReg;

    const currentDog = mergedRecordsWithPresets.find(
      (d) =>
        getDogStorageMapKey(d) === targetAlnum ||
        normalizePedigreeAlnum(d.regNumber) === targetAlnum ||
        (d.storageKey || d.regNumber || '').trim().toUpperCase() === targetReg
    );
    const resolvedTargetReg = (currentDog?.storageKey || targetReg).replace(/\*/g, '').trim().toUpperCase();
    const mergedDog: Partial<DogRecord> = {
      ...(currentDog || {}),
      ...patch,
      regNumber: currentDog?.isGenogramRef ? (patch.regNumber ?? currentDog.regNumber ?? '') : nextReg,
    };

    try {
      const dbPatch: Record<string, any> = {};
      if (!currentDog?.isGenogramRef && nextReg && nextReg !== resolvedTargetReg) dbPatch.numero_registro = nextReg;
      if (patch.name !== undefined) dbPatch.nombre = patch.name.trim().toUpperCase();
      if (patch.breed !== undefined) dbPatch.raza = patch.breed.trim();
      if (patch.gender !== undefined) dbPatch.sexo = patch.gender === 'Hembra' ? 'HEMBRA' : 'MACHO';
      if (patch.color !== undefined) dbPatch.color = patch.color.trim();
      if (patch.microchip !== undefined) dbPatch.chip = patch.microchip.trim() || null;
      if (patch.owner !== undefined) dbPatch.propietario_nombre = patch.owner.trim() || null;
      if (patch.sire !== undefined) dbPatch.id_padre = patch.sire.trim() || null;
      if (patch.dam !== undefined) dbPatch.id_madre = patch.dam.trim() || null;
      if (patch.dob !== undefined) dbPatch.fecha_nac = toStrictIsoDate(patch.dob);
      if (patch.imageUrl !== undefined && patch.imageUrl) dbPatch.fotos = [patch.imageUrl];
      if (
        patch.variety !== undefined ||
        patch.breeder !== undefined ||
        patch.country !== undefined ||
        patch.sourceTable !== undefined ||
        patch.tableCategory !== undefined ||
        patch.sireReg !== undefined ||
        patch.damReg !== undefined ||
        patch.points !== undefined ||
        patch.titles !== undefined ||
        patch.dob !== undefined ||
        patch.dna !== undefined ||
        patch.level !== undefined
      ) {
        dbPatch.paquete_vendido = serializePerroMetadata(mergedDog);
      }

      if (Object.keys(dbPatch).length > 0) {
        let updatedViaServer = false;
        let notInDbYet = false;
        try {
          const serverRes = await fetch('/api/registry/update-dog', {
            method: 'POST',
            cache: 'no-store',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ targetReg: resolvedTargetReg, dbPatch }),
          });
          let sJson: any = null;
          try {
            sJson = await serverRes.json();
          } catch {}
          if (serverRes.ok && sJson?.success) {
            updatedViaServer = true;
            notInDbYet = Boolean(sJson.notInDbYet);
          } else if (serverRes.status === 422 || serverRes.status === 503 || (!serverRes.ok && sJson?.error)) {
            return { success: false, error: sJson?.error || `Error HTTP ${serverRes.status} actualizando en servidor.` };
          }
        } catch (srvErr) {
          console.warn('Server update-dog fallback to direct Supabase:', srvErr);
        }

        if (!updatedViaServer) {
          const { error } = await supabase
            .from('perros')
            .update(dbPatch)
            .in('numero_registro', [resolvedTargetReg, `*${resolvedTargetReg}*`]);

          if (error) {
            return { success: false, error: error.message };
          }
        }

        if (notInDbYet && mergedDog.regNumber) {
          await addDogsFromExcel([mergedDog as DogRecord]);
        }
      }

      setAllRecords((prev) => {
        let foundInList = false;
        const nextList = prev.map((d) => {
          if (
            getDogStorageMapKey(d) === targetAlnum ||
            normalizePedigreeAlnum(d.regNumber) === targetAlnum ||
            (d.storageKey || d.regNumber || '').trim().toUpperCase() === resolvedTargetReg
          ) {
            foundInList = true;
            return { ...d, ...patch, regNumber: currentDog?.isGenogramRef ? (patch.regNumber ?? d.regNumber) : nextReg };
          }
          return d;
        });
        const finalRecords = deduplicateDogList(
          !foundInList && currentDog ? [{ ...currentDog, ...patch }, ...nextList] : nextList
        );
        if (typeof window !== 'undefined') {
          try {
            localStorage.setItem(LOCAL_STORAGE_DOGS_KEY, JSON.stringify(finalRecords));
          } catch {
            try {
              localStorage.removeItem(LOCAL_STORAGE_DOGS_KEY);
            } catch {}
          }
        }
        return finalRecords;
      });
      return { success: true };
    } catch (err: any) {
      return { success: false, error: err?.message || 'Error al actualizar en Supabase' };
    }
  };

  const deleteDogRecord = async (
    regNumber: string
  ): Promise<{ success: boolean; error?: string }> => {
    const targetReg = regNumber.replace(/\*/g, '').trim().toUpperCase();
    const targetAlnum = normalizePedigreeAlnum(targetReg);
    const matched = allRecords.find(
      (d) =>
        getDogStorageMapKey(d) === targetAlnum ||
        normalizePedigreeAlnum(d.regNumber) === targetAlnum ||
        (d.storageKey || d.regNumber || '').trim().toUpperCase() === targetReg
    );
    const dbKey = (matched?.storageKey || targetReg).replace(/\*/g, '').trim().toUpperCase();

    try {
      let deletedViaServer = false;
      try {
        const srvRes = await fetch('/api/registry/delete-dog', {
          method: 'POST',
          cache: 'no-store',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ targetReg: dbKey }),
        });
        let sJson: any = null;
        try {
          sJson = await srvRes.json();
        } catch {}
        if (srvRes.ok && sJson?.success) {
          deletedViaServer = true;
        } else if (srvRes.status === 422 || srvRes.status === 503 || (!srvRes.ok && sJson?.error)) {
          return { success: false, error: sJson?.error || `Error HTTP ${srvRes.status} al eliminar en servidor.` };
        }
      } catch (srvErr) {
        console.warn('Server delete-dog fallback to direct Supabase:', srvErr);
      }

      if (!deletedViaServer) {
        const { error } = await supabase
          .from('perros')
          .delete()
          .in('numero_registro', [dbKey, `*${dbKey}*`]);

        if (error) {
          return { success: false, error: error.message };
        }
      }

      setAllRecords((prev) => prev.filter((d) => normalizePedigreeAlnum(d.regNumber) !== targetAlnum && getDogStorageMapKey(d) !== targetAlnum));
      setSupabaseTotalCount((prev) => Math.max(0, prev - 1));
      return { success: true };
    } catch (err: any) {
      return { success: false, error: err?.message || 'Error al eliminar en Supabase' };
    }
  };

  const cleanupTempFolios = async (): Promise<{ success: boolean; deletedCount?: number; error?: string }> => {
    try {
      let deletedCount = 0;
      let handledByServer = false;
      try {
        const res = await fetch('/api/registry/cleanup-temp-folios', {
          method: 'POST',
          cache: 'no-store',
        });
        let json: any = null;
        try {
          json = await res.json();
        } catch {}
        if (res.ok && json?.success) {
          handledByServer = true;
          deletedCount = Number(json.deletedCount) || 0;
        } else if (res.status === 422 || res.status === 503 || (!res.ok && json?.error)) {
          return { success: false, error: json?.error || `Error HTTP ${res.status} al limpiar.` };
        }
      } catch {}

      if (!handledByServer) {
        const { data: deletedRows, error } = await supabase
          .from('perros')
          .delete()
          .or('numero_registro.ilike.INBR-TMP-%,numero_registro.ilike.INBR-EXCEL-%')
          .select('numero_registro');

        if (error) {
          return { success: false, error: error.message };
        }
        deletedCount = Array.isArray(deletedRows) ? deletedRows.length : 0;
      }

      setAllRecords((prev) =>
        prev.filter((d) => !/^INBR-(TMP|EXCEL)-/i.test((d.storageKey || d.regNumber || '').trim()))
      );
      await refreshFromSupabase();
      return { success: true, deletedCount };
    } catch (err: any) {
      return { success: false, error: err?.message || 'Error al limpiar folios temporales' };
    }
  };

  const clearAllDogs = async (): Promise<{ success: boolean; error?: string }> => {
    try {
      let clearedViaServer = false;
      try {
        const srvRes = await fetch('/api/registry/clear-all', {
          method: 'POST',
          cache: 'no-store',
        });
        let sJson: any = null;
        try {
          sJson = await srvRes.json();
        } catch {}
        if (srvRes.ok && sJson?.success) {
          clearedViaServer = true;
        } else if (srvRes.status === 422 || srvRes.status === 503 || (!srvRes.ok && sJson?.error)) {
          return { success: false, error: sJson?.error || `Error HTTP ${srvRes.status} vaciando base de datos.` };
        }
      } catch (srvErr) {
        console.warn('Server clear-all fallback to direct Supabase:', srvErr);
      }

      if (!clearedViaServer) {
        const { error } = await supabase
          .from('perros')
          .delete()
          .not('numero_registro', 'is', null);

        if (error) {
          return { success: false, error: error.message };
        }
      }

      setAllRecords([]);
      setSupabaseTotalCount(0);
      if (typeof window !== 'undefined') {
        localStorage.removeItem(LOCAL_STORAGE_DOGS_KEY);
        LEGACY_STORAGE_DOGS_KEYS.forEach((k) => localStorage.removeItem(k));
      }
      return { success: true };
    } catch (err: any) {
      return { success: false, error: err?.message || 'Error al vaciar base de datos' };
    }
  };

  const resetToDefaults = () => {
    setAllRecords([]);
    setBreeders(BREEDERS_DIRECTORY);
    if (typeof window !== 'undefined') {
      localStorage.removeItem(LOCAL_STORAGE_DOGS_KEY);
      LEGACY_STORAGE_DOGS_KEYS.forEach((k) => localStorage.removeItem(k));
      localStorage.removeItem(LOCAL_STORAGE_BREEDERS_KEY);
    }
    refreshFromSupabase();
  };

  const crossReferenceDogWithList = (dog: DogRecord, dogList: DogRecord[]): DogRecord => {
    if (!dog) return dog;
    const ped = buildEightGenPedigree(dog, dogList);
    const existingG = dog.genogram;

    return {
      ...dog,
      sire: ped.sire.name,
      sireReg: ped.sire.regNumber,
      dam: ped.dam.name,
      damReg: ped.dam.regNumber,
      genogram: {
        sire: {
          name: ped.sire.name,
          reg: ped.sire.regNumber,
          titles: ped.sire.titles?.length ? ped.sire.titles : (existingG?.sire?.titles || []),
          sire: {
            name: ped.sireSire.name,
            reg: ped.sireSire.regNumber,
            titles: ped.sireSire.titles?.length ? ped.sireSire.titles : (existingG?.sire?.sire?.titles || []),
            sire: ped.g3[0]?.name || existingG?.sire?.sire?.sire || 'SIN REGISTRO',
            dam: ped.g3[1]?.name || existingG?.sire?.sire?.dam || 'SIN REGISTRO',
          },
          dam: {
            name: ped.sireDam.name,
            reg: ped.sireDam.regNumber,
            titles: ped.sireDam.titles?.length ? ped.sireDam.titles : (existingG?.sire?.dam?.titles || []),
            sire: ped.g3[2]?.name || existingG?.sire?.dam?.sire || 'SIN REGISTRO',
            dam: ped.g3[3]?.name || existingG?.sire?.dam?.dam || 'SIN REGISTRO',
          },
        },
        dam: {
          name: ped.dam.name,
          reg: ped.dam.regNumber,
          titles: ped.dam.titles?.length ? ped.dam.titles : (existingG?.dam?.titles || []),
          sire: {
            name: ped.damSire.name,
            reg: ped.damSire.regNumber,
            titles: ped.damSire.titles?.length ? ped.damSire.titles : (existingG?.dam?.sire?.titles || []),
            sire: ped.g3[4]?.name || existingG?.dam?.sire?.sire || 'SIN REGISTRO',
            dam: ped.g3[5]?.name || existingG?.dam?.sire?.dam || 'SIN REGISTRO',
          },
          dam: {
            name: ped.damDam.name,
            reg: ped.damDam.regNumber,
            titles: ped.damDam.titles?.length ? ped.damDam.titles : (existingG?.dam?.dam?.titles || []),
            sire: ped.g3[6]?.name || existingG?.dam?.dam?.sire || 'SIN REGISTRO',
            dam: ped.g3[7]?.name || existingG?.dam?.dam?.dam || 'SIN REGISTRO',
          },
        },
      },
    };
  };

  const crossReferenceDog = (dog: DogRecord): DogRecord => {
    return crossReferenceDogWithList(dog, allPedigreeDogs);
  };

  const findDogByQuery = (
    query: string,
    options: { includeGenogramRefs?: boolean } = {}
  ): DogRecord | undefined => {
    const raw = (query || '').replace(/\*/g, '').replace(/\s+/g, ' ').trim().toUpperCase();
    if (!raw) return undefined;
    const { includeGenogramRefs = false } = options;
    const pool = includeGenogramRefs ? allPedigreeDogs : dogs;
    const cleanAlnum = raw.replace(/[^A-Z0-9]/g, '');
    const digitsOnly = raw.replace(/\D/g, '');
    const strippedInbr = raw.replace(/^(INBR|REG|CHIP|ISO)[-_\s:]*/i, '').trim();
    const strippedInbrAlnum = strippedInbr.replace(/[^A-Z0-9]/g, '');

    // 1. Strict exact registration match across eligible tables (official/camada/edicion_especial; or all if includeGenogramRefs)
    const regMatches = pool.filter((d) => {
      const reg = (d.regNumber || '').replace(/\*/g, '').replace(/\s+/g, ' ').trim().toUpperCase();
      if (!reg) return false;
      const regStripped = reg.replace(/^(INBR|REG)[-_\s:]*/i, '').trim();
      const regAlnum = reg.replace(/[^A-Z0-9]/g, '');
      const regStrippedAlnum = regStripped.replace(/[^A-Z0-9]/g, '');
      return (
        reg === raw ||
        reg === strippedInbr ||
        regStripped === strippedInbr ||
        (cleanAlnum.length >= 4 && regAlnum === cleanAlnum) ||
        (strippedInbrAlnum.length >= 4 && regStrippedAlnum === strippedInbrAlnum)
      );
    });
    if (regMatches.length > 0) {
      const best = regMatches.reduce((acc, cur) => mergeDogRecords(acc, cur));
      return crossReferenceDog(best);
    }

    // 2. Exact microchip match (exact string or exact 8+ digit match) across all eligible tables/countries
    const chipMatches = pool.filter((d) => {
      if (!hasRealMicrochip(d.microchip)) return false;
      const dChipRaw = (d.microchip || '').toUpperCase().trim();
      const dChipDigits = dChipRaw.replace(/\D/g, '');
      if (dChipRaw === raw || dChipRaw === strippedInbr) return true;
      if (digitsOnly.length >= 8 && dChipDigits === digitsOnly) return true;
      return false;
    });
    if (chipMatches.length > 0) {
      const best = chipMatches.reduce((acc, cur) => mergeDogRecords(acc, cur));
      return crossReferenceDog(best);
    }

    // If query looks like a registration folio or numeric microchip, do NOT guess by name
    const looksLikeCodeOrChip =
      /\d/.test(raw) ||
      /^(INBR|REG|CHIP|ISO|CA|F1)/i.test(raw);
    if (looksLikeCodeOrChip) {
      return undefined;
    }

    // 3. Exact Adult Name match across all tables & countries (preferring official over genogram refs)
    const exactAdultMatches = pool.filter((d) => {
      const name = normalizePedigreeText(d.name);
      return !isCamadaPuppyRecord(d) && (name === raw || name === strippedInbr);
    });
    if (exactAdultMatches.length > 0) {
      const best = exactAdultMatches.reduce((acc, cur) => mergeDogRecords(acc, cur));
      return crossReferenceDog(best);
    }

    // 4. Any exact name match
    const exactAnyMatches = pool.filter((d) => {
      const name = normalizePedigreeText(d.name);
      return name === raw || name === strippedInbr;
    });
    if (exactAnyMatches.length > 0) {
      const best = exactAnyMatches.reduce((acc, cur) => mergeDogRecords(acc, cur));
      return crossReferenceDog(best);
    }

    // 5. Partial match ONLY on dog name for text-only searches >= 4 characters
    if (raw.length >= 4) {
      const partialMatches = pool.filter((d) => {
        const name = normalizePedigreeText(d.name);
        return !isCamadaPuppyRecord(d) && name.includes(raw);
      });
      if (partialMatches.length > 0) {
        const best = partialMatches.reduce((acc, cur) => mergeDogRecords(acc, cur));
        return crossReferenceDog(best);
      }
    }

    return undefined;
  };

  const hydrateAncestorsOnline = async (rootDog: DogRecord, baseList: DogRecord[]): Promise<DogRecord[]> => {
    const collected = new Map<string, DogRecord>();
    baseList.forEach((d) => {
      const k = getDogStorageMapKey(d);
      if (k) collected.set(k, d);
    });
    const rootKey = getDogStorageMapKey(rootDog);
    if (rootKey) collected.set(rootKey, rootDog);

    const fetchedQueries = new Set<string>();
    let frontier: DogRecord[] = [rootDog];

    for (let depth = 0; depth < 8 && frontier.length > 0; depth++) {
      const { findAncestor } = createAncestorLookup(Array.from(collected.values()));
      const missingQueries: string[] = [];

      frontier.forEach((node) => {
        const candidates = [
          { ref: node.sireReg, alt: node.sire, side: 'sire' as const },
          { ref: node.damReg, alt: node.dam, side: 'dam' as const },
        ];
        candidates.forEach(({ ref, alt, side }) => {
          const matched = findAncestor(ref, node, undefined, side) || findAncestor(alt, node, undefined, side);
          if (!matched) {
            const q = (!isPlaceholderAncestor(ref) ? ref : !isPlaceholderAncestor(alt) ? alt : '')?.trim();
            if (q && !fetchedQueries.has(q.toUpperCase())) {
              fetchedQueries.add(q.toUpperCase());
              missingQueries.push(q);
            }
          }
        });
      });

      if (missingQueries.length === 0) break;

      const results = await Promise.all(
        missingQueries.slice(0, 24).map((q) => libSearchDog(q, { includeGenogramRefs: true }).catch(() => null))
      );

      const newlyAdded: DogRecord[] = [];
      results.forEach((row) => {
        if (!row) return;
        const mapped = mapSupabaseToDogRecord(row);
        const k = getDogStorageMapKey(mapped);
        if (!k) return;
        const existing = collected.get(k);
        const merged = existing ? mergeDogRecords(existing, mapped) : mapped;
        collected.set(k, merged);
        newlyAdded.push(merged);
      });

      // Also advance frontier along any newly hydrated or existing parents
      const nextFrontier: DogRecord[] = [];
      const updatedLookup = createAncestorLookup(Array.from(collected.values()));
      frontier.forEach((node) => {
        const sObj = updatedLookup.findAncestor(node.sireReg, node, undefined, 'sire') || updatedLookup.findAncestor(node.sire, node, undefined, 'sire');
        const dObj = updatedLookup.findAncestor(node.damReg, node, undefined, 'dam') || updatedLookup.findAncestor(node.dam, node, undefined, 'dam');
        if (sObj) nextFrontier.push(sObj);
        if (dObj) nextFrontier.push(dObj);
      });
      if (newlyAdded.length === 0 && nextFrontier.length === 0) break;
      frontier = nextFrontier;
    }

    return Array.from(collected.values());
  };

  const searchDogOnlineAndOffline = async (query: string): Promise<DogRecord | undefined> => {
    // 1. Try immediate synchronous local search
    const local = findDogByQuery(query);
    if (local) {
      if (!isLoadingSupabase) return local;
      // If full Supabase sync is still in flight, hydrate ancestors (including Genograma refs) up to 4G
      const expanded = await hydrateAncestorsOnline(local, allPedigreeDogs);
      if (expanded.length > allRecords.length) {
        setAllRecords(expanded);
      }
      return crossReferenceDogWithList(local, expanded);
    }

    // 2. Query Supabase directly in real-time (official dogs only; exclude standalone Genograma refs)
    try {
      const livePerro = await libSearchDog(query, { includeGenogramRefs: false });
      if (livePerro) {
        const mapped = mapSupabaseToDogRecord(livePerro);
        const expanded = await hydrateAncestorsOnline(mapped, allPedigreeDogs);

        setAllRecords(() => {
          if (typeof window !== 'undefined') {
            try {
              localStorage.setItem(LOCAL_STORAGE_DOGS_KEY, JSON.stringify(expanded));
            } catch {}
          }
          return expanded;
        });
        setSupabaseConnected(true);
        return crossReferenceDogWithList(mapped, expanded);
      }
    } catch (err) {
      console.warn('Error querying Supabase live:', err);
    }

    return undefined;
  };

  const totalCustomRecords = Math.max(0, dogs.length);

  return (
    <RegistryContext.Provider
      value={{
        dogs,
        genogramDogs,
        allPedigreeDogs,
        breeders,
        isLoadingSupabase,
        supabaseConnected,
        supabaseTotalCount,
        addDogsFromExcel,
        addBreedersFromExcel,
        updateDogRecord,
        deleteDogRecord,
        cleanupTempFolios,
        clearAllDogs,
        resetToDefaults,
        findDogByQuery,
        searchDogOnlineAndOffline,
        crossReferenceDog,
        totalCustomRecords,
        refreshFromSupabase,
      }}
    >
      {children}
    </RegistryContext.Provider>
  );
};

/**
 * Hook to consume the RegistryContext
 */
export const useRegistry = () => {
  const context = useContext(RegistryContext);
  if (!context) {
    throw new Error('useRegistry must be used within a RegistryProvider');
  }
  return context;
};
