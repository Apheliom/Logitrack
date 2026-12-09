import React, { useState } from 'react';
import { useNavigate, useSearchParams, Link } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { LogiTrackLogo } from '../components/Brand/LogiTrackLogo';
import { KYCCaptureModal } from '../components/KYC/KYCCaptureModal';
import {
  Truck,
  User,
  Mail,
  Lock,
  Phone,
  ArrowRight,
  ShieldCheck,
  Camera,
  FileText,
  CheckCircle2,
  RefreshCw,
  AlertCircle
} from 'lucide-react';

export const RegisterPage = () => {
  const [formData, setFormData] = useState({
    full_name: '',
    email: '',
    password: '',
    role: 'CLIENT',
    phone: '',
    vehicle_type: 'MOTORCYCLE',
    license_plate: ''
  });

  const [kycData, setKycData] = useState({
    selfie: null,
    docFront: null,
    docBack: null
  });

  const [modalConfig, setModalConfig] = useState({
    isOpen: false,
    mode: 'SELFIE'
  });

  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const { register } = useAuth();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const redirectPath = searchParams.get('redirect');
  const checkoutFlag = searchParams.get('checkout');
  const safeRedirect = redirectPath && redirectPath.startsWith('/')
    ? `${redirectPath}${checkoutFlag === '1' ? '?checkout=1' : ''}`
    : null;
  const loginLink = redirectPath
    ? `/login?redirect=${encodeURIComponent(redirectPath)}${checkoutFlag === '1' ? '&checkout=1' : ''}`
    : '/login';

  const set = (key, val) => setFormData(prev => ({ ...prev, [key]: val }));

  const openKycModal = (mode) => {
    setModalConfig({ isOpen: true, mode });
  };

  const handleKycCaptured = (dataUrl) => {
    if (modalConfig.mode === 'SELFIE') {
      setKycData(prev => ({ ...prev, selfie: dataUrl }));
    } else if (modalConfig.mode === 'DOCUMENT_FRONT') {
      setKycData(prev => ({ ...prev, docFront: dataUrl }));
    } else if (modalConfig.mode === 'DOCUMENT_BACK') {
      setKycData(prev => ({ ...prev, docBack: dataUrl }));
    }
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');

    if (formData.role === 'DRIVER' && (!kycData.selfie || !kycData.docFront)) {
      setError('Atención: Los repartidores deben completar la selfie en vivo y la captura de cédula de identidad para verificación pericial.');
      return;
    }

    setLoading(true);
    try {
      const payload = {
        ...formData,
        kyc_selfie: kycData.selfie,
        kyc_document_front: kycData.docFront,
        kyc_document_back: kycData.docBack
      };

      const user = await register(payload);
      if (safeRedirect) navigate(safeRedirect, { replace: true });
      else if (user.role === 'ADMIN') navigate('/admin');
      else if (user.role === 'DRIVER') navigate('/driver');
      else navigate('/store');
    } catch (err) {
      setError(err.message || 'Error durante el registro.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#FFFBF7] flex flex-col justify-center py-8 sm:py-10 sm:px-6 lg:px-8">
      <div className="sm:mx-auto sm:w-full sm:max-w-xl text-center px-4">
        <div className="inline-block">
          <LogiTrackLogo size="lg" variant="full" />
        </div>
        <h2 className="mt-4 text-xl sm:text-2xl font-extrabold text-slate-900 tracking-tight">
          Registro en Plataforma Logística
        </h2>
        <p className="mt-1 text-xs text-slate-500">
          Alta de usuarios con verificación biométrica KYC y control vehicular
        </p>
      </div>

      <div className="mt-5 sm:mt-6 sm:mx-auto sm:w-full sm:max-w-xl px-4">
        <div className="bg-white py-6 sm:py-8 px-5 sm:px-8 border border-orange-100/90 rounded-3xl shadow-elevated space-y-6">

          {error && (
            <div className="p-3.5 rounded-2xl bg-rose-50 border border-rose-200 text-rose-700 text-xs font-semibold flex items-center gap-2">
              <AlertCircle className="w-4 h-4 shrink-0 text-rose-600" />
              <span>{error}</span>
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-5">
            
            {/* Sección 1: Datos de Acceso */}
            <div className="space-y-4">
              <h3 className="text-xs font-bold text-slate-400 uppercase tracking-wider">
                1. Credenciales y Perfil
              </h3>

              <div>
                <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1.5">
                  Nombre Completo *
                </label>
                <div className="relative">
                  <User className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
                  <input
                    type="text"
                    required
                    placeholder="Ej. Roberto Sánchez"
                    value={formData.full_name}
                    onChange={e => set('full_name', e.target.value)}
                    className="w-full pl-10 pr-4 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-orange-500/20 focus:border-orange-500 transition font-medium"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1.5">
                  Correo Electrónico *
                </label>
                <div className="relative">
                  <Mail className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
                  <input
                    type="email"
                    required
                    placeholder="usuario@logitrack.com"
                    value={formData.email}
                    onChange={e => set('email', e.target.value)}
                    className="w-full pl-10 pr-4 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-orange-500/20 focus:border-orange-500 transition font-medium"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1.5">
                    Contraseña *
                  </label>
                  <div className="relative">
                    <Lock className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
                    <input
                      type="password"
                      required
                      placeholder="Mínimo 6 caracteres"
                      value={formData.password}
                      onChange={e => set('password', e.target.value)}
                      className="w-full pl-10 pr-4 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-orange-500/20 focus:border-orange-500 transition font-medium"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1.5">
                    Teléfono Móvil
                  </label>
                  <div className="relative">
                    <Phone className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
                    <input
                      type="text"
                      placeholder="+58 412 0000000"
                      value={formData.phone}
                      onChange={e => set('phone', e.target.value)}
                      className="w-full pl-10 pr-4 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-orange-500/20 focus:border-orange-500 transition font-medium"
                    />
                  </div>
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1.5">
                  Rol en el Sistema *
                </label>
                <select
                  value={formData.role}
                  onChange={e => set('role', e.target.value)}
                  className="w-full px-4 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-sm text-slate-900 font-semibold focus:outline-none focus:ring-2 focus:ring-orange-500/20 focus:border-orange-500 transition"
                >
                  <option value="CLIENT">Cliente (Comprador & Destinatario)</option>
                  <option value="DRIVER">Repartidor (Conductor de Flota)</option>
                </select>
              </div>
            </div>

            {/* Sección Vehículo para Conductor */}
            {formData.role === 'DRIVER' && (
              <div className="p-4 bg-orange-50/60 border border-orange-200/70 rounded-2xl space-y-3 animate-in fade-in">
                <div className="flex items-center gap-2 text-orange-700 font-bold text-xs uppercase tracking-wider">
                  <Truck className="w-4 h-4" />
                  <span>Datos Operativos de la Unidad</span>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-[11px] font-bold text-slate-600 uppercase tracking-wider mb-1">
                      Tipo de Vehículo
                    </label>
                    <select
                      value={formData.vehicle_type}
                      onChange={e => set('vehicle_type', e.target.value)}
                      className="w-full px-3 py-2 bg-white border border-slate-200 rounded-xl text-xs font-medium text-slate-900 focus:ring-2 focus:ring-orange-500/20"
                    >
                      <option value="MOTORCYCLE">Motocicleta</option>
                      <option value="VAN">Furgoneta</option>
                      <option value="CAR">Automóvil</option>
                      <option value="BICYCLE">Bicicleta</option>
                    </select>
                  </div>
                  <div>
                    <label className="block text-[11px] font-bold text-slate-600 uppercase tracking-wider mb-1">
                      Placa / Matrícula
                    </label>
                    <input
                      type="text"
                      placeholder="ABC-123"
                      value={formData.license_plate}
                      onChange={e => set('license_plate', e.target.value)}
                      className="w-full px-3 py-2 bg-white border border-slate-200 rounded-xl text-xs font-medium text-slate-900 focus:ring-2 focus:ring-orange-500/20"
                    />
                  </div>
                </div>
              </div>
            )}

            {/* Sección 2: Módulo KYC Biométrico y Cédula */}
            <div className="space-y-3 pt-2">
              <div className="flex items-center justify-between">
                <h3 className="text-xs font-bold text-slate-400 uppercase tracking-wider flex items-center gap-1.5">
                  <ShieldCheck className="w-3.5 h-3.5 text-orange-600" />
                  <span>2. Validación de Identidad KYC</span>
                </h3>
                <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${formData.role === 'DRIVER' ? 'bg-amber-100 text-amber-800' : 'bg-slate-100 text-slate-600'}`}>
                  {formData.role === 'DRIVER' ? 'Requerido para Flota' : 'Opcional para Cliente'}
                </span>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {/* Selfie Card */}
                <div className="p-4 border border-slate-200 rounded-2xl bg-slate-50/70 flex flex-col justify-between space-y-3">
                  <div>
                    <span className="text-xs font-bold text-slate-800 block">Reconocimiento Facial</span>
                    <p className="text-[11px] text-slate-500 mt-0.5">Selfie en vivo desde tu cámara web con marco guía.</p>
                  </div>

                  {kycData.selfie ? (
                    <div className="space-y-2">
                      <div className="relative h-28 rounded-xl overflow-hidden border border-emerald-300 bg-slate-900">
                        <img src={kycData.selfie} alt="Selfie" className="w-full h-full object-cover" />
                        <div className="absolute bottom-1.5 left-1.5 bg-emerald-600 text-white text-[9px] font-bold px-2 py-0.5 rounded-md flex items-center gap-1">
                          <CheckCircle2 className="w-3 h-3" />
                          <span>Rostro Registrado</span>
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => openKycModal('SELFIE')}
                        className="w-full py-1.5 bg-white hover:bg-slate-100 text-slate-700 border border-slate-200 rounded-lg text-xs font-semibold flex items-center justify-center gap-1.5 transition"
                      >
                        <RefreshCw className="w-3.5 h-3.5" />
                        <span>Volver a Tomar</span>
                      </button>
                    </div>
                  ) : (
                    <button
                      type="button"
                      onClick={() => openKycModal('SELFIE')}
                      className="w-full py-2.5 bg-orange-50 hover:bg-orange-100 text-orange-700 border border-orange-200 rounded-xl text-xs font-bold flex items-center justify-center gap-2 transition shadow-xs"
                    >
                      <Camera className="w-4 h-4" />
                      <span>Iniciar Cámara Facial</span>
                    </button>
                  )}
                </div>

                {/* Document Card */}
                <div className="p-4 border border-slate-200 rounded-2xl bg-slate-50/70 flex flex-col justify-between space-y-3">
                  <div>
                    <span className="text-xs font-bold text-slate-800 block">Cédula de Identidad</span>
                    <p className="text-[11px] text-slate-500 mt-0.5">Captura frontal legible con tu foto y número visibles.</p>
                  </div>

                  {kycData.docFront ? (
                    <div className="space-y-2">
                      <div className="relative h-28 rounded-xl overflow-hidden border border-emerald-300 bg-slate-900">
                        <img src={kycData.docFront} alt="Cédula Frontal" className="w-full h-full object-cover" />
                        <div className="absolute bottom-1.5 left-1.5 bg-emerald-600 text-white text-[9px] font-bold px-2 py-0.5 rounded-md flex items-center gap-1">
                          <CheckCircle2 className="w-3 h-3" />
                          <span>Documento Listo</span>
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => openKycModal('DOCUMENT_FRONT')}
                        className="w-full py-1.5 bg-white hover:bg-slate-100 text-slate-700 border border-slate-200 rounded-lg text-xs font-semibold flex items-center justify-center gap-1.5 transition"
                      >
                        <RefreshCw className="w-3.5 h-3.5" />
                        <span>Reemplazar Cédula</span>
                      </button>
                    </div>
                  ) : (
                    <button
                      type="button"
                      onClick={() => openKycModal('DOCUMENT_FRONT')}
                      className="w-full py-2.5 bg-slate-100 hover:bg-slate-200 text-slate-800 border border-slate-300 rounded-xl text-xs font-bold flex items-center justify-center gap-2 transition shadow-xs"
                    >
                      <FileText className="w-4 h-4" />
                      <span>Escanear / Subir Cédula</span>
                    </button>
                  )}
                </div>
              </div>
            </div>

            <button
              type="submit"
              disabled={loading}
              className="w-full py-3 bg-orange-600 hover:bg-orange-700 disabled:opacity-60 text-white font-bold text-sm rounded-xl transition shadow-sm flex items-center justify-center gap-2"
            >
              <span>{loading ? 'Creando cuenta...' : 'Completar Registro'}</span>
              {!loading && <ArrowRight className="w-4 h-4" />}
            </button>
          </form>

          <p className="text-center text-xs text-slate-500">
            ¿Ya tienes cuenta creada?{' '}
            <Link to={loginLink} className="text-orange-600 hover:text-orange-700 font-bold">
              Iniciar Sesión
            </Link>
          </p>
        </div>
      </div>

      {/* Modal de Captura WebRTC */}
      <KYCCaptureModal
        isOpen={modalConfig.isOpen}
        mode={modalConfig.mode}
        onClose={() => setModalConfig(prev => ({ ...prev, isOpen: false }))}
        onCapture={handleKycCaptured}
      />
    </div>
  );
};
