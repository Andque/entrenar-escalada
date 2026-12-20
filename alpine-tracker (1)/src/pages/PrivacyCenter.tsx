import { useEffect, useState } from 'react';
import { useNavigate, Link } from 'react-router-dom';
import { motion, AnimatePresence } from 'motion/react';
import { useAuth } from '../contexts/AuthContext';
import { useActivities } from '../contexts/ActivitiesContext';
import { useLanguage } from '../contexts/LanguageContext';
import {
  getStoredDataSummary,
  exportAllUserDataAsJson,
  exportAllTracksAsGpx,
  deleteSingleActivityPermanently,
  deleteAllUserPhotos,
  revokeStravaConnection,
  revokeGarminConnection,
  revokeHealthConnectConnection,
  revokeAllSessions,
  clearAllOfflineCachesAndQueues,
  bulkUpdateActivitiesVisibility,
  updateDefaultVisibility,
  withdrawAllConsents,
  deleteCompleteAccountPermanently,
  StoredDataSummary,
  PrivacyConsents,
  DEFAULT_PRIVACY_CONSENTS,
} from '../utils/privacyDataManager';
import { RoutePrivacyConfig } from '../utils/privacyZoneUtils';
import { triggerImpact } from '../utils/haptics';
import { useModalBackHandler } from '../hooks/useModalBackHandler';

