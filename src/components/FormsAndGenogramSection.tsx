import React, { useState } from 'react';
import { useRegistry } from '../context/RegistryContext';
import { DogRecord } from '../data/registryData';
import { LiveCamadaCameraWidget } from './LiveCamadaCameraWidget';
import { submitOnlineTramite } from '../lib/supabase';
import { 
  HomologationPedigreeBuilder, 
  HomologationPedigreeData, 
  INITIAL_HOMOLOGATION_PEDIGREE 
} from './HomologationPedigreeBuilder';
import { 
  generateIndividualFormPdf, 
  buildLitterFormPdfWithPhotos,
  downloadBlankIndividualPdf, 
  downloadBlankLitterPdf
} from '../utils/officialFormPdfGenerator';
import {
  LitterPermanenteBatchModal,
  LitterContextForPermanente,
} from './LitterPermanenteBatchModal';
import confetti from 'canvas-confetti';
import { 
  FileSpreadsheet, 
  GitBranch, 
  ArrowRightLeft, 
  CheckCircle2, 
  Send, 
  Award, 
  BadgeCheck, 
  Search, 
  UploadCloud, 
  CreditCard, 
  AlertCircle, 
  ArrowLeft,
  Download,
  Baby,
  FileText,
  Plus,
  Trash2,
  ShieldCheck,
  Printer,
  Camera,
  Mail,
  ChevronDown,
  ChevronUp,
  Loader2,
  UserCheck,
  Video,
  Image as ImageIcon,
  ShieldAlert,
  Sparkles,
  FileCheck2
} from 'lucide-react';

export type OnlineTramiteTab = 'f1' | 'permanent' | 'homologation' | 'litter' | 'owner_change';

export interface OnlineTramiteRepresentativeContext {
  name: string;
  country?: string;
  canPrint?: boolean;
}

export interface OnlineTramiteSubmissionSummary {
  procedureType: OnlineTramiteTab;
  trackingFolio?: string;
  dogName: string;
  regNumber: string;
  breed: string;
  details: string;
}

interface FormsAndGenogramSectionProps {
  onOpenCertificate?: (dog: DogRecord) => void;
  onOpenAdminPanel?: () => void;
}

export interface OnlineTramiteFormsWorkspaceProps {
  externalActiveTab?: OnlineTramiteTab;
  onActiveTabChange?: (tab: OnlineTramiteTab) => void;
  representative?: OnlineTramiteRepresentativeContext;
  hideTopNavBar?: boolean;
  onTramiteSubmitted?: (summary: OnlineTramiteSubmissionSummary) => void;
}

const INBR_OFFICIAL_EMAIL = 'inbr.oficial@gmail.com';

const DepositPhotoUploader: React.FC<{
  label: string;
  file: File | null;
  onChange: (file: File | null) => void;
}> = ({ label, file, onChange }) => {
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);

  React.useEffect(() => {
    if (file && file.type.startsWith('image/')) {
      const objUrl = URL.createObjectURL(file);
      setPreviewUrl(objUrl);
      return () => URL.revokeObjectURL(objUrl);
    }
    setPreviewUrl(null);
  }, [file]);

  return (
    <div className="space-y-2.5 pt-1">
      <div className="flex items-center gap-2 text-xs font-bold text-[#FFE885] uppercase">
        <Camera className="w-4 h-4 text-[#D4AF37] shrink-0" />
        <span>{label}</span>
      </div>
      <div className="p-4 rounded-xl bg-[#090806] border-2 border-dashed border-[#D4AF37]/60 hover:border-[#FFE885] transition-all flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
        <div className="flex items-center gap-3 min-w-0">
          {previewUrl ? (
            <img
              src={previewUrl}
              alt="Foto del depósito"
              className="w-16 h-16 rounded-lg object-cover border border-[#D4AF37] shrink-0 shadow"
            />
          ) : (
            <div className="w-12 h-12 rounded-xl bg-[#1A150B] border border-[#D4AF37]/40 flex items-center justify-center shrink-0">
              {file ? <FileText className="w-6 h-6 text-emerald-400" /> : <ImageIcon className="w-6 h-6 text-[#D4AF37]" />}
            </div>
          )}
          <div className="min-w-0">
            {file ? (
              <>
                <span className="text-emerald-400 text-xs font-bold block truncate">
                  ✅ Foto del depósito lista: {file.name}
                </span>
                <span className="text-[11px] text-neutral-400 font-mono block">
                  {(file.size / 1024).toFixed(0)} KB • Se enviará adjunta a {INBR_OFFICIAL_EMAIL}
                </span>
              </>
            ) : (
              <>
                <span className="text-xs text-white font-semibold block">
                  Sube la fotografía de tu depósito, ficha BBVA / OXXO o transferencia
                </span>
                <span className="text-[11px] text-neutral-400 block">
                  Formatos aceptados: Foto (JPG, PNG, WEBP) o PDF
                </span>
              </>
            )}
          </div>
        </div>

        <label className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-gold-gradient text-black font-black text-xs hover:brightness-110 transition-all cursor-pointer shrink-0 shadow">
          <UploadCloud className="w-4 h-4 text-black" />
          <span>{file ? 'Cambiar Foto' : 'Subir Foto de Depósito'}</span>
          <input
            type="file"
            required={!file}
            accept="image/*,application/pdf"
            onChange={(e) => {
              if (e.target.files && e.target.files[0]) {
                onChange(e.target.files[0]);
              }
            }}
            className="sr-only"
          />
        </label>
      </div>
    </div>
  );
};

const DogPhotoUploaderBox: React.FC<{
  title: string;
  subtitle?: string;
  file: File | null;
  onChange: (file: File | null) => void;
}> = ({ title, subtitle, file, onChange }) => {
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);

  React.useEffect(() => {
    if (!file) {
      setPreviewUrl(null);
      return;
    }
    if (file.type.startsWith('image/')) {
      const objUrl = URL.createObjectURL(file);
      setPreviewUrl(objUrl);
      return () => URL.revokeObjectURL(objUrl);
    }
    setPreviewUrl(null);
  }, [file]);

  return (
    <div className="p-4 rounded-2xl bg-[#0A0907] border border-[#D4AF37]/45 space-y-2.5">
      <div className="flex items-center gap-2 text-xs font-bold text-[#FFE885] uppercase">
        <Camera className="w-4 h-4 text-[#D4AF37] shrink-0" />
        <span>{title}</span>
      </div>
      {subtitle && <p className="text-[11px] text-neutral-400 leading-relaxed">{subtitle}</p>}
      <div className="flex flex-col sm:flex-row sm:items-center gap-3">
        <label className="inline-flex items-center gap-2 px-3.5 py-2 rounded-xl bg-gold-gradient text-black font-black text-xs cursor-pointer hover:brightness-110 transition-all shrink-0 shadow">
          <Camera className="w-4 h-4" />
          <span>{file ? 'Cambiar Foto del Ejemplar' : 'Subir Foto del Ejemplar'}</span>
          <input
            type="file"
            accept="image/*"
            onChange={(e) => {
              const f = e.target.files?.[0] || null;
              onChange(f);
            }}
            className="hidden"
          />
        </label>
        {previewUrl && (
          <img
            src={previewUrl}
            alt="Vista previa ejemplar"
            className="w-16 h-16 rounded-xl object-cover border-2 border-[#D4AF37] shadow shrink-0"
          />
        )}
        {file ? (
          <div className="flex items-center gap-2 text-[11px] text-emerald-400 font-mono min-w-0">
            <span className="truncate">Lista: {file.name}</span>
            <button
              type="button"
              onClick={() => onChange(null)}
              className="text-rose-400 hover:text-rose-300 underline font-sans font-bold shrink-0 cursor-pointer"
            >
              Quitar
            </button>
          </div>
        ) : (
          <span className="text-[11px] text-neutral-500">
            Se mostrará al verificar el folio/chip y en el Genograma Oficial.
          </span>
        )}
      </div>
    </div>
  );
};

const PaymentAndEmailNotice: React.FC<{ procedureLabel: string }> = ({ procedureLabel }) => (
  <div className="p-4 rounded-xl bg-[#0D0B07] border border-[#D4AF37]/50 space-y-2.5 text-xs">
    <div className="flex flex-wrap items-center justify-between gap-2">
      <div className="flex items-center gap-2 font-bold text-[#FFE885] uppercase">
        <CreditCard className="w-4 h-4 text-[#D4AF37] shrink-0" />
        <span>Pago Correspondiente y Foto de Depósito ({procedureLabel})</span>
      </div>
      <span className="text-[10px] font-mono px-2 py-0.5 rounded bg-emerald-950/80 border border-emerald-700 text-emerald-300 font-bold">
        BBVA • SPEI • OXXO
      </span>
    </div>

    <div className="p-2.5 rounded-lg bg-amber-950/35 border border-amber-500/45 text-[11px] text-amber-200 flex items-start gap-2">
      <ShieldAlert className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />
      <span>
        <strong>Importante sobre costos y envío:</strong> El pago del trámite <strong>NO incluye envío físico</strong> de documentos. Los <strong>precios y costos totales en general varían según el país</strong>. Realiza el depósito correspondiente a tu país y sube abajo la <strong>foto de tu comprobante</strong> para enviarlo a <strong className="text-[#FFE885]">{INBR_OFFICIAL_EMAIL}</strong>.
      </span>
    </div>

    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2 bg-black/70 p-2.5 rounded-lg border border-neutral-800 text-[11px]">
      <div>
        <span className="text-neutral-400 block text-[10px] uppercase">Banco</span>
        <strong className="text-white">BBVA México</strong>
      </div>
      <div>
        <span className="text-neutral-400 block text-[10px] uppercase">Beneficiario</span>
        <strong className="text-[#FFE885]">Jonathan García / INBR</strong>
      </div>
      <div>
        <span className="text-neutral-400 block text-[10px] uppercase">N° Tarjeta</span>
        <strong className="font-mono text-white">4152 3138 9012 7770</strong>
      </div>
      <div>
        <span className="text-neutral-400 block text-[10px] uppercase">CLABE Interbancaria</span>
        <strong className="font-mono text-[#FFE885]">0121 8000 4152 3138 90</strong>
      </div>
    </div>
  </div>
);

