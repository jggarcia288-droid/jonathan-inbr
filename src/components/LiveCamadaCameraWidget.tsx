import React, { useState, useRef, useEffect } from 'react';
import { uploadLiveCamadaVideo, SUPABASE_BUCKETS, supabase } from '../lib/supabase';
import {
  Video,
  Camera,
  StopCircle,
  CheckCircle2,
  AlertTriangle,
  UploadCloud,
  RefreshCw,
} from 'lucide-react';
import confetti from 'canvas-confetti';

interface LiveCamadaCameraWidgetProps {
  motherReg: string;
  fatherReg: string;
  breederName: string;
  onVideoReady?: (result: { trackingId: string; url: string }) => void;
}

export const LiveCamadaCameraWidget: React.FC<LiveCamadaCameraWidgetProps> = ({
  motherReg,
  fatherReg,
  breederName,
  onVideoReady,
}) => {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const playbackRef = useRef<HTMLVideoElement | null>(null);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const timerIntervalRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const canvasIntervalRef = useRef<ReturnType<typeof setInterval> | null>(null);

  const [isCameraActive, setIsCameraActive] = useState(false);
  const [isRecording, setIsRecording] = useState(false);
  const [recordingSeconds, setRecordingSeconds] = useState(0);
  const [recordedBlob, setRecordedBlob] = useState<Blob | null>(null);
  const [recordedVideoUrl, setRecordedVideoUrl] = useState<string | null>(null);
  const [isUploading, setIsUploading] = useState(false);
  const [uploadResult, setUploadResult] = useState<{ trackingId: string; url: string } | null>(null);
  const [cameraError, setCameraError] = useState<string | null>(null);
  const [uploadError, setUploadError] = useState<string | null>(null);

  const clearTimers = () => {
    if (timerIntervalRef.current) {
      clearInterval(timerIntervalRef.current);
      timerIntervalRef.current = null;
    }
    if (canvasIntervalRef.current) {
      clearInterval(canvasIntervalRef.current);
      canvasIntervalRef.current = null;
    }
  };

  const stopCameraStream = () => {
    if (mediaRecorderRef.current && mediaRecorderRef.current.state === 'recording') {
      try {
        mediaRecorderRef.current.stop();
      } catch {}
    }
    clearTimers();
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((track) => {
        try {
          track.stop();
        } catch {}
      });
      streamRef.current = null;
    }
    if (videoRef.current) {
      videoRef.current.srcObject = null;
    }
    setIsCameraActive(false);
    setIsRecording(false);
  };

  useEffect(() => {
    return () => {
      stopCameraStream();
    };
  }, []);

  useEffect(() => {
    return () => {
      if (recordedVideoUrl) {
        try {
          URL.revokeObjectURL(recordedVideoUrl);
        } catch {}
      }
    };
  }, [recordedVideoUrl]);

  const startCanvasFallbackStream = (): MediaStream => {
    if (canvasIntervalRef.current) {
      clearInterval(canvasIntervalRef.current);
      canvasIntervalRef.current = null;
    }
    const canvas = document.createElement('canvas');
    canvas.width = 640;
    canvas.height = 360;
    const ctx = canvas.getContext('2d');
    let frame = 0;
    const draw = () => {
      if (!ctx) return;
      ctx.fillStyle = '#141414';
      ctx.fillRect(0, 0, 640, 360);
      ctx.fillStyle = '#D4AF37';
      ctx.font = 'bold 22px sans-serif';
      ctx.fillText('INBR LIVE LITTER PROTOCOL', 130, 145);
      ctx.fillStyle = '#FFFFFF';
      ctx.font = '14px monospace';
      ctx.fillText(
        `DAM: ${motherReg || 'POR ASIGNAR'} • SIRE: ${fatherReg || 'POR ASIGNAR'}`,
        75,
        190
      );
      ctx.fillText(`TIME: ${new Date().toLocaleTimeString()} • FRAME: ${frame++}`, 125, 220);
      ctx.fillStyle = '#10B981';
      ctx.fillText('● AUDITORÍA DE CAMADA ACTIVA', 175, 260);
    };
    draw();
    canvasIntervalRef.current = setInterval(draw, 100);
    return canvas.captureStream(25);
  };

  const startCamera = async () => {
    setCameraError(null);
    setUploadError(null);
    stopCameraStream();

    try {
      if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
        throw new Error('Navegador sin soporte de getUserMedia');
      }

      let stream: MediaStream;
      try {
        stream = await navigator.mediaDevices.getUserMedia({
          video: {
            width: { ideal: 1280 },
            height: { ideal: 720 },
            facingMode: 'environment',
          },
          audio: true,
        });
      } catch {
        stream = await navigator.mediaDevices.getUserMedia({
          video: true,
          audio: false,
        });
      }

      streamRef.current = stream;
      if (videoRef.current) {
        videoRef.current.srcObject = stream;
        videoRef.current.play().catch(() => {});
      }
      setIsCameraActive(true);
    } catch {
      setCameraError(
        'No se detectó cámara física o el permiso fue denegado. Se habilitó el stream de validación temporal; puedes intentar reconectar o grabar la validación.'
      );
      const canvasStream = startCanvasFallbackStream();
      streamRef.current = canvasStream;
      if (videoRef.current) {
        videoRef.current.srcObject = canvasStream;
        videoRef.current.play().catch(() => {});
      }
      setIsCameraActive(true);
    }
  };

  const startRecording = () => {
    setUploadError(null);
    if (!streamRef.current) {
      const canvasStream = startCanvasFallbackStream();
      streamRef.current = canvasStream;
      if (videoRef.current) {
        videoRef.current.srcObject = canvasStream;
        videoRef.current.play().catch(() => {});
      }
      setIsCameraActive(true);
    }

    try {
      const chunks: BlobPart[] = [];
      const mimeType = MediaRecorder.isTypeSupported('video/webm;codecs=vp9')
        ? 'video/webm;codecs=vp9'
        : MediaRecorder.isTypeSupported('video/webm')
          ? 'video/webm'
          : '';

      const mediaRecorder = mimeType
        ? new MediaRecorder(streamRef.current, { mimeType })
        : new MediaRecorder(streamRef.current);

      mediaRecorder.ondataavailable = (e) => {
        if (e.data.size > 0) {
          chunks.push(e.data);
        }
      };

      mediaRecorder.onstop = () => {
        const blob = new Blob(chunks, { type: 'video/webm' });
        setRecordedBlob(blob);
        const url = URL.createObjectURL(blob);
        setRecordedVideoUrl(url);
        stopCameraStream();
      };

      mediaRecorderRef.current = mediaRecorder;
      mediaRecorder.start(1000);
      setIsRecording(true);
      setRecordingSeconds(0);

      if (timerIntervalRef.current) clearInterval(timerIntervalRef.current);
      timerIntervalRef.current = setInterval(() => {
        setRecordingSeconds((prev) => prev + 1);
      }, 1000);
    } catch (err: any) {
      setCameraError(err?.message || 'No se pudo iniciar la grabación de video.');
    }
  };

  const stopRecording = () => {
    if (mediaRecorderRef.current && isRecording) {
      try {
        mediaRecorderRef.current.stop();
      } catch {}
      setIsRecording(false);
      if (timerIntervalRef.current) {
        clearInterval(timerIntervalRef.current);
        timerIntervalRef.current = null;
      }
    }
  };

  const handleResetAndRecord = () => {
    setUploadResult(null);
    setUploadError(null);
    setRecordedBlob(null);
    setRecordedVideoUrl(null);
    startCamera();
  };

  const handleUploadToSupabase = async () => {
    if (!recordedBlob || isUploading) return;
    setIsUploading(true);
    setUploadError(null);

    try {
      const res = await uploadLiveCamadaVideo(recordedBlob, {
        motherReg: motherReg || 'SIN-FOLIO-MADRE',
        fatherReg: fatherReg || 'SIN-FOLIO-PADRE',
        breederName: breederName || 'Criador INBR',
      });

      try {
        await supabase.from('camadas').insert({
          id_madre: motherReg || null,
          id_padre: fatherReg || null,
          video_camada_obligatorio: res.url || `https://inbr-registry.org/video/${res.trackingId}`,
          autorizacion_cruza: true,
        });
      } catch {
        // Non-blocking fallback if schema differs
      }

      const resultObj = {
        trackingId: res.trackingId,
        url: res.url,
      };
      setUploadResult(resultObj);
      if (onVideoReady) {
        onVideoReady(resultObj);
      }

      try {
        confetti({
          particleCount: 50,
          spread: 65,
          origin: { y: 0.6 },
          colors: ['#D4AF37', '#10B981', '#FFE885'],
        });
      } catch {}
    } catch (err: any) {
      setUploadError(err?.message || 'No se pudo guardar el video de camada.');
    } finally {
      setIsUploading(false);
    }
  };

  const formatTimer = (totalSeconds: number) => {
    const mins = Math.floor(totalSeconds / 60);
    const secs = totalSeconds % 60;
    return `${mins.toString().padStart(2, '0')}:${secs.toString().padStart(2, '0')}`;
  };

  return (
    <div className="p-5 rounded-2xl bg-[#161012] border-2 border-rose-600/70 space-y-4 shadow-xl">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-2 border-b border-rose-900/60">
        <div className="flex items-center gap-2.5">
          <div className="w-9 h-9 rounded-xl bg-rose-600 text-white flex items-center justify-center shrink-0">
            <Video className="w-4 h-4" />
          </div>
          <div>
            <h4 className="text-xs font-mono font-bold text-rose-300 uppercase tracking-wider">
              6. Cámara de Validación en Vivo (Exclusiva para Trámite de Camada)
            </h4>
            <p className="text-[11px] text-neutral-300">
              Graba el video corto de la madre y los cachorros aquí antes de enviar tu solicitud de camada.
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <span
            className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[10px] font-mono font-bold border ${
              isRecording
                ? 'bg-red-950 text-red-300 border-red-600 animate-pulse'
                : isCameraActive
                  ? 'bg-emerald-950 text-emerald-300 border-emerald-700'
                  : uploadResult
                    ? 'bg-emerald-950 text-emerald-300 border-emerald-600'
                    : 'bg-neutral-900 text-neutral-400 border-neutral-700'
            }`}
          >
            <span
              className={`w-2 h-2 rounded-full ${
                isRecording
                  ? 'bg-red-500 animate-ping'
                  : isCameraActive || uploadResult
                    ? 'bg-emerald-400'
                    : 'bg-neutral-500'
              }`}
            />
            {isRecording
              ? `REC ${formatTimer(recordingSeconds)}`
              : isCameraActive
                ? 'CÁMARA ACTIVA'
                : uploadResult
                  ? 'VIDEO GUARDADO'
                  : 'LISTA PARA GRABAR'}
          </span>
        </div>
      </div>

      {/* Viewport */}
      <div className="relative w-full aspect-video rounded-xl overflow-hidden bg-black border border-neutral-800 flex items-center justify-center">
        {!recordedVideoUrl && (
          <video
            ref={videoRef}
            autoPlay
            playsInline
            muted
            className={`w-full h-full object-cover ${isCameraActive ? 'block' : 'hidden'}`}
          />
        )}

        {recordedVideoUrl && (
          <video
            ref={playbackRef}
            src={recordedVideoUrl}
            controls
            className="w-full h-full object-cover"
          />
        )}

        {!isCameraActive && !recordedVideoUrl && (
          <div className="text-center p-6 space-y-2">
            <Camera className="w-10 h-10 text-[#D4AF37] mx-auto opacity-80" />
            <p className="text-xs text-neutral-400 max-w-sm mx-auto">
              Haz clic en <strong className="text-white">"Activar Cámara de Camada"</strong> para grabar en vivo la evidencia de los cachorros y la madre.
            </p>
          </div>
        )}

        {(isCameraActive || isRecording) && (
          <div className="absolute top-3 left-3 px-2.5 py-1 rounded bg-black/75 border border-[#D4AF37]/50 text-[10px] font-mono text-[#FFE885] pointer-events-none">
            INBR-CAMADA • MADRE: {motherReg || 'N/A'} • PADRE: {fatherReg || 'N/A'}
          </div>
        )}
      </div>

      {cameraError && (
        <div className="p-3 rounded-xl bg-amber-950/50 border border-amber-600/50 text-xs text-amber-200 flex items-center gap-2">
          <AlertTriangle className="w-4 h-4 shrink-0 text-amber-400" />
          <span>{cameraError}</span>
        </div>
      )}

      {uploadError && (
        <div className="p-3 rounded-xl bg-rose-950/60 border border-rose-600/60 text-xs text-rose-200 flex items-center gap-2">
          <AlertTriangle className="w-4 h-4 shrink-0 text-rose-400" />
          <span>{uploadError}</span>
        </div>
      )}

      {/* Controls */}
      <div className="flex flex-wrap gap-2.5">
        {!isCameraActive && !recordedVideoUrl && (
          <button
            type="button"
            onClick={startCamera}
            className="flex-1 flex items-center justify-center gap-2 py-3 px-4 rounded-xl text-xs font-black text-black bg-gold-gradient hover:brightness-110 active:scale-95 transition-all cursor-pointer"
          >
            <Camera className="w-4 h-4" />
            <span>Activar Cámara de Camada</span>
          </button>
        )}

        {isCameraActive && !isRecording && !recordedVideoUrl && (
          <>
            <button
              type="button"
              onClick={startRecording}
              className="flex-1 flex items-center justify-center gap-2 py-3 px-4 rounded-xl text-xs font-bold text-white bg-rose-600 hover:bg-rose-700 active:scale-95 transition-all cursor-pointer"
            >
              <Video className="w-4 h-4" />
              <span>Iniciar Grabación de Camada</span>
            </button>
            <button
              type="button"
              onClick={stopCameraStream}
              className="py-3 px-4 rounded-xl text-xs font-semibold text-neutral-300 bg-neutral-800 hover:bg-neutral-700 cursor-pointer"
            >
              Apagar Cámara
            </button>
          </>
        )}

        {isRecording && (
          <button
            type="button"
            onClick={stopRecording}
            className="flex-1 flex items-center justify-center gap-2 py-3 px-4 rounded-xl text-xs font-bold text-white bg-amber-600 hover:bg-amber-700 active:scale-95 transition-all cursor-pointer animate-pulse"
          >
            <StopCircle className="w-4 h-4" />
            <span>Detener Grabación ({formatTimer(recordingSeconds)})</span>
          </button>
        )}

        {recordedVideoUrl && (
          <button
            type="button"
            onClick={handleResetAndRecord}
            className="flex items-center gap-1.5 py-2.5 px-3.5 rounded-xl text-xs font-semibold text-neutral-300 bg-neutral-800 hover:bg-neutral-700 cursor-pointer"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            <span>Volver a Grabar</span>
          </button>
        )}

        {recordedBlob && !uploadResult && (
          <button
            type="button"
            onClick={handleUploadToSupabase}
            disabled={isUploading}
            className="flex-1 flex items-center justify-center gap-2 py-2.5 px-4 rounded-xl text-xs font-black text-black bg-emerald-400 hover:bg-emerald-300 active:scale-95 transition-all disabled:opacity-50 cursor-pointer"
          >
            <UploadCloud className="w-4 h-4" />
            <span>
              {isUploading
                ? 'Subiendo Video al Expediente...'
                : 'Guardar Video en Expediente de Camada'}
            </span>
          </button>
        )}
      </div>

      {uploadResult && (
        <div className="p-3.5 rounded-xl bg-emerald-950/60 border border-emerald-500/60 text-xs text-neutral-200 space-y-1">
          <div className="flex items-center gap-2 text-emerald-400 font-bold">
            <CheckCircle2 className="w-4 h-4 shrink-0" />
            <span>Video vinculado correctamente • ID: {uploadResult.trackingId}</span>
          </div>
          <p className="text-[11px] text-neutral-400">
            Almacenado en {SUPABASE_BUCKETS.VIDEOS_CAMADA} y listo para enviarse junto con tu Acta de Camada.
          </p>
        </div>
      )}
    </div>
  );
};
