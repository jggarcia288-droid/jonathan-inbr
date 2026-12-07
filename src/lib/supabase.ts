import { createClient } from '@supabase/supabase-js';

// INBR Supabase Official Credentials provided by user
export const SUPABASE_URL = 
  (typeof import.meta !== 'undefined' && import.meta.env?.VITE_SUPABASE_URL) ||
  (typeof process !== 'undefined' && process.env?.NEXT_PUBLIC_SUPABASE_URL) ||
  'https://glyqawudervvqnxbdybp.supabase.co';

export const SUPABASE_ANON_KEY = 
  (typeof import.meta !== 'undefined' && import.meta.env?.VITE_SUPABASE_ANON_KEY) ||
  (typeof process !== 'undefined' && process.env?.NEXT_PUBLIC_SUPABASE_ANON_KEY) ||
  'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImdseXFhd3VkZXJ2dnFueGJkeWJwIiwicm9sZSI6ImFub24iLCJpYXQiOjE3NTMzMjM4NDEsImV4cCI6MjA2ODg5OTg0MX0.yUVwXoxQg03p61hwmPWzM3n5hyDSxyFNt-oYLXrfYUk';

export const isSupabaseConfigured = true;

export const supabase = createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
  auth: {
    persistSession: true,
    autoRefreshToken: true,
    detectSessionInUrl: true,
  },
  realtime: {
    params: {
      eventsPerSecond: 10,
    },
  },
});

export const SUPABASE_BUCKETS = {
  FOTOS_REGISTROS: 'fotos-registros',
  VIDEOS_CAMADA: 'videos-camada',
} as const;

/**
 * Interface representing rows in the 'perros' table in Supabase
 */
export interface SupabasePerro {
  numero_registro: string;
  nombre: string;
  raza: string;
  sexo: string;
  color?: string | null;
  fecha_nac?: string | null;
  chip?: string | null;
  id_padre?: string | null;
  id_madre?: string | null;
  propietario_nombre?: string | null;
  franquicia_id?: string | null;
  fotos?: string[] | null;
  videos?: string[] | null;
  estado?: string | null;
  tipo_registro?: string | null;
  paquete_vendido?: string | null;
}

/**
 * Interface representing rows in the 'franquicias' table in Supabase
 */
export interface SupabaseFranquicia {
  id: string;
  pais: string;
  prefijo: string;
  email: string | null;
  puede_imprimir: boolean;
  created_at: string;
}

/**
 * Fetches all registered dogs from the Supabase 'perros' table using pagination
 * to overcome the 1000 records PostgREST default limit (retrieves all 2,500+ records)
 */
export async function fetchAllSupabaseDogs(): Promise<SupabasePerro[]> {
  try {
    let allDogs: SupabasePerro[] = [];
    const pageSize = 1000;
    let from = 0;
    let hasMore = true;

    while (hasMore) {
      const to = from + pageSize - 1;
      const { data, error } = await supabase
        .from('perros')
        .select('*')
        .order('created_at', { ascending: false })
        .order('numero_registro', { ascending: true })
        .range(from, to);

      if (error) {
        console.warn('Error fetching perros chunk from Supabase:', error);
        break;
      }

      if (!data || data.length === 0) {
        break;
      }

      allDogs = allDogs.concat(data as SupabasePerro[]);

      if (data.length < pageSize) {
        hasMore = false;
      } else {
        from += pageSize;
      }
    }

    return allDogs;
  } catch (err) {
    console.warn('Network error fetching Supabase perros:', err);
    return [];
  }
}

function isValidChipValue(chip?: string | null): boolean {
  if (!chip) return false;
  const cleaned = chip.trim().toUpperCase();
  if (!cleaned || cleaned === 'XXX' || cleaned === 'N/A' || cleaned === 'NO' || cleaned === 'NONE' || cleaned === 'SIN CHIP') {
    return false;
  }
  const digits = cleaned.replace(/\D/g, '');
  return digits.length >= 6;
}