export const OnlineTramiteFormsWorkspace: React.FC<OnlineTramiteFormsWorkspaceProps> = ({
  externalActiveTab,
  onActiveTabChange,
  representative,
  hideTopNavBar = false,
  onTramiteSubmitted,
}) => {
  const { searchDogOnlineAndOffline } = useRegistry();

  const defaultCountry =
    representative?.country && representative.country !== 'Internacional'
      ? representative.country
      : 'México';

  // Available tabs: f1, permanent, homologation, litter, owner_change
  const [internalTab, setInternalTab] = useState<OnlineTramiteTab>(externalActiveTab || 'f1');
  const activeTab = externalActiveTab ?? internalTab;
  const setActiveTab = (tab: OnlineTramiteTab) => {
    setInternalTab(tab);
    onActiveTabChange?.(tab);
  };

  const [showBlankPdfBanner, setShowBlankPdfBanner] = useState(false);
  const [showBankInfo, setShowBankInfo] = useState(false);
  const [repLitterVideoUrl, setRepLitterVideoUrl] = useState('');

  React.useEffect(() => {
    if (externalActiveTab) {
      setInternalTab(externalActiveTab);
    }
  }, [externalActiveTab]);

  // ==========================================
  // 1. F1 DATA (SOLO INFO DE ARRIBA, SIN PAPÁS NI ASCENDENCIA)
  // ==========================================
  const [f1Data, setF1Data] = useState({
    dogName: '',
    breed: 'American Bully',
    gender: 'Macho',
    dob: '',
    color: '',
    microchip: '',
    breeder: '',
    owner: '',
    phone: '',
    email: '',
    street: '',
    number: '',
    neighborhood: '',
    postalCode: '',
    cityState: '',
    country: defaultCountry,
  });
  const [f1PhotoLateral, setF1PhotoLateral] = useState<File | null>(null);
  const [f1PhotoFrontal, setF1PhotoFrontal] = useState<File | null>(null);
  const [f1PhotoRear, setF1PhotoRear] = useState<File | null>(null);
  const [f1ReceiptFile, setF1ReceiptFile] = useState<File | null>(null);
  const [f1Submitted, setF1Submitted] = useState(false);

  // ==========================================
  // 2. PERMANENTE DATA (VENDEDOR + NUEVO REGISTRANTE + EJEMPLAR + N° INBR DE PADRES)
  // ==========================================
  const [permanentData, setPermanentData] = useState({
    sellerName: '',
    dogName: '',
    breed: 'American Bully',
    gender: 'Macho',
    dob: '',
    color: '',
    microchip: '',
    breeder: '',
    owner: '',
    phone: '',
    email: '',
    street: '',
    number: '',
    neighborhood: '',
    postalCode: '',
    cityState: '',
    country: defaultCountry,
    sireName: '',
    sireReg: '', // Folio INBR del padre
    damName: '',
    damReg: '',  // Folio INBR de la madre
    previousReg: '', // Folio de Aplicación Permanente de Camada o F1
  });
  const [permanentDogPhoto, setPermanentDogPhoto] = useState<File | null>(null);
  const [permanentReceiptFile, setPermanentReceiptFile] = useState<File | null>(null);
  const [permanentSubmitted, setPermanentSubmitted] = useState(false);

  // ==========================================
  // 3. HOMOLOGACIÓN DATA (INFO DE ARRIBA + REGISTRO PREVIO + FOTO OBLIGATORIA + ÁRBOL COMPLETO)
  // ==========================================
  const [homoData, setHomoData] = useState({
    dogName: '',
    originalReg: '',
    originalClub: 'ABKC',
    breed: 'American Bully',
    gender: 'Macho',
    dob: '',
    color: '',
    microchip: '',
    breeder: '',
    owner: '',
    phone: '',
    email: '',
    street: '',
    number: '',
    neighborhood: '',
    postalCode: '',
    cityState: '',
    country: defaultCountry,
  });
  const [homoPedigreePhoto, setHomoPedigreePhoto] = useState<File | null>(null);
  const [homoPedigreePhotoPreview, setHomoPedigreePhotoPreview] = useState<string | null>(null);
  const [homoDogPhoto, setHomoDogPhoto] = useState<File | null>(null);
  const [homoPedigree, setHomoPedigree] = useState<HomologationPedigreeData>(INITIAL_HOMOLOGATION_PEDIGREE);
  const [homoReceiptFile, setHomoReceiptFile] = useState<File | null>(null);
  const [homoSubmitted, setHomoSubmitted] = useState(false);

  // ==========================================
  // 4. CAMADA DATA (INFORMACIÓN DE CAMADA, PADRE, MADRE, PROPIETARIO Y HASTA 12 CACHORROS CON FOTO ANTI-FRAUDE)
  // ==========================================
  const [litterData, setLitterData] = useState({
    breed: 'American Bully',
    birthDate: '',
    matingDate: '',
    totalMales: 3,
    totalFemales: 3,
    // Padre
    fatherInbr: '',
    fatherName: '',
    fatherOwner: '',
    fatherOwnerSignature: '',
    fatherCoOwner: '',
    fatherCoOwnerSignature: '',
    fatherAddress: '',
    fatherCity: '',
    fatherState: '',
    fatherZip: '',
    fatherCountry: defaultCountry,
    fatherEmail: '',
    // Madre
    motherInbr: '',
    motherName: '',
    motherOwner: '',
    motherOwnerSignature: '',
    motherCoOwner: '',
    motherCoOwnerSignature: '',
    motherAddress: '',
    motherCity: '',
    motherState: '',
    motherZip: '',
    motherCountry: defaultCountry,
    motherEmail: '',
    // Propietario de la camada
    litterOwnerName: '',
    litterOwnerSignature: '',
    litterOwnerAddress: '',
    litterOwnerCity: '',
    litterOwnerState: '',
    litterOwnerZip: '',
    litterOwnerCountry: defaultCountry,
    litterOwnerEmail: '',
    // Legal terms acceptance
    legalTermsAccepted: false,
  });

  type LitterPuppyFormItem = {
    id: string;
    name: string;
    gender: 'Macho' | 'Hembra';
    color: string;
    microchip: string;
    photoFile: File | null;
    photoPreviewUrl: string | null;
    uploadedPhotoUrl?: string;
    puppyRegNumber?: string;
  };

  const createBlankPuppy = (index: number, gender: 'Macho' | 'Hembra' = 'Macho'): LitterPuppyFormItem => ({
    id: `pup-${Date.now()}-${index}-${Math.random().toString(36).slice(2, 6)}`,
    name: '',
    gender,
    color: '',
    microchip: '',
    photoFile: null,
    photoPreviewUrl: null,
  });

  const [puppiesList, setPuppiesList] = useState<LitterPuppyFormItem[]>([
    { id: 'pup-1', name: '', gender: 'Macho', color: '', microchip: '', photoFile: null, photoPreviewUrl: null },
    { id: 'pup-2', name: '', gender: 'Macho', color: '', microchip: '', photoFile: null, photoPreviewUrl: null },
    { id: 'pup-3', name: '', gender: 'Macho', color: '', microchip: '', photoFile: null, photoPreviewUrl: null },
    { id: 'pup-4', name: '', gender: 'Hembra', color: '', microchip: '', photoFile: null, photoPreviewUrl: null },
    { id: 'pup-5', name: '', gender: 'Hembra', color: '', microchip: '', photoFile: null, photoPreviewUrl: null },
    { id: 'pup-6', name: '', gender: 'Hembra', color: '', microchip: '', photoFile: null, photoPreviewUrl: null },
  ]);

  const [litterReceiptFile, setLitterReceiptFile] = useState<File | null>(null);
  const [camadaVideoResult, setCamadaVideoResult] = useState<{ trackingId: string; url: string } | null>(null);
  const [litterSubmitted, setLitterSubmitted] = useState(false);
  const [isGeneratingLitterPdf, setIsGeneratingLitterPdf] = useState(false);
  const [permBatchContext, setPermBatchContext] = useState<LitterContextForPermanente | null>(null);
  const [isPermBatchModalOpen, setIsPermBatchModalOpen] = useState(false);

  // ==========================================
  // 4B. CAMBIO DE PROPIETARIO DATA
  // ==========================================
  const [ownerChangeData, setOwnerChangeData] = useState({
    regNumber: '',
    microchip: '',
    dogName: '',
    breed: 'American Bully',
    previousOwner: '',
    newOwnerName: '',
    newOwnerPhone: '',
    newOwnerEmail: '',
    newOwnerAddress: '',
    newOwnerCityState: '',
    newOwnerCountry: defaultCountry,
    transferDate: new Date().toISOString().split('T')[0],
    notes: '',
  });
  const [ownerChangeEndorsementFile, setOwnerChangeEndorsementFile] = useState<File | null>(null);
  const [ownerChangeReceiptFile, setOwnerChangeReceiptFile] = useState<File | null>(null);
  const [ownerChangeSubmitted, setOwnerChangeSubmitted] = useState(false);
  const [isLookingUpOwnerChangeDog, setIsLookingUpOwnerChangeDog] = useState(false);
  const [ownerChangeLookupMessage, setOwnerChangeLookupMessage] = useState<string | null>(null);

  // Submission status & tracking folios
  const [submittingProcedure, setSubmittingProcedure] = useState<string | null>(null);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [submittedFolios, setSubmittedFolios] = useState<Record<string, string>>({});
  const [emailSentMap, setEmailSentMap] = useState<Record<string, boolean>>({});
  const [emailErrorMap, setEmailErrorMap] = useState<Record<string, string>>({});

  // Helper to add a puppy
  const handleAddPuppy = () => {
    if (puppiesList.length >= 12) {
      setSubmitError('El formato oficial contempla hasta 12 cachorros por registro.');
      return;
    }
    const nextIdx = puppiesList.length + 1;
    setPuppiesList((prev) => [...prev, createBlankPuppy(nextIdx, 'Macho')]);
  };

  // Helper to remove a puppy
  const handleRemovePuppy = (index: number) => {
    if (puppiesList.length <= 1) return;
    setPuppiesList((prev) => {
      const target = prev[index];
      if (target?.photoPreviewUrl && target.photoPreviewUrl.startsWith('blob:')) {
        try {
          URL.revokeObjectURL(target.photoPreviewUrl);
        } catch {}
      }
      return prev.filter((_, i) => i !== index);
    });
  };

  // Sync puppy cards to Total Machos + Total Hembras (capped at 12)
  const handleSyncPuppiesToCounts = () => {
    const males = Math.max(0, Number(litterData.totalMales) || 0);
    const females = Math.max(0, Number(litterData.totalFemales) || 0);
    const totalRequested = Math.min(12, Math.max(1, males + females));
    const existingMales = puppiesList.filter((p) => p.gender === 'Macho');
    const existingFemales = puppiesList.filter((p) => p.gender === 'Hembra');

    const targetMalesCount = Math.min(males, totalRequested);
    const targetFemalesCount = Math.min(females, totalRequested - targetMalesCount);

    const nextList: LitterPuppyFormItem[] = [];
    for (let i = 0; i < targetMalesCount; i++) {
      nextList.push(existingMales[i] || createBlankPuppy(i + 1, 'Macho'));
    }
    for (let i = 0; i < targetFemalesCount; i++) {
      nextList.push(existingFemales[i] || createBlankPuppy(targetMalesCount + i + 1, 'Hembra'));
    }
    if (nextList.length === 0) {
      nextList.push(createBlankPuppy(1, 'Macho'));
    }
    setPuppiesList(nextList);
  };

  const handlePuppyPhotoChange = (index: number, file: File | null) => {
    setPuppiesList((prev) =>
      prev.map((item, idx) => {
        if (idx !== index) return item;
        if (item.photoPreviewUrl && item.photoPreviewUrl.startsWith('blob:')) {
          try {
            URL.revokeObjectURL(item.photoPreviewUrl);
          } catch {}
        }
        return {
          ...item,
          photoFile: file,
          photoPreviewUrl: file ? URL.createObjectURL(file) : null,
          uploadedPhotoUrl: file ? undefined : item.uploadedPhotoUrl,
        };
      })
    );
  };

  // ==========================================
  // SUBMISSION HANDLERS
  // ==========================================
  const handleF1Submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitError(null);
    if (!f1ReceiptFile) {
      setSubmitError('Por favor sube la fotografía de tu depósito o comprobante de pago.');
      return;
    }
    setSubmittingProcedure('f1');
    try {
      const enrichedPayload = representative
        ? { ...f1Data, tramitadoPorRepresentante: representative.name, delegacionPais: representative.country || defaultCountry }
        : f1Data;
      const res = await submitOnlineTramite({
        procedureType: 'f1',
        applicantName: f1Data.owner || f1Data.breeder || 'Solicitante F1',
        applicantEmail: f1Data.email,
        applicantPhone: f1Data.phone,
        dogName: f1Data.dogName,
        regNumber: f1Data.microchip || '',
        formPayload: enrichedPayload,
        files: {
          fotoLateral: f1PhotoLateral,
          fotoFrontal: f1PhotoFrontal,
          fotoPosterior: f1PhotoRear,
          comprobantePago: f1ReceiptFile,
        },
      });
      if (!res.success) {
        setSubmitError(res.error || 'No se pudo enviar la solicitud F1.');
        return;
      }
      if (res.trackingFolio) {
        setSubmittedFolios((prev) => ({ ...prev, f1: res.trackingFolio! }));
      }
      setEmailSentMap((prev) => ({ ...prev, f1: Boolean(res.emailSent) }));
      if (res.emailError) {
        setEmailErrorMap((prev) => ({ ...prev, f1: res.emailError! }));
      }
      setF1Submitted(true);
      onTramiteSubmitted?.({
        procedureType: 'f1',
        trackingFolio: res.trackingFolio,
        dogName: f1Data.dogName,
        regNumber: f1Data.microchip || '',
        breed: f1Data.breed,
        details: `Registro Inicial F1 — Ejemplar: ${f1Data.dogName} (${f1Data.breed}). Propietario: ${f1Data.owner}. País: ${f1Data.country}.`,
      });
      try {
        confetti({
          particleCount: 50,
          spread: 60,
          origin: { y: 0.6 },
          colors: ['#D4AF37', '#FFE885', '#FFFFFF'],
        });
      } catch {}
    } finally {
      setSubmittingProcedure(null);
    }
  };

  const handlePermanentSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitError(null);
    if (!permanentReceiptFile) {
      setSubmitError('Por favor sube la fotografía de tu depósito o comprobante de pago.');
      return;
    }
    setSubmittingProcedure('permanent');
    try {
      const enrichedPayload = representative
        ? { ...permanentData, tramitadoPorRepresentante: representative.name, delegacionPais: representative.country || defaultCountry }
        : permanentData;
      const res = await submitOnlineTramite({
        procedureType: 'permanent',
        applicantName: permanentData.owner || permanentData.breeder || 'Solicitante Permanente',
        applicantEmail: permanentData.email,
        applicantPhone: permanentData.phone,
        dogName: permanentData.dogName,
        regNumber: permanentData.previousReg || permanentData.microchip || '',
        formPayload: enrichedPayload,
        files: {
          fotoEjemplar: permanentDogPhoto,
          comprobantePago: permanentReceiptFile,
        },
      });
      if (!res.success) {
        setSubmitError(res.error || 'No se pudo enviar el trámite Permanente.');
        return;
      }
      if (res.trackingFolio) {
        setSubmittedFolios((prev) => ({ ...prev, permanent: res.trackingFolio! }));
      }
      setEmailSentMap((prev) => ({ ...prev, permanent: Boolean(res.emailSent) }));
      if (res.emailError) {
        setEmailErrorMap((prev) => ({ ...prev, permanent: res.emailError! }));
      }
      setPermanentSubmitted(true);
      onTramiteSubmitted?.({
        procedureType: 'permanent',
        trackingFolio: res.trackingFolio,
        dogName: permanentData.dogName,
        regNumber: permanentData.previousReg || permanentData.microchip || '',
        breed: permanentData.breed,
        details: `Registro Permanente — Ejemplar: ${permanentData.dogName} (${permanentData.breed}). Padre: ${permanentData.sireReg}, Madre: ${permanentData.damReg}. País: ${permanentData.country}.`,
      });
      try {
        confetti({
          particleCount: 60,
          spread: 65,
          origin: { y: 0.6 },
          colors: ['#FFE885', '#D4AF37', '#60A5FA', '#FFFFFF'],
        });
      } catch {}
    } finally {
      setSubmittingProcedure(null);
    }
  };

  const handleHomoSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitError(null);
    if (!homoPedigreePhoto) {
      setSubmitError('Por favor sube la fotografía o escaneo del certificado previo para cotejar los datos del ejemplar.');
      return;
    }
    if (!homoReceiptFile) {
      setSubmitError('Por favor sube la fotografía de tu depósito o comprobante de pago.');
      return;
    }
    setSubmittingProcedure('homologation');
    try {
      const enrichedPayload = {
        ...homoData,
        pedigree4G: homoPedigree,
        ...(representative
          ? { tramitadoPorRepresentante: representative.name, delegacionPais: representative.country || defaultCountry }
          : {}),
      };
      const res = await submitOnlineTramite({
        procedureType: 'homologation',
        applicantName: homoData.owner || homoData.breeder || 'Solicitante Homologación',
        applicantEmail: homoData.email,
        applicantPhone: homoData.phone,
        dogName: homoData.dogName,
        regNumber: homoData.originalReg || homoData.microchip || '',
        formPayload: enrichedPayload,
        files: {
          fotoEjemplar: homoDogPhoto,
          certificadoPrevio: homoPedigreePhoto,
          comprobantePago: homoReceiptFile,
        },
      });
      if (!res.success) {
        setSubmitError(res.error || 'No se pudo enviar la solicitud de Homologación.');
        return;
      }
      if (res.trackingFolio) {
        setSubmittedFolios((prev) => ({ ...prev, homologation: res.trackingFolio! }));
      }
      setEmailSentMap((prev) => ({ ...prev, homologation: Boolean(res.emailSent) }));
      if (res.emailError) {
        setEmailErrorMap((prev) => ({ ...prev, homologation: res.emailError! }));
      }
      setHomoSubmitted(true);
      onTramiteSubmitted?.({
        procedureType: 'homologation',
        trackingFolio: res.trackingFolio,
        dogName: homoData.dogName,
        regNumber: homoData.originalReg || homoData.microchip || '',
        breed: homoData.breed,
        details: `Homologación (${homoData.originalClub}: ${homoData.originalReg}) — Ejemplar: ${homoData.dogName}. Propietario: ${homoData.owner}. País: ${homoData.country}.`,
      });
      try {
        confetti({
          particleCount: 60,
          spread: 65,
          origin: { y: 0.6 },
          colors: ['#D4AF37', '#10B981', '#FFFFFF'],
        });
      } catch {}
    } finally {
      setSubmittingProcedure(null);
    }
  };

  const buildCurrentPermanenteBatchContext = (trackingFolio?: string): LitterContextForPermanente => {
    const cleanFolio = (trackingFolio || submittedFolios.litter || 'CAM2026').replace(/[^A-Za-z0-9]/g, '').toUpperCase();
    return {
      trackingFolio: trackingFolio || submittedFolios.litter || '',
      breed: litterData.breed,
      birthDate: litterData.birthDate,
      fatherName: litterData.fatherName,
      fatherInbr: litterData.fatherInbr,
      motherName: litterData.motherName,
      motherInbr: litterData.motherInbr,
      litterOwnerName: litterData.litterOwnerName || litterData.motherOwner || litterData.fatherOwner,
      litterOwnerSignature: litterData.litterOwnerSignature,
      litterOwnerCity: litterData.litterOwnerCity,
      litterOwnerCountry: litterData.litterOwnerCountry,
      puppies: puppiesList.map((p, idx) => ({
        name: p.name || `Cachorro ${idx + 1} (${p.gender})`,
        gender: p.gender,
        color: p.color,
        microchip: p.microchip,
        puppyRegNumber: p.puppyRegNumber || `${cleanFolio}-${String(idx + 1).padStart(2, '0')}`,
        photoUrl: p.uploadedPhotoUrl || p.photoPreviewUrl || undefined,
      })),
    };
  };

  const handleOpenPermanenteBatchModal = () => {
    setPermBatchContext(buildCurrentPermanenteBatchContext());
    setIsPermBatchModalOpen(true);
  };

  const handleLitterSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitError(null);
    if (!litterData.legalTermsAccepted) {
      setSubmitError('Debes aceptar la declaración de veracidad y propiedad de la camada.');
      return;
    }
    const missingColorIdx = puppiesList.findIndex((p) => !p.color.trim());
    if (missingColorIdx !== -1) {
      setSubmitError(`Por favor captura el color / marcas del Cachorro #${missingColorIdx + 1}.`);
      return;
    }
    const missingPhotoIdx = puppiesList.findIndex((p) => !p.photoFile && !p.uploadedPhotoUrl);
    if (missingPhotoIdx !== -1) {
      setSubmitError(
        `Control Anti-Fraude obligatorio: por favor sube la fotografía individual del Cachorro #${missingPhotoIdx + 1} antes de enviar.`
      );
      return;
    }
    if (!litterReceiptFile) {
      setSubmitError('Por favor sube la fotografía de tu depósito o comprobante de pago de la camada.');
      return;
    }
    setSubmittingProcedure('litter');
    try {
      const extraAtt: Record<string, string> = {};
      if (camadaVideoResult?.url) extraAtt.videoCamadaEnVivo = camadaVideoResult.url;
      if (repLitterVideoUrl.trim()) extraAtt.videoCamadaUrl = repLitterVideoUrl.trim();

      const filesMap: Record<string, File | null | undefined> = {
        comprobantePago: litterReceiptFile,
      };
      puppiesList.forEach((pup, idx) => {
        if (pup.photoFile) {
          filesMap[`puppyPhoto_${idx}`] = pup.photoFile;
        }
      });

      const serialBase = `CAM${Date.now().toString().slice(-4)}`;
      const cleanPuppies = puppiesList.map((pup, idx) => ({
        id: pup.id,
        name: pup.name.trim(),
        gender: pup.gender,
        color: pup.color.trim(),
        microchip: pup.microchip.trim(),
        puppyRegNumber: pup.puppyRegNumber || `${serialBase}-${String(idx + 1).padStart(2, '0')}`,
        photoUrl: pup.uploadedPhotoUrl || '',
      }));

      const enrichedPayload = {
        ...litterData,
        puppies: cleanPuppies,
        videoTrackingId: camadaVideoResult?.trackingId || '',
        ...(representative
          ? { tramitadoPorRepresentante: representative.name, delegacionPais: representative.country || defaultCountry }
          : {}),
      };
      const res = await submitOnlineTramite({
        procedureType: 'litter',
        applicantName: litterData.litterOwnerName || litterData.motherOwner || litterData.fatherOwner || 'Criador Camada',
        applicantEmail: litterData.litterOwnerEmail || litterData.motherEmail || litterData.fatherEmail || '',
        applicantPhone: '',
        dogName: `Camada ${litterData.breed} (${litterData.fatherName || litterData.fatherInbr} x ${litterData.motherName || litterData.motherInbr})`,
        regNumber: `${litterData.fatherInbr || 'PADRE'} / ${litterData.motherInbr || 'MADRE'}`,
        formPayload: enrichedPayload,
        files: filesMap,
        extraAttachments: Object.keys(extraAtt).length > 0 ? extraAtt : undefined,
      });
      if (!res.success) {
        setSubmitError(res.error || 'No se pudo enviar el registro de camada.');
        return;
      }

      const returnedPuppies = Array.isArray(res.item?.formPayload?.puppies)
        ? res.item!.formPayload.puppies
        : cleanPuppies;
      const issuedPrefix = (res.trackingFolio || serialBase).replace(/[^A-Za-z0-9]/g, '').toUpperCase();
      setPuppiesList((prev) =>
        prev.map((p, idx) => ({
          ...p,
          uploadedPhotoUrl: returnedPuppies[idx]?.photoUrl || p.uploadedPhotoUrl,
          puppyRegNumber: `${issuedPrefix}-${String(idx + 1).padStart(2, '0')}`,
        }))
      );

      if (res.trackingFolio) {
        setSubmittedFolios((prev) => ({ ...prev, litter: res.trackingFolio! }));
      }
      setEmailSentMap((prev) => ({ ...prev, litter: Boolean(res.emailSent) }));
      if (res.emailError) {
        setEmailErrorMap((prev) => ({ ...prev, litter: res.emailError! }));
      }
      setLitterSubmitted(true);
      onTramiteSubmitted?.({
        procedureType: 'litter',
        trackingFolio: res.trackingFolio,
        dogName: `Camada ${litterData.breed}`,
        regNumber: `${litterData.fatherInbr} / ${litterData.motherInbr}`,
        breed: litterData.breed,
        details: `Camada ${litterData.breed} (${puppiesList.length} cachorros con foto anti-fraude: ${litterData.totalMales}M / ${litterData.totalFemales}H). Padre: ${litterData.fatherInbr}, Madre: ${litterData.motherInbr}. Titular: ${litterData.litterOwnerName}.`,
      });
      try {
        confetti({
          particleCount: 70,
          spread: 70,
          origin: { y: 0.6 },
          colors: ['#D4AF37', '#FFE885', '#E11D48', '#FFFFFF'],
        });
      } catch {}
    } finally {
      setSubmittingProcedure(null);
    }
  };

  const handleLookupDogForOwnerChange = async () => {
    const q = (ownerChangeData.regNumber || ownerChangeData.microchip).trim();
    if (!q) {
      setOwnerChangeLookupMessage('Escribe un N° de Registro INBR o Microchip para buscar al ejemplar.');
      return;
    }
    setIsLookingUpOwnerChangeDog(true);
    setOwnerChangeLookupMessage(null);
    try {
      const found = await searchDogOnlineAndOffline(q);
      if (found) {
        setOwnerChangeData((prev) => ({
          ...prev,
          regNumber: found.regNumber || prev.regNumber,
          microchip: found.microchip || prev.microchip,
          dogName: found.name || prev.dogName,
          breed: found.breed || prev.breed,
          previousOwner: found.owner || prev.previousOwner,
        }));
        setOwnerChangeLookupMessage(`Ejemplar localizado: ${found.name} (${found.regNumber}).`);
      } else {
        setOwnerChangeLookupMessage('No se encontró automáticamente; puedes llenar los datos del ejemplar manualmente.');
      }
    } finally {
      setIsLookingUpOwnerChangeDog(false);
    }
  };

  const handleOwnerChangeSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitError(null);
    if (!ownerChangeEndorsementFile) {
      setSubmitError('Por favor adjunta la fotografía del certificado actual o carta de cesión / endoso.');
      return;
    }
    if (!ownerChangeReceiptFile) {
      setSubmitError('Por favor sube la fotografía de tu depósito o comprobante de pago de Cambio de Propietario.');
      return;
    }
    setSubmittingProcedure('owner_change');
    try {
      const enrichedPayload = representative
        ? { ...ownerChangeData, tramitadoPorRepresentante: representative.name, delegacionPais: representative.country || defaultCountry }
        : ownerChangeData;
      const res = await submitOnlineTramite({
        procedureType: 'owner_change',
        applicantName: ownerChangeData.newOwnerName,
        applicantEmail: ownerChangeData.newOwnerEmail,
        applicantPhone: ownerChangeData.newOwnerPhone,
        dogName: ownerChangeData.dogName,
        regNumber: ownerChangeData.regNumber || ownerChangeData.microchip,
        formPayload: enrichedPayload,
        files: {
          certificadoEndosado: ownerChangeEndorsementFile,
          comprobantePago: ownerChangeReceiptFile,
        },
      });
      if (!res.success) {
        setSubmitError(res.error || 'No se pudo enviar el trámite de Cambio de Propietario.');
        return;
      }
      if (res.trackingFolio) {
        setSubmittedFolios((prev) => ({ ...prev, owner_change: res.trackingFolio! }));
      }
      setEmailSentMap((prev) => ({ ...prev, owner_change: Boolean(res.emailSent) }));
      if (res.emailError) {
        setEmailErrorMap((prev) => ({ ...prev, owner_change: res.emailError! }));
      }
      setOwnerChangeSubmitted(true);
      onTramiteSubmitted?.({
        procedureType: 'owner_change',
        trackingFolio: res.trackingFolio,
        dogName: ownerChangeData.dogName,
        regNumber: ownerChangeData.regNumber || ownerChangeData.microchip,
        breed: ownerChangeData.breed,
        details: `Cambio de Propietario — ${ownerChangeData.dogName} (${ownerChangeData.regNumber}): ${ownerChangeData.previousOwner} → ${ownerChangeData.newOwnerName}.`,
      });
      try {
        confetti({
          particleCount: 55,
          spread: 65,
          origin: { y: 0.6 },
          colors: ['#D4AF37', '#10B981', '#FFE885'],
        });
      } catch {}
    } finally {
      setSubmittingProcedure(null);
    }
  };

  // Helper to trigger filled PDF downloads
  const handleDownloadFilledF1Pdf = () => {
    const pdf = generateIndividualFormPdf({
      procedureType: 'F1',
      dogName: f1Data.dogName,
      breed: f1Data.breed,
      gender: f1Data.gender,
      dob: f1Data.dob,
      color: f1Data.color,
      microchip: f1Data.microchip,
      breeder: f1Data.breeder,
      owner: f1Data.owner,
      phone: f1Data.phone,
      email: f1Data.email,
      street: f1Data.street,
      number: f1Data.number,
      neighborhood: f1Data.neighborhood,
      postalCode: f1Data.postalCode,
      cityState: f1Data.cityState,
      country: f1Data.country,
    }, false);
    pdf.save(`INBR_Formato_F1_${f1Data.dogName || 'Ejemplar'}.pdf`);
  };

  const handleDownloadFilledPermanentPdf = () => {
    const pdf = generateIndividualFormPdf({
      procedureType: 'PERMANENTE',
      dogName: permanentData.dogName,
      breed: permanentData.breed,
      gender: permanentData.gender,
      dob: permanentData.dob,
      color: permanentData.color,
      microchip: permanentData.microchip,
      breeder: permanentData.breeder || permanentData.sellerName,
      owner: permanentData.owner,
      phone: permanentData.phone,
      email: permanentData.email,
      street: permanentData.street,
      number: permanentData.number,
      neighborhood: permanentData.neighborhood,
      postalCode: permanentData.postalCode,
      cityState: permanentData.cityState,
      country: permanentData.country,
      sire: [permanentData.sireName, permanentData.sireReg ? `INBR: ${permanentData.sireReg}` : ''].filter(Boolean).join(' • '),
      sireReg: permanentData.sireReg,
      dam: [permanentData.damName, permanentData.damReg ? `INBR: ${permanentData.damReg}` : ''].filter(Boolean).join(' • '),
      damReg: permanentData.damReg,
    }, false);
    pdf.save(`INBR_Formato_Permanente_${permanentData.dogName || 'Ejemplar'}.pdf`);
  };

  const handleOpenSinglePermanenteSheetPreview = () => {
    const cleanFolio = permanentData.previousReg.trim() || `PERM-${Date.now().toString().slice(-4)}`;
    setPermBatchContext({
      trackingFolio: cleanFolio,
      breed: permanentData.breed || 'American Bully',
      birthDate: permanentData.dob || '',
      fatherName: permanentData.sireName || 'PADRE REGISTRADO INBR',
      fatherInbr: permanentData.sireReg || '',
      motherName: permanentData.damName || 'MADRE REGISTRADA INBR',
      motherInbr: permanentData.damReg || '',
      litterOwnerName: permanentData.sellerName || permanentData.breeder || permanentData.owner || 'VENDEDOR',
      litterOwnerCity: permanentData.cityState,
      litterOwnerCountry: permanentData.country,
      puppies: [
        {
          name: permanentData.dogName || 'EJEMPLAR',
          gender: (permanentData.gender === 'Hembra' ? 'Hembra' : 'Macho'),
          color: permanentData.color || '',
          microchip: permanentData.microchip || '',
          puppyRegNumber: cleanFolio,
        },
      ],
    });
    setIsPermBatchModalOpen(true);
  };

  const handleDownloadFilledHomoPdf = () => {
    const pdf = generateIndividualFormPdf({
      procedureType: 'HOMOLOGACION',
      dogName: homoData.dogName,
      breed: homoData.breed,
      gender: homoData.gender,
      dob: homoData.dob,
      color: homoData.color,
      microchip: homoData.microchip,
      breeder: homoData.breeder,
      owner: homoData.owner,
      phone: homoData.phone,
      email: homoData.email,
      street: homoData.street,
      number: homoData.number,
      neighborhood: homoData.neighborhood,
      postalCode: homoData.postalCode,
      cityState: homoData.cityState,
      country: homoData.country,
      sire: homoPedigree.sire?.name,
      sireColor: homoPedigree.sire?.color,
      dam: homoPedigree.dam?.name,
      damColor: homoPedigree.dam?.color,
      sireSire: homoPedigree.sireSire?.name,
      sireSireColor: homoPedigree.sireSire?.color,
      sireDam: homoPedigree.sireDam?.name,
      sireDamColor: homoPedigree.sireDam?.color,
      damSire: homoPedigree.damSire?.name,
      damSireColor: homoPedigree.damSire?.color,
      damDam: homoPedigree.damDam?.name,
      damDamColor: homoPedigree.damDam?.color,
    }, false);
    pdf.save(`INBR_Formato_Homologacion_${homoData.dogName || 'Ejemplar'}.pdf`);
  };

  const handleDownloadFilledLitterPdf = async () => {
    setIsGeneratingLitterPdf(true);
    try {
      const pdf = await buildLitterFormPdfWithPhotos(
        {
          trackingFolio: submittedFolios.litter || undefined,
          breed: litterData.breed,
          birthDate: litterData.birthDate,
          matingDate: litterData.matingDate,
          totalMales: litterData.totalMales,
          totalFemales: litterData.totalFemales,
          fatherInbr: litterData.fatherInbr,
          fatherName: litterData.fatherName,
          fatherOwner: litterData.fatherOwner,
          fatherOwnerSignature: litterData.fatherOwnerSignature,
          fatherCoOwner: litterData.fatherCoOwner,
          fatherCoOwnerSignature: litterData.fatherCoOwnerSignature,
          fatherAddress: litterData.fatherAddress,
          fatherCity: litterData.fatherCity,
          fatherState: litterData.fatherState,
          fatherZip: litterData.fatherZip,
          fatherCountry: litterData.fatherCountry,
          fatherEmail: litterData.fatherEmail,
          motherInbr: litterData.motherInbr,
          motherName: litterData.motherName,
          motherOwner: litterData.motherOwner,
          motherOwnerSignature: litterData.motherOwnerSignature,
          motherCoOwner: litterData.motherCoOwner,
          motherCoOwnerSignature: litterData.motherCoOwnerSignature,
          motherAddress: litterData.motherAddress,
          motherCity: litterData.motherCity,
          motherState: litterData.motherState,
          motherZip: litterData.motherZip,
          motherCountry: litterData.motherCountry,
          motherEmail: litterData.motherEmail,
          litterOwnerName: litterData.litterOwnerName,
          litterOwnerSignature: litterData.litterOwnerSignature,
          litterOwnerAddress: litterData.litterOwnerAddress,
          litterOwnerCity: litterData.litterOwnerCity,
          litterOwnerState: litterData.litterOwnerState,
          litterOwnerZip: litterData.litterOwnerZip,
          litterOwnerCountry: litterData.litterOwnerCountry,
          litterOwnerEmail: litterData.litterOwnerEmail,
          puppies: puppiesList.map((p, idx) => ({
            name: p.name,
            gender: p.gender,
            color: p.color,
            microchip: p.microchip,
            puppyRegNumber: p.puppyRegNumber || `#${idx + 1}`,
            photoUrl: p.uploadedPhotoUrl,
          })),
        },
        puppiesList.map((p) => p.photoFile || p.uploadedPhotoUrl || p.photoPreviewUrl)
      );
      pdf.save(`INBR_Acta_Camada_${litterData.motherInbr || 'Oficial'}.pdf`);
    } finally {
      setIsGeneratingLitterPdf(false);
    }
  };

  return (
    <div className="space-y-5 animate-fadeIn">
      {representative && (
        <div className="p-3.5 rounded-2xl bg-[#18130B] border border-[#D4AF37]/60 flex flex-wrap items-center justify-between gap-2 text-xs">
          <div className="flex items-center gap-2 text-[#FFE885] font-bold">
            <ShieldCheck className="w-4 h-4 text-[#D4AF37] shrink-0" />
            <span>
              Formato Oficial llenado por Representante: <strong className="text-white">{representative.name}</strong>
            </span>
          </div>
          <span className="text-[11px] font-mono text-neutral-300">
            Delegación: {representative.country || 'Internacional'} · Envío a {INBR_OFFICIAL_EMAIL}
          </span>
        </div>
      )}

      {/* Barra superior limpia: navegación + botones compactos de Formatos PDF y Datos Bancarios */}
      {!hideTopNavBar && (
        <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-neutral-800">
          <div className="flex flex-wrap items-center gap-2">
            <a
              href="#inicio"
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[#14120D] border border-[#D4AF37]/50 text-xs font-bold text-[#FFE885] hover:bg-[#201A0E] transition-all"
              title="Regresar al Inicio"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span>Inicio</span>
            </a>

            <a
              href="#verificacion"
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-neutral-900 border border-[#D4AF37]/40 text-xs font-bold text-[#FFE885] hover:bg-[#1E190E] transition-all"
            >
              <GitBranch className="w-3.5 h-3.5 text-[#D4AF37]" />
              <span>Consultar Árbol Genealógico (4G) →</span>
            </a>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => {
                setShowBlankPdfBanner((prev) => !prev);
                setShowBankInfo(false);
              }}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-bold border transition-all cursor-pointer ${
                showBlankPdfBanner
                  ? 'bg-gold-gradient text-black border-[#D4AF37] font-black shadow'
                  : 'bg-[#17130B] border-[#D4AF37]/60 text-[#FFE885] hover:bg-[#241D10]'
              }`}
            >
              <Printer className="w-3.5 h-3.5" />
              <span>Formatos en Blanco PDF</span>
              {showBlankPdfBanner ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
            </button>

            <button
              type="button"
              onClick={() => {
                setShowBankInfo((prev) => !prev);
                setShowBlankPdfBanner(false);
              }}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-bold border transition-all cursor-pointer ${
                showBankInfo
                  ? 'bg-gold-gradient text-black border-[#D4AF37] font-black shadow'
                  : 'bg-[#17130B] border-[#D4AF37]/60 text-[#FFE885] hover:bg-[#241D10]'
              }`}
            >
              <CreditCard className="w-3.5 h-3.5" />
              <span>Cuentas BBVA / OXXO</span>
              {showBankInfo ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
            </button>
          </div>
        </div>
      )}

      {/* Cajón opcional: Formatos PDF en Blanco */}
      {showBlankPdfBanner && (
        <div className="p-4 sm:p-5 rounded-2xl bg-[#16120B] border border-[#D4AF37] space-y-3 animate-fadeIn">
          <p className="text-xs text-neutral-300 leading-relaxed">
            Descarga los formatos PDF oficiales INBR en blanco, imprímelos en tamaño carta y envíalos junto con la foto de tu depósito a <strong className="text-[#FFE885]">{INBR_OFFICIAL_EMAIL}</strong>.
          </p>
          <div className="flex flex-col sm:flex-row items-center gap-2.5">
            <button
              type="button"
              onClick={() => downloadBlankIndividualPdf('F1')}
              className="w-full sm:w-auto flex items-center justify-center gap-2 px-4 py-2 rounded-xl bg-gold-gradient text-black font-black text-xs hover:brightness-110 transition-all shadow cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" />
              <span>Formato Individual PDF (F1 / Permanente)</span>
            </button>
            <button
              type="button"
              onClick={downloadBlankLitterPdf}
              className="w-full sm:w-auto flex items-center justify-center gap-2 px-4 py-2 rounded-xl bg-[#1E190E] border border-[#D4AF37] text-[#FFE885] font-bold text-xs hover:bg-[#2A2214] transition-all shadow cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" />
              <span>Formato de Camada PDF (2 Pág.)</span>
            </button>
          </div>
        </div>
      )}

      {/* Cajón opcional: Datos Bancarios */}
      {showBankInfo && (
        <div className="p-4 sm:p-5 rounded-2xl bg-[#16120B] border border-[#D4AF37] flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 animate-fadeIn">
          <div className="text-xs text-neutral-300 leading-relaxed space-y-1.5">
            <p>Realiza tu depósito en ventanilla bancaria, transferencia SPEI o tiendas OXXO.</p>
            <p className="text-amber-300 font-semibold">
              El pago del trámite NO incluye envío físico; los precios y costos generales varían según el país.
            </p>
            <p className="text-[#FFE885] font-semibold">Sube la foto de tu depósito al final del formulario para enviarlo a {INBR_OFFICIAL_EMAIL}.</p>
          </div>
          <div className="text-left sm:text-right text-xs space-y-1 bg-black/70 p-3 rounded-xl border border-neutral-800 shrink-0 w-full sm:w-auto">
            <div>Banco: <strong className="text-white">BBVA México</strong></div>
            <div>Beneficiario: <strong className="text-[#FFE885]">Jonathan García / INBR</strong></div>
            <div>N° Tarjeta: <strong className="font-mono text-white text-sm">4152 3138 9012 7770</strong></div>
            <div>CLABE Interbancaria: <strong className="font-mono text-[#FFE885] text-xs">0121 8000 4152 3138 90</strong></div>
          </div>
        </div>
      )}

            {/* BARRA DIRECTA DE TRÁMITES EN LÍNEA (1 CLIC) */}
            <div className="bg-[#120F0A] border-2 border-[#D4AF37]/80 rounded-2xl p-1.5 shadow-xl overflow-x-auto">
              <div className="flex items-center gap-1.5 min-w-max lg:grid lg:grid-cols-5">
                {[
                  { id: 'f1', label: '1. Inicial F1', icon: Award },
                  { id: 'permanent', label: '2. Permanente', icon: BadgeCheck },
                  { id: 'homologation', label: '3. Homologación', icon: ArrowRightLeft },
                  { id: 'litter', label: '4. Camada (Cámara)', icon: Video },
                  { id: 'owner_change', label: '5. Cambio Propietario', icon: UserCheck },
                ].map((item) => {
                  const Icon = item.icon;
                  const isAct = activeTab === item.id;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => {
                        setSubmitError(null);
                        setActiveTab(item.id as any);
                      }}
                      className={`flex items-center justify-center gap-1.5 px-3 py-2.5 rounded-xl text-xs font-bold transition-all cursor-pointer whitespace-nowrap ${
                        isAct
                          ? 'bg-gold-gradient text-black font-black shadow-lg'
                          : 'text-neutral-300 hover:text-white hover:bg-[#1E190E]'
                      }`}
                    >
                      <Icon className={`w-4 h-4 shrink-0 ${isAct ? 'text-black' : 'text-[#D4AF37]'}`} />
                      <span>{item.label}</span>
                    </button>
                  );
                })}
              </div>
            </div>

            {submitError && (
              <div className="p-4 rounded-2xl bg-rose-950/60 border border-rose-500/70 text-xs text-rose-200 flex items-center gap-2.5 animate-fadeIn">
                <AlertCircle className="w-4 h-4 shrink-0 text-rose-400" />
                <span>{submitError}</span>
              </div>
            )}

        {/* ========================================================================= */}
        {/* 1. FORMULARIO F1 INICIAL (SOLO INFO DE ARRIBA, SIN PAPÁS NI ASCENDENCIA)    */}
        {/* ========================================================================= */}
        {activeTab === 'f1' && (
          <div className="max-w-4xl mx-auto rounded-3xl bg-[#12110D] border-2 border-[#D4AF37]/50 p-6 sm:p-10 shadow-2xl animate-fadeIn">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between pb-5 mb-6 border-b border-neutral-800 gap-4">
              <div>
                <span className="text-xs font-mono text-[#FFE885] font-bold uppercase tracking-wider block mb-1">
                  INBR CERTIFIED • TRAMITACIÓN F1 INICIAL
                </span>
                <h3 className="text-2xl font-bold text-white font-serif-luxury">
                  Formulario F1 de Registro Inicial Base
                </h3>
                <p className="text-xs text-neutral-400 mt-1">
                  Para ejemplares fundadores o cachorros nuevos. Solo requiere los datos generales del perro y dirección de envío (sin ascendencia).
                </p>
              </div>

              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => downloadBlankIndividualPdf('F1')}
                  className="flex items-center gap-1.5 px-3 py-2 rounded-xl bg-black border border-[#D4AF37]/60 text-[#FFE885] text-xs font-bold hover:bg-[#1C160B] transition-all cursor-pointer"
                  title="Descargar Formato F1 en Blanco"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>PDF en Blanco</span>
                </button>
              </div>
            </div>

            {!f1Submitted ? (
              <form onSubmit={handleF1Submit} className="space-y-6">
                {/* 1. Datos del Ejemplar */}
                <div className="space-y-4">
                  <h4 className="text-xs font-mono text-[#FFE885] font-bold uppercase tracking-wider pb-1 border-b border-neutral-800 flex items-center gap-2">
                    <Award className="w-4 h-4 text-[#D4AF37]" />
                    <span>Datos Oficiales del Ejemplar</span>
                  </h4>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div>
                      <label className="block text-xs font-semibold text-neutral-300 mb-1.5">
                        Nombre del Ejemplar *
                      </label>
                      <input
                        type="text"
                        required
                        value={f1Data.dogName}
                        onChange={(e) => setF1Data({ ...f1Data, dogName: e.target.value })}
                        placeholder="ej: TITAN BLOOD BULLSEYE"
                        className="w-full px-4 py-2.5 rounded-xl bg-[#080808] border border-neutral-700 text-xs sm:text-sm text-white focus:outline-none focus:border-[#D4AF37]"
                      />
                    </div>

                    <div>
                      <label className="block text-xs font-semibold text-neutral-300 mb-1.5">
                        Raza *
                      </label>
                      <input
                        type="text"
                        required
                        value={f1Data.breed}
                        onChange={(e) => setF1Data({ ...f1Data, breed: e.target.value })}
                        placeholder="American Bully, Exotic Bull, APBT, French Bulldog, etc."
                        className="w-full px-4 py-2.5 rounded-xl bg-[#080808] border border-neutral-700 text-xs sm:text-sm text-white focus:outline-none focus:border-[#D4AF37]"
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                    <div>
                      <label className="block text-xs font-semibold text-neutral-300 mb-1.5">
                        Sexo *
                      </label>
                      <select
                        value={f1Data.gender}
                        onChange={(e) => setF1Data({ ...f1Data, gender: e.target.value })}
                        className="w-full px-4 py-2.5 rounded-xl bg-[#080808] border border-neutral-700 text-xs sm:text-sm text-white focus:outline-none focus:border-[#D4AF37]"
                      >
                        <option value="Macho">Macho</option>
                        <option value="Hembra">Hembra</option>
                      </select>
                    </div>

                    <div>
                      <label className="block text-xs font-semibold text-neutral-300 mb-1.5">
                        Color *
                      </label>
                      <input
                        type="text"
                        required
                        value={f1Data.color}
                        onChange={(e) => setF1Data({ ...f1Data, color: e.target.value })}
                        placeholder="ej: Lilac Tri-Color, Champagne, Blue & White"
                        className="w-full px-4 py-2.5 rounded-xl bg-[#080808] border border-neutral-700 text-xs sm:text-sm text-white focus:outline-none focus:border-[#D4AF37]"
                      />
                    </div>

                    <div>
                      <label className="block text-xs font-semibold text-neutral-300 mb-1.5">
                        Fecha de Nacimiento *
                      </label>
                      <input
                        type="date"
                        required
                        value={f1Data.dob}
                        onChange={(e) => setF1Data({ ...f1Data, dob: e.target.value })}
                        className="w-full px-4 py-2.5 rounded-xl bg-[#080808] border border-neutral-700 text-xs sm:text-sm text-white focus:outline-none focus:border-[#D4AF37]"
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                    <div>
                      <label className="block text-xs font-semibold text-neutral-300 mb-1.5">
                        No. de Microchip
                      </label>
                      <input
                        type="text"
                        value={f1Data.microchip}
                        onChange={(e) => setF1Data({ ...f1Data, microchip: e.target.value })}
                        placeholder="Microchip ISO 15 dígitos (si ya cuenta con él)"
                        className="w-full px-4 py-2.5 rounded-xl bg-[#080808] border border-neutral-700 text-xs sm:text-sm text-white font-mono focus:outline-none focus:border-[#D4AF37]"
                      />
                    </div>

                    <div>
                      <label className="block text-xs font-semibold text-neutral-300 mb-1.5">
                        Criador *
                      </label>
                      <input
                        type="text"
                        required
                        value={f1Data.breeder}
                        onChange={(e) => setF1Data({ ...f1Data, breeder: e.target.value })}
                        placeholder="Nombre del criador o kennel"
                        className="w-full px-4 py-2.5 rounded-xl bg-[#080808] border border-neutral-700 text-xs sm:text-sm text-white focus:outline-none focus:border-[#D4AF37]"
                      />
                    </div>

                    <div>
                      <label className="block text-xs font-semibold text-neutral-300 mb-1.5">
                        Propietario *
                      </label>
                      <input
                        type="text"
                        required
                        value={f1Data.owner}
                        onChange={(e) => setF1Data({ ...f1Data, owner: e.target.value })}
                        placeholder="Nombre completo del propietario"
                        className="w-full px-4 py-2.5 rounded-xl bg-[#080808] border border-neutral-700 text-xs sm:text-sm text-white focus:outline-none focus:border-[#D4AF37]"
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div>
                      <label className="block text-xs font-semibold text-neutral-300 mb-1.5">
                        Tel/cel. Propietario *
                      </label>
                      <input
                        type="tel"
                        required
                        value={f1Data.phone}
                        onChange={(e) => setF1Data({ ...f1Data, phone: e.target.value })}
                        placeholder="+52 55 1234 5678"
                        className="w-full px-4 py-2.5 rounded-xl bg-[#080808] border border-neutral-700 text-xs sm:text-sm text-white focus:outline-none focus:border-[#D4AF37]"
                      />
                    </div>

                    <div>
                      <label className="block text-xs font-semibold text-neutral-300 mb-1.5">
                        E-mail Propietario *
                      </label>
                      <input
                        type="email"
                        required
                        value={f1Data.email}
                        onChange={(e) => setF1Data({ ...f1Data, email: e.target.value })}
                        placeholder="propietario@email.com"
                        className="w-full px-4 py-2.5 rounded-xl bg-[#080808] border border-neutral-700 text-xs sm:text-sm text-white focus:outline-none focus:border-[#D4AF37]"
                      />
                    </div>
                  </div>
                </div>

                {/* 2. Dirección de Envío */}
                <div className="p-4 rounded-2xl bg-[#0A0907] border border-neutral-800 space-y-3">
                  <h4 className="text-xs font-mono text-[#FFE885] font-bold uppercase tracking-wider pb-1 border-b border-neutral-800">
                    Dirección de Envío del Certificado Físico
                  </h4>

                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                    <div className="sm:col-span-2">
                      <label className="block text-[11px] font-semibold text-neutral-300 mb-1">Calle *</label>
                      <input
                        type="text"
                        required
                        value={f1Data.street}
                        onChange={(e) => setF1Data({ ...f1Data, street: e.target.value })}
                        placeholder="ej: Av. Insurgentes Sur"
                        className="w-full px-3 py-2 rounded-xl bg-[#12110D] border border-neutral-700 text-xs text-white"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-semibold text-neutral-300 mb-1">Número (Ext / Int) *</label>
                      <input
                        type="text"
                        required
                        value={f1Data.number}
                        onChange={(e) => setF1Data({ ...f1Data, number: e.target.value })}
                        placeholder="ej: 1250 Int 4B"
                        className="w-full px-3 py-2 rounded-xl bg-[#12110D] border border-neutral-700 text-xs text-white"
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
                    <div className="sm:col-span-2">
                      <label className="block text-[11px] font-semibold text-neutral-300 mb-1">Colonia / Localidad *</label>
                      <input
                        type="text"
                        required
                        value={f1Data.neighborhood}
                        onChange={(e) => setF1Data({ ...f1Data, neighborhood: e.target.value })}
                        placeholder="ej: Del Valle"
                        className="w-full px-3 py-2 rounded-xl bg-[#12110D] border border-neutral-700 text-xs text-white"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-semibold text-neutral-300 mb-1">C.P. *</label>
                      <input
                        type="text"
                        required
                        value={f1Data.postalCode}
                        onChange={(e) => setF1Data({ ...f1Data, postalCode: e.target.value })}
                        placeholder="03100"
                        className="w-full px-3 py-2 rounded-xl bg-[#12110D] border border-neutral-700 text-xs font-mono text-white"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-semibold text-neutral-300 mb-1">Ciudad / Estado *</label>
                      <input
                        type="text"
                        required
                        value={f1Data.cityState}
                        onChange={(e) => setF1Data({ ...f1Data, cityState: e.target.value })}
                        placeholder="CDMX / México"
                        className="w-full px-3 py-2 rounded-xl bg-[#12110D] border border-neutral-700 text-xs text-white"
                      />
                    </div>
                  </div>

                  <div>
                    <label className="block text-[11px] font-semibold text-neutral-300 mb-1">País *</label>
                    <input
                      type="text"
                      required
                      value={f1Data.country}
                      onChange={(e) => setF1Data({ ...f1Data, country: e.target.value })}
                      placeholder="México"
                      className="w-full px-3 py-2 rounded-xl bg-[#12110D] border border-neutral-700 text-xs text-white"
                    />
                  </div>
                </div>

                {/* 3. Fotografías Oficiales del Ejemplar (Lateral, Frontal, Trasera) */}
                <div className="p-4 rounded-2xl bg-[#0A0907] border border-neutral-800 space-y-3">
                  <div className="flex items-center gap-2 text-xs font-bold text-[#FFE885] uppercase">
                    <Camera className="w-4 h-4 text-[#D4AF37]" />
                    <span>Fotografías Oficiales del Ejemplar *</span>
                  </div>
                  <p className="text-[11px] text-neutral-400">
                    Sube las fotografías nítidas del ejemplar (perfil lateral, frontal y trasera/mordida) para cotejar su morfología y fenotipo.
                  </p>

                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                    <div className="p-3 rounded-xl bg-[#12110D] border border-neutral-700/80 space-y-1.5">
                      <label className="block text-[11px] font-semibold text-neutral-300">Foto Lateral / Perfil *</label>
                      <input
                        type="file"
                        accept="image/*"
                        required
                        onChange={(e) => {
                          if (e.target.files && e.target.files[0]) setF1PhotoLateral(e.target.files[0]);
                        }}
                        className="w-full text-[11px] text-neutral-400 file:mr-2 file:py-1 file:px-2.5 file:rounded-lg file:border-0 file:bg-neutral-800 file:text-[#FFE885] file:text-[10px] file:font-bold cursor-pointer"
                      />
                      {f1PhotoLateral && (
                        <span className="text-[10px] text-emerald-400 font-mono block">✅ {f1PhotoLateral.name}</span>
                      )}
                    </div>

                    <div className="p-3 rounded-xl bg-[#12110D] border border-neutral-700/80 space-y-1.5">
                      <label className="block text-[11px] font-semibold text-neutral-300">Foto Frontal *</label>
                      <input
                        type="file"
                        accept="image/*"
                        required
                        onChange={(e) => {
                          if (e.target.files && e.target.files[0]) setF1PhotoFrontal(e.target.files[0]);
                        }}
                        className="w-full text-[11px] text-neutral-400 file:mr-2 file:py-1 file:px-2.5 file:rounded-lg file:border-0 file:bg-neutral-800 file:text-[#FFE885] file:text-[10px] file:font-bold cursor-pointer"
                      />
                      {f1PhotoFrontal && (
                        <span className="text-[10px] text-emerald-400 font-mono block">✅ {f1PhotoFrontal.name}</span>
                      )}
                    </div>

                    <div className="p-3 rounded-xl bg-[#12110D] border border-neutral-700/80 space-y-1.5">
                      <label className="block text-[11px] font-semibold text-neutral-300">Foto Posterior / Libre</label>
                      <input
                        type="file"
                        accept="image/*"
                        onChange={(e) => {
                          if (e.target.files && e.target.files[0]) setF1PhotoRear(e.target.files[0]);
                        }}
                        className="w-full text-[11px] text-neutral-400 file:mr-2 file:py-1 file:px-2.5 file:rounded-lg file:border-0 file:bg-neutral-800 file:text-[#FFE885] file:text-[10px] file:font-bold cursor-pointer"
                      />
                      {f1PhotoRear && (
                        <span className="text-[10px] text-emerald-400 font-mono block">✅ {f1PhotoRear.name}</span>
                      )}
                    </div>
                  </div>
                </div>

                {/* 4. Pago y Foto de Depósito */}
                <div className="p-4 rounded-2xl bg-[#14120D] border-2 border-[#D4AF37]/60 space-y-3">
                  <PaymentAndEmailNotice procedureLabel="Registro Inicial F1" />
                  <DepositPhotoUploader
                    label="Foto del Depósito / Comprobante de Pago (BBVA / OXXO / SPEI) *"
                    file={f1ReceiptFile}
                    onChange={setF1ReceiptFile}
                  />
                </div>

                {/* Action Buttons */}
                <div className="flex flex-col sm:flex-row items-center gap-3 pt-2">
                  <button
                    type="button"
                    onClick={handleDownloadFilledF1Pdf}
                    className="w-full sm:w-auto flex items-center justify-center gap-2 py-3.5 px-5 rounded-xl text-xs font-bold text-[#FFE885] bg-[#1E190E] border-2 border-[#D4AF37] hover:bg-[#2A2214] transition-all cursor-pointer"
                  >
                    <Download className="w-4 h-4 text-[#D4AF37]" />
                    <span>Descargar PDF con mis Datos</span>
                  </button>

                  <button
                    type="submit"
                    disabled={submittingProcedure === 'f1'}
                    className="w-full flex-1 flex items-center justify-center gap-2 py-3.5 px-6 rounded-xl font-black text-xs sm:text-sm text-black bg-gold-gradient hover:brightness-110 active:scale-95 transition-all shadow-xl cursor-pointer disabled:opacity-60"
                  >
                    {submittingProcedure === 'f1' ? <Loader2 className="w-4 h-4 animate-spin" /> : <Send className="w-4 h-4" />}
                    <span>{submittingProcedure === 'f1' ? 'Guardando Solicitud F1...' : 'Enviar Solicitud F1 en Línea'}</span>
                  </button>
                </div>
              </form>
            ) : (
              <div className="p-8 rounded-2xl bg-emerald-950/40 border border-emerald-500/60 text-center space-y-4 animate-fadeIn">
                <CheckCircle2 className="w-12 h-12 text-emerald-400 mx-auto" />
                <h4 className="text-xl font-bold text-white font-serif-luxury">
                  ¡Solicitud F1 Recibida Exitosamente!
                </h4>
                {submittedFolios.f1 && (
                  <div className="inline-block px-4 py-1.5 rounded-full bg-black/80 border border-[#D4AF37] text-xs font-mono font-bold text-[#FFE885]">
                    FOLIO DE SEGUIMIENTO: {submittedFolios.f1}
                  </div>
                )}
                <p className="text-xs text-neutral-300 max-w-md mx-auto leading-relaxed">
                  Tu expediente ha sido guardado en el Panel de Administración bajo el nombre <strong className="text-white">{f1Data.dogName}</strong> con todas las fotografías adjuntas y comprobante bancario.
                </p>
                {emailSentMap.f1 ? (
                  <div className="max-w-md mx-auto p-2.5 rounded-xl bg-emerald-900/40 border border-emerald-500/50 text-[11px] text-emerald-200 font-semibold">
                    Copia enviada automáticamente al correo {INBR_OFFICIAL_EMAIL}.
                  </div>
                ) : (
                  <div className="max-w-md mx-auto p-3 rounded-xl bg-amber-950/60 border border-amber-500/60 text-[11px] text-amber-200 space-y-1">
                    <div className="font-bold text-amber-300">Guardado en Bandeja INBR (Correo automático pendiente en el servidor)</div>
                    <div>Tu solicitud ya quedó registrada en el Panel Maestro, pero el servidor aún no tiene credenciales SMTP/Resend activas para enviarla directo a {INBR_OFFICIAL_EMAIL}. Usa el botón inferior para mandar copia desde tu correo.</div>
                    {emailErrorMap.f1 && <div className="text-[10px] font-mono text-amber-300/80">{emailErrorMap.f1}</div>}
                  </div>
                )}
                <div className="flex flex-wrap items-center justify-center gap-3 pt-2">
                  <button
                    onClick={handleDownloadFilledF1Pdf}
                    className="px-4 py-2 rounded-xl text-xs font-bold text-black bg-gold-gradient hover:brightness-110 shadow cursor-pointer"
                  >
                    Descargar Copia de Respaldo PDF
                  </button>
                  <a
                    href={`mailto:${INBR_OFFICIAL_EMAIL}?subject=${encodeURIComponent(`Trámite F1 INBR - ${f1Data.dogName} (${submittedFolios.f1 || 'Nuevo'})`)}&body=${encodeURIComponent(`Folio: ${submittedFolios.f1 || 'En línea'}\nTrámite: Registro Inicial F1\nEjemplar: ${f1Data.dogName}\nRaza: ${f1Data.breed}\nColor: ${f1Data.color}\nSexo: ${f1Data.gender}\nNacimiento: ${f1Data.dob}\nMicrochip: ${f1Data.microchip || 'N/A'}\nPropietario: ${f1Data.owner}\nTeléfono: ${f1Data.phone}\nEmail: ${f1Data.email}\nPaís: ${f1Data.country}`)}`}
                    className="px-4 py-2 rounded-xl text-xs font-bold text-[#FFE885] bg-[#1B160C] border border-[#D4AF37] hover:bg-[#2A2012] flex items-center gap-1.5"
                  >
                    <Mail className="w-3.5 h-3.5 text-[#D4AF37]" />
                    <span>Enviar Respaldo a {INBR_OFFICIAL_EMAIL}</span>
                  </a>
                  <button
                    onClick={() => {
                      setF1Submitted(false);
                      setF1ReceiptFile(null);
                      setF1PhotoLateral(null);
                      setF1PhotoFrontal(null);
                      setF1PhotoRear(null);
                    }}
                    className="px-4 py-2 rounded-xl text-xs font-semibold text-neutral-300 bg-neutral-800 hover:text-white cursor-pointer"
                  >
                    Registrar Otro Ejemplar
                  </button>
                </div>
              </div>
            )}
          </div>
        )}

        {/* ========================================================================= */}
        {/* 2. FORMULARIO DE REGISTRO PERMANENTE (INFO ARRIBA + N° REGISTRO DE PADRES)  */}
        {/* ========================================================================= */}
        {activeTab === 'permanent' && (
          <div className="max-w-4xl mx-auto rounded-3xl bg-[#12110D] border-2 border-[#D4AF37]/50 p-6 sm:p-10 shadow-2xl animate-fadeIn">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between pb-5 mb-6 border-b border-neutral-800 gap-4">
              <div>
                <span className="text-xs font-mono text-[#FFE885] font-bold uppercase tracking-wider block mb-1">
                  HOMOLOGACIÓN DEFINITIVA • REGISTRO PERMANENTE
                </span>
                <h3 className="text-2xl font-bold text-white font-serif-luxury">
                  Formulario de Registro Permanente INBR
                </h3>
                <p className="text-xs text-neutral-400 mt-1">
                  Para ejemplares cuyos padres ya están registrados en INBR. Solo se requieren los datos generales del perro y los dos números de registro INBR de los progenitores.
                </p>
              </div>

              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => downloadBlankIndividualPdf('PERMANENTE')}
                  className="flex items-center gap-1.5 px-3 py-2 rounded-xl bg-black border border-[#D4AF37]/60 text-[#FFE885] text-xs font-bold hover:bg-[#1C160B] transition-all cursor-pointer"
                  title="Descargar Formato Permanente en Blanco"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>PDF en Blanco</span>
                </button>
              </div>
            </div>

            {!permanentSubmitted ? (
              <form onSubmit={handlePermanentSubmit} className="space-y-6">
                {/* 1. Datos del Ejemplar */}
                <div className="space-y-4">
                  <h4 className="text-xs font-mono text-[#FFE885] font-bold uppercase tracking-wider pb-1 border-b border-neutral-800 flex items-center gap-2">
                    <BadgeCheck className="w-4 h-4 text-[#D4AF37]" />
                    <span>Datos Oficiales del Ejemplar</span>
                  </h4>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div>
                      <label className="block text-xs font-semibold text-neutral-300 mb-1.5">
                        Nombre del Ejemplar *
                      </label>
                      <input
                        type="text"
                        required
                        value={permanentData.dogName}
                        onChange={(e) => setPermanentData({ ...permanentData, dogName: e.target.value })}
                        placeholder="ej: KRONOS LEGENDARY"
                        className="w-full px-4 py-2.5 rounded-xl bg-[#080808] border border-neutral-700 text-xs sm:text-sm text-white focus:outline-none focus:border-[#D4AF37]"
                      />
                    </div>

                    <div>
                      <label className="block text-xs font-semibold text-neutral-300 mb-1.5">
                        Raza *
                      </label>
                      <input
                        type="text"
                        required
                        value={permanentData.breed}
                        onChange={(e) => setPermanentData({ ...permanentData, breed: e.target.value })}
                        placeholder="American Bully, Exotic Bull, etc."
                        className="w-full px-4 py-2.5 rounded-xl bg-[#080808] border border-neutral-700 text-xs sm:text-sm text-white focus:outline-none focus:border-[#D4AF37]"
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                    <div>
                      <label className="block text-xs font-semibold text-neutral-300 mb-1.5">Sexo *</label>
                      <select
                        value={permanentData.gender}
                        onChange={(e) => setPermanentData({ ...permanentData, gender: e.target.value })}
                        className="w-full px-4 py-2.5 rounded-xl bg-[#080808] border border-neutral-700 text-xs sm:text-sm text-white focus:outline-none focus:border-[#D4AF37]"
                      >
                        <option value="Macho">Macho</option>
                        <option value="Hembra">Hembra</option>
                      </select>
                    </div>

                    <div>
                      <label className="block text-xs font-semibold text-neutral-300 mb-1.5">Color *</label>
                      <input
                        type="text"
                        required
                        value={permanentData.color}
                        onChange={(e) => setPermanentData({ ...permanentData, color: e.target.value })}
                        placeholder="ej: Chocolate Tri, Fawn"
                        className="w-full px-4 py-2.5 rounded-xl bg-[#080808] border border-neutral-700 text-xs sm:text-sm text-white focus:outline-none focus:border-[#D4AF37]"
                      />
                    </div>

                    <div>
                      <label className="block text-xs font-semibold text-neutral-300 mb-1.5">Fecha de Nacimiento *</label>
                      <input
                        type="date"
                        required
                        value={permanentData.dob}
                        onChange={(e) => setPermanentData({ ...permanentData, dob: e.target.value })}
                        className="w-full px-4 py-2.5 rounded-xl bg-[#080808] border border-neutral-700 text-xs sm:text-sm text-white focus:outline-none focus:border-[#D4AF37]"
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                    <div>
                      <label className="block text-xs font-semibold text-neutral-300 mb-1.5">No. de Microchip</label>
                      <input
                        type="text"
                        value={permanentData.microchip}
                        onChange={(e) => setPermanentData({ ...permanentData, microchip: e.target.value })}
                        placeholder="Microchip ISO 15 dígitos"
                        className="w-full px-4 py-2.5 rounded-xl bg-[#080808] border border-neutral-700 text-xs sm:text-sm text-white font-mono focus:outline-none focus:border-[#D4AF37]"
                      />
                    </div>

                    <div>
                      <label className="block text-xs font-semibold text-neutral-300 mb-1.5">Criador *</label>
                      <input
                        type="text"
                        required
                        value={permanentData.breeder}
                        onChange={(e) => setPermanentData({ ...permanentData, breeder: e.target.value })}
                        placeholder="Nombre del criador o kennel"
                        className="w-full px-4 py-2.5 rounded-xl bg-[#080808] border border-neutral-700 text-xs sm:text-sm text-white focus:outline-none focus:border-[#D4AF37]"
                      />
                    </div>

                    <div>
                      <label className="block text-xs font-semibold text-neutral-300 mb-1.5">Propietario / Nuevo Registrante *</label>
                      <input
                        type="text"
                        required
                        value={permanentData.owner}
                        onChange={(e) => setPermanentData({ ...permanentData, owner: e.target.value })}
                        placeholder="Nombre del nuevo titular"
                        className="w-full px-4 py-2.5 rounded-xl bg-[#080808] border border-neutral-700 text-xs sm:text-sm text-white focus:outline-none focus:border-[#D4AF37]"
                      />
                    </div>
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-neutral-300 mb-1.5">
                      Vendedor / Propietario Original de la Camada (si viene de Aplicación de Camada)
                    </label>
                    <input
                      type="text"
                      value={permanentData.sellerName}
                      onChange={(e) => setPermanentData({ ...permanentData, sellerName: e.target.value })}
                      placeholder="Nombre del vendedor o criador que entregó la aplicación"
                      className="w-full px-4 py-2.5 rounded-xl bg-[#080808] border border-neutral-700 text-xs sm:text-sm text-white focus:outline-none focus:border-[#D4AF37]"
                    />
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div>
                      <label className="block text-xs font-semibold text-neutral-300 mb-1.5">Tel/cel. Nuevo Registrante *</label>
                      <input
                        type="tel"
                        required
                        value={permanentData.phone}
                        onChange={(e) => setPermanentData({ ...permanentData, phone: e.target.value })}
                        placeholder="+52 55 1234 5678"
                        className="w-full px-4 py-2.5 rounded-xl bg-[#080808] border border-neutral-700 text-xs text-white"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-neutral-300 mb-1.5">E-mail Nuevo Registrante *</label>
                      <input
                        type="email"
                        required
                        value={permanentData.email}
                        onChange={(e) => setPermanentData({ ...permanentData, email: e.target.value })}
                        placeholder="propietario@email.com"
                        className="w-full px-4 py-2.5 rounded-xl bg-[#080808] border border-neutral-700 text-xs text-white"
                      />
                    </div>
                  </div>
                </div>

                {/* 2. REGISTROS INBR DE LOS PADRES (NOMBRE Y NÚMERO DE REGISTRO) */}
                <div className="p-5 rounded-2xl bg-[#141008] border-2 border-[#D4AF37] space-y-3">
                  <div className="flex items-center gap-2">
                    <ShieldCheck className="w-4 h-4 text-[#D4AF37]" />
                    <span className="text-xs font-mono font-bold text-[#FFE885] uppercase tracking-wider">
                      Padres INBR &amp; Folio del Cachorro (Vinculación para Certificado Permanente)
                    </span>
                  </div>
                  <p className="text-xs text-neutral-300 leading-relaxed">
                    Si recibiste una <strong className="text-[#FFE885]">Aplicación para el Permanente</strong> emitida de una camada, captura aquí el folio del ejemplar y los datos de Padre y Madre junto con tu comprobante de pago para emitir el Permanente a tu nombre:
                  </p>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-1">
                    <div>
                      <label className="block text-xs font-semibold text-neutral-300 mb-1.5">
                        Nombre del Padre (Sire)
                      </label>
                      <input
                        type="text"
                        value={permanentData.sireName}
                        onChange={(e) => setPermanentData({ ...permanentData, sireName: e.target.value })}
                        placeholder="Nombre del semental"
                        className="w-full px-4 py-2.5 rounded-xl bg-[#080808] border border-neutral-700 text-xs text-white focus:outline-none focus:border-[#D4AF37]"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-[#FFE885] mb-1.5">
                        N° de Registro INBR del Padre *
                      </label>
                      <input
                        type="text"
                        required
                        value={permanentData.sireReg}
                        onChange={(e) => setPermanentData({ ...permanentData, sireReg: e.target.value })}
                        placeholder="ej: INBR-84920 o F110369"
                        className="w-full px-4 py-2.5 rounded-xl bg-[#080808] border border-[#D4AF37]/60 text-xs font-mono text-white focus:outline-none focus:border-[#FFE885]"
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div>
                      <label className="block text-xs font-semibold text-neutral-300 mb-1.5">
                        Nombre de la Madre (Dam)
                      </label>
                      <input
                        type="text"
                        value={permanentData.damName}
                        onChange={(e) => setPermanentData({ ...permanentData, damName: e.target.value })}
                        placeholder="Nombre de la hembra"
                        className="w-full px-4 py-2.5 rounded-xl bg-[#080808] border border-neutral-700 text-xs text-white focus:outline-none focus:border-[#D4AF37]"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-[#FFE885] mb-1.5">
                        N° de Registro INBR de la Madre *
                      </label>
                      <input
                        type="text"
                        required
                        value={permanentData.damReg}
                        onChange={(e) => setPermanentData({ ...permanentData, damReg: e.target.value })}
                        placeholder="ej: INBR-00192 o BI10000"
                        className="w-full px-4 py-2.5 rounded-xl bg-[#080808] border border-[#D4AF37]/60 text-xs font-mono text-white focus:outline-none focus:border-[#FFE885]"
                      />
                    </div>
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-neutral-300 mb-1.5">
                      N° de Ejemplar / Folio de Aplicación de Camada o F1 Previo
                    </label>
                    <input
                      type="text"
                      value={permanentData.previousReg}
                      onChange={(e) => setPermanentData({ ...permanentData, previousReg: e.target.value })}
                      placeholder="ej: TRM849102-01 o F1-2026-..."
                      className="w-full px-4 py-2.5 rounded-xl bg-[#080808] border border-neutral-700 text-xs font-mono text-white focus:outline-none focus:border-[#D4AF37]"
                    />
                  </div>
                </div>

                {/* Fotografía Oficial del Ejemplar */}
                <DogPhotoUploaderBox
                  title="Fotografía Oficial del Ejemplar (para Verificación y Genograma)"
                  subtitle="Sube la fotografía actual del ejemplar para que aparezca al consultar su folio o microchip y en su Genograma / Credencial PVC."
                  file={permanentDogPhoto}
                  onChange={setPermanentDogPhoto}
                />

                {/* 3. Dirección de Envío */}
                <div className="p-4 rounded-2xl bg-[#0A0907] border border-neutral-800 space-y-3">
                  <h4 className="text-xs font-mono text-[#FFE885] font-bold uppercase tracking-wider pb-1 border-b border-neutral-800">
                    Dirección de Envío del Registro Permanente
                  </h4>

                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                    <div className="sm:col-span-2">
                      <label className="block text-[11px] font-semibold text-neutral-300 mb-1">Calle *</label>
                      <input
                        type="text"
                        required
                        value={permanentData.street}
                        onChange={(e) => setPermanentData({ ...permanentData, street: e.target.value })}
                        className="w-full px-3 py-2 rounded-xl bg-[#12110D] border border-neutral-700 text-xs text-white"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-semibold text-neutral-300 mb-1">Número *</label>
                      <input
                        type="text"
                        required
                        value={permanentData.number}
                        onChange={(e) => setPermanentData({ ...permanentData, number: e.target.value })}
                        className="w-full px-3 py-2 rounded-xl bg-[#12110D] border border-neutral-700 text-xs text-white"
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
                    <div className="sm:col-span-2">
                      <label className="block text-[11px] font-semibold text-neutral-300 mb-1">Colonia / Localidad *</label>
                      <input
                        type="text"
                        required
                        value={permanentData.neighborhood}
                        onChange={(e) => setPermanentData({ ...permanentData, neighborhood: e.target.value })}
                        className="w-full px-3 py-2 rounded-xl bg-[#12110D] border border-neutral-700 text-xs text-white"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-semibold text-neutral-300 mb-1">C.P. *</label>
                      <input
                        type="text"
                        required
                        value={permanentData.postalCode}
                        onChange={(e) => setPermanentData({ ...permanentData, postalCode: e.target.value })}
                        className="w-full px-3 py-2 rounded-xl bg-[#12110D] border border-neutral-700 text-xs font-mono text-white"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-semibold text-neutral-300 mb-1">Ciudad / Estado *</label>
                      <input
                        type="text"
                        required
                        value={permanentData.cityState}
                        onChange={(e) => setPermanentData({ ...permanentData, cityState: e.target.value })}
                        className="w-full px-3 py-2 rounded-xl bg-[#12110D] border border-neutral-700 text-xs text-white"
                      />
                    </div>
                  </div>

                  <div>
                    <label className="block text-[11px] font-semibold text-neutral-300 mb-1">País *</label>
                    <input
                      type="text"
                      required
                      value={permanentData.country}
                      onChange={(e) => setPermanentData({ ...permanentData, country: e.target.value })}
                      placeholder="México"
                      className="w-full px-3 py-2 rounded-xl bg-[#12110D] border border-neutral-700 text-xs text-white"
                    />
                  </div>
                </div>

                {/* 4. Pago y Foto de Depósito */}
                <div className="p-4 rounded-2xl bg-[#14120D] border-2 border-[#D4AF37]/60 space-y-3">
                  <PaymentAndEmailNotice procedureLabel="Registro Permanente" />
                  <DepositPhotoUploader
                    label="Foto del Depósito / Comprobante de Pago para Registro Permanente *"
                    file={permanentReceiptFile}
                    onChange={setPermanentReceiptFile}
                  />
                </div>

                {/* Action Buttons */}
                <div className="flex flex-wrap items-center gap-3 pt-2">
                  <button
                    type="button"
                    onClick={handleDownloadFilledPermanentPdf}
                    className="w-full sm:w-auto flex items-center justify-center gap-2 py-3.5 px-4 rounded-xl text-xs font-bold text-[#FFE885] bg-[#1E190E] border-2 border-[#D4AF37] hover:bg-[#2A2214] transition-all cursor-pointer"
                  >
                    <Download className="w-4 h-4 text-[#D4AF37]" />
                    <span>PDF Formato Individual</span>
                  </button>

                  <button
                    type="button"
                    onClick={handleOpenSinglePermanenteSheetPreview}
                    className="w-full sm:w-auto flex items-center justify-center gap-2 py-3.5 px-4 rounded-xl text-xs font-bold text-[#FFE885] bg-[#16120B] border border-[#D4AF37]/70 hover:bg-[#241C0F] transition-all cursor-pointer"
                  >
                    <Printer className="w-4 h-4 text-[#D4AF37]" />
                    <span>Imprimir Aplicación para el Permanente</span>
                  </button>

                  <button
                    type="submit"
                    disabled={submittingProcedure === 'permanent'}
                    className="w-full flex-1 flex items-center justify-center gap-2 py-3.5 px-6 rounded-xl font-black text-xs sm:text-sm text-black bg-gold-gradient hover:brightness-110 active:scale-95 transition-all shadow-xl cursor-pointer disabled:opacity-60"
                  >
                    {submittingProcedure === 'permanent' ? <Loader2 className="w-4 h-4 animate-spin" /> : <BadgeCheck className="w-4 h-4" />}
                    <span>{submittingProcedure === 'permanent' ? 'Enviando Permanente...' : 'Enviar Pago y Emitir Permanente a mi Nombre'}</span>
                  </button>
                </div>
              </form>
            ) : (
              <div className="p-8 rounded-2xl bg-emerald-950/40 border border-emerald-500/60 text-center space-y-4 animate-fadeIn">
                <CheckCircle2 className="w-12 h-12 text-emerald-400 mx-auto" />
                <h4 className="text-xl font-bold text-white font-serif-luxury">
                  ¡Registro Permanente Enviado a Certificación!
                </h4>
                {submittedFolios.permanent && (
                  <div className="inline-block px-4 py-1.5 rounded-full bg-black/80 border border-[#D4AF37] text-xs font-mono font-bold text-[#FFE885]">
                    FOLIO DE SEGUIMIENTO: {submittedFolios.permanent}
                  </div>
                )}
                <p className="text-xs text-neutral-300 max-w-md mx-auto leading-relaxed">
                  El expediente de <strong className="text-white">{permanentData.dogName}</strong> quedó guardado en línea y vinculado con los folios de progenitores ({permanentData.sireReg || 'N/A'} y {permanentData.damReg || 'N/A'}).
                </p>
                {emailSentMap.permanent ? (
                  <div className="max-w-md mx-auto p-2.5 rounded-xl bg-emerald-900/40 border border-emerald-500/50 text-[11px] text-emerald-200 font-semibold">
                    Copia enviada automáticamente al correo {INBR_OFFICIAL_EMAIL}.
                  </div>
                ) : (
                  <div className="max-w-md mx-auto p-3 rounded-xl bg-amber-950/60 border border-amber-500/60 text-[11px] text-amber-200 space-y-1">
                    <div className="font-bold text-amber-300">Guardado en Bandeja INBR (Correo automático pendiente en el servidor)</div>
                    <div>Tu trámite ya quedó guardado en el Panel Maestro, pero el servidor aún no tiene credenciales SMTP/Resend activas para enviarlo directo a {INBR_OFFICIAL_EMAIL}. Usa el botón inferior para mandar copia desde tu correo.</div>
                    {emailErrorMap.permanent && <div className="text-[10px] font-mono text-amber-300/80">{emailErrorMap.permanent}</div>}
                  </div>
                )}
                <div className="flex flex-wrap items-center justify-center gap-3 pt-2">
                  <button
                    onClick={handleDownloadFilledPermanentPdf}
                    className="px-4 py-2 rounded-xl text-xs font-bold text-black bg-gold-gradient hover:brightness-110 shadow cursor-pointer"
                  >
                    Descargar Copia de Respaldo PDF
                  </button>
                  <a
                    href={`mailto:${INBR_OFFICIAL_EMAIL}?subject=${encodeURIComponent(`Trámite Permanente INBR - ${permanentData.dogName} (${submittedFolios.permanent || 'Nuevo'})`)}&body=${encodeURIComponent(`Folio: ${submittedFolios.permanent || 'En línea'}\nTrámite: Registro Permanente\nEjemplar: ${permanentData.dogName}\nRaza: ${permanentData.breed}\nPadre INBR: ${permanentData.sireReg}\nMadre INBR: ${permanentData.damReg}\nPropietario: ${permanentData.owner}\nTeléfono: ${permanentData.phone}\nEmail: ${permanentData.email}\nPaís: ${permanentData.country}`)}`}
                    className="px-4 py-2 rounded-xl text-xs font-bold text-[#FFE885] bg-[#1B160C] border border-[#D4AF37] hover:bg-[#2A2012] flex items-center gap-1.5"
                  >
                    <Mail className="w-3.5 h-3.5 text-[#D4AF37]" />
                    <span>Enviar Respaldo a {INBR_OFFICIAL_EMAIL}</span>
                  </a>
                  <button
                    onClick={() => {
                      setPermanentSubmitted(false);
                      setPermanentReceiptFile(null);
                      setPermanentDogPhoto(null);
                    }}
                    className="px-4 py-2 rounded-xl text-xs font-semibold text-neutral-300 bg-neutral-800 hover:text-white cursor-pointer"
                  >
                    Nuevo Trámite Permanente
                  </button>
                </div>
              </div>
            )}
          </div>
        )}

        {/* ========================================================================= */}
        {/* 3. FORMULARIO DE HOMOLOGACIÓN (INFO + FOTO REGISTRO OBLIGATORIA + ÁRBOL)    */}
        {/* ========================================================================= */}
        {activeTab === 'homologation' && (
          <div className="max-w-4xl mx-auto rounded-3xl bg-[#12110D] border-2 border-[#D4AF37]/50 p-6 sm:p-10 shadow-2xl animate-fadeIn">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between pb-5 mb-6 border-b border-neutral-800 gap-4">
              <div>
                <span className="text-xs font-mono text-[#FFE885] font-bold uppercase tracking-wider block mb-1">
                  TRANSFERENCIA INTERNACIONAL OFICIAL
                </span>
                <h3 className="text-2xl sm:text-3xl font-bold text-white font-serif-luxury">
                  Homologación desde Otros Clubes Caninos
                </h3>
                <p className="text-xs text-neutral-300 mt-1 max-w-2xl leading-relaxed">
                  Homologa ejemplares provenientes de ABKC, UKC, FCI, FCM o AKC. Requiere subir la foto nítida de tu certificado previo y capturar la ascendencia con colores exactos.
                </p>
              </div>

              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => downloadBlankIndividualPdf('HOMOLOGACION')}
                  className="flex items-center gap-1.5 px-3 py-2 rounded-xl bg-black border border-[#D4AF37]/60 text-[#FFE885] text-xs font-bold hover:bg-[#1C160B] transition-all cursor-pointer"
                  title="Descargar Formato Homologación en Blanco"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>PDF en Blanco</span>
                </button>
              </div>
            </div>

            {!homoSubmitted ? (
              <form onSubmit={handleHomoSubmit} className="space-y-6">
                {/* 1. Datos del Club de Procedencia */}
                <div className="p-4 rounded-2xl bg-[#16120B] border-2 border-[#D4AF37] space-y-4">
                  <div className="flex items-center gap-2 text-xs font-mono font-bold text-[#FFE885] uppercase">
                    <ArrowRightLeft className="w-4 h-4 text-[#D4AF37]" />
                    <span>1. Registro Previo & Club de Origen</span>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div>
                      <label className="block text-xs font-semibold text-neutral-300 mb-1">Club o Registro de Origen *</label>
                      <select
                        value={homoData.originalClub}
                        onChange={(e) => setHomoData({ ...homoData, originalClub: e.target.value })}
                        className="w-full px-3.5 py-2.5 rounded-xl bg-[#080808] border border-neutral-700 text-xs text-white focus:border-[#D4AF37] focus:outline-none"
                      >
                        <option value="ABKC">ABKC (American Bully Kennel Club)</option>
                        <option value="UKC">UKC (United Kennel Club)</option>
                        <option value="FCI">FCI (Federation Cynologique Int.)</option>
                        <option value="FCM">FCM (Federación Canófila Mexicana)</option>
                        <option value="AKC">AKC (American Kennel Club)</option>
                        <option value="IBKC">IBKC</option>
                        <option value="OTRO">Otro Club Internacional</option>
                      </select>
                    </div>

                    <div>
                      <label className="block text-xs font-semibold text-neutral-300 mb-1">N° de Folio / Registro Previo *</label>
                      <input
                        type="text"
                        required
                        value={homoData.originalReg}
                        onChange={(e) => setHomoData({ ...homoData, originalReg: e.target.value })}
                        placeholder="ej: ABKC-99281-22 o UKC-..."
                        className="w-full px-3.5 py-2.5 rounded-xl bg-[#080808] border border-neutral-700 text-xs font-mono text-white focus:border-[#D4AF37] focus:outline-none"
                      />
                    </div>
                  </div>

                  {/* FOTO OBLIGATORIA DEL REGISTRO PREVIO (SOLICITADO EXPRESAMENTE POR EL USUARIO) */}
                  <div className="p-4 rounded-xl bg-[#0F0D09] border border-amber-500/50 space-y-2">
                    <div className="flex items-start gap-2 text-xs font-bold text-amber-300">
                      <AlertCircle className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />
                      <div>
                        <span>Subida Obligatoria de Foto del Registro Previo (Pedigree / Certificado Actual) *</span>
                        <p className="text-[11px] text-neutral-300 font-normal mt-0.5">
                          Sube una fotografía nítida o escaneo del certificado original de procedencia para cotejar los nombres y colores exactos de los ejemplares de la genealogía.
                        </p>
                      </div>
                    </div>

                    <input
                      type="file"
                      required
                      accept="image/*,application/pdf"
                      onChange={(e) => {
                        if (e.target.files && e.target.files[0]) {
                          const file = e.target.files[0];
                          setHomoPedigreePhoto(file);
                          if (file.type.startsWith('image/')) {
                            setHomoPedigreePhotoPreview(URL.createObjectURL(file));
                          } else {
                            setHomoPedigreePhotoPreview(null);
                          }
                        }
                      }}
                      className="w-full text-xs text-neutral-300 file:mr-3 file:py-2 file:px-4 file:rounded-xl file:border-0 file:bg-gold-gradient file:text-black file:font-bold hover:file:brightness-110 cursor-pointer"
                    />

                    {homoPedigreePhoto && (
                      <div className="flex items-center gap-3 pt-2">
                        <span className="text-emerald-400 text-xs font-bold">
                          ✅ Certificado original adjunto: {homoPedigreePhoto.name}
                        </span>
                        {homoPedigreePhotoPreview && (
                          <div className="w-16 h-16 rounded-lg overflow-hidden border border-[#D4AF37] shadow">
                            <img src={homoPedigreePhotoPreview} alt="Registro Previo" className="w-full h-full object-cover" />
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                </div>

                {/* 2. Datos Generales del Ejemplar */}
                <div className="space-y-4">
                  <h4 className="text-xs font-mono text-[#FFE885] font-bold uppercase tracking-wider pb-1 border-b border-neutral-800 flex items-center gap-2">
                    <Award className="w-4 h-4 text-[#D4AF37]" />
                    <span>2. Datos Oficiales del Ejemplar</span>
                  </h4>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div>
                      <label className="block text-xs font-semibold text-neutral-300 mb-1">Nombre Completo del Ejemplar *</label>
                      <input
                        type="text"
                        required
                        value={homoData.dogName}
                        onChange={(e) => setHomoData({ ...homoData, dogName: e.target.value })}
                        placeholder="Nombre registrado"
                        className="w-full px-3.5 py-2.5 rounded-xl bg-[#080808] border border-neutral-700 text-xs text-white"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-neutral-300 mb-1">Raza *</label>
                      <input
                        type="text"
                        required
                        value={homoData.breed}
                        onChange={(e) => setHomoData({ ...homoData, breed: e.target.value })}
                        className="w-full px-3.5 py-2.5 rounded-xl bg-[#080808] border border-neutral-700 text-xs text-white"
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                    <div>
                      <label className="block text-xs font-semibold text-neutral-300 mb-1">Sexo *</label>
                      <select
                        value={homoData.gender}
                        onChange={(e) => setHomoData({ ...homoData, gender: e.target.value })}
                        className="w-full px-3 py-2.5 rounded-xl bg-[#080808] border border-neutral-700 text-xs text-white"
                      >
                        <option value="Macho">Macho</option>
                        <option value="Hembra">Hembra</option>
                      </select>
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-neutral-300 mb-1">Color *</label>
                      <input
                        type="text"
                        required
                        value={homoData.color}
                        onChange={(e) => setHomoData({ ...homoData, color: e.target.value })}
                        placeholder="Color de manto"
                        className="w-full px-3 py-2.5 rounded-xl bg-[#080808] border border-neutral-700 text-xs text-white"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-neutral-300 mb-1">Fecha de Nacimiento *</label>
                      <input
                        type="date"
                        required
                        value={homoData.dob}
                        onChange={(e) => setHomoData({ ...homoData, dob: e.target.value })}
                        className="w-full px-3 py-2.5 rounded-xl bg-[#080808] border border-neutral-700 text-xs text-white"
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                    <div>
                      <label className="block text-xs font-semibold text-neutral-300 mb-1">No. de Microchip</label>
                      <input
                        type="text"
                        value={homoData.microchip}
                        onChange={(e) => setHomoData({ ...homoData, microchip: e.target.value })}
                        placeholder="15 dígitos"
                        className="w-full px-3 py-2.5 rounded-xl bg-[#080808] border border-neutral-700 text-xs font-mono text-white"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-neutral-300 mb-1">Criador *</label>
                      <input
                        type="text"
                        required
                        value={homoData.breeder}
                        onChange={(e) => setHomoData({ ...homoData, breeder: e.target.value })}
                        placeholder="Criador original"
                        className="w-full px-3 py-2.5 rounded-xl bg-[#080808] border border-neutral-700 text-xs text-white"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-neutral-300 mb-1">Propietario *</label>
                      <input
                        type="text"
                        required
                        value={homoData.owner}
                        onChange={(e) => setHomoData({ ...homoData, owner: e.target.value })}
                        placeholder="Propietario titular"
                        className="w-full px-3 py-2.5 rounded-xl bg-[#080808] border border-neutral-700 text-xs text-white"
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block text-xs font-semibold text-neutral-300 mb-1">Tel/cel. Propietario *</label>
                      <input
                        type="tel"
                        required
                        value={homoData.phone}
                        onChange={(e) => setHomoData({ ...homoData, phone: e.target.value })}
                        className="w-full px-3 py-2.5 rounded-xl bg-[#080808] border border-neutral-700 text-xs text-white"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-neutral-300 mb-1">E-mail Propietario *</label>
                      <input
                        type="email"
                        required
                        value={homoData.email}
                        onChange={(e) => setHomoData({ ...homoData, email: e.target.value })}
                        className="w-full px-3 py-2.5 rounded-xl bg-[#080808] border border-neutral-700 text-xs text-white"
                      />
                    </div>
                  </div>
                </div>

                {/* Fotografía Oficial del Ejemplar */}
                <DogPhotoUploaderBox
                  title="Fotografía Oficial del Ejemplar (para Verificación y Genograma)"
                  subtitle="Sube la foto del ejemplar que estás homologando para que se muestre cuando consulten su registro, certificado o árbol genograma."
                  file={homoDogPhoto}
                  onChange={setHomoDogPhoto}
                />

                {/* 3. Dirección de Envío */}
                <div className="p-4 rounded-2xl bg-[#0A0907] border border-neutral-800 space-y-3">
                  <h4 className="text-xs font-mono text-[#FFE885] font-bold uppercase tracking-wider pb-1 border-b border-neutral-800">
                    Dirección de Envío
                  </h4>
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                    <div className="sm:col-span-2">
                      <label className="block text-[11px] font-semibold text-neutral-300 mb-1">Calle *</label>
                      <input
                        type="text"
                        required
                        value={homoData.street}
                        onChange={(e) => setHomoData({ ...homoData, street: e.target.value })}
                        className="w-full px-3 py-2 rounded-xl bg-[#12110D] border border-neutral-700 text-xs text-white"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-semibold text-neutral-300 mb-1">Número *</label>
                      <input
                        type="text"
                        required
                        value={homoData.number}
                        onChange={(e) => setHomoData({ ...homoData, number: e.target.value })}
                        className="w-full px-3 py-2 rounded-xl bg-[#12110D] border border-neutral-700 text-xs text-white"
                      />
                    </div>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
                    <div className="sm:col-span-2">
                      <label className="block text-[11px] font-semibold text-neutral-300 mb-1">Colonia / Localidad *</label>
                      <input
                        type="text"
                        required
                        value={homoData.neighborhood}
                        onChange={(e) => setHomoData({ ...homoData, neighborhood: e.target.value })}
                        className="w-full px-3 py-2 rounded-xl bg-[#12110D] border border-neutral-700 text-xs text-white"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-semibold text-neutral-300 mb-1">C.P. *</label>
                      <input
                        type="text"
                        required
                        value={homoData.postalCode}
                        onChange={(e) => setHomoData({ ...homoData, postalCode: e.target.value })}
                        className="w-full px-3 py-2 rounded-xl bg-[#12110D] border border-neutral-700 text-xs font-mono text-white"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-semibold text-neutral-300 mb-1">Ciudad / Estado *</label>
                      <input
                        type="text"
                        required
                        value={homoData.cityState}
                        onChange={(e) => setHomoData({ ...homoData, cityState: e.target.value })}
                        className="w-full px-3 py-2 rounded-xl bg-[#12110D] border border-neutral-700 text-xs text-white"
                      />
                    </div>
                  </div>
                  <div>
                    <label className="block text-[11px] font-semibold text-neutral-300 mb-1">País *</label>
                    <input
                      type="text"
                      required
                      value={homoData.country}
                      onChange={(e) => setHomoData({ ...homoData, country: e.target.value })}
                      placeholder="México"
                      className="w-full px-3 py-2 rounded-xl bg-[#12110D] border border-neutral-700 text-xs text-white"
                    />
                  </div>
                </div>

                {/* 4. ÁRBOL GENEALÓGICO COMPLETO (HOMOLOGATION PEDIGREE BUILDER) */}
                <div className="space-y-3">
                  <h4 className="text-xs font-mono text-[#FFE885] font-bold uppercase tracking-wider pb-1 border-b border-neutral-800 flex items-center gap-2">
                    <GitBranch className="w-4 h-4 text-[#D4AF37]" />
                    <span>3. Árbol Genealógico Completo de 4 Generaciones (Padre, Madre y Ancestros con Colores)</span>
                  </h4>
                  <HomologationPedigreeBuilder
                    value={homoPedigree}
                    onChange={(updated) => setHomoPedigree(updated)}
                  />
                </div>

                {/* 5. Pago y Foto de Depósito */}
                <div className="p-4 rounded-2xl bg-[#14120D] border-2 border-[#D4AF37]/60 space-y-3">
                  <PaymentAndEmailNotice procedureLabel="Homologación" />
                  <DepositPhotoUploader
                    label="Foto del Depósito / Comprobante de Pago para Homologación *"
                    file={homoReceiptFile}
                    onChange={setHomoReceiptFile}
                  />
                </div>

                {/* Action Buttons */}
                <div className="flex flex-col sm:flex-row items-center gap-3 pt-2">
                  <button
                    type="button"
                    onClick={handleDownloadFilledHomoPdf}
                    className="w-full sm:w-auto flex items-center justify-center gap-2 py-3.5 px-5 rounded-xl text-xs font-bold text-[#FFE885] bg-[#1E190E] border-2 border-[#D4AF37] hover:bg-[#2A2214] transition-all cursor-pointer"
                  >
                    <Download className="w-4 h-4 text-[#D4AF37]" />
                    <span>Descargar PDF con mis Datos</span>
                  </button>

                  <button
                    type="submit"
                    disabled={submittingProcedure === 'homologation'}
                    className="w-full flex-1 flex items-center justify-center gap-2 py-3.5 px-6 rounded-xl font-black text-xs sm:text-sm text-black bg-gold-gradient hover:brightness-110 active:scale-95 transition-all shadow-xl cursor-pointer disabled:opacity-60"
                  >
                    {submittingProcedure === 'homologation' ? <Loader2 className="w-4 h-4 animate-spin" /> : <ArrowRightLeft className="w-4 h-4" />}
                    <span>{submittingProcedure === 'homologation' ? 'Enviando Homologación...' : 'Enviar Solicitud de Homologación en Línea'}</span>
                  </button>
                </div>
              </form>
            ) : (
              <div className="p-8 rounded-2xl bg-emerald-950/40 border border-emerald-500/60 text-center space-y-4 animate-fadeIn">
                <CheckCircle2 className="w-12 h-12 text-emerald-400 mx-auto" />
                <h4 className="text-xl font-bold text-white font-serif-luxury">
                  ¡Solicitud de Homologación Recibida!
                </h4>
                {submittedFolios.homologation && (
                  <div className="inline-block px-4 py-1.5 rounded-full bg-black/80 border border-[#D4AF37] text-xs font-mono font-bold text-[#FFE885]">
                    FOLIO DE SEGUIMIENTO: {submittedFolios.homologation}
                  </div>
                )}
                <p className="text-xs text-neutral-300 max-w-md mx-auto leading-relaxed">
                  Los datos del ejemplar <strong className="text-white">{homoData.dogName}</strong> ({homoData.originalClub}: {homoData.originalReg}) y su certificado previo fueron guardados para validación oficial INBR.
                </p>
                {emailSentMap.homologation ? (
                  <div className="max-w-md mx-auto p-2.5 rounded-xl bg-emerald-900/40 border border-emerald-500/50 text-[11px] text-emerald-200 font-semibold">
                    Copia enviada automáticamente al correo {INBR_OFFICIAL_EMAIL}.
                  </div>
                ) : (
                  <div className="max-w-md mx-auto p-3 rounded-xl bg-amber-950/60 border border-amber-500/60 text-[11px] text-amber-200 space-y-1">
                    <div className="font-bold text-amber-300">Guardado en Bandeja INBR (Correo automático pendiente en el servidor)</div>
                    <div>Tu homologación ya quedó registrada en el Panel Maestro, pero el servidor aún no tiene credenciales SMTP/Resend activas para enviarla directo a {INBR_OFFICIAL_EMAIL}. Usa el botón inferior para mandar copia desde tu correo.</div>
                    {emailErrorMap.homologation && <div className="text-[10px] font-mono text-amber-300/80">{emailErrorMap.homologation}</div>}
                  </div>
                )}
                <div className="flex flex-wrap items-center justify-center gap-3 pt-2">
                  <button
                    onClick={handleDownloadFilledHomoPdf}
                    className="px-4 py-2 rounded-xl text-xs font-bold text-black bg-gold-gradient hover:brightness-110 shadow cursor-pointer"
                  >
                    Descargar Copia de Respaldo PDF
                  </button>
                  <a
                    href={`mailto:${INBR_OFFICIAL_EMAIL}?subject=${encodeURIComponent(`Homologación INBR - ${homoData.dogName} (${submittedFolios.homologation || 'Nuevo'})`)}&body=${encodeURIComponent(`Folio: ${submittedFolios.homologation || 'En línea'}\nTrámite: Homologación (${homoData.originalClub}: ${homoData.originalReg})\nEjemplar: ${homoData.dogName}\nRaza: ${homoData.breed}\nPropietario: ${homoData.owner}\nTeléfono: ${homoData.phone}\nEmail: ${homoData.email}\nPaís: ${homoData.country}`)}`}
                    className="px-4 py-2 rounded-xl text-xs font-bold text-[#FFE885] bg-[#1B160C] border border-[#D4AF37] hover:bg-[#2A2012] flex items-center gap-1.5"
                  >
                    <Mail className="w-3.5 h-3.5 text-[#D4AF37]" />
                    <span>Enviar Respaldo a {INBR_OFFICIAL_EMAIL}</span>
                  </a>
                  <button
                    onClick={() => {
                      setHomoSubmitted(false);
                      setHomoReceiptFile(null);
                      setHomoDogPhoto(null);
                      setHomoPedigreePhoto(null);
                      setHomoPedigreePhotoPreview(null);
                    }}
                    className="px-4 py-2 rounded-xl text-xs font-semibold text-neutral-300 bg-neutral-800 hover:text-white cursor-pointer"
                  >
                    Nueva Homologación
                  </button>
                </div>
              </div>
            )}
          </div>
        )}

        {/* ========================================================================= */}
        {/* 4. FORMULARIO DE REGISTRO DE CAMADA (IDÉNTICO A LAS 2 PÁGINAS DEL PDF)     */}
        {/* ========================================================================= */}
        {activeTab === 'litter' && (
          <div className="max-w-4xl mx-auto rounded-3xl bg-[#12110D] border-2 border-[#D4AF37]/50 p-6 sm:p-10 shadow-2xl animate-fadeIn">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between pb-5 mb-6 border-b border-neutral-800 gap-4">
              <div>
                <span className="text-xs font-mono text-[#FFE885] font-bold uppercase tracking-wider block mb-1">
                  ACTA OFICIAL DE CRUZA & CAMADA
                </span>
                <h3 className="text-2xl sm:text-3xl font-bold text-white font-serif-luxury">
                  Formulario Oficial de Registro de Camada
                </h3>
                <p className="text-xs text-neutral-400 mt-1">
                  Formato idéntico al acta oficial de 2 páginas de INBR: datos de camada, información completa del padre y madre, titular de la camada y desglose de hasta 12 cachorros.
                </p>
              </div>

              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={downloadBlankLitterPdf}
                  className="flex items-center gap-1.5 px-3 py-2 rounded-xl bg-black border border-[#D4AF37]/60 text-[#FFE885] text-xs font-bold hover:bg-[#1C160B] transition-all cursor-pointer"
                  title="Descargar Formato de Camada en Blanco (2 Páginas)"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>PDF Camada en Blanco (2 Pág.)</span>
                </button>
              </div>
            </div>

            {!litterSubmitted ? (
              <form onSubmit={handleLitterSubmit} className="space-y-8">
                {/* 1. INFORMACIÓN DE LA CAMADA */}
                <div className="p-5 rounded-2xl bg-[#16120B] border-2 border-[#D4AF37] space-y-4">
                  <h4 className="text-xs font-mono text-[#FFE885] font-bold uppercase tracking-wider flex items-center gap-2 pb-1 border-b border-neutral-800">
                    <Baby className="w-4 h-4 text-[#D4AF37]" />
                    <span>1. Información de la Camada</span>
                  </h4>

                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                    <div>
                      <label className="block text-xs font-semibold text-neutral-300 mb-1.5">Raza *</label>
                      <input
                        type="text"
                        required
                        value={litterData.breed}
                        onChange={(e) => setLitterData({ ...litterData, breed: e.target.value })}
                        placeholder="American Bully, Exotic Bull, etc."
                        className="w-full px-3.5 py-2.5 rounded-xl bg-[#080808] border border-neutral-700 text-xs text-white"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-neutral-300 mb-1.5">Fecha de Nacimiento *</label>
                      <input
                        type="date"
                        required
                        value={litterData.birthDate}
                        onChange={(e) => setLitterData({ ...litterData, birthDate: e.target.value })}
                        className="w-full px-3.5 py-2.5 rounded-xl bg-[#080808] border border-neutral-700 text-xs text-white"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-neutral-300 mb-1.5">Fecha de Cruza</label>
                      <input
                        type="date"
                        value={litterData.matingDate}
                        onChange={(e) => setLitterData({ ...litterData, matingDate: e.target.value })}
                        className="w-full px-3.5 py-2.5 rounded-xl bg-[#080808] border border-neutral-700 text-xs text-white"
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div>
                      <label className="block text-xs font-semibold text-neutral-300 mb-1.5"># Total de Machos *</label>
                      <input
                        type="number"
                        min="0"
                        required
                        value={litterData.totalMales}
                        onChange={(e) => setLitterData({ ...litterData, totalMales: parseInt(e.target.value) || 0 })}
                        className="w-full px-3.5 py-2.5 rounded-xl bg-[#080808] border border-neutral-700 text-xs font-mono text-white"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-neutral-300 mb-1.5"># Total de Hembras *</label>
                      <input
                        type="number"
                        min="0"
                        required
                        value={litterData.totalFemales}
                        onChange={(e) => setLitterData({ ...litterData, totalFemales: parseInt(e.target.value) || 0 })}
                        className="w-full px-3.5 py-2.5 rounded-xl bg-[#080808] border border-neutral-700 text-xs font-mono text-white"
                      />
                    </div>
                  </div>
                </div>

                {/* 2. INFORMACIÓN DEL PADRE & INFORMACIÓN DE LA MADRE */}
                <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                  {/* Columna Padre */}
                  <div className="p-4 rounded-2xl bg-[#0F0D09] border border-neutral-800 space-y-3">
                    <h4 className="text-xs font-mono text-[#FFE885] font-bold uppercase tracking-wider pb-1 border-b border-neutral-800">
                      2. Información del Padre (Sire)
                    </h4>

                    <div>
                      <label className="block text-[11px] font-semibold text-neutral-300 mb-1">INBR # del Padre *</label>
                      <input
                        type="text"
                        required
                        value={litterData.fatherInbr}
                        onChange={(e) => setLitterData({ ...litterData, fatherInbr: e.target.value })}
                        placeholder="ej: INBR-84920 o F110369"
                        className="w-full px-3 py-2 rounded-xl bg-[#14120D] border border-neutral-700 text-xs font-mono text-white"
                      />
                    </div>

                    <div>
                      <label className="block text-[11px] font-semibold text-neutral-300 mb-1">Nombre del Padre *</label>
                      <input
                        type="text"
                        required
                        value={litterData.fatherName}
                        onChange={(e) => setLitterData({ ...litterData, fatherName: e.target.value })}
                        placeholder="Nombre completo del semental"
                        className="w-full px-3 py-2 rounded-xl bg-[#14120D] border border-neutral-700 text-xs text-white"
                      />
                    </div>

                    <div>
                      <label className="block text-[11px] font-semibold text-neutral-300 mb-1">Nombre del Dueño del Padre *</label>
                      <input
                        type="text"
                        required
                        value={litterData.fatherOwner}
                        onChange={(e) => setLitterData({ ...litterData, fatherOwner: e.target.value })}
                        placeholder="Titular del semental"
                        className="w-full px-3 py-2 rounded-xl bg-[#14120D] border border-neutral-700 text-xs text-white"
                      />
                    </div>

                    <div>
                      <label className="block text-[11px] font-semibold text-neutral-300 mb-1">Firma Digital del Dueño del Padre *</label>
                      <input
                        type="text"
                        required
                        value={litterData.fatherOwnerSignature}
                        onChange={(e) => setLitterData({ ...litterData, fatherOwnerSignature: e.target.value })}
                        placeholder="Nombre completo como firma"
                        className="w-full px-3 py-2 rounded-xl bg-[#14120D] border border-neutral-700 text-xs italic text-[#FFE885]"
                      />
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                      <div>
                        <label className="block text-[11px] font-semibold text-neutral-300 mb-1">Copropietario (si aplica)</label>
                        <input
                          type="text"
                          value={litterData.fatherCoOwner}
                          onChange={(e) => setLitterData({ ...litterData, fatherCoOwner: e.target.value })}
                          placeholder="Opcional"
                          className="w-full px-3 py-2 rounded-xl bg-[#14120D] border border-neutral-700 text-xs text-white"
                        />
                      </div>
                      <div>
                        <label className="block text-[11px] font-semibold text-neutral-300 mb-1">Firma Copropietario</label>
                        <input
                          type="text"
                          value={litterData.fatherCoOwnerSignature}
                          onChange={(e) => setLitterData({ ...litterData, fatherCoOwnerSignature: e.target.value })}
                          placeholder="Opcional"
                          className="w-full px-3 py-2 rounded-xl bg-[#14120D] border border-neutral-700 text-xs italic text-[#FFE885]"
                        />
                      </div>
                    </div>

                    <div>
                      <label className="block text-[11px] font-semibold text-neutral-300 mb-1">Dirección Actual</label>
                      <input
                        type="text"
                        value={litterData.fatherAddress}
                        onChange={(e) => setLitterData({ ...litterData, fatherAddress: e.target.value })}
                        placeholder="Calle, número, colonia"
                        className="w-full px-3 py-2 rounded-xl bg-[#14120D] border border-neutral-700 text-xs text-white"
                      />
                    </div>

                    <div className="grid grid-cols-2 gap-2">
                      <div>
                        <label className="block text-[11px] font-semibold text-neutral-300 mb-1">Ciudad</label>
                        <input
                          type="text"
                          value={litterData.fatherCity}
                          onChange={(e) => setLitterData({ ...litterData, fatherCity: e.target.value })}
                          className="w-full px-3 py-2 rounded-xl bg-[#14120D] border border-neutral-700 text-xs text-white"
                        />
                      </div>
                      <div>
                        <label className="block text-[11px] font-semibold text-neutral-300 mb-1">Estado / Prov.</label>
                        <input
                          type="text"
                          value={litterData.fatherState}
                          onChange={(e) => setLitterData({ ...litterData, fatherState: e.target.value })}
                          className="w-full px-3 py-2 rounded-xl bg-[#14120D] border border-neutral-700 text-xs text-white"
                        />
                      </div>
                    </div>

                    <div className="grid grid-cols-2 gap-2">
                      <div>
                        <label className="block text-[11px] font-semibold text-neutral-300 mb-1">C.P.</label>
                        <input
                          type="text"
                          value={litterData.fatherZip}
                          onChange={(e) => setLitterData({ ...litterData, fatherZip: e.target.value })}
                          className="w-full px-3 py-2 rounded-xl bg-[#14120D] border border-neutral-700 text-xs font-mono text-white"
                        />
                      </div>
                      <div>
                        <label className="block text-[11px] font-semibold text-neutral-300 mb-1">País</label>
                        <input
                          type="text"
                          value={litterData.fatherCountry}
                          onChange={(e) => setLitterData({ ...litterData, fatherCountry: e.target.value })}
                          className="w-full px-3 py-2 rounded-xl bg-[#14120D] border border-neutral-700 text-xs text-white"
                        />
                      </div>
                    </div>

                    <div>
                      <label className="block text-[11px] font-semibold text-neutral-300 mb-1">Email</label>
                      <input
                        type="email"
                        value={litterData.fatherEmail}
                        onChange={(e) => setLitterData({ ...litterData, fatherEmail: e.target.value })}
                        className="w-full px-3 py-2 rounded-xl bg-[#14120D] border border-neutral-700 text-xs text-white"
                      />
                    </div>
                  </div>

                  {/* Columna Madre */}
                  <div className="p-4 rounded-2xl bg-[#0F0D09] border border-neutral-800 space-y-3">
                    <h4 className="text-xs font-mono text-[#FFE885] font-bold uppercase tracking-wider pb-1 border-b border-neutral-800">
                      3. Información de la Madre (Dam)
                    </h4>

                    <div>
                      <label className="block text-[11px] font-semibold text-neutral-300 mb-1">INBR # de la Madre *</label>
                      <input
                        type="text"
                        required
                        value={litterData.motherInbr}
                        onChange={(e) => setLitterData({ ...litterData, motherInbr: e.target.value })}
                        placeholder="ej: INBR-00192 o BI10000"
                        className="w-full px-3 py-2 rounded-xl bg-[#14120D] border border-neutral-700 text-xs font-mono text-white"
                      />
                    </div>

                    <div>
                      <label className="block text-[11px] font-semibold text-neutral-300 mb-1">Nombre de la Madre *</label>
                      <input
                        type="text"
                        required
                        value={litterData.motherName}
                        onChange={(e) => setLitterData({ ...litterData, motherName: e.target.value })}
                        placeholder="Nombre completo de la hembra"
                        className="w-full px-3 py-2 rounded-xl bg-[#14120D] border border-neutral-700 text-xs text-white"
                      />
                    </div>

                    <div>
                      <label className="block text-[11px] font-semibold text-neutral-300 mb-1">Nombre del Dueño de la Madre *</label>
                      <input
                        type="text"
                        required
                        value={litterData.motherOwner}
                        onChange={(e) => setLitterData({ ...litterData, motherOwner: e.target.value })}
                        placeholder="Titular de la hembra"
                        className="w-full px-3 py-2 rounded-xl bg-[#14120D] border border-neutral-700 text-xs text-white"
                      />
                    </div>

                    <div>
                      <label className="block text-[11px] font-semibold text-neutral-300 mb-1">Firma Digital del Dueño de la Madre *</label>
                      <input
                        type="text"
                        required
                        value={litterData.motherOwnerSignature}
                        onChange={(e) => setLitterData({ ...litterData, motherOwnerSignature: e.target.value })}
                        placeholder="Nombre completo como firma"
                        className="w-full px-3 py-2 rounded-xl bg-[#14120D] border border-neutral-700 text-xs italic text-[#FFE885]"
                      />
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                      <div>
                        <label className="block text-[11px] font-semibold text-neutral-300 mb-1">Copropietario (si aplica)</label>
                        <input
                          type="text"
                          value={litterData.motherCoOwner}
                          onChange={(e) => setLitterData({ ...litterData, motherCoOwner: e.target.value })}
                          placeholder="Opcional"
                          className="w-full px-3 py-2 rounded-xl bg-[#14120D] border border-neutral-700 text-xs text-white"
                        />
                      </div>
                      <div>
                        <label className="block text-[11px] font-semibold text-neutral-300 mb-1">Firma Copropietario</label>
                        <input
                          type="text"
                          value={litterData.motherCoOwnerSignature}
                          onChange={(e) => setLitterData({ ...litterData, motherCoOwnerSignature: e.target.value })}
                          placeholder="Opcional"
                          className="w-full px-3 py-2 rounded-xl bg-[#14120D] border border-neutral-700 text-xs italic text-[#FFE885]"
                        />
                      </div>
                    </div>

                    <div>
                      <label className="block text-[11px] font-semibold text-neutral-300 mb-1">Dirección Actual</label>
                      <input
                        type="text"
                        value={litterData.motherAddress}
                        onChange={(e) => setLitterData({ ...litterData, motherAddress: e.target.value })}
                        placeholder="Calle, número, colonia"
                        className="w-full px-3 py-2 rounded-xl bg-[#14120D] border border-neutral-700 text-xs text-white"
                      />
                    </div>

                    <div className="grid grid-cols-2 gap-2">
                      <div>
                        <label className="block text-[11px] font-semibold text-neutral-300 mb-1">Ciudad</label>
                        <input
                          type="text"
                          value={litterData.motherCity}
                          onChange={(e) => setLitterData({ ...litterData, motherCity: e.target.value })}
                          className="w-full px-3 py-2 rounded-xl bg-[#14120D] border border-neutral-700 text-xs text-white"
                        />
                      </div>
                      <div>
                        <label className="block text-[11px] font-semibold text-neutral-300 mb-1">Estado / Prov.</label>
                        <input
                          type="text"
                          value={litterData.motherState}
                          onChange={(e) => setLitterData({ ...litterData, motherState: e.target.value })}
                          className="w-full px-3 py-2 rounded-xl bg-[#14120D] border border-neutral-700 text-xs text-white"
                        />
                      </div>
                    </div>

                    <div className="grid grid-cols-2 gap-2">
                      <div>
                        <label className="block text-[11px] font-semibold text-neutral-300 mb-1">C.P.</label>
                        <input
                          type="text"
                          value={litterData.motherZip}
                          onChange={(e) => setLitterData({ ...litterData, motherZip: e.target.value })}
                          className="w-full px-3 py-2 rounded-xl bg-[#14120D] border border-neutral-700 text-xs font-mono text-white"
                        />
                      </div>
                      <div>
                        <label className="block text-[11px] font-semibold text-neutral-300 mb-1">País</label>
                        <input
                          type="text"
                          value={litterData.motherCountry}
                          onChange={(e) => setLitterData({ ...litterData, motherCountry: e.target.value })}
                          className="w-full px-3 py-2 rounded-xl bg-[#14120D] border border-neutral-700 text-xs text-white"
                        />
                      </div>
                    </div>

                    <div>
                      <label className="block text-[11px] font-semibold text-neutral-300 mb-1">Email</label>
                      <input
                        type="email"
                        value={litterData.motherEmail}
                        onChange={(e) => setLitterData({ ...litterData, motherEmail: e.target.value })}
                        className="w-full px-3 py-2 rounded-xl bg-[#14120D] border border-neutral-700 text-xs text-white"
                      />
                    </div>
                  </div>
                </div>

                {/* 3. INFORMACIÓN DEL PROPIETARIO DE LA CAMADA */}
                <div className="p-4 rounded-2xl bg-[#0A0907] border border-neutral-800 space-y-3">
                  <h4 className="text-xs font-mono text-[#FFE885] font-bold uppercase tracking-wider pb-1 border-b border-neutral-800">
                    4. Información del Propietario de la Camada
                  </h4>

                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                    <div>
                      <label className="block text-xs font-semibold text-neutral-300 mb-1">Nombre del Propietario Titular *</label>
                      <input
                        type="text"
                        required
                        value={litterData.litterOwnerName}
                        onChange={(e) => setLitterData({ ...litterData, litterOwnerName: e.target.value })}
                        placeholder="Nombre completo"
                        className="w-full px-3.5 py-2.5 rounded-xl bg-[#12110D] border border-neutral-700 text-xs text-white"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-neutral-300 mb-1">Firma del Propietario Titular *</label>
                      <input
                        type="text"
                        required
                        value={litterData.litterOwnerSignature}
                        onChange={(e) => setLitterData({ ...litterData, litterOwnerSignature: e.target.value })}
                        placeholder="Nombre completo como firma"
                        className="w-full px-3.5 py-2.5 rounded-xl bg-[#12110D] border border-neutral-700 text-xs italic text-[#FFE885]"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-neutral-300 mb-1">Email del Propietario *</label>
                      <input
                        type="email"
                        required
                        value={litterData.litterOwnerEmail}
                        onChange={(e) => setLitterData({ ...litterData, litterOwnerEmail: e.target.value })}
                        placeholder="propietario@email.com"
                        className="w-full px-3.5 py-2.5 rounded-xl bg-[#12110D] border border-neutral-700 text-xs text-white"
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                    <div className="sm:col-span-2">
                      <label className="block text-[11px] font-semibold text-neutral-300 mb-1">Dirección Actual *</label>
                      <input
                        type="text"
                        required
                        value={litterData.litterOwnerAddress}
                        onChange={(e) => setLitterData({ ...litterData, litterOwnerAddress: e.target.value })}
                        placeholder="Calle, número, colonia"
                        className="w-full px-3 py-2 rounded-xl bg-[#12110D] border border-neutral-700 text-xs text-white"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-semibold text-neutral-300 mb-1">Ciudad *</label>
                      <input
                        type="text"
                        required
                        value={litterData.litterOwnerCity}
                        onChange={(e) => setLitterData({ ...litterData, litterOwnerCity: e.target.value })}
                        className="w-full px-3 py-2 rounded-xl bg-[#12110D] border border-neutral-700 text-xs text-white"
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                    <div>
                      <label className="block text-[11px] font-semibold text-neutral-300 mb-1">Estado / Providencia *</label>
                      <input
                        type="text"
                        required
                        value={litterData.litterOwnerState}
                        onChange={(e) => setLitterData({ ...litterData, litterOwnerState: e.target.value })}
                        className="w-full px-3 py-2 rounded-xl bg-[#12110D] border border-neutral-700 text-xs text-white"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-semibold text-neutral-300 mb-1">C.P. *</label>
                      <input
                        type="text"
                        required
                        value={litterData.litterOwnerZip}
                        onChange={(e) => setLitterData({ ...litterData, litterOwnerZip: e.target.value })}
                        className="w-full px-3 py-2 rounded-xl bg-[#12110D] border border-neutral-700 text-xs font-mono text-white"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-semibold text-neutral-300 mb-1">País *</label>
                      <input
                        type="text"
                        required
                        value={litterData.litterOwnerCountry}
                        onChange={(e) => setLitterData({ ...litterData, litterOwnerCountry: e.target.value })}
                        className="w-full px-3 py-2 rounded-xl bg-[#12110D] border border-neutral-700 text-xs text-white"
                      />
                    </div>
                  </div>
                </div>

                {/* 4. INFORMACIÓN DE LOS CACHORROS (DEL 1 AL 12 CON FOTO ANTI-FRAUDE) */}
                <div className="p-5 rounded-2xl bg-[#14120D] border-2 border-[#D4AF37] space-y-4">
                  <div className="flex flex-wrap items-center justify-between pb-2 border-b border-neutral-800 gap-2">
                    <div className="space-y-0.5">
                      <div className="flex items-center gap-2">
                        <Baby className="w-4 h-4 text-[#D4AF37]" />
                        <h4 className="text-xs font-mono text-[#FFE885] font-bold uppercase tracking-wider">
                          5. Información de los Cachorros (Del 1 al 12 • Foto Anti-Fraude Obligatoria)
                        </h4>
                      </div>
                      <p className="text-[11px] text-neutral-300">
                        Para evitar fraudes, cada cachorro debe registrarse con todos sus datos y su fotografía individual. Con esta acta se genera 1 Aplicación para el Permanente por cachorro.
                      </p>
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-[11px] font-mono text-neutral-300">
                        {puppiesList.length} / 12 cachorros
                      </span>
                      <button
                        type="button"
                        onClick={handleSyncPuppiesToCounts}
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-[#1F180D] border border-[#D4AF37]/60 text-[#FFE885] text-[11px] font-bold hover:bg-[#2C2213] transition-all cursor-pointer"
                        title="Generar tarjetas exactas según # Total de Machos y # Total de Hembras"
                      >
                        <span>Ajustar a {litterData.totalMales}M + {litterData.totalFemales}H</span>
                      </button>
                      <button
                        type="button"
                        onClick={handleAddPuppy}
                        className="inline-flex items-center gap-1 px-3 py-1 rounded-lg bg-gold-gradient text-black text-xs font-black hover:brightness-110 active:scale-95 transition-all cursor-pointer shadow"
                      >
                        <Plus className="w-3.5 h-3.5" />
                        <span>Agregar Cachorro</span>
                      </button>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3.5">
                    {puppiesList.map((pup, idx) => {
                      const previewSrc = pup.photoPreviewUrl || pup.uploadedPhotoUrl;
                      return (
                        <div
                          key={pup.id || idx}
                          className="p-3.5 rounded-xl bg-[#090806] border border-neutral-800 hover:border-[#D4AF37]/60 transition-all space-y-2.5 relative"
                        >
                          <div className="flex items-center justify-between border-b border-neutral-800/80 pb-1.5">
                            <span className="text-xs font-mono font-bold text-[#FFE885]">
                              CACHORRO #{idx + 1}
                            </span>
                            {puppiesList.length > 1 && (
                              <button
                                type="button"
                                onClick={() => handleRemovePuppy(idx)}
                                className="text-neutral-500 hover:text-rose-400 p-0.5 cursor-pointer"
                                title="Eliminar este cachorro"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            )}
                          </div>

                          {/* Foto Individual Anti-Fraude */}
                          <div className="flex items-center gap-3 p-2 rounded-lg bg-[#12100B] border border-neutral-800">
                            {previewSrc ? (
                              <img
                                src={previewSrc}
                                alt={`Cachorro ${idx + 1}`}
                                className="w-16 h-16 rounded-lg object-cover border border-[#D4AF37] shrink-0"
                              />
                            ) : (
                              <div className="w-16 h-16 rounded-lg bg-black border border-dashed border-amber-500/60 flex flex-col items-center justify-center text-neutral-400 shrink-0">
                                <Camera className="w-5 h-5 text-amber-400" />
                                <span className="text-[9px] font-mono mt-0.5">SIN FOTO</span>
                              </div>
                            )}

                            <div className="min-w-0 flex-1 space-y-1">
                              <span className="text-[10px] font-mono font-bold uppercase text-neutral-300 block">
                                Foto Individual *
                              </span>
                              <label className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-[#1E190E] border border-[#D4AF37]/70 text-[#FFE885] text-[11px] font-bold hover:bg-[#2B2212] cursor-pointer">
                                <UploadCloud className="w-3 h-3 text-[#D4AF37]" />
                                <span>{previewSrc ? 'Cambiar Foto' : 'Subir Foto'}</span>
                                <input
                                  type="file"
                                  accept="image/*"
                                  onChange={(e) => {
                                    const file = e.target.files?.[0] || null;
                                    handlePuppyPhotoChange(idx, file);
                                  }}
                                  className="sr-only"
                                />
                              </label>
                              {pup.photoFile && (
                                <span className="text-[10px] text-emerald-400 block truncate">
                                  Lista: {pup.photoFile.name}
                                </span>
                              )}
                            </div>
                          </div>

                          {/* Sexo Radio */}
                          <div className="flex items-center gap-4 text-xs text-neutral-300 pt-0.5">
                            <label className="flex items-center gap-1.5 cursor-pointer">
                              <input
                                type="radio"
                                name={`gender-${pup.id}`}
                                checked={pup.gender === 'Macho'}
                                onChange={() => {
                                  const copy = [...puppiesList];
                                  copy[idx] = { ...copy[idx], gender: 'Macho' };
                                  setPuppiesList(copy);
                                }}
                                className="accent-[#D4AF37]"
                              />
                              <span>Macho</span>
                            </label>

                            <label className="flex items-center gap-1.5 cursor-pointer">
                              <input
                                type="radio"
                                name={`gender-${pup.id}`}
                                checked={pup.gender === 'Hembra'}
                                onChange={() => {
                                  const copy = [...puppiesList];
                                  copy[idx] = { ...copy[idx], gender: 'Hembra' };
                                  setPuppiesList(copy);
                                }}
                                className="accent-[#D4AF37]"
                              />
                              <span>Hembra</span>
                            </label>
                          </div>

                          <div>
                            <label className="block text-[10px] text-neutral-400 uppercase font-mono mb-1">
                              Nombre / Identificador (Opcional)
                            </label>
                            <input
                              type="text"
                              value={pup.name}
                              onChange={(e) => {
                                const copy = [...puppiesList];
                                copy[idx] = { ...copy[idx], name: e.target.value };
                                setPuppiesList(copy);
                              }}
                              placeholder={`ej: Cachorro ${idx + 1} / Collar Azul`}
                              className="w-full px-2.5 py-1.5 rounded-lg bg-[#14120D] border border-neutral-700 text-xs text-white"
                            />
                          </div>

                          <div>
                            <label className="block text-[10px] text-neutral-400 uppercase font-mono mb-1">
                              Color / Marcas *
                            </label>
                            <input
                              type="text"
                              required
                              value={pup.color}
                              onChange={(e) => {
                                const copy = [...puppiesList];
                                copy[idx] = { ...copy[idx], color: e.target.value };
                                setPuppiesList(copy);
                              }}
                              placeholder="ej: Champagne Tri, Blue Merle"
                              className="w-full px-2.5 py-1.5 rounded-lg bg-[#14120D] border border-neutral-700 text-xs text-white"
                            />
                          </div>

                          <div>
                            <label className="block text-[10px] text-neutral-400 uppercase font-mono mb-1">
                              No. Microchip (si aplica)
                            </label>
                            <input
                              type="text"
                              value={pup.microchip}
                              onChange={(e) => {
                                const copy = [...puppiesList];
                                copy[idx] = { ...copy[idx], microchip: e.target.value };
                                setPuppiesList(copy);
                              }}
                              placeholder="15 dígitos ISO"
                              className="w-full px-2.5 py-1.5 rounded-lg bg-[#14120D] border border-neutral-700 text-xs font-mono text-white"
                            />
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>

                {/* 5. DECLARACIÓN DE VERACIDAD (LEGAL) */}
                <div className="p-5 rounded-2xl bg-[#1C1309] border-2 border-amber-500/70 space-y-3">
                  <div className="flex items-center gap-2">
                    <ShieldCheck className="w-4 h-4 text-amber-400" />
                    <span className="text-xs font-mono font-bold text-[#FFE885] uppercase tracking-wider">
                      Declaración Oficial & Cláusula de Veracidad
                    </span>
                  </div>

                  <p className="text-xs text-neutral-300 leading-relaxed font-mono">
                    "ESTOY DE ACUERDO QUE SOY EL PROPIETARIO DE ESTA CAMADA REGISTRADA Y LA INFORMACIÓN PROPORCIONADA ES VERDAD. INBR ESTÁ RESERVADO CON EL DERECHO A CANCELAR ESTE REGISTRO EN CUALQUIER MOMENTO SI ENCONTRAMOS QUE LA INFORMACIÓN PROPORCIONADA ES FALSA SIN REEMBOLSO ALGUNO."
                  </p>

                  <label className="flex items-start gap-2.5 cursor-pointer pt-1">
                    <input
                      type="checkbox"
                      required
                      checked={litterData.legalTermsAccepted}
                      onChange={(e) => setLitterData({ ...litterData, legalTermsAccepted: e.target.checked })}
                      className="mt-0.5 accent-[#D4AF37] w-4 h-4 rounded"
                    />
                    <span className="text-xs font-bold text-white">
                      Acepto bajo protesta de decir verdad que soy el propietario legítimo de esta camada y asumo total responsabilidad de la información proporcionada.
                    </span>
                  </label>
                </div>

                {/* 6. CÁMARA EN VIVO EXCLUSIVA DEL FORMULARIO DE CAMADA */}
                <LiveCamadaCameraWidget
                  motherReg={litterData.motherInbr}
                  fatherReg={litterData.fatherInbr}
                  breederName={litterData.litterOwnerName || litterData.motherOwner || litterData.fatherOwner}
                  onVideoReady={(res) => setCamadaVideoResult(res)}
                />

                {representative && (
                  <div className="p-4 rounded-2xl bg-[#100E09] border border-[#D4AF37]/40 space-y-2">
                    <label className="block text-xs font-bold text-[#FFE885]">
                      Opcional para Representantes: Enlace de Video de Campo (Drive / iCloud / YouTube)
                    </label>
                    <input
                      type="url"
                      value={repLitterVideoUrl}
                      onChange={(e) => setRepLitterVideoUrl(e.target.value)}
                      placeholder="https://drive.google.com/... (si grabaste fuera del navegador)"
                      className="w-full px-3.5 py-2.5 rounded-xl bg-black border border-neutral-700 text-xs font-mono text-white focus:border-[#D4AF37]"
                    />
                  </div>
                )}

                {/* 7. Pago y Foto de Depósito */}
                <div className="p-4 rounded-2xl bg-[#14120D] border-2 border-[#D4AF37]/60 space-y-3">
                  <PaymentAndEmailNotice procedureLabel="Registro de Camada" />
                  <DepositPhotoUploader
                    label="7. Foto del Depósito / Comprobante de Pago de Camada *"
                    file={litterReceiptFile}
                    onChange={setLitterReceiptFile}
                  />
                </div>

                {/* Action Buttons */}
                <div className="flex flex-wrap items-center gap-3 pt-2">
                  <button
                    type="button"
                    disabled={isGeneratingLitterPdf}
                    onClick={handleDownloadFilledLitterPdf}
                    className="w-full sm:w-auto flex items-center justify-center gap-2 py-3.5 px-4 rounded-xl text-xs font-bold text-[#FFE885] bg-[#1E190E] border-2 border-[#D4AF37] hover:bg-[#2A2214] transition-all cursor-pointer disabled:opacity-60"
                  >
                    {isGeneratingLitterPdf ? <Loader2 className="w-4 h-4 animate-spin text-[#D4AF37]" /> : <Download className="w-4 h-4 text-[#D4AF37]" />}
                    <span>{isGeneratingLitterPdf ? 'Generando PDF...' : 'Imprimir Acta de Camada (PDF con Fotos)'}</span>
                  </button>

                  <button
                    type="button"
                    onClick={handleOpenPermanenteBatchModal}
                    className="w-full sm:w-auto flex items-center justify-center gap-2 py-3.5 px-4 rounded-xl text-xs font-bold text-[#FFE885] bg-[#16120B] border border-[#D4AF37]/70 hover:bg-[#241C0F] transition-all cursor-pointer"
                  >
                    <FileCheck2 className="w-4 h-4 text-[#D4AF37]" />
                    <span>Aplicaciones para el Permanente ({puppiesList.length})</span>
                  </button>

                  <button
                    type="submit"
                    disabled={submittingProcedure === 'litter'}
                    className="w-full flex-1 flex items-center justify-center gap-2 py-3.5 px-6 rounded-xl font-black text-xs sm:text-sm text-black bg-gold-gradient hover:brightness-110 active:scale-95 transition-all shadow-xl cursor-pointer disabled:opacity-60"
                  >
                    {submittingProcedure === 'litter' ? <Loader2 className="w-4 h-4 animate-spin" /> : <Baby className="w-4 h-4" />}
                    <span>{submittingProcedure === 'litter' ? 'Guardando Camada y Fotos...' : 'Enviar Registro de Camada Oficial en Línea'}</span>
                  </button>
                </div>
              </form>
            ) : (
              <div className="p-8 rounded-2xl bg-emerald-950/40 border border-emerald-500/60 text-center space-y-4 animate-fadeIn">
                <CheckCircle2 className="w-12 h-12 text-emerald-400 mx-auto" />
                <h4 className="text-xl font-bold text-white font-serif-luxury">
                  ¡Acta de Camada Recibida con Éxito!
                </h4>
                {submittedFolios.litter && (
                  <div className="inline-block px-4 py-1.5 rounded-full bg-black/80 border border-[#D4AF37] text-xs font-mono font-bold text-[#FFE885]">
                    FOLIO DE SEGUIMIENTO: {submittedFolios.litter}
                  </div>
                )}
                <p className="text-xs text-neutral-300 max-w-xl mx-auto leading-relaxed">
                  Se registró en línea la camada de <strong className="text-white">{puppiesList.length} cachorros</strong> con sus fotografías anti-fraude ({litterData.totalMales} machos, {litterData.totalFemales} hembras), padre <strong className="text-[#FFE885]">{litterData.fatherName || litterData.fatherInbr}</strong> y madre <strong className="text-[#FFE885]">{litterData.motherName || litterData.motherInbr}</strong>.
                </p>

                <div className="max-w-xl mx-auto p-3.5 rounded-xl bg-[#16120B] border border-[#D4AF37]/60 text-xs text-neutral-200 text-left space-y-1">
                  <div className="font-bold text-[#FFE885] flex items-center gap-1.5">
                    <Sparkles className="w-4 h-4 text-[#D4AF37]" />
                    <span>Paso 2: Entrega e Impresión de Aplicaciones para el Permanente (1 por cachorro)</span>
                  </div>
                  <p className="text-[11px] text-neutral-300 leading-relaxed">
                    Descarga ahora las <strong className="text-white">{puppiesList.length} Aplicaciones para el Permanente</strong> (una hoja física por cachorro) para entregarlas a cada comprador. El Certificado Permanente definitivo se emite cuando el nuevo dueño realiza su pago en línea.
                  </p>
                </div>

                {emailSentMap.litter ? (
                  <div className="max-w-md mx-auto p-2.5 rounded-xl bg-emerald-900/40 border border-emerald-500/50 text-[11px] text-emerald-200 font-semibold">
                    Copia con fotos enviada automáticamente al correo {INBR_OFFICIAL_EMAIL}.
                  </div>
                ) : (
                  <div className="max-w-md mx-auto p-3 rounded-xl bg-amber-950/60 border border-amber-500/60 text-[11px] text-amber-200 space-y-1">
                    <div className="font-bold text-amber-300">Guardado en Bandeja INBR (Correo automático pendiente en el servidor)</div>
                    <div>Tu acta de camada y fotos ya quedaron guardadas en el Panel Maestro, pero el servidor aún no tiene credenciales SMTP/Resend activas para enviarla directo a {INBR_OFFICIAL_EMAIL}. Usa el botón inferior para mandar copia desde tu correo.</div>
                    {emailErrorMap.litter && <div className="text-[10px] font-mono text-amber-300/80">{emailErrorMap.litter}</div>}
                  </div>
                )}
                <div className="flex flex-wrap items-center justify-center gap-3 pt-2">
                  <button
                    type="button"
                    onClick={handleOpenPermanenteBatchModal}
                    className="px-4 py-2.5 rounded-xl text-xs font-black text-black bg-gold-gradient hover:brightness-110 shadow flex items-center gap-1.5 cursor-pointer"
                  >
                    <Printer className="w-4 h-4" />
                    <span>Generar e Imprimir Aplicaciones para el Permanente ({puppiesList.length} Hojas)</span>
                  </button>
                  <button
                    type="button"
                    disabled={isGeneratingLitterPdf}
                    onClick={handleDownloadFilledLitterPdf}
                    className="px-4 py-2.5 rounded-xl text-xs font-bold text-[#FFE885] bg-[#1E190E] border border-[#D4AF37] hover:bg-[#2A2214] shadow flex items-center gap-1.5 cursor-pointer disabled:opacity-60"
                  >
                    {isGeneratingLitterPdf ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Download className="w-3.5 h-3.5 text-[#D4AF37]" />}
                    <span>Descargar Acta de Camada PDF (con Fotos)</span>
                  </button>
                  <a
                    href={`mailto:${INBR_OFFICIAL_EMAIL}?subject=${encodeURIComponent(`Registro de Camada INBR - ${litterData.breed} (${submittedFolios.litter || 'Nueva'})`)}&body=${encodeURIComponent(`Folio: ${submittedFolios.litter || 'En línea'}\nTrámite: Registro de Camada\nRaza: ${litterData.breed}\nPadre: ${litterData.fatherName} (${litterData.fatherInbr})\nMadre: ${litterData.motherName} (${litterData.motherInbr})\nCachorros: ${puppiesList.length} (${litterData.totalMales}M / ${litterData.totalFemales}H)\nPropietario Camada: ${litterData.litterOwnerName}\nEmail: ${litterData.litterOwnerEmail}\nVideo Tracking: ${camadaVideoResult?.trackingId || 'No adjunto'}`)}`}
                    className="px-4 py-2 rounded-xl text-xs font-bold text-[#FFE885] bg-[#1B160C] border border-[#D4AF37] hover:bg-[#2A2012] flex items-center gap-1.5"
                  >
                    <Mail className="w-3.5 h-3.5 text-[#D4AF37]" />
                    <span>Enviar Respaldo a {INBR_OFFICIAL_EMAIL}</span>
                  </a>
                  <button
                    onClick={() => {
                      setLitterSubmitted(false);
                      setLitterReceiptFile(null);
                      setCamadaVideoResult(null);
                    }}
                    className="px-4 py-2 rounded-xl text-xs font-semibold text-neutral-300 bg-neutral-800 hover:text-white cursor-pointer"
                  >
                    Registrar Otra Camada
                  </button>
                </div>
              </div>
            )}
          </div>
        )}

        {/* ========================================================================= */}
        {/* 4B. FORMULARIO DE CAMBIO DE PROPIETARIO                                   */}
        {/* ========================================================================= */}
        {activeTab === 'owner_change' && (
          <div className="max-w-4xl mx-auto rounded-3xl bg-[#12110D] border-2 border-[#D4AF37]/50 p-6 sm:p-10 shadow-2xl animate-fadeIn">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between pb-5 mb-6 border-b border-neutral-800 gap-4">
              <div>
                <span className="text-xs font-mono text-[#FFE885] font-bold uppercase tracking-wider block mb-1">
                  TRASPASO OFICIAL DE TITULARIDAD • INBR
                </span>
                <h3 className="text-2xl sm:text-3xl font-bold text-white font-serif-luxury">
                  Formulario de Cambio de Propietario
                </h3>
                <p className="text-xs text-neutral-400 mt-1">
                  Actualiza el titular legal de un ejemplar ya registrado en la base de datos de INBR adjuntando el certificado endosado y tu comprobante de pago.
                </p>
              </div>
            </div>

            {!ownerChangeSubmitted ? (
              <form onSubmit={handleOwnerChangeSubmit} className="space-y-6">
                {/* 1. Búsqueda y Datos del Ejemplar */}
                <div className="p-4 sm:p-5 rounded-2xl bg-[#16120B] border-2 border-[#D4AF37] space-y-4">
                  <div className="flex items-center gap-2 text-xs font-mono font-bold text-[#FFE885] uppercase">
                    <Search className="w-4 h-4 text-[#D4AF37]" />
                    <span>1. Datos del Ejemplar a Transferir</span>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 items-end">
                    <div className="sm:col-span-2">
                      <label className="block text-xs font-semibold text-neutral-300 mb-1">
                        N° de Registro INBR o Microchip *
                      </label>
                      <input
                        type="text"
                        required
                        value={ownerChangeData.regNumber}
                        onChange={(e) => setOwnerChangeData({ ...ownerChangeData, regNumber: e.target.value })}
                        placeholder="ej: SH10001 o 981098593745173"
                        className="w-full px-3.5 py-2.5 rounded-xl bg-[#080808] border border-neutral-700 text-xs text-white font-mono focus:outline-none focus:border-[#D4AF37]"
                      />
                    </div>
                    <button
                      type="button"
                      onClick={handleLookupDogForOwnerChange}
                      disabled={isLookingUpOwnerChangeDog}
                      className="py-2.5 px-4 rounded-xl text-xs font-black text-black bg-gold-gradient hover:brightness-110 transition-all cursor-pointer flex items-center justify-center gap-2 disabled:opacity-60"
                    >
                      {isLookingUpOwnerChangeDog ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Search className="w-3.5 h-3.5" />}
                      <span>Buscar en Base INBR</span>
                    </button>
                  </div>

                  {ownerChangeLookupMessage && (
                    <p className="text-[11px] font-mono text-[#FFE885] bg-black/50 px-3 py-1.5 rounded-lg border border-[#D4AF37]/30">
                      {ownerChangeLookupMessage}
                    </p>
                  )}

                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                    <div>
                      <label className="block text-xs font-semibold text-neutral-300 mb-1">Nombre del Ejemplar *</label>
                      <input
                        type="text"
                        required
                        value={ownerChangeData.dogName}
                        onChange={(e) => setOwnerChangeData({ ...ownerChangeData, dogName: e.target.value })}
                        placeholder="Nombre completo oficial"
                        className="w-full px-3.5 py-2.5 rounded-xl bg-[#080808] border border-neutral-700 text-xs text-white"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-neutral-300 mb-1">Raza *</label>
                      <input
                        type="text"
                        required
                        value={ownerChangeData.breed}
                        onChange={(e) => setOwnerChangeData({ ...ownerChangeData, breed: e.target.value })}
                        className="w-full px-3.5 py-2.5 rounded-xl bg-[#080808] border border-neutral-700 text-xs text-white"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-neutral-300 mb-1">Microchip ISO</label>
                      <input
                        type="text"
                        value={ownerChangeData.microchip}
                        onChange={(e) => setOwnerChangeData({ ...ownerChangeData, microchip: e.target.value })}
                        placeholder="15 dígitos"
                        className="w-full px-3.5 py-2.5 rounded-xl bg-[#080808] border border-neutral-700 text-xs font-mono text-white"
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div>
                      <label className="block text-xs font-semibold text-neutral-300 mb-1">Propietario Anterior *</label>
                      <input
                        type="text"
                        required
                        value={ownerChangeData.previousOwner}
                        onChange={(e) => setOwnerChangeData({ ...ownerChangeData, previousOwner: e.target.value })}
                        placeholder="Nombre del titular que cede los derechos"
                        className="w-full px-3.5 py-2.5 rounded-xl bg-[#080808] border border-neutral-700 text-xs text-white"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-neutral-300 mb-1">Fecha de Cesión / Venta *</label>
                      <input
                        type="date"
                        required
                        value={ownerChangeData.transferDate}
                        onChange={(e) => setOwnerChangeData({ ...ownerChangeData, transferDate: e.target.value })}
                        className="w-full px-3.5 py-2.5 rounded-xl bg-[#080808] border border-neutral-700 text-xs font-mono text-white"
                      />
                    </div>
                  </div>
                </div>

                {/* 2. Datos del Nuevo Propietario */}
                <div className="p-4 sm:p-5 rounded-2xl bg-[#0A0907] border border-neutral-800 space-y-4">
                  <div className="flex items-center gap-2 text-xs font-mono font-bold text-[#FFE885] uppercase">
                    <UserCheck className="w-4 h-4 text-[#D4AF37]" />
                    <span>2. Datos del Nuevo Propietario Titular</span>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                    <div>
                      <label className="block text-xs font-semibold text-neutral-300 mb-1">Nombre Completo del Nuevo Propietario *</label>
                      <input
                        type="text"
                        required
                        value={ownerChangeData.newOwnerName}
                        onChange={(e) => setOwnerChangeData({ ...ownerChangeData, newOwnerName: e.target.value })}
                        placeholder="Nombre completo o Criadero"
                        className="w-full px-3.5 py-2.5 rounded-xl bg-[#12110D] border border-neutral-700 text-xs text-white"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-neutral-300 mb-1">Teléfono / WhatsApp *</label>
                      <input
                        type="tel"
                        required
                        value={ownerChangeData.newOwnerPhone}
                        onChange={(e) => setOwnerChangeData({ ...ownerChangeData, newOwnerPhone: e.target.value })}
                        placeholder="+52 ..."
                        className="w-full px-3.5 py-2.5 rounded-xl bg-[#12110D] border border-neutral-700 text-xs font-mono text-white"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-neutral-300 mb-1">Correo Electrónico *</label>
                      <input
                        type="email"
                        required
                        value={ownerChangeData.newOwnerEmail}
                        onChange={(e) => setOwnerChangeData({ ...ownerChangeData, newOwnerEmail: e.target.value })}
                        placeholder="correo@ejemplo.com"
                        className="w-full px-3.5 py-2.5 rounded-xl bg-[#12110D] border border-neutral-700 text-xs text-white"
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                    <div className="sm:col-span-2">
                      <label className="block text-xs font-semibold text-neutral-300 mb-1">Domicilio para Envío de Nuevo Certificado *</label>
                      <input
                        type="text"
                        required
                        value={ownerChangeData.newOwnerAddress}
                        onChange={(e) => setOwnerChangeData({ ...ownerChangeData, newOwnerAddress: e.target.value })}
                        placeholder="Calle, número, colonia y C.P."
                        className="w-full px-3.5 py-2.5 rounded-xl bg-[#12110D] border border-neutral-700 text-xs text-white"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-neutral-300 mb-1">Ciudad / Estado / País *</label>
                      <input
                        type="text"
                        required
                        value={ownerChangeData.newOwnerCityState}
                        onChange={(e) => setOwnerChangeData({ ...ownerChangeData, newOwnerCityState: e.target.value })}
                        placeholder="Ej: Guadalajara, Jal., México"
                        className="w-full px-3.5 py-2.5 rounded-xl bg-[#12110D] border border-neutral-700 text-xs text-white"
                      />
                    </div>
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-neutral-300 mb-1">Observaciones Adicionales</label>
                    <textarea
                      rows={2}
                      value={ownerChangeData.notes}
                      onChange={(e) => setOwnerChangeData({ ...ownerChangeData, notes: e.target.value })}
                      placeholder="Co-propietario si aplica o indicaciones de envío..."
                      className="w-full px-3.5 py-2 rounded-xl bg-[#12110D] border border-neutral-700 text-xs text-white"
                    />
                  </div>
                </div>

                {/* 3. Pago y Documentos Obligatorios */}
                <PaymentAndEmailNotice procedureLabel="Cambio de Propietario" />

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div className="p-4 rounded-2xl bg-[#14120D] border-2 border-[#D4AF37]/60 space-y-2">
                    <div className="flex items-center gap-2 text-xs font-bold text-[#FFE885] uppercase">
                      <FileText className="w-4 h-4 text-[#D4AF37]" />
                      <span>Certificado Endosado / Carta de Cesión *</span>
                    </div>
                    <input
                      type="file"
                      required
                      accept="image/*,application/pdf"
                      onChange={(e) => {
                        if (e.target.files && e.target.files[0]) {
                          setOwnerChangeEndorsementFile(e.target.files[0]);
                        }
                      }}
                      className="w-full text-xs text-neutral-300 file:mr-3 file:py-2 file:px-4 file:rounded-xl file:border-0 file:bg-gold-gradient file:text-black file:font-bold hover:file:brightness-110 cursor-pointer"
                    />
                    {ownerChangeEndorsementFile && (
                      <span className="text-emerald-400 text-xs font-bold block">
                        ✅ Documento adjunto: {ownerChangeEndorsementFile.name}
                      </span>
                    )}
                  </div>

                  <div className="p-4 rounded-2xl bg-[#14120D] border-2 border-[#D4AF37]/60 space-y-2">
                    <DepositPhotoUploader
                      label="Foto del Depósito / Comprobante de Cambio de Propietario *"
                      file={ownerChangeReceiptFile}
                      onChange={setOwnerChangeReceiptFile}
                    />
                  </div>
                </div>

                <button
                  type="submit"
                  disabled={submittingProcedure === 'owner_change'}
                  className="w-full flex items-center justify-center gap-2 py-3.5 px-6 rounded-xl font-black text-xs sm:text-sm text-black bg-gold-gradient hover:brightness-110 active:scale-95 transition-all shadow-xl cursor-pointer disabled:opacity-60"
                >
                  {submittingProcedure === 'owner_change' ? <Loader2 className="w-4 h-4 animate-spin" /> : <UserCheck className="w-4 h-4" />}
                  <span>{submittingProcedure === 'owner_change' ? 'Enviando Cambio de Propietario...' : 'Enviar Solicitud de Cambio de Propietario en Línea'}</span>
                </button>
              </form>
            ) : (
              <div className="p-8 rounded-2xl bg-emerald-950/40 border border-emerald-500/60 text-center space-y-4 animate-fadeIn">
                <CheckCircle2 className="w-12 h-12 text-emerald-400 mx-auto" />
                <h4 className="text-xl font-bold text-white font-serif-luxury">
                  ¡Cambio de Propietario Recibido Exitosamente!
                </h4>
                {submittedFolios.owner_change && (
                  <div className="inline-block px-4 py-1.5 rounded-full bg-black/80 border border-[#D4AF37] text-xs font-mono font-bold text-[#FFE885]">
                    FOLIO DE SEGUIMIENTO: {submittedFolios.owner_change}
                  </div>
                )}
                <p className="text-xs text-neutral-300 max-w-md mx-auto leading-relaxed">
                  Se registró la solicitud de traspaso para <strong className="text-white">{ownerChangeData.dogName}</strong> ({ownerChangeData.regNumber}) a favor de <strong className="text-[#FFE885]">{ownerChangeData.newOwnerName}</strong>.
                </p>
                {emailSentMap.owner_change ? (
                  <div className="max-w-md mx-auto p-2.5 rounded-xl bg-emerald-900/40 border border-emerald-500/50 text-[11px] text-emerald-200 font-semibold">
                    Copia enviada automáticamente al correo {INBR_OFFICIAL_EMAIL}.
                  </div>
                ) : (
                  <div className="max-w-md mx-auto p-3 rounded-xl bg-amber-950/60 border border-amber-500/60 text-[11px] text-amber-200 space-y-1">
                    <div className="font-bold text-amber-300">Guardado en Bandeja INBR (Correo automático pendiente en el servidor)</div>
                    <div>Tu cambio de propietario ya quedó guardado en el Panel Maestro, pero el servidor aún no tiene credenciales SMTP/Resend activas para enviarlo directo a {INBR_OFFICIAL_EMAIL}. Usa el botón inferior para mandar copia desde tu correo.</div>
                    {emailErrorMap.owner_change && <div className="text-[10px] font-mono text-amber-300/80">{emailErrorMap.owner_change}</div>}
                  </div>
                )}
                <div className="flex flex-wrap items-center justify-center gap-3 pt-2">
                  <a
                    href={`mailto:${INBR_OFFICIAL_EMAIL}?subject=${encodeURIComponent(`Cambio de Propietario INBR - ${ownerChangeData.dogName} (${submittedFolios.owner_change || 'Nuevo'})`)}&body=${encodeURIComponent(`Folio: ${submittedFolios.owner_change || 'En línea'}\nTrámite: Cambio de Propietario\nEjemplar: ${ownerChangeData.dogName}\nRegistro: ${ownerChangeData.regNumber}\nPropietario Anterior: ${ownerChangeData.previousOwner}\nNuevo Propietario: ${ownerChangeData.newOwnerName}\nTeléfono: ${ownerChangeData.newOwnerPhone}\nEmail: ${ownerChangeData.newOwnerEmail}`)}`}
                    className="px-4 py-2 rounded-xl text-xs font-bold text-[#FFE885] bg-[#1B160C] border border-[#D4AF37] hover:bg-[#2A2012] flex items-center gap-1.5"
                  >
                    <Mail className="w-3.5 h-3.5 text-[#D4AF37]" />
                    <span>Enviar Respaldo a {INBR_OFFICIAL_EMAIL}</span>
                  </a>
                  <button
                    type="button"
                    onClick={() => {
                      setOwnerChangeSubmitted(false);
                      setOwnerChangeEndorsementFile(null);
                      setOwnerChangeReceiptFile(null);
                    }}
                    className="px-4 py-2 rounded-xl text-xs font-semibold text-neutral-300 bg-neutral-800 hover:text-white cursor-pointer"
                  >
                    Realizar Otro Cambio de Propietario
                  </button>
                </div>
              </div>
            )}
          </div>
        )}

      {/* Modal para Imprimir / Descargar Aplicaciones para el Permanente (1 por cachorro) */}
      <LitterPermanenteBatchModal
        isOpen={isPermBatchModalOpen}
        onClose={() => setIsPermBatchModalOpen(false)}
        litter={permBatchContext}
      />
    </div>
  );
};

export const FormsAndGenogramSection: React.FC<FormsAndGenogramSectionProps> = () => {
  const [isSectionExpanded, setIsSectionExpanded] = useState<boolean>(true);
  const [sectionTab, setSectionTab] = useState<OnlineTramiteTab>('f1');

  React.useEffect(() => {
    const handleHash = () => {
      if (typeof window !== 'undefined') {
        const h = window.location.hash.toLowerCase();
        if (h.includes('camada') || h.includes('litter') || h.includes('vivo')) {
          setIsSectionExpanded(true);
          setSectionTab('litter');
        } else if (h.includes('cambio') || h.includes('propietario') || h.includes('owner_change')) {
          setIsSectionExpanded(true);
          setSectionTab('owner_change');
        } else if (h.includes('homologacion')) {
          setIsSectionExpanded(true);
          setSectionTab('homologation');
        } else if (h.includes('permanente')) {
          setIsSectionExpanded(true);
          setSectionTab('permanent');
        } else if (h.includes('f1')) {
          setIsSectionExpanded(true);
          setSectionTab('f1');
        } else if (h.includes('formulario') || h.includes('tramite')) {
          setIsSectionExpanded(true);
        }
      }
    };
    const handleOpenEvent = (ev: Event) => {
      const detail = (ev as CustomEvent<{ tab?: OnlineTramiteTab }>)?.detail;
      setIsSectionExpanded(true);
      if (detail?.tab) {
        setSectionTab(detail.tab);
      }
    };
    handleHash();
    window.addEventListener('hashchange', handleHash);
    window.addEventListener('inbr:open-tramite', handleOpenEvent);
    return () => {
      window.removeEventListener('hashchange', handleHash);
      window.removeEventListener('inbr:open-tramite', handleOpenEvent);
    };
  }, []);

  return (
    <section id="formularios" className="py-4 sm:py-8 bg-[#080808] relative border-t border-b border-[#D4AF37]/25 scroll-mt-20">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="rounded-3xl bg-gradient-to-r from-[#17130A] via-[#1C160B] to-[#120F08] border-2 border-[#D4AF37]/70 shadow-[0_10px_35px_rgba(0,0,0,0.8)] overflow-hidden transition-all mb-8">
          <button
            type="button"
            onClick={() => setIsSectionExpanded(!isSectionExpanded)}
            className="w-full p-4 sm:p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4 text-left hover:bg-[#251D0F]/40 transition-colors cursor-pointer group"
            aria-expanded={isSectionExpanded}
            title={isSectionExpanded ? 'Contraer portal de formatos de registro' : 'Expandir portal de formatos de registro'}
          >
            <div className="flex items-start sm:items-center gap-3.5 sm:gap-4 min-w-0">
              <div className="w-12 h-12 sm:w-14 sm:h-14 rounded-2xl bg-gold-gradient text-black flex items-center justify-center font-black shadow-lg shrink-0 group-hover:scale-105 transition-transform">
                <FileSpreadsheet className="w-6 h-6 sm:w-7 sm:h-7 text-black stroke-[2.2]" />
              </div>
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2 mb-1">
                  <span className="text-[10px] font-mono font-bold text-[#FFE885] uppercase tracking-wider px-2 py-0.5 rounded-full bg-[#2A2012] border border-[#D4AF37]/50">
                    PORTAL OFICIAL DE TRÁMITES & FORMATOS INBR
                  </span>
                  <span className="text-[10px] font-mono text-emerald-400 font-bold bg-emerald-950/80 px-2 py-0.5 rounded-full border border-emerald-800">
                    5 Trámites en Línea
                  </span>
                </div>
                <h2 className="text-lg sm:text-2xl lg:text-3xl font-black text-white font-serif-luxury tracking-wide group-hover:text-[#FFE885] transition-colors leading-tight">
                  Trámites en Línea & Formularios Oficiales INBR
                </h2>
                <p className="text-xs sm:text-sm text-neutral-300 line-clamp-1 sm:line-clamp-none mt-0.5">
                  Inicial F1, Permanente, Homologación, Camada (con Cámara en Vivo) y Cambio de Propietario. El pago no incluye envío y los costos varían según el país.
                </p>
              </div>
            </div>

            <div className="flex items-center justify-between sm:justify-end gap-3 shrink-0 pt-2 sm:pt-0 border-t sm:border-t-0 border-neutral-800/80">
              <span className="text-xs font-bold text-[#FFE885] font-mono uppercase tracking-wider">
                {isSectionExpanded ? '▲ Contraer Trámites' : '▼ Abrir Trámites'}
              </span>
              <div className="w-9 h-9 sm:w-10 sm:h-10 rounded-xl bg-gold-gradient text-black flex items-center justify-center shadow-md group-hover:scale-110 transition-transform">
                {isSectionExpanded ? <ChevronUp className="w-5 h-5 text-black stroke-[2.5]" /> : <ChevronDown className="w-5 h-5 text-black stroke-[2.5]" />}
              </div>
            </div>
          </button>
        </div>

        {isSectionExpanded && (
          <OnlineTramiteFormsWorkspace
            externalActiveTab={sectionTab}
            onActiveTabChange={setSectionTab}
          />
        )}
      </div>
    </section>
  );
};
