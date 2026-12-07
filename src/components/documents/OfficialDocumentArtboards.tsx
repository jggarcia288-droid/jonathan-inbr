import React from 'react';
import { DogRecord } from '../../data/registryData';
import { EightGenPedigree, PedigreeNode } from '../../utils/pedigreeResolver';
import {
  CertificateLayoutOffsets,
  LayoutOffsetItem,
} from '../../utils/dynamicContent';
import {
  DocumentTier,
  TIER_THEMES,
  TierThemePalette,
} from '../../utils/documentThemes';
import { PedigreeQrBadge } from '../PedigreeQrBadge';
import { hasRealSpecimenPhoto } from '../../utils/breedImages';

export function getCertArtboardDims(orientation: 'vertical' | 'horizontal') {
  return orientation === 'horizontal'
    ? { width: 1584, height: 1120 }
    : { width: 1120, height: 1584 };
}

export const PVC_ARTBOARD_DIMS = { width: 1012, height: 638 };

export interface ArtboardInteractionProps {
  isEditMode?: boolean;
  selectedField?: string | null;
  offsets: CertificateLayoutOffsets;
  onFieldPointerDown?: (fieldKey: string, e: React.PointerEvent) => void;
  onFieldResizeDown?: (fieldKey: string, e: React.PointerEvent) => void;
  onSelectField?: (fieldKey: string) => void;
}

const valOrXXX = (v?: string | number | null, fallback = 'XXX'): string => {
  if (v === undefined || v === null) return fallback;
  const s = String(v).trim();
  if (!s || s === 'SIN FECHA' || s === 'SIN MICROCHIP' || s === 'SIN ESPECIFICAR') {
    return fallback;
  }
  return s;
};

interface InteractiveWrapProps extends ArtboardInteractionProps {
  fieldKey: string;
  label: string;
  className?: string;
  style?: React.CSSProperties;
  isImage?: boolean;
  children: React.ReactNode;
}

const ArtboardField: React.FC<InteractiveWrapProps> = ({
  fieldKey,
  label,
  isEditMode = false,
  selectedField,
  offsets,
  onFieldPointerDown,
  onFieldResizeDown,
  onSelectField,
  className = '',
  style = {},
  isImage = false,
  children,
}) => {
  const item: LayoutOffsetItem = (offsets as any)[fieldKey] || { x: 0, y: 0, fontSize: 14 };
  if (item.hidden) return null;

  const isSelected = isEditMode && selectedField === fieldKey;
  const combinedStyle: React.CSSProperties = {
    ...style,
    transform: `translate(${item.x || 0}px, ${item.y || 0}px)`,
    ...(item.fontSize && !isImage ? { fontSize: `${item.fontSize}px` } : {}),
  };

  if (!isEditMode) {
    return (
      <div style={combinedStyle} className={className}>
        {children}
      </div>
    );
  }

  return (
    <div
      style={combinedStyle}
      onPointerDown={(e) => {
        if ((e.target as HTMLElement).closest('.artboard-resize-handle')) return;
        e.stopPropagation();
        onSelectField?.(fieldKey);
        onFieldPointerDown?.(fieldKey, e);
      }}
      onClick={(e) => {
        e.stopPropagation();
        onSelectField?.(fieldKey);
      }}
      className={`${className} relative cursor-move select-none transition-shadow ${
        isSelected
          ? 'ring-2 ring-sky-500 ring-offset-2 ring-offset-transparent rounded-lg z-30 bg-sky-500/5'
          : 'hover:ring-1 hover:ring-amber-400/80 rounded-lg z-20'
      }`}
    >
      {isSelected && (
        <span
          data-html2canvas-ignore="true"
          className="canvas-edit-overlay absolute -top-5 left-0 px-2 py-0.5 rounded bg-sky-600 text-white text-[10px] font-mono font-bold whitespace-nowrap shadow z-40 pointer-events-none"
        >
          {label} ({item.x || 0}, {item.y || 0})
        </span>
      )}
      {children}
      {isSelected && onFieldResizeDown && (
        <div
          data-html2canvas-ignore="true"
          onPointerDown={(e) => {
            e.stopPropagation();
            e.preventDefault();
            onFieldResizeDown(fieldKey, e);
          }}
          title="Arrastra para cambiar tamaño"
          className="artboard-resize-handle canvas-edit-overlay absolute -bottom-2 -right-2 w-4 h-4 rounded-full bg-sky-500 border-2 border-white shadow cursor-nwse-resize z-40"
        />
      )}
    </div>
  );
};

/**
 * Pure vector SVG luxury backdrop matching Oro / Plata / Bronce metallic levels
 */
const TierBackdropSvg: React.FC<{
  width: number;
  height: number;
  palette: TierThemePalette;
  uid: string;
}> = ({ width, height, palette, uid }) => {
  const gradId = `bg-${uid}`;
  const foilId = `foil-${uid}`;
  const m = 28; // outer margin
  const m2 = 44; // inner margin

  return (
    <svg
      viewBox={`0 0 ${width} ${height}`}
      width={width}
      height={height}
      className="absolute inset-0 w-full h-full pointer-events-none select-none"
      xmlns="http://www.w3.org/2000/svg"
    >
      <defs>
        <linearGradient id={gradId} x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stopColor={palette.paperBgStart} />
          <stop offset="52%" stopColor={palette.paperBgMid} />
          <stop offset="100%" stopColor={palette.paperBgEnd} />
        </linearGradient>
        <linearGradient id={foilId} x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stopColor={palette.borderOuter} />
          <stop offset="35%" stopColor={palette.borderAccent} />
          <stop offset="65%" stopColor={palette.borderInner} />
          <stop offset="100%" stopColor={palette.borderOuter} />
        </linearGradient>
      </defs>

      {/* Full metallic tinted archival paper */}
      <rect x="0" y="0" width={width} height={height} fill={`url(#${gradId})`} />

      {/* Subtle corner radial glow */}
      <circle cx={width * 0.5} cy={height * 0.48} r={Math.min(width, height) * 0.36} fill={palette.paperBgStart} opacity="0.55" />

      {/* Micro security geometric frame */}
      <rect
        x={m}
        y={m}
        width={width - m * 2}
        height={height - m * 2}
        rx="14"
        fill="none"
        stroke={`url(#${foilId})`}
        strokeWidth="8"
      />
      <rect
        x={m2}
        y={m2}
        width={width - m2 * 2}
        height={height - m2 * 2}
        rx="8"
        fill="none"
        stroke={palette.borderInner}
        strokeWidth="2"
        strokeDasharray="6 4"
      />

      {/* Decorative architectural corners */}
      {[
        [m2 + 12, m2 + 12],
        [width - m2 - 12, m2 + 12],
        [m2 + 12, height - m2 - 12],
        [width - m2 - 12, height - m2 - 12],
      ].map(([cx, cy], idx) => (
        <g key={idx}>
          <circle cx={cx} cy={cy} r="14" fill={palette.paperBgStart} stroke={`url(#${foilId})`} strokeWidth="3" />
          <circle cx={cx} cy={cy} r="5" fill={palette.borderOuter} />
        </g>
      ))}
    </svg>
  );
};

/**
 * Embossed Metallic Official Seal SVG (Oro / Plata / Bronce)
 */
const MetallicSealSvg: React.FC<{ palette: TierThemePalette; size?: number; uid: string }> = ({
  palette,
  size = 128,
  uid,
}) => {
  const foilId = `seal-foil-${uid}`;
  return (
    <svg width={size} height={size} viewBox="0 0 140 140" xmlns="http://www.w3.org/2000/svg">
      <defs>
        <radialGradient id={foilId} cx="35%" cy="30%" r="75%">
          <stop offset="0%" stopColor={palette.borderAccent} />
          <stop offset="45%" stopColor={palette.borderInner} />
          <stop offset="100%" stopColor={palette.borderOuter} />
        </radialGradient>
      </defs>
      {/* Starburst serrated perimeter */}
      <circle cx="70" cy="70" r="62" fill={`url(#${foilId})`} stroke={palette.inkPrimary} strokeWidth="2" />
      <circle cx="70" cy="70" r="53" fill="none" stroke={palette.paperBgStart} strokeWidth="1.5" strokeDasharray="3 3" />
      <circle cx="70" cy="70" r="44" fill={palette.headerBgStart} stroke={palette.borderAccent} strokeWidth="2" />
      <text
        x="70"
        y="55"
        textAnchor="middle"
        fill={palette.headerText}
        fontSize="14"
        fontWeight="900"
        fontFamily="Cinzel, Georgia, serif"
        letterSpacing="2"
      >
        INBR
      </text>
      <text
        x="70"
        y="74"
        textAnchor="middle"
        fill={palette.headerSubtext}
        fontSize="9"
        fontWeight="800"
        fontFamily="Montserrat, sans-serif"
        letterSpacing="1"
      >
        {palette.shortLabel}
      </text>
      <text
        x="70"
        y="90"
        textAnchor="middle"
        fill={palette.headerText}
        fontSize="7"
        fontWeight="700"
        fontFamily="Montserrat, sans-serif"
      >
        OFICIAL
      </text>
    </svg>
  );
};

export interface PermanenteApplicationOverride {
  sellerName?: string;
  sellerSignature?: string;
  newOwnerName?: string;
  newOwnerAddress?: string;
  newOwnerZip?: string;
  newOwnerCity?: string;
  newOwnerState?: string;
  newOwnerEmail?: string;
  newOwnerPhone?: string;
  puppyNumberLabel?: string;
  puppyPhotoUrl?: string;
  microchip?: string;
  issuedDate?: string;
  destinatarioName?: string;
  destinatarioSub?: string;
}

