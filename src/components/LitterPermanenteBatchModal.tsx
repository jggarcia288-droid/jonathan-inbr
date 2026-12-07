import React, { useMemo, useState, useEffect } from 'react';
import {
  X,
  Download,
  Printer,
  BadgeCheck,
  Loader2,
  AlertCircle,
  Hash,
  FileCheck2,
  ChevronLeft,
  ChevronRight,
  ShieldCheck,
} from 'lucide-react';
import { DogRecord } from '../data/registryData';
import { EightGenPedigree, buildEightGenPedigree } from '../utils/pedigreeResolver';
import { useDynamicContent } from '../utils/dynamicContent';
import {
  resolveDocumentBackground,
  resolveBreedOffsets,
} from '../utils/documentThemes';
import { ScaledArtboardFrame } from './documents/ScaledArtboardFrame';
import {
  PermanenteApplicationArtboard,
  getCertArtboardDims,
} from './documents/OfficialDocumentArtboards';
import {
  captureArtboardCanvas,
  exportCanvasListToPdf,
} from '../utils/highResExport';

export interface LitterPuppyForPermanente {
  name?: string;
  gender: 'Macho' | 'Hembra';
  color: string;
  microchip?: string;
  puppyRegNumber?: string;
  photoUrl?: string;
}

export interface LitterContextForPermanente {
  trackingFolio?: string;
  breed: string;
  birthDate: string;
  fatherName: string;
  fatherInbr: string;
  motherName: string;
  motherInbr: string;
  litterOwnerName: string;
  litterOwnerSignature?: string;
  litterOwnerCity?: string;
  litterOwnerCountry?: string;
  puppies: LitterPuppyForPermanente[];
}

export interface LitterPermanenteBatchModalProps {
  isOpen: boolean;
  onClose: () => void;
  litter: LitterContextForPermanente | null;
}

