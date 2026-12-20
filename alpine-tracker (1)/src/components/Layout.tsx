import { ActivityIcon } from "./ActivityIcon";
import React, { useState } from 'react';
import { Outlet, Link, useLocation, useNavigate } from 'react-router-dom';
import { useAuth } from '../contexts/AuthContext';
import { useLanguage } from '../contexts/LanguageContext';
import { useActivities } from '../contexts/ActivitiesContext';
import { cn } from '../lib/utils';
import { motion } from 'motion/react';
import { getTranslatedType, normalizeActivityType, getActivityColor } from '../utils/activityUtils';
import { triggerImpact } from '../utils/haptics';
import OfflineSyncModal from './OfflineSyncModal';
import SyncStatusBar from './SyncStatusBar';

export default function Layout() {
  const { user } = useAuth();
  const { t, language } = useLanguage();
  const { queueCount, settings } = useActivities();
  const location = useLocation();
  const navigate = useNavigate();
  const [showSyncModal, setShowSyncModal] = useState(false);

  const [showQuotaWarning, setShowQuotaWarning] = React.useState(() => {
    return sessionStorage.getItem('firestore-quota-exceeded') === 'true' &&
           sessionStorage.getItem('firestore-quota-exceeded-dismissed') !== 'true';
  });

  const [stravaSyncCount, setStravaSyncCount] = React.useState<number | null>(null);
  const [isSavingActivity, setIsSavingActivity] = useState(false);

  React.useEffect(() => {
    const handleQuotaExceeded = () => {
      sessionStorage.setItem('firestore-quota-exceeded', 'true');
      sessionStorage.removeItem('firestore-quota-exceeded-dismissed');
      setShowQuotaWarning(true);
    };

    const handleStravaAutoImport = (e: Event) => {
      const count = (e as CustomEvent).detail?.count;
      if (count && count > 0) {
        setStravaSyncCount(count);
        // Automatically hide after 5 seconds
        setTimeout(() => {
          setStravaSyncCount(null);
        }, 5000);
      }
    };

    const handleActivitySaving = (e: Event) => {
      setIsSavingActivity(Boolean((e as CustomEvent).detail?.saving));
    };

    window.addEventListener('firestore-quota-exceeded', handleQuotaExceeded);
    window.addEventListener('strava-activities-auto-imported', handleStravaAutoImport);
    window.addEventListener('activity-form-saving', handleActivitySaving);
    return () => {
      window.removeEventListener('firestore-quota-exceeded', handleQuotaExceeded);
      window.removeEventListener('strava-activities-auto-imported', handleStravaAutoImport);
      window.removeEventListener('activity-form-saving', handleActivitySaving);
    };
  }, []);

  const searchParams = new URLSearchParams(location.search);
  const selectedType = searchParams.get('type');

  const isDetail = location.pathname.startsWith('/activity/') || 
                   location.pathname.startsWith('/log') || 
                   location.pathname.startsWith('/settings') ||
                 location.pathname === '/debug' || location.pathname === '/debug/strava' || 
                   location.pathname.startsWith('/gear') || 
                   location.pathname.startsWith('/library') ||
                   location.pathname.startsWith('/privacy') ||
                   location.pathname.startsWith('/terms') ||
                   location.pathname.startsWith('/cookies') ||
                   location.pathname.startsWith('/legal') ||
                   (location.pathname === '/stats' && !!selectedType);

  React.useEffect(() => {
    let current = location.pathname + location.search;

    // If popup persistence is disabled, do not include popup search parameters in the history stack
    const persistence = localStorage.getItem('popupPersistence') !== 'false';
    if (!persistence) {
      const currentSearchParams = new URLSearchParams(location.search);
      const popupParams = ['partner', 'lat', 'lng', 'mapType', 'type', 'modal', 'date'];
      let modified = false;
      popupParams.forEach(param => {
        if (currentSearchParams.has(param)) {
          currentSearchParams.delete(param);
          modified = true;
        }
      });
      if (modified) {
        const newSearch = currentSearchParams.toString();
        current = location.pathname + (newSearch ? `?${newSearch}` : '');
      }
    }

    sessionStorage.setItem('currentPath', current);

    let stack: string[] = [];
    try {
      stack = JSON.parse(sessionStorage.getItem('customHistoryStack') || '[]');
    } catch (e) {
      stack = [];
    }

    stack = stack.filter(p => p && !p.includes('/login'));

    const isPlainMainTab = (p: string) => ['/', '/planned', '/stats', '/map'].includes(p);

    if (stack.length === 0) {
      if (current && !current.includes('/login')) {
        stack.push(current);
      }
    } else if (isPlainMainTab(current) && isPlainMainTab(stack[stack.length - 1])) {
      // Bottom nav switches between main tabs with replace: true, so replace the top tab instead of appending
      stack[stack.length - 1] = current;
    } else {
      const lastIndex = stack.indexOf(current);
      if (lastIndex !== -1) {
        // Collapsible back-navigation detection: trim details forward to prevent loops
        stack = stack.slice(0, lastIndex + 1);
      } else {
        stack.push(current);
      }
    }

    sessionStorage.setItem('customHistoryStack', JSON.stringify(stack));

    if (stack.length > 1) {
      sessionStorage.setItem('prevPath', stack[stack.length - 2]);
    } else {
      sessionStorage.removeItem('prevPath');
    }
  }, [location]);

  // Handle native back button/navigation when popupPersistence is disabled
  const lastPathnameRef = React.useRef<string | null>(sessionStorage.getItem('lastPathname'));

  React.useEffect(() => {
    const prevPathname = lastPathnameRef.current;
    const currentPathname = location.pathname;

    // Save current pathname as the last pathname for the next transition
    lastPathnameRef.current = currentPathname;
    sessionStorage.setItem('lastPathname', currentPathname);

    // If popup persistence is disabled, let's handle the back button/navigation
    const persistence = localStorage.getItem('popupPersistence') !== 'false';
    if (!persistence) {
      // If the pathname actually changed (meaning we navigated between pages, not just opening/closing popups)
      if (prevPathname && prevPathname !== currentPathname) {
        // If the new URL has popup-related search parameters, strip them!
        const popupParams = ['partner', 'lat', 'lng', 'mapType', 'type', 'modal', 'date'];
        const currentSearchParams = new URLSearchParams(location.search);
        let hasAnyPopupParam = false;
        popupParams.forEach(param => {
          if (currentSearchParams.has(param)) {
            currentSearchParams.delete(param);
            hasAnyPopupParam = true;
          }
        });

        if (hasAnyPopupParam) {
          const newSearch = currentSearchParams.toString();
          const targetURL = currentPathname + (newSearch ? `?${newSearch}` : '');
          navigate(targetURL, { replace: true });
        }
      }
    }
  }, [location, navigate]);

  React.useEffect(() => {
    const path = location.pathname;

    // 1. If we leave the Dashboard flow (which is '/', '/activity/:id', and '/log'), clear Dashboard search memory
    const isDashboardFlow = path === '/' || path.startsWith('/activity/') || path.startsWith('/log');
    if (!isDashboardFlow) {
      sessionStorage.removeItem('dash-searchQuery');
      sessionStorage.removeItem('dash-showSearch');
      sessionStorage.removeItem('dash-filterPartner');
      sessionStorage.removeItem('dash-filterZone');
      sessionStorage.removeItem('dash-dateFrom');
      sessionStorage.removeItem('dash-dateTo');
      sessionStorage.removeItem('dash-filterYear');
      sessionStorage.removeItem('dash-showFilters');
    }

    // 2. If we leave the Library page ('/library'), clear Library search memory
    if (path !== '/library') {
      sessionStorage.removeItem('lib-searchQuery');
    }

    // 3. If we leave the Gear page ('/gear'), clear Gear search memory
    if (path !== '/gear') {
      sessionStorage.removeItem('gear-search');
    }

    // 4. If we leave the Planned flow (which is '/planned', '/activity/:id', and '/log'), clear Planned filter & search memory
    const isPlannedFlow = path === '/planned' || path.startsWith('/activity/') || path.startsWith('/log');
    if (!isPlannedFlow) {
      sessionStorage.removeItem('planned-filterSearch');
      sessionStorage.removeItem('planned-filterType');
      sessionStorage.removeItem('planned-filterCountry');
      sessionStorage.removeItem('planned-filterRange');
      sessionStorage.removeItem('planned-filterTown');
    }
  }, [location.pathname]);

  const handleNavClick = (path: string, e?: React.MouseEvent | React.PointerEvent) => {
    if (e) {
      e.preventDefault();
    }
    
    triggerImpact('light');
    
    if (location.pathname === path) {
      window.scrollTo({ top: 0, behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
    } else {
      if (path === '/') sessionStorage.removeItem('dashboard-scroll');
      if (path === '/planned') {
        sessionStorage.removeItem('planned-scroll');
        sessionStorage.removeItem('planned-visible-count');
        sessionStorage.removeItem('planned-filterSearch');
        sessionStorage.removeItem('planned-filterType');
        sessionStorage.removeItem('planned-filterCountry');
        sessionStorage.removeItem('planned-filterRange');
        sessionStorage.removeItem('planned-filterTown');
      }
      if (path === '/stats') sessionStorage.removeItem('stats-scroll');
      navigate(path, { replace: true });
    }
  };

  const handleBack = () => {
    triggerImpact('light');

    if (location.pathname === '/stats' && selectedType) {
      navigate('/stats', { replace: true });
      return;
    }

    const currentFullPath = location.pathname + location.search;
    const prevPath = sessionStorage.getItem('prevPath');
    if (prevPath && prevPath !== currentFullPath && !prevPath.includes('/login')) {
      navigate(prevPath, { replace: true });
    } else {
      // Fallbacks if directly loaded (no history)
      if (location.pathname.startsWith('/gear') || location.pathname.startsWith('/library') || location.pathname === '/privacy' || location.pathname === '/debug' || location.pathname === '/debug/strava') {
        navigate('/settings', { replace: true });
      } else if (
        location.pathname.startsWith('/privacy-policy') ||
        location.pathname.startsWith('/terms') ||
        location.pathname.startsWith('/cookies') ||
        location.pathname.startsWith('/legal')
      ) {
        navigate(user ? '/privacy' : '/', { replace: true });
      } else {
        navigate('/', { replace: true });
      }
    }
  };

  return (
    <div className={cn("alpine-shell min-h-screen min-h-[100dvh] bg-background text-on-background", !isDetail ? "pb-[calc(5rem+env(safe-area-inset-bottom))]" : "pb-[calc(2rem+env(safe-area-inset-bottom))]")}>
      <a className="audit-skip-link" href="#main-content" onClick={event => {
        event.preventDefault();
        document.getElementById('main-content')?.focus();
      }}>
        {language === 'es' ? 'Saltar al contenido' : language === 'fr' ? 'Aller au contenu' : 'Skip to content'}
      </a>
      <header className="alpine-header fixed top-0 w-full z-50 bg-surface-container-lowest pt-safe pl-[max(1rem,env(safe-area-inset-left))] pr-[max(1rem,env(safe-area-inset-right))] sm:pl-[max(1.5rem,env(safe-area-inset-left))] sm:pr-[max(1.5rem,env(safe-area-inset-right))] flex flex-col border-b border-outline-variant/60">
        <div className="flex items-center justify-between h-[3.25rem] sm:h-[3.5rem] relative">
          <div className="flex items-center gap-2 sm:gap-4 min-w-0 flex-1 mr-2">
            {isDetail ? (
              <button 
                onClick={handleBack} 
                aria-label={language === 'es' ? 'Volver' : language === 'fr' ? 'Retour' : 'Back'}
                className="text-primary active:scale-95 duration-150 transition-colors p-2 -ml-2 rounded-xl flex items-center justify-center min-w-[44px] min-h-[44px] shrink-0"
              >
                <span className="material-symbols-outlined text-2xl">arrow_back</span>
              </button>
            ) : (
              <span className="alpine-mark" aria-hidden="true"><span className="material-symbols-outlined text-[21px]">landscape</span></span>
            )}
            <div className="alpine-wordmark font-headline text-lg sm:text-xl text-on-surface flex items-center gap-2 min-w-0 truncate">
              {isDetail ? (
                location.pathname === '/log' ? <span className="truncate">{t('logActivity')}</span> : 
                location.pathname === '/settings' ? (
                  <span className="flex items-center gap-2 min-w-0 truncate">
                    <span className="material-symbols-outlined text-[20px] sm:text-[22px] shrink-0 text-primary">settings</span>
                    <span className="truncate">{t('settings')}</span>
                  </span>
                ) : 
                location.pathname.startsWith('/gear') ? (
                  <span className="flex items-center gap-2 min-w-0 truncate">
                    <span className="material-symbols-outlined text-[20px] sm:text-[22px] shrink-0 text-primary">backpack</span>
                    <span className="truncate">{language === 'es' ? 'Material' : language === 'fr' ? 'Matériel' : 'Gear'}</span>
                  </span>
                ) :
                location.pathname.startsWith('/library') ? (
                  <span className="flex items-center gap-2 min-w-0 truncate">
                    <span className="material-symbols-outlined text-[20px] sm:text-[22px] shrink-0 text-primary">menu_book</span>
                    <span className="truncate">{language === 'es' ? 'Guías' : language === 'fr' ? 'Topos' : 'Guides'}</span>
                  </span>
                ) :
                location.pathname === '/privacy' ? (
                  <span className="flex items-center gap-2 min-w-0 truncate">
                    <span className="material-symbols-outlined text-[20px] sm:text-[22px] shrink-0 text-primary">security</span>
                    <span className="truncate">{language === 'es' ? 'Privacidad' : language === 'fr' ? 'Confidentialité' : 'Privacy'}</span>
                  </span>
                ) :
                location.pathname === '/privacy-policy' ? (
                  <span className="flex items-center gap-2 min-w-0 truncate">
                    <span className="material-symbols-outlined text-[20px] sm:text-[22px] shrink-0 text-primary">policy</span>
                    <span className="truncate">{language === 'es' ? 'Política de privacidad' : language === 'fr' ? 'Politique de confidentialité' : 'Privacy Policy'}</span>
                  </span>
                ) :
                location.pathname === '/terms' ? (
                  <span className="flex items-center gap-2 min-w-0 truncate">
                    <span className="material-symbols-outlined text-[20px] sm:text-[22px] shrink-0 text-primary">gavel</span>
                    <span className="truncate">{language === 'es' ? 'Términos de uso' : language === 'fr' ? "Conditions d'utilisation" : 'Terms of Use'}</span>
                  </span>
                ) :
                location.pathname === '/cookies' ? (
                  <span className="flex items-center gap-2 min-w-0 truncate">
                    <span className="material-symbols-outlined text-[20px] sm:text-[22px] shrink-0 text-primary">cookie</span>
                    <span className="truncate">{language === 'es' ? 'Cookies y caché' : language === 'fr' ? 'Cookies et cache' : 'Cookies & Cache'}</span>
                  </span>
                ) :
                location.pathname === '/legal' ? (
                  <span className="flex items-center gap-2 min-w-0 truncate">
                    <span className="material-symbols-outlined text-[20px] sm:text-[22px] shrink-0 text-primary">contract</span>
                    <span className="truncate">{language === 'es' ? 'Aviso Legal' : language === 'fr' ? 'Mentions légales' : 'Legal Notice'}</span>
                  </span>
                ) :
                location.pathname === '/stats' && selectedType ? (
                  <span className="flex items-center gap-2 min-w-0 truncate">
                    <ActivityIcon type={selectedType} size="22px" className="shrink-0" style={{ color: getActivityColor(selectedType, settings?.customTypes || [], settings?.customColors || {}) }} />
                    <span className="truncate">{getTranslatedType(normalizeActivityType(selectedType), t, settings?.customTypes || [])}</span>
                  </span>
                ) :
                <span className="truncate">{t('activityDetail')}</span>
              ) : 'Alpine Tracker'}
            </div>
          </div>
          <div className="flex items-center gap-2 sm:gap-3 shrink-0">
            {isDetail && location.pathname === '/log' && (
              <button 
                type="submit"
                form="activity-form"
                disabled={isSavingActivity}
                onClick={() => triggerImpact('medium')}
                className="font-headline text-xs sm:text-sm font-black tracking-wider uppercase bg-primary text-on-primary hover:opacity-90 active:scale-95 disabled:opacity-60 transition-all px-3 py-1.5 min-h-[44px] rounded-lg flex items-center gap-1 cursor-pointer"
                title={language === 'es' ? 'Guardar actividad' : 'Save activity'}
                aria-label={language === 'es' ? 'Guardar actividad' : 'Save activity'}
              >
                <span className={`material-symbols-outlined text-[18px] ${isSavingActivity ? 'animate-spin' : ''}`}>
                  {isSavingActivity ? 'progress_activity' : 'save'}
                </span>
                <span>{isSavingActivity ? t('saving') : (language === 'es' ? 'Guardar' : language === 'fr' ? 'Sauver' : 'Save')}</span>
              </button>
            )}
            <SyncStatusBar queueCount={queueCount} onOpenSyncModal={() => setShowSyncModal(true)} />
            {location.pathname !== '/settings' && user && (
              <Link to="/settings" aria-label={t('settings')} className="w-10 h-10 min-w-[44px] min-h-[44px] rounded-full bg-surface-container-highest overflow-hidden border border-outline-variant/30 active:scale-95 transition-transform flex items-center justify-center shrink-0">
                {user?.photoURL ? (
                  <img src={user.photoURL} alt="Profile" className="w-full h-full object-cover" referrerPolicy="no-referrer" />
                ) : (
                  <span className="material-symbols-outlined text-primary text-xl">person</span>
                )}
              </Link>
            )}
          </div>
        </div>
      </header>

      {/* Strava notification overlay */}
      {stravaSyncCount !== null && (
        <div className="fixed top-[calc(3.5rem+env(safe-area-inset-top))] left-0 right-0 z-40 flex flex-col items-center pointer-events-none mt-2 px-4">
          <motion.div
            initial={{ y: -20, opacity: 0, scale: 0.95 }}
            animate={{ y: 0, opacity: 1, scale: 1 }}
            exit={{ y: -10, opacity: 0, scale: 0.95 }}
            className="bg-orange-500/10 backdrop-blur-md rounded-full shadow-lg border border-orange-500/20 flex items-center gap-1.5 px-4 py-1.5"
          >
            <span className="material-symbols-outlined text-[16px] text-orange-500">directions_run</span>
            <span className="text-xs font-medium text-orange-700 dark:text-orange-400">
              {language === 'es' 
                ? `Sincronizado con Strava: ¡${stravaSyncCount} nuevas actividades importadas!`
                : `Synced with Strava: ${stravaSyncCount} new activities imported!`}
            </span>
          </motion.div>
        </div>
      )}

      <main id="main-content" tabIndex={-1} className="pt-[calc(4rem+env(safe-area-inset-top))] sm:pt-[calc(4.5rem+env(safe-area-inset-top))] pl-[max(1rem,env(safe-area-inset-left))] pr-[max(1rem,env(safe-area-inset-right))] sm:pl-[max(1.5rem,env(safe-area-inset-left))] sm:pr-[max(1.5rem,env(safe-area-inset-right))] max-w-5xl mx-auto overflow-x-clip">
        {showQuotaWarning && (
          <div className="bg-amber-500/10 dark:bg-amber-500/5 text-amber-600 dark:text-amber-400 border border-amber-500/20 px-4 py-3.5 rounded-2xl flex items-start justify-between gap-3 shadow-md mb-6 animate-fade-in relative">
            <div className="flex items-start gap-2.5">
              <span className="material-symbols-outlined text-[18px] mt-0.5 select-none shrink-0 text-amber-500">cloud_off</span>
              <p className="text-xs font-medium leading-relaxed">
                {language === 'es' ? (
                  <>
                    <strong>Base de datos en modo local (Servidor Completo):</strong> Se ha alcanzado el límite diario del servidor. No te preocupes: puedes seguir usando la app normalmente, tus cambios se guardan localmente en tu dispositivo de forma segura y se sincronizarán solos cuando se restablezca el servicio.
                  </>
                ) : language === 'fr' ? (
                  <>
                    <strong>Base de données en mode local (Serveur Plein) :</strong> La limite quotidienne du serveur a été atteinte. Ne vous inquiétez pas : vous pouvez continuer à utiliser l'application normalement, vos modifications sont enregistrées localement en toute sécurité.
                  </>
                ) : (
                  <>
                    <strong>Database in local mode (Server Limit Reached):</strong> The server's daily write limit has been reached. No worries: you can keep using the app normally, your changes are securely saved on your device and will auto-sync when the service is reset.
                  </>
                )}
              </p>
            </div>
            <button 
              onClick={() => {
                setShowQuotaWarning(false);
                sessionStorage.setItem('firestore-quota-exceeded-dismissed', 'true');
              }}
              className="text-amber-600/70 hover:text-amber-600 dark:text-amber-400/70 dark:hover:text-amber-400 active:scale-90 transition-transform p-1.5 min-w-[44px] min-h-[44px] flex items-center justify-center rounded-lg"
              title="Dismiss"
              aria-label="Cerrar aviso"
            >
              <span className="material-symbols-outlined text-[16px] font-black">close</span>
            </button>
          </div>
        )}
        <Outlet />
      </main>

      {!isDetail && (
        <div className="fixed bottom-2 sm:bottom-3 left-0 right-0 w-full z-50 flex justify-center px-4 pb-safe pointer-events-none">
          <nav 
            aria-label={language === 'es' ? 'Navegación principal' : language === 'fr' ? 'Navigation principale' : 'Main navigation'}
            className="alpine-nav w-full max-w-sm flex justify-around items-center p-1 bg-surface-container-lowest rounded-2xl shadow-sm border border-outline-variant/70 pointer-events-auto select-none" 
            style={{ touchAction: 'manipulation' }}
          >
            {[
              { path: '/', icon: 'history', label: language === 'es' ? 'Actividades' : language === 'fr' ? 'Activités' : 'Activities' },
              { path: '/planned', icon: 'calendar_today', label: language === 'es' ? 'Planeado' : language === 'fr' ? 'Planifié' : 'Planned' },
              { path: '/stats', icon: 'leaderboard', label: language === 'es' ? 'Estadísticas' : language === 'fr' ? 'Statistiques' : 'Stats' },
              { path: '/map', icon: 'map', label: language === 'es' ? 'Mapa' : language === 'fr' ? 'Carte' : 'Map' },
            ].map((item) => {
              const isActive = location.pathname === item.path;
              return (
                <button 
                  key={item.path}
                  onClick={(e) => handleNavClick(item.path, e)}
                  aria-label={item.label}
                  title={item.label}
                  aria-current={isActive ? 'page' : undefined}
                  className={cn(
                    "relative flex-1 flex flex-col gap-0.5 items-center justify-center min-h-[44px] min-w-0 py-1 mx-0.5 rounded-xl cursor-pointer outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2 active:scale-95 transition-colors duration-100", 
                    isActive ? "text-primary font-bold" : "text-on-surface-variant hover:text-primary active:text-primary"
                  )}
                >
                  {isActive && (
                    <motion.div
                      layoutId="nav-active-pill"
                      transition={{ type: "spring", stiffness: 450, damping: 35 }}
                      className="absolute inset-0 bg-primary/12 rounded-xl"
                    />
                  )}
                  <span 
                    className="material-symbols-outlined text-[22px] leading-none relative z-10 transition-transform" 
                    style={{ fontVariationSettings: isActive ? '"FILL" 1' : '"FILL" 0' }}
                  >
                    {item.icon}
                  </span>
                  <span className="relative z-10 text-[10px] leading-tight font-semibold truncate max-w-full px-0.5">{item.label}</span>
                </button>
              );
            })}
          </nav>
        </div>
      )}

      <OfflineSyncModal
        isOpen={showSyncModal}
        onClose={() => setShowSyncModal(false)}
      />
    </div>
  );
}
