import React, { useState, useRef, useEffect } from 'react';
import { createPortal } from 'react-dom';
import { Camera, RefreshCw, Check, X, ShieldCheck, Upload, AlertCircle, FileText, User } from 'lucide-react';

export const KYCCaptureModal = ({
  isOpen,
  onClose,
  onCapture,
  mode = 'SELFIE', // 'SELFIE' | 'DOCUMENT_FRONT' | 'DOCUMENT_BACK'
  title,
  subtitle
}) => {
  const [stream, setStream] = useState(null);
  const [cameraError, setCameraError] = useState('');
  const [capturedImage, setCapturedImage] = useState(null);
  const [facingMode, setFacingMode] = useState('user'); // 'user' | 'environment'
  const videoRef = useRef(null);
  const canvasRef = useRef(null);
  const fileInputRef = useRef(null);

  const isSelfie = mode === 'SELFIE';

  const defaultTitle = isSelfie 
    ? 'Reconocimiento Facial en Vivo'
    : mode === 'DOCUMENT_FRONT' 
      ? 'Cédula de Identidad (Anverso / Foto)' 
      : 'Cédula de Identidad (Reverso)';

  const defaultSubtitle = isSelfie
    ? 'Alinea tu rostro dentro del óvalo guía y mantén la mirada al frente.'
    : 'Ubica el documento dentro del marco rectangular asegurando buena iluminación.';

  const startCamera = async (facing = facingMode) => {
    setCameraError('');
    try {
      if (stream) {
        stream.getTracks().forEach(track => track.stop());
      }
      const mediaStream = await navigator.mediaDevices.getUserMedia({
        video: {
          facingMode: facing,
          width: { ideal: 640 },
          height: { ideal: 480 }
        },
        audio: false
      });
      setStream(mediaStream);
      if (videoRef.current) {
        videoRef.current.srcObject = mediaStream;
      }
    } catch (err) {
      console.warn('[KYC Camera Error]', err);
      setCameraError('No se pudo acceder a la cámara. Concede permisos o carga una imagen.');
    }
  };

  useEffect(() => {
    if (isOpen) {
      setCapturedImage(null);
      startCamera(isSelfie ? 'user' : 'environment');
    } else {
      stopCamera();
    }
    return () => {
      stopCamera();
    };
  }, [isOpen, mode]);

  const stopCamera = () => {
    if (stream) {
      stream.getTracks().forEach(track => track.stop());
      setStream(null);
    }
  };

  const handleToggleFacing = () => {
    const nextFacing = facingMode === 'user' ? 'environment' : 'user';
    setFacingMode(nextFacing);
    startCamera(nextFacing);
  };

  const takeSnapshot = () => {
    if (!videoRef.current || !canvasRef.current) return;
    const video = videoRef.current;
    const canvas = canvasRef.current;
    canvas.width = video.videoWidth || 640;
    canvas.height = video.videoHeight || 480;

    const ctx = canvas.getContext('2d');
    if (isSelfie && facingMode === 'user') {
      // Invertir horizontalmente para efecto espejo natural
      ctx.translate(canvas.width, 0);
      ctx.scale(-1, 1);
    }
    ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
    const dataUrl = canvas.toDataURL('image/jpeg', 0.82);
    setCapturedImage(dataUrl);
  };

  const handleFileUpload = (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = (event) => {
      setCapturedImage(event.target?.result);
    };
    reader.readAsDataURL(file);
  };

  const handleConfirm = () => {
    if (!capturedImage) return;
    onCapture(capturedImage);
    stopCamera();
    onClose();
  };

  const handleRetake = () => {
    setCapturedImage(null);
    if (!stream) {
      startCamera(facingMode);
    }
  };

  if (!isOpen) return null;

  return createPortal(
    <div className="fixed inset-0 z-[9999] flex items-center justify-center p-4 bg-slate-950/80 backdrop-blur-sm animate-in fade-in duration-200">
      <div className="relative w-full max-w-lg bg-white rounded-3xl shadow-2xl border border-slate-200 overflow-hidden flex flex-col max-h-[92vh]">
        
        {/* Header */}
        <div className="px-6 py-5 border-b border-slate-100 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-2xl bg-orange-50 border border-orange-100 flex items-center justify-center text-orange-600">
              {isSelfie ? <User className="w-5 h-5" /> : <FileText className="w-5 h-5" />}
            </div>
            <div>
              <h3 className="text-base font-bold text-slate-900">{title || defaultTitle}</h3>
              <p className="text-xs text-slate-500">{subtitle || defaultSubtitle}</p>
            </div>
          </div>
          <button
            onClick={() => { stopCamera(); onClose(); }}
            className="p-2 text-slate-400 hover:text-slate-600 hover:bg-slate-100 rounded-xl transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Viewfinder / Capture Canvas */}
        <div className="relative bg-slate-950 flex items-center justify-center min-h-[320px] aspect-4/3 overflow-hidden">
          {capturedImage ? (
            <div className="relative w-full h-full flex items-center justify-center">
              <img
                src={capturedImage}
                alt="Captura KYC"
                className="w-full h-full object-contain"
              />
              <div className="absolute top-4 left-4 bg-emerald-600/90 backdrop-blur-xs text-white text-[11px] font-bold px-3 py-1 rounded-full flex items-center gap-1.5 shadow-md">
                <Check className="w-3.5 h-3.5" />
                <span>Captura Lista para Confirmar</span>
              </div>
            </div>
          ) : cameraError ? (
            <div className="p-8 text-center space-y-4 max-w-xs text-slate-300">
              <AlertCircle className="w-12 h-12 text-amber-400 mx-auto" />
              <p className="text-xs">{cameraError}</p>
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="px-4 py-2.5 bg-orange-600 hover:bg-orange-700 text-white rounded-xl text-xs font-bold transition flex items-center gap-2 mx-auto"
              >
                <Upload className="w-4 h-4" />
                <span>Subir Foto desde Archivo</span>
              </button>
            </div>
          ) : (
            <div className="relative w-full h-full flex items-center justify-center">
              <video
                ref={videoRef}
                autoPlay
                playsInline
                muted
                className={`w-full h-full object-cover ${isSelfie && facingMode === 'user' ? 'scale-x-[-1]' : ''}`}
              />

              {/* Guía Visual Overlay */}
              {isSelfie ? (
                <div className="absolute inset-0 pointer-events-none flex items-center justify-center">
                  <div className="w-48 h-64 border-2 border-dashed border-orange-400/80 rounded-full shadow-[0_0_0_9999px_rgba(15,23,42,0.45)]">
                    <div className="w-full h-full flex items-end justify-center pb-3">
                      <span className="text-[10px] font-bold tracking-wider text-orange-200 uppercase bg-slate-900/60 px-2.5 py-0.5 rounded-full">
                        Rostro al centro
                      </span>
                    </div>
                  </div>
                </div>
              ) : (
                <div className="absolute inset-0 pointer-events-none flex items-center justify-center p-6">
                  <div className="w-full max-w-sm aspect-[1.58/1] border-2 border-dashed border-emerald-400/80 rounded-2xl shadow-[0_0_0_9999px_rgba(15,23,42,0.45)]">
                    <div className="w-full h-full flex items-end justify-center pb-3">
                      <span className="text-[10px] font-bold tracking-wider text-emerald-200 uppercase bg-slate-900/60 px-2.5 py-0.5 rounded-full">
                        Encuadrar documento
                      </span>
                    </div>
                  </div>
                </div>
              )}
            </div>
          )}

          {/* Hidden Canvas for JPEG compression */}
          <canvas ref={canvasRef} className="hidden" />
          <input
            ref={fileInputRef}
            type="file"
            accept="image/*"
            className="hidden"
            onChange={handleFileUpload}
          />
        </div>

        {/* Footer Actions */}
        <div className="p-5 border-t border-slate-100 bg-slate-50 flex items-center justify-between gap-3">
          {capturedImage ? (
            <>
              <button
                type="button"
                onClick={handleRetake}
                className="px-4 py-2.5 bg-white hover:bg-slate-100 text-slate-700 border border-slate-200 rounded-xl text-xs font-bold transition flex items-center gap-2"
              >
                <RefreshCw className="w-4 h-4" />
                <span>Volver a Tomar</span>
              </button>
              <button
                type="button"
                onClick={handleConfirm}
                className="px-6 py-2.5 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl text-xs font-bold transition flex items-center gap-2 shadow-sm"
              >
                <Check className="w-4 h-4" />
                <span>Usar Esta Captura</span>
              </button>
            </>
          ) : (
            <>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="p-2.5 bg-white hover:bg-slate-100 text-slate-600 border border-slate-200 rounded-xl transition"
                  title="Subir archivo"
                >
                  <Upload className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={handleToggleFacing}
                  className="p-2.5 bg-white hover:bg-slate-100 text-slate-600 border border-slate-200 rounded-xl transition"
                  title="Girar cámara"
                >
                  <RefreshCw className="w-4 h-4" />
                </button>
              </div>

              <button
                type="button"
                onClick={takeSnapshot}
                disabled={Boolean(cameraError)}
                className="px-6 py-2.5 bg-orange-600 hover:bg-orange-700 disabled:opacity-50 text-white rounded-xl text-xs font-bold transition flex items-center gap-2 shadow-sm"
              >
                <Camera className="w-4 h-4" />
                <span>Capturar Fotografía</span>
              </button>
            </>
          )}
        </div>

      </div>
    </div>,
    document.body
  );
};
