import React, { useEffect, useMemo, useRef, useState } from 'react';
import { DogRecord } from '../data/registryData';
import { useSupabaseAncestorSearch, AncestorSuggestion } from '../hooks/useSupabaseAncestorSearch';
import {
  isPlaceholderAncestor,
  normalizePedigreeAlnum,
  normalizePedigreeText,
} from '../utils/pedigreeResolver';
import { hasRealSpecimenPhoto } from '../utils/breedImages';
import { CheckCircle2, Loader2, Search, X } from 'lucide-react';

interface ParentSelectorFieldProps {
  side: 'sire' | 'dam';
  label: string;
  regLabel?: string;
  nameValue: string;
  regValue: string;
  dogsPool: DogRecord[];
  onChange: (next: { name: string; reg: string }) => void;
  onQuickSinPadresBoth?: () => void;
}

const ABBREV_OPTIONS_SIRE = [
  { value: 'S/P-M', label: 'S/P-M (Sin Padres ambos)', abbr: 'S/R' },
  { value: 'S/R', label: 'S/R (Sin Registro)', abbr: 'S/R' },
  { value: 'S/P', label: 'S/P (Sin Padre)', abbr: 'S/P' },
  { value: 'N/R', label: 'N/R (No Registrado)', abbr: 'N/R' },
  { value: 'P/R', label: 'P/R (Por Registrar)', abbr: 'P/R' },
  { value: 'DESC.', label: 'DESC. (Desconocido)', abbr: 'DESC.' },
  { value: 'XXX', label: 'XXX (Sin dato)', abbr: 'XXX' },
];

const ABBREV_OPTIONS_DAM = [
  { value: 'S/P-M', label: 'S/P-M (Sin Padres ambos)', abbr: 'S/R' },
  { value: 'S/R', label: 'S/R (Sin Registro)', abbr: 'S/R' },
  { value: 'S/M', label: 'S/M (Sin Madre)', abbr: 'S/M' },
  { value: 'N/R', label: 'N/R (No Registrado)', abbr: 'N/R' },
  { value: 'P/R', label: 'P/R (Por Registrar)', abbr: 'P/R' },
  { value: 'DESC.', label: 'DESC. (Desconocido)', abbr: 'DESC.' },
  { value: 'XXX', label: 'XXX (Sin dato)', abbr: 'XXX' },
];

function isSyntheticCode(val?: string | null): boolean {
  const clean = (val || '').replace(/\*/g, '').trim().toUpperCase();
  if (!clean) return true;
  return /^(GENOREF-|INBR-TMP-|INBR-EXCEL-|SIN-FOLIO-|SIN FOLIO)/.test(clean);
}

