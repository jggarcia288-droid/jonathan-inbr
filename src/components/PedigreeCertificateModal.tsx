import React, { useState, useRef, useEffect, useCallback } from 'react';
import { DogRecord } from '../data/registryData';
import { useRegistry } from '../context/RegistryContext';
import { useAuth } from '../hooks/useAuth';
import {
  useDynamicContent,
  uploadCmsImage,
  saveDynamicContentAsync,
  DEFAULT_CERTIFICATE_OFFSETS,
  sanitizeCertificateOffsets,
  CertificateLayoutOffsets,
  DocumentFormatKind,
  BreedDocumentTemplate,
} from '../utils/dynamicContent';
import { buildEightGenPedigree } from '../utils/pedigreeResolver';
import { generatePedigreePdf } from '../utils/pedigreePdfReport';
import { captureArtboardCanvas, exportCanvasListToPdf } from '../utils/highResExport';
import { getMicrochipVerificationUrl } from '../utils/qrCodeGenerator';
import {
  DocumentTier,
  TIER_THEMES,
  resolveDogLevel,
  resolveDocumentBackground,
  resolveBreedOffsets,
  normalizeBreedTemplateKey,
} from '../utils/documentThemes';
import { ScaledArtboardFrame } from './documents/ScaledArtboardFrame';
import {
  FrontCertificateArtboard,
  BackGenogramArtboard,
  PvcCredentialArtboard,
  LitterCertificateArtboard,
  PermanenteApplicationArtboard,
  getCertArtboardDims,
  PVC_ARTBOARD_DIMS,
} from './documents/OfficialDocumentArtboards';
import { InteractivePedigreeTree } from './InteractivePedigreeTree';
import confetti from 'canvas-confetti';
import {
  X,
  Printer,
  ArrowLeft,
  ShieldCheck,
  QrCode,
  FileText,
  Award,
  Layers,
  FileDown,
  Loader2,
  ChevronDown,
  Image as ImageIcon,
  Lock,
  UploadCloud,
  Move,
  RotateCcw,
  Save,
  Baby,
  Trash2,
  Dna,
  CreditCard,
  Crosshair,
  SlidersHorizontal,
  Sparkles,
  FileCheck2,
  Check,
} from 'lucide-react';

interface PedigreeCertificateModalProps {
  dog: DogRecord | null;
  onClose: () => void;
  onOpenAdminPanel?: () => void;
}

type DocumentViewMode = 'front' | 'back' | 'pvc' | 'litter' | 'permanente' | 'both' | 'tree';

