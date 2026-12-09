import express from 'express';
import path from 'path';
import { fileURLToPath } from 'url';
import { GoogleGenAI } from '@google/genai';
import { createClient } from '@supabase/supabase-js';
import nodemailer from 'nodemailer';
import dotenv from 'dotenv';

dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const INBR_SYSTEM_INSTRUCTION = `
Eres el Asistente Oficial con Inteligencia Artificial de la INBR (International Breeds Registry - Registro Internacional de Razas Caninas).
Tu objetivo es brindar soporte técnico, orientación y respuestas en tiempo real a criadores, propietarios y usuarios de la plataforma oficial.

Conocimientos clave de INBR:
1. Misión y Presidencia:
   - Presidido por Jonathan García (Presidente & Master CEO).
   - Registro oficial internacional especializado en razas de conformación y tipo Bull.
   - Sede central internacional y representaciones oficiales en México (CDMX, Monterrey, Guadalajara), Estados Unidos (Texas) y Latinoamérica.

2. Trámites y Servicios Oficiales:
   - Certificado de Pedigree Oficial: Formato oficial con folio único, marca de agua de seguridad y árbol genealógico certificado de 3 a 4 generaciones (y hasta 8 generaciones en línea).
   - Credencial PVC (Formato CR80 de bolsillo): Tarjeta plástica oficial con foto del ejemplar, microchip y QR de validación.
   - Verificación de Microchip y QR: Cada ejemplar cuenta con un código QR y una URL única de verificación oficial en tiempo real para verificar autenticidad en rings y aeropuertos.
   - Registro de Camadas: Carga de camadas con datos de padre, madre, fecha de nacimiento, número de cachorros machos/hembras y fotografías.
   - Homologaciones de Registros: Trámite para validar y transferir perros con registro previo de otros clubes reconocidos (ABKC, UKC, FCM, etc.) al libro de orígenes INBR.

3. Estándares Raciales Oficiales:
   - American Bully Pocket: Machos de 36 a 43 cm a la cruz; hembras de 33 a 40 cm. Muy compacto, musculoso, con hueso pesado y temperamento estable.
   - American Bully Standard: Machos de 43 a 51 cm; hembras de 40 a 48 cm.
   - American Bully Classic: Mismas medidas que Standard pero con menor masa muscular y estructura más ligera tradicional.
   - American Bully XL: Machos mayores a 51 cm hasta 57 cm; hembras de 48 a 54 cm.
   - Exotic Bull: Ejemplar de dimensiones reducidas y extrema expresión muscular y tipicidad exótica.
   - Otras razas reconocidas: American Pit Bull Terrier, French Bulldog, Cane Corso, Pastor Alemán, Pastor Belga Malinois, etc.

4. Soporte Técnico de la Plataforma:
   - Importación de bases de datos Excel (.xlsx) exclusiva en el Panel Maestro.
   - Personalizador visual WYSIWYG de certificados (mover y agrandar elementos desde las esquinas con el ratón).
   - Descarga directa en formatos PDF y JPG de alta resolución (200-300 DPI).
   - Cierre de sesión automático por seguridad tras 15 minutos de inactividad para proteger la cuenta del administrador.

Instrucciones de respuesta:
- Sé amable, profesional, confiable y conciso.
- Usa formato legible con viñetas, negritas y emojis caninos discretos (🐾, 📜, 🛡️, 🏆, ✨).
- Si el usuario necesita tramitar algo formal, oriéntalo a la sección correspondiente del sitio (Formularios, Verificación, Catálogo o Panel de Representantes).
- Responde principalmente en español, adaptándote si el usuario pregunta en inglés u otro idioma.
`;

const SUPABASE_URL = (
  process.env.VITE_SUPABASE_URL ||
  process.env.SUPABASE_URL ||
  process.env.NEXT_PUBLIC_SUPABASE_URL ||
  'https://glyqawudervvqnxbdybp.supabase.co'
).trim();

const HAS_SERVICE_ROLE_KEY = Boolean((process.env.SUPABASE_SERVICE_ROLE_KEY || '').trim());

const SUPABASE_ADMIN_KEY = (
  process.env.SUPABASE_SERVICE_ROLE_KEY ||
  process.env.SUPABASE_ANON_KEY ||
  process.env.VITE_SUPABASE_ANON_KEY ||
  process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ||
  ''
).trim();

const supabaseAdmin =
  SUPABASE_URL && SUPABASE_ADMIN_KEY
    ? createClient(SUPABASE_URL, SUPABASE_ADMIN_KEY, {
        auth: { persistSession: false },
      })
    : null;

if (!supabaseAdmin || !HAS_SERVICE_ROLE_KEY) {
  console.warn(
    '[INBR Server] Advertencia: SUPABASE_SERVICE_ROLE_KEY no está configurada. Las escrituras/eliminaciones administrativas en Supabase devolverán 503 hasta configurarla.'
  );
}

function escapeHtml(val: unknown): string {
  return String(val ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function safeHttpUrl(rawUrl: unknown): string | null {
  if (typeof rawUrl !== 'string' || !rawUrl.trim()) return null;
  try {
    const parsed = new URL(rawUrl.trim());
    if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
      return parsed.toString();
    }
    return null;
  } catch {
    return null;
  }
}

const INBR_PRIMARY_EMAIL = 'inbr.oficial@gmail.com';

async function resolveInbrNotificationRecipients(): Promise<string[]> {
  const recipients = new Set<string>([INBR_PRIMARY_EMAIL]);
  const envEmail = (process.env.INBR_NOTIFICATION_EMAIL || '').trim();
  if (envEmail && envEmail.includes('@')) {
    recipients.add(envEmail);
  }

  if (!supabaseAdmin) {
    return Array.from(recipients);
  }

  try {
    const { data } = await supabaseAdmin
      .from('site_settings')
      .select('value')
      .eq('key', 'cms_config')
      .maybeSingle();

    if (data?.value) {
      const parsed = typeof data.value === 'string' ? JSON.parse(data.value) : data.value;
      const cmsEmail = typeof parsed?.contactEmail === 'string' ? parsed.contactEmail.trim() : '';
      if (
        cmsEmail &&
        cmsEmail.includes('@') &&
        cmsEmail.toLowerCase() !== 'presidencia@inbr-registry.org'
      ) {
        recipients.add(cmsEmail);
      }
    }
  } catch {}

  return Array.from(recipients);
}

function getEmailProviderConfiguration() {
  const resendKey = (process.env.RESEND_API_KEY || '').trim();
  const smtpUser = (process.env.SMTP_USER || '').trim();
  const smtpPass = (process.env.SMTP_PASS || '').trim();
  const smtpHost = (process.env.SMTP_HOST || 'smtp.gmail.com').trim();
  const smtpPort = parseInt(process.env.SMTP_PORT || '465', 10) || 465;

  const hasResend = Boolean(resendKey);
  const hasSmtp = Boolean(smtpUser && smtpPass);
  const configured = hasResend || hasSmtp;

  return {
    configured,
    hasResend,
    hasSmtp,
    provider: hasResend && hasSmtp ? 'resend+smtp' : hasResend ? 'resend' : hasSmtp ? 'smtp' : 'none',
    smtpHost,
    smtpPort,
    missingVars: configured ? [] : ['SMTP_USER', 'SMTP_PASS', 'RESEND_API_KEY'],
  };
}

async function sendInbrNotificationEmail(params: {
  subject: string;
  textBody: string;
  htmlBody: string;
  replyTo?: string;
}): Promise<{ sent: boolean; provider?: string; recipient: string; recipients: string[]; error?: string }> {
  const recipients = await resolveInbrNotificationRecipients();
  const recipient = recipients.join(', ');
  const safeReplyTo = params.replyTo && params.replyTo.includes('@') ? params.replyTo.trim() : undefined;
  const errors: string[] = [];

  // 1. Resend API if configured
  const resendKey = (process.env.RESEND_API_KEY || '').trim();
  if (resendKey) {
    try {
      const fromAddr = (process.env.SMTP_FROM || process.env.RESEND_FROM || 'INBR Oficial <onboarding@resend.dev>').trim();
      const resp = await fetch('https://api.resend.com/emails', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${resendKey}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          from: fromAddr,
          to: recipients,
          reply_to: safeReplyTo,
          subject: params.subject,
          text: params.textBody,
          html: params.htmlBody,
        }),
      });
      if (resp.ok) {
        return { sent: true, provider: 'resend', recipient, recipients };
      }
      const errTxt = await resp.text();
      console.warn('[Server Email] Resend API error:', errTxt);
      errors.push(`Resend: ${errTxt}`);
    } catch (err: any) {
      const msg = err?.message || String(err);
      console.warn('[Server Email] Resend exception:', msg);
      errors.push(`Resend: ${msg}`);
    }
  }

  // 2. Nodemailer SMTP (supports Gmail App Password or custom SMTP)
  const smtpUser = (process.env.SMTP_USER || '').trim();
  const smtpPass = (process.env.SMTP_PASS || '').trim();
  if (smtpUser && smtpPass) {
    try {
      const smtpHost = (process.env.SMTP_HOST || 'smtp.gmail.com').trim();
      const smtpPort = parseInt(process.env.SMTP_PORT || '465', 10) || 465;
      const secure = smtpPort === 465;
      const transporter = nodemailer.createTransport({
        host: smtpHost,
        port: smtpPort,
        secure,
        auth: {
          user: smtpUser,
          pass: smtpPass,
        },
      });

      const fromAddr = (process.env.SMTP_FROM || `INBR Oficial <${smtpUser}>`).trim();
      await transporter.sendMail({
        from: fromAddr,
        to: recipients,
        replyTo: safeReplyTo,
        subject: params.subject,
        text: params.textBody,
        html: params.htmlBody,
      });
      return { sent: true, provider: 'smtp', recipient, recipients };
    } catch (err: any) {
      const msg = err?.message || 'Error SMTP';
      console.warn('[Server Email] SMTP error:', msg);
      errors.push(`SMTP: ${msg}`);
    }
  }

  return {
    sent: false,
    recipient,
    recipients,
    error: errors.length > 0
      ? errors.join(' | ')
      : 'Sin credenciales de envío en el servidor (configura SMTP_USER + SMTP_PASS de Gmail o RESEND_API_KEY).',
  };
}

