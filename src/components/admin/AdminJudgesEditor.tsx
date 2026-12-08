import React, { useState, useEffect, useRef } from 'react';
import { Award, Plus, Trash2, Camera, UploadCloud, Save, CheckCircle2, Loader2 } from 'lucide-react';
import { TeamJudge, uploadCmsImage, syncTeamToSupabase, markLocalEditActivity } from '../../utils/dynamicContent';

interface AdminJudgesEditorProps {
  isAdmin: boolean;
  judges: TeamJudge[];
  onChange: (updated: TeamJudge[]) => void;
}

function ensureUniqueJudgeIds(list: TeamJudge[]): TeamJudge[] {
  const seen = new Set<string>();
  return list.map((item, idx) => {
    let candidate = typeof item.id === 'string' && item.id.trim() ? item.id.trim() : `judge-${idx + 1}`;
    if (seen.has(candidate)) {
      let suffix = idx + 1;
      while (seen.has(`${candidate}-${suffix}`)) suffix++;
      candidate = `${candidate}-${suffix}`;
    }
    seen.add(candidate);
    return candidate === item.id ? item : { ...item, id: candidate };
  });
}

export const AdminJudgesEditor: React.FC<AdminJudgesEditorProps> = ({
  isAdmin,
  judges,
  onChange,
}) => {
  const [localList, setLocalList] = useState<TeamJudge[]>(() => ensureUniqueJudgeIds(judges));
  const [saveStatus, setSaveStatus] = useState<'idle' | 'saving' | 'saved' | 'error'>('idle');
  const [savedId, setSavedId] = useState<string | null>(null);
  const [lastSaved, setLastSaved] = useState<string | null>(null);
  const [uploadingIds, setUploadingIds] = useState<Record<string, boolean>>({});

  const latestListRef = useRef<TeamJudge[]>(localList);
  const debounceRef = useRef<any>(null);
  const isDirtyRef = useRef<boolean>(false);
  const uploadingCountRef = useRef<number>(0);
  const editVersionRef = useRef<number>(0);

  useEffect(() => {
    if (isDirtyRef.current || uploadingCountRef.current > 0) return;
    const normalized = ensureUniqueJudgeIds(judges);
    latestListRef.current = normalized;
    setLocalList(normalized);
  }, [judges]);

  useEffect(() => {
    return () => {
      if (debounceRef.current) clearTimeout(debounceRef.current);
    };
  }, []);

  const persistSnapshot = async (snapshot: TeamJudge[], version: number) => {
    onChange(snapshot);
    const res = await syncTeamToSupabase({ judgesList: snapshot });
    if (version !== editVersionRef.current) return;
    if (res.success) {
      isDirtyRef.current = false;
      setSaveStatus('saved');
      setLastSaved(new Date().toLocaleTimeString('es-MX', { hour: '2-digit', minute: '2-digit', second: '2-digit' }));
      setTimeout(() => setSaveStatus((prev) => (prev === 'saved' ? 'idle' : prev)), 3000);
    } else {
      setSaveStatus('error');
    }
  };

  const applyUpdate = (
    updater: (prev: TeamJudge[]) => TeamJudge[],
    immediate: boolean = false
  ) => {
    markLocalEditActivity();
    isDirtyRef.current = true;
    editVersionRef.current += 1;
    const version = editVersionRef.current;

    const next = ensureUniqueJudgeIds(updater(latestListRef.current));
    latestListRef.current = next;
    setLocalList(next);
    setSaveStatus('saving');

    if (debounceRef.current) clearTimeout(debounceRef.current);

    if (immediate) {
      persistSnapshot(next, version);
    } else {
      debounceRef.current = setTimeout(() => {
        persistSnapshot(latestListRef.current, editVersionRef.current);
      }, 600);
    }
  };

  const handleAddJudge = () => {
    if (!isAdmin) return;
    const newJudge: TeamJudge = {
      id: `judge-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      name: 'Nuevo Juez Oficial',
      origin: 'México',
      specialty: 'Conformación Bull & Molosos',
      experience: '10 años en juzgamiento internacional',
      badge: 'Juez Licenciado INBR',
      image: '',
    };
    applyUpdate((prev) => [...prev, newJudge], true);
  };

  const handleUpdate = (id: string, patch: Partial<TeamJudge>) => {
    if (!isAdmin) return;
    applyUpdate((prev) => prev.map((j) => (j.id === id ? { ...j, ...patch } : j)), false);
  };

  const handleDelete = (id: string) => {
    if (!isAdmin) return;
    if (latestListRef.current.length <= 1) {
      return;
    }
    applyUpdate((prev) => prev.filter((j) => j.id !== id), true);
  };

  const handleImageUpload = async (id: string, file: File) => {
    if (!isAdmin) return;
    uploadingCountRef.current += 1;
    setUploadingIds((prev) => ({ ...prev, [id]: true }));
    markLocalEditActivity();
    try {
      const url = await uploadCmsImage(file);
      if (url) {
        applyUpdate((prev) => prev.map((j) => (j.id === id ? { ...j, image: url } : j)), true);
      } else {
        setSaveStatus('error');
      }
    } catch (e) {
      console.error(e);
      setSaveStatus('error');
    } finally {
      uploadingCountRef.current = Math.max(0, uploadingCountRef.current - 1);
      setUploadingIds((prev) => {
        const next = { ...prev };
        delete next[id];
        return next;
      });
    }
  };

  const handleSaveSingleMember = async (id: string) => {
    if (debounceRef.current) clearTimeout(debounceRef.current);
    setSavedId(id);
    setSaveStatus('saving');
    editVersionRef.current += 1;
    const version = editVersionRef.current;
    const snapshot = latestListRef.current;
    onChange(snapshot);
    const res = await syncTeamToSupabase({ judgesList: snapshot });
    if (version === editVersionRef.current) {
      if (res.success) {
        isDirtyRef.current = false;
        setSaveStatus('saved');
        setLastSaved(new Date().toLocaleTimeString('es-MX', { hour: '2-digit', minute: '2-digit', second: '2-digit' }));
        setTimeout(() => {
          setSavedId(null);
          setSaveStatus((prev) => (prev === 'saved' ? 'idle' : prev));
        }, 2500);
      } else {
        setSavedId(null);
        setSaveStatus('error');
      }
    }
  };

  const handleSaveAll = async () => {
    if (debounceRef.current) clearTimeout(debounceRef.current);
    setSaveStatus('saving');
    editVersionRef.current += 1;
    const version = editVersionRef.current;
    const snapshot = latestListRef.current;
    onChange(snapshot);
    const res = await syncTeamToSupabase({ judgesList: snapshot });
    if (version === editVersionRef.current) {
      if (res.success) {
        isDirtyRef.current = false;
        setSaveStatus('saved');
        setLastSaved(new Date().toLocaleTimeString('es-MX', { hour: '2-digit', minute: '2-digit', second: '2-digit' }));
        setTimeout(() => setSaveStatus((prev) => (prev === 'saved' ? 'idle' : prev)), 3500);
      } else {
        setSaveStatus('error');
      }
    }
  };

  return (
    <div className="space-y-6">
      {/* Header bar */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 p-5 rounded-2xl bg-[#12100B] border-2 border-[#D4AF37]/50 shadow-xl">
        <div>
          <div className="flex items-center gap-2">
            <Award className="w-5 h-5 text-[#FFE885]" />
            <h3 className="text-xl font-black text-white font-serif-luxury tracking-wide">
              Gestión Oficial de Jueces Calificados INBR
            </h3>
          </div>
          <p className="text-xs text-neutral-300 mt-1 max-w-2xl">
            Edita perfiles, asigna especialidades de pista, trayectorias morfológicas y guarda directamente en la base de datos Supabase con autoguardado y botones de guardado.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
          <div className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-black border border-neutral-800 text-xs font-mono">
            {saveStatus === 'saving' && (
              <span className="text-amber-400 flex items-center gap-1.5">
                <span className="w-2 h-2 rounded-full bg-amber-400 animate-ping" />
                <span>Guardando en Supabase...</span>
              </span>
            )}
            {saveStatus === 'saved' && (
              <span className="text-emerald-400 flex items-center gap-1.5">
                <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400" />
                <span>Guardado {lastSaved ? `(${lastSaved})` : ''}</span>
              </span>
            )}
            {saveStatus === 'idle' && (
              <span className="text-neutral-400 flex items-center gap-1.5">
                <span className="w-2 h-2 rounded-full bg-emerald-500" />
                <span>Supabase Activo {lastSaved ? `• ${lastSaved}` : ''}</span>
              </span>
            )}
            {saveStatus === 'error' && (
              <span className="text-rose-400">⚠️ Error al sincronizar</span>
            )}
          </div>

          {isAdmin ? (
            <>
              <button
                type="button"
                onClick={handleAddJudge}
                className="flex items-center gap-1.5 px-4 py-2.5 rounded-xl text-xs font-black text-black bg-gold-gradient hover:brightness-110 active:scale-95 transition-all shadow-lg shrink-0 cursor-pointer"
              >
                <Plus className="w-4 h-4 stroke-[3]" />
                <span>+ Agregar Juez Oficial</span>
              </button>

              <button
                type="button"
                onClick={handleSaveAll}
                className="flex items-center gap-1.5 px-4 py-2.5 rounded-xl text-xs font-bold text-white bg-emerald-700 hover:bg-emerald-600 active:scale-95 transition-all shadow-lg shrink-0 cursor-pointer"
              >
                <Save className="w-4 h-4" />
                <span>Guardar Todo</span>
              </button>
            </>
          ) : (
            <span className="text-[10px] font-mono text-neutral-400 bg-neutral-900 px-3 py-1.5 rounded-xl border border-neutral-800">
              🔒 Modo Solo Lectura (Solo Admin)
            </span>
          )}
        </div>
      </div>

      {/* Grid of judges */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
        {localList.map((judge) => (
          <div
            key={judge.id}
            className="p-5 rounded-2xl bg-black border border-[#D4AF37]/40 hover:border-[#D4AF37] space-y-3.5 transition-all shadow-lg relative group"
          >
            {/* Top row: Badge & Delete button */}
            <div className="flex items-center justify-between">
              <span className="px-2.5 py-0.5 rounded-md bg-gold-gradient text-black font-black text-[10px] font-mono shadow">
                {judge.badge || 'Juez Licenciado INBR'}
              </span>

              {isAdmin && (
                <button
                  type="button"
                  onClick={() => handleDelete(judge.id)}
                  className="p-1.5 rounded-lg text-neutral-500 hover:text-rose-400 hover:bg-rose-950/40 transition-colors cursor-pointer"
                  title="Eliminar juez"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              )}
            </div>

            {/* Photo preview and controls */}
            <div className="flex items-center gap-3.5 pt-1">
              <div className="relative w-16 h-16 rounded-full overflow-hidden border-2 border-[#D4AF37] bg-neutral-900 shrink-0 shadow">
                {judge.image ? (
                  <img src={judge.image} alt={judge.name} className="w-full h-full object-cover" />
                ) : (
                  <div className="w-full h-full flex items-center justify-center text-neutral-600">
                    <Camera className="w-6 h-6" />
                  </div>
                )}
              </div>

              {isAdmin ? (
                <div className="flex-1 space-y-1.5">
                  <label className="flex items-center justify-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-[#1F1A10] border border-[#D4AF37]/60 text-[#FFE885] text-[10px] font-bold hover:bg-gold-gradient hover:text-black cursor-pointer transition-all">
                    {uploadingIds[judge.id] ? (
                      <>
                        <Loader2 className="w-3 h-3 animate-spin" />
                        <span>Subiendo...</span>
                      </>
                    ) : (
                      <>
                        <UploadCloud className="w-3 h-3" />
                        <span>{judge.image ? 'Cambiar Foto' : 'Subir Foto'}</span>
                      </>
                    )}
                    <input
                      type="file"
                      accept="image/*"
                      className="hidden"
                      disabled={Boolean(uploadingIds[judge.id])}
                      onChange={(e) => {
                        const file = e.target.files?.[0];
                        e.currentTarget.value = '';
                        if (file) {
                          handleImageUpload(judge.id, file);
                        }
                      }}
                    />
                  </label>

                  {judge.image && (
                    <button
                      type="button"
                      onClick={() => applyUpdate((prev) => prev.map((j) => (j.id === judge.id ? { ...j, image: '' } : j)), true)}
                      className="w-full text-center text-[10px] text-neutral-500 hover:text-rose-400 py-0.5 cursor-pointer"
                    >
                      Quitar foto
                    </button>
                  )}
                </div>
              ) : (
                <span className="text-xs text-neutral-400 font-mono">Fotografía oficial</span>
              )}
            </div>

            {/* Form Fields: Only editable by Admin */}
            <div className="space-y-2.5 text-xs">
              <div>
                <label className="text-[9px] font-mono text-neutral-400 uppercase font-bold block mb-1">
                  Nombre Completo:
                </label>
                {isAdmin ? (
                  <input
                    type="text"
                    value={judge.name}
                    onChange={(e) => handleUpdate(judge.id, { name: e.target.value })}
                    className="w-full px-2.5 py-1.5 rounded-lg bg-[#111] border border-neutral-700 text-white font-bold text-xs focus:border-[#D4AF37]"
                  />
                ) : (
                  <p className="font-bold text-white text-xs">{judge.name}</p>
                )}
              </div>

              <div>
                <label className="text-[9px] font-mono text-neutral-400 uppercase font-bold block mb-1">
                  Distintivo / Credencial:
                </label>
                {isAdmin ? (
                  <input
                    type="text"
                    value={judge.badge}
                    onChange={(e) => handleUpdate(judge.id, { badge: e.target.value })}
                    className="w-full px-2.5 py-1.5 rounded-lg bg-[#111] border border-neutral-700 text-[#FFE885] text-xs focus:border-[#D4AF37]"
                  />
                ) : (
                  <p className="text-[#FFE885] text-xs">{judge.badge}</p>
                )}
              </div>

              <div>
                <label className="text-[9px] font-mono text-neutral-400 uppercase font-bold block mb-1">
                  País / Región de Origen:
                </label>
                {isAdmin ? (
                  <input
                    type="text"
                    value={judge.origin}
                    onChange={(e) => handleUpdate(judge.id, { origin: e.target.value })}
                    className="w-full px-2.5 py-1.5 rounded-lg bg-[#111] border border-neutral-700 text-neutral-200 text-xs focus:border-[#D4AF37]"
                  />
                ) : (
                  <p className="text-neutral-200">{judge.origin}</p>
                )}
              </div>

              <div>
                <label className="text-[9px] font-mono text-neutral-400 uppercase font-bold block mb-1">
                  Especialidad Morfológica:
                </label>
                {isAdmin ? (
                  <input
                    type="text"
                    value={judge.specialty}
                    onChange={(e) => handleUpdate(judge.id, { specialty: e.target.value })}
                    className="w-full px-2.5 py-1.5 rounded-lg bg-[#111] border border-neutral-700 text-neutral-300 text-xs focus:border-[#D4AF37]"
                  />
                ) : (
                  <p className="text-neutral-300">{judge.specialty}</p>
                )}
              </div>

              <div>
                <label className="text-[9px] font-mono text-neutral-400 uppercase font-bold block mb-1">
                  Años de Trayectoria:
                </label>
                {isAdmin ? (
                  <input
                    type="text"
                    value={judge.experience}
                    onChange={(e) => handleUpdate(judge.id, { experience: e.target.value })}
                    className="w-full px-2.5 py-1.5 rounded-lg bg-[#111] border border-neutral-700 text-neutral-400 text-xs focus:border-[#D4AF37]"
                  />
                ) : (
                  <p className="text-neutral-400">{judge.experience}</p>
                )}
              </div>

              {/* BOTÓN INDIVIDUAL DE GUARDAR */}
              {isAdmin && (
                <button
                  type="button"
                  onClick={() => handleSaveSingleMember(judge.id)}
                  className={`w-full mt-3 py-2 px-3 rounded-xl font-bold text-xs flex items-center justify-center gap-1.5 transition-all shadow-md cursor-pointer ${
                    savedId === judge.id
                      ? 'bg-emerald-600 text-white'
                      : 'bg-[#1F190E] border border-[#D4AF37] text-[#FFE885] hover:bg-gold-gradient hover:text-black'
                  }`}
                >
                  <Save className="w-3.5 h-3.5" />
                  <span>{savedId === judge.id ? '¡Guardado en Supabase!' : '💾 Guardar Juez'}</span>
                </button>
              )}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
};
