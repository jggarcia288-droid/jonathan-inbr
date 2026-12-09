import React, { useState, useRef, useEffect } from 'react';
import * as XLSX from 'xlsx';
import { useRegistry } from '../context/RegistryContext';
import { DogRecord } from '../data/registryData';
import { getBreedImageByIdOrName, resolveOfficialBreed, hasRealSpecimenPhoto } from '../utils/breedImages';
import { uploadTramiteAttachment, SUPABASE_BUCKETS } from '../lib/supabase';
import { normalizePedigreeText, normalizePedigreeAlnum, isPlaceholderAncestor } from '../utils/pedigreeResolver';
import { ParentSelectorField } from './ParentSelectorField';
import confetti from 'canvas-confetti';
import { 
  FileSpreadsheet, 
  UploadCloud, 
  CheckCircle2, 
  AlertTriangle, 
  Download, 
  Database, 
  Dna,
  X, 
  Trash2,
  Table, 
  HelpCircle,
  Camera,
  Loader2,
  Plus,
  Search
} from 'lucide-react';

interface ExcelDatabaseImporterProps {
  isOpen: boolean;
  onClose: () => void;
  onSuccessNavigate?: () => void;
}

interface DetectedColumnsSummary {
  reg?: string;
  chip?: string;
  name?: string;
  breed?: string;
  gender?: string;
  color?: string;
  dob?: string;
  sire?: string;
  sireReg?: string;
  dam?: string;
  damReg?: string;
  owner?: string;
  breeder?: string;
  country?: string;
  variety?: string;
  points?: string;
  titles?: string;
  photo?: string;
}

type ColumnMapField = keyof DetectedColumnsSummary;
type ManualColumnMap = Partial<Record<ColumnMapField, string>>;
type ImportMode = 'auto' | 'official' | 'camada' | 'edicion_especial' | 'genograma';
type TableCategory = 'OFICIAL' | 'CAMADA' | 'EDICION_ESPECIAL' | 'GENOGRAMA';

interface DetectedTableBadge {
  tableName: string;
  category: TableCategory;
  country: string;
  count: number;
}