export interface OfficialSheetProps extends ArtboardInteractionProps {
  id: string;
  dog: DogRecord;
  pedigree: EightGenPedigree;
  tier: DocumentTier;
  orientation: 'vertical' | 'horizontal';
  backgroundUrl?: string;
  logoUrl?: string;
  showPhoto?: boolean;
  transparentLayer?: boolean;
  forceShow4G?: boolean;
  applicationOverride?: PermanenteApplicationOverride;
}

/* ============================================================================
   1. CERTIFICADO OFICIAL (FRENTE) — EXACT SASHA BLUEPRINT & ZERO OVERLAPS
   ============================================================================ */
export const FrontCertificateArtboard: React.FC<OfficialSheetProps> = ({
  id,
  dog,
  tier,
  orientation,
  backgroundUrl,
  logoUrl = '/logo-inbr.jpg',
  showPhoto = false,
  transparentLayer = false,
  offsets,
  isEditMode = false,
  selectedField,
  onFieldPointerDown,
  onFieldResizeDown,
  onSelectField,
}) => {
  const palette = TIER_THEMES[tier];
  const dims = getCertArtboardDims(orientation);
  const isVert = orientation === 'vertical';
  const interaction: ArtboardInteractionProps = {
    isEditMode,
    selectedField,
    offsets,
    onFieldPointerDown,
    onFieldResizeDown,
    onSelectField,
  };

  const logoSize = offsets.logoOffset?.width || (isVert ? 116 : 96);
  const photoSize = offsets.photoOffset?.width || (isVert ? 200 : 184);

  const infoRows: Array<{ key: string; label: string; value: string; mono?: boolean; strong?: boolean }> = [
    { key: 'regNumberOffset', label: 'N° DE REGISTRO / REG #', value: valOrXXX(dog.regNumber), mono: true, strong: true },
    { key: 'microchipOffset', label: 'MICROCHIP ISO', value: valOrXXX(dog.microchip), mono: true, strong: true },
    { key: 'ownerOffset', label: 'DUEÑO / OWNER', value: valOrXXX(dog.owner), strong: true },
    { key: 'dobOffset', label: 'FECHA DE NAC. / DOB', value: valOrXXX(dog.dob), mono: true },
    { key: 'breedOffset', label: 'RAZA / BREED', value: valOrXXX(dog.breed), strong: true },
    { key: 'genderOffset', label: 'SEXO / SEX', value: valOrXXX(dog.gender) },
    { key: 'colorOffset', label: 'COLOR / PATRÓN', value: valOrXXX(dog.color) },
    { key: 'breederOffset', label: 'CRIADOR / BREEDER', value: valOrXXX(dog.breeder) },
    { key: 'sireOffset', label: 'PADRE / SIRE', value: valOrXXX(dog.sire), strong: true },
    { key: 'damOffset', label: 'MADRE / DAM', value: valOrXXX(dog.dam), strong: true },
    { key: 'dnaOffset', label: 'DNA / ADN', value: valOrXXX(dog.dna, 'XXX'), mono: true },
    { key: 'dateOffset', label: 'PAÍS / NIVEL', value: `${valOrXXX(dog.country, 'INTERNACIONAL')} • NIVEL ${palette.shortLabel}`, mono: true },
  ];

  return (
    <div
      id={id}
      data-artboard-width={dims.width}
      data-artboard-height={dims.height}
      style={{
        width: `${dims.width}px`,
        height: `${dims.height}px`,
        backgroundColor: transparentLayer ? 'transparent' : palette.paperBgStart,
        color: palette.inkPrimary,
      }}
      className="relative overflow-hidden select-none flex flex-col justify-between"
    >
      {/* Vector Metallic Backdrop or Custom Uploaded Background */}
      {!transparentLayer && (
        backgroundUrl ? (
          <img
            src={backgroundUrl}
            alt="Fondo Certificado"
            crossOrigin="anonymous"
            className="absolute inset-0 w-full h-full object-cover pointer-events-none"
          />
        ) : (
          <>
            <TierBackdropSvg width={dims.width} height={dims.height} palette={palette} uid={`front-${id}-${tier}`} />
            <div className="absolute inset-0 flex items-center justify-center pointer-events-none opacity-[0.06]">
              <img src={logoUrl} alt="Watermark" crossOrigin="anonymous" className="w-[460px] h-[460px] object-contain rounded-full" />
            </div>
          </>
        )
      )}

      {/* Safe Print Container inside Ornamental Borders */}
      <div
        className={`relative z-10 flex flex-col justify-between h-full ${
          isVert ? 'px-[78px] py-[72px]' : 'px-[84px] py-[64px]'
        }`}
      >
        {/* TOP HEADER */}
        <div
          className="flex flex-col items-center text-center pb-5"
          style={{ borderBottom: `2px solid ${palette.borderInner}` }}
        >
          <div className="w-full flex items-center justify-between gap-6">
            {/* Logo */}
            <ArtboardField
              {...interaction}
              fieldKey="logoOffset"
              label="Logotipo INBR"
              isImage
              className="shrink-0"
            >
              <div
                style={{
                  width: `${logoSize}px`,
                  height: `${logoSize}px`,
                  borderColor: palette.borderInner,
                }}
                className="rounded-full border-[3px] overflow-hidden bg-black shadow-lg"
              >
                <img src={logoUrl} alt="INBR Logo" crossOrigin="anonymous" className="w-full h-full object-cover" />
              </div>
            </ArtboardField>

            {/* Title Block */}
            <ArtboardField
              {...interaction}
              fieldKey="headerTitleOffset"
              label="Encabezado Oficial"
              className="flex-1 text-center"
            >
              <span
                style={{ color: palette.accentText }}
                className="block text-[12px] font-mono font-extrabold tracking-[0.28em] uppercase mb-1"
              >
                CERTIFICADO OFICIAL DE REGISTRO GENEALÓGICO
              </span>
              <h1
                style={{
                  fontFamily: "'Cinzel', Georgia, serif",
                  color: palette.inkPrimary,
                  fontSize: `${offsets.headerTitleOffset?.fontSize || (isVert ? 32 : 34)}px`,
                }}
                className="font-black tracking-[0.1em] uppercase leading-tight"
              >
                INTERNATIONAL BREEDS REGISTRY
              </h1>
              <span
                style={{ color: palette.inkSecondary }}
                className="block text-[12px] font-serif italic tracking-wider mt-1"
              >
                La Nueva Era del Registro Canino Internacional • Trazabilidad Auditada
              </span>
            </ArtboardField>

            {/* Level Seal Pill */}
            <div
              style={{
                background: `linear-gradient(135deg, ${palette.headerBgStart}, ${palette.headerBgEnd})`,
                borderColor: palette.borderAccent,
                color: palette.headerText,
              }}
              className="shrink-0 px-4 py-2.5 rounded-xl border-2 text-center shadow-md"
            >
              <span className="block text-[9px] font-mono tracking-widest uppercase opacity-80">NIVEL</span>
              <strong className="block text-[17px] font-black tracking-wider" style={{ fontFamily: "'Cinzel', Georgia, serif" }}>
                {palette.shortLabel}
              </strong>
            </div>
          </div>
        </div>

        {/* CENTER PROBAND SHOWCASE & METADATA GRID */}
        <div className={`flex-1 flex flex-col justify-center ${isVert ? 'gap-7 py-6' : 'gap-4 py-4'}`}>
          {/* Dog Name Hero + Optional Photo */}
          <div className="flex items-center justify-center gap-7">
            {showPhoto && (
              <ArtboardField {...interaction} fieldKey="photoOffset" label="Foto del Ejemplar" isImage className="shrink-0">
                <div
                  style={{
                    width: `${photoSize}px`,
                    height: `${Math.round(photoSize * 1.15)}px`,
                    borderColor: palette.borderOuter,
                  }}
                  className="rounded-2xl border-[3px] overflow-hidden bg-black shadow-xl"
                >
                  <img src={dog.imageUrl} alt={dog.name} crossOrigin="anonymous" className="w-full h-full object-cover" />
                </div>
              </ArtboardField>
            )}

            <div className="flex-1 text-center">
              <span
                style={{ color: palette.inkMuted }}
                className="block text-[11px] font-mono font-bold uppercase tracking-[0.26em] mb-1"
              >
                NOMBRE OFICIAL DEL EJEMPLAR / REGISTERED NAME
              </span>
              <ArtboardField {...interaction} fieldKey="dogNameOffset" label="Nombre Ejemplar">
                <h2
                  style={{
                    fontFamily: "'Cinzel', Georgia, serif",
                    color: palette.inkPrimary,
                    fontSize: `${Math.max(offsets.dogNameOffset?.fontSize || 42, isVert ? 42 : 38)}px`,
                  }}
                  className="font-black uppercase tracking-[0.08em] leading-none"
                >
                  {valOrXXX(dog.name)}
                </h2>
              </ArtboardField>
              <div
                style={{ borderColor: palette.borderInner }}
                className="mt-3 mx-auto w-64 border-b-2"
              />
            </div>
          </div>

          {/* Structured 2-Column Biometric & Registry Grid — Fixed padding, ZERO overlaps */}
          <div
            style={{
              backgroundColor: transparentLayer ? 'transparent' : palette.cardBg,
              borderColor: palette.cardBorder,
            }}
            className={`rounded-2xl border-2 ${isVert ? 'p-7' : 'p-5'} shadow-sm`}
          >
            <div className={`grid grid-cols-2 ${isVert ? 'gap-x-8 gap-y-4' : 'gap-x-7 gap-y-2.5'}`}>
              {infoRows.map((row) => {
                const customFont = (offsets as any)[row.key]?.fontSize;
                return (
                  <div
                    key={row.key}
                    style={{ borderBottom: `1px solid ${palette.borderInner}40` }}
                    className="pb-2 min-w-0"
                  >
                    <span
                      style={{ color: palette.inkMuted }}
                      className="block text-[10px] font-mono font-bold uppercase tracking-[0.14em]"
                    >
                      {row.label}
                    </span>
                    <ArtboardField {...interaction} fieldKey={row.key} label={row.label}>
                      <span
                        style={{
                          color: row.strong ? palette.inkPrimary : palette.inkSecondary,
                          fontSize: `${customFont || (isVert ? 17 : 15)}px`,
                        }}
                        className={`block truncate leading-snug uppercase ${
                          row.mono ? 'font-mono font-bold' : row.strong ? 'font-extrabold' : 'font-semibold'
                        }`}
                      >
                        {row.value}
                      </span>
                    </ArtboardField>
                  </div>
                );
              })}
            </div>
          </div>
        </div>

        {/* BOTTOM FOOTER: METALLIC SEAL + PRESIDENT SIGNATURE + SCAN ME QR */}
        <div
          style={{ borderTop: `2px solid ${palette.borderInner}` }}
          className={`pt-5 flex items-end justify-between gap-6 ${isVert ? 'min-h-[195px]' : 'min-h-[155px]'}`}
        >
          {/* Official Seal */}
          <ArtboardField {...interaction} fieldKey="sealOffset" label="Sello Oficial" isImage className="flex items-center gap-3 shrink-0">
            <MetallicSealSvg
              palette={palette}
              size={offsets.sealOffset?.width || (isVert ? 124 : 108)}
              uid={`seal-f-${id}-${tier}`}
            />
            <div className="text-left">
              <span style={{ color: palette.accentText }} className="block text-[11px] font-mono font-black uppercase">
                CERTIFICACIÓN {palette.shortLabel}
              </span>
              <span style={{ color: palette.inkMuted }} className="block text-[10px] font-mono">
                Folio: {valOrXXX(dog.regNumber)}
              </span>
              <span style={{ color: palette.inkMuted }} className="block text-[10px] font-mono">
                Autenticidad Auditada INBR
              </span>
            </div>
          </ArtboardField>

          {/* Authorized Presidential Signature: Jonathan Garcia */}
          <ArtboardField {...interaction} fieldKey="signaturesOffset" label="Firma Presidente" className="flex-1 text-center px-4 pb-2">
            <div
              style={{
                fontFamily: "'Pinyon Script', 'Great Vibes', Georgia, cursive",
                color: palette.inkPrimary,
                fontSize: `${isVert ? 42 : 36}px`,
              }}
              className="leading-none mb-1"
            >
              Jonathan Garcia
            </div>
            <div
              style={{ borderTop: `2px solid ${palette.inkPrimary}` }}
              className="w-72 mx-auto pt-1.5"
            >
              <strong style={{ color: palette.inkPrimary }} className="block text-[13px] font-black uppercase tracking-wider">
                Jonathan Garcia
              </strong>
              <span style={{ color: palette.accentText }} className="block text-[11px] font-mono font-bold uppercase tracking-widest">
                Presidente INBR
              </span>
            </div>
          </ArtboardField>

          {/* Official QR SCAN ME */}
          <ArtboardField {...interaction} fieldKey="qrOffset" label="Código QR SCAN ME" isImage className="shrink-0">
            <div className="flex flex-col items-center p-2 rounded-xl bg-white border-2 shadow-md" style={{ borderColor: palette.borderOuter }}>
              <PedigreeQrBadge dog={dog} size="md" label="SCAN ME" />
            </div>
          </ArtboardField>
        </div>
      </div>
    </div>
  );
};