export const PedigreeCertificateModal: React.FC<PedigreeCertificateModalProps> = ({
  dog,
  onClose,
  onOpenAdminPanel,
}) => {
  const { allPedigreeDogs } = useRegistry();
  const { user, isAuthenticated } = useAuth();
  const { content, updateContent } = useDynamicContent();

  const [side, setSide] = useState<DocumentViewMode>('front');
  const [tierOverride, setTierOverride] = useState<'AUTO' | DocumentTier>('AUTO');
  const [forceShow4G, setForceShow4G] = useState<boolean>(false);
  const [editScopeBreedOnly, setEditScopeBreedOnly] = useState<boolean>(true);

  const [isExportingPdf, setIsExportingPdf] = useState<boolean>(false);
  const [pdfExportProgress, setPdfExportProgress] = useState<string>('');
  const [pdfMenuOpen, setPdfMenuOpen] = useState<boolean>(false);
  const [showRestrictedModal, setShowRestrictedModal] = useState<boolean>(false);

  // Admin Drag & Drop & Custom Tools state
  const [showCustomTools, setShowCustomTools] = useState<boolean>(false);
  const [isEditMode, setIsEditMode] = useState<boolean>(false);
  const [selectedField, setSelectedField] = useState<string | null>(null);
  const [interactionMode, setInteractionMode] = useState<'drag' | 'resize' | null>(null);
  const [dragStartPos, setDragStartPos] = useState<{ x: number; y: number }>({ x: 0, y: 0 });
  const [dragStartOffset, setDragStartOffset] = useState<{ x: number; y: number; fontSize: number; width: number }>({
    x: 0,
    y: 0,
    fontSize: 14,
    width: 100,
  });
  const [feedback, setFeedback] = useState<string | null>(null);
  const [isUploadingBg, setIsUploadingBg] = useState<boolean>(false);
  const [isSavingToSupabase, setIsSavingToSupabase] = useState<boolean>(false);
  const [supabaseSyncStatus, setSupabaseSyncStatus] = useState<string | null>(null);

  const isMasterAdmin = Boolean(isAuthenticated && user?.role === 'MASTER');
  const canDownloadOrPrint = Boolean(
    isAuthenticated && (user?.role === 'MASTER' || (user?.role === 'REPRESENTATIVE' && user?.canPrint === true))
  );

  const [orientation, setOrientation] = useState<'vertical' | 'horizontal'>(
    content.certificateOrientation || 'vertical'
  );

  useEffect(() => {
    if (content.certificateOrientation) {
      setOrientation(content.certificateOrientation);
    }
  }, [content.certificateOrientation]);

  // Reset tier override cleanly when changing dog
  useEffect(() => {
    setTierOverride('AUTO');
  }, [dog?.regNumber, dog?.name]);

  const showToast = useCallback((msg: string, ms = 3200) => {
    setFeedback(msg);
    setTimeout(() => setFeedback(null), ms);
  }, []);

  const handleOrientationChange = (newOrientation: 'vertical' | 'horizontal') => {
    setOrientation(newOrientation);
    const updated = { ...content, certificateOrientation: newOrientation };
    updateContent(updated);
    saveDynamicContentAsync(updated);
  };

  const showPhoto = content.showPhotoOnCert === true;
  const logoUrl = content.siteLogoUrl || '/logo-inbr.jpg';

  const autoTier: DocumentTier = resolveDogLevel(dog);
  const effectiveTier: DocumentTier = tierOverride === 'AUTO' ? autoTier : tierOverride;
  const activePalette = TIER_THEMES[effectiveTier];
  const breedKey = normalizeBreedTemplateKey(dog?.breed);

  const frontBg = resolveDocumentBackground(content, dog?.breed, effectiveTier, 'front');
  const backBg = resolveDocumentBackground(content, dog?.breed, effectiveTier, 'back');
  const pvcBg = resolveDocumentBackground(content, dog?.breed, effectiveTier, 'pvc');
  const litterBg = resolveDocumentBackground(content, dog?.breed, effectiveTier, 'litter');
  const permanenteBg = resolveDocumentBackground(content, dog?.breed, effectiveTier, 'permanente');

  const baseResolvedOffsets = sanitizeCertificateOffsets(
    resolveBreedOffsets(content, dog?.breed),
    Boolean(frontBg),
    Boolean(backBg)
  );
  const [liveOffsets, setLiveOffsets] = useState<CertificateLayoutOffsets>(baseResolvedOffsets);
  const latestOffsetsRef = useRef<CertificateLayoutOffsets>(baseResolvedOffsets);

  useEffect(() => {
    const clean = sanitizeCertificateOffsets(
      resolveBreedOffsets(content, dog?.breed),
      Boolean(frontBg),
      Boolean(backBg)
    );
    latestOffsetsRef.current = clean;
    setLiveOffsets(clean);
  }, [content.certificateOffsets, content.breedTemplates, dog?.breed, frontBg, backBg]);

  const applyOffsetsUpdate = useCallback(
    async (newOffsets: CertificateLayoutOffsets, saveRemote = false) => {
      latestOffsetsRef.current = newOffsets;
      setLiveOffsets(newOffsets);

      let updatedContent = { ...content };
      if (editScopeBreedOnly && breedKey !== 'GLOBAL') {
        const prevTemplates = updatedContent.breedTemplates || {};
        const resolvedName = dog?.breed || prevTemplates[breedKey]?.breedName || prevTemplates[breedKey]?.breed || breedKey;
        const prevBreed: BreedDocumentTemplate = prevTemplates[breedKey] || { breedName: resolvedName, breed: resolvedName };
        updatedContent = {
          ...updatedContent,
          breedTemplates: {
            ...prevTemplates,
            [breedKey]: {
              ...prevBreed,
              breedName: resolvedName,
              breed: resolvedName,
              offsets: newOffsets,
            },
          },
        };
      } else {
        updatedContent = {
          ...updatedContent,
          certificateOffsets: newOffsets,
        };
      }

      updateContent(updatedContent);
      if (saveRemote && isMasterAdmin) {
        setIsSavingToSupabase(true);
        setSupabaseSyncStatus('Guardando...');
        try {
          await saveDynamicContentAsync(updatedContent);
          setSupabaseSyncStatus(
            editScopeBreedOnly && breedKey !== 'GLOBAL'
              ? `✓ Guardado para ${dog?.breed || breedKey}`
              : '✓ Guardado en Supabase'
          );
          setTimeout(() => setSupabaseSyncStatus(null), 2800);
        } catch (err) {
          console.warn('Error saving coordinates to Supabase:', err);
          setSupabaseSyncStatus('Error al guardar');
        } finally {
          setIsSavingToSupabase(false);
        }
      }
    },
    [content, updateContent, editScopeBreedOnly, breedKey, dog?.breed, isMasterAdmin]
  );

  // Smooth drag/resize pointer tracking
  useEffect(() => {
    if (!interactionMode || !selectedField) return;

    const handlePointerMove = (e: PointerEvent | MouseEvent) => {
      const dx = Math.round(e.clientX - dragStartPos.x);
      const dy = Math.round(e.clientY - dragStartPos.y);
      const current = (latestOffsetsRef.current as any)[selectedField] || { x: 0, y: 0, fontSize: 14 };

      if (interactionMode === 'drag') {
        const updated: CertificateLayoutOffsets = {
          ...latestOffsetsRef.current,
          [selectedField]: {
            ...current,
            x: dragStartOffset.x + dx,
            y: dragStartOffset.y + dy,
          },
        };
        latestOffsetsRef.current = updated;
        setLiveOffsets(updated);
      } else if (interactionMode === 'resize') {
        const isImageKey = /logo|photo|qr|seal/i.test(selectedField);
        if (isImageKey) {
          const delta = Math.round((dx + dy) / 2);
          const newWidth = Math.max(40, Math.min(320, dragStartOffset.width + delta));
          const updated: CertificateLayoutOffsets = {
            ...latestOffsetsRef.current,
            [selectedField]: {
              ...current,
              width: newWidth,
              height: newWidth,
            },
          };
          latestOffsetsRef.current = updated;
          setLiveOffsets(updated);
        } else {
          const newFont = Math.max(8, Math.min(64, Math.round(dragStartOffset.fontSize + dy / 3)));
          const updated: CertificateLayoutOffsets = {
            ...latestOffsetsRef.current,
            [selectedField]: {
              ...current,
              fontSize: newFont,
            },
          };
          latestOffsetsRef.current = updated;
          setLiveOffsets(updated);
        }
      }
    };

    const handlePointerUp = async () => {
      setInteractionMode(null);
      await applyOffsetsUpdate(latestOffsetsRef.current, true);
    };

    window.addEventListener('pointermove', handlePointerMove);
    window.addEventListener('pointerup', handlePointerUp);
    return () => {
      window.removeEventListener('pointermove', handlePointerMove);
      window.removeEventListener('pointerup', handlePointerUp);
    };
  }, [interactionMode, selectedField, dragStartPos, dragStartOffset, applyOffsetsUpdate]);

  // Arrow keys fine nudge
  useEffect(() => {
    if (!isEditMode || !selectedField) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (['INPUT', 'TEXTAREA', 'SELECT'].includes((e.target as HTMLElement)?.tagName)) return;
      const step = e.shiftKey ? 10 : 1;
      let dx = 0;
      let dy = 0;
      if (e.key === 'ArrowLeft') dx = -step;
      else if (e.key === 'ArrowRight') dx = step;
      else if (e.key === 'ArrowUp') dy = -step;
      else if (e.key === 'ArrowDown') dy = step;
      else return;

      e.preventDefault();
      const current = (latestOffsetsRef.current as any)[selectedField] || { x: 0, y: 0, fontSize: 14 };
      const updated: CertificateLayoutOffsets = {
        ...latestOffsetsRef.current,
        [selectedField]: {
          ...current,
          x: (current.x || 0) + dx,
          y: (current.y || 0) + dy,
        },
      };
      applyOffsetsUpdate(updated, true);
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isEditMode, selectedField, applyOffsetsUpdate]);

  const pedigree = dog ? buildEightGenPedigree(dog, allPedigreeDogs) : null;
  if (!dog || !pedigree) return null;

  const handleFieldPointerDown = (fieldKey: string, e: React.PointerEvent) => {
    if (!isMasterAdmin || !isEditMode) return;
    setSelectedField(fieldKey);
    setInteractionMode('drag');
    setDragStartPos({ x: e.clientX, y: e.clientY });
    const f = (latestOffsetsRef.current as any)[fieldKey] || { x: 0, y: 0, fontSize: 14, width: 100 };
    setDragStartOffset({
      x: f.x || 0,
      y: f.y || 0,
      fontSize: f.fontSize || 14,
      width: f.width || 100,
    });
  };

  const handleFieldResizeDown = (fieldKey: string, e: React.PointerEvent) => {
    if (!isMasterAdmin || !isEditMode) return;
    setSelectedField(fieldKey);
    setInteractionMode('resize');
    setDragStartPos({ x: e.clientX, y: e.clientY });
    const f = (latestOffsetsRef.current as any)[fieldKey] || { x: 0, y: 0, fontSize: 14, width: 100 };
    setDragStartOffset({
      x: f.x || 0,
      y: f.y || 0,
      fontSize: f.fontSize || 14,
      width: f.width || 100,
    });
  };

  const handleRecoverLogo = async () => {
    const updated: CertificateLayoutOffsets = {
      ...latestOffsetsRef.current,
      logoOffset: { x: 0, y: 0, fontSize: 14, width: 112, height: 112, hidden: false },
    };
    setSelectedField('logoOffset');
    await applyOffsetsUpdate(updated, true);
    showToast('Logotipo INBR centrado');
  };

  const handleResetAllOffsets = async () => {
    if (!isMasterAdmin) return;
    await applyOffsetsUpdate(DEFAULT_CERTIFICATE_OFFSETS, true);
    showToast('Posiciones restablecidas sin encimamientos');
  };

  const handleUploadBgFile = async (file: File, target: DocumentFormatKind) => {
    if (!isMasterAdmin) return;
    setIsUploadingBg(true);
    try {
      const url = await uploadCmsImage(file);
      const updated = { ...content };

      if (editScopeBreedOnly && breedKey !== 'GLOBAL') {
        const prevTemplates = updated.breedTemplates || {};
        const resolvedName = dog.breed || prevTemplates[breedKey]?.breedName || prevTemplates[breedKey]?.breed || breedKey;
        const prevBreed: BreedDocumentTemplate = prevTemplates[breedKey] || { breedName: resolvedName, breed: resolvedName };
        const prevBgs = prevBreed.backgrounds || {};
        const prevTierBgs = prevBgs[effectiveTier] || {};
        updated.breedTemplates = {
          ...prevTemplates,
          [breedKey]: {
            ...prevBreed,
            breedName: resolvedName,
            breed: resolvedName,
            backgrounds: {
              ...prevBgs,
              [effectiveTier]: {
                ...prevTierBgs,
                [target]: url,
              },
            },
          },
        };
      } else {
        const prevTierGroups = updated.tierBackgrounds || {};
        updated.tierBackgrounds = {
          ...prevTierGroups,
          [effectiveTier]: {
            ...(prevTierGroups[effectiveTier] || {}),
            [target]: url,
          },
        };
      }

      updateContent(updated);
      await saveDynamicContentAsync(updated);
      showToast(
        `Fondo ${effectiveTier} (${target.toUpperCase()}) guardado para ${
          editScopeBreedOnly && breedKey !== 'GLOBAL' ? dog.breed : 'Global'
        }`
      );
    } catch (err) {
      console.error(err);
      showToast('No se pudo subir la imagen de fondo.');
    } finally {
      setIsUploadingBg(false);
    }
  };

  const handleRemoveBg = async (target: DocumentFormatKind) => {
    if (!isMasterAdmin) return;
    const updated = { ...content };

    if (editScopeBreedOnly && breedKey !== 'GLOBAL') {
      const prevTemplates = updated.breedTemplates || {};
      const prevBreed = prevTemplates[breedKey];
      if (prevBreed?.backgrounds?.[effectiveTier]) {
        updated.breedTemplates = {
          ...prevTemplates,
          [breedKey]: {
            ...prevBreed,
            backgrounds: {
              ...prevBreed.backgrounds,
              [effectiveTier]: {
                ...prevBreed.backgrounds[effectiveTier],
                [target]: '',
              },
            },
          },
        };
      }
    } else {
      const prevTierGroups = updated.tierBackgrounds || {};
      if (prevTierGroups[effectiveTier]) {
        updated.tierBackgrounds = {
          ...prevTierGroups,
          [effectiveTier]: {
            ...prevTierGroups[effectiveTier],
            [target]: '',
          },
        };
      }
      if (effectiveTier === 'ORO') {
        if (target === 'front') updated.certificateBackgroundUrl = '';
        if (target === 'back') updated.certBackBackgroundUrl = '';
        if (target === 'pvc') updated.pvcBackgroundUrl = '';
        if (target === 'litter') updated.litterBackgroundUrl = '';
      }
    }

    updateContent(updated);
    await saveDynamicContentAsync(updated);
    showToast('Fondo personalizado eliminado (usando acabado metálico automático)');
  };

  const handlePrint = (targetSide: DocumentViewMode = side) => {
    if (!canDownloadOrPrint) {
      setShowRestrictedModal(true);
      return;
    }
    setSide(targetSide);
    setTimeout(() => {
      window.print();
    }, 180);
  };

  const captureCleanArtboard = async (elementId: string): Promise<HTMLCanvasElement> => {
    let el = document.getElementById(elementId);
    if (!el) {
      for (let i = 0; i < 12; i++) {
        await new Promise((r) => setTimeout(r, 100));
        el = document.getElementById(elementId);
        if (el) break;
      }
    }
    if (!el) {
      const fallback = document.createElement('canvas');
      fallback.width = 1120;
      fallback.height = 1584;
      const ctx = fallback.getContext('2d');
      if (ctx) {
        ctx.fillStyle = '#FFFFFF';
        ctx.fillRect(0, 0, fallback.width, fallback.height);
      }
      return fallback;
    }

    return captureArtboardCanvas(elementId, {
      scale: 2.4,
      backgroundColor: '#FFFFFF',
    });
  };

  const handleExportPdf = async (targetMode: DocumentViewMode | 'dossier' = side) => {
    if (!canDownloadOrPrint) {
      setShowRestrictedModal(true);
      return;
    }
    if (isExportingPdf) return;
    setIsExportingPdf(true);
    setPdfMenuOpen(false);
    setPdfExportProgress('Preparando lienzo 1:1 en Ultra Alta Definición (300 DPI)...');

    const originalSide = side;
    const wasEditMode = isEditMode;

    try {
      if (wasEditMode) setIsEditMode(false);
      const effectiveTargetMode: 'front' | 'back' | 'litter' | 'permanente' | 'both' | 'dossier' | 'pvc' =
        targetMode === 'tree' ? 'back' : targetMode;

      const cleanReg = (dog.regNumber || dog.name).replace(/[^a-zA-Z0-9_-]/g, '_');

      if (effectiveTargetMode === 'pvc') {
        setPdfExportProgress('Generando Credencial PVC CR80 (85.6 × 54 mm)...');
        if (side !== 'pvc') {
          setSide('pvc');
          await new Promise((r) => setTimeout(r, 220));
        } else {
          await new Promise((r) => setTimeout(r, 80));
        }
        const canvas = await captureCleanArtboard('printable-pvc');
        await exportCanvasListToPdf(
          [{ canvas, orientation: 'landscape', format: [85.6, 54] }],
          `INBR_Credencial_PVC_${cleanReg}.pdf`,
          {
            title: `Credencial PVC - ${dog.name}`,
            subject: `${dog.breed} • ${dog.regNumber}`,
          }
        );
        confetti({
          particleCount: 45,
          spread: 55,
          origin: { y: 0.6 },
          colors: ['#D4AF37', '#FFE885', '#FFFFFF'],
        });
        return;
      }

      if (effectiveTargetMode === 'permanente') {
        setPdfExportProgress('Generando Aplicación Oficial para el Permanente...');
        if (side !== 'permanente') {
          setSide('permanente');
          await new Promise((r) => setTimeout(r, 220));
        } else {
          await new Promise((r) => setTimeout(r, 80));
        }
        const canvas = await captureCleanArtboard('printable-permanente');
        await exportCanvasListToPdf(
          [{ canvas, orientation: orientation === 'vertical' ? 'portrait' : 'landscape', format: 'a4' }],
          `INBR_Aplicacion_Permanente_${cleanReg}.pdf`,
          {
            title: `Aplicación Permanente - ${dog.name}`,
            subject: `${dog.breed} • ${dog.regNumber}`,
          }
        );
        return;
      }

      if (effectiveTargetMode === 'both' || effectiveTargetMode === 'dossier') {
        if (side !== 'both') {
          setSide('both');
          await new Promise((r) => setTimeout(r, 320));
        } else {
          await new Promise((r) => setTimeout(r, 120));
        }
      } else if (side !== effectiveTargetMode) {
        setSide(effectiveTargetMode);
        await new Promise((r) => setTimeout(r, 220));
      } else {
        await new Promise((r) => setTimeout(r, 80));
      }

      await generatePedigreePdf({
        dog: { ...dog, level: effectiveTier },
        pedigree,
        orientation: orientation === 'vertical' ? 'vertical' : 'horizontal',
        targetMode: effectiveTargetMode,
        captureFrontCanvas: () => captureCleanArtboard('printable-front'),
        captureBackCanvas: () => captureCleanArtboard('printable-back'),
        captureLitterCanvas: () => captureCleanArtboard('printable-litter'),
        onProgress: (status) => setPdfExportProgress(status),
      });

      try {
        confetti({
          particleCount: 65,
          spread: 70,
          origin: { y: 0.6 },
          colors: ['#D4AF37', '#FFE885', '#FFFFFF'],
        });
      } catch {}
    } catch (err) {
      console.error('Error al exportar PDF:', err);
      showToast('No se pudo exportar el PDF completo; intenta de nuevo.');
    } finally {
      setIsExportingPdf(false);
      setPdfExportProgress('');
      setSide(originalSide);
      if (wasEditMode) setIsEditMode(true);
    }
  };

  const handleExportJpg = async (
    targetSide: 'front' | 'back' | 'litter' | 'pvc' | 'permanente' =
      side === 'litter'
        ? 'litter'
        : side === 'back'
        ? 'back'
        : side === 'pvc'
        ? 'pvc'
        : side === 'permanente'
        ? 'permanente'
        : 'front'
  ) => {
    if (!canDownloadOrPrint) {
      setShowRestrictedModal(true);
      return;
    }
    if (isExportingPdf) return;
    setIsExportingPdf(true);
    setPdfMenuOpen(false);
    setPdfExportProgress('Generando imagen PNG/JPG en resolución de imprenta (300 DPI)...');

    const originalSide = side;
    const wasEditMode = isEditMode;

    try {
      if (wasEditMode) setIsEditMode(false);
      if (side !== targetSide && side !== 'both') {
        setSide(targetSide);
        await new Promise((r) => setTimeout(r, 220));
      } else {
        await new Promise((r) => setTimeout(r, 90));
      }

      const elementId =
        targetSide === 'front'
          ? 'printable-front'
          : targetSide === 'back'
          ? 'printable-back'
          : targetSide === 'pvc'
          ? 'printable-pvc'
          : targetSide === 'permanente'
          ? 'printable-permanente'
          : 'printable-litter';

      const canvas = await captureCleanArtboard(elementId);
      const imgData = canvas.toDataURL('image/jpeg', 0.98);
      const cleanReg = (dog.regNumber || dog.name).replace(/[^a-zA-Z0-9_-]/g, '_');
      const filename = `INBR_${targetSide.toUpperCase()}_${cleanReg}.jpg`;

      const downloadLink = document.createElement('a');
      downloadLink.href = imgData;
      downloadLink.download = filename;
      document.body.appendChild(downloadLink);
      downloadLink.click();
      document.body.removeChild(downloadLink);

      try {
        confetti({
          particleCount: 40,
          spread: 50,
          origin: { y: 0.6 },
          colors: ['#D4AF37', '#FFE885', '#FFFFFF'],
        });
      } catch {}
      showToast(`Imagen descargada: ${filename}`);
    } catch (err) {
      console.error('Error al exportar JPG:', err);
      showToast('Error al generar la imagen JPG.');
    } finally {
      setIsExportingPdf(false);
      setPdfExportProgress('');
      setSide(originalSide);
      if (wasEditMode) setIsEditMode(true);
    }
  };

  const certDims = getCertArtboardDims(orientation);
  const currentBgUrlForSide =
    side === 'back'
      ? backBg
      : side === 'pvc'
      ? pvcBg
      : side === 'litter'
      ? litterBg
      : side === 'permanente'
      ? permanenteBg
      : frontBg;
  const activeBgTarget: DocumentFormatKind =
    side === 'back'
      ? 'back'
      : side === 'pvc'
      ? 'pvc'
      : side === 'litter'
      ? 'litter'
      : side === 'permanente'
      ? 'permanente'
      : 'front';

  return (
    <div className="fixed inset-0 z-50 flex items-start justify-center p-2 sm:p-4 bg-black/95 backdrop-blur-md overflow-y-auto animate-fadeIn print:p-0 print:bg-white print:overflow-visible">
      <style>{`
        @media print {
          body {
            background: white !important;
            color: black !important;
            -webkit-print-color-adjust: exact !important;
            print-color-adjust: exact !important;
          }
          .no-print {
            display: none !important;
          }
          .print-full-width {
            width: 100% !important;
            max-width: none !important;
          }
          .page-break-after {
            page-break-after: always !important;
            break-after: page !important;
          }
          ${!canDownloadOrPrint ? `
            .protected-view-only {
              display: none !important;
            }
            .print-locked-notice {
              display: flex !important;
            }
          ` : ''}
        }
      `}</style>

      {/* PDF Export Progress Modal */}
      {isExportingPdf && (
        <div className="fixed inset-0 z-[60] bg-black/90 backdrop-blur-md flex flex-col items-center justify-center p-6 text-center animate-fadeIn no-print">
          <div className="relative w-24 h-24 rounded-full border-2 border-[#D4AF37] p-1 mb-5 bg-[#120F09] flex items-center justify-center shadow-[0_0_50px_rgba(212,175,55,0.7)]">
            <Loader2 className="w-12 h-12 text-[#FFE885] animate-spin" />
          </div>
          <div className="max-w-md space-y-2">
            <span className="text-[10px] uppercase font-mono font-bold tracking-widest text-[#D4AF37] block">
              Exportación HD sin pérdida • 300 DPI
            </span>
            <h3 className="text-xl sm:text-2xl font-black text-white font-serif-luxury tracking-wide">
              Generando Documento Oficial INBR
            </h3>
            <p className="text-xs sm:text-sm text-[#FFE885] font-mono mt-1 animate-pulse">
              {pdfExportProgress}
            </p>
            <div className="mt-4 pt-3 border-t border-[#D4AF37]/30 flex flex-wrap items-center justify-center gap-3 text-[11px] text-neutral-400 font-mono">
              <span className="text-white font-bold">{dog.name}</span>
              <span>•</span>
              <span className="text-[#FFE885]">{dog.regNumber}</span>
              <span>•</span>
              <span className="text-neutral-300">{activePalette.label}</span>
            </div>
          </div>
        </div>
      )}

      {/* Main Modal Window */}
      <div className="relative w-full max-w-7xl bg-[#0D0D0D] border-2 border-[#D4AF37] rounded-3xl shadow-[0_0_60px_rgba(212,175,55,0.4)] overflow-hidden my-4 sm:my-8 flex flex-col print-full-width print:border-none print:shadow-none print:my-0">
        {/* Top Sticky Header */}
        <div className="no-print bg-[#14120D] border-b border-[#D4AF37]/40 sticky top-0 z-30 shadow-md">
          <div className="px-3 py-2.5 sm:px-4 flex flex-wrap items-center justify-between gap-2 border-b border-neutral-800/80">
            <div className="flex items-center gap-2.5 min-w-0">
              <button
                onClick={onClose}
                className="flex items-center gap-1.5 px-3 py-1.5 sm:px-3.5 sm:py-2 rounded-xl text-xs font-black text-[#FFE885] bg-[#221A0F] border border-[#D4AF37] hover:bg-gold-gradient hover:text-black transition-all shadow cursor-pointer shrink-0"
              >
                <ArrowLeft className="w-3.5 h-3.5" />
                <span>Regresar</span>
              </button>

              <div className="hidden sm:flex items-center gap-2 px-3 py-1.5 rounded-xl bg-black/70 border border-neutral-800 min-w-0">
                <span className="text-xs font-bold text-white truncate max-w-[160px]">{dog.name}</span>
                <span className="text-[#D4AF37]">·</span>
                <span className="text-[11px] font-mono text-[#FFE885] font-bold shrink-0">{dog.regNumber}</span>
                <span className={`text-[10px] font-mono px-2 py-0.5 rounded font-black shrink-0 ${activePalette.uiBadgeClass}`}>
                  {activePalette.shortLabel}
                </span>
              </div>

              <a
                href={getMicrochipVerificationUrl(dog)}
                target="_blank"
                rel="noopener noreferrer"
                className="hidden xl:flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl text-[11px] font-bold bg-[#0B140F] border border-emerald-500/40 text-emerald-400 hover:bg-emerald-950/40 transition-all shrink-0"
              >
                <QrCode className="w-3.5 h-3.5 text-emerald-400" />
                <span className="font-mono">{dog.microchip || dog.regNumber}</span>
              </a>
            </div>

            <div className="flex items-center gap-1.5 sm:gap-2 flex-wrap">
              {isMasterAdmin && (
                <>
                  <button
                    type="button"
                    onClick={() => setIsEditMode(!isEditMode)}
                    className={`flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl text-xs font-black transition-all cursor-pointer ${
                      isEditMode
                        ? 'bg-emerald-500 text-black shadow-lg ring-2 ring-emerald-300'
                        : 'bg-[#1E180E] border border-[#D4AF37]/70 text-[#FFE885] hover:bg-[#2A2214]'
                    }`}
                  >
                    <Move className="w-3.5 h-3.5" />
                    <span className="hidden md:inline">{isEditMode ? 'Editando Posiciones' : 'Mover Campos'}</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => setShowCustomTools((prev) => !prev)}
                    className={`flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl text-xs font-bold transition-all cursor-pointer ${
                      showCustomTools
                        ? 'bg-[#D4AF37] text-black font-black shadow'
                        : 'bg-[#14120D] border border-neutral-700 text-neutral-300 hover:text-[#FFE885] hover:border-[#D4AF37]'
                    }`}
                  >
                    <SlidersHorizontal className="w-3.5 h-3.5" />
                    <span className="hidden md:inline">Personalizar</span>
                  </button>
                </>
              )}

              {!canDownloadOrPrint && (
                <button
                  type="button"
                  onClick={() => setShowRestrictedModal(true)}
                  className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-black/80 border border-[#D4AF37]/60 text-[#FFE885] text-[11px] font-mono hover:bg-[#1E190E] transition-colors cursor-pointer"
                  title="Impresión y descarga bloqueadas para propietarios; solo representantes autorizados"
                >
                  <Lock className="w-3.5 h-3.5 text-[#D4AF37]" />
                  <span>Solo Lectura • Descarga Bloqueada</span>
                </button>
              )}

              {canDownloadOrPrint && (
                <>
                  <button
                    onClick={() =>
                      handleExportJpg(
                        side === 'litter'
                          ? 'litter'
                          : side === 'back'
                          ? 'back'
                          : side === 'pvc'
                          ? 'pvc'
                          : side === 'permanente'
                          ? 'permanente'
                          : 'front'
                      )
                    }
                    disabled={isExportingPdf}
                    className="flex items-center gap-1 px-3 py-1.5 rounded-xl text-xs font-black text-black bg-gold-gradient hover:brightness-110 active:scale-95 transition-all shadow cursor-pointer"
                  >
                    <ImageIcon className="w-3.5 h-3.5" />
                    <span>JPG HD</span>
                  </button>

                  <div className="relative">
                    <div className="inline-flex rounded-xl shadow">
                      <button
                        onClick={() =>
                          handleExportPdf(
                            side === 'pvc'
                              ? 'pvc'
                              : side === 'back'
                              ? 'back'
                              : side === 'litter'
                              ? 'litter'
                              : side === 'permanente'
                              ? 'permanente'
                              : side === 'both'
                              ? 'both'
                              : 'front'
                          )
                        }
                        disabled={isExportingPdf}
                        className="flex items-center gap-1.5 px-3 py-1.5 rounded-l-xl text-xs font-black text-[#FFE885] bg-[#1F190D] border border-[#D4AF37] hover:bg-gold-gradient hover:text-black transition-all cursor-pointer"
                      >
                        <FileDown className="w-3.5 h-3.5" />
                        <span>PDF HD</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => setPdfMenuOpen(!pdfMenuOpen)}
                        disabled={isExportingPdf}
                        className="px-1.5 py-1.5 rounded-r-xl bg-[#2A2212] hover:bg-[#382D16] text-[#FFE885] border-t border-r border-b border-[#D4AF37] transition-all flex items-center justify-center cursor-pointer"
                      >
                        <ChevronDown className="w-3.5 h-3.5" />
                      </button>
                    </div>

                    {pdfMenuOpen && (
                      <div className="absolute right-0 mt-2 w-72 rounded-2xl bg-[#0F0F0F] border-2 border-[#D4AF37] shadow-2xl py-2 z-50 animate-fadeIn">
                        <button
                          onClick={() => handleExportPdf('dossier')}
                          className="w-full text-left px-4 py-2.5 text-xs text-[#FFE885] hover:bg-[#251D0F] flex items-center gap-2.5 font-bold border-b border-neutral-800"
                        >
                          <Sparkles className="w-4 h-4 text-[#D4AF37] shrink-0" />
                          <div>
                            <div className="text-white">Dossier Completo (3 Páginas)</div>
                            <span className="text-[10px] text-neutral-400 font-normal block">
                              Frente + Genograma + Dictamen Oficial
                            </span>
                          </div>
                        </button>
                        <button
                          onClick={() => handleExportPdf('both')}
                          className="w-full text-left px-4 py-2.5 text-xs text-neutral-200 hover:bg-[#1E190E] hover:text-[#FFE885] flex items-center gap-2.5 font-bold"
                        >
                          <Layers className="w-4 h-4 text-[#D4AF37] shrink-0" />
                          <div>
                            <span>PDF Doble Cara (Frente + Genograma)</span>
                            <span className="text-[10px] text-neutral-400 font-normal block">Sin encimamientos · Alta resolución</span>
                          </div>
                        </button>
                        <div className="border-t border-neutral-800 my-1" />
                        <button
                          onClick={() => handleExportPdf('front')}
                          className="w-full text-left px-4 py-2 text-xs text-neutral-200 hover:bg-[#1E190E] hover:text-[#FFE885] flex items-center gap-2.5"
                        >
                          <FileText className="w-4 h-4 text-[#D4AF37]" />
                          <span>PDF Solo Certificado Frente</span>
                        </button>
                        <button
                          onClick={() => handleExportPdf('back')}
                          className="w-full text-left px-4 py-2 text-xs text-neutral-200 hover:bg-[#1E190E] hover:text-[#FFE885] flex items-center gap-2.5"
                        >
                          <Award className="w-4 h-4 text-[#D4AF37]" />
                          <span>PDF Solo Genograma (Reverso)</span>
                        </button>
                        <button
                          onClick={() => handleExportPdf('pvc')}
                          className="w-full text-left px-4 py-2 text-xs text-neutral-200 hover:bg-[#1E190E] hover:text-[#FFE885] flex items-center gap-2.5"
                        >
                          <CreditCard className="w-4 h-4 text-[#D4AF37]" />
                          <span>PDF Credencial PVC CR80</span>
                        </button>
                        <button
                          onClick={() => handleExportPdf('litter')}
                          className="w-full text-left px-4 py-2 text-xs text-neutral-200 hover:bg-[#1E190E] hover:text-[#FFE885] flex items-center gap-2.5"
                        >
                          <Baby className="w-4 h-4 text-[#D4AF37]" />
                          <span>PDF Acta de Camada</span>
                        </button>
                        <button
                          onClick={() => handleExportPdf('permanente')}
                          className="w-full text-left px-4 py-2 text-xs text-neutral-200 hover:bg-[#1E190E] hover:text-[#FFE885] flex items-center gap-2.5"
                        >
                          <FileCheck2 className="w-4 h-4 text-[#D4AF37]" />
                          <span>PDF Aplicación Permanente</span>
                        </button>
                      </div>
                    )}
                  </div>

                  <button
                    onClick={() => handlePrint(side)}
                    className="flex items-center gap-1 px-2.5 py-1.5 rounded-xl text-xs font-bold text-neutral-200 bg-[#1A1A1A] border border-neutral-700 hover:text-white hover:border-[#D4AF37] cursor-pointer"
                  >
                    <Printer className="w-3.5 h-3.5" />
                    <span className="hidden sm:inline">Imprimir</span>
                  </button>
                </>
              )}

              <button
                onClick={onClose}
                className="p-1.5 rounded-xl text-neutral-400 hover:text-white hover:bg-neutral-800 cursor-pointer"
                aria-label="Cerrar"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
          </div>

          {/* Row 2: Document Format Tabs & Controls */}
          <div className="px-3 py-2 sm:px-4 flex flex-wrap items-center justify-between gap-2 overflow-x-auto bg-[#0D0B08]">
            <div className="flex items-center gap-1 whitespace-nowrap shrink-0">
              {[
                { id: 'front', label: '1. Frente', icon: FileText },
                { id: 'back', label: '2. Genograma', icon: Award },
                { id: 'both', label: 'Doble Cara', icon: Layers },
                { id: 'pvc', label: '3. Credencial PVC', icon: CreditCard },
                { id: 'litter', label: '4. Camada', icon: Baby },
                { id: 'permanente', label: '5. Permanente', icon: FileCheck2 },
                { id: 'tree', label: '6. Árbol 3G–8G', icon: Dna },
              ].map((tab) => {
                const Icon = tab.icon;
                const active = side === tab.id;
                return (
                  <button
                    key={tab.id}
                    onClick={() => setSide(tab.id as DocumentViewMode)}
                    className={`flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer ${
                      active
                        ? 'bg-gold-gradient text-black font-black shadow'
                        : 'text-neutral-400 hover:text-white hover:bg-neutral-900'
                    }`}
                  >
                    <Icon className="w-3.5 h-3.5" />
                    <span>{tab.label}</span>
                  </button>
                );
              })}
            </div>

            <div className="flex items-center gap-2 shrink-0">
              {/* Auto / Oro / Plata / Bronce switcher */}
              <div className="flex items-center bg-[#080808] border border-neutral-700 rounded-lg p-0.5 text-[11px] font-mono">
                {(['AUTO', 'ORO', 'PLATA', 'BRONCE'] as const).map((lvl) => (
                  <button
                    key={lvl}
                    type="button"
                    onClick={() => setTierOverride(lvl)}
                    className={`px-2 py-1 rounded font-bold transition-all cursor-pointer ${
                      tierOverride === lvl
                        ? 'bg-[#D4AF37] text-black font-black'
                        : 'text-neutral-400 hover:text-white'
                    }`}
                    title={lvl === 'AUTO' ? `Automático (${autoTier})` : `Previsualizar fondo ${lvl}`}
                  >
                    {lvl === 'AUTO' ? `Auto (${autoTier})` : lvl}
                  </button>
                ))}
              </div>

              {(side === 'back' || side === 'both') && (
                <button
                  type="button"
                  onClick={() => setForceShow4G((v) => !v)}
                  className={`px-2.5 py-1 rounded-lg text-[11px] font-mono font-bold border transition-all cursor-pointer ${
                    forceShow4G
                      ? 'bg-[#221A0F] border-[#D4AF37] text-[#FFE885]'
                      : 'bg-[#080808] border-neutral-700 text-neutral-300'
                  }`}
                >
                  {forceShow4G ? 'Vista: 4G Completo' : 'Vista: 3G/4G Auto'}
                </button>
              )}

              {side !== 'pvc' && side !== 'tree' && side !== 'permanente' && (
                <div className="flex items-center bg-[#080808] border border-[#D4AF37]/50 rounded-lg p-0.5">
                  <button
                    type="button"
                    onClick={() => handleOrientationChange('vertical')}
                    className={`px-2.5 py-1 rounded-md text-[11px] font-bold transition-all cursor-pointer ${
                      orientation === 'vertical'
                        ? 'bg-gold-gradient text-black font-black shadow'
                        : 'text-neutral-400 hover:text-white'
                    }`}
                  >
                    Vertical
                  </button>
                  <button
                    type="button"
                    onClick={() => handleOrientationChange('horizontal')}
                    className={`px-2.5 py-1 rounded-md text-[11px] font-bold transition-all cursor-pointer ${
                      orientation === 'horizontal'
                        ? 'bg-gold-gradient text-black font-black shadow'
                        : 'text-neutral-400 hover:text-white'
                    }`}
                  >
                    Horizontal
                  </button>
                </div>
              )}
            </div>
          </div>
        </div>

        {/* MASTER ADMIN PERSONALIZATION BAR */}
        {isMasterAdmin && (showCustomTools || isEditMode) && (
          <div className="no-print p-3 bg-[#100D08] border-b border-[#D4AF37] flex flex-wrap items-center justify-between gap-2.5 text-xs animate-fadeIn">
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-[#FFE885] font-bold font-mono">
                Editando Nivel {effectiveTier} ·
              </span>

              <button
                type="button"
                onClick={() => setEditScopeBreedOnly((v) => !v)}
                className={`px-2.5 py-1 rounded border text-[11px] font-bold cursor-pointer ${
                  editScopeBreedOnly && breedKey !== 'GLOBAL'
                    ? 'bg-[#221A0F] border-[#D4AF37] text-[#FFE885]'
                    : 'bg-black border-neutral-700 text-neutral-300'
                }`}
              >
                {editScopeBreedOnly && breedKey !== 'GLOBAL'
                  ? `Raza: ${dog.breed}`
                  : 'Plantilla Global'}
              </button>

              <button
                type="button"
                onClick={() => {
                  const newContent = { ...content, showPhotoOnCert: !showPhoto };
                  updateContent(newContent);
                }}
                className={`px-2.5 py-1 rounded border text-[11px] font-bold cursor-pointer ${
                  showPhoto
                    ? 'bg-emerald-950 border-emerald-500 text-emerald-300'
                    : 'bg-black border-neutral-700 text-neutral-400'
                }`}
              >
                {showPhoto ? '✓ Foto en Certificado' : 'Sin Foto en Certificado'}
              </button>

              {side !== 'tree' && side !== 'both' && (
                <div className="flex items-center gap-1">
                  <label className="flex items-center gap-1 px-2.5 py-1 rounded bg-[#221A0F] border border-[#D4AF37] text-[#FFE885] hover:bg-gold-gradient hover:text-black cursor-pointer font-bold">
                    <UploadCloud className="w-3.5 h-3.5" />
                    <span>
                      {isUploadingBg
                        ? 'Subiendo...'
                        : `Fondo ${activeBgTarget.toUpperCase()} (${effectiveTier})`}
                    </span>
                    <input
                      type="file"
                      accept="image/*"
                      className="hidden"
                      onChange={(e) => {
                        if (e.target.files?.[0]) handleUploadBgFile(e.target.files[0], activeBgTarget);
                      }}
                    />
                  </label>
                  {currentBgUrlForSide && (
                    <button
                      type="button"
                      onClick={() => handleRemoveBg(activeBgTarget)}
                      className="p-1 text-rose-400 hover:text-rose-200 hover:bg-neutral-800 rounded"
                      title="Quitar fondo personalizado"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
              )}
            </div>

            <div className="flex items-center gap-2">
              {(feedback || supabaseSyncStatus) && (
                <span className="text-emerald-400 font-bold font-mono">
                  {feedback || supabaseSyncStatus}
                </span>
              )}
              <button
                type="button"
                onClick={handleRecoverLogo}
                className="px-2.5 py-1 rounded bg-[#1E190E] border border-[#D4AF37]/70 text-[#FFE885] font-bold flex items-center gap-1 cursor-pointer"
              >
                <Crosshair className="w-3 h-3" />
                <span>Centrar Logo</span>
              </button>
              <button
                type="button"
                onClick={handleResetAllOffsets}
                className="px-2.5 py-1 rounded bg-neutral-800 hover:bg-neutral-700 text-neutral-200 font-bold flex items-center gap-1 cursor-pointer"
              >
                <RotateCcw className="w-3 h-3" />
                <span>Reset 0</span>
              </button>
              <button
                type="button"
                disabled={isSavingToSupabase}
                onClick={() => applyOffsetsUpdate(liveOffsets, true)}
                className="px-3.5 py-1 rounded-lg bg-gold-gradient text-black font-black hover:brightness-110 shadow flex items-center gap-1.5 cursor-pointer"
              >
                <Save className="w-3.5 h-3.5" />
                <span>Guardar Cambios</span>
              </button>
            </div>
          </div>
        )}

        {/* Toast Banner outside toolbar when not expanded */}
        {feedback && !(isMasterAdmin && (showCustomTools || isEditMode)) && (
          <div className="no-print px-4 py-2 bg-[#1B150B] border-b border-[#D4AF37]/40 text-xs font-mono text-[#FFE885] flex items-center gap-2">
            <Check className="w-4 h-4 text-emerald-400" />
            <span>{feedback}</span>
          </div>
        )}

        {/* Print Lock Notice shown ONLY if an unauthorized owner tries browser Ctrl+P */}
        {!canDownloadOrPrint && (
          <div className="print-locked-notice hidden flex-col items-center justify-center p-12 text-center bg-white text-black">
            <h2 className="text-xl font-black uppercase mb-2">
              IMPRESIÓN RESTRINGIDA — INTERNATIONAL BREEDS REGISTRY (INBR)
            </h2>
            <p className="text-sm max-w-md">
              Los propietarios únicamente tienen acceso a consulta visual en pantalla. La impresión y descarga de registros y credenciales oficiales está reservada a Representantes autorizados y Presidencia INBR.
            </p>
          </div>
        )}

        {/* ========================================================================= */}
        {/* ARTBOARD STAGE — 1:1 FIXED PIXEL ARTBOARDS SCALED CLEANLY TO VIEWPORT     */}
        {/* ========================================================================= */}
        <div
          onContextMenu={(e) => {
            if (!canDownloadOrPrint) e.preventDefault();
          }}
          onDragStart={(e) => {
            if (!canDownloadOrPrint) e.preventDefault();
          }}
          className={`protected-view-only p-3 sm:p-6 bg-[#070707] space-y-6 print:p-0 print:bg-white ${
            !canDownloadOrPrint ? 'select-none' : ''
          }`}
        >
          {/* 1. FRENTE OFICIAL */}
          {(side === 'front' || side === 'both') && (
            <div className={side === 'both' ? 'page-break-after' : ''}>
              {side === 'both' && (
                <div className="no-print text-center mb-2 text-[11px] font-mono font-bold uppercase tracking-widest text-[#FFE885]">
                  CARA 1 • CERTIFICADO OFICIAL INBR ({activePalette.label})
                </div>
              )}
              <ScaledArtboardFrame width={certDims.width} height={certDims.height} className="shadow-2xl rounded-xl overflow-hidden">
                <FrontCertificateArtboard
                  id="printable-front"
                  dog={dog}
                  pedigree={pedigree}
                  tier={effectiveTier}
                  orientation={orientation}
                  backgroundUrl={frontBg}
                  logoUrl={logoUrl}
                  showPhoto={showPhoto}
                  offsets={liveOffsets}
                  isEditMode={isEditMode}
                  selectedField={selectedField}
                  onFieldPointerDown={handleFieldPointerDown}
                  onFieldResizeDown={handleFieldResizeDown}
                  onSelectField={setSelectedField}
                />
              </ScaledArtboardFrame>
            </div>
          )}

          {/* 2. GENOGRAMA OFICIAL (REVERSO) */}
          {(side === 'back' || side === 'both') && (
            <div>
              {side === 'both' && (
                <div className="no-print text-center mb-2 text-[11px] font-mono font-bold uppercase tracking-widest text-[#FFE885]">
                  CARA 2 • GENOGRAMA OFICIAL ({forceShow4G ? '4 GENERACIONES' : '3–4 GENERACIONES AUTO'})
                </div>
              )}
              <ScaledArtboardFrame width={certDims.width} height={certDims.height} className="shadow-2xl rounded-xl overflow-hidden">
                <BackGenogramArtboard
                  id="printable-back"
                  dog={dog}
                  pedigree={pedigree}
                  tier={effectiveTier}
                  orientation={orientation}
                  backgroundUrl={backBg}
                  logoUrl={logoUrl}
                  forceShow4G={forceShow4G}
                  offsets={liveOffsets}
                  isEditMode={isEditMode}
                  selectedField={selectedField}
                  onFieldPointerDown={handleFieldPointerDown}
                  onFieldResizeDown={handleFieldResizeDown}
                  onSelectField={setSelectedField}
                />
              </ScaledArtboardFrame>
            </div>
          )}

          {/* 3. CREDENCIAL PVC (CON FOTO + QR SCAN ME) */}
          {side === 'pvc' && (
            <div className="flex flex-col items-center gap-4 py-2">
              <div className="w-full max-w-[720px] mx-auto">
                <ScaledArtboardFrame width={PVC_ARTBOARD_DIMS.width} height={PVC_ARTBOARD_DIMS.height}>
                  <PvcCredentialArtboard
                    id="printable-pvc"
                    dog={dog}
                    tier={effectiveTier}
                    backgroundUrl={pvcBg}
                    logoUrl={logoUrl}
                    offsets={liveOffsets}
                    isEditMode={isEditMode}
                    selectedField={selectedField}
                    onFieldPointerDown={handleFieldPointerDown}
                    onFieldResizeDown={handleFieldResizeDown}
                    onSelectField={setSelectedField}
                  />
                </ScaledArtboardFrame>
              </div>

              {canDownloadOrPrint ? (
                <div className="no-print flex flex-wrap items-center justify-center gap-3">
                  <button
                    onClick={() => handleExportPdf('pvc')}
                    disabled={isExportingPdf}
                    className="px-4 py-2 rounded-xl text-xs font-black text-black bg-gold-gradient hover:brightness-110 transition-all shadow-md cursor-pointer flex items-center gap-1.5"
                  >
                    <FileDown className="w-4 h-4" />
                    <span>Descargar PDF Credencial CR80</span>
                  </button>
                  <button
                    onClick={() => handleExportJpg('pvc')}
                    disabled={isExportingPdf}
                    className="px-4 py-2 rounded-xl text-xs font-bold text-[#FFE885] bg-[#1E190E] border border-[#D4AF37] hover:bg-[#2A2214] transition-all cursor-pointer flex items-center gap-1.5"
                  >
                    <ImageIcon className="w-4 h-4" />
                    <span>Descargar JPG Credencial</span>
                  </button>
                </div>
              ) : (
                <div className="flex items-center gap-2 text-xs font-mono text-neutral-400">
                  <Lock className="w-3.5 h-3.5 text-[#D4AF37]" />
                  <span>Credencial PVC Oficial • Descarga reservada a Representantes</span>
                </div>
              )}
            </div>
          )}

          {/* 4. ACTA DE CAMADA */}
          {side === 'litter' && (
            <ScaledArtboardFrame width={certDims.width} height={certDims.height} className="shadow-2xl rounded-xl overflow-hidden">
              <LitterCertificateArtboard
                id="printable-litter"
                dog={dog}
                pedigree={pedigree}
                tier={effectiveTier}
                orientation={orientation}
                backgroundUrl={litterBg}
                logoUrl={logoUrl}
                offsets={liveOffsets}
                isEditMode={isEditMode}
                selectedField={selectedField}
                onFieldPointerDown={handleFieldPointerDown}
                onFieldResizeDown={handleFieldResizeDown}
                onSelectField={setSelectedField}
              />
            </ScaledArtboardFrame>
          )}

          {/* 5. APLICACIÓN PARA EL PERMANENTE */}
          {side === 'permanente' && (
            <ScaledArtboardFrame width={1120} height={1584} className="shadow-2xl rounded-xl overflow-hidden">
              <PermanenteApplicationArtboard
                id="printable-permanente"
                dog={dog}
                pedigree={pedigree}
                tier={effectiveTier}
                orientation="vertical"
                backgroundUrl={permanenteBg}
                logoUrl={logoUrl}
                offsets={liveOffsets}
                isEditMode={isEditMode}
                selectedField={selectedField}
                onFieldPointerDown={handleFieldPointerDown}
                onFieldResizeDown={handleFieldResizeDown}
                onSelectField={setSelectedField}
              />
            </ScaledArtboardFrame>
          )}

          {/* 6. ÁRBOL INTERACTIVO 4G */}
          {side === 'tree' && (
            <div className="min-h-[600px]">
              <InteractivePedigreeTree dog={dog} showExportButton={canDownloadOrPrint} />
            </div>
          )}
        </div>

        {/* Bottom Floating Footer */}
        <div className="no-print p-4 bg-[#14120D] border-t border-[#D4AF37]/40 flex flex-wrap items-center justify-between gap-3">
          <button
            onClick={onClose}
            className="flex items-center gap-2 px-5 py-2.5 rounded-xl text-xs sm:text-sm font-black text-[#FFE885] bg-[#221A0F] border-2 border-[#D4AF37] hover:bg-gold-gradient hover:text-black transition-all shadow cursor-pointer"
          >
            <ArrowLeft className="w-4 h-4" />
            <span>Regresar a la Plataforma</span>
          </button>

          {canDownloadOrPrint ? (
            <div className="flex flex-wrap items-center gap-2">
              <button
                onClick={() => handlePrint(side)}
                className="px-3.5 py-2 rounded-xl text-xs font-bold text-white bg-neutral-800 hover:bg-neutral-700 border border-neutral-600 cursor-pointer"
              >
                Imprimir Vista Actual
              </button>
              <button
                onClick={() => handleExportJpg()}
                disabled={isExportingPdf}
                className="flex items-center gap-2 px-4 py-2.5 rounded-xl text-xs sm:text-sm font-black text-black bg-gold-gradient hover:brightness-110 transition-all shadow-lg cursor-pointer"
              >
                <ImageIcon className="w-4 h-4" />
                <span>Generar JPG</span>
              </button>
              <button
                onClick={() => handleExportPdf(side === 'front' ? 'both' : side)}
                disabled={isExportingPdf}
                className="flex items-center gap-2 px-4 py-2.5 rounded-xl text-xs sm:text-sm font-black text-[#FFE885] bg-[#1E180E] border border-[#D4AF37] hover:bg-gold-gradient hover:text-black transition-all shadow-lg cursor-pointer"
              >
                <FileDown className="w-4 h-4" />
                <span>{side === 'front' ? 'PDF Doble Cara' : 'Descargar PDF'}</span>
              </button>
              <button
                onClick={() => handleExportPdf('dossier')}
                disabled={isExportingPdf}
                className="flex items-center gap-2 px-4 py-2.5 rounded-xl text-xs sm:text-sm font-black text-black bg-gold-gradient hover:brightness-110 transition-all shadow-lg cursor-pointer"
              >
                <Sparkles className="w-4 h-4 text-black" />
                <span>Dossier Oficial (PDF)</span>
              </button>
            </div>
          ) : (
            <div className="flex items-center gap-2 text-xs font-mono text-neutral-300 bg-black/60 px-3 py-2 rounded-xl border border-[#D4AF37]/40">
              <Lock className="w-4 h-4 text-[#D4AF37] shrink-0" />
              <span>Solo Lectura • Impresión y descarga exclusivas de Representantes autorizados INBR</span>
            </div>
          )}
        </div>

        {/* Modal de Descarga Restringida */}
        {showRestrictedModal && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/90 backdrop-blur-md animate-fadeIn">
            <div className="relative w-full max-w-lg bg-[#0F0D09] border-2 border-[#D4AF37] rounded-3xl p-6 sm:p-8 shadow-2xl text-center space-y-4">
              <div className="w-16 h-16 rounded-2xl bg-[#1F170B] border-2 border-[#D4AF37] flex items-center justify-center mx-auto text-[#FFE885]">
                <Lock className="w-8 h-8" />
              </div>
              <div>
                <span className="text-[10px] font-mono text-[#D4AF37] font-bold uppercase tracking-widest block mb-1">
                  SEGURIDAD OFICIAL INBR
                </span>
                <h4 className="text-xl sm:text-2xl font-black text-white font-serif-luxury">
                  Descarga Oficial Restringida
                </h4>
              </div>
              <p className="text-xs text-neutral-300 leading-relaxed">
                La consulta visual y árbol genealógico de hasta 8 generaciones está verificada en pantalla. La emisión e impresión PDF/JPG está reservada a la Presidencia INBR y Representantes autorizados.
              </p>
              <div className="flex flex-col sm:flex-row gap-3 pt-2">
                <button
                  onClick={() => setShowRestrictedModal(false)}
                  className="flex-1 py-3 rounded-xl font-bold text-xs text-neutral-300 bg-neutral-900 border border-neutral-700 hover:text-white cursor-pointer"
                >
                  Continuar Consulta
                </button>
                {onOpenAdminPanel && (
                  <button
                    onClick={() => {
                      setShowRestrictedModal(false);
                      onClose();
                      onOpenAdminPanel();
                    }}
                    className="flex-1 py-3 rounded-xl font-black text-xs text-black bg-gold-gradient hover:brightness-110 flex items-center justify-center gap-1.5 cursor-pointer"
                  >
                    <Lock className="w-3.5 h-3.5" />
                    <span>Acceso Representantes</span>
                  </button>
                )}
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