export const ExcelDatabaseImporter: React.FC<ExcelDatabaseImporterProps> = ({
  isOpen,
  onClose,
}) => {
  const { addDogsFromExcel, dogs, genogramDogs, allPedigreeDogs, updateDogRecord, cleanupTempFolios, clearAllDogs } = useRegistry();
  
  const [fileName, setFileName] = useState<string | null>(null);
  const [workbookState, setWorkbookState] = useState<XLSX.WorkBook | null>(null);
  const [sheetNames, setSheetNames] = useState<string[]>([]);
  const [selectedSheet, setSelectedSheet] = useState<string>('__ALL__');
  const [rawHeaders, setRawHeaders] = useState<string[]>([]);
  const [columnOverrides, setColumnOverrides] = useState<ManualColumnMap>({});
  const [showColumnMapper, setShowColumnMapper] = useState<boolean>(false);
  const [importMode, setImportMode] = useState<ImportMode>('auto');
  const [autoDetectedGenograma, setAutoDetectedGenograma] = useState<boolean>(false);
  const [detectedTables, setDetectedTables] = useState<DetectedTableBadge[]>([]);
  const [parsedDogs, setParsedDogs] = useState<DogRecord[]>([]);
  const [duplicateRegs, setDuplicateRegs] = useState<string[]>([]);
  const [duplicateChips, setDuplicateChips] = useState<string[]>([]);
  const [detectedCols, setDetectedCols] = useState<DetectedColumnsSummary | null>(null);
  const [missingBreedCount, setMissingBreedCount] = useState<number>(0);
  const [missingRegCount, setMissingRegCount] = useState<number>(0);
  const [isProcessing, setIsProcessing] = useState(false);
  const [importSuccess, setImportSuccess] = useState<{ count: number; mode: ImportMode; tables: DetectedTableBadge[] } | null>(null);
  const [cleanupNotice, setCleanupNotice] = useState<string | null>(null);
  const [confirmCleanupOpen, setConfirmCleanupOpen] = useState(false);
  const [confirmClearAllOpen, setConfirmClearAllOpen] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [serverWriteKeyMissing, setServerWriteKeyMissing] = useState<boolean>(false);
  const [serverSessionExpired, setServerSessionExpired] = useState<boolean>(false);
  const [dragActive, setDragActive] = useState(false);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (!isOpen) return;
    let active = true;
    fetch('/api/health', { cache: 'no-store', credentials: 'same-origin' })
      .then(async (r) => {
        const ct = (r.headers.get('content-type') || '').toLowerCase();
        if (!ct.includes('application/json')) {
          if (active) setServerSessionExpired(true);
          return null;
        }
        return r.ok ? r.json() : null;
      })
      .then((data) => {
        if (!active || !data) return;
        setServerSessionExpired(false);
        setServerWriteKeyMissing(data.hasServiceRoleKey === false);
      })
      .catch(() => {
        if (active) setServerSessionExpired(true);
      });
    return () => {
      active = false;
    };
  }, [isOpen]);

  const [importerTab, setImporterTab] = useState<'excel' | 'single'>('excel');
  const [singleMode, setSingleMode] = useState<'existing' | 'new'>('existing');
  const [existingSearchQuery, setExistingSearchQuery] = useState('');
  const [selectedExistingDog, setSelectedExistingDog] = useState<DogRecord | null>(null);
  const [existingPhotoUrlInput, setExistingPhotoUrlInput] = useState('');
  const [uploadingRowIdx, setUploadingRowIdx] = useState<number | null>(null);
  const [singleDogPhotoUploading, setSingleDogPhotoUploading] = useState(false);
  const [singleDogSaving, setSingleDogSaving] = useState(false);
  const [singleDogSuccess, setSingleDogSuccess] = useState<string | null>(null);
  const [singleDogDraft, setSingleDogDraft] = useState({
    tableCategory: 'OFICIAL' as TableCategory,
    regNumber: '',
    name: '',
    breed: 'American Bully',
    variety: 'Standard',
    gender: 'Macho' as 'Macho' | 'Hembra',
    color: '',
    dob: '',
    microchip: '',
    owner: '',
    breeder: '',
    country: 'México',
    sire: '',
    sireReg: '',
    dam: '',
    damReg: '',
    dna: 'XXX',
    imageUrl: '',
  });

  if (!isOpen) return null;

  const tempFolioDogsCount = dogs.filter((d) =>
    /^INBR-(TMP|EXCEL)-/i.test((d.regNumber || '').trim())
  ).length;

  const isGenogramNameHint = (text?: string | null): boolean =>
    /(genogram|genealog|ascend|decend|descend|ancestr|arbol)/i.test(text || '');

  const isCamadaNameHint = (text?: string | null): boolean =>
    /(camada|camadas|litter|cachorros)/i.test(text || '');

  const isSpecialEditionNameHint = (text?: string | null): boolean =>
    /(edicion\s*especial|especial|special\s*edition|ed\.?\s*esp|gold\s*edition)/i.test(text || '');

  const inferCountryFromText = (text?: string | null): string => {
    const t = normalizePedigreeText(text);
    if (!t) return 'México';
    if (/(COLOMBIA|MEDELLIN|BOGOTA|CALI|BARRANQUILLA)/.test(t)) return 'Colombia';
    if (/(\bUSA\b|EEUU|ESTADOS UNIDOS|UNITED STATES|\bTEXAS\b|HOUSTON|CALIFORNIA|FLORIDA|PUERTO RICO)/.test(t)) {
      return t.includes('PUERTO RICO') ? 'Puerto Rico' : 'USA';
    }
    if (/(ECUADOR|GUAYAQUIL|QUITO)/.test(t)) return 'Ecuador';
    if (/(\bPERU\b|LIMA)/.test(t)) return 'Perú';
    if (/(ESPANA|SPAIN|MADRID|BARCELONA)/.test(t)) return 'España';
    if (/(CHILE|SANTIAGO)/.test(t)) return 'Chile';
    if (/(ARGENTINA|BUENOS AIRES)/.test(t)) return 'Argentina';
    if (/(COSTA RICA|SAN JOSE)/.test(t)) return 'Costa Rica';
    if (/(PANAMA)/.test(t)) return 'Panamá';
    if (/(GUATEMALA)/.test(t)) return 'Guatemala';
    if (/(HONDURAS)/.test(t)) return 'Honduras';
    if (/(EL SALVADOR|SALVADOR)/.test(t)) return 'El Salvador';
    if (/(DOMINICANA|SANTO DOMINGO)/.test(t)) return 'República Dominicana';
    if (/(BRASIL|BRAZIL)/.test(t)) return 'Brasil';
    if (/(VENEZUELA|CARACAS)/.test(t)) return 'Venezuela';
    if (/(BOLIVIA)/.test(t)) return 'Bolivia';
    if (/(URUGUAY)/.test(t)) return 'Uruguay';
    if (/(PARAGUAY)/.test(t)) return 'Paraguay';
    if (/(CANADA)/.test(t)) return 'Canadá';
    if (/(MEXICO|\bMX\b|CDMX|GUADALAJARA|MONTERREY|TOLUCA)/.test(t)) return 'México';
    return 'México';
  };

  const inferTableMetadata = (
    sheetName?: string,
    sourceFileName?: string | null
  ): { tableName: string; category: TableCategory; country: string } => {
    const cleanFileBase = (sourceFileName || '')
      .replace(/\.(xlsx|xls|csv)$/i, '')
      .replace(/\s+/g, ' ')
      .trim();
    const cleanSheet = (sheetName || '').replace(/\s+/g, ' ').trim();
    const isGenericSheet =
      !cleanSheet ||
      /^(hoja\s*\d*|sheet\s*\d*|table\s*\d*|datos|registros?|pagina\s*\d*)$/i.test(cleanSheet);
    const tableName = !isGenericSheet
      ? cleanSheet
      : cleanFileBase || cleanSheet || 'TABLA INBR';

    const combinedHint = `${cleanSheet} ${cleanFileBase}`;
    const category: TableCategory = isGenogramNameHint(combinedHint)
      ? 'GENOGRAMA'
      : isSpecialEditionNameHint(combinedHint)
      ? 'EDICION_ESPECIAL'
      : isCamadaNameHint(combinedHint)
      ? 'CAMADA'
      : 'OFICIAL';

    const country = inferCountryFromText(cleanSheet) !== 'México'
      ? inferCountryFromText(cleanSheet)
      : inferCountryFromText(cleanFileBase);

    return { tableName, category, country };
  };

  const buildGenogramStorageKey = (
    nameVal: string,
    sireVal: string,
    damVal: string,
    breedVal: string,
    colorVal: string,
    countryVal: string
  ): string => {
    const seed = [
      normalizePedigreeText(nameVal),
      normalizePedigreeText(sireVal),
      normalizePedigreeText(damVal),
      normalizePedigreeText(breedVal),
      normalizePedigreeText(colorVal),
      normalizePedigreeText(countryVal),
    ].join('|');
    let h1 = 2166136261;
    let h2 = 5381;
    for (let i = 0; i < seed.length; i++) {
      h1 ^= seed.charCodeAt(i);
      h1 = Math.imul(h1, 16777619);
      h2 = (Math.imul(h2, 33) ^ seed.charCodeAt(i)) >>> 0;
    }
    return `GENOREF-${(h1 >>> 0).toString(16).toUpperCase().padStart(8, '0')}${h2.toString(16).toUpperCase().padStart(8, '0').slice(0, 4)}`;
  };

  const normalizeKey = (key: string): string => {
    return key
      .toLowerCase()
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/[^a-z0-9]/g, '');
  };

  const cellToCleanText = (val: unknown): string => {
    if (val === null || val === undefined) return '';
    if (typeof val === 'number') {
      if (!Number.isFinite(val)) return '';
      if (Number.isInteger(val)) return val.toFixed(0);
      return String(val).trim();
    }
    if (val instanceof Date && !Number.isNaN(val.getTime())) {
      return val.toISOString().split('T')[0];
    }
    return String(val).replace(/\s+/g, ' ').trim();
  };

  const parseExcelDate = (val: unknown): string => {
    if (val === null || val === undefined || val === '') return 'SIN FECHA';
    if (val instanceof Date && !Number.isNaN(val.getTime())) {
      const y = val.getUTCFullYear();
      const m = String(val.getUTCMonth() + 1).padStart(2, '0');
      const d = String(val.getUTCDate()).padStart(2, '0');
      if (y >= 1950 && y <= 2100) return `${y}-${m}-${d}`;
    }
    if (typeof val === 'number' && Number.isFinite(val) && val >= 20000 && val <= 80000) {
      const parsed = XLSX.SSF?.parse_date_code ? XLSX.SSF.parse_date_code(val) : null;
      if (parsed && parsed.y >= 1950 && parsed.y <= 2100) {
        return `${parsed.y}-${String(parsed.m).padStart(2, '0')}-${String(parsed.d).padStart(2, '0')}`;
      }
    }
    const raw = String(val).replace(/\s+/g, ' ').trim();
    if (!raw) return 'SIN FECHA';
    const iso = raw.match(/^(\d{4})[-/](\d{1,2})[-/](\d{1,2})/);
    if (iso) {
      return `${iso[1]}-${iso[2].padStart(2, '0')}-${iso[3].padStart(2, '0')}`;
    }
    const dmy = raw.match(/^(\d{1,2})[-/](\d{1,2})[-/](\d{4})$/);
    if (dmy) {
      const a = Number(dmy[1]);
      const b = Number(dmy[2]);
      const y = dmy[3];
      const day = a > 12 ? a : b > 12 ? b : a;
      const month = a > 12 ? b : b > 12 ? a : b;
      return `${y}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
    }
    return raw;
  };

  const parseSheetRows = (
    worksheet: XLSX.WorkSheet,
    sheetOffset: number,
    sheetName?: string,
    overrides?: ManualColumnMap,
    mode: ImportMode = 'official',
    sourceFileName?: string | null
  ): { rows: DogRecord[]; cols: DetectedColumnsSummary; missingRegs: number; headers: string[]; meta: { tableName: string; category: TableCategory; country: string } } => {
    const meta = inferTableMetadata(sheetName, sourceFileName);
    const aoa: any[][] = XLSX.utils.sheet_to_json(worksheet, { header: 1, defval: '' }) as any[][];
    if (!aoa || aoa.length === 0) {
      return { rows: [], cols: {}, missingRegs: 0, headers: [], meta };
    }

    let headerRowIdx = 0;
    let bestScore = -1;
    const headerKeywords = [
      'registro', 'folio', 'microchip', 'chip', 'nombre', 'ejemplar',
      'raza', 'breed', 'padre', 'madre', 'propietario', 'color', 'sexo',
      'nacimiento', 'criador', 'pedigri', 'pedigree', 'camada', 'perro'
    ];
    for (let r = 0; r < Math.min(25, aoa.length); r++) {
      const rowCells = (aoa[r] || []).map((c) => normalizeKey(cellToCleanText(c)));
      const matchedKeywords = new Set<string>();
      let score = 0;
      rowCells.forEach((cell) => {
        if (!cell) return;
        const hit = headerKeywords.find((kw) => cell.includes(kw));
        if (hit) {
          score += matchedKeywords.has(hit) ? 0.5 : 2;
          matchedKeywords.add(hit);
        } else if (cell === 'no' || cell === 'nro' || cell === 'num' || cell === 'id') {
          score += 1;
        }
      });
      if (score > bestScore) {
        bestScore = score;
        headerRowIdx = r;
      }
    }

    if (bestScore < 1) {
      // Fallback: pick first row with >= 3 short non-empty cells if sheet uses custom/empty headers
      const fallbackIdx = aoa.slice(0, 25).findIndex(
        (row) => (row || []).filter((c) => {
          const txt = cellToCleanText(c);
          return txt.length > 0 && txt.length <= 45;
        }).length >= 2
      );
      if (fallbackIdx === -1) {
        return { rows: [], cols: {}, missingRegs: 0, headers: [], meta };
      }
      headerRowIdx = fallbackIdx;
    }

    const rawJsonAll: any[] = XLSX.utils.sheet_to_json(worksheet, {
      defval: '',
      range: headerRowIdx,
    });

    const rawJson = rawJsonAll.filter((row) =>
      Object.values(row).some((v) => cellToCleanText(v) !== '')
    );

    if (!rawJson || rawJson.length === 0) {
      return { rows: [], cols: {}, missingRegs: 0, headers: [], meta };
    }

    const headerKeys = Object.keys(rawJson[0] || {});
    const matchHeader = (patterns: string[], exclude: string[] = []): string | undefined => {
      for (const p of patterns) {
        for (const k of headerKeys) {
          const norm = normalizeKey(k);
          if (!norm) continue;
          if (exclude.some((ex) => norm.includes(ex))) continue;
          if (norm === p) return k;
        }
      }
      for (const p of patterns) {
        if (p.length < 3) continue; // Avoid false substring matches for short tokens like 'n', 'no', 'id'
        for (const k of headerKeys) {
          const norm = normalizeKey(k);
          if (!norm) continue;
          if (exclude.some((ex) => norm.includes(ex))) continue;
          if (norm.includes(p)) return k;
        }
      }
      return undefined;
    };

    const resolveOverride = (field: ColumnMapField, autoVal?: string): string | undefined => {
      const ov = overrides?.[field];
      if (ov === '__NONE__') return undefined;
      if (ov && headerKeys.includes(ov)) return ov;
      return autoVal;
    };

    const regHeaderPatterns =
      mode === 'genograma'
        ? [
            'numeroregistro', 'noregistro', 'nroregistro', 'numero_registro', 'numregistro', 'nregistro',
            'noreg', 'nreg', 'folioregistro', 'folioinbr', 'folio', 'certificado', 'matricula',
            'registro', 'regnumber', 'reg', 'codigo', 'clave'
          ]
        : [
            'numeroregistro', 'noregistro', 'nroregistro', 'numero_registro', 'numregistro', 'nregistro',
            'noreg', 'nreg', 'folioregistro', 'folioinbr', 'folio', 'certificado', 'matricula',
            'registro', 'regnumber', 'reg', 'consecutivo', 'expediente', 'libro', 'asiento',
            'pedigri', 'pedigree', 'codigo', 'clave', 'numero', 'nro', 'num', 'no', 'n', 'inbr', 'id'
          ];

    let regCol = resolveOverride(
      'reg',
      matchHeader(
        regHeaderPatterns,
        ['padre', 'madre', 'sire', 'dam', 'fecha', 'tipo', 'region', 'estado', 'anterior', 'previo', 'chip', 'microchip', 'tel', 'telefono', 'cel', 'abuelo', 'abuela']
      )
    );
    let chipCol = resolveOverride(
      'chip',
      matchHeader(
        ['microchip', 'chip', 'iso', 'rfid', 'nochip', 'numerodechip', 'numchip'],
        ['padre', 'madre', 'sire', 'dam']
      )
    );
    // Prioritize explicit dog-name columns BEFORE generic 'nombre' so owner columns named 'NOMBRE' never overwrite 'EJEMPLAR'
    let nameCol = resolveOverride(
      'name',
      matchHeader(
        ['nombreejemplar', 'nombredelperro', 'nombreperro', 'nombrecanino', 'ejemplar', 'ejemplares', 'perro', 'canino', 'mascota', 'cachorro', 'cria', 'hijo', 'descendiente', 'sujeto', 'dogname', 'nombre', 'nombres', 'name'],
        ['padre', 'madre', 'sire', 'dam', 'propietario', 'dueno', 'criador', 'owner', 'cliente', 'solicitante']
      )
    );
    let breedCol = resolveOverride(
      'breed',
      matchHeader(
        ['raza', 'razacanina', 'razadelperro', 'razadelejemplar', 'breed', 'dogbreed', 'especie', 'razayvariedad', 'subraza', 'razapureza'],
        ['padre', 'madre', 'sire', 'dam']
      )
    );
    const varietyCol = resolveOverride('variety', matchHeader(['variedad', 'subvariedad', 'variety', 'clase', 'tamano'], ['registro', 'raza']));
    let genderCol = resolveOverride('gender', matchHeader(['sexo', 'gender', 'sex']));
    const colorCol = resolveOverride('color', matchHeader(['color', 'manto', 'marcas', 'capa']));
    const dobCol = resolveOverride('dob', matchHeader(['fechanac', 'fechadenacimiento', 'nacimiento', 'dob', 'fecha'], ['registro']));
    const sireCol = resolveOverride('sire', matchHeader(['padre', 'sire', 'papa', 'idpadre', 'nombredelpadre', 'nombrepadre'], ['madre', 'dam', 'mama', 'regpadre', 'sirereg']));
    const sireRegCol = resolveOverride('sireReg', matchHeader(['regpadre', 'sirereg', 'regsire', 'foliopadre']));
    const damCol = resolveOverride('dam', matchHeader(['madre', 'dam', 'mama', 'idmadre', 'nombredelamadre', 'nombremadre'], ['padre', 'sire', 'papa', 'regmadre', 'damreg']));
    const damRegCol = resolveOverride('damReg', matchHeader(['regmadre', 'damreg', 'regdam', 'foliomadre']));
    let ownerCol = resolveOverride(
      'owner',
      matchHeader(
        ['propietario', 'propietarionombre', 'nombrepropietario', 'dueno', 'duenonombre', 'owner', 'titular', 'cliente', 'solicitante', 'nombrecliente'],
        ['padre', 'madre', 'sire', 'dam']
      )
    );
    const breederCol = resolveOverride('breeder', matchHeader(['criador', 'breeder', 'criadero', 'kennel'], ['padre', 'madre', 'sire', 'dam']));
    const countryCol = resolveOverride('country', matchHeader(['pais', 'country', 'nacion', 'origen']));
    const pointsCol = resolveOverride('points', matchHeader(['points', 'puntos', 'pts']));
    const titlesCol = resolveOverride('titles', matchHeader(['titulos', 'titles', 'campeonato']));
    const photoCol = resolveOverride('photo', matchHeader(['foto', 'fotos', 'imagen', 'image', 'imageurl', 'photo', 'photourl', 'urlfoto', 'fotourl']));
    const gpPaternalSireCol = matchHeader(['abuelopaterno1', 'abuelopaterno', 'abuelop1', 'abuelop', 'siresire', 'padrepadre']);
    const gpPaternalDamCol = matchHeader(['abuelapaterna1', 'abuelapaterna', 'abuelap1', 'abuelap', 'siredam', 'madrepadre']);
    const gpMaternalSireCol = matchHeader(['abuelomaterno2', 'abuelomaterno1', 'abuelomaterno', 'abuelom2', 'abuelom', 'damsire', 'padremadre']);
    const gpMaternalDamCol = matchHeader(['abuelamaterna2', 'abuelamaterna1', 'abuelamaterna', 'abuelam2', 'abuelam', 'damdam', 'madremadre']);
    const ggpSSSireCol = matchHeader(['bisabuelop1', 'bisabuelopaterno1', 'bisabueloss'], ['color']);
    const ggpSSDamCol = matchHeader(['bisabuelap1', 'bisabuelapaterna1', 'bisabuelosd'], ['color']);
    const ggpSDSireCol = matchHeader(['bisabuelom1', 'bisabuelopm1', 'bisabuelods'], ['color']);
    const ggpSDDamCol = matchHeader(['bisabuelam1', 'bisabuelamm1', 'bisabuelodd'], ['color']);
    const ggpDSSireCol = matchHeader(['bisabuelop2', 'bisabuelomaterno1', 'bisabueloms'], ['color']);
    const ggpDSDamCol = matchHeader(['bisabuelap2', 'bisabuelamaterna1', 'bisabuelomd'], ['color']);
    const ggpDDSireCol = matchHeader(['bisabuelom2', 'bisabuelomaterno2'], ['color']);
    const ggpDDDamCol = matchHeader(['bisabuelam2', 'bisabuelamaterna2'], ['color']);

    // If dog name came from 'EJEMPLAR'/'PERRO' and there is an unused 'NOMBRE' column, use it for Propietario
    if (!ownerCol && !overrides?.owner && nameCol && !normalizeKey(nameCol).startsWith('nombre')) {
      const candidateOwner = headerKeys.find((k) => {
        if (k === nameCol || k === sireCol || k === damCol || k === breederCol) return false;
        const norm = normalizeKey(k);
        return norm === 'nombre' || norm === 'nombrecompleto' || norm === 'nombreapellidos';
      });
      if (candidateOwner) {
        ownerCol = candidateOwner;
      }
    }

    // Content-based column fallback for headers named '#', 'N°', '__EMPTY', or non-standard names
    const sampleRows = rawJson.slice(0, 40);
    const getColValues = (k: string) =>
      sampleRows.map((r) => cellToCleanText(r[k])).filter((v) => v !== '');
    const getUsedKeys = () =>
      new Set(
        [
          regCol, chipCol, nameCol, breedCol, varietyCol, genderCol, colorCol, dobCol,
          sireCol, sireRegCol, damCol, damRegCol, ownerCol, breederCol, countryCol, pointsCol, titlesCol
        ].filter(Boolean) as string[]
      );

    // If an ambiguous header ('no', 'num', 'numero', 'n', 'id') only contains sequential 1..9999 row indices, don't treat it as an INBR folio
    if (regCol && !overrides?.reg) {
      const regHeaderNorm = normalizeKey(regCol);
      if (['no', 'nro', 'num', 'numero', 'n', 'id'].includes(regHeaderNorm)) {
        const regVals = getColValues(regCol);
        if (regVals.length > 0 && regVals.every((v) => /^\d{1,4}$/.test(v.trim()))) {
          regCol = undefined;
        }
      }
    }

    if (!regCol && overrides?.reg !== '__NONE__' && mode !== 'genograma') {
      const used = getUsedKeys();
      let bestKey: string | undefined;
      let bestHits = 0;
      const minNeeded = rawJson.length === 1 ? 1 : 2;
      for (const k of headerKeys) {
        if (used.has(k)) continue;
        const norm = normalizeKey(k);
        if (['padre', 'madre', 'sire', 'dam', 'chip', 'microchip', 'tel', 'telefono', 'cel', 'fecha'].some((ex) => norm.includes(ex))) {
          continue;
        }
        const vals = getColValues(k);
        if (vals.length < minNeeded) continue;
        const hits = vals.filter((v) => {
          const clean = v.replace(/\*/g, '').trim();
          const digits = clean.replace(/\D/g, '');
          if (digits.length >= 10 && /^\d+$/.test(clean.replace(/[\s-]/g, ''))) return false;
          return /^\*?(?:INBR[-_\s]?)?(?:[A-Z]{1,6}[-_\s]?\d{2,8}|[A-Z]{1,4}\d{2,8}[A-Z]?|C\d{2,8})\*?$/i.test(clean);
        }).length;
        if (hits >= minNeeded && hits / vals.length >= 0.25 && hits > bestHits) {
          bestHits = hits;
          bestKey = k;
        }
      }
      if (bestKey) regCol = bestKey;
    }

    if (!chipCol) {
      const used = getUsedKeys();
      let bestKey: string | undefined;
      let bestHits = 0;
      const minNeeded = rawJson.length === 1 ? 1 : 2;
      for (const k of headerKeys) {
        if (used.has(k)) continue;
        const norm = normalizeKey(k);
        if (['padre', 'madre', 'sire', 'dam', 'tel', 'telefono', 'cel', 'whats', 'fecha', 'nac'].some((ex) => norm.includes(ex))) {
          continue;
        }
        const vals = getColValues(k);
        if (vals.length < minNeeded) continue;
        const hits = vals.filter((v) => {
          const clean = v.replace(/[\s-]/g, '');
          if (/^\d{10,16}$/.test(clean)) return true;
          if (/^PER-\d{4,}$/i.test(v.trim())) return true;
          if (/^[0-9A-F]{8,12}$/i.test(clean) && /\d/.test(clean)) return true;
          return false;
        }).length;
        if (hits >= minNeeded && hits / vals.length >= 0.25 && hits > bestHits) {
          bestHits = hits;
          bestKey = k;
        }
      }
      if (bestKey) chipCol = bestKey;
    }

    if (!breedCol) {
      const used = getUsedKeys();
      let bestKey: string | undefined;
      let bestHits = 0;
      const breedRegex = /bully|spitz|pomeran|dachshund|salchicha|shar\s?pei|bulldog|pastor|corso|doberman|rottweiler|chihuahua|pug|poodle|caniche|schnauzer|shih\s?tzu|golden|pit\s?bull|apbt|nano|exotic|boxer|akita|husky|terrier|malinois/i;
      for (const k of headerKeys) {
        if (used.has(k)) continue;
        const norm = normalizeKey(k);
        if (['padre', 'madre', 'sire', 'dam', 'propietario', 'criador'].some((ex) => norm.includes(ex))) {
          continue;
        }
        const vals = getColValues(k);
        if (vals.length === 0) continue;
        const hits = vals.filter((v) => breedRegex.test(v)).length;
        if (hits >= 1 && hits / vals.length >= 0.25 && hits > bestHits) {
          bestHits = hits;
          bestKey = k;
        }
      }
      if (bestKey) breedCol = bestKey;
    }

    if (!genderCol) {
      const used = getUsedKeys();
      let bestKey: string | undefined;
      let bestHits = 0;
      for (const k of headerKeys) {
        if (used.has(k)) continue;
        const vals = getColValues(k);
        if (vals.length === 0) continue;
        const hits = vals.filter((v) => /^(macho|hembra|m|h|male|female|f)$/i.test(v.trim())).length;
        if (hits >= 1 && hits / vals.length >= 0.4 && hits > bestHits) {
          bestHits = hits;
          bestKey = k;
        }
      }
      if (bestKey) genderCol = bestKey;
    }

    const colsSummary: DetectedColumnsSummary = {
      reg: regCol,
      chip: chipCol,
      name: nameCol,
      breed: breedCol,
      gender: genderCol,
      color: colorCol,
      dob: dobCol,
      sire: sireCol,
      sireReg: sireRegCol,
      dam: damCol,
      damReg: damRegCol,
      owner: ownerCol,
      breeder: breederCol,
      country: countryCol,
      variety: varietyCol,
      points: pointsCol,
      titles: titlesCol,
      photo: photoCol,
    };

    const mappedHeadersSet = new Set(
      Object.values(colsSummary).filter(Boolean) as string[]
    );

    const rows: DogRecord[] = [];
    let missingRegs = 0;
    rawJson.forEach((row, index) => {
      const regRaw = regCol ? cellToCleanText(row[regCol]) : '';
      const chip = chipCol ? cellToCleanText(row[chipCol]) : '';
      let name = nameCol ? cellToCleanText(row[nameCol]) : '';

      // Skip rows that have no folio, no chip, and no dog name
      if (!regRaw && !chip && !name) {
        return;
      }

      if (!regRaw) {
        missingRegs++;
      }

      const chipDigits = chip.replace(/\D/g, '');
      const rawRegCandidate = regRaw.replace(/\*/g, '').trim().toUpperCase();
      const isNonFolioPlaceholder = /^(SI|NO|UKC|ABKC|AKC|FCI|AEKC|XXX|N\/A|NONE|NULL|SIN\s*FOLIO.*|PENDIENTE.*|EN\s*TRAMITE.*|POR\s*REGISTRAR|NINGUNO|-+|—)$/i.test(
        rawRegCandidate
      );
      const cleanRawReg = isNonFolioPlaceholder ? '' : rawRegCandidate;
      const effectiveCategory: TableCategory =
        mode === 'genograma'
          ? 'GENOGRAMA'
          : mode === 'camada'
          ? 'CAMADA'
          : mode === 'edicion_especial'
          ? 'EDICION_ESPECIAL'
          : mode === 'official'
          ? meta.category === 'GENOGRAMA'
            ? 'OFICIAL'
            : meta.category
          : meta.category;
      const isRowGenogramaRef = effectiveCategory === 'GENOGRAMA' || (!cleanRawReg && chipDigits.length < 6);
      const reg = cleanRawReg || (!isRowGenogramaRef && chipDigits.length >= 6 ? `SIN-FOLIO-${chipDigits}` : '');

      const sire = (sireCol ? cellToCleanText(row[sireCol]) : '') || 'SIN REGISTRO';
      const sireReg = (sireRegCol ? cellToCleanText(row[sireRegCol]) : '') || '—';
      const dam = (damCol ? cellToCleanText(row[damCol]) : '') || 'SIN REGISTRO';
      const damReg = (damRegCol ? cellToCleanText(row[damRegCol]) : '') || '—';
      let owner = (ownerCol ? cellToCleanText(row[ownerCol]) : '') || 'Criadero Oficial INBR';

      const isCamada =
        !isRowGenogramaRef &&
        (effectiveCategory === 'CAMADA' || /^(?:CA|CU|CPR|CGTB|CKM|CTRI|SBCC|C)\d/i.test(reg));
      const finalCategory: TableCategory = isRowGenogramaRef
        ? 'GENOGRAMA'
        : effectiveCategory === 'EDICION_ESPECIAL'
        ? 'EDICION_ESPECIAL'
        : isCamada
        ? 'CAMADA'
        : 'OFICIAL';

      if (isCamada && (!name || name.toUpperCase() === sire.toUpperCase() || name.toUpperCase() === dam.toUpperCase())) {
        name = `CACHORRO ${reg.toUpperCase()}`;
      } else if (!name) {
        name = cleanRawReg ? `EJEMPLAR ${cleanRawReg}` : `ANCESTRO GENOGRAMA #${sheetOffset + index + 1}`;
      }

      if (
        (sire !== 'SIN REGISTRO' && owner.toUpperCase() === sire.toUpperCase()) ||
        (dam !== 'SIN REGISTRO' && owner.toUpperCase() === dam.toUpperCase())
      ) {
        owner = 'Criadero Oficial INBR';
      }

      const rawBreed = breedCol ? cellToCleanText(row[breedCol]) : '';
      const breed = resolveOfficialBreed(reg || name, rawBreed, sheetName);
      const variety =
        (varietyCol ? cellToCleanText(row[varietyCol]) : '') ||
        (isRowGenogramaRef
          ? 'Base Genograma'
          : finalCategory === 'EDICION_ESPECIAL'
          ? 'Edición Especial'
          : isCamada
          ? 'Camada Registrada'
          : 'Standard');
      const genderRaw = (genderCol ? cellToCleanText(row[genderCol]) : '').toLowerCase();
      const gender: 'Macho' | 'Hembra' =
        genderRaw.startsWith('h') || genderRaw.startsWith('f') ? 'Hembra' : 'Macho';
      const color = (colorCol ? cellToCleanText(row[colorCol]) : '') || 'SIN ESPECIFICAR';
      const dob = dobCol ? parseExcelDate(row[dobCol]) : 'SIN FECHA';
      const breeder = (breederCol ? cellToCleanText(row[breederCol]) : '') || owner;
      const country = (countryCol ? cellToCleanText(row[countryCol]) : '') || meta.country || 'México';
      const pointsRaw = pointsCol ? cellToCleanText(row[pointsCol]) : '';
      const points = parseInt(pointsRaw, 10) || 0;
      const titlesRaw = titlesCol ? cellToCleanText(row[titlesCol]) : '';
      const titles = titlesRaw ? titlesRaw.split(/[,;/]/).map((t) => t.trim()).filter(Boolean) : [];

      const gpSS = gpPaternalSireCol ? cellToCleanText(row[gpPaternalSireCol]) : '';
      const gpSD = gpPaternalDamCol ? cellToCleanText(row[gpPaternalDamCol]) : '';
      const gpDS = gpMaternalSireCol ? cellToCleanText(row[gpMaternalSireCol]) : '';
      const gpDD = gpMaternalDamCol ? cellToCleanText(row[gpMaternalDamCol]) : '';
      const ggp1 = ggpSSSireCol ? cellToCleanText(row[ggpSSSireCol]) : '';
      const ggp2 = ggpSSDamCol ? cellToCleanText(row[ggpSSDamCol]) : '';
      const ggp3 = ggpSDSireCol ? cellToCleanText(row[ggpSDSireCol]) : '';
      const ggp4 = ggpSDDamCol ? cellToCleanText(row[ggpSDDamCol]) : '';
      const ggp5 = ggpDSSireCol ? cellToCleanText(row[ggpDSSireCol]) : '';
      const ggp6 = ggpDSDamCol ? cellToCleanText(row[ggpDSDamCol]) : '';
      const ggp7 = ggpDDSireCol ? cellToCleanText(row[ggpDDSireCol]) : '';
      const ggp8 = ggpDDDamCol ? cellToCleanText(row[ggpDDDamCol]) : '';
      const hasAnyGp = Boolean(gpSS || gpSD || gpDS || gpDD || ggp1 || ggp2 || ggp3 || ggp4 || ggp5 || ggp6 || ggp7 || ggp8);

      const extraFields: Record<string, string> = {};
      headerKeys.forEach((hk) => {
        if (!mappedHeadersSet.has(hk) && !hk.startsWith('__EMPTY')) {
          const valStr = cellToCleanText(row[hk]);
          if (valStr) {
            extraFields[hk] = valStr;
          }
        }
      });

      const storageKey = isRowGenogramaRef
        ? (cleanRawReg
            ? (cleanRawReg.startsWith('GENOREF-') ? cleanRawReg : `GENOREF-${cleanRawReg}`)
            : buildGenogramStorageKey(name, sire, dam, breed, color, country))
        : reg;

      const rawPhotoCell = photoCol ? cellToCleanText(row[photoCol]) : '';
      const resolvedRowPhoto =
        rawPhotoCell && (/^https?:\/\//i.test(rawPhotoCell) || rawPhotoCell.startsWith('/'))
          ? rawPhotoCell
          : getBreedImageByIdOrName(breed, reg || name);

      rows.push({
        regNumber: reg,
        storageKey,
        isGenogramRef: isRowGenogramaRef,
        sourceTable: meta.tableName,
        tableCategory: finalCategory,
        microchip: chip,
        name: name.toUpperCase(),
        breed,
        variety,
        gender,
        color,
        dob,
        owner,
        breeder,
        country,
        sire,
        sireReg,
        dam,
        damReg,
        points,
        titles,
        imageUrl: resolvedRowPhoto,
        status: 'ACTIVE_VALIDATED',
        extraFields: Object.keys(extraFields).length > 0 ? extraFields : undefined,
        genogram: hasAnyGp
          ? {
              sire: {
                name: sire,
                reg: sireReg !== '—' ? sireReg : '',
                titles: [],
                sire: { name: gpSS || 'SIN REGISTRO', reg: '', titles: [], sire: ggp1 || '', dam: ggp2 || '' },
                dam: { name: gpSD || 'SIN REGISTRO', reg: '', titles: [], sire: ggp3 || '', dam: ggp4 || '' },
              },
              dam: {
                name: dam,
                reg: damReg !== '—' ? damReg : '',
                titles: [],
                sire: { name: gpDS || 'SIN REGISTRO', reg: '', titles: [], sire: ggp5 || '', dam: ggp6 || '' },
                dam: { name: gpDD || 'SIN REGISTRO', reg: '', titles: [], sire: ggp7 || '', dam: ggp8 || '' },
              },
            }
          : undefined,
      });
    });

    return { rows, cols: colsSummary, missingRegs, headers: headerKeys, meta };
  };

  const extractFromWorkbook = (
    workbook: XLSX.WorkBook,
    sheetChoice: string,
    customOverrides?: ManualColumnMap,
    explicitMode?: ImportMode,
    sourceFileName?: string | null
  ) => {
    const targets =
      sheetChoice === '__ALL__'
        ? workbook.SheetNames
        : [sheetChoice].filter((s) => workbook.Sheets[s]);

    const requestedMode: ImportMode = explicitMode || 'auto';
    const effectiveFileName = sourceFileName ?? fileName;

    let allDogs: DogRecord[] = [];
    let firstCols: DetectedColumnsSummary | null = null;
    let firstHeaders: string[] = [];
    let totalMissingRegs = 0;
    const tableBadges: DetectedTableBadge[] = [];
    let anyAutoGenograma = false;

    targets.forEach((sheetName) => {
      const ws = workbook.Sheets[sheetName];
      if (!ws) return;

      const sheetMeta = inferTableMetadata(sheetName, effectiveFileName);
      let sheetMode: ImportMode = requestedMode;

      if (requestedMode === 'auto') {
        if (sheetMeta.category === 'GENOGRAMA') {
          sheetMode = 'genograma';
          anyAutoGenograma = true;
        } else if (sheetMeta.category === 'CAMADA') {
          sheetMode = 'camada';
        } else if (sheetMeta.category === 'EDICION_ESPECIAL') {
          sheetMode = 'edicion_especial';
        } else {
          sheetMode = 'official';
        }
      }

      let parsed = parseSheetRows(ws, allDogs.length, sheetName, customOverrides, sheetMode, effectiveFileName);

      // Auto-detect Genograma on a per-sheet basis when 85%+ of its rows have no folio
      if (
        requestedMode === 'auto' &&
        sheetMode !== 'genograma' &&
        parsed.rows.length > 0 &&
        !parsed.cols.reg &&
        parsed.missingRegs >= Math.ceil(parsed.rows.length * 0.85)
      ) {
        parsed = parseSheetRows(ws, allDogs.length, sheetName, customOverrides, 'genograma', effectiveFileName);
        anyAutoGenograma = true;
        sheetMode = 'genograma';
      }

      if (parsed.rows.length > 0) {
        if (!firstCols) firstCols = parsed.cols;
        if (firstHeaders.length === 0 && parsed.headers.length > 0) firstHeaders = parsed.headers;
        totalMissingRegs += parsed.missingRegs;
        allDogs = allDogs.concat(parsed.rows);

        const resolvedCat: TableCategory =
          sheetMode === 'genograma'
            ? 'GENOGRAMA'
            : sheetMode === 'camada'
            ? 'CAMADA'
            : sheetMode === 'edicion_especial'
            ? 'EDICION_ESPECIAL'
            : parsed.meta.category;

        tableBadges.push({
          tableName: parsed.meta.tableName,
          category: resolvedCat,
          country: parsed.meta.country,
          count: parsed.rows.length,
        });
      }
    });

    if (allDogs.length === 0) {
      throw new Error('No se encontraron columnas o filas válidas en el archivo Excel (ej. Registro, Nombre, Microchip, Raza).');
    }

    // Within the SAME Excel workbook: if a sheet without folios duplicates an official sheet in the same file, merge its genogram/extraFields onto the official row
    const isSyntheticDog = (d: DogRecord) =>
      Boolean(d.isGenogramRef) ||
      !d.regNumber ||
      /^(SIN-FOLIO-|INBR-EXCEL-|INBR-TMP-|GENOREF-|REG-)/.test(d.regNumber.trim().toUpperCase());
    const workbookOfficials = allDogs.filter((d) => !isSyntheticDog(d));
    if (workbookOfficials.length > 0) {
      const wbByName = new Map<string, number[]>();
      allDogs.forEach((d, idx) => {
        if (isSyntheticDog(d)) return;
        const n = normalizePedigreeAlnum(d.name);
        if (!n || n.startsWith('EJEMPLAR') || n.startsWith('CACHORRO')) return;
        if (!wbByName.has(n)) wbByName.set(n, []);
        wbByName.get(n)!.push(idx);
      });
      const seenSynChip = new Set<string>();
      allDogs = allDogs.filter((d) => {
        if (!isSyntheticDog(d)) return true;
        const n = normalizePedigreeAlnum(d.name);
        if (!n || n.startsWith('EJEMPLAR') || n.startsWith('CACHORRO') || n.startsWith('ANCESTRO')) return true;
        const c = (d.microchip || '').replace(/\D/g, '');
        if (c.length >= 8) {
          if (seenSynChip.has(`${n}__${c}`)) return false;
          seenSynChip.add(`${n}__${c}`);
        }
        const cands = wbByName.get(n);
        if (!cands || cands.length === 0) return true;
        const s = !isPlaceholderAncestor(d.sire) ? normalizePedigreeAlnum(d.sire) : '';
        const m = !isPlaceholderAncestor(d.dam) ? normalizePedigreeAlnum(d.dam) : '';
        const matchIdx = cands.find((idx) => {
          const off = allDogs[idx];
          if (c.length >= 8 && (off.microchip || '').replace(/\D/g, '') === c) return true;
          const op = !isPlaceholderAncestor(off.sire) ? normalizePedigreeAlnum(off.sire) : '';
          const om = !isPlaceholderAncestor(off.dam) ? normalizePedigreeAlnum(off.dam) : '';
          return Boolean((s && op && (op === s || op.includes(s))) || (m && om && (om === m || om.includes(m))));
        }) ?? (cands.length === 1 && (d.name || '').trim().split(/\s+/).length >= 2 ? cands[0] : undefined);

        if (matchIdx !== undefined) {
          const off = allDogs[matchIdx];
          allDogs[matchIdx] = {
            ...off,
            genogram: off.genogram || d.genogram,
            extraFields: off.extraFields || d.extraFields ? { ...(d.extraFields || {}), ...(off.extraFields || {}) } : undefined,
          };
          return false;
        }
        return true;
      });
    }

    const activeMode: ImportMode =
      requestedMode !== 'auto'
        ? requestedMode
        : tableBadges.length > 0 && tableBadges.every((t) => t.category === 'GENOGRAMA')
        ? 'genograma'
        : tableBadges.length === 1 && tableBadges[0].category === 'CAMADA'
        ? 'camada'
        : tableBadges.length === 1 && tableBadges[0].category === 'EDICION_ESPECIAL'
        ? 'edicion_especial'
        : 'auto';

    setAutoDetectedGenograma(anyAutoGenograma);
    setDetectedTables(tableBadges);
    setImportMode(activeMode);

    const seenReg = new Set<string>();
    const dupRegs = new Set<string>();
    const seenChip = new Set<string>();
    const dupChips = new Set<string>();
    let missingBreed = 0;

    allDogs.forEach((d) => {
      const regKey = (d.regNumber || '').trim().toUpperCase();
      if (regKey && !d.isGenogramRef) {
        if (seenReg.has(regKey)) dupRegs.add(regKey);
        else seenReg.add(regKey);
      }

      const chipDigits = (d.microchip || '').replace(/\D/g, '');
      if (chipDigits.length >= 8) {
        if (seenChip.has(chipDigits)) dupChips.add(chipDigits);
        else seenChip.add(chipDigits);
      }

      if (!d.breed || d.breed === 'SIN ESPECIFICAR') {
        missingBreed++;
      }
    });

    setDetectedCols(firstCols);
    setRawHeaders(firstHeaders);
    setDuplicateRegs(Array.from(dupRegs));
    setDuplicateChips(Array.from(dupChips));
    setMissingBreedCount(missingBreed);
    setMissingRegCount(totalMissingRegs);
    setParsedDogs(allDogs);
  };

  const parseExcelFile = (file: File) => {
    setIsProcessing(true);
    setErrorMessage(null);
    setImportSuccess(null);
    setCleanupNotice(null);
    setFileName(file.name);

    const reader = new FileReader();

    reader.onload = (e) => {
      try {
        const data = new Uint8Array(e.target?.result as ArrayBuffer);
        const workbook = XLSX.read(data, { type: 'array', cellDates: true });

        setWorkbookState(workbook);
        setSheetNames(workbook.SheetNames);
        const initialChoice = workbook.SheetNames.length > 1 ? '__ALL__' : workbook.SheetNames[0];
        setSelectedSheet(initialChoice);
        setColumnOverrides({});

        extractFromWorkbook(workbook, initialChoice, {}, undefined, file.name);
      } catch (err: any) {
        console.error(err);
        setParsedDogs([]);
        setDetectedCols(null);
        setRawHeaders([]);
        setErrorMessage(err.message || 'Error al procesar el archivo Excel. Asegúrate de que sea un archivo .xlsx, .xls o .csv.');
      } finally {
        setIsProcessing(false);
      }
    };

    reader.onerror = () => {
      setParsedDogs([]);
      setDetectedCols(null);
      setRawHeaders([]);
      setErrorMessage('No se pudo leer el archivo desde tu dispositivo. Verifica que el archivo Excel no esté dañado o abierto en otro programa.');
      setIsProcessing(false);
    };

    reader.readAsArrayBuffer(file);
  };

  const handleSheetChange = (choice: string) => {
    setSelectedSheet(choice);
    if (!workbookState) return;
    setErrorMessage(null);
    setColumnOverrides({});
    try {
      extractFromWorkbook(workbookState, choice, {}, undefined, fileName);
    } catch (err: any) {
      setParsedDogs([]);
      setErrorMessage(err.message || 'Esta pestaña no contiene registros válidos.');
    }
  };

  const handleImportModeChange = (nextMode: ImportMode) => {
    setImportMode(nextMode);
    setAutoDetectedGenograma(false);
    if (!workbookState) return;
    setErrorMessage(null);
    try {
      extractFromWorkbook(workbookState, selectedSheet, columnOverrides, nextMode, fileName);
    } catch (err: any) {
      setErrorMessage(err.message || 'No se pudo cambiar el modo de importación.');
    }
  };

  const handleManualColumnChange = (field: ColumnMapField, headerVal: string) => {
    const nextOverrides: ManualColumnMap = { ...columnOverrides, [field]: headerVal };
    setColumnOverrides(nextOverrides);
    if (!workbookState) return;
    setErrorMessage(null);
    try {
      extractFromWorkbook(workbookState, selectedSheet, nextOverrides, importMode, fileName);
    } catch (err: any) {
      setErrorMessage(err.message || 'No se pudo aplicar el mapeo seleccionado.');
    }
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files && e.target.files[0]) {
      parseExcelFile(e.target.files[0]);
    }
  };

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    setDragActive(false);

    if (e.dataTransfer.files && e.dataTransfer.files[0]) {
      parseExcelFile(e.dataTransfer.files[0]);
    }
  };

  const handleDragOver = (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    setDragActive(true);
  };

  const handleDragLeave = (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    setDragActive(false);
  };

  const handleUploadAnother = () => {
    setParsedDogs([]);
    setWorkbookState(null);
    setSheetNames([]);
    setDetectedCols(null);
    setRawHeaders([]);
    setColumnOverrides({});
    setDuplicateRegs([]);
    setDuplicateChips([]);
    setMissingBreedCount(0);
    setMissingRegCount(0);
    setFileName(null);
    setImportSuccess(null);
    setErrorMessage(null);
    if (fileInputRef.current) {
      fileInputRef.current.value = '';
    }
  };

  const handleCommitImport = async () => {
    if (parsedDogs.length === 0) return;

    setIsProcessing(true);
    setErrorMessage(null);
    setImportSuccess(null);
    setCleanupNotice(null);
    try {
      const committedMode = importMode;
      const res = await addDogsFromExcel(parsedDogs);
      if (res.supabaseSaved === 0) {
        setErrorMessage(
          res.errorMessage
            ? `No se pudieron guardar los registros en Supabase: ${res.errorMessage}`
            : 'No se pudo guardar ningún registro en Supabase. Verifica tu conexión e intenta nuevamente.'
        );
        return;
      }

      if (res.errorMessage) {
        setErrorMessage(
          `Se guardaron ${res.supabaseSaved} registros en Supabase, pero algunas filas tuvieron problema: ${res.errorMessage}`
        );
      }

      setImportSuccess({ count: res.supabaseSaved, mode: committedMode, tables: detectedTables });
      setParsedDogs([]);
      setDetectedTables([]);
      setWorkbookState(null);
      setSheetNames([]);
      setDetectedCols(null);
      setRawHeaders([]);
      setColumnOverrides({});
      setDuplicateRegs([]);
      setDuplicateChips([]);
      setMissingBreedCount(0);
      setMissingRegCount(0);
      setFileName(null);
      if (fileInputRef.current) {
        fileInputRef.current.value = '';
      }

      try {
        confetti({
          particleCount: 100,
          spread: 80,
          origin: { y: 0.5 },
          colors: ['#C9A86A', '#E7C888', '#10B981', '#FFFFFF'],
        });
      } catch (e) {}
    } catch (err: any) {
      setErrorMessage(err?.message || 'Error al guardar los ejemplares en la base de datos de Supabase.');
    } finally {
      setIsProcessing(false);
    }
  };

  const handleCleanupTempFolios = async () => {
    setConfirmCleanupOpen(false);
    setIsProcessing(true);
    setErrorMessage(null);
    setCleanupNotice(null);
    try {
      const res = await cleanupTempFolios();
      if (res.success) {
        setCleanupNotice(`Se limpiaron ${res.deletedCount ?? tempFolioDogsCount} registros fantasma sin afectar los folios oficiales reales.`);
      } else {
        setErrorMessage(res.error || 'No se pudieron eliminar los folios temporales.');
      }
    } finally {
      setIsProcessing(false);
    }
  };

  const handleDownloadTemplate = () => {
    const templateData = [
      {
        'N° REGISTRO': 'INBR-99001',
        'MICROCHIP (15 DÍGITOS)': '981098108429999',
        'NOMBRE DEL EJEMPLAR': 'EJEMPLO SHAR PEI',
        'RAZA': 'Shar Pei',
        'VARIEDAD': 'Standard',
        'SEXO': 'Macho',
        'COLOR': 'Fawn',
        'FECHA NACIMIENTO': '2023-04-12',
        'PADRE': 'PADRE EJEMPLO',
        'REG PADRE': 'INBR-84920',
        'MADRE': 'MADRE EJEMPLO',
        'REG MADRE': 'INBR-00192',
        'PROPIETARIO': 'Propietario Ejemplo',
        'CRIADERO': 'Criadero Ejemplo',
        'PAÍS': 'México',
        'PUNTOS': 0,
        'TÍTULOS': '',
      },
    ];

    const ws = XLSX.utils.json_to_sheet(templateData);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, 'REGISTROS_INBR');
    XLSX.writeFile(wb, 'Plantilla_Oficial_Excel_INBR_Registros.xlsx');
  };

  return (
    <div className="fixed inset-0 z-[200] flex items-center justify-center p-2 sm:p-4 bg-black/90 backdrop-blur-md overflow-y-auto animate-fadeIn">
      <div className="relative w-full max-w-5xl bg-[#121212] border-2 border-[#C9A86A] rounded-3xl shadow-[0_0_60px_rgba(201,168,106,0.3)] overflow-hidden my-4 sm:my-8 flex flex-col max-h-[94vh]">
        {/* Modal Top Header */}
        <div className="p-5 bg-gradient-to-r from-[#1C1811] via-[#161616] to-[#1C1811] border-b border-[#C9A86A]/40 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-gold-gradient text-black flex items-center justify-center font-bold shadow-md">
              <FileSpreadsheet className="w-6 h-6" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h3 className="text-lg sm:text-xl font-bold text-white font-serif-luxury">
                  Centro de Carga Masiva Excel / CSV
                </h3>
                <span className="px-2 py-0.5 rounded bg-emerald-950 text-emerald-400 border border-emerald-800 text-[10px] font-mono font-bold">
                  SOPORTE 100% XLSX
                </span>
              </div>
              <p className="text-xs text-neutral-400">
                Sube tus planillas de Excel para poblar exactamente tus registros oficiales en Supabase sin alterar razas ni microchips.
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              onClick={handleDownloadTemplate}
              className="hidden sm:flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold text-[#E7C888] bg-[#1F180B] border border-[#C9A86A]/60 hover:bg-[#2A2110] transition-colors"
              title="Descargar Plantilla Oficial"
            >
              <Download className="w-3.5 h-3.5 text-[#C9A86A]" />
              <span>Descargar Plantilla .xlsx</span>
            </button>

            <button
              onClick={onClose}
              className="p-2 rounded-xl text-neutral-400 hover:text-white hover:bg-neutral-800 transition-colors"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Modal Body */}
        <div className="p-6 overflow-y-auto space-y-6 flex-1">
          {/* Status Bar */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div className="p-3.5 rounded-xl bg-[#0D0D0D] border border-neutral-800 flex items-center justify-between">
              <span className="text-xs text-neutral-400">Registros Oficiales:</span>
              <span className="text-sm font-bold font-mono text-white">{dogs.length} Ejemplares</span>
            </div>
            <div className="p-3.5 rounded-xl bg-[#0D0D0D] border border-neutral-800 flex items-center justify-between">
              <span className="text-xs text-neutral-400">Base Genograma (Sin Folio):</span>
              <span className="text-sm font-bold font-mono text-[#E7C888]">{genogramDogs.length} Nodos</span>
            </div>
            <div className="p-3.5 rounded-xl bg-[#0D0D0D] border border-neutral-800 flex items-center justify-between">
              <span className="text-xs text-neutral-400">Estado de Sincronización:</span>
              {serverWriteKeyMissing ? (
                <span className="text-xs font-bold text-rose-400 font-mono flex items-center gap-1">
                  <AlertTriangle className="w-3.5 h-3.5" /> FALTA LLAVE SERVIDOR
                </span>
              ) : serverSessionExpired ? (
                <span className="text-xs font-bold text-amber-400 font-mono flex items-center gap-1">
                  <AlertTriangle className="w-3.5 h-3.5" /> RECARGAR (CTRL+F5)
                </span>
              ) : (
                <span className="text-xs font-bold text-emerald-400 font-mono flex items-center gap-1">
                  <CheckCircle2 className="w-3.5 h-3.5" /> SUPABASE DIRECTO
                </span>
              )}
            </div>
          </div>

          {serverSessionExpired && !serverWriteKeyMissing && (
            <div className="p-4 rounded-2xl bg-amber-950/80 border-2 border-amber-500 text-amber-100 text-xs flex items-start gap-3">
              <AlertTriangle className="w-5 h-5 text-amber-400 shrink-0 mt-0.5" />
              <div className="space-y-1">
                <strong className="block text-amber-200 text-sm">
                  La sesión de esta pestaña expiró o el servidor se acaba de reactivar
                </strong>
                <p className="text-amber-200/90 leading-relaxed">
                  El navegador no pudo comunicarse con la ruta de guardado del servidor. Presiona <span className="font-mono font-bold text-white">Ctrl + F5</span> (o <span className="font-mono font-bold text-white">F5</span>) para recargar la página antes de importar.
                </p>
              </div>
            </div>
          )}

          {serverWriteKeyMissing && (
            <div className="p-4 rounded-2xl bg-rose-950/80 border-2 border-rose-500 text-rose-100 text-xs flex items-start gap-3">
              <AlertTriangle className="w-5 h-5 text-rose-400 shrink-0 mt-0.5" />
              <div className="space-y-1">
                <strong className="block text-rose-200 text-sm">
                  Estás usando una versión publicada sin la llave de escritura configurada (SUPABASE_SERVICE_ROLE_KEY)
                </strong>
                <p className="text-rose-200/90 leading-relaxed">
                  Por seguridad de Supabase (RLS), esta vista publicada no puede guardar o borrar registros hasta que configures{' '}
                  <span className="font-mono font-bold text-white">SUPABASE_SERVICE_ROLE_KEY</span> en los Secrets de la app (o bien abre la vista previa de desarrollo <span className="font-mono font-bold text-white">ais-dev</span> donde ya está activa).
                </p>
              </div>
            </div>
          )}

          {tempFolioDogsCount > 0 && (
            <div className="p-3.5 rounded-2xl bg-amber-950/50 border border-amber-500/70 text-amber-200 text-xs flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="flex items-start gap-2.5">
                <AlertTriangle className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />
                <div>
                  <strong className="text-amber-300 block">
                    Se detectaron {tempFolioDogsCount} registros con número automático temporal (INBR-TMP-* / INBR-EXCEL-*)
                  </strong>
                  <span className="text-[11px] text-amber-200/90">
                    Si provienen de una base de Genograma anterior, puedes limpiarlos sin borrar ninguno de tus registros oficiales reales y volver a subir el Excel en modo Base de Genograma.
                  </span>
                </div>
              </div>
              {confirmCleanupOpen ? (
                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={handleCleanupTempFolios}
                    disabled={isProcessing}
                    className="px-3.5 py-2 rounded-xl bg-red-600 text-white font-bold text-xs hover:bg-red-500 transition-colors disabled:opacity-50"
                  >
                    Confirmar limpieza ({tempFolioDogsCount})
                  </button>
                  <button
                    type="button"
                    onClick={() => setConfirmCleanupOpen(false)}
                    disabled={isProcessing}
                    className="px-3 py-2 rounded-xl bg-neutral-800 text-neutral-300 font-semibold text-xs hover:bg-neutral-700 transition-colors disabled:opacity-50"
                  >
                    Cancelar
                  </button>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => setConfirmCleanupOpen(true)}
                  disabled={isProcessing}
                  className="px-3.5 py-2 rounded-xl bg-amber-500 text-black font-bold text-xs hover:bg-amber-400 transition-colors shrink-0 disabled:opacity-50"
                >
                  Limpiar {tempFolioDogsCount} temporales
                </button>
              )}
            </div>
          )}

          {cleanupNotice && (
            <div className="p-3.5 rounded-2xl bg-emerald-950/60 border border-emerald-500/70 text-emerald-200 text-xs flex items-center gap-2.5">
              <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
              <span>{cleanupNotice}</span>
            </div>
          )}

          {/* Selector rápido: Carga Masiva Excel vs Subir Ejemplar con Foto */}
          <div className="flex flex-wrap items-center gap-2 p-1.5 rounded-2xl bg-[#0B0B0B] border border-neutral-800">
            <button
              type="button"
              onClick={() => setImporterTab('excel')}
              className={`flex-1 min-w-[200px] flex items-center justify-center gap-2 py-2.5 px-4 rounded-xl text-xs font-black transition-all cursor-pointer ${
                importerTab === 'excel'
                  ? 'bg-gold-gradient text-black shadow'
                  : 'text-neutral-300 hover:text-white hover:bg-neutral-900'
              }`}
            >
              <FileSpreadsheet className="w-4 h-4" />
              <span>1. Subir Archivo Excel / CSV</span>
            </button>
            <button
              type="button"
              onClick={() => setImporterTab('single')}
              className={`flex-1 min-w-[200px] flex items-center justify-center gap-2 py-2.5 px-4 rounded-xl text-xs font-black transition-all cursor-pointer ${
                importerTab === 'single'
                  ? 'bg-emerald-600 text-white shadow-[0_0_15px_rgba(16,185,129,0.35)]'
                  : 'text-emerald-300 bg-emerald-950/30 border border-emerald-700/50 hover:bg-emerald-950/60'
              }`}
            >
              <Camera className="w-4 h-4" />
              <span>2. 📸 Subir 1 Ejemplar con su Foto</span>
            </button>
          </div>

          {importerTab === 'single' && (
            <div className="p-5 rounded-2xl bg-[#100F0C] border-2 border-emerald-500/70 space-y-4 animate-fadeIn">
              {/* Selector: Ya está registrado (solo foto) vs Registrar ejemplar nuevo */}
              <div className="flex flex-wrap items-center gap-2 p-1.5 rounded-xl bg-black border border-neutral-800">
                <button
                  type="button"
                  onClick={() => {
                    setSingleMode('existing');
                    setErrorMessage(null);
                    setSingleDogSuccess(null);
                  }}
                  className={`flex-1 min-w-[210px] flex items-center justify-center gap-2 py-2.5 px-3 rounded-lg text-xs font-black transition-all cursor-pointer ${
                    singleMode === 'existing'
                      ? 'bg-emerald-600 text-white shadow'
                      : 'text-neutral-300 hover:text-white hover:bg-neutral-900'
                  }`}
                >
                  <Search className="w-4 h-4" />
                  <span>Ya está registrado (Solo buscar y subir foto)</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setSingleMode('new');
                    setErrorMessage(null);
                    setSingleDogSuccess(null);
                  }}
                  className={`flex-1 min-w-[210px] flex items-center justify-center gap-2 py-2.5 px-3 rounded-lg text-xs font-black transition-all cursor-pointer ${
                    singleMode === 'new'
                      ? 'bg-gold-gradient text-black shadow'
                      : 'text-neutral-300 hover:text-white hover:bg-neutral-900'
                  }`}
                >
                  <Plus className="w-4 h-4" />
                  <span>Registrar ejemplar nuevo con su foto</span>
                </button>
              </div>

              {singleDogSuccess && (
                <div className="p-3.5 rounded-xl bg-emerald-950/70 border border-emerald-500 text-emerald-200 text-xs font-bold flex items-center gap-2">
                  <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
                  <span>{singleDogSuccess}</span>
                </div>
              )}

              {singleMode === 'existing' ? (() => {
                const qNorm = normalizePedigreeText(existingSearchQuery);
                const rankDog = (d: DogRecord) => {
                  let r = 0;
                  if (!d.isGenogramRef && d.regNumber && !/^(SIN-FOLIO-|INBR-TMP-|INBR-EXCEL-|GENOREF-)/i.test(d.regNumber)) r += 10;
                  if (hasRealSpecimenPhoto(d.imageUrl)) r += 2;
                  return r;
                };
                const matches = (qNorm
                  ? allPedigreeDogs.filter((d) =>
                      normalizePedigreeText(`${d.name} ${d.regNumber} ${d.microchip} ${d.owner}`).includes(qNorm)
                    )
                  : allPedigreeDogs
                )
                  .slice()
                  .sort((a, b) => rankDog(b) - rankDog(a))
                  .slice(0, 25);

                return (
                  <div className="space-y-4">
                    <div className="flex items-center gap-2 border-b border-neutral-800 pb-3">
                      <Camera className="w-5 h-5 text-emerald-400" />
                      <div>
                        <h4 className="text-base font-black text-white font-serif-luxury">
                          Buscar Ejemplar ya Registrado y Subir Solo su Foto
                        </h4>
                        <p className="text-[11px] text-neutral-400">
                          No necesitas llenar ningún dato extra: busca el perro por nombre, folio o microchip, selecciónalo y sube su fotografía.
                        </p>
                      </div>
                    </div>

                    <div className="relative">
                      <Search className="w-4 h-4 text-[#D4AF37] absolute left-3.5 top-1/2 -translate-y-1/2" />
                      <input
                        type="text"
                        value={existingSearchQuery}
                        onChange={(e) => setExistingSearchQuery(e.target.value)}
                        placeholder="Escribe el Nombre, Folio INBR o Microchip del ejemplar..."
                        className="w-full pl-10 pr-9 py-2.5 rounded-xl bg-black border-2 border-[#D4AF37]/60 text-white text-xs font-mono focus:outline-none focus:border-[#FFE885]"
                      />
                      {existingSearchQuery && (
                        <button
                          type="button"
                          onClick={() => setExistingSearchQuery('')}
                          className="absolute right-3 top-1/2 -translate-y-1/2 text-neutral-400 hover:text-white cursor-pointer"
                        >
                          <X className="w-4 h-4" />
                        </button>
                      )}
                    </div>

                    <div className="max-h-56 overflow-y-auto rounded-xl border border-neutral-800 bg-black/70 divide-y divide-neutral-800/70">
                      {matches.length === 0 ? (
                        <div className="p-4 text-center text-xs text-neutral-400">
                          No se encontró ningún ejemplar con "{existingSearchQuery}". Si es nuevo, cambia arriba a "Registrar ejemplar nuevo".
                        </div>
                      ) : (
                        matches.map((dog, idx) => {
                          const key = dog.storageKey || dog.regNumber || `${dog.name}_${idx}`;
                          const isSel =
                            selectedExistingDog &&
                            (selectedExistingDog.storageKey || selectedExistingDog.regNumber) ===
                              (dog.storageKey || dog.regNumber);
                          const hasPic = hasRealSpecimenPhoto(dog.imageUrl);
                          return (
                            <button
                              key={key}
                              type="button"
                              onClick={() => {
                                setSelectedExistingDog(dog);
                                setExistingPhotoUrlInput(hasPic ? dog.imageUrl : '');
                                setErrorMessage(null);
                                setSingleDogSuccess(null);
                              }}
                              className={`w-full flex items-center gap-3 p-2.5 text-left transition-colors cursor-pointer ${
                                isSel
                                  ? 'bg-emerald-950/70 border-l-4 border-emerald-400'
                                  : 'hover:bg-neutral-900/80'
                              }`}
                            >
                              <img
                                src={dog.imageUrl}
                                alt={dog.name}
                                className={`w-10 h-10 rounded-lg object-cover border shrink-0 ${
                                  hasPic ? 'border-emerald-400' : 'border-neutral-700'
                                }`}
                              />
                              <div className="flex-1 min-w-0">
                                <div className="flex items-center gap-2 flex-wrap">
                                  <span className="text-xs font-black text-white truncate">{dog.name}</span>
                                  <span className="text-[10px] font-mono text-[#FFE885] px-1.5 py-0.5 rounded bg-neutral-900 border border-[#D4AF37]/40">
                                    {dog.regNumber || 'GENOGRAMA'}
                                  </span>
                                </div>
                                <div className="text-[10px] text-neutral-400 truncate">
                                  {dog.breed} • {dog.country || 'México'} • Chip: {dog.microchip || '—'}
                                </div>
                              </div>
                              <span
                                className={`text-[10px] font-bold px-2 py-0.5 rounded border shrink-0 ${
                                  hasPic
                                    ? 'bg-emerald-950 text-emerald-300 border-emerald-600/60'
                                    : 'bg-amber-950/60 text-amber-300 border-amber-600/50'
                                }`}
                              >
                                {hasPic ? 'Con foto' : 'Sin foto'}
                              </span>
                            </button>
                          );
                        })
                      )}
                    </div>

                    {selectedExistingDog && (
                      <div className="p-4 rounded-xl bg-black/80 border-2 border-emerald-500/70 flex flex-col sm:flex-row items-center gap-4 animate-fadeIn">
                        <div className="w-24 h-24 rounded-xl overflow-hidden border-2 border-[#D4AF37] bg-neutral-950 shrink-0 flex items-center justify-center">
                          <img
                            src={selectedExistingDog.imageUrl}
                            alt={selectedExistingDog.name}
                            className="w-full h-full object-cover"
                          />
                        </div>
                        <div className="flex-1 w-full space-y-2 text-xs">
                          <div>
                            <div className="text-sm font-black text-white">
                              {selectedExistingDog.name}{' '}
                              <span className="text-xs font-mono text-[#FFE885]">
                                ({selectedExistingDog.regNumber || 'Genograma'})
                              </span>
                            </div>
                            <div className="text-[11px] text-neutral-400">
                              {selectedExistingDog.breed} • Dueño: {selectedExistingDog.owner}
                            </div>
                          </div>

                          <div className="flex flex-wrap items-center gap-2">
                            <label className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-gold-gradient text-black font-black text-xs cursor-pointer hover:brightness-110 shadow">
                              {singleDogPhotoUploading ? (
                                <Loader2 className="w-3.5 h-3.5 animate-spin" />
                              ) : (
                                <UploadCloud className="w-3.5 h-3.5" />
                              )}
                              <span>
                                {singleDogPhotoUploading
                                  ? 'Subiendo Foto...'
                                  : hasRealSpecimenPhoto(selectedExistingDog.imageUrl)
                                    ? 'Cambiar Foto del Ejemplar'
                                    : 'Seleccionar y Subir Foto'}
                              </span>
                              <input
                                type="file"
                                accept="image/*"
                                disabled={singleDogPhotoUploading || singleDogSaving}
                                onChange={async (e) => {
                                  const f = e.target.files?.[0];
                                  if (!f) return;
                                  setSingleDogPhotoUploading(true);
                                  setErrorMessage(null);
                                  setSingleDogSuccess(null);
                                  try {
                                    const url = await uploadTramiteAttachment(f, SUPABASE_BUCKETS.FOTOS_REGISTROS);
                                    if (!url) {
                                      setErrorMessage('No se pudo procesar la fotografía. Intenta con otra imagen.');
                                      return;
                                    }
                                    const targetKey = selectedExistingDog.storageKey || selectedExistingDog.regNumber;
                                    const res = await updateDogRecord(targetKey, { imageUrl: url });
                                    setSelectedExistingDog((prev) => (prev ? { ...prev, imageUrl: url } : prev));
                                    setExistingPhotoUrlInput(url);
                                    if (res.success) {
                                      setSingleDogSuccess(
                                        `✓ Fotografía de "${selectedExistingDog.name}" guardada correctamente. Ya se ve al verificar y en su genograma.`
                                      );
                                    } else {
                                      setErrorMessage(res.error || 'No se pudo actualizar la foto en Supabase.');
                                    }
                                  } finally {
                                    setSingleDogPhotoUploading(false);
                                    e.target.value = '';
                                  }
                                }}
                                className="hidden"
                              />
                            </label>
                          </div>

                          <div className="flex flex-wrap items-center gap-2">
                            <input
                              type="url"
                              value={existingPhotoUrlInput}
                              onChange={(e) => setExistingPhotoUrlInput(e.target.value)}
                              placeholder="O pega enlace directo a la imagen (https://...)"
                              className="flex-1 min-w-[200px] px-3 py-1.5 rounded-lg bg-[#0B0B0B] border border-neutral-800 text-[11px] font-mono text-neutral-200"
                            />
                            <button
                              type="button"
                              disabled={!existingPhotoUrlInput.trim() || singleDogSaving}
                              onClick={async () => {
                                if (!existingPhotoUrlInput.trim()) return;
                                setSingleDogSaving(true);
                                setErrorMessage(null);
                                setSingleDogSuccess(null);
                                try {
                                  const cleanUrl = existingPhotoUrlInput.trim();
                                  const targetKey = selectedExistingDog.storageKey || selectedExistingDog.regNumber;
                                  const res = await updateDogRecord(targetKey, { imageUrl: cleanUrl });
                                  setSelectedExistingDog((prev) => (prev ? { ...prev, imageUrl: cleanUrl } : prev));
                                  if (res.success) {
                                    setSingleDogSuccess(`✓ URL de fotografía guardada para "${selectedExistingDog.name}".`);
                                  } else {
                                    setErrorMessage(res.error || 'No se pudo guardar la URL de la foto.');
                                  }
                                } finally {
                                  setSingleDogSaving(false);
                                }
                              }}
                              className="px-3 py-1.5 rounded-lg bg-emerald-700 hover:bg-emerald-600 text-white font-bold text-[11px] cursor-pointer disabled:opacity-50"
                            >
                              Guardar URL
                            </button>
                          </div>
                        </div>
                      </div>
                    )}
                  </div>
                );
              })() : (
              <form
                onSubmit={async (e) => {
                  e.preventDefault();
                  if (!singleDogDraft.name.trim()) return;
                  const isGeno = singleDogDraft.tableCategory === 'GENOGRAMA';
                  const cleanReg = singleDogDraft.regNumber.replace(/\*/g, '').trim().toUpperCase();
                  if (!isGeno && !cleanReg) {
                    setErrorMessage('Ingresa el N° de Registro / Folio, o selecciona "Base Genograma (Sin Folio)".');
                    return;
                  }
                  const draftNameAlnum = normalizePedigreeAlnum(singleDogDraft.name);
                  const draftChipDigits = singleDogDraft.microchip.replace(/\D/g, '');
                  const duplicateMatch = allPedigreeDogs.find((d) => {
                    const existingReg = (d.regNumber || '').replace(/\*/g, '').trim().toUpperCase();
                    if (cleanReg && existingReg && existingReg === cleanReg) return true;
                    const existingChip = (d.microchip || '').replace(/\D/g, '');
                    if (draftChipDigits.length >= 8 && existingChip === draftChipDigits && normalizePedigreeAlnum(d.name) === draftNameAlnum) {
                      return true;
                    }
                    return false;
                  });
                  if (duplicateMatch) {
                    setErrorMessage(
                      `El ejemplar "${duplicateMatch.name}" (${duplicateMatch.regNumber || 'Genograma'}) ya existe en la base de datos. Usa la opción "Ya está registrado (Solo buscar y subir foto)" para actualizar su foto sin duplicarlo.`
                    );
                    return;
                  }
                  setSingleDogSaving(true);
                  setErrorMessage(null);
                  setSingleDogSuccess(null);
                  try {
                    const finalImg =
                      singleDogDraft.imageUrl.trim() ||
                      getBreedImageByIdOrName(singleDogDraft.breed, cleanReg || singleDogDraft.name);
                    const dogObj: DogRecord = {
                      regNumber: cleanReg,
                      isGenogramRef: isGeno,
                      tableCategory: singleDogDraft.tableCategory,
                      sourceTable: isGeno
                        ? `Genograma ${singleDogDraft.country || 'México'}`
                        : singleDogDraft.tableCategory === 'CAMADA'
                          ? `Camada ${singleDogDraft.country || 'México'}`
                          : singleDogDraft.tableCategory === 'EDICION_ESPECIAL'
                            ? `Edición Especial ${singleDogDraft.country || 'México'}`
                            : `Registros ${singleDogDraft.country || 'México'}`,
                      name: singleDogDraft.name.trim().toUpperCase(),
                      breed: singleDogDraft.breed.trim() || 'American Bully',
                      variety: singleDogDraft.variety.trim() || 'Standard',
                      gender: singleDogDraft.gender,
                      color: singleDogDraft.color.trim() || 'Estándar Oficial',
                      dob: singleDogDraft.dob.trim() || 'SIN FECHA',
                      microchip: singleDogDraft.microchip.trim() || 'SIN MICROCHIP',
                      owner: singleDogDraft.owner.trim() || 'Criadero Oficial INBR',
                      breeder: singleDogDraft.breeder.trim() || singleDogDraft.owner.trim() || 'Criadero Oficial INBR',
                      country: singleDogDraft.country.trim() || 'México',
                      sire: singleDogDraft.sire.trim() || 'SIN REGISTRO',
                      sireReg: singleDogDraft.sireReg.trim().toUpperCase() || '—',
                      dam: singleDogDraft.dam.trim() || 'SIN REGISTRO',
                      damReg: singleDogDraft.damReg.trim().toUpperCase() || '—',
                      dna: singleDogDraft.dna.trim().toUpperCase() || 'XXX',
                      level: 'ORO',
                      points: 0,
                      titles: isGeno ? ['REFERENCIA GENOGRAMA'] : ['REGISTRO OFICIAL'],
                      imageUrl: finalImg,
                      status: 'ACTIVE_VALIDATED',
                    };
                    const res = await addDogsFromExcel([dogObj]);
                    if (res.supabaseSaved > 0) {
                      setSingleDogSuccess(
                        `✓ Ejemplar "${dogObj.name}" (${dogObj.regNumber || 'Genograma'}) guardado con su foto en Supabase. Ya se muestra al verificar y en el genograma.`
                      );
                      setSingleDogDraft((prev) => ({
                        ...prev,
                        regNumber: '',
                        name: '',
                        color: '',
                        dob: '',
                        microchip: '',
                        sire: '',
                        sireReg: '',
                        dam: '',
                        damReg: '',
                        imageUrl: '',
                      }));
                    } else {
                      setErrorMessage(res.errorMessage || 'No se pudo guardar el ejemplar en Supabase.');
                    }
                  } finally {
                    setSingleDogSaving(false);
                  }
                }}
                className="space-y-4"
              >
                <div className="flex items-center gap-2 border-b border-neutral-800 pb-3">
                  <Camera className="w-5 h-5 text-emerald-400" />
                  <h4 className="text-base font-black text-white font-serif-luxury">
                    Registrar Ejemplar Nuevo con Fotografía Oficial
                  </h4>
                </div>

                <div className="p-4 rounded-xl bg-black/70 border border-[#D4AF37]/50 flex flex-col sm:flex-row items-center gap-4">
                  <div className="w-24 h-24 rounded-xl overflow-hidden border-2 border-[#D4AF37] bg-neutral-950 flex items-center justify-center shrink-0">
                    {singleDogDraft.imageUrl ? (
                      <img src={singleDogDraft.imageUrl} alt="Foto ejemplar" className="w-full h-full object-cover" />
                    ) : (
                      <Camera className="w-8 h-8 text-neutral-600" />
                    )}
                  </div>
                  <div className="flex-1 w-full space-y-2 text-xs">
                    <div className="font-bold text-[#FFE885]">
                      Fotografía Oficial del Ejemplar (se verá al verificar su folio/chip y en el Genograma)
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                      <label className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-gold-gradient text-black font-black text-xs cursor-pointer hover:brightness-110 shadow">
                        {singleDogPhotoUploading ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <UploadCloud className="w-3.5 h-3.5" />}
                        <span>{singleDogPhotoUploading ? 'Subiendo Foto...' : singleDogDraft.imageUrl ? 'Cambiar Fotografía' : 'Seleccionar Foto del Perro'}</span>
                        <input
                          type="file"
                          accept="image/*"
                          disabled={singleDogPhotoUploading}
                          onChange={async (e) => {
                            const f = e.target.files?.[0];
                            if (!f) return;
                            setSingleDogPhotoUploading(true);
                            setErrorMessage(null);
                            try {
                              const url = await uploadTramiteAttachment(f, SUPABASE_BUCKETS.FOTOS_REGISTROS);
                              if (url) {
                                setSingleDogDraft((prev) => ({ ...prev, imageUrl: url }));
                              } else {
                                setErrorMessage('No se pudo subir la foto. Intenta de nuevo.');
                              }
                            } finally {
                              setSingleDogPhotoUploading(false);
                              e.target.value = '';
                            }
                          }}
                          className="hidden"
                        />
                      </label>
                    {singleDogDraft.imageUrl && (
                      <button
                        type="button"
                        onClick={() => setSingleDogDraft((prev) => ({ ...prev, imageUrl: '' }))}
                        className="text-xs text-rose-400 hover:underline cursor-pointer"
                      >
                        Quitar foto
                      </button>
                    )}
                  </div>
                  <input
                    type="url"
                    value={singleDogDraft.imageUrl}
                    onChange={(e) => setSingleDogDraft({ ...singleDogDraft, imageUrl: e.target.value })}
                    placeholder="O pega un enlace directo a la imagen (https://...)"
                    className="w-full px-3 py-1.5 rounded-lg bg-[#0B0B0B] border border-neutral-800 text-[11px] font-mono text-neutral-200"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 text-xs">
                <div>
                  <label className="text-[10px] text-[#FFE885] font-bold block mb-1">Categoría / Tabla:</label>
                  <select
                    value={singleDogDraft.tableCategory}
                    onChange={(e) => setSingleDogDraft({ ...singleDogDraft, tableCategory: e.target.value as TableCategory })}
                    className="w-full px-3 py-2 rounded-lg bg-black border border-[#D4AF37]/60 text-white font-bold"
                  >
                    <option value="OFICIAL">Registro Oficial INBR</option>
                    <option value="CAMADA">Camada</option>
                    <option value="EDICION_ESPECIAL">Edición Especial</option>
                    <option value="GENOGRAMA">Base Genograma (Sin Folio)</option>
                  </select>
                </div>
                <div>
                  <label className="text-[10px] text-[#FFE885] font-bold block mb-1">
                    {singleDogDraft.tableCategory === 'GENOGRAMA' ? 'Folio (Opcional):' : 'N° de Registro / Folio *:'}
                  </label>
                  <input
                    type="text"
                    value={singleDogDraft.regNumber}
                    onChange={(e) => setSingleDogDraft({ ...singleDogDraft, regNumber: e.target.value.toUpperCase() })}
                    placeholder="Ej: B10343"
                    className="w-full px-3 py-2 rounded-lg bg-black border border-[#D4AF37]/60 text-[#FFE885] font-mono font-bold uppercase"
                  />
                </div>
                <div>
                  <label className="text-[10px] text-neutral-300 font-bold block mb-1">Nombre del Ejemplar *:</label>
                  <input
                    type="text"
                    required
                    value={singleDogDraft.name}
                    onChange={(e) => setSingleDogDraft({ ...singleDogDraft, name: e.target.value })}
                    placeholder="Nombre completo"
                    className="w-full px-3 py-2 rounded-lg bg-black border border-neutral-700 text-white font-bold"
                  />
                </div>
                <div>
                  <label className="text-[10px] text-neutral-300 font-bold block mb-1">Raza:</label>
                  <input
                    type="text"
                    value={singleDogDraft.breed}
                    onChange={(e) => setSingleDogDraft({ ...singleDogDraft, breed: e.target.value })}
                    className="w-full px-3 py-2 rounded-lg bg-black border border-neutral-700 text-white"
                  />
                </div>
                <div>
                  <label className="text-[10px] text-neutral-400 block mb-1">Sexo:</label>
                  <select
                    value={singleDogDraft.gender}
                    onChange={(e) => setSingleDogDraft({ ...singleDogDraft, gender: e.target.value === 'Hembra' ? 'Hembra' : 'Macho' })}
                    className="w-full px-3 py-2 rounded-lg bg-black border border-neutral-700 text-white"
                  >
                    <option value="Macho">Macho</option>
                    <option value="Hembra">Hembra</option>
                  </select>
                </div>
                <div>
                  <label className="text-[10px] text-neutral-400 block mb-1">Color:</label>
                  <input
                    type="text"
                    value={singleDogDraft.color}
                    onChange={(e) => setSingleDogDraft({ ...singleDogDraft, color: e.target.value })}
                    placeholder="Ej: Blue Tricolor Merle"
                    className="w-full px-3 py-2 rounded-lg bg-black border border-neutral-700 text-white"
                  />
                </div>
                <div>
                  <label className="text-[10px] text-neutral-400 block mb-1">Microchip:</label>
                  <input
                    type="text"
                    value={singleDogDraft.microchip}
                    onChange={(e) => setSingleDogDraft({ ...singleDogDraft, microchip: e.target.value })}
                    placeholder="Ej: 939000002517301"
                    className="w-full px-3 py-2 rounded-lg bg-black border border-neutral-700 text-white font-mono"
                  />
                </div>
                <div>
                  <label className="text-[10px] text-neutral-400 block mb-1">Fecha de Nacimiento:</label>
                  <input
                    type="text"
                    value={singleDogDraft.dob}
                    onChange={(e) => setSingleDogDraft({ ...singleDogDraft, dob: e.target.value })}
                    placeholder="Ej: 12/11/2024"
                    className="w-full px-3 py-2 rounded-lg bg-black border border-neutral-700 text-white font-mono"
                  />
                </div>
                <div>
                  <label className="text-[10px] text-neutral-400 block mb-1">Propietario:</label>
                  <input
                    type="text"
                    value={singleDogDraft.owner}
                    onChange={(e) => setSingleDogDraft({ ...singleDogDraft, owner: e.target.value })}
                    placeholder="Nombre propietario"
                    className="w-full px-3 py-2 rounded-lg bg-black border border-neutral-700 text-white"
                  />
                </div>
                <div>
                  <label className="text-[10px] text-neutral-400 block mb-1">Criador / País:</label>
                  <input
                    type="text"
                    value={singleDogDraft.country}
                    onChange={(e) => setSingleDogDraft({ ...singleDogDraft, country: e.target.value })}
                    placeholder="México / Perú / Colombia"
                    className="w-full px-3 py-2 rounded-lg bg-black border border-neutral-700 text-white"
                  />
                </div>
                <ParentSelectorField
                  side="sire"
                  label="Padre (Sire) — Autocompleta si ya está registrado"
                  regLabel="Folio Padre"
                  nameValue={singleDogDraft.sire}
                  regValue={singleDogDraft.sireReg}
                  dogsPool={allPedigreeDogs}
                  onChange={({ name, reg }) =>
                    setSingleDogDraft((prev) => ({ ...prev, sire: name, sireReg: reg }))
                  }
                  onQuickSinPadresBoth={() =>
                    setSingleDogDraft((prev) => ({
                      ...prev,
                      sire: 'S/R',
                      sireReg: '—',
                      dam: 'S/R',
                      damReg: '—',
                    }))
                  }
                />
                <ParentSelectorField
                  side="dam"
                  label="Madre (Dam) — Autocompleta si ya está registrada"
                  regLabel="Folio Madre"
                  nameValue={singleDogDraft.dam}
                  regValue={singleDogDraft.damReg}
                  dogsPool={allPedigreeDogs}
                  onChange={({ name, reg }) =>
                    setSingleDogDraft((prev) => ({ ...prev, dam: name, damReg: reg }))
                  }
                  onQuickSinPadresBoth={() =>
                    setSingleDogDraft((prev) => ({
                      ...prev,
                      sire: 'S/R',
                      sireReg: '—',
                      dam: 'S/R',
                      damReg: '—',
                    }))
                  }
                />
              </div>

              {errorMessage && (
                <div className="p-3.5 rounded-xl bg-rose-950/90 border border-rose-500 text-rose-200 text-xs font-bold flex items-center gap-2">
                  <AlertTriangle className="w-4 h-4 text-rose-400 shrink-0" />
                  <span>{errorMessage}</span>
                </div>
              )}

              <div className="flex justify-end pt-2">
                <button
                  type="submit"
                  disabled={singleDogSaving || singleDogPhotoUploading}
                  className="flex items-center gap-2 px-6 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-black text-xs shadow-lg cursor-pointer disabled:opacity-50"
                >
                  {singleDogSaving ? <Loader2 className="w-4 h-4 animate-spin" /> : <Plus className="w-4 h-4" />}
                  <span>{singleDogSaving ? 'Guardando...' : 'Guardar Ejemplar con Foto en Supabase'}</span>
                </button>
              </div>
            </form>
              )}
            </div>
          )}

          {/* Drag & Drop Upload Zone */}
          {importerTab === 'excel' && (
          <div className="space-y-4">
            <div className="p-4 rounded-2xl bg-[#0B1210] border border-emerald-700/50 text-xs text-neutral-300 space-y-1.5">
              <div className="font-bold text-emerald-300 flex items-center gap-2">
                <Dna className="w-4 h-4 text-emerald-400" />
                <span>¿Subes 2 Excel separados (Frente con Folios + Genograma de Atrás sin Folios)?</span>
              </div>
              <p className="text-[11px] text-neutral-300 leading-relaxed">
                No necesitas juntar tus archivos ni borrar todo: <strong className="text-white">1)</strong> Sube tu Excel del <strong className="text-[#FFE885]">Frente (Registros Oficiales)</strong> con sus folios, dueños y padres. <strong className="text-white">2)</strong> Sube tu Excel del <strong className="text-emerald-300">Genograma / Homologación (Sin Folios)</strong> — el sistema empata cada ejemplar automáticamente y pega sus abuelos, bisabuelos y colores en la parte trasera <strong className="text-white">sin duplicarlos ni inventar números</strong>.
              </p>
            </div>

            <div
              onDrop={handleDrop}
              onDragOver={handleDragOver}
              onDragLeave={handleDragLeave}
              onClick={() => fileInputRef.current?.click()}
              className={`border-2 border-dashed rounded-3xl p-8 sm:p-10 text-center cursor-pointer transition-all ${
                dragActive
                  ? 'border-[#C9A86A] bg-[#C9A86A]/15 scale-[1.01]'
                  : 'border-neutral-700 hover:border-[#C9A86A]/60 bg-[#0E0E0E]'
              }`}
            >
              <input
                type="file"
                ref={fileInputRef}
                onChange={handleFileChange}
                accept=".xlsx, .xls, .csv"
                className="hidden"
              />

              <div className="w-16 h-16 rounded-2xl bg-[#1C1810] border border-[#C9A86A]/60 flex items-center justify-center text-[#C9A86A] mx-auto mb-4 shadow-lg">
                <UploadCloud className="w-8 h-8" />
              </div>

              <h4 className="text-lg font-bold text-white font-serif-luxury mb-1">
                Arrastra y suelta tu archivo Excel (.xlsx, .xls o .csv) aquí
              </h4>
              <p className="text-xs text-neutral-400 max-w-md mx-auto mb-4 leading-relaxed">
                O haz clic para explorar tus carpetas. Soporta tanto registros oficiales con folio como tablas de Genograma sin números INBR.
              </p>

              <button
                type="button"
                className="px-5 py-2.5 rounded-xl text-xs font-bold text-black bg-gold-gradient hover:brightness-110 shadow-md inline-flex items-center gap-2"
              >
                <FileSpreadsheet className="w-4 h-4" />
                <span>Seleccionar Archivo Excel</span>
              </button>
            </div>
          </div>
          )}

          {/* Success Banner */}
          {importSuccess !== null && (
            <div className="p-4 sm:p-5 rounded-2xl bg-emerald-950/70 border-2 border-emerald-500/80 text-emerald-200 text-xs flex flex-col sm:flex-row sm:items-center justify-between gap-4 animate-fadeIn shadow-[0_0_30px_rgba(16,185,129,0.3)]">
              <div className="flex items-center gap-3">
                <CheckCircle2 className="w-6 h-6 sm:w-7 sm:h-7 text-emerald-400 shrink-0" />
                <div>
                  <strong className="text-white block text-sm sm:text-base font-bold">
                    {importSuccess.mode === 'genograma'
                      ? `¡Se guardaron ${importSuccess.count} nodos en la Base de Genograma SIN asignar folios INBR!`
                      : `¡Se guardaron ${importSuccess.count} registros respetando sus nombres de tabla y países!`}
                  </strong>
                  <span className="text-neutral-300">
                    {importSuccess.tables.length > 0
                      ? `Tablas integradas: ${importSuccess.tables.map((t) => `${t.tableName} (${t.country}, ${t.count})`).join(' • ')}. La búsqueda y los árboles genealógicos ya consultan todas las tablas automáticamente.`
                      : 'Los datos han sido integrados con éxito en todas las búsquedas, árboles y certificados.'}
                  </span>
                </div>
              </div>

              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={handleUploadAnother}
                  className="px-4 py-2 rounded-xl bg-gold-gradient text-black font-black text-xs hover:brightness-110 active:scale-95 transition-all shadow flex items-center gap-1.5"
                >
                  <UploadCloud className="w-4 h-4" />
                  <span>➕ Cargar Otro Archivo Excel</span>
                </button>
                <button
                  type="button"
                  onClick={onClose}
                  className="px-3 py-2 rounded-xl bg-neutral-900 border border-neutral-700 text-neutral-300 font-bold text-xs hover:text-white hover:bg-neutral-800 transition-all"
                >
                  Cerrar
                </button>
              </div>
            </div>
          )}

          {/* Error Message */}
          {errorMessage && (
            <div className="p-4 rounded-2xl bg-rose-950/40 border border-rose-500/60 text-rose-300 text-xs flex items-center gap-3 animate-fadeIn">
              <AlertTriangle className="w-5 h-5 text-rose-400 shrink-0" />
              <span>{errorMessage}</span>
            </div>
          )}

          {/* Live Preview Table of Parsed Excel Rows */}
          {parsedDogs.length > 0 && (
            <div className="space-y-3 animate-fadeIn">
              {/* Sheet selector when workbook has multiple sheets */}
              {sheetNames.length > 1 && (
                <div className="p-3 rounded-xl bg-[#0D0D0D] border border-neutral-800 flex flex-wrap items-center justify-between gap-2 text-xs">
                  <span className="text-neutral-300 font-semibold">
                    Archivo con {sheetNames.length} pestañas detectadas:
                  </span>
                  <select
                    value={selectedSheet}
                    onChange={(e) => handleSheetChange(e.target.value)}
                    className="px-3 py-1.5 rounded-lg bg-[#181818] border border-[#C9A86A]/60 text-[#FFE885] font-mono text-xs"
                  >
                    <option value="__ALL__">Todas las hojas válidas ({sheetNames.length})</option>
                    {sheetNames.map((s) => (
                      <option key={s} value={s}>
                        Solo hoja: {s}
                      </option>
                    ))}
                  </select>
                </div>
              )}

              {/* Detected Tables / Names & Countries Badges */}
              {detectedTables.length > 0 && (
                <div className="p-3.5 rounded-2xl bg-[#0B0D10] border border-[#C9A86A]/40 space-y-2">
                  <div className="text-[11px] font-bold text-[#FFE885] uppercase font-mono">
                    Tablas guardadas conforme a su nombre y país:
                  </div>
                  <div className="flex flex-wrap gap-2">
                    {detectedTables.map((tb, i) => (
                      <span
                        key={`${tb.tableName}-${i}`}
                        className={`px-2.5 py-1 rounded-lg border text-[11px] font-mono font-bold ${
                          tb.category === 'GENOGRAMA'
                            ? 'bg-emerald-950/60 border-emerald-500/60 text-emerald-300'
                            : tb.category === 'CAMADA'
                            ? 'bg-sky-950/60 border-sky-500/60 text-sky-300'
                            : tb.category === 'EDICION_ESPECIAL'
                            ? 'bg-purple-950/60 border-purple-500/60 text-purple-300'
                            : 'bg-[#1C160B] border-[#C9A86A]/60 text-[#FFE885]'
                        }`}
                      >
                        {tb.tableName} • {tb.category.replace('_', ' ')} • {tb.country} ({tb.count})
                      </span>
                    ))}
                  </div>
                </div>
              )}

              {/* Import Mode Switcher */}
              <div className="p-3.5 rounded-2xl bg-[#100E0A] border border-[#C9A86A]/50 space-y-2.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-xs font-bold text-[#FFE885]">
                    Clasificación de Base de Datos Excel:
                  </span>
                  {autoDetectedGenograma && (
                    <span className="px-2.5 py-0.5 rounded-full bg-emerald-950 border border-emerald-500/60 text-emerald-300 text-[10px] font-mono font-bold">
                      Genograma detectado sin asignar folios INBR
                    </span>
                  )}
                </div>
                <div className="grid grid-cols-2 sm:grid-cols-5 gap-2">
                  {(
                    [
                      ['auto', 'Automático por Nombre', 'Respeta el nombre de cada pestaña/país'],
                      ['official', 'Registros Oficiales', 'Folios oficiales y verificación pública'],
                      ['camada', 'Tabla Camada', 'Camadas registradas con sus padres'],
                      ['edicion_especial', 'Edición Especial', 'Registros de Edición Especial'],
                      ['genograma', 'Genograma (Sin Folios)', 'No inventa INBR; solo árbol genealógico'],
                    ] as Array<[ImportMode, string, string]>
                  ).map(([mKey, mTitle, mDesc]) => (
                    <button
                      key={mKey}
                      type="button"
                      onClick={() => handleImportModeChange(mKey)}
                      className={`p-2.5 rounded-xl border text-left transition-all ${
                        importMode === mKey
                          ? mKey === 'genograma'
                            ? 'bg-emerald-950/60 border-emerald-500 text-white shadow'
                            : 'bg-[#1E180C] border-[#D4AF37] text-white shadow'
                          : 'bg-black/40 border-neutral-800 text-neutral-400 hover:border-neutral-700'
                      }`}
                    >
                      <strong className="block text-[11px]">{mTitle}</strong>
                      <span className="text-[10px] text-neutral-400 block leading-tight mt-0.5">{mDesc}</span>
                    </button>
                  ))}
                </div>
              </div>

              {/* Detected Column Mapping Summary + Manual Mapper + Sample Row 1 */}
              {detectedCols && (
                <div className="p-3.5 rounded-2xl bg-[#0B120F] border border-emerald-700/40 text-[11px] space-y-2.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="font-bold text-emerald-300 font-mono uppercase">
                      Columnas detectadas en "{fileName}":
                    </div>
                    {rawHeaders.length > 0 && (
                      <button
                        type="button"
                        onClick={() => setShowColumnMapper((prev) => !prev)}
                        className="px-2.5 py-1 rounded-lg bg-[#1A241E] border border-emerald-600/60 text-emerald-300 font-bold text-[10px] hover:bg-emerald-900/60 transition-colors cursor-pointer"
                      >
                        {showColumnMapper ? 'Ocultar Mapeo Manual ▲' : 'Ajustar Mapeo Manual de Columnas ▼'}
                      </button>
                    )}
                  </div>
                  <div className="flex flex-wrap gap-2 text-neutral-300 font-mono">
                    <span>
                      Registro:{' '}
                      <strong className={detectedCols.reg ? 'text-white' : importMode === 'genograma' ? 'text-emerald-400' : 'text-rose-400'}>
                        {detectedCols.reg || (importMode === 'genograma' ? 'NO REQUERIDO (GENOGRAMA)' : 'NO DETECTADA')}
                      </strong>
                    </span>
                    <span>•</span>
                    <span>Microchip: <strong className={detectedCols.chip ? 'text-white' : 'text-amber-400'}>{detectedCols.chip || 'NO DETECTADA'}</strong></span>
                    <span>•</span>
                    <span>Nombre: <strong className={detectedCols.name ? 'text-white' : 'text-amber-400'}>{detectedCols.name || 'NO DETECTADA'}</strong></span>
                    <span>•</span>
                    <span>Raza: <strong className={detectedCols.breed ? 'text-white' : 'text-rose-400'}>{detectedCols.breed || 'NO DETECTADA'}</strong></span>
                    <span>•</span>
                    <span>Nacimiento: <strong className="text-white">{detectedCols.dob || '—'}</strong></span>
                    <span>•</span>
                    <span>Propietario: <strong className="text-white">{detectedCols.owner || '—'}</strong></span>
                    <span>•</span>
                    <span>Padre: <strong className="text-white">{detectedCols.sire || '—'}</strong></span>
                    <span>•</span>
                    <span>Madre: <strong className="text-white">{detectedCols.dam || '—'}</strong></span>
                  </div>

                  {showColumnMapper && rawHeaders.length > 0 && (
                    <div className="p-3 rounded-xl bg-[#070B09] border border-emerald-800/50 space-y-2 animate-fadeIn">
                      <p className="text-[10px] text-emerald-200 font-mono">
                        Si alguna columna de tu Excel tiene un encabezado diferente, selecciónala manualmente aquí antes de importar:
                      </p>
                      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-2">
                        {(
                          [
                            ['reg', 'N° Registro'],
                            ['chip', 'Microchip'],
                            ['name', 'Nombre Ejemplar'],
                            ['breed', 'Raza'],
                            ['gender', 'Sexo'],
                            ['color', 'Color'],
                            ['dob', 'Fecha Nac.'],
                            ['owner', 'Propietario'],
                            ['breeder', 'Criador'],
                            ['sire', 'Padre (Sire)'],
                            ['sireReg', 'Reg. Padre'],
                            ['dam', 'Madre (Dam)'],
                            ['damReg', 'Reg. Madre'],
                            ['variety', 'Variedad'],
                            ['country', 'País'],
                            ['points', 'Puntos'],
                            ['photo', 'Foto / Imagen (URL)'],
                          ] as Array<[ColumnMapField, string]>
                        ).map(([fieldKey, label]) => (
                          <div key={fieldKey}>
                            <label className="block text-[9px] font-mono text-neutral-400 mb-0.5">{label}</label>
                            <select
                              value={columnOverrides[fieldKey] ?? detectedCols[fieldKey] ?? '__NONE__'}
                              onChange={(e) => handleManualColumnChange(fieldKey, e.target.value)}
                              className="w-full px-2 py-1 rounded-lg bg-[#121614] border border-neutral-700 text-[10px] text-white font-mono focus:border-[#C9A86A] focus:outline-none"
                            >
                              <option value="__NONE__">(No mapear)</option>
                              {rawHeaders.map((h) => (
                                <option key={h} value={h}>
                                  {h}
                                </option>
                              ))}
                            </select>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}

                  {parsedDogs[0] && (
                    <div className="pt-1.5 border-t border-emerald-900/60 text-[11px] font-mono text-neutral-300 flex flex-wrap gap-x-3 gap-y-1">
                      <span className="text-emerald-400 font-bold">Ejemplo fila #1:</span>
                      <span>
                        Folio:{' '}
                        <strong className="text-[#E7C888]">
                          {parsedDogs[0].regNumber || 'SIN FOLIO (SOLO GENOGRAMA)'}
                        </strong>
                      </span>
                      <span>Nombre: <strong className="text-white">{parsedDogs[0].name}</strong></span>
                      <span>Raza: <strong className="text-white">{parsedDogs[0].breed}</strong></span>
                      <span>Chip: <strong className="text-white">{parsedDogs[0].microchip || '—'}</strong></span>
                      <span>Nac.: <strong className="text-white">{parsedDogs[0].dob}</strong></span>
                      <span>Propietario: <strong className="text-white">{parsedDogs[0].owner}</strong></span>
                    </div>
                  )}
                </div>
              )}

              {importMode === 'genograma' ? (
                <div className="p-3.5 rounded-2xl bg-emerald-950/50 border border-emerald-500/70 text-emerald-200 text-xs flex items-start gap-2.5">
                  <Dna className="w-5 h-5 text-emerald-400 shrink-0 mt-0.5" />
                  <div>
                    <strong className="block text-emerald-300">
                      Modo Base Genograma Activo ({parsedDogs.length} filas) — No se asignará ningún número INBR automático
                    </strong>
                    <span className="text-[11px] text-emerald-200/90">
                      Las filas sin folio quedarán guardadas exclusivamente como nodos genealógicos para que los árboles de 4-8 generaciones y certificados jalen su ascendencia y descendencia sin contaminar la numeración oficial.
                    </span>
                  </div>
                </div>
              ) : (
                missingRegCount > 0 && (
                  <div className="p-3.5 rounded-2xl bg-amber-950/60 border border-amber-500/70 text-amber-200 text-xs flex items-start gap-2.5">
                    <AlertTriangle className="w-5 h-5 text-amber-400 shrink-0 mt-0.5" />
                    <div>
                      <strong className="block text-amber-300">
                        Aviso: {missingRegCount} filas no tenían folio de registro y se guardarán SIN asignar número INBR (como referencia de Genograma o SIN-FOLIO-Chip)
                      </strong>
                      <span className="text-[11px] text-amber-200/90">
                        Si esta planilla es solo un Genograma, puedes confirmar así o activar "Base de Genograma" arriba. Si sí tiene folios INBR, selecciona la columna en "Ajustar Mapeo Manual".
                      </span>
                    </div>
                  </div>
                )
              )}

              {missingBreedCount > 0 && (
                <div className="p-3.5 rounded-2xl bg-amber-950/60 border border-amber-500/70 text-amber-200 text-xs flex items-start gap-2.5">
                  <AlertTriangle className="w-5 h-5 text-amber-400 shrink-0 mt-0.5" />
                  <div>
                    <strong className="block text-amber-300">
                      Aviso: {missingBreedCount} filas no tenían columna o valor de Raza (quedarán como "SIN ESPECIFICAR")
                    </strong>
                    <span className="text-[11px] text-amber-200/90">
                      Si tu Excel tiene la raza en otra columna, asegúrate de que el encabezado diga "RAZA" o "BREED" para que no se pierda.
                    </span>
                  </div>
                </div>
              )}

              {(duplicateRegs.length > 0 || duplicateChips.length > 0) && (
                <div className="p-3.5 rounded-2xl bg-amber-950/60 border border-amber-500/70 text-amber-200 text-xs flex items-start gap-2.5">
                  <AlertTriangle className="w-5 h-5 text-amber-400 shrink-0 mt-0.5" />
                  <div className="space-y-1">
                    {duplicateRegs.length > 0 && (
                      <div>
                        <strong className="block text-amber-300">
                          ⚠️ Se detectaron {duplicateRegs.length} números de registro repetidos dentro de este Excel
                        </strong>
                        <span className="text-[11px] text-amber-200/90">
                          Ejemplos: {duplicateRegs.slice(0, 5).join(', ')}
                        </span>
                      </div>
                    )}
                    {duplicateChips.length > 0 && (
                      <div>
                        <strong className="block text-amber-300">
                          ⚠️ Se detectaron {duplicateChips.length} microchips repetidos dentro de este Excel
                        </strong>
                        <span className="text-[11px] text-amber-200/90">
                          Ejemplos: {duplicateChips.slice(0, 5).join(', ')}
                        </span>
                      </div>
                    )}
                  </div>
                </div>
              )}

              {errorMessage && (
                <div className="p-3.5 rounded-xl bg-rose-950/90 border border-rose-500 text-rose-200 text-xs font-bold flex items-center gap-2">
                  <AlertTriangle className="w-4 h-4 text-rose-400 shrink-0" />
                  <span>{errorMessage}</span>
                </div>
              )}

              <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 pb-2 border-b border-neutral-800">
                <div className="flex items-center gap-2">
                  <Table className="w-4 h-4 text-[#C9A86A]" />
                  <h5 className="text-sm font-bold text-white font-serif-luxury">
                    Vista Previa de Filas Detectadas en "{fileName}" ({parsedDogs.length} filas listas)
                  </h5>
                </div>

                <button
                  onClick={handleCommitImport}
                  disabled={isProcessing}
                  className="flex items-center gap-2 px-5 py-2.5 rounded-xl text-xs font-bold text-black bg-gold-gradient hover:brightness-110 active:scale-95 shadow-xl transition-all disabled:opacity-60"
                >
                  {importMode === 'genograma' ? <Dna className="w-4 h-4" /> : <Database className="w-4 h-4" />}
                  <span>
                    {isProcessing
                      ? 'Guardando...'
                      : importMode === 'genograma'
                      ? `Guardar ${parsedDogs.length} Nodos en Base Genograma (Sin Folios INBR)`
                      : `Integrar ${parsedDogs.length} Ejemplares a la Base Oficial`}
                  </span>
                </button>
              </div>

              <div className="rounded-2xl bg-[#0D0D0D] border border-neutral-800 overflow-x-auto max-h-72">
                <table className="w-full text-left text-xs">
                  <thead className="bg-[#141414] text-neutral-400 font-mono uppercase tracking-wider sticky top-0 border-b border-neutral-800">
                    <tr>
                      <th className="py-2.5 px-3">#</th>
                      <th className="py-2.5 px-3">Foto del Ejemplar</th>
                      <th className="py-2.5 px-3">Tabla / País</th>
                      <th className="py-2.5 px-3">N° Registro</th>
                      <th className="py-2.5 px-3">Microchip</th>
                      <th className="py-2.5 px-3">Nombre Ejemplar</th>
                      <th className="py-2.5 px-3">Raza</th>
                      <th className="py-2.5 px-3">Sexo</th>
                      <th className="py-2.5 px-3">Propietario / Criador</th>
                      <th className="py-2.5 px-3">Padre / Madre</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-neutral-800/80">
                    {parsedDogs.slice(0, 100).map((dog, idx) => (
                      <tr key={idx} className="hover:bg-[#1a1711] transition-colors">
                        <td className="py-2 px-3 text-neutral-500 font-mono">{idx + 1}</td>
                        <td className="py-2 px-3">
                          <div className="flex items-center gap-2">
                            <img
                              src={dog.imageUrl}
                              alt={dog.name}
                              className={`w-9 h-9 rounded-lg object-cover border shrink-0 ${
                                hasRealSpecimenPhoto(dog.imageUrl)
                                  ? 'border-emerald-400 ring-1 ring-emerald-400/50'
                                  : 'border-neutral-700'
                              }`}
                            />
                            <label
                              className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-[#1F180D] border border-[#D4AF37]/70 hover:bg-[#2F2413] text-[#FFE885] text-[10px] font-bold cursor-pointer whitespace-nowrap"
                              title="Subir fotografía para este ejemplar antes de importar"
                            >
                              {uploadingRowIdx === idx ? (
                                <Loader2 className="w-3 h-3 animate-spin" />
                              ) : (
                                <Camera className="w-3 h-3 text-[#D4AF37]" />
                              )}
                              <span>
                                {uploadingRowIdx === idx
                                  ? 'Subiendo...'
                                  : hasRealSpecimenPhoto(dog.imageUrl)
                                    ? 'Cambiar'
                                    : 'Subir Foto'}
                              </span>
                              <input
                                type="file"
                                accept="image/*"
                                disabled={uploadingRowIdx !== null}
                                onChange={async (e) => {
                                  const f = e.target.files?.[0];
                                  if (!f) return;
                                  setUploadingRowIdx(idx);
                                  try {
                                    const url = await uploadTramiteAttachment(f, SUPABASE_BUCKETS.FOTOS_REGISTROS);
                                    if (url) {
                                      setParsedDogs((prev) =>
                                        prev.map((row, rIdx) => (rIdx === idx ? { ...row, imageUrl: url } : row))
                                      );
                                    } else {
                                      setErrorMessage('No se pudo subir la foto de esa fila.');
                                    }
                                  } finally {
                                    setUploadingRowIdx(null);
                                    e.target.value = '';
                                  }
                                }}
                                className="hidden"
                              />
                            </label>
                          </div>
                        </td>
                        <td className="py-2 px-3 font-mono text-[10px] text-neutral-300">
                          <span className="block font-bold text-[#E7C888] truncate max-w-[140px]">
                            {dog.sourceTable || 'TABLA INBR'}
                          </span>
                          <span className="text-neutral-400">{dog.country || 'México'}</span>
                        </td>
                        <td className="py-2 px-3 font-mono font-bold">
                          {dog.regNumber ? (
                            <span className="text-[#E7C888]">{dog.regNumber}</span>
                          ) : (
                            <span className="inline-block px-2 py-0.5 rounded bg-emerald-950/80 border border-emerald-600/50 text-emerald-300 text-[10px]">
                              SIN FOLIO (GENOGRAMA)
                            </span>
                          )}
                        </td>
                        <td className="py-2 px-3 font-mono text-neutral-400">{dog.microchip || '—'}</td>
                        <td className="py-2 px-3 font-bold text-white">{dog.name}</td>
                        <td className={`py-2 px-3 ${dog.breed === 'SIN ESPECIFICAR' ? 'text-amber-400 font-bold' : 'text-neutral-300'}`}>
                          {dog.breed}
                        </td>
                        <td className="py-2 px-3 text-neutral-400">{dog.gender}</td>
                        <td className="py-2 px-3 text-neutral-300 truncate max-w-[150px]">{dog.owner}</td>
                        <td className="py-2 px-3 text-neutral-400 truncate max-w-[150px]">
                          {dog.sire} / {dog.dam}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              {parsedDogs.length > 100 && (
                <p className="text-[11px] text-neutral-500 italic text-center">
                  Mostrando las primeras 100 filas de {parsedDogs.length}. Al confirmar se importarán todas.
                </p>
              )}
            </div>
          )}

          {/* Quick FAQ / Assistance */}
          <div className="p-4 rounded-2xl bg-[#0D0D0D] border border-neutral-800/80 text-xs text-neutral-400 space-y-1.5">
            <div className="flex items-center gap-1.5 text-neutral-300 font-bold">
              <HelpCircle className="w-4 h-4 text-[#C9A86A]" />
              <span>¿Cómo deben venir las columnas en tus archivos Excel?</span>
            </div>
            <p className="leading-relaxed">
              No te preocupes por el orden exacto. Nuestro motor detecta automáticamente columnas como:
              <span className="text-[#E7C888] font-mono"> Registro, Microchip, Nombre, Raza, Sexo, Color, Nacimiento, Padre, Madre, Propietario, Criador, País, Puntos</span>.
            </p>
          </div>
        </div>

        {/* Modal Bottom Controls */}
        <div className="p-4 bg-[#141414] border-t border-neutral-800 flex items-center justify-between">
          {dogs.length > 0 || genogramDogs.length > 0 ? (
            confirmClearAllOpen ? (
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={async () => {
                    setConfirmClearAllOpen(false);
                    setIsProcessing(true);
                    const res = await clearAllDogs();
                    setIsProcessing(false);
                    if (res.success) {
                      setParsedDogs([]);
                      setImportSuccess(null);
                      setErrorMessage(null);
                    } else {
                      setErrorMessage(res.error || 'No se pudo vaciar la base de datos.');
                    }
                  }}
                  disabled={isProcessing}
                  className="px-3 py-1.5 rounded-lg bg-rose-600 text-white text-xs font-bold hover:bg-rose-500 disabled:opacity-50"
                >
                  Confirmar vaciado total
                </button>
                <button
                  type="button"
                  onClick={() => setConfirmClearAllOpen(false)}
                  disabled={isProcessing}
                  className="px-3 py-1.5 rounded-lg bg-neutral-800 text-neutral-300 text-xs font-semibold hover:bg-neutral-700"
                >
                  Cancelar
                </button>
              </div>
            ) : (
              <button
                type="button"
                onClick={() => setConfirmClearAllOpen(true)}
                disabled={isProcessing}
                className="text-xs text-rose-400 hover:text-rose-300 transition-colors flex items-center gap-1.5 disabled:opacity-50"
              >
                <Trash2 className="w-3.5 h-3.5" />
                <span>Vaciar toda la base de datos</span>
              </button>
            )
          ) : (
            <div />
          )}

          <div className="flex items-center gap-3">
            <button
              onClick={onClose}
              className="px-4 py-2 rounded-xl text-xs font-semibold text-neutral-300 bg-neutral-800 hover:text-white"
            >
              Cerrar
            </button>

            {parsedDogs.length > 0 && (
              <button
                onClick={handleCommitImport}
                disabled={isProcessing}
                className="px-5 py-2 rounded-xl text-xs font-bold text-black bg-gold-gradient hover:brightness-110 active:scale-95 shadow-md disabled:opacity-60"
              >
                {isProcessing ? 'Guardando...' : `Confirmar e Importar (${parsedDogs.length})`}
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