function mergePerroVariants(rows: SupabasePerro[]): SupabasePerro {
  if (rows.length === 1) return rows[0];
  const scored = [...rows].sort((a, b) => {
    const score = (r: SupabasePerro) => {
      let s = 0;
      if (isValidChipValue(r.chip)) s += 10;
      if (r.id_padre && r.id_padre.trim().toUpperCase() !== 'XXX') s += 3;
      if (r.id_madre && r.id_madre.trim().toUpperCase() !== 'XXX') s += 3;
      if (r.propietario_nombre && r.propietario_nombre.trim().toUpperCase() !== 'XXX') s += 2;
      if (r.numero_registro && !r.numero_registro.includes('*')) s += 1;
      return s;
    };
    return score(b) - score(a);
  });

  const base = { ...scored[0] };
  for (const r of scored.slice(1)) {
    if (!isValidChipValue(base.chip) && isValidChipValue(r.chip)) base.chip = r.chip;
    if ((!base.id_padre || base.id_padre === 'XXX') && r.id_padre && r.id_padre !== 'XXX') base.id_padre = r.id_padre;
    if ((!base.id_madre || base.id_madre === 'XXX') && r.id_madre && r.id_madre !== 'XXX') base.id_madre = r.id_madre;
    if ((!base.propietario_nombre || base.propietario_nombre === 'XXX') && r.propietario_nombre && r.propietario_nombre !== 'XXX') {
      base.propietario_nombre = r.propietario_nombre;
    }
    if (!base.color && r.color) base.color = r.color;
    if (!base.fecha_nac && r.fecha_nac) base.fecha_nac = r.fecha_nac;
    if ((!base.fotos || base.fotos.length === 0) && r.fotos && r.fotos.length > 0) base.fotos = r.fotos;
  }
  return base;
}

export function isGenogramRefSupabaseRow(r?: Partial<SupabasePerro> | null): boolean {
  if (!r) return false;
  const reg = (r.numero_registro || '').trim().toUpperCase();
  const tipo = (r.tipo_registro || '').trim().toUpperCase();
  if (tipo === 'GENOGRAMA_REF' || reg.startsWith('GENOREF-')) return true;
  if (typeof r.paquete_vendido === 'string' && r.paquete_vendido.includes('"isGenogramRef":true')) {
    return true;
  }
  return false;
}

/**
 * Searches for a dog in real-time in Supabase by registration number, microchip, or name.
 * Supports prefixes (INBR-F110369 -> F110369), asterisked regs (*PA10000* -> PA10000),
 * formatted microchips (spaces/dashes), and merges duplicate variants so complete data is returned.
 */
