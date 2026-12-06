import React, { useState, useRef, useEffect, useCallback, useMemo } from 'react';
import {
  Award,
  CreditCard,
  UploadCloud,
  Move,
  RotateCcw,
  Save,
  Eye,
  EyeOff,
  FileDown,
  ArrowUp,
  ArrowDown,
  ArrowLeft,
  ArrowRight,
  Image as ImageIcon,
  Layers,
  Trash2,
  Crosshair,
  CheckCircle2,
  Loader2,
  Crown,
  BookOpen,
  FileCheck2,
  SlidersHorizontal,
  Copy,
  Grid,
  Sparkles,
} from 'lucide-react';
import {
  CertificateLayoutOffsets,
  LayoutOffsetItem,
  DEFAULT_CERTIFICATE_OFFSETS,
  sanitizeCertificateOffsets,
  uploadCmsImage,
  DocumentTier,
  DocumentFormatKind,
  BreedDocumentTemplate,
  DynamicContentConfig,
} from '../../utils/dynamicContent';
import { DogRecord } from '../../data/registryData';
import { useRegistry } from '../../context/RegistryContext';
import { buildEightGenPedigree } from '../../utils/pedigreeResolver';
import {
  TIER_THEMES,
  INBR_ALL_BREEDS,
  normalizeBreedTemplateKey,
  resolveDogLevel,
  SASHA_SPECIMEN_PRESET,
} from '../../utils/documentThemes';
import {
  captureArtboardCanvas,
  exportCanvasListToPdf,
  downloadCanvasAsPng,
} from '../../utils/highResExport';
import { ScaledArtboardFrame } from '../documents/ScaledArtboardFrame';
import {
  FrontCertificateArtboard,
  BackGenogramArtboard,
  PvcCredentialArtboard,
  LitterCertificateArtboard,
  PermanenteApplicationArtboard,
  getCertArtboardDims,
  PVC_ARTBOARD_DIMS,
} from '../documents/OfficialDocumentArtboards';

interface AdminDocumentDesignerProps {
  isAdmin: boolean;
  sampleDogs: DogRecord[];
  offsets: CertificateLayoutOffsets;
  certBackgroundUrl: string;
  certBackBackgroundUrl?: string;
  pvcBackgroundUrl: string;
  litterBackgroundUrl?: string;
  siteLogoUrl?: string;
  tierBackgrounds?: Partial<Record<DocumentTier, Partial<Record<DocumentFormatKind, string>>>>;
  breedTemplates?: Record<string, BreedDocumentTemplate>;
  orientation?: 'horizontal' | 'vertical';
  showPhoto?: boolean;
  showNotarySeal?: boolean;
  cleanBackgroundMode?: boolean;
  onOffsetsChange: (newOffsets: CertificateLayoutOffsets) => void;
  onCertBackgroundChange: (newUrl: string) => void;
  onCertBackBackgroundChange?: (newUrl: string) => void;
  onPvcBackgroundChange: (newUrl: string) => void;
  onLitterBackgroundChange?: (newUrl: string) => void;
  onOrientationChange?: (orientation: 'horizontal' | 'vertical') => void;
  onShowPhotoChange?: (show: boolean) => void;
  onShowNotarySealChange?: (show: boolean) => void;
  onCleanBackgroundModeChange?: (clean: boolean) => void;
  onUpdateConfigPatch?: (patch: Partial<DynamicContentConfig>) => void;
  onSaveToSupabase?: () => void;
}

type DesignerViewMode = 'front' | 'back' | 'both' | 'pvc' | 'litter' | 'permanente';

const FORMAT_CARDS: Array<{
  kind: DocumentFormatKind;
  label: string;
  shortLabel: string;
}> = [
  { kind: 'front', label: 'Certificado Frente', shortLabel: 'Frente' },
  { kind: 'back', label: 'Genograma Reverso', shortLabel: 'Reverso' },
  { kind: 'pvc', label: 'Credencial PVC', shortLabel: 'PVC' },
  { kind: 'litter', label: 'Acta de Camada', shortLabel: 'Camada' },
  { kind: 'permanente', label: 'Aplicación Permanente', shortLabel: 'Permanente' },
];

const TIER_LIST: DocumentTier[] = ['ORO', 'PLATA', 'BRONCE'];

const FIELD_CATALOG: Array<{ key: string; label: string; group: 'front' | 'back' | 'pvc'; isImage?: boolean }> = [
  { key: 'dogNameOffset', label: 'Nombre Ejemplar', group: 'front' },
  { key: 'regNumberOffset', label: 'Número Registro', group: 'front' },
  { key: 'microchipOffset', label: 'Microchip ISO', group: 'front' },
  { key: 'ownerOffset', label: 'Dueño / Propietario', group: 'front' },
  { key: 'dobOffset', label: 'Fecha Nacimiento', group: 'front' },
  { key: 'breedOffset', label: 'Raza', group: 'front' },
  { key: 'genderOffset', label: 'Sexo', group: 'front' },
  { key: 'colorOffset', label: 'Color', group: 'front' },
  { key: 'breederOffset', label: 'Criador', group: 'front' },
  { key: 'dnaOffset', label: 'DNA / ADN', group: 'front' },
  { key: 'dateOffset', label: 'País / Nivel', group: 'front' },
  { key: 'logoOffset', label: 'Logo Frente', group: 'front', isImage: true },
  { key: 'photoOffset', label: 'Foto Ejemplar', group: 'front', isImage: true },
  { key: 'qrOffset', label: 'QR Frente', group: 'front', isImage: true },
  { key: 'backDogNameOffset', label: 'Título Genograma', group: 'back' },
  { key: 'sireOffset', label: 'Padre (G1)', group: 'back' },
  { key: 'damOffset', label: 'Madre (G1)', group: 'back' },
  { key: 'grandparentsOffset', label: 'Abuelos (G2)', group: 'back' },
  { key: 'g3Offset', label: 'Bisabuelos (G3)', group: 'back' },
  { key: 'g4Offset', label: 'Tatarabuelos (G4)', group: 'back' },
  { key: 'backLogoOffset', label: 'Logo Reverso', group: 'back', isImage: true },
  { key: 'backQrOffset', label: 'QR Reverso', group: 'back', isImage: true },
  { key: 'pvcNameOffset', label: 'Nombre PVC', group: 'pvc' },
  { key: 'pvcRegOffset', label: 'Registro PVC', group: 'pvc' },
  { key: 'pvcChipOffset', label: 'Microchip PVC', group: 'pvc' },
  { key: 'pvcBreedOffset', label: 'Raza PVC', group: 'pvc' },
  { key: 'pvcColorOffset', label: 'Color PVC', group: 'pvc' },
  { key: 'pvcDobOffset', label: 'Fecha Nac. PVC', group: 'pvc' },
  { key: 'pvcOwnerOffset', label: 'Dueño PVC', group: 'pvc' },
  { key: 'pvcDnaOffset', label: 'DNA PVC', group: 'pvc' },
  { key: 'pvcLogoOffset', label: 'Logo PVC', group: 'pvc', isImage: true },
  { key: 'pvcPhotoOffset', label: 'Foto PVC', group: 'pvc', isImage: true },
  { key: 'pvcQrOffset', label: 'QR PVC', group: 'pvc', isImage: true },
];