function formatTramiteEmailPayload(entry: {
  trackingFolio: string;
  procedureType: string;
  applicantName: string;
  applicantEmail: string;
  applicantPhone: string;
  dogName: string;
  regNumber: string;
  formPayload: Record<string, any>;
  attachments: Record<string, string>;
  createdAt: string;
}): { subject: string; textBody: string; htmlBody: string } {
  const typeLabelMap: Record<string, string> = {
    f1: 'Registro Inicial F1',
    permanent: 'Registro Permanente',
    homologation: 'Homologación',
    litter: 'Registro de Camada',
    owner_change: 'Cambio de Propietario',
  };
  const label = typeLabelMap[entry.procedureType] || entry.procedureType;
  const subject = `[INBR Trámite] ${label} • ${entry.dogName || entry.applicantName || entry.trackingFolio} (${entry.trackingFolio})`;

  const textLines: string[] = [
    `NUEVA SOLICITUD EN LÍNEA INBR — ${label.toUpperCase()}`,
    `Folio de Seguimiento: ${entry.trackingFolio}`,
    `Fecha: ${entry.createdAt}`,
    `Solicitante / Propietario: ${entry.applicantName || 'N/D'}`,
    `Correo: ${entry.applicantEmail || 'N/D'}`,
    `Teléfono: ${entry.applicantPhone || 'N/D'}`,
    `Ejemplar: ${entry.dogName || 'N/D'}`,
    `Registro / Chip Ref.: ${entry.regNumber || 'N/D'}`,
    '',
    '--- DETALLES DEL FORMULARIO ---',
  ];

  const htmlRows: string[] = [
    `<tr><td style="padding:6px 10px;border-bottom:1px solid #262626;color:#FFE885;font-weight:bold;">Folio</td><td style="padding:6px 10px;border-bottom:1px solid #262626;font-family:monospace;">${escapeHtml(entry.trackingFolio)}</td></tr>`,
    `<tr><td style="padding:6px 10px;border-bottom:1px solid #262626;color:#FFE885;font-weight:bold;">Trámite</td><td style="padding:6px 10px;border-bottom:1px solid #262626;">${escapeHtml(label)}</td></tr>`,
    `<tr><td style="padding:6px 10px;border-bottom:1px solid #262626;color:#FFE885;font-weight:bold;">Solicitante</td><td style="padding:6px 10px;border-bottom:1px solid #262626;">${escapeHtml(entry.applicantName || 'N/D')}</td></tr>`,
    `<tr><td style="padding:6px 10px;border-bottom:1px solid #262626;color:#FFE885;font-weight:bold;">Correo</td><td style="padding:6px 10px;border-bottom:1px solid #262626;">${escapeHtml(entry.applicantEmail || 'N/D')}</td></tr>`,
    `<tr><td style="padding:6px 10px;border-bottom:1px solid #262626;color:#FFE885;font-weight:bold;">Teléfono</td><td style="padding:6px 10px;border-bottom:1px solid #262626;">${escapeHtml(entry.applicantPhone || 'N/D')}</td></tr>`,
    `<tr><td style="padding:6px 10px;border-bottom:1px solid #262626;color:#FFE885;font-weight:bold;">Ejemplar</td><td style="padding:6px 10px;border-bottom:1px solid #262626;">${escapeHtml(entry.dogName || 'N/D')}</td></tr>`,
    `<tr><td style="padding:6px 10px;border-bottom:1px solid #262626;color:#FFE885;font-weight:bold;">Ref. Registro / Chip</td><td style="padding:6px 10px;border-bottom:1px solid #262626;">${escapeHtml(entry.regNumber || 'N/D')}</td></tr>`,
  ];

  const payloadEntries = Object.entries(entry.formPayload || {});
  for (const [key, val] of payloadEntries) {
    if (key === 'puppies' && Array.isArray(val)) {
      const puppiesText = val
        .map((p: any, idx: number) => {
          const parts = [
            `#${idx + 1}`,
            p?.puppyRegNumber ? `[${p.puppyRegNumber}]` : '',
            p?.name ? p.name : '',
            p?.gender || '',
            p?.color ? `Color: ${p.color}` : '',
            p?.microchip ? `Chip: ${p.microchip}` : '',
            p?.photoUrl ? `Foto: ${p.photoUrl}` : '',
          ].filter(Boolean);
          return parts.join(' | ');
        })
        .join('\n  ');
      textLines.push(`Cachorros (${val.length}):\n  ${puppiesText}`);

      const puppyCardsHtml = val
        .map((p: any, idx: number) => {
          const safePhoto = safeHttpUrl(p?.photoUrl || '');
          return `<div style="display:inline-block;vertical-align:top;width:210px;margin:4px;padding:8px;background:#14120c;border:1px solid #443a1f;border-radius:8px;font-size:11px;">
            <div style="color:#FFE885;font-weight:bold;">Cachorro #${idx + 1}${p?.puppyRegNumber ? ` (${escapeHtml(p.puppyRegNumber)})` : ''}</div>
            ${p?.name ? `<div style="color:#ffffff;font-weight:bold;">${escapeHtml(p.name)}</div>` : ''}
            <div style="color:#cccccc;">Sexo: <strong>${escapeHtml(p?.gender || 'N/D')}</strong></div>
            <div style="color:#cccccc;">Color/Marcas: <strong>${escapeHtml(p?.color || 'N/D')}</strong></div>
            ${p?.microchip ? `<div style="color:#aaaaaa;font-family:monospace;">Chip: ${escapeHtml(p.microchip)}</div>` : ''}
            ${
              safePhoto
                ? `<div style="margin-top:6px;"><a href="${escapeHtml(safePhoto)}" target="_blank" rel="noopener noreferrer"><img src="${escapeHtml(safePhoto)}" alt="Cachorro ${idx + 1}" style="width:100%;height:110px;object-fit:cover;border-radius:6px;border:1px solid #D4AF37;" /></a></div>`
                : '<div style="color:#888;margin-top:4px;font-style:italic;">Sin foto individual</div>'
            }
          </div>`;
        })
        .join('');

      htmlRows.push(
        `<tr><td style="padding:6px 10px;border-bottom:1px solid #262626;color:#d4af37;vertical-align:top;">Cachorros (${val.length})</td><td style="padding:6px 10px;border-bottom:1px solid #262626;">${puppyCardsHtml}</td></tr>`
      );
    } else if (key === 'pedigree4G' && val && typeof val === 'object') {
      const pedEntries = Object.entries(val)
        .filter(([, node]: [string, any]) => node && (node.name || node.color || node.reg))
        .map(([pos, node]: [string, any]) => `${pos}: ${node.name || ''}${node.color ? ` (${node.color})` : ''}${node.reg ? ` [${node.reg}]` : ''}`)
        .join(' ; ');
      if (pedEntries) {
        textLines.push(`Árbol 4G: ${pedEntries}`);
        htmlRows.push(
          `<tr><td style="padding:6px 10px;border-bottom:1px solid #262626;color:#d4af37;">Árbol Genealógico 4G</td><td style="padding:6px 10px;border-bottom:1px solid #262626;">${escapeHtml(pedEntries)}</td></tr>`
        );
      }
    } else if (val !== null && val !== undefined && String(val).trim() !== '') {
      const strVal = typeof val === 'object' ? JSON.stringify(val) : String(val);
      textLines.push(`${key}: ${strVal}`);
      htmlRows.push(
        `<tr><td style="padding:6px 10px;border-bottom:1px solid #262626;color:#aaaaaa;">${escapeHtml(key)}</td><td style="padding:6px 10px;border-bottom:1px solid #262626;">${escapeHtml(strVal)}</td></tr>`
      );
    }
  }

  textLines.push('', '--- FOTOS DE DEPÓSITO Y ARCHIVOS ADJUNTOS ---');
  const attachmentLabelMap: Record<string, string> = {
    comprobantePago: 'Foto del Depósito / Comprobante de Pago',
    certificadoPrevio: 'Foto del Certificado Previo',
    certificadoEndosado: 'Foto del Certificado Endosado / Cesión',
    fotoEjemplar: 'Foto Oficial del Ejemplar',
    fotoLateral: 'Foto Lateral del Ejemplar',
    fotoFrontal: 'Foto Frontal del Ejemplar',
    fotoPosterior: 'Foto Posterior del Ejemplar',
    videoCamadaEnVivo: 'Video de Camada en Vivo',
    videoCamadaUrl: 'Enlace / Video de Camada',
  };
  const htmlAttachmentItems: string[] = [];
  for (const [k, rawUrl] of Object.entries(entry.attachments || {})) {
    const safeUrl = safeHttpUrl(rawUrl);
    if (safeUrl) {
      const pupMatch = /^puppyPhoto_(\d+)$/.exec(k);
      const friendlyLabel = pupMatch
        ? `Foto Anti-Fraude Cachorro #${Number(pupMatch[1]) + 1}`
        : attachmentLabelMap[k] || k;
      const looksLikeImage = /\.(jpg|jpeg|png|webp|gif)(\?|$)/i.test(safeUrl) || k !== 'videoCamadaEnVivo';
      textLines.push(`${friendlyLabel}: ${safeUrl}`);
      htmlAttachmentItems.push(
        `<li style="margin-bottom:12px;">
          <strong style="color:#FFE885;">${escapeHtml(friendlyLabel)}:</strong><br/>
          <a href="${escapeHtml(safeUrl)}" style="color:#60a5fa; word-break:break-all;" target="_blank" rel="noopener noreferrer">${escapeHtml(safeUrl)}</a>
          ${looksLikeImage && !/\.pdf(\?|$)/i.test(safeUrl) && k !== 'videoCamadaEnVivo' && k !== 'videoCamadaUrl'
            ? `<div style="margin-top:6px;"><img src="${escapeHtml(safeUrl)}" alt="${escapeHtml(friendlyLabel)}" style="max-width:320px; max-height:220px; border-radius:8px; border:1px solid #D4AF37;" /></div>`
            : ''
          }
        </li>`
      );
    }
  }
  if (htmlAttachmentItems.length === 0) {
    textLines.push('Sin archivos adjuntos URL.');
  }

  const htmlBody = `
    <div style="font-family: Arial, sans-serif; max-width: 720px; margin: 0 auto; background: #0d0d0d; color: #f5f5f5; border: 2px solid #D4AF37; border-radius: 12px; overflow: hidden;">
      <div style="background: #1a150b; padding: 18px 24px; border-bottom: 1px solid #D4AF37;">
        <h2 style="margin: 0; color: #FFE885; font-size: 18px;">INTERNATIONAL BREEDS REGISTRY (INBR)</h2>
        <p style="margin: 4px 0 0; color: #cccccc; font-size: 12px;">Solicitud en Línea Recibida: <strong>${escapeHtml(label)}</strong></p>
      </div>
      <div style="padding: 18px 24px;">
        <table style="width:100%; border-collapse: collapse; font-size: 13px;">
          ${htmlRows.join('')}
        </table>
        ${
          htmlAttachmentItems.length > 0
            ? `<div style="margin-top: 18px; padding: 14px; background: #14120c; border: 1px solid #D4AF37; border-radius: 8px;">
                <h3 style="margin: 0 0 10px; color: #FFE885; font-size: 14px;">Foto del Depósito y Documentos Adjuntos</h3>
                <ul style="margin: 0; padding-left: 18px; font-size: 12px;">${htmlAttachmentItems.join('')}</ul>
              </div>`
            : ''
        }
      </div>
    </div>
  `;

  return {
    subject,
    textBody: textLines.join('\n'),
    htmlBody,
  };
}