export default function PrivacyCenter() {
  const { user, signOut } = useAuth();
  const { activities, settings } = useActivities();
  const { language } = useLanguage();
  const navigate = useNavigate();

  // State
  const [summary, setSummary] = useState<StoredDataSummary | null>(null);
  const [loadingSummary, setLoadingSummary] = useState(true);
  const [toastMessage, setToastMessage] = useState<{ text: string; type: 'success' | 'error' | 'info' } | null>(null);
  const [actionLoading, setActionLoading] = useState<string | null>(null);

  // Privacy Zone / Masking config
  const [hideStartEnd, setHideStartEnd] = useState<boolean>(settings?.hideStartEnd ?? true);
  const [privacyRadiusMeters, setPrivacyRadiusMeters] = useState<number>(settings?.privacyZoneMeters ?? 500);
  const [defaultVisibility, setDefaultVis] = useState<'private' | 'shared' | 'public'>(settings?.defaultVisibility ?? 'private');

  // Consents
  const [consents, setConsents] = useState<PrivacyConsents>(() => {
    return settings?.privacyConsents ?? DEFAULT_PRIVACY_CONSENTS;
  });

  // Modals & confirmation states
  const [showDeleteAccountModal, setShowDeleteAccountModal] = useState(false);
  const [deleteConfirmationInput, setDeleteConfirmationInput] = useState('');
  const [selectedActivityToDelete, setSelectedActivityToDelete] = useState<string>('');
  const [showBulkVisModal, setShowBulkVisModal] = useState(false);
  const [bulkTargetVis, setBulkTargetVis] = useState<'private' | 'shared' | 'public'>('private');
  const [confirmAction, setConfirmAction] = useState<'delete-photos' | 'withdraw-consents' | null>(null);

  const showToast = (text: string, type: 'success' | 'error' | 'info' = 'success') => {
    setToastMessage({ text, type });
    triggerImpact(type === 'error' ? 'heavy' : 'medium');
    setTimeout(() => setToastMessage(null), 4000);
  };

  // Load summary on mount
  const refreshSummary = async () => {
    if (!user) return;
    setLoadingSummary(true);
    try {
      const data = await getStoredDataSummary(user.uid);
      setSummary(data);
    } catch (err) {
      console.warn('Failed to load stored data summary:', err);
    } finally {
      setLoadingSummary(false);
    }
  };

  useEffect(() => {
    refreshSummary();
  }, [user]);

  // Ensure hardware/gesture back buttons always close open modals instead of navigating away
  useModalBackHandler(showBulkVisModal, () => setShowBulkVisModal(false), { id: 'privacy-bulk-vis' });
  useModalBackHandler(showDeleteAccountModal, () => setShowDeleteAccountModal(false), { id: 'privacy-delete-account' });
  useModalBackHandler(!!confirmAction, () => setConfirmAction(null), { id: 'privacy-confirm-action' });

  // Sync settings when available
  useEffect(() => {
    if (settings) {
      if (settings.hideStartEnd !== undefined) setHideStartEnd(settings.hideStartEnd);
      if (settings.privacyZoneMeters !== undefined) setPrivacyRadiusMeters(settings.privacyZoneMeters);
      if (settings.defaultVisibility) setDefaultVis(settings.defaultVisibility);
      if (settings.privacyConsents) setConsents(settings.privacyConsents);
    }
  }, [settings]);

  // Handlers
  const handleExportJson = async () => {
    if (!user) return;
    setActionLoading('export-json');
    try {
      await exportAllUserDataAsJson(user.uid);
      showToast(language === 'es' ? 'Exportación JSON generada con éxito' : 'JSON export generated successfully', 'success');
    } catch (err: any) {
      showToast(err.message || 'Error al exportar datos en JSON', 'error');
    } finally {
      setActionLoading(null);
    }
  };

  const handleExportGpx = async () => {
    if (!user) return;
    setActionLoading('export-gpx');
    try {
      const privacyConfig: RoutePrivacyConfig = {
        hideStartEnd,
        privacyRadiusMeters,
      };
      const count = await exportAllTracksAsGpx(user.uid, privacyConfig);
      if (count === 0) {
        showToast(language === 'es' ? 'No se encontraron actividades con tracks GPS' : 'No activities with GPS tracks found', 'info');
      } else {
        showToast(
          language === 'es'
            ? `${count} rutas exportadas en GPX (con máscara de privacidad)`
            : `${count} routes exported in GPX (with privacy mask applied)`,
          'success'
        );
      }
    } catch (err: any) {
      showToast(err.message || 'Error al exportar rutas en GPX', 'error');
    } finally {
      setActionLoading(null);
    }
  };

  const handleDeleteSingleActivity = async () => {
    if (!user || !selectedActivityToDelete) return;
    setActionLoading('delete-activity');
    try {
      await deleteSingleActivityPermanently(selectedActivityToDelete, user.uid);
      setSelectedActivityToDelete('');
      await refreshSummary();
      showToast(language === 'es' ? 'Actividad eliminada definitivamente' : 'Activity permanently deleted', 'success');
    } catch (err: any) {
      showToast(err.message || 'Error al eliminar la actividad', 'error');
    } finally {
      setActionLoading(null);
    }
  };

  const handleDeleteAllPhotos = () => {
    if (!user) return;
    setConfirmAction('delete-photos');
  };

  const executeDeleteAllPhotos = async () => {
    if (!user) return;
    setConfirmAction(null);
    setActionLoading('delete-photos');
    try {
      const count = await deleteAllUserPhotos(user.uid);
      await refreshSummary();
      showToast(
        language === 'es'
          ? `Se eliminaron las fotografías de ${count} actividades`
          : `Photos removed from ${count} activities`,
        'success'
      );
    } catch (err: any) {
      showToast(err.message || 'Error al eliminar fotografías', 'error');
    } finally {
      setActionLoading(null);
    }
  };

  const handleRevokeStrava = async () => {
    setActionLoading('revoke-strava');
    try {
      const ok = await revokeStravaConnection();
      if (ok) {
        await refreshSummary();
        showToast(language === 'es' ? 'Acceso a Strava revocado con éxito' : 'Strava access revoked successfully', 'success');
      } else {
        showToast(language === 'es' ? 'No se pudo revocar el acceso a Strava' : 'Could not revoke Strava access', 'error');
      }
    } catch (err: any) {
      showToast(err.message || 'Error al revocar Strava', 'error');
    } finally {
      setActionLoading(null);
    }
  };

  const handleRevokeGarmin = async () => {
    setActionLoading('revoke-garmin');
    try {
      const ok = await revokeGarminConnection();
      if (ok) {
        await refreshSummary();
        showToast(language === 'es' ? 'Sesión de Garmin revocada con éxito' : 'Garmin session revoked successfully', 'success');
      } else {
        showToast(language === 'es' ? 'No se pudo revocar la sesión de Garmin' : 'Could not revoke Garmin session', 'error');
      }
    } catch (err: any) {
      showToast(err.message || 'Error al revocar Garmin', 'error');
    } finally {
      setActionLoading(null);
    }
  };

  const handleRevokeHealthConnect = async () => {
    if (!user) return;
    setActionLoading('revoke-health');
    try {
      const ok = await revokeHealthConnectConnection(user.uid);
      if (ok) {
        await refreshSummary();
        showToast(language === 'es' ? 'Sincronización de Health Connect revocada' : 'Health Connect synchronization revoked', 'success');
      }
    } catch (err: any) {
      showToast(err.message || 'Error al revocar Health Connect', 'error');
    } finally {
      setActionLoading(null);
    }
  };

  const handleRevokeAllSessions = async () => {
    setActionLoading('revoke-sessions');
    try {
      const res = await revokeAllSessions();
      if (res.success) {
        showToast(res.message, 'success');
        setTimeout(() => signOut(), 1500);
      } else {
        showToast(res.message, 'error');
      }
    } catch (err: any) {
      showToast(err.message || 'Error al revocar sesiones', 'error');
    } finally {
      setActionLoading(null);
    }
  };

  const handleClearOfflineData = async () => {
    setActionLoading('clear-offline');
    try {
      await clearAllOfflineCachesAndQueues(user?.uid);
      showToast(language === 'es' ? 'Cachés, imágenes offline y colas eliminadas' : 'Offline caches, images, and queues purged', 'success');
    } catch (err: any) {
      showToast(err.message || 'Error al limpiar caché', 'error');
    } finally {
      setActionLoading(null);
    }
  };

  const handleBulkVisibility = async () => {
    if (!user) return;
    setActionLoading('bulk-vis');
    try {
      const count = await bulkUpdateActivitiesVisibility(user.uid, bulkTargetVis);
      try {
        await updateDefaultVisibility(user.uid, bulkTargetVis);
        setDefaultVis(bulkTargetVis);
      } catch (settingsErr) {
        console.warn('Could not sync default visibility to settings:', settingsErr);
      }
      setShowBulkVisModal(false);
      const visLabel =
        bulkTargetVis === 'public'
          ? (language === 'es' ? 'Pública' : 'Public')
          : bulkTargetVis === 'shared'
          ? (language === 'es' ? 'Solo Amigos' : 'Friends only')
          : (language === 'es' ? 'Privada' : 'Private');
      showToast(
        language === 'es'
          ? `Se actualizó la visibilidad de ${count} actividades a "${visLabel}"`
          : `Updated visibility of ${count} activities to "${visLabel}"`,
        'success'
      );
    } catch (err: any) {
      console.error('handleBulkVisibility error:', err);
      showToast(err.message || 'Error al actualizar visibilidad', 'error');
    } finally {
      setActionLoading(null);
    }
  };

  const handleSavePrivacyPreferences = async () => {
    if (!user) return;
    setActionLoading('save-privacy-prefs');
    try {
      const { doc, setDoc, serverTimestamp } = await import('firebase/firestore');
      const { db } = await import('../firebase');
      const settingsRef = doc(db, 'settings', user.uid);
      await setDoc(settingsRef, {
        userId: user.uid,
        hideStartEnd,
        privacyZoneMeters: privacyRadiusMeters,
        defaultVisibility,
        privacyConsents: {
          ...consents,
          updatedAt: new Date().toISOString(),
        },
        updatedAt: new Date().toISOString(),
        serverUpdatedAt: serverTimestamp(),
      }, { merge: true });
      showToast(language === 'es' ? 'Preferencias y zonas de privacidad guardadas' : 'Privacy preferences and zones saved', 'success');
    } catch (err: any) {
      console.error('handleSavePrivacyPreferences error:', err);
      showToast(err.message || 'Error al guardar preferencias de privacidad', 'error');
    } finally {
      setActionLoading(null);
    }
  };

  const handleWithdrawAllConsents = () => {
    if (!user) return;
    setConfirmAction('withdraw-consents');
  };

  const executeWithdrawAllConsents = async () => {
    if (!user) return;
    setConfirmAction(null);
    setActionLoading('withdraw-consents');
    try {
      await withdrawAllConsents(user.uid);
      setConsents({
        gpsLocation: false,
        healthMetrics: false,
        photos: false,
        thirdPartySync: false,
        socialSharing: false,
        updatedAt: new Date().toISOString(),
      });
      setDefaultVis('private');
      await refreshSummary();
      showToast(language === 'es' ? 'Todos los consentimientos han sido retirados' : 'All consents withdrawn successfully', 'info');
    } catch (err: any) {
      showToast(err.message || 'Error al retirar consentimientos', 'error');
    } finally {
      setActionLoading(null);
    }
  };

  const handleDeleteAccountPermanently = async () => {
    if (!user) return;
    if (deleteConfirmationInput !== 'BORRAR' && deleteConfirmationInput !== 'DELETE') {
      showToast(language === 'es' ? 'Escribe BORRAR para confirmar' : 'Type DELETE to confirm', 'error');
      return;
    }

    setActionLoading('delete-account');
    try {
      const res = await deleteCompleteAccountPermanently(user.uid);
      if (res.success) {
        setShowDeleteAccountModal(false);
        showToast(res.message, 'success');
        setTimeout(() => navigate('/login'), 1200);
      } else {
        showToast(res.message, 'error');
      }
    } catch (err: any) {
      showToast(err.message || 'Error al eliminar cuenta', 'error');
    } finally {
      setActionLoading(null);
    }
  };

  return (
    <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="pb-[calc(4rem+env(safe-area-inset-bottom))] space-y-6">
      {/* Toast Notification */}
      <AnimatePresence>
        {toastMessage && (
          <motion.div
            initial={{ opacity: 0, y: -20, scale: 0.95 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: -20, scale: 0.95 }}
            className={`fixed top-[calc(1rem+env(safe-area-inset-top,0px))] left-3 right-3 sm:left-auto sm:right-6 sm:max-w-md z-50 p-4 rounded-2xl shadow-xl border flex items-center gap-3 backdrop-blur-md ${
              toastMessage.type === 'error'
                ? 'bg-error/95 text-on-error border-error/20'
                : toastMessage.type === 'info'
                ? 'bg-blue-600/95 text-white border-blue-400/20'
                : 'bg-emerald-600/95 text-white border-emerald-400/20'
            }`}
          >
            <span className="material-symbols-outlined text-lg shrink-0">
              {toastMessage.type === 'error' ? 'error' : toastMessage.type === 'info' ? 'info' : 'check_circle'}
            </span>
            <p className="text-xs font-bold flex-1">{toastMessage.text}</p>
            <button onClick={() => setToastMessage(null)} className="p-1 rounded-lg hover:bg-black/10">
              <span className="material-symbols-outlined text-sm leading-none">close</span>
            </button>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Context & Legal Links Bar */}
      <header className="privacy-intro">
        <h1 className="screen-title text-on-surface">{language === 'es' ? 'Privacidad' : language === 'fr' ? 'Confidentialité' : 'Privacy'}</h1>
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <p className="text-xs text-on-surface-variant font-medium leading-relaxed">
            {language === 'es'
              ? 'Tus datos te pertenecen. Controla la visibilidad, exporta tu historial, revoca accesos externos o ejerce tus derechos RGPD.'
              : 'Your data belongs to you. Manage visibility, export, revoke integrations, or exercise your GDPR rights.'}
          </p>
          <a
            href="mailto:alpineer.tracker@gmail.com"
            className="inline-flex items-center gap-1.5 text-xs font-bold text-primary hover:underline shrink-0"
          >
            <span className="material-symbols-outlined text-sm">mail</span>
            <span>alpineer.tracker@gmail.com</span>
          </a>
        </div>
        <div className="privacy-links flex flex-wrap gap-2">
          <Link
            to="/terms"
            className="alpine-control text-xs font-bold text-primary px-3 py-1.5 rounded-lg bg-surface-container-high hover:bg-surface-container-highest transition-all flex items-center gap-1.5"
          >
            <span className="material-symbols-outlined text-sm">description</span>
            <span>{language === 'es' ? 'Términos de Servicio' : 'Terms of Service'}</span>
          </Link>
          <Link
            to="/privacy-policy"
            className="alpine-control text-xs font-bold text-primary px-3 py-1.5 rounded-lg bg-surface-container-high hover:bg-surface-container-highest transition-all flex items-center gap-1.5"
          >
            <span className="material-symbols-outlined text-sm">policy</span>
            <span>{language === 'es' ? 'Política de Privacidad' : 'Privacy Policy'}</span>
          </Link>
          <Link
            to="/cookies"
            className="alpine-control text-xs font-bold text-primary px-3 py-1.5 rounded-lg bg-surface-container-high hover:bg-surface-container-highest transition-all flex items-center gap-1.5"
          >
            <span className="material-symbols-outlined text-sm">cookie</span>
            <span>{language === 'es' ? 'Política de Cookies' : 'Cookie Policy'}</span>
          </Link>
          <button
            type="button"
            onClick={() => {
              setDeleteConfirmationInput('');
              setShowDeleteAccountModal(true);
            }}
            className="text-xs font-bold text-error px-3 py-1.5 rounded-xl bg-error/10 hover:bg-error/20 transition-all flex items-center gap-1.5 ml-auto cursor-pointer"
          >
            <span className="material-symbols-outlined text-sm">person_remove</span>
            <span>{language === 'es' ? 'Borrar Cuenta (Art. 17 RGPD)' : 'Delete Account (Art. 17 GDPR)'}</span>
          </button>
        </div>
      </header>

      {/* Mandatory Sports Logbook Disclaimer Banner */}
      <div className="bg-amber-500/10 border border-amber-500/25 rounded-2xl p-4 flex items-start gap-3.5 shadow-xs">
        <span className="material-symbols-outlined text-amber-500 text-2xl shrink-0 mt-0.5">verified_user</span>
        <div className="space-y-1 text-xs leading-relaxed">
          <p className="font-black text-amber-700 dark:text-amber-400 uppercase tracking-wider text-[11px]">
            {language === 'es' ? 'Logbook Deportivo Personal' : 'Personal Sports Logbook'}
          </p>
          <p className="text-on-surface-variant font-medium">
            {language === 'es'
              ? 'Alpine Tracker está diseñado exclusivamente como un diario o cuaderno de bitácora personal para montañismo y escalada. No realiza afirmaciones médicas ni diagnósticos de salud, y no promete seguridad, auxilio de emergencia, rescate o navegación fiable en montaña.'
              : 'Alpine Tracker is designed exclusively as a personal sports logbook for mountaineering and climbing. It makes no medical claims or health diagnoses, and does not promise safety, emergency rescue, or infallible mountain navigation.'}
          </p>
        </div>
      </div>

      {/* SECTION 1: INVENTARIO DE DATOS ALMACENADOS */}
      <section className="alpine-panel p-4 sm:p-6 space-y-4">
        <div className="flex items-start sm:items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0 flex-1">
            <div className="w-10 h-10 rounded-2xl bg-blue-500/10 text-blue-600 flex items-center justify-center shrink-0">
              <span className="material-symbols-outlined text-xl">database</span>
            </div>
            <div className="min-w-0 flex-1">
              <h2 className="text-base font-bold text-on-surface leading-snug break-words">
                {language === 'es' ? 'Datos Almacenados en tu Cuenta' : 'Stored Account Data'}
              </h2>
              <p className="text-xs text-on-surface-variant truncate">
                {language === 'es' ? 'Inventario transparente de tus registros en Alpine Tracker' : 'Transparent inventory of your Alpine Tracker records'}
              </p>
            </div>
          </div>

          <button
            onClick={refreshSummary}
            disabled={loadingSummary}
            className="p-2 rounded-xl bg-surface-container-high hover:bg-surface-container-highest text-primary transition-all disabled:opacity-50 cursor-pointer shrink-0"
            title="Actualizar recuento"
          >
            <span className={`material-symbols-outlined text-base block ${loadingSummary ? 'animate-spin' : ''}`}>rotate_right</span>
          </button>
        </div>

        {loadingSummary ? (
          <div className="py-6 flex items-center justify-center text-xs text-on-surface-variant">
            <div className="animate-spin rounded-full h-5 w-5 border-2 border-primary border-t-transparent mr-2"></div>
            {language === 'es' ? 'Calculando inventario...' : 'Calculating inventory...'}
          </div>
        ) : summary ? (
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 pt-2">
            <div className="bg-surface-container-low p-3 rounded-2xl min-w-0 border border-outline-variant/10">
              <span className="text-[10px] font-extrabold uppercase tracking-wider text-on-surface-variant block mb-1 truncate">
                {language === 'es' ? 'Actividades' : 'Activities'}
              </span>
              <span className="text-xl font-black text-primary block truncate">{summary.activitiesCount}</span>
              <span className="text-[10px] text-on-surface-variant block mt-0.5 truncate">
                ({summary.loggedCount} reg. / {summary.plannedCount} plan.)
              </span>
            </div>

            <div className="bg-surface-container-low p-3 rounded-2xl min-w-0 border border-outline-variant/10">
              <span className="text-[10px] font-extrabold uppercase tracking-wider text-on-surface-variant block mb-1 truncate">
                {language === 'es' ? 'Rutas GPS' : 'GPS Tracks'}
              </span>
              <span className="text-xl font-black text-primary block truncate">{summary.tracksCount}</span>
              <span className="text-[10px] text-on-surface-variant block mt-0.5 truncate">
                {language === 'es' ? 'Tracks y waypoints' : 'Tracks & waypoints'}
              </span>
            </div>

            <div className="bg-surface-container-low p-3 rounded-2xl min-w-0 border border-outline-variant/10">
              <span className="text-[10px] font-extrabold uppercase tracking-wider text-on-surface-variant block mb-1 truncate">
                {language === 'es' ? 'Fotografías' : 'Photographs'}
              </span>
              <span className="text-xl font-black text-primary block truncate">{summary.photosCount}</span>
              <span className="text-[10px] text-on-surface-variant block mt-0.5 truncate">
                {language === 'es' ? 'Croquis y fotos' : 'Topos & photos'}
              </span>
            </div>

            <div className="bg-surface-container-low p-3 rounded-2xl min-w-0 border border-outline-variant/10">
              <span className="text-[10px] font-extrabold uppercase tracking-wider text-on-surface-variant block mb-1 truncate">
                {language === 'es' ? 'Equipamiento' : 'Gear & Packs'}
              </span>
              <span className="text-xl font-black text-primary block truncate">{summary.gearCount + summary.packsCount}</span>
              <span className="text-[10px] text-on-surface-variant block mt-0.5 truncate">
                ({summary.gearCount} items / {summary.packsCount} packs)
              </span>
            </div>
          </div>
        ) : null}

        {summary && (
          <div className="p-3 bg-surface-container-low rounded-xl text-xs text-on-surface-variant flex flex-wrap items-center justify-between gap-2">
            <span>
              {language === 'es' ? 'Almacenamiento estimado:' : 'Estimated size:'}{' '}
              <strong className="text-primary">{summary.estimatedStorageKb} KB</strong>
            </span>
            {summary.oldestDate && (
              <span>
                {language === 'es' ? 'Registros desde:' : 'Records since:'}{' '}
                <strong className="text-primary">{summary.oldestDate.split('T')[0]}</strong>
              </span>
            )}
          </div>
        )}
      </section>

      {/* SECTION 2: EXPORTACIÓN Y PORTABILIDAD DE DATOS (GDPR ART. 20) */}
      <section className="alpine-panel p-4 sm:p-6 space-y-4">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-2xl bg-emerald-500/10 text-emerald-600 flex items-center justify-center shrink-0">
            <span className="material-symbols-outlined text-xl">download_for_offline</span>
          </div>
          <div className="min-w-0 flex-1">
            <h2 className="text-base font-bold text-on-surface leading-snug break-words">
              {language === 'es' ? 'Exportación y Portabilidad de Datos' : 'Data Export & Portability'}
            </h2>
            <p className="text-xs text-on-surface-variant truncate">
              {language === 'es' ? 'Descarga todos tus datos en formatos estándar y abiertos' : 'Download all your data in open, standard formats'}
            </p>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-2">
          <button
            onClick={handleExportJson}
            disabled={actionLoading === 'export-json'}
            className="w-full flex items-center justify-center gap-2.5 p-4 rounded-2xl bg-surface-container-high hover:bg-surface-container-highest text-primary font-bold text-xs border border-outline-variant/15 active:scale-[0.98] transition-all cursor-pointer disabled:opacity-50 min-w-0"
          >
            <span className="material-symbols-outlined text-lg shrink-0">data_object</span>
            <span className="truncate">
              {actionLoading === 'export-json'
                ? (language === 'es' ? 'Generando JSON...' : 'Exporting JSON...')
                : (language === 'es' ? 'Exportar Todo en JSON' : 'Export All as JSON')}
            </span>
          </button>

          <button
            onClick={handleExportGpx}
            disabled={actionLoading === 'export-gpx'}
            className="w-full flex items-center justify-center gap-2.5 p-4 rounded-2xl bg-surface-container-high hover:bg-surface-container-highest text-primary font-bold text-xs border border-outline-variant/15 active:scale-[0.98] transition-all cursor-pointer disabled:opacity-50 min-w-0"
          >
            <span className="material-symbols-outlined text-lg shrink-0">route</span>
            <span className="truncate">
              {actionLoading === 'export-gpx'
                ? (language === 'es' ? 'Generando GPX...' : 'Exporting GPX...')
                : (language === 'es' ? 'Exportar Rutas en GPX' : 'Export Tracks as GPX')}
            </span>
          </button>
        </div>
      </section>

      {/* SECTION 3: PRIVACIDAD DE RUTAS, ZONAS Y VISIBILIDAD */}
      <section className="bg-surface-container-lowest rounded-3xl p-4 sm:p-6 border border-outline-variant/10 shadow-xs space-y-6">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-2xl bg-purple-500/10 text-purple-600 flex items-center justify-center shrink-0">
            <span className="material-symbols-outlined text-xl">travel_explore</span>
          </div>
          <div className="min-w-0 flex-1">
            <h2 className="text-base font-bold text-on-surface leading-snug break-words">
              {language === 'es' ? 'Zonas de Privacidad y Ocultación de Rutas' : 'Route Privacy Zones & Masking'}
            </h2>
            <p className="text-xs text-on-surface-variant truncate">
              {language === 'es' ? 'Protege la ubicación de tu hogar o punto de partida' : 'Protect your home and start location'}
            </p>
          </div>
        </div>

        <div className="space-y-4 pt-2">
          {/* Toggle Ocultar inicio y final */}
          <div className="flex items-center justify-between gap-4 p-4 rounded-2xl bg-surface-container-low border border-outline-variant/10">
            <div className="min-w-0 flex-1 pr-2">
              <span className="text-xs font-bold text-primary block">
                {language === 'es' ? 'Ocultar inicio y final de las rutas' : 'Hide start and end of routes'}
              </span>
              <span className="text-[11px] text-on-surface-variant block mt-0.5 leading-snug">
                {language === 'es'
                  ? 'Recorta los puntos dentro del radio seleccionado al compartir o exportar rutas'
                  : 'Trims GPS track points within the selected radius when sharing or exporting'}
              </span>
            </div>
            <input
              type="checkbox"
              checked={hideStartEnd}
              onChange={(e) => setHideStartEnd(e.target.checked)}
              className="w-5 h-5 accent-primary cursor-pointer shrink-0"
            />
          </div>

          {/* Radio de Privacidad */}
          {hideStartEnd && (
            <div className="p-4 rounded-2xl bg-surface-container-low border border-outline-variant/10 space-y-2">
              <label className="text-xs font-bold text-primary flex items-center justify-between">
                <span>{language === 'es' ? 'Radio de privacidad:' : 'Privacy radius:'}</span>
                <span className="text-purple-600 dark:text-purple-400 font-extrabold">{privacyRadiusMeters} metros</span>
              </label>
              <input
                type="range"
                min="100"
                max="2500"
                step="100"
                value={privacyRadiusMeters}
                onChange={(e) => setPrivacyRadiusMeters(parseInt(e.target.value, 10))}
                className="w-full accent-purple-600 cursor-pointer"
              />
              <div className="flex justify-between text-[10px] text-on-surface-variant">
                <span>100m</span>
                <span>500m</span>
                <span>1000m</span>
                <span>2500m</span>
              </div>
            </div>
          )}

          {/* Visibilidad por defecto */}
          <div className="p-4 rounded-2xl bg-surface-container-low border border-outline-variant/10 space-y-2">
            <span className="text-xs font-bold text-primary block">
              {language === 'es' ? 'Visibilidad por defecto para nuevas actividades:' : 'Default visibility for new activities:'}
            </span>
            <div className="grid grid-cols-1 min-[360px]:grid-cols-3 gap-2 pt-1">
              {(['private', 'shared', 'public'] as const).map((vis) => (
                <button
                  key={vis}
                  type="button"
                  onClick={() => setDefaultVis(vis)}
                  className={`w-full py-2 px-2.5 rounded-xl text-xs font-bold transition-all cursor-pointer border truncate ${
                    defaultVisibility === vis
                      ? 'bg-primary text-on-primary border-primary shadow-xs'
                      : 'bg-surface-container-high text-on-surface-variant border-outline-variant/15 hover:bg-surface-container-highest'
                  }`}
                >
                  {vis === 'private'
                    ? (language === 'es' ? '🔒 Privada' : '🔒 Private')
                    : vis === 'shared'
                    ? (language === 'es' ? '👥 Amigos' : '👥 Friends')
                    : (language === 'es' ? '🌍 Pública' : '🌍 Public')}
                </button>
              ))}
            </div>
          </div>

          <div className="flex flex-col sm:flex-row gap-3 pt-1">
            <button
              onClick={handleSavePrivacyPreferences}
              disabled={actionLoading === 'save-privacy-prefs'}
              className="w-full sm:flex-1 bg-primary text-on-primary font-bold text-xs py-3 px-4 rounded-xl hover:brightness-105 active:scale-[0.98] transition-all cursor-pointer flex items-center justify-center gap-1.5 shadow-xs min-w-0"
            >
              <span className="material-symbols-outlined text-sm shrink-0">save</span>
              <span className="truncate">
                {actionLoading === 'save-privacy-prefs'
                  ? (language === 'es' ? 'Guardando...' : 'Saving...')
                  : (language === 'es' ? 'Guardar Configuración de Privacidad' : 'Save Privacy Configuration')}
              </span>
            </button>

            <button
              onClick={() => setShowBulkVisModal(true)}
              className="w-full sm:flex-1 bg-surface-container-high hover:bg-surface-container-highest text-primary font-bold text-xs py-3 px-4 rounded-xl border border-outline-variant/20 active:scale-[0.98] transition-all cursor-pointer flex items-center justify-center gap-1.5 min-w-0"
            >
              <span className="material-symbols-outlined text-sm shrink-0">tune</span>
              <span className="truncate">
                {language === 'es' ? 'Actualizar Actividades Existentes...' : 'Bulk Update Existing Activities...'}
              </span>
            </button>
          </div>
        </div>
      </section>

      {/* SECTION 4: GESTIÓN Y ELIMINACIÓN DE REGISTROS ESPECÍFICOS */}
      <section className="alpine-panel p-4 sm:p-6 space-y-4">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-2xl bg-amber-500/10 text-amber-600 flex items-center justify-center shrink-0">
            <span className="material-symbols-outlined text-xl">delete_sweep</span>
          </div>
          <div className="min-w-0 flex-1">
            <h2 className="text-base font-bold text-on-surface leading-snug break-words">
              {language === 'es' ? 'Eliminación Puntual de Actividades y Fotos' : 'Selective Deletion of Activities & Photos'}
            </h2>
            <p className="text-xs text-on-surface-variant truncate">
              {language === 'es' ? 'Elimina un registro específico o limpia todas las fotografías' : 'Delete a specific activity or clear all photographs'}
            </p>
          </div>
        </div>

        <div className="space-y-4 pt-2">
          {/* Selector de actividad a eliminar */}
          <div className="p-4 rounded-2xl bg-surface-container-low border border-outline-variant/10 space-y-3">
            <label className="text-xs font-bold text-primary block">
              {language === 'es' ? 'Eliminar una actividad concreta:' : 'Delete a specific activity:'}
            </label>
            <div className="flex flex-col sm:flex-row gap-2">
              <select
                value={selectedActivityToDelete}
                onChange={(e) => setSelectedActivityToDelete(e.target.value)}
                className="w-full sm:flex-1 min-w-0 truncate bg-surface-container-lowest border border-outline-variant/20 rounded-xl px-3 py-2.5 text-xs text-on-surface font-semibold focus:ring-1 focus:ring-primary"
              >
                <option value="">{language === 'es' ? '-- Selecciona una actividad --' : '-- Select an activity --'}</option>
                {activities.map((a) => (
                  <option key={a.id} value={a.id}>
                    {a.name || 'Actividad'} ({a.date ? a.date.split('T')[0] : 'Sin fecha'})
                  </option>
                ))}
              </select>

              <button
                onClick={handleDeleteSingleActivity}
                disabled={!selectedActivityToDelete || actionLoading === 'delete-activity'}
                className="w-full sm:w-auto px-4 py-2.5 rounded-xl bg-error/10 hover:bg-error/20 text-error font-bold text-xs transition-all disabled:opacity-40 cursor-pointer flex items-center justify-center gap-1 shrink-0"
              >
                <span className="material-symbols-outlined text-sm shrink-0">delete</span>
                <span className="truncate">
                  {actionLoading === 'delete-activity'
                    ? (language === 'es' ? 'Eliminando...' : 'Deleting...')
                    : (language === 'es' ? 'Eliminar Actividad' : 'Delete Activity')}
                </span>
              </button>
            </div>
          </div>

          {/* Botón eliminar todas las fotos */}
          <div className="p-4 rounded-2xl bg-surface-container-low border border-outline-variant/10 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="min-w-0 flex-1">
              <span className="text-xs font-bold text-primary block">
                {language === 'es' ? 'Eliminar todas las fotografías de actividades' : 'Delete all activity photographs'}
              </span>
              <span className="text-[11px] text-on-surface-variant block mt-0.5 leading-snug">
                {language === 'es'
                  ? 'Borra las fotos asociadas de tus actividades conservando la información técnica y deportiva'
                  : 'Removes associated photos while preserving technical sports metrics'}
              </span>
            </div>
            <button
              onClick={handleDeleteAllPhotos}
              disabled={actionLoading === 'delete-photos'}
              className="w-full sm:w-auto px-4 py-2.5 rounded-xl bg-amber-500/10 hover:bg-amber-500/20 text-amber-700 dark:text-amber-400 font-bold text-xs transition-all disabled:opacity-40 cursor-pointer shrink-0 flex items-center justify-center gap-1"
            >
              <span className="material-symbols-outlined text-sm shrink-0">hide_image</span>
              <span className="truncate">
                {actionLoading === 'delete-photos'
                  ? (language === 'es' ? 'Borrando...' : 'Erasing...')
                  : (language === 'es' ? 'Eliminar Todas las Fotos' : 'Delete All Photos')}
              </span>
            </button>
          </div>
        </div>
      </section>

      {/* SECTION 5: SERVICIOS CONECTADOS Y REVOCACIONES */}
      <section className="alpine-panel p-4 sm:p-6 space-y-4">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-2xl bg-orange-500/10 text-orange-600 flex items-center justify-center shrink-0">
            <span className="material-symbols-outlined text-xl">hub</span>
          </div>
          <div className="min-w-0 flex-1">
            <h2 className="text-base font-bold text-on-surface leading-snug break-words">
              {language === 'es' ? 'Integraciones y Revocación de Terceros' : 'Integrations & Third-Party Revocation'}
            </h2>
            <p className="text-xs text-on-surface-variant truncate">
              {language === 'es' ? 'Revoca accesos y borra credenciales de servicios externos' : 'Revoke access and wipe third-party credentials'}
            </p>
          </div>
        </div>

        <div className="space-y-3 pt-2">
          {/* Strava */}
          <div className="p-4 rounded-2xl bg-surface-container-low border border-outline-variant/10 flex flex-col min-[420px]:flex-row min-[420px]:items-center justify-between gap-3">
            <div className="flex items-center gap-3 min-w-0 flex-1">
              <span className="material-symbols-outlined text-orange-500 shrink-0">directions_run</span>
              <div className="min-w-0 flex-1">
                <span className="text-xs font-bold text-primary block truncate">Strava</span>
                <span className="text-[11px] text-on-surface-variant truncate block">
                  {Boolean(summary?.hasStravaConnected || (settings as any)?.stravaConfig?.accessToken || (settings as any)?.stravaConfig?.encryptedAccessToken || (settings as any)?.stravaConfig?.status === 'connected' || (settings as any)?.stravaConfig?.connected === true || (settings as any)?.stravaConfig?.athleteId || (settings as any)?.stravaConfig?.athleteName)
                    ? (language === 'es' ? 'Conectado mediante OAuth2' : 'Connected via OAuth2')
                    : (language === 'es' ? 'No conectado' : 'Not connected')}
                </span>
              </div>
            </div>
            <button
              onClick={handleRevokeStrava}
              disabled={actionLoading === 'revoke-strava'}
              className="w-full min-[420px]:w-auto px-3 py-1.5 rounded-xl bg-orange-500/10 hover:bg-orange-500/20 text-orange-600 font-bold text-xs transition-all cursor-pointer disabled:opacity-50 shrink-0 text-center"
            >
              {actionLoading === 'revoke-strava'
                ? '...'
                : (language === 'es' ? 'Revocar Strava' : 'Revoke Strava')}
            </button>
          </div>

          {/* Garmin */}
          <div className="p-4 rounded-2xl bg-surface-container-low border border-outline-variant/10 flex flex-col min-[420px]:flex-row min-[420px]:items-center justify-between gap-3">
            <div className="flex items-center gap-3 min-w-0 flex-1">
              <span className="material-symbols-outlined text-blue-500 shrink-0">watch</span>
              <div className="min-w-0 flex-1">
                <span className="text-xs font-bold text-primary block truncate">Garmin Connect</span>
                <span className="text-[11px] text-on-surface-variant truncate block">
                  {summary?.hasGarminConnected
                    ? (language === 'es' ? 'Sesión vinculada' : 'Session linked')
                    : (language === 'es' ? 'No vinculado' : 'Not linked')}
                </span>
              </div>
            </div>
            <button
              onClick={handleRevokeGarmin}
              disabled={actionLoading === 'revoke-garmin'}
              className="w-full min-[420px]:w-auto px-3 py-1.5 rounded-xl bg-blue-500/10 hover:bg-blue-500/20 text-blue-600 font-bold text-xs transition-all cursor-pointer disabled:opacity-50 shrink-0 text-center"
            >
              {actionLoading === 'revoke-garmin'
                ? '...'
                : (language === 'es' ? 'Revocar Garmin' : 'Revoke Garmin')}
            </button>
          </div>

          {/* Health Connect */}
          <div className="p-4 rounded-2xl bg-surface-container-low border border-outline-variant/10 flex flex-col min-[420px]:flex-row min-[420px]:items-center justify-between gap-3">
            <div className="flex items-center gap-3 min-w-0 flex-1">
              <span className="material-symbols-outlined text-emerald-500 shrink-0">favorite</span>
              <div className="min-w-0 flex-1">
                <span className="text-xs font-bold text-primary block truncate">Health Connect (Android)</span>
                <span className="text-[11px] text-on-surface-variant truncate block">
                  {summary?.hasHealthConnectEnabled
                    ? (language === 'es' ? 'Sincronización activa' : 'Active sync')
                    : (language === 'es' ? 'Desactivado' : 'Disabled')}
                </span>
              </div>
            </div>
            <button
              onClick={handleRevokeHealthConnect}
              disabled={actionLoading === 'revoke-health'}
              className="w-full min-[420px]:w-auto px-3 py-1.5 rounded-xl bg-emerald-500/10 hover:bg-emerald-500/20 text-emerald-600 font-bold text-xs transition-all cursor-pointer disabled:opacity-50 shrink-0 text-center"
            >
              {actionLoading === 'revoke-health'
                ? '...'
                : (language === 'es' ? 'Revocar Health' : 'Revoke Health')}
            </button>
          </div>
        </div>
      </section>

      {/* SECTION 6: CONSENTIMIENTOS ESPECÍFICOS */}
      <section className="alpine-panel p-4 sm:p-6 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0 flex-1">
            <div className="w-10 h-10 rounded-2xl bg-teal-500/10 text-teal-600 flex items-center justify-center shrink-0">
              <span className="material-symbols-outlined text-xl">checklist</span>
            </div>
            <div className="min-w-0 flex-1">
              <h2 className="text-base font-bold text-on-surface leading-snug break-words">
                {language === 'es' ? 'Consentimientos Específicos e Informados' : 'Granular & Informed Consents'}
              </h2>
              <p className="text-xs text-on-surface-variant truncate">
                {language === 'es' ? 'Gestiona individualmente las autorizaciones concedidas' : 'Individually manage your granted authorizations'}
              </p>
            </div>
          </div>

          <button
            onClick={handleWithdrawAllConsents}
            disabled={actionLoading === 'withdraw-consents'}
            className="w-full sm:w-auto px-3.5 py-2 rounded-xl bg-error/10 hover:bg-error/20 text-error font-extrabold text-xs transition-all cursor-pointer disabled:opacity-50 shrink-0 text-center"
          >
            {language === 'es' ? 'Retirar Todos' : 'Withdraw All'}
          </button>
        </div>

        <div className="space-y-3 pt-2">
          {[
            {
              key: 'gpsLocation',
              label: language === 'es' ? 'Ubicación GPS y altitud precisa' : 'GPS location & elevation tracking',
              desc: language === 'es' ? 'Permite registrar rutas, calcular desniveles y generar perfiles topográficos' : 'Enables route recording, elevation gain, and topo profiles',
            },
            {
              key: 'healthMetrics',
              label: language === 'es' ? 'Métricas de salud y frecuencia cardíaca' : 'Health metrics & heart rate',
              desc: language === 'es' ? 'Permite guardar pulsaciones y esfuerzo físico aportados voluntariamente' : 'Enables storing heart rate and physical effort logged voluntarily',
            },
            {
              key: 'photos',
              label: language === 'es' ? 'Fotografías e imágenes de actividad' : 'Photographs & route topos',
              desc: language === 'es' ? 'Permite subir croquis de vías y fotografías del entorno deportivo' : 'Allows uploading climbing topos and activity photos',
            },
            {
              key: 'thirdPartySync',
              label: language === 'es' ? 'Sincronización con terceros (Strava, Garmin, Sheets)' : 'Third-party synchronization (Strava, Garmin, Sheets)',
              desc: language === 'es' ? 'Permite transferir datos mediante APIs autorizadas expresamente' : 'Allows data exchange via authorized APIs',
            },
            {
              key: 'socialSharing',
              label: language === 'es' ? 'Compartición y visibilidad social' : 'Social sharing & partner visibility',
              desc: language === 'es' ? 'Permite compartir actividades con compañeros de cordada o amigos' : 'Allows sharing activities with rope partners or friends',
            },
          ].map((item) => (
            <div key={item.key} className="flex items-center justify-between gap-4 p-3.5 rounded-2xl bg-surface-container-low border border-outline-variant/10">
              <div className="min-w-0 flex-1 pr-2">
                <span className="text-xs font-bold text-primary block truncate">{item.label}</span>
                <span className="text-[11px] text-on-surface-variant block mt-0.5 leading-snug">{item.desc}</span>
              </div>
              <input
                type="checkbox"
                checked={!!consents[item.key as keyof PrivacyConsents]}
                onChange={(e) => {
                  setConsents((prev) => ({
                    ...prev,
                    [item.key]: e.target.checked,
                  }));
                }}
                className="w-5 h-5 accent-teal-600 cursor-pointer shrink-0"
              />
            </div>
          ))}

          <button
            onClick={handleSavePrivacyPreferences}
            disabled={actionLoading === 'save-privacy-prefs'}
            className="w-full mt-2 bg-teal-700 hover:bg-teal-800 text-white font-bold text-xs py-2.5 rounded-xl transition-all active:scale-[0.98] cursor-pointer"
          >
            {language === 'es' ? 'Guardar Cambios de Consentimiento' : 'Save Consent Changes'}
          </button>
        </div>
      </section>

      {/* SECTION 7: SESIONES Y CACHÉ LOCAL */}
      <section className="alpine-panel p-4 sm:p-6 space-y-4">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-2xl bg-indigo-500/10 text-indigo-600 flex items-center justify-center shrink-0">
            <span className="material-symbols-outlined text-xl">devices</span>
          </div>
          <div className="min-w-0 flex-1">
            <h2 className="text-base font-bold text-on-surface leading-snug break-words">
              {language === 'es' ? 'Sesiones Activas y Caché del Dispositivo' : 'Active Sessions & Device Cache'}
            </h2>
            <p className="text-xs text-on-surface-variant truncate">
              {language === 'es' ? 'Cierra accesos remotos y vacía la base de datos offline local' : 'Close remote access and wipe local offline cache'}
            </p>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2">
          <button
            onClick={handleRevokeAllSessions}
            disabled={actionLoading === 'revoke-sessions'}
            className="w-full p-3.5 rounded-2xl bg-surface-container-high hover:bg-surface-container-highest text-primary font-bold text-xs border border-outline-variant/15 flex items-center justify-center gap-2 transition-all cursor-pointer disabled:opacity-50 min-w-0"
          >
            <span className="material-symbols-outlined text-base shrink-0">logout</span>
            <span className="truncate">
              {actionLoading === 'revoke-sessions'
                ? (language === 'es' ? 'Revocando...' : 'Revoking...')
                : (language === 'es' ? 'Cerrar Todas las Sesiones' : 'Log Out of All Devices')}
            </span>
          </button>

          <button
            onClick={handleClearOfflineData}
            disabled={actionLoading === 'clear-offline'}
            className="w-full p-3.5 rounded-2xl bg-surface-container-high hover:bg-surface-container-highest text-primary font-bold text-xs border border-outline-variant/15 flex items-center justify-center gap-2 transition-all cursor-pointer disabled:opacity-50 min-w-0"
          >
            <span className="material-symbols-outlined text-base shrink-0">cached</span>
            <span className="truncate">
              {actionLoading === 'clear-offline'
                ? (language === 'es' ? 'Limpiando...' : 'Clearing...')
                : (language === 'es' ? 'Vaciar Cachés y Colas Offline' : 'Clear Offline Caches & Queues')}
            </span>
          </button>
        </div>
      </section>

      {/* SECTION 8: ZONA DE PELIGRO - BORRAR CUENTA (GDPR ART. 17 DERECHO AL OLVIDO) */}
      <section className="bg-surface-container-lowest rounded-3xl p-4 sm:p-6 border border-error/20 shadow-xs space-y-4">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-2xl bg-error/10 text-error flex items-center justify-center shrink-0">
            <span className="material-symbols-outlined text-xl">warning</span>
          </div>
          <div className="min-w-0 flex-1">
            <h2 className="text-base font-extrabold text-error truncate">
              {language === 'es' ? 'Zona de Peligro: Derecho al Olvido' : 'Danger Zone: Right to Be Forgotten'}
            </h2>
            <p className="text-xs text-on-surface-variant truncate">
              {language === 'es'
                ? 'Eliminación definitiva de tu cuenta y de todos tus datos sin posibilidad de recuperación'
                : 'Irreversible deletion of your account and all records'}
            </p>
          </div>
        </div>

        <p className="text-xs text-on-surface-variant leading-relaxed">
          {language === 'es'
            ? 'Conforme al Artículo 17 del RGPD, al borrar tu cuenta se purgarán inmediatamente todas tus actividades, tracks GPX, fotos, material, ajustes, sesiones y credenciales tanto en Firebase como en el backend y en la caché de tu dispositivo.'
            : 'Pursuant to GDPR Article 17, deleting your account permanently purges all activities, GPS routes, photos, gear, settings, sessions, and device caches immediately.'}
        </p>

        <button
          onClick={() => {
            setDeleteConfirmationInput('');
            setShowDeleteAccountModal(true);
          }}
          className="w-full bg-error text-on-error font-extrabold text-xs py-3 px-4 rounded-xl hover:brightness-110 active:scale-[0.98] transition-all cursor-pointer flex items-center justify-center gap-2 shadow-xs min-w-0"
        >
          <span className="material-symbols-outlined text-base shrink-0">person_remove</span>
          <span className="truncate">
            {language === 'es' ? 'Borrar Mi Cuenta y Todos Mis Datos' : 'Delete My Account & All Data'}
          </span>
        </button>
      </section>

      {/* MODAL: ACTUALIZACIÓN MASIVA DE VISIBILIDAD */}
      <AnimatePresence>
        {showBulkVisModal && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm">
            <motion.div
              initial={{ opacity: 0, scale: 0.95 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.95 }}
              className="bg-surface-container-lowest max-w-sm w-full rounded-3xl p-5 border border-outline-variant/15 shadow-2xl space-y-4"
            >
              <h3 className="text-sm font-black text-primary">
                {language === 'es' ? 'Actualizar Visibilidad en Lote' : 'Bulk Update Visibility'}
              </h3>
              <p className="text-xs text-on-surface-variant leading-relaxed">
                {language === 'es'
                  ? 'Aplica este nivel de visibilidad a todas tus actividades existentes:'
                  : 'Apply this visibility setting across all your existing activities:'}
              </p>

              <div className="space-y-2">
                {(['private', 'shared', 'public'] as const).map((vis) => (
                  <button
                    key={vis}
                    type="button"
                    onClick={() => setBulkTargetVis(vis)}
                    className={`w-full py-2.5 px-3 rounded-xl text-xs font-bold transition-all text-left flex items-center gap-2 border ${
                      bulkTargetVis === vis
                        ? 'bg-primary text-on-primary border-primary'
                        : 'bg-surface-container-low text-on-surface-variant border-outline-variant/15'
                    }`}
                  >
                    <span>{vis === 'private' ? '🔒' : vis === 'shared' ? '👥' : '🌍'}</span>
                    <span>
                      {vis === 'private'
                        ? (language === 'es' ? 'Privada (Solo visible por ti)' : 'Private (Only you)')
                        : vis === 'shared'
                        ? (language === 'es' ? 'Solo Amigos / Compañeros' : 'Friends / Rope partners only')
                        : (language === 'es' ? 'Pública (Comunidad)' : 'Public (Community)')}
                    </span>
                  </button>
                ))}
              </div>

              <div className="flex gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setShowBulkVisModal(false)}
                  className="flex-1 py-2.5 rounded-xl bg-surface-container-high text-on-surface text-xs font-bold"
                >
                  {language === 'es' ? 'Cancelar' : 'Cancel'}
                </button>
                <button
                  type="button"
                  onClick={handleBulkVisibility}
                  disabled={actionLoading === 'bulk-vis'}
                  className="flex-1 py-2.5 rounded-xl bg-primary text-on-primary text-xs font-bold"
                >
                  {actionLoading === 'bulk-vis'
                    ? (language === 'es' ? 'Actualizando...' : 'Updating...')
                    : (language === 'es' ? 'Aplicar' : 'Apply')}
                </button>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* MODAL: CONFIRMACIÓN DE BORRADO DE CUENTA */}
      <AnimatePresence>
        {showDeleteAccountModal && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm">
            <motion.div
              initial={{ opacity: 0, scale: 0.95 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.95 }}
              className="bg-surface-container-lowest max-w-md w-full rounded-3xl p-5 border border-error/30 shadow-2xl space-y-4"
            >
              <div className="flex items-center gap-3 text-error">
                <span className="material-symbols-outlined text-2xl">error</span>
                <h3 className="text-base font-black">
                  {language === 'es' ? '¿Confirmas el borrado de tu cuenta?' : 'Confirm Permanent Account Deletion'}
                </h3>
              </div>

              <p className="text-xs text-on-surface-variant leading-relaxed">
                {language === 'es'
                  ? 'Esta operación es IRREVERSIBLE. Se borrarán todas tus rutas, tracks GPX, fotos, estadísticas y configuraciones. Para continuar, escribe exactamente la palabra BORRAR:'
                  : 'This operation is IRREVERSIBLE. All routes, GPS tracks, photos, and settings will be permanently erased. To confirm, type DELETE below:'}
              </p>

              <input
                type="text"
                placeholder={language === 'es' ? 'Escribe BORRAR' : 'Type DELETE'}
                value={deleteConfirmationInput}
                onChange={(e) => setDeleteConfirmationInput(e.target.value.toUpperCase())}
                className="w-full bg-surface-container-low border border-error/30 rounded-xl px-4 py-3 text-sm font-black text-error text-center tracking-widest uppercase focus:ring-2 focus:ring-error"
              />

              <div className="flex gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setShowDeleteAccountModal(false)}
                  className="flex-1 py-2.5 rounded-xl bg-surface-container-high text-on-surface text-xs font-bold"
                >
                  {language === 'es' ? 'Cancelar' : 'Cancel'}
                </button>
                <button
                  type="button"
                  onClick={handleDeleteAccountPermanently}
                  disabled={
                    (deleteConfirmationInput !== 'BORRAR' && deleteConfirmationInput !== 'DELETE') ||
                    actionLoading === 'delete-account'
                  }
                  className="flex-1 py-2.5 rounded-xl bg-error text-on-error text-xs font-black disabled:opacity-40"
                >
                  {actionLoading === 'delete-account'
                    ? (language === 'es' ? 'Eliminando...' : 'Deleting...')
                    : (language === 'es' ? 'Borrar Definitivamente' : 'Delete Permanently')}
                </button>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* MODAL: CONFIRMACIÓN DE ACCIÓN CRÍTICA (FOTOS / CONSENTIMIENTOS) */}
      <AnimatePresence>
        {confirmAction && (
          <div
            className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm"
            onClick={() => setConfirmAction(null)}
          >
            <motion.div
              initial={{ opacity: 0, scale: 0.95 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.95 }}
              onClick={(e) => e.stopPropagation()}
              role="dialog"
              aria-modal="true"
              className="bg-surface-container-lowest max-w-sm w-full rounded-3xl p-5 border border-outline-variant/20 shadow-2xl space-y-4"
            >
              <div className="flex items-center gap-3 text-amber-600 dark:text-amber-400">
                <span className="material-symbols-outlined text-2xl">
                  {confirmAction === 'delete-photos' ? 'hide_image' : 'gpp_maybe'}
                </span>
                <h3 className="text-sm font-black text-on-surface">
                  {confirmAction === 'delete-photos'
                    ? (language === 'es' ? '¿Eliminar todas las fotos?' : 'Delete all photos?')
                    : (language === 'es' ? '¿Retirar todos los consentimientos?' : 'Withdraw all consents?')}
                </h3>
              </div>

              <p className="text-xs text-on-surface-variant leading-relaxed">
                {confirmAction === 'delete-photos'
                  ? (language === 'es'
                      ? 'Se eliminarán las fotografías de todas tus actividades manteniendo tus datos deportivos. Esta acción no se puede deshacer.'
                      : 'All photos from your activities will be permanently removed while keeping sports metrics. This action cannot be undone.')
                  : (language === 'es'
                      ? 'Se desvincularán los servicios de terceros y se establecerá la configuración de privacidad más restrictiva.'
                      : 'Third-party services will be unlinked and the strictest privacy settings will be applied.')}
              </p>

              <div className="flex gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setConfirmAction(null)}
                  className="flex-1 py-2.5 rounded-xl bg-surface-container-high text-on-surface text-xs font-bold cursor-pointer"
                >
                  {language === 'es' ? 'Cancelar' : 'Cancel'}
                </button>
                <button
                  type="button"
                  onClick={confirmAction === 'delete-photos' ? executeDeleteAllPhotos : executeWithdrawAllConsents}
                  className="flex-1 py-2.5 rounded-xl bg-error text-on-error text-xs font-black cursor-pointer"
                >
                  {confirmAction === 'delete-photos'
                    ? (language === 'es' ? 'Eliminar fotos' : 'Delete photos')
                    : (language === 'es' ? 'Retirar todo' : 'Withdraw all')}
                </button>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>
    </motion.div>
  );
}
