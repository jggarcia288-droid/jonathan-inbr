import React, { useState, useRef } from 'react';
import * as XLSX from 'xlsx';
import { useRegistry } from '../context/RegistryContext';
import { DogRecord } from '../data/registryData';
import { getBreedImageByIdOrName, resolveOfficialBreed } from '../utils/breedImages';
import confetti from 'canvas-confetti';
import { 
  FileSpreadsheet, 
  UploadCloud, 
  CheckCircle2, 
  AlertTriangle, 
  Download, 
  Database, 
  X, 
  Trash2,
  Table, 
  HelpCircle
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
}

type ColumnMapField = keyof DetectedColumnsSummary;
type ManualColumnMap = Partial<Record<ColumnMapField, string>>;

export const ExcelDatabaseImporter: React.FC<ExcelDatabaseImporterProps> = ({
  isOpen,
  onClose,
}) => {
  const { addDogsFromExcel, dogs, totalCustomRecords, clearAllDogs } = useRegistry();
  
  const [fileName, setFileName] = useState<string | null>(null);
  const [workbookState, setWorkbookState] = useState<XLSX.WorkBook | null>(null);
  const [sheetNames, setSheetNames] = useState<string[]>([]);
  const [selectedSheet, setSelectedSheet] = useState<string>('__ALL__');
  const [rawHeaders, setRawHeaders] = useState<string[]>([]);
  const [columnOverrides, setColumnOverrides] = useState<ManualColumnMap>({});
  const [showColumnMapper, setShowColumnMapper] = useState<boolean>(false);
  const [parsedDogs, setParsedDogs] = useState<DogRecord[]>([]);
  const [duplicateRegs, setDuplicateRegs] = useState<string[]>([]);
  const [duplicateChips, setDuplicateChips] = useState<string[]>([]);
  const [detectedCols, setDetectedCols] = useState<DetectedColumnsSummary | null>(null);
  const [missingBreedCount, setMissingBreedCount] = useState<number>(0);
  const [missingRegCount, setMissingRegCount] = useState<number>(0);
  const [isProcessing, setIsProcessing] = useState(false);
  const [importSuccess, setImportSuccess] = useState<number | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [dragActive, setDragActive] = useState(false);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  if (!isOpen) return null;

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
    batchStamp: string,
    sheetOffset: number,
    sheetName?: string,
    overrides?: ManualColumnMap
  ): { rows: DogRecord[]; cols: DetectedColumnsSummary; missingRegs: number; headers: string[] } => {
    const aoa: any[][] = XLSX.utils.sheet_to_json(worksheet, { header: 1, defval: '' }) as any[][];
    if (!aoa || aoa.length === 0) {
      return { rows: [], cols: {}, missingRegs: 0, headers: [] };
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
          return txt.length > 0 && txt.length <= 40;
        }).length >= 3
      );
      if (fallbackIdx === -1) {
        return { rows: [], cols: {}, missingRegs: 0, headers: [] };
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
      return { rows: [], cols: {}, missingRegs: 0, headers: [] };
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

    let regCol = resolveOverride(
      'reg',
      matchHeader(
        [
          'numeroregistro', 'noregistro', 'nroregistro', 'numero_registro', 'numregistro', 'nregistro',
          'noreg', 'nreg', 'folioregistro', 'folioinbr', 'folio', 'certificado', 'matricula',
          'registro', 'regnumber', 'reg', 'consecutivo', 'expediente', 'libro', 'asiento',
          'pedigri', 'pedigree', 'codigo', 'clave', 'numero', 'nro', 'num', 'no', 'n', 'inbr', 'id'
        ],
        ['padre', 'madre', 'sire', 'dam', 'fecha', 'tipo', 'region', 'estado', 'anterior', 'previo', 'chip', 'microchip', 'tel', 'telefono', 'cel']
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
        ['nombreejemplar', 'nombredelperro', 'nombreperro', 'nombrecanino', 'ejemplar', 'perro', 'canino', 'mascota', 'cachorro', 'cria', 'dogname', 'nombre', 'name'],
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
    const pointsCol = resolveOverride('points', matchHeader(['puntos', 'points', 'pts']));
    const titlesCol = resolveOverride('titles', matchHeader(['titulos', 'titles', 'campeonato']));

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

    if (!regCol && overrides?.reg !== '__NONE__') {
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
      const reg = regRaw || (chipDigits.length >= 6 ? `SIN-FOLIO-${chipDigits}` : `INBR-TMP-${batchStamp}-${sheetOffset + index + 1}`);

      const sire = (sireCol ? cellToCleanText(row[sireCol]) : '') || 'SIN REGISTRO';
      const sireReg = (sireRegCol ? cellToCleanText(row[sireRegCol]) : '') || '—';
      const dam = (damCol ? cellToCleanText(row[damCol]) : '') || 'SIN REGISTRO';
      const damReg = (damRegCol ? cellToCleanText(row[damRegCol]) : '') || '—';
      let owner = (ownerCol ? cellToCleanText(row[ownerCol]) : '') || 'Criadero Oficial INBR';

      const isCamada = /^(?:CA|CU|CPR|CGTB|CKM|CTRI|SBCC|C)\d/i.test(reg);
      if (isCamada && (!name || name.toUpperCase() === sire.toUpperCase() || name.toUpperCase() === dam.toUpperCase())) {
        name = `CACHORRO ${reg.toUpperCase()}`;
      } else if (!name) {
        name = regRaw ? `EJEMPLAR ${regRaw.toUpperCase()}` : `EJEMPLAR #${sheetOffset + index + 1}`;
      }

      if (
        (sire !== 'SIN REGISTRO' && owner.toUpperCase() === sire.toUpperCase()) ||
        (dam !== 'SIN REGISTRO' && owner.toUpperCase() === dam.toUpperCase())
      ) {
        owner = 'Criadero Oficial INBR';
      }

      const rawBreed = breedCol ? cellToCleanText(row[breedCol]) : '';
      const breed = resolveOfficialBreed(reg, rawBreed, sheetName);
      const variety = (varietyCol ? cellToCleanText(row[varietyCol]) : '') || (isCamada ? 'Camada Registrada' : 'Standard');
      const genderRaw = (genderCol ? cellToCleanText(row[genderCol]) : '').toLowerCase();
      const gender: 'Macho' | 'Hembra' =
        genderRaw.startsWith('h') || genderRaw.startsWith('f') ? 'Hembra' : 'Macho';
      const color = (colorCol ? cellToCleanText(row[colorCol]) : '') || 'SIN ESPECIFICAR';
      const dob = dobCol ? parseExcelDate(row[dobCol]) : 'SIN FECHA';
      const breeder = (breederCol ? cellToCleanText(row[breederCol]) : '') || owner;
      const country = (countryCol ? cellToCleanText(row[countryCol]) : '') || 'México';
      const pointsRaw = pointsCol ? cellToCleanText(row[pointsCol]) : '';
      const points = parseInt(pointsRaw, 10) || 0;
      const titlesRaw = titlesCol ? cellToCleanText(row[titlesCol]) : '';
      const titles = titlesRaw ? titlesRaw.split(/[,;/]/).map((t) => t.trim()).filter(Boolean) : [];

      const extraFields: Record<string, string> = {};
      headerKeys.forEach((hk) => {
        if (!mappedHeadersSet.has(hk) && !hk.startsWith('__EMPTY')) {
          const valStr = cellToCleanText(row[hk]);
          if (valStr) {
            extraFields[hk] = valStr;
          }
        }
      });

      rows.push({
        regNumber: reg.replace(/\*/g, '').trim().toUpperCase(),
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
        imageUrl: getBreedImageByIdOrName(breed, reg),
        status: 'ACTIVE_VALIDATED',
        extraFields: Object.keys(extraFields).length > 0 ? extraFields : undefined,
      });
    });

    return { rows, cols: colsSummary, missingRegs, headers: headerKeys };
  };

  const extractFromWorkbook = (workbook: XLSX.WorkBook, sheetChoice: string, customOverrides?: ManualColumnMap) => {
    const batchStamp = Date.now().toString(36).toUpperCase().slice(-5);
    const targets =
      sheetChoice === '__ALL__'
        ? workbook.SheetNames
        : [sheetChoice].filter((s) => workbook.Sheets[s]);

    let allDogs: DogRecord[] = [];
    let firstCols: DetectedColumnsSummary | null = null;
    let firstHeaders: string[] = [];
    let totalMissingRegs = 0;

    targets.forEach((sheetName) => {
      const ws = workbook.Sheets[sheetName];
      if (!ws) return;
      const { rows, cols, missingRegs, headers } = parseSheetRows(ws, batchStamp, allDogs.length, sheetName, customOverrides);
      if (rows.length > 0) {
        if (!firstCols) firstCols = cols;
        if (firstHeaders.length === 0 && headers.length > 0) firstHeaders = headers;
        totalMissingRegs += missingRegs;
        allDogs = allDogs.concat(rows);
      }
    });

    if (allDogs.length === 0) {
      throw new Error('No se encontraron columnas o filas válidas en el archivo Excel (ej. Registro, Nombre, Microchip, Raza).');
    }

    const seenReg = new Set<string>();
    const dupRegs = new Set<string>();
    const seenChip = new Set<string>();
    const dupChips = new Set<string>();
    let missingBreed = 0;

    allDogs.forEach((d) => {
      const regKey = d.regNumber.trim().toUpperCase();
      if (seenReg.has(regKey)) dupRegs.add(regKey);
      else seenReg.add(regKey);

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

        extractFromWorkbook(workbook, initialChoice, {});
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

    reader.readAsArrayBuffer(file);
  };

  const handleSheetChange = (choice: string) => {
    setSelectedSheet(choice);
    if (!workbookState) return;
    setErrorMessage(null);
    setColumnOverrides({});
    try {
      extractFromWorkbook(workbookState, choice, {});
    } catch (err: any) {
      setParsedDogs([]);
      setErrorMessage(err.message || 'Esta pestaña no contiene registros válidos.');
    }
  };

  const handleManualColumnChange = (field: ColumnMapField, headerVal: string) => {
    const nextOverrides: ManualColumnMap = { ...columnOverrides, [field]: headerVal };
    setColumnOverrides(nextOverrides);
    if (!workbookState) return;
    setErrorMessage(null);
    try {
      extractFromWorkbook(workbookState, selectedSheet, nextOverrides);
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
    try {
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

      setImportSuccess(res.supabaseSaved);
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
              <span className="text-xs text-neutral-400">Total en Base de Datos:</span>
              <span className="text-sm font-bold font-mono text-white">{dogs.length} Ejemplares</span>
            </div>
            <div className="p-3.5 rounded-xl bg-[#0D0D0D] border border-neutral-800 flex items-center justify-between">
              <span className="text-xs text-neutral-400">Registros en Nube:</span>
              <span className="text-sm font-bold font-mono text-[#E7C888]">{totalCustomRecords} Ejemplares</span>
            </div>
            <div className="p-3.5 rounded-xl bg-[#0D0D0D] border border-neutral-800 flex items-center justify-between">
              <span className="text-xs text-neutral-400">Estado de Sincronización:</span>
              <span className="text-xs font-bold text-emerald-400 font-mono flex items-center gap-1">
                <CheckCircle2 className="w-3.5 h-3.5" /> SUPABASE DIRECTO
              </span>
            </div>
          </div>

          {/* Drag & Drop Upload Zone */}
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
              O haz clic para explorar tus carpetas. Lee todas las hojas del archivo respetando la raza, microchip, folio y padres exactos de tu Excel.
            </p>

            <button
              type="button"
              className="px-5 py-2.5 rounded-xl text-xs font-bold text-black bg-gold-gradient hover:brightness-110 shadow-md inline-flex items-center gap-2"
            >
              <FileSpreadsheet className="w-4 h-4" />
              <span>Seleccionar Archivo Excel</span>
            </button>
          </div>

          {/* Success Banner */}
          {importSuccess !== null && (
            <div className="p-4 sm:p-5 rounded-2xl bg-emerald-950/70 border-2 border-emerald-500/80 text-emerald-200 text-xs flex flex-col sm:flex-row sm:items-center justify-between gap-4 animate-fadeIn shadow-[0_0_30px_rgba(16,185,129,0.3)]">
              <div className="flex items-center gap-3">
                <CheckCircle2 className="w-6 h-6 sm:w-7 sm:h-7 text-emerald-400 shrink-0" />
                <div>
                  <strong className="text-white block text-sm sm:text-base font-bold">
                    ¡Se importaron y guardaron {importSuccess} registros a la base de datos oficial INBR!
                  </strong>
                  <span className="text-neutral-300">
                    Los datos han sido integrados con éxito. Puedes continuar subiendo más bases de datos Excel sin salirte de aquí.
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
                    <span>Registro: <strong className={detectedCols.reg ? 'text-white' : 'text-rose-400'}>{detectedCols.reg || 'NO DETECTADA'}</strong></span>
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
                      <span>Folio: <strong className="text-[#E7C888]">{parsedDogs[0].regNumber}</strong></span>
                      <span>Nombre: <strong className="text-white">{parsedDogs[0].name}</strong></span>
                      <span>Raza: <strong className="text-white">{parsedDogs[0].breed}</strong></span>
                      <span>Chip: <strong className="text-white">{parsedDogs[0].microchip || '—'}</strong></span>
                      <span>Nac.: <strong className="text-white">{parsedDogs[0].dob}</strong></span>
                      <span>Propietario: <strong className="text-white">{parsedDogs[0].owner}</strong></span>
                    </div>
                  )}
                </div>
              )}

              {missingRegCount > 0 && (
                <div className="p-3.5 rounded-2xl bg-amber-950/60 border border-amber-500/70 text-amber-200 text-xs flex items-start gap-2.5">
                  <AlertTriangle className="w-5 h-5 text-amber-400 shrink-0 mt-0.5" />
                  <div>
                    <strong className="block text-amber-300">
                      Aviso: {missingRegCount} filas no tenían número de registro detectado (quedarán como SIN-FOLIO-... o INBR-TMP-...)
                    </strong>
                    <span className="text-[11px] text-amber-200/90">
                      Si el folio de tus ejemplares está en otra columna (ej. POB10001, SH10001, F110369), asegúrate de que el encabezado diga "FOLIO" o "REGISTRO" para que se puedan buscar por folio.
                    </span>
                  </div>
                </div>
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
                  <Database className="w-4 h-4" />
                  <span>{isProcessing ? 'Guardando...' : `Integrar ${parsedDogs.length} Ejemplares a la Base Oficial`}</span>
                </button>
              </div>

              <div className="rounded-2xl bg-[#0D0D0D] border border-neutral-800 overflow-x-auto max-h-72">
                <table className="w-full text-left text-xs">
                  <thead className="bg-[#141414] text-neutral-400 font-mono uppercase tracking-wider sticky top-0 border-b border-neutral-800">
                    <tr>
                      <th className="py-2.5 px-3">#</th>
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
                        <td className="py-2 px-3 font-mono font-bold text-[#E7C888]">{dog.regNumber}</td>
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
          {dogs.length > 0 ? (
            <button
              type="button"
              onClick={async () => {
                if (confirm('¿ESTÁS SEGURO? Esto vaciará por completo TODOS los perros y registros de la base de datos en Supabase para dejarla en ceros.')) {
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
                }
              }}
              disabled={isProcessing}
              className="text-xs text-rose-400 hover:text-rose-300 transition-colors flex items-center gap-1.5 disabled:opacity-50"
            >
              <Trash2 className="w-3.5 h-3.5" />
              <span>Vaciar toda la base de datos</span>
            </button>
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
