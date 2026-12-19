import React, { useMemo, useState } from 'react';
import { useTranslation } from '../context/LanguageContext';
import {
  useDynamicContent,
  DynamicBreederItem,
} from '../utils/dynamicContent';
import {
  Search,
  ShieldCheck,
  Star,
  MessageSquare,
  MapPin,
  CheckCircle2,
} from 'lucide-react';

export const BreedersDirectorySection: React.FC = () => {
  const { t } = useTranslation();
  const { content } = useDynamicContent();

  const [searchTerm, setSearchTerm] = useState('');
  const [selectedCountry, setSelectedCountry] = useState<string>('ALL');

  const breeders: DynamicBreederItem[] = content.breedersList || [];

  const countries = useMemo(() => {
    const set = new Set<string>();
    breeders.forEach((b) => {
      const raw = (b.country || '').trim();
      if (!raw) return;
      raw.split('/').forEach((part) => {
        const clean = part.trim();
        if (clean) set.add(clean);
      });
    });
    return ['ALL', ...Array.from(set)];
  }, [breeders]);

  const filteredBreeders = breeders.filter((b) => {
    const name = b.name || b.kennel || '';
    const owner = b.owner || '';
    const breed = b.breed || '';
    const country = b.country || '';
    const city = b.city || '';
    const q = searchTerm.toLowerCase();

    const matchesSearch =
      !q ||
      name.toLowerCase().includes(q) ||
      owner.toLowerCase().includes(q) ||
      breed.toLowerCase().includes(q) ||
      country.toLowerCase().includes(q) ||
      city.toLowerCase().includes(q);

    const matchesCountry =
      selectedCountry === 'ALL' ||
      country.toLowerCase().includes(selectedCountry.toLowerCase());

    return matchesSearch && matchesCountry;
  });

  return (
    <section id="criadores" className="py-20 bg-[#0E0E0E] relative border-t border-b border-[#C9A86A]/20">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        {/* Section Header */}
        <div className="text-center max-w-3xl mx-auto mb-12">
          <div className="inline-flex items-center gap-2 px-3.5 py-1 rounded-full bg-[#18150f] border border-[#C9A86A]/40 mb-4">
            <ShieldCheck className="w-4 h-4 text-[#C9A86A]" />
            <span className="text-xs font-semibold text-[#E7C888] tracking-widest uppercase">
              {t('breeders.badge')}
            </span>
          </div>
          <h2 className="text-3xl sm:text-5xl font-extrabold text-white font-serif-luxury tracking-wide mb-4">
            {content.breedersTitle || t('breeders.title')}
          </h2>
          <p className="text-neutral-300 text-base sm:text-lg">
            {content.breedersSubtitle || t('breeders.subtitle')}
          </p>
        </div>

        {/* Search & Filters */}
        <div className="max-w-3xl mx-auto mb-12 space-y-4">
          <div className="relative">
            <Search className="w-5 h-5 text-[#C9A86A] absolute left-4 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              placeholder="Buscar por criadero, titular, raza o país..."
              className="w-full pl-12 pr-4 py-3 rounded-2xl bg-[#141414] border border-[#C9A86A]/30 text-white placeholder-neutral-500 text-sm focus:outline-none focus:border-[#C9A86A]"
            />
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <span className="text-xs text-neutral-400 font-mono">Filtrar por País:</span>
            {countries.map((c) => (
              <button
                key={c}
                type="button"
                onClick={() => setSelectedCountry(c)}
                className={`px-3 py-1 rounded-lg text-xs font-semibold transition-all cursor-pointer ${
                  selectedCountry === c
                    ? 'bg-gold-gradient text-black font-bold'
                    : 'bg-[#181818] text-neutral-300 border border-neutral-800 hover:border-[#C9A86A]'
                }`}
              >
                {c === 'ALL' ? 'Todos' : c}
              </button>
            ))}
          </div>
        </div>

        {/* Breeders Grid */}
        <div
          data-no-dom-override="true"
          className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6"
        >
          {filteredBreeders.map((breeder) => {
            const logo = breeder.logoUrl || '/logo-inbr.jpg';
            const displayName = breeder.name || breeder.kennel || 'Criadero INBR';
            const phone = (breeder.whatsapp || breeder.phone || '').replace(/[^0-9]/g, '');
            const stars = breeder.stars ?? 5;
            const isVerified = breeder.verified !== false;
            const locationText = [breeder.city, breeder.country].filter(Boolean).join(', ') || breeder.location || '';

            return (
              <div
                key={breeder.id}
                className="rounded-2xl bg-[#141414] border border-[#C9A86A]/25 p-6 flex flex-col justify-between hover:border-[#C9A86A] hover:shadow-[0_10px_25px_rgba(201,168,106,0.15)] transition-all group"
              >
                <div>
                  <div className="flex items-start justify-between mb-4">
                    {isVerified ? (
                      <div className="flex items-center gap-1.5 text-xs text-emerald-400 font-semibold bg-emerald-950/60 border border-emerald-800/80 px-2.5 py-1 rounded-full">
                        <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400" />
                        <span>{t('breeders.verified')}</span>
                      </div>
                    ) : (
                      <div />
                    )}

                    <div className="flex items-center gap-1 text-[#E7C888]">
                      {Array.from({ length: stars }).map((_, i) => (
                        <Star key={i} className="w-3.5 h-3.5 fill-[#C9A86A] text-[#C9A86A]" />
                      ))}
                    </div>
                  </div>

                  {/* Featured Large Kennel Logo Slot (Read-Only on Public Page) */}
                  <div className="relative w-full h-48 sm:h-52 rounded-2xl border border-[#D4AF37]/40 bg-black overflow-hidden mb-4 flex items-center justify-center p-2">
                    <img
                      src={logo}
                      alt={displayName}
                      className="w-full h-full object-contain transition-transform duration-300 group-hover:scale-[1.03]"
                      onError={(e) => {
                        e.currentTarget.src = '/logo-inbr.jpg';
                      }}
                    />
                  </div>

                  {/* Kennel Name & Owner */}
                  <div className="mb-4">
                    <h3 className="text-xl font-bold text-white font-serif-luxury group-hover:text-[#E7C888] transition-colors leading-snug">
                      {displayName}
                    </h3>
                    {breeder.owner && (
                      <p className="text-xs text-[#C9A86A] font-medium mt-0.5">
                        Titular: <span className="text-white font-semibold">{breeder.owner}</span>
                      </p>
                    )}
                  </div>

                  <div className="space-y-2 text-xs text-neutral-300 mb-6 bg-[#0E0E0E] p-3.5 rounded-xl border border-neutral-800/80">
                    {breeder.breed && (
                      <div className="flex items-center gap-2">
                        <span className="text-neutral-500 font-mono">Especialidad:</span>
                        <span className="text-neutral-200 font-medium">{breeder.breed}</span>
                      </div>
                    )}
                    {locationText && (
                      <div className="flex items-center gap-2">
                        <MapPin className="w-3.5 h-3.5 text-[#C9A86A] shrink-0" />
                        <span>{locationText}</span>
                      </div>
                    )}
                    {breeder.specialties && breeder.specialties.trim() !== '' && (
                      <div className="text-[11px] text-neutral-400 italic pt-1 border-t border-neutral-800">
                        "{breeder.specialties}"
                      </div>
                    )}
                  </div>
                </div>

                {phone && (
                  <div className="pt-4 border-t border-neutral-800 space-y-2">
                    <a
                      href={`https://wa.me/${phone}?text=Hola%20${encodeURIComponent(breeder.owner || displayName)},%20vi%20su%20criadero%20en%20el%20Directorio%20Oficial%20INBR.`}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="w-full flex items-center justify-center gap-2 py-2.5 px-4 rounded-xl text-xs font-bold text-black bg-gold-gradient hover:brightness-110 active:scale-95 transition-all shadow-md"
                    >
                      <MessageSquare className="w-4 h-4 fill-black" />
                      <span>{t('breeders.contactBtn')}</span>
                    </a>
                  </div>
                )}
              </div>
            );
          })}
        </div>

        {filteredBreeders.length === 0 && (
          <div className="text-center py-12 text-neutral-400 text-sm">
            No se encontraron criaderos con los criterios especificados.
          </div>
        )}
      </div>
    </section>
  );
};