export const ParentSelectorField: React.FC<ParentSelectorFieldProps> = ({
  side,
  label,
  regLabel,
  nameValue,
  regValue,
  dogsPool,
  onChange,
  onQuickSinPadresBoth,
}) => {
  const [isOpen, setIsOpen] = useState(false);
  const [linkedRegBadge, setLinkedRegBadge] = useState<string | null>(null);
  const containerRef = useRef<HTMLDivElement | null>(null);

  const expectedGenderFilter = side === 'sire' ? 'MACHO' : 'HEMBRA';
  const { suggestions: remoteSuggestions, isLoading } = useSupabaseAncestorSearch(nameValue, {
    genderFilter: 'ALL',
    limit: 10,
    debounceMs: 180,
  });

  useEffect(() => {
    const handleOutside = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setIsOpen(false);
      }
    };
    document.addEventListener('mousedown', handleOutside);
    return () => document.removeEventListener('mousedown', handleOutside);
  }, []);

  const localSuggestions = useMemo<AncestorSuggestion[]>(() => {
    const raw = nameValue.trim();
    if (raw.length < 2 || isPlaceholderAncestor(raw)) return [];
    const qNorm = normalizePedigreeText(raw);
    const qAlnum = normalizePedigreeAlnum(raw);

    const scored: Array<{ item: AncestorSuggestion; score: number }> = [];
    for (const d of dogsPool) {
      if (!d || !d.name) continue;
      const dNameNorm = normalizePedigreeText(d.name);
      const dRegNorm = normalizePedigreeText(d.regNumber);
      const dChip = (d.microchip || '').replace(/\D/g, '');
      const dAlnum = normalizePedigreeAlnum(`${d.name} ${d.regNumber}`);

      const matches =
        dNameNorm.includes(qNorm) ||
        (dRegNorm && !isSyntheticCode(dRegNorm) && dRegNorm.includes(qNorm)) ||
        (qAlnum.length >= 2 && dAlnum.includes(qAlnum)) ||
        (qAlnum.length >= 6 && dChip.includes(qAlnum));

      if (!matches) continue;

      let s = 0;
      if (dNameNorm === qNorm) s += 100;
      else if (dNameNorm.startsWith(qNorm)) s += 55;
      if (dRegNorm && !isSyntheticCode(dRegNorm) && dRegNorm === qNorm) s += 95;
      if (!d.isGenogramRef && !isSyntheticCode(d.regNumber)) s += 30;
      if (hasRealSpecimenPhoto(d.imageUrl)) s += 10;
      const isFem = (d.gender || '').toUpperCase().includes('H') || (d.gender || '').toUpperCase() === 'F';
      if (side === 'sire' && !isFem) s += 20;
      if (side === 'dam' && isFem) s += 20;

      const cleanReg = !isSyntheticCode(d.regNumber) ? d.regNumber.replace(/\*/g, '').trim() : '';
      scored.push({
        score: s,
        item: {
          id: d.storageKey || d.regNumber || d.name,
          name: d.name,
          regNumber: cleanReg || 'SIN FOLIO',
          breed: d.breed,
          gender: isFem ? 'HEMBRA' : 'MACHO',
          color: d.color,
          microchip: d.microchip,
          owner: d.owner,
          imageUrl: d.imageUrl,
          source: 'LOCAL',
        },
      });
    }

    return scored
      .sort((a, b) => b.score - a.score)
      .slice(0, 10)
      .map((x) => x.item);
  }, [dogsPool, nameValue, side]);

  const combinedSuggestions = useMemo(() => {
    const merged = new Map<string, AncestorSuggestion>();
    const addItem = (s: AncestorSuggestion) => {
      const k = `${normalizePedigreeAlnum(s.name)}__${isSyntheticCode(s.regNumber) ? 'NOR' : normalizePedigreeAlnum(s.regNumber)}`;
      if (!merged.has(k)) merged.set(k, s);
    };
    localSuggestions.forEach(addItem);
    remoteSuggestions
      .slice()
      .sort((a, b) => {
        const aMatch = a.gender.toUpperCase().includes(expectedGenderFilter) ? 1 : 0;
        const bMatch = b.gender.toUpperCase().includes(expectedGenderFilter) ? 1 : 0;
        const aOff = !isSyntheticCode(a.regNumber) ? 1 : 0;
        const bOff = !isSyntheticCode(b.regNumber) ? 1 : 0;
        return bOff + bMatch - (aOff + aMatch);
      })
      .forEach(addItem);
    return Array.from(merged.values()).slice(0, 10);
  }, [localSuggestions, remoteSuggestions, expectedGenderFilter]);

  const handleSelectSuggestion = (s: AncestorSuggestion) => {
    const cleanReg = !isSyntheticCode(s.regNumber) ? s.regNumber.trim().toUpperCase() : '—';
    onChange({
      name: s.name.trim().toUpperCase(),
      reg: cleanReg,
    });
    setLinkedRegBadge(cleanReg !== '—' ? cleanReg : 'REGISTRADO');
    setIsOpen(false);
  };

  const abbrevOptions = (side === 'sire' ? ABBREV_OPTIONS_SIRE : ABBREV_OPTIONS_DAM).filter(
    (opt) => opt.value !== 'S/P-M' || Boolean(onQuickSinPadresBoth)
  );

  const selectedAbbrevValue = useMemo(() => {
    const cur = normalizePedigreeText(nameValue);
    if (!cur) return '';
    const found = abbrevOptions.find(
      (opt) => opt.value !== 'S/P-M' && normalizePedigreeText(opt.abbr) === cur
    );
    return found ? found.value : '';
  }, [nameValue, abbrevOptions]);

  const exactAutoMatch = useMemo(() => {
    const q = normalizePedigreeText(nameValue);
    if (!q || isPlaceholderAncestor(q) || q.length < 3) return null;
    const matches = localSuggestions.filter(
      (s) =>
        (normalizePedigreeText(s.name) === q ||
          (!isSyntheticCode(s.regNumber) && normalizePedigreeText(s.regNumber) === q)) &&
        !isSyntheticCode(s.regNumber)
    );
    return matches.length === 1 ? matches[0] : null;
  }, [localSuggestions, nameValue]);

  const handleBlur = () => {
    if (exactAutoMatch && (!regValue.trim() || regValue.trim() === '—')) {
      const cleanReg = exactAutoMatch.regNumber.trim().toUpperCase();
      onChange({
        name: exactAutoMatch.name.trim().toUpperCase(),
        reg: cleanReg,
      });
      setLinkedRegBadge(cleanReg);
    }
  };

  return (
    <div ref={containerRef} className="sm:col-span-2 p-3 rounded-xl bg-black/60 border border-neutral-800 space-y-2 relative">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <label className="text-[10px] text-[#FFE885] font-bold uppercase tracking-wider flex items-center gap-1.5">
          <span>{label}</span>
          {(linkedRegBadge || (regValue && regValue !== '—' && !isPlaceholderAncestor(nameValue))) && (
            <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-emerald-950/90 border border-emerald-600/60 text-emerald-300 text-[9px] font-mono">
              <CheckCircle2 className="w-2.5 h-2.5" />
              {linkedRegBadge || regValue}
            </span>
          )}
        </label>

        <select
          value={selectedAbbrevValue}
          onChange={(e) => {
            const val = e.target.value;
            if (!val) return;
            if (val === 'S/P-M' && onQuickSinPadresBoth) {
              onQuickSinPadresBoth();
              setLinkedRegBadge(null);
              setIsOpen(false);
              return;
            }
            const opt = abbrevOptions.find((o) => o.value === val);
            if (opt) {
              onChange({ name: opt.abbr, reg: '—' });
              setLinkedRegBadge(null);
              setIsOpen(false);
            }
          }}
          className="px-2 py-1 rounded-lg bg-[#14120C] border border-[#D4AF37]/50 text-[10px] text-[#FFE885] font-mono font-bold focus:outline-none focus:border-[#FFE885] cursor-pointer"
          title="Opciones abreviadas cuando no cuenta con padres registrados"
        >
          <option value="">Sin padres (Abreviado)...</option>
          {abbrevOptions.map((opt) => (
            <option key={opt.value} value={opt.value}>
              {opt.label}
            </option>
          ))}
        </select>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
        <div className="sm:col-span-2 relative">
          <Search className="w-3.5 h-3.5 text-[#D4AF37]/70 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            value={nameValue}
            onFocus={() => {
              if (nameValue.trim().length >= 2 && !isPlaceholderAncestor(nameValue)) {
                setIsOpen(true);
              }
            }}
            onBlur={handleBlur}
            onChange={(e) => {
              const nextName = e.target.value;
              setLinkedRegBadge(null);
              onChange({ name: nextName, reg: regValue });
              if (nextName.trim().length >= 2 && !isPlaceholderAncestor(nextName)) {
                setIsOpen(true);
              } else {
                setIsOpen(false);
              }
            }}
            placeholder={`Escribe nombre o folio de ${side === 'sire' ? 'Padre' : 'Madre'}...`}
            className="w-full pl-8 pr-7 py-2 rounded-lg bg-black border border-neutral-700 focus:border-[#D4AF37] text-white text-xs focus:outline-none"
          />
          {isLoading && (
            <Loader2 className="w-3.5 h-3.5 text-[#D4AF37] animate-spin absolute right-2.5 top-1/2 -translate-y-1/2" />
          )}
          {!isLoading && nameValue && (
            <button
              type="button"
              onClick={() => {
                onChange({ name: '', reg: '' });
                setLinkedRegBadge(null);
                setIsOpen(false);
              }}
              className="absolute right-2 top-1/2 -translate-y-1/2 text-neutral-500 hover:text-white cursor-pointer"
              title="Limpiar"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          )}
        </div>

        <div>
          <input
            type="text"
            value={regValue}
            onChange={(e) => onChange({ name: nameValue, reg: e.target.value.toUpperCase() })}
            placeholder={regLabel || (side === 'sire' ? 'Folio Padre' : 'Folio Madre')}
            className="w-full px-3 py-2 rounded-lg bg-black border border-neutral-700 focus:border-[#D4AF37] text-[#FFE885] text-xs font-mono uppercase focus:outline-none"
          />
        </div>
      </div>

      {isOpen && combinedSuggestions.length > 0 && (
        <div className="absolute left-0 right-0 top-full mt-1 z-50 rounded-xl bg-[#0E0D0A] border-2 border-[#D4AF37] shadow-2xl max-h-60 overflow-y-auto divide-y divide-neutral-800/80">
          <div className="px-3 py-1.5 bg-[#19150B] text-[10px] font-mono text-[#FFE885] font-bold flex items-center justify-between">
            <span>Ejemplares ya registrados encontrados ({combinedSuggestions.length})</span>
            <button
              type="button"
              onClick={() => setIsOpen(false)}
              className="text-neutral-400 hover:text-white cursor-pointer"
            >
              Cerrar
            </button>
          </div>
          {combinedSuggestions.map((s) => {
            const hasPic = Boolean(s.imageUrl && hasRealSpecimenPhoto(s.imageUrl));
            const cleanReg = !isSyntheticCode(s.regNumber) ? s.regNumber : 'GENOGRAMA';
            return (
              <button
                key={`${s.id}_${s.name}`}
                type="button"
                onMouseDown={(e) => {
                  e.preventDefault();
                  handleSelectSuggestion(s);
                }}
                className="w-full flex items-center gap-2.5 p-2 text-left hover:bg-emerald-950/50 transition-colors cursor-pointer"
              >
                <div className="w-8 h-8 rounded-lg overflow-hidden border border-neutral-700 bg-neutral-950 shrink-0 flex items-center justify-center">
                  {hasPic ? (
                    <img src={s.imageUrl} alt={s.name} className="w-full h-full object-cover" />
                  ) : (
                    <span className="text-[10px] font-mono text-[#D4AF37] font-bold">
                      {s.gender.startsWith('H') ? '♀' : '♂'}
                    </span>
                  )}
                </div>
                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-1.5 flex-wrap">
                    <span className="text-xs font-black text-white truncate">{s.name}</span>
                    <span className="px-1.5 py-0.5 rounded bg-neutral-900 border border-[#D4AF37]/50 text-[10px] font-mono text-[#FFE885]">
                      {cleanReg}
                    </span>
                    <span className="text-[9px] font-mono text-neutral-400">
                      {s.gender}
                    </span>
                  </div>
                  <div className="text-[10px] text-neutral-400 truncate">
                    {s.breed}{s.color ? ` • ${s.color}` : ''}{s.owner ? ` • ${s.owner}` : ''}
                  </div>
                </div>
                <span className="text-[10px] font-bold text-emerald-400 shrink-0">Elegir</span>
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
};