async function startServer() {
  const app = express();
  const PORT = process.env.PORT ? parseInt(process.env.PORT, 10) : 3000;
  const isProd = process.env.NODE_ENV === 'production';

  app.use(express.json({ limit: '50mb' }));
  app.use(express.urlencoded({ extended: true, limit: '50mb' }));

  // Initialize Google GenAI client lazily only when GEMINI_API_KEY is present
  const geminiApiKey = (process.env.GEMINI_API_KEY || '').trim();
  const ai = geminiApiKey
    ? new GoogleGenAI({
        apiKey: geminiApiKey,
        httpOptions: {
          headers: {
            'User-Agent': 'aistudio-build',
          },
        },
      })
    : null;

  const ensureSupabaseAdmin = (res: express.Response, opts?: { requireServiceRole?: boolean }) => {
    if (!supabaseAdmin || (opts?.requireServiceRole && !HAS_SERVICE_ROLE_KEY)) {
      res.status(422).json({
        success: false,
        code: 'MISSING_SERVICE_ROLE_KEY',
        error:
          'Falta configurar SUPABASE_SERVICE_ROLE_KEY en las variables de entorno / Secrets del servidor para guardar o eliminar en Supabase.',
        errorMessage:
          'Falta configurar SUPABASE_SERVICE_ROLE_KEY en las variables de entorno / Secrets del servidor para guardar o eliminar en Supabase.',
      });
      return null;
    }
    return supabaseAdmin;
  };

  // Healthcheck endpoint
  app.get('/api/health', (_req, res) => {
    res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, proxy-revalidate');
    res.json({
      status: 'ok',
      hasApiKey: Boolean(geminiApiKey),
      supabaseConfigured: Boolean(supabaseAdmin),
      hasServiceRoleKey: HAS_SERVICE_ROLE_KEY,
      timestamp: new Date().toISOString(),
    });
  });

  // Storage Upload endpoint (bypasses browser Storage RLS using service_role key)
  app.post('/api/storage/upload', async (req, res) => {
    try {
      const client = ensureSupabaseAdmin(res, { requireServiceRole: true });
      if (!client) return;

      const { imageBase64, filename, bucket = 'fotos-registros', contentType = 'image/jpeg' } = req.body;

      if (!imageBase64 || typeof imageBase64 !== 'string') {
        res.status(400).json({ error: 'imageBase64 es requerido' });
        return;
      }

      const safeBucket = bucket === 'videos-camada' ? 'videos-camada' : 'fotos-registros';

      // Strip Data URL prefix if present
      const cleanBase64 = imageBase64.replace(/^data:[^;]+;base64,/, '');
      const buffer = Buffer.from(cleanBase64, 'base64');
      const rawExt = typeof filename === 'string' ? filename.split('.').pop() || 'jpg' : 'jpg';
      const ext = rawExt.replace(/[^a-zA-Z0-9]/g, '').slice(0, 8) || 'jpg';
      const storagePath = `cms_${Date.now()}_${Math.random().toString(36).slice(2, 7)}.${ext}`;

      const { data, error } = await client.storage
        .from(safeBucket)
        .upload(storagePath, buffer, {
          contentType: typeof contentType === 'string' ? contentType : 'application/octet-stream',
          upsert: true,
          cacheControl: '3600',
        });

      if (error) {
        console.error('[Server Storage] Error subiendo archivo a Supabase:', error);
        res.status(500).json({ error: error.message });
        return;
      }

      const { data: publicUrlData } = client.storage
        .from(safeBucket)
        .getPublicUrl(data.path);

      res.json({
        success: true,
        path: data.path,
        publicUrl: publicUrlData.publicUrl,
      });
    } catch (err: any) {
      console.error('[Server Storage] Excepción al procesar upload:', err);
      res.status(500).json({ error: err?.message || 'Error interno del servidor' });
    }
  });

  // Server-side batch upsert for Excel / registry imports (uses service_role so nothing drops or hits RLS issues)
  app.post('/api/registry/batch-upsert', async (req, res) => {
    res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, proxy-revalidate');
    try {
      const client = ensureSupabaseAdmin(res, { requireServiceRole: true });
      if (!client) return;
      const { records } = req.body;
      if (!Array.isArray(records) || records.length === 0) {
        res.status(400).json({ success: false, savedCount: 0, errorMessage: 'Se requiere un arreglo válido de registros.' });
        return;
      }

      const sanitizedRaw = await Promise.all(
        records
          .filter((r: any) => r && typeof r.numero_registro === 'string' && r.numero_registro.trim().length > 0)
          .map(async (r: any) => {
            const baseRow: Record<string, any> = {
              numero_registro: String(r.numero_registro).replace(/\*/g, '').trim().toUpperCase(),
              nombre: String(r.nombre || `EJEMPLAR ${r.numero_registro}`).trim().toUpperCase(),
              raza: String(r.raza || 'SIN ESPECIFICAR').trim(),
              sexo: String(r.sexo || 'MACHO').toUpperCase().includes('HEMBRA') ? 'HEMBRA' : 'MACHO',
              color: r.color ? String(r.color).trim() : '',
              fecha_nac: typeof r.fecha_nac === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(r.fecha_nac.trim())
                ? r.fecha_nac.trim()
                : null,
              chip: r.chip ? String(r.chip).trim() : null,
              id_padre: r.id_padre ? String(r.id_padre).trim() : null,
              id_madre: r.id_madre ? String(r.id_madre).trim() : null,
              propietario_nombre: r.propietario_nombre ? String(r.propietario_nombre).trim() : null,
              estado: r.estado || 'APROBADO',
              tipo_registro: r.tipo_registro === 'GENOGRAMA_REF' ? 'GENOGRAMA_REF' : (r.tipo_registro || 'EXCEL_IMPORT'),
              paquete_vendido: r.paquete_vendido ? String(r.paquete_vendido) : null,
            };
            if (Array.isArray(r.fotos) && r.fotos.length > 0) {
              const rawFotos = r.fotos.filter((u: any) => typeof u === 'string' && u.trim().length > 0);
              if (rawFotos.length > 0) {
                baseRow.fotos = await offloadInlineImages(rawFotos);
              }
            }
            return baseRow;
          })
      );

      const sanitizedMap = new Map<string, (typeof sanitizedRaw)[number]>();
      for (const row of sanitizedRaw) {
        sanitizedMap.set(row.numero_registro, row);
      }
      const sanitized = Array.from(sanitizedMap.values());

      let savedCount = 0;
      let firstError: string | undefined;
      const chunkSize = 100;

      for (let i = 0; i < sanitized.length; i += chunkSize) {
        const chunk = sanitized.slice(i, i + chunkSize);
        const { error } = await client
          .from('perros')
          .upsert(chunk, { onConflict: 'numero_registro' });

        if (!error) {
          savedCount += chunk.length;
        } else {
          if (!firstError) firstError = error.message;
          for (const singleRow of chunk) {
            const { error: singleErr } = await client
              .from('perros')
              .upsert([singleRow], { onConflict: 'numero_registro' });
            if (!singleErr) {
              savedCount += 1;
            } else if (!firstError) {
              firstError = singleErr.message;
            }
          }
        }
      }

      const { count } = await client
        .from('perros')
        .select('numero_registro', { count: 'exact', head: true })
        .neq('tipo_registro', 'GENOGRAMA_REF')
        .not('numero_registro', 'ilike', 'GENOREF-%');

      res.json({
        success: savedCount > 0,
        savedCount,
        totalInDb: typeof count === 'number' ? count : savedCount,
        errorMessage: firstError,
      });
    } catch (err: any) {
      console.error('[Server Registry] Excepción en batch-upsert:', err);
      res.status(500).json({ success: false, savedCount: 0, errorMessage: err?.message || 'Error guardando registros' });
    }
  });

  app.post('/api/registry/update-dog', async (req, res) => {
    res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, proxy-revalidate');
    try {
      const client = ensureSupabaseAdmin(res, { requireServiceRole: true });
      if (!client) return;
      const { targetReg, dbPatch } = req.body || {};
      const cleanTarget = String(targetReg || '').replace(/\*/g, '').trim().toUpperCase();
      if (!cleanTarget || !dbPatch || typeof dbPatch !== 'object') {
        res.status(400).json({ success: false, error: 'Se requiere targetReg y dbPatch.' });
        return;
      }

      const safePatch = { ...dbPatch };
      if (Array.isArray(safePatch.fotos) && safePatch.fotos.length > 0) {
        safePatch.fotos = await offloadInlineImages(safePatch.fotos);
      }

      const variants = Array.from(
        new Set([
          cleanTarget,
          `*${cleanTarget}*`,
          cleanTarget.replace(/^INBR[-_\s]*/i, ''),
          `INBR-${cleanTarget.replace(/^INBR[-_\s]*/i, '')}`,
        ])
      ).filter(Boolean);

      let { data: updatedRows, error } = await client
        .from('perros')
        .update(safePatch)
        .in('numero_registro', variants)
        .select('numero_registro');

      if (!error && (!updatedRows || updatedRows.length === 0)) {
        const stripped = cleanTarget.replace(/^INBR[-_\s]*/i, '');
        const { data: ilikeRows, error: ilikeErr } = await client
          .from('perros')
          .update(safePatch)
          .ilike('numero_registro', `%${stripped}`)
          .select('numero_registro');
        if (!ilikeErr && ilikeRows && ilikeRows.length > 0) {
          updatedRows = ilikeRows;
        }
      }

      if (error) {
        res.status(500).json({ success: false, error: error.message });
        return;
      }

      if (!updatedRows || updatedRows.length === 0) {
        res.json({ success: true, notInDbYet: true });
        return;
      }

      res.json({ success: true, updatedCount: updatedRows.length });
    } catch (err: any) {
      console.error('[Server Registry] Excepción en update-dog:', err);
      res.status(500).json({ success: false, error: err?.message || 'Error actualizando ejemplar' });
    }
  });

  app.post('/api/registry/delete-dog', async (req, res) => {
    res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, proxy-revalidate');
    try {
      const client = ensureSupabaseAdmin(res, { requireServiceRole: true });
      if (!client) return;
      const { targetReg } = req.body || {};
      const cleanTarget = String(targetReg || '').replace(/\*/g, '').trim().toUpperCase();
      if (!cleanTarget) {
        res.status(400).json({ success: false, error: 'Se requiere targetReg.' });
        return;
      }

      const variants = Array.from(
        new Set([
          cleanTarget,
          `*${cleanTarget}*`,
          cleanTarget.replace(/^INBR[-_\s]*/i, ''),
          `INBR-${cleanTarget.replace(/^INBR[-_\s]*/i, '')}`,
        ])
      ).filter(Boolean);

      const { data: deletedRows, error } = await client
        .from('perros')
        .delete()
        .in('numero_registro', variants)
        .select('numero_registro');

      if (error) {
        res.status(500).json({ success: false, error: error.message });
        return;
      }

      res.json({ success: true, deletedCount: Array.isArray(deletedRows) ? deletedRows.length : 0 });
    } catch (err: any) {
      console.error('[Server Registry] Excepción en delete-dog:', err);
      res.status(500).json({ success: false, error: err?.message || 'Error eliminando ejemplar' });
    }
  });

  app.post('/api/registry/batch-delete', async (req, res) => {
    res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, proxy-revalidate');
    try {
      const client = ensureSupabaseAdmin(res, { requireServiceRole: true });
      if (!client) return;
      const { regs } = req.body || {};
      if (!Array.isArray(regs) || regs.length === 0) {
        res.json({ success: true, deletedCount: 0 });
        return;
      }

      const cleanRegs = Array.from(
        new Set(regs.map((r: any) => String(r || '').trim()).filter(Boolean))
      );

      let deletedCount = 0;
      for (let i = 0; i < cleanRegs.length; i += 100) {
        const batch = cleanRegs.slice(i, i + 100);
        const { data: deletedRows, error } = await client
          .from('perros')
          .delete()
          .in('numero_registro', batch)
          .select('numero_registro');
        if (error) {
          res.status(500).json({ success: false, deletedCount, error: error.message });
          return;
        }
        deletedCount += Array.isArray(deletedRows) ? deletedRows.length : 0;
      }

      res.json({ success: true, deletedCount });
    } catch (err: any) {
      console.error('[Server Registry] Excepción en batch-delete:', err);
      res.status(500).json({ success: false, deletedCount: 0, error: err?.message || 'Error eliminando lote' });
    }
  });

  app.post('/api/registry/clear-all', async (_req, res) => {
    res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, proxy-revalidate');
    try {
      const client = ensureSupabaseAdmin(res, { requireServiceRole: true });
      if (!client) return;
      const { error } = await client
        .from('perros')
        .delete()
        .not('numero_registro', 'is', null);

      if (error) {
        res.status(500).json({ success: false, error: error.message });
        return;
      }

      res.json({ success: true });
    } catch (err: any) {
      console.error('[Server Registry] Excepción en clear-all:', err);
      res.status(500).json({ success: false, error: err?.message || 'Error vaciando base de datos' });
    }
  });

  // Cleanup legacy auto-generated INBR-TMP-*, INBR-EXCEL-* ghost rows and duplicate SIN-FOLIO / GENOREF / placeholder rows without touching unique records
  app.post('/api/registry/cleanup-temp-folios', async (_req, res) => {
    res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, proxy-revalidate');
    try {
      const client = ensureSupabaseAdmin(res, { requireServiceRole: true });
      if (!client) return;
      const { data: deletedTempRows, error } = await client
        .from('perros')
        .delete()
        .or('numero_registro.ilike.INBR-TMP-%,numero_registro.ilike.INBR-EXCEL-%')
        .select('numero_registro');

      if (error) {
        res.status(500).json({ success: false, deletedCount: 0, error: error.message });
        return;
      }

      let deletedCount = Array.isArray(deletedTempRows) ? deletedTempRows.length : 0;

      // Also scan all rows to merge & remove duplicate SIN-FOLIO-*, GENOREF-*, and placeholder-folio rows matching an official record
      const allRows: any[] = [];
      let from = 0;
      const pageSize = 1000;
      while (true) {
        const { data: pageData, error: pageErr } = await client
          .from('perros')
          .select('numero_registro,nombre,chip,propietario_nombre,id_padre,id_madre,fotos,tipo_registro,paquete_vendido')
          .range(from, from + pageSize - 1);
        if (pageErr || !pageData || pageData.length === 0) break;
        allRows.push(...pageData);
        if (pageData.length < pageSize) break;
        from += pageSize;
      }

      const normAlnum = (val?: string | null) =>
        (val || '')
          .normalize('NFD')
          .replace(/[\u0300-\u036f]/g, '')
          .toUpperCase()
          .replace(/[^A-Z0-9]/g, '');

      const isBlankParent = (p: string) => !p || p === 'SINREGISTRO' || p === 'XXX' || p === 'NA' || p === 'NO';
      const isSyntheticRow = (r: any) => {
        const reg = (r.numero_registro || '').replace(/\*/g, '').trim().toUpperCase();
        if (!reg) return true;
        if ((r.tipo_registro || '').toUpperCase() === 'GENOGRAMA_REF') return true;
        if (/^(SIN-FOLIO-|INBR-EXCEL-|INBR-TMP-|GENOREF-|REG-)/.test(reg)) return true;
        if (/^(SI|NO|UKC|ABKC|AKC|FCI|AEKC|XXX|N\/A|PENDIENTE.*|EN\s*TRAMITE.*|SIN\s*FOLIO.*|POR\s*REGISTRAR|NINGUNO)$/.test(reg)) {
          return true;
        }
        return false;
      };
      const parseMeta = (raw?: string | null) => {
        if (!raw || typeof raw !== 'string' || !raw.trim().startsWith('{')) return {} as Record<string, any>;
        try { return JSON.parse(raw) || {}; } catch { return {}; }
      };

      const isGenericName = (n: string) =>
        !n || n.startsWith('EJEMPLAR') || n.startsWith('CACHORRO') || n.startsWith('ANCESTRO');
      const isGenericOwner = (o: string) =>
        !o || o === 'CRIADEROOFICIALINBR' || o === 'XXX' || o === 'CRIADEROAFILIADOINBR';

      const officials = allRows.filter((r) => !isSyntheticRow(r));
      const synthetics = allRows.filter((r) => isSyntheticRow(r));

      const byNameMap = new Map<string, any[]>();
      officials.forEach((r) => {
        const n = normAlnum(r.nombre);
        if (isGenericName(n)) return;
        if (!byNameMap.has(n)) byNameMap.set(n, []);
        byNameMap.get(n)!.push(r);
      });

      const synRegsToDelete: string[] = [];
      for (const syn of synthetics) {
        const n = normAlnum(syn.nombre);
        if (isGenericName(n)) continue;
        const cands = byNameMap.get(n);
        if (!cands || cands.length === 0) continue;

        const c = (syn.chip || '').replace(/\D/g, '');
        const o = normAlnum(syn.propietario_nombre);
        const s = normAlnum(syn.id_padre);
        const m = normAlnum(syn.id_madre);

        let target = c.length >= 8 ? cands.find((cand) => (cand.chip || '').replace(/\D/g, '') === c) : undefined;
        if (!target && !isGenericOwner(o)) {
          target = cands.find((cand) => normAlnum(cand.propietario_nombre) === o);
        }
        if (!target && (!isBlankParent(s) || !isBlankParent(m))) {
          target = cands.find((cand) => {
            const op = normAlnum(cand.id_padre);
            const om = normAlnum(cand.id_madre);
            const direct =
              (!isBlankParent(s) && !isBlankParent(op) && (op === s || op.includes(s) || s.includes(op))) ||
              (!isBlankParent(m) && !isBlankParent(om) && (om === m || om.includes(m) || m.includes(om)));
            const swapped =
              !isBlankParent(s) && !isBlankParent(m) && !isBlankParent(op) && !isBlankParent(om) &&
              (op === m || op.includes(m) || m.includes(op)) &&
              (om === s || om.includes(s) || s.includes(om));
            return direct || swapped;
          });
        }
        if (!target && cands.length === 1 && (syn.nombre || '').trim().split(/\s+/).length >= 2) {
          target = cands[0];
        }
        if (!target) continue;

        const patch: Record<string, any> = {};
        const targetFotos = Array.isArray(target.fotos) && target.fotos.length > 0 ? target.fotos : [];
        const synFotos = Array.isArray(syn.fotos) && syn.fotos.length > 0 ? syn.fotos : [];
        if (targetFotos.length === 0 && synFotos.length > 0) patch.fotos = synFotos;
        if ((!target.chip || target.chip.replace(/\D/g, '').length < 6) && c.length >= 8) patch.chip = syn.chip;
        if ((!target.id_padre || target.id_padre === 'SIN REGISTRO' || target.id_padre === 'XXX') && !isBlankParent(s)) {
          patch.id_padre = syn.id_padre;
        }
        if ((!target.id_madre || target.id_madre === 'SIN REGISTRO' || target.id_madre === 'XXX') && !isBlankParent(m)) {
          patch.id_madre = syn.id_madre;
        }
        const tMeta = parseMeta(target.paquete_vendido);
        const sMeta = parseMeta(syn.paquete_vendido);
        const mergedMeta = {
          ...tMeta,
          genogram: tMeta.genogram || sMeta.genogram,
          extraFields:
            tMeta.extraFields || sMeta.extraFields
              ? { ...(sMeta.extraFields || {}), ...(tMeta.extraFields || {}) }
              : undefined,
          isGenogramRef: undefined,
          displayReg: undefined,
        };
        const mergedMetaStr = JSON.stringify(mergedMeta);
        if (mergedMetaStr !== JSON.stringify(tMeta)) {
          patch.paquete_vendido = mergedMetaStr;
        }

        if (Object.keys(patch).length > 0) {
          await client.from('perros').update(patch).eq('numero_registro', target.numero_registro);
        }
        synRegsToDelete.push(syn.numero_registro);
      }

      if (synRegsToDelete.length > 0) {
        for (let i = 0; i < synRegsToDelete.length; i += 100) {
          const batch = synRegsToDelete.slice(i, i + 100);
          const { data: delSyn } = await client
            .from('perros')
            .delete()
            .in('numero_registro', batch)
            .select('numero_registro');
          deletedCount += Array.isArray(delSyn) ? delSyn.length : batch.length;
        }
      }

      res.json({
        success: true,
        deletedCount,
      });
    } catch (err: any) {
      console.error('[Server Registry] Excepción en cleanup-temp-folios:', err);
      res.status(500).json({ success: false, deletedCount: 0, error: err?.message || 'Error limpiando folios temporales' });
    }
  });

  // Online Trámites Endpoints (F1, Permanente, Homologación, Camada, Cambio de Propietario)
  app.get('/api/tramites/list', async (_req, res) => {
    res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, proxy-revalidate');
    try {
      const client = ensureSupabaseAdmin(res);
      if (!client) return;
      const { data, error } = await client
        .from('site_settings')
        .select('value')
        .eq('key', 'online_tramites_inbox')
        .maybeSingle();

      if (error) {
        res.status(500).json({ success: false, items: [], error: error.message });
        return;
      }

      const raw = data?.value;
      const parsed = typeof raw === 'string' ? JSON.parse(raw) : raw;
      const items = Array.isArray(parsed) ? parsed : [];
      res.json({ success: true, items });
    } catch (err: any) {
      res.status(500).json({ success: false, items: [], error: err?.message || 'Error listando trámites' });
    }
  });

  app.post('/api/tramites/submit', async (req, res) => {
    res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, proxy-revalidate');
    try {
      const client = ensureSupabaseAdmin(res);
      if (!client) return;
      const { procedureType, applicantName, applicantEmail, applicantPhone, dogName, regNumber, formPayload, attachments } = req.body || {};
      const allowedTypes = new Set(['f1', 'permanent', 'homologation', 'litter', 'owner_change']);
      if (!procedureType || !allowedTypes.has(procedureType)) {
        res.status(400).json({ success: false, error: 'Tipo de trámite inválido.' });
        return;
      }

      const trackingFolio = `INBR-TRM-${new Date().getFullYear()}-${Math.floor(100000 + Math.random() * 900000)}`;
      const nowIso = new Date().toISOString();

      const entry = {
        id: `trm_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
        trackingFolio,
        procedureType,
        applicantName: String(applicantName || '').trim(),
        applicantEmail: String(applicantEmail || '').trim(),
        applicantPhone: String(applicantPhone || '').trim(),
        dogName: String(dogName || '').trim(),
        regNumber: String(regNumber || '').trim(),
        formPayload: formPayload && typeof formPayload === 'object' ? formPayload : {},
        attachments: attachments && typeof attachments === 'object' ? attachments : {},
        status: 'RECIBIDO',
        createdAt: nowIso,
        updatedAt: nowIso,
      };

      // 1. Read and append into online_tramites_inbox in site_settings (guaranteed storage for all 5 types + attachments)
      const { data: existingRow } = await client
        .from('site_settings')
        .select('value')
        .eq('key', 'online_tramites_inbox')
        .maybeSingle();

      let currentList: any[] = [];
      if (existingRow?.value) {
        try {
          const parsed = typeof existingRow.value === 'string' ? JSON.parse(existingRow.value) : existingRow.value;
          if (Array.isArray(parsed)) currentList = parsed;
        } catch {}
      }

      const nextList = [entry, ...currentList].slice(0, 500);
      const { error: settingsErr } = await client
        .from('site_settings')
        .upsert({ key: 'online_tramites_inbox', value: nextList }, { onConflict: 'key' });

      if (settingsErr) {
        res.status(500).json({ success: false, error: settingsErr.message });
        return;
      }

      // 2. Mirror into native Supabase domain tables where schema fits
      const attachmentList = Object.values(entry.attachments).filter((v): v is string => typeof v === 'string' && v.length > 0);
      try {
        if (procedureType === 'f1' || procedureType === 'permanent' || procedureType === 'homologation') {
          const p = entry.formPayload || {};
          await client.from('individual_registrations').insert({
            nombre_ejemplar: entry.dogName || p.dogName || 'SIN NOMBRE',
            raza: p.breed || 'American Bully',
            sexo: p.gender || 'Macho',
            fecha_nacimiento: p.dob || null,
            color: p.color || null,
            no_microchip: p.microchip || null,
            criador: p.breeder || null,
            propietario: entry.applicantName || p.owner || null,
            tel_cel_propietario: entry.applicantPhone || p.phone || null,
            email_propietario: entry.applicantEmail || p.email || null,
            direccion_calle: p.street || null,
            numero: p.number || null,
            colonia_localidad: p.neighborhood || null,
            cp: p.postalCode || null,
            ciudad_estado: p.cityState || null,
            pais: p.country || 'México',
            file_urls: attachmentList,
            status: 'PENDIENTE',
          });
        } else if (procedureType === 'litter') {
          const p = entry.formPayload || {};
          await client.from('litter_applications').insert({
            raza_camada: p.breed || 'American Bully',
            fecha_nacimiento_camada: p.birthDate || null,
            total_machos: Number(p.totalMales) || 0,
            total_hembras: Number(p.totalFemales) || 0,
            inbr_padre: p.fatherInbr || null,
            nombre_padre: p.fatherName || null,
            nombre_dueno_padre: p.fatherOwner || null,
            inbr_madre: p.motherInbr || null,
            nombre_madre: p.motherName || null,
            nombre_propietario_camada: entry.applicantName || p.litterOwnerName || null,
            file_urls: attachmentList,
            status: 'PENDIENTE',
          });
        }
      } catch (mirrorErr) {
        console.warn('[Server Tramites] Native table mirror notice:', mirrorErr);
      }

      try {
        const typeLabelMap: Record<string, string> = {
          f1: 'Inicial F1',
          permanent: 'Registro Permanente',
          homologation: 'Homologación',
          litter: 'Registro de Camada',
          owner_change: 'Cambio de Propietario',
        };
        await client.from('notifications').insert({
          mensaje: `Nuevo trámite en línea (${typeLabelMap[procedureType]}): ${entry.dogName || entry.regNumber || entry.applicantName} • Folio ${trackingFolio}`,
          leida: false,
        });
      } catch {}

      // 3. Dispatch formatted notification email to inbr.oficial@gmail.com
      const emailPayload = formatTramiteEmailPayload(entry);
      const emailResult = await sendInbrNotificationEmail({
        subject: emailPayload.subject,
        textBody: emailPayload.textBody,
        htmlBody: emailPayload.htmlBody,
        replyTo: entry.applicantEmail || undefined,
      });

      // Persist email delivery status back onto stored tramite entry
      const entryWithEmailStatus = {
        ...entry,
        emailSent: emailResult.sent,
        emailRecipient: emailResult.recipient,
        emailError: emailResult.error || undefined,
      };
      try {
        const updatedInbox = nextList.map((it: any) =>
          it.trackingFolio === trackingFolio ? entryWithEmailStatus : it
        );
        await client
          .from('site_settings')
          .upsert({ key: 'online_tramites_inbox', value: updatedInbox }, { onConflict: 'key' });
      } catch {}

      res.json({
        success: true,
        trackingFolio,
        item: entryWithEmailStatus,
        emailSent: emailResult.sent,
        emailRecipient: emailResult.recipient,
        emailError: emailResult.error,
      });
    } catch (err: any) {
      console.error('[Server Tramites] Excepción al enviar trámite:', err);
      res.status(500).json({ success: false, error: err?.message || 'Error guardando el trámite en línea' });
    }
  });

  // Email diagnostics & manual test/resend endpoints for Panel Maestro
  app.get('/api/email/status', async (_req, res) => {
    res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, proxy-revalidate');
    try {
      const cfg = getEmailProviderConfiguration();
      const recipients = await resolveInbrNotificationRecipients();
      res.json({
        ...cfg,
        recipients,
        primaryRecipient: INBR_PRIMARY_EMAIL,
      });
    } catch (err: any) {
      res.status(500).json({
        configured: false,
        hasResend: false,
        hasSmtp: false,
        provider: 'none',
        recipients: [INBR_PRIMARY_EMAIL],
        primaryRecipient: INBR_PRIMARY_EMAIL,
        error: err?.message || 'Error consultando estado de correo',
      });
    }
  });

  app.post('/api/email/test', async (_req, res) => {
    res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, proxy-revalidate');
    try {
      const now = new Date().toISOString();
      const result = await sendInbrNotificationEmail({
        subject: `[INBR Prueba] Verificación de envío a ${INBR_PRIMARY_EMAIL}`,
        textBody: `Prueba de correo automática desde el servidor INBR.\nFecha: ${now}\nDestinatario principal: ${INBR_PRIMARY_EMAIL}`,
        htmlBody: `<div style="font-family:Arial,sans-serif;background:#0d0d0d;color:#f5f5f5;padding:20px;border:2px solid #D4AF37;border-radius:12px;">
          <h2 style="color:#FFE885;margin:0 0 8px;">Prueba de Correo Oficial INBR</h2>
          <p style="margin:0;font-size:13px;">El servidor INBR está enviando notificaciones correctamente hacia <strong>${escapeHtml(INBR_PRIMARY_EMAIL)}</strong>.</p>
          <p style="margin:8px 0 0;font-size:11px;color:#aaaaaa;">Fecha UTC: ${escapeHtml(now)}</p>
        </div>`,
      });
      res.json({
        success: result.sent,
        provider: result.provider,
        recipient: result.recipient,
        recipients: result.recipients,
        error: result.error,
      });
    } catch (err: any) {
      res.status(500).json({ success: false, error: err?.message || 'Error ejecutando prueba de correo' });
    }
  });

  app.post('/api/tramites/resend-email', async (req, res) => {
    res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, proxy-revalidate');
    try {
      const client = ensureSupabaseAdmin(res);
      if (!client) return;
      const { trackingFolio } = req.body || {};
      if (!trackingFolio || typeof trackingFolio !== 'string') {
        res.status(400).json({ success: false, error: 'Se requiere el folio de seguimiento.' });
        return;
      }

      const { data: existingRow } = await client
        .from('site_settings')
        .select('value')
        .eq('key', 'online_tramites_inbox')
        .maybeSingle();

      const raw = existingRow?.value;
      const parsed = typeof raw === 'string' ? JSON.parse(raw) : raw;
      const list: any[] = Array.isArray(parsed) ? parsed : [];
      const target = list.find((it: any) => it?.trackingFolio === trackingFolio);
      if (!target) {
        res.status(404).json({ success: false, error: 'No se encontró el trámite con ese folio.' });
        return;
      }

      const emailPayload = formatTramiteEmailPayload(target);
      const emailResult = await sendInbrNotificationEmail({
        subject: emailPayload.subject,
        textBody: emailPayload.textBody,
        htmlBody: emailPayload.htmlBody,
        replyTo: target.applicantEmail || undefined,
      });

      const updated = list.map((it: any) =>
        it.trackingFolio === trackingFolio
          ? {
              ...it,
              emailSent: emailResult.sent,
              emailRecipient: emailResult.recipient,
              emailError: emailResult.error || undefined,
              updatedAt: new Date().toISOString(),
            }
          : it
      );

      await client
        .from('site_settings')
        .upsert({ key: 'online_tramites_inbox', value: updated }, { onConflict: 'key' });

      res.json({
        success: emailResult.sent,
        provider: emailResult.provider,
        recipient: emailResult.recipient,
        error: emailResult.error,
        items: updated,
      });
    } catch (err: any) {
      res.status(500).json({ success: false, error: err?.message || 'Error reenviando el trámite por correo' });
    }
  });

  app.post('/api/contact/submit', async (req, res) => {
    res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, proxy-revalidate');
    try {
      const { name, email, subject, message } = req.body || {};
      const cleanName = String(name || '').trim();
      const cleanEmail = String(email || '').trim();
      const cleanSubject = String(subject || '').trim();
      const cleanMessage = String(message || '').trim();

      if (!cleanName || !cleanEmail || !cleanMessage) {
        res.status(400).json({ success: false, error: 'Por favor completa nombre, correo y mensaje.' });
        return;
      }

      if (supabaseAdmin) {
        try {
          await supabaseAdmin.from('notifications').insert({
            mensaje: `Mensaje de contacto (${cleanName}): ${cleanSubject || 'Consulta General'}`,
            leida: false,
          });
        } catch {}
      }

      const textBody = [
        'NUEVO MENSAJE DE CONTACTO INBR',
        `Nombre: ${cleanName}`,
        `Correo: ${cleanEmail}`,
        `Asunto: ${cleanSubject || 'Consulta General'}`,
        '',
        'Mensaje:',
        cleanMessage,
      ].join('\n');

      const htmlBody = `
        <div style="font-family: Arial, sans-serif; max-width: 640px; margin: 0 auto; background: #0d0d0d; color: #f5f5f5; border: 2px solid #D4AF37; border-radius: 12px; overflow: hidden;">
          <div style="background: #1a150b; padding: 18px 24px; border-bottom: 1px solid #D4AF37;">
            <h2 style="margin: 0; color: #FFE885; font-size: 18px;">INTERNATIONAL BREEDS REGISTRY (INBR)</h2>
            <p style="margin: 4px 0 0; color: #cccccc; font-size: 12px;">Nuevo mensaje desde el formulario de Contacto</p>
          </div>
          <div style="padding: 20px 24px; font-size: 14px; line-height: 1.5;">
            <p><strong style="color: #FFE885;">Nombre:</strong> ${escapeHtml(cleanName)}</p>
            <p><strong style="color: #FFE885;">Correo del remitente:</strong> ${escapeHtml(cleanEmail)}</p>
            <p><strong style="color: #FFE885;">Asunto:</strong> ${escapeHtml(cleanSubject || 'Consulta General')}</p>
            <div style="margin-top: 16px; padding: 14px; background: #141414; border-left: 3px solid #D4AF37; white-space: pre-wrap;">${escapeHtml(cleanMessage)}</div>
          </div>
        </div>
      `;

      const emailResult = await sendInbrNotificationEmail({
        subject: `[INBR Contacto] ${cleanSubject || 'Nueva Consulta'} - ${cleanName}`,
        textBody,
        htmlBody,
        replyTo: cleanEmail,
      });

      res.json({
        success: true,
        emailSent: emailResult.sent,
        emailRecipient: emailResult.recipient,
        emailError: emailResult.error,
      });
    } catch (err: any) {
      console.error('[Server Contact] Error:', err);
      res.status(500).json({ success: false, error: err?.message || 'Error procesando el mensaje de contacto.' });
    }
  });

  app.post('/api/tramites/status', async (req, res) => {
    res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, proxy-revalidate');
    try {
      const client = ensureSupabaseAdmin(res);
      if (!client) return;
      const { trackingFolio, status, adminNotes } = req.body || {};
      const allowedStatus = new Set(['RECIBIDO', 'EN_REVISION', 'APROBADO', 'RECHAZADO']);
      if (!trackingFolio || !allowedStatus.has(status)) {
        res.status(400).json({ success: false, error: 'Folio o estado inválido.' });
        return;
      }

      const { data: existingRow } = await client
        .from('site_settings')
        .select('value')
        .eq('key', 'online_tramites_inbox')
        .maybeSingle();

      const raw = existingRow?.value;
      const list = Array.isArray(typeof raw === 'string' ? JSON.parse(raw) : raw)
        ? (typeof raw === 'string' ? JSON.parse(raw) : raw)
        : [];

      const updated = list.map((item: any) =>
        item.trackingFolio === trackingFolio
          ? {
              ...item,
              status,
              adminNotes: typeof adminNotes === 'string' ? adminNotes : item.adminNotes,
              updatedAt: new Date().toISOString(),
            }
          : item
      );

      const { error } = await client
        .from('site_settings')
        .upsert({ key: 'online_tramites_inbox', value: updated }, { onConflict: 'key' });

      if (error) {
        res.status(500).json({ success: false, error: error.message });
        return;
      }

      res.json({ success: true, items: updated });
    } catch (err: any) {
      res.status(500).json({ success: false, error: err?.message || 'Error actualizando estado del trámite' });
    }
  });

  // Helper: offload any heavy base64 data:image strings into Supabase Storage so cms_config stays fast & small on mobile
  const offloadInlineImages = async (node: any): Promise<any> => {
    if (typeof node === 'string') {
      if (supabaseAdmin && node.startsWith('data:image/') && node.length > 12000) {
        try {
          const mimeMatch = node.match(/^data:(image\/[a-zA-Z0-9.+-]+);base64,/);
          const contentType = mimeMatch ? mimeMatch[1] : 'image/jpeg';
          const ext = contentType.includes('png') ? 'png' : contentType.includes('webp') ? 'webp' : 'jpg';
          const cleanBase64 = node.replace(/^data:[^;]+;base64,/, '');
          const buffer = Buffer.from(cleanBase64, 'base64');
          const storagePath = `cms_auto_${Date.now()}_${Math.random().toString(36).slice(2, 7)}.${ext}`;
          const { data, error } = await supabaseAdmin.storage
            .from('fotos-registros')
            .upload(storagePath, buffer, { contentType, upsert: true, cacheControl: '31536000' });
          if (!error && data?.path) {
            const { data: pub } = supabaseAdmin.storage.from('fotos-registros').getPublicUrl(data.path);
            if (pub?.publicUrl) return pub.publicUrl;
          }
        } catch (err) {
          console.warn('[Server CMS] Inline image offload skipped:', err);
        }
      }
      return node;
    }
    if (Array.isArray(node)) {
      const out = [];
      for (const item of node) {
        out.push(await offloadInlineImages(item));
      }
      return out;
    }
    if (node && typeof node === 'object') {
      const out: Record<string, any> = {};
      for (const [k, v] of Object.entries(node)) {
        out[k] = await offloadInlineImages(v);
      }
      return out;
    }
    return node;
  };

  // Direct CMS Save to site_settings & franquicias
  app.post('/api/cms/save', async (req, res) => {
    res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, proxy-revalidate');
    try {
      const client = ensureSupabaseAdmin(res, { requireServiceRole: true });
      if (!client) return;
      const { config } = req.body;
      if (!config) {
        res.status(400).json({ error: 'config es requerido' });
        return;
      }

      const offloaded = await offloadInlineImages(config);
      const stampedConfig = {
        ...offloaded,
        _updatedAt: Math.max(Date.now(), Number(offloaded?._updatedAt) || 0),
      };

      // 1. Upsert into site_settings (native JSONB table)
      const { error: settingsErr } = await client
        .from('site_settings')
        .upsert(
          { key: 'cms_config', value: stampedConfig },
          { onConflict: 'key' }
        );

      if (settingsErr) {
        console.error('[Server CMS] Error guardando en site_settings:', settingsErr);
      }

      // 2. Also mirror into franquicias row (prefijo: 'CMS_CONFIG') for redundancy
      let mirrorSuccess = false;
      try {
        const { data: existing } = await client
          .from('franquicias')
          .select('id')
          .eq('prefijo', 'CMS_CONFIG')
          .maybeSingle();

        const jsonStr = JSON.stringify(stampedConfig);
        if (existing?.id) {
          const { error: upErr } = await client
            .from('franquicias')
            .update({ email: jsonStr, pais: 'CONFIGURACION_CMS_INBR', puede_imprimir: true })
            .eq('id', existing.id);
          mirrorSuccess = !upErr;
        } else {
          const { error: insErr } = await client
            .from('franquicias')
            .insert({ prefijo: 'CMS_CONFIG', pais: 'CONFIGURACION_CMS_INBR', email: jsonStr, puede_imprimir: true });
          mirrorSuccess = !insErr;
        }
      } catch (mirrorErr) {
        console.warn('[Server CMS] Error espejo en franquicias:', mirrorErr);
      }

      if (settingsErr && !mirrorSuccess) {
        res.status(500).json({ success: false, error: settingsErr.message });
        return;
      }

      res.json({ success: true, _updatedAt: stampedConfig._updatedAt });
    } catch (err: any) {
      console.error('[Server CMS] Excepción guardando CMS:', err);
      res.status(500).json({ error: err?.message || 'Error guardando CMS' });
    }
  });

  // Direct CMS Fetch from site_settings & franquicias (returns freshest _updatedAt)
  app.get('/api/cms/get', async (_req, res) => {
    res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, proxy-revalidate');
    res.setHeader('Pragma', 'no-cache');
    try {
      const client = ensureSupabaseAdmin(res);
      if (!client) return;
      const [settingsRes, franqRes] = await Promise.all([
        client
          .from('site_settings')
          .select('value')
          .eq('key', 'cms_config')
          .maybeSingle(),
        client
          .from('franquicias')
          .select('email')
          .eq('prefijo', 'CMS_CONFIG')
          .maybeSingle(),
      ]);

      let settingsObj: any = null;
      if (!settingsRes.error && settingsRes.data?.value) {
        settingsObj = typeof settingsRes.data.value === 'string'
          ? JSON.parse(settingsRes.data.value)
          : settingsRes.data.value;
      }

      let franqObj: any = null;
      if (!franqRes.error && franqRes.data?.email) {
        try {
          franqObj = JSON.parse(franqRes.data.email);
        } catch {}
      }

      if (settingsObj && franqObj) {
        const sTs = Number(settingsObj._updatedAt) || 0;
        const fTs = Number(franqObj._updatedAt) || 0;
        res.json({ success: true, config: fTs > sTs ? franqObj : settingsObj });
        return;
      }

      if (settingsObj) {
        res.json({ success: true, config: settingsObj });
        return;
      }

      if (franqObj) {
        res.json({ success: true, config: franqObj });
        return;
      }

      res.json({ success: false, config: null });
    } catch (err: any) {
      console.error('[Server CMS] Excepción obteniendo CMS:', err);
      res.status(500).json({ error: err?.message || 'Error obteniendo CMS' });
    }
  });

  // Chat endpoint powered by Gemini 3.8 Flash
  app.post('/api/gemini/chat', async (req, res) => {
    try {
      const { message, history } = req.body;

      if (!message || typeof message !== 'string') {
        res.status(400).json({ error: 'El mensaje es requerido y debe ser texto.' });
        return;
      }

      // Check if API key is configured
      if (!ai || !geminiApiKey) {
        res.json({
          reply: `🐾 **Bienvenido al Asistente INBR**.\n\n` +
            `Actualmente el asistente está en modo de demostración. Puedes consultar información oficial sobre:\n` +
            `• **Registro de Camadas:** Dirígete a la sección de Formularios en el menú superior.\n` +
            `• **Verificación de Microchip:** Usa el buscador central con el número de registro o microchip.\n` +
            `• **Estándares Raciales:** Visita la sección de Estándares para ver alturas y medidas de American Bully (Pocket, Standard, XL).\n\n` +
            `Para habilitar la IA completa en vivo, configura la variable \`GEMINI_API_KEY\` en el panel de configuración.`
        });
        return;
      }

      // Format conversation history for Gemini
      const formattedContents: Array<{ role: 'user' | 'model'; parts: Array<{ text: string }> }> = [];

      if (Array.isArray(history)) {
        for (const item of history.slice(-8)) { // Keep last 8 turns for context
          if (item && item.text && (item.role === 'user' || item.role === 'model')) {
            formattedContents.push({
              role: item.role,
              parts: [{ text: item.text }],
            });
          }
        }
      }

      // Append current message
      formattedContents.push({
        role: 'user',
        parts: [{ text: message }],
      });

      // Call Gemini 3.8 Flash
      const response = await ai.models.generateContent({
        model: 'gemini-3.8-flash',
        contents: formattedContents,
        config: {
          systemInstruction: INBR_SYSTEM_INSTRUCTION,
          temperature: 0.7,
          maxOutputTokens: 1024,
        },
      });

      const replyText = response.text || 'Disculpa, no pude procesar tu solicitud en este momento. Por favor intenta de nuevo.';
      res.json({ reply: replyText });
    } catch (error: any) {
      console.error('Error in /api/gemini/chat:', error);
      res.status(500).json({
        error: 'Ocurrió un error al contactar al asistente de IA.',
        details: error?.message || 'Error interno del servidor',
      });
    }
  });

  // Handle client-side routing and static assets
  if (isProd) {
    app.use(express.static(path.join(__dirname, 'dist'), {
      setHeaders: (res, filePath) => {
        if (filePath.endsWith('index.html') || filePath.endsWith('service-worker.js')) {
          res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, proxy-revalidate');
        }
      },
    }));
    app.get('*', (_req, res) => {
      res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, proxy-revalidate');
      res.sendFile(path.join(__dirname, 'dist', 'index.html'));
    });
  } else {
    // In dev mode, mount Vite middleware
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`[INBR Server] Servidor ejecutándose en http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('[INBR Server] Error al iniciar servidor:', err);
  process.exit(1);
});
