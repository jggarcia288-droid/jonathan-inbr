import html2canvas from 'html2canvas';
import { jsPDF } from 'jspdf';

export interface CaptureArtboardOptions {
  transparent?: boolean;
  scale?: number;
  backgroundColor?: string | null;
}

/**
 * Captures a fixed-size artboard DOM element at full native logical pixel size
 * inside a detached unscaled staging wrapper, guaranteeing ~300+ DPI sharpness
 * regardless of current responsive zoom or viewport width.
 */
export async function captureArtboardCanvas(
  elementId: string,
  options: CaptureArtboardOptions = {}
): Promise<HTMLCanvasElement> {
  let sourceEl = document.getElementById(elementId);
  if (!sourceEl) {
    for (let i = 0; i < 12; i++) {
      await new Promise((r) => setTimeout(r, 100));
      sourceEl = document.getElementById(elementId);
      if (sourceEl) break;
    }
  }

  if (!sourceEl) {
    throw new Error(`No se encontró el lienzo #${elementId} en pantalla.`);
  }

  if (document.fonts?.ready) {
    try {
      await document.fonts.ready;
    } catch {}
  }

  const naturalW =
    Number(sourceEl.getAttribute('data-artboard-width')) ||
    sourceEl.offsetWidth ||
    1120;
  const naturalH =
    Number(sourceEl.getAttribute('data-artboard-height')) ||
    sourceEl.offsetHeight ||
    1584;

  // Create unscaled staging container offscreen
  const staging = document.createElement('div');
  staging.style.position = 'fixed';
  staging.style.left = '-20000px';
  staging.style.top = '0';
  staging.style.width = `${naturalW}px`;
  staging.style.height = `${naturalH}px`;
  staging.style.margin = '0';
  staging.style.padding = '0';
  staging.style.overflow = 'hidden';
  staging.style.pointerEvents = 'none';
  staging.style.zIndex = '-1';
  staging.style.background = 'transparent';

  const clone = sourceEl.cloneNode(true) as HTMLElement;
  clone.id = `${elementId}__export_clone`;
  clone.style.width = `${naturalW}px`;
  clone.style.height = `${naturalH}px`;
  clone.style.minWidth = `${naturalW}px`;
  clone.style.minHeight = `${naturalH}px`;
  clone.style.maxWidth = `${naturalW}px`;
  clone.style.maxHeight = `${naturalH}px`;
  clone.style.transform = 'none';
  clone.style.margin = '0';

  // Strip edit rings, handles, and ignore markers from clone
  clone
    .querySelectorAll('[data-html2canvas-ignore="true"], .canvas-edit-overlay, .designer-corner-handle, .designer-mini-toolbar, .pedigree-corner-handle')
    .forEach((node) => node.remove());

  staging.appendChild(clone);
  document.body.appendChild(staging);

  try {
    // Wait for all images inside clone to load/decode
    const imgs = Array.from(clone.querySelectorAll('img'));
    imgs.forEach((img) => {
      try {
        if (!img.crossOrigin) img.crossOrigin = 'anonymous';
      } catch {}
    });

    await Promise.all(
      imgs.map((img) => {
        if (img.complete && img.naturalWidth > 0) return Promise.resolve();
        return new Promise((resolve) => {
          img.onload = () => resolve(true);
          img.onerror = () => resolve(false);
          setTimeout(() => resolve(false), 1200);
        });
      })
    );

    const bg =
      options.transparent
        ? null
        : options.backgroundColor !== undefined
        ? options.backgroundColor
        : '#FFFFFF';

    const targetScale = options.scale ?? 2.4;

    try {
      return await html2canvas(clone, {
        scale: targetScale,
        width: naturalW,
        height: naturalH,
        windowWidth: naturalW,
        windowHeight: naturalH,
        scrollX: 0,
        scrollY: 0,
        useCORS: true,
        allowTaint: false,
        backgroundColor: bg,
        logging: false,
      });
    } catch (firstErr) {
      console.warn('High-res capture fallback to scale 2:', firstErr);
      return await html2canvas(clone, {
        scale: 2,
        width: naturalW,
        height: naturalH,
        windowWidth: naturalW,
        windowHeight: naturalH,
        useCORS: true,
        allowTaint: false,
        backgroundColor: bg,
        logging: false,
      });
    }
  } finally {
    staging.remove();
  }
}

/**
 * Exports one or more canvases cleanly to high-resolution PNG/JPEG PDF
 * without stretching or distortion.
 */
export async function exportCanvasListToPdf(
  pages: Array<{
    canvas: HTMLCanvasElement;
    orientation: 'portrait' | 'landscape';
    format: 'a4' | 'letter' | [number, number];
    transparent?: boolean;
  }>,
  filename: string,
  metadata?: { title?: string; subject?: string }
): Promise<void> {
  if (pages.length === 0) throw new Error('Sin páginas para exportar');

  const first = pages[0];
  const pdf = new jsPDF({
    orientation: first.orientation,
    unit: 'mm',
    format: first.format,
    compress: true,
  });

  if (metadata) {
    pdf.setProperties({
      title: metadata.title || 'Documento Oficial INBR',
      subject: metadata.subject || 'International Breeds Registry (INBR)',
      author: 'International Breeds Registry (INBR)',
      creator: 'INBR Official High-DPI Studio',
    });
  }

  pages.forEach((p, idx) => {
    if (idx > 0) {
      pdf.addPage(p.format, p.orientation);
    }

    let pageW = 210;
    let pageH = 297;
    if (Array.isArray(p.format)) {
      pageW = p.orientation === 'landscape' ? Math.max(p.format[0], p.format[1]) : Math.min(p.format[0], p.format[1]);
      pageH = p.orientation === 'landscape' ? Math.min(p.format[0], p.format[1]) : Math.max(p.format[0], p.format[1]);
    } else if (p.format === 'letter') {
      pageW = p.orientation === 'portrait' ? 215.9 : 279.4;
      pageH = p.orientation === 'portrait' ? 279.4 : 215.9;
    } else {
      pageW = p.orientation === 'portrait' ? 210 : 297;
      pageH = p.orientation === 'portrait' ? 297 : 210;
    }

    // Use PNG for ultra-crisp typography and metallic borders (zero JPEG halos)
    let dataUrl = '';
    let imgType: 'PNG' | 'JPEG' = 'PNG';
    try {
      dataUrl = p.canvas.toDataURL('image/png');
    } catch {
      imgType = 'JPEG';
      dataUrl = p.canvas.toDataURL('image/jpeg', 0.98);
    }

    // Preserve exact aspect ratio centered cleanly on target page
    const canvasRatio = p.canvas.width / Math.max(1, p.canvas.height);
    const pageRatio = pageW / pageH;
    let drawW = pageW;
    let drawH = pageH;
    let offsetX = 0;
    let offsetY = 0;

    if (Math.abs(canvasRatio - pageRatio) > 0.01) {
      if (canvasRatio > pageRatio) {
        drawW = pageW;
        drawH = pageW / canvasRatio;
        offsetY = (pageH - drawH) / 2;
      } else {
        drawH = pageH;
        drawW = pageH * canvasRatio;
        offsetX = (pageW - drawW) / 2;
      }
    }

    pdf.addImage(dataUrl, imgType, offsetX, offsetY, drawW, drawH, undefined, 'FAST');
  });

  pdf.save(filename);
}

export function downloadCanvasAsPng(canvas: HTMLCanvasElement, filename: string): void {
  const url = canvas.toDataURL('image/png');
  const link = document.createElement('a');
  link.href = url;
  link.download = filename.endsWith('.png') ? filename : `${filename}.png`;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
}