export const LitterPermanenteBatchModal: React.FC<LitterPermanenteBatchModalProps> = ({
  isOpen,
  onClose,
  litter,
}) => {
  const { content } = useDynamicContent();
  const dims = getCertArtboardDims('vertical');

  const [selectedIdx, setSelectedIdx] = useState(0);
  const [basePrefix, setBasePrefix] = useState('');
  const [startNumber, setStartNumber] = useState('1');
  const [puppyFolios, setPuppyFolios] = useState<string[]>([]);
  const [puppyNames, setPuppyNames] = useState<string[]>([]);
  const [isExporting, setIsExporting] = useState(false);
  const [exportProgress, setExportProgress] = useState<string>('');
  const [exportError, setExportError] = useState<string | null>(null);

  useEffect(() => {
    if (!isOpen || !litter) return;
    setSelectedIdx(0);
    setExportError(null);
    const cleanFolio = (litter.trackingFolio || 'CAM2026').replace(/[^A-Za-z0-9]/g, '').toUpperCase();
    const defaultPrefix = litter.trackingFolio ? `${cleanFolio}-` : 'CAM-';
    setBasePrefix(defaultPrefix);
    setStartNumber('1');
    setPuppyFolios(
      litter.puppies.map((p, idx) =>
        p.puppyRegNumber?.trim()
          ? p.puppyRegNumber.trim()
          : `${defaultPrefix}${String(idx + 1).padStart(2, '0')}`
      )
    );
    setPuppyNames(
      litter.puppies.map((p, idx) =>
        p.name?.trim() ? p.name.trim() : `CACHORRO ${idx + 1} (${p.gender.toUpperCase()})`
      )
    );
  }, [isOpen, litter]);

  const handleApplySequentialFolios = () => {
    if (!litter) return;
    const start = Math.max(1, parseInt(startNumber, 10) || 1);
    const prefix = basePrefix.trim() || 'INBR-';
    const next = litter.puppies.map((_, idx) => {
      const seq = start + idx;
      const padded = prefix.endsWith('-') ? String(seq).padStart(2, '0') : String(seq);
      return `${prefix}${padded}`;
    });
    setPuppyFolios(next);
  };

  const permBg = useMemo(
    () => resolveDocumentBackground(content, litter?.breed, 'ORO', 'permanente'),
    [content, litter?.breed]
  );

  const offsets = useMemo(
    () => resolveBreedOffsets(content, litter?.breed || 'American Bully'),
    [content, litter?.breed]
  );

  const puppies = litter?.puppies || [];
  const activeIdx = Math.min(selectedIdx, Math.max(0, puppies.length - 1));

  const buildDogForPuppy = (idx: number): DogRecord => {
    const pup = puppies[idx];
    const regNo = puppyFolios[idx] || pup?.puppyRegNumber || `CAM-${String(idx + 1).padStart(2, '0')}`;
    const dogName = puppyNames[idx] || pup?.name || `CACHORRO ${idx + 1}`;
    return {
      regNumber: regNo,
      microchip: pup?.microchip || '',
      name: dogName,
      breed: litter?.breed || 'American Bully',
      variety: litter?.breed || 'Standard',
      gender: pup?.gender || 'Macho',
      dob: litter?.birthDate || '',
      color: pup?.color || 'Por definir',
      owner: litter?.litterOwnerName || 'PROPIETARIO DE CAMADA',
      breeder: litter?.litterOwnerName || 'CRIADOR OFICIAL',
      country: litter?.litterOwnerCountry || 'México',
      sire: litter?.fatherName || '',
      sireReg: litter?.fatherInbr || '',
      dam: litter?.motherName || '',
      damReg: litter?.motherInbr || '',
      points: 0,
      titles: [],
      imageUrl: pup?.photoUrl || '',
      status: 'ACTIVE_VALIDATED',
      dna: 'PENDIENTE',
      level: 'ORO',
    };
  };

  const pedigreeData: EightGenPedigree = useMemo(() => {
    const baseDog: DogRecord = {
      regNumber: 'TEMP-CAMADA',
      microchip: '',
      name: litter?.breed || 'CACHORRO',
      breed: litter?.breed || 'American Bully',
      variety: 'Standard',
      gender: 'Macho',
      dob: litter?.birthDate || '',
      color: '',
      owner: litter?.litterOwnerName || '',
      breeder: litter?.litterOwnerName || '',
      country: litter?.litterOwnerCountry || 'México',
      sire: litter?.fatherName || '',
      sireReg: litter?.fatherInbr || '',
      dam: litter?.motherName || '',
      damReg: litter?.motherInbr || '',
      points: 0,
      titles: [],
      imageUrl: '',
      status: 'ACTIVE_VALIDATED',
    };
    return buildEightGenPedigree(baseDog, []);
  }, [litter]);

  if (!isOpen || !litter) return null;

  const activePuppy = puppies[activeIdx];

  const handleDownloadAllBatchPdf = async () => {
    if (puppies.length === 0) return;
    setIsExporting(true);
    setExportError(null);
    try {
      const pages: Array<{
        canvas: HTMLCanvasElement;
        orientation: 'portrait' | 'landscape';
        format: 'a4' | 'letter' | [number, number];
      }> = [];

      for (let i = 0; i < puppies.length; i++) {
        setExportProgress(`Generando Aplicación ${i + 1} de ${puppies.length}...`);
        const canvas = await captureArtboardCanvas(`litter-perm-sheet-${i}`, {
          scale: 2.2,
          backgroundColor: '#FFFFFF',
        });
        pages.push({
          canvas,
          orientation: 'portrait',
          format: 'a4',
        });
      }

      setExportProgress('Empaquetando PDF físico multi-página...');
      const cleanName = (litter.trackingFolio || litter.motherInbr || litter.breed || 'Camada').replace(/[^A-Za-z0-9_-]/g, '_');
      await exportCanvasListToPdf(
        pages,
        `INBR_Aplicaciones_Permanente_${cleanName}_${puppies.length}_Cachorros.pdf`,
        {
          title: `Aplicaciones para el Permanente — Camada ${litter.trackingFolio || litter.breed}`,
          subject: 'INBR Aplicaciones Oficiales para el Permanente (1 por cachorro)',
        }
      );
    } catch (err: any) {
      setExportError(err?.message || 'No se pudo exportar el lote de Aplicaciones para el Permanente.');
    } finally {
      setIsExporting(false);
      setExportProgress('');
    }
  };

  const handleDownloadSinglePdf = async (idx: number) => {
    setIsExporting(true);
    setExportError(null);
    try {
      setExportProgress(`Renderizando Aplicación del Cachorro #${idx + 1}...`);
      const canvas = await captureArtboardCanvas(`litter-perm-sheet-${idx}`, {
        scale: 2.4,
        backgroundColor: '#FFFFFF',
      });
      const folio = (puppyFolios[idx] || `Cachorro_${idx + 1}`).replace(/[^A-Za-z0-9_-]/g, '_');
      await exportCanvasListToPdf(
        [{ canvas, orientation: 'portrait', format: 'a4' }],
        `INBR_Aplicacion_Permanente_${folio}.pdf`,
        {
          title: `Aplicación para el Permanente — ${folio}`,
          subject: 'INBR Aplicación Individual para el Permanente',
        }
      );
    } catch (err: any) {
      setExportError(err?.message || 'No se pudo exportar la Aplicación para el Permanente.');
    } finally {
      setIsExporting(false);
      setExportProgress('');
    }
  };

  const handlePrintBatch = () => {
    window.print();
  };

  const siteLogo = content.siteLogoUrl || '/logo-inbr.jpg';

  return (
    <div className="fixed inset-0 z-50 overflow-y-auto bg-black/92 backdrop-blur-md flex items-center justify-center p-2 sm:p-4 animate-fadeIn">
      <div className="relative w-full max-w-6xl bg-[#0A0A0A] border-2 border-[#D4AF37] rounded-3xl shadow-[0_0_60px_rgba(212,175,55,0.35)] flex flex-col max-h-[95vh] overflow-hidden">
        {/* Top Header */}
        <div className="px-4 sm:px-6 py-4 bg-[#120F09] border-b border-[#D4AF37]/40 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-10 h-10 rounded-xl bg-gold-gradient text-black flex items-center justify-center shrink-0 shadow">
              <BadgeCheck className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <h3 className="text-base sm:text-lg font-black text-white font-serif-luxury truncate">
                Aplicaciones para el Permanente — 1 por Cachorro ({puppies.length} hojas)
              </h3>
              <p className="text-xs text-neutral-300 truncate">
                Padre: <strong className="text-[#FFE885]">{litter.fatherName || 'N/D'}</strong> ({litter.fatherInbr || 'N/A'}) × Madre:{' '}
                <strong className="text-[#FFE885]">{litter.motherName || 'N/D'}</strong> ({litter.motherInbr || 'N/A'})
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="p-2 rounded-xl bg-neutral-900 border border-neutral-700 hover:border-rose-500 text-neutral-300 hover:text-white transition-all cursor-pointer"
            aria-label="Cerrar"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Notice about 2-step Permanente rule */}
        <div className="px-4 sm:px-6 py-2.5 bg-[#19140B] border-b border-[#D4AF37]/30 flex items-start gap-2.5 text-xs text-amber-200">
          <ShieldCheck className="w-4 h-4 text-[#D4AF37] shrink-0 mt-0.5" />
          <span>
            <strong>Flujo Oficial INBR:</strong> Estas son las <strong>Aplicaciones para el Permanente</strong> pre-llenadas con el vendedor ({litter.litterOwnerName || 'Titular'}), los padres INBR y los datos/foto de cada cachorro. Se entregan en físico para que cada nuevo dueño realice su pago en el apartado <em>Registro Permanente</em> y entonces se emita el Certificado Permanente definitivo a su nombre.
          </span>
        </div>

        {/* Sequential Folio Generator & Actions */}
        <div className="px-4 sm:px-6 py-3 bg-[#0E0C09] border-b border-neutral-800 flex flex-wrap items-end justify-between gap-3">
          <div className="flex flex-wrap items-end gap-2">
            <div>
              <label className="block text-[10px] font-mono uppercase text-neutral-400 mb-1">Prefijo Folio INBR</label>
              <input
                type="text"
                value={basePrefix}
                onChange={(e) => setBasePrefix(e.target.value)}
                placeholder="ej: INBR- o CAM2026-"
                className="w-36 px-2.5 py-1.5 rounded-lg bg-black border border-neutral-700 text-xs font-mono text-white"
              />
            </div>
            <div>
              <label className="block text-[10px] font-mono uppercase text-neutral-400 mb-1">N° Inicial</label>
              <input
                type="number"
                min="1"
                value={startNumber}
                onChange={(e) => setStartNumber(e.target.value)}
                className="w-24 px-2.5 py-1.5 rounded-lg bg-black border border-neutral-700 text-xs font-mono text-white"
              />
            </div>
            <button
              type="button"
              onClick={handleApplySequentialFolios}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#1F180D] border border-[#D4AF37]/60 text-xs font-bold text-[#FFE885] hover:bg-[#2C2213] cursor-pointer"
            >
              <Hash className="w-3.5 h-3.5 text-[#D4AF37]" />
              <span>Numerar en Serie ({puppies.length})</span>
            </button>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              disabled={isExporting}
              onClick={() => handleDownloadSinglePdf(activeIdx)}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#1C160C] border border-[#D4AF37] text-xs font-bold text-[#FFE885] hover:bg-[#2A2012] cursor-pointer disabled:opacity-50"
            >
              <FileCheck2 className="w-4 h-4 text-[#D4AF37]" />
              <span>Solo Cachorro #{activeIdx + 1} (PDF)</span>
            </button>

            <button
              type="button"
              disabled={isExporting}
              onClick={handleDownloadAllBatchPdf}
              className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-gold-gradient text-black text-xs font-black hover:brightness-110 shadow cursor-pointer disabled:opacity-50"
            >
              {isExporting ? <Loader2 className="w-4 h-4 animate-spin" /> : <Download className="w-4 h-4" />}
              <span>
                {isExporting
                  ? exportProgress || 'Exportando...'
                  : `Descargar Todas en 1 PDF (${puppies.length} Hojas Físicas)`}
              </span>
            </button>

            <button
              type="button"
              onClick={handlePrintBatch}
              className="hidden sm:inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-neutral-900 border border-neutral-700 text-xs font-bold text-neutral-200 hover:text-white cursor-pointer"
            >
              <Printer className="w-4 h-4" />
              <span>Imprimir</span>
            </button>
          </div>
        </div>

        {exportError && (
          <div className="mx-6 mt-3 p-3 rounded-xl bg-rose-950/70 border border-rose-500/60 text-xs text-rose-200 flex items-center gap-2">
            <AlertCircle className="w-4 h-4 text-rose-400 shrink-0" />
            <span>{exportError}</span>
          </div>
        )}

        {/* Body: Left puppy selector + editable folio/name, Right live sheet preview */}
        <div className="flex-1 overflow-y-auto p-4 sm:p-6 grid grid-cols-1 lg:grid-cols-12 gap-5">
          {/* Left column: Puppy Roster */}
          <div className="lg:col-span-4 space-y-2.5 max-h-[65vh] overflow-y-auto pr-1">
            <div className="text-[11px] font-mono uppercase text-neutral-400 font-bold pb-1 border-b border-neutral-800">
              Cachorros de la Camada ({puppies.length})
            </div>

            {puppies.map((pup, idx) => {
              const isSelected = idx === activeIdx;
              return (
                <div
                  key={idx}
                  onClick={() => setSelectedIdx(idx)}
                  className={`p-3 rounded-xl border transition-all cursor-pointer space-y-2 ${
                    isSelected
                      ? 'bg-[#1D160B] border-[#D4AF37] shadow'
                      : 'bg-[#100E0B] border-neutral-800 hover:border-neutral-700'
                  }`}
                >
                  <div className="flex items-center gap-2.5">
                    {pup.photoUrl ? (
                      <img
                        src={pup.photoUrl}
                        alt={`Cachorro ${idx + 1}`}
                        className="w-11 h-11 rounded-lg object-cover border border-[#D4AF37]/60 shrink-0"
                      />
                    ) : (
                      <div className="w-11 h-11 rounded-lg bg-neutral-900 border border-neutral-700 flex items-center justify-center text-[10px] font-mono text-neutral-500 shrink-0">
                        #{idx + 1}
                      </div>
                    )}
                    <div className="min-w-0 flex-1">
                      <div className="text-xs font-bold text-white truncate">
                        Cachorro #{idx + 1} · {pup.gender}
                      </div>
                      <div className="text-[11px] text-neutral-400 truncate">
                        Color: {pup.color || 'N/D'} {pup.microchip ? `· Chip: ${pup.microchip}` : ''}
                      </div>
                    </div>
                  </div>

                  <div className="grid grid-cols-2 gap-2" onClick={(e) => e.stopPropagation()}>
                    <div>
                      <label className="block text-[9px] font-mono uppercase text-neutral-400 mb-0.5">Folio / INBR #</label>
                      <input
                        type="text"
                        value={puppyFolios[idx] || ''}
                        onChange={(e) => {
                          const next = [...puppyFolios];
                          next[idx] = e.target.value;
                          setPuppyFolios(next);
                        }}
                        className="w-full px-2 py-1 rounded bg-black border border-neutral-700 text-[11px] font-mono text-[#FFE885]"
                      />
                    </div>
                    <div>
                      <label className="block text-[9px] font-mono uppercase text-neutral-400 mb-0.5">Nombre Ejemplar</label>
                      <input
                        type="text"
                        value={puppyNames[idx] || ''}
                        onChange={(e) => {
                          const next = [...puppyNames];
                          next[idx] = e.target.value;
                          setPuppyNames(next);
                        }}
                        className="w-full px-2 py-1 rounded bg-black border border-neutral-700 text-[11px] text-white"
                      />
                    </div>
                  </div>
                </div>
              );
            })}
          </div>

          {/* Right column: Active Preview */}
          <div className="lg:col-span-8 space-y-3">
            <div className="flex items-center justify-between bg-[#12100C] border border-neutral-800 rounded-xl px-4 py-2">
              <span className="text-xs font-mono text-[#FFE885] font-bold">
                Vista Previa: Aplicación Cachorro #{activeIdx + 1} de {puppies.length} — {puppyFolios[activeIdx] || ''}
              </span>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  disabled={activeIdx <= 0}
                  onClick={() => setSelectedIdx((prev) => Math.max(0, prev - 1))}
                  className="p-1.5 rounded-lg bg-black border border-neutral-700 text-neutral-300 hover:text-white disabled:opacity-40 cursor-pointer"
                >
                  <ChevronLeft className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  disabled={activeIdx >= puppies.length - 1}
                  onClick={() => setSelectedIdx((prev) => Math.min(puppies.length - 1, prev + 1))}
                  className="p-1.5 rounded-lg bg-black border border-neutral-700 text-neutral-300 hover:text-white disabled:opacity-40 cursor-pointer"
                >
                  <ChevronRight className="w-4 h-4" />
                </button>
              </div>
            </div>

            {activePuppy && (
              <div className="p-3 bg-[#050505] rounded-2xl border border-neutral-800">
                <div className="max-w-[700px] mx-auto">
                  <ScaledArtboardFrame width={dims.width} height={dims.height}>
                    <PermanenteApplicationArtboard
                      id="litter-perm-preview-active"
                      dog={buildDogForPuppy(activeIdx)}
                      pedigree={pedigreeData}
                      tier="ORO"
                      orientation="vertical"
                      backgroundUrl={permBg}
                      logoUrl={siteLogo}
                      transparentLayer={false}
                      offsets={offsets}
                      applicationOverride={{
                        sellerName: litter.litterOwnerName,
                        sellerSignature: litter.litterOwnerSignature,
                        puppyNumberLabel: puppyFolios[activeIdx],
                        puppyPhotoUrl: activePuppy.photoUrl,
                        microchip: activePuppy.microchip,
                        destinatarioName: litter.litterOwnerName,
                        destinatarioSub: [litter.litterOwnerCity, litter.litterOwnerCountry].filter(Boolean).join(', ') || 'ENTREGAR AL NUEVO PROPIETARIO AL COMPLETAR VENTA',
                      }}
                    />
                  </ScaledArtboardFrame>
                </div>
              </div>
            )}
          </div>
        </div>

        {/* Offscreen full-size artboards for crisp batch PDF export (and print) */}
        <div
          aria-hidden="true"
          className="fixed -left-[25000px] top-0 pointer-events-none opacity-100"
        >
          {puppies.map((pup, idx) => (
            <div key={idx} className="mb-4">
              <PermanenteApplicationArtboard
                id={`litter-perm-sheet-${idx}`}
                dog={buildDogForPuppy(idx)}
                pedigree={pedigreeData}
                tier="ORO"
                orientation="vertical"
                backgroundUrl={permBg}
                logoUrl={siteLogo}
                transparentLayer={false}
                offsets={offsets}
                applicationOverride={{
                  sellerName: litter.litterOwnerName,
                  sellerSignature: litter.litterOwnerSignature,
                  puppyNumberLabel: puppyFolios[idx],
                  puppyPhotoUrl: pup.photoUrl,
                  microchip: pup.microchip,
                  destinatarioName: litter.litterOwnerName,
                  destinatarioSub:
                    [litter.litterOwnerCity, litter.litterOwnerCountry].filter(Boolean).join(', ') ||
                    'PENDIENTE DE PAGO Y REGISTRO POR NUEVO PROPIETARIO',
                }}
              />
            </div>
          ))}
        </div>
      </div>
    </div>
  );
};
