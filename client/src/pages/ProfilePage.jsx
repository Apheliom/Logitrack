import React, { useState, useEffect, useRef } from 'react';
import { Link } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { api } from '../api/client';
import { KYCCaptureModal } from '../components/KYC/KYCCaptureModal';
import {
  User,
  Mail,
  Phone,
  MapPin,
  Truck,
  ShieldCheck,
  KeyRound,
  Camera,
  Trash2,
  Save,
  CheckCircle2,
  AlertCircle,
  Clock,
  FileText,
  Sparkles,
  LayoutDashboard,
  ShoppingBag,
  Navigation,
  BarChart3,
  ClipboardList,
  Lock
} from 'lucide-react';

const resizeAvatarToDataUrl = (file) =>
  new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const img = new Image();
      img.onload = () => {
        const size = 512;
        const side = Math.min(img.width, img.height);
        const sx = Math.floor((img.width - side) / 2);
        const sy = Math.floor((img.height - side) / 2);
        const canvas = document.createElement('canvas');
        canvas.width = size;
        canvas.height = size;
        const ctx = canvas.getContext('2d');
        ctx.imageSmoothingEnabled = true;
        ctx.imageSmoothingQuality = 'high';
        ctx.drawImage(img, sx, sy, side, side, 0, 0, size, size);
        resolve(canvas.toDataURL('image/jpeg', 0.92));
      };
      img.onerror = () => reject(new Error('No se pudo procesar la imagen seleccionada.'));
      img.src = reader.result;
    };
    reader.onerror = () => reject(new Error('No se pudo leer el archivo de imagen.'));
    reader.readAsDataURL(file);
  });

const ROLE_META = {
  ADMIN: {
    label: 'Despacho Central · Administrador',
    short: 'Administrador',
    badgeClass: 'bg-orange-500/20 text-orange-200 border-orange-400/30',
    description: 'Control total de flota, catálogo, analítica, órdenes y validación KYC.'
  },
  DRIVER: {
    label: 'Operador de Ruta · Conductor',
    short: 'Conductor',
    badgeClass: 'bg-amber-500/20 text-amber-200 border-amber-400/30',
    description: 'Gestión de entregas en vivo, telemetría GPS, evidencias y vehículo asignado.'
  },
  CLIENT: {
    label: 'Cliente Express · Cuenta Personal',
    short: 'Cliente',
    badgeClass: 'bg-emerald-500/20 text-emerald-200 border-emerald-400/30',
    description: 'Compras en Tienda Express, direcciones de entrega y seguimiento en tiempo real.'
  }
};

const KYC_META = {
  VERIFIED: { label: 'Identidad Verificada', cls: 'bg-emerald-50 text-emerald-700 border-emerald-200', icon: CheckCircle2 },
  PENDING: { label: 'En Revisión', cls: 'bg-amber-50 text-amber-700 border-amber-200', icon: Clock },
  REJECTED: { label: 'Requiere Reenvío', cls: 'bg-rose-50 text-rose-700 border-rose-200', icon: AlertCircle },
  UNVERIFIED: { label: 'Sin Verificar', cls: 'bg-slate-100 text-slate-600 border-slate-200', icon: ShieldCheck }
};