/* ============================================================================
   2. GENOGRAMA OFICIAL (REVERSO) — SASHA PERU GENO / 3 A 4 GENERACIONES
   ZERO OVERLAPS (FIXED FRACTIONAL TREE SLOTS + SVG BRACKET CONNECTORS)
   ============================================================================ */
export const BackGenogramArtboard: React.FC<OfficialSheetProps> = ({
  id,
  dog,
  pedigree,
  tier,
  orientation,
  backgroundUrl,
  logoUrl = '/logo-inbr.jpg',
  transparentLayer = false,
  forceShow4G = false,
  offsets,
  isEditMode = false,
  selectedField,
  onFieldPointerDown,
  onFieldResizeDown,
  onSelectField,
}) => {
  const palette = TIER_THEMES[tier];
  const dims = getCertArtboardDims(orientation);
  const isVert = orientation === 'vertical';
  const interaction: ArtboardInteractionProps = {
    isEditMode,
    selectedField,
    offsets,
    onFieldPointerDown,
    onFieldResizeDown,
    onSelectField,
  };

  const hasPopulatedG4 = pedigree.g4.some(
    (n) => n?.name && n.name !== 'SIN REGISTRO' && n.name !== 'XXX'
  );
  const show4G = forceShow4G || hasPopulatedG4;

  const countryLabel = valOrXXX(dog.country, 'PERU').toUpperCase();
  const headerBannerText = `${valOrXXX(dog.name)} ${countryLabel} GENO`;

  const renderAncestorBox = (
    node: PedigreeNode | undefined,
    roleTag: string,
    compactLevel: 1 | 2 | 3 | 4,
    lineAccent: 'sire' | 'dam'
  ) => {
    const isEmpty = !node?.name || node.name === 'SIN REGISTRO';
    const displayName = isEmpty ? 'SIN REGISTRO' : node!.name;
    const displayColor = !isEmpty && node?.color && node.color !== 'Por registrar' ? node.color : '';
    const displayReg = !isEmpty && node?.regNumber && node.regNumber !== '—' ? node.regNumber : '';

    const accentStrip = lineAccent === 'sire' ? palette.borderOuter : palette.borderInner;
    const ancestorPhoto = node?.dogRecord?.imageUrl;
    const showAncestorPhoto = !isEmpty && compactLevel <= 3 && hasRealSpecimenPhoto(ancestorPhoto);
    const thumbSizeClass =
      compactLevel === 1
        ? isVert
          ? 'w-14 h-14'
          : 'w-12 h-12'
        : compactLevel === 2
        ? isVert
          ? 'w-9 h-9'
          : 'w-8 h-8'
        : 'w-6 h-6';

    const nameFontClass =
      compactLevel === 1
        ? isVert
          ? 'text-[15px]'
          : 'text-[14px]'
        : compactLevel === 2
        ? isVert
          ? 'text-[13px]'
          : 'text-[12px]'
        : compactLevel === 3
        ? isVert
          ? 'text-[11.5px]'
          : 'text-[10.5px]'
        : isVert
        ? 'text-[9.5px]'
        : 'text-[9px]';

    return (
      <div
        style={{
          backgroundColor: transparentLayer
            ? 'rgba(255,255,255,0.6)'
            : isEmpty
            ? 'rgba(255,255,255,0.42)'
            : palette.cardBg,
          borderColor: isEmpty ? `${palette.borderInner}55` : palette.cardBorder,
          borderLeftColor: accentStrip,
          borderLeftWidth: compactLevel === 4 ? '3px' : '4px',
        }}
        className={`w-full h-full rounded-lg border flex items-center gap-2 overflow-hidden ${
          compactLevel === 4 ? 'px-2 py-0.5' : compactLevel === 3 ? 'px-2.5 py-1' : 'px-3 py-1.5'
        }`}
      >
        {showAncestorPhoto && (
          <div
            style={{ borderColor: palette.borderOuter }}
            className={`${thumbSizeClass} rounded-md border overflow-hidden shrink-0 bg-black shadow-sm`}
          >
            <img
              src={ancestorPhoto}
              alt={displayName}
              crossOrigin="anonymous"
              className="w-full h-full object-cover"
            />
          </div>
        )}
        <div className="flex-1 min-w-0 flex flex-col justify-center">
          <div className="flex items-center justify-between gap-1 min-w-0">
            <span
              style={{ color: palette.inkMuted }}
              className="text-[8px] font-mono font-bold uppercase tracking-wider truncate"
            >
              {roleTag}
            </span>
            {displayReg && (
              <span
                style={{ color: palette.accentText }}
                className="text-[8px] font-mono font-bold shrink-0"
              >
                {displayReg}
              </span>
            )}
          </div>
          <strong
            style={{ color: isEmpty ? palette.inkMuted : palette.inkPrimary }}
            className={`font-black uppercase leading-tight truncate block ${nameFontClass}`}
          >
            {displayName}
          </strong>
          {displayColor && compactLevel <= 3 && (
            <span
              style={{ color: palette.inkSecondary }}
              className="text-[8.5px] truncate block leading-tight mt-0.5"
            >
              {displayColor}
            </span>
          )}
        </div>
      </div>
    );
  };

  const g1Items: Array<{ node: PedigreeNode; role: string; side: 'sire' | 'dam' }> = [
    { node: pedigree.sire, role: 'PADRE / SIRE (G1)', side: 'sire' },
    { node: pedigree.dam, role: 'MADRE / DAM (G1)', side: 'dam' },
  ];

  const g2Items: Array<{ node: PedigreeNode; role: string; side: 'sire' | 'dam' }> = [
    { node: pedigree.sireSire, role: 'ABUELO PAT. (G2)', side: 'sire' },
    { node: pedigree.sireDam, role: 'ABUELA PAT. (G2)', side: 'dam' },
    { node: pedigree.damSire, role: 'ABUELO MAT. (G2)', side: 'sire' },
    { node: pedigree.damDam, role: 'ABUELA MAT. (G2)', side: 'dam' },
  ];

  const g3Items: Array<{ node: PedigreeNode; role: string; side: 'sire' | 'dam' }> = pedigree.g3
    .slice(0, 8)
    .map((n, idx) => ({
      node: n,
      role: idx % 2 === 0 ? `BISABUELO ${idx + 1} (G3)` : `BISABUELA ${idx + 1} (G3)`,
      side: idx % 2 === 0 ? 'sire' : 'dam',
    }));

  const g4Items: Array<{ node: PedigreeNode; role: string; side: 'sire' | 'dam' }> = pedigree.g4
    .slice(0, 16)
    .map((n, idx) => ({
      node: n,
      role: `G4-${idx + 1}`,
      side: idx % 2 === 0 ? 'sire' : 'dam',
    }));

  return (
    <div
      id={id}
      data-artboard-width={dims.width}
      data-artboard-height={dims.height}
      style={{
        width: `${dims.width}px`,
        height: `${dims.height}px`,
        backgroundColor: transparentLayer ? 'transparent' : palette.paperBgStart,
        color: palette.inkPrimary,
      }}
      className="relative overflow-hidden select-none flex flex-col justify-between"
    >
      {/* Metallic SVG or Uploaded Background */}
      {!transparentLayer && (
        backgroundUrl ? (
          <img
            src={backgroundUrl}
            alt="Fondo Genograma"
            crossOrigin="anonymous"
            className="absolute inset-0 w-full h-full object-cover pointer-events-none"
          />
        ) : (
          <>
            <TierBackdropSvg width={dims.width} height={dims.height} palette={palette} uid={`back-${id}-${tier}`} />
            <div className="absolute inset-0 flex items-center justify-center pointer-events-none opacity-[0.05]">
              <img src={logoUrl} alt="Watermark" crossOrigin="anonymous" className="w-[480px] h-[480px] object-contain rounded-full" />
            </div>
          </>
        )
      )}

      {/* Safe Print Interior */}
      <div
        className={`relative z-10 flex flex-col h-full justify-between ${
          isVert ? 'px-[68px] py-[64px]' : 'px-[72px] py-[56px]'
        }`}
      >
        {/* TOP HEADER BAR (Fixed Height Zone) */}
        <div
          style={{
            background: transparentLayer ? 'transparent' : `linear-gradient(135deg, ${palette.headerBgStart}, ${palette.headerBgEnd})`,
            borderColor: palette.borderAccent,
          }}
          className="rounded-2xl border-2 px-6 py-4 flex items-center justify-between gap-4 shrink-0 shadow-md"
        >
          <ArtboardField {...interaction} fieldKey="backLogoOffset" label="Logo Genograma" isImage className="shrink-0">
            <div className="w-[74px] h-[74px] rounded-full border-2 overflow-hidden bg-black" style={{ borderColor: palette.borderAccent }}>
              <img src={logoUrl} alt="INBR" crossOrigin="anonymous" className="w-full h-full object-cover" />
            </div>
          </ArtboardField>

          <ArtboardField {...interaction} fieldKey="backDogNameOffset" label="Título Genograma" className="flex-1 min-w-0">
            <span style={{ color: palette.headerSubtext }} className="block text-[10px] font-mono font-bold tracking-[0.25em] uppercase">
              GENOGRAMA GENEALÓGICO OFICIAL • {show4G ? '4 GENERACIONES' : '3 GENERACIONES CERTIFICADAS'}
            </span>
            <h2
              style={{
                fontFamily: "'Cinzel', Georgia, serif",
                color: palette.headerText,
                fontSize: `${offsets.backDogNameOffset?.fontSize || (isVert ? 28 : 26)}px`,
              }}
              className="font-black uppercase tracking-wider truncate leading-tight"
            >
              {headerBannerText}
            </h2>
            <div style={{ color: palette.headerSubtext }} className="text-[11px] font-mono truncate mt-0.5">
              REG: <strong style={{ color: palette.headerText }}>{valOrXXX(dog.regNumber)}</strong> • CHIP: {valOrXXX(dog.microchip)} • {valOrXXX(dog.breed)} • {valOrXXX(dog.color)}
            </div>
          </ArtboardField>

          {hasRealSpecimenPhoto(dog.imageUrl) && (
            <div
              style={{ borderColor: palette.borderAccent }}
              className="w-[74px] h-[74px] rounded-xl border-2 overflow-hidden shrink-0 bg-black shadow-md"
            >
              <img
                src={dog.imageUrl}
                alt={dog.name}
                crossOrigin="anonymous"
                className="w-full h-full object-cover"
              />
            </div>
          )}

          <div className="shrink-0 text-right">
            <span
              style={{ color: palette.headerText, borderColor: palette.borderAccent }}
              className="inline-block px-3 py-1 rounded-lg border text-[11px] font-mono font-black uppercase tracking-wider"
            >
              NIVEL {palette.shortLabel}
            </span>
            <span style={{ color: palette.headerSubtext }} className="block text-[10px] font-mono mt-1">
              DNA: {valOrXXX(dog.dna, 'XXX')}
            </span>
          </div>
        </div>

        {/* COLUMN HEADERS */}
        <div className={`grid ${show4G ? 'grid-cols-12' : 'grid-cols-9'} gap-3 pt-3 pb-1.5 shrink-0`}>
          <div className="col-span-3 text-center">
            <span style={{ color: palette.accentText, borderColor: palette.borderInner }} className="block border-b pb-1 text-[10px] font-mono font-black uppercase tracking-wider">
              GEN 1 • PADRES (2)
            </span>
          </div>
          <div className="col-span-3 text-center">
            <span style={{ color: palette.accentText, borderColor: palette.borderInner }} className="block border-b pb-1 text-[10px] font-mono font-black uppercase tracking-wider">
              GEN 2 • ABUELOS (4)
            </span>
          </div>
          <div className="col-span-3 text-center">
            <span style={{ color: palette.accentText, borderColor: palette.borderInner }} className="block border-b pb-1 text-[10px] font-mono font-black uppercase tracking-wider">
              GEN 3 • BISABUELOS (8)
            </span>
          </div>
          {show4G && (
            <div className="col-span-3 text-center">
              <span style={{ color: palette.accentText, borderColor: palette.borderInner }} className="block border-b pb-1 text-[10px] font-mono font-black uppercase tracking-wider">
                GEN 4 • TATARABUELOS (16)
              </span>
            </div>
          )}
        </div>

        {/* PEDIGREE TREE GRID — STRICT FRACTIONAL ROWS SO NOTHING EVER COLLIDES */}
        <div
          className={`flex-1 min-h-0 py-2 grid ${show4G ? 'grid-cols-12' : 'grid-cols-9'} gap-3 overflow-hidden`}
        >
          {/* GEN 1 (2 Equal Height Rows) */}
          <ArtboardField
            {...interaction}
            fieldKey="sireOffset"
            label="Gen 1 (Padres)"
            className="col-span-3 h-full grid grid-rows-2 gap-3"
          >
            {g1Items.map((item, idx) => (
              <div key={idx} className="h-full min-h-0">
                {renderAncestorBox(item.node, item.role, 1, item.side)}
              </div>
            ))}
          </ArtboardField>

          {/* GEN 2 (4 Equal Height Rows) */}
          <ArtboardField
            {...interaction}
            fieldKey="grandparentsOffset"
            label="Gen 2 (Abuelos)"
            className="col-span-3 h-full grid grid-rows-4 gap-2.5"
          >
            {g2Items.map((item, idx) => (
              <div key={idx} className="h-full min-h-0">
                {renderAncestorBox(item.node, item.role, 2, item.side)}
              </div>
            ))}
          </ArtboardField>

          {/* GEN 3 (8 Equal Height Rows) */}
          <ArtboardField
            {...interaction}
            fieldKey="g3Offset"
            label="Gen 3 (Bisabuelos)"
            className="col-span-3 h-full grid grid-rows-8 gap-1.5"
          >
            {g3Items.map((item, idx) => (
              <div key={idx} className="h-full min-h-0">
                {renderAncestorBox(item.node, item.role, 3, item.side)}
              </div>
            ))}
          </ArtboardField>

          {/* GEN 4 (16 Equal Height Rows when 4G enabled/populated) */}
          {show4G && (
            <ArtboardField
              {...interaction}
              fieldKey="g4Offset"
              label="Gen 4 (Tatarabuelos)"
              className="col-span-3 h-full grid gap-1"
              style={{ gridTemplateRows: 'repeat(16, minmax(0, 1fr))' }}
            >
              {g4Items.map((item, idx) => (
                <div key={idx} className="h-full min-h-0">
                  {renderAncestorBox(item.node, item.role, 4, item.side)}
                </div>
              ))}
            </ArtboardField>
          )}
        </div>

        {/* DEDICATED FOOTER (NEVER OVERLAPPED BY TREE) */}
        <div
          style={{ borderTop: `2px solid ${palette.borderInner}` }}
          className={`pt-4 flex items-center justify-between gap-6 shrink-0 ${
            isVert ? 'min-h-[175px]' : 'min-h-[145px]'
          }`}
        >
          {/* Left: Owner & Seal */}
          <div className="flex items-center gap-3 shrink-0">
            <MetallicSealSvg palette={palette} size={isVert ? 98 : 88} uid={`seal-b-${id}-${tier}`} />
            <div>
              <span style={{ color: palette.inkMuted }} className="block text-[9px] font-mono uppercase">
                PROPIETARIO REGISTRADO
              </span>
              <strong style={{ color: palette.inkPrimary }} className="block text-[13px] font-extrabold uppercase max-w-[240px] truncate">
                {valOrXXX(dog.owner)}
              </strong>
              <span style={{ color: palette.inkMuted }} className="block text-[10px] font-mono mt-0.5">
                Criador: {valOrXXX(dog.breeder)}
              </span>
            </div>
          </div>

          {/* Center: Signature + Legal */}
          <ArtboardField
            {...interaction}
            fieldKey="signaturesOffset"
            label="Firmas Autorizadas"
            className="flex-1 text-center px-3"
          >
            <div
              style={{
                fontFamily: "'Pinyon Script', 'Great Vibes', Georgia, cursive",
                color: palette.inkPrimary,
                fontSize: `${isVert ? 34 : 30}px`,
              }}
              className="leading-none"
            >
              Jonathan Garcia
            </div>
            <div style={{ borderTop: `1.5px solid ${palette.inkPrimary}` }} className="w-60 mx-auto mt-1 pt-1">
              <strong style={{ color: palette.inkPrimary }} className="block text-[11px] font-black uppercase">
                Jonathan Garcia • Presidente INBR
              </strong>
              <span style={{ color: palette.inkMuted }} className="block text-[8.5px] leading-tight mt-0.5">
                Certificado oficial emitido por International Breeds Registry (INBR). Validación digital mediante código QR.
              </span>
            </div>
          </ArtboardField>

          {/* Right: QR SCAN ME */}
          <ArtboardField {...interaction} fieldKey="backQrOffset" label="QR SCAN ME Genograma" isImage className="shrink-0">
            <div className="p-2 rounded-xl bg-white border-2 shadow-md" style={{ borderColor: palette.borderOuter }}>
              <PedigreeQrBadge dog={dog} size="sm" label="SCAN ME" />
            </div>
          </ArtboardField>
        </div>
      </div>
    </div>
  );
};