export const AdminDocumentDesigner: React.FC<AdminDocumentDesignerProps> = ({
  isAdmin,
  sampleDogs,
  offsets,
  certBackgroundUrl,
  certBackBackgroundUrl = '',
  pvcBackgroundUrl,
  litterBackgroundUrl = '',
  siteLogoUrl = '/logo-inbr.jpg',
  tierBackgrounds = {},
  breedTemplates = {},
  orientation = 'horizontal',
  showPhoto = false,
  cleanBackgroundMode = false,
  onOffsetsChange,
  onCertBackgroundChange,
  onCertBackBackgroundChange,
  onPvcBackgroundChange,
  onLitterBackgroundChange,
  onOrientationChange,
  onShowPhotoChange,
  onCleanBackgroundModeChange,
  onUpdateConfigPatch,
  onSaveToSupabase,
}) => {
  const { allPedigreeDogs: allRegistryDogs } = useRegistry();

  // Combine SASHA preset + passed dogs cleanly (deduplicated)
  const availableDogs = useMemo(() => {
    const map = new Map<string, DogRecord>();
    map.set(SASHA_SPECIMEN_PRESET.regNumber.toUpperCase(), SASHA_SPECIMEN_PRESET);
    sampleDogs.forEach((d) => {
      if (d?.regNumber) {
        const key = d.regNumber.toUpperCase();
        if (!map.has(key)) map.set(key, d);
      }
    });
    return Array.from(map.values());
  }, [sampleDogs]);

  const [selectedDogReg, setSelectedDogReg] = useState<string>(SASHA_SPECIMEN_PRESET.regNumber);
  const currentDog = useMemo(() => {
    return (
      availableDogs.find((d) => d.regNumber.toUpperCase() === selectedDogReg.toUpperCase()) ||
      availableDogs[0] ||
      SASHA_SPECIMEN_PRESET
    );
  }, [availableDogs, selectedDogReg]);

  const pedigree = useMemo(
    () => buildEightGenPedigree(currentDog, [...allRegistryDogs, ...availableDogs]),
    [currentDog, allRegistryDogs, availableDogs]
  );

  // Selected Breed Scope ('GLOBAL' or normalized breed name key)
  const [selectedBreedKey, setSelectedBreedKey] = useState<string>('GLOBAL');

  // Available breeds dropdown list
  const breedOptions = useMemo(() => {
    const entries = new Map<string, string>();
    INBR_ALL_BREEDS.forEach((b) => entries.set(normalizeBreedTemplateKey(b), b));
    availableDogs.forEach((d) => {
      if (d.breed && d.breed.trim()) {
        const k = normalizeBreedTemplateKey(d.breed);
        if (k !== 'GLOBAL' && !entries.has(k)) entries.set(k, d.breed.trim());
      }
    });
    Object.entries(breedTemplates || {}).forEach(([k, tpl]) => {
      if (k !== 'GLOBAL' && !entries.has(k)) {
        entries.set(k, tpl.breedName || tpl.breed || k);
      }
    });
    return Array.from(entries.entries())
      .map(([key, label]) => ({ key, label }))
      .sort((a, b) => a.label.localeCompare(b.label, 'es'));
  }, [availableDogs, breedTemplates]);

  // Active tier & format view
  const [selectedTierMode, setSelectedTierMode] = useState<'AUTO' | DocumentTier>('AUTO');
  const effectiveTier: DocumentTier =
    selectedTierMode === 'AUTO' ? resolveDogLevel(currentDog) : selectedTierMode;

  const [viewMode, setViewMode] = useState<DesignerViewMode>('front');
  const [isEditMode, setIsEditMode] = useState<boolean>(true);
  const [selectedField, setSelectedField] = useState<string>('dogNameOffset');
  const [forceShow4G, setForceShow4G] = useState<boolean>(false);
  const [paperSize, setPaperSize] = useState<'letter' | 'a4'>('letter');
  const [isTransparentLayer, setIsTransparentLayer] = useState<boolean>(cleanBackgroundMode || false);
  const [showMatrixPanel, setShowMatrixPanel] = useState<boolean>(true);
  const [showResetConfirm, setShowResetConfirm] = useState<boolean>(false);

  const [localOrientation, setLocalOrientation] = useState<'horizontal' | 'vertical'>(orientation);
  useEffect(() => {
    setLocalOrientation(orientation);
  }, [orientation]);

  const [feedback, setFeedback] = useState<string | null>(null);
  const showToast = useCallback((msg: string) => {
    setFeedback(msg);
    setTimeout(() => setFeedback(null), 3200);
  }, []);

  const [uploadingTarget, setUploadingTarget] = useState<string | null>(null);
  const [isExporting, setIsExporting] = useState<boolean>(false);
  const [isSavingRemote, setIsSavingRemote] = useState<boolean>(false);

  // Resolve effective offsets for selectedBreedKey
  const activeSavedOffsets = useMemo<CertificateLayoutOffsets>(() => {
    const breedOffsets =
      selectedBreedKey !== 'GLOBAL' ? breedTemplates[selectedBreedKey]?.offsets : undefined;
    return sanitizeCertificateOffsets(
      {
        ...DEFAULT_CERTIFICATE_OFFSETS,
        ...offsets,
        ...(breedOffsets || {}),
      },
      Boolean(certBackgroundUrl),
      Boolean(certBackBackgroundUrl)
    );
  }, [selectedBreedKey, breedTemplates, offsets, certBackgroundUrl, certBackBackgroundUrl]);

  const [liveOffsets, setLiveOffsets] = useState<CertificateLayoutOffsets>(activeSavedOffsets);
  const offsetsRef = useRef<CertificateLayoutOffsets>(activeSavedOffsets);

  useEffect(() => {
    offsetsRef.current = activeSavedOffsets;
    setLiveOffsets(activeSavedOffsets);
  }, [activeSavedOffsets]);

  const selectedBreedLabel = useMemo(() => {
    if (selectedBreedKey === 'GLOBAL') return 'Global (Todas las Razas)';
    return breedOptions.find((b) => b.key === selectedBreedKey)?.label || selectedBreedKey;
  }, [selectedBreedKey, breedOptions]);

  // Helper to resolve background strictly for a given breedKey + tier + format
  const getBackgroundForSlot = useCallback(
    (breedKey: string, tier: DocumentTier, format: DocumentFormatKind): { url: string; source: 'breed' | 'global' | 'auto' } => {
      if (breedKey !== 'GLOBAL') {
        const breedBg = breedTemplates?.[breedKey]?.backgrounds?.[tier]?.[format];
        if (breedBg) return { url: breedBg, source: 'breed' };
      }

      const globalTierBg = tierBackgrounds?.[tier]?.[format];
      if (globalTierBg) return { url: globalTierBg, source: 'global' };

      if (format === 'front' && certBackgroundUrl) return { url: certBackgroundUrl, source: 'global' };
      if (format === 'back' && certBackBackgroundUrl) return { url: certBackBackgroundUrl, source: 'global' };
      if (format === 'pvc' && pvcBackgroundUrl) return { url: pvcBackgroundUrl, source: 'global' };
      if (format === 'litter' && litterBackgroundUrl) return { url: litterBackgroundUrl, source: 'global' };

      return { url: '', source: 'auto' };
    },
    [breedTemplates, tierBackgrounds, certBackgroundUrl, certBackBackgroundUrl, pvcBackgroundUrl, litterBackgroundUrl]
  );

  // Active preview backgrounds
  const frontBg = getBackgroundForSlot(selectedBreedKey, effectiveTier, 'front').url;
  const backBg = getBackgroundForSlot(selectedBreedKey, effectiveTier, 'back').url;
  const pvcBg = getBackgroundForSlot(selectedBreedKey, effectiveTier, 'pvc').url;
  const litterBg = getBackgroundForSlot(selectedBreedKey, effectiveTier, 'litter').url;
  const permanenteBg = getBackgroundForSlot(selectedBreedKey, effectiveTier, 'permanente').url;

  // Commit offsets either to Global (`certificateOffsets`) or Specific Breed (`breedTemplates[breedKey].offsets`)
  const commitOffsets = useCallback(
    (nextOffsets: CertificateLayoutOffsets) => {
      offsetsRef.current = nextOffsets;
      setLiveOffsets(nextOffsets);

      if (selectedBreedKey === 'GLOBAL') {
        onOffsetsChange(nextOffsets);
      } else if (onUpdateConfigPatch) {
        const prevTpl = breedTemplates?.[selectedBreedKey] || {
          breedName: selectedBreedLabel,
          breed: selectedBreedLabel,
        };
        onUpdateConfigPatch({
          breedTemplates: {
            ...(breedTemplates || {}),
            [selectedBreedKey]: {
              ...prevTpl,
              breedName: selectedBreedLabel,
              breed: selectedBreedLabel,
              offsets: nextOffsets,
            },
          },
        });
      }
    },
    [selectedBreedKey, selectedBreedLabel, breedTemplates, onOffsetsChange, onUpdateConfigPatch]
  );

  // Pointer drag / resize state
  const [dragMode, setDragMode] = useState<'drag' | 'resize' | null>(null);
  const [dragStart, setDragStart] = useState({ x: 0, y: 0 });
  const [dragInit, setDragInit] = useState({ x: 0, y: 0, fontSize: 14, width: 100 });

  const handleFieldPointerDown = (fieldKey: string, e: React.PointerEvent) => {
    if (!isAdmin || !isEditMode) return;
    setSelectedField(fieldKey);
    setDragMode('drag');
    setDragStart({ x: e.clientX, y: e.clientY });
    const item = (offsetsRef.current as any)[fieldKey] || { x: 0, y: 0, fontSize: 14, width: 100 };
    setDragInit({
      x: item.x || 0,
      y: item.y || 0,
      fontSize: item.fontSize || 14,
      width: item.width || 100,
    });
  };

  const handleFieldResizeDown = (fieldKey: string, e: React.PointerEvent) => {
    if (!isAdmin || !isEditMode) return;
    setSelectedField(fieldKey);
    setDragMode('resize');
    setDragStart({ x: e.clientX, y: e.clientY });
    const item = (offsetsRef.current as any)[fieldKey] || { x: 0, y: 0, fontSize: 14, width: 100 };
    setDragInit({
      x: item.x || 0,
      y: item.y || 0,
      fontSize: item.fontSize || 14,
      width: item.width || 100,
    });
  };

  useEffect(() => {
    if (!dragMode || !selectedField) return;

    const handleMove = (e: PointerEvent) => {
      const dx = Math.round(e.clientX - dragStart.x);
      const dy = Math.round(e.clientY - dragStart.y);
      const cur = (offsetsRef.current as any)[selectedField] || { x: 0, y: 0, fontSize: 14 };

      if (dragMode === 'drag') {
        const next: CertificateLayoutOffsets = {
          ...offsetsRef.current,
          [selectedField]: {
            ...cur,
            x: dragInit.x + dx,
            y: dragInit.y + dy,
          },
        };
        offsetsRef.current = next;
        setLiveOffsets(next);
      } else {
        const isImg = /logo|photo|qr|seal/i.test(selectedField);
        if (isImg) {
          const delta = Math.round((dx + dy) / 2);
          const nextW = Math.max(40, Math.min(340, dragInit.width + delta));
          const next: CertificateLayoutOffsets = {
            ...offsetsRef.current,
            [selectedField]: {
              ...cur,
              width: nextW,
              height: nextW,
            },
          };
          offsetsRef.current = next;
          setLiveOffsets(next);
        } else {
          const nextFont = Math.max(8, Math.min(64, Math.round(dragInit.fontSize + dy / 3)));
          const next: CertificateLayoutOffsets = {
            ...offsetsRef.current,
            [selectedField]: {
              ...cur,
              fontSize: nextFont,
            },
          };
          offsetsRef.current = next;
          setLiveOffsets(next);
        }
      }
    };

    const handleUp = () => {
      setDragMode(null);
      commitOffsets(offsetsRef.current);
      showToast(`Posición guardada (${selectedField})`);
    };

    window.addEventListener('pointermove', handleMove);
    window.addEventListener('pointerup', handleUp);
    return () => {
      window.removeEventListener('pointermove', handleMove);
      window.removeEventListener('pointerup', handleUp);
    };
  }, [dragMode, selectedField, dragStart, dragInit, commitOffsets, showToast]);

  // Upload background for specific Breed (or Global) + Tier + Format
  const handleUploadFormatBackground = async (
    file: File,
    tier: DocumentTier,
    format: DocumentFormatKind
  ) => {
    if (!isAdmin) return;
    const tag = `${selectedBreedKey}-${tier}-${format}`;
    setUploadingTarget(tag);
    try {
      const url = await uploadCmsImage(file);

      if (selectedBreedKey !== 'GLOBAL') {
        if (onUpdateConfigPatch) {
          const prevTpl = breedTemplates?.[selectedBreedKey] || {
            breedName: selectedBreedLabel,
            breed: selectedBreedLabel,
          };
          const prevBgs = prevTpl.backgrounds || {};
          onUpdateConfigPatch({
            breedTemplates: {
              ...(breedTemplates || {}),
              [selectedBreedKey]: {
                ...prevTpl,
                breedName: selectedBreedLabel,
                breed: selectedBreedLabel,
                backgrounds: {
                  ...prevBgs,
                  [tier]: {
                    ...(prevBgs[tier] || {}),
                    [format]: url,
                  },
                },
              },
            },
          });
        }
      } else {
        if (onUpdateConfigPatch) {
          onUpdateConfigPatch({
            tierBackgrounds: {
              ...(tierBackgrounds || {}),
              [tier]: {
                ...(tierBackgrounds?.[tier] || {}),
                [format]: url,
              },
            },
          });
        }
        // Keep legacy fields synced for ORO global baseline
        if (tier === 'ORO') {
          if (format === 'front') onCertBackgroundChange(url);
          if (format === 'back' && onCertBackBackgroundChange) onCertBackBackgroundChange(url);
          if (format === 'pvc') onPvcBackgroundChange(url);
          if (format === 'litter' && onLitterBackgroundChange) onLitterBackgroundChange(url);
        }
      }

      showToast(`Fondo ${tier} (${format.toUpperCase()}) actualizado para ${selectedBreedLabel}.`);
    } catch (err) {
      console.error('Error uploading background:', err);
      showToast('Error al subir el fondo. Intenta con PNG o JPG.');
    } finally {
      setUploadingTarget(null);
    }
  };

  const handleClearFormatBackground = (tier: DocumentTier, format: DocumentFormatKind) => {
    if (!isAdmin) return;
    if (selectedBreedKey !== 'GLOBAL') {
      const prevTpl = breedTemplates?.[selectedBreedKey];
      if (!prevTpl || !onUpdateConfigPatch) return;
      onUpdateConfigPatch({
        breedTemplates: {
          ...(breedTemplates || {}),
          [selectedBreedKey]: {
            ...prevTpl,
            backgrounds: {
              ...(prevTpl.backgrounds || {}),
              [tier]: {
                ...(prevTpl.backgrounds?.[tier] || {}),
                [format]: '',
              },
            },
          },
        },
      });
    } else {
      if (onUpdateConfigPatch) {
        onUpdateConfigPatch({
          tierBackgrounds: {
            ...(tierBackgrounds || {}),
            [tier]: {
              ...(tierBackgrounds?.[tier] || {}),
              [format]: '',
            },
          },
        });
      }
      if (tier === 'ORO') {
        if (format === 'front') onCertBackgroundChange('');
        if (format === 'back' && onCertBackBackgroundChange) onCertBackBackgroundChange('');
        if (format === 'pvc') onPvcBackgroundChange('');
        if (format === 'litter' && onLitterBackgroundChange) onLitterBackgroundChange('');
      }
    }
    showToast(`Fondo ${tier} (${format.toUpperCase()}) restaurado a diseño automático.`);
  };

  const handleUploadCustomLogo = async (file: File) => {
    if (!isAdmin) return;
    setUploadingTarget('logo');
    try {
      const url = await uploadCmsImage(file);
      onUpdateConfigPatch?.({ siteLogoUrl: url });
      showToast('Logo oficial actualizado en el estudio y documentos.');
    } catch (err) {
      console.error(err);
      showToast('No se pudo subir el logo.');
    } finally {
      setUploadingTarget(null);
    }
  };

  const handleCopyGlobalToBreed = () => {
    if (selectedBreedKey === 'GLOBAL' || !onUpdateConfigPatch) return;
    onUpdateConfigPatch({
      breedTemplates: {
        ...(breedTemplates || {}),
        [selectedBreedKey]: {
          breedName: selectedBreedLabel,
          breed: selectedBreedLabel,
          backgrounds: {
            ORO: { ...(tierBackgrounds?.ORO || {}) },
            PLATA: { ...(tierBackgrounds?.PLATA || {}) },
            BRONCE: { ...(tierBackgrounds?.BRONCE || {}) },
          },
          offsets: { ...offsets },
        },
      },
    });
    showToast(`Plantilla global copiada a ${selectedBreedLabel}.`);
  };

  const handleResetBreedOffsets = () => {
    commitOffsets({ ...DEFAULT_CERTIFICATE_OFFSETS });
    setShowResetConfirm(false);
    showToast(`Coordenadas restauradas para ${selectedBreedLabel}.`);
  };

  // High-DPI Exports (PNG & PDF 300 DPI)
  const handleExportPng = async () => {
    setIsExporting(true);
    try {
      const targetId =
        viewMode === 'front' || viewMode === 'both'
          ? 'designer-artboard-front'
          : viewMode === 'back'
          ? 'designer-artboard-back'
          : viewMode === 'pvc'
          ? 'designer-artboard-pvc'
          : viewMode === 'litter'
          ? 'designer-artboard-litter'
          : 'designer-artboard-permanente';

      const canvas = await captureArtboardCanvas(targetId, {
        scale: 2.5,
        transparent: isTransparentLayer,
        backgroundColor: isTransparentLayer ? null : '#FFFFFF',
      });
      downloadCanvasAsPng(canvas, `INBR-${viewMode.toUpperCase()}-${currentDog.regNumber}`);
      if (viewMode === 'both') {
        const backCanvas = await captureArtboardCanvas('designer-artboard-back', {
          scale: 2.5,
          transparent: isTransparentLayer,
          backgroundColor: isTransparentLayer ? null : '#FFFFFF',
        });
        downloadCanvasAsPng(backCanvas, `INBR-GENOGRAMA-${currentDog.regNumber}`);
      }
      showToast('PNG HD (300 DPI) exportado correctamente.');
    } catch (err) {
      console.error(err);
      showToast('No se pudo exportar el PNG.');
    } finally {
      setIsExporting(false);
    }
  };

  const handleExportPdf = async () => {
    setIsExporting(true);
    try {
      const opt = {
        scale: 2.5,
        transparent: false,
        backgroundColor: '#FFFFFF',
      };
      const ori = localOrientation === 'horizontal' ? 'landscape' : 'portrait';

      if (viewMode === 'both') {
        const frontC = await captureArtboardCanvas('designer-artboard-front', opt);
        const backC = await captureArtboardCanvas('designer-artboard-back', opt);
        await exportCanvasListToPdf(
          [
            { canvas: frontC, orientation: ori, format: paperSize },
            { canvas: backC, orientation: ori, format: paperSize },
          ],
          `INBR-${currentDog.regNumber}-DOBLE-CARA.pdf`
        );
      } else if (viewMode === 'pvc') {
        const pvcC = await captureArtboardCanvas('designer-artboard-pvc', opt);
        await exportCanvasListToPdf(
          [{ canvas: pvcC, orientation: 'landscape', format: [85.6, 53.98] }],
          `INBR-PVC-${currentDog.regNumber}.pdf`
        );
      } else if (viewMode === 'permanente') {
        const permC = await captureArtboardCanvas('designer-artboard-permanente', opt);
        await exportCanvasListToPdf(
          [{ canvas: permC, orientation: 'portrait', format: paperSize }],
          `INBR-PERMANENTE-${currentDog.regNumber}.pdf`
        );
      } else {
        const targetId =
          viewMode === 'front'
            ? 'designer-artboard-front'
            : viewMode === 'back'
            ? 'designer-artboard-back'
            : 'designer-artboard-litter';
        const singleC = await captureArtboardCanvas(targetId, opt);
        await exportCanvasListToPdf(
          [{ canvas: singleC, orientation: ori, format: paperSize }],
          `INBR-${viewMode.toUpperCase()}-${currentDog.regNumber}.pdf`
        );
      }
      showToast('PDF HD (sin campos encimados) generado.');
    } catch (err) {
      console.error(err);
      showToast('No se pudo generar el PDF.');
    } finally {
      setIsExporting(false);
    }
  };

  const nudgeSelected = (dx: number, dy: number, dSize = 0) => {
    const cur: LayoutOffsetItem = (liveOffsets as any)[selectedField] || { x: 0, y: 0, fontSize: 14 };
    const isImg = /logo|photo|qr|seal/i.test(selectedField);
    const nextItem: LayoutOffsetItem = {
      ...cur,
      x: (cur.x || 0) + dx,
      y: (cur.y || 0) + dy,
    };
    if (dSize !== 0) {
      if (isImg) {
        const nextW = Math.max(40, Math.min(340, (cur.width || 110) + dSize * 6));
        nextItem.width = nextW;
        nextItem.height = nextW;
      } else {
        nextItem.fontSize = Math.max(8, Math.min(64, (cur.fontSize || 14) + dSize));
      }
    }
    const next = { ...liveOffsets, [selectedField]: nextItem };
    commitOffsets(next);
  };

  const toggleSelectedHidden = () => {
    const cur: LayoutOffsetItem = (liveOffsets as any)[selectedField] || { x: 0, y: 0, fontSize: 14 };
    const next = {
      ...liveOffsets,
      [selectedField]: { ...cur, hidden: !cur.hidden },
    };
    commitOffsets(next);
  };

  const selectedItem: LayoutOffsetItem = (liveOffsets as any)[selectedField] || { x: 0, y: 0, fontSize: 14 };
  const selectedMeta = FIELD_CATALOG.find((f) => f.key === selectedField);
  const currentPalette = TIER_THEMES[effectiveTier];

  const certDims = getCertArtboardDims(localOrientation);
  const permDims = getCertArtboardDims('vertical');

  return (
    <div className="space-y-6">
      {/* HEADER BAR */}
      <div className="rounded-3xl bg-white border border-slate-200 p-5 sm:p-6 shadow-sm space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <div className="flex items-center gap-2 text-amber-600 text-xs font-black uppercase tracking-widest mb-1">
              <Crown className="w-4 h-4" /> Estudio Maestro de Formatos por Raza y Nivel
            </div>
            <h3 className="text-xl sm:text-2xl font-black text-slate-900 tracking-tight">
              Editor Visual INBR (Certificados, Genogramas, Credenciales PVC y Permanente)
            </h3>
            <p className="text-xs sm:text-sm text-slate-500 mt-0.5">
              Personaliza los fondos metálicos (Oro, Plata, Bronce), sube plantillas exclusivas para cada raza y mueve cualquier campo con precisión de 1px.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {feedback && (
              <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-emerald-50 border border-emerald-200 text-emerald-700 text-xs font-bold">
                <CheckCircle2 className="w-3.5 h-3.5" />
                {feedback}
              </span>
            )}

            <button
              type="button"
              onClick={() => setShowMatrixPanel((p) => !p)}
              className={`px-3.5 py-2 rounded-xl text-xs font-black border flex items-center gap-1.5 transition ${
                showMatrixPanel
                  ? 'bg-amber-50 border-amber-300 text-amber-800'
                  : 'bg-slate-50 border-slate-200 text-slate-700 hover:bg-slate-100'
              }`}
            >
              <Grid className="w-4 h-4" />
              {showMatrixPanel ? 'Ocultar Matriz 15 Fondos' : 'Ver Matriz de Fondos'}
            </button>

            {onSaveToSupabase && (
              <button
                type="button"
                disabled={isSavingRemote}
                onClick={async () => {
                  setIsSavingRemote(true);
                  try {
                    await onSaveToSupabase();
                    showToast('Plantillas y coordenadas guardadas en Supabase.');
                  } finally {
                    setIsSavingRemote(false);
                  }
                }}
                className="px-4 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-black flex items-center gap-1.5 shadow-sm disabled:opacity-50"
              >
                {isSavingRemote ? <Loader2 className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4 text-amber-400" />}
                Guardar Todo
              </button>
            )}
          </div>
        </div>

        {/* CONTROL STRIP: DOG, BREED, TIER */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-3 pt-2 border-t border-slate-100">
          {/* 1. EJEMPLAR PREVIEW */}
          <div className="p-3 rounded-2xl bg-slate-50 border border-slate-200">
            <label className="block text-[10px] font-black uppercase tracking-wider text-slate-500 mb-1.5">
              Ejemplar de Prueba
            </label>
            <div className="flex gap-2">
              <select
                value={currentDog.regNumber}
                onChange={(e) => setSelectedDogReg(e.target.value)}
                className="flex-1 bg-white border border-slate-300 rounded-xl px-3 py-2 text-xs font-bold text-slate-800"
              >
                {availableDogs.map((d) => (
                  <option key={d.regNumber} value={d.regNumber}>
                    {d.name} ({d.regNumber} — {d.breed})
                  </option>
                ))}
              </select>
              <button
                type="button"
                onClick={() => {
                  setSelectedDogReg(SASHA_SPECIMEN_PRESET.regNumber);
                  setSelectedTierMode('ORO');
                  showToast('Ejemplar SASHA (B10343) cargado.');
                }}
                className="px-2.5 py-2 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 text-[11px] font-black whitespace-nowrap"
                title="Cargar ejemplo oficial SASHA (B10343)"
              >
                SASHA
              </button>
            </div>
          </div>

          {/* 2. RAZA TARGET */}
          <div className="p-3 rounded-2xl bg-slate-50 border border-slate-200">
            <div className="flex items-center justify-between mb-1.5">
              <label className="text-[10px] font-black uppercase tracking-wider text-slate-500">
                Configurar Para Raza
              </label>
              {selectedBreedKey !== 'GLOBAL' && (
                <button
                  type="button"
                  onClick={handleCopyGlobalToBreed}
                  className="text-[10px] font-bold text-amber-700 hover:text-amber-800 flex items-center gap-1"
                >
                  <Copy className="w-3 h-3" /> Copiar Global
                </button>
              )}
            </div>
            <select
              value={selectedBreedKey}
              onChange={(e) => setSelectedBreedKey(e.target.value)}
              className="w-full bg-white border border-slate-300 rounded-xl px-3 py-2 text-xs font-bold text-slate-800"
            >
              <option value="GLOBAL">🌐 Global (Aplica a todas las razas sin plantilla propia)</option>
              {breedOptions.map((opt) => {
                const hasCustom = Boolean(
                  breedTemplates?.[opt.key]?.offsets ||
                    (breedTemplates?.[opt.key]?.backgrounds &&
                      Object.keys(breedTemplates[opt.key].backgrounds || {}).length > 0)
                );
                return (
                  <option key={opt.key} value={opt.key}>
                    {hasCustom ? '★ ' : ''}{opt.label}
                  </option>
                );
              })}
            </select>
          </div>

          {/* 3. NIVEL (ORO / PLATA / BRONCE) */}
          <div className="p-3 rounded-2xl bg-slate-50 border border-slate-200">
            <div className="flex items-center justify-between mb-1.5">
              <label className="text-[10px] font-black uppercase tracking-wider text-slate-500">
                Nivel y Fondo Automático
              </label>
              <span
                className="text-[10px] font-black uppercase px-2 py-0.5 rounded"
                style={{
                  backgroundColor: currentPalette.cardBg,
                  color: currentPalette.inkPrimary,
                  border: `1px solid ${currentPalette.borderOuter}`,
                }}
              >
                Activo: {effectiveTier}
              </span>
            </div>
            <div className="grid grid-cols-4 gap-1.5">
              <button
                type="button"
                onClick={() => setSelectedTierMode('AUTO')}
                className={`py-1.5 rounded-lg text-[11px] font-black border transition ${
                  selectedTierMode === 'AUTO'
                    ? 'bg-slate-900 text-white border-slate-900'
                    : 'bg-white text-slate-600 border-slate-200'
                }`}
              >
                AUTO
              </button>
              {TIER_LIST.map((t) => {
                const pal = TIER_THEMES[t];
                const active = selectedTierMode === t || (selectedTierMode === 'AUTO' && effectiveTier === t);
                return (
                  <button
                    key={t}
                    type="button"
                    onClick={() => setSelectedTierMode(t)}
                    style={{
                      borderColor: active ? pal.borderOuter : undefined,
                      background: active
                        ? `linear-gradient(135deg, ${pal.accentLight}, ${pal.borderInner})`
                        : undefined,
                      color: active ? '#111827' : undefined,
                    }}
                    className={`py-1.5 rounded-lg text-[11px] font-black border transition ${
                      active ? 'shadow-sm' : 'bg-white text-slate-700 border-slate-200'
                    }`}
                  >
                    {t}
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      </div>

      {/* MATRIZ VISUAL DE LOS 15 FORMATOS DE FONDO (3 NIVELES x 5 DOCUMENTOS) */}
      {showMatrixPanel && (
        <div className="rounded-3xl bg-white border border-slate-200 p-5 shadow-sm space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h4 className="text-sm font-black text-slate-900 uppercase tracking-wider flex items-center gap-2">
                <Layers className="w-4 h-4 text-amber-600" />
                Matriz Completa de Fondos — {selectedBreedLabel}
              </h4>
              <p className="text-xs text-slate-500">
                Cada nivel (Oro, Plata, Bronce) cambia su fondo metálico automáticamente o usa la plantilla personalizada que subas aquí.
              </p>
            </div>
            <label className="inline-flex items-center gap-2 px-3 py-1.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-800 text-xs font-bold cursor-pointer">
              <ImageIcon className="w-3.5 h-3.5 text-amber-600" />
              {uploadingTarget === 'logo' ? 'Subiendo Logo...' : 'Cambiar Logo INBR'}
              <input
                type="file"
                accept="image/*"
                className="hidden"
                onChange={(e) => {
                  const file = e.target.files?.[0];
                  if (file) handleUploadCustomLogo(file);
                }}
              />
            </label>
          </div>

          <div className="space-y-3">
            {TIER_LIST.map((tier) => {
              const pal = TIER_THEMES[tier];
              return (
                <div
                  key={tier}
                  className="rounded-2xl border p-3"
                  style={{ borderColor: pal.borderInner, backgroundColor: '#FAFAFA' }}
                >
                  <div className="flex items-center justify-between mb-2.5">
                    <div className="flex items-center gap-2">
                      <span
                        className="w-3.5 h-3.5 rounded-full border"
                        style={{
                          background: `linear-gradient(135deg, ${pal.accentLight}, ${pal.borderInner})`,
                          borderColor: pal.borderOuter,
                        }}
                      />
                      <span className="text-xs font-black uppercase tracking-wider text-slate-800">
                        Nivel {tier} ({tier === 'ORO' ? 'Dorado' : tier === 'PLATA' ? 'Plateado' : 'Cobrizo / Bronce'})
                      </span>
                    </div>
                  </div>

                  <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-2.5">
                    {FORMAT_CARDS.map((fmt) => {
                      const slot = getBackgroundForSlot(selectedBreedKey, tier, fmt.kind);
                      const tag = `${selectedBreedKey}-${tier}-${fmt.kind}`;
                      const isUploadingThis = uploadingTarget === tag;
                      const isCurrentlyFocused =
                        effectiveTier === tier &&
                        (viewMode === fmt.kind || (viewMode === 'both' && (fmt.kind === 'front' || fmt.kind === 'back')));

                      return (
                        <div
                          key={fmt.kind}
                          className={`rounded-xl border p-2 flex flex-col justify-between gap-2 bg-white transition ${
                            isCurrentlyFocused ? 'ring-2 ring-amber-500 border-amber-400' : 'border-slate-200'
                          }`}
                        >
                          <button
                            type="button"
                            onClick={() => {
                              setSelectedTierMode(tier);
                              setViewMode(fmt.kind);
                            }}
                            className="text-left group"
                          >
                            <div
                              className="h-16 rounded-lg border overflow-hidden relative flex items-center justify-center mb-1.5"
                              style={{
                                borderColor: pal.borderInner,
                                background: slot.url
                                  ? '#FFFFFF'
                                  : `linear-gradient(135deg, ${pal.paperBgStart}, ${pal.paperBgEnd})`,
                              }}
                            >
                              {slot.url ? (
                                <img
                                  src={slot.url}
                                  alt={fmt.label}
                                  className="w-full h-full object-cover group-hover:scale-105 transition"
                                />
                              ) : (
                                <span
                                  className="text-[10px] font-black uppercase tracking-widest px-2 py-0.5 rounded"
                                  style={{ color: pal.inkPrimary, border: `1px dashed ${pal.borderOuter}` }}
                                >
                                  Auto {tier}
                                </span>
                              )}
                              {slot.source === 'breed' && (
                                <span className="absolute top-1 right-1 bg-amber-500 text-slate-950 text-[8px] font-black px-1.5 py-0.5 rounded">
                                  RAZA
                                </span>
                              )}
                            </div>
                            <p className="text-[11px] font-black text-slate-800 truncate">{fmt.shortLabel}</p>
                            <p className="text-[9px] text-slate-500 truncate">
                              {slot.source === 'breed'
                                ? 'Fondo de esta raza'
                                : slot.source === 'global'
                                ? 'Heredado de Global'
                                : `Vector ${tier}`}
                            </p>
                          </button>

                          <div className="flex items-center gap-1 pt-1 border-t border-slate-100">
                            <label className="flex-1 text-center py-1 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-[10px] font-bold cursor-pointer truncate px-1.5">
                              {isUploadingThis ? 'Subiendo...' : 'Subir'}
                              <input
                                type="file"
                                accept="image/*"
                                className="hidden"
                                onChange={(e) => {
                                  const f = e.target.files?.[0];
                                  if (f) handleUploadFormatBackground(f, tier, fmt.kind);
                                }}
                              />
                            </label>
                            {slot.url && (
                              <button
                                type="button"
                                onClick={() => handleClearFormatBackground(tier, fmt.kind)}
                                title="Restaurar fondo automático"
                                className="p-1 rounded-lg bg-rose-50 hover:bg-rose-100 text-rose-600"
                              >
                                <Trash2 className="w-3 h-3" />
                              </button>
                            )}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* TOOLBAR: FORMAT TABS + OPTIONS + EXPORT */}
      <div className="rounded-2xl bg-slate-900 text-white p-3.5 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-1.5">
          {(
            [
              { id: 'front', label: 'Frente', icon: Award },
              { id: 'back', label: 'Reverso (Genograma)', icon: Sparkles },
              { id: 'both', label: 'Doble Cara', icon: Layers },
              { id: 'pvc', label: 'Credencial PVC', icon: CreditCard },
              { id: 'litter', label: 'Camada', icon: BookOpen },
              { id: 'permanente', label: 'Aplicación Permanente', icon: FileCheck2 },
            ] as const
          ).map((tab) => {
            const Icon = tab.icon;
            const active = viewMode === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setViewMode(tab.id)}
                className={`px-3 py-1.5 rounded-xl text-xs font-black flex items-center gap-1.5 transition ${
                  active
                    ? 'bg-amber-500 text-slate-950 shadow'
                    : 'bg-slate-800 text-slate-300 hover:bg-slate-700'
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                {tab.label}
              </button>
            );
          })}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setIsEditMode((p) => !p)}
            className={`px-3 py-1.5 rounded-xl text-xs font-black flex items-center gap-1.5 transition ${
              isEditMode
                ? 'bg-sky-500 text-white'
                : 'bg-slate-800 text-slate-300 hover:bg-slate-700'
            }`}
          >
            <Move className="w-3.5 h-3.5" />
            {isEditMode ? 'Edición Activa' : 'Solo Vista'}
          </button>

          {(viewMode === 'front' || viewMode === 'back' || viewMode === 'both' || viewMode === 'litter') && (
            <button
              type="button"
              onClick={() => {
                const next = localOrientation === 'horizontal' ? 'vertical' : 'horizontal';
                setLocalOrientation(next);
                onOrientationChange?.(next);
              }}
              className="px-3 py-1.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-bold"
            >
              {localOrientation === 'horizontal' ? 'Horizontal' : 'Vertical'}
            </button>
          )}

          {(viewMode === 'back' || viewMode === 'both') && (
            <button
              type="button"
              onClick={() => setForceShow4G((p) => !p)}
              className={`px-3 py-1.5 rounded-xl text-xs font-bold ${
                forceShow4G ? 'bg-indigo-500 text-white' : 'bg-slate-800 text-slate-300'
              }`}
            >
              {forceShow4G ? '4 Gen' : '3 Gen'}
            </button>
          )}

          <button
            type="button"
            onClick={() => {
              const next = !isTransparentLayer;
              setIsTransparentLayer(next);
              onCleanBackgroundModeChange?.(next);
            }}
            className={`px-3 py-1.5 rounded-xl text-xs font-bold ${
              isTransparentLayer ? 'bg-emerald-500 text-slate-950' : 'bg-slate-800 text-slate-300'
            }`}
            title="Oculta el fondo para imprimir solo los datos sobre papel pre-impreso"
          >
            {isTransparentLayer ? 'Solo Datos' : 'Con Fondo'}
          </button>

          <button
            type="button"
            onClick={() => onShowPhotoChange?.(!showPhoto)}
            className={`px-3 py-1.5 rounded-xl text-xs font-bold ${
              showPhoto ? 'bg-amber-400 text-slate-950' : 'bg-slate-800 text-slate-300'
            }`}
          >
            {showPhoto ? 'Con Foto' : 'Sin Foto'}
          </button>

          <select
            value={paperSize}
            onChange={(e) => setPaperSize(e.target.value as 'letter' | 'a4')}
            className="bg-slate-800 text-slate-200 rounded-xl px-2.5 py-1.5 text-xs font-bold border border-slate-700"
          >
            <option value="letter">Carta</option>
            <option value="a4">A4</option>
          </select>

          <button
            type="button"
            disabled={isExporting}
            onClick={handleExportPng}
            className="px-3 py-1.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-white text-xs font-bold flex items-center gap-1 disabled:opacity-50"
          >
            <FileDown className="w-3.5 h-3.5 text-sky-400" />
            PNG
          </button>

          <button
            type="button"
            disabled={isExporting}
            onClick={handleExportPdf}
            className="px-3.5 py-1.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 text-xs font-black flex items-center gap-1.5 disabled:opacity-50"
          >
            {isExporting ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <FileDown className="w-3.5 h-3.5" />}
            PDF 300 DPI
          </button>
        </div>
      </div>

      {/* MAIN STUDIO: INSPECTOR + SCALED ARTBOARD */}
      <div className="flex flex-col xl:flex-row gap-5 items-start">
        {/* LEFT INSPECTOR SIDEBAR */}
        <div className="w-full xl:w-[310px] shrink-0 rounded-3xl bg-white border border-slate-200 p-4 shadow-sm space-y-4">
          <div className="flex items-center justify-between border-b border-slate-100 pb-3">
            <div className="flex items-center gap-2">
              <Crosshair className="w-4 h-4 text-sky-600" />
              <h4 className="text-xs font-black uppercase tracking-wider text-slate-800">
                Control de Campo
              </h4>
            </div>
            <span className="text-[10px] font-bold text-slate-400">{selectedBreedLabel}</span>
          </div>

          <div className="p-3 rounded-2xl bg-sky-50 border border-sky-200 space-y-3">
            <div className="flex items-center justify-between">
              <span className="text-xs font-black text-sky-900">
                {selectedMeta?.label || selectedField}
              </span>
              <button
                type="button"
                onClick={toggleSelectedHidden}
                className="text-[10px] font-bold px-2 py-0.5 rounded bg-white border border-sky-200 text-sky-800 flex items-center gap-1"
              >
                {selectedItem.hidden ? <EyeOff className="w-3 h-3" /> : <Eye className="w-3 h-3" />}
                {selectedItem.hidden ? 'Oculto' : 'Visible'}
              </button>
            </div>

            <div className="grid grid-cols-3 gap-1.5 text-center font-mono text-[11px]">
              <div className="bg-white rounded-lg p-1.5 border border-sky-100">
                <div className="text-[9px] text-slate-400">X</div>
                <div className="font-bold text-slate-800">{selectedItem.x || 0}px</div>
              </div>
              <div className="bg-white rounded-lg p-1.5 border border-sky-100">
                <div className="text-[9px] text-slate-400">Y</div>
                <div className="font-bold text-slate-800">{selectedItem.y || 0}px</div>
              </div>
              <div className="bg-white rounded-lg p-1.5 border border-sky-100">
                <div className="text-[9px] text-slate-400">
                  {selectedMeta?.isImage ? 'ANCHO' : 'FUENTE'}
                </div>
                <div className="font-bold text-slate-800">
                  {selectedMeta?.isImage ? `${selectedItem.width || 110}px` : `${selectedItem.fontSize || 14}px`}
                </div>
              </div>
            </div>

            {/* D-PAD */}
            <div className="flex items-center justify-center gap-2 pt-1">
              <div className="grid grid-cols-3 gap-1">
                <div />
                <button
                  type="button"
                  onClick={() => nudgeSelected(0, -3)}
                  className="p-2 rounded-lg bg-white hover:bg-sky-100 border border-sky-200"
                  title="Subir 3px"
                >
                  <ArrowUp className="w-3.5 h-3.5 text-slate-700" />
                </button>
                <div />
                <button
                  type="button"
                  onClick={() => nudgeSelected(-3, 0)}
                  className="p-2 rounded-lg bg-white hover:bg-sky-100 border border-sky-200"
                  title="Izquierda 3px"
                >
                  <ArrowLeft className="w-3.5 h-3.5 text-slate-700" />
                </button>
                <button
                  type="button"
                  onClick={() =>
                    commitOffsets({
                      ...liveOffsets,
                      [selectedField]: { ...selectedItem, x: 0, y: 0 },
                    })
                  }
                  className="p-2 rounded-lg bg-white hover:bg-amber-100 border border-sky-200 text-[9px] font-black text-amber-700"
                  title="Centrar (0,0)"
                >
                  0,0
                </button>
                <button
                  type="button"
                  onClick={() => nudgeSelected(3, 0)}
                  className="p-2 rounded-lg bg-white hover:bg-sky-100 border border-sky-200"
                  title="Derecha 3px"
                >
                  <ArrowRight className="w-3.5 h-3.5 text-slate-700" />
                </button>
                <div />
                <button
                  type="button"
                  onClick={() => nudgeSelected(0, 3)}
                  className="p-2 rounded-lg bg-white hover:bg-sky-100 border border-sky-200"
                  title="Bajar 3px"
                >
                  <ArrowDown className="w-3.5 h-3.5 text-slate-700" />
                </button>
                <div />
              </div>

              <div className="flex flex-col gap-1.5">
                <button
                  type="button"
                  onClick={() => nudgeSelected(0, 0, 1)}
                  className="px-3 py-1.5 rounded-lg bg-white hover:bg-sky-100 border border-sky-200 text-xs font-black text-slate-800"
                >
                  A+ Más Grande
                </button>
                <button
                  type="button"
                  onClick={() => nudgeSelected(0, 0, -1)}
                  className="px-3 py-1.5 rounded-lg bg-white hover:bg-sky-100 border border-sky-200 text-xs font-black text-slate-800"
                >
                  A- Más Chico
                </button>
              </div>
            </div>
          </div>

          {/* QUICK FIELD PICKER */}
          <div>
            <div className="flex items-center gap-1.5 text-[10px] font-black uppercase tracking-wider text-slate-500 mb-2">
              <SlidersHorizontal className="w-3 h-3" /> Seleccionar Campo
            </div>
            <div className="max-h-60 overflow-y-auto space-y-1 pr-1">
              {FIELD_CATALOG.filter((f) => {
                if (viewMode === 'front') return f.group === 'front';
                if (viewMode === 'back') return f.group === 'back';
                if (viewMode === 'pvc') return f.group === 'pvc';
                if (viewMode === 'both') return f.group === 'front' || f.group === 'back';
                return f.group === 'front';
              }).map((f) => {
                const isSel = selectedField === f.key;
                const item = (liveOffsets as any)[f.key];
                return (
                  <button
                    key={f.key}
                    type="button"
                    onClick={() => setSelectedField(f.key)}
                    className={`w-full flex items-center justify-between px-2.5 py-1.5 rounded-lg text-xs font-bold transition ${
                      isSel
                        ? 'bg-slate-900 text-white'
                        : 'bg-slate-50 hover:bg-slate-100 text-slate-700'
                    }`}
                  >
                    <span className="truncate">{f.label}</span>
                    <span className={`font-mono text-[10px] ${isSel ? 'text-amber-400' : 'text-slate-400'}`}>
                      {item?.x || 0},{item?.y || 0}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* INLINE RESET CONFIRM (NO window.confirm) */}
          <div className="pt-2 border-t border-slate-100">
            {!showResetConfirm ? (
              <button
                type="button"
                onClick={() => setShowResetConfirm(true)}
                className="w-full py-2 rounded-xl bg-rose-50 hover:bg-rose-100 text-rose-700 text-xs font-black flex items-center justify-center gap-1.5"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                Restaurar Coordenadas Default
              </button>
            ) : (
              <div className="p-2.5 rounded-xl bg-rose-50 border border-rose-200 space-y-2">
                <p className="text-[11px] font-bold text-rose-900 text-center">
                  ¿Restaurar posiciones de {selectedBreedLabel}?
                </p>
                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={handleResetBreedOffsets}
                    className="flex-1 py-1.5 rounded-lg bg-rose-600 text-white text-xs font-black"
                  >
                    Confirmar
                  </button>
                  <button
                    type="button"
                    onClick={() => setShowResetConfirm(false)}
                    className="flex-1 py-1.5 rounded-lg bg-white border border-slate-300 text-slate-700 text-xs font-bold"
                  >
                    Cancelar
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>

        {/* RIGHT ARTBOARD CANVAS AREA */}
        <div className="flex-1 w-full rounded-3xl bg-slate-950 p-4 sm:p-6 border border-slate-800 space-y-6">
          {(viewMode === 'front' || viewMode === 'both') && (
            <div className="space-y-2">
              {viewMode === 'both' && (
                <p className="text-[11px] font-black uppercase tracking-widest text-amber-400">
                  Cara 1 — Certificado Oficial ({effectiveTier})
                </p>
              )}
              <ScaledArtboardFrame width={certDims.width} height={certDims.height}>
                <FrontCertificateArtboard
                  id="designer-artboard-front"
                  dog={currentDog}
                  pedigree={pedigree}
                  tier={effectiveTier}
                  orientation={localOrientation}
                  backgroundUrl={frontBg}
                  logoUrl={siteLogoUrl}
                  showPhoto={showPhoto}
                  transparentLayer={isTransparentLayer}
                  offsets={liveOffsets}
                  isEditMode={isEditMode}
                  selectedField={selectedField}
                  onSelectField={setSelectedField}
                  onFieldPointerDown={handleFieldPointerDown}
                  onFieldResizeDown={handleFieldResizeDown}
                />
              </ScaledArtboardFrame>
            </div>
          )}

          {(viewMode === 'back' || viewMode === 'both') && (
            <div className="space-y-2">
              {viewMode === 'both' && (
                <p className="text-[11px] font-black uppercase tracking-widest text-amber-400">
                  Cara 2 — Genograma Genealogía ({forceShow4G ? '4 Generaciones' : '3 Generaciones'})
                </p>
              )}
              <ScaledArtboardFrame width={certDims.width} height={certDims.height}>
                <BackGenogramArtboard
                  id="designer-artboard-back"
                  dog={currentDog}
                  pedigree={pedigree}
                  tier={effectiveTier}
                  orientation={localOrientation}
                  backgroundUrl={backBg}
                  logoUrl={siteLogoUrl}
                  transparentLayer={isTransparentLayer}
                  forceShow4G={forceShow4G}
                  offsets={liveOffsets}
                  isEditMode={isEditMode}
                  selectedField={selectedField}
                  onSelectField={setSelectedField}
                  onFieldPointerDown={handleFieldPointerDown}
                  onFieldResizeDown={handleFieldResizeDown}
                />
              </ScaledArtboardFrame>
            </div>
          )}

          {viewMode === 'pvc' && (
            <div className="max-w-[780px] mx-auto">
              <ScaledArtboardFrame width={PVC_ARTBOARD_DIMS.width} height={PVC_ARTBOARD_DIMS.height}>
                <PvcCredentialArtboard
                  id="designer-artboard-pvc"
                  dog={currentDog}
                  tier={effectiveTier}
                  backgroundUrl={pvcBg}
                  logoUrl={siteLogoUrl}
                  transparentLayer={isTransparentLayer}
                  offsets={liveOffsets}
                  isEditMode={isEditMode}
                  selectedField={selectedField}
                  onSelectField={setSelectedField}
                  onFieldPointerDown={handleFieldPointerDown}
                  onFieldResizeDown={handleFieldResizeDown}
                />
              </ScaledArtboardFrame>
            </div>
          )}

          {viewMode === 'litter' && (
            <ScaledArtboardFrame width={certDims.width} height={certDims.height}>
              <LitterCertificateArtboard
                id="designer-artboard-litter"
                dog={currentDog}
                pedigree={pedigree}
                tier={effectiveTier}
                orientation={localOrientation}
                backgroundUrl={litterBg}
                logoUrl={siteLogoUrl}
                transparentLayer={isTransparentLayer}
                offsets={liveOffsets}
                isEditMode={isEditMode}
                selectedField={selectedField}
                onSelectField={setSelectedField}
                onFieldPointerDown={handleFieldPointerDown}
                onFieldResizeDown={handleFieldResizeDown}
              />
            </ScaledArtboardFrame>
          )}

          {viewMode === 'permanente' && (
            <div className="max-w-[820px] mx-auto">
              <ScaledArtboardFrame width={permDims.width} height={permDims.height}>
                <PermanenteApplicationArtboard
                  id="designer-artboard-permanente"
                  dog={currentDog}
                  pedigree={pedigree}
                  tier={effectiveTier}
                  orientation="vertical"
                  backgroundUrl={permanenteBg}
                  logoUrl={siteLogoUrl}
                  transparentLayer={isTransparentLayer}
                  offsets={liveOffsets}
                  isEditMode={isEditMode}
                  selectedField={selectedField}
                  onSelectField={setSelectedField}
                  onFieldPointerDown={handleFieldPointerDown}
                  onFieldResizeDown={handleFieldResizeDown}
                />
              </ScaledArtboardFrame>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
