import React, { useState } from 'react';
import {
  ShieldCheck,
  Plus,
  Trash2,
  UploadCloud,
  Star,
  CheckCircle2,
  Lock,
  Loader2,
  Save,
  MapPin,
  Phone,
  Search,
} from 'lucide-react';
import { DynamicBreederItem, uploadCmsImage } from '../../utils/dynamicContent';

interface AdminBreedersEditorProps {
  isAdmin: boolean;
  breeders: DynamicBreederItem[];
  sectionTitle?: string;
  sectionSubtitle?: string;
  onTitleChange?: (title: string) => void;
  onSubtitleChange?: (subtitle: string) => void;
  onChange: (updated: DynamicBreederItem[]) => void;
  onSaveToSupabase?: () => void;
}

export const AdminBreedersEditor: React.FC<AdminBreedersEditorProps> = ({
  isAdmin,
  breeders,
  sectionTitle,
  sectionSubtitle,
  onTitleChange,
  onSubtitleChange,
  onChange,
  onSaveToSupabase,
}) => {
  const [searchTerm, setSearchTerm] = useState('');
  const [uploadingId, setUploadingId] = useState<string | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [statusMsg, setStatusMsg] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  const showStatus = (type: 'success' | 'error', text: string) => {
    setStatusMsg({ type, text });
    setTimeout(() => {
      setStatusMsg((prev) => (prev?.text === text ? null : prev));
    }, 3500);
  };

  const handleAddBreeder = () => {
    if (!isAdmin) return;
    const newItem: DynamicBreederItem = {
      id: `brd-${Date.now()}`,
      name: 'Nuevo Criadero INBR',
      kennel: 'Nuevo Criadero INBR',
      owner: 'Nombre del Titular',
      breed: 'American Bully',
      country: 'México',
      city: 'Ciudad',
      location: 'Ciudad, México',
      whatsapp: '+52',
      phone: '+52',
      stars: 5,
      verified: true,
      membersSince: String(new Date().getFullYear()),
      specialties: 'Criadero certificado y registrado en INBR',
      logoUrl: '/logo-inbr.jpg',
    };
    onChange([newItem, ...breeders]);
    setSearchTerm('');
    showStatus('success', 'Nuevo criadero agregado arriba. Edita sus datos y guarda en Supabase.');
  };

  const handleUpdateField = (id: string, patch: Partial<DynamicBreederItem>) => {
    if (!isAdmin) return;
    const updated = breeders.map((b) => {
      if (b.id !== id) return b;
      const next = { ...b, ...patch };
      if (patch.name !== undefined) next.kennel = patch.name;
      if (patch.kennel !== undefined && patch.name === undefined) next.name = patch.kennel;
      if (patch.whatsapp !== undefined) next.phone = patch.whatsapp;
      if (patch.city !== undefined || patch.country !== undefined) {
        next.location = [next.city || '', next.country || ''].filter(Boolean).join(', ');
      }
      return next;
    });
    onChange(updated);
  };

  const handleDeleteBreeder = (id: string) => {
    if (!isAdmin) return;
    onChange(breeders.filter((b) => b.id !== id));
    setConfirmDeleteId(null);
    showStatus('success', 'Criadero eliminado del directorio.');
  };

  const handleLogoUpload = async (id: string, file: File) => {
    if (!isAdmin) return;
    setUploadingId(id);
    try {
      const url = await uploadCmsImage(file);
      handleUpdateField(id, { logoUrl: url });
      showStatus('success', 'Logo subido correctamente.');
    } catch (err) {
      console.error('Error uploading breeder logo:', err);
      showStatus('error', 'No se pudo subir el logo. Intenta con otra imagen.');
    } finally {
      setUploadingId(null);
    }
  };

  const filtered = breeders.filter((b) => {
    if (!searchTerm.trim()) return true;
    const q = searchTerm.toLowerCase();
    return (
      (b.name || b.kennel || '').toLowerCase().includes(q) ||
      (b.owner || '').toLowerCase().includes(q) ||
      (b.breed || '').toLowerCase().includes(q) ||
      (b.country || '').toLowerCase().includes(q) ||
      (b.city || '').toLowerCase().includes(q)
    );
  });

  return (
    <div className="space-y-6">
      {/* Header bar */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 p-5 rounded-2xl bg-[#12100B] border-2 border-[#D4AF37]/50 shadow-xl">
        <div>
          <div className="flex items-center gap-2">
            <ShieldCheck className="w-5 h-5 text-[#FFE885]" />
            <h3 className="text-xl font-black text-white font-serif-luxury tracking-wide">
              Directorio Internacional de Criadores
            </h3>
          </div>
          <p className="text-xs text-neutral-400 mt-1">
            Agrega, edita o elimina criaderos, logos, titulares, países, especialidades y WhatsApp ({breeders.length} criaderos).
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {isAdmin ? (
            <>
              <button
                type="button"
                onClick={handleAddBreeder}
                className="flex items-center gap-2 px-4 py-2.5 rounded-xl bg-gold-gradient text-black font-black text-xs hover:brightness-110 active:scale-95 transition-all shadow-lg cursor-pointer"
              >
                <Plus className="w-4 h-4" />
                <span>+ Agregar Criadero</span>
              </button>
              {onSaveToSupabase && (
                <button
                  type="button"
                  onClick={onSaveToSupabase}
                  className="flex items-center gap-2 px-4 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-black text-xs active:scale-95 transition-all shadow-lg cursor-pointer"
                >
                  <Save className="w-4 h-4" />
                  <span>Guardar en Supabase</span>
                </button>
              )}
            </>
          ) : (
            <div className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-amber-950/60 border border-amber-800 text-amber-300 text-xs font-mono">
              <Lock className="w-3.5 h-3.5" />
              <span>Solo Lectura</span>
            </div>
          )}
        </div>
      </div>

      {/* Status notice */}
      {statusMsg && (
        <div
          className={`px-4 py-2.5 rounded-xl text-xs font-bold border flex items-center gap-2 ${
            statusMsg.type === 'error'
              ? 'bg-rose-950/70 border-rose-700 text-rose-200'
              : 'bg-emerald-950/70 border-emerald-700 text-emerald-200'
          }`}
        >
          <CheckCircle2 className="w-4 h-4 shrink-0" />
          <span>{statusMsg.text}</span>
        </div>
      )}

      {/* Optional Section Title & Subtitle */}
      {(onTitleChange || onSubtitleChange) && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3 p-4 rounded-2xl bg-[#101010] border border-neutral-800">
          {onTitleChange && (
            <div>
              <label className="text-[10px] font-mono uppercase text-[#FFE885] font-bold block mb-1">
                Título de la Sección:
              </label>
              <input
                type="text"
                value={sectionTitle || ''}
                onChange={(e) => onTitleChange(e.target.value)}
                disabled={!isAdmin}
                placeholder="Directorio Internacional de Criadores Verificados"
                className="w-full px-3 py-2 rounded-xl bg-black border border-neutral-700 text-white text-xs font-bold focus:border-[#D4AF37] outline-none"
              />
            </div>
          )}
          {onSubtitleChange && (
            <div>
              <label className="text-[10px] font-mono uppercase text-[#FFE885] font-bold block mb-1">
                Subtítulo de la Sección:
              </label>
              <input
                type="text"
                value={sectionSubtitle || ''}
                onChange={(e) => onSubtitleChange(e.target.value)}
                disabled={!isAdmin}
                placeholder="Kennels y criadores de élite con certificación ética..."
                className="w-full px-3 py-2 rounded-xl bg-black border border-neutral-700 text-neutral-200 text-xs focus:border-[#D4AF37] outline-none"
              />
            </div>
          )}
        </div>
      )}

      {/* Quick Search */}
      <div className="relative">
        <Search className="w-4 h-4 text-[#D4AF37] absolute left-3.5 top-1/2 -translate-y-1/2" />
        <input
          type="text"
          value={searchTerm}
          onChange={(e) => setSearchTerm(e.target.value)}
          placeholder="Buscar criadero por nombre, titular, raza o país..."
          className="w-full pl-10 pr-4 py-2.5 rounded-xl bg-black border border-neutral-800 text-white text-xs focus:border-[#D4AF37] outline-none"
        />
      </div>

      {/* Breeders Cards */}
      {filtered.length === 0 ? (
        <div className="p-8 rounded-2xl bg-[#0D0D0D] border border-neutral-800 text-center text-neutral-400 text-xs">
          No hay criaderos que coincidan. Pulsa <strong className="text-[#FFE885]">+ Agregar Criadero</strong> para añadir uno.
        </div>
      ) : (
        <div className="grid grid-cols-1 xl:grid-cols-2 gap-4">
          {filtered.map((breeder) => {
            const logo = breeder.logoUrl || '/logo-inbr.jpg';
            const displayName = breeder.name || breeder.kennel || '';
            const stars = breeder.stars ?? 5;
            const isVerified = breeder.verified !== false;
            return (
              <div
                key={breeder.id}
                className="p-4 rounded-2xl bg-[#0D0C09] border border-[#D4AF37]/30 hover:border-[#D4AF37]/70 transition-all space-y-3"
              >
                {/* Top Row: Logo + Name + Delete */}
                <div className="flex items-start gap-3">
                  <div className="relative w-28 h-28 rounded-xl border-2 border-[#D4AF37]/60 bg-black overflow-hidden shrink-0 flex items-center justify-center p-1 group">
                    <img
                      src={logo}
                      alt={displayName}
                      className="w-full h-full object-contain"
                      onError={(e) => {
                        e.currentTarget.src = '/logo-inbr.jpg';
                      }}
                    />
                    {isAdmin && (
                      <label className="absolute inset-0 bg-black/70 flex flex-col items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity cursor-pointer text-[#FFE885] text-[9px] font-bold">
                        {uploadingId === breeder.id ? (
                          <Loader2 className="w-4 h-4 animate-spin" />
                        ) : (
                          <>
                            <UploadCloud className="w-4 h-4 mb-0.5" />
                            <span>Logo</span>
                          </>
                        )}
                        <input
                          type="file"
                          accept="image/*"
                          className="hidden"
                          onChange={(e) => {
                            const f = e.target.files?.[0];
                            e.currentTarget.value = '';
                            if (f) handleLogoUpload(breeder.id, f);
                          }}
                        />
                      </label>
                    )}
                  </div>

                  <div className="flex-1 min-w-0 space-y-2">
                    <div>
                      <label className="text-[10px] font-mono uppercase text-[#FFE885] font-bold block mb-0.5">
                        Nombre del Criadero / Kennel:
                      </label>
                      <input
                        type="text"
                        value={displayName}
                        onChange={(e) => handleUpdateField(breeder.id, { name: e.target.value, kennel: e.target.value })}
                        disabled={!isAdmin}
                        placeholder="Ej: Imperial Bullyz International"
                        className="w-full px-2.5 py-1.5 rounded-lg bg-black border border-neutral-700 text-white text-xs font-bold focus:border-[#D4AF37] outline-none"
                      />
                    </div>
                    <div>
                      <label className="text-[10px] font-mono uppercase text-neutral-400 font-bold block mb-0.5">
                        Titular / Propietario:
                      </label>
                      <input
                        type="text"
                        value={breeder.owner || ''}
                        onChange={(e) => handleUpdateField(breeder.id, { owner: e.target.value })}
                        disabled={!isAdmin}
                        placeholder="Ej: Jonathan Garcia"
                        className="w-full px-2.5 py-1.5 rounded-lg bg-black border border-neutral-700 text-white text-xs focus:border-[#D4AF37] outline-none"
                      />
                    </div>
                  </div>

                  {isAdmin && (
                    <div className="shrink-0">
                      {confirmDeleteId === breeder.id ? (
                        <div className="flex flex-col gap-1">
                          <button
                            type="button"
                            onClick={() => handleDeleteBreeder(breeder.id)}
                            className="px-2 py-1 rounded-lg bg-rose-600 text-white text-[10px] font-black cursor-pointer"
                          >
                            Sí, quitar
                          </button>
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteId(null)}
                            className="px-2 py-1 rounded-lg bg-neutral-800 text-neutral-300 text-[10px] font-bold cursor-pointer"
                          >
                            Cancelar
                          </button>
                        </div>
                      ) : (
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteId(breeder.id)}
                          className="p-2 rounded-xl text-neutral-500 hover:text-rose-400 hover:bg-rose-950/40 border border-transparent hover:border-rose-800 transition-all cursor-pointer"
                          title="Eliminar criadero"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      )}
                    </div>
                  )}
                </div>

                {/* Details Grid */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  <div>
                    <label className="text-[10px] font-mono uppercase text-neutral-400 font-bold block mb-0.5">
                      Razas / Especialidad:
                    </label>
                    <input
                      type="text"
                      value={breeder.breed || ''}
                      onChange={(e) => handleUpdateField(breeder.id, { breed: e.target.value })}
                      disabled={!isAdmin}
                      placeholder="Ej: American Bully Pocket & Standard"
                      className="w-full px-2.5 py-1.5 rounded-lg bg-black border border-neutral-700 text-white text-xs focus:border-[#D4AF37] outline-none"
                    />
                  </div>
                  <div>
                    <label className="text-[10px] font-mono uppercase text-neutral-400 font-bold flex items-center gap-1 mb-0.5">
                      <Phone className="w-3 h-3 text-emerald-400" />
                      <span>WhatsApp (con código de país):</span>
                    </label>
                    <input
                      type="text"
                      value={breeder.whatsapp || breeder.phone || ''}
                      onChange={(e) => handleUpdateField(breeder.id, { whatsapp: e.target.value, phone: e.target.value })}
                      disabled={!isAdmin}
                      placeholder="+521234567890"
                      className="w-full px-2.5 py-1.5 rounded-lg bg-black border border-neutral-700 text-emerald-300 font-mono text-xs focus:border-[#D4AF37] outline-none"
                    />
                  </div>
                  <div>
                    <label className="text-[10px] font-mono uppercase text-neutral-400 font-bold flex items-center gap-1 mb-0.5">
                      <MapPin className="w-3 h-3 text-[#D4AF37]" />
                      <span>Ciudad:</span>
                    </label>
                    <input
                      type="text"
                      value={breeder.city || ''}
                      onChange={(e) => handleUpdateField(breeder.id, { city: e.target.value })}
                      disabled={!isAdmin}
                      placeholder="Ej: Guadalajara, Jalisco"
                      className="w-full px-2.5 py-1.5 rounded-lg bg-black border border-neutral-700 text-white text-xs focus:border-[#D4AF37] outline-none"
                    />
                  </div>
                  <div>
                    <label className="text-[10px] font-mono uppercase text-neutral-400 font-bold block mb-0.5">
                      País:
                    </label>
                    <input
                      type="text"
                      value={breeder.country || ''}
                      onChange={(e) => handleUpdateField(breeder.id, { country: e.target.value })}
                      disabled={!isAdmin}
                      placeholder="Ej: México, USA, Colombia..."
                      className="w-full px-2.5 py-1.5 rounded-lg bg-black border border-neutral-700 text-white text-xs focus:border-[#D4AF37] outline-none"
                    />
                  </div>
                </div>

                {/* Specialties / Description */}
                <div>
                  <label className="text-[10px] font-mono uppercase text-neutral-400 font-bold block mb-0.5">
                    Descripción / Frase del Criadero (deja vacío para ocultar):
                  </label>
                  <input
                    type="text"
                    value={breeder.specialties || ''}
                    onChange={(e) => handleUpdateField(breeder.id, { specialties: e.target.value })}
                    disabled={!isAdmin}
                    placeholder="Ej: Líneas Tri-Color de Élite y Campeones de Ring"
                    className="w-full px-2.5 py-1.5 rounded-lg bg-black border border-neutral-700 text-neutral-200 text-xs focus:border-[#D4AF37] outline-none"
                  />
                </div>

                {/* Bottom Controls: Logo Upload Button + Stars + Verified */}
                <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-neutral-800">
                  {isAdmin && (
                    <label className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#1A160C] border border-[#D4AF37]/50 text-[#FFE885] text-[11px] font-bold hover:bg-[#262011] cursor-pointer">
                      {uploadingId === breeder.id ? (
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      ) : (
                        <UploadCloud className="w-3.5 h-3.5" />
                      )}
                      <span>Cambiar Logo</span>
                      <input
                        type="file"
                        accept="image/*"
                        className="hidden"
                        onChange={(e) => {
                          const f = e.target.files?.[0];
                          e.currentTarget.value = '';
                          if (f) handleLogoUpload(breeder.id, f);
                        }}
                      />
                    </label>
                  )}

                  <div className="flex items-center gap-3">
                    <div className="flex items-center gap-0.5">
                      {[1, 2, 3, 4, 5].map((n) => (
                        <button
                          key={n}
                          type="button"
                          disabled={!isAdmin}
                          onClick={() => handleUpdateField(breeder.id, { stars: n })}
                          className="p-0.5 cursor-pointer"
                          title={`${n} estrellas`}
                        >
                          <Star
                            className={`w-3.5 h-3.5 ${
                              n <= stars ? 'fill-[#D4AF37] text-[#D4AF37]' : 'text-neutral-600'
                            }`}
                          />
                        </button>
                      ))}
                    </div>

                    <label className="flex items-center gap-1.5 text-[11px] text-emerald-400 font-semibold cursor-pointer">
                      <input
                        type="checkbox"
                        checked={isVerified}
                        disabled={!isAdmin}
                        onChange={(e) => handleUpdateField(breeder.id, { verified: e.target.checked })}
                        className="accent-emerald-500 rounded"
                      />
                      <span>Verificado</span>
                    </label>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};