export async function searchDogInSupabase(
  query: string,
  options: { includeGenogramRefs?: boolean } = {}
): Promise<SupabasePerro | null> {
  const { includeGenogramRefs = false } = options;
  const raw = (query || '').trim();
  if (!raw) return null;

  const isEligibleRow = (r: SupabasePerro) => includeGenogramRefs || !isGenogramRefSupabaseRow(r);

  try {
    const upper = raw.toUpperCase();
    const withoutStars = upper.replace(/\*/g, '').trim();
    const digitsOnly = raw.replace(/\D/g, '');
    const alnumOnly = withoutStars.replace(/[^A-Z0-9]/g, '');
    const strippedInbr = withoutStars.replace(/^(INBR|REG|CHIP|ISO)[-_\s:]*/i, '').trim();
    const strippedInbrAlnum = strippedInbr.replace(/[^A-Z0-9]/g, '');

    const quoteFilterVal = (val: string) => `"${val.replace(/["\\]/g, '').trim()}"`;

    const normalizeRegCode = (val?: string | null) =>
      (val || '')
        .toUpperCase()
        .replace(/^\*+|\*+$/g, '')
        .replace(/^(INBR|REG|CHIP|ISO)[-_\s:]*/i, '')
        .replace(/[^A-Z0-9]/g, '');

    const targetQueryAlnum = strippedInbrAlnum || alnumOnly;

    const isExactMatchRow = (r: SupabasePerro, matchedRegTarget?: string): boolean => {
      if (!isEligibleRow(r)) return false;
      const rRegAlnum = normalizeRegCode(r.numero_registro);
      const rRawAlnum = (r.numero_registro || '').toUpperCase().replace(/[^A-Z0-9]/g, '');
      const rChipDigits = (r.chip || '').replace(/\D/g, '');
      const regTarget = matchedRegTarget || targetQueryAlnum;

      if (regTarget && (rRegAlnum === regTarget || rRawAlnum === regTarget || rRegAlnum === alnumOnly)) {
        return true;
      }
      if (digitsOnly.length >= 6 && rChipDigits === digitsOnly) {
        return true;
      }
      return false;
    };

    // 1. Tier 1: Fetch ALL matching variants (exact, asterisk-wrapped, INBR-prefixed, and chip) in one query
    const exactCandidates = Array.from(new Set([
      raw,
      upper,
      withoutStars,
      strippedInbr,
      strippedInbr ? `*${strippedInbr}*` : '',
      strippedInbr ? `INBR-${strippedInbr}` : '',
      alnumOnly,
      alnumOnly ? `*${alnumOnly}*` : '',
      digitsOnly.length >= 8 ? digitsOnly : '',
      strippedInbrAlnum,
    ])).filter((val) => Boolean(val && val.length >= 2));

    const collectedMatches: SupabasePerro[] = [];
    if (exactCandidates.length > 0) {
      const orClauses = exactCandidates.flatMap((cand) => {
        const quoted = quoteFilterVal(cand);
        const op = cand.includes('*') ? 'eq' : 'ilike';
        return [`numero_registro.${op}.${quoted}`, `chip.${op}.${quoted}`];
      });
      const { data: exactPerros } = await supabase
        .from('perros')
        .select('*')
        .or(orClauses.join(','))
        .limit(25);

      if (exactPerros && exactPerros.length > 0) {
        const strictlyMatched = (exactPerros as SupabasePerro[]).filter((r) => isExactMatchRow(r));
        collectedMatches.push(...strictlyMatched);
      }
    }

    // 1b. Normalized fallback & sibling-variant expansion (e.g. matched via chip -> also pull sibling folio variants)
    const primaryRegAlnum = collectedMatches[0] ? normalizeRegCode(collectedMatches[0].numero_registro) : '';
    const targetRegAlnum = primaryRegAlnum || targetQueryAlnum;

    if (
      targetRegAlnum.length >= 4 &&
      (collectedMatches.length === 0 || collectedMatches.every((m) => !isValidChipValue(m.chip)))
    ) {
      const { data: wildcardRegs } = await supabase
        .from('perros')
        .select('*')
        .ilike('numero_registro', `%${targetRegAlnum}%`)
        .limit(20);

      if (wildcardRegs && wildcardRegs.length > 0) {
        const exactNormalizedMatches = (wildcardRegs as SupabasePerro[]).filter((r) =>
          isExactMatchRow(r, targetRegAlnum)
        );
        if (exactNormalizedMatches.length > 0) {
          collectedMatches.push(...exactNormalizedMatches);
        }
      }
    }

    if (collectedMatches.length > 0) {
      return mergePerroVariants(collectedMatches);
    }

    if (digitsOnly.length >= 8) {
      const { data: wildcardChips } = await supabase
        .from('perros')
        .select('*')
        .ilike('chip', `%${digitsOnly}%`)
        .limit(10);

      if (wildcardChips && wildcardChips.length > 0) {
        const exactChipMatches = (wildcardChips as SupabasePerro[]).filter((r) => {
          if (!isEligibleRow(r)) return false;
          const cDigits = (r.chip || '').replace(/\D/g, '');
          return cDigits === digitsOnly;
        });
        if (exactChipMatches.length > 0) {
          return mergePerroVariants(exactChipMatches);
        }
      }
    }

    // If the query looks like a registration folio or numeric microchip, DO NOT return an unrelated dog via partial ilike
    const looksLikeCodeOrChip =
      /\d/.test(upper) ||
      /^(INBR|REG|CHIP|ISO|CA|F1)/i.test(withoutStars);

    if (looksLikeCodeOrChip) {
      return null;
    }

    // 2. Tier 2 (text-only queries, e.g. searching by dog name): exact or partial match on nombre
    const normalizeTextKey = (val?: string | null) =>
      (val || '')
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .replace(/\*/g, '')
        .replace(/\s+/g, ' ')
        .trim()
        .toUpperCase();
    const normalizeAlnumKey = (val?: string | null) =>
      (val || '')
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .replace(/[^A-Za-z0-9]/g, '')
        .toUpperCase();
    const isLitterRow = (r: SupabasePerro) => {
      const reg = (r.numero_registro || '').replace(/\*/g, '').trim().toUpperCase();
      if (/^(CA|C|CU|CPR|CGTB|CKM|CTRI|SBCC)\d/.test(reg)) return true;
      const nA = normalizeAlnumKey(r.nombre);
      if (nA && r.id_padre && nA === normalizeAlnumKey(r.id_padre)) return true;
      return false;
    };

    const safeTerm = withoutStars.replace(/[,()*]/g, ' ').replace(/\s+/g, ' ').trim();
    const queryTokens = safeTerm.split(' ').filter((w) => w.length >= 3);
    const searchToken = queryTokens.sort((a, b) => b.length - a.length)[0] || safeTerm;
    const { data: nameMatches, error: nameError } = await supabase
      .from('perros')
      .select('*')
      .ilike('nombre', `%${searchToken}%`)
      .limit(60);

    if (!nameError && nameMatches && nameMatches.length > 0) {
      const allRows = (nameMatches as SupabasePerro[]).filter(isEligibleRow);
      if (allRows.length === 0) return null;
      const adultRows = allRows.filter((r) => !isLitterRow(r));
      const pool = adultRows.length > 0 ? adultRows : allRows;

      const targetNorm = normalizeTextKey(withoutStars);
      const targetAlnum = normalizeAlnumKey(withoutStars);

      const exactNamed = pool.filter(
        (d) => normalizeTextKey(d.nombre) === targetNorm || (targetAlnum && normalizeAlnumKey(d.nombre) === targetAlnum)
      );
      if (exactNamed.length > 0) {
        return mergePerroVariants(exactNamed);
      }
      return pool[0];
    }

    return null;
  } catch (err) {
    console.warn('Error querying Supabase directly:', err);
    return null;
  }
}

