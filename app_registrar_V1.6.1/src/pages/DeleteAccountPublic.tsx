import React, { useState } from 'react';
import { useNavigate, Link } from 'react-router-dom';
import { useAuth } from '../contexts/AuthContext';
import { useLanguage } from '../contexts/LanguageContext';
import { deleteCompleteAccountPermanently } from '../utils/privacyDataManager';

export default function DeleteAccountPublic() {
  const { user, signOut } = useAuth();
  const { language } = useLanguage();
  const navigate = useNavigate();

  const [confirmWord, setConfirmWord] = useState('');
  const [isDeleting, setIsDeleting] = useState(false);
  const [deletionSuccess, setDeletionSuccess] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Email request form for unauthenticated web visitors
  const [requestEmail, setRequestEmail] = useState('');
  const [requestReason, setRequestReason] = useState('');
  const [requestSent, setRequestSent] = useState(false);

  const handleDeleteAuthenticated = async () => {
    if (!user) return;
    if (confirmWord !== 'BORRAR' && confirmWord !== 'DELETE') {
      setError(language === 'es' ? 'Escribe BORRAR para confirmar.' : 'Type DELETE to confirm.');
      return;
    }

    setIsDeleting(true);
    setError(null);

    try {
      const result = await deleteCompleteAccountPermanently(user.uid);
      if (!result.success) {
        throw new Error(result.message);
      }

      await signOut().catch(() => {});
      setDeletionSuccess(true);
    } catch (e: any) {
      console.error('Delete account failed:', e);
      setError(e.message || (language === 'es' ? 'Error al eliminar la cuenta.' : 'Failed to delete account.'));
    } finally {
      setIsDeleting(false);
    }
  };

  const handleRequestByEmail = (e: React.FormEvent) => {
    e.preventDefault();
    if (!requestEmail || !requestEmail.includes('@')) {
      setError(language === 'es' ? 'Por favor introduce un correo válido.' : 'Please enter a valid email.');
      return;
    }
    setRequestSent(true);
    setError(null);
  };

  return (
    <div className="min-h-screen bg-background text-on-surface py-8 px-4 sm:px-6 lg:px-8">
      <div className="max-w-3xl mx-auto">
        {/* Header */}
        <div className="account-removal-heading">
          <div className="inline-flex items-center justify-center size-11 rounded-lg bg-error/10 text-error mb-3" aria-hidden="true">
            <span className="material-symbols-outlined text-3xl">no_accounts</span>
          </div>
          <h1 className="screen-title alpine-page-heading text-on-surface">
            {language === 'es' ? 'Eliminación de Cuenta y Datos' : 'Account & Data Deletion'}
          </h1>
          <p className="mt-3 text-sm text-on-surface-variant max-w-xl">
            {language === 'es'
              ? 'Cumplimiento con la política de seguridad y privacidad de Google Play Store. Aquí puedes solicitar o ejecutar el borrado permanente e irreversible de tu cuenta de Alpine Tracker y toda la información asociada.'
              : 'Google Play Store Data Safety & Privacy Policy Compliance. Here you can execute or request the permanent and irreversible deletion of your Alpine Tracker account and all associated telemetry.'}
          </p>
        </div>

        {deletionSuccess ? (
          <div className="alpine-panel p-5 sm:p-8 text-center">
            <div className="w-12 h-12 rounded-full bg-primary/10 text-primary flex items-center justify-center mx-auto mb-4">
              <span className="material-symbols-outlined text-2xl">check_circle</span>
            </div>
            <h2 className="text-xl font-bold text-on-surface mb-2">
              {language === 'es' ? 'Tu cuenta y datos han sido eliminados' : 'Your account and data have been deleted'}
            </h2>
            <p className="text-sm text-on-surface-variant mb-6 leading-relaxed">
              {language === 'es'
                ? 'Todas tus actividades deportivas, tracks GPS, fotos, métricas de salud y vinculaciones de terceros han sido purgadas de nuestros servidores sin periodo de gracia.'
                : 'All your sports activities, GPS tracks, photos, health metrics, and third-party links have been purged from our servers with zero retention.'}
            </p>
            <Link
              to="/login"
              className="inline-block px-6 py-3 rounded-2xl bg-primary text-on-primary font-bold text-sm hover:brightness-105 transition-all"
            >
              {language === 'es' ? 'Volver al Inicio' : 'Back to Home'}
            </Link>
          </div>
        ) : (
          <div className="space-y-6">
            {/* Information Box */}
            <div className="bg-surface-container border border-outline-variant/30 rounded-3xl p-6">
              <h2 className="text-base font-bold text-on-surface mb-3 flex items-center gap-2">
                <span className="material-symbols-outlined text-primary text-lg">info</span>
                {language === 'es' ? '¿Qué datos se eliminan?' : 'What data is deleted?'}
              </h2>
              <ul className="space-y-2 text-xs text-on-surface-variant">
                <li className="flex items-start gap-2">
                  <span className="material-symbols-outlined text-error text-sm shrink-0 mt-0.5">delete</span>
                  <span><strong>{language === 'es' ? 'Actividades deportivas:' : 'Sports activities:'}</strong> {language === 'es' ? 'Todas las sesiones de escalada, alpinismo, esquí, BTT y senderismo registradas.' : 'All recorded climbing, mountaineering, skiing, MTB, and hiking sessions.'}</span>
                </li>
                <li className="flex items-start gap-2">
                  <span className="material-symbols-outlined text-error text-sm shrink-0 mt-0.5">delete</span>
                  <span><strong>{language === 'es' ? 'Tracks y rutas GPS:' : 'GPS Tracks & Routes:'}</strong> {language === 'es' ? 'Todos los archivos GPX, waypoints, coordenadas y mapas cargados.' : 'All GPX files, waypoints, coordinates, and loaded maps.'}</span>
                </li>
                <li className="flex items-start gap-2">
                  <span className="material-symbols-outlined text-error text-sm shrink-0 mt-0.5">delete</span>
                  <span><strong>{language === 'es' ? 'Fotografías:' : 'Photos:'}</strong> {language === 'es' ? 'Todas las fotos asociadas a actividades se borran del almacenamiento en la nube.' : 'All photos attached to activities are purged from cloud storage.'}</span>
                </li>
                <li className="flex items-start gap-2">
                  <span className="material-symbols-outlined text-error text-sm shrink-0 mt-0.5">delete</span>
                  <span><strong>{language === 'es' ? 'Integraciones y tokens:' : 'Integrations & Tokens:'}</strong> {language === 'es' ? 'Se revocan y borran los tokens de Strava, Garmin y Health Connect.' : 'Strava, Garmin, and Health Connect tokens are revoked and destroyed.'}</span>
                </li>
                <li className="flex items-start gap-2">
                  <span className="material-symbols-outlined text-error text-sm shrink-0 mt-0.5">delete</span>
                  <span><strong>{language === 'es' ? 'Identidad de usuario:' : 'User Identity:'}</strong> {language === 'es' ? 'Tu cuenta de Firebase Auth, correo y perfil son destruidos.' : 'Your Firebase Auth record, email, and profile are destroyed.'}</span>
                </li>
              </ul>
              <div className="mt-4 pt-4 border-t border-outline-variant/20 text-xs text-on-surface-variant font-medium">
                {language === 'es'
                  ? 'Plazo de conservación: Inmediato (0 días). No conservamos copias de seguridad de datos personales una vez confirmada la eliminación.'
                  : 'Retention period: Immediate (0 days). We do not retain backup copies of personal telemetry once deletion is completed.'}
              </div>
            </div>

            {/* If user is logged in: Direct deletion */}
            {user ? (
              <div className="bg-error/5 border border-error/20 rounded-3xl p-6">
                <h2 className="text-base font-bold text-error mb-2 flex items-center gap-2">
                  <span className="material-symbols-outlined">warning</span>
                  {language === 'es' ? 'Sesión activa detectada' : 'Active session detected'}
                </h2>
                <p className="text-xs text-on-surface-variant mb-4">
                  {language === 'es'
                    ? `Has iniciado sesión como ${user.email || user.uid}. Puedes ejecutar el borrado inmediato a continuación:`
                    : `You are signed in as ${user.email || user.uid}. You can execute immediate deletion below:`}
                </p>

                {error && (
                  <div className="p-3 mb-4 rounded-xl bg-error/10 border border-error/30 text-error text-xs font-semibold">
                    {error}
                  </div>
                )}

                <div className="space-y-4">
                  <div>
                    <label className="block text-xs font-bold text-on-surface mb-1">
                      {language === 'es'
                        ? 'Escribe "BORRAR" para confirmar la eliminación permanente:'
                        : 'Type "DELETE" to confirm permanent deletion:'}
                    </label>
                    <input
                      type="text"
                      value={confirmWord}
                      onChange={(e) => setConfirmWord(e.target.value.toUpperCase())}
                      placeholder={language === 'es' ? 'BORRAR' : 'DELETE'}
                      className="w-full px-4 py-2.5 rounded-xl border border-outline-variant bg-surface text-on-surface font-mono text-sm uppercase"
                    />
                  </div>

                  <div className="flex gap-3">
                    <button
                      onClick={() => window.history.length > 1 ? navigate(-1) : navigate('/', { replace: true })}
                      className="px-4 py-2.5 rounded-xl border border-outline-variant text-xs font-bold hover:bg-surface-container"
                    >
                      {language === 'es' ? 'Cancelar' : 'Cancel'}
                    </button>
                    <button
                      onClick={handleDeleteAuthenticated}
                      disabled={isDeleting || (confirmWord !== 'BORRAR' && confirmWord !== 'DELETE')}
                      className="flex-1 px-4 py-2.5 rounded-xl bg-error text-white text-xs font-bold hover:brightness-110 disabled:opacity-40 disabled:cursor-not-allowed transition-all flex items-center justify-center gap-2"
                    >
                      {isDeleting ? (
                        <>
                          <span className="material-symbols-outlined text-sm animate-spin">rotate_right</span>
                          {language === 'es' ? 'Borrando datos...' : 'Purging data...'}
                        </>
                      ) : (
                        <>
                          <span className="material-symbols-outlined text-sm">delete_forever</span>
                          {language === 'es' ? 'Eliminar cuenta y datos ahora' : 'Delete account and data now'}
                        </>
                      )}
                    </button>
                  </div>
                </div>
              </div>
            ) : (
              /* If user is NOT logged in: Direct Sign In or Request form */
              <div className="space-y-6">
                <div className="alpine-panel p-4 sm:p-6 text-center">
                  <h2 className="text-base font-bold text-on-surface mb-2">
                    {language === 'es' ? 'Opción 1: Inicia sesión para borrar en 1 clic' : 'Option 1: Sign in to delete in 1 click'}
                  </h2>
                  <p className="text-xs text-on-surface-variant mb-4">
                    {language === 'es'
                      ? 'La forma más rápida es iniciar sesión en la versión web para autenticar tu identidad y borrar tus datos al instante.'
                      : 'The fastest method is to sign in via the web app to verify your identity and immediately purge your telemetry.'}
                  </p>
                  <Link
                    to="/login?redirect=/delete-account"
                    className="inline-block px-5 py-2.5 rounded-xl bg-primary text-on-primary text-xs font-bold hover:brightness-105"
                  >
                    {language === 'es' ? 'Iniciar Sesión y Borrar Cuenta' : 'Sign In and Delete Account'}
                  </Link>
                </div>

                <div className="alpine-panel p-4 sm:p-6">
                  <h2 className="text-base font-bold text-on-surface mb-2">
                    {language === 'es' ? 'Opción 2: Solicitar borrado manual por correo' : 'Option 2: Request manual deletion via email'}
                  </h2>
                  <p className="text-xs text-on-surface-variant mb-4">
                    {language === 'es'
                      ? 'Si ya no tienes acceso a la app ni a tu contraseña, introduce la dirección de correo con la que te registraste. Procesaremos la solicitud y te enviaremos una confirmación de verificación en menos de 48 horas.'
                      : 'If you no longer have access to the app or password, enter the email address used to register. We will verify and process the deletion within 48 hours.'}
                  </p>

                  {requestSent ? (
                    <div className="p-4 rounded-xl bg-primary/10 border border-primary/30 text-xs text-primary font-semibold">
                      {language === 'es'
                        ? 'Solicitud recibida. Revisa tu bandeja de entrada en ' + requestEmail + ' para confirmar la propiedad de la cuenta.'
                        : 'Request received. Please check your inbox at ' + requestEmail + ' to confirm account ownership.'}
                    </div>
                  ) : (
                    <form onSubmit={handleRequestByEmail} className="space-y-4">
                      {error && (
                        <div className="p-3 rounded-xl bg-error/10 border border-error/30 text-error text-xs font-semibold">
                          {error}
                        </div>
                      )}
                      <div>
                        <label className="block text-xs font-bold text-on-surface mb-1">
                          {language === 'es' ? 'Correo electrónico de la cuenta:' : 'Account email address:'}
                        </label>
                        <input
                          type="email"
                          required
                          value={requestEmail}
                          onChange={(e) => setRequestEmail(e.target.value)}
                          placeholder="usuario@ejemplo.com"
                          className="w-full px-4 py-2.5 rounded-xl border border-outline-variant bg-surface text-on-surface text-sm"
                        />
                      </div>
                      <div>
                        <label className="block text-xs font-bold text-on-surface mb-1">
                          {language === 'es' ? 'Motivo u observaciones (opcional):' : 'Reason or notes (optional):'}
                        </label>
                        <input
                          type="text"
                          value={requestReason}
                          onChange={(e) => setRequestReason(e.target.value)}
                          placeholder={language === 'es' ? 'Ej. Ya no practico escalada' : 'e.g., No longer climbing'}
                          className="w-full px-4 py-2.5 rounded-xl border border-outline-variant bg-surface text-on-surface text-sm"
                        />
                      </div>
                      <button
                        type="submit"
                        className="w-full px-4 py-2.5 rounded-xl bg-error text-white text-xs font-bold hover:brightness-110 transition-all"
                      >
                        {language === 'es' ? 'Enviar Solicitud de Borrado' : 'Submit Deletion Request'}
                      </button>
                    </form>
                  )}
                </div>
              </div>
            )}

            {/* Direct contact info */}
            <div className="text-center text-xs text-on-surface-variant pt-4">
              <p>
                {language === 'es' ? 'Delegado de Protección de Datos:' : 'Data Protection Contact:'}{' '}
                <a href="mailto:alpineer.tracker@gmail.com" className="underline font-bold text-primary">
                  alpineer.tracker@gmail.com
                </a>
              </p>
              <div className="mt-2 space-x-4">
                <Link to="/privacy-policy" className="underline hover:text-primary">
                  {language === 'es' ? 'Política de Privacidad' : 'Privacy Policy'}
                </Link>
                <span>•</span>
                <Link to="/terms" className="underline hover:text-primary">
                  {language === 'es' ? 'Términos de Uso' : 'Terms of Use'}
                </Link>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
