import React, { useState, useEffect, useRef } from 'react';
import { useTranslation } from '../context/LanguageContext';
import { useAuth } from '../hooks/useAuth';
import { 
  useDynamicContent, 
  syncTeamToSupabase, 
  ExecutiveTeamMember, 
  TeamRepresentative, 
  TeamJudge, 
  uploadCmsImage,
  markLocalEditActivity
} from '../utils/dynamicContent';
import { 
  Users, 
  Award, 
  Shield, 
  MapPin, 
  Edit3, 
  Plus, 
  Settings, 
  Save, 
  CheckCircle2, 
  RefreshCw, 
  Trash2, 
  Camera, 
  UploadCloud, 
  Check,
  Loader2
} from 'lucide-react';

interface TeamSectionProps {
  onOpenAdminPanel?: () => void;
}

export const TeamSection: React.FC<TeamSectionProps> = ({ onOpenAdminPanel }) => {
  const { t } = useTranslation();
  const { content } = useDynamicContent();
  const { user, isAuthenticated } = useAuth();
  const isMaster = Boolean(isAuthenticated && user?.role === 'MASTER');
  const [activeTab, setActiveTab] = useState<'executive' | 'representatives' | 'judges'>('executive');

  // Editable lists with automatic Supabase sync
  const [execTeam, setExecTeam] = useState<ExecutiveTeamMember[]>(content.executiveTeam || []);
  const [repList, setRepList] = useState<TeamRepresentative[]>(content.representativesList || []);
  const [judgList, setJudgList] = useState<TeamJudge[]>(content.judgesList || []);

  const [isEditMode, setIsEditMode] = useState<boolean>(false);
  const effectiveEditMode = isMaster && isEditMode;
  const [saveStatus, setSaveStatus] = useState<'idle' | 'saving' | 'saved' | 'error'>('idle');
  const [savedMemberId, setSavedMemberId] = useState<string | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [uploadingKeys, setUploadingKeys] = useState<Record<string, boolean>>({});
  const [lastSavedTime, setLastSavedTime] = useState<string | null>(null);
  const [selectedPhoto, setSelectedPhoto] = useState<{ url: string; name: string; title: string } | null>(null);

  const latestExecRef = useRef<ExecutiveTeamMember[]>(execTeam);
  const latestRepRef = useRef<TeamRepresentative[]>(repList);
  const latestJudgRef = useRef<TeamJudge[]>(judgList);
  const dirtyRef = useRef<{ exec: boolean; rep: boolean; judg: boolean }>({
    exec: false,
    rep: false,
    judg: false,
  });
  const uploadingCountRef = useRef<number>(0);
  const autosaveTimersRef = useRef<{ exec?: any; rep?: any; judg?: any }>({});

  useEffect(() => {
    if (!isMaster && isEditMode) {
      setIsEditMode(false);
    }
  }, [isMaster, isEditMode]);

  useEffect(() => {
    return () => {
      if (autosaveTimersRef.current.exec) clearTimeout(autosaveTimersRef.current.exec);
      if (autosaveTimersRef.current.rep) clearTimeout(autosaveTimersRef.current.rep);
      if (autosaveTimersRef.current.judg) clearTimeout(autosaveTimersRef.current.judg);
    };
  }, []);

  // Keep in sync when content updates from Supabase, without overwriting active local edits/uploads
  useEffect(() => {
    if (uploadingCountRef.current > 0) return;
    if (!dirtyRef.current.exec && content.executiveTeam && content.executiveTeam.length > 0) {
      latestExecRef.current = content.executiveTeam;
      setExecTeam(content.executiveTeam);
    }
    if (!dirtyRef.current.rep && content.representativesList && content.representativesList.length > 0) {
      latestRepRef.current = content.representativesList;
      setRepList(content.representativesList);
    }
    if (!dirtyRef.current.judg && content.judgesList && content.judgesList.length > 0) {
      latestJudgRef.current = content.judgesList;
      setJudgList(content.judgesList);
    }
  }, [content.executiveTeam, content.representativesList, content.judgesList]);

  // Isolated per-category autosave so editing 1 tab never overwrites the other 2 tabs
  const scheduleCategorySave = (
    category: 'exec' | 'rep' | 'judg',
    immediate: boolean = false
  ) => {
    if (!isMaster) return;
    markLocalEditActivity();
    dirtyRef.current[category] = true;
    setSaveStatus('saving');

    if (autosaveTimersRef.current[category]) {
      clearTimeout(autosaveTimersRef.current[category]);
    }

    const flush = async () => {
      const payload =
        category === 'exec'
          ? { executiveTeam: latestExecRef.current }
          : category === 'rep'
          ? { representativesList: latestRepRef.current }
          : { judgesList: latestJudgRef.current };

      const res = await syncTeamToSupabase(payload);
      if (res.success) {
        dirtyRef.current[category] = false;
        setSaveStatus('saved');
        setLastSavedTime(new Date().toLocaleTimeString('es-MX', { hour: '2-digit', minute: '2-digit', second: '2-digit' }));
        setTimeout(() => setSaveStatus((prev) => (prev === 'saved' ? 'idle' : prev)), 3000);
      } else {
        setSaveStatus('error');
      }
    };

    if (immediate) {
      flush();
    } else {
      autosaveTimersRef.current[category] = setTimeout(flush, 700);
    }
  };

  // Manual save for a single member (only saves active tab category)
  const handleSaveSingleMember = async (id: string) => {
    if (!isMaster) return;
    setSavedMemberId(id);
    setSaveStatus('saving');
    const category = activeTab === 'executive' ? 'exec' : activeTab === 'representatives' ? 'rep' : 'judg';
    if (autosaveTimersRef.current[category]) clearTimeout(autosaveTimersRef.current[category]);

    const payload =
      category === 'exec'
        ? { executiveTeam: latestExecRef.current }
        : category === 'rep'
        ? { representativesList: latestRepRef.current }
        : { judgesList: latestJudgRef.current };

    const res = await syncTeamToSupabase(payload);

    if (res.success) {
      dirtyRef.current[category] = false;
      setSaveStatus('saved');
      setLastSavedTime(new Date().toLocaleTimeString('es-MX', { hour: '2-digit', minute: '2-digit', second: '2-digit' }));
      setTimeout(() => {
        setSavedMemberId(null);
        setSaveStatus((prev) => (prev === 'saved' ? 'idle' : prev));
      }, 2500);
    } else {
      setSavedMemberId(null);
      setSaveStatus('error');
    }
  };

  // Manual save all
  const handleSaveAll = async () => {
    if (!isMaster) return;
    setSaveStatus('saving');
    if (autosaveTimersRef.current.exec) clearTimeout(autosaveTimersRef.current.exec);
    if (autosaveTimersRef.current.rep) clearTimeout(autosaveTimersRef.current.rep);
    if (autosaveTimersRef.current.judg) clearTimeout(autosaveTimersRef.current.judg);

    const res = await syncTeamToSupabase({
      executiveTeam: latestExecRef.current,
      representativesList: latestRepRef.current,
      judgesList: latestJudgRef.current,
    });

    if (res.success) {
      dirtyRef.current = { exec: false, rep: false, judg: false };
      setSaveStatus('saved');
      setLastSavedTime(new Date().toLocaleTimeString('es-MX', { hour: '2-digit', minute: '2-digit', second: '2-digit' }));
      setTimeout(() => setSaveStatus((prev) => (prev === 'saved' ? 'idle' : prev)), 3500);
    } else {
      setSaveStatus('error');
    }
  };

  // Executive team management
  const handleAddExecutive = () => {
    const newMember: ExecutiveTeamMember = {
      id: `exec-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      name: 'Nuevo Miembro Directivo',
      title: 'Cargo Directivo',
      badge: 'Dirección & Liderazgo',
      image: '',
    };
    const next = [...latestExecRef.current, newMember];
    latestExecRef.current = next;
    setExecTeam(next);
    scheduleCategorySave('exec', true);
  };

  const handleUpdateExecutive = (id: string, patch: Partial<ExecutiveTeamMember>, immediate: boolean = false) => {
    const next = latestExecRef.current.map((m) => (m.id === id ? { ...m, ...patch } : m));
    latestExecRef.current = next;
    setExecTeam(next);
    scheduleCategorySave('exec', immediate);
  };

  const handleDeleteExecutive = (id: string) => {
    if (latestExecRef.current.length <= 1) return;
    const next = latestExecRef.current.filter((m) => m.id !== id);
    latestExecRef.current = next;
    setExecTeam(next);
    setConfirmDeleteId(null);
    scheduleCategorySave('exec', true);
  };

  // Representatives management
  const handleAddRepresentative = () => {
    const suffix = Math.random().toString(36).slice(2, 6);
    const newRep: TeamRepresentative = {
      id: `rep-${Date.now()}-${suffix}`,
      name: 'Nuevo Representante',
      country: 'México / USA',
      flag: '🇲🇽',
      role: 'Representante Oficial',
      contact: '+52 998 000 0000',
      image: '',
    };
    const next = [...latestRepRef.current, newRep];
    latestRepRef.current = next;
    setRepList(next);
    scheduleCategorySave('rep', true);
  };

  const handleUpdateRepresentative = (id: string, patch: Partial<TeamRepresentative>, immediate: boolean = false) => {
    const next = latestRepRef.current.map((r) => (r.id === id ? { ...r, ...patch } : r));
    latestRepRef.current = next;
    setRepList(next);
    scheduleCategorySave('rep', immediate);
  };

  const handleDeleteRepresentative = (id: string) => {
    if (latestRepRef.current.length <= 1) return;
    const next = latestRepRef.current.filter((r) => r.id !== id);
    latestRepRef.current = next;
    setRepList(next);
    setConfirmDeleteId(null);
    scheduleCategorySave('rep', true);
  };

  // Judges management
  const handleAddJudge = () => {
    const newJudge: TeamJudge = {
      id: `judge-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      name: 'Nuevo Juez Calificado',
      origin: 'México',
      specialty: 'Conformación Bull & Molosos',
      experience: 'Juez Acreditado INBR',
      badge: 'Juez Licenciado INBR',
      image: '',
    };
    const next = [...latestJudgRef.current, newJudge];
    latestJudgRef.current = next;
    setJudgList(next);
    scheduleCategorySave('judg', true);
  };

  const handleUpdateJudge = (id: string, patch: Partial<TeamJudge>, immediate: boolean = false) => {
    const next = latestJudgRef.current.map((j) => (j.id === id ? { ...j, ...patch } : j));
    latestJudgRef.current = next;
    setJudgList(next);
    scheduleCategorySave('judg', immediate);
  };

  const handleDeleteJudge = (id: string) => {
    if (latestJudgRef.current.length <= 1) return;
    const next = latestJudgRef.current.filter((j) => j.id !== id);
    latestJudgRef.current = next;
    setJudgList(next);
    setConfirmDeleteId(null);
    scheduleCategorySave('judg', true);
  };

  // Handle photo upload directly (Master only) using live refs so concurrent edits never clobber
  const handleUploadPhoto = async (type: 'exec' | 'rep' | 'judg', id: string, file: File) => {
    if (!isMaster) return;
    const key = `${type}-${id}`;
    uploadingCountRef.current += 1;
    setUploadingKeys((prev) => ({ ...prev, [key]: true }));
    markLocalEditActivity();
    try {
      const url = await uploadCmsImage(file);
      if (!url) {
        setSaveStatus('error');
        return;
      }
      if (type === 'exec') handleUpdateExecutive(id, { image: url }, true);
      if (type === 'rep') handleUpdateRepresentative(id, { image: url }, true);
      if (type === 'judg') handleUpdateJudge(id, { image: url }, true);
    } catch (e) {
      console.error('Error uploading photo:', e);
      setSaveStatus('error');
    } finally {
      uploadingCountRef.current = Math.max(0, uploadingCountRef.current - 1);
      setUploadingKeys((prev) => {
        const next = { ...prev };
        delete next[key];
        return next;
      });
    }
  };

  return (
    <section id="equipo" className="py-20 bg-[#0D0D0D] relative border-t border-b border-[#D4AF37]/20">
      {/* Modal para ver la foto en grande */}
      {selectedPhoto && (
        <div 
          className="fixed inset-0 z-50 bg-black/90 backdrop-blur-md flex items-center justify-center p-4 animate-fadeIn"
          onClick={() => setSelectedPhoto(null)}
        >
          <div 
            className="relative max-w-lg w-full bg-[#14120D] border-2 border-[#D4AF37] rounded-3xl p-6 shadow-2xl text-center space-y-4"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="relative w-64 h-64 sm:w-80 sm:h-80 mx-auto rounded-2xl overflow-hidden border-2 border-[#D4AF37] shadow-[0_0_40px_rgba(212,175,55,0.4)] bg-black">
              <img 
                src={selectedPhoto.url} 
                alt={selectedPhoto.name} 
                className="w-full h-full object-cover" 
              />
            </div>
            <div>
              <h3 className="text-2xl font-black text-white font-serif-luxury tracking-wide">
                {selectedPhoto.name}
              </h3>
              <p className="text-sm font-bold text-[#FFE885] mt-1 uppercase font-mono">
                {selectedPhoto.title}
              </p>
              <span className="inline-block mt-2 px-3 py-1 rounded-full bg-[#1F1910] border border-[#D4AF37]/60 text-xs font-mono text-[#E7C888]">
                INBR KENNEL CLUB OFICIAL
              </span>
            </div>
            <button
              type="button"
              onClick={() => setSelectedPhoto(null)}
              className="px-6 py-2 rounded-xl bg-gold-gradient text-black font-black text-xs hover:brightness-110 active:scale-95 transition-all cursor-pointer"
            >
              Cerrar Vista Ampliada
            </button>
          </div>
        </div>
      )}

      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8" data-no-dom-override="true">
        {/* Section Header */}
        <div className="text-center max-w-3xl mx-auto mb-10">
          <div className="inline-flex items-center gap-2 px-3.5 py-1 rounded-full bg-[#18150f] border border-[#C9A86A]/40 mb-4 shadow-sm">
            <Users className="w-4 h-4 text-[#C9A86A]" />
            <span className="text-xs font-semibold text-[#E7C888] tracking-widest uppercase">
              {content.teamBadge || t('team.badge')}
            </span>
          </div>
          <h2 className="text-3xl sm:text-5xl font-extrabold text-white font-serif-luxury tracking-wide mb-4">
            {content.teamTitle || t('team.title')}
          </h2>
          <p className="text-neutral-300 text-base sm:text-lg mb-6">
            {content.teamSubtitle || t('team.subtitle')}
          </p>

          {/* Action Bar: Toggle Modo Edición y Panel Maestro (Exclusivo Administrador Maestro) */}
          {isMaster && (
            <div className="flex flex-wrap items-center justify-center gap-3">
              <button
                type="button"
                onClick={() => setIsEditMode(!isEditMode)}
                className={`inline-flex items-center gap-2 px-5 py-2.5 rounded-2xl font-black text-xs sm:text-sm shadow-xl transition-all cursor-pointer ${
                  effectiveEditMode
                    ? 'bg-amber-400 text-black border-2 border-white'
                    : 'bg-gold-gradient text-black hover:scale-105 active:scale-95'
                }`}
              >
                <Edit3 className="w-4 h-4 text-black" />
                <span>{effectiveEditMode ? '✓ Finalizar Edición de Equipo' : '✏️ Modo Edición con Botones de Guardar (Supabase)'}</span>
              </button>

              {onOpenAdminPanel && (
                <button
                  type="button"
                  onClick={onOpenAdminPanel}
                  className="inline-flex items-center gap-2 px-4 py-2.5 rounded-2xl bg-[#18140B] border border-[#D4AF37]/70 text-xs sm:text-sm font-bold text-[#FFE885] hover:bg-[#2A2010] transition-all cursor-pointer"
                  title="Abrir Panel Maestro para configuración avanzada"
                >
                  <Settings className="w-4 h-4 text-[#D4AF37]" />
                  <span>Panel Maestro Completo</span>
                </button>
              )}
            </div>
          )}
        </div>

        {/* BARRA DE HERRAMIENTAS DE EDICIÓN CON AUTOGUARDADO EN SUPABASE (EXCLUSIVO MASTER) */}
        {effectiveEditMode && (
          <div className="mb-10 p-5 rounded-3xl bg-[#12100B] border-2 border-[#D4AF37] shadow-2xl flex flex-col sm:flex-row sm:items-center justify-between gap-4 animate-fadeIn">
            <div className="space-y-1">
              <div className="flex items-center gap-2">
                <span className="w-2.5 h-2.5 rounded-full bg-emerald-400 animate-pulse" />
                <h4 className="text-sm font-black text-white font-serif-luxury tracking-wide">
                  Autoguardado y Sincronización en la Nube Activa
                </h4>
              </div>
              <p className="text-xs text-neutral-300">
                Cada cambio que realices se guardará automáticamente. También puedes presionar el botón <strong>"💾 Guardar"</strong> en cada miembro.
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-3">
              {/* Status Badge */}
              <div className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-black border border-neutral-800 text-xs font-mono">
                {saveStatus === 'saving' && (
                  <span className="text-amber-400 flex items-center gap-1.5">
                    <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                    <span>Guardando en Supabase...</span>
                  </span>
                )}
                {saveStatus === 'saved' && (
                  <span className="text-emerald-400 flex items-center gap-1.5">
                    <CheckCircle2 className="w-3.5 h-3.5" />
                    <span>Guardado {lastSavedTime ? `(${lastSavedTime})` : ''}</span>
                  </span>
                )}
                {saveStatus === 'idle' && (
                  <span className="text-neutral-400 flex items-center gap-1.5">
                    <Check className="w-3.5 h-3.5 text-emerald-500" />
                    <span>Sincronizado {lastSavedTime ? `• ${lastSavedTime}` : ''}</span>
                  </span>
                )}
                {saveStatus === 'error' && (
                  <span className="text-rose-400">⚠️ Error al sincronizar</span>
                )}
              </div>

              {/* Botón según la pestaña activa */}
              {activeTab === 'executive' && (
                <button
                  type="button"
                  onClick={handleAddExecutive}
                  className="flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-black text-black bg-gold-gradient hover:brightness-110 active:scale-95 shadow cursor-pointer"
                >
                  <Plus className="w-4 h-4 stroke-[3]" />
                  <span>+ Agregar Directivo</span>
                </button>
              )}
              {activeTab === 'representatives' && (
                <button
                  type="button"
                  onClick={handleAddRepresentative}
                  className="flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-black text-black bg-gold-gradient hover:brightness-110 active:scale-95 shadow cursor-pointer"
                >
                  <Plus className="w-4 h-4 stroke-[3]" />
                  <span>+ Agregar Representante</span>
                </button>
              )}
              {activeTab === 'judges' && (
                <button
                  type="button"
                  onClick={handleAddJudge}
                  className="flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-black text-black bg-gold-gradient hover:brightness-110 active:scale-95 shadow cursor-pointer"
                >
                  <Plus className="w-4 h-4 stroke-[3]" />
                  <span>+ Agregar Juez</span>
                </button>
              )}

              <button
                type="button"
                onClick={handleSaveAll}
                className="flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-bold text-white bg-emerald-700 hover:bg-emerald-600 active:scale-95 shadow cursor-pointer"
              >
                <Save className="w-4 h-4" />
                <span>Guardar Todo en Supabase</span>
              </button>
            </div>
          </div>
        )}

        {/* Tab Switcher */}
        <div className="flex flex-col sm:flex-row items-center justify-between gap-4 mb-10 pb-4 border-b border-neutral-800">
          <div className="flex flex-wrap justify-center gap-2">
            <button
              onClick={() => setActiveTab('executive')}
              className={`flex items-center gap-2 px-4 sm:px-5 py-2.5 rounded-xl text-xs sm:text-sm font-bold transition-all cursor-pointer ${
                activeTab === 'executive'
                  ? 'bg-gold-gradient text-black shadow-lg scale-105 font-black'
                  : 'bg-neutral-900 border border-neutral-800 text-neutral-300 hover:border-[#C9A86A]/40'
              }`}
            >
              <Shield className="w-4 h-4" />
              <span>{t('team.executive')} ({execTeam.length})</span>
            </button>

            <button
              onClick={() => setActiveTab('representatives')}
              className={`flex items-center gap-2 px-4 sm:px-5 py-2.5 rounded-xl text-xs sm:text-sm font-bold transition-all cursor-pointer ${
                activeTab === 'representatives'
                  ? 'bg-gold-gradient text-black shadow-lg scale-105 font-black'
                  : 'bg-neutral-900 border border-neutral-800 text-neutral-300 hover:border-[#C9A86A]/40'
              }`}
            >
              <MapPin className="w-4 h-4" />
              <span>{t('team.representatives')} ({repList.length})</span>
            </button>

            <button
              onClick={() => setActiveTab('judges')}
              className={`flex items-center gap-2 px-4 sm:px-5 py-2.5 rounded-xl text-xs sm:text-sm font-bold transition-all cursor-pointer ${
                activeTab === 'judges'
                  ? 'bg-gold-gradient text-black shadow-lg scale-105 font-black'
                  : 'bg-neutral-900 border border-neutral-800 text-neutral-300 hover:border-[#C9A86A]/40'
              }`}
            >
              <Award className="w-4 h-4" />
              <span>{t('team.judges')} ({judgList.length})</span>
            </button>
          </div>
        </div>

        {/* 1. DIRECTIVOS (EXECUTIVE TEAM) */}
        {activeTab === 'executive' && (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-6 animate-fadeIn">
            {execTeam.map((member, idx) => (
              <div
                key={member.id || idx}
                className={`relative rounded-2xl bg-[#141414] border p-6 flex flex-col items-center text-center transition-all duration-300 shadow-xl ${
                  effectiveEditMode ? 'border-[#D4AF37] bg-[#100E0A]' : 'border-[#C9A86A]/30 hover:border-[#C9A86A] hover:shadow-[0_8px_30px_rgba(201,168,106,0.3)] hover:-translate-y-1.5'
                }`}
              >
                {/* Delete button if in edit mode */}
                {effectiveEditMode && (
                  confirmDeleteId === member.id ? (
                    <div className="absolute top-2.5 right-2.5 flex items-center gap-1 bg-rose-950 border border-rose-700 rounded-lg px-2 py-1 z-10">
                      <button
                        type="button"
                        onClick={() => handleDeleteExecutive(member.id)}
                        className="text-[10px] font-bold text-rose-200 hover:text-white cursor-pointer"
                      >
                        Sí
                      </button>
                      <span className="text-rose-700">|</span>
                      <button
                        type="button"
                        onClick={() => setConfirmDeleteId(null)}
                        className="text-[10px] text-neutral-300 hover:text-white cursor-pointer"
                      >
                        No
                      </button>
                    </div>
                  ) : (
                    <button
                      type="button"
                      onClick={() => setConfirmDeleteId(member.id)}
                      className="absolute top-3 right-3 p-1.5 rounded-lg text-neutral-500 hover:text-rose-400 hover:bg-rose-950/40 transition-colors cursor-pointer"
                      title="Eliminar directivo"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  )
                )}

                {/* Foto con opción de ampliación o cambio */}
                <div className="relative mb-4">
                  <div 
                    className="w-32 h-32 rounded-full overflow-hidden border-2 border-[#D4AF37] p-1 bg-[#1a1711] shadow-lg cursor-pointer"
                    onClick={() => setSelectedPhoto({ url: member.image || '/logo-inbr.jpg', name: member.name, title: member.title })}
                    title="Haz clic para ver foto ampliada"
                  >
                    {member.image ? (
                      <img
                        src={member.image}
                        alt={member.name}
                        className="w-full h-full object-cover rounded-full"
                      />
                    ) : (
                      <div className="w-full h-full rounded-full bg-neutral-900 flex items-center justify-center text-neutral-600">
                        <Camera className="w-8 h-8" />
                      </div>
                    )}
                  </div>

                  {effectiveEditMode ? (
                    <label className="absolute -bottom-2 left-1/2 -translate-x-1/2 px-2.5 py-1 rounded-full bg-gold-gradient text-black text-[10px] font-bold shadow-md cursor-pointer hover:brightness-110 flex items-center gap-1 whitespace-nowrap">
                      {uploadingKeys[`exec-${member.id}`] ? (
                        <>
                          <Loader2 className="w-3 h-3 animate-spin text-black" />
                          <span>Subiendo...</span>
                        </>
                      ) : (
                        <>
                          <UploadCloud className="w-3 h-3 text-black" />
                          <span>Subir Foto</span>
                        </>
                      )}
                      <input
                        type="file"
                        accept="image/*"
                        className="hidden"
                        disabled={Boolean(uploadingKeys[`exec-${member.id}`])}
                        onChange={(e) => {
                          const file = e.target.files?.[0];
                          e.currentTarget.value = '';
                          if (file) {
                            handleUploadPhoto('exec', member.id, file);
                          }
                        }}
                      />
                    </label>
                  ) : (
                    <div 
                      onClick={() => setSelectedPhoto({ url: member.image || '/logo-inbr.jpg', name: member.name, title: member.title })}
                      className="absolute -bottom-2 left-1/2 -translate-x-1/2 px-2.5 py-0.5 rounded-full bg-[#1F1910] border border-[#C9A86A]/60 text-[10px] font-mono text-[#E7C888] whitespace-nowrap shadow cursor-pointer"
                    >
                      <span>🔍 Ver Foto</span>
                    </div>
                  )}
                </div>

                {/* Campos: Vista Normal o Modo Edición */}
                {!effectiveEditMode ? (
                  <>
                    <h3 className="text-xl font-bold text-white font-serif-luxury mb-1 group-hover:text-[#FFE885] transition-colors">
                      {member.name}
                    </h3>
                    <p className="text-xs font-semibold text-[#C9A86A] uppercase tracking-wider mb-2">
                      {member.title}
                    </p>
                    <span className="text-[11px] px-3 py-1 rounded bg-[#1A160F] text-[#FFE885] border border-[#D4AF37]/40 font-mono">
                      {member.badge}
                    </span>
                  </>
                ) : (
                  <div className="w-full space-y-2.5 pt-2">
                    <div>
                      <label className="text-[10px] font-mono text-neutral-400 block text-left mb-0.5">Nombre:</label>
                      <input
                        type="text"
                        value={member.name}
                        onChange={(e) => handleUpdateExecutive(member.id, { name: e.target.value })}
                        className="w-full px-2.5 py-1.5 rounded-lg bg-black border border-neutral-700 text-white font-bold text-xs text-center focus:border-[#D4AF37]"
                        placeholder="Nombre completo"
                      />
                    </div>
                    <div>
                      <label className="text-[10px] font-mono text-neutral-400 block text-left mb-0.5">Cargo:</label>
                      <input
                        type="text"
                        value={member.title}
                        onChange={(e) => handleUpdateExecutive(member.id, { title: e.target.value })}
                        className="w-full px-2.5 py-1.5 rounded-lg bg-black border border-neutral-700 text-[#FFE885] text-xs text-center focus:border-[#D4AF37]"
                        placeholder="Cargo directivo"
                      />
                    </div>
                    <div>
                      <label className="text-[10px] font-mono text-neutral-400 block text-left mb-0.5">Distintivo:</label>
                      <input
                        type="text"
                        value={member.badge}
                        onChange={(e) => handleUpdateExecutive(member.id, { badge: e.target.value })}
                        className="w-full px-2.5 py-1.5 rounded-lg bg-black border border-neutral-700 text-neutral-300 text-xs text-center focus:border-[#D4AF37]"
                        placeholder="Distintivo"
                      />
                    </div>

                    {/* BOTÓN INDIVIDUAL DE GUARDAR */}
                    <button
                      type="button"
                      onClick={() => handleSaveSingleMember(member.id)}
                      className={`w-full mt-2 py-2 px-3 rounded-xl font-bold text-xs flex items-center justify-center gap-1.5 transition-all shadow-md cursor-pointer ${
                        savedMemberId === member.id
                          ? 'bg-emerald-600 text-white'
                          : 'bg-[#251D0E] border border-[#D4AF37] text-[#FFE885] hover:bg-gold-gradient hover:text-black'
                      }`}
                    >
                      <Save className="w-3.5 h-3.5" />
                      <span>{savedMemberId === member.id ? '¡Guardado en Supabase!' : '💾 Guardar Este Miembro'}</span>
                    </button>
                  </div>
                )}
              </div>
            ))}
          </div>
        )}

        {/* 2. REPRESENTANTES OFICIALES */}
        {activeTab === 'representatives' && (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-6 animate-fadeIn">
            {repList.map((rep, idx) => {
              const repImage = rep.image || 'https://images.unsplash.com/photo-1507003211169-0a1dd7228f2d?auto=format&fit=crop&w=600&q=80';
              return (
                <div
                  key={rep.id || idx}
                  className={`relative rounded-2xl bg-[#141414] border p-6 flex flex-col items-center text-center transition-all duration-300 shadow-xl ${
                    effectiveEditMode ? 'border-[#D4AF37] bg-[#100E0A]' : 'border border-[#C9A86A]/30 hover:border-[#C9A86A] hover:shadow-[0_8px_30px_rgba(201,168,106,0.3)] hover:-translate-y-1.5'
                  }`}
                >
                  {effectiveEditMode && (
                    confirmDeleteId === rep.id ? (
                      <div className="absolute top-2.5 right-2.5 flex items-center gap-1 bg-rose-950 border border-rose-700 rounded-lg px-2 py-1 z-10">
                        <button
                          type="button"
                          onClick={() => handleDeleteRepresentative(rep.id)}
                          className="text-[10px] font-bold text-rose-200 hover:text-white cursor-pointer"
                        >
                          Sí
                        </button>
                        <span className="text-rose-700">|</span>
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteId(null)}
                          className="text-[10px] text-neutral-300 hover:text-white cursor-pointer"
                        >
                          No
                        </button>
                      </div>
                    ) : (
                      <button
                        type="button"
                        onClick={() => setConfirmDeleteId(rep.id)}
                        className="absolute top-3 right-3 p-1.5 rounded-lg text-neutral-500 hover:text-rose-400 hover:bg-rose-950/40 transition-colors cursor-pointer"
                        title="Eliminar representante"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    )
                  )}

                  <div className="relative mb-4">
                    <div 
                      className="w-32 h-32 rounded-full overflow-hidden border-2 border-[#D4AF37] p-1 bg-[#1a1711] shadow-lg cursor-pointer"
                      onClick={() => setSelectedPhoto({ url: repImage, name: rep.name, title: rep.role })}
                      title="Haz clic para ver foto ampliada"
                    >
                      <img
                        src={repImage}
                        alt={rep.name}
                        className="w-full h-full object-cover rounded-full"
                      />
                    </div>
                    <span className="absolute top-0 right-0 text-2xl shadow-sm">{rep.flag}</span>

                    {effectiveEditMode ? (
                      <label className="absolute -bottom-2 left-1/2 -translate-x-1/2 px-2.5 py-1 rounded-full bg-gold-gradient text-black text-[10px] font-bold shadow-md cursor-pointer hover:brightness-110 flex items-center gap-1 whitespace-nowrap">
                        {uploadingKeys[`rep-${rep.id}`] ? (
                          <>
                            <Loader2 className="w-3 h-3 animate-spin text-black" />
                            <span>Subiendo...</span>
                          </>
                        ) : (
                          <>
                            <UploadCloud className="w-3 h-3 text-black" />
                            <span>Subir Foto</span>
                          </>
                        )}
                        <input
                          type="file"
                          accept="image/*"
                          className="hidden"
                          disabled={Boolean(uploadingKeys[`rep-${rep.id}`])}
                          onChange={(e) => {
                            const file = e.target.files?.[0];
                            e.currentTarget.value = '';
                            if (file) {
                              handleUploadPhoto('rep', rep.id, file);
                            }
                          }}
                        />
                      </label>
                    ) : (
                      <div 
                        onClick={() => setSelectedPhoto({ url: repImage, name: rep.name, title: rep.role })}
                        className="absolute -bottom-2 left-1/2 -translate-x-1/2 px-2.5 py-0.5 rounded-full bg-[#1F1910] border border-[#C9A86A]/60 text-[10px] font-mono text-[#E7C888] whitespace-nowrap shadow cursor-pointer"
                      >
                        <span>🔍 Ver Foto</span>
                      </div>
                    )}
                  </div>

                  {!effectiveEditMode ? (
                    <>
                      <h3 className="text-xl font-bold text-white font-serif-luxury mb-1 group-hover:text-[#FFE885] transition-colors">
                        {rep.name}
                      </h3>
                      <div className="text-xs font-semibold text-[#C9A86A] uppercase tracking-wider mb-2">
                        {rep.country}
                      </div>
                      <span className="text-[11px] px-3 py-1 rounded bg-[#1A160F] text-[#FFE885] border border-[#D4AF37]/40 font-mono mb-3">
                        {rep.role}
                      </span>
                      <div className="pt-3 border-t border-neutral-800 text-xs text-neutral-400 w-full">
                        Contacto Oficial: <span className="text-neutral-200 font-mono font-bold block mt-0.5">{rep.contact}</span>
                      </div>
                    </>
                  ) : (
                    <div className="w-full space-y-2.5 pt-2">
                      <div>
                        <label className="text-[10px] font-mono text-neutral-400 block text-left mb-0.5">Nombre:</label>
                        <input
                          type="text"
                          value={rep.name}
                          onChange={(e) => handleUpdateRepresentative(rep.id, { name: e.target.value })}
                          className="w-full px-2.5 py-1.5 rounded-lg bg-black border border-neutral-700 text-white font-bold text-xs text-center focus:border-[#D4AF37]"
                          placeholder="Nombre del representante"
                        />
                      </div>
                      <div className="grid grid-cols-2 gap-2">
                        <div>
                          <label className="text-[10px] font-mono text-neutral-400 block text-left mb-0.5">País:</label>
                          <input
                            type="text"
                            value={rep.country}
                            onChange={(e) => handleUpdateRepresentative(rep.id, { country: e.target.value })}
                            className="w-full px-2 py-1.5 rounded-lg bg-black border border-neutral-700 text-[#FFE885] text-xs text-center focus:border-[#D4AF37]"
                            placeholder="País"
                          />
                        </div>
                        <div>
                          <label className="text-[10px] font-mono text-neutral-400 block text-left mb-0.5">Bandera:</label>
                          <input
                            type="text"
                            value={rep.flag}
                            onChange={(e) => handleUpdateRepresentative(rep.id, { flag: e.target.value })}
                            className="w-full px-2 py-1.5 rounded-lg bg-black border border-neutral-700 text-xs text-center focus:border-[#D4AF37]"
                            placeholder="Bandera"
                          />
                        </div>
                      </div>
                      <div>
                        <label className="text-[10px] font-mono text-neutral-400 block text-left mb-0.5">Contacto:</label>
                        <input
                          type="text"
                          value={rep.contact}
                          onChange={(e) => handleUpdateRepresentative(rep.id, { contact: e.target.value })}
                          className="w-full px-2.5 py-1.5 rounded-lg bg-black border border-neutral-700 text-neutral-300 text-xs text-center font-mono focus:border-[#D4AF37]"
                          placeholder="+52 998..."
                        />
                      </div>

                      {/* BOTÓN INDIVIDUAL DE GUARDAR */}
                      <button
                        type="button"
                        onClick={() => handleSaveSingleMember(rep.id)}
                        className={`w-full mt-2 py-2 px-3 rounded-xl font-bold text-xs flex items-center justify-center gap-1.5 transition-all shadow-md cursor-pointer ${
                          savedMemberId === rep.id
                            ? 'bg-emerald-600 text-white'
                            : 'bg-[#251D0E] border border-[#D4AF37] text-[#FFE885] hover:bg-gold-gradient hover:text-black'
                        }`}
                      >
                        <Save className="w-3.5 h-3.5" />
                        <span>{savedMemberId === rep.id ? '¡Guardado en Supabase!' : '💾 Guardar Representante'}</span>
                      </button>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}

        {/* 3. JUECES OFICIALES */}
        {activeTab === 'judges' && (
          <div className="space-y-6 animate-fadeIn">
            <div className="bg-[#141414] border border-[#C9A86A]/30 rounded-2xl p-6 text-center max-w-3xl mx-auto mb-8 shadow-md">
              <h3 className="text-xl font-bold text-white font-serif-luxury mb-2">
                {t('team.judges')}
              </h3>
              <p className="text-sm text-neutral-300">
                {t('team.judgesDesc')}
              </p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-6">
              {judgList.map((judge, idx) => {
                const judgeImage = judge.image || 'https://images.unsplash.com/photo-1472099645785-5658abf4ff4e?auto=format&fit=crop&w=600&q=80';
                return (
                  <div
                    key={judge.id || idx}
                    className={`relative rounded-2xl bg-[#141414] border p-6 flex flex-col items-center text-center transition-all duration-300 justify-between shadow-xl ${
                      effectiveEditMode ? 'border-[#D4AF37] bg-[#100E0A]' : 'border-[#C9A86A]/30 hover:border-[#C9A86A] hover:shadow-[0_8px_30px_rgba(201,168,106,0.3)] hover:-translate-y-1.5'
                    }`}
                  >
                    {effectiveEditMode && (
                      confirmDeleteId === judge.id ? (
                        <div className="absolute top-2.5 right-2.5 flex items-center gap-1 bg-rose-950 border border-rose-700 rounded-lg px-2 py-1 z-10">
                          <button
                            type="button"
                            onClick={() => handleDeleteJudge(judge.id)}
                            className="text-[10px] font-bold text-rose-200 hover:text-white cursor-pointer"
                          >
                            Sí
                          </button>
                          <span className="text-rose-700">|</span>
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteId(null)}
                            className="text-[10px] text-neutral-300 hover:text-white cursor-pointer"
                          >
                            No
                          </button>
                        </div>
                      ) : (
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteId(judge.id)}
                          className="absolute top-3 right-3 p-1.5 rounded-lg text-neutral-500 hover:text-rose-400 hover:bg-rose-950/40 transition-colors cursor-pointer"
                          title="Eliminar juez"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      )
                    )}

                    <div className="w-full">
                      <div className="relative mb-4 flex justify-center">
                        <div 
                          className="w-32 h-32 rounded-full overflow-hidden border-2 border-[#D4AF37] p-1 bg-[#1a1711] shadow-lg cursor-pointer"
                          onClick={() => setSelectedPhoto({ url: judgeImage, name: judge.name, title: judge.badge })}
                          title="Haz clic para ver foto ampliada"
                        >
                          <img
                            src={judgeImage}
                            alt={judge.name}
                            className="w-full h-full object-cover rounded-full"
                          />
                        </div>

                        {effectiveEditMode ? (
                          <label className="absolute -bottom-2 left-1/2 -translate-x-1/2 px-2.5 py-1 rounded-full bg-gold-gradient text-black text-[10px] font-bold shadow-md cursor-pointer hover:brightness-110 flex items-center gap-1 whitespace-nowrap">
                            {uploadingKeys[`judg-${judge.id}`] ? (
                              <>
                                <Loader2 className="w-3 h-3 animate-spin text-black" />
                                <span>Subiendo...</span>
                              </>
                            ) : (
                              <>
                                <UploadCloud className="w-3 h-3 text-black" />
                                <span>Subir Foto</span>
                              </>
                            )}
                            <input
                              type="file"
                              accept="image/*"
                              className="hidden"
                              disabled={Boolean(uploadingKeys[`judg-${judge.id}`])}
                              onChange={(e) => {
                                const file = e.target.files?.[0];
                                e.currentTarget.value = '';
                                if (file) {
                                  handleUploadPhoto('judg', judge.id, file);
                                }
                              }}
                            />
                          </label>
                        ) : (
                          <div 
                            onClick={() => setSelectedPhoto({ url: judgeImage, name: judge.name, title: judge.badge })}
                            className="absolute -bottom-2 left-1/2 -translate-x-1/2 px-2.5 py-0.5 rounded-full bg-[#1F1910] border border-[#C9A86A]/60 text-[10px] font-mono text-[#E7C888] whitespace-nowrap shadow cursor-pointer"
                          >
                            <span>🔍 Ver Foto</span>
                          </div>
                        )}
                      </div>

                      {!effectiveEditMode ? (
                        <>
                          <h3 className="text-xl font-bold text-white font-serif-luxury mb-1 group-hover:text-[#FFE885] transition-colors">
                            {judge.name}
                          </h3>
                          <div className="text-xs font-semibold text-[#C9A86A] uppercase tracking-wider mb-2">
                            {judge.origin}
                          </div>
                          <span className="text-[11px] px-3 py-1 rounded bg-[#1A160F] text-[#FFE885] border border-[#D4AF37]/40 font-mono inline-block mb-3">
                            {judge.badge}
                          </span>

                          <div className="space-y-1.5 mb-4 text-xs text-neutral-300 text-left bg-black/40 p-3 rounded-xl border border-neutral-800">
                            <p>
                              <strong className="text-[#C9A86A]">Especialidad:</strong> {judge.specialty}
                            </p>
                            <p>
                              <strong className="text-neutral-400">Trayectoria:</strong> {judge.experience}
                            </p>
                          </div>
                        </>
                      ) : (
                        <div className="w-full space-y-2.5 pt-2 text-left">
                          <div>
                            <label className="text-[10px] font-mono text-neutral-400 block mb-0.5">Nombre:</label>
                            <input
                              type="text"
                              value={judge.name}
                              onChange={(e) => handleUpdateJudge(judge.id, { name: e.target.value })}
                              className="w-full px-2.5 py-1.5 rounded-lg bg-black border border-neutral-700 text-white font-bold text-xs focus:border-[#D4AF37]"
                              placeholder="Nombre del juez"
                            />
                          </div>
                          <div>
                            <label className="text-[10px] font-mono text-neutral-400 block mb-0.5">Origen / País:</label>
                            <input
                              type="text"
                              value={judge.origin}
                              onChange={(e) => handleUpdateJudge(judge.id, { origin: e.target.value })}
                              className="w-full px-2.5 py-1.5 rounded-lg bg-black border border-neutral-700 text-[#FFE885] text-xs focus:border-[#D4AF37]"
                              placeholder="País de origen"
                            />
                          </div>
                          <div>
                            <label className="text-[10px] font-mono text-neutral-400 block mb-0.5">Especialidad:</label>
                            <input
                              type="text"
                              value={judge.specialty}
                              onChange={(e) => handleUpdateJudge(judge.id, { specialty: e.target.value })}
                              className="w-full px-2.5 py-1.5 rounded-lg bg-black border border-neutral-700 text-neutral-200 text-xs focus:border-[#D4AF37]"
                              placeholder="Especialidad de raza"
                            />
                          </div>
                          <div>
                            <label className="text-[10px] font-mono text-neutral-400 block mb-0.5">Trayectoria:</label>
                            <input
                              type="text"
                              value={judge.experience}
                              onChange={(e) => handleUpdateJudge(judge.id, { experience: e.target.value })}
                              className="w-full px-2.5 py-1.5 rounded-lg bg-black border border-neutral-700 text-neutral-300 text-xs focus:border-[#D4AF37]"
                              placeholder="Años o experiencia"
                            />
                          </div>

                          {/* BOTÓN INDIVIDUAL DE GUARDAR */}
                          <button
                            type="button"
                            onClick={() => handleSaveSingleMember(judge.id)}
                            className={`w-full mt-2 py-2 px-3 rounded-xl font-bold text-xs flex items-center justify-center gap-1.5 transition-all shadow-md cursor-pointer ${
                              savedMemberId === judge.id
                                ? 'bg-emerald-600 text-white'
                                : 'bg-[#251D0E] border border-[#D4AF37] text-[#FFE885] hover:bg-gold-gradient hover:text-black'
                            }`}
                          >
                            <Save className="w-3.5 h-3.5" />
                            <span>{savedMemberId === judge.id ? '¡Guardado en Supabase!' : '💾 Guardar Juez'}</span>
                          </button>
                        </div>
                      )}
                    </div>

                    {!effectiveEditMode && (
                      <div className="w-full pt-3 border-t border-neutral-800 text-[11px] text-neutral-400 flex items-center justify-between">
                        <span>Acreditación:</span>
                        <span className="font-mono text-emerald-400 font-bold">LICENCIA ACTIVA</span>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        )}
      </div>
    </section>
  );
};