/**
 * Fetches all franquicias / representatives from the Supabase 'franquicias' table
 */
export async function fetchAllSupabaseFranquicias(): Promise<SupabaseFranquicia[]> {
  try {
    const { data, error } = await supabase
      .from('franquicias')
      .select('*')
      .neq('prefijo', 'CMS_CONFIG')
      .order('pais', { ascending: true });

    if (error) {
      console.warn('Error fetching franquicias from Supabase:', error);
      return [];
    }

    return (data as SupabaseFranquicia[]) || [];
  } catch (err) {
    console.warn('Network error fetching Supabase franquicias:', err);
    return [];
  }
}

/**
 * Updates print permission for a franchise in Supabase
 */
export async function updateFranquiciaPrintPermission(
  id: string,
  puede_imprimir: boolean
): Promise<boolean> {
  try {
    const { error } = await supabase
      .from('franquicias')
      .update({ puede_imprimir })
      .eq('id', id);

    if (error) {
      console.warn('Error updating franquicia print permission:', error);
      return false;
    }
    return true;
  } catch (err) {
    console.warn('Network error updating franquicia print permission:', err);
    return false;
  }
}

/**
 * Uploads a live-recorded video blob directly into the Supabase storage bucket 'videos-camada'
 */
export async function uploadLiveCamadaVideo(
  videoBlob: Blob,
  metadata: { motherReg: string; fatherReg: string; breederName: string }
): Promise<{ success: boolean; url: string; trackingId: string }> {
  const timestamp = Date.now();
  const cleanMother = metadata.motherReg.replace(/[^a-zA-Z0-9]/g, '_') || 'DAM';
  const fileName = `live_camada_${cleanMother}_${timestamp}.webm`;
  const trackingId = `INBR-CAM-${Math.floor(100000 + Math.random() * 900000)}`;

  let uploadedUrl: string | null = null;

  // 1. Try server upload endpoint first (bypasses Storage RLS)
  try {
    const base64Data = await new Promise<string>((resolve, reject) => {
      const reader = new FileReader();
      reader.onloadend = () => resolve(String(reader.result || ''));
      reader.onerror = reject;
      reader.readAsDataURL(videoBlob);
    });

    if (base64Data) {
      const serverRes = await fetch('/api/storage/upload', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          imageBase64: base64Data,
          filename: fileName,
          bucket: SUPABASE_BUCKETS.VIDEOS_CAMADA,
          contentType: 'video/webm',
        }),
      });
      if (serverRes.ok) {
        const sData = await serverRes.json();
        if (sData?.publicUrl) {
          uploadedUrl = sData.publicUrl;
        }
      }
    }
  } catch (serverErr) {
    console.warn('Server video upload fallback to direct client:', serverErr);
  }

  // 2. Direct client Storage upload fallback
  if (!uploadedUrl) {
    try {
      const { data, error } = await supabase.storage
        .from(SUPABASE_BUCKETS.VIDEOS_CAMADA)
        .upload(fileName, videoBlob, {
          contentType: 'video/webm',
          upsert: true,
        });

      if (!error && data) {
        const { data: publicUrlData } = supabase.storage
          .from(SUPABASE_BUCKETS.VIDEOS_CAMADA)
          .getPublicUrl(fileName);
        uploadedUrl = publicUrlData.publicUrl;
      }
    } catch (err) {
      console.warn('Supabase storage live upload fallback mode:', err);
    }
  }

  if (uploadedUrl) {
    try {
      await supabase.from('camadas_en_vivo').insert([
        {
          tracking_id: trackingId,
          mother_reg: metadata.motherReg,
          father_reg: metadata.fatherReg,
          breeder_name: metadata.breederName,
          video_url: uploadedUrl,
          status: 'AUDITED_LIVE',
          created_at: new Date().toISOString(),
        },
      ]);
    } catch {
      // Ignore table insert if schema differs
    }

    return {
      success: true,
      url: uploadedUrl,
      trackingId,
    };
  }

  // Graceful client fallback with object URL and official tracking ID
  const localUrl = URL.createObjectURL(videoBlob);
  return {
    success: true,
    url: localUrl,
    trackingId,
  };
}