/* ============================================================================
   3. CREDENCIAL PVC OFICIAL (CREDENCIAL SASHA PERU — CON FOTO & QR SCAN ME)
   ============================================================================ */
export const PvcCredentialArtboard: React.FC<
  Omit<OfficialSheetProps, 'orientation' | 'pedigree'>
> = ({
  id,
  dog,
  tier,
  backgroundUrl,
  logoUrl = '/logo-inbr.jpg',
  transparentLayer = false,
  offsets,
  isEditMode = false,
  selectedField,
  onFieldPointerDown,
  onFieldResizeDown,
  onSelectField,
}) => {
  const palette = TIER_THEMES[tier];
  const interaction: ArtboardInteractionProps = {
    isEditMode,
    selectedField,
    offsets,
    onFieldPointerDown,
    onFieldResizeDown,
    onSelectField,
  };

  const countryLabel = valOrXXX(dog.country, 'PERU').toUpperCase();
  const cardTitle = `CREDENCIAL ${valOrXXX(dog.name)} ${countryLabel}`;
  const logoSize = offsets.pvcLogoOffset?.width || 72;
  const photoW = offsets.pvcPhotoOffset?.width || 226;

  return (
    <div
      id={id}
      data-artboard-width={PVC_ARTBOARD_DIMS.width}
      data-artboard-height={PVC_ARTBOARD_DIMS.height}
      style={{
        width: `${PVC_ARTBOARD_DIMS.width}px`,
        height: `${PVC_ARTBOARD_DIMS.height}px`,
        background: transparentLayer
          ? 'transparent'
          : `linear-gradient(135deg, ${palette.pvcBgStart} 0%, ${palette.pvcBgMid} 50%, ${palette.pvcBgEnd} 100%)`,
        borderColor: palette.pvcBorder,
        color: palette.pvcText,
      }}
      className="relative rounded-[28px] border-[4px] overflow-hidden select-none flex flex-col justify-between p-[34px] shadow-2xl"
    >
      {/* Background Image or Metallic Vector Security Pattern */}
      {!transparentLayer && (
        backgroundUrl ? (
          <img
            src={backgroundUrl}
            alt="Fondo Credencial PVC"
            crossOrigin="anonymous"
            className="absolute inset-0 w-full h-full object-cover pointer-events-none"
          />
        ) : (
          <svg
            viewBox={`0 0 ${PVC_ARTBOARD_DIMS.width} ${PVC_ARTBOARD_DIMS.height}`}
            className="absolute inset-0 w-full h-full pointer-events-none opacity-35"
            xmlns="http://www.w3.org/2000/svg"
          >
            <path
              d="M0,480 Q320,380 620,510 T1012,420 L1012,638 L0,638 Z"
              fill={palette.pvcBorder}
              opacity="0.18"
            />
            <circle cx="840" cy="140" r="240" fill="none" stroke={palette.pvcAccent} strokeWidth="1.5" opacity="0.25" />
            <circle cx="840" cy="140" r="190" fill="none" stroke={palette.pvcAccent} strokeWidth="1" strokeDasharray="6 4" opacity="0.25" />
          </svg>
        )
      )}

      {/* PVC Header */}
      <div
        className="relative z-10 flex items-center justify-between gap-4 pb-3"
        style={{ borderBottom: `2px solid ${palette.pvcBorder}` }}
      >
        <div className="flex items-center gap-3.5 min-w-0">
          <ArtboardField {...interaction} fieldKey="pvcLogoOffset" label="Logo PVC" isImage className="shrink-0">
            <div
              style={{
                width: `${logoSize}px`,
                height: `${logoSize}px`,
                borderColor: palette.pvcBorder,
              }}
              className="rounded-full border-2 overflow-hidden bg-black shadow-lg"
            >
              <img src={logoUrl} alt="INBR Logo" crossOrigin="anonymous" className="w-full h-full object-cover" />
            </div>
          </ArtboardField>
          <div className="min-w-0">
            <span style={{ color: palette.pvcAccent }} className="block text-[11px] font-mono font-bold tracking-[0.22em] uppercase">
              INTERNATIONAL BREEDS REGISTRY • ID OFICIAL
            </span>
            <h3
              style={{ fontFamily: "'Cinzel', Georgia, serif", color: palette.pvcText }}
              className="text-[24px] font-black tracking-wider uppercase truncate leading-tight"
            >
              {cardTitle}
            </h3>
          </div>
        </div>

        <div
          style={{
            borderColor: palette.pvcBorder,
            backgroundColor: 'rgba(0,0,0,0.45)',
            color: palette.pvcAccent,
          }}
          className="shrink-0 px-4 py-1.5 rounded-xl border-2 text-center"
        >
          <span className="block text-[9px] font-mono uppercase opacity-80">NIVEL</span>
          <strong className="text-[15px] font-black tracking-wider" style={{ fontFamily: "'Cinzel', Georgia, serif" }}>
            {palette.shortLabel}
          </strong>
        </div>
      </div>

      {/* PVC Body: Photo + Data + QR SCAN ME */}
      <div className="relative z-10 flex-1 grid grid-cols-12 gap-5 items-center py-3 min-h-0">
        {/* Left: Crisp Dog Photo (con foto) */}
        <div className="col-span-3 flex flex-col items-center justify-center">
          <ArtboardField {...interaction} fieldKey="pvcPhotoOffset" label="Foto PVC" isImage>
            <div
              style={{
                width: `${photoW}px`,
                height: `${Math.round(photoW * 1.18)}px`,
                borderColor: palette.pvcBorder,
              }}
              className="rounded-2xl border-[3px] overflow-hidden bg-black shadow-2xl"
            >
              <img src={dog.imageUrl} alt={dog.name} crossOrigin="anonymous" className="w-full h-full object-cover" />
            </div>
          </ArtboardField>
        </div>

        {/* Center: Specimen Metadata */}
        <div className="col-span-6 space-y-2.5 min-w-0">
          <ArtboardField {...interaction} fieldKey="pvcNameOffset" label="Nombre PVC">
            <span style={{ color: palette.pvcMuted }} className="block text-[10px] font-mono uppercase tracking-widest">
              EJEMPLAR REGISTRADO
            </span>
            <h4
              style={{
                fontFamily: "'Cinzel', Georgia, serif",
                color: palette.pvcAccent,
                fontSize: `${Math.max(offsets.pvcNameOffset?.fontSize || 28, 24)}px`,
              }}
              className="font-black uppercase tracking-wider truncate leading-none"
            >
              {valOrXXX(dog.name)}
            </h4>
          </ArtboardField>

          <div className="grid grid-cols-2 gap-x-4 gap-y-2 pt-1">
            <ArtboardField {...interaction} fieldKey="pvcRegOffset" label="Registro PVC">
              <span style={{ color: palette.pvcMuted }} className="block text-[9px] font-mono uppercase">N° REGISTRO</span>
              <strong style={{ color: palette.pvcAccent }} className="text-[16px] font-mono font-black block truncate">
                {valOrXXX(dog.regNumber)}
              </strong>
            </ArtboardField>

            <ArtboardField {...interaction} fieldKey="pvcChipOffset" label="Microchip PVC">
              <span style={{ color: palette.pvcMuted }} className="block text-[9px] font-mono uppercase">MICROCHIP</span>
              <strong style={{ color: palette.pvcText }} className="text-[14px] font-mono font-bold block truncate">
                {valOrXXX(dog.microchip)}
              </strong>
            </ArtboardField>

            <ArtboardField {...interaction} fieldKey="pvcBreedOffset" label="Raza PVC">
              <span style={{ color: palette.pvcMuted }} className="block text-[9px] font-mono uppercase">RAZA / SEXO</span>
              <strong style={{ color: palette.pvcText }} className="text-[14px] font-bold block truncate uppercase">
                {valOrXXX(dog.breed)} • {valOrXXX(dog.gender)}
              </strong>
            </ArtboardField>

            <ArtboardField {...interaction} fieldKey="pvcColorOffset" label="Color PVC">
              <span style={{ color: palette.pvcMuted }} className="block text-[9px] font-mono uppercase">COLOR</span>
              <strong style={{ color: palette.pvcText }} className="text-[14px] font-bold block truncate uppercase">
                {valOrXXX(dog.color)}
              </strong>
            </ArtboardField>

            <ArtboardField {...interaction} fieldKey="pvcDobOffset" label="Nacimiento PVC">
              <span style={{ color: palette.pvcMuted }} className="block text-[9px] font-mono uppercase">NACIMIENTO</span>
              <strong style={{ color: palette.pvcText }} className="text-[14px] font-mono font-bold block truncate">
                {valOrXXX(dog.dob)}
              </strong>
            </ArtboardField>

            <ArtboardField {...interaction} fieldKey="pvcDnaOffset" label="DNA PVC">
              <span style={{ color: palette.pvcMuted }} className="block text-[9px] font-mono uppercase">DNA / CRIADOR</span>
              <strong style={{ color: palette.pvcText }} className="text-[13px] font-mono font-bold block truncate uppercase">
                DNA: {valOrXXX(dog.dna, 'XXX')} • {valOrXXX(dog.breeder)}
              </strong>
            </ArtboardField>
          </div>

          <ArtboardField {...interaction} fieldKey="pvcOwnerOffset" label="Propietario PVC" className="pt-1 border-t border-white/15">
            <span style={{ color: palette.pvcMuted }} className="block text-[9px] font-mono uppercase">PROPIETARIO / OWNER</span>
            <strong style={{ color: palette.pvcText }} className="text-[14px] font-extrabold uppercase block truncate">
              {valOrXXX(dog.owner)}
            </strong>
          </ArtboardField>
        </div>

        {/* Right: QR SCAN ME + Seal */}
        <div className="col-span-3 flex flex-col items-center justify-center gap-3">
          <ArtboardField {...interaction} fieldKey="pvcQrOffset" label="QR PVC SCAN ME" isImage>
            <div className="p-2.5 rounded-2xl bg-white border-2 shadow-xl" style={{ borderColor: palette.pvcBorder }}>
              <PedigreeQrBadge dog={dog} size="md" label="SCAN ME" />
            </div>
          </ArtboardField>
          <div className="text-center">
            <span
              style={{
                fontFamily: "'Pinyon Script', Georgia, cursive",
                color: palette.pvcAccent,
              }}
              className="text-[22px] block leading-none"
            >
              Jonathan Garcia
            </span>
            <span style={{ color: palette.pvcMuted }} className="text-[9px] font-mono uppercase block">
              Presidente INBR
            </span>
          </div>
        </div>
      </div>

      {/* PVC Footer */}
      <div
        className="relative z-10 flex items-center justify-between pt-2 text-[11px] font-mono"
        style={{ borderTop: `1.5px solid ${palette.pvcBorder}`, color: palette.pvcMuted }}
      >
        <span>PADRE: {valOrXXX(dog.sire)} • MADRE: {valOrXXX(dog.dam)}</span>
        <span style={{ color: palette.pvcAccent }} className="font-bold">
          VALIDACIÓN DIGITAL OFICIAL INBR
        </span>
      </div>
    </div>
  );
};

