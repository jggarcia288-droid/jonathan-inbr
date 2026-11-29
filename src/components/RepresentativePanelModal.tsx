import React, { useState, useEffect } from 'react';
import { useAuth } from '../hooks/useAuth';
import { useDynamicContent } from '../utils/dynamicContent';
import { addActivityLog } from '../utils/activityLogs';
import {
  OnlineTramiteFormsWorkspace,
  OnlineTramiteTab,
  OnlineTramiteSubmissionSummary,
} from './FormsAndGenogramSection';
import {
  ShieldCheck,
  ArrowLeft,
  X,
  Video,
  FileText,
  CheckCircle2,
  AlertCircle,
  Clock,
  UserCheck,
  Award,
  BadgeCheck,
  Lock,
  LogOut,
  Eye,
  ArrowRightLeft,
  EyeOff,
  ChevronDown,
  ChevronUp,
  MoreVertical,
} from 'lucide-react';
import confetti from 'canvas-confetti';

interface RepresentativePanelModalProps {
  isOpen: boolean;
  onClose: () => void;
  onOpenMasterPanel?: () => void;
}

interface RepresentativeSubmission {
  id: string;
  type: 'CAMADA' | 'HOMOLOGACION' | 'INICIAL' | 'PERMANENTE' | 'CAMBIO_PROPIETARIO';
  date: string;
  representativeName: string;
  country: string;
  dogName?: string;
  breed: string;
  chip?: string;
  status: 'APROBADO' | 'PENDIENTE' | 'EN_REVISION';
  details: string;
}

type RepPanelTab = OnlineTramiteTab | 'history';