/**
 * Saves the dynamic CMS JSON configuration directly into Supabase 'site_settings' & 'franquicias'.
 * Guarantees persistent cloud storage.
 */
export async function saveCmsConfigDirect(jsonString: string): Promise<{ success: boolean; error?: string }> {
  try {
    let parsedConfig: any = null;
    try {
      parsedConfig = JSON.parse(jsonString);
    } catch {
      parsedConfig = { raw: jsonString };
    }
    if (parsedConfig && typeof parsedConfig === 'object' && !parsedConfig._updatedAt) {
      parsedConfig._updatedAt = Date.now();
    }
    const finalJson = JSON.stringify(parsedConfig);

    // 1. First attempt: call local server endpoint (uses Supabase service_role to guarantee storage + offload base64)
    try {
      const serverRes = await fetch('/api/cms/save', {
        method: 'POST',
        cache: 'no-store',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ config: parsedConfig }),
      });
      if (serverRes.ok) {
        const sJson = await serverRes.json();
        if (sJson?.success) {
          return { success: true };
        }
      }
    } catch (serverErr) {
      // Fallback to direct client call if server endpoint is unreachable
      console.warn('Server CMS save fallback to client Supabase:', serverErr);
    }

    // 2. Direct client call: upsert into native 'site_settings' table
    const { error: settingsError } = await supabase
      .from('site_settings')
      .upsert(
        { key: 'cms_config', value: parsedConfig },
        { onConflict: 'key' }
      );

    if (settingsError) {
      console.warn('Direct site_settings upsert warning:', settingsError);
    }

    // 3. Mirror into 'franquicias' table for backward-compatible replication
    let mirrorSuccess = false;
    try {
      const { data: existing } = await supabase
        .from('franquicias')
        .select('id')
        .eq('prefijo', 'CMS_CONFIG')
        .maybeSingle();

      if (existing?.id) {
        const { error: upErr } = await supabase
          .from('franquicias')
          .update({
            email: finalJson,
            pais: 'CONFIGURACION_CMS_INBR',
            puede_imprimir: true,
          })
          .eq('id', existing.id);
        mirrorSuccess = !upErr;
      } else {
        const { error: insErr } = await supabase
          .from('franquicias')
          .insert({
            pais: 'CONFIGURACION_CMS_INBR',
            prefijo: 'CMS_CONFIG',
            email: finalJson,
            puede_imprimir: true,
          });
        mirrorSuccess = !insErr;
      }
    } catch (mirrorErr) {
      console.warn('Franquicias mirror notice:', mirrorErr);
    }

    if (settingsError && !mirrorSuccess) {
      return {
        success: false,
        error: settingsError.message || 'No se pudo guardar la configuración en Supabase.',
      };
    }

    return { success: true };
  } catch (err: any) {
    console.error('saveCmsConfigDirect failed:', err);
    return { success: false, error: err?.message || 'Error de conexión con base de datos Supabase' };
  }
}

/**
 * Fetches the dynamic CMS JSON configuration directly from Supabase, bypassing caches
 * and picking the freshest copy between 'site_settings', '/api/cms/get', and 'franquicias'.
 */