export const ProfilePage = () => {
  const { user, refreshUser } = useAuth();
  const fileInputRef = useRef(null);

  const [activeTab, setActiveTab] = useState('general'); // 'general' | 'security' | 'kyc'
  const [formData, setFormData] = useState({
    full_name: '',
    phone: '',
    bio: '',
    default_address: '',
    avatar_url: '',
    vehicle_type: 'MOTORCYCLE',
    license_plate: ''
  });

  const [savingProfile, setSavingProfile] = useState(false);
  const [profileFeedback, setProfileFeedback] = useState(null);

  const [passwordForm, setPasswordForm] = useState({
    current_password: '',
    new_password: '',
    confirm_password: ''
  });
  const [savingPassword, setSavingPassword] = useState(false);
  const [passwordFeedback, setPasswordFeedback] = useState(null);

  // Estado KYC para CLIENT y DRIVER
  const [kycDocs, setKycDocs] = useState({
    kyc_document_front: '',
    kyc_document_back: '',
    kyc_selfie: ''
  });
  const [captureMode, setCaptureMode] = useState(null); // 'DOCUMENT_FRONT' | 'DOCUMENT_BACK' | 'SELFIE'
  const [submittingKyc, setSubmittingKyc] = useState(false);
  const [kycFeedback, setKycFeedback] = useState(null);

  useEffect(() => {
    if (user) {
      setFormData({
        full_name: user.full_name || '',
        phone: user.phone || '',
        bio: user.bio || '',
        default_address: user.default_address || '',
        avatar_url: user.avatar_url || '',
        vehicle_type: user.vehicle_type || 'MOTORCYCLE',
        license_plate: user.license_plate || ''
      });
    }
  }, [user]);

  if (!user) return null;

  const roleMeta = ROLE_META[user.role] || ROLE_META.CLIENT;
  const kycMeta = KYC_META[user.kyc_status || 'UNVERIFIED'] || KYC_META.UNVERIFIED;
  const KycIcon = kycMeta.icon;

  const handleAvatarUpload = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setProfileFeedback(null);
    try {
      const dataUrl = await resizeAvatarToDataUrl(file);
      setFormData((prev) => ({ ...prev, avatar_url: dataUrl }));
    } catch (err) {
      setProfileFeedback({ type: 'error', text: err.message });
    } finally {
      e.target.value = '';
    }
  };

  const handleSaveProfile = async (e) => {
    e.preventDefault();
    setSavingProfile(true);
    setProfileFeedback(null);
    try {
      const payload = {
        full_name: formData.full_name,
        phone: formData.phone,
        bio: formData.bio,
        avatar_url: formData.avatar_url || null,
        default_address: formData.default_address
      };
      if (user.role === 'DRIVER') {
        payload.vehicle_type = formData.vehicle_type;
        payload.license_plate = formData.license_plate;
      }
      const res = await api.put('/auth/profile', payload);
      if (res.success) {
        await refreshUser();
        setProfileFeedback({ type: 'success', text: 'Cambios guardados en tu perfil correctamente.' });
      }
    } catch (err) {
      setProfileFeedback({ type: 'error', text: err.message || 'No se pudo actualizar el perfil.' });
    } finally {
      setSavingProfile(false);
    }
  };

  const handleSavePassword = async (e) => {
    e.preventDefault();
    setPasswordFeedback(null);

    if (passwordForm.new_password.length < 6) {
      setPasswordFeedback({ type: 'error', text: 'La nueva contraseña debe tener al menos 6 caracteres.' });
      return;
    }
    if (passwordForm.new_password !== passwordForm.confirm_password) {
      setPasswordFeedback({ type: 'error', text: 'Las nuevas contraseñas no coinciden.' });
      return;
    }

    setSavingPassword(true);
    try {
      const res = await api.put('/auth/password', {
        current_password: passwordForm.current_password,
        new_password: passwordForm.new_password
      });
      if (res.success) {
        setPasswordForm({ current_password: '', new_password: '', confirm_password: '' });
        setPasswordFeedback({ type: 'success', text: 'Contraseña actualizada correctamente.' });
      }
    } catch (err) {
      setPasswordFeedback({ type: 'error', text: err.message || 'No se pudo cambiar la contraseña.' });
    } finally {
      setSavingPassword(false);
    }
  };

  const handleSubmitKyc = async () => {
    setKycFeedback(null);
    if (!kycDocs.kyc_document_front || !kycDocs.kyc_selfie) {
      setKycFeedback({ type: 'error', text: 'Debes capturar la foto de tu documento y la selfie facial.' });
      return;
    }
    setSubmittingKyc(true);
    try {
      const res = await api.post('/auth/kyc/submit', kycDocs);
      if (res.success) {
        await refreshUser();
        setKycDocs({ kyc_document_front: '', kyc_document_back: '', kyc_selfie: '' });
        setKycFeedback({ type: 'success', text: 'Expediente KYC enviado para validación.' });
      }
    } catch (err) {
      setKycFeedback({ type: 'error', text: err.message || 'Error al enviar KYC.' });
    } finally {
      setSubmittingKyc(false);
    }
  };

  const showKycTab = user.role === 'CLIENT' || user.role === 'DRIVER';

  return (
    <div className="max-w-6xl mx-auto px-4 sm:px-6 py-6 sm:py-8 space-y-6">
      {/* Banner de Cabecera Sofisticado */}
      <div className="relative overflow-hidden rounded-3xl bg-slate-950 text-white shadow-elevated border border-slate-800">
        <div
          className="absolute inset-0 opacity-30 pointer-events-none"
          style={{
            backgroundImage: 'radial-gradient(circle at 85% 20%, rgba(249, 115, 22, 0.55), transparent 52%), radial-gradient(circle at 15% 80%, rgba(234, 88, 12, 0.35), transparent 45%)'
          }}
        />
        <div className="relative z-10 p-6 sm:p-8 flex flex-col md:flex-row md:items-center justify-between gap-6">
          <div className="flex flex-col sm:flex-row sm:items-center gap-5">
            {/* Avatar Editable */}
            <div className="relative group shrink-0 self-start sm:self-auto">
              <div className="w-24 h-24 sm:w-28 sm:h-28 rounded-3xl overflow-hidden bg-gradient-to-tr from-orange-600 to-amber-500 ring-4 ring-white/10 shadow-xl flex items-center justify-center">
                {formData.avatar_url ? (
                  <img
                    src={formData.avatar_url}
                    alt={user.full_name}
                    className="w-full h-full object-cover"
                  />
                ) : (
                  <span className="text-3xl sm:text-4xl font-black text-white">
                    {user.full_name?.charAt(0)?.toUpperCase() || 'U'}
                  </span>
                )}
              </div>
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="absolute -bottom-2 -right-2 w-9 h-9 rounded-2xl bg-orange-600 hover:bg-orange-500 text-white shadow-lg border-2 border-slate-950 flex items-center justify-center transition"
                title="Cambiar foto de perfil"
              >
                <Camera className="w-4 h-4" />
              </button>
              <input
                ref={fileInputRef}
                type="file"
                accept="image/*"
                onChange={handleAvatarUpload}
                className="hidden"
              />
            </div>

            {/* Identidad y Nivel */}
            <div className="space-y-2">
              <div className="flex flex-wrap items-center gap-2">
                <span className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-[11px] font-bold border ${roleMeta.badgeClass}`}>
                  <Sparkles className="w-3 h-3" />
                  <span>{roleMeta.label}</span>
                </span>
                {showKycTab && (
                  <span className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-bold border ${kycMeta.cls}`}>
                    <KycIcon className="w-3 h-3" />
                    <span>{kycMeta.label}</span>
                  </span>
                )}
              </div>

              <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-white">
                {user.full_name}
              </h1>
              <p className="text-xs sm:text-sm text-slate-300 max-w-xl">
                {roleMeta.description}
              </p>
              <div className="flex flex-wrap items-center gap-3 pt-1 text-xs text-slate-400">
                <span className="inline-flex items-center gap-1.5">
                  <Mail className="w-3.5 h-3.5 text-orange-400" />
                  <span>{user.email}</span>
                </span>
                {user.created_at && (
                  <span>
                    · Miembro desde {new Date(user.created_at).toLocaleDateString()}
                  </span>
                )}
              </div>
            </div>
          </div>

          {/* Acciones rápidas de foto */}
          <div className="flex flex-wrap sm:flex-nowrap items-center gap-2.5">
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="px-4 py-2.5 rounded-xl bg-white/10 hover:bg-white/20 border border-white/15 text-xs font-semibold text-white transition flex items-center gap-2"
            >
              <Camera className="w-4 h-4 text-orange-400" />
              <span>Subir foto</span>
            </button>
            {formData.avatar_url && (
              <button
                type="button"
                onClick={() => setFormData((prev) => ({ ...prev, avatar_url: '' }))}
                className="px-3.5 py-2.5 rounded-xl bg-rose-500/15 hover:bg-rose-500/25 border border-rose-400/25 text-xs font-semibold text-rose-200 transition flex items-center gap-1.5"
                title="Quitar foto actual (guarda los cambios para aplicar)"
              >
                <Trash2 className="w-4 h-4" />
                <span>Quitar</span>
              </button>
            )}
          </div>
        </div>
      </div>

      {/* Layout Principal: Barra lateral de navegación + Panel activo */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Columna Izquierda: Pestañas & Accesos de Nivel */}
        <aside className="lg:col-span-4 space-y-4">
          <div className="bg-white border border-slate-200/90 rounded-3xl p-2.5 shadow-card space-y-1">
            <button
              type="button"
              onClick={() => setActiveTab('general')}
              className={`w-full flex items-center gap-3 px-4 py-3 rounded-2xl text-left text-sm font-semibold transition ${
                activeTab === 'general'
                  ? 'bg-orange-600 text-white shadow-sm'
                  : 'text-slate-600 hover:bg-orange-50/70 hover:text-orange-700'
              }`}
            >
              <User className="w-4 h-4 shrink-0" />
              <div className="min-w-0">
                <div className="leading-tight">Información y Rol</div>
                <div className={`text-[11px] font-normal ${activeTab === 'general' ? 'text-orange-100' : 'text-slate-400'}`}>
                  Datos personales, foto y ajustes de nivel
                </div>
              </div>
            </button>

            <button
              type="button"
              onClick={() => setActiveTab('security')}
              className={`w-full flex items-center gap-3 px-4 py-3 rounded-2xl text-left text-sm font-semibold transition ${
                activeTab === 'security'
                  ? 'bg-orange-600 text-white shadow-sm'
                  : 'text-slate-600 hover:bg-orange-50/70 hover:text-orange-700'
              }`}
            >
              <KeyRound className="w-4 h-4 shrink-0" />
              <div className="min-w-0">
                <div className="leading-tight">Seguridad y Acceso</div>
                <div className={`text-[11px] font-normal ${activeTab === 'security' ? 'text-orange-100' : 'text-slate-400'}`}>
                  Actualizar contraseña de la cuenta
                </div>
              </div>
            </button>

            {showKycTab && (
              <button
                type="button"
                onClick={() => setActiveTab('kyc')}
                className={`w-full flex items-center gap-3 px-4 py-3 rounded-2xl text-left text-sm font-semibold transition ${
                  activeTab === 'kyc'
                    ? 'bg-orange-600 text-white shadow-sm'
                    : 'text-slate-600 hover:bg-orange-50/70 hover:text-orange-700'
                }`}
              >
                <ShieldCheck className="w-4 h-4 shrink-0" />
                <div className="min-w-0">
                  <div className="leading-tight">Verificación Biométrica</div>
                  <div className={`text-[11px] font-normal ${activeTab === 'kyc' ? 'text-orange-100' : 'text-slate-400'}`}>
                    Cédula y validación facial ({kycMeta.label})
                  </div>
                </div>
              </button>
            )}
          </div>

          {/* Tarjeta de Accesos Rápidos según Nivel */}
          <div className="bg-white border border-slate-200/90 rounded-3xl p-5 shadow-card space-y-3">
            <h3 className="text-xs font-bold uppercase tracking-wider text-slate-400">
              Accesos de {roleMeta.short}
            </h3>
            <div className="space-y-2">
              {user.role === 'ADMIN' && (
                <>
                  <Link to="/admin" className="flex items-center gap-2.5 px-3.5 py-2.5 rounded-xl bg-slate-50 hover:bg-orange-50 text-slate-700 hover:text-orange-700 text-xs font-semibold transition">
                    <LayoutDashboard className="w-4 h-4 text-orange-600" />
                    <span>Panel & Mapa en Vivo</span>
                  </Link>
                  <Link to="/admin/drivers" className="flex items-center gap-2.5 px-3.5 py-2.5 rounded-xl bg-slate-50 hover:bg-orange-50 text-slate-700 hover:text-orange-700 text-xs font-semibold transition">
                    <Truck className="w-4 h-4 text-orange-600" />
                    <span>Gestión de Conductores</span>
                  </Link>
                  <Link to="/admin/analytics" className="flex items-center gap-2.5 px-3.5 py-2.5 rounded-xl bg-slate-50 hover:bg-orange-50 text-slate-700 hover:text-orange-700 text-xs font-semibold transition">
                    <BarChart3 className="w-4 h-4 text-orange-600" />
                    <span>Estadísticas & Bitácora</span>
                  </Link>
                </>
              )}

              {user.role === 'DRIVER' && (
                <Link to="/driver" className="flex items-center gap-2.5 px-3.5 py-2.5 rounded-xl bg-slate-50 hover:bg-orange-50 text-slate-700 hover:text-orange-700 text-xs font-semibold transition">
                  <Navigation className="w-4 h-4 text-orange-600" />
                  <span>Ir a Terminal de Rutas</span>
                </Link>
              )}

              {user.role === 'CLIENT' && (
                <>
                  <Link to="/store" className="flex items-center gap-2.5 px-3.5 py-2.5 rounded-xl bg-slate-50 hover:bg-orange-50 text-slate-700 hover:text-orange-700 text-xs font-semibold transition">
                    <ShoppingBag className="w-4 h-4 text-orange-600" />
                    <span>Explorar Tienda Express</span>
                  </Link>
                  <Link to="/client/my-orders" className="flex items-center gap-2.5 px-3.5 py-2.5 rounded-xl bg-slate-50 hover:bg-orange-50 text-slate-700 hover:text-orange-700 text-xs font-semibold transition">
                    <ClipboardList className="w-4 h-4 text-orange-600" />
                    <span>Ver Mis Compras</span>
                  </Link>
                </>
              )}
            </div>
          </div>
        </aside>

        {/* Columna Derecha: Formulario Activo */}
        <section className="lg:col-span-8">
          {activeTab === 'general' && (
            <form
              onSubmit={handleSaveProfile}
              className="bg-white border border-slate-200/90 rounded-3xl p-6 sm:p-8 shadow-card space-y-6"
            >
              <div className="border-b border-slate-100 pb-4 flex items-center justify-between gap-4">
                <div>
                  <h2 className="text-lg font-bold text-slate-900">Configuración del Perfil</h2>
                  <p className="text-xs text-slate-500">
                    Actualiza tus datos de contacto, presentación y parámetros operativos de tu nivel.
                  </p>
                </div>
              </div>

              {profileFeedback && (
                <div
                  className={`p-3.5 rounded-2xl border text-xs font-semibold flex items-center gap-2 ${
                    profileFeedback.type === 'success'
                      ? 'bg-emerald-50 border-emerald-200 text-emerald-700'
                      : 'bg-rose-50 border-rose-200 text-rose-700'
                  }`}
                >
                  {profileFeedback.type === 'success' ? (
                    <CheckCircle2 className="w-4 h-4 shrink-0" />
                  ) : (
                    <AlertCircle className="w-4 h-4 shrink-0" />
                  )}
                  <span>{profileFeedback.text}</span>
                </div>
              )}

              {/* Datos básicos */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="space-y-1.5">
                  <label className="text-xs font-bold text-slate-700">Nombre Completo</label>
                  <div className="relative">
                    <User className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                    <input
                      type="text"
                      required
                      value={formData.full_name}
                      onChange={(e) => setFormData((p) => ({ ...p, full_name: e.target.value }))}
                      className="w-full pl-10 pr-4 py-2.5 rounded-xl border border-slate-200 bg-slate-50/70 focus:bg-white focus:border-orange-500 focus:ring-2 focus:ring-orange-500/20 text-sm outline-none transition"
                      placeholder="Tu nombre completo"
                    />
                  </div>
                </div>

                <div className="space-y-1.5">
                  <label className="text-xs font-bold text-slate-700">Teléfono de Contacto</label>
                  <div className="relative">
                    <Phone className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                    <input
                      type="tel"
                      value={formData.phone}
                      onChange={(e) => setFormData((p) => ({ ...p, phone: e.target.value }))}
                      className="w-full pl-10 pr-4 py-2.5 rounded-xl border border-slate-200 bg-slate-50/70 focus:bg-white focus:border-orange-500 focus:ring-2 focus:ring-orange-500/20 text-sm outline-none transition"
                      placeholder="+58 414 000 0000"
                    />
                  </div>
                </div>

                <div className="sm:col-span-2 space-y-1.5">
                  <label className="text-xs font-bold text-slate-700 flex items-center gap-1.5">
                    <span>Correo Electrónico</span>
                    <Lock className="w-3 h-3 text-slate-400" />
                  </label>
                  <input
                    type="email"
                    disabled
                    value={user.email}
                    className="w-full px-4 py-2.5 rounded-xl border border-slate-200 bg-slate-100 text-slate-500 text-sm cursor-not-allowed"
                  />
                </div>

                <div className="sm:col-span-2 space-y-1.5">
                  <label className="text-xs font-bold text-slate-700">Descripción / Notas del Perfil</label>
                  <textarea
                    rows={3}
                    value={formData.bio}
                    onChange={(e) => setFormData((p) => ({ ...p, bio: e.target.value }))}
                    className="w-full px-4 py-2.5 rounded-xl border border-slate-200 bg-slate-50/70 focus:bg-white focus:border-orange-500 focus:ring-2 focus:ring-orange-500/20 text-sm outline-none transition resize-none"
                    placeholder="Preferencias de horario, referencias o notas operativas..."
                  />
                </div>
              </div>

              {/* Sección específica para CLIENT */}
              {user.role === 'CLIENT' && (
                <div className="pt-4 border-t border-slate-100 space-y-3">
                  <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-orange-600">
                    <MapPin className="w-4 h-4" />
                    <span>Preferencias de Entrega (Cliente)</span>
                  </div>
                  <div className="space-y-1.5">
                    <label className="text-xs font-bold text-slate-700">Dirección Predeterminada</label>
                    <input
                      type="text"
                      value={formData.default_address}
                      onChange={(e) => setFormData((p) => ({ ...p, default_address: e.target.value }))}
                      className="w-full px-4 py-2.5 rounded-xl border border-slate-200 bg-slate-50/70 focus:bg-white focus:border-orange-500 focus:ring-2 focus:ring-orange-500/20 text-sm outline-none transition"
                      placeholder="Ej: Av. Bolívar Norte, Edif. Torre Sur, Piso 4"
                    />
                  </div>
                </div>
              )}

              {/* Sección específica para DRIVER */}
              {user.role === 'DRIVER' && (
                <div className="pt-4 border-t border-slate-100 space-y-4">
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-orange-600">
                      <Truck className="w-4 h-4" />
                      <span>Datos del Vehículo y Unidad (Conductor)</span>
                    </div>
                    <span className="px-2.5 py-1 rounded-full text-[11px] font-bold bg-slate-100 text-slate-700">
                      Estado: {user.driver_status || 'IDLE'}
                    </span>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div className="space-y-1.5">
                      <label className="text-xs font-bold text-slate-700">Tipo de Vehículo</label>
                      <select
                        value={formData.vehicle_type}
                        onChange={(e) => setFormData((p) => ({ ...p, vehicle_type: e.target.value }))}
                        className="w-full px-4 py-2.5 rounded-xl border border-slate-200 bg-slate-50/70 focus:bg-white focus:border-orange-500 focus:ring-2 focus:ring-orange-500/20 text-sm outline-none transition"
                      >
                        <option value="MOTORCYCLE">Motocicleta</option>
                        <option value="CAR">Automóvil</option>
                        <option value="VAN">Furgoneta / Van</option>
                        <option value="TRUCK">Camión</option>
                        <option value="BICYCLE">Bicicleta</option>
                      </select>
                    </div>

                    <div className="space-y-1.5">
                      <label className="text-xs font-bold text-slate-700">Placa / Matrícula</label>
                      <input
                        type="text"
                        value={formData.license_plate}
                        onChange={(e) => setFormData((p) => ({ ...p, license_plate: e.target.value.toUpperCase() }))}
                        className="w-full px-4 py-2.5 rounded-xl border border-slate-200 bg-slate-50/70 focus:bg-white focus:border-orange-500 focus:ring-2 focus:ring-orange-500/20 text-sm font-mono uppercase outline-none transition"
                        placeholder="ABC-123"
                      />
                    </div>
                  </div>
                </div>
              )}

              {/* Sección específica para ADMIN */}
              {user.role === 'ADMIN' && (
                <div className="pt-4 border-t border-slate-100">
                  <div className="p-4 rounded-2xl bg-orange-50/70 border border-orange-200/70 flex items-start gap-3">
                    <ShieldCheck className="w-5 h-5 text-orange-600 shrink-0 mt-0.5" />
                    <div className="text-xs text-slate-700 space-y-1">
                      <p className="font-bold text-slate-900">Nivel Despacho Central Activo</p>
                      <p>
                        Tu cuenta posee privilegios completos para aprobar expedientes KYC, asignar rutas, editar inventario y auditar entregas en tiempo real.
                      </p>
                    </div>
                  </div>
                </div>
              )}

              <div className="pt-2 flex justify-end">
                <button
                  type="submit"
                  disabled={savingProfile}
                  className="px-6 py-3 rounded-xl bg-orange-600 hover:bg-orange-700 disabled:opacity-60 text-white text-xs font-bold uppercase tracking-wider shadow-sm transition flex items-center gap-2"
                >
                  <Save className="w-4 h-4" />
                  <span>{savingProfile ? 'Guardando...' : 'Guardar Cambios'}</span>
                </button>
              </div>
            </form>
          )}

          {activeTab === 'security' && (
            <form
              onSubmit={handleSavePassword}
              className="bg-white border border-slate-200/90 rounded-3xl p-6 sm:p-8 shadow-card space-y-6"
            >
              <div className="border-b border-slate-100 pb-4">
                <h2 className="text-lg font-bold text-slate-900">Seguridad de la Cuenta</h2>
                <p className="text-xs text-slate-500">
                  Cambia tu contraseña periódicamente para mantener protegida tu sesión.
                </p>
              </div>

              {passwordFeedback && (
                <div
                  className={`p-3.5 rounded-2xl border text-xs font-semibold flex items-center gap-2 ${
                    passwordFeedback.type === 'success'
                      ? 'bg-emerald-50 border-emerald-200 text-emerald-700'
                      : 'bg-rose-50 border-rose-200 text-rose-700'
                  }`}
                >
                  {passwordFeedback.type === 'success' ? (
                    <CheckCircle2 className="w-4 h-4 shrink-0" />
                  ) : (
                    <AlertCircle className="w-4 h-4 shrink-0" />
                  )}
                  <span>{passwordFeedback.text}</span>
                </div>
              )}

              <div className="space-y-4 max-w-md">
                <div className="space-y-1.5">
                  <label className="text-xs font-bold text-slate-700">Contraseña Actual</label>
                  <input
                    type="password"
                    required
                    value={passwordForm.current_password}
                    onChange={(e) => setPasswordForm((p) => ({ ...p, current_password: e.target.value }))}
                    className="w-full px-4 py-2.5 rounded-xl border border-slate-200 bg-slate-50/70 focus:bg-white focus:border-orange-500 focus:ring-2 focus:ring-orange-500/20 text-sm outline-none transition"
                  />
                </div>

                <div className="space-y-1.5">
                  <label className="text-xs font-bold text-slate-700">Nueva Contraseña</label>
                  <input
                    type="password"
                    required
                    minLength={6}
                    value={passwordForm.new_password}
                    onChange={(e) => setPasswordForm((p) => ({ ...p, new_password: e.target.value }))}
                    className="w-full px-4 py-2.5 rounded-xl border border-slate-200 bg-slate-50/70 focus:bg-white focus:border-orange-500 focus:ring-2 focus:ring-orange-500/20 text-sm outline-none transition"
                    placeholder="Mínimo 6 caracteres"
                  />
                </div>

                <div className="space-y-1.5">
                  <label className="text-xs font-bold text-slate-700">Confirmar Nueva Contraseña</label>
                  <input
                    type="password"
                    required
                    minLength={6}
                    value={passwordForm.confirm_password}
                    onChange={(e) => setPasswordForm((p) => ({ ...p, confirm_password: e.target.value }))}
                    className="w-full px-4 py-2.5 rounded-xl border border-slate-200 bg-slate-50/70 focus:bg-white focus:border-orange-500 focus:ring-2 focus:ring-orange-500/20 text-sm outline-none transition"
                  />
                </div>
              </div>

              <div className="pt-2 flex justify-end">
                <button
                  type="submit"
                  disabled={savingPassword}
                  className="px-6 py-3 rounded-xl bg-orange-600 hover:bg-orange-700 disabled:opacity-60 text-white text-xs font-bold uppercase tracking-wider shadow-sm transition flex items-center gap-2"
                >
                  <KeyRound className="w-4 h-4" />
                  <span>{savingPassword ? 'Actualizando...' : 'Actualizar Contraseña'}</span>
                </button>
              </div>
            </form>
          )}

          {activeTab === 'kyc' && showKycTab && (
            <div className="bg-white border border-slate-200/90 rounded-3xl p-6 sm:p-8 shadow-card space-y-6">
              <div className="border-b border-slate-100 pb-4 flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h2 className="text-lg font-bold text-slate-900">Verificación de Identidad (KYC)</h2>
                  <p className="text-xs text-slate-500">
                    Adjunta tu documento de identidad y una selfie en vivo para habilitar todas las garantías.
                  </p>
                </div>
                <span className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-bold border ${kycMeta.cls}`}>
                  <KycIcon className="w-3.5 h-3.5" />
                  <span>{kycMeta.label}</span>
                </span>
              </div>

              {user.kyc_notes && (
                <div className="p-3.5 rounded-2xl bg-amber-50 border border-amber-200 text-xs text-amber-800">
                  <strong>Observación de Despacho:</strong> {user.kyc_notes}
                </div>
              )}

              {kycFeedback && (
                <div
                  className={`p-3.5 rounded-2xl border text-xs font-semibold flex items-center gap-2 ${
                    kycFeedback.type === 'success'
                      ? 'bg-emerald-50 border-emerald-200 text-emerald-700'
                      : 'bg-rose-50 border-rose-200 text-rose-700'
                  }`}
                >
                  {kycFeedback.type === 'success' ? (
                    <CheckCircle2 className="w-4 h-4 shrink-0" />
                  ) : (
                    <AlertCircle className="w-4 h-4 shrink-0" />
                  )}
                  <span>{kycFeedback.text}</span>
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <button
                  type="button"
                  onClick={() => setCaptureMode('DOCUMENT_FRONT')}
                  className={`p-4 rounded-2xl border text-left transition space-y-2 ${
                    kycDocs.kyc_document_front
                      ? 'border-emerald-300 bg-emerald-50/50'
                      : 'border-slate-200 hover:border-orange-300 hover:bg-orange-50/40'
                  }`}
                >
                  <FileText className={`w-5 h-5 ${kycDocs.kyc_document_front ? 'text-emerald-600' : 'text-orange-600'}`} />
                  <div className="text-xs font-bold text-slate-900">Cédula (Anverso)</div>
                  <div className="text-[11px] text-slate-500">
                    {kycDocs.kyc_document_front ? 'Capturada correctamente' : 'Requerido · Tocar para capturar'}
                  </div>
                </button>

                <button
                  type="button"
                  onClick={() => setCaptureMode('DOCUMENT_BACK')}
                  className={`p-4 rounded-2xl border text-left transition space-y-2 ${
                    kycDocs.kyc_document_back
                      ? 'border-emerald-300 bg-emerald-50/50'
                      : 'border-slate-200 hover:border-orange-300 hover:bg-orange-50/40'
                  }`}
                >
                  <FileText className={`w-5 h-5 ${kycDocs.kyc_document_back ? 'text-emerald-600' : 'text-slate-500'}`} />
                  <div className="text-xs font-bold text-slate-900">Cédula (Reverso)</div>
                  <div className="text-[11px] text-slate-500">
                    {kycDocs.kyc_document_back ? 'Capturada correctamente' : 'Opcional · Tocar para capturar'}
                  </div>
                </button>

                <button
                  type="button"
                  onClick={() => setCaptureMode('SELFIE')}
                  className={`p-4 rounded-2xl border text-left transition space-y-2 ${
                    kycDocs.kyc_selfie
                      ? 'border-emerald-300 bg-emerald-50/50'
                      : 'border-slate-200 hover:border-orange-300 hover:bg-orange-50/40'
                  }`}
                >
                  <Camera className={`w-5 h-5 ${kycDocs.kyc_selfie ? 'text-emerald-600' : 'text-orange-600'}`} />
                  <div className="text-xs font-bold text-slate-900">Selfie Facial</div>
                  <div className="text-[11px] text-slate-500">
                    {kycDocs.kyc_selfie ? 'Capturada correctamente' : 'Requerido · Tocar para capturar'}
                  </div>
                </button>
              </div>

              <div className="flex justify-end pt-2">
                <button
                  type="button"
                  disabled={submittingKyc || !kycDocs.kyc_document_front || !kycDocs.kyc_selfie}
                  onClick={handleSubmitKyc}
                  className="px-6 py-3 rounded-xl bg-orange-600 hover:bg-orange-700 disabled:opacity-50 text-white text-xs font-bold uppercase tracking-wider shadow-sm transition flex items-center gap-2"
                >
                  <ShieldCheck className="w-4 h-4" />
                  <span>{submittingKyc ? 'Enviando expediente...' : 'Enviar Expediente KYC'}</span>
                </button>
              </div>
            </div>
          )}
        </section>
      </div>

      <KYCCaptureModal
        isOpen={!!captureMode}
        onClose={() => setCaptureMode(null)}
        mode={captureMode || 'SELFIE'}
        onCapture={(dataUrl) => {
          if (captureMode === 'DOCUMENT_FRONT') {
            setKycDocs((prev) => ({ ...prev, kyc_document_front: dataUrl }));
          } else if (captureMode === 'DOCUMENT_BACK') {
            setKycDocs((prev) => ({ ...prev, kyc_document_back: dataUrl }));
          } else if (captureMode === 'SELFIE') {
            setKycDocs((prev) => ({ ...prev, kyc_selfie: dataUrl }));
          }
          setCaptureMode(null);
        }}
      />
    </div>
  );
};