/* ============================================================================
   4. ACTA DE CAMADA OFICIAL (MANTIENE SOPORTE CON NIVEL ORO/PLATA/BRONCE)
   ============================================================================ */
export const LitterCertificateArtboard: React.FC<OfficialSheetProps> = ({
  id,
  dog,
  tier,
  orientation,
  backgroundUrl,
  logoUrl = '/logo-inbr.jpg',
  transparentLayer = false,
  offsets,
  isEditMode = false,
  selectedField,
  onFieldPointerDown,
  onFieldResizeDown,
  onSelectField,
}) => {
  const palette = TIER_THEMES[tier];
  const dims = getCertArtboardDims(orientation);
  const isVert = orientation === 'vertical';
  const interaction: ArtboardInteractionProps = {
    isEditMode,
    selectedField,
    offsets,
    onFieldPointerDown,
    onFieldResizeDown,
    onSelectField,
  };

  const puppiesList = Array.from({ length: 6 }).map((_, i) => ({
    num: `0${i + 1}`,
    name: i === 0 ? valOrXXX(dog.name) : `CACHORRO ${valOrXXX(dog.name).slice(0, 8)} #${i + 1}`,
    gender: i % 2 === 0 ? 'Macho' : 'Hembra',
    color: valOrXXX(dog.color),
    reg: `${valOrXXX(dog.regNumber, 'CA100')}-P${i + 1}`,
  }));

  return (
    <div
      id={id}
      data-artboard-width={dims.width}
      data-artboard-height={dims.height}
      style={{
        width: `${dims.width}px`,
        height: `${dims.height}px`,
        backgroundColor: transparentLayer ? 'transparent' : palette.paperBgStart,
        color: palette.inkPrimary,
      }}
      className="relative overflow-hidden select-none flex flex-col justify-between"
    >
      {!transparentLayer && (
        backgroundUrl ? (
          <img src={backgroundUrl} alt="Fondo Camada" crossOrigin="anonymous" className="absolute inset-0 w-full h-full object-cover pointer-events-none" />
        ) : (
          <TierBackdropSvg width={dims.width} height={dims.height} palette={palette} uid={`litter-${id}-${tier}`} />
        )
      )}

      <div className={`relative z-10 flex flex-col justify-between h-full ${isVert ? 'px-[76px] py-[70px]' : 'px-[80px] py-[62px]'}`}>
        <div className="flex items-center justify-between pb-4" style={{ borderBottom: `2px solid ${palette.borderInner}` }}>
          <ArtboardField {...interaction} fieldKey="litterLogoOffset" label="Logo Camada" isImage>
            <div className="w-[90px] h-[90px] rounded-full border-2 overflow-hidden bg-black" style={{ borderColor: palette.borderOuter }}>
              <img src={logoUrl} alt="INBR" crossOrigin="anonymous" className="w-full h-full object-cover" />
            </div>
          </ArtboardField>
          <ArtboardField {...interaction} fieldKey="litterTitleOffset" label="Título Camada" className="flex-1 text-center px-4">
            <span style={{ color: palette.accentText }} className="block text-[11px] font-mono font-bold uppercase tracking-[0.25em]">
              INTERNATIONAL BREEDS REGISTRY
            </span>
            <h2 style={{ fontFamily: "'Cinzel', Georgia, serif", color: palette.inkPrimary }} className="text-[30px] font-black uppercase tracking-wider">
              CERTIFICADO OFICIAL DE CAMADA
            </h2>
          </ArtboardField>
          <span
            style={{ backgroundColor: palette.headerBgStart, color: palette.headerText, borderColor: palette.borderAccent }}
            className="px-4 py-2 rounded-xl border-2 text-[13px] font-mono font-black"
          >
            NIVEL {palette.shortLabel}
          </span>
        </div>

        <div className="grid grid-cols-2 gap-4 my-4">
          <ArtboardField {...interaction} fieldKey="litterFatherOffset" label="Padre Camada" className="p-4 rounded-xl border-2" style={{ backgroundColor: palette.cardBg, borderColor: palette.cardBorder }}>
            <span style={{ color: palette.accentText }} className="block text-[10px] font-mono font-bold uppercase">PADRE / SIRE</span>
            <strong className="text-[18px] font-black uppercase block">{valOrXXX(dog.sire)}</strong>
            <span style={{ color: palette.inkMuted }} className="text-[11px] font-mono">REG: {valOrXXX(dog.sireReg)}</span>
          </ArtboardField>
          <ArtboardField {...interaction} fieldKey="litterMotherOffset" label="Madre Camada" className="p-4 rounded-xl border-2" style={{ backgroundColor: palette.cardBg, borderColor: palette.cardBorder }}>
            <span style={{ color: palette.accentText }} className="block text-[10px] font-mono font-bold uppercase">MADRE / DAM</span>
            <strong className="text-[18px] font-black uppercase block">{valOrXXX(dog.dam)}</strong>
            <span style={{ color: palette.inkMuted }} className="text-[11px] font-mono">REG: {valOrXXX(dog.damReg)}</span>
          </ArtboardField>
          <ArtboardField {...interaction} fieldKey="litterBreederOffset" label="Criador Camada" className="p-3 rounded-xl border" style={{ backgroundColor: palette.cardBg, borderColor: palette.cardBorder }}>
            <span style={{ color: palette.inkMuted }} className="block text-[10px] font-mono uppercase">CRIADOR / PROPIETARIO</span>
            <strong className="text-[15px] font-bold uppercase">{valOrXXX(dog.breeder)} • {valOrXXX(dog.owner)}</strong>
          </ArtboardField>
          <ArtboardField {...interaction} fieldKey="litterDobOffset" label="Fecha y Raza Camada" className="p-3 rounded-xl border" style={{ backgroundColor: palette.cardBg, borderColor: palette.cardBorder }}>
            <span style={{ color: palette.inkMuted }} className="block text-[10px] font-mono uppercase">RAZA & FECHA NAC.</span>
            <strong className="text-[15px] font-bold uppercase">{valOrXXX(dog.breed)} • {valOrXXX(dog.dob)}</strong>
          </ArtboardField>
        </div>

        <ArtboardField {...interaction} fieldKey="litterPuppiesOffset" label="Tabla Cachorros" className="flex-1 rounded-2xl border-2 overflow-hidden" style={{ backgroundColor: palette.cardBg, borderColor: palette.cardBorder }}>
          <div style={{ backgroundColor: palette.headerBgStart, color: palette.headerText }} className="px-4 py-2 text-[11px] font-mono font-black uppercase grid grid-cols-12">
            <span className="col-span-1">#</span>
            <span className="col-span-5">EJEMPLAR / CACHORRO</span>
            <span className="col-span-2">SEXO</span>
            <span className="col-span-2">COLOR</span>
            <span className="col-span-2 text-right">FOLIO</span>
          </div>
          <div className="divide-y" style={{ borderColor: `${palette.borderInner}40` }}>
            {puppiesList.map((p) => (
              <div key={p.num} className="px-4 py-3 text-[13px] grid grid-cols-12 items-center">
                <span className="col-span-1 font-mono font-bold">{p.num}</span>
                <strong className="col-span-5 uppercase truncate">{p.name}</strong>
                <span className="col-span-2">{p.gender}</span>
                <span className="col-span-2 truncate">{p.color}</span>
                <span className="col-span-2 text-right font-mono font-bold" style={{ color: palette.accentText }}>{p.reg}</span>
              </div>
            ))}
          </div>
        </ArtboardField>

        <div className="pt-4 mt-4 flex items-center justify-between" style={{ borderTop: `2px solid ${palette.borderInner}` }}>
          <MetallicSealSvg palette={palette} size={96} uid={`seal-l-${id}-${tier}`} />
          <ArtboardField {...interaction} fieldKey="litterSignaturesOffset" label="Firma Camada" className="text-center">
            <div style={{ fontFamily: "'Pinyon Script', Georgia, cursive", fontSize: '34px' }} className="leading-none">
              Jonathan Garcia
            </div>
            <div style={{ borderTop: `1.5px solid ${palette.inkPrimary}` }} className="w-60 mx-auto pt-1 text-[11px] font-bold uppercase">
              Jonathan Garcia • Presidente INBR
            </div>
          </ArtboardField>
          <ArtboardField {...interaction} fieldKey="litterQrOffset" label="QR Camada" isImage>
            <div className="p-2 rounded-xl bg-white border-2" style={{ borderColor: palette.borderOuter }}>
              <PedigreeQrBadge dog={dog} size="sm" label="SCAN ME" />
            </div>
          </ArtboardField>
        </div>
      </div>
    </div>
  );
};