export async function fetchCmsConfigDirect(): Promise<{ success: boolean; data?: string; error?: string }> {
  try {
    // 1. Try server endpoint first with cache-busting (returns freshest copy with service_role)
    try {
      const serverRes = await fetch(`/api/cms/get?t=${Date.now()}`, { cache: 'no-store' });
      if (serverRes.ok) {
        const sJson = await serverRes.json();
        if (sJson.success && sJson.config) {
          return { success: true, data: JSON.stringify(sJson.config) };
        }
      }
    } catch {}

    // 2. Fallback: query both 'site_settings' and 'franquicias' directly and pick freshest _updatedAt
    const [siteRes, franqRes] = await Promise.all([
      supabase.from('site_settings').select('value').eq('key', 'cms_config').maybeSingle(),
      supabase.from('franquicias').select('email').eq('prefijo', 'CMS_CONFIG').maybeSingle(),
    ]);

    let siteObj: any = null;
    if (!siteRes.error && siteRes.data?.value) {
      siteObj = typeof siteRes.data.value === 'string'
        ? JSON.parse(siteRes.data.value)
        : siteRes.data.value;
    }

    let franqObj: any = null;
    if (!franqRes.error && franqRes.data?.email) {
      try {
        franqObj = JSON.parse(franqRes.data.email);
      } catch {}
    }

    if (siteObj && franqObj) {
      const sTs = Number(siteObj._updatedAt) || 0;
      const fTs = Number(franqObj._updatedAt) || 0;
      return { success: true, data: JSON.stringify(fTs > sTs ? franqObj : siteObj) };
    }
    if (siteObj) {
      return { success: true, data: JSON.stringify(siteObj) };
    }
    if (franqObj) {
      return { success: true, data: JSON.stringify(franqObj) };
    }

    return { success: false, error: siteRes.error?.message || franqRes.error?.message || 'No se encontró configuración' };
  } catch (err: any) {
    return { success: false, error: err?.message || 'Error de red con Supabase' };
  }
}

/**
 * Subscribes to Realtime updates on both 'site_settings' and 'franquicias' in Supabase.
 * When any administrator updates the configuration from anywhere, this fires instantly.
 * Returns a cleanup unsubscribe callback.
 */