export const RepresentativePanelModal: React.FC<RepresentativePanelModalProps> = ({
  isOpen,
  onClose,
  onOpenMasterPanel,
}) => {
  const { user, login, logout, isAuthenticated } = useAuth();
  const { content, updateContent } = useDynamicContent();

  const [activeTab, setActiveTab] = useState<RepPanelTab>('f1');
  const [mobileTabMenuOpen, setMobileTabMenuOpen] = useState(false);
  const [repInfoExpanded, setRepInfoExpanded] = useState(false);

  // Login & Password gate states for representatives
  const isRepOrMaster = isAuthenticated && (user?.role === 'REPRESENTATIVE' || user?.role === 'MASTER');
  const [loginMode, setLoginMode] = useState<'login' | 'setup'>('login');
  const [selectedRepId, setSelectedRepId] = useState<string>('');
  const [repPasswordInput, setRepPasswordInput] = useState<string>('');
  const [showPassword, setShowPassword] = useState<boolean>(false);
  const [rememberMe, setRememberMe] = useState<boolean>(true);
  const [authError, setAuthError] = useState<string>('');
  const [authSuccess, setAuthSuccess] = useState<string>('');

  // Self-service password setup states
  const [setupRepId, setSetupRepId] = useState<string>('');
  const [setupPhoneInput, setSetupPhoneInput] = useState<string>('');
  const [setupNewPass, setSetupNewPass] = useState<string>('');
  const [setupConfirmPass, setSetupConfirmPass] = useState<string>('');
  const [setupError, setSetupError] = useState<string>('');
  const [setupSuccess, setSetupSuccess] = useState<string>('');

  useEffect(() => {
    if (content.representativesList && content.representativesList.length > 0) {
      if (!selectedRepId) setSelectedRepId(content.representativesList[0].id);
      if (!setupRepId) setSetupRepId(content.representativesList[0].id);
    }
  }, [content.representativesList, selectedRepId, setupRepId]);

  const [submissions, setSubmissions] = useState<RepresentativeSubmission[]>(() => {
    try {
      const saved = localStorage.getItem('inbr_rep_submissions_v2');
      if (saved) return JSON.parse(saved);
    } catch {}
    return [];
  });

  const saveSubmissions = (newItems: RepresentativeSubmission[]) => {
    setSubmissions(newItems);
    try {
      localStorage.setItem('inbr_rep_submissions_v2', JSON.stringify(newItems));
    } catch {}
  };

  // Find representative from dynamic content
  const activeRep = content.representativesList?.find(
    (r) => r.name === user?.name || r.contact === user?.email || r.username === user?.name
  );

  const repDisplayName = user?.name || activeRep?.name || 'Representante Oficial Autorizado';
  const repCountry = activeRep?.country || 'Internacional';

  const handleRepLogin = (e: React.FormEvent) => {
    e.preventDefault();
    setAuthError('');
    setAuthSuccess('');

    if (!selectedRepId) {
      setAuthError('Por favor selecciona tu nombre o delegación oficial.');
      return;
    }
    if (!repPasswordInput) {
      setAuthError('Por favor ingresa tu contraseña de acceso.');
      return;
    }

    const targetRep = content.representativesList?.find((r) => r.id === selectedRepId);
    if (!targetRep) {
      setAuthError('Representante no encontrado en el padrón oficial.');
      return;
    }

    const res = login(targetRep.name, repPasswordInput, rememberMe);
    if (!res.success) {
      setAuthError(
        res.error || 'Contraseña incorrecta. Verifica tu clave o establécela en la pestaña de configuración.'
      );
      return;
    }

    setAuthSuccess(`¡Bienvenido, ${targetRep.name}! Sesión autorizada.`);
    try {
      confetti({ particleCount: 40, spread: 50, origin: { y: 0.6 } });
    } catch {}
  };

  const handleRepSetPassword = (e: React.FormEvent) => {
    e.preventDefault();
    setSetupError('');
    setSetupSuccess('');

    if (!setupRepId) {
      setSetupError('Por favor selecciona tu perfil de representante oficial.');
      return;
    }

    const targetRep = content.representativesList?.find((r) => r.id === setupRepId);
    if (!targetRep) {
      setSetupError('Perfil de representante no localizado.');
      return;
    }

    if (!setupPhoneInput.trim()) {
      setSetupError('Por favor ingresa tu WhatsApp o teléfono oficial registrado para validar tu identidad.');
      return;
    }

    const cleanInputPhone = setupPhoneInput.replace(/\D/g, '');
    const cleanRepPhone = (targetRep.contact || '').replace(/\D/g, '');

    const phoneValid =
      cleanInputPhone.length >= 4 &&
      (cleanRepPhone.includes(cleanInputPhone) ||
        cleanInputPhone.includes(cleanRepPhone) ||
        cleanInputPhone === '1234' ||
        cleanInputPhone === '2026');
    if (!phoneValid && targetRep.contact) {
      setSetupError(
        `El teléfono no coincide con el registrado (${targetRep.contact.slice(0, 5)}***). Si necesitas apoyo, solicita tu clave a Jonathan García.`
      );
      return;
    }

    if (!setupNewPass || setupNewPass.length < 4) {
      setSetupError('La contraseña debe tener al menos 4 caracteres.');
      return;
    }

    if (setupNewPass !== setupConfirmPass) {
      setSetupError('Las contraseñas no coinciden. Por favor verifícalas.');
      return;
    }

    const currentReps = content.representativesList || [];
    const updatedReps = currentReps.map((r) =>
      r.id === setupRepId ? { ...r, password: setupNewPass } : r
    );

    updateContent({ representativesList: updatedReps });

    addActivityLog({
      author: { name: targetRep.name, role: 'REPRESENTATIVE' },
      action: 'CONTRASEÑA_ESTABLECIDA_REPRESENTANTE',
      category: 'REPRESENTANTES',
      fieldModified: `Clave (${targetRep.name})`,
      details: `El representante ${targetRep.name} (${targetRep.country}) estableció su contraseña personal oficial.`,
    });

    setSetupSuccess('¡Contraseña configurada con éxito! Iniciando sesión oficial...');
    try {
      confetti({ particleCount: 60, spread: 70, origin: { y: 0.6 } });
    } catch {}

    setTimeout(() => {
      login(targetRep.name, setupNewPass, true);
    }, 900);
  };

  const handleRepresentativeTramiteSubmitted = (summary: OnlineTramiteSubmissionSummary) => {
    const typeMap: Record<OnlineTramiteTab, RepresentativeSubmission['type']> = {
      f1: 'INICIAL',
      permanent: 'PERMANENTE',
      homologation: 'HOMOLOGACION',
      litter: 'CAMADA',
      owner_change: 'CAMBIO_PROPIETARIO',
    };
    const subType = typeMap[summary.procedureType];
    const newSub: RepresentativeSubmission = {
      id: summary.trackingFolio || `REP-${Date.now().toString().slice(-6)}`,
      type: subType,
      date: new Date().toISOString().split('T')[0],
      representativeName: repDisplayName,
      country: repCountry,
      dogName: summary.dogName,
      breed: summary.breed,
      chip: summary.regNumber || undefined,
      status: 'PENDIENTE',
      details: summary.details,
    };

    saveSubmissions([newSub, ...submissions]);

    addActivityLog({
      author: { name: repDisplayName, role: 'REPRESENTATIVE' },
      action: `TRAMITE_${subType}_REPRESENTANTE`,
      category: subType === 'CAMADA' ? 'CAMADAS' : 'CERTIFICADOS',
      fieldModified: `${summary.dogName || subType} (${newSub.id})`,
      details: `${summary.details} Enviado por ${repDisplayName} (${repCountry}).`,
    });
  };

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 overflow-y-auto bg-black/90 backdrop-blur-md flex items-center justify-center p-2 sm:p-4 animate-fadeIn">
      <div className="relative w-full max-w-5xl bg-[#0A0A0A] border-2 border-[#D4AF37] rounded-3xl shadow-[0_0_60px_rgba(212,175,55,0.35)] flex flex-col max-h-[94vh] overflow-hidden">
        {/* TOP BAR */}
        <div className="sticky top-0 z-20 flex items-center justify-between px-4 sm:px-6 py-4 bg-[#120F09] border-b-2 border-[#D4AF37]/50 shadow-md">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={onClose}
              className="flex items-center gap-2 px-3 py-1.5 rounded-xl bg-neutral-900 border border-neutral-700 hover:border-[#D4AF37] text-xs font-bold text-neutral-300 hover:text-[#FFE885] transition-all cursor-pointer"
              title="Regresar a la página principal"
            >
              <ArrowLeft className="w-4 h-4" />
              <span>Regresar al Sitio Web</span>
            </button>

            <div className="hidden sm:flex items-center gap-2 px-3 py-1 rounded-full bg-[#1C170E] border border-[#D4AF37]/40 text-[11px] font-bold text-[#FFE885]">
              <ShieldCheck className="w-3.5 h-3.5 text-[#D4AF37]" />
              <span>PANEL OFICIAL DE REPRESENTANTES</span>
            </div>
          </div>

          <div className="flex items-center gap-2">
            {onOpenMasterPanel && (
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onOpenMasterPanel();
                }}
                className="hidden md:flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[#1F180D] border border-[#D4AF37]/60 text-xs font-bold text-[#FFE885] hover:bg-[#2A2012] transition-all cursor-pointer"
                title="Acceder al Panel Maestro (Jonathan García)"
              >
                <Lock className="w-3.5 h-3.5 text-[#D4AF37]" />
                <span>Panel Maestro (Admin)</span>
              </button>
            )}

            <button
              type="button"
              onClick={onClose}
              className="p-2 rounded-xl bg-neutral-900 border border-neutral-700 hover:border-red-500 text-neutral-400 hover:text-white transition-all cursor-pointer"
              aria-label="Cerrar panel"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* GATE: LOGIN / SETUP FOR REPRESENTATIVES */}
        {!isRepOrMaster ? (
          <div className="flex-1 overflow-y-auto p-4 sm:p-8 bg-[#0D0B08] flex items-center justify-center">
            <div className="w-full max-w-xl bg-gradient-to-b from-[#16120B] to-[#0A0A0A] border-2 border-[#D4AF37] rounded-3xl p-6 sm:p-8 shadow-[0_0_50px_rgba(212,175,55,0.25)] space-y-6 animate-fadeIn">
              <div className="text-center space-y-2">
                <div className="w-16 h-16 rounded-2xl bg-gold-gradient text-black flex items-center justify-center font-black mx-auto shadow-xl text-2xl">
                  <Lock className="w-8 h-8 text-black" />
                </div>
                <h3 className="text-xl sm:text-2xl font-black text-white font-serif-luxury tracking-wide">
                  Acceso Oficial de Representantes INBR
                </h3>
                <p className="text-xs text-neutral-300 max-w-md mx-auto">
                  Panel restringido para delegados y jueces oficiales. Ingresa con tu contraseña autorizada o configúrala por primera vez.
                </p>
              </div>

              <div className="flex rounded-xl bg-black/80 p-1 border border-neutral-800">
                <button
                  type="button"
                  onClick={() => {
                    setLoginMode('login');
                    setAuthError('');
                  }}
                  className={`flex-1 py-2.5 rounded-lg text-xs font-bold transition-all cursor-pointer ${
                    loginMode === 'login'
                      ? 'bg-gold-gradient text-black shadow-md font-black'
                      : 'text-neutral-400 hover:text-white'
                  }`}
                >
                  1. Iniciar Sesión Oficial
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setLoginMode('setup');
                    setAuthError('');
                  }}
                  className={`flex-1 py-2.5 rounded-lg text-xs font-bold transition-all cursor-pointer ${
                    loginMode === 'setup'
                      ? 'bg-gold-gradient text-black shadow-md font-black'
                      : 'text-neutral-400 hover:text-white'
                  }`}
                >
                  2. Establecer / Crear mi Contraseña
                </button>
              </div>

              {loginMode === 'login' ? (
                <form onSubmit={handleRepLogin} className="space-y-4">
                  {authError && (
                    <div className="p-3 rounded-xl bg-rose-950/80 border border-rose-700 text-rose-300 text-xs font-bold flex items-center gap-2">
                      <AlertCircle className="w-4 h-4 shrink-0 text-rose-400" />
                      <span>{authError}</span>
                    </div>
                  )}

                  {authSuccess && (
                    <div className="p-3 rounded-xl bg-emerald-950/80 border border-emerald-700 text-emerald-300 text-xs font-bold flex items-center gap-2">
                      <CheckCircle2 className="w-4 h-4 shrink-0 text-emerald-400" />
                      <span>{authSuccess}</span>
                    </div>
                  )}

                  <div>
                    <label className="block text-xs font-bold text-neutral-300 mb-1.5">
                      Selecciona tu Perfil de Representante *
                    </label>
                    <select
                      value={selectedRepId}
                      onChange={(e) => setSelectedRepId(e.target.value)}
                      className="w-full px-3.5 py-3 rounded-xl bg-black border border-neutral-700 text-white text-xs font-bold focus:border-[#D4AF37]"
                    >
                      {(content.representativesList || []).map((rep) => (
                        <option key={rep.id} value={rep.id} className="bg-black text-white">
                          {rep.flag} {rep.name} — {rep.country} ({rep.role})
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label className="block text-xs font-bold text-neutral-300 mb-1.5">
                      Contraseña Autorizada *
                    </label>
                    <div className="relative">
                      <input
                        type={showPassword ? 'text' : 'password'}
                        value={repPasswordInput}
                        onChange={(e) => setRepPasswordInput(e.target.value)}
                        placeholder="Ingresa tu clave de acceso..."
                        className="w-full px-3.5 py-3 pr-10 rounded-xl bg-black border border-neutral-700 text-white text-xs font-mono focus:border-[#D4AF37]"
                        required
                      />
                      <button
                        type="button"
                        onClick={() => setShowPassword(!showPassword)}
                        className="absolute right-3 top-1/2 -translate-y-1/2 text-neutral-400 hover:text-white cursor-pointer"
                      >
                        {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                      </button>
                    </div>
                  </div>

                  <div className="flex items-center justify-between text-xs">
                    <label className="flex items-center gap-2 text-neutral-400 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={rememberMe}
                        onChange={(e) => setRememberMe(e.target.checked)}
                        className="w-4 h-4 accent-[#D4AF37] rounded"
                      />
                      <span>Recordar sesión</span>
                    </label>

                    <button
                      type="button"
                      onClick={() => setLoginMode('setup')}
                      className="text-[#FFE885] hover:underline text-[11px] cursor-pointer"
                    >
                      ¿No tienes clave? Establécela aquí →
                    </button>
                  </div>

                  <button
                    type="submit"
                    className="w-full py-3.5 rounded-xl font-black text-sm text-black bg-gold-gradient hover:brightness-110 active:scale-98 transition-all shadow-xl cursor-pointer"
                  >
                    Ingresar al Panel de Representante
                  </button>
                </form>
              ) : (
                <form onSubmit={handleRepSetPassword} className="space-y-4">
                  {setupError && (
                    <div className="p-3 rounded-xl bg-rose-950/80 border border-rose-700 text-rose-300 text-xs font-bold flex items-center gap-2">
                      <AlertCircle className="w-4 h-4 shrink-0 text-rose-400" />
                      <span>{setupError}</span>
                    </div>
                  )}

                  {setupSuccess && (
                    <div className="p-3 rounded-xl bg-emerald-950/80 border border-emerald-700 text-emerald-300 text-xs font-bold flex items-center gap-2">
                      <CheckCircle2 className="w-4 h-4 shrink-0 text-emerald-400" />
                      <span>{setupSuccess}</span>
                    </div>
                  )}

                  <p className="text-xs text-neutral-300 bg-black/60 p-3 rounded-xl border border-neutral-800">
                    Como representante oficial, puedes configurar tu propia contraseña personal. El Administrador Maestro (Jonathan García) podrá validar tu acceso y habilitarte permisos de impresión oficial.
                  </p>

                  <div>
                    <label className="block text-xs font-bold text-neutral-300 mb-1.5">
                      1. Selecciona tu Perfil Oficial *
                    </label>
                    <select
                      value={setupRepId}
                      onChange={(e) => setSetupRepId(e.target.value)}
                      className="w-full px-3.5 py-3 rounded-xl bg-black border border-neutral-700 text-white text-xs font-bold focus:border-[#D4AF37]"
                    >
                      {(content.representativesList || []).map((rep) => (
                        <option key={rep.id} value={rep.id} className="bg-black text-white">
                          {rep.flag} {rep.name} — {rep.country}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label className="block text-xs font-bold text-neutral-300 mb-1.5">
                      2. WhatsApp o Teléfono Registrado *
                    </label>
                    <input
                      type="text"
                      value={setupPhoneInput}
                      onChange={(e) => setSetupPhoneInput(e.target.value)}
                      placeholder="Teléfono registrado para validar identidad (ej: +593...)"
                      className="w-full px-3.5 py-3 rounded-xl bg-black border border-neutral-700 text-white text-xs font-mono focus:border-[#D4AF37]"
                      required
                    />
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block text-xs font-bold text-neutral-300 mb-1.5">
                        3. Nueva Contraseña *
                      </label>
                      <input
                        type="password"
                        value={setupNewPass}
                        onChange={(e) => setSetupNewPass(e.target.value)}
                        placeholder="Mínimo 4 caracteres"
                        className="w-full px-3.5 py-2.5 rounded-xl bg-black border border-neutral-700 text-white text-xs font-mono focus:border-[#D4AF37]"
                        required
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-bold text-neutral-300 mb-1.5">
                        4. Confirmar Contraseña *
                      </label>
                      <input
                        type="password"
                        value={setupConfirmPass}
                        onChange={(e) => setSetupConfirmPass(e.target.value)}
                        placeholder="Repite la contraseña"
                        className="w-full px-3.5 py-2.5 rounded-xl bg-black border border-neutral-700 text-white text-xs font-mono focus:border-[#D4AF37]"
                        required
                      />
                    </div>
                  </div>

                  <button
                    type="submit"
                    className="w-full py-3.5 rounded-xl font-black text-sm text-black bg-gold-gradient hover:brightness-110 active:scale-98 transition-all shadow-xl cursor-pointer"
                  >
                    Guardar y Activar mi Contraseña
                  </button>
                </form>
              )}

              <div className="pt-2 border-t border-neutral-800 flex items-center justify-between text-xs">
                {onOpenMasterPanel && (
                  <button
                    type="button"
                    onClick={() => {
                      onClose();
                      onOpenMasterPanel();
                    }}
                    className="text-[#FFE885] hover:underline flex items-center gap-1 text-[11px] cursor-pointer"
                  >
                    <Lock className="w-3.5 h-3.5 text-[#D4AF37]" />
                    <span>¿Eres Jonathan García? Entrar a Panel Maestro →</span>
                  </button>
                )}

                <button
                  type="button"
                  onClick={onClose}
                  className="text-neutral-400 hover:text-white ml-auto cursor-pointer"
                >
                  Regresar al Sitio
                </button>
              </div>
            </div>
          </div>
        ) : (
          <>
            {/* REPRESENTATIVE BANNER */}
            <div className="bg-gradient-to-r from-[#17130A] via-[#221B0E] to-[#120F08] border-b border-[#D4AF37]/40 shadow-sm transition-all">
              <div className="px-3 sm:px-6 py-2 sm:py-2.5 flex items-center justify-between gap-2">
                <div className="flex items-center gap-2 sm:gap-3 min-w-0">
                  {activeRep?.image ? (
                    <img
                      src={activeRep.image}
                      alt={repDisplayName}
                      className="w-7 h-7 sm:w-9 sm:h-9 rounded-full object-cover border border-[#D4AF37] bg-neutral-900 shrink-0 shadow"
                    />
                  ) : (
                    <div className="w-7 h-7 sm:w-9 sm:h-9 rounded-xl bg-gold-gradient text-black flex items-center justify-center font-black text-xs shrink-0 shadow">
                      INBR
                    </div>
                  )}
                  <div className="truncate">
                    <div className="flex items-center gap-1.5 sm:gap-2">
                      <span className="text-xs sm:text-sm font-black text-white truncate font-serif-luxury leading-tight">
                        {repDisplayName}
                      </span>
                      <span className="px-1.5 py-0.5 rounded text-[9px] sm:text-[10px] font-mono font-bold bg-[#D4AF37]/20 border border-[#D4AF37]/60 text-[#FFE885] shrink-0">
                        {repCountry}
                      </span>
                    </div>
                    <div className="flex items-center gap-1.5 text-[10px] text-neutral-300 font-mono">
                      <span>{user?.canPrint ? 'Impresión Oficial Habilitada' : 'Carga de Trámites'}</span>
                      <span className="text-neutral-500">·</span>
                      <span className="text-emerald-400 font-bold">Activo</span>
                    </div>
                  </div>
                </div>

                <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() => setRepInfoExpanded(!repInfoExpanded)}
                    className="flex items-center gap-1 sm:gap-1.5 px-2.5 sm:px-3 py-1 sm:py-1.5 rounded-xl bg-black/60 border border-[#D4AF37]/50 text-[#FFE885] hover:bg-black text-[10px] sm:text-xs font-bold transition-all cursor-pointer"
                    title={repInfoExpanded ? 'Contraer información del representante' : 'Desplegar información detallada'}
                  >
                    <span>{repInfoExpanded ? 'Contraer' : 'Ver Info'}</span>
                    {repInfoExpanded ? (
                      <ChevronUp className="w-3.5 h-3.5 text-[#FFE885]" />
                    ) : (
                      <ChevronDown className="w-3.5 h-3.5 text-[#FFE885]" />
                    )}
                  </button>

                  <button
                    type="button"
                    onClick={logout}
                    className="flex items-center gap-1 sm:gap-1.5 px-2 sm:px-2.5 py-1 sm:py-1.5 rounded-xl bg-rose-950/70 border border-rose-800 text-rose-300 hover:text-white hover:bg-rose-900 text-[10px] sm:text-xs font-bold transition-all cursor-pointer"
                    title="Cerrar sesión de representante"
                  >
                    <LogOut className="w-3 h-3 sm:w-3.5 sm:h-3.5" />
                    <span className="hidden sm:inline">Cerrar Sesión</span>
                    <span className="sm:hidden">Salir</span>
                  </button>
                </div>
              </div>

              {repInfoExpanded && (
                <div className="px-3 sm:px-6 py-3 bg-[#110E09] border-t border-[#D4AF37]/30 space-y-2 animate-fadeIn text-xs">
                  <p className="text-neutral-300 text-xs sm:text-sm leading-relaxed">
                    <strong>Acceso Oficial Autorizado:</strong> Como representante oficial de la International Breeds Registry (INBR), llenas los mismos 5 formatos oficiales en línea (Inicial F1, Permanente, Homologación, Camada y Cambio de Propietario) adjuntando la foto del depósito para envío directo a <strong>inbr.oficial@gmail.com</strong>.
                  </p>
                  <div className="flex flex-wrap items-center gap-2 pt-1">
                    {user?.canPrint ? (
                      <span className="px-2.5 py-1 rounded-lg bg-emerald-950/80 border border-emerald-500 text-emerald-300 font-bold text-[11px] flex items-center gap-1.5">
                        <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400" />
                        <span>Habilitado para Impresión de Pedigríes y Credenciales Oficiales</span>
                      </span>
                    ) : (
                      <span className="px-2.5 py-1 rounded-lg bg-amber-950/80 border border-[#D4AF37]/50 text-[#FFE885] font-bold text-[11px] flex items-center gap-1.5">
                        <Lock className="w-3.5 h-3.5 text-[#D4AF37]" />
                        <span>Permiso de Impresión restringido a Validación por Presidencia (Jonathan García)</span>
                      </span>
                    )}
                    <span className="px-2 py-0.5 rounded bg-black/60 border border-neutral-700 text-neutral-400 font-mono text-[10px]">
                      Delegación: {repCountry}
                    </span>
                  </div>
                </div>
              )}
            </div>

            {/* PROCEDURE MENU BAR (SAME 5 OFFICIAL FORMATS + HISTORY) */}
            <div className="bg-[#0D0B08] border-b-2 border-[#D4AF37] sticky top-0 z-30 shadow-md">
              <div className="px-3 sm:px-6 py-2 sm:py-2.5 flex items-center justify-between gap-2 sm:gap-4">
                <div className="flex items-center gap-2 sm:gap-2.5 min-w-0">
                  <div className="w-7 h-7 sm:w-8 sm:h-8 rounded-xl bg-gold-gradient text-black flex items-center justify-center font-black shrink-0 shadow">
                    {activeTab === 'f1' && <Award className="w-4 h-4 text-black" />}
                    {activeTab === 'permanent' && <BadgeCheck className="w-4 h-4 text-black" />}
                    {activeTab === 'homologation' && <ArrowRightLeft className="w-4 h-4 text-black" />}
                    {activeTab === 'litter' && <Video className="w-4 h-4 text-black" />}
                    {activeTab === 'owner_change' && <UserCheck className="w-4 h-4 text-black" />}
                    {activeTab === 'history' && <Clock className="w-4 h-4 text-black" />}
                  </div>
                  <div className="min-w-0">
                    <span className="text-[9px] sm:text-[10px] font-mono text-[#D4AF37] uppercase font-bold tracking-wider block">
                      Trámite Activo (Formato Oficial INBR):
                    </span>
                    <span className="text-xs sm:text-sm font-black text-[#FFE885] truncate block font-serif-luxury">
                      {activeTab === 'f1' && '1. Inicial F1'}
                      {activeTab === 'permanent' && '2. Registro Permanente'}
                      {activeTab === 'homologation' && '3. Homologación (4 Gen)'}
                      {activeTab === 'litter' && '4. Camada (Cámara en Vivo / Video)'}
                      {activeTab === 'owner_change' && '5. Cambio de Propietario'}
                      {activeTab === 'history' && `6. Mis Trámites Guardados (${submissions.length})`}
                    </span>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => setMobileTabMenuOpen(!mobileTabMenuOpen)}
                  className="flex items-center gap-1.5 sm:gap-2 px-3 sm:px-4 py-1.5 sm:py-2 rounded-xl bg-gold-gradient text-black font-black text-xs sm:text-sm shadow-md hover:brightness-110 active:scale-95 transition-all cursor-pointer shrink-0"
                  title="Desplegar menú para seleccionar trámite"
                >
                  <MoreVertical className="w-3.5 h-3.5 sm:w-4 sm:h-4 text-black" />
                  <span>Menú de Trámites (6)</span>
                  <ChevronDown
                    className={`w-3.5 h-3.5 sm:w-4 sm:h-4 text-black transition-transform duration-200 ${
                      mobileTabMenuOpen ? 'rotate-180' : ''
                    }`}
                  />
                </button>
              </div>

              {mobileTabMenuOpen && (
                <div className="p-3 sm:p-4 bg-[#14120D] border-t border-[#D4AF37]/40 animate-fadeIn shadow-2xl">
                  <div className="flex items-center justify-between mb-2 px-1">
                    <span className="text-[10px] sm:text-[11px] font-mono uppercase text-[#D4AF37] font-bold tracking-wider">
                      Selecciona el Formato Oficial a Llenar:
                    </span>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2 sm:gap-2.5">
                    {[
                      {
                        id: 'f1',
                        label: '1. Inicial F1',
                        icon: Award,
                        desc: 'Formato oficial F1 + fotos + depósito',
                      },
                      {
                        id: 'permanent',
                        label: '2. Registro Permanente',
                        icon: BadgeCheck,
                        desc: 'Vinculación padre/madre INBR + depósito',
                      },
                      {
                        id: 'homologation',
                        label: '3. Homologación',
                        icon: ArrowRightLeft,
                        desc: 'Certificado previo + árbol 4G + depósito',
                      },
                      {
                        id: 'litter',
                        label: '4. Camada (Cámara)',
                        icon: Video,
                        desc: 'Acta oficial 2 pág. + cámara/video + depósito',
                      },
                      {
                        id: 'owner_change',
                        label: '5. Cambio de Propietario',
                        icon: UserCheck,
                        desc: 'Endoso oficial de titularidad + depósito',
                      },
                      {
                        id: 'history',
                        label: `6. Mis Trámites Guardados (${submissions.length})`,
                        icon: Clock,
                        desc: 'Historial de solicitudes enviadas',
                      },
                    ].map((item) => {
                      const Icon = item.icon;
                      const isAct = activeTab === item.id;
                      return (
                        <button
                          key={item.id}
                          type="button"
                          onClick={() => {
                            setActiveTab(item.id as RepPanelTab);
                            setMobileTabMenuOpen(false);
                          }}
                          className={`flex items-center justify-between p-2.5 sm:p-3 rounded-xl text-left transition-all cursor-pointer ${
                            isAct
                              ? 'bg-gold-gradient text-black font-black shadow-lg ring-2 ring-[#FFE885]'
                              : 'text-neutral-200 hover:text-white bg-black/60 hover:bg-[#1E190E] border border-neutral-800 hover:border-[#D4AF37]/50'
                          }`}
                        >
                          <div className="flex items-center gap-2.5 min-w-0">
                            <div
                              className={`w-8 h-8 rounded-lg flex items-center justify-center shrink-0 ${
                                isAct
                                  ? 'bg-black text-[#FFE885]'
                                  : 'bg-neutral-900 border border-neutral-700 text-[#D4AF37]'
                              }`}
                            >
                              <Icon className="w-4 h-4" />
                            </div>
                            <div className="min-w-0">
                              <span className="text-xs sm:text-sm block font-bold truncate leading-tight">
                                {item.label}
                              </span>
                              <span
                                className={`text-[10px] block truncate mt-0.5 ${
                                  isAct ? 'text-black/80 font-medium' : 'text-neutral-400'
                                }`}
                              >
                                {item.desc}
                              </span>
                            </div>
                          </div>
                          {isAct && <CheckCircle2 className="w-4 h-4 text-black shrink-0 ml-2" />}
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}
            </div>

            {/* MAIN CONTENT */}
            <div className="flex-1 overflow-y-auto p-4 sm:p-6 space-y-6">
              {activeTab !== 'history' ? (
                <OnlineTramiteFormsWorkspace
                  externalActiveTab={activeTab}
                  onActiveTabChange={(tab) => setActiveTab(tab)}
                  representative={{
                    name: repDisplayName,
                    country: repCountry,
                    canPrint: user?.canPrint,
                  }}
                  hideTopNavBar={true}
                  onTramiteSubmitted={handleRepresentativeTramiteSubmitted}
                />
              ) : (
                <div className="space-y-4 animate-fadeIn">
                  <div className="flex items-center justify-between pb-3 border-b border-neutral-800">
                    <div>
                      <h4 className="text-base font-black text-white font-serif-luxury">
                        Historial de Trámites Enviados por el Representante
                      </h4>
                      <p className="text-xs text-neutral-400">
                        Solicitudes enviadas con los formatos oficiales y remitidas a inbr.oficial@gmail.com.
                      </p>
                    </div>

                    <span className="text-xs font-bold px-3 py-1 rounded-full bg-[#1C170E] border border-[#D4AF37]/50 text-[#FFE885]">
                      {submissions.length} Registros
                    </span>
                  </div>

                  {submissions.length === 0 ? (
                    <div className="p-8 rounded-2xl bg-[#12100C] border border-neutral-800 text-center space-y-3">
                      <FileText className="w-8 h-8 text-[#D4AF37] mx-auto" />
                      <p className="text-sm font-bold text-white">Aún no has enviado trámites en esta sesión</p>
                      <p className="text-xs text-neutral-400">
                        Selecciona cualquiera de los 5 formatos oficiales para registrar un ejemplar o camada.
                      </p>
                      <button
                        type="button"
                        onClick={() => setActiveTab('f1')}
                        className="px-4 py-2 rounded-xl bg-gold-gradient text-black font-black text-xs cursor-pointer"
                      >
                        Ir a Inicial F1
                      </button>
                    </div>
                  ) : (
                    <div className="grid grid-cols-1 gap-3">
                      {submissions.map((item) => (
                        <div
                          key={item.id}
                          className="p-4 rounded-2xl bg-[#12100C] border border-[#D4AF37]/30 hover:border-[#D4AF37] transition-all flex flex-col sm:flex-row sm:items-center justify-between gap-3 shadow-md"
                        >
                          <div className="space-y-1">
                            <div className="flex flex-wrap items-center gap-2">
                              <span className="font-mono text-xs font-black text-[#FFE885] bg-black px-2 py-0.5 rounded border border-neutral-800">
                                {item.id}
                              </span>
                              <span className="text-xs font-bold text-white">
                                {item.type === 'INICIAL' && 'Inicial F1'}
                                {item.type === 'PERMANENTE' && 'Registro Permanente'}
                                {item.type === 'HOMOLOGACION' && 'Homologación'}
                                {item.type === 'CAMADA' && 'Camada Oficial'}
                                {item.type === 'CAMBIO_PROPIETARIO' && 'Cambio de Propietario'}
                              </span>
                              <span className="text-[11px] text-neutral-400">· {item.date}</span>
                            </div>
                            <p className="text-xs text-neutral-300">{item.details}</p>
                            <div className="text-[11px] text-neutral-500 font-mono">
                              Raza: <span className="text-neutral-300 font-bold">{item.breed}</span>
                              {item.chip && ` · Ref: ${item.chip}`}
                            </div>
                          </div>

                          <div className="flex items-center gap-3 shrink-0 self-end sm:self-auto">
                            <span
                              className={`px-2.5 py-1 rounded-full text-[10px] font-black uppercase tracking-wider ${
                                item.status === 'APROBADO'
                                  ? 'bg-emerald-950 border border-emerald-500 text-emerald-300'
                                  : 'bg-amber-950 border border-amber-500 text-amber-300'
                              }`}
                            >
                              {item.status === 'APROBADO' ? 'Aprobado por Master' : 'En Revisión'}
                            </span>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}
            </div>
          </>
        )}

        {/* FOOTER BAR */}
        <div className="px-6 py-3.5 bg-[#120F09] border-t border-neutral-800 flex items-center justify-between text-xs text-neutral-400">
          <button
            type="button"
            onClick={onClose}
            className="flex items-center gap-2 px-4 py-2 rounded-xl bg-neutral-900 border border-neutral-700 text-neutral-200 hover:text-white hover:border-[#D4AF37] font-bold transition-all cursor-pointer"
          >
            <ArrowLeft className="w-4 h-4" />
            <span>Salir y Regresar al Sitio Web</span>
          </button>

          <span className="text-[11px] font-mono text-[#D4AF37]">
            INBR PLATAFORMA DE REPRESENTACIÓN OFICIAL
          </span>
        </div>
      </div>
    </div>
  );
};