/* ============================================================================
   5. APLICACIÓN PARA EL PERMANENTE — EXACT MATCH TO USER'S REFERENCE PDF
   (Double metallic border, geometric black/metallic corner ribbons, shaded
    tan/metallic Puppy box, Seller / Buyer / Payment / Destinatario blocks)
   ============================================================================ */
export const PermanenteApplicationArtboard: React.FC<OfficialSheetProps> = ({
  id,
  dog,
  pedigree,
  tier,
  orientation = 'vertical',
  backgroundUrl,
  logoUrl = '/logo-inbr.jpg',
  transparentLayer = false,
  offsets,
  isEditMode = false,
  selectedField,
  onFieldPointerDown,
  onFieldResizeDown,
  onSelectField,
  applicationOverride,
}) => {
  const palette = TIER_THEMES[tier];
  const dims = getCertArtboardDims(orientation);
  const interaction: ArtboardInteractionProps = {
    isEditMode,
    selectedField,
    offsets,
    onFieldPointerDown,
    onFieldResizeDown,
    onSelectField,
  };

  const accentHex =
    tier === 'ORO' ? '#C59B27' : tier === 'PLATA' ? '#94A3B8' : '#B87333';
  const boxFill =
    tier === 'ORO' ? '#CBB26A' : tier === 'PLATA' ? '#D6DEE8' : '#D6A684';
  const darkCorner = '#0B121E';

  const sireName = pedigree?.sire?.name && pedigree.sire.name !== 'SIN REGISTRO' ? pedigree.sire.name : valOrXXX(dog.sire);
  const sireReg = pedigree?.sire?.regNumber && pedigree.sire.regNumber !== '—' ? pedigree.sire.regNumber : valOrXXX(dog.sireReg);
  const damName = pedigree?.dam?.name && pedigree.dam.name !== 'SIN REGISTRO' ? pedigree.dam.name : valOrXXX(dog.dam);
  const damReg = pedigree?.dam?.regNumber && pedigree.dam.regNumber !== '—' ? pedigree.dam.regNumber : valOrXXX(dog.damReg);

  const todayFormatted =
    applicationOverride?.issuedDate ||
    new Date().toLocaleDateString('es-MX', {
      day: '2-digit',
      month: '2-digit',
      year: 'numeric',
    });

  const sellerLineText = [
    applicationOverride?.sellerName,
    applicationOverride?.sellerSignature && applicationOverride.sellerSignature !== applicationOverride.sellerName
      ? `(Firma: ${applicationOverride.sellerSignature})`
      : '',
  ]
    .filter(Boolean)
    .join(' — ');

  const puppyRegDisplay = applicationOverride?.puppyNumberLabel || valOrXXX(dog.regNumber);
  const puppyPhotoSrc = applicationOverride?.puppyPhotoUrl || (dog.imageUrl && !dog.imageUrl.includes('default-dog') ? dog.imageUrl : '');
  const destinatarioTitle = applicationOverride?.destinatarioName || applicationOverride?.newOwnerName || valOrXXX(dog.owner);
  const destinatarioSub =
    applicationOverride?.destinatarioSub ||
    `${valOrXXX(dog.country, 'MÉXICO / INTERNACIONAL')} • ${valOrXXX(dog.breeder)}`;

  const blankLine = (label: string, val?: string, minLineWidthClass = 'flex-1') => (
    <div className="flex items-end gap-2 text-[14px] leading-none">
      <span className="font-sans font-semibold text-black whitespace-nowrap uppercase">{label}</span>
      <div className={`${minLineWidthClass} border-b-[1.5px] border-neutral-800 pb-0.5 text-center font-bold uppercase text-black min-h-[18px]`}>
        {val || ''}
      </div>
    </div>
  );

  return (
    <div
      id={id}
      data-artboard-width={dims.width}
      data-artboard-height={dims.height}
      style={{
        width: `${dims.width}px`,
        height: `${dims.height}px`,
        backgroundColor: transparentLayer ? 'transparent' : '#FFFFFF',
        color: '#111111',
      }}
      className="relative overflow-hidden select-none flex flex-col justify-between"
    >
      {/* Background: Custom Upload or Exact Geometric Corner Ribbons + Double Gold Frame */}
      {!transparentLayer && (
        backgroundUrl ? (
          <img
            src={backgroundUrl}
            alt="Fondo Permanente"
            crossOrigin="anonymous"
            className="absolute inset-0 w-full h-full object-cover pointer-events-none"
          />
        ) : (
          <svg
            viewBox={`0 0 ${dims.width} ${dims.height}`}
            width={dims.width}
            height={dims.height}
            className="absolute inset-0 w-full h-full pointer-events-none select-none"
            xmlns="http://www.w3.org/2000/svg"
          >
            <rect x="0" y="0" width={dims.width} height={dims.height} fill="#FFFFFF" />

            {/* Top-left geometric diagonal dark navy & metallic stripes */}
            <polygon points={`0,0 ${dims.width * 0.43},0 0,${dims.height * 0.25}`} fill={darkCorner} />
            <polygon points={`0,${dims.height * 0.165} ${dims.width * 0.285},0 ${dims.width * 0.34},0 0,${dims.height * 0.20}`} fill={accentHex} />
            <polygon points={`0,${dims.height * 0.21} ${dims.width * 0.36},0 ${dims.width * 0.38},0 0,${dims.height * 0.222}`} fill="#FFFFFF" opacity="0.92" />

            {/* Bottom-right geometric diagonal dark navy & metallic stripes */}
            <polygon
              points={`${dims.width},${dims.height} ${dims.width * 0.56},${dims.height} ${dims.width},${dims.height * 0.72}`}
              fill={darkCorner}
            />
            <polygon
              points={`${dims.width},${dims.height * 0.78} ${dims.width * 0.65},${dims.height} ${dims.width * 0.70},${dims.height} ${dims.width},${dims.height * 0.815}`}
              fill={accentHex}
            />
            <polygon
              points={`${dims.width},${dims.height * 0.75} ${dims.width * 0.615},${dims.height} ${dims.width * 0.635},${dims.height} ${dims.width},${dims.height * 0.765}`}
              fill="#FFFFFF"
              opacity="0.92"
            />

            {/* Double Gold Rectangular Framing */}
            <rect
              x="60"
              y="72"
              width={dims.width - 120}
              height={dims.height - 144}
              fill="rgba(255,255,255,0.96)"
              stroke={accentHex}
              strokeWidth="4"
            />
            <rect
              x="82"
              y="92"
              width={dims.width - 164}
              height={dims.height - 184}
              fill="none"
              stroke={accentHex}
              strokeWidth="1.5"
            />
          </svg>
        )
      )}

      {/* Main Content Inside Inner Border */}
      <div className="relative z-10 flex flex-col justify-between h-full px-[102px] py-[106px]">
        {/* TOP HEADER: Logo Crest + Official Headings + Optional Puppy Anti-Fraud Photo */}
        <div className="flex items-start gap-5 pb-3">
          <ArtboardField {...interaction} fieldKey="logoOffset" label="Sello INBR" isImage className="ml-6 shrink-0">
            <div className="w-[104px] h-[104px] rounded-full border-2 overflow-hidden bg-black shadow-md" style={{ borderColor: accentHex }}>
              <img src={logoUrl} alt="INBR Logo" crossOrigin="anonymous" className="w-full h-full object-cover" />
            </div>
          </ArtboardField>

          <ArtboardField {...interaction} fieldKey="headerTitleOffset" label="Encabezado Permanente" className="flex-1 text-center pt-1">
            <h1 className="text-[19px] font-black tracking-wide text-black uppercase">
              INTERNATIONAL BREEDS REGISTRY®
            </h1>
            <div className="text-[16px] font-black tracking-wider text-black uppercase mt-0.5">
              THE NEW ERA IS HERE
            </div>
            <h2 className="text-[18px] font-black tracking-wide text-black uppercase mt-5">
              APLICACIÓN PARA EL PERMANENTE
            </h2>
          </ArtboardField>

          {puppyPhotoSrc ? (
            <div className="shrink-0 flex flex-col items-center gap-1 pr-2">
              <div
                className="w-[104px] h-[104px] rounded-lg border-2 overflow-hidden bg-neutral-100 shadow-sm"
                style={{ borderColor: accentHex }}
              >
                <img
                  src={puppyPhotoSrc}
                  alt="Foto del cachorro"
                  crossOrigin="anonymous"
                  className="w-full h-full object-cover"
                />
              </div>
              <span className="text-[9px] font-mono font-bold uppercase text-neutral-700 tracking-wider">
                FOTO ANTI-FRAUDE
              </span>
            </div>
          ) : (
            <div className="w-[48px] shrink-0" />
          )}
        </div>

        {/* FORM SECTIONS */}
        <div className="flex-1 flex flex-col justify-between py-2 space-y-4">
          {/* VENDEDOR */}
          <div className="space-y-3">
            <h3 className="text-[15px] font-black uppercase text-black">VENDEDOR</h3>
            {blankLine('NOMBRE Y FIRMA DEL VENDEDOR', sellerLineText)}
          </div>

          {/* INFORMACIÓN DEL NUEVO REGISTRANTE */}
          <div className="space-y-3.5">
            <h3 className="text-[15px] font-black uppercase text-black">INFORMACIÓN DEL NUEVO REGISTRANTE</h3>
            {blankLine('NOMBRE Y FIRMA REQUERIDAS', applicationOverride?.newOwnerName)}
            <div className="grid grid-cols-12 gap-4">
              <div className="col-span-9">{blankLine('DIRECCIÓN', applicationOverride?.newOwnerAddress)}</div>
              <div className="col-span-3">{blankLine('C.P.', applicationOverride?.newOwnerZip)}</div>
            </div>
            <div className="grid grid-cols-12 gap-4">
              <div className="col-span-6">{blankLine('CIUDAD', applicationOverride?.newOwnerCity)}</div>
              <div className="col-span-6">{blankLine('ESTADO/PROVINCIA', applicationOverride?.newOwnerState)}</div>
            </div>
            <div className="grid grid-cols-12 gap-4">
              <div className="col-span-6">{blankLine('E-MAIL', applicationOverride?.newOwnerEmail)}</div>
              <div className="col-span-6">{blankLine('TELÉFONO', applicationOverride?.newOwnerPhone)}</div>
            </div>
          </div>

          {/* NOTICE BANNER */}
          <div className="text-center py-2">
            <p style={{ color: '#847427' }} className="text-[19px] font-black uppercase leading-snug tracking-wide">
              ÉSTA APLICACIÓN DEBE SER REGRESADA A LAS OFICINAS DE INBR® PARA SU
              <br />
              PROCESO DE PERMANENTE
            </p>
          </div>

          {/* INFORMACIÓN DEL EJEMPLAR */}
          <div className="space-y-3">
            <h3 className="text-[15px] font-black uppercase text-black">INFORMACIÓN DEL EJEMPLAR</h3>
            <div className="grid grid-cols-12 gap-4">
              <div className="col-span-6">{blankLine('NOMBRE', valOrXXX(dog.name, ''))}</div>
              <div className="col-span-6">{blankLine('RAZA', valOrXXX(dog.breed, ''))}</div>
            </div>
            <div className="grid grid-cols-12 gap-4">
              <div className="col-span-6">{blankLine('COLOR', valOrXXX(dog.color, ''))}</div>
              <div className="col-span-6">{blankLine('SEXO', valOrXXX(dog.gender, ''))}</div>
            </div>
          </div>

          {/* HIGHLIGHTED METALLIC TAN/GOLD PUPPY SUMMARY BOX */}
          <ArtboardField
            {...interaction}
            fieldKey="dogNameOffset"
            label="Cuadro Datos del Ejemplar"
            className="px-4 py-3 border border-black space-y-2.5"
            style={{ backgroundColor: boxFill }}
          >
            <div className="flex items-end gap-3 text-[13px] font-black uppercase">
              <span>PUPPY&apos;S INBR REGISTRATION NUMBER</span>
              <span className="w-[240px] border-b border-black pb-0.5 text-center font-mono text-[15px]">
                {puppyRegDisplay}
              </span>
              <span>.</span>
              <span>BIRTHDATE</span>
              <span className="flex-1 border-b border-black pb-0.5 text-center font-mono text-[15px]">
                {valOrXXX(dog.dob)}
              </span>
            </div>

            <div className="flex items-end gap-4 text-[13px] font-black uppercase">
              <span>SEX</span>
              <span className="w-[155px] border-b border-black pb-0.5 text-center text-[15px]">
                {valOrXXX(dog.gender)}
              </span>
              <span>COLOR</span>
              <span className="flex-1 border-b border-black pb-0.5 text-center text-[15px]">
                {valOrXXX(dog.color)}
              </span>
              {(applicationOverride?.microchip || dog.microchip) && (
                <>
                  <span>CHIP</span>
                  <span className="w-[185px] border-b border-black pb-0.5 text-center font-mono text-[13px]">
                    {applicationOverride?.microchip || dog.microchip}
                  </span>
                </>
              )}
            </div>

            <div className="flex items-end gap-3 text-[13px] font-black uppercase">
              <span>SIRE&apos;S NAME</span>
              <span className="flex-1 border-b border-black pb-0.5 text-center text-[15px]">
                {sireName}
              </span>
              <span>INBR REGISTRATION #</span>
              <span className="w-[220px] border-b border-black pb-0.5 text-center font-mono text-[15px]">
                {sireReg}
              </span>
            </div>

            <div className="flex items-end gap-3 text-[13px] font-black uppercase">
              <span>DAM&apos;S NAME</span>
              <span className="flex-1 border-b border-black pb-0.5 text-center text-[15px]">
                {damName}
              </span>
              <span>INBR REGISTRATION #</span>
              <span className="w-[220px] border-b border-black pb-0.5 text-center font-mono text-[15px]">
                {damReg}
              </span>
            </div>
          </ArtboardField>

          {/* INFORMACIÓN DE PAGO */}
          <div className="space-y-3 pt-1">
            <h3 className="text-[15px] font-black uppercase text-black">INFORMACIÓN DE PAGO</h3>
            {blankLine('NOMBRE DEL TITULAR DE LA TARJETA / COMPROBANTE')}
            <div className="grid grid-cols-12 gap-4">
              <div className="col-span-9">{blankLine('DIRECCIÓN')}</div>
              <div className="col-span-3">{blankLine('C.P.')}</div>
            </div>
            <div className="grid grid-cols-12 gap-4">
              <div className="col-span-6">{blankLine('CIUDAD')}</div>
              <div className="col-span-6">{blankLine('ESTADO/PROVINCIA')}</div>
            </div>
            <div className="grid grid-cols-12 gap-4">
              <div className="col-span-6">{blankLine('E-MAIL')}</div>
              <div className="col-span-6">{blankLine('TELÉFONO')}</div>
            </div>
            <div className="grid grid-cols-12 gap-4">
              <div className="col-span-6">{blankLine('NÚMERO DE TARJETA / REFERENCIA DE DEPÓSITO')}</div>
              <div className="col-span-6">{blankLine('FECHA DE VENCIMIENTO')}</div>
            </div>
            <div className="grid grid-cols-12 gap-4">
              <div className="col-span-6">{blankLine('FIRMA DEL COMPRADOR')}</div>
              <div className="col-span-6">{blankLine('CVV / MONTO PAGADO')}</div>
            </div>
          </div>
        </div>

        {/* BOTTOM FOOTER: Expedición + Oficina + Destinatario */}
        <div className="pt-4 space-y-4">
          <div className="grid grid-cols-12 gap-6 items-start">
            <div className="col-span-6 space-y-6">
              <div className="flex items-end gap-3 text-[15px]">
                <span className="font-black uppercase text-black">FECHA DE EXPEDICIÓN</span>
                <span className="flex-1 border-b-[1.5px] border-black pb-0.5 text-center font-mono font-bold text-black">
                  {todayFormatted}
                </span>
              </div>
              <p className="text-[10.5px] font-semibold text-black leading-snug">
                AV. NOPALTEPEC 301, COLINAS DEL LAGO, CUAUTITLAN IZCALLI, EDO. MEX. 54744 PHONE 529984996316. inbr.oficial@gmail.com
              </p>
            </div>

            <div className="col-span-6 pl-4 space-y-1">
              <span className="block text-[15px] font-black uppercase text-black">DESTINATARIO</span>
              <strong className="block text-[16px] font-black uppercase text-black leading-tight">
                {destinatarioTitle}
              </strong>
              <span className="block text-[13px] font-semibold uppercase text-neutral-800">
                {destinatarioSub}
              </span>
            </div>
          </div>

          <p style={{ color: '#A38C45' }} className="text-[9.5px] font-semibold uppercase leading-tight pt-1">
            “INBR GLOBAL PEDIGREE SERVICES” • REGISTRO GENEALÓGICO OFICIAL EMITIDO CON VALIDEZ INTERNACIONAL Y CONTROL DIRECTO EN EL LIBRO MATRIZ INBR® • NIVEL {palette.shortLabel}
          </p>
        </div>
      </div>
    </div>
  );
};