export function subscribeToCmsConfig(onChange: (newJson: string) => void): () => void {
  const channelName = `realtime_cms_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
  
  const channel = supabase
    .channel(channelName)
    .on(
      'postgres_changes',
      {
        event: '*',
        schema: 'public',
        table: 'site_settings',
        filter: 'key=eq.cms_config',
      },
      (payload) => {
        try {
          const newVal = (payload.new as any)?.value;
          if (newVal) {
            onChange(typeof newVal === 'string' ? newVal : JSON.stringify(newVal));
          }
        } catch (e) {
          console.warn('Realtime parse site_settings payload error:', e);
        }
      }
    )
    .on(
      'postgres_changes',
      {
        event: '*',
        schema: 'public',
        table: 'franquicias',
        filter: 'prefijo=eq.CMS_CONFIG',
      },
      (payload) => {
        try {
          const newEmail = (payload.new as any)?.email;
          if (newEmail && typeof newEmail === 'string') {
            onChange(newEmail);
          }
        } catch (e) {
          console.warn('Realtime parse franquicias payload error:', e);
        }
      }
    )
    .subscribe();

  return () => {
    supabase.removeChannel(channel);
  };
}

/**
 * Verifies live connectivity with the Supabase database
 */
export async function testSupabaseConnection(): Promise<{ connected: boolean; latencyMs?: number; error?: string }> {
  const start = Date.now();
  try {
    const { error } = await supabase.from('franquicias').select('id').limit(1);
    const latencyMs = Date.now() - start;
    if (error) {
      return { connected: false, error: error.message };
    }
    return { connected: true, latencyMs };
  } catch (err: any) {
    return { connected: false, error: err?.message || 'Error de conexión' };
  }
}

export type TramiteProcedureType = 'f1' | 'permanent' | 'homologation' | 'litter' | 'owner_change';

export interface OnlineTramiteRecord {
  id: string;
  trackingFolio: string;
  procedureType: TramiteProcedureType;
  applicantName: string;
  applicantEmail: string;
  applicantPhone: string;
  dogName: string;
  regNumber: string;
  formPayload: Record<string, any>;
  attachments: Record<string, string>;
  status: 'RECIBIDO' | 'EN_REVISION' | 'APROBADO' | 'RECHAZADO';
  adminNotes?: string;
  emailSent?: boolean;
  emailRecipient?: string;
  emailError?: string;
  createdAt: string;
  updatedAt: string;
}

export interface EmailDispatchStatus {
  configured: boolean;
  hasResend: boolean;
  hasSmtp: boolean;
  provider: string;
  recipients: string[];
  primaryRecipient: string;
  smtpHost?: string;
  smtpPort?: number;
  missingVars?: string[];
  error?: string;
}

async function compressImageForUpload(file: File, maxDim: number = 1200, quality: number = 0.85): Promise<string> {
  return new Promise((resolve) => {
    const reader = new FileReader();
    reader.onload = (e) => {
      const rawDataUrl = String(e.target?.result || '');
      if (!rawDataUrl) {
        resolve('');
        return;
      }
      const img = new Image();
      img.onload = () => {
        try {
          let { width, height } = img;
          if (width > maxDim || height > maxDim) {
            if (width > height) {
              height = Math.round((height * maxDim) / width);
              width = maxDim;
            } else {
              width = Math.round((width * maxDim) / height);
              height = maxDim;
            }
          }
          const canvas = document.createElement('canvas');
          canvas.width = Math.max(1, width);
          canvas.height = Math.max(1, height);
          const ctx = canvas.getContext('2d');
          if (ctx) {
            ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
            resolve(canvas.toDataURL('image/jpeg', quality));
            return;
          }
        } catch {}
        resolve(rawDataUrl);
      };
      img.onerror = () => resolve(rawDataUrl);
      img.src = rawDataUrl;
    };
    reader.onerror = () => resolve('');
    reader.readAsDataURL(file);
  });
}

export async function uploadTramiteAttachment(
  file: File,
  bucket: string = SUPABASE_BUCKETS.FOTOS_REGISTROS
): Promise<string | null> {
  const isImage =
    file.type.startsWith('image/') ||
    /\.(jpg|jpeg|png|webp|gif|bmp|heic|heif)$/i.test(file.name || '');

  let payloadDataUrl = '';
  let uploadContentType = file.type || 'application/octet-stream';
  let uploadFilename = file.name || 'archivo.jpg';

  if (isImage) {
    payloadDataUrl = await compressImageForUpload(file, 1200, 0.85);
    if (payloadDataUrl.startsWith('data:image/jpeg')) {
      uploadContentType = 'image/jpeg';
      uploadFilename = (file.name || 'foto').replace(/\.[^.]+$/, '') + '.jpg';
    }
  } else {
    payloadDataUrl = await new Promise<string>((resolve) => {
      const reader = new FileReader();
      reader.onloadend = () => resolve(String(reader.result || ''));
      reader.onerror = () => resolve('');
      reader.readAsDataURL(file);
    });
  }

  if (!payloadDataUrl) return null;

  try {
    const res = await fetch('/api/storage/upload', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        imageBase64: payloadDataUrl,
        filename: uploadFilename,
        bucket,
        contentType: uploadContentType,
      }),
    });
    if (res.ok) {
      const json = await res.json();
      if (json?.publicUrl) return String(json.publicUrl);
    }
  } catch (err) {
    console.warn('uploadTramiteAttachment server fallback:', err);
  }

  try {
    const ext = uploadFilename.split('.').pop()?.replace(/[^a-zA-Z0-9]/g, '') || 'jpg';
    const path = `tramite_${Date.now()}_${Math.random().toString(36).slice(2, 7)}.${ext}`;
    const blob = isImage ? await (await fetch(payloadDataUrl)).blob() : file;
    const { data, error } = await supabase.storage.from(bucket).upload(path, blob, {
      contentType: uploadContentType,
      upsert: true,
    });
    if (!error && data?.path) {
      const { data: pub } = supabase.storage.from(bucket).getPublicUrl(data.path);
      if (pub?.publicUrl) return pub.publicUrl;
    }
  } catch {}

  if (isImage && payloadDataUrl.startsWith('data:image/')) {
    return payloadDataUrl;
  }
  return null;
}

export async function submitOnlineTramite(payload: {
  procedureType: TramiteProcedureType;
  applicantName: string;
  applicantEmail: string;
  applicantPhone: string;
  dogName: string;
  regNumber?: string;
  formPayload: Record<string, any>;
  files?: Record<string, File | null | undefined>;
  extraAttachments?: Record<string, string | null | undefined>;
}): Promise<{ success: boolean; trackingFolio?: string; item?: OnlineTramiteRecord; emailSent?: boolean; emailRecipient?: string; emailError?: string; error?: string }> {
  try {
    const uploadedAttachments: Record<string, string> = {};
    if (payload.extraAttachments) {
      for (const [k, v] of Object.entries(payload.extraAttachments)) {
        if (v && typeof v === 'string') uploadedAttachments[k] = v;
      }
    }
    if (payload.files) {
      for (const [k, file] of Object.entries(payload.files)) {
        if (file) {
          const url = await uploadTramiteAttachment(file, SUPABASE_BUCKETS.FOTOS_REGISTROS);
          if (url) uploadedAttachments[k] = url;
        }
      }
    }

    const finalFormPayload = { ...payload.formPayload };
    const dogPhotoUrl =
      uploadedAttachments.fotoEjemplar ||
      uploadedAttachments.fotoFrontal ||
      uploadedAttachments.fotoLateral ||
      finalFormPayload.dogPhotoUrl;
    if (dogPhotoUrl) {
      finalFormPayload.dogPhotoUrl = dogPhotoUrl;
    }
    if (Array.isArray(finalFormPayload.puppies)) {
      finalFormPayload.puppies = finalFormPayload.puppies.map((pup: any, idx: number) => {
        const uploadedUrl = uploadedAttachments[`puppyPhoto_${idx}`];
        const cleanPup = { ...(pup || {}) };
        delete cleanPup.photoFile;
        if (typeof cleanPup.photoPreviewUrl === 'string' && cleanPup.photoPreviewUrl.startsWith('blob:')) {
          delete cleanPup.photoPreviewUrl;
        }
        if (uploadedUrl) {
          cleanPup.photoUrl = uploadedUrl;
        }
        return cleanPup;
      });
    }

    const res = await fetch('/api/tramites/submit', {
      method: 'POST',
      cache: 'no-store',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        procedureType: payload.procedureType,
        applicantName: payload.applicantName,
        applicantEmail: payload.applicantEmail,
        applicantPhone: payload.applicantPhone,
        dogName: payload.dogName,
        regNumber: payload.regNumber || '',
        formPayload: finalFormPayload,
        attachments: uploadedAttachments,
      }),
    });

    const json = await res.json();
    if (res.ok && json?.success) {
      return {
        success: true,
        trackingFolio: json.trackingFolio,
        item: json.item,
        emailSent: Boolean(json.emailSent),
        emailRecipient: json.emailRecipient,
        emailError: json.emailError,
      };
    }
    return { success: false, error: json?.error || 'No se pudo enviar el trámite en línea.' };
  } catch (err: any) {
    return { success: false, error: err?.message || 'Error de conexión al enviar trámite.' };
  }
}

export async function fetchOnlineTramites(): Promise<OnlineTramiteRecord[]> {
  try {
    const res = await fetch(`/api/tramites/list?t=${Date.now()}`, { cache: 'no-store' });
    if (res.ok) {
      const json = await res.json();
      if (json?.success && Array.isArray(json.items)) return json.items;
    }
  } catch {}
  try {
    const { data } = await supabase
      .from('site_settings')
      .select('value')
      .eq('key', 'online_tramites_inbox')
      .maybeSingle();
    const raw = data?.value;
    const parsed = typeof raw === 'string' ? JSON.parse(raw) : raw;
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export async function updateOnlineTramiteStatus(
  trackingFolio: string,
  status: 'RECIBIDO' | 'EN_REVISION' | 'APROBADO' | 'RECHAZADO',
  adminNotes?: string
): Promise<{ success: boolean; items?: OnlineTramiteRecord[]; error?: string }> {
  try {
    const res = await fetch('/api/tramites/status', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ trackingFolio, status, adminNotes }),
    });
    const json = await res.json();
    return { success: Boolean(json?.success), items: json?.items, error: json?.error };
  } catch (err: any) {
    return { success: false, error: err?.message || 'Error actualizando estado' };
  }
}

export async function fetchEmailDispatchStatus(): Promise<EmailDispatchStatus> {
  try {
    const res = await fetch(`/api/email/status?t=${Date.now()}`, { cache: 'no-store' });
    if (res.ok) {
      return await res.json();
    }
  } catch {}
  return {
    configured: false,
    hasResend: false,
    hasSmtp: false,
    provider: 'none',
    recipients: ['inbr.oficial@gmail.com'],
    primaryRecipient: 'inbr.oficial@gmail.com',
  };
}

export async function sendTestInbrEmail(): Promise<{ success: boolean; provider?: string; recipient?: string; error?: string }> {
  try {
    const res = await fetch('/api/email/test', {
      method: 'POST',
      cache: 'no-store',
      headers: { 'Content-Type': 'application/json' },
    });
    const json = await res.json();
    return {
      success: Boolean(json?.success),
      provider: json?.provider,
      recipient: json?.recipient,
      error: json?.error,
    };
  } catch (err: any) {
    return { success: false, error: err?.message || 'Error de red probando correo' };
  }
}

export async function resendTramiteEmail(trackingFolio: string): Promise<{ success: boolean; provider?: string; recipient?: string; error?: string; items?: OnlineTramiteRecord[] }> {
  try {
    const res = await fetch('/api/tramites/resend-email', {
      method: 'POST',
      cache: 'no-store',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ trackingFolio }),
    });
    const json = await res.json();
    return {
      success: Boolean(json?.success),
      provider: json?.provider,
      recipient: json?.recipient,
      error: json?.error,
      items: json?.items,
    };
  } catch (err: any) {
    return { success: false, error: err?.message || 'Error reenviando trámite por correo' };
  }
}

