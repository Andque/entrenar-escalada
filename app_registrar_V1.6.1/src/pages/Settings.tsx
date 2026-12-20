import React, { useState, useEffect, useRef, lazy, Suspense } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { useNavigate, Link, useLocation } from 'react-router-dom';
import Papa from 'papaparse';
import { collection, writeBatch, doc, setDoc, updateDoc, getDocs, query, where, increment, deleteField, getDocFromServer, getDocFromCache } from 'firebase/firestore';
import { db, auth } from '../firebase';
import { checkFirestoreQuotaError } from '../utils/firestoreError';
import { useAuth } from '../contexts/AuthContext';
import { useLanguage } from '../contexts/LanguageContext';
import { Language } from '../i18n/translations';
import { DEFAULT_ACTIVITY_TYPES, ACTIVITY_COLORS } from '../constants/activityTypes';
import { PRESET_ACTIVITY_ICONS } from '../constants/activityIcons';
import { ActivityIcon } from '../components/ActivityIcon';
import { normalizeActivityType, findBestHistoricalLocationMatch } from '../utils/activityUtils';
import { optimizeTrackPoints, parseGpxStringToPoints } from '../utils/gpxUtils';
import { useActivities } from '../contexts/ActivitiesContext';
import { useModalBackHandler } from '../hooks/useModalBackHandler';
import { getOfflineQueue, enqueueActivity, removeActivityFromQueue } from '../utils/offlineQueue';
import { getBackendUrl, getAbsoluteApiUrl as getNetworkAbsoluteApiUrl, getServerMode, setServerMode } from '../utils/networkUtils';
import { Capacitor } from '@capacitor/core';
import { Browser } from '@capacitor/browser';
import { triggerImpact, triggerSelection, triggerNotification, setHapticsEnabled as saveHapticsEnabled } from '../utils/haptics';
import { checkHealthConnectStatus, openHealthConnectApp, requestHealthConnectPermissions, syncFromHealthConnect } from '../utils/healthConnect';
import { FriendActivityCard } from '../components/FriendActivityCard';
import { fetchFriendActivities, importFriendActivity, prepareFriendActivityForEdit, fetchActivityTrack, savePartnerEmailMapping, EMAIL_REGEX, maskEmail } from '../utils/friendSyncUtils';
import { isStyleDetectionEnabled, setStyleDetectionEnabled } from '../utils/climbingStyleUtils';
import { deleteFromCloudinary, verifyCloudinaryCredentials, uploadGpxToCloudinary } from '../utils/cloudinary';
import { fetchWithAuth, getAuthHeader, getStravaHeaders, syncRefreshedStravaTokens } from '../utils/apiAuth';
import { GarminTriangleDelta } from '../components/GarminBrandBadge';
import { syncToGoogleSheets, verifyGoogleSheetsConnection, normalizeGoogleSheetsUrl } from '../utils/googleSheetsSync';
import { GarminSyncService } from '../services/garminSyncService';
const StravaDebugModal = lazy(() => import('../components/debug/StravaDebugModal').then((m) => ({ default: m.StravaDebugModal })));
const GarminDebugModal = lazy(() => import('../components/debug/GarminDebugModal').then((m) => ({ default: m.GarminDebugModal })));
const GoogleSheetsDebugModal = lazy(() => import('../components/debug/GoogleSheetsDebugModal').then((m) => ({ default: m.GoogleSheetsDebugModal })));
const CorosDebugModal = lazy(() => import('../components/debug/CorosDebugModal').then((m) => ({ default: m.CorosDebugModal })));
const IntervalsTutorialModal = lazy(() => import('../components/IntervalsTutorialModal').then((m) => ({ default: m.IntervalsTutorialModal })));
import { mapIntervalsToAppType, convertIntervalsStreamsToGpxPoints } from '../utils/intervalsUtils';

const getBrandLogoSvg = (brandId: string, customClass: string = "w-5 h-5") => {
  const idNormalized = brandId.toLowerCase().replace('_', '');
  const hasColorClass = customClass.includes('text-');
  
  switch (idNormalized) {
    case 'strava':
      return (
        <svg viewBox="0 0 24 24" className={`${customClass} ${hasColorClass ? '' : 'text-[#FC4C02]'}`} fill="currentColor">
          {/* Canonical, precise Strava orange double chevron from simple-icons */}
          <path d="M15.387 17.944l-2.089-4.116h-3.065L15.387 24l5.15-10.172h-3.066m-7.008-5.599l2.836 5.598h4.172L10.463 0l-7 13.828h4.169" />
        </svg>
      );
    case 'garmin':
      return (
        <svg
          viewBox="0 0 24 24"
          className={`${customClass} ${hasColorClass ? '' : 'text-[#0071CE]'}`}
          fill="currentColor"
          xmlns="http://www.w3.org/2000/svg"
        >
          {/* Authentic Garmin Triangle Delta mark conforming to Garmin Brand Guidelines */}
          <polygon points="12,2 1,21.5 23,21.5" />
        </svg>
      );
    case 'coros':
      return (
        <svg
          viewBox="0 0 443 499"
          className={`${customClass} ${hasColorClass ? '' : 'text-[#8B1E2D]'}`}
          fill="currentColor"
          xmlns="http://www.w3.org/2000/svg"
        >
          {/* Authentic COROS vortex emblem in official granate / garnet red */}
          <path d="M246 0 L67 104 L67 302 L93 317 L114 153 L262 66 L419 131 L417 98 Z" />
          <path d="M268 93 L243 108 L375 215 L376 382 L242 482 L270 499 L442 400 L442 194 Z" />
          <path d="M26 153 L0 170 L0 368 L177 471 L352 371 L350 340 L198 406 L48 320 Z" />
        </svg>
      );
    case 'healthconnect':
    case 'health_connect':
    case 'android':
      return (
        <svg viewBox="0 0 511 411" className={customClass}>
          <g>
            <path fill="rgba(217,217,217,0.5)" fillRule="nonzero" d="M 45.246094 264.082031 C -15.097656 203.675781 -15.097656 105.734375 45.246094 45.328125 C 105.589844 -15.082031 203.429688 -15.082031 263.773438 45.328125 L 364.652344 146.3125 C 424.996094 206.71875 424.996094 304.660156 364.652344 365.066406 C 304.308594 425.472656 206.46875 425.472656 146.125 365.066406 Z M 45.246094 264.082031 " />
            <path fill="#003144" fillRule="evenodd" d="M 313.722656 197.292969 L 212.84375 96.308594 C 180.625 64.058594 128.390625 64.058594 96.171875 96.308594 C 63.957031 128.558594 63.957031 180.847656 96.171875 213.101562 L 197.054688 314.085938 C 229.269531 346.339844 281.507812 346.339844 313.722656 314.085938 C 345.945312 281.835938 345.945312 229.542969 313.722656 197.292969 Z M 45.246094 45.328125 C -15.097656 105.734375 -15.097656 203.675781 45.246094 264.082031 L 146.125 365.066406 C 206.472656 425.472656 304.308594 425.472656 364.652344 365.066406 C 424.996094 304.660156 424.996094 206.71875 364.652344 146.3125 L 263.773438 45.328125 C 203.425781 -15.082031 105.585938 -15.082031 45.246094 45.328125 Z M 45.246094 45.328125 " />
            <path fill="#FFFFFF" fillRule="nonzero" d="M 94.125 94.253906 C 126.769531 61.578125 179.699219 61.578125 212.34375 94.253906 L 311.175781 193.191406 C 343.824219 225.871094 343.824219 278.855469 311.175781 311.535156 C 278.53125 344.214844 225.601562 344.214844 192.957031 311.535156 L 94.125 212.597656 C 61.476562 179.917969 61.476562 126.933594 94.125 94.253906 Z M 94.125 94.253906 " />
            <path fill="#4285F4" fillRule="nonzero" d="M 247.199219 45.898438 C 307.542969 -14.507812 405.382812 -14.507812 465.726562 45.898438 C 526.074219 106.304688 526.074219 204.246094 465.726562 264.65625 L 364.847656 365.640625 C 304.503906 426.046875 206.664062 426.046875 146.316406 365.640625 C 85.972656 305.234375 85.972656 207.292969 146.316406 146.882812 Z M 247.199219 45.898438 " />
            <path fill="#4285F4" fillRule="evenodd" d="M 313.917969 314.660156 L 414.800781 213.671875 C 447.015625 181.421875 447.015625 129.128906 414.800781 96.878906 C 382.578125 64.628906 330.34375 64.628906 298.128906 96.878906 L 197.246094 197.867188 C 165.03125 230.117188 165.03125 282.40625 197.246094 314.660156 C 229.464844 346.910156 281.699219 346.910156 313.917969 314.660156 Z M 465.726562 45.898438 C 405.382812 -14.507812 307.542969 -14.507812 247.199219 45.898438 L 146.316406 146.882812 C 85.972656 207.292969 85.972656 305.234375 146.316406 365.640625 C 206.664062 426.046875 304.503906 426.046875 364.847656 365.640625 L 465.726562 264.65625 C 526.074219 204.246094 526.074219 106.304688 465.726562 45.898438 Z M 465.726562 45.898438 " />
            <path fill="#FFFFFF" fillRule="nonzero" d="M 196.367188 313.730469 C 163.722656 281.050781 163.722656 228.066406 196.367188 195.386719 L 295.203125 96.449219 C 327.847656 63.769531 380.773438 63.769531 413.421875 96.449219 C 446.066406 129.128906 446.066406 182.113281 413.421875 214.792969 L 314.585938 313.730469 C 281.941406 346.410156 229.015625 346.410156 196.367188 313.730469 Z M 196.367188 313.730469 " />
            <path fill="#4285F4" fillRule="nonzero" d="M 411.335938 159.003906 C 411.335938 191.355469 385.136719 217.582031 352.816406 217.582031 C 320.496094 217.582031 294.296875 191.355469 294.296875 159.003906 C 294.296875 126.652344 320.496094 100.421875 352.816406 100.421875 C 385.136719 100.421875 411.335938 126.648438 411.335938 159.003906 Z M 411.335938 159.003906 " />
          </g>
        </svg>
      );
    case 'intervals':
    case 'intervalsicu':
      return (
        <svg viewBox="0 0 24 24" className={`${customClass} ${hasColorClass ? '' : 'text-blue-500'}`} fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
          <path d="M3 12h4l3 8 4-16 3 8h4" />
        </svg>
      );
    default:
      return (
        <span className="material-symbols-outlined text-xl">devices</span>
      );
  }
};

interface CollapsibleCardProps {
  icon: React.ReactNode;
  iconBgClass?: string;
  iconColorClass?: string;
  title: React.ReactNode;
  subtitle: React.ReactNode;
  titleColorClass?: string;
  borderColorClass?: string;
  hoverBgClass?: string;
  isCollapsed: boolean;
  onToggle: () => void;
  extraHeaderAction?: React.ReactNode;
  innerClassName?: string;
  children: React.ReactNode;
}

function CollapsibleCard({
  icon,
  iconBgClass = "bg-primary/10",
  iconColorClass = "text-primary",
  title,
  subtitle,
  titleColorClass = "text-primary",
  borderColorClass = "border-outline-variant/10",
  hoverBgClass = "hover:bg-surface-container-low/50",
  isCollapsed,
  onToggle,
  extraHeaderAction,
  innerClassName = "px-6 pb-6 border-t space-y-6 pt-6",
  children
}: CollapsibleCardProps) {
  const isSvg = typeof icon !== 'string';
  const titleId = React.useId();
  const panelId = React.useId();

  return (
    <section className={`bg-surface-container-lowest rounded-3xl border ${borderColorClass} shadow-sm overflow-hidden`}>
      <div 
        className={`p-6 flex items-center justify-between gap-3 cursor-pointer ${hoverBgClass} transition-colors select-none`}
        onClick={onToggle}
      >
        <div className="flex items-center gap-3 min-w-0">
          <div className={`w-10 h-10 rounded-xl ${iconBgClass} flex items-center justify-center ${iconColorClass} shrink-0`}>
            {isSvg ? (
              icon
            ) : (
              <span className="material-symbols-outlined">{icon as string}</span>
            )}
          </div>
          <div className="min-w-0">
            <h3 id={titleId} className={`text-lg font-bold ${titleColorClass} truncate`}>{title}</h3>
            <p className="text-xs text-on-surface-variant/80 truncate">{subtitle}</p>
          </div>
        </div>
        <div className="flex items-center gap-2 shrink-0">
          {extraHeaderAction}
          <button
            type="button"
            aria-labelledby={titleId}
            aria-expanded={!isCollapsed}
            aria-controls={isCollapsed ? undefined : panelId}
            className="grid size-11 place-items-center text-on-surface-variant hover:bg-surface-container-high rounded-lg transition-colors cursor-pointer"
          >
            <motion.span
              animate={{ rotate: isCollapsed ? 0 : 180 }}
              transition={{ duration: 0.2 }}
              className="material-symbols-outlined text-xl leading-none block"
              aria-hidden="true"
            >
              expand_more
            </motion.span>
          </button>
        </div>
      </div>

      <AnimatePresence initial={false}>
        {!isCollapsed && (
          <motion.div
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: 'auto', opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
            transition={{ duration: 0.2, ease: 'easeInOut' }}
            id={panelId}
            className={`${innerClassName} ${borderColorClass.includes('red') ? 'border-red-500/10' : 'border-outline-variant/10'}`}
          >
            {children}
          </motion.div>
        )}
      </AnimatePresence>
    </section>
  );
}

interface SettingToggleRowProps {
  icon: string;
  title: React.ReactNode;
  subtitle?: React.ReactNode;
  enabled: boolean;
  onToggle: () => void;
  onTitleClick?: () => void;
  onIconClick?: () => void;
}

function SettingToggleRow({ icon, title, subtitle, enabled, onToggle, onTitleClick, onIconClick }: SettingToggleRowProps) {
  return (
    <div className="flex items-center justify-between bg-surface-container-low rounded-xl px-4 py-3">
      <div 
        onClick={onTitleClick}
        className={`flex flex-col gap-0.5 max-w-[70%] ${onTitleClick ? 'cursor-pointer select-none' : ''}`}
      >
        <div className="flex items-center gap-3">
          <span 
            onClick={(e) => {
              if (onIconClick) {
                e.stopPropagation();
                onIconClick();
              }
            }}
            className={`material-symbols-outlined text-primary ${onIconClick ? 'cursor-pointer select-none' : ''}`}
          >
            {icon}
          </span>
          <span className="text-sm font-bold text-primary">{title}</span>
        </div>
        {subtitle && (
          <span className="text-[10px] text-on-surface-variant font-medium ml-8 leading-tight">
            {subtitle}
          </span>
        )}
      </div>
      <button 
        type="button"
        role="switch"
        aria-checked={enabled}
        data-haptic="selection"
        onClick={onToggle}
        className="relative min-h-[44px] min-w-[44px] -my-2 -mr-2 p-2 flex items-center justify-center cursor-pointer shrink-0"
      >
        <div className={`w-12 h-6 rounded-full transition-colors relative ${enabled ? 'bg-primary' : 'bg-outline-variant/30'}`}>
          <div className={`w-5 h-5 bg-surface-container-lowest rounded-full absolute top-0.5 transition-transform ${enabled ? 'translate-x-6' : 'translate-x-0.5'}`}></div>
        </div>
      </button>
    </div>
  );
}

const fetchStravaUrlWithRetry = async (targetUrl: string, init: RequestInit, attempts = 3): Promise<Response> => {
  let lastError: unknown;
  for (let attempt = 0; attempt < attempts; attempt += 1) {
    try {
      return await fetch(targetUrl, init);
    } catch (error) {
      lastError = error;
      if (attempt + 1 < attempts) await new Promise((resolve) => setTimeout(resolve, 1500));
    }
  }
  throw lastError instanceof Error ? lastError : new Error(String(lastError));
};

export default function Settings() {
  const navigate = useNavigate();
  const { user, signOut, signIn } = useAuth();
  const { activities, settings, loading: activitiesLoading, hasPendingWrites, pendingWritesDetails } = useActivities();
  const { language, setLanguage, t } = useLanguage();
  const [showStravaDebugModal, setShowStravaDebugModal] = useState<boolean>(false);
  const [showGarminDebugModal, setShowGarminDebugModal] = useState<boolean>(false);
  const [showSheetsDebugModal, setShowSheetsDebugModal] = useState<boolean>(false);
  const [infoModal, setInfoModal] = useState<{title: string, text: string} | null>(null);
  const [webhookUrl, setWebhookUrl] = useState('');
  const [cloudinaryCloudName, setCloudinaryCloudName] = useState('');
  const [cloudinaryUploadPreset, setCloudinaryUploadPreset] = useState('');
  const [cloudinaryApiKey, setCloudinaryApiKey] = useState('');
  const [cloudinaryApiSecret, setCloudinaryApiSecret] = useState('');
  const [cloudinarySaveLoggedTopos, setCloudinarySaveLoggedTopos] = useState(true);
  const [testingCloudinary, setTestingCloudinary] = useState(false);
  const [cloudinaryTestResult, setCloudinaryTestResult] = useState<{
    success: boolean;
    message: string;
    isConfigured?: boolean;
    canDelete?: boolean;
    error?: string;
  } | null>(null);
  const [importing, setImporting] = useState(false);
  const [importResult, setImportResult] = useState('');
  const [syncing, setSyncing] = useState(false);
  const [localQueueSyncing, setLocalQueueSyncing] = useState(false);
  const [syncResult, setSyncResult] = useState('');
  const fileInputRef = useRef<HTMLInputElement>(null);
  const stravaPollIntervalRef = useRef<any>(null);
  const stravaWindowRef = useRef<Window | null>(null);

  useEffect(() => {
    return () => {
      if (stravaPollIntervalRef.current) {
        clearInterval(stravaPollIntervalRef.current);
      }
      if (stravaWindowRef.current && !stravaWindowRef.current.closed) {
        try {
          stravaWindowRef.current.close();
        } catch (e) {}
      }
    };
  }, []);

  const [offlineQueueCount, setOfflineQueueCount] = useState(0);
  const [showSheetsInstructions, setShowSheetsInstructions] = useState(false);
  const [sheetsSaved, setSheetsSaved] = useState(false);
  const [testingSheets, setTestingSheets] = useState(false);
  const [sheetsTestResult, setSheetsTestResult] = useState<{ success: boolean; message: string } | null>(null);
  const [cloudinarySaved, setCloudinarySaved] = useState(false);

  useEffect(() => {
    if (user) {
      getOfflineQueue(user.uid)
        .then(queue => setOfflineQueueCount(queue.length))
        .catch(err => console.warn(err));
    }
  }, [user, activities, syncing]);

  // Activity Types Settings
  const [enabledDefaultTypes, setEnabledDefaultTypes] = useState<string[]>(DEFAULT_ACTIVITY_TYPES);
  const [customTypes, setCustomTypes] = useState<{ id: string, name: string, color: string, icon?: string }[]>([]);
  const [customColors, setCustomColors] = useState<Record<string, string>>({});
  const [newTypeName, setNewTypeName] = useState('');
  const [newTypeColor, setNewTypeColor] = useState('#ff0055');
  const [newTypeIcon, setNewTypeIcon] = useState('directions_run');
  const [editingCustomType, setEditingCustomType] = useState<{ id: string, name: string, color: string, icon: string } | null>(null);
  const [deletingCustomType, setDeletingCustomType] = useState<{ id: string, name: string } | null>(null);
  const [settingsLoading, setSettingsLoading] = useState(true);
  const [showDeleteAllModal, setShowDeleteAllModal] = useState(false);
  const [showCloudinaryInfo, setShowCloudinaryInfo] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [deleteResult, setDeleteResult] = useState('');
  const [toastMessage, setToastMessage] = useState<{text: string, icon: string, type?: 'success' | 'error' | 'warning' | 'info'} | null>(null);

  // Strava integration states and functions
  const [stravaActivities, setStravaActivities] = useState<any[]>([]);
  const [importedStravaIds, setImportedStravaIds] = useState<Set<string>>(new Set());
  const [fetchingStrava, setFetchingStrava] = useState(false);
  const [stravaAttempted, setStravaAttempted] = useState(false);
  const [stravaPage, setStravaPage] = useState(1);
  const [hasMoreStrava, setHasMoreStrava] = useState(false);
  const [isStravaListAtEnd, setIsStravaListAtEnd] = useState(false);
  const [stravaTokenExpired, setStravaTokenExpired] = useState(false);
  const [stravaImporting, setStravaImporting] = useState(false);
  const [localDisconnected, setLocalDisconnected] = useState(false);
  const [showStravaDisconnectModal, setShowStravaDisconnectModal] = useState(false);
  const [showStravaImportConfirmModal, setShowStravaImportConfirmModal] = useState(false);
  const [stravaUnimportedCount, setStravaUnimportedCount] = useState(0);
  const [isStravaCollapsed, setIsStravaCollapsed] = useState(true);
  const [isCloudinaryCollapsed, setIsCloudinaryCollapsed] = useState(true);
  const stravaListRef = useRef<HTMLDivElement | null>(null);

  const handleStravaListScroll = (event: React.UIEvent<HTMLDivElement>) => {
    const element = event.currentTarget;
    setIsStravaListAtEnd(element.scrollTop + element.clientHeight >= element.scrollHeight - 24);
  };

  useEffect(() => {
    const element = stravaListRef.current;
    if (!element) return;
    setIsStravaListAtEnd(element.scrollHeight <= element.clientHeight + 24);
  }, [stravaActivities.length, stravaPage, hasMoreStrava]);

  const isStravaConnected = Boolean(
    !localDisconnected &&
    settings?.stravaConfig &&
    (
      settings.stravaConfig.accessToken ||
      settings.stravaConfig.encryptedAccessToken ||
      settings.stravaConfig.status === 'connected' ||
      settings.stravaConfig.connected === true ||
      settings.stravaConfig.athleteId ||
      settings.stravaConfig.athleteName
    )
  );

  // Friend Activities Sync States
  const [isFriendsCollapsed, setIsFriendsCollapsed] = useState(true);
  const [friendSearchEmail, setFriendSearchEmail] = useState('');
  const [friendActivities, setFriendActivities] = useState<any[]>([]);
  const [fetchingFriendActivities, setFetchingFriendActivities] = useState(false);
  const [friendActivitiesSearched, setFriendActivitiesSearched] = useState(false);
  const [friendSyncError, setFriendSyncError] = useState<string | null>(null);
  const [importingFriendId, setImportingFriendId] = useState<string | null>(null);
  const [importingAllFriends, setImportingAllFriends] = useState(false);
  const [friendEmailCopied, setFriendEmailCopied] = useState(false);
  const [showFriendImportConfirmModal, setShowFriendImportConfirmModal] = useState(false);
  const [showFriendSyncInfoModal, setShowFriendSyncInfoModal] = useState(false);
  const [unimportedFriendsCount, setUnimportedFriendsCount] = useState(0);
  const [activeFriendsTab, setActiveFriendsTab] = useState<'activities' | 'directory'>('activities');
  const [settingsPartnerSearch, setSettingsPartnerSearch] = useState('');
  const [editingPartnerEmailInSettings, setEditingPartnerEmailInSettings] = useState<string | null>(null);
  const [partnerEmailInputInSettings, setPartnerEmailInputInSettings] = useState('');
  const [syncPastEmailInSettings, setSyncPastEmailInSettings] = useState(true);
  const [savingPartnerEmailInSettings, setSavingPartnerEmailInSettings] = useState(false);

  const [activeSettingsTab, setActiveSettingsTab] = useState<'general' | 'integrations' | 'data'>(() => {
    const saved = sessionStorage.getItem('settings-active-tab');
    return saved === 'integrations' || saved === 'data' ? saved : 'general';
  });

  type IntegrationId = 'strava' | 'garmin' | 'coros' | 'healthConnect' | 'friends' | 'googleSheets' | 'cloudinary';
  const DEFAULT_INTEGRATION_ORDER: IntegrationId[] = [
    'strava',
    'garmin',
    'coros',
    'healthConnect',
    'friends',
    'googleSheets',
    'cloudinary',
  ];

  const [integrationOrder, setIntegrationOrder] = useState<IntegrationId[]>(() => {
    try {
      const raw = localStorage.getItem('settings-integrations-order');
      if (raw) {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed)) {
          const valid = parsed.filter((id): id is IntegrationId =>
            DEFAULT_INTEGRATION_ORDER.includes(id as IntegrationId)
          );
          const unique = Array.from(new Set(valid));
          const missing = DEFAULT_INTEGRATION_ORDER.filter((id) => !unique.includes(id));
          return [...unique, ...missing];
        }
      }
    } catch {
      // ignore storage errors
    }
    return DEFAULT_INTEGRATION_ORDER;
  });

  const [isReorderingIntegrations, setIsReorderingIntegrations] = useState(false);
  const [integrationsViewFilter, setIntegrationsViewFilter] = useState<'all' | 'active'>(() => {
    try {
      const saved = localStorage.getItem('settings-integrations-filter');
      return saved === 'active' ? 'active' : 'all';
    } catch {
      return 'all';
    }
  });

  useEffect(() => {
    try {
      localStorage.setItem('settings-integrations-order', JSON.stringify(integrationOrder));
    } catch {
      // ignore storage errors
    }
  }, [integrationOrder]);

  useEffect(() => {
    try {
      localStorage.setItem('settings-integrations-filter', integrationsViewFilter);
    } catch {
      // ignore storage errors
    }
  }, [integrationsViewFilter]);

  useEffect(() => {
    sessionStorage.setItem('settings-active-tab', activeSettingsTab);
    if (activeSettingsTab !== 'integrations') {
      setIsReorderingIntegrations(false);
    }
  }, [activeSettingsTab]);

  const location = useLocation();
  useEffect(() => {
    if (location.search.includes('friends') || location.hash === '#friends') {
      setActiveSettingsTab('integrations');
      setIsFriendsCollapsed(false);
      setTimeout(() => {
        const el = document.getElementById('section-friends-sync');
        if (el) el.scrollIntoView({ behavior: 'smooth' });
      }, 350);
    } else if (
      location.search.includes('strava') ||
      location.search.includes('coros') ||
      location.search.includes('garmin') ||
      location.search.includes('code=')
    ) {
      setActiveSettingsTab('integrations');
    }
  }, [location.search, location.hash]);

  // Garmin integration states and functions (cyberjunky/python-garminconnect)
  const [garminEmail, setGarminEmail] = useState(settings?.garminConfig?.email || localStorage.getItem('garmin_email') || '');
  const [garminPassword, setGarminPassword] = useState(settings?.garminConfig?.password || localStorage.getItem('garmin_password') || '');
  const [isGarminCollapsed, setIsGarminCollapsed] = useState(true);

  // Health Connect integration states
  const [isHealthConnectCollapsed, setIsHealthConnectCollapsed] = useState(true);
  const [isActivityTypesCollapsed, setIsActivityTypesCollapsed] = useState(true);
  const [isExportCollapsed, setIsExportCollapsed] = useState(true);
  const [isImportCollapsed, setIsImportCollapsed] = useState(true);
  const [isCloudSyncCollapsed, setIsCloudSyncCollapsed] = useState(true);
  const [isGoogleSheetsCollapsed, setIsGoogleSheetsCollapsed] = useState(true);
  const [isDangerZoneCollapsed, setIsDangerZoneCollapsed] = useState(true);
  const [showHealthConnectGpxModal, setShowHealthConnectGpxModal] = useState(false);
  const [healthConnectStatus, setHealthConnectStatus] = useState<{
    isAndroid: boolean;
    isNativeAPK: boolean;
    isHealthConnectAvailable: boolean;
    statusMessage: string;
  }>({
    isAndroid: false,
    isNativeAPK: false,
    isHealthConnectAvailable: false,
    statusMessage: 'Comprobando estado de Health Connect...'
  });

  const [healthConnectActivities, setHealthConnectActivities] = useState<any[]>([]);
  const [fetchingHealthConnect, setFetchingHealthConnect] = useState(false);
  const [importingHealthConnectId, setImportingHealthConnectId] = useState<string | null>(null);
  const [healthConnectImportingAll, setHealthConnectImportingAll] = useState(false);

  const loadHealthConnectStatus = async () => {
    try {
      const status = await checkHealthConnectStatus();
      setHealthConnectStatus(status);
      if (status.isAndroid && status.isNativeAPK) {
        handleSyncActivities(true);
      }
    } catch (e) {
      console.error('Error loading Health Connect status:', e);
    }
  };

  useEffect(() => {
    loadHealthConnectStatus();
  }, []);
  const [garminActivities, setGarminActivities] = useState<any[]>(() => {
    try {
      const cached = localStorage.getItem('garmin_cached_activities');
      return cached ? JSON.parse(cached) : [];
    } catch (e) {
      return [];
    }
  });
  const [fetchingGarmin, setFetchingGarmin] = useState(false);
  const [garminAttempted, setGarminAttempted] = useState(false);
  const [garminImporting, setGarminImporting] = useState(false);
  const [showGarminDisconnectModal, setShowGarminDisconnectModal] = useState(false);

  // COROS integration states
  const [corosActivities, setCorosActivities] = useState<any[]>(() => {
    try {
      const cached = localStorage.getItem('coros_cached_activities');
      return cached ? JSON.parse(cached) : [];
    } catch (e) {
      return [];
    }
  });
  const [fetchingCoros, setFetchingCoros] = useState(false);
  const [corosAttempted, setCorosAttempted] = useState(false);
  const [corosImporting, setCorosImporting] = useState(false);
  const [isCorosCollapsed, setIsCorosCollapsed] = useState(true);
  const [showCorosDisconnectModal, setShowCorosDisconnectModal] = useState(false);
  const [showCorosDebugModal, setShowCorosDebugModal] = useState(false);
  const [importedCorosIds, setImportedCorosIds] = useState<Set<string>>(new Set());
  const corosWindowRef = useRef<Window | null>(null);
  const corosPollIntervalRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const corosAuthHandledRef = useRef<number>(0);
  const handleCorosAuthSuccessRef = useRef<(tokens: any) => void>(() => {});
  const [corosIssuer, setCorosIssuer] = useState('https://mcpeu.coros.com');

  useEffect(() => {
    return () => {
      if (corosPollIntervalRef.current) {
        clearInterval(corosPollIntervalRef.current);
        corosPollIntervalRef.current = null;
      }
    };
  }, []);

  // Intervals.icu Bridge integration states (for COROS auto-sync & GPX export)
  const [corosSyncMethod, setCorosSyncMethod] = useState<'intervals' | 'mcp'>('intervals');
  const [intervalsApiKey, setIntervalsApiKey] = useState('');
  const [intervalsAthleteId, setIntervalsAthleteId] = useState('');
  const [showIntervalsApiKey, setShowIntervalsApiKey] = useState(false);
  const [testingIntervals, setTestingIntervals] = useState(false);
  const [intervalsActivities, setIntervalsActivities] = useState<any[]>(() => {
    try {
      const cached = localStorage.getItem('intervals_cached_activities');
      return cached ? JSON.parse(cached) : [];
    } catch (e) {
      return [];
    }
  });
  const [fetchingIntervals, setFetchingIntervals] = useState(false);
  const [intervalsAttempted, setIntervalsAttempted] = useState(false);
  const [intervalsError, setIntervalsError] = useState<string | null>(null);
  const [intervalsServerConfigured, setIntervalsServerConfigured] = useState(false);
  const [intervalsImporting, setIntervalsImporting] = useState(false);
  const [showIntervalsTutorialModal, setShowIntervalsTutorialModal] = useState(false);
  const [showIntervalsDisconnectModal, setShowIntervalsDisconnectModal] = useState(false);
  const [importedIntervalsIds, setImportedIntervalsIds] = useState<Set<string>>(new Set());

  useEffect(() => {
    if (settings?.intervalsConfig?.apiKey) {
      setIntervalsApiKey(settings.intervalsConfig.apiKey);
    }
    if (settings?.intervalsConfig?.athleteId && settings.intervalsConfig.athleteId !== '0') {
      setIntervalsAthleteId(settings.intervalsConfig.athleteId);
    }
    if (settings?.corosSyncMethod) {
      setCorosSyncMethod(settings.corosSyncMethod);
    } else if ((settings?.intervalsConfig?.apiKey || settings?.intervalsConfig?.encryptedApiKey || settings?.intervalsConfig?.hasVaultedCredentials) && settings?.intervalsConfig?.status !== 'disconnected') {
      setCorosSyncMethod('intervals');
    } else if (settings?.corosConfig?.status === 'connected' || (settings?.corosConfig?.encryptedAccessToken && settings?.corosConfig?.status !== 'disconnected')) {
      setCorosSyncMethod('mcp');
    }
    if (settings?.corosConfig?.issuer) {
      setCorosIssuer(settings.corosConfig.issuer);
    }
  }, [settings?.intervalsConfig, settings?.corosSyncMethod, settings?.corosConfig]);

  useEffect(() => {
    if (settings?.garminConfig?.email) {
      setGarminEmail(settings.garminConfig.email);
    }
    if (settings?.garminConfig?.password) {
      setGarminPassword(settings.garminConfig.password);
    }
  }, [settings?.garminConfig]);

  const loadGarminActivities = async (forceRefresh: boolean = false) => {
    const email = settings?.garminConfig?.email || garminEmail || localStorage.getItem('garmin_email');
    const password = settings?.garminConfig?.password || garminPassword || localStorage.getItem('garmin_password') || '';

    if (!email) return;

    setFetchingGarmin(true);
    setGarminAttempted(true);

    try {
      const res = await GarminSyncService.fetchActivities(email, password, 20);
      if (res.ok && res.data?.activities) {
        setGarminActivities(res.data.activities || []);
        localStorage.setItem('garmin_cached_activities', JSON.stringify(res.data.activities || []));
      } else if (res.error) {
        console.warn("Garmin activities fetch notice:", res.error);
      }
    } catch (err: any) {
      console.warn("Garmin fetch exception:", err.message);
    } finally {
      setFetchingGarmin(false);
    }
  };

  const isGarminConnected = !!(
    (settings?.garminConfig?.email || localStorage.getItem('garmin_email')) &&
    (
      settings?.garminConfig?.connected ||
      settings?.garminConfig?.consentGranted ||
      settings?.garminConfig?.encryptedSession ||
      settings?.garminConfig?.sessionFiles ||
      settings?.garminConfig?.password ||
      garminActivities.length > 0 ||
      (typeof window !== 'undefined' && localStorage.getItem('garmin_session_files'))
    )
  );

  useEffect(() => {
    if (isGarminConnected && garminActivities.length === 0 && !fetchingGarmin && !garminAttempted) {
      loadGarminActivities();
    }
  }, [settings, isGarminConnected, garminActivities.length, fetchingGarmin, garminAttempted]);

  const connectGarmin = async () => {
    if (!garminEmail) {
      showToast(language === 'es' ? 'Introduce correo de Garmin' : 'Enter Garmin email', 'delete');
      return;
    }

    const hasSavedSession = settings?.garminConfig?.consentGranted || settings?.garminConfig?.encryptedSession || settings?.garminConfig?.connected || settings?.garminConfig?.sessionFiles;
    if (!garminPassword && !hasSavedSession) {
      showToast(language === 'es' ? 'Introduce contraseña de Garmin' : 'Enter Garmin password', 'delete');
      return;
    }

    setFetchingGarmin(true);
    try {
      // 1. Authenticate with Garmin Connect microservice
      const loginRes = await GarminSyncService.login(garminEmail, garminPassword);

      if (loginRes.mfaRequired) {
        showToast(
          language === 'es'
            ? 'Garmin requiere un código de verificación en dos pasos (MFA/2FA). Abre el depurador para introducirlo.'
            : 'Garmin requires 2FA code. Open debugger to submit.',
          'info'
        );
        setShowGarminDebugModal(true);
        setFetchingGarmin(false);
        return;
      }

      if (loginRes.isHibernating) {
        showToast(
          loginRes.error || (language === 'es' ? 'Servidor de Garmin en Render despertando. Reintenta en 30-60s.' : 'Garmin Render server waking up. Retry in 30-60s.'),
          'delete'
        );
        setFetchingGarmin(false);
        return;
      }

      if (!loginRes.ok) {
        const err = loginRes.error || (language === 'es' ? 'Error al autenticar con Garmin' : 'Garmin authentication failed');
        showToast(err, 'delete');
        setFetchingGarmin(false);
        return;
      }

      // 2. Fetch activities
      const actRes = await GarminSyncService.fetchActivities(garminEmail, garminPassword, 20);

      if (actRes.ok) {
        setGarminActivities(actRes.data?.activities || []);
        localStorage.setItem('garmin_email', garminEmail);
        localStorage.removeItem('garmin_password');

        const updatedConfig: any = {
          email: garminEmail,
          fullName: loginRes.data?.fullName || actRes.data?.fullName || settings?.garminConfig?.fullName || garminEmail.split('@')[0],
          includeLinkInNotes: settings?.garminConfig?.includeLinkInNotes !== false,
          connected: true,
          consentGranted: true,
          connectedAt: new Date().toISOString()
        };

        if (user) {
          const docRef = doc(db, 'settings', user.uid);
          await setDoc(docRef, { garminConfig: updatedConfig }, { merge: true });
        }

        showToast(language === 'es' ? 'Cuenta de Garmin Connect conectada con éxito' : 'Garmin Connect account successfully connected', 'save');
      } else {
        showToast(
          actRes.error || (language === 'es' ? 'Error al obtener actividades de Garmin' : 'Failed to fetch Garmin activities'),
          'delete'
        );
      }
    } catch (err: any) {
      showToast(err.message || 'Error al conectar con Garmin', 'delete');
    } finally {
      setFetchingGarmin(false);
    }
  };

  const disconnectGarmin = async () => {
    if (!user) return;
    try {
      try {
        await GarminSyncService.disconnect();
      } catch (discErr) {
        console.warn('Garmin backend disconnect warning:', discErr);
      }

      const settingsRef = doc(db, 'settings', user.uid);
      await setDoc(settingsRef, {
        garminConfig: deleteField()
      }, { merge: true });

      localStorage.removeItem('garmin_email');
      localStorage.removeItem('garmin_password');
      localStorage.removeItem('garmin_session_files');
      localStorage.removeItem('garmin_cached_activities');
      setGarminEmail('');
      setGarminPassword('');
      setGarminActivities([]);
      setGarminAttempted(false);
      setShowGarminDisconnectModal(false);

      showToast(language === 'es' ? 'Cuenta de Garmin desconectada' : 'Garmin account disconnected', 'link_off');
    } catch (err: any) {
      showToast(err.message || 'Error al desconectar Garmin', 'delete');
    }
  };

  const toggleGarminLinkInNotes = async () => {
    if (!user || !settings?.garminConfig) return;
    try {
      const settingsRef = doc(db, 'settings', user.uid);
      const currentVal = settings.garminConfig.includeLinkInNotes !== false;
      await setDoc(settingsRef, {
        garminConfig: {
          ...settings.garminConfig,
          includeLinkInNotes: !currentVal
        }
      }, { merge: true });
      showToast(
        language === 'es'
          ? `Enlace de Garmin ${!currentVal ? 'habilitado' : 'deshabilitado'} en notas`
          : `Garmin link ${!currentVal ? 'enabled' : 'disabled'} in notes`,
        'link'
      );
    } catch (e) {
      console.error("Error toggling Garmin link in notes:", e);
    }
  };

  const mapGarminToAppType = (garminType: string): string => {
    const t = (garminType || '').toLowerCase();

    // 1. Prioritize user-created custom activity types (e.g., 'Correr', 'Carrera', 'Natación', etc.)
    if (customTypes && customTypes.length > 0) {
      const matchedCustom = customTypes.find(ct => {
        const name = (ct.name || '').toLowerCase();
        if (!name) return false;
        if (t.includes('run') || t.includes('carrera') || t.includes('running')) {
          if (name.includes('correr') || name.includes('carrera') || name.includes('run')) return true;
        }
        if (t.includes('swim') || t.includes('natac') || t.includes('swimming')) {
          if (name.includes('nadar') || name.includes('natac') || name.includes('swim')) return true;
        }
        if (t.includes('cycle') || t.includes('bici') || t.includes('biking') || t.includes('cycling') || t.includes('ride')) {
          if (name.includes('bici') || name.includes('ciclism') || name.includes('cycl')) return true;
        }
        if (t.includes('hike') || t.includes('senderis') || t.includes('hiking') || t.includes('walk') || t.includes('camin')) {
          if (name.includes('senderis') || name.includes('hike') || name.includes('camin') || name.includes('andar') || name.includes('walk')) return true;
        }
        return name === t || t.includes(name) || name.includes(t);
      });
      if (matchedCustom) return matchedCustom.name;
    }

    // 2. Default fallback mapping if no custom type is present
    if (t.includes('run') || t.includes('carrera') || t.includes('running') || t.includes('walk') || t.includes('camin') || t.includes('senderis') || t.includes('hike') || t.includes('hiking')) return 'Andar';
    if (t.includes('cycle') || t.includes('bici') || t.includes('biking') || t.includes('cycling') || t.includes('ride')) return 'Bicicleta';
    if (t.includes('ski') || t.includes('esqui')) return 'Esquí de travesía';
    if (t.includes('climb') || t.includes('escalad')) return 'Deportiva';
    if (t.includes('boulder') || t.includes('bloque')) return 'Bloque';
    return 'Other';
  };

  const importGarminActivity = async (gAct: any) => {
    if (!user) return;
    setGarminImporting(true);

    try {
      const actId = gAct.id || gAct.activityId;
      const actType = gAct.type || gAct.activityType;
      const actName = gAct.name || gAct.activityName || 'Actividad Garmin';
      const actStartTime = gAct.startTime || gAct.startTimeLocal;
      const rawDistance = gAct.distance ?? gAct.distanceMeters ?? 0;
      const rawDuration = gAct.duration ?? gAct.durationSeconds ?? 0;

      const mappedType = mapGarminToAppType(actType);
      const distanceKm = Math.round((rawDistance / 1000) * 100) / 100;
      const durationMin = Math.round(rawDuration / 60);

      const refUrl = gAct.referenceUrl || (actId ? `https://connect.garmin.com/modern/activity/${actId}` : '');
      const includeLink = settings?.garminConfig?.includeLinkInNotes !== false;

      let comments = `Importado de Garmin Connect (${actName})`;
      if (includeLink && refUrl) {
        comments += `\n\n${refUrl}`;
      }

      let dateStr = new Date().toISOString().split('T')[0];
      let timeStr = '12:00';
      if (actStartTime) {
        if (typeof actStartTime === 'string' && actStartTime.length >= 10 && actStartTime.includes('-')) {
          const rawDatePart = actStartTime.split('T')[0].split(' ')[0];
          if (/^\d{4}-\d{2}-\d{2}$/.test(rawDatePart)) {
            dateStr = rawDatePart;
          }
          const rawTimePart = actStartTime.includes('T') ? actStartTime.split('T')[1] : actStartTime.split(' ')[1];
          if (rawTimePart && rawTimePart.length >= 5) {
            timeStr = rawTimePart.substring(0, 5);
          }
        } else {
          const d = new Date(actStartTime);
          if (!isNaN(d.getTime())) {
            const yyyy = d.getFullYear();
            const mm = String(d.getMonth() + 1).padStart(2, '0');
            const dd = String(d.getDate()).padStart(2, '0');
            dateStr = `${yyyy}-${mm}-${dd}`;
            timeStr = `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
          }
        }
      }

      const activityData: any = {
        userId: user.uid,
        name: actName,
        type: mappedType,
        customType: mappedType === 'Other' ? (actType || 'Garmin') : '',
        status: 'Logged',
        partners: '',
        location: {
          sector: '',
          area: '',
          town: '',
          range: '',
          country: '',
          lat: null,
          lng: null
        },
        technical: {
          grade: '',
          sent: '-',
          attempts: '',
          pitches: mappedType === 'Deportiva' ? 1 : null,
          pitchesLed: ''
        },
        performance: {
          distanceKm: distanceKm,
          elevationGainM: gAct.elevationGain || 0
        },
        date: dateStr,
        time: timeStr,
        distance: distanceKm,
        duration: durationMin,
        elevationGain: gAct.elevationGain || 0,
        calories: gAct.calories || 0,
        comment: comments,
        comments,
        source: 'garmin',
        garminId: String(actId),
        referenceUrl: refUrl,
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString()
      };

      const docId = doc(collection(db, 'activities')).id;
      const activityRef = doc(db, 'activities', docId);

      if (!navigator.onLine) {
        await enqueueActivity(user.uid, 'create', docId, activityData, null, false, false, undefined, undefined, undefined, { baseRevision: 1 });
        showToast(language === 'es' ? 'Importación de Garmin guardada localmente; se sincronizará al recuperar conexión.' : 'Garmin import saved locally; will sync when online.', 'cloud_off');
        return;
      }

      await setDoc(activityRef, activityData);

      const year = parseInt(dateStr.split('-')[0], 10);
      if (!isNaN(year)) {
        const typeKey = normalizeActivityType(mappedType);
        const statsRef = doc(db, 'user_stats', `${user.uid}_${year}`);
        const statsUpdate: any = {
          userId: user.uid,
          year,
          totalDistance: increment(activityData.performance?.distanceKm || 0),
          totalElevation: increment(activityData.performance?.elevationGainM || 0),
          totalActivities: increment(1)
        };
        statsUpdate[`distribution.${typeKey}`] = increment(1);
        await setDoc(statsRef, statsUpdate, { merge: true }).catch(err => console.warn("Failed to update user_stats for Garmin activity:", err));
      }

      // Sync to Google Sheets
      const webhookUrl = localStorage.getItem('googleSheetsWebhookUrl') || settings?.sheetsConfig?.webhookUrl;
      if (webhookUrl) {
        try {
          const syncData = { ...activityData, id: docId, dataType: 'activity' };
          syncToGoogleSheets(webhookUrl, syncData).then(res => {
            if (!res.success) {
              console.warn("Background Google Sheets sync returned error for Garmin import, queuing retry:", res.error);
              enqueueActivity(user.uid, 'create', docId, activityData, null, true, false).catch(err => {
                console.warn("Failed to enqueue Google Sheets retry for Garmin import:", err);
              });
            }
          }).catch(e => {
            console.warn("Background Google Sheets sync failed for Garmin import, queuing retry:", e);
            enqueueActivity(user.uid, 'create', docId, activityData, null, true, false).catch(err => {
              console.warn("Failed to enqueue Google Sheets retry for Garmin import:", err);
            });
          });
        } catch (e: any) {
          console.warn("Failed to initiate Google Sheets sync for Garmin import:", e);
          enqueueActivity(user.uid, 'create', docId, activityData, null, true, false).catch(() => {});
        }
      }

      showToast(language === 'es' ? 'Actividad de Garmin importada con éxito' : 'Garmin activity imported successfully', 'save');
    } catch (err: any) {
      showToast(err.message || 'Error al importar actividad', 'delete');
    } finally {
      setGarminImporting(false);
    }
  };

  // ==========================================
  // COROS Watch Integration Helpers & Handlers
  // ==========================================

  const mapCorosToAppType = (corosType: string | number): string => {
    const raw = String(corosType || '').toLowerCase();

    // 1. Check custom user types
    if (customTypes && customTypes.length > 0) {
      const matched = customTypes.find(ct => {
        const name = (ct.name || '').toLowerCase();
        if (!name) return false;
        if (raw.includes('run') || raw.includes('carrera') || raw.includes('trail')) {
          if (name.includes('correr') || name.includes('carrera') || name.includes('run')) return true;
        }
        if (raw.includes('bike') || raw.includes('cycl') || raw.includes('ciclismo')) {
          if (name.includes('bici') || name.includes('ciclism')) return true;
        }
        if (raw.includes('climb') || raw.includes('escalad')) {
          if (name.includes('escalad') || name.includes('climb')) return true;
        }
        if (raw.includes('ski') || raw.includes('esqui')) {
          if (name.includes('ski') || name.includes('esqu')) return true;
        }
        return name === raw || raw.includes(name);
      });
      if (matched) return matched.name;
    }

    // 2. Default app mappings
    if (raw.includes('run') || raw.includes('carrera') || raw.includes('walk') || raw.includes('hike') || raw.includes('andar')) return 'Andar';
    if (raw.includes('bike') || raw.includes('cycl') || raw.includes('ciclismo') || raw.includes('ride')) return 'Bicicleta';
    if (raw.includes('ski') || raw.includes('snow') || raw.includes('esqui')) return 'Esquí de travesía';
    if (raw.includes('climb') || raw.includes('rock') || raw.includes('escalad')) return 'Deportiva';
    if (raw.includes('boulder') || raw.includes('bloque')) return 'Bloque';
    return 'Other';
  };

  const isCorosConnected = Boolean(
    settings?.corosConfig &&
    settings.corosConfig.status !== 'disconnected' &&
    (
      settings.corosConfig.status === 'connected' ||
      Boolean(settings.corosConfig.encryptedAccessToken) ||
      Boolean(settings.corosConfig.athleteId)
    )
  );

  const isIntervalsConnected = Boolean(
    intervalsServerConfigured ||
    (settings?.intervalsConfig &&
      settings.intervalsConfig.status !== 'disconnected' &&
      settings.intervalsConfig.enabled !== false &&
      Boolean(
        settings.intervalsConfig.encryptedApiKey ||
        settings.intervalsConfig.hasVaultedCredentials ||
        settings.intervalsConfig.apiKey ||
        settings.intervalsConfig.status === 'connected'
      ))
  );

  const handleCorosAuthSuccess = async (tokens: any) => {
    if (!user) return;
    const now = Date.now();
    if (now - corosAuthHandledRef.current < 3000) return;
    corosAuthHandledRef.current = now;

    if (corosPollIntervalRef.current) {
      clearInterval(corosPollIntervalRef.current);
      corosPollIntervalRef.current = null;
    }

    try {
      if (corosWindowRef.current && !corosWindowRef.current.closed) {
        try { corosWindowRef.current.close(); } catch (_) {}
      }

      if (tokens) {
        const settingsRef = doc(db, 'settings', user.uid);
        await setDoc(settingsRef, {
          corosConfig: {
            ...tokens,
            status: 'connected',
            updatedAt: new Date().toISOString()
          },
          corosSyncMethod: 'mcp'
        }, { merge: true });
      }

      showToast(language === 'es' ? '¡COROS conectado con éxito!' : 'COROS connected successfully!', 'sports_score');
      setCorosAttempted(false);
      setTimeout(() => loadCorosActivities(true, tokens), 300);
    } catch (e: any) {
      console.error("Error saving COROS tokens client-side:", e);
      showToast(language === 'es' ? '¡COROS conectado!' : 'COROS connected!', 'sports_score');
      setTimeout(() => loadCorosActivities(true, tokens), 300);
    }
  };
  handleCorosAuthSuccessRef.current = handleCorosAuthSuccess;

  const startPollingCorosTokens = (uid: string) => {
    if (corosPollIntervalRef.current) {
      clearInterval(corosPollIntervalRef.current);
      corosPollIntervalRef.current = null;
    }
    let attempts = 0;
    const maxAttempts = 75; // 2.5 minutes
    const interval = setInterval(async () => {
      attempts++;
      if (attempts > maxAttempts) {
        clearInterval(interval);
        if (corosPollIntervalRef.current === interval) {
          corosPollIntervalRef.current = null;
        }
        return;
      }
      try {
        const authHeaders = await getAuthHeader();
        const res = await fetch(getAbsoluteApiUrl(`/api/auth/coros/poll/${uid}`), {
          headers: { ...authHeaders, Accept: 'application/json' }
        });
        if (res.ok) {
          const data = await res.json();
          if (data.status === 'ready' && data.tokens) {
            clearInterval(interval);
            if (corosPollIntervalRef.current === interval) {
              corosPollIntervalRef.current = null;
            }
            handleCorosAuthSuccessRef.current(data.tokens);
          }
        }
      } catch (_) {}
    }, 2000);
    corosPollIntervalRef.current = interval;
  };

  const handleConnectCoros = async (overrideIssuer?: string) => {
    if (!user) return;
    const targetIssuer = overrideIssuer || corosIssuer || 'https://mcpeu.coros.com';
    try {
      const authHeaders = await getAuthHeader();
      const res = await fetch(getAbsoluteApiUrl(`/api/auth/coros/url?issuer=${encodeURIComponent(targetIssuer)}`), {
        headers: { ...authHeaders, Accept: 'application/json' }
      });
      const data = await res.json();
      if (!res.ok || !data.url) {
        throw new Error(data.error || 'Error al obtener URL de COROS');
      }

      if (Capacitor.isNativePlatform()) {
        try {
          await Browser.open({ url: data.url, windowName: '_system' });
        } catch (_) {
          window.open(data.url, '_system');
        }
        showToast(language === 'es' ? 'Abriendo COROS para conectar...' : 'Opening COROS to connect...', 'link');
      } else {
        const popup = window.open(data.url, '_blank', 'width=600,height=720');
        if (popup) {
          corosWindowRef.current = popup;
        } else {
          showToast(
            language === 'es'
              ? 'El navegador bloqueó la ventana emergente. Permite las ventanas emergentes para conectar COROS.'
              : 'Browser blocked the popup. Please allow popups to connect COROS.',
            'warning'
          );
          return;
        }
      }

      startPollingCorosTokens(user.uid);
    } catch (err: any) {
      console.error("Error connecting COROS:", err);
      showToast(err.message || 'Error al conectar COROS', 'error');
    }
  };

  const loadCorosActivities = async (showFeedback = false, overrideConfig?: any) => {
    if (!user) return;
    setFetchingCoros(true);
    setCorosAttempted(true);
    try {
      const authHeaders = await getAuthHeader();
      const headers: Record<string, string> = {
        ...authHeaders,
        Accept: 'application/json'
      };

      const encToken = overrideConfig?.encryptedAccessToken || settings?.corosConfig?.encryptedAccessToken;
      if (encToken) {
        headers['x-coros-encrypted-token'] = encToken;
      }
      const activeIssuer = overrideConfig?.issuer || settings?.corosConfig?.issuer || corosIssuer || 'https://mcpeu.coros.com';
      headers['x-coros-issuer'] = activeIssuer;

      const res = await fetch(getAbsoluteApiUrl(`/api/coros/activities?size=50&issuer=${encodeURIComponent(activeIssuer)}`), {
        headers
      });
      const data = await res.json();
      if (res.ok && Array.isArray(data)) {
        setCorosActivities(data);
        localStorage.setItem('coros_cached_activities', JSON.stringify(data));
        if (showFeedback) {
          showToast(
            language === 'es'
              ? `Sincronización completada: ${data.length} actividades encontradas en COROS`
              : `Sync complete: ${data.length} activities found on COROS`,
            'sync'
          );
        }
      } else if (!res.ok) {
        console.warn("COROS activities query warning:", data.error);
        if (showFeedback) {
          showToast(
            data.error || (language === 'es' ? 'No se pudieron obtener las actividades de COROS' : 'Could not fetch COROS activities'),
            'warning'
          );
        }
      }
    } catch (err: any) {
      console.error("Failed loading COROS activities:", err);
      if (showFeedback) {
        showToast(
          err.message || (language === 'es' ? 'Error al sincronizar con COROS' : 'Error syncing with COROS'),
          'error'
        );
      }
    } finally {
      setFetchingCoros(false);
    }
  };

  const disconnectCoros = async () => {
    if (!user) return;
    if (corosPollIntervalRef.current) {
      clearInterval(corosPollIntervalRef.current);
      corosPollIntervalRef.current = null;
    }
    try {
      const authHeaders = await getAuthHeader();
      await fetch(getAbsoluteApiUrl('/api/auth/coros/disconnect'), {
        method: 'POST',
        headers: { ...authHeaders, 'Content-Type': 'application/json' }
      }).catch(err => console.warn('Backend COROS disconnect warning:', err));

      const settingsRef = doc(db, 'settings', user.uid);
      try {
        await updateDoc(settingsRef, {
          corosConfig: deleteField()
        });
      } catch (e) {
        await setDoc(settingsRef, {
          corosConfig: deleteField()
        }, { merge: true });
      }

      setCorosActivities([]);
      setCorosAttempted(false);
      localStorage.removeItem('coros_cached_activities');
      setShowCorosDisconnectModal(false);
      showToast(language === 'es' ? 'COROS desconectado con éxito' : 'COROS disconnected successfully', 'link_off');
    } catch (err: any) {
      console.error("Error disconnecting COROS:", err);
      showToast(err.message || 'Error al desconectar', 'error');
    }
  };

  const toggleCorosLinkInNotes = async () => {
    if (!user || !settings?.corosConfig) return;
    try {
      const settingsRef = doc(db, 'settings', user.uid);
      const currentVal = settings.corosConfig.includeLinkInNotes !== false;
      await setDoc(settingsRef, {
        corosConfig: {
          ...settings.corosConfig,
          includeLinkInNotes: !currentVal
        }
      }, { merge: true });
      showToast(
        language === 'es'
          ? `Enlace de COROS ${!currentVal ? 'habilitado' : 'deshabilitado'} en notas`
          : `COROS link ${!currentVal ? 'enabled' : 'disabled'} in notes`,
        'link'
      );
    } catch (e) {
      console.error("Error toggling COROS link in notes:", e);
    }
  };

  const importCorosActivity = async (ca: any, skipLoadingToggle = false) => {
    if (!user) return;
    if (!skipLoadingToggle) setCorosImporting(true);
    try {
      const actId = String(ca.sportDataId || ca.labelId || ca.activityId || ca.id || Date.now());
      const actName = ca.sportName || ca.name || ca.activityName || (language === 'es' ? 'Actividad COROS' : 'COROS Activity');
      const corosType = ca.sportType || ca.type || 'COROS';
      const mappedType = mapCorosToAppType(corosType);
      const docId = doc(collection(db, 'activities')).id;

      let dateStr = new Date().toISOString().split('T')[0];
      const rawDate = ca.startTime || ca.start_time || ca.date;
      if (rawDate) {
        const d = new Date(typeof rawDate === 'number' && rawDate < 10000000000 ? rawDate * 1000 : rawDate);
        if (!isNaN(d.getTime())) {
          dateStr = d.toISOString().split('T')[0];
        }
      }

      const distKm = ca.distance ? parseFloat((ca.distance / 1000).toFixed(2)) : 0;
      const elevM = ca.elevationGain || ca.totalElevationGain || ca.climb || 0;
      const durSec = ca.duration || ca.totalTime || 0;
      const avgSpeed = (durSec > 0 && distKm > 0) ? parseFloat(((distKm / (durSec / 3600))).toFixed(1)) : 0;

      const rawCorosTrackPoints = Array.isArray(ca.gpxTrack) ? ca.gpxTrack : (Array.isArray(ca.points) ? ca.points : null);
      const safeCorosTrackPoints = rawCorosTrackPoints && rawCorosTrackPoints.length > 0 ? rawCorosTrackPoints.slice(0, 5000) : null;

      const activityData: any = {
        userId: user.uid,
        name: actName,
        type: mappedType,
        customType: mappedType === 'Other' ? String(corosType) : '',
        status: 'Logged',
        partners: '',
        location: {
          sector: '',
          area: '',
          town: '',
          range: '',
          country: '',
          lat: null,
          lng: null
        },
        technical: {
          grade: '',
          sent: '-',
          attempts: '',
          pitches: mappedType === 'Deportiva' ? 1 : null,
          pitchesLed: ''
        },
        performance: {
          distanceKm: distKm,
          averageSpeedKmh: avgSpeed,
          elevationGainM: Math.round(elevM)
        },
        referenceUrl: `coros://activities/${actId}`,
        corosId: actId,
        comment: (() => {
          const includeLink = settings?.corosConfig?.includeLinkInNotes !== false;
          const corosNote = `Sincronizado desde reloj COROS. Modo: ${corosType}`;
          if (includeLink && ca.shareUrl) {
            return `${corosNote}\n\n${ca.shareUrl}`;
          }
          return corosNote;
        })(),
        imageUrl: '',
        gearIds: [],
        hasGpx: Boolean(ca.hasGpx || (safeCorosTrackPoints && safeCorosTrackPoints.length > 0)),
        gpxTrack: safeCorosTrackPoints ? safeCorosTrackPoints.slice(0, 1500) : null,
        date: dateStr,
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString()
      };

      const activityRef = doc(db, 'activities', docId);

      if (!navigator.onLine) {
        await enqueueActivity(user.uid, 'create', docId, activityData, null, false, false, undefined, undefined, undefined, { baseRevision: 1 });
        setImportedCorosIds(prev => new Set(prev).add(actId));
        if (!skipLoadingToggle) {
          showToast(language === 'es' ? 'Importación de COROS guardada localmente' : 'COROS import saved locally', 'cloud_off');
        }
        return;
      }

      await setDoc(activityRef, activityData);

      if (safeCorosTrackPoints && safeCorosTrackPoints.length > 0) {
        try {
          const trackRef = doc(db, 'activities', docId, 'tracks', 'main');
          await setDoc(trackRef, {
            points: safeCorosTrackPoints,
            userId: user.uid,
            activityId: docId,
            createdAt: new Date().toISOString(),
            totalDistance: activityData.performance.distanceKm,
            totalElevation: activityData.performance.elevationGainM
          });
        } catch (trackErr) {
          console.error("Error saving COROS GPX track to subcollection:", trackErr);
        }
      }

      const year = parseInt(dateStr.split('-')[0], 10);
      if (!isNaN(year)) {
        const typeKey = normalizeActivityType(mappedType);
        const statsRef = doc(db, 'user_stats', `${user.uid}_${year}`);
        const statsUpdate: any = {
          userId: user.uid,
          year,
          totalDistance: increment(activityData.performance.distanceKm),
          totalElevation: increment(activityData.performance.elevationGainM),
          totalActivities: increment(1)
        };
        statsUpdate[`distribution.${typeKey}`] = increment(1);
        await setDoc(statsRef, statsUpdate, { merge: true }).catch(() => {});
      }

      // Sync to Google Sheets
      const webhookUrl = localStorage.getItem('googleSheetsWebhookUrl') || settings?.sheetsConfig?.webhookUrl;
      if (webhookUrl) {
        try {
          const syncData = { ...activityData, id: docId, dataType: 'activity' };
          syncToGoogleSheets(webhookUrl, syncData).catch(() => {});
        } catch (_) {}
      }

      setImportedCorosIds(prev => new Set(prev).add(actId));
      if (!skipLoadingToggle) {
        showToast(language === 'es' ? 'Actividad de COROS importada con éxito' : 'COROS activity imported successfully', 'save');
      }
    } catch (err: any) {
      if (!skipLoadingToggle) {
        showToast(err.message || 'Error al importar actividad de COROS', 'delete');
      } else {
        throw err;
      }
    } finally {
      if (!skipLoadingToggle) setCorosImporting(false);
    }
  };

  const importAllCorosActivities = async () => {
    if (!user || corosActivities.length === 0) return;
    setCorosImporting(true);
    let count = 0;
    try {
      for (const ca of corosActivities) {
        const actId = String(ca.sportDataId || ca.labelId || ca.activityId || ca.id);
        const already = importedCorosIds.has(actId) || activities.some(a => (a as any).corosId === actId || a.referenceUrl === `coros://activities/${actId}`);
        if (!already) {
          await importCorosActivity(ca, true);
          count++;
        }
      }
      showToast(
        language === 'es'
          ? `Se importaron ${count} actividades de COROS`
          : `Imported ${count} COROS activities`,
        'cloud_done'
      );
    } catch (err: any) {
      showToast(err.message || 'Error durante la importación masiva', 'error');
    } finally {
      setCorosImporting(false);
    }
  };

  const loadIntervalsActivities = async (showFeedback = false) => {
    if (!user) return;
    const cleanApiKey = intervalsApiKey.trim();
    const resolvedAthleteId = String(intervalsAthleteId || settings?.intervalsConfig?.athleteId || '').trim();
    if (!isIntervalsConnected && !cleanApiKey) {
      return;
    }
    setFetchingIntervals(true);
    setIntervalsAttempted(true);
    setIntervalsError(null);
    try {
      const authHeaders = await getAuthHeader();
      const headers: Record<string, string> = { ...authHeaders, Accept: 'application/json' };
      if (cleanApiKey) {
        headers['x-intervals-api-key'] = cleanApiKey;
      }
      if (resolvedAthleteId && resolvedAthleteId !== '0') {
        headers['x-intervals-athlete-id'] = resolvedAthleteId;
      }

      const res = await fetch(getAbsoluteApiUrl('/api/intervals/activities?limit=50'), {
        headers
      });
      const data = await res.json().catch(() => ({}));
      if (res.ok && Array.isArray(data)) {
        setIntervalsError(null);
        setIntervalsActivities(data);
        localStorage.setItem('intervals_cached_activities', JSON.stringify(data));
        if (showFeedback) {
          showToast(
            language === 'es'
              ? `Sincronización completada: ${data.length} actividades encontradas en Intervals.icu`
              : `Sync complete: ${data.length} activities found on Intervals.icu`,
            'sync'
          );
        }
      } else {
        const errMsg = data?.error || (
          language === 'es'
            ? `No se pudieron obtener las actividades de Intervals.icu (HTTP ${res.status})`
            : `Could not fetch Intervals.icu activities (HTTP ${res.status})`
        );
        console.warn("Intervals.icu activities query error:", res.status, errMsg);
        setIntervalsError(errMsg);
        if (showFeedback) {
          showToast(errMsg, 'warning');
        }
      }
    } catch (err: any) {
      console.error("Failed loading Intervals.icu activities:", err);
      const errMsg = err?.message || (language === 'es' ? 'Error al sincronizar con Intervals.icu' : 'Error syncing with Intervals.icu');
      setIntervalsError(errMsg);
      if (showFeedback) {
        showToast(errMsg, 'error');
      }
    } finally {
      setFetchingIntervals(false);
    }
  };

  const testAndSaveIntervalsCredentials = async () => {
    if (!user) return;
    const cleanKey = intervalsApiKey.trim();
    if (!cleanKey) {
      showToast(language === 'es' ? 'Introduce tu API Key de Intervals.icu' : 'Please enter your Intervals.icu API Key', 'warning');
      return;
    }

    setTestingIntervals(true);
    setIntervalsError(null);
    try {
      const authHeaders = await getAuthHeader();
      const rawAthleteId = intervalsAthleteId.trim();
      const requestPayload: Record<string, string> = { apiKey: cleanKey };
      if (rawAthleteId && rawAthleteId !== '0') {
        requestPayload.athleteId = rawAthleteId;
      }
      const res = await fetch(getAbsoluteApiUrl('/api/intervals/test-connection'), {
        method: 'POST',
        headers: { ...authHeaders, 'Content-Type': 'application/json' },
        body: JSON.stringify(requestPayload)
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data.success) {
        throw new Error(data.error || (language === 'es' ? 'Error al verificar credenciales' : 'Failed to verify credentials'));
      }

      const athleteName = data.athlete?.name || 'Atleta Intervals.icu';
      const resolvedId = data.athlete?.id ? String(data.athlete.id).trim() : (rawAthleteId && rawAthleteId !== '0' ? rawAthleteId : '');

      const settingsRef = doc(db, 'settings', user.uid);
      const intervalsConfigUpdate: Record<string, any> = {
        status: 'connected',
        athleteName,
        enabled: true,
        hasVaultedCredentials: true,
        apiKey: deleteField(),
        connectedAt: new Date().toISOString()
      };
      if (resolvedId) {
        intervalsConfigUpdate.athleteId = resolvedId;
      }
      await setDoc(settingsRef, {
        intervalsConfig: intervalsConfigUpdate,
        corosSyncMethod: 'intervals'
      }, { merge: true });

      if (resolvedId) {
        setIntervalsAthleteId(resolvedId);
      }
      setIntervalsServerConfigured(true);
      setIntervalsApiKey('');

      showToast(
        language === 'es'
          ? `¡Conexión exitosa! Atleta: ${athleteName}`
          : `Connected successfully! Athlete: ${athleteName}`,
        'check_circle'
      );
      setCorosSyncMethod('intervals');
      loadIntervalsActivities(true);
    } catch (err: any) {
      showToast(err.message || 'Error al conectar Intervals.icu', 'error');
    } finally {
      setTestingIntervals(false);
    }
  };

  const disconnectIntervals = async () => {
    if (!user) return;
    try {
      const authHeaders = await getAuthHeader();
      await fetch(getAbsoluteApiUrl('/api/intervals/disconnect'), {
        method: 'POST',
        headers: { ...authHeaders, 'Content-Type': 'application/json' }
      }).catch(err => console.warn('Intervals disconnect backend warning:', err));

      const settingsRef = doc(db, 'settings', user.uid);
      try {
        await updateDoc(settingsRef, {
          intervalsConfig: deleteField()
        });
      } catch (e) {
        await setDoc(settingsRef, {
          intervalsConfig: deleteField()
        }, { merge: true });
      }

      setIntervalsActivities([]);
      setIntervalsApiKey('');
      setIntervalsAthleteId('');
      setIntervalsAttempted(false);
      setIntervalsError(null);
      setIntervalsServerConfigured(false);
      localStorage.removeItem('intervals_cached_activities');
      setShowIntervalsDisconnectModal(false);
      showToast(language === 'es' ? 'Intervals.icu desconectado con éxito' : 'Intervals.icu disconnected successfully', 'link_off');
    } catch (err: any) {
      console.error('Error disconnecting Intervals:', err);
      showToast(err.message || 'Error al desconectar', 'error');
    }
  };

  const importIntervalsActivity = async (ia: any) => {
    if (!user) return;
    setIntervalsImporting(true);
    try {
      const actId = String(ia.id);
      const actName = ia.name || (language === 'es' ? 'Actividad COROS' : 'COROS Activity');
      const mappedType = mapIntervalsToAppType(ia.type);
      const docId = doc(collection(db, 'activities')).id;

      let dateStr = new Date().toISOString().split('T')[0];
      const rawDate = ia.start_date_local || ia.start_date;
      if (rawDate) {
        const d = new Date(rawDate);
        if (!isNaN(d.getTime())) {
          dateStr = d.toISOString().split('T')[0];
        }
      }

      const distKm = ia.distance ? parseFloat((ia.distance / 1000).toFixed(2)) : 0;
      const elevM = Math.round(ia.total_elevation_gain || 0);
      const durSec = ia.moving_time || ia.elapsed_time || 0;
      const avgSpeed = (durSec > 0 && distKm > 0) ? parseFloat(((distKm / (durSec / 3600))).toFixed(1)) : 0;

      // Automatically fetch streams for GPX map/elevation if not present
      let gpxPoints: any[] = [];
      try {
        const authHeaders = await getAuthHeader();
        const headers: Record<string, string> = { ...authHeaders };
        if (intervalsApiKey) headers['x-intervals-api-key'] = intervalsApiKey.trim();
        const streamsRes = await fetch(getAbsoluteApiUrl(`/api/intervals/activity/${actId}/streams`), { headers });
        if (streamsRes.ok) {
          const streamsData = await streamsRes.json();
          gpxPoints = convertIntervalsStreamsToGpxPoints(streamsData, ia.start_date_local || ia.start_date);
        }
      } catch (streamErr) {
        console.warn("Could not fetch GPS streams for Intervals activity:", streamErr);
      }

      const activityData: any = {
        userId: user.uid,
        name: actName,
        type: mappedType,
        customType: mappedType === 'Other' ? String(ia.type || 'COROS') : '',
        status: 'Logged',
        partners: '',
        location: {
          sector: '',
          area: '',
          town: '',
          range: '',
          country: '',
          lat: gpxPoints.length > 0 ? gpxPoints[0].lat : null,
          lng: gpxPoints.length > 0 ? gpxPoints[0].lng : null
        },
        technical: {
          grade: '',
          sent: '-',
          attempts: '',
          pitches: mappedType === 'Deportiva' ? 1 : null,
          pitchesLed: ''
        },
        performance: {
          distanceKm: distKm,
          averageSpeedKmh: avgSpeed,
          elevationGainM: elevM
        },
        referenceUrl: `intervals://activities/${actId}`,
        corosId: actId,
        source: 'coros',
        comment: `Sincronizado desde reloj COROS (Puente Intervals.icu). Modo: ${ia.type || 'Deporte'}`,
        imageUrl: '',
        gearIds: [],
        hasGpx: gpxPoints.length > 0,
        gpxTrack: gpxPoints.length > 0 ? gpxPoints : null,
        date: dateStr,
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString()
      };

      const activityRef = doc(db, 'activities', docId);

      if (!navigator.onLine) {
        await enqueueActivity(user.uid, 'create', docId, activityData, gpxPoints.length > 0 ? gpxPoints : null, false, false, undefined, undefined, undefined, { baseRevision: 1 });
        setImportedIntervalsIds(prev => new Set(prev).add(actId));
        showToast(language === 'es' ? 'Importación de COROS guardada localmente' : 'COROS import saved locally', 'cloud_off');
        return;
      }

      await setDoc(activityRef, activityData);

      if (gpxPoints.length > 0) {
        try {
          const trackRef = doc(db, 'activities', docId, 'tracks', 'main');
          await setDoc(trackRef, {
            points: gpxPoints,
            userId: user.uid,
            activityId: docId,
            createdAt: new Date().toISOString(),
            totalDistance: activityData.performance.distanceKm,
            totalElevation: activityData.performance.elevationGainM
          });
        } catch (trackErr) {
          console.error("Error saving Intervals GPX track to subcollection:", trackErr);
        }
      }

      const year = parseInt(dateStr.split('-')[0], 10);
      if (!isNaN(year)) {
        const typeKey = normalizeActivityType(mappedType);
        const statsRef = doc(db, 'user_stats', `${user.uid}_${year}`);
        const statsUpdate: any = {
          userId: user.uid,
          year,
          totalDistance: increment(activityData.performance.distanceKm),
          totalElevation: increment(activityData.performance.elevationGainM),
          totalActivities: increment(1)
        };
        statsUpdate[`distribution.${typeKey}`] = increment(1);
        await setDoc(statsRef, statsUpdate, { merge: true }).catch(() => {});
      }

      // Sync to Google Sheets
      const webhookUrl = localStorage.getItem('googleSheetsWebhookUrl') || settings?.sheetsConfig?.webhookUrl;
      if (webhookUrl) {
        try {
          const syncData = { ...activityData, id: docId, dataType: 'activity' };
          syncToGoogleSheets(webhookUrl, syncData).catch(() => {});
        } catch (_) {}
      }

      setImportedIntervalsIds(prev => new Set(prev).add(actId));
      showToast(
        language === 'es'
          ? (gpxPoints.length > 0 ? 'Actividad importada con mapa y ruta GPX' : 'Actividad importada con éxito')
          : (gpxPoints.length > 0 ? 'Activity imported with map & GPX track' : 'Activity imported successfully'),
        'save'
      );
    } catch (err: any) {
      showToast(err.message || 'Error al importar actividad', 'delete');
    } finally {
      setIntervalsImporting(false);
    }
  };

  const importAllIntervalsActivities = async () => {
    if (!user || intervalsActivities.length === 0) return;
    setIntervalsImporting(true);
    let count = 0;
    try {
      for (const ia of intervalsActivities) {
        const actId = String(ia.id);
        const already = importedIntervalsIds.has(actId) || activities.some(
          a => (a as any).corosId === actId ||
               a.referenceUrl === `intervals://activities/${actId}` ||
               (a.comment && a.comment.includes(actId))
        );
        if (!already) {
          await importIntervalsActivity(ia);
          count++;
        }
      }
      showToast(
        language === 'es'
          ? `Se importaron ${count} actividades de COROS con GPX`
          : `Imported ${count} COROS activities with GPX`,
        'cloud_done'
      );
    } catch (err: any) {
      showToast(err.message || 'Error durante la importación masiva', 'error');
    } finally {
      setIntervalsImporting(false);
    }
  };

  const handleImportHealthConnectActivity = async (hcAct: any) => {
    if (!user) return;
    setImportingHealthConnectId(hcAct.id);
    triggerSelection();

    try {
      const isAlready = activities.some(a => a.referenceUrl === `healthconnect://activities/${hcAct.id}`);
      if (isAlready) {
        showToast(language === 'es' ? 'Esta actividad ya ha sido importada.' : 'This activity is already imported.', 'delete');
        setImportingHealthConnectId(null);
        return;
      }

      const docId = doc(collection(db, 'activities')).id;
      const dateStr = hcAct.date;

      let gpxPoints: { lat: number; lng: number; ele?: number }[] = [];
      if (hcAct.gpxTrack && typeof hcAct.gpxTrack === 'string' && hcAct.gpxTrack.trim().length > 0) {
        gpxPoints = optimizeTrackPoints(parseGpxStringToPoints(hcAct.gpxTrack));
      }

      let latVal = (typeof hcAct.lat === 'number' && !isNaN(hcAct.lat)) ? hcAct.lat : null;
      let lngVal = (typeof hcAct.lng === 'number' && !isNaN(hcAct.lng)) ? hcAct.lng : null;
      if ((latVal === null || lngVal === null) && gpxPoints.length > 0) {
        latVal = gpxPoints[0].lat;
        lngVal = gpxPoints[0].lng;
      }

      let reverseLocation = {
        sector: '',
        area: '',
        town: '',
        range: '',
        country: '',
        lat: latVal,
        lng: lngVal,
      };

      if (reverseLocation.lat !== null && reverseLocation.lng !== null) {
        try {
          const revRes = await fetch(`https://nominatim.openstreetmap.org/reverse?format=json&lat=${reverseLocation.lat}&lon=${reverseLocation.lng}&accept-language=es`);
          if (revRes.ok) {
            const revData = await revRes.json();
            if (revData?.address) {
              reverseLocation.town = revData.address.city || revData.address.town || revData.address.village || revData.address.municipality || '';
              reverseLocation.area = revData.address.county || revData.address.state_district || revData.address.region || '';
              reverseLocation.range = revData.address.state || '';
              reverseLocation.country = revData.address.country || '';
            }
          }
        } catch (_) {}
      }

      const activityData: any = {
        userId: user.uid,
        name: hcAct.name,
        type: hcAct.type,
        status: 'Logged',
        partners: '',
        location: reverseLocation,
        technical: {
          grade: '',
          sent: '-',
          attempts: '',
          pitches: hcAct.type === 'Deportiva' ? 1 : null,
          pitchesLed: ''
        },
        performance: {
          distanceKm: hcAct.distanceKm || 0,
          averageSpeedKmh: 0,
          elevationGainM: hcAct.elevationGainMeters || 0
        },
        referenceUrl: `healthconnect://activities/${hcAct.id}`,
        comment: `Sincronizado desde Google Health Connect.\nFrecuencia cardíaca media: ${hcAct.avgHeartRate || '--'} ppm\nPasos: ${hcAct.steps || '--'}`,
        imageUrl: '',
        gearIds: [],
        hasGpx: gpxPoints.length > 0,
        gpxTrack: hcAct.gpxTrack || '',
        source: 'health_connect',
        date: dateStr,
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
        duration: hcAct.durationMinutes || 0,
        durationMinutes: hcAct.durationMinutes || 0
      };

      if (gpxPoints.length > 0) {
        try {
          const gpxUrl = await uploadGpxToCloudinary(gpxPoints, docId);
          if (gpxUrl) {
            activityData.gpxUrl = gpxUrl;
          }
        } catch (cErr) {
          console.warn("Could not upload Health Connect track to Cloudinary:", cErr);
        }
      }

      const batch = writeBatch(db);
      const activityRef = doc(db, 'activities', docId);
      batch.set(activityRef, activityData);

      if (gpxPoints.length > 0) {
        const trackRef = doc(db, 'activities', docId, 'tracks', 'main');
        batch.set(trackRef, { points: gpxPoints });
      }

      const year = parseInt(dateStr.split('-')[0], 10);
      if (!isNaN(year)) {
        const typeKey = normalizeActivityType(hcAct.type);
        const statsRef = doc(db, 'user_stats', `${user.uid}_${year}`);
        const statsUpdate: any = {
          userId: user.uid,
          year,
          totalDistance: increment(activityData.performance.distanceKm),
          totalElevation: increment(activityData.performance.elevationGainM),
          totalActivities: increment(1)
        };
        statsUpdate[`distribution.${typeKey}`] = increment(1);
        batch.set(statsRef, statsUpdate, { merge: true });
      }

      if (!navigator.onLine) {
        await enqueueActivity(user.uid, 'create', docId, activityData, gpxPoints, false, false, undefined, undefined, undefined, { baseRevision: 1 });
        setHealthConnectActivities(prev => 
          prev.map(a => a.id === hcAct.id ? { ...a, isImported: true } : a)
        );
        triggerImpact('medium');
        showToast(language === 'es' ? 'Importación de Google Health Connect guardada localmente; se sincronizará al recuperar conexión.' : 'Import saved locally; will sync when connection returns.', 'cloud_off');
        return;
      }

      try {
        await batch.commit();
      } catch (commitErr: any) {
        console.error("Batch commit failed, attempting sequential writes:", commitErr);
        await setDoc(activityRef, activityData);
        if (gpxPoints.length > 0) {
          const trackRef = doc(db, 'activities', docId, 'tracks', 'main');
          await setDoc(trackRef, { points: gpxPoints });
        }
        if (!isNaN(year)) {
          const typeKey = normalizeActivityType(hcAct.type);
          const statsRef = doc(db, 'user_stats', `${user.uid}_${year}`);
          await setDoc(statsRef, {
            userId: user.uid,
            year,
            totalDistance: increment(activityData.performance.distanceKm),
            totalElevation: increment(activityData.performance.elevationGainM),
            totalActivities: increment(1),
            [`distribution.${typeKey}`]: increment(1)
          }, { merge: true });
        }
      }

      // Sync to Google Sheets
      const webhookUrl = localStorage.getItem('googleSheetsWebhookUrl') || settings?.sheetsConfig?.webhookUrl;
      if (webhookUrl) {
        try {
          const syncData = { ...activityData, id: docId, dataType: 'activity' };
          syncToGoogleSheets(webhookUrl, syncData).then(res => {
            if (!res.success) {
              console.warn("Background Google Sheets sync returned error for Health Connect import, queuing retry:", res.error);
              enqueueActivity(user.uid, 'create', docId, activityData, gpxPoints, true, false).catch(err => {
                console.warn("Failed to enqueue Google Sheets retry for Health Connect import:", err);
              });
            }
          }).catch(e => {
            console.warn("Background Google Sheets sync failed for Health Connect import, queuing retry:", e);
            enqueueActivity(user.uid, 'create', docId, activityData, gpxPoints, true, false).catch(err => {
              console.warn("Failed to enqueue Google Sheets retry for Health Connect import:", err);
            });
          });
        } catch (e: any) {
          console.warn("Failed to initiate Google Sheets sync for Health Connect import:", e);
          enqueueActivity(user.uid, 'create', docId, activityData, gpxPoints, true, false).catch(() => {});
        }
      }
      
      setHealthConnectActivities(prev => 
        prev.map(a => a.id === hcAct.id ? { ...a, isImported: true } : a)
      );

      triggerImpact('medium');
      showToast(language === 'es' ? '¡Actividad importada con éxito!' : 'Activity imported successfully!', 'save');
    } catch (e: any) {
      console.error("Error importing Health Connect activity:", e);
      showToast((language === 'es' ? 'Error al importar: ' : 'Error importing: ') + (e?.message || e), 'delete');
    } finally {
      setImportingHealthConnectId(null);
    }
  };

  const handleSyncActivities = async (silent = false) => {
    if (!silent) triggerSelection();
    setFetchingHealthConnect(true);
    try {
      const synced = await syncFromHealthConnect(20);
      setHealthConnectActivities(synced);
      if (!silent) {
        showToast(
          language === 'es'
            ? `Sincronizadas ${synced.length} actividades de Health Connect`
            : `Synced ${synced.length} Health Connect activities`,
          'save'
        );
      }
    } catch (e: any) {
      const errMsg = String(e?.message || e).toLowerCase();
      if (errMsg.includes('permiso') || errMsg.includes('permission') || errMsg.includes('insufficient')) {
        try {
          if (!silent) {
            showToast(language === 'es' ? 'Solicitando permisos de Health Connect...' : 'Requesting Health Connect permissions...', 'save');
          }
          const res = await requestHealthConnectPermissions();
          if (res.granted || (res.permissions && res.permissions.length > 0)) {
            const synced = await syncFromHealthConnect(20);
            setHealthConnectActivities(synced);
            if (!silent) {
              showToast(
                language === 'es'
                  ? `Sincronizadas ${synced.length} actividades de Health Connect`
                  : `Synced ${synced.length} Health Connect activities`,
                'save'
              );
            }
            return;
          }
        } catch (_) {}
      }
      if (!silent) {
        showToast((language === 'es' ? 'Error al sincronizar actividades: ' : 'Error syncing activities: ') + (e?.message || e), 'delete');
      }
    } finally {
      setFetchingHealthConnect(false);
    }
  };

  const importAllHealthConnectActivities = async () => {
    if (!user || healthConnectActivities.length === 0) return;
    const unimported = healthConnectActivities.filter(hcAct => 
      !activities.some(a => a.referenceUrl === `healthconnect://activities/${hcAct.id}`) && !hcAct.isImported
    );

    if (unimported.length === 0) {
      showToast(
        language === 'es' ? 'Todas las actividades de Health Connect ya están importadas' : 'All Health Connect activities are already imported',
        'info'
      );
      return;
    }

    setHealthConnectImportingAll(true);
    triggerSelection();

    try {
      let count = 0;
      for (const hcAct of unimported) {
        await handleImportHealthConnectActivity(hcAct);
        count++;
      }
      showToast(
        language === 'es'
          ? `¡${count} actividades importadas con éxito desde Health Connect!`
          : `Successfully imported ${count} activities from Health Connect!`,
        'save'
      );
    } catch (e: any) {
      console.error("Error importing all Health Connect activities:", e);
    } finally {
      setHealthConnectImportingAll(false);
    }
  };

  // Verification states
  const [verifyingSync, setVerifyingSync] = useState(false);
  const [syncVerifyResult, setSyncVerifyResult] = useState<{
    success: boolean;
    message: string;
    details?: string;
  } | null>(null);

  // Reset verification result if new pending writes occur
  useEffect(() => {
    if (hasPendingWrites) {
      setSyncVerifyResult(null);
    }
  }, [hasPendingWrites]);

  useEffect(() => {
    if (settings?.stravaConfig?.accessToken && !localDisconnected) {
      setIsStravaCollapsed(false);
    }
  }, [settings?.stravaConfig?.accessToken, localDisconnected]);

  const handleVerifySync = async () => {
    if (!user) return;
    setVerifyingSync(true);
    setSyncVerifyResult(null);

    const isOnline = navigator.onLine;
    if (!isOnline) {
      setVerifyingSync(false);
      setSyncVerifyResult({
        success: false,
        message: language === 'es' ? 'El dispositivo está sin conexión (Offline).' : 'Device is offline.',
        details: language === 'es' ? 'La sincronización requiere conexión a Internet para conectar con los servidores de Firebase.' : 'Synchronization requires an internet connection to reach Firebase servers.'
      });
      return;
    }

    try {
      // Force Firestore reconnect to trigger background flush of pending offline writes
      const { disableNetwork, enableNetwork } = await import('firebase/firestore');
      try {
        await disableNetwork(db);
        await new Promise(resolve => setTimeout(resolve, 400));
        await enableNetwork(db);
      } catch (netErr) {
        console.warn("Could not toggle Firestore network:", netErr);
      }

      const settingsRef = doc(db, 'settings', user.uid);
      const testTimestamp = new Date().toISOString();
      
      await updateDoc(settingsRef, {
        lastSyncCheck: testTimestamp
      });

      // Retrieve from server to verify it is fully synced on Firestore remote servers
      let serverSnap;
      try {
        serverSnap = await getDocFromServer(settingsRef);
      } catch (srvErr: any) {
        console.warn("Could not retrieve from server during verify sync:", srvErr);
        // Fallback to checking from cache to see if the write is successful local-first
        const cacheSnap = await getDocFromCache(settingsRef);
        if (cacheSnap.exists() && cacheSnap.data().lastSyncCheck === testTimestamp) {
          setSyncVerifyResult({
            success: true,
            message: language === 'es' ? '¡Persistencia local confirmada!' : 'Local persistence confirmed!',
            details: language === 'es'
              ? 'Tus cambios se han guardado con éxito en la base de datos local (Modo Offline activo). Se sincronizarán con los servidores de Firebase en cuanto se restablezca la conexión directa (gRPC/Port 443).'
              : 'Your changes have been successfully saved in the local database (Offline Mode active). They will sync with Firebase servers as soon as the direct connection (gRPC/Port 443) is restored.'
          });
          return;
        } else {
          throw srvErr;
        }
      }
      
      if (serverSnap.exists() && serverSnap.data().lastSyncCheck === testTimestamp) {
        setSyncVerifyResult({
          success: true,
          message: language === 'es' ? '¡Sincronización completada con éxito!' : 'Sync completed successfully!',
          details: language === 'es' 
            ? 'Todos tus datos pendientes se han sincronizado con la nube de Firebase de manera correcta.' 
            : 'All your pending data has been successfully synchronized with the Firebase cloud.'
        });
      } else {
        setSyncVerifyResult({
          success: false,
          message: language === 'es' ? 'La sincronización está pendiente de confirmación' : 'Sync is pending confirmation',
          details: language === 'es'
            ? 'Los cambios se han guardado localmente, pero el servidor de Firebase aún no ha confirmado la recepción.'
            : 'Changes have been saved locally, but the Firebase server has not yet confirmed receipt.'
        });
      }
    } catch (err: any) {
      console.error("Firebase sync verification failed:", err);
      let errMsg = err.message || String(err);
      let resolvedDetails = '';
      
      if (errMsg.includes('permission-denied') || errMsg.includes('Permission denied')) {
        resolvedDetails = language === 'es'
          ? 'Error de permisos (Reglas de Seguridad): El servidor rechazó la escritura. Verifica que tus reglas en firestore.rules permitan actualizar tus ajustes.'
          : 'Permission Denied (Security Rules): The server rejected the write. Check that your firestore.rules allow updating your settings.';
      } else if (errMsg.includes('quota') || errMsg.includes('Quota')) {
        resolvedDetails = language === 'es'
          ? 'Límite de cuota superado: La base de datos ha agotado su cuota diaria gratuita de Firestore.'
          : 'Quota exceeded: The database has depleted its free daily Firestore quota.';
      } else {
        resolvedDetails = language === 'es'
          ? `Detalles técnicos: ${errMsg}`
          : `Technical details: ${errMsg}`;
      }

      setSyncVerifyResult({
        success: false,
        message: language === 'es' ? 'Error al conectar con Firebase' : 'Error connecting to Firebase',
        details: resolvedDetails
      });
    } finally {
      setVerifyingSync(false);
    }
  };

  // User-defined custom Strava API credentials states
  const [customClientIdInput, setCustomClientIdInput] = useState('');
  const [customClientSecretInput, setCustomClientSecretInput] = useState('');
  const [isSavingCustomApi, setIsSavingCustomApi] = useState(false);

  const [isQuotaExceeded, setIsQuotaExceeded] = useState(() => sessionStorage.getItem('firestore-quota-exceeded') === 'true');

  useEffect(() => {
    const handleQuota = () => setIsQuotaExceeded(true);
    window.addEventListener('firestore-quota-exceeded', handleQuota);
    return () => window.removeEventListener('firestore-quota-exceeded', handleQuota);
  }, []);



  const [serverMode, setServerModeState] = useState<'local' | 'render'>(() => getServerMode());

  useEffect(() => {
    const handleModeChange = () => {
      setServerModeState(getServerMode());
    };
    window.addEventListener('server_mode_changed', handleModeChange);
    return () => window.removeEventListener('server_mode_changed', handleModeChange);
  }, []);

  const [backendUrl, setBackendUrlState] = useState(() => {
    let saved = localStorage.getItem('strava_backend_url');
    if (saved && saved.includes('onrender.com')) {
      saved = null;
      localStorage.removeItem('strava_backend_url');
    }
    if (saved) {
      if (saved.includes('ais-dev-') && typeof window !== 'undefined' && Capacitor.isNativePlatform()) {
        saved = saved.replace('ais-dev-', 'ais-pre-');
        localStorage.setItem('strava_backend_url', saved);
      }
      return saved;
    }
    
    // Auto-detect on Web when running on the live address
    let currentOrigin = window.location.origin;
    if (currentOrigin && currentOrigin.startsWith('http') && !currentOrigin.includes('capacitor://')) {
      if (currentOrigin.includes('ais-dev-') && typeof window !== 'undefined' && Capacitor.isNativePlatform()) {
        currentOrigin = currentOrigin.replace('ais-dev-', 'ais-pre-');
      }
      if (!currentOrigin.includes('localhost') || currentOrigin.includes(':3000')) {
        localStorage.setItem('strava_backend_url', currentOrigin);
        return currentOrigin;
      }
    }
    
    // Fall back to injected APP_URL if set at build time
    let builtInUrl = (process.env as any).APP_URL;
    if (builtInUrl) {
      if (builtInUrl.includes('ais-dev-') && typeof window !== 'undefined' && Capacitor.isNativePlatform()) {
        builtInUrl = builtInUrl.replace('ais-dev-', 'ais-pre-');
      }
      return builtInUrl;
    }
    return '';
  });

  const getAbsoluteApiUrl = (apiPath: string) => {
    return getNetworkAbsoluteApiUrl(apiPath, settings);
  };

  const logDiagnosticError = (url: string, errorMessage: string, status: number, endpoint?: string) => {
    try {
      const logs = JSON.parse(localStorage.getItem('app_deep_link_logs') || '[]');
      logs.unshift({
        id: 'err_' + Date.now().toString() + '_' + Math.random().toString(36).substr(2, 4),
        timestamp: new Date().toISOString(),
        originalUrl: url,
        decodedUrl: decodeURIComponent(url),
        parsedParams: {
          endpoint: endpoint || url.split('?')[0],
          status: String(status),
          error: errorMessage,
        },
        status: 'error',
        userAgent: navigator.userAgent
      });
      if (logs.length > 55) logs.pop();
      localStorage.setItem('app_deep_link_logs', JSON.stringify(logs));
      window.dispatchEvent(new CustomEvent('deep-link-log-updated'));
    } catch (e) {
      console.error("Failed to write diagnostic error log", e);
    }
  };

  const logDiagnosticSuccess = (url: string, status: number, endpoint?: string) => {
    try {
      const logs = JSON.parse(localStorage.getItem('app_deep_link_logs') || '[]');
      logs.unshift({
        id: 'succ_' + Date.now().toString() + '_' + Math.random().toString(36).substr(2, 4),
        timestamp: new Date().toISOString(),
        originalUrl: url,
        decodedUrl: decodeURIComponent(url),
        parsedParams: {
          endpoint: endpoint || url.split('?')[0],
          status: String(status),
          message: 'Success / OK'
        },
        status: 'fetch_success',
        userAgent: navigator.userAgent
      });
      if (logs.length > 55) logs.pop();
      localStorage.setItem('app_deep_link_logs', JSON.stringify(logs));
      window.dispatchEvent(new CustomEvent('deep-link-log-updated'));
    } catch (e) {
      console.error("Failed to write diagnostic success log", e);
    }
  };

  const logDiagnosticInfo = (url: string, message: string, endpoint?: string) => {
    try {
      const logs = JSON.parse(localStorage.getItem('app_deep_link_logs') || '[]');
      logs.unshift({
        id: 'info_' + Date.now().toString() + '_' + Math.random().toString(36).substr(2, 4),
        timestamp: new Date().toISOString(),
        originalUrl: url,
        decodedUrl: decodeURIComponent(url),
        parsedParams: {
          endpoint: endpoint || url.split('?')[0],
          status: 'INFO',
          message: message
        },
        status: 'info',
        userAgent: navigator.userAgent
      });
      if (logs.length > 55) logs.pop();
      localStorage.setItem('app_deep_link_logs', JSON.stringify(logs));
      window.dispatchEvent(new CustomEvent('deep-link-log-updated'));
    } catch (e) {
      console.error("Failed to write diagnostic info log", e);
    }
  };

  const fetchWithDiagnostics = async (url: string, options?: RequestInit, endpointName?: string): Promise<any> => {
    try {
      const res = await fetch(url, options);
      const contentType = res.headers.get('content-type') || '';
      const text = await res.text();
      
      let parsedJson: any = null;
      let isHtml = false;
      const trimmedText = text.trim();
      if (trimmedText.startsWith('<!DOCTYPE') || trimmedText.startsWith('<html') || trimmedText.startsWith('<DOCTYPE') || contentType.includes('text/html')) {
        isHtml = true;
      }

      if (!res.ok) {
        let errorDetails = '';
        if (isHtml) {
          const titleMatch = trimmedText.match(/<title>([\s\S]*?)<\/title>/i);
          const bodyContent = titleMatch ? `HTML Title: "${titleMatch[1].trim()}"` : trimmedText;
          errorDetails = `Server returned HTML instead of JSON (Code ${res.status}): ${bodyContent}`;
        } else {
          try {
            parsedJson = JSON.parse(text);
            errorDetails = parsedJson.error || parsedJson.message || JSON.stringify(parsedJson);
          } catch {
            errorDetails = `HTTP Error ${res.status}: ${trimmedText}`;
          }
        }
        logDiagnosticError(url, errorDetails, res.status, endpointName);
        throw new Error(errorDetails);
      }

      if (isHtml) {
        const titleMatch = trimmedText.match(/<title>([\s\S]*?)<\/title>/i);
        const bodyContent = titleMatch ? `HTML Title: "${titleMatch[1].trim()}"` : trimmedText;
        const errorDetails = `Server returned HTML instead of JSON (Code ${res.status}): ${bodyContent}`;
        logDiagnosticError(url, errorDetails, res.status, endpointName);
        throw new Error(errorDetails);
      }

      try {
        parsedJson = JSON.parse(text);
        logDiagnosticSuccess(url, res.status, endpointName);
        return parsedJson;
      } catch (jsonErr: any) {
        const errorDetails = `Failed to parse JSON response: ${jsonErr.message}. Content was: ${trimmedText}`;
        logDiagnosticError(url, errorDetails, res.status, endpointName);
        throw new Error(errorDetails);
      }
    } catch (err: any) {
      if (err.message && (err.message.includes('Server returned HTML') || err.message.includes('Failed to parse JSON'))) {
        throw err;
      }
      const netError = `Network / Fetch Failure: ${err.message || String(err)}`;
      logDiagnosticError(url, netError, 0, endpointName);
      throw new Error(netError);
    }
  };

  const getValidStravaToken = async (config: any) => {
    const isExpired = Date.now() / 1000 >= (config.expiresAt - 60);
    if (!isExpired) {
      return config.accessToken;
    }

    try {
      const refreshBody: any = { refreshToken: config.refreshToken };
      if (config.customClientId && config.customClientSecret) {
        refreshBody.customClientId = config.customClientId;
        refreshBody.customClientSecret = config.customClientSecret;
      }
      const authHeaders = await getAuthHeader();
      const data = await fetchWithDiagnostics(getAbsoluteApiUrl('/api/auth/strava/refresh'), {
        method: 'POST',
        headers: { 
          'Content-Type': 'application/json',
          ...authHeaders
        },
        body: JSON.stringify(refreshBody)
      }, 'Proxy Strava Token Refresh');
      
      const updatedConfig = {
        ...config,
        accessToken: data.accessToken || config.accessToken,
        refreshToken: data.refreshToken || config.refreshToken,
        expiresAt: data.expiresAt || config.expiresAt
      };
      
      if (user) {
        await setDoc(doc(db, 'settings', user.uid), {
          stravaConfig: updatedConfig
        }, { merge: true });
      }
      
      return data.accessToken;
    } catch (err) {
      console.error("Error refreshing Strava token:", err);
      throw err;
    }
  };

  const loadStravaActivities = async (configOverride?: any, pageOverride = 1) => {
    const requestedPage = pageOverride;
    const config = configOverride || settings?.stravaConfig;
    const isConn = Boolean(
      config && (
        config.accessToken ||
        config.encryptedAccessToken ||
        config.status === 'connected' ||
        config.connected === true ||
        config.athleteId ||
        config.athleteName
      )
    );
    if (!isConn && !isStravaConnected) return;

    setFetchingStrava(true);
    setStravaAttempted(true);
    setStravaTokenExpired(false);

    const activitiesTargetUrl = getAbsoluteApiUrl('/api/strava/activities');
    logDiagnosticInfo(activitiesTargetUrl, `Requesting Strava activities list via secure proxy.`, 'Query Strava Activities');

    try {
      const authHeaders = await getAuthHeader();
      const stravaHeaders = getStravaHeaders(config || settings?.stravaConfig);
      const headers: any = { ...authHeaders, ...stravaHeaders };
      if (config?.accessToken) {
        headers['x-strava-token'] = config.accessToken;
      }
      const data = await fetchWithDiagnostics(getAbsoluteApiUrl(`/api/strava/activities?per_page=50&page=${requestedPage}`), {
        headers
      }, 'Load Strava Activities Proxy');
      
      const receivedActivities = Array.isArray(data) ? data : (data && Array.isArray(data.activities) ? data.activities : []);
      setStravaActivities(prev => {
        const merged = requestedPage === 1 ? receivedActivities : [...prev, ...receivedActivities];
        return Array.from(new Map(merged.map((activity: any) => [String(activity.id), activity])).values());
      });
      setStravaPage(requestedPage);
      setHasMoreStrava(receivedActivities.length >= 50);
    } catch (err: any) {
      if (err?.status === 401 || err?.statusCode === 401 || err?.code === 401 || /401|unauthorized|expired/i.test(String(err?.message || ""))) {
        // Do NOT automatically wipe the user's connection on a temporary token refresh/auth issue
        console.warn("[Strava] Access token expired or unauthorized. Flagging for reauth/refresh without wiping connection:", err);
        setStravaTokenExpired(true);
        return;
      }
      console.error("Error fetching Strava activities:", err);
      showToast(language === 'es' ? `Error de Strava: ${err.message}` : `Strava Error: ${err.message}`, 'error');
    } finally {
      setFetchingStrava(false);
    }
  };

  const mapStravaToAppType = (stravaType: string): string => {
    const type = stravaType || 'Other';
    switch (type) {
      case 'Ride':
      case 'VirtualRide':
      case 'GravelRide':
      case 'MountainBikeRide':
      case 'E-BikeRide':
        return 'Bicicleta';
      case 'Hike':
      case 'Walk':
        return 'Andar';
      case 'RockClimbing':
        return 'Deportiva';
      case 'BackcountrySki':
      case 'NordicSki':
        return 'Esquí de travesía';
      case 'AlpineSki':
        return 'Esquí alpino';
      case 'Snowshoe':
        return 'Andar';
      default:
        return 'Other';
    }
  };

  const decodePolyline = (str: string) => {
    let index = 0, len = str.length;
    let lat = 0, lng = 0;
    const coordinates = [];
    
    while (index < len) {
      let b, shift = 0, result = 0;
      do {
        b = str.charCodeAt(index++) - 63;
        result |= (b & 0x1f) << shift;
        shift += 5;
      } while (b >= 0x20);
      const dlat = ((result & 1) ? ~(result >> 1) : (result >> 1));
      lat += dlat;
      
      shift = 0;
      result = 0;
      do {
        b = str.charCodeAt(index++) - 63;
        result |= (b & 0x1f) << shift;
        shift += 5;
      } while (b >= 0x20);
      const dlng = ((result & 1) ? ~(result >> 1) : (result >> 1));
      lng += dlng;
      
      coordinates.push({
        lat: lat / 1e5,
        lng: lng / 1e5
      });
    }
    return coordinates;
  };

  const fetchAddressFromCoords = async (lat: number, lng: number) => {
    try {
      const activeLanguage = language || 'es';
      const res = await fetch(`https://nominatim.openstreetmap.org/reverse?format=json&lat=${lat}&lon=${lng}&accept-language=${activeLanguage}`);
      const data = await res.json();
      if (data && data.address) {
        const addr = data.address;
        const townComponent = addr.city || addr.town || addr.village || addr.hamlet || '';
        const rangeComponent = addr.mountain_range || addr.state || addr.region || addr.county || '';
        return {
          town: townComponent,
          range: rangeComponent,
          country: addr.country || ''
        };
      }
    } catch (e) {
      console.error("Reverse geocoding failed", e);
    }
    return { town: '', range: '', country: '' };
  };

  const importStravaActivity = async (stravaAct: any) => {
    if (!user) return;
    setStravaImporting(true);
    try {
      let token = '';
      if (settings?.stravaConfig?.accessToken) {
        try {
          token = await getValidStravaToken(settings.stravaConfig);
        } catch (e) {}
      }
      const mappedType = mapStravaToAppType(stravaAct.type || stravaAct.sport_type);
      const docId = doc(collection(db, 'activities')).id;
      const dateStr = stravaAct.start_date_local ? stravaAct.start_date_local.split('T')[0] : new Date().toISOString().split('T')[0];

      let town = '';
      let range = '';
      let country = '';

      const lat = stravaAct.start_latlng && stravaAct.start_latlng.length === 2 ? stravaAct.start_latlng[0] : null;
      const lng = stravaAct.start_latlng && stravaAct.start_latlng.length === 2 ? stravaAct.start_latlng[1] : null;

      if (lat !== null && lng !== null) {
        try {
          const addr = await fetchAddressFromCoords(lat, lng);
          town = addr.town;
          range = addr.range;
          country = addr.country;
        } catch (e) {
          console.warn("Failed automatic reverse geocoding on import:", e);
        }
      }

      const activityData: any = {
        userId: user.uid,
        name: stravaAct.name || `Actividad de Strava ${dateStr}`,
        type: mappedType,
        status: 'Logged',
        partners: '',
        location: {
          sector: '',
          area: '',
          town: town,
          range: range,
          country: country,
          lat: lat,
          lng: lng,
        },
        technical: {
          grade: '',
          sent: '-',
          attempts: '',
          pitches: mappedType === 'Deportiva' ? 1 : null,
          pitchesLed: ''
        },
        performance: {
          distanceKm: stravaAct.distance ? parseFloat((stravaAct.distance / 1000).toFixed(2)) : 0,
          averageSpeedKmh: stravaAct.average_speed ? parseFloat((stravaAct.average_speed * 3.6).toFixed(1)) : 0,
          elevationGainM: stravaAct.total_elevation_gain ? Math.round(stravaAct.total_elevation_gain) : 0
        },
        referenceUrl: `strava://activities/${stravaAct.id}`,
        stravaId: String(stravaAct.id),
        comment: (() => {
          const includeLink = settings?.stravaConfig?.includeLinkInNotes !== false;
          const stravaWebUrl = `https://www.strava.com/activities/${stravaAct.id}`;
          const description = stravaAct.description || '';
          if (includeLink) {
            return description ? `${description}\n\n${stravaWebUrl}` : stravaWebUrl;
          }
          return description || `Sincronizado desde Strava. Tipo original: ${stravaAct.type}`;
        })(),
        imageUrl: '',
        gearIds: [],
        hasGpx: false,
        date: dateStr,
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString()
      };

      let gpxPoints: any[] = [];
      try {
        const streamUrl = getAbsoluteApiUrl(`/api/strava/activities/${stravaAct.id}/streams`);
        const authHeaders = await getAuthHeader();
        const stravaHeaders = getStravaHeaders(settings?.stravaConfig);
        const headers: any = { ...authHeaders, ...stravaHeaders };
        if (token) headers['x-strava-token'] = token;
        const streamRes = await fetch(streamUrl, {
          headers
        });
        await syncRefreshedStravaTokens(streamRes, user.uid);
        if (streamRes.ok) {
          const streamData = await streamRes.json();
          let streamObj = streamData;
          if (Array.isArray(streamData)) {
            streamObj = {};
            for (const item of streamData) {
              if (item && item.type) {
                streamObj[item.type] = item;
              }
            }
          }
          const latlngs = streamObj.latlng?.data || [];
          const altitudes = streamObj.altitude?.data || [];
          const times = streamObj.time?.data || [];

          const startDate = stravaAct.start_date_local ? new Date(stravaAct.start_date_local) : new Date();

          gpxPoints = latlngs
            .map((coords: [number, number], index: number) => {
              const latValue = Number(coords?.[0]);
              const lngValue = Number(coords?.[1]);
              if (!Number.isFinite(latValue) || !Number.isFinite(lngValue) || Math.abs(latValue) > 90 || Math.abs(lngValue) > 180) {
                return null;
              }

              // Firestore rejects undefined nested values. Only include optional
              // elevation/time fields when Strava actually supplied valid values.
              const point: any = { lat: latValue, lng: lngValue };
              const elevationValue = Number(altitudes[index]);
              if (Number.isFinite(elevationValue)) point.ele = elevationValue;

              const elapsedSeconds = Number(times[index]);
              if (Number.isFinite(elapsedSeconds)) {
                point.time = new Date(startDate.getTime() + elapsedSeconds * 1000).toISOString();
              }
              return point;
            })
            .filter((point: any): point is any => point !== null);
        }
      } catch (e) {
        console.warn("Failed to fetch Strava activity streams, using summary polyline fallback:", e);
      }

      if (gpxPoints.length === 0 && stravaAct.map?.summary_polyline) {
        try {
          gpxPoints = decodePolyline(stravaAct.map.summary_polyline);
        } catch (e) {
          console.warn("Failed to decode Strava polyline:", e);
        }
      }

      if (gpxPoints.length > 0) {
        gpxPoints = optimizeTrackPoints(gpxPoints);
        try {
          const gpxUrl = await uploadGpxToCloudinary(gpxPoints, docId);
          if (gpxUrl) {
            activityData.gpxUrl = gpxUrl;
          }
        } catch (cErr) {
          console.warn("Could not upload Strava track to Cloudinary:", cErr);
        }
      }

      activityData.hasGpx = gpxPoints.length > 0;

      const batch = writeBatch(db);
      const activityRef = doc(db, 'activities', docId);
      batch.set(activityRef, activityData);

      const year = parseInt(dateStr.split('-')[0], 10);
      const typeKey = normalizeActivityType(mappedType);
      
      const statsRef = doc(db, 'user_stats', `${user.uid}_${year}`);
      const statsUpdate: any = {
        userId: user.uid,
        year,
        totalDistance: increment(activityData.performance.distanceKm),
        totalElevation: increment(activityData.performance.elevationGainM),
        totalActivities: increment(1)
      };
      statsUpdate[`distribution.${typeKey}`] = increment(1);
      batch.set(statsRef, statsUpdate, { merge: true });

      if (!navigator.onLine) {
        await enqueueActivity(user.uid, 'create', docId, activityData, gpxPoints, false, false, undefined, undefined, undefined, { baseRevision: 1 });
        setImportedStravaIds(prev => new Set(prev).add(String(stravaAct.id)));
        showToast(language === 'es' ? 'Importación guardada localmente; se sincronizará al recuperar conexión.' : 'Import saved locally; it will sync when connection returns.', 'cloud_off');
        return;
      }

      try {
        let lastCommitError: any = null;
        for (let attempt = 0; attempt < 3; attempt++) {
          try {
            await batch.commit();
            lastCommitError = null;
            break;
          } catch (retryError: any) {
            lastCommitError = retryError;
            if (attempt < 2) {
              await new Promise(resolve => setTimeout(resolve, 750 * (attempt + 1)));
            }
          }
        }
        if (lastCommitError) throw lastCommitError;
      } catch (commitErr: any) {
        console.error("Batch write failed. Attempting diagnostic sequential writes...", commitErr);
        try {
          await setDoc(activityRef, activityData);
          console.log("Diagnostic: activities write SUCCESSFUL");
        } catch (actErr: any) {
          console.error("Diagnostic: activities write FAILED:", actErr);
          throw new Error(`Permisos insuficientes en actividades: ${actErr.message || actErr}`);
        }

        if (gpxPoints.length > 0) {
          try {
            const trackRef = doc(db, 'activities', docId, 'tracks', 'main');
            await setDoc(trackRef, {
              points: gpxPoints,
              userId: user.uid,
              activityId: docId,
              createdAt: new Date().toISOString(),
              totalDistance: activityData.performance.distanceKm,
              totalElevation: activityData.performance.elevationGainM
            });
            console.log("Diagnostic: tracks write SUCCESSFUL");
          } catch (trackErr: any) {
            console.error("Diagnostic: tracks write FAILED:", trackErr);
            throw new Error(`Permisos insuficientes en tracks (GPX): ${trackErr.message || trackErr}`);
          }
        }

        try {
          await setDoc(statsRef, statsUpdate, { merge: true });
          console.log("Diagnostic: user_stats write SUCCESSFUL");
        } catch (statsErr: any) {
          console.error("Diagnostic: user_stats write FAILED:", statsErr);
          throw new Error(`Permisos insuficientes en estadísticas (user_stats): ${statsErr.message || statsErr}`);
        }
        
        throw commitErr;
      }

      // The security rules require the parent activity to exist before its track.
      // Write the GPX after the activity batch has committed.
      if (gpxPoints.length > 0) {
        const trackRef = doc(db, 'activities', docId, 'tracks', 'main');
        const trackData = {
          points: gpxPoints,
          userId: user.uid,
          activityId: docId,
          createdAt: new Date().toISOString(),
          totalDistance: activityData.performance.distanceKm,
          totalElevation: activityData.performance.elevationGainM
        };
        let trackError: any = null;
        for (let attempt = 0; attempt < 3; attempt++) {
          try {
            await setDoc(trackRef, trackData);
            trackError = null;
            break;
          } catch (error: any) {
            trackError = error;
            if (attempt < 2) await new Promise(resolve => setTimeout(resolve, 750 * (attempt + 1)));
          }
        }
        if (trackError) throw trackError;
      }

      // Sync to Google Sheets
      const webhookUrl = localStorage.getItem('googleSheetsWebhookUrl') || settings?.sheetsConfig?.webhookUrl;
      if (webhookUrl) {
        try {
          const syncData = { ...activityData, id: docId, dataType: 'activity' };
          syncToGoogleSheets(webhookUrl, syncData).then(res => {
            if (!res.success) {
              console.warn("Background Google Sheets sync returned error for Strava import, queuing retry:", res.error);
              enqueueActivity(user.uid, 'create', docId, activityData, gpxPoints, true, false).catch(err => {
                console.warn("Failed to enqueue Google Sheets retry for Strava import:", err);
              });
            }
          }).catch(e => {
            console.warn("Background Google Sheets sync failed for Strava import, queuing retry:", e);
            enqueueActivity(user.uid, 'create', docId, activityData, gpxPoints, true, false).catch(err => {
              console.warn("Failed to enqueue Google Sheets retry for Strava import:", err);
            });
          });
        } catch (e: any) {
          console.warn("Failed to initiate Google Sheets sync for Strava import:", e);
          enqueueActivity(user.uid, 'create', docId, activityData, gpxPoints, true, false).catch(() => {});
        }
      }

      showToast(`Actividad "${stravaAct.name}" importada`, 'cloud_done');
      setImportedStravaIds(prev => new Set(prev).add(String(stravaAct.id)));
    } catch (err: any) {
      console.error("Error importing Strava activity:", err);
      showToast(`Error al importar actividad: ${err.message || err}`, 'error');
    } finally {
      setStravaImporting(false);
    }
  };

  const toggleStravaLinkInNotes = async () => {
    if (!user || !settings?.stravaConfig) return;
    try {
      const settingsRef = doc(db, 'settings', user.uid);
      const currentVal = settings.stravaConfig.includeLinkInNotes !== false;
      await setDoc(settingsRef, {
        stravaConfig: {
          ...settings.stravaConfig,
          includeLinkInNotes: !currentVal
        }
      }, { merge: true });
      showToast(
        language === 'es'
          ? `Enlace de Strava ${!currentVal ? 'habilitado' : 'deshabilitado'} en notas`
          : `Strava link ${!currentVal ? 'enabled' : 'disabled'} in notes`,
        'link'
      );
    } catch (e) {
      console.error("Error toggling Strava link option:", e);
    }
  };

  // Friend Activities Sync Logic
  const allCompanionsList = React.useMemo(() => {
    const map: Record<string, number> = {};
    activities.forEach(a => {
      const combined = [a.partners, a.ropePartners].filter(Boolean).join(',');
      if (combined) {
        combined.split(',').map(s => s.trim()).filter(Boolean).forEach(p => {
          map[p] = (map[p] || 0) + 1;
        });
      }
    });
    if (settings?.partnerEmailMap) {
      Object.keys(settings.partnerEmailMap).forEach(savedName => {
        if (!map[savedName] && !Object.keys(map).some(k => k.toLowerCase() === savedName.toLowerCase())) {
          map[savedName] = 0;
        }
      });
    }
    return Object.entries(map)
      .map(([name, count]) => ({ name, count }))
      .sort((a, b) => b.count - a.count);
  }, [activities, settings?.partnerEmailMap]);

  const filteredCompanionsInSettings = React.useMemo(() => {
    if (!settingsPartnerSearch.trim()) return allCompanionsList;
    const q = settingsPartnerSearch.toLowerCase().trim();
    return allCompanionsList.filter(c => c.name.toLowerCase().includes(q));
  }, [allCompanionsList, settingsPartnerSearch]);

  const handleSearchFriendActivities = async () => {
    if (!auth.currentUser) {
      showToast(
        language === 'es' 
          ? 'Debes iniciar sesión con tu cuenta de Google para sincronizar con Firebase.' 
          : 'Please sign in with Google to sync with Firebase.', 
        'error'
      );
      setFriendSyncError('AUTH_REQUIRED');
      return;
    }

    const activeEmail = auth.currentUser.email || user?.email;
    if (!activeEmail) {
      showToast(language === 'es' ? 'No se detectó tu correo de Google. Por favor, inicia sesión con Google.' : 'Google email not found. Please sign in with Google.', 'error');
      return;
    }
    setFetchingFriendActivities(true);
    setFriendSyncError(null);
    try {
      const results = await fetchFriendActivities(activeEmail, friendSearchEmail);
      setFriendActivities(results);
      setFriendActivitiesSearched(true);
      setFriendSyncError(null);
      triggerImpact('light');
      if (results.length === 0) {
        showToast(language === 'es' ? 'No se encontraron actividades con tu correo' : 'No activities found for your email', 'info');
      } else {
        showToast(
          language === 'es' ? `¡${results.length} actividad(es) de compañeros encontrada(s)!` : `¡${results.length} companion activity(ies) found!`,
          'check_circle'
        );
      }
    } catch (err: any) {
      console.error('Error fetching friend activities:', err);
      const errMsg = err?.message || 'Error';
      setFriendSyncError(errMsg);
      setFriendActivitiesSearched(true);
      if (errMsg === 'AUTH_REQUIRED') {
        showToast(
          language === 'es' 
            ? 'Inicia sesión con Google para buscar actividades compartidas' 
            : 'Sign in with Google to search shared activities', 
          'error'
        );
      } else {
        showToast(
          language === 'es' 
            ? 'Acceso restringido: no se pudieron cargar las actividades del compañero' 
            : 'Access restricted: could not load companion activities', 
          'error'
        );
      }
    } finally {
      setFetchingFriendActivities(false);
    }
  };

  const handleImportSingleFriendActivity = async (friendAct: any) => {
    if (!user || !user.uid) return;
    setImportingFriendId(friendAct.id);
    triggerImpact('light');

    try {
      const isAlready = activities.some(
        a => a.friendActivityId === friendAct.id || a.referenceUrl === `friend://${friendAct.id}`
      );
      if (isAlready) {
        showToast(
          language === 'es' ? 'Esta actividad ya está en tu diario' : 'This activity is already in your logbook',
          'warning'
        );
        setImportingFriendId(null);
        return;
      }

      // Fetch GPX track if present
      let gpxTrack = null;
      if (friendAct.hasGpx) {
        try {
          gpxTrack = await fetchActivityTrack(friendAct.id);
        } catch (e) {
          console.warn("Could not fetch GPX track for import:", e);
        }
      }

      const preparedData = prepareFriendActivityForEdit(friendAct, user, {
        partnerEmailMap: settings?.partnerEmailMap,
        gpxTrack
      });

      // Navigate to /log so user can review and edit all fields
      navigate('/log', { state: { importedFriendActivity: preparedData } });
    } catch (err: any) {
      console.error('Error preparing friend activity:', err);
      showToast(
        language === 'es' ? `Error al abrir actividad: ${err.message || err}` : `Error opening activity: ${err.message || err}`,
        'error'
      );
      setImportingFriendId(null);
    }
  };

  const handleOpenImportAllFriendsModal = () => {
    if (!user || !user.uid || friendActivities.length === 0) return;
    const unimported = friendActivities.filter(fa => 
      !activities.some(a => a.friendActivityId === fa.id || a.referenceUrl === `friend://${fa.id}`)
    );
    if (unimported.length === 0) {
      showToast(language === 'es' ? 'Todas las actividades ya están importadas en tu diario' : 'All activities are already imported to your logbook', 'info');
      return;
    }
    setUnimportedFriendsCount(unimported.length);
    setShowFriendImportConfirmModal(true);
  };

  const executeAllFriendsImport = async () => {
    if (!user || !user.uid || friendActivities.length === 0) return;
    const unimported = friendActivities.filter(fa => 
      !activities.some(a => a.friendActivityId === fa.id || a.referenceUrl === `friend://${fa.id}`)
    );
    if (unimported.length === 0) return;
    setImportingAllFriends(true);
    let count = 0;
    const webhookUrl = localStorage.getItem('googleSheetsWebhookUrl') || settings?.sheetsConfig?.webhookUrl;

    try {
      for (const act of unimported) {
        const res = await importFriendActivity(act, user, {
          partnerEmailMap: settings?.partnerEmailMap,
          existingActivities: activities
        });
        if (res?.success && webhookUrl && res.activityData) {
          const syncData = { ...res.activityData, id: res.newActivityId, dataType: 'activity' };
          syncToGoogleSheets(webhookUrl, syncData).catch(e => console.warn('Could not sync imported friend activity to Sheets:', e));
        }
        count++;
      }
      triggerImpact('heavy');
      showToast(
        language === 'es' ? `¡${count} actividades importadas a tu diario con éxito!` : `Successfully imported ${count} activities to your logbook!`,
        'cloud_done'
      );
    } catch (err: any) {
      console.error('Error importing all friend activities:', err);
      showToast(
        language === 'es' ? `Importadas ${count}, ocurrió un error: ${err.message || err}` : `Imported ${count}, error: ${err.message || err}`,
        'error'
      );
    } finally {
      setImportingAllFriends(false);
    }
  };

  const handleSavePartnerEmailInSettings = async (partnerName: string) => {
    if (!user) return;
    const cleanEmail = partnerEmailInputInSettings.trim();
    if (cleanEmail && !EMAIL_REGEX.test(cleanEmail)) {
      showToast(
        language === 'es' ? 'Introduce un correo de Google válido' : 'Please enter a valid Google email',
        'error'
      );
      return;
    }
    setSavingPartnerEmailInSettings(true);
    try {
      const res = await savePartnerEmailMapping(
        user.uid,
        partnerName,
        partnerEmailInputInSettings,
        settings,
        syncPastEmailInSettings,
        activities
      );
      const isUnlink = !partnerEmailInputInSettings.trim();
      showToast(
        language === 'es'
          ? (isUnlink
              ? `Correo desvinculado de ${partnerName}`
              : `Correo vinculado a ${partnerName}${res.updatedCount > 0 ? ` (${res.updatedCount} actividades actualizadas)` : ''}`)
          : (isUnlink
              ? `Email unlinked from ${partnerName}`
              : `Email linked to ${partnerName}${res.updatedCount > 0 ? ` (${res.updatedCount} activities updated)` : ''}`),
        'success'
      );
      setEditingPartnerEmailInSettings(null);
      setPartnerEmailInputInSettings('');
    } catch (err: any) {
      console.error('Error saving partner email in settings:', err);
      showToast(language === 'es' ? 'Error al guardar el correo' : 'Error saving email', 'error');
    } finally {
      setSavingPartnerEmailInSettings(false);
    }
  };

  const importAllStravaActivities = async () => {
    if (!user || stravaActivities.length === 0) return;
    const unimported = stravaActivities.filter(sa => !activities.some(a => a.referenceUrl === `strava://activities/${sa.id}`));
    if (unimported.length === 0) {
      showToast('No hay actividades nuevas para importar', 'info');
      return;
    }

    setStravaUnimportedCount(unimported.length);
    setShowStravaImportConfirmModal(true);
  };

  const executeAllStravaImport = async () => {
    setShowStravaImportConfirmModal(false);
    setStravaImporting(true);
    const unimported = stravaActivities.filter(sa => !activities.some(a => a.referenceUrl === `strava://activities/${sa.id}`));
    let successCount = 0;
    try {
      let token = '';
      if (settings?.stravaConfig?.accessToken) {
        try {
          token = await getValidStravaToken(settings.stravaConfig);
        } catch (e) {}
      }
      
      for (const stravaAct of unimported) {
        const mappedType = mapStravaToAppType(stravaAct.type || stravaAct.sport_type);
        const docId = doc(collection(db, 'activities')).id;
        const dateStr = stravaAct.start_date_local ? stravaAct.start_date_local.split('T')[0] : new Date().toISOString().split('T')[0];

        let town = '';
        let range = '';
        let country = '';

        const lat = stravaAct.start_latlng && stravaAct.start_latlng.length === 2 ? stravaAct.start_latlng[0] : null;
        const lng = stravaAct.start_latlng && stravaAct.start_latlng.length === 2 ? stravaAct.start_latlng[1] : null;

        if (lat !== null && lng !== null) {
          try {
            const addr = await fetchAddressFromCoords(lat, lng);
            town = addr.town;
            range = addr.range;
            country = addr.country;
            // Respect Nominatim guidelines with a 1s delay
            await new Promise(resolve => setTimeout(resolve, 1000));
          } catch (e) {
            console.warn("Failed automatic reverse geocoding during bulk import:", e);
          }
        }

        const activityData: any = {
          userId: user.uid,
          name: stravaAct.name || `Actividad de Strava ${dateStr}`,
          type: mappedType,
          status: 'Logged',
          partners: '',
          location: {
            sector: '',
            area: '',
            town: town,
            range: range,
            country: country,
            lat: lat,
            lng: lng,
          },
          technical: {
            grade: '',
            sent: '-',
            attempts: '',
            pitches: mappedType === 'Deportiva' ? 1 : null,
            pitchesLed: ''
          },
          performance: {
            distanceKm: stravaAct.distance ? parseFloat((stravaAct.distance / 1000).toFixed(2)) : 0,
            averageSpeedKmh: stravaAct.average_speed ? parseFloat((stravaAct.average_speed * 3.6).toFixed(1)) : 0,
            elevationGainM: stravaAct.total_elevation_gain ? Math.round(stravaAct.total_elevation_gain) : 0
          },
          referenceUrl: `strava://activities/${stravaAct.id}`,
          comment: (() => {
            const includeLink = settings?.stravaConfig?.includeLinkInNotes !== false;
            const stravaWebUrl = `https://www.strava.com/activities/${stravaAct.id}`;
            const description = stravaAct.description || '';
            if (includeLink) {
              return description ? `${description}\n\n${stravaWebUrl}` : stravaWebUrl;
            }
            return description || `Sincronizado desde Strava. Tipo original: ${stravaAct.type}`;
          })(),
          imageUrl: '',
          gearIds: [],
          hasGpx: false,
          date: dateStr,
          createdAt: new Date().toISOString(),
          updatedAt: new Date().toISOString()
        };

        let gpxPoints: any[] = [];
        try {
          const streamUrl = getAbsoluteApiUrl(`/api/strava/activities/${stravaAct.id}/streams`);
          const authHeaders = await getAuthHeader();
          const stravaHeaders = getStravaHeaders(settings?.stravaConfig);
          const headers: any = { ...authHeaders, ...stravaHeaders };
          if (token) headers['x-strava-token'] = token;
          const streamRes = await fetch(streamUrl, {
            headers
          });
          await syncRefreshedStravaTokens(streamRes, user.uid);
          if (streamRes.ok) {
            const streamData = await streamRes.json();
            let streamObj = streamData;
            if (Array.isArray(streamData)) {
              streamObj = {};
              for (const item of streamData) {
                if (item && item.type) {
                  streamObj[item.type] = item;
                }
              }
            }
            const latlngs = streamObj.latlng?.data || [];
            const altitudes = streamObj.altitude?.data || [];
            const times = streamObj.time?.data || [];

            const startDate = stravaAct.start_date_local ? new Date(stravaAct.start_date_local) : new Date();

            gpxPoints = latlngs.map((coords: [number, number], index: number) => {
              const pointTime = new Date(startDate.getTime() + (times[index] || 0) * 1000).toISOString();
              return {
                lat: coords[0],
                lng: coords[1],
                ele: altitudes[index] !== undefined ? altitudes[index] : undefined,
                time: pointTime
              };
            });
          }
        } catch (e) {
          console.warn("Failed to fetch Strava activity streams for bulk item, using summary polyline fallback:", e);
        }

        if (gpxPoints.length === 0 && stravaAct.map?.summary_polyline) {
          try {
            gpxPoints = decodePolyline(stravaAct.map.summary_polyline);
          } catch (e) {
            console.warn("Failed to decode Strava polyline:", e);
          }
        }

        if (gpxPoints.length > 0) {
          gpxPoints = optimizeTrackPoints(gpxPoints);
          try {
            const gpxUrl = await uploadGpxToCloudinary(gpxPoints, docId);
            if (gpxUrl) {
              activityData.gpxUrl = gpxUrl;
            }
          } catch (cErr) {
            console.warn("Could not upload bulk Strava track to Cloudinary:", cErr);
          }
        }

        activityData.hasGpx = gpxPoints.length > 0;

        const batch = writeBatch(db);
        const activityRef = doc(db, 'activities', docId);
        batch.set(activityRef, activityData);

        if (gpxPoints.length > 0) {
          const trackRef = doc(db, 'activities', docId, 'tracks', 'main');
          batch.set(trackRef, {
          points: gpxPoints,
          userId: user.uid,
          activityId: docId,
          createdAt: new Date().toISOString(),
          totalDistance: activityData.performance.distanceKm,
          totalElevation: activityData.performance.elevationGainM
        });
        }

        const year = parseInt(dateStr.split('-')[0], 10);
        const typeKey = normalizeActivityType(mappedType);
        
        const statsRef = doc(db, 'user_stats', `${user.uid}_${year}`);
        const statsUpdate: any = {
          userId: user.uid,
          year,
          totalDistance: increment(activityData.performance.distanceKm),
          totalElevation: increment(activityData.performance.elevationGainM),
          totalActivities: increment(1)
        };
        statsUpdate[`distribution.${typeKey}`] = increment(1);
        batch.set(statsRef, statsUpdate, { merge: true });

        try {
          await batch.commit();
        } catch (commitErr: any) {
          console.error("Batch write failed in bulk import. Attempting diagnostic sequential writes...", commitErr);
          try {
            await setDoc(activityRef, activityData);
          } catch (actErr: any) {
            throw new Error(`Permisos insuficientes en actividades: ${actErr.message || actErr}`);
          }

          if (gpxPoints.length > 0) {
            try {
              const trackRef = doc(db, 'activities', docId, 'tracks', 'main');
              await setDoc(trackRef, { points: gpxPoints });
            } catch (trackErr: any) {
              throw new Error(`Permisos insuficientes en tracks (GPX): ${trackErr.message || trackErr}`);
            }
          }

          try {
            await setDoc(statsRef, statsUpdate, { merge: true });
          } catch (statsErr: any) {
            throw new Error(`Permisos insuficientes en estadísticas (user_stats): ${statsErr.message || statsErr}`);
          }
          
          throw commitErr;
        }

        // Sync to Google Sheets
        const webhookUrl = localStorage.getItem('googleSheetsWebhookUrl') || settings?.sheetsConfig?.webhookUrl;
        if (webhookUrl) {
          try {
            const syncData = { ...activityData, id: docId, dataType: 'activity' };
            syncToGoogleSheets(webhookUrl, syncData).catch(e => {
              console.warn("Failed to sync imported Strava activity to Sheets:", e);
              enqueueActivity(user.uid, 'create', docId, activityData, gpxPoints, true, false).catch(() => {});
            });
          } catch (e) {
            enqueueActivity(user.uid, 'create', docId, activityData, gpxPoints, true, false).catch(() => {});
          }
        }

        successCount++;
      }

      showToast(`¡Importadas ${successCount} actividades con éxito!`, 'cloud_done');
      setImportedStravaIds(prev => {
        const next = new Set(prev);
        unimported.forEach(sa => next.add(String(sa.id)));
        return next;
      });
      loadStravaActivities();
    } catch (err: any) {
      console.error("Error bulk importing Strava activities:", err);
      showToast(`Error al importar actividades: ${err.message || err}`, 'error');
    } finally {
      setStravaImporting(false);
    }
  };

  const startPollingStravaTokens = (userId: string) => {
    console.log("Starting polling for Strava authorization tokens for user:", userId);
    if (stravaPollIntervalRef.current) {
      clearInterval(stravaPollIntervalRef.current);
    }
    
    let attempts = 0;
    const maxAttempts = 150; // 150 * 2s = 5 minutes timeout
    
    stravaPollIntervalRef.current = setInterval(async () => {
      attempts++;
      if (attempts > maxAttempts) {
        console.log("Strava token polling timed out after 5 minutes.");
        if (stravaPollIntervalRef.current) {
          clearInterval(stravaPollIntervalRef.current);
          stravaPollIntervalRef.current = null;
        }
        return;
      }
      
      try {
        const urlsToTry = new Set<string>();
        urlsToTry.add(`/api/auth/strava/poll/${userId}`);
        
        const officialPublic = 'https://ais-pre-h6tfc53dsnxj4nqcunv7bb-486663420920.europe-west2.run.app';
        urlsToTry.add(`${officialPublic}/api/auth/strava/poll/${userId}`);
        
        if (typeof window !== 'undefined' && window.location.origin.includes('ais-dev-')) {
          const preUrl = window.location.origin.replace('ais-dev-', 'ais-pre-');
          urlsToTry.add(`${preUrl}/api/auth/strava/poll/${userId}`);
        }
        
        const configuredBackend = getBackendUrl(settings);
        if (configuredBackend) {
          urlsToTry.add(`${configuredBackend}/api/auth/strava/poll/${userId}`);
        }

        for (const pollUrl of urlsToTry) {
          try {
            const response = await fetchWithAuth(pollUrl, {
              headers: { 'Accept': 'application/json' }
            });
            if (response.ok) {
              const data = await response.json().catch(() => null);
              if (data && data.success && (data.connected || data.tokens)) {
                console.log("Polling success: Strava connection verified from", pollUrl);
                if (stravaPollIntervalRef.current) {
                  clearInterval(stravaPollIntervalRef.current);
                  stravaPollIntervalRef.current = null;
                }
                
                const settingsRef = doc(db, 'settings', userId);
                const encAccess = data.encryptedAccessToken || data.tokens?.encryptedAccessToken || settings?.stravaConfig?.encryptedAccessToken || null;
                const encRefresh = data.encryptedRefreshToken || data.tokens?.encryptedRefreshToken || settings?.stravaConfig?.encryptedRefreshToken || null;
                const plainAccess = data.tokens?.accessToken || null;
                const plainRefresh = data.tokens?.refreshToken || null;

                const newStravaConfig: any = {
                  status: 'connected',
                  connected: true,
                  athleteName: data.athleteName || data.tokens?.athleteName || settings?.stravaConfig?.athleteName || null,
                  athleteId: data.athleteId || data.tokens?.athleteId || settings?.stravaConfig?.athleteId || null,
                  expiresAt: data.expiresAt || data.tokens?.expiresAt || null,
                  connectedAt: new Date().toISOString()
                };
                if (encAccess) newStravaConfig.encryptedAccessToken = encAccess;
                if (encRefresh) newStravaConfig.encryptedRefreshToken = encRefresh;
                if (plainAccess) newStravaConfig.accessToken = plainAccess;
                if (plainRefresh) newStravaConfig.refreshToken = plainRefresh;
                if (data.tokens?.customClientId || settings?.stravaConfig?.customClientId || settings?.stravaCustomClientId) {
                  newStravaConfig.customClientId = data.tokens?.customClientId || settings?.stravaConfig?.customClientId || settings?.stravaCustomClientId;
                }
                if (data.tokens?.customClientSecret || settings?.stravaConfig?.customClientSecret || settings?.stravaCustomClientSecret) {
                  newStravaConfig.customClientSecret = data.tokens?.customClientSecret || settings?.stravaConfig?.customClientSecret || settings?.stravaCustomClientSecret;
                }

                await setDoc(settingsRef, {
                  stravaConfig: newStravaConfig
                }, { merge: true });
                
                if (stravaWindowRef.current && !stravaWindowRef.current.closed) {
                  try {
                    stravaWindowRef.current.close();
                    stravaWindowRef.current = null;
                  } catch (e) {
                    console.error("Error closing Strava popup window on poll success:", e);
                  }
                }
                showToast(language === 'es' ? '¡Conectado a Strava con éxito!' : 'Connected to Strava successfully!', 'sports_score');
                setLocalDisconnected(false);
                setStravaAttempted(false);
                window.dispatchEvent(new CustomEvent('strava-connected-natively'));
                loadStravaActivities(newStravaConfig);
                break;
              }
            }
          } catch (_) {
            // Ignore single url failure and check next candidate URL
          }
        }
      } catch (err) {
        console.warn("Strava token poll attempt notice:", err);
      }
    }, 2000);
  };

  const handleConnectStrava = async () => {
    if (!user) return;
    try {
      window.dispatchEvent(new CustomEvent('strava-connect-clicked'));

      const authHeaders = await getAuthHeader();
      const targetUrl = getAbsoluteApiUrl('/api/auth/strava/url');
      console.log("Fetching secure Strava OAuth URL from backend:", targetUrl);

      const response = await fetchStravaUrlWithRetry(targetUrl, {
        headers: {
          ...authHeaders,
          'Accept': 'application/json'
        }
      });
      if (!response.ok) {
        const errData = await response.json().catch(() => ({ error: 'Server error' }));
        throw new Error(errData.error || `HTTP ${response.status}: ${language === 'es' ? 'Fallo al obtener URL de Strava del servidor.' : 'Failed to fetch Strava URL from server.'}`);
      }

      const data = await response.json();
      if (!data.url) {
        throw new Error(language === 'es' ? 'La respuesta del servidor no contiene una URL de autorización.' : 'Server response is missing authorization URL.');
      }
      const oauthUrl = data.url;

      if (Capacitor.isNativePlatform()) {
        // En plataformas nativas (móvil APK), abrimos la URL en el navegador del sistema para loguearse seguros.
        let finishedListener: any = null;
        try {
          finishedListener = await Browser.addListener('browserFinished', () => {
            console.log("Browser finished event triggered (user closed tab or system closed it).");
            if (finishedListener) {
              finishedListener.remove();
            }
          });
        } catch (e) {
          console.error("Error registering browserFinished listener:", e);
        }

        const handleCloseOnConnect = async () => {
          console.log("strava-connected-natively custom event received. Closing Browser Chrome Tab.");
          try {
            await Browser.close();
          } catch (browserCloseError) {
            console.error("Error closing Browser:", browserCloseError);
          }
          if (finishedListener) {
            try {
              finishedListener.remove();
            } catch (e) {}
          }
          window.removeEventListener('strava-connected-natively', handleCloseOnConnect);
        };

        window.addEventListener('strava-connected-natively', handleCloseOnConnect);

        try {
          await Browser.open({ url: oauthUrl, windowName: '_system' });
        } catch (bErr) {
          console.warn("Browser.open failed on native platform, using fallback window.open:", bErr);
          window.open(oauthUrl, '_system');
        }
        showToast(language === 'es' ? 'Abriendo Strava para conectar...' : 'Opening Strava to connect...', 'link');
      } else {
        const authWindow = window.open(
          oauthUrl,
          '_blank',
          'width=600,height=700'
        );

        window.dispatchEvent(new CustomEvent('strava-popup-opened', { detail: oauthUrl }));

        if (authWindow) {
          stravaWindowRef.current = authWindow;
        } else {
          showToast(
            language === 'es'
              ? 'Por favor, permite las ventanas emergentes en este sitio para conectar tu cuenta de Strava.'
              : 'Please allow pop-ups on this site to connect your Strava account.',
            'warning'
          );
        }
      }

      // Start real-time polling to consume the tokens as soon as the OAuth flow completes
      startPollingStravaTokens(user.uid);
    } catch (err: any) {
      console.error("Error connecting with Strava:", err);
      
      // Save directly into the Deep Link Diagnostics log list
      try {
        let suggestedSolution = '';
        if (!backendUrl) {
          suggestedSolution = language === 'es' 
            ? 'Por favor, configura la URL de tu Servidor en el panel de control de Diagnóstico abajo.' 
            : 'Please configure your Server URL in the Diagnostics control panel below.';
        } else if (backendUrl.includes('ais-dev')) {
          suggestedSolution = language === 'es'
            ? 'Causa de Fallo Común en Móviles: El entorno "ais-dev" está protegido por autenticación Google Cloud. Las peticiones desde el emulador o APK móvil físico son bloqueadas por CORS. SOLUCIÓN: \n1) Configura tus "Credenciales de Strava Personalizadas" abajo en el cuadro naranja y haz clic en "Guardar Cambios". Esto genera el link localmente de forma instantánea sin hacer peticiones bloqueadas por CORS, o \n2) Configura la URL pública de Vista Previa (ais-pre-*) de AI Studio.'
            : 'Common Mobile APK Failure: The sandbox development container "ais-dev-*" is protected by Google Identity. Fetch calls from physical device / emulator do not carry Google login sessions and are blocked by CORS. SOLUTION: \n1) Fill out the "Custom Strava Credentials" below in the orange card and press "Save Changes". This generates the link on-device and bypasses fetch entirely, or \n2) Configure the public shared Preview Url (ais-pre-*) in Server Diagnostics.';
        } else {
          suggestedSolution = language === 'es'
            ? 'Verifica si la instancia de Cloud Run se encuentra activa, que configure CORS permisivo y que responda correctamente.'
            : 'Verify if the Cloud Run instance is currently active, has loose CORS headers enabled, and responds correctly.';
        }

        const errLogs = JSON.parse(localStorage.getItem('app_deep_link_logs') || '[]');
        errLogs.unshift({
          id: Date.now().toString(),
          timestamp: new Date().toISOString(),
          originalUrl: 'Direct Client-Side URL Generation Failed',
          decodedUrl: 'Direct Client-Side URL Generation Failed',
          parsedParams: {
            step: 'oauth_generation_error',
            error: err.message || String(err),
            errorMessage: err.message || String(err),
            errorName: err.name || 'TypeError',
            errorStack: err.stack || 'No JS stack available',
            deviceOnline: String(navigator.onLine),
            suggestedSolution
          },
          isGpx: false,
          status: 'api_error',
          userAgent: navigator.userAgent
        });
        localStorage.setItem('app_deep_link_logs', JSON.stringify(errLogs));
        window.dispatchEvent(new CustomEvent('deep-link-log-updated'));
      } catch (logErr) {
        console.error("Failed writing diagnostic log:", logErr);
      }

      const isFailedToFetch = err.message && String(err.message).toLowerCase().includes('failed to fetch');
      let translatedMsg = language === 'es'
        ? 'No se pudo iniciar la conexión. Revisa los detalles del error abajo en Diagnóstico de Enlaces.'
        : 'Failed to initiate connection. Check the details in Deep Link Diagnostics below.';
      
      if (isFailedToFetch) {
        if (!backendUrl) {
          translatedMsg = language === 'es'
            ? 'Error de conexión: No has configurado la URL del Servidor. Agrégala abajo en la sección de URL del Servidor.'
            : 'Connection error: Backend URL not configured. Fill it out below under Server URL section.';
        } else if (backendUrl.includes('ais-dev')) {
          translatedMsg = language === 'es'
            ? 'CORS Bloqueado por Google en URL "ais-dev" (entorno protegido). Agranda / activa tus "Credenciales de Strava Personalizadas" abajo para conectar directamente y saltarte esta consulta.'
            : 'Google Auth Blocked CORS on "ais-dev" (protected sandbox). Supply your "Custom Strava Credentials" below to connect directly.';
        } else {
          translatedMsg = language === 'es'
            ? `Error ("Failed to fetch"): No se pudo conectar a ${backendUrl}. Asegúrate de que tengas internet y use HTTPS.`
            : `Error ("Failed to fetch"): Failed to reach ${backendUrl}. Ensure you have internet and it uses HTTPS.`;
        }
      }
      showToast(translatedMsg, 'error');
    }
  };

  const handleDisconnectStrava = () => {
    setShowStravaDisconnectModal(true);
  };

  const executeDisconnectStrava = async () => {
    setShowStravaDisconnectModal(false);
    if (!user) return;
    try {
      setLocalDisconnected(true);
      setStravaActivities([]);

      // Call backend to revoke Strava token and delete server credentials
      try {
        const authHeaders = await getAuthHeader();
        await fetch(getAbsoluteApiUrl('/api/auth/strava/disconnect'), {
          method: 'POST',
          headers: { ...authHeaders }
        });
      } catch (backendErr) {
        console.warn("Backend Strava disconnect notice:", backendErr);
      }
      
      const settingsRef = doc(db, 'settings', user.uid);
      try {
        // Use updateDoc which is specifically designed to delete fields in active documents
        await updateDoc(settingsRef, {
          stravaConfig: deleteField()
        });
      } catch (e) {
        console.warn("updateDoc failed, falling back to setDoc with merge:", e);
        await setDoc(settingsRef, {
          stravaConfig: deleteField()
        }, { merge: true });
      }
      
      showToast(language === 'es' ? 'Cuenta de Strava desconectada' : 'Strava account disconnected', 'link_off');
    } catch (err) {
      console.error("Error disconnecting Strava:", err);
      setLocalDisconnected(false);
      showToast('Error al desconectar Strava', 'error');
    }
  };







  useEffect(() => {
    if (!user) return;
    const urlParams = new URLSearchParams(window.location.search);
    const accessToken = urlParams.get('accessToken');
    const refreshToken = urlParams.get('refreshToken');
    const expiresAt = urlParams.get('expiresAt');
    const athleteId = urlParams.get('athleteId');
    const athleteName = urlParams.get('athleteName');
    const customClientId = urlParams.get('customClientId');
    const customClientSecret = urlParams.get('customClientSecret');

    if (accessToken && refreshToken && expiresAt) {
      const syncUrlTokens = async () => {
        try {
          const settingsRef = doc(db, 'settings', user.uid);
          const stravaData = {
            accessToken,
            refreshToken,
            expiresAt: parseInt(expiresAt, 10) || Number(expiresAt),
            athleteId: athleteId || null,
            athleteName: athleteName || null,
            customClientId: customClientId || settings?.stravaConfig?.customClientId || settings?.stravaCustomClientId || null,
            customClientSecret: customClientSecret || settings?.stravaConfig?.customClientSecret || settings?.stravaCustomClientSecret || null,
            connectedAt: new Date().toISOString()
          };
          await setDoc(settingsRef, {
            stravaConfig: stravaData
          }, { merge: true });
          
          if (window.history && window.history.replaceState) {
            window.history.replaceState({}, document.title, window.location.pathname);
          }
          showToast(language === 'es' ? '¡Conectado a Strava con éxito!' : 'Connected to Strava successfully!', 'sports_score');
          setLocalDisconnected(false);
          setStravaAttempted(false);
          loadStravaActivities(stravaData);

          // If this page was loaded in a popup window, notify parent opener and close window
          if (window.opener) {
            try {
              window.opener.postMessage({ type: 'STRAVA_AUTH_SUCCESS', tokens: stravaData }, '*');
              setTimeout(() => {
                try { window.close(); } catch(e){}
              }, 600);
            } catch(e) {}
          }
        } catch (e) {
          console.error("Error saving Strava tokens from URL params:", e);
        }
      };
      syncUrlTokens();
    }
  }, [user, language]);

  useEffect(() => {
    const handleMessage = async (event: MessageEvent) => {
      const origin = event.origin;
      if (!origin.endsWith('.run.app') && !origin.includes('localhost') && !origin.includes('127.0.0.1')) {
        return;
      }
      
      // Dispatch raw message to debugger
      if (event.data && event.data.type && (event.data.type.startsWith('STRAVA_') || event.data.type.startsWith('TEST_POPUP_'))) {
        window.dispatchEvent(new CustomEvent('strava-raw-message', { detail: event.data }));
      }

      if (event.data?.type === 'STRAVA_AUTH_SUCCESS') {
        if (user) {
          try {
            const settingsRef = doc(db, 'settings', user.uid);
            if (event.data?.tokens) {
              const { accessToken, refreshToken, expiresAt, athleteId, athleteName, customClientId, customClientSecret } = event.data.tokens;
              await setDoc(settingsRef, {
                stravaConfig: {
                  accessToken,
                  refreshToken,
                  expiresAt,
                  athleteId,
                  athleteName,
                  status: 'connected',
                  connected: true,
                  customClientId: customClientId || settings?.stravaConfig?.customClientId || settings?.stravaCustomClientId || null,
                  customClientSecret: customClientSecret || settings?.stravaConfig?.customClientSecret || settings?.stravaCustomClientSecret || null,
                  connectedAt: new Date().toISOString()
                }
              }, { merge: true });
            } else {
              await setDoc(settingsRef, {
                stravaConfig: {
                  status: 'connected',
                  connected: true,
                  athleteName: event.data?.athleteName || settings?.stravaConfig?.athleteName || null,
                  athleteId: event.data?.athleteId || settings?.stravaConfig?.athleteId || null,
                  expiresAt: event.data?.expiresAt || null,
                  connectedAt: new Date().toISOString()
                }
              }, { merge: true });
            }

            if (stravaWindowRef.current && !stravaWindowRef.current.closed) {
              try {
                stravaWindowRef.current.close();
                stravaWindowRef.current = null;
              } catch (e) {
                console.error("Error closing Strava popup window on message success:", e);
              }
            }
            showToast(language === 'es' ? '¡Conectado a Strava con éxito!' : 'Connected to Strava successfully!', 'sports_score');
            setLocalDisconnected(false);
            setStravaAttempted(false);
            window.dispatchEvent(new CustomEvent('strava-connected-natively'));
            loadStravaActivities(event.data?.tokens || undefined);
          } catch (err) {
            console.error("Error saving Strava config:", err);
            showToast(language === 'es' ? 'Error al guardar configuración de Strava' : 'Error saving Strava configuration', 'error');
          }
        }

      } else if (event.data?.type === 'STRAVA_AUTH_ERROR') {
        showToast(`Error al conectar Strava: ${event.data.error || 'Desconocido'}`, 'error');
      }
    };

    // Also listen to BroadcastChannel
    let bc: BroadcastChannel | null = null;
    try {
      if (typeof BroadcastChannel !== 'undefined') {
        bc = new BroadcastChannel('strava_oauth_channel');
        bc.onmessage = (event) => {
          if (event.data && event.data.type) {
            handleMessage(new MessageEvent('message', { data: event.data, origin: window.location.origin }));
          }
        };
      }
    } catch (_) {}

    // Also listen to localStorage sync events
    const handleStorage = (e: StorageEvent) => {
      if (e.key === 'strava_oauth_sync' && e.newValue) {
        try {
          const parsed = JSON.parse(e.newValue);
          if (parsed && parsed.type) {
            handleMessage(new MessageEvent('message', { data: parsed, origin: window.location.origin }));
          }
        } catch (_) {}
      }
    };

    window.addEventListener('message', handleMessage);
    window.addEventListener('storage', handleStorage);
    return () => {
      window.removeEventListener('message', handleMessage);
      window.removeEventListener('storage', handleStorage);
      if (bc) {
        try { bc.close(); } catch (_) {}
      }
    };
  }, [user, settings, language]);

  useEffect(() => {
    if (!activitiesLoading) {
      const hasConfig = Boolean(
        settings?.stravaConfig &&
        (
          settings.stravaConfig.accessToken ||
          settings.stravaConfig.encryptedAccessToken ||
          settings.stravaConfig.status === 'connected' ||
          settings.stravaConfig.connected === true ||
          settings.stravaConfig.athleteId ||
          settings.stravaConfig.athleteName
        )
      );
      if (hasConfig) {
        setLocalDisconnected(false);
      }
    }
  }, [settings, activitiesLoading]);

  useEffect(() => {
    const syncServerStravaTokensIfMissing = async () => {
      if (!user || localDisconnected || !isStravaConnected) return;
      const cfg = settings?.stravaConfig;
      if (!cfg?.encryptedAccessToken && !cfg?.accessToken) {
        try {
          const res = await fetchWithAuth(getAbsoluteApiUrl('/api/auth/strava/credentials'));
          if (res.ok) {
            const data = await res.json();
            if (data.success && data.connected && data.encryptedAccessToken) {
              const settingsRef = doc(db, 'settings', user.uid);
              await setDoc(settingsRef, {
                stravaConfig: {
                  status: 'connected',
                  connected: true,
                  athleteName: data.athleteName || cfg?.athleteName || null,
                  athleteId: data.athleteId || cfg?.athleteId || null,
                  expiresAt: data.expiresAt || cfg?.expiresAt || null,
                  encryptedAccessToken: data.encryptedAccessToken,
                  encryptedRefreshToken: data.encryptedRefreshToken || null,
                  updatedAt: new Date().toISOString()
                }
              }, { merge: true });
            }
          }
        } catch (err) {
          console.warn('[Settings] Notice: Strava credentials sync from vault skipped:', err);
        }
      }
    };
    syncServerStravaTokensIfMissing();
  }, [user, settings, isStravaConnected, localDisconnected]);

  useEffect(() => {
    if (!localDisconnected && isStravaConnected && stravaActivities.length === 0 && !fetchingStrava && !stravaAttempted) {
      loadStravaActivities();
    }
  }, [settings, localDisconnected, isStravaConnected, stravaActivities.length, fetchingStrava, stravaAttempted]);

  useEffect(() => {
    if (isCorosConnected && corosActivities.length === 0 && !fetchingCoros && !corosAttempted) {
      loadCorosActivities();
    }
  }, [isCorosConnected, corosActivities.length, fetchingCoros, corosAttempted]);

  useEffect(() => {
    if (!user) {
      setIntervalsServerConfigured(false);
      return;
    }
    let cancelled = false;
    const checkIntervalsVaultStatus = async () => {
      try {
        const authHeaders = await getAuthHeader();
        const res = await fetch(getAbsoluteApiUrl('/api/intervals/status'), {
          headers: { ...authHeaders, Accept: 'application/json' }
        });
        if (!res.ok || cancelled) return;
        const data = await res.json().catch(() => ({}));
        if (cancelled) return;
        setIntervalsServerConfigured(Boolean(data?.connected));
        if (data?.athleteId && data.athleteId !== '0') {
          setIntervalsAthleteId(prev => prev || String(data.athleteId));
        }
      } catch {
        // Non-fatal: falls back to Firestore settings.intervalsConfig metadata
      }
    };
    checkIntervalsVaultStatus();
    return () => { cancelled = true; };
  }, [user]);

  useEffect(() => {
    if (isIntervalsConnected && intervalsActivities.length === 0 && !fetchingIntervals && !intervalsAttempted) {
      loadIntervalsActivities();
    }
  }, [isIntervalsConnected, intervalsActivities.length, fetchingIntervals, intervalsAttempted]);

  // Ensure hardware/gesture back buttons always close open modals instead of navigating away
  useModalBackHandler(showHealthConnectGpxModal, () => setShowHealthConnectGpxModal(false), { id: 'settings-health-gpx-modal' });
  useModalBackHandler(deletingCustomType !== null, () => setDeletingCustomType(null), { id: 'settings-delete-type-modal' });
  useModalBackHandler(editingCustomType !== null, () => setEditingCustomType(null), { id: 'settings-edit-type-modal' });
  useModalBackHandler(showDeleteAllModal, () => setShowDeleteAllModal(false), { id: 'settings-delete-all-modal' });
  useModalBackHandler(showCloudinaryInfo, () => setShowCloudinaryInfo(false), { id: 'settings-cloudinary-info' });
  useModalBackHandler(showStravaDisconnectModal, () => setShowStravaDisconnectModal(false), { id: 'settings-strava-disconnect' });
  useModalBackHandler(showGarminDisconnectModal, () => setShowGarminDisconnectModal(false), { id: 'settings-garmin-disconnect' });
  useModalBackHandler(showCorosDisconnectModal, () => setShowCorosDisconnectModal(false), { id: 'settings-coros-disconnect' });
  useModalBackHandler(showIntervalsDisconnectModal, () => setShowIntervalsDisconnectModal(false), { id: 'settings-intervals-disconnect' });
  useModalBackHandler(showIntervalsTutorialModal, () => setShowIntervalsTutorialModal(false), { id: 'settings-intervals-tutorial' });
  useModalBackHandler(showStravaImportConfirmModal, () => setShowStravaImportConfirmModal(false), { id: 'settings-strava-import' });
  useModalBackHandler(showStravaDebugModal, () => setShowStravaDebugModal(false), { id: 'settings-strava-debug' });
  useModalBackHandler(showGarminDebugModal, () => setShowGarminDebugModal(false), { id: 'settings-garmin-debug' });
  useModalBackHandler(showCorosDebugModal, () => setShowCorosDebugModal(false), { id: 'settings-coros-debug' });
  useModalBackHandler(infoModal !== null, () => setInfoModal(null), { id: 'settings-info-modal' });


  useEffect(() => {
    const handleNativeConnection = () => {
      if (stravaWindowRef.current && !stravaWindowRef.current.closed) {
        try {
          stravaWindowRef.current.close();
          stravaWindowRef.current = null;
        } catch (e) {}
      }
      showToast(language === 'es' ? '¡Conectado a Strava con éxito!' : 'Strava successfully connected!', 'sports_score');
      setLocalDisconnected(false);
      setStravaAttempted(false);
      setTimeout(() => {
        loadStravaActivities();
      }, 1000);
    };

    const handleMessage = (event: MessageEvent) => {
      if (event.data?.type === 'STRAVA_AUTH_SUCCESS') {
        handleNativeConnection();
      } else if (event.data?.type === 'STRAVA_AUTH_ERROR') {
        showToast(language === 'es' ? `Fallo en la conexión: ${event.data.error}` : `Connection failed: ${event.data.error}`, 'error');
      } else if (event.data?.type === 'COROS_AUTH_SUCCESS') {
        handleCorosAuthSuccessRef.current(event.data?.tokens);
      } else if (event.data?.type === 'COROS_AUTH_ERROR') {
        showToast(language === 'es' ? `Fallo en la conexión COROS: ${event.data.error}` : `COROS connection failed: ${event.data.error}`, 'error');
      }
    };

    // BroadcastChannel for cross-tab or popup communication
    let bc: BroadcastChannel | null = null;
    let corosBc: BroadcastChannel | null = null;
    try {
      if (typeof BroadcastChannel !== 'undefined') {
        bc = new BroadcastChannel('strava_oauth_channel');
        bc.onmessage = (event) => {
          if (event.data?.type === 'STRAVA_AUTH_SUCCESS') {
            handleNativeConnection();
          } else if (event.data?.type === 'STRAVA_AUTH_ERROR') {
            showToast(language === 'es' ? `Fallo en la conexión: ${event.data.error}` : `Connection failed: ${event.data.error}`, 'error');
          }
        };

        corosBc = new BroadcastChannel('coros_oauth_channel');
        corosBc.onmessage = (event) => {
          if (event.data?.type === 'COROS_AUTH_SUCCESS') {
            handleCorosAuthSuccessRef.current(event.data?.tokens);
          } else if (event.data?.type === 'COROS_AUTH_ERROR') {
            showToast(language === 'es' ? `Fallo en la conexión COROS: ${event.data.error}` : `COROS connection failed: ${event.data.error}`, 'error');
          }
        };
      }
    } catch (_) {}

    // Storage event listener for same-origin tabs
    const handleStorageEvent = (e: StorageEvent) => {
      if (e.key === 'strava_oauth_sync' && e.newValue) {
        try {
          const parsed = JSON.parse(e.newValue);
          if (parsed.type === 'STRAVA_AUTH_SUCCESS') {
            handleNativeConnection();
          }
        } catch (_) {}
      }
    };

    window.addEventListener('message', handleMessage);
    window.addEventListener('storage', handleStorageEvent);
    window.addEventListener('strava-connected-natively', handleNativeConnection);
    return () => {
      window.removeEventListener('message', handleMessage);
      window.removeEventListener('storage', handleStorageEvent);
      window.removeEventListener('strava-connected-natively', handleNativeConnection);
      if (bc) {
        try { bc.close(); } catch (_) {}
      }
      if (corosBc) {
        try { corosBc.close(); } catch (_) {}
      }
    };
  }, [language]);

  const saveCustomStravaApiCredentials = async () => {
    if (!user) return;
    setIsSavingCustomApi(true);
    try {
      const settingsRef = doc(db, 'settings', user.uid);
      await setDoc(settingsRef, {
        stravaCustomClientId: customClientIdInput,
        stravaCustomClientSecret: customClientSecretInput
      }, { merge: true });
      showToast(language === 'es' ? 'Credenciales de Strava guardadas con éxito' : 'Strava credentials saved successfully', 'save');
    } catch (err) {
      console.error("Error saving custom Strava credentials:", err);
      showToast(language === 'es' ? 'Error al guardar credenciales' : 'Error saving credentials', 'error');
    } finally {
      setIsSavingCustomApi(false);
    }
  };

  const clearCustomStravaApiCredentials = async () => {
    if (!user) return;
    setIsSavingCustomApi(true);
    try {
      const settingsRef = doc(db, 'settings', user.uid);
      await setDoc(settingsRef, {
        stravaCustomClientId: deleteField(),
        stravaCustomClientSecret: deleteField()
      }, { merge: true });
      setCustomClientIdInput('');
      setCustomClientSecretInput('');
      showToast(language === 'es' ? 'Credenciales de Strava eliminadas' : 'Strava credentials cleared', 'delete');
    } catch (err) {
      console.error("Error clearing custom Strava credentials:", err);
      showToast(language === 'es' ? 'Error al eliminar credenciales' : 'Error clearing credentials', 'error');
    } finally {
      setIsSavingCustomApi(false);
    }
  };

  useEffect(() => {
    if (settings) {
      if (settings.stravaCustomClientId !== undefined) {
        setCustomClientIdInput(settings.stravaCustomClientId || '');
      }
      if (settings.stravaCustomClientSecret !== undefined) {
        setCustomClientSecretInput(settings.stravaCustomClientSecret || '');
      }
    }
  }, [settings]);

  useEffect(() => {
    const handleDeepLinkUpdate = () => {
      let saved = localStorage.getItem('strava_backend_url');
      if (saved && saved.includes('onrender.com')) {
        saved = null;
        localStorage.removeItem('strava_backend_url');
      }
      if (saved) {
        setBackendUrlState(saved);
        console.log("Settings.tsx dynamically picked up updated backend URL from event:", saved);
      } else {
        setBackendUrlState(window.location.origin);
      }
    };
    window.addEventListener('deep-link-log-updated', handleDeepLinkUpdate);
    window.addEventListener('strava-connected-natively', handleDeepLinkUpdate);
    return () => {
      window.removeEventListener('deep-link-log-updated', handleDeepLinkUpdate);
      window.removeEventListener('strava-connected-natively', handleDeepLinkUpdate);
    };
  }, []);

  useEffect(() => {
    if (!user) return;
    
    const syncBackendUrl = async () => {
      try {
        const { Capacitor } = await import('@capacitor/core');
        const isNative = Capacitor.isNativePlatform();
        const currentOrigin = window.location.origin;

        if (isNative) {
          // On mobile: auto-load from Firestore if localStorage is empty or is set to incorrect localhost
          const savedUrl = localStorage.getItem('strava_backend_url');
          const isInvalidLocalhost = !savedUrl || savedUrl.includes('localhost') || savedUrl.includes('127.0.0.1');
          
          if (isInvalidLocalhost) {
            const fallbackUrl = settings?.lastDetectedBackendUrl || 'https://ais-pre-h6tfc53dsnxj4nqcunv7bb-486663420920.europe-west2.run.app';
            localStorage.setItem('strava_backend_url', fallbackUrl);
            setBackendUrlState(fallbackUrl);
          }
        } else {
          // On Web: publish our origin to Firestore securely if it is a real run.app/hosted URL
          if (currentOrigin && currentOrigin.startsWith('http') && !currentOrigin.includes('localhost') && !currentOrigin.includes('127.0.0.1')) {
            let backendToPublish = currentOrigin;
            if (backendToPublish.includes('ais-dev-')) {
              backendToPublish = backendToPublish.replace('ais-dev-', 'ais-pre-');
            }
            if (settings?.lastDetectedBackendUrl !== backendToPublish) {
              const settingsRef = doc(db, 'settings', user.uid);
              await setDoc(settingsRef, {
                lastDetectedBackendUrl: backendToPublish
              }, { merge: true });
            }
          }
        }
      } catch (err) {
        console.warn("Error running syncBackendUrl:", err);
      }
    };

    syncBackendUrl();
  }, [user, settings]);

  const showToast = (text: string, iconOrType: string = 'check_circle', explicitType?: 'success' | 'error' | 'warning' | 'info') => {
    let icon = iconOrType;
    let type: 'success' | 'error' | 'warning' | 'info' = explicitType || 'success';

    if (
      iconOrType === 'success' || 
      iconOrType === 'check_circle' || 
      iconOrType === 'cloud_done' || 
      iconOrType === 'save' || 
      iconOrType === 'sports_score' || 
      iconOrType === 'add_circle' ||
      iconOrType === 'done' ||
      iconOrType === 'check'
    ) {
      type = explicitType || 'success';
      icon = (iconOrType === 'success') ? 'check_circle' : iconOrType;
    } else if (
      iconOrType === 'error' || 
      iconOrType === 'delete' || 
      iconOrType === 'link_off' ||
      iconOrType === 'cancel' ||
      iconOrType === 'dangerous'
    ) {
      type = explicitType || 'error';
      icon = (iconOrType === 'error') ? 'error' : iconOrType;
    } else if (iconOrType === 'warning') {
      type = explicitType || 'warning';
      icon = 'warning';
    } else if (
      iconOrType === 'info' || 
      iconOrType === 'sync' || 
      iconOrType === 'table_view' || 
      iconOrType === 'dns' || 
      iconOrType === 'cloud' || 
      iconOrType === 'content_copy' || 
      iconOrType === 'link' ||
      iconOrType === 'alternate_email' ||
      iconOrType === 'cloud_upload'
    ) {
      type = explicitType || 'info';
      icon = (iconOrType === 'info') ? 'info' : iconOrType;
    }

    setToastMessage({ text, icon, type });
    if (type === 'success') triggerNotification('success');
    else if (type === 'error') triggerNotification('error');
    else if (type === 'warning') triggerNotification('warning');
    else triggerImpact('light');
    setTimeout(() => setToastMessage(null), 3500);
  };



  const [hapticsEnabled, setHapticsEnabled] = useState(localStorage.getItem('hapticsEnabled') !== 'false');
  const [themePreference, setThemePreference] = useState(() => {
    const saved = localStorage.getItem('darkMode');
    return saved === 'true' ? 'dark' : saved === 'false' ? 'light' : 'system';
  });
  const [popupPersistence, setPopupPersistence] = useState(() => localStorage.getItem('popupPersistence') !== 'false');
  const [styleDetectionEnabled, setStyleDetectionEnabledState] = useState(() => isStyleDetectionEnabled());
  const [smartPinAuditEnabled, setSmartPinAuditEnabled] = useState(() => localStorage.getItem('smartPinAuditEnabled') === 'true');
  const [debugModeEnabled, setDebugModeEnabled] = useState<boolean>(() => {
    if (typeof window === 'undefined') return false;
    return localStorage.getItem('debug_mode_enabled') === 'true';
  });
  const popupClickCountRef = useRef(0);
  const popupClickTimerRef = useRef<NodeJS.Timeout | null>(null);
  const darkModeTapCountRef = useRef(0);
  const darkModeTapTimerRef = useRef<NodeJS.Timeout | null>(null);

  // Sync debugModeEnabled when external event occurs
  useEffect(() => {
    const handleDebugChange = () => {
      setDebugModeEnabled(localStorage.getItem('debug_mode_enabled') === 'true');
    };
    window.addEventListener('debug_mode_changed', handleDebugChange);
    window.addEventListener('storage', handleDebugChange);
    return () => {
      window.removeEventListener('debug_mode_changed', handleDebugChange);
      window.removeEventListener('storage', handleDebugChange);
    };
  }, []);

  const handleDarkModeIconClick = () => {
    darkModeTapCountRef.current += 1;
    if (darkModeTapTimerRef.current) clearTimeout(darkModeTapTimerRef.current);

    if (darkModeTapCountRef.current >= 10) {
      darkModeTapCountRef.current = 0;
      setDebugModeEnabled(true);
      localStorage.setItem('debug_mode_enabled', 'true');
      window.dispatchEvent(new Event('debug_mode_changed'));
      triggerImpact('heavy');

      setToastMessage({
        text: t('debugModeActivated') || (language === 'es' ? 'Modo Depuración activado' : 'Debug Mode activated'),
        icon: 'bug_report',
        type: 'info'
      });
      setTimeout(() => setToastMessage(null), 3500);
      return;
    }

    darkModeTapTimerRef.current = setTimeout(() => {
      darkModeTapCountRef.current = 0;
    }, 3500);
  };

  const toggleDebugMode = () => {
    const nextVal = !debugModeEnabled;
    setDebugModeEnabled(nextVal);
    localStorage.setItem('debug_mode_enabled', nextVal ? 'true' : 'false');
    window.dispatchEvent(new Event('debug_mode_changed'));
    triggerImpact('light');

    setToastMessage({
      text: nextVal 
        ? (t('debugModeActivated') || (language === 'es' ? 'Modo Depuración activado' : 'Debug Mode activated'))
        : (t('debugModeDeactivated') || (language === 'es' ? 'Modo Depuración desactivado' : 'Debug Mode deactivated')),
      icon: nextVal ? 'bug_report' : 'check_circle',
      type: 'info'
    });
    setTimeout(() => setToastMessage(null), 3500);
  };

  const handlePopupTitleClick = () => {
    popupClickCountRef.current += 1;
    if (popupClickTimerRef.current) clearTimeout(popupClickTimerRef.current);

    if (popupClickCountRef.current >= 5) {
      popupClickCountRef.current = 0;
      const nextVal = !smartPinAuditEnabled;
      setSmartPinAuditEnabled(nextVal);
      localStorage.setItem('smartPinAuditEnabled', nextVal ? 'true' : 'false');
      triggerImpact('heavy');

      setToastMessage({
        text: nextVal 
          ? (t('smartPinAuditActivated') || 'Auditoría de pineado inteligente activada en Mapa')
          : (t('smartPinAuditDeactivated') || 'Auditoría de pineado inteligente desactivada'),
        icon: nextVal ? 'auto_fix_high' : 'auto_fix_off',
        type: 'info'
      });
      setTimeout(() => setToastMessage(null), 3500);
      return;
    }

    popupClickTimerRef.current = setTimeout(() => {
      popupClickCountRef.current = 0;
    }, 2000);
  };

  const changeTheme = (value: string) => {
    if (value === 'system') localStorage.removeItem('darkMode');
    else localStorage.setItem('darkMode', String(value === 'dark'));
    setThemePreference(value);
    window.dispatchEvent(new Event('theme-change'));
  };

  const toggleHaptics = () => {
    const newValue = !hapticsEnabled;
    setHapticsEnabled(newValue);
    saveHapticsEnabled(newValue);
    if (newValue) {
      triggerImpact('medium');
    }
  };

  const togglePopupPersistence = () => {
    const newValue = !popupPersistence;
    setPopupPersistence(newValue);
    localStorage.setItem('popupPersistence', newValue.toString());
    window.dispatchEvent(new Event('popup_persistence_changed'));
    triggerImpact('light');
  };

  const toggleStyleDetection = () => {
    const newValue = !styleDetectionEnabled;
    setStyleDetectionEnabledState(newValue);
    setStyleDetectionEnabled(newValue);
    triggerImpact('light');
  };

  const handleDeleteAll = async () => {
    if (!user) return;
    setDeleting(true);
    setDeleteResult('');
    try {
      // Clean up Cloudinary assets
      activities.forEach(a => {
        if (a.imageUrl) {
          deleteFromCloudinary(a.imageUrl, a.id).catch(e => console.warn("Failed to delete image on bulk delete:", e));
        }
        if (a.croquisUrl) {
          deleteFromCloudinary(a.croquisUrl, a.id).catch(e => console.warn("Failed to delete croquis on bulk delete:", e));
        }
        if (Array.isArray(a.photos)) {
          a.photos.forEach(p => {
            if (p && p.includes('cloudinary.com')) {
              deleteFromCloudinary(p, a.id).catch(e => console.warn("Failed to delete gallery photo on bulk delete:", e));
            }
          });
        }
        if (a.gpxUrl && a.gpxUrl.includes('cloudinary.com')) {
          deleteFromCloudinary(a.gpxUrl, a.id).catch(e => console.warn("Failed to delete GPX on bulk delete:", e));
        }
      });

      // Clean up unsynced offline items locally and only delete owned remote activities from Firestore
      const offlinePending = activities.filter(a => a.isPendingOffline);
      for (const pending of offlinePending) {
        await removeActivityFromQueue(pending.id).catch(() => {});
      }

      const ownedRemoteActivities = activities.filter(a =>
        !a.isPendingOffline &&
        (!a.userId || a.userId === user.uid || (user.email && a.userEmail?.toLowerCase() === user.email.toLowerCase()))
      );

      for (let i = 0; i < ownedRemoteActivities.length; i += 500) {
        const chunk = ownedRemoteActivities.slice(i, i + 500);
        const batch = writeBatch(db);
        chunk.forEach(a => batch.delete(doc(db, 'activities', a.id)));
        await batch.commit();
      }
      
      setDeleteResult(t('deleteSuccess'));
      setShowDeleteAllModal(false);
      setTimeout(() => setDeleteResult(''), 5000);
    } catch (error) {
      console.error(error);
      checkFirestoreQuotaError(error);
      setDeleteResult(t('deleteError'));
    } finally {
      setDeleting(false);
    }
  };

  const PRESET_COLORS = [
    '#ff0055', // Electric Pink/Red (100% Saturated)
    '#ff5500', // Electric Orange (100% Saturated)
    '#ffaa00', // Vivid Gold (100% Saturated)
    '#00e5ff', // Electric Cyan (100% Saturated)
    '#0055ff', // Electric Blue (100% Saturated)
    '#7f00ff', // Vivid Purple (100% Saturated)
    '#ff00ff', // Full Fuchsia (100% Saturated)
    '#00ff66', // Bright Neon Green
    '#ff003f', // Bright Crimson
    '#00ffaa', // Electric Teal
    '#ffff00', // Pure Yellow
    '#ff007f'  // Hot Pink
  ];

  useEffect(() => {
    const stored = localStorage.getItem('googleSheetsWebhookUrl');
    if (stored) {
      setWebhookUrl(stored);
    } else if (settings?.sheetsConfig?.webhookUrl) {
      setWebhookUrl(settings.sheetsConfig.webhookUrl);
      localStorage.setItem('googleSheetsWebhookUrl', settings.sheetsConfig.webhookUrl);
    }

    const storedCloudName = localStorage.getItem('cloudinaryCloudName');
    if (storedCloudName) setCloudinaryCloudName(storedCloudName);

    const storedUploadPreset = localStorage.getItem('cloudinaryUploadPreset');
    if (storedUploadPreset) setCloudinaryUploadPreset(storedUploadPreset);

    const storedApiKey = localStorage.getItem('cloudinaryApiKey');
    if (storedApiKey) setCloudinaryApiKey(storedApiKey);

    const storedApiSecret = localStorage.getItem('cloudinaryApiSecret');
    if (storedApiSecret) setCloudinaryApiSecret(storedApiSecret);

    const storedSaveLoggedTopos = localStorage.getItem('cloudinarySaveLoggedTopos');
    if (storedSaveLoggedTopos !== null) {
      setCloudinarySaveLoggedTopos(storedSaveLoggedTopos === 'true');
    }
  }, []);

  useEffect(() => {
    if (!activitiesLoading) {
      if (settings) {
        if (settings.enabledDefaultTypes) {
          const normalized = Array.from(new Set((settings.enabledDefaultTypes as string[]).map(t => normalizeActivityType(t))));
          setEnabledDefaultTypes(normalized);
        }
        if (settings.customTypes) {
          const defaultTypesSet = new Set(DEFAULT_ACTIVITY_TYPES.map(t => normalizeActivityType(t)));
          const filteredCustom = (settings.customTypes as any[]).filter(ct => !defaultTypesSet.has(normalizeActivityType(ct.name)));
          setCustomTypes(filteredCustom);
        }
        if (settings.customColors) {
          setCustomColors(settings.customColors);
        } else {
          setCustomColors({});
        }
        if (settings.cloudinaryCloudName !== undefined) {
          setCloudinaryCloudName(settings.cloudinaryCloudName || '');
        }
        if (settings.cloudinaryUploadPreset !== undefined) {
          setCloudinaryUploadPreset(settings.cloudinaryUploadPreset || '');
        }
        if (settings.cloudinaryApiKey !== undefined) {
          setCloudinaryApiKey(settings.cloudinaryApiKey || '');
        }
        if (settings.cloudinaryApiSecret !== undefined) {
          setCloudinaryApiSecret(settings.cloudinaryApiSecret || '');
        }
        if (settings.cloudinarySaveLoggedTopos !== undefined) {
          setCloudinarySaveLoggedTopos(settings.cloudinarySaveLoggedTopos !== false);
        }
        if (settings.sheetsConfig?.webhookUrl) {
          const stored = localStorage.getItem('googleSheetsWebhookUrl');
          if (!stored || !stored.trim()) {
            setWebhookUrl(settings.sheetsConfig.webhookUrl);
            localStorage.setItem('googleSheetsWebhookUrl', settings.sheetsConfig.webhookUrl);
          }
        }
      }
      setSettingsLoading(false);
    }
  }, [settings, activitiesLoading]);

  const saveSettingsToDb = async (newEnabled: string[], newCustom: any[], newColors?: Record<string, string>) => {
    if (!user) return;
    try {
      const settingsRef = doc(db, 'settings', user.uid);
      const payload: any = {
        enabledDefaultTypes: newEnabled,
        customTypes: newCustom
      };
      if (newColors !== undefined) {
        payload.customColors = newColors;
      } else {
        payload.customColors = customColors;
      }
      await setDoc(settingsRef, payload, { merge: true });
    } catch (error) {
      console.error("Error saving settings:", error);
      checkFirestoreQuotaError(error);
    }
  };

  const handleExportJSON = async () => {
    if (!user) return;
    try {
      const jsonContent = JSON.stringify(activities, null, 2);
      const fileName = 'alpine_tracker_backup.json';

      const { Capacitor } = await import('@capacitor/core');
      if (Capacitor.isNativePlatform()) {
        const { Filesystem, Directory, Encoding } = await import('@capacitor/filesystem');
        const { Share } = await import('@capacitor/share');
        const result = await Filesystem.writeFile({
          path: fileName,
          data: jsonContent,
          directory: Directory.Cache,
          encoding: Encoding.UTF8,
        });
        await Share.share({ title: 'Exportar Backup', url: result.uri });
      } else {
        const blob = new Blob([jsonContent], { type: 'application/json' });
        const link = document.createElement('a');
        link.href = URL.createObjectURL(blob);
        link.download = fileName;
        link.click();
      }
    } catch (error) {
      console.error(error);
    }
  };

  const handleExportCSV = async () => {
    if (!user) return;
    try {
      const headers = ['Name', 'Date', 'End Date', 'Type', 'Status', 'Partners', 'Rope Partners', 'Sector', 'Area/Peak', 'Town', 'Mountain Range', 'Country', 'Latitud', 'Longitud', 'Style', 'Grade', 'Sent', 'Pitches', 'Leading', 'Distance (km)', 'Elevation (m)', 'Comment', 'Image URL'];
      const formatDate = (isoStr: string | null | undefined) => {
        if (!isoStr) return '';
        const d = new Date(isoStr);
        return `${d.getDate().toString().padStart(2, '0')}/${(d.getMonth() + 1).toString().padStart(2, '0')}/${d.getFullYear()}`;
      };

      const rows = activities.map(a => [
        a.name,
        formatDate(a.date),
        formatDate(a.endDate),
        a.type,
        a.status,
        a.partners || '',
        a.ropePartners || '',
        a.location?.sector || '',
        a.location?.area || '',
        a.location?.town || '',
        a.location?.range || '',
        a.location?.country || '',
        a.location?.lat || '',
        a.location?.lng || '',
        a.technical?.style || '',
        a.technical?.grade || '',
        a.technical?.sent && a.technical.sent !== '-' ? a.technical.sent : 'No',
        a.technical?.pitches || '',
        a.technical?.pitchesLed || '',
        a.performance?.distanceKm || 0,
        a.performance?.elevationGainM || 0,
        a.comment || '',
        a.imageUrl || ''
      ]);
      
      const csvContent = Papa.unparse({
        fields: headers,
        data: rows
      });
      
      const fileName = 'alpine_tracker_activities.csv';

      const { Capacitor } = await import('@capacitor/core');
      if (Capacitor.isNativePlatform()) {
        const { Filesystem, Directory, Encoding } = await import('@capacitor/filesystem');
        const { Share } = await import('@capacitor/share');
        const result = await Filesystem.writeFile({
          path: fileName,
          data: csvContent,
          directory: Directory.Cache,
          encoding: Encoding.UTF8,
        });
        await Share.share({ title: 'Exportar CSV', url: result.uri });
      } else {
        const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
        const link = document.createElement('a');
        link.href = URL.createObjectURL(blob);
        link.download = fileName;
        link.click();
      }
    } catch (error) {
      console.error(error);
    }
  };

  const toggleDefaultType = (type: string) => {
    setEnabledDefaultTypes(prev => {
      const next = prev.includes(type) ? prev.filter(t => t !== type) : [...prev, type];
      saveSettingsToDb(next, customTypes);
      return next;
    });
  };

  const addCustomType = () => {
    if (!newTypeName.trim()) return;
    const newType = {
      id: Date.now().toString(),
      name: newTypeName.trim(),
      color: newTypeColor,
      icon: newTypeIcon
    };
    const nextCustom = [...customTypes, newType];
    setCustomTypes(nextCustom);
    saveSettingsToDb(enabledDefaultTypes, nextCustom);
    setNewTypeName('');
    setNewTypeColor('#ff0055');
    setNewTypeIcon('directions_run');
    showToast(language === 'es' ? 'Tipo de actividad creado con éxito' : 'Custom activity type created successfully', 'add_circle');
  };

  const handleSaveEditedCustomType = () => {
    if (!editingCustomType || !editingCustomType.name.trim()) return;
    const nextCustom = customTypes.map(ct => {
      if (ct.id === editingCustomType.id) {
        return {
          ...ct,
          name: editingCustomType.name.trim(),
          color: editingCustomType.color,
          icon: editingCustomType.icon
        };
      }
      return ct;
    });
    setCustomTypes(nextCustom);
    saveSettingsToDb(enabledDefaultTypes, nextCustom);
    setEditingCustomType(null);
    showToast(language === 'es' ? 'Tipo de actividad actualizado con éxito' : 'Custom activity type updated successfully', 'check_circle');
  };

  const confirmDeleteCustomType = () => {
    if (!deletingCustomType) return;
    const nextCustom = customTypes.filter(t => t.id !== deletingCustomType.id);
    setCustomTypes(nextCustom);
    saveSettingsToDb(enabledDefaultTypes, nextCustom);
    setDeletingCustomType(null);
    showToast(language === 'es' ? 'Tipo de actividad eliminado' : 'Custom activity type deleted', 'delete');
  };

  const handleUpdateActivityColor = (type: string, color: string) => {
    const nextColors = {
      ...customColors,
      [type]: color
    };
    setCustomColors(nextColors);
    saveSettingsToDb(enabledDefaultTypes, customTypes, nextColors);
  };

  const handleResetActivityColor = (type: string) => {
    const nextColors = { ...customColors };
    delete nextColors[type];
    setCustomColors(nextColors);
    saveSettingsToDb(enabledDefaultTypes, customTypes, nextColors);
  };

  const handleUpdateCustomTypeColor = (id: string, color: string) => {
    const nextCustom = customTypes.map(ct => {
      if (ct.id === id) {
        return { ...ct, color };
      }
      return ct;
    });
    setCustomTypes(nextCustom);
    saveSettingsToDb(enabledDefaultTypes, nextCustom, customColors);
  };

  const handleVerifySheets = async () => {
    const cleanUrl = webhookUrl.trim();
    if (!cleanUrl) {
      setSheetsTestResult({
        success: false,
        message: language === 'es' ? 'Introduce la URL del webhook primero' : 'Enter the webhook URL first'
      });
      return;
    }

    setTestingSheets(true);
    setSheetsTestResult(null);

    try {
      const res = await verifyGoogleSheetsConnection(cleanUrl, language);
      if (res.success) {
        if (res.normalizedUrl && res.normalizedUrl !== cleanUrl) {
          setWebhookUrl(res.normalizedUrl);
          localStorage.setItem('googleSheetsWebhookUrl', res.normalizedUrl);
        }
        setSheetsTestResult({
          success: true,
          message: res.message || (language === 'es' ? '¡Conexión verificada con éxito!' : 'Connection verified successfully!')
        });
        showToast(language === 'es' ? 'Conexión con Google Sheets verificada' : 'Google Sheets connection verified', 'check_circle');
      } else {
        setSheetsTestResult({
          success: false,
          message: res.error || (language === 'es' ? 'Error al verificar la conexión' : 'Verification failed')
        });
      }
    } catch (err: any) {
      setSheetsTestResult({
        success: false,
        message: err?.message || (language === 'es' ? 'Error de red al conectar con Google Sheets' : 'Network error connecting to Google Sheets')
      });
    } finally {
      setTestingSheets(false);
    }
  };

  const handleSyncAll = async () => {
    const activeWebhook = webhookUrl.trim() || localStorage.getItem('googleSheetsWebhookUrl') || settings?.sheetsConfig?.webhookUrl;
    if (!user || !activeWebhook) {
      setSyncResult(language === 'es' ? 'Error: Configura la URL del Webhook primero.' : 'Error: Configure the Webhook URL first.');
      return;
    }

    setSyncing(true);
    setSyncResult('');

    try {
      const payloads: any[] = [];

      // Add activities
      for (const activity of activities) {
        const syncActivity = { ...activity, dataType: 'activity' };
        payloads.push(syncActivity);
      }

      // Add gear
      const gearQuery = query(collection(db, 'gear'), where('userId', '==', user.uid));
      const gearSnapshot = await getDocs(gearQuery);
      for (const gearDoc of gearSnapshot.docs) {
        const gearData: any = { id: gearDoc.id, ...gearDoc.data(), dataType: 'gear' };
        payloads.push(gearData);
      }

      // Add guides
      const guideQuery = query(collection(db, 'guides'), where('userId', '==', user.uid));
      const guideSnapshot = await getDocs(guideQuery);
      for (const guideDoc of guideSnapshot.docs) {
        const docData = guideDoc.data();
        const guideData: any = { 
          id: guideDoc.id, 
          ...docData, 
          region: docData.range, // Map for Sheets script
          sector: docData.town,  // Map for Sheets script
          dataType: 'guide' 
        };
        payloads.push(guideData);
      }

      if (payloads.length === 0) {
        setSyncResult(language === 'es' ? 'No hay elementos para sincronizar.' : 'No items to sync.');
        return;
      }

      // Process in batches of 10 items sequentially to prevent rate limits and collisions
      let successCount = 0;
      let lastErrorMessage = '';
      const batchSize = 10;

      for (let i = 0; i < payloads.length; i += batchSize) {
        const batch = payloads.slice(i, i + batchSize);
        try {
          const payloadToSend = batch.length === 1 ? batch[0] : batch;
          const res = await syncToGoogleSheets(activeWebhook, payloadToSend);
          if (res.success) {
            successCount += batch.length;
          } else {
            lastErrorMessage = res.error || 'Error de sincronización';
            console.warn("Failed to sync batch at index", i, res.error);
          }
        } catch (e: any) {
          lastErrorMessage = e.message || String(e);
          console.warn("Failed to sync batch at index", i, e);
        }
        if (i + batchSize < payloads.length) {
          await new Promise(r => setTimeout(r, 200));
        }
      }

      if (successCount === payloads.length) {
        setSyncResult(t('syncSuccess').replace('{{count}}', successCount.toString()));
        showToast(t('syncComplete'), 'sync');
      } else if (successCount > 0) {
        setSyncResult(
          language === 'es'
            ? `Sincronizados ${successCount} de ${payloads.length} elementos.${lastErrorMessage ? ` Último aviso: ${lastErrorMessage}` : ''}`
            : `Synced ${successCount} of ${payloads.length} items.${lastErrorMessage ? ` Notice: ${lastErrorMessage}` : ''}`
        );
        showToast(language === 'es' ? 'Sincronización parcial completada' : 'Partial sync completed', 'sync');
      } else {
        setSyncResult(lastErrorMessage || t('syncError'));
      }
    } catch (error: any) {
      console.error(error);
      setSyncResult(error?.message || t('syncError'));
    } finally {
      setSyncing(false);
    }
  };

  const handleSaveSheets = async () => {
    const cleanUrl = normalizeGoogleSheetsUrl(webhookUrl);
    setWebhookUrl(cleanUrl);
    localStorage.setItem('googleSheetsWebhookUrl', cleanUrl);
    if (user) {
      try {
        const settingsRef = doc(db, 'settings', user.uid);
        await setDoc(settingsRef, {
          sheetsConfig: { webhookUrl: cleanUrl }
        }, { merge: true });
      } catch (err) {
        console.warn('Could not sync sheets config to Firestore:', err);
      }
    }
    setSheetsSaved(true);
    setTimeout(() => setSheetsSaved(false), 3000);
    showToast(language === 'es' ? 'Webhook de Google Sheets guardado con éxito' : 'Google Sheets Webhook saved successfully', 'table_view');
  };

  const toggleSaveLoggedTopos = async () => {
    const newValue = !cloudinarySaveLoggedTopos;
    setCloudinarySaveLoggedTopos(newValue);
    localStorage.setItem('cloudinarySaveLoggedTopos', String(newValue));
    if (user) {
      try {
        const settingsRef = doc(db, 'settings', user.uid);
        await setDoc(settingsRef, {
          cloudinarySaveLoggedTopos: newValue
        }, { merge: true });
      } catch (error) {
        console.error("Error saving Cloudinary topo setting to Firestore:", error);
      }
    }
  };

  const handleSaveCloudinary = async () => {
    const trimmedCloud = cloudinaryCloudName.trim();
    const trimmedPreset = cloudinaryUploadPreset.trim();
    const trimmedApiKey = cloudinaryApiKey.trim();
    const trimmedApiSecret = cloudinaryApiSecret.trim();

    localStorage.setItem('cloudinaryCloudName', trimmedCloud);
    localStorage.setItem('cloudinaryUploadPreset', trimmedPreset);
    if (trimmedApiKey) {
      localStorage.setItem('cloudinaryApiKey', trimmedApiKey);
    } else {
      localStorage.removeItem('cloudinaryApiKey');
    }
    if (trimmedApiSecret) {
      localStorage.setItem('cloudinaryApiSecret', trimmedApiSecret);
    } else {
      localStorage.removeItem('cloudinaryApiSecret');
    }
    localStorage.setItem('cloudinarySaveLoggedTopos', String(cloudinarySaveLoggedTopos));
    
    if (user) {
      try {
        const settingsRef = doc(db, 'settings', user.uid);
        await setDoc(settingsRef, {
          cloudinaryCloudName: trimmedCloud,
          cloudinaryUploadPreset: trimmedPreset,
          cloudinaryApiKey: trimmedApiKey,
          cloudinaryApiSecret: trimmedApiSecret,
          cloudinarySaveLoggedTopos
        }, { merge: true });
      } catch (error) {
        console.error("Error saving Cloudinary settings to Firestore:", error);
      }
    }

    setCloudinarySaved(true);
    setTimeout(() => setCloudinarySaved(false), 3000);
    showToast(language === 'es' ? 'Credenciales de Cloudinary guardadas con éxito' : 'Cloudinary credentials saved successfully', 'cloud_upload');
  };

  const handleTestCloudinary = async () => {
    if (!cloudinaryCloudName.trim()) {
      showToast(language === 'es' ? 'Introduce tu Cloud Name' : 'Enter your Cloud Name', 'warning');
      return;
    }
    setTestingCloudinary(true);
    setCloudinaryTestResult(null);
    try {
      const res = await verifyCloudinaryCredentials({
        cloudName: cloudinaryCloudName.trim(),
        apiKey: cloudinaryApiKey.trim(),
        apiSecret: cloudinaryApiSecret.trim()
      });
      setCloudinaryTestResult(res);
      if (res.canDelete) {
        showToast(language === 'es' ? 'Conexión verificada: Borrado en Cloudinary activo' : 'Connection verified: Cloudinary deletion active', 'check_circle');
      } else if (res.success || res.isConfigured) {
        showToast(language === 'es' ? 'Falta API Key o Secret para borrado automático' : 'API Key or Secret missing for auto deletion', 'warning');
      } else {
        showToast(language === 'es' ? 'Error al verificar credenciales de Cloudinary' : 'Error verifying Cloudinary credentials', 'error');
      }
    } catch (err: any) {
      setCloudinaryTestResult({
        success: false,
        message: err?.message || 'Error de conexión',
        error: err?.message
      });
      showToast(err?.message || 'Error de conexión', 'error');
    } finally {
      setTestingCloudinary(false);
    }
  };

  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || !user) return;

    setImporting(true);
    setImportResult('');

    const parseDate = (dateStr: string) => {
      if (!dateStr) return new Date().toISOString();
      
      let cleanStr = dateStr.trim();
      
      // Handle ranges like "2-3/08/2025" or "9-11/08/2025"
      if (cleanStr.includes('-') && cleanStr.includes('/')) {
        const parts = cleanStr.split('/');
        if (parts.length === 3) {
          const dayPart = parts[0];
          if (dayPart.includes('-')) {
            const days = dayPart.split('-');
            parts[0] = days[days.length - 1];
            cleanStr = parts.join('/');
          }
        }
      }

      // Try DD/MM/YYYY
      const dmYRegex = /^(\d{1,2})\/(\d{1,2})\/(\d{4})$/;
      const match = cleanStr.match(dmYRegex);
      if (match) {
        const day = parseInt(match[1], 10);
        const month = parseInt(match[2], 10) - 1;
        const year = parseInt(match[3], 10);
        const date = new Date(year, month, day);
        if (!isNaN(date.getTime())) return date.toISOString();
      }

      // Try standard parsing
      const parsed = new Date(cleanStr);
      if (!isNaN(parsed.getTime())) return parsed.toISOString();

      return new Date().toISOString();
    };

    Papa.parse(file, {
      header: true,
      skipEmptyLines: true,
      complete: async (results) => {
        try {
          const batch = writeBatch(db);
          let count = 0;
          const importedActivitiesList: any[] = [];

          results.data.forEach((row: any) => {
            if (!row['Nombre']) return;

            const dateStr = parseDate(row['Fecha']);

            let type = row['Tipo'] || 'Deportiva';
            type = normalizeActivityType(type);

            let parsedLat = row['Latitud'] ? parseFloat(row['Latitud']) : null;
            let parsedLng = row['Longitud'] ? parseFloat(row['Longitud']) : null;

            if (parsedLat === null || isNaN(parsedLat) || parsedLng === null || isNaN(parsedLng)) {
              const matchedLoc = findBestHistoricalLocationMatch(
                {
                  sector: row['Sector'] || '',
                  area: row['Escuela/Lugar'] || row['Area/Peak'] || '',
                  town: row['Pueblo cercano'] || row['Town'] || '',
                  range: row['Zona Montañosa'] || row['Mountain Range'] || '',
                  country: row['País'] || row['Country'] || ''
                },
                activities
              );
              if (matchedLoc && matchedLoc.location.lat !== undefined && matchedLoc.location.lat !== null && matchedLoc.location.lng !== undefined && matchedLoc.location.lng !== null) {
                parsedLat = matchedLoc.location.lat;
                parsedLng = matchedLoc.location.lng;
              }
            }

            const activityData = {
              userId: user.uid,
              name: row['Nombre'] || row['Name'] || 'Actividad importada',
              date: dateStr,
              type: type,
              status: row['Estado'] === 'Planned' || row['Status'] === 'Planned' ? 'Planned' : 'Logged',
              partners: row['Personas'] || row['Compañeros'] || row['Partners'] || '',
              ropePartners: row['Cordada'] || row['Rope Partners'] || row['Compañeros de cordada'] || '',
              location: {
                sector: row['Sector'] || '',
                area: row['Escuela/Lugar'] || row['Area/Peak'] || '',
                town: row['Pueblo cercano'] || row['Town'] || '',
                range: row['Zona Montañosa'] || row['Mountain Range'] || '',
                country: row['País'] || row['Country'] || '',
                lat: parsedLat,
                lng: parsedLng
              },
              technical: {
                grade: row['Grado'] || '',
                sent: (row['Encadene'] || '-').toLowerCase().includes('vista') ? 'onsight' : row['Encadene'] || '-',
                attempts: row['Pegues'] || '',
                pitches: row['Largos'] ? parseInt(row['Largos']) : null,
                pitchesLed: row['De primero'] || row['Leading'] || row['Largos de primero'] || ''
              },
              performance: {
                distanceKm: parseFloat(row['Distancia (km)']) || 0,
                elevationGainM: parseInt(row['Desnivel (m)']) || 0
              },
              comment: row['Comentario'] || '',
              referenceUrl: row['URL Referencia'] || '',
              imageUrl: row['Foto (Base64)'] || '',
              createdAt: new Date().toISOString()
            };

            const newDocRef = doc(collection(db, 'activities'));
            batch.set(newDocRef, activityData);
            importedActivitiesList.push({ ...activityData, id: newDocRef.id, dataType: 'activity' });
            count++;
          });

          if (count > 0) {
            await batch.commit();
            setImportResult(t('importSuccess').replace('{{count}}', count.toString()));

            const webhookUrl = localStorage.getItem('googleSheetsWebhookUrl') || settings?.sheetsConfig?.webhookUrl;
            if (webhookUrl && importedActivitiesList.length > 0) {
              syncToGoogleSheets(webhookUrl, importedActivitiesList.length === 1 ? importedActivitiesList[0] : importedActivitiesList).catch(err => {
                console.warn("Failed to sync CSV imported activities to Google Sheets:", err);
              });
            }
          } else {
            setImportResult(t('importNoValid'));
          }
        } catch (error) {
          console.error(error);
          checkFirestoreQuotaError(error);
          setImportResult(t('importError'));
        } finally {
          setImporting(false);
          if (fileInputRef.current) fileInputRef.current.value = '';
        }
      },
      error: (error) => {
        console.error(error);
        setImportResult(t('importReadError'));
        setImporting(false);
      }
    });
  };

  var scriptCode = `function doGet(e) {
  return ContentService.createTextOutput(JSON.stringify({
    "status": "success",
    "message": "¡Webhook de Alpine Tracker activo y funcionando correctamente!"
  })).setMimeType(ContentService.MimeType.JSON);
}

function doPost(e) {
  var lock = LockService.getScriptLock();
  try {
    lock.waitLock(30000); // Esperar hasta 30s para evitar colisiones entre registros
  } catch (tErr) {
    return ContentService.createTextOutput(JSON.stringify({
      "status": "error",
      "message": "Servidor de Google ocupado, reintentando..."
    })).setMimeType(ContentService.MimeType.JSON);
  }

  try {
    var ss = SpreadsheetApp.getActiveSpreadsheet();
    if (!e || !e.postData || !e.postData.contents) {
      return ContentService.createTextOutput(JSON.stringify({"status": "error", "message": "No data received"})).setMimeType(ContentService.MimeType.JSON);
    }

    var payload = JSON.parse(e.postData.contents);

    // Soporte tanto para un único elemento como para un lote (Array)
    if (Array.isArray(payload)) {
      for (var k = 0; k < payload.length; k++) {
        processSingleItem(ss, payload[k]);
      }
      return ContentService.createTextOutput(JSON.stringify({"status": "success", "action": "batch", "count": payload.length})).setMimeType(ContentService.MimeType.JSON);
    } else {
      var result = processSingleItem(ss, payload);
      return ContentService.createTextOutput(JSON.stringify(result)).setMimeType(ContentService.MimeType.JSON);
    }
  } catch (err) {
    return ContentService.createTextOutput(JSON.stringify({"status": "error", "error": err.toString()})).setMimeType(ContentService.MimeType.JSON);
  } finally {
    try {
      lock.releaseLock();
    } catch (lErr) {}
  }
}

function processSingleItem(ss, data) {
  if (!data) return {"status": "skipped"};
  if (data.action === 'ping' || data.action === 'test') {
    return {"status": "success", "action": "ping", "message": "¡Conexión correcta con Google Sheets!"};
  }

  if (data.action === 'delete') {
    var sheetNames = ['Planned', 'Logged', 'Material', 'Guias'];
    for (var s = 0; s < sheetNames.length; s++) {
      var sh = ss.getSheetByName(sheetNames[s]);
      if (sh) {
        var values = sh.getDataRange().getValues();
        for (var i = 1; i < values.length; i++) {
          if (values[i][0] == data.id) {
            sh.deleteRow(i + 1);
            return {"status": "success", "action": "delete", "sheet": sheetNames[s]};
          }
        }
      }
    }
    return {"status": "not_found", "action": "delete"};
  }

  function formatDate(isoStr) {
    if (!isoStr) return '';
    try {
      var d = new Date(isoStr);
      if (isNaN(d.getTime())) return isoStr;
      var day = d.getDate().toString();
      var month = (d.getMonth() + 1).toString();
      var year = d.getFullYear();
      return (day.length === 1 ? '0' + day : day) + '/' + (month.length === 1 ? '0' + month : month) + '/' + year;
    } catch (err) {
      return isoStr;
    }
  }

  var isGear = data.dataType === 'gear';
  var isGuide = data.dataType === 'guide';
  var sheetName = isGear ? 'Material' : (isGuide ? 'Guias' : (data.status === 'Planned' ? 'Planned' : 'Logged'));
  var sheet = ss.getSheetByName(sheetName);

  if (!sheet) {
    sheet = ss.insertSheet(sheetName);
    if (isGear) {
      sheet.appendRow(['ID', 'Nombre', 'Grupo', 'Categoría', 'Fecha Compra', 'Vida Útil (Años)', 'Longitud (m)', 'Notas', 'Foto (Base64)', 'Recibo (Base64)', 'Unidades', 'Cogidas']);
    } else if (isGuide) {
      sheet.appendRow(['ID', 'Nombre', 'Tipo', 'País', 'Municipio', 'Pueblo cercano', 'Pico/Zona', 'URL', 'Latitud', 'Longitud']);
    } else {
      sheet.appendRow(['ID', 'Nombre', 'Fecha', 'Tipo', 'Estado', 'Personas', 'Cordada', 'Sector', 'Escuela/Pico', 'Pueblo cercano', 'Zona Montañosa', 'País', 'Latitud', 'Longitud', 'Grado', 'Encadene', 'Pegues', 'Largos', 'Liderados', 'Distancia (km)', 'Desnivel (m)', 'Velocidad Media (km/h)', 'Comentario', 'URL Referencia', 'Material IDs', 'Foto (Base64)', 'Actualizado', 'Fecha Fin']);
    }
  } else if (sheet.getLastRow() === 0) {
    if (isGear) {
      sheet.appendRow(['ID', 'Nombre', 'Grupo', 'Categoría', 'Fecha Compra', 'Vida Útil (Años)', 'Longitud (m)', 'Notas', 'Foto (Base64)', 'Recibo (Base64)', 'Unidades', 'Cogidas']);
    } else if (isGuide) {
      sheet.appendRow(['ID', 'Nombre', 'Tipo', 'País', 'Municipio', 'Pueblo cercano', 'Pico/Zona', 'URL', 'Latitud', 'Longitud']);
    } else {
      sheet.appendRow(['ID', 'Nombre', 'Fecha', 'Tipo', 'Estado', 'Personas', 'Cordada', 'Sector', 'Escuela/Pico', 'Pueblo cercano', 'Zona Montañosa', 'País', 'Latitud', 'Longitud', 'Grado', 'Encadene', 'Pegues', 'Largos', 'Liderados', 'Distancia (km)', 'Desnivel (m)', 'Velocidad Media (km/h)', 'Comentario', 'URL Referencia', 'Material IDs', 'Foto (Base64)', 'Actualizado', 'Fecha Fin']);
    }
  }

  var rowData = [];
  if (isGear) {
    rowData = [
      data.id || '',
      data.name || '',
      data.group || '',
      data.category || '',
      formatDate(data.purchaseDate),
      data.lifespanYears || '',
      data.lengthMeters || '',
      data.notes || '',
      data.imageUrl || '',
      data.receiptImageUrl || '',
      data.units || 1,
      data.pickedUnits || 0
    ];
  } else if (isGuide) {
    rowData = [
      data.id || '',
      data.name || '',
      data.type || '',
      data.country || '',
      data.region || '',
      data.sector || '',
      data.area || '',
      data.url || '',
      data.lat || '',
      data.lng || ''
    ];
  } else {
    rowData = [
      data.id || '',
      data.name || '',
      formatDate(data.date),
      data.type || '',
      data.status || '',
      data.partners || '',
      data.ropePartners || '',
      (data.location && data.location.sector) ? data.location.sector : '',
      (data.location && data.location.area) ? data.location.area : '',
      (data.location && data.location.town) ? data.location.town : '',
      (data.location && data.location.range) ? data.location.range : '',
      (data.location && data.location.country) ? data.location.country : '',
      (data.location && data.location.lat) ? data.location.lat : '',
      (data.location && data.location.lng) ? data.location.lng : '',
      (data.technical && data.technical.grade) ? data.technical.grade : '',
      (data.technical && data.technical.sent) ? data.technical.sent : '',
      (data.technical && data.technical.attempts) ? data.technical.attempts : '',
      (data.technical && data.technical.pitches) ? data.technical.pitches : '',
      (data.technical && data.technical.pitchesLed) ? data.technical.pitchesLed : '',
      (data.performance && data.performance.distanceKm) ? data.performance.distanceKm : '',
      (data.performance && data.performance.elevationGainM) ? data.performance.elevationGainM : '',
      (data.performance && data.performance.averageSpeedKmh !== undefined) ? data.performance.averageSpeedKmh : '',
      data.comment || '',
      data.referenceUrl || '',
      (data.gearIds && data.gearIds.join) ? data.gearIds.join(', ') : '',
      (data.imageUrl || data.croquisUrl || ''),
      data.updatedAt || '',
      formatDate(data.endDate)
    ];
  }

  // Sanitizar undefined a strings vacíos para evitar excepciones de setValues
  rowData = rowData.map(function(val) { return (val === undefined || val === null) ? '' : val; });

  // Asegurar columnas suficientes en la hoja
  if (sheet.getMaxColumns() < rowData.length) {
    sheet.insertColumnsAfter(sheet.getMaxColumns(), rowData.length - sheet.getMaxColumns());
  }

  // Si cambia de Planned a Logged o viceversa, eliminar de la otra hoja
  if (data.id && !isGear && !isGuide) {
    var otherSheetName = (sheetName === 'Planned') ? 'Logged' : 'Planned';
    var otherSheet = ss.getSheetByName(otherSheetName);
    if (otherSheet) {
      var otherValues = otherSheet.getDataRange().getValues();
      for (var j = 1; j < otherValues.length; j++) {
        if (otherValues[j][0] == data.id) {
          otherSheet.deleteRow(j + 1);
          break;
        }
      }
    }
  }

  // Actualizar si ya existe la fila
  if (data.id) {
    var values = sheet.getDataRange().getValues();
    for (var i = 1; i < values.length; i++) {
      if (values[i][0] == data.id) {
        sheet.getRange(i + 1, 1, 1, rowData.length).setValues([rowData]);
        return {"status": "success", "action": "update"};
      }
    }
  }

  // Añadir nueva fila
  sheet.appendRow(rowData);
  return {"status": "success", "action": "append"};
}`;

  const getTranslatedType = (type: string) => {
    const keyMap: Record<string, string> = {
      'Multilargo': 'multilargo',
      'Clásica': 'clasica',
      'Deportiva': 'deportiva',
      'Alpinismo': 'alpinismo',
      'Esquí de travesía': 'travesia',
      'Esquí alpino': 'esquiPista',
      'Andar': 'andar',
      'Artificial': 'artificial',
      'Hielo': 'hielo',
      'Dry tooling': 'dryTooling',
      'Mixto': 'mixto',
      'Psicobloc': 'psicobloc',
      'Bloque': 'bloque',
      'Bicicleta': 'bicicleta',
      'Other': 'other'
    };
    const key = keyMap[type];
    return key ? t(key as any) : type;
  };

  const sortedDefaultTypes = [...DEFAULT_ACTIVITY_TYPES].sort((a, b) => {
    if (a === 'Other') return 1;
    if (b === 'Other') return -1;
    return getTranslatedType(a).localeCompare(getTranslatedType(b));
  });

  const integrationConnectedMap: Record<IntegrationId, boolean> = {
    strava: isStravaConnected,
    garmin: isGarminConnected,
    coros: isCorosConnected || isIntervalsConnected,
    healthConnect: Boolean(healthConnectStatus.isHealthConnectAvailable || healthConnectActivities.length > 0),
    friends: unimportedFriendsCount > 0 || friendActivities.length > 0,
    googleSheets: Boolean(webhookUrl || settings?.sheetsConfig?.webhookUrl),
    cloudinary: Boolean(cloudinaryCloudName && cloudinaryUploadPreset),
  };

  const connectedIntegrationsCount = Object.values(integrationConnectedMap).filter(Boolean).length;

  const moveIntegration = (id: IntegrationId, delta: -1 | 1) => {
    setIntegrationOrder((prev) => {
      const idx = prev.indexOf(id);
      const nextIdx = idx + delta;
      if (idx === -1 || nextIdx < 0 || nextIdx >= prev.length) return prev;
      const next = [...prev];
      [next[idx], next[nextIdx]] = [next[nextIdx], next[idx]];
      return next;
    });
    triggerSelection();
  };

  const sortConnectedIntegrationsFirst = () => {
    setIntegrationOrder((prev) => {
      const connected = prev.filter((id) => integrationConnectedMap[id]);
      const inactive = prev.filter((id) => !integrationConnectedMap[id]);
      return [...connected, ...inactive];
    });
    triggerImpact('light');
  };

  const isIntegrationHidden = (id: IntegrationId, isCollapsed: boolean) => {
    if (isReorderingIntegrations) return false;
    if (integrationsViewFilter !== 'active') return false;
    if (connectedIntegrationsCount === 0) return false;
    return !integrationConnectedMap[id] && isCollapsed;
  };

  const renderIntegrationReorderControls = (id: IntegrationId) => {
    if (!isReorderingIntegrations) return null;
    const idx = integrationOrder.indexOf(id);
    const isFirst = idx <= 0;
    const isLast = idx === -1 || idx >= integrationOrder.length - 1;
    return (
      <div className="flex items-center gap-1 shrink-0" onClick={(e) => e.stopPropagation()}>
        <button
          type="button"
          disabled={isFirst}
          onClick={() => moveIntegration(id, -1)}
          aria-label={language === 'es' ? 'Subir integración' : 'Move integration up'}
          className="w-9 h-9 rounded-xl bg-surface-container-high hover:bg-surface-container-highest text-on-surface disabled:opacity-30 disabled:pointer-events-none flex items-center justify-center transition-colors cursor-pointer"
        >
          <span className="material-symbols-outlined text-[18px] leading-none">arrow_upward</span>
        </button>
        <button
          type="button"
          disabled={isLast}
          onClick={() => moveIntegration(id, 1)}
          aria-label={language === 'es' ? 'Bajar integración' : 'Move integration down'}
          className="w-9 h-9 rounded-xl bg-surface-container-high hover:bg-surface-container-highest text-on-surface disabled:opacity-30 disabled:pointer-events-none flex items-center justify-center transition-colors cursor-pointer"
        >
          <span className="material-symbols-outlined text-[18px] leading-none">arrow_downward</span>
        </button>
      </div>
    );
  };

  return (
    <motion.div 
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      transition={{ duration: 0.15, ease: "easeOut" }}
      className="pb-[calc(3rem+env(safe-area-inset-bottom))]"
    >
      <AnimatePresence>
        {toastMessage && (
          <motion.div 
            initial={{ opacity: 0, y: -25, scale: 0.95 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: -20, scale: 0.95 }}
            transition={{ type: "spring", damping: 25, stiffness: 350 }}
            className="fixed top-[calc(1rem+env(safe-area-inset-top,0px))] left-1/2 -translate-x-1/2 z-[1500] max-w-md w-[92%] sm:w-auto px-4 py-3 rounded-2xl shadow-2xl backdrop-blur-xl border flex items-center gap-3 pointer-events-auto"
            style={{
              backgroundColor: 
                toastMessage.type === 'error'
                  ? 'rgba(239, 68, 68, 0.95)'
                  : toastMessage.type === 'warning'
                  ? 'rgba(245, 158, 11, 0.95)'
                  : toastMessage.type === 'info'
                  ? 'rgba(79, 70, 229, 0.95)'
                  : 'rgba(15, 23, 42, 0.95)',
              borderColor:
                toastMessage.type === 'error'
                  ? 'rgba(248, 113, 113, 0.35)'
                  : toastMessage.type === 'warning'
                  ? 'rgba(252, 211, 77, 0.35)'
                  : toastMessage.type === 'info'
                  ? 'rgba(165, 180, 252, 0.35)'
                  : 'rgba(148, 163, 184, 0.25)',
              color: '#ffffff'
            }}
          >
            <div className="w-8 h-8 rounded-xl bg-white/20 flex items-center justify-center shrink-0 shadow-inner">
              <span className="material-symbols-outlined text-lg leading-none">{toastMessage.icon}</span>
            </div>
            <span className="text-xs font-bold leading-snug flex-1">{toastMessage.text}</span>
          </motion.div>
        )}
      </AnimatePresence>

      <div className="settings-screen max-w-3xl mx-auto flex flex-col gap-3">
          {/* Segmented Section Tabs */}
          <div
            role="tablist"
            style={{ order: -2 }}
            aria-label={language === 'es' ? 'Secciones de ajustes' : language === 'fr' ? 'Sections des paramètres' : 'Settings sections'}
            className="grid grid-cols-3 gap-1.5 p-1.5 rounded-2xl bg-surface-container-low border border-outline-variant/20"
          >
            {([
              { id: 'general', icon: 'tune', label: language === 'es' ? 'General' : language === 'fr' ? 'Général' : 'General' },
              { id: 'integrations', icon: 'hub', label: language === 'es' ? 'Integraciones' : language === 'fr' ? 'Intégrations' : 'Integrations', badge: unimportedFriendsCount > 0 ? unimportedFriendsCount : 0 },
              { id: 'data', icon: 'database', label: language === 'es' ? 'Datos' : language === 'fr' ? 'Données' : 'Data' },
            ] as const).map((tab) => {
              const isActive = activeSettingsTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  role="tab"
                  aria-selected={isActive}
                  onClick={() => {
                    triggerSelection();
                    setActiveSettingsTab(tab.id);
                  }}
                  className={`min-h-[44px] px-2.5 py-2 rounded-xl text-xs font-bold flex items-center justify-center gap-1.5 transition-all whitespace-nowrap cursor-pointer ${
                    isActive
                      ? 'bg-primary text-on-primary shadow-xs'
                      : 'text-on-surface-variant hover:text-on-surface hover:bg-surface-container-high/60'
                  }`}
                >
                  <span className="material-symbols-outlined text-[18px] shrink-0">{tab.icon}</span>
                  <span className="truncate">{tab.label}</span>
                  {'badge' in tab && tab.badge > 0 && (
                    <span
                      className={`min-w-[18px] h-[18px] px-1 rounded-full text-[10px] font-black flex items-center justify-center shrink-0 ${
                        isActive ? 'bg-on-primary text-primary' : 'bg-primary text-on-primary'
                      }`}
                    >
                      {tab.badge}
                    </span>
                  )}
                </button>
              );
            })}
          </div>

          {activeSettingsTab === 'integrations' && (
            <div
              style={{ order: -1 }}
              className="flex flex-wrap items-center justify-between gap-2 px-1"
            >
              <div className="flex items-center gap-1.5">
                {connectedIntegrationsCount > 0 ? (
                  <div className="inline-flex items-center p-0.5 rounded-xl bg-surface-container-low border border-outline-variant/20">
                    <button
                      type="button"
                      onClick={() => {
                        triggerSelection();
                        setIntegrationsViewFilter('all');
                      }}
                      className={`min-h-[34px] px-2.5 rounded-lg text-[11px] font-bold transition-colors cursor-pointer ${
                        integrationsViewFilter === 'all' || isReorderingIntegrations
                          ? 'bg-surface-container-lowest text-primary shadow-2xs'
                          : 'text-on-surface-variant hover:text-on-surface'
                      }`}
                    >
                      {language === 'es' ? `Todas (${DEFAULT_INTEGRATION_ORDER.length})` : `All (${DEFAULT_INTEGRATION_ORDER.length})`}
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        triggerSelection();
                        setIsReorderingIntegrations(false);
                        setIntegrationsViewFilter('active');
                      }}
                      className={`min-h-[34px] px-2.5 rounded-lg text-[11px] font-bold transition-colors cursor-pointer ${
                        integrationsViewFilter === 'active' && !isReorderingIntegrations
                          ? 'bg-surface-container-lowest text-emerald-700 dark:text-emerald-400 shadow-2xs'
                          : 'text-on-surface-variant hover:text-on-surface'
                      }`}
                    >
                      {language === 'es' ? `Activas (${connectedIntegrationsCount})` : `Active (${connectedIntegrationsCount})`}
                    </button>
                  </div>
                ) : (
                  <span className="text-[11px] font-medium text-on-surface-variant/80 px-1">
                    {language === 'es' ? 'Toca una para configurar o cambia el orden' : 'Tap to configure or reorder'}
                  </span>
                )}
              </div>

              <div className="flex items-center gap-1.5">
                {isReorderingIntegrations && connectedIntegrationsCount > 0 && (
                  <button
                    type="button"
                    onClick={sortConnectedIntegrationsFirst}
                    className="min-h-[36px] px-2.5 rounded-xl text-[11px] font-bold bg-emerald-500/10 text-emerald-700 dark:text-emerald-400 border border-emerald-500/20 hover:bg-emerald-500/15 transition-colors flex items-center gap-1 cursor-pointer"
                  >
                    <span className="material-symbols-outlined text-[15px] leading-none">vertical_align_top</span>
                    <span>{language === 'es' ? 'Activas arriba' : 'Active first'}</span>
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => {
                    triggerSelection();
                    setIsReorderingIntegrations((prev) => !prev);
                  }}
                  className={`min-h-[36px] px-3 rounded-xl text-[11px] font-bold border transition-colors flex items-center gap-1.5 cursor-pointer ${
                    isReorderingIntegrations
                      ? 'bg-primary text-on-primary border-primary'
                      : 'bg-surface-container-low text-on-surface border-outline-variant/20 hover:bg-surface-container-high/70'
                  }`}
                >
                  <span className="material-symbols-outlined text-[16px] leading-none">
                    {isReorderingIntegrations ? 'check' : 'swap_vert'}
                  </span>
                  <span>
                    {isReorderingIntegrations
                      ? (language === 'es' ? 'Listo' : 'Done')
                      : (language === 'es' ? 'Ordenar' : 'Reorder')}
                  </span>
                </button>
              </div>
            </div>
          )}

          {activeSettingsTab === 'general' && (
          <>
          {/* Card 1: Perfil y Preferencias */}
          <section className="alpine-panel settings-profile p-4 sm:p-6 space-y-4">
            <div className="flex items-center gap-3 border-b border-outline-variant/40 pb-4">
              <div className="w-14 h-14 rounded-xl bg-surface-container overflow-hidden shrink-0 relative">
                {user?.photoURL ? (
                  <img 
                    src={user.photoURL.replace('=s96-c', '=s400-c')} 
                    alt="Profile" 
                    className="w-full h-full object-cover" 
                    referrerPolicy="no-referrer" 
                  />
                ) : (
                  <span className="material-symbols-outlined text-on-surface-variant flex items-center justify-center h-full text-5xl">person</span>
                )}
              </div>
              <div className="min-w-0 flex-1">
                <h3 className="text-lg font-extrabold text-on-surface break-words">{user?.displayName || 'Adventurer'}</h3>
                <p className="text-sm text-on-surface-variant break-all">{user?.email}</p>
              </div>
            </div>

            <div className="flex flex-col gap-2">
              <label htmlFor="settings-language" className="text-sm font-bold text-on-surface-variant">{t('language')}</label>
              <div className="relative group">
                <select 
                  id="settings-language"
                  value={language}
                  onChange={(e) => setLanguage(e.target.value as Language)}
                  className="w-full bg-surface-container-low border-none rounded-xl px-4 py-3 text-sm font-bold text-primary focus:ring-2 focus:ring-primary/20 appearance-none transition-all"
                >
                  <option value="es">{t('spanish')}</option>
                  <option value="en">{t('english')}</option>
                  <option value="fr">{t('french')}</option>
                </select>
                <span className="material-symbols-outlined absolute right-3 top-1/2 -translate-y-1/2 text-on-surface-variant pointer-events-none text-lg">expand_more</span>
              </div>
            </div>

            <SettingToggleRow
              icon="vibration"
              title={t('haptics')}
              subtitle={language === 'es' ? 'Respuesta táctil en botones, popups, mapas y navegación' : 'Tactile feedback on buttons, popups, maps, and navigation'}
              enabled={hapticsEnabled}
              onToggle={toggleHaptics}
              onTitleClick={() => triggerImpact('medium', true)}
              onIconClick={() => triggerImpact('medium', true)}
            />

            <div className="settings-appearance">
              <div
                onClick={handleDarkModeIconClick}
                className="flex flex-col gap-1 min-w-0 cursor-pointer select-none"
              >
                <div className="flex items-center gap-3">
                  <span aria-hidden="true" className="material-symbols-outlined text-primary">
                    {themePreference === 'light' ? 'light_mode' : themePreference === 'dark' ? 'dark_mode' : 'contrast'}
                  </span>
                  <span className="text-sm font-bold text-primary">
                    {language === 'es' ? 'Apariencia' : language === 'fr' ? 'Apparence' : 'Appearance'}
                  </span>
                </div>
                <span className="text-xs text-on-surface-variant font-medium ms-8">
                  {themePreference === 'light'
                    ? (language === 'es' ? 'Claro' : language === 'fr' ? 'Clair' : 'Light')
                    : themePreference === 'dark'
                      ? (language === 'es' ? 'Oscuro' : language === 'fr' ? 'Sombre' : 'Dark')
                      : (language === 'es' ? 'Automático del sistema' : language === 'fr' ? 'Automatique (système)' : 'System automatic')}
                </span>
              </div>
              <div
                role="group"
                aria-label={language === 'es' ? 'Apariencia' : language === 'fr' ? 'Apparence' : 'Appearance'}
                className="settings-theme-options"
              >
                {[
                  {
                    value: 'light',
                    icon: 'light_mode',
                    label: language === 'es' ? 'Claro' : language === 'fr' ? 'Clair' : 'Light'
                  },
                  {
                    value: 'system',
                    icon: 'contrast',
                    label: language === 'es' ? 'Sistema' : language === 'fr' ? 'Système' : 'System'
                  },
                  {
                    value: 'dark',
                    icon: 'dark_mode',
                    label: language === 'es' ? 'Oscuro' : language === 'fr' ? 'Sombre' : 'Dark'
                  }
                ].map((opt) => {
                  const isSelected = themePreference === opt.value;
                  return (
                    <button
                      key={opt.value}
                      type="button"
                      aria-pressed={isSelected}
                      aria-label={opt.label}
                      title={opt.label}
                      data-haptic="selection"
                      onClick={() => changeTheme(opt.value)}
                      className="settings-theme-option"
                    >
                      <span className="material-symbols-outlined" aria-hidden="true">{opt.icon}</span>
                      <span>{opt.label}</span>
                    </button>
                  );
                })}
              </div>
            </div>

            <SettingToggleRow
              icon="tooltip"
              title={t('popupPersistence')}
              subtitle={t('popupPersistenceDesc')}
              enabled={popupPersistence}
              onToggle={togglePopupPersistence}
              onTitleClick={handlePopupTitleClick}
            />

            {smartPinAuditEnabled && (
              <SettingToggleRow
                icon="auto_fix_high"
                title={t('smartPinAudit')}
                subtitle={t('smartPinAuditDesc')}
                enabled={smartPinAuditEnabled}
                onToggle={() => {
                  const nextVal = !smartPinAuditEnabled;
                  setSmartPinAuditEnabled(nextVal);
                  localStorage.setItem('smartPinAuditEnabled', nextVal ? 'true' : 'false');
                  triggerImpact('light');
                }}
              />
            )}

            {debugModeEnabled && (
              <SettingToggleRow
                icon="bug_report"
                title={t('debugMode')}
                subtitle={t('debugModeDesc')}
                enabled={debugModeEnabled}
                onToggle={toggleDebugMode}
              />
            )}

            <SettingToggleRow
              icon="auto_awesome"
              title={t('styleDetection')}
              enabled={styleDetectionEnabled}
              onToggle={toggleStyleDetection}
            />

            <div className="grid grid-cols-2 gap-4 mt-4 pt-4 border-t border-outline-variant/10">
              <button 
                onClick={() => navigate('/gear')}
                className="flex flex-col items-center justify-center gap-2 bg-surface-container-low p-4 rounded-2xl border border-outline-variant/10 hover:bg-surface-container-highest transition-colors active:scale-95"
              >
                <span className="material-symbols-outlined text-3xl text-primary">backpack</span>
                <span className="text-sm font-bold text-primary">{t('myGear')}</span>
              </button>
              <button 
                onClick={() => navigate('/library')}
                className="flex flex-col items-center justify-center gap-2 bg-surface-container-low p-4 rounded-2xl border border-outline-variant/10 hover:bg-surface-container-highest transition-colors active:scale-95"
              >
                <span className="material-symbols-outlined text-3xl text-primary">menu_book</span>
                <span className="text-sm font-bold text-primary">{t('library')}</span>
              </button>
            </div>

            <button 
              onClick={signOut}
              className="w-full bg-error/10 text-error font-bold py-3 rounded-xl hover:bg-error/20 active:scale-[0.98] transition-all flex items-center justify-center gap-2 cursor-pointer"
            >
              <span className="material-symbols-outlined text-lg">logout</span>
              {t('logout')}
            </button>

          </section>
          </>
          )}

          {activeSettingsTab === 'integrations' && (
          <>
          {/* Card 8.5: Integración con Strava */}
          <section
            style={{ order: integrationOrder.indexOf('strava') }}
            className={`settings-integration-card bg-surface-container-lowest rounded-2xl border border-outline-variant/15 shadow-xs overflow-hidden ${isIntegrationHidden('strava', isStravaCollapsed) ? 'hidden' : ''}`}
          >
            <div
              className="px-3.5 py-2.5 sm:px-4 sm:py-3 flex items-center justify-between gap-2.5 cursor-pointer hover:bg-surface-container-low/40 transition-colors"
              onClick={() => {
                setIsStravaCollapsed(!isStravaCollapsed);
                triggerImpact('light');
              }}
            >
              <div className="flex items-center gap-3 min-w-0">
                <div className="w-9 h-9 rounded-xl bg-orange-500/15 flex items-center justify-center text-orange-600 dark:text-orange-500 shrink-0">
                  {getBrandLogoSvg('strava', "w-5 h-5 text-orange-600 dark:text-orange-500")}
                </div>
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <h3 className="text-sm font-bold text-primary truncate">Strava</h3>
                    {isStravaConnected && (
                      <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-full text-[10px] font-bold bg-emerald-500/10 text-emerald-700 dark:text-emerald-400 shrink-0">
                        <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" />
                        {language === 'es' ? 'Conectado' : 'Connected'}
                      </span>
                    )}
                  </div>
                  <p className="text-[11px] text-on-surface-variant/75 truncate">
                    {language === 'es' ? 'Importa actividades y GPX' : 'Import activities & GPX'}
                  </p>
                </div>
              </div>
              <div className="flex items-center gap-1 shrink-0">
                {renderIntegrationReorderControls('strava')}
                <button
                  type="button"
                  aria-label={isStravaCollapsed ? 'Expandir Strava' : 'Contraer Strava'}
                  className="w-8 h-8 flex items-center justify-center text-on-surface-variant hover:bg-surface-container-high rounded-full transition-colors"
                >
                  <motion.span
                    animate={{ rotate: isStravaCollapsed ? 0 : 180 }}
                    transition={{ duration: 0.2 }}
                    className="material-symbols-outlined text-xl leading-none block"
                  >
                    expand_more
                  </motion.span>
                </button>
              </div>
            </div>

            <AnimatePresence initial={false}>
              {!isStravaCollapsed && (
                <motion.div
                  initial={{ height: 0, opacity: 0 }}
                  animate={{ height: 'auto', opacity: 1 }}
                  exit={{ height: 0, opacity: 0 }}
                  transition={{ duration: 0.2, ease: 'easeInOut' }}
                  className="px-3.5 pb-4 pt-3.5 sm:px-5 sm:pb-5 sm:pt-4 border-t border-outline-variant/10 space-y-3.5"
                >
                  {isStravaConnected ? (
                    <div className="space-y-3">
                      <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-2.5 bg-orange-500/5 p-3 rounded-xl border border-orange-500/15">
                        <div className="flex items-center gap-2.5 min-w-0">
                          <div className="w-7 h-7 rounded-full bg-orange-500 flex items-center justify-center text-white shrink-0">
                            {getBrandLogoSvg('strava', "w-3.5 h-3.5 text-white")}
                          </div>
                          <div className="min-w-0">
                            <h4 className="text-xs font-bold text-primary leading-tight truncate">
                              {settings.stravaConfig.athleteName || 'Atleta de Strava'}
                            </h4>
                            <p className="text-[10px] text-on-surface-variant font-medium">
                              {language === 'es' ? 'Cuenta conectada' : 'Account connected'}
                            </p>
                          </div>
                        </div>
                        
                        <div className="flex items-center gap-1.5 w-full sm:w-auto">
                          <button
                            onClick={() => loadStravaActivities()}
                            disabled={fetchingStrava}
                            className="flex-1 sm:flex-initial min-h-[36px] bg-surface-container hover:bg-surface-container-high text-on-surface text-[11px] font-bold px-3 rounded-xl transition-all flex items-center justify-center gap-1 whitespace-nowrap cursor-pointer"
                          >
                            <span className={`material-symbols-outlined text-sm ${fetchingStrava ? 'animate-spin' : ''}`}>rotate_right</span>
                            {language === 'es' ? 'Recargar' : 'Refresh'}
                          </button>
                          <button
                            onClick={handleDisconnectStrava}
                            className="flex-1 sm:flex-initial min-h-[36px] bg-error/10 hover:bg-error/20 text-error text-[11px] font-bold px-3 rounded-xl transition-all flex items-center justify-center gap-1 whitespace-nowrap cursor-pointer"
                          >
                            <span className="material-symbols-outlined text-sm">link_off</span>
                            {language === 'es' ? 'Desconectar' : 'Disconnect'}
                          </button>
                        </div>
                      </div>

                      {/* Opción de enlace de actividad en notas */}
                      <div className="flex items-center justify-between px-3.5 py-2.5 bg-surface-container-low rounded-xl border border-outline-variant/10">
                        <span className="text-xs font-bold text-primary pr-3">
                          {language === 'es' ? 'Enlaces de actividad en notas' : 'Include activity link in notes'}
                        </span>
                        <button
                          onClick={toggleStravaLinkInNotes}
                          className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors duration-200 ease-in-out focus:outline-none ${
                            settings.stravaConfig.includeLinkInNotes !== false ? 'bg-orange-500' : 'bg-outline-variant/50'
                          }`}
                        >
                          <span
                            className={`pointer-events-none inline-block h-5 w-5 transform rounded-full bg-white shadow ring-0 transition duration-200 ease-in-out ${
                              settings.stravaConfig.includeLinkInNotes !== false ? 'translate-x-5' : 'translate-x-0'
                            }`}
                          />
                        </button>
                      </div>

                      {fetchingStrava ? (
                        <div className="flex flex-col items-center justify-center py-6">
                          <div className="animate-spin rounded-full h-7 w-7 border-b-2 border-orange-500"></div>
                          <p className="text-xs text-on-surface-variant font-bold mt-2">
                            {language === 'es' ? 'Obteniendo actividades de Strava...' : 'Fetching activities from Strava...'}
                          </p>
                        </div>
                      ) : (
                        <div className="space-y-2.5">
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-[10px] uppercase tracking-wider font-black text-on-surface-variant/80">
                              {language === 'es' ? 'Actividades recientes' : 'Recent activities'}
                            </span>
                            {stravaActivities.length > 0 && (
                              <button
                                onClick={importAllStravaActivities}
                                disabled={stravaImporting}
                                className="text-xs font-extrabold text-orange-600 dark:text-orange-400 hover:underline flex items-center gap-1 cursor-pointer"
                              >
                                <span className="material-symbols-outlined text-sm">cloud_upload</span>
                                {language === 'es' ? 'Importar todas' : 'Import all'}
                              </button>
                            )}
                          </div>

                          {stravaTokenExpired && (
                            <div role="alert" className="flex items-center gap-2 rounded-xl border border-error/30 bg-error/10 px-3 py-2 text-xs font-semibold text-error">
                              <span className="material-symbols-outlined text-sm">lock_clock</span>
                              <span>{language === 'es' ? 'El token de Strava ha caducado. Vuelve a conectar la cuenta.' : 'The Strava token expired. Reconnect your account.'}</span>
                            </div>
                          )}
                          {stravaActivities.length === 0 ? (
                            <div className="flex flex-col gap-1.5 text-xs text-on-surface-variant bg-surface-container-low p-3.5 rounded-xl text-center">
                              <span className="font-extrabold text-primary material-symbols-outlined text-3xl opacity-50">directions_run</span>
                              <span>
                                {language === 'es' 
                                  ? 'No se encontraron actividades de Strava.' 
                                  : 'No Strava activities found.'}
                              </span>
                            </div>
                          ) : (
                            <>
                              <div ref={stravaListRef} onScroll={handleStravaListScroll} className="max-h-72 overflow-y-auto space-y-1.5 pr-1">
                                {stravaActivities.map((sa) => {
                                  const saIdStr = String(sa.id);
                                  const isAlreadyImported = importedStravaIds.has(saIdStr) || activities.some(
                                    a => a.stravaId === saIdStr ||
                                         a.referenceUrl === `strava://activities/${saIdStr}` ||
                                         a.referenceUrl === `https://www.strava.com/activities/${saIdStr}` ||
                                         (a.comment && a.comment.includes(`strava.com/activities/${saIdStr}`))
                                  );
                                  const dateObj = new Date(sa.start_date_local || sa.start_date);
                                  const dateFmt = dateObj.toLocaleDateString(language === 'es' ? 'es-ES' : 'en-US', {
                                    day: 'numeric',
                                    month: 'short',
                                  });
                                  const mappedType = mapStravaToAppType(sa.type || sa.sport_type);
                                  const dist = sa.distance ? (sa.distance / 1000).toFixed(1) : '0';
                                  const elev = sa.total_elevation_gain ? Math.round(sa.total_elevation_gain) : '0';

                                  return (
                                    <div
                                      key={sa.id}
                                      className="flex items-center justify-between gap-2.5 px-3 py-2.5 bg-surface-container-low rounded-xl border border-outline-variant/10"
                                    >
                                      <div className="min-w-0">
                                        <div className="flex items-center gap-1.5 flex-wrap">
                                          <span className="text-[10px] text-on-surface-variant font-extrabold bg-surface-container px-1.5 py-0.5 rounded">
                                            {dateFmt}
                                          </span>
                                          <span className="text-[10px] text-orange-600 bg-orange-500/10 px-1.5 py-0.5 rounded font-black uppercase">
                                            {mappedType}
                                          </span>
                                          {(sa.map?.summary_polyline || sa.hasGpx) && (
                                            <span className="material-symbols-outlined text-xs text-orange-600 dark:text-orange-400" title="Ruta GPX">
                                              route
                                            </span>
                                          )}
                                        </div>
                                        <h5 className="text-xs font-bold text-primary truncate mt-0.5">
                                          {sa.name}
                                        </h5>
                                        <p className="text-[10px] text-on-surface-variant font-medium">
                                          {dist} km • {elev} m+
                                        </p>
                                      </div>

                                      <div className="shrink-0">
                                        {isAlreadyImported ? (
                                          <span className="min-h-[32px] text-[10px] font-black text-emerald-600 bg-emerald-500/10 border border-emerald-500/20 px-2.5 rounded-xl flex items-center gap-1">
                                            <span className="material-symbols-outlined text-xs font-bold">check</span>
                                            {language === 'es' ? 'Importada' : 'Imported'}
                                          </span>
                                        ) : (
                                          <button
                                            onClick={() => importStravaActivity(sa)}
                                            disabled={stravaImporting}
                                            className="min-h-[34px] bg-orange-500 hover:bg-orange-600 disabled:bg-orange-300 text-white text-[11px] font-bold px-3 rounded-xl transition-all active:scale-95 flex items-center gap-1 shadow-xs shrink-0 cursor-pointer"
                                          >
                                            <span className="material-symbols-outlined text-xs font-bold">cloud_download</span>
                                            {language === 'es' ? 'Importar' : 'Import'}
                                          </button>
                                        )}
                                      </div>
                                    </div>
                                  );
                                })}
                              </div>
                              {hasMoreStrava && isStravaListAtEnd && (
                                <button type="button" onClick={() => loadStravaActivities(undefined, stravaPage + 1)} disabled={fetchingStrava} className="w-full min-h-[38px] rounded-xl border border-orange-500/20 px-3 py-2 text-xs font-bold text-orange-600 hover:bg-orange-500/10 disabled:opacity-50 cursor-pointer">
                                  {fetchingStrava ? (language === 'es' ? 'Cargando...' : 'Loading...') : (language === 'es' ? 'Cargar más actividades' : 'Load more activities')}
                                </button>
                              )}
                            </>
                          )}
                        </div>
                      )}
                    </div>
                  ) : (
                    <div className="space-y-3">
                      <details className="bg-orange-500/5 border border-orange-500/15 rounded-xl overflow-hidden group">
                        <summary className="px-3 py-2.5 text-xs font-bold text-orange-700 dark:text-orange-400 flex items-center justify-between gap-2 cursor-pointer select-none list-none">
                          <span className="flex items-center gap-1.5">
                            <span className="material-symbols-outlined text-sm">info</span>
                            {language === 'es' ? 'Cómo configurar credenciales de Strava' : 'How to configure Strava credentials'}
                          </span>
                          <span className="material-symbols-outlined text-base transition-transform group-open:rotate-180">expand_more</span>
                        </summary>
                        <ul className="px-3.5 pb-3 pt-1 text-[11px] list-disc list-inside space-y-1 text-on-surface-variant/90 leading-snug border-t border-orange-500/10">
                          <li>
                            {language === 'es' 
                              ? 'Crea tu app en strava.com/settings/api' 
                              : 'Register your app at strava.com/settings/api'}
                          </li>
                          <li className="break-all">
                            {language === 'es' 
                              ? 'Dominio de Autorización: ais-pre-h6tfc53dsnxj4nqcunv7bb-486663420920.europe-west2.run.app' 
                              : 'Authorization Domain: ais-pre-h6tfc53dsnxj4nqcunv7bb-486663420920.europe-west2.run.app'}
                          </li>
                          <li>
                            {language === 'es' 
                              ? 'Introduce tu Client ID y Client Secret abajo y guarda antes de conectar.' 
                              : 'Enter your Client ID & Client Secret below and save before connecting.'}
                          </li>
                        </ul>
                      </details>

                      <div className="bg-surface-container-low/70 p-3.5 rounded-xl border border-outline-variant/10 space-y-2.5">
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                          <div className="space-y-1">
                            <label className="text-[10px] font-bold text-on-surface-variant block">
                              Client ID
                            </label>
                            <input
                              type="text"
                              placeholder="Ej. 123456"
                              value={customClientIdInput}
                              onChange={(e) => setCustomClientIdInput(e.target.value.trim())}
                              className="w-full text-xs px-3 py-2 rounded-xl bg-surface-container-lowest border border-outline-variant/20 focus:outline-none focus:ring-1 focus:ring-orange-500/50 text-primary font-bold"
                            />
                          </div>
                          <div className="space-y-1">
                            <label className="text-[10px] font-bold text-on-surface-variant block">
                              Client Secret
                            </label>
                            <input
                              type="password"
                              placeholder={customClientSecretInput ? "••••••••••••••••" : "Introduce tu Client Secret"}
                              value={customClientSecretInput}
                              onChange={(e) => setCustomClientSecretInput(e.target.value.trim())}
                              className="w-full text-xs px-3 py-2 rounded-xl bg-surface-container-lowest border border-outline-variant/20 focus:outline-none focus:ring-1 focus:ring-orange-500/50 text-primary font-medium"
                            />
                          </div>
                        </div>

                        <div className="space-y-1">
                          <label className="text-[10px] font-bold text-on-surface-variant block">
                            {language === 'es' ? 'Dominio de Callback (Strava)' : 'Authorization Callback Domain'}
                          </label>
                          <div className="flex gap-1.5">
                            <input
                              type="text"
                              readOnly
                              value="ais-pre-h6tfc53dsnxj4nqcunv7bb-486663420920.europe-west2.run.app"
                              className="flex-1 min-w-0 text-[11px] px-3 py-2 rounded-xl bg-surface-container-lowest border border-outline-variant/20 focus:outline-none text-primary/70 font-mono truncate"
                            />
                            <button
                              type="button"
                              onClick={() => {
                                const domainToCopy = 'ais-pre-h6tfc53dsnxj4nqcunv7bb-486663420920.europe-west2.run.app';
                                navigator.clipboard.writeText(domainToCopy);
                                showToast(language === 'es' ? '¡Copiado al portapapeles!' : 'Copied to clipboard!', 'info');
                              }}
                              aria-label={language === 'es' ? 'Copiar dominio' : 'Copy domain'}
                              className="min-w-[40px] min-h-[40px] px-2.5 bg-orange-500/10 hover:bg-orange-500/20 text-orange-600 rounded-xl transition-all flex items-center justify-center shrink-0 cursor-pointer"
                            >
                              <span className="material-symbols-outlined text-[18px]">content_copy</span>
                            </button>
                          </div>
                        </div>

                        <div className="flex items-center gap-2 pt-0.5 flex-wrap">
                          <button
                            type="button"
                            onClick={saveCustomStravaApiCredentials}
                            disabled={isSavingCustomApi}
                            className="min-h-[36px] px-3 bg-orange-500/10 hover:bg-orange-500/20 text-orange-600 dark:text-orange-400 text-xs font-bold rounded-xl transition-all cursor-pointer"
                          >
                            {isSavingCustomApi 
                              ? (language === 'es' ? 'Guardando...' : 'Saving...')
                              : (language === 'es' ? 'Guardar credenciales' : 'Save credentials')}
                          </button>
                          {(customClientIdInput || customClientSecretInput) && (
                            <button
                              type="button"
                              onClick={clearCustomStravaApiCredentials}
                              disabled={isSavingCustomApi}
                              className="min-h-[36px] px-3 bg-error/10 hover:bg-error/15 text-error text-xs font-bold rounded-xl transition-all cursor-pointer"
                            >
                              {language === 'es' ? 'Restablecer' : 'Reset'}
                            </button>
                          )}
                        </div>
                      </div>

                      <button
                        onClick={handleConnectStrava}
                        className="w-full min-h-[44px] bg-orange-600 hover:bg-orange-700 text-white font-extrabold py-2.5 rounded-xl shadow-sm active:scale-[0.98] transition-all flex items-center justify-center gap-2 text-xs cursor-pointer"
                      >
                        <span className="material-symbols-outlined text-base leading-none font-bold">link</span>
                        {language === 'es' ? 'Conectar con Strava' : 'Connect with Strava'}
                      </button>

                      {debugModeEnabled && (
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            setShowStravaDebugModal(true);
                            triggerImpact('light');
                          }}
                          className="w-full min-h-[40px] bg-orange-500/10 hover:bg-orange-500/20 text-orange-600 dark:text-orange-400 border border-orange-500/30 rounded-xl px-4 py-2 text-xs font-bold flex items-center justify-center gap-2 transition-all cursor-pointer"
                        >
                          <span className="material-symbols-outlined text-base font-bold">terminal</span>
                          <span>{t('stravaDebugButton') || (language === 'es' ? 'Depuración Strava' : 'Strava Debugger')}</span>
                        </button>
                      )}
                    </div>
                  )}
                </motion.div>
              )}
            </AnimatePresence>
          </section>

          {/* Card 8.55: Integración con Amigos (Friend Activities Sync) */}
          <section
            id="section-friends-sync"
            style={{ order: integrationOrder.indexOf('friends') }}
            className={`settings-integration-card bg-surface-container-lowest rounded-2xl border border-outline-variant/15 shadow-xs overflow-hidden w-full max-w-full ${isIntegrationHidden('friends', isFriendsCollapsed) ? 'hidden' : ''}`}
          >
            <div
              className="px-3.5 py-2.5 sm:px-4 sm:py-3 flex items-center justify-between gap-2.5 cursor-pointer hover:bg-surface-container-low/40 transition-colors max-w-full"
              onClick={() => {
                const nextVal = !isFriendsCollapsed;
                setIsFriendsCollapsed(nextVal);
                triggerImpact('light');
                if (!nextVal && user?.email && friendActivities.length === 0 && !friendActivitiesSearched) {
                  handleSearchFriendActivities();
                }
              }}
            >
              <div className="flex items-center gap-3 min-w-0">
                <div className="w-9 h-9 rounded-xl bg-indigo-500/15 flex items-center justify-center text-indigo-600 dark:text-indigo-400 shrink-0">
                  <span className="material-symbols-outlined text-[20px]">group</span>
                </div>
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <h3 className="text-sm font-bold text-primary truncate">
                      {language === 'es' ? 'Amigos' : 'Friends'}
                    </h3>
                    {unimportedFriendsCount > 0 && (
                      <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-full text-[10px] font-bold bg-indigo-500/15 text-indigo-600 dark:text-indigo-400 shrink-0">
                        {unimportedFriendsCount} {language === 'es' ? 'nuevas' : 'new'}
                      </span>
                    )}
                  </div>
                  <p className="text-[11px] text-on-surface-variant/75 truncate">
                    {language === 'es'
                      ? 'Actividades donde te etiquetaron'
                      : 'Activities where friends tagged you'}
                  </p>
                </div>
              </div>
              <div className="flex items-center gap-1 shrink-0">
                {renderIntegrationReorderControls('friends')}
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    setShowFriendSyncInfoModal(true);
                    triggerImpact('light');
                  }}
                  title={language === 'es' ? 'Cómo funciona la sincronización con amigos' : 'How friend sync works'}
                  className="w-8 h-8 flex items-center justify-center text-indigo-600 dark:text-indigo-400 hover:bg-indigo-500/10 rounded-full transition-colors cursor-pointer"
                >
                  <span className="material-symbols-outlined text-[18px] leading-none block">help_outline</span>
                </button>
                <button
                  type="button"
                  aria-label={isFriendsCollapsed ? 'Expandir Amigos' : 'Contraer Amigos'}
                  className="w-8 h-8 flex items-center justify-center text-on-surface-variant hover:bg-surface-container-high rounded-full transition-colors"
                >
                  <motion.span
                    animate={{ rotate: isFriendsCollapsed ? 0 : 180 }}
                    transition={{ duration: 0.2 }}
                    className="material-symbols-outlined text-xl leading-none block"
                  >
                    expand_more
                  </motion.span>
                </button>
              </div>
            </div>

            <AnimatePresence initial={false}>
              {!isFriendsCollapsed && (
                <motion.div
                  initial={{ height: 0, opacity: 0 }}
                  animate={{ height: 'auto', opacity: 1 }}
                  exit={{ height: 0, opacity: 0 }}
                  transition={{ duration: 0.2, ease: 'easeInOut' }}
                  className="px-3.5 pb-4 pt-3.5 sm:px-5 sm:pb-5 sm:pt-4 border-t border-outline-variant/10 space-y-3.5 overflow-hidden max-w-full"
                >
                  {/* Your Google Email Banner */}
                  <div className="bg-indigo-500/5 px-3 py-2.5 rounded-xl border border-indigo-500/15 flex items-center justify-between gap-2.5 max-w-full overflow-hidden">
                    <div className="flex items-center gap-2.5 min-w-0 flex-1">
                      <div className="w-7 h-7 rounded-lg bg-indigo-500/15 flex items-center justify-center text-indigo-600 dark:text-indigo-400 shrink-0">
                        <span className="material-symbols-outlined text-base">alternate_email</span>
                      </div>
                      <div className="min-w-0 flex-1">
                        <span className="text-[10px] font-bold text-indigo-600 dark:text-indigo-400 block leading-tight">
                          {language === 'es' ? 'Tu correo para etiquetarte' : 'Your email for friend tags'}
                        </span>
                        <p className="text-xs font-bold text-primary truncate">
                          {user?.email || (language === 'es' ? 'No disponible' : 'Not available')}
                        </p>
                      </div>
                    </div>

                    {user?.email && (
                      <button
                        type="button"
                        onClick={() => {
                          if (user.email) {
                            navigator.clipboard.writeText(user.email);
                            setFriendEmailCopied(true);
                            triggerImpact('light');
                            setTimeout(() => setFriendEmailCopied(false), 2000);
                          }
                        }}
                        className="min-h-[34px] px-2.5 rounded-xl bg-surface-container hover:bg-surface-container-high text-on-surface text-[11px] font-bold transition-all flex items-center gap-1 shrink-0 cursor-pointer"
                      >
                        <span className="material-symbols-outlined text-sm">
                          {friendEmailCopied ? 'check' : 'content_copy'}
                        </span>
                        <span>{friendEmailCopied 
                          ? (language === 'es' ? 'Copiado' : 'Copied') 
                          : (language === 'es' ? 'Copiar' : 'Copy')}</span>
                      </button>
                    )}
                  </div>

                  {/* Firebase Auth status notice if currentUser is null */}
                  {!auth.currentUser && (
                    <div className="bg-amber-500/10 border border-amber-500/25 p-3.5 rounded-2xl flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 max-w-full overflow-hidden">
                      <div className="flex items-start gap-2.5 min-w-0 flex-1">
                        <span className="material-symbols-outlined text-amber-600 dark:text-amber-400 text-xl shrink-0 mt-0.5">
                          sync_problem
                        </span>
                        <div className="min-w-0">
                          <p className="text-xs font-bold text-amber-900 dark:text-amber-200">
                            {language === 'es' ? 'Sesión de Firebase requerida para sincronizar' : 'Firebase session required to sync'}
                          </p>
                          <p className="text-[11px] text-amber-800/80 dark:text-amber-300/80 mt-0.5">
                            {language === 'es'
                              ? 'Para buscar actividades en la nube compartidas con tu correo, inicia sesión con tu cuenta de Google.'
                              : 'To search cloud activities shared with your email, sign in with your Google account.'}
                          </p>
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={async () => {
                          try {
                            await signIn();
                          } catch (e) {
                            console.error("Sign in failed:", e);
                          }
                        }}
                        className="px-3.5 py-2 sm:py-1.5 rounded-xl bg-amber-600 hover:bg-amber-700 text-white text-xs font-black transition-all shadow-xs cursor-pointer shrink-0 whitespace-nowrap self-stretch sm:self-center flex items-center justify-center gap-1.5"
                      >
                        <span className="material-symbols-outlined text-sm">login</span>
                        {language === 'es' ? 'Conectar con Google' : 'Connect with Google'}
                      </button>
                    </div>
                  )}

                  {/* Tab Selector */}
                  <div className="flex bg-surface-container/60 p-1 rounded-2xl border border-outline-variant/10 max-w-full">
                    <button
                      type="button"
                      onClick={() => {
                        setActiveFriendsTab('activities');
                        triggerImpact('light');
                      }}
                      className={`flex-1 py-2 px-2 sm:px-3 rounded-xl text-xs font-extrabold transition-all flex items-center justify-center gap-1.5 min-w-0 ${
                        activeFriendsTab === 'activities'
                          ? 'bg-surface-container-lowest text-primary shadow-sm border border-outline-variant/10'
                          : 'text-on-surface-variant hover:text-on-surface'
                      }`}
                    >
                      <span className="material-symbols-outlined text-base shrink-0">explore</span>
                      <span className="truncate">
                        {language === 'es' ? 'Actividades' : 'Activities'}
                      </span>
                      <span className="hidden sm:inline">
                        {language === 'es' ? 'de Amigos' : 'with Friends'}
                      </span>
                      {friendActivities.length > 0 && (
                        <span className="px-1.5 py-0.2 rounded-full bg-indigo-500/20 text-indigo-600 dark:text-indigo-400 text-[10px] shrink-0">
                          {friendActivities.length}
                        </span>
                      )}
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setActiveFriendsTab('directory');
                        triggerImpact('light');
                      }}
                      className={`flex-1 py-2 px-2 sm:px-3 rounded-xl text-xs font-extrabold transition-all flex items-center justify-center gap-1.5 min-w-0 ${
                        activeFriendsTab === 'directory'
                          ? 'bg-surface-container-lowest text-primary shadow-sm border border-outline-variant/10'
                          : 'text-on-surface-variant hover:text-on-surface'
                      }`}
                    >
                      <span className="material-symbols-outlined text-base shrink-0">contacts</span>
                      <span className="truncate">
                        {language === 'es' ? 'Directorio' : 'Directory'}
                      </span>
                      <span className="hidden sm:inline">
                        {language === 'es' ? 'de Compañeros' : 'of Companions'}
                      </span>
                    </button>
                  </div>

                  {/* TAB 1: ACTIVITIES */}
                  {activeFriendsTab === 'activities' && (
                    <div className="space-y-4">
                      {/* Search Bar & Action */}
                      <div className="flex flex-col sm:flex-row gap-2">
                        <div className="relative flex-1">
                          <span className="material-symbols-outlined absolute left-3 top-1/2 -translate-y-1/2 text-on-surface-variant/60 text-lg">
                            search
                          </span>
                          <input
                            type="email"
                            placeholder={language === 'es' ? 'Filtrar por correo de amigo (opcional)...' : 'Filter by friend email (optional)...'}
                            value={friendSearchEmail}
                            onChange={(e) => setFriendSearchEmail(e.target.value)}
                            onKeyDown={(e) => {
                              if (e.key === 'Enter') handleSearchFriendActivities();
                            }}
                            className="w-full pl-9 pr-3 py-2.5 rounded-xl bg-surface-container-lowest border border-outline-variant/20 focus:outline-none focus:ring-2 focus:ring-indigo-500/20 text-xs text-primary font-medium"
                          />
                        </div>
                        <button
                          type="button"
                          onClick={handleSearchFriendActivities}
                          disabled={fetchingFriendActivities}
                          className="bg-indigo-600 hover:bg-indigo-700 disabled:bg-indigo-300 text-white text-xs font-black px-4 py-2.5 rounded-xl transition-all active:scale-95 flex items-center justify-center gap-1.5 shadow-sm cursor-pointer whitespace-nowrap"
                        >
                          {fetchingFriendActivities ? (
                            <>
                              <div className="w-3.5 h-3.5 border-2 border-white/20 border-t-white rounded-full animate-spin" />
                              {language === 'es' ? 'Buscando...' : 'Searching...'}
                            </>
                          ) : (
                            <>
                              <span className="material-symbols-outlined text-base">rotate_right</span>
                              {language === 'es' ? 'Buscar Actividades' : 'Search Activities'}
                            </>
                          )}
                        </button>
                      </div>

                      {/* Results Display */}
                      {fetchingFriendActivities ? (
                        <div className="flex flex-col items-center justify-center py-10 space-y-3 bg-surface-container-low/40 rounded-2xl">
                          <div className="w-8 h-8 border-3 border-indigo-500/20 border-t-indigo-600 rounded-full animate-spin" />
                          <p className="text-xs text-on-surface-variant font-medium">
                            {language === 'es' ? 'Buscando actividades de tus amigos...' : 'Searching friend activities...'}
                          </p>
                        </div>
                      ) : friendSyncError ? (
                        <FriendActivityCard
                          isRestricted={true}
                          permissionError={friendSyncError}
                          onRetry={handleSearchFriendActivities}
                          onRequestAccess={() => {
                            showToast(
                              language === 'es'
                                ? '¡Correo copiado! Envíalo a tu compañero para que te añada a la actividad'
                                : 'Email copied! Send it to your friend so they can tag you in the activity',
                              'success'
                            );
                          }}
                          userEmail={user?.email}
                          friendEmail={friendSearchEmail}
                          language={language}
                        />
                      ) : friendActivitiesSearched && friendActivities.length === 0 ? (
                        <div className="p-6 rounded-2xl bg-surface-container-low/50 border border-outline-variant/10 text-center space-y-2">
                          <span className="material-symbols-outlined text-4xl text-indigo-500/60 block">
                            person_search
                          </span>
                          <h4 className="text-sm font-bold text-primary">
                            {language === 'es' ? 'No se encontraron actividades' : 'No activities found'}
                          </h4>
                          <p className="text-xs text-on-surface-variant/80 max-w-md mx-auto leading-relaxed">
                            {language === 'es'
                              ? 'Ningún amigo te ha etiquetado aún con tu correo (' + (user?.email || '') + '). Recuerda que tus amigos deben incluir tu correo en su lista de compañeros al subir la actividad.'
                              : 'No friend has tagged you yet with your email (' + (user?.email || '') + '). Remind them to include your email in their companion list when saving activities.'}
                          </p>
                        </div>
                      ) : friendActivities.length > 0 ? (
                        <div className="space-y-3">
                          <div className="flex items-center justify-between px-1">
                            <span className="text-[11px] font-black uppercase tracking-wider text-on-surface-variant">
                              {friendActivities.length}{' '}
                              {language === 'es' ? 'actividades disponibles' : 'available activities'}
                            </span>
                            {friendActivities.some(fa => !activities.some(a => a.friendActivityId === fa.id || a.referenceUrl === `friend://${fa.id}`)) && (
                              <button
                                type="button"
                                onClick={handleOpenImportAllFriendsModal}
                                disabled={importingAllFriends}
                                className="text-xs font-black text-indigo-600 dark:text-indigo-400 hover:underline flex items-center gap-1 cursor-pointer disabled:opacity-50"
                              >
                                {importingAllFriends ? (
                                  <div className="w-3 h-3 border-2 border-indigo-600/20 border-t-indigo-600 rounded-full animate-spin" />
                                ) : (
                                  <span className="material-symbols-outlined text-sm">cloud_download</span>
                                )}
                                {language === 'es' ? 'Importar todas' : 'Import all'}
                              </button>
                            )}
                          </div>

                          <div className="max-h-96 overflow-y-auto overflow-x-hidden space-y-2.5 pr-0.5 sm:pr-1 max-w-full">
                            {friendActivities.map((act) => {
                              const isAlreadyImported = activities.some(
                                a => a.friendActivityId === act.id ||
                                     a.referenceUrl === `friend://${act.id}` ||
                                     (a.name === act.name && a.date === act.date && a.userId === user?.uid)
                              );
                              const isImportingThis = importingFriendId === act.id;

                              return (
                                <FriendActivityCard
                                  key={act.id}
                                  activity={act}
                                  isAlreadyImported={isAlreadyImported}
                                  isImporting={isImportingThis}
                                  onImport={() => handleImportSingleFriendActivity(act)}
                                  userEmail={user?.email}
                                  friendEmail={friendSearchEmail}
                                  partnerEmailMap={settings?.partnerEmailMap}
                                  language={language}
                                />
                              );
                            })}
                          </div>
                        </div>
                      ) : null}
                    </div>
                  )}

                  {/* TAB 2: COMPANION DIRECTORY */}
                  {activeFriendsTab === 'directory' && (
                    <div className="space-y-3">
                      <p className="text-[11px] text-on-surface-variant px-0.5 leading-snug">
                        {language === 'es'
                          ? 'Vincula el correo de Google de tus compañeros para que puedan importar actividades en un clic.'
                          : 'Link Google emails to your partners so they can import shared activities in one click.'}
                      </p>

                      {/* Companion Search */}
                      <div className="relative">
                        <span className="material-symbols-outlined absolute left-3 top-1/2 -translate-y-1/2 text-on-surface-variant/60 text-lg">
                          search
                        </span>
                        <input
                          type="text"
                          placeholder={language === 'es' ? 'Buscar compañero en tu diario...' : 'Search companion in your log...'}
                          value={settingsPartnerSearch}
                          onChange={(e) => setSettingsPartnerSearch(e.target.value)}
                          className="w-full pl-9 pr-3 py-2 rounded-xl bg-surface-container-lowest border border-outline-variant/20 focus:outline-none focus:ring-2 focus:ring-indigo-500/20 text-xs text-primary font-medium"
                        />
                      </div>

                      {/* Companion List */}
                      {filteredCompanionsInSettings.length === 0 ? (
                        <div className="text-center py-8 text-xs text-on-surface-variant italic">
                          {language === 'es'
                            ? 'No se encontraron compañeros en tu diario.'
                            : 'No companions found in your log.'}
                        </div>
                      ) : (
                        <div className="max-h-80 overflow-y-auto overflow-x-hidden space-y-2 pr-0.5 sm:pr-1 max-w-full">
                          {filteredCompanionsInSettings.map((comp) => {
                            const isEditing = editingPartnerEmailInSettings === comp.name;
                            const linkedEmail = settings?.partnerEmailMap?.[comp.name] || '';

                            return (
                              <div
                                key={comp.name}
                                className={`p-3 rounded-2xl border transition-all ${
                                  isEditing
                                    ? 'bg-indigo-500/5 border-indigo-500/30 ring-1 ring-indigo-500/20'
                                    : 'bg-surface-container-lowest border-outline-variant/15 hover:border-indigo-500/20'
                                }`}
                              >
                                {isEditing ? (
                                  <div className="space-y-3">
                                    <div className="flex items-center justify-between">
                                      <span className="text-xs font-bold text-indigo-600 dark:text-indigo-400 flex items-center gap-1">
                                        <span className="material-symbols-outlined text-sm">alternate_email</span>
                                        {language === 'es' ? `Correo Google de ${comp.name}` : `Google Email for ${comp.name}`}
                                      </span>
                                      {linkedEmail && (
                                        <button
                                          type="button"
                                          onClick={() => {
                                            setPartnerEmailInputInSettings('');
                                            handleSavePartnerEmailInSettings(comp.name);
                                          }}
                                          className="text-[10px] font-bold text-red-500 hover:underline cursor-pointer"
                                        >
                                          {language === 'es' ? 'Desvincular correo' : 'Unlink email'}
                                        </button>
                                      )}
                                    </div>

                                    <div className="flex items-center gap-2">
                                      <input
                                        type="email"
                                        value={partnerEmailInputInSettings}
                                        onChange={(e) => setPartnerEmailInputInSettings(e.target.value)}
                                        placeholder={language === 'es' ? 'amigo@gmail.com' : 'friend@gmail.com'}
                                        className="flex-1 px-3 py-2 rounded-xl text-xs font-bold bg-surface-container-lowest border border-outline-variant/20 focus:ring-2 focus:ring-indigo-500/20 outline-none text-primary"
                                        autoFocus
                                        onKeyDown={(e) => {
                                          if (e.key === 'Enter') {
                                            handleSavePartnerEmailInSettings(comp.name);
                                          } else if (e.key === 'Escape') {
                                            setEditingPartnerEmailInSettings(null);
                                            setPartnerEmailInputInSettings('');
                                          }
                                        }}
                                      />
                                      <button
                                        type="button"
                                        onClick={() => handleSavePartnerEmailInSettings(comp.name)}
                                        disabled={savingPartnerEmailInSettings}
                                        className="w-8 h-8 rounded-xl bg-indigo-600 text-white flex items-center justify-center hover:bg-indigo-700 active:scale-90 transition-all shadow-sm cursor-pointer shrink-0 disabled:opacity-50"
                                        title={language === 'es' ? 'Guardar' : 'Save'}
                                      >
                                        <span className="material-symbols-outlined text-base">check</span>
                                      </button>
                                      <button
                                        type="button"
                                        onClick={() => {
                                          setEditingPartnerEmailInSettings(null);
                                          setPartnerEmailInputInSettings('');
                                        }}
                                        className="w-8 h-8 rounded-xl bg-surface-container hover:bg-surface-container-high flex items-center justify-center text-on-surface active:scale-90 transition-all cursor-pointer shrink-0"
                                        title={language === 'es' ? 'Cancelar' : 'Cancel'}
                                      >
                                        <span className="material-symbols-outlined text-base">close</span>
                                      </button>
                                    </div>

                                    <label className="flex items-center gap-2 cursor-pointer pt-0.5">
                                      <input
                                        type="checkbox"
                                        checked={syncPastEmailInSettings}
                                        onChange={(e) => setSyncPastEmailInSettings(e.target.checked)}
                                        className="rounded border-outline-variant text-indigo-600 focus:ring-indigo-500/20"
                                      />
                                      <span className="text-[11px] text-on-surface-variant font-medium">
                                        {language === 'es'
                                          ? 'Actualizar actividades anteriores para que pueda importarlas'
                                          : 'Update past activities so friend can import them'}
                                      </span>
                                    </label>
                                  </div>
                                ) : (
                                  <div className="flex items-center justify-between gap-3">
                                    <div className="min-w-0 flex-1">
                                      <div className="flex items-center gap-2 flex-wrap">
                                        <p className="text-xs font-bold text-primary truncate">{comp.name}</p>
                                        {linkedEmail && (
                                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-indigo-500/10 text-indigo-600 dark:text-indigo-400 text-[10px] font-bold truncate max-w-[130px] sm:max-w-[190px]" title={linkedEmail}>
                                            <span className="material-symbols-outlined text-[11px]">alternate_email</span>
                                            {maskEmail(linkedEmail)}
                                          </span>
                                        )}
                                      </div>
                                      <p className="text-[10px] text-on-surface-variant font-medium mt-0.5">
                                        {comp.count} {comp.count === 1 ? (language === 'es' ? 'actividad' : 'activity') : (language === 'es' ? 'actividades' : 'activities')}
                                      </p>
                                    </div>

                                    <button
                                      type="button"
                                      onClick={() => {
                                        setEditingPartnerEmailInSettings(comp.name);
                                        setPartnerEmailInputInSettings(linkedEmail);
                                      }}
                                      className={`w-8 h-8 rounded-xl flex items-center justify-center active:scale-90 transition-all cursor-pointer shrink-0 ${
                                        linkedEmail
                                          ? 'bg-indigo-500/15 text-indigo-600 dark:text-indigo-400 hover:bg-indigo-500/25'
                                          : 'bg-surface-container hover:bg-surface-container-high text-on-surface-variant hover:text-indigo-600'
                                      }`}
                                      title={language === 'es' ? (linkedEmail ? 'Editar correo de Google' : 'Vincular correo de Google') : (linkedEmail ? 'Edit Google email' : 'Link Google email')}
                                    >
                                      <span className="material-symbols-outlined text-base">alternate_email</span>
                                    </button>
                                  </div>
                                )}
                              </div>
                            );
                          })}
                        </div>
                      )}
                    </div>
                  )}
                </motion.div>
              )}
            </AnimatePresence>
          </section>

          {/* Card 8.6: Integración con Garmin Connect */}
          <section
            style={{ order: integrationOrder.indexOf('garmin') }}
            className={`settings-integration-card bg-surface-container-lowest rounded-2xl border border-outline-variant/15 shadow-xs overflow-hidden ${isIntegrationHidden('garmin', isGarminCollapsed) ? 'hidden' : ''}`}
          >
            <div
              className="px-3.5 py-2.5 sm:px-4 sm:py-3 flex items-center justify-between gap-2.5 cursor-pointer hover:bg-surface-container-low/40 transition-colors"
              onClick={() => {
                setIsGarminCollapsed(!isGarminCollapsed);
                triggerImpact('light');
              }}
            >
              <div className="flex items-center gap-3 min-w-0">
                <div className="w-9 h-9 rounded-xl bg-sky-500/15 flex items-center justify-center text-sky-600 dark:text-sky-400 shrink-0">
                  {getBrandLogoSvg('garmin', "w-5 h-5 text-sky-600 dark:text-sky-400")}
                </div>
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <h3 className="text-sm font-bold text-primary truncate">Garmin Connect</h3>
                    {isGarminConnected && (
                      <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-full text-[10px] font-bold bg-emerald-500/10 text-emerald-700 dark:text-emerald-400 shrink-0">
                        <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" />
                        {language === 'es' ? 'Conectado' : 'Connected'}
                      </span>
                    )}
                  </div>
                  <p className="text-[11px] text-on-surface-variant/75 truncate">
                    {language === 'es' ? 'Sincroniza actividades de reloj Garmin' : 'Sync Garmin watch activities'}
                  </p>
                </div>
              </div>
              <div className="flex items-center gap-1 shrink-0">
                {renderIntegrationReorderControls('garmin')}
                <button
                  type="button"
                  aria-label={isGarminCollapsed ? 'Expandir Garmin' : 'Contraer Garmin'}
                  className="w-8 h-8 flex items-center justify-center text-on-surface-variant hover:bg-surface-container-high rounded-full transition-colors"
                >
                  <motion.span
                    className="material-symbols-outlined text-xl leading-none block"
                    animate={{ rotate: isGarminCollapsed ? 0 : 180 }}
                    transition={{ duration: 0.2 }}
                  >
                    expand_more
                  </motion.span>
                </button>
              </div>
            </div>

            <AnimatePresence>
              {!isGarminCollapsed && (
                <motion.div
                  initial={{ height: 0, opacity: 0 }}
                  animate={{ height: 'auto', opacity: 1 }}
                  exit={{ height: 0, opacity: 0 }}
                  transition={{ duration: 0.25 }}
                  className="px-3.5 pb-4 pt-3.5 sm:px-5 sm:pb-5 sm:pt-4 border-t border-outline-variant/10 space-y-3.5"
                >
                    <div className="flex items-center justify-between gap-2 px-3 py-2 bg-surface-container-low/70 border border-outline-variant/15 rounded-xl text-[11px]">
                      <div className="flex items-center gap-1.5 min-w-0">
                        <span className="material-symbols-outlined text-sky-600 text-sm shrink-0">dns</span>
                        <span className="font-bold text-primary truncate">
                          {language === 'es' ? 'Servidor:' : 'Server:'}
                        </span>
                      </div>
                      {(typeof window !== 'undefined' && !Capacitor.isNativePlatform() && window.innerWidth >= 768 && !/Android|iPhone|iPad|iPod/i.test(navigator.userAgent)) ? (
                        <div className="flex items-center bg-surface-container border border-outline-variant/15 p-0.5 rounded-lg text-[11px] font-bold shrink-0">
                          <button
                            type="button"
                            onClick={() => {
                              setServerMode('local');
                              setServerModeState('local');
                              showToast(language === 'es' ? 'Servidor Garmin cambiado a Local (PC)' : 'Garmin server changed to Local (PC)', 'dns');
                            }}
                            className={`px-2.5 py-1 rounded-md transition-all cursor-pointer ${
                              serverMode === 'local' 
                                ? 'bg-primary text-on-primary shadow-xs font-extrabold' 
                                : 'text-on-surface-variant hover:text-primary'
                            }`}
                          >
                            {language === 'es' ? 'Local' : 'Local'}
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              setServerMode('render');
                              setServerModeState('render');
                              showToast(language === 'es' ? 'Servidor Garmin cambiado a Remoto (Render)' : 'Garmin server changed to Remote (Render)', 'cloud');
                            }}
                            className={`px-2.5 py-1 rounded-md transition-all cursor-pointer ${
                              serverMode === 'render' 
                                ? 'bg-primary text-on-primary shadow-xs font-extrabold' 
                                : 'text-on-surface-variant hover:text-primary'
                            }`}
                          >
                            {language === 'es' ? 'Remoto' : 'Remote'}
                          </button>
                        </div>
                      ) : (
                        <span className="px-2 py-0.5 rounded-md text-[10px] font-bold bg-sky-500/10 text-sky-700 dark:text-sky-300 border border-sky-500/20 shrink-0">
                          {language === 'es' ? 'Remoto (Cloud)' : 'Remote (Cloud)'}
                        </span>
                      )}
                    </div>

                  {isGarminConnected ? (
                    <div className="space-y-3">
                      {/* Connected Account Card */}
                      <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-2.5 bg-sky-500/5 p-3 rounded-xl border border-sky-500/15">
                        <div className="flex items-center gap-2.5 min-w-0">
                          <div className="w-7 h-7 rounded-full bg-sky-600 flex items-center justify-center text-white shrink-0">
                            {getBrandLogoSvg('garmin', "w-3.5 h-3.5 text-white")}
                          </div>
                          <div className="min-w-0">
                            <h4 className="text-xs font-bold text-primary leading-tight truncate">
                              {settings?.garminConfig?.email || garminEmail}
                            </h4>
                            <p className="text-[10px] text-on-surface-variant font-medium">
                              {language === 'es' ? 'Cuenta conectada' : 'Account connected'}
                            </p>
                          </div>
                        </div>

                        <div className="flex items-center gap-1.5 w-full sm:w-auto">
                          <button
                            type="button"
                            onClick={() => loadGarminActivities(true)}
                            disabled={fetchingGarmin}
                            className="flex-1 sm:flex-initial min-h-[36px] bg-surface-container hover:bg-surface-container-high text-on-surface text-[11px] font-bold px-3 rounded-xl transition-all flex items-center justify-center gap-1 whitespace-nowrap disabled:opacity-50 cursor-pointer"
                          >
                            <span className={`material-symbols-outlined text-sm ${fetchingGarmin ? 'animate-spin' : ''}`}>rotate_right</span>
                            {language === 'es' ? 'Recargar' : 'Refresh'}
                          </button>
                          <button
                            type="button"
                            onClick={() => setShowGarminDisconnectModal(true)}
                            className="flex-1 sm:flex-initial min-h-[36px] bg-error/10 hover:bg-error/20 text-error text-[11px] font-bold px-3 rounded-xl transition-all flex items-center justify-center gap-1 whitespace-nowrap cursor-pointer"
                          >
                            <span className="material-symbols-outlined text-sm">link_off</span>
                            {language === 'es' ? 'Desconectar' : 'Disconnect'}
                          </button>
                        </div>
                      </div>

                      {/* Toggle Link in Notes */}
                      <div className="flex items-center justify-between px-3.5 py-2.5 bg-surface-container-low rounded-xl border border-outline-variant/10">
                        <span className="text-xs font-bold text-primary pr-3">
                          {language === 'es' ? 'Enlaces de actividad en notas' : 'Include activity link in notes'}
                        </span>
                        <button
                          type="button"
                          onClick={toggleGarminLinkInNotes}
                          className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors duration-200 ease-in-out focus:outline-none ${
                            settings?.garminConfig?.includeLinkInNotes !== false ? 'bg-sky-600' : 'bg-outline-variant/50'
                          }`}
                        >
                          <span
                            className={`pointer-events-none inline-block h-5 w-5 transform rounded-full bg-white shadow ring-0 transition duration-200 ease-in-out ${
                              settings?.garminConfig?.includeLinkInNotes !== false ? 'translate-x-5' : 'translate-x-0'
                            }`}
                          />
                        </button>
                      </div>

                      {/* Garmin Activities List */}
                      <div className="space-y-2.5">
                        <div className="flex items-center justify-between gap-2">
                          <h4 className="text-[10px] font-black uppercase text-on-surface-variant/80 tracking-wider">
                            {language === 'es' ? 'Actividades de Garmin' : 'Garmin activities'} ({garminActivities.length})
                          </h4>
                          {fetchingGarmin && (
                            <span className="text-[10px] text-sky-600 font-bold flex items-center gap-1">
                              <span className="material-symbols-outlined text-xs animate-spin">rotate_right</span>
                              {language === 'es' ? 'Buscando...' : 'Fetching...'}
                            </span>
                          )}
                        </div>

                        {fetchingGarmin && garminActivities.length === 0 ? (
                          <div className="flex flex-col items-center justify-center py-6">
                            <div className="animate-spin rounded-full h-7 w-7 border-b-2 border-sky-600"></div>
                            <p className="text-xs text-on-surface-variant font-bold mt-2">
                              {language === 'es' ? 'Obteniendo actividades de Garmin Connect...' : 'Fetching activities from Garmin Connect...'}
                            </p>
                          </div>
                        ) : garminActivities.length === 0 ? (
                          <div className="flex flex-col gap-1 text-xs text-on-surface-variant bg-surface-container-low p-3.5 rounded-xl text-center">
                            <span className="font-extrabold text-primary material-symbols-outlined text-3xl opacity-50">fitness_center</span>
                            <span>
                              {language === 'es'
                                ? 'No se encontraron actividades de Garmin.'
                                : 'No Garmin activities found.'}
                            </span>
                          </div>
                        ) : (
                          <div className="space-y-1.5 max-h-72 overflow-y-auto pr-1">
                            {garminActivities.map((ga, idx) => {
                              const actId = String(ga.id || ga.activityId || idx);
                              const refUrl = ga.referenceUrl || (ga.id || ga.activityId ? `https://connect.garmin.com/modern/activity/${ga.id || ga.activityId}` : '');
                              const isAlreadyImported = activities.some(
                                a => (actId && a.garminId === actId) || (refUrl && a.referenceUrl === refUrl) || (actId && a.comments && a.comments.includes(actId))
                              );
                              const actStartTime = ga.startTime || ga.startTimeLocal;
                              const dateObj = actStartTime ? new Date(actStartTime) : new Date();
                              const dateFmt = dateObj.toLocaleDateString(language === 'es' ? 'es-ES' : 'en-US', {
                                day: 'numeric',
                                month: 'short',
                              });
                              const actType = ga.type || ga.activityType || 'Garmin';
                              const mappedType = mapGarminToAppType(actType);
                              const rawDist = ga.distance ?? ga.distanceMeters ?? 0;
                              const rawDur = ga.duration ?? ga.durationSeconds ?? 0;
                              const dist = (rawDist / 1000).toFixed(1);
                              const durMin = Math.round(rawDur / 60);
                              const actName = ga.name || ga.activityName || 'Actividad Garmin';

                              return (
                                <div
                                  key={actId}
                                  className="flex items-center justify-between gap-2.5 px-3 py-2.5 bg-surface-container-low rounded-xl border border-outline-variant/10"
                                >
                                  <div className="min-w-0">
                                    <div className="flex items-center gap-1.5 flex-wrap">
                                      <span className="text-[10px] text-on-surface-variant font-extrabold bg-surface-container px-1.5 py-0.5 rounded">
                                        {dateFmt}
                                      </span>
                                      <span className="text-[10px] text-sky-600 dark:text-sky-400 bg-sky-500/10 px-1.5 py-0.5 rounded font-black uppercase">
                                        {mappedType}
                                      </span>
                                      {(ga.hasPolyline || ga.hasGpx || ga.gpxTrack || ga.hasRoute) && (
                                        <span className="material-symbols-outlined text-xs text-sky-600 dark:text-sky-400" title="Ruta GPX">
                                          route
                                        </span>
                                      )}
                                    </div>
                                    <h5 className="text-xs font-bold text-primary truncate mt-0.5">
                                      {actName}
                                    </h5>
                                    <p className="text-[10px] text-on-surface-variant font-medium">
                                      {dist} km • {durMin} min {ga.calories ? `• ${ga.calories} kcal` : ''}
                                    </p>
                                  </div>

                                  <div className="shrink-0">
                                    {isAlreadyImported ? (
                                      <span className="min-h-[32px] text-[10px] font-black text-emerald-600 bg-emerald-500/10 border border-emerald-500/20 px-2.5 rounded-xl flex items-center gap-1 shrink-0">
                                        <span className="material-symbols-outlined text-xs font-bold">check</span>
                                        {language === 'es' ? 'Importada' : 'Imported'}
                                      </span>
                                    ) : (
                                      <button
                                        type="button"
                                        onClick={() => importGarminActivity(ga)}
                                        disabled={garminImporting}
                                        className="min-h-[34px] bg-black hover:bg-neutral-800 disabled:opacity-50 text-white text-[11px] font-bold px-3 rounded-xl transition-all active:scale-95 flex items-center gap-1.5 shadow-xs shrink-0 border border-white/10 cursor-pointer"
                                      >
                                        <GarminTriangleDelta className="w-2.5 h-2.5 text-[#007CC3]" />
                                        <span>{language === 'es' ? 'Importar' : 'Import'}</span>
                                      </button>
                                    )}
                                  </div>
                                </div>
                              );
                            })}
                          </div>
                        )}
                      </div>
                    </div>
                  ) : (
                    <div className="space-y-3">
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                        <div>
                          <label className="block text-[11px] font-bold text-primary mb-1">
                            {language === 'es' ? 'Correo de Garmin' : 'Garmin Email'}
                          </label>
                          <input
                            type="email"
                            value={garminEmail}
                            onChange={(e) => setGarminEmail(e.target.value)}
                            placeholder="ejemplo@garmin.com"
                            className="w-full bg-surface-container-low border border-outline-variant/20 rounded-xl px-3 py-2 text-xs text-primary focus:outline-none focus:border-sky-500 transition-all"
                          />
                        </div>
                        <div>
                          <label className="block text-[11px] font-bold text-primary mb-1">
                            {language === 'es' ? 'Contraseña' : 'Password'}
                          </label>
                          <input
                            type="password"
                            value={garminPassword}
                            onChange={(e) => setGarminPassword(e.target.value)}
                            placeholder="••••••••"
                            className="w-full bg-surface-container-low border border-outline-variant/20 rounded-xl px-3 py-2 text-xs text-primary focus:outline-none focus:border-sky-500 transition-all"
                          />
                        </div>
                      </div>

                      <button
                        type="button"
                        onClick={connectGarmin}
                        disabled={fetchingGarmin || !garminEmail || (!garminPassword && !settings?.garminConfig?.consentGranted && !settings?.garminConfig?.encryptedSession && !settings?.garminConfig?.sessionFiles && !(typeof window !== 'undefined' && localStorage.getItem('garmin_session_files')))}
                        className="w-full sm:w-auto min-h-[42px] bg-black hover:bg-neutral-800 border border-white/10 text-white font-extrabold px-5 py-2.5 rounded-xl text-xs active:scale-95 transition-all flex items-center justify-center gap-2 shadow-sm disabled:opacity-50 cursor-pointer"
                      >
                        {fetchingGarmin ? (
                          <>
                            <span className="material-symbols-outlined text-sm animate-spin">rotate_right</span>
                            {language === 'es' ? 'Conectando...' : 'Connecting...'}
                          </>
                        ) : (
                          <>
                            <GarminTriangleDelta className="w-3.5 h-3.5 text-[#0071CE]" />
                            {language === 'es' ? 'Conectar Garmin Connect' : 'Connect Garmin Connect'}
                          </>
                        )}
                      </button>
                    </div>
                  )}

                  {/* Attribution for cyberjunky/python-garminconnect */}
                  <div className="pt-3 border-t border-outline-variant/10 flex items-center justify-between gap-2 flex-wrap text-[10px] text-on-surface-variant/70">
                    <span>
                      {language === 'es' ? 'Integración proporcionada con' : 'Powered by'}{' '}
                      <a
                        href="https://github.com/cyberjunky/python-garminconnect"
                        target="_blank"
                        rel="noopener noreferrer"
                        className="font-bold text-sky-600 dark:text-sky-400 hover:underline inline-flex items-center gap-0.5"
                      >
                        cyberjunky/python-garminconnect
                        <span className="material-symbols-outlined text-[10px]">open_in_new</span>
                      </a>
                    </span>
                  </div>

                  {debugModeEnabled && (
                    <div className="pt-2">
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          setShowGarminDebugModal(true);
                          triggerImpact('light');
                        }}
                        className="w-full bg-sky-500/10 hover:bg-sky-500/20 text-sky-600 dark:text-sky-400 border border-sky-500/30 rounded-xl px-4 py-2.5 text-xs font-black flex items-center justify-center gap-2 transition-all cursor-pointer shadow-2xs"
                      >
                        <span className="material-symbols-outlined text-base font-bold">terminal</span>
                        <span>{t('garminDebugButton') || (language === 'es' ? 'Depuración Garmin (Consola & Simulación)' : 'Garmin Debugger (Console & Simulation)')}</span>
                      </button>
                    </div>
                  )}
                </motion.div>
              )}
            </AnimatePresence>
          </section>

          {/* Card 8.65: Integración con Reloj COROS (Puente Intervals.icu + MCP Oficial) */}
          <section
            style={{ order: integrationOrder.indexOf('coros') }}
            className={`settings-integration-card bg-surface-container-lowest rounded-2xl border border-outline-variant/15 shadow-xs overflow-hidden ${isIntegrationHidden('coros', isCorosCollapsed) ? 'hidden' : ''}`}
          >
            <div
              className="px-3.5 py-2.5 sm:px-4 sm:py-3 flex items-center justify-between gap-2.5 cursor-pointer hover:bg-surface-container-low/40 transition-colors"
              onClick={() => {
                const nextVal = !isCorosCollapsed;
                setIsCorosCollapsed(nextVal);
                triggerImpact('light');
              }}
            >
              <div className="flex items-center gap-3 min-w-0">
                <div className="w-9 h-9 rounded-xl bg-[#8B1E2D]/10 flex items-center justify-center shrink-0">
                  {getBrandLogoSvg('coros', 'w-5 h-5 text-[#8B1E2D]')}
                </div>
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <h3 className="text-sm font-bold text-primary truncate">COROS</h3>
                    {isIntervalsConnected && (
                      <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-full text-[10px] font-bold bg-blue-500/10 text-blue-600 dark:text-blue-400 shrink-0">
                        <span className="w-1.5 h-1.5 rounded-full bg-blue-500" />
                        Intervals.icu
                      </span>
                    )}
                    {isCorosConnected && !isIntervalsConnected && (
                      <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-full text-[10px] font-bold bg-emerald-500/10 text-emerald-700 dark:text-emerald-400 shrink-0">
                        <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" />
                        MCP
                      </span>
                    )}
                  </div>
                  <p className="text-[11px] text-on-surface-variant/75 truncate">
                    {language === 'es' ? 'Rutas y entrenamientos con GPX' : 'Watch workouts & GPX routes'}
                  </p>
                </div>
              </div>
              <div className="flex items-center gap-1 shrink-0">
                {renderIntegrationReorderControls('coros')}
                <button
                  type="button"
                  aria-label={isCorosCollapsed ? 'Expandir COROS' : 'Contraer COROS'}
                  className="w-8 h-8 flex items-center justify-center text-on-surface-variant hover:bg-surface-container-high rounded-full transition-colors"
                >
                  <motion.span
                    animate={{ rotate: isCorosCollapsed ? 0 : 180 }}
                    transition={{ duration: 0.2 }}
                    className="material-symbols-outlined text-xl leading-none block"
                  >
                    expand_more
                  </motion.span>
                </button>
              </div>
            </div>

            <AnimatePresence>
              {!isCorosCollapsed && (
                <motion.div
                  initial={{ height: 0, opacity: 0 }}
                  animate={{ height: 'auto', opacity: 1 }}
                  exit={{ height: 0, opacity: 0 }}
                  className="px-3.5 pb-4 pt-3.5 sm:px-5 sm:pb-5 sm:pt-4 border-t border-outline-variant/10 space-y-3.5"
                >
                  {/* Method Selection Bar & Tutorial Action */}
                  <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-2">
                    <div className="grid grid-cols-2 gap-1 p-1 bg-surface-container rounded-xl border border-outline-variant/10 flex-1">
                      <button
                        type="button"
                        onClick={() => {
                          setCorosSyncMethod('intervals');
                          triggerSelection();
                        }}
                        className={`min-h-[36px] flex items-center justify-center gap-1.5 px-2.5 py-1.5 rounded-lg text-[11px] font-bold transition-all cursor-pointer ${
                          corosSyncMethod === 'intervals'
                            ? 'bg-[#8B1E2D] text-white shadow-xs'
                            : 'text-on-surface-variant hover:text-primary hover:bg-surface-container-high'
                        }`}
                      >
                        <span className="material-symbols-outlined text-sm shrink-0">hub</span>
                        <span className="truncate">Intervals.icu</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setCorosSyncMethod('mcp');
                          triggerSelection();
                        }}
                        className={`min-h-[36px] flex items-center justify-center gap-1.5 px-2.5 py-1.5 rounded-lg text-[11px] font-bold transition-all cursor-pointer ${
                          corosSyncMethod === 'mcp'
                            ? 'bg-[#8B1E2D] text-white shadow-xs'
                            : 'text-on-surface-variant hover:text-primary hover:bg-surface-container-high'
                        }`}
                      >
                        <span className="material-symbols-outlined text-sm shrink-0">vpn_key</span>
                        <span className="truncate">COROS MCP</span>
                      </button>
                    </div>

                    <button
                      type="button"
                      onClick={() => {
                        setShowIntervalsTutorialModal(true);
                        triggerImpact('light');
                      }}
                      className="min-h-[38px] flex items-center justify-center gap-1.5 text-[11px] font-bold text-[#8B1E2D] hover:bg-[#8B1E2D]/10 px-3 rounded-xl transition-all cursor-pointer border border-[#8B1E2D]/20 shrink-0"
                    >
                      <span className="material-symbols-outlined text-sm">menu_book</span>
                      <span>{language === 'es' ? 'Tutorial' : 'Tutorial'}</span>
                    </button>
                  </div>

                  {/* METHOD 1: INTERVALS.ICU BRIDGE (RECOMMENDED FOR AUTOMATIC GPX) */}
                  {corosSyncMethod === 'intervals' && (
                    <div className="space-y-3">
                      {isIntervalsConnected ? (
                        <div className="space-y-3">
                          {/* Connection status header */}
                          <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-2.5 p-3 bg-surface-container-low rounded-xl border border-outline-variant/10">
                            <div className="flex items-center gap-2.5 min-w-0">
                              <div className="w-8 h-8 rounded-xl bg-blue-500/10 flex items-center justify-center text-blue-500 shrink-0">
                                {getBrandLogoSvg('intervals', 'w-4 h-4 text-blue-500')}
                              </div>
                              <div className="min-w-0">
                                <div className="text-xs font-bold text-primary flex items-center gap-1.5">
                                  <span className="truncate">{settings?.intervalsConfig?.athleteName || 'Atleta Intervals.icu'}</span>
                                  <span className="text-[9px] font-black uppercase px-1.5 py-0.5 rounded bg-blue-500/10 text-blue-600 dark:text-blue-400 shrink-0">
                                    ID: {settings?.intervalsConfig?.athleteId || intervalsAthleteId || '—'}
                                  </span>
                                </div>
                                <div className="text-[10px] text-on-surface-variant truncate">
                                  {language === 'es' ? 'Puente Intervals.icu activo (GPX Auto)' : 'Intervals.icu bridge active (GPX Auto)'}
                                </div>
                              </div>
                            </div>

                            <div className="flex items-center gap-1.5 w-full sm:w-auto">
                              <button
                                type="button"
                                onClick={() => loadIntervalsActivities(true)}
                                disabled={fetchingIntervals}
                                className="flex-1 sm:flex-initial min-h-[36px] bg-[#8B1E2D] hover:bg-[#721824] disabled:opacity-50 text-white text-[11px] font-bold px-3 rounded-xl transition-all active:scale-95 flex items-center justify-center gap-1.5 shadow-xs cursor-pointer whitespace-nowrap"
                                title={language === 'es' ? 'Sincronizar actividades recientes' : 'Sync recent activities'}
                              >
                                <span className={`material-symbols-outlined text-sm ${fetchingIntervals ? 'animate-spin' : ''}`}>
                                  sync
                                </span>
                                <span>
                                  {fetchingIntervals
                                    ? (language === 'es' ? 'Sincronizando...' : 'Syncing...')
                                    : (language === 'es' ? 'Sincronizar' : 'Sync now')}
                                </span>
                              </button>
                              <button
                                type="button"
                                onClick={() => setShowIntervalsDisconnectModal(true)}
                                className="flex-1 sm:flex-initial min-h-[36px] text-[11px] font-bold text-red-500 hover:text-red-600 px-3 rounded-xl bg-red-500/10 hover:bg-red-500/15 transition-all cursor-pointer whitespace-nowrap"
                              >
                                {language === 'es' ? 'Desconectar' : 'Disconnect'}
                              </button>
                            </div>
                          </div>

                          {/* Activities list & import */}
                          <div className="space-y-2 pt-2">
                            <div className="flex items-center justify-between">
                              <div className="flex items-center gap-2">
                                <h3 className="text-xs font-bold text-primary uppercase tracking-wider">
                                  {language === 'es' ? 'Actividades de COROS (Intervals.icu)' : 'COROS Activities (Intervals.icu)'}
                                </h3>
                                {intervalsActivities.length > 0 && (
                                  <span className="text-[10px] font-bold px-1.5 py-0.5 rounded-full bg-[#8B1E2D]/10 text-[#8B1E2D]">
                                    {intervalsActivities.length}
                                  </span>
                                )}
                              </div>
                              {intervalsActivities.length > 0 && (
                                <button
                                  type="button"
                                  onClick={importAllIntervalsActivities}
                                  disabled={intervalsImporting}
                                  className="text-xs font-black text-[#8B1E2D] hover:underline flex items-center gap-1 cursor-pointer disabled:opacity-50"
                                >
                                  <span className="material-symbols-outlined text-sm">cloud_download</span>
                                  {intervalsImporting
                                    ? (language === 'es' ? 'Importando con GPX...' : 'Importing with GPX...')
                                    : (language === 'es' ? 'Importar todo con GPX' : 'Import all with GPX')}
                                </button>
                              )}
                            </div>

                            {fetchingIntervals ? (
                              <div className="flex items-center justify-center p-8 bg-surface-container-low rounded-2xl">
                                <div className="flex flex-col items-center gap-2">
                                  <span className="material-symbols-outlined text-2xl animate-spin text-[#8B1E2D]">progress_activity</span>
                                  <span className="text-xs text-on-surface-variant">
                                    {language === 'es' ? 'Cargando actividades de Intervals.icu...' : 'Loading Intervals.icu activities...'}
                                  </span>
                                </div>
                              </div>
                            ) : intervalsActivities.length === 0 ? (
                              <div className="flex flex-col items-center justify-center p-6 bg-surface-container-low rounded-2xl text-center gap-2">
                                <span className={`material-symbols-outlined text-3xl ${intervalsError ? 'text-red-500' : 'text-on-surface-variant/40'}`}>
                    {intervalsError ? 'error_outline' : 'watch'}
                  </span>
                  <span className={`text-xs ${intervalsError ? 'text-red-600 dark:text-red-400 font-medium' : 'text-on-surface-variant'}`}>
                    {intervalsError
                      ? intervalsError
                      : intervalsAttempted
                        ? (language === 'es' ? 'No se encontraron actividades registradas en Intervals.icu.' : 'No activities found on Intervals.icu.')
                        : (language === 'es' ? 'Pulsa sincronizar para cargar tus entrenamientos de COROS.' : 'Click sync to fetch your COROS workouts.')}
                  </span>
                                <button
                                  type="button"
                                  onClick={() => loadIntervalsActivities(true)}
                                  className="mt-1 bg-[#8B1E2D] hover:bg-[#721824] text-white px-3.5 py-1.5 rounded-xl text-xs font-bold flex items-center gap-1.5 cursor-pointer shadow-xs active:scale-95 transition-all"
                                >
                                  <span className="material-symbols-outlined text-sm">sync</span>
                                  {language === 'es' ? 'Cargar actividades' : 'Fetch activities'}
                                </button>
                              </div>
                            ) : (
                              <div className="max-h-80 overflow-y-auto space-y-2 pr-1">
                                {intervalsActivities.map((ia: any, idx: number) => {
                                  const iaId = String(ia.id || idx);
                                  const isAlready = importedIntervalsIds.has(iaId) || activities.some(
                                    a => (a as any).corosId === iaId ||
                                         a.referenceUrl === `intervals://activities/${iaId}` ||
                                         (a.comment && a.comment.includes(iaId))
                                  );

                                  let dateFmt = '';
                                  const rawDate = ia.start_date_local || ia.start_date;
                                  if (rawDate) {
                                    const d = new Date(rawDate);
                                    if (!isNaN(d.getTime())) {
                                      dateFmt = d.toLocaleDateString(language === 'es' ? 'es-ES' : 'en-US', { day: 'numeric', month: 'short' });
                                    }
                                  }

                                  const distKm = ia.distance ? (ia.distance / 1000).toFixed(1) : '0';
                                  const actName = ia.name || 'Entrenamiento COROS';
                                  const mappedType = mapIntervalsToAppType(ia.type);

                                  return (
                                    <div
                                      key={iaId}
                                      className="flex items-center justify-between gap-3 p-3 bg-surface-container-low rounded-xl border border-outline-variant/10"
                                    >
                                      <div className="min-w-0">
                                        <div className="flex items-center gap-1.5 flex-wrap">
                                          {dateFmt && (
                                            <span className="text-[10px] text-on-surface-variant font-extrabold bg-surface-container px-1.5 py-0.5 rounded">
                                              {dateFmt}
                                            </span>
                                          )}
                                          <span className="text-[10px] text-[#8B1E2D] bg-[#8B1E2D]/10 px-1.5 py-0.5 rounded font-black uppercase">
                                            {mappedType}
                                          </span>
                                          <span className="text-[9px] font-black bg-blue-500/10 text-blue-600 dark:text-blue-400 px-1 py-0.5 rounded flex items-center gap-0.5">
                                            <span className="material-symbols-outlined text-[10px]">route</span>
                                            GPX
                                          </span>
                                        </div>
                                        <div className="text-xs font-bold text-primary truncate mt-0.5">
                                          {actName}
                                        </div>
                                        <div className="text-[10px] text-on-surface-variant/80 flex items-center gap-2 mt-0.5">
                                          <span>{distKm} km</span>
                                          {ia.total_elevation_gain !== undefined && (
                                            <span>• {Math.round(ia.total_elevation_gain)} m+</span>
                                          )}
                                          {ia.average_heartrate && (
                                            <span>• {Math.round(ia.average_heartrate)} bpm</span>
                                          )}
                                        </div>
                                      </div>

                                      <div className="shrink-0">
                                        {isAlready ? (
                                          <span className="text-[10px] font-black text-emerald-600 bg-emerald-500/10 border border-emerald-500/20 px-2.5 py-1.5 rounded-xl flex items-center gap-1">
                                            <span className="material-symbols-outlined text-[10px] font-bold">check</span>
                                            {language === 'es' ? 'Importada' : 'Imported'}
                                          </span>
                                        ) : (
                                          <button
                                            type="button"
                                            onClick={() => importIntervalsActivity(ia)}
                                            disabled={intervalsImporting}
                                            className="bg-[#8B1E2D] hover:bg-[#721824] disabled:bg-[#8B1E2D]/40 text-white text-[10px] font-black px-3 py-1.5 rounded-xl transition-all active:scale-95 flex items-center gap-1 shadow-sm shrink-0 cursor-pointer"
                                          >
                                            <span className="material-symbols-outlined text-[10px] font-bold">cloud_download</span>
                                            {language === 'es' ? 'Importar' : 'Import'}
                                          </button>
                                        )}
                                      </div>
                                    </div>
                                  );
                                })}
                              </div>
                            )}
                          </div>
                        </div>
                      ) : (
                        /* Not connected view for Intervals.icu Bridge */
                        <div className="space-y-3 bg-surface-container-low p-3.5 rounded-xl border border-outline-variant/10">
                          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                            <div className="sm:col-span-2">
                              <label className="block text-[11px] font-bold text-primary mb-1">
                                {language === 'es' ? 'API Key de Intervals.icu' : 'Intervals.icu API Key'}
                              </label>
                              <div className="relative">
                                <input
                                  type={showIntervalsApiKey ? 'text' : 'password'}
                                  value={intervalsApiKey}
                                  onChange={(e) => setIntervalsApiKey(e.target.value)}
                                  placeholder="p. ej. a1b2c3d4e5f6g7h8..."
                                  className="w-full bg-surface-container border border-outline-variant/20 rounded-xl px-3 py-2 text-xs font-mono text-primary pr-10 focus:outline-none focus:border-[#8B1E2D]"
                                />
                                <button
                                  type="button"
                                  onClick={() => setShowIntervalsApiKey(!showIntervalsApiKey)}
                                  className="absolute right-2.5 top-1/2 -translate-y-1/2 text-on-surface-variant hover:text-primary cursor-pointer"
                                >
                                  <span className="material-symbols-outlined text-base">
                                    {showIntervalsApiKey ? 'visibility_off' : 'visibility'}
                                  </span>
                                </button>
                              </div>
                            </div>

                            <div>
                              <label className="block text-[11px] font-bold text-primary mb-1">
                                {language === 'es' ? 'ID Atleta (opc.)' : 'Athlete ID (opt.)'}
                              </label>
                              <input
                                type="text"
                                value={intervalsAthleteId}
                                onChange={(e) => setIntervalsAthleteId(e.target.value)}
                                placeholder="0"
                                className="w-full bg-surface-container border border-outline-variant/20 rounded-xl px-3 py-2 text-xs font-mono text-primary focus:outline-none focus:border-[#8B1E2D]"
                              />
                            </div>
                          </div>

                          <div className="flex flex-wrap items-center justify-between gap-1.5 text-[11px] text-on-surface-variant/80">
                            <span>{language === 'es' ? 'Settings > API access' : 'Settings > API access'}</span>
                            <a
                              href="https://intervals.icu/settings"
                              target="_blank"
                              rel="noopener noreferrer"
                              className="font-bold text-[#8B1E2D] hover:underline inline-flex items-center gap-0.5"
                            >
                              {language === 'es' ? 'Abrir Intervals.icu' : 'Open Intervals.icu'}
                              <span className="material-symbols-outlined text-xs">open_in_new</span>
                            </a>
                          </div>

                          <button
                            type="button"
                            onClick={testAndSaveIntervalsCredentials}
                            disabled={testingIntervals || !intervalsApiKey.trim()}
                            className="w-full sm:w-auto min-h-[42px] bg-[#8B1E2D] hover:bg-[#721824] disabled:opacity-50 text-white font-extrabold px-5 py-2.5 rounded-xl text-xs active:scale-95 transition-all flex items-center justify-center gap-2 shadow-sm cursor-pointer"
                          >
                            {testingIntervals ? (
                              <>
                                <span className="material-symbols-outlined text-sm animate-spin">progress_activity</span>
                                <span>{language === 'es' ? 'Verificando...' : 'Verifying...'}</span>
                              </>
                            ) : (
                              <>
                                <span className="material-symbols-outlined text-sm">key</span>
                                <span>{language === 'es' ? 'Guardar y Probar' : 'Save & Test'}</span>
                              </>
                            )}
                          </button>
                        </div>
                      )}
                    </div>
                  )}

                  {/* METHOD 2: OFFICIAL COROS MCP / OAUTH PROTOCOL */}
                  {corosSyncMethod === 'mcp' && (
                    <div className="space-y-4">
                      {isCorosConnected ? (
                        <div className="space-y-3">
                          {/* Connection status header */}
                          <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-2.5 p-3 bg-surface-container-low rounded-xl border border-outline-variant/10">
                            <div className="flex items-center gap-2.5 min-w-0">
                              <div className="w-8 h-8 rounded-xl bg-[#8B1E2D]/10 flex items-center justify-center shrink-0">
                                {getBrandLogoSvg('coros', 'w-4 h-4 text-[#8B1E2D]')}
                              </div>
                              <div className="min-w-0">
                                <div className="text-xs font-bold text-primary truncate">
                                  {settings?.corosConfig?.athleteName || 'Atleta COROS'}
                                </div>
                                <div className="text-[10px] text-on-surface-variant truncate">
                                  {language === 'es' ? 'Cuenta COROS vinculada (MCP)' : 'Linked COROS account (MCP)'}
                                </div>
                              </div>
                            </div>

                            <div className="flex items-center gap-1.5 w-full sm:w-auto">
                              <button
                                type="button"
                                onClick={() => loadCorosActivities(true)}
                                disabled={fetchingCoros}
                                className="flex-1 sm:flex-initial min-h-[36px] bg-[#8B1E2D] hover:bg-[#721824] disabled:opacity-50 text-white text-[11px] font-bold px-3 rounded-xl transition-all active:scale-95 flex items-center justify-center gap-1.5 shadow-xs cursor-pointer whitespace-nowrap"
                                title={language === 'es' ? 'Sincronizar actividades recientes' : 'Sync recent activities'}
                              >
                                <span className={`material-symbols-outlined text-sm ${fetchingCoros ? 'animate-spin' : ''}`}>
                                  sync
                                </span>
                                <span>
                                  {fetchingCoros
                                    ? (language === 'es' ? 'Sincronizando...' : 'Syncing...')
                                    : (language === 'es' ? 'Sincronizar' : 'Sync now')}
                                </span>
                              </button>
                              <button
                                type="button"
                                onClick={() => setShowCorosDisconnectModal(true)}
                                className="flex-1 sm:flex-initial min-h-[36px] text-[11px] font-bold text-red-500 hover:text-red-600 px-3 rounded-xl bg-red-500/10 hover:bg-red-500/15 transition-all cursor-pointer whitespace-nowrap"
                              >
                                {language === 'es' ? 'Desconectar' : 'Disconnect'}
                              </button>
                            </div>
                          </div>

                          {/* Options */}
                          <div className="space-y-2">
                            <label className="flex items-center justify-between p-3 bg-surface-container-low rounded-xl border border-outline-variant/10 cursor-pointer">
                              <div className="flex items-center gap-2.5">
                                <span className="material-symbols-outlined text-base text-on-surface-variant">link</span>
                                <div>
                                  <span className="text-xs font-bold text-primary block">
                                    {language === 'es' ? 'Incluir enlace de COROS en comentarios' : 'Include COROS link in comments'}
                                  </span>
                                  <span className="text-[10px] text-on-surface-variant block">
                                    {language === 'es' ? 'Añade el enlace original de la actividad en las notas' : 'Adds the original activity link to notes'}
                                  </span>
                                </div>
                              </div>
                              <input
                                type="checkbox"
                                checked={settings?.corosConfig?.includeLinkInNotes !== false}
                                onChange={toggleCorosLinkInNotes}
                                className="toggle-checkbox w-4 h-4 rounded text-orange-600 focus:ring-orange-500"
                              />
                            </label>
                          </div>

                          {/* Activities list & import */}
                          <div className="space-y-2 pt-2">
                            <div className="flex items-center justify-between">
                              <div className="flex items-center gap-2">
                                <h3 className="text-xs font-bold text-primary uppercase tracking-wider">
                                  {language === 'es' ? 'Actividades recientes de COROS' : 'Recent COROS activities'}
                                </h3>
                                {corosActivities.length > 0 && (
                                  <span className="text-[10px] font-bold px-1.5 py-0.5 rounded-full bg-[#8B1E2D]/10 text-[#8B1E2D]">
                                    {corosActivities.length}
                                  </span>
                                )}
                              </div>
                              {corosActivities.length > 0 && (
                                <button
                                  type="button"
                                  onClick={importAllCorosActivities}
                                  disabled={corosImporting}
                                  className="text-xs font-black text-[#8B1E2D] hover:underline flex items-center gap-1 cursor-pointer disabled:opacity-50"
                                >
                                  <span className="material-symbols-outlined text-sm">cloud_download</span>
                                  {corosImporting ? (language === 'es' ? 'Importando...' : 'Importing...') : (language === 'es' ? 'Importar todo' : 'Import all')}
                                </button>
                              )}
                            </div>

                            {fetchingCoros ? (
                              <div className="flex items-center justify-center p-8 bg-surface-container-low rounded-2xl">
                                <div className="flex flex-col items-center gap-2">
                                  <span className="material-symbols-outlined text-2xl animate-spin text-[#8B1E2D]">progress_activity</span>
                                  <span className="text-xs text-on-surface-variant">
                                    {language === 'es' ? 'Cargando actividades de COROS...' : 'Loading COROS activities...'}
                                  </span>
                                </div>
                              </div>
                            ) : corosActivities.length === 0 ? (
                              <div className="flex flex-col items-center justify-center p-6 bg-surface-container-low rounded-2xl text-center gap-2">
                                <span className="material-symbols-outlined text-3xl text-on-surface-variant/40">watch</span>
                                <span className="text-xs text-on-surface-variant">
                                  {corosAttempted
                                    ? (language === 'es' ? 'No se encontraron actividades registradas en tu reloj COROS.' : 'No activities found on your COROS watch.')
                                    : (language === 'es' ? 'Pulsa sincronizar para cargar tus entrenamientos de COROS.' : 'Click sync to fetch your COROS workouts.')}
                                </span>
                                <button
                                  type="button"
                                  onClick={() => loadCorosActivities(true)}
                                  className="mt-1 bg-[#8B1E2D] hover:bg-[#721824] text-white px-3.5 py-1.5 rounded-xl text-xs font-bold flex items-center gap-1.5 cursor-pointer shadow-xs active:scale-95 transition-all"
                                >
                                  <span className="material-symbols-outlined text-sm">sync</span>
                                  {language === 'es' ? 'Cargar actividades de COROS' : 'Fetch COROS activities'}
                                </button>
                              </div>
                            ) : (
                              <div className="max-h-72 overflow-y-auto space-y-2 pr-1">
                                {corosActivities.map((ca: any, idx: number) => {
                                  const caId = String(ca.sportDataId || ca.activityId || ca.id || idx);
                                  const isAlready = importedCorosIds.has(caId) || activities.some(
                                    a => (a as any).corosId === caId ||
                                         a.referenceUrl === `coros://activities/${caId}` ||
                                         (a.comment && a.comment.includes(caId))
                                  );

                                  let dateFmt = '';
                                  const rawDate = ca.startTime || ca.start_time || ca.date;
                                  if (rawDate) {
                                    const d = new Date(typeof rawDate === 'number' && rawDate < 10000000000 ? rawDate * 1000 : rawDate);
                                    if (!isNaN(d.getTime())) {
                                      dateFmt = d.toLocaleDateString(language === 'es' ? 'es-ES' : 'en-US', { day: 'numeric', month: 'short' });
                                    }
                                  }

                                  const distKm = ca.distance ? (ca.distance / 1000).toFixed(1) : '0';
                                  const actName = ca.sportName || ca.name || ca.activityName || 'Entrenamiento COROS';
                                  const cType = ca.sportType || ca.type || 'COROS';
                                  const mappedType = mapCorosToAppType(cType);

                                  return (
                                    <div
                                      key={caId}
                                      className="flex items-center justify-between gap-3 p-3 bg-surface-container-low rounded-xl border border-outline-variant/10"
                                    >
                                      <div className="min-w-0">
                                        <div className="flex items-center gap-1.5 flex-wrap">
                                          {dateFmt && (
                                            <span className="text-[10px] text-on-surface-variant font-extrabold bg-surface-container px-1.5 py-0.5 rounded">
                                              {dateFmt}
                                            </span>
                                          )}
                                          <span className="text-[10px] text-[#8B1E2D] bg-[#8B1E2D]/10 px-1.5 py-0.5 rounded font-black uppercase">
                                            {mappedType}
                                          </span>
                                          {(ca.hasGpx || ca.gpxTrack || ca.points) && (
                                            <span className="text-[9px] font-black bg-blue-500/10 text-blue-600 dark:text-blue-400 px-1 py-0.5 rounded">
                                              GPX
                                            </span>
                                          )}
                                        </div>
                                        <div className="text-xs font-bold text-primary truncate mt-0.5">
                                          {actName}
                                        </div>
                                        <div className="text-[10px] text-on-surface-variant/80 flex items-center gap-2 mt-0.5">
                                          <span>{distKm} km</span>
                                          {ca.elevationGain && <span>• {Math.round(ca.elevationGain)} m+</span>}
                                        </div>
                                      </div>

                                      <div className="shrink-0">
                                        {isAlready ? (
                                          <span className="text-[10px] font-black text-emerald-600 bg-emerald-500/10 border border-emerald-500/20 px-2.5 py-1.5 rounded-xl flex items-center gap-1">
                                            <span className="material-symbols-outlined text-[10px] font-bold">check</span>
                                            {language === 'es' ? 'Importada' : 'Imported'}
                                          </span>
                                        ) : (
                                          <button
                                            type="button"
                                            onClick={() => importCorosActivity(ca)}
                                            disabled={corosImporting}
                                            className="bg-[#8B1E2D] hover:bg-[#721824] disabled:bg-[#8B1E2D]/40 text-white text-[10px] font-black px-3 py-1.5 rounded-xl transition-all active:scale-95 flex items-center gap-1 shadow-sm shrink-0 cursor-pointer"
                                          >
                                            <span className="material-symbols-outlined text-[10px] font-bold">cloud_download</span>
                                            {language === 'es' ? 'Importar' : 'Import'}
                                          </button>
                                        )}
                                      </div>
                                    </div>
                                  );
                                })}
                              </div>
                            )}
                          </div>
                        </div>
                      ) : (
                        /* Connect prompt view */
                        <div className="space-y-3 bg-surface-container-low p-3.5 rounded-xl border border-outline-variant/10">
                          <div className="space-y-1">
                            <label className="text-[11px] font-bold text-primary block">
                              {language === 'es' ? 'Región de tu cuenta COROS' : 'COROS Account Region'}
                            </label>
                            <select
                              value={corosIssuer}
                              onChange={(e) => setCorosIssuer(e.target.value)}
                              className="w-full bg-surface-container border border-outline-variant/20 rounded-xl px-3 py-2 text-xs font-medium text-primary focus:outline-none focus:border-[#8B1E2D]"
                            >
                              <option value="https://mcpeu.coros.com">Europa / España (mcpeu.coros.com)</option>
                              <option value="https://mcpus.coros.com">EE.UU. / América (mcpus.coros.com)</option>
                              <option value="https://mcp.coros.com">Global Oficial (mcp.coros.com)</option>
                              <option value="https://mcpcn.coros.com">China (mcpcn.coros.com)</option>
                            </select>
                          </div>

                          <button
                            type="button"
                            onClick={() => handleConnectCoros()}
                            className="w-full sm:w-auto min-h-[42px] bg-[#8B1E2D] hover:bg-[#721824] text-white font-extrabold px-5 py-2.5 rounded-xl text-xs active:scale-95 transition-all flex items-center justify-center gap-2 shadow-sm cursor-pointer"
                          >
                            {getBrandLogoSvg('coros', 'w-4 h-4 text-white')}
                            {language === 'es' ? 'Conectar con COROS' : 'Connect with COROS'}
                          </button>
                        </div>
                      )}
                    </div>
                  )}

                  {/* Attribution & Documentation */}
                  <div className="pt-3 border-t border-outline-variant/10 flex items-center justify-between gap-2 flex-wrap text-[10px] text-on-surface-variant/70">
                    <span>
                      {language === 'es' ? 'Integración compatible con' : 'Integration powered by'}{' '}
                      <a
                        href="https://intervals.icu"
                        target="_blank"
                        rel="noopener noreferrer"
                        className="font-bold text-blue-600 dark:text-blue-400 hover:underline inline-flex items-center gap-0.5"
                      >
                        Intervals.icu API
                        <span className="material-symbols-outlined text-[10px]">open_in_new</span>
                      </a>
                      {' & '}
                      <a
                        href="https://support.coros.com/hc/es/articles/53181619102996-Crea-sobre-COROS-MCP"
                        target="_blank"
                        rel="noopener noreferrer"
                        className="font-bold text-orange-600 dark:text-orange-400 hover:underline inline-flex items-center gap-0.5"
                      >
                        COROS MCP
                        <span className="material-symbols-outlined text-[10px]">open_in_new</span>
                      </a>
                    </span>
                  </div>

                  {debugModeEnabled && (
                    <div className="pt-2">
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          setShowCorosDebugModal(true);
                          triggerImpact('light');
                        }}
                        className="w-full bg-orange-500/10 hover:bg-orange-500/20 text-orange-600 dark:text-orange-400 border border-orange-500/30 rounded-xl px-4 py-2.5 text-xs font-black flex items-center justify-center gap-2 transition-all cursor-pointer shadow-2xs"
                      >
                        <span className="material-symbols-outlined text-base font-bold">terminal</span>
                        <span>{t('corosDebugButton') || (language === 'es' ? 'Depuración COROS (Consola & Simulación)' : 'COROS Debugger (Console & Simulation)')}</span>
                      </button>
                    </div>
                  )}
                </motion.div>
              )}
            </AnimatePresence>
          </section>

          {/* Card 8.7: Integración con Android Health Connect */}
          <section
            style={{ order: integrationOrder.indexOf('healthConnect') }}
            className={`settings-integration-card bg-surface-container-lowest rounded-2xl border border-outline-variant/15 shadow-xs overflow-hidden ${isIntegrationHidden('healthConnect', isHealthConnectCollapsed) ? 'hidden' : ''}`}
          >
            <div
              className="px-3.5 py-2.5 sm:px-4 sm:py-3 flex items-center justify-between gap-2.5 cursor-pointer hover:bg-surface-container-low/40 transition-colors"
              onClick={() => {
                const nextVal = !isHealthConnectCollapsed;
                setIsHealthConnectCollapsed(nextVal);
                triggerImpact('light');
                if (!nextVal) {
                  handleSyncActivities(true);
                }
              }}
            >
              <div className="flex items-center gap-3 min-w-0">
                <div className="w-9 h-9 rounded-xl bg-surface-container-high border border-outline-variant/15 flex items-center justify-center shrink-0">
                  {getBrandLogoSvg('healthconnect', "w-5 h-5")}
                </div>
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <h3 className="text-sm font-bold text-primary truncate">
                      {language === 'es' ? 'Salud conectada' : 'Health Connect'}
                    </h3>
                    {healthConnectStatus.isHealthConnectAvailable && (
                      <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-full text-[10px] font-bold bg-emerald-500/10 text-emerald-700 dark:text-emerald-400 shrink-0">
                        <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" />
                        Android
                      </span>
                    )}
                  </div>
                  <p className="text-[11px] text-on-surface-variant/75 truncate">
                    {language === 'es' ? 'Sincronización nativa en móvil Android' : 'Native Android health sync'}
                  </p>
                </div>
              </div>
              <div className="flex items-center gap-1 shrink-0">
                {renderIntegrationReorderControls('healthConnect')}
                <button
                  type="button"
                  aria-label={isHealthConnectCollapsed ? 'Expandir Salud conectada' : 'Contraer Salud conectada'}
                  className="w-8 h-8 flex items-center justify-center text-on-surface-variant hover:bg-surface-container-high rounded-full transition-colors"
                >
                  <motion.span 
                    animate={{ rotate: isHealthConnectCollapsed ? 0 : 180 }}
                    transition={{ duration: 0.2 }}
                    className="material-symbols-outlined text-xl leading-none block"
                  >
                    expand_more
                  </motion.span>
                </button>
              </div>
            </div>

            <AnimatePresence>
              {!isHealthConnectCollapsed && (
                <motion.div
                  initial={{ height: 0, opacity: 0 }}
                  animate={{ height: 'auto', opacity: 1 }}
                  exit={{ height: 0, opacity: 0 }}
                  transition={{ duration: 0.25 }}
                  className="px-3.5 pb-4 pt-3.5 sm:px-5 sm:pb-5 sm:pt-4 border-t border-outline-variant/10 space-y-3.5"
                >
                  {/* Compact Header Toolbar with Status & Quick Actions */}
                  <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-2.5 bg-surface-container-low p-3 rounded-xl border border-outline-variant/10">
                    <div className="flex items-center gap-2.5 min-w-0">
                      <div className="w-7 h-7 rounded-lg bg-surface-container-high border border-outline-variant/15 flex items-center justify-center shrink-0">
                        {getBrandLogoSvg('healthconnect', "w-4 h-4")}
                      </div>
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5">
                          <h4 className="text-xs font-bold text-primary leading-tight truncate">
                            {language === 'es' ? 'Estado Android' : 'Android Status'}
                          </h4>
                          <button
                            type="button"
                            onClick={() => setShowHealthConnectGpxModal(true)}
                            className="w-6 h-6 rounded-full bg-surface-container-high hover:bg-surface-container border border-outline-variant/30 text-on-surface-variant hover:text-primary text-[11px] font-bold flex items-center justify-center shrink-0 cursor-pointer transition-all"
                            title={language === 'es' ? '¿Cómo activar la lectura de mapas/GPX?' : 'How to enable map/GPX routes?'}
                          >
                            ?
                          </button>
                        </div>
                        <div className="flex items-center gap-1.5 mt-0.5">
                          <span className={`w-1.5 h-1.5 rounded-full shrink-0 ${healthConnectStatus.isAndroid ? 'bg-emerald-500' : 'bg-amber-500'}`} />
                          <p className="text-[10px] text-on-surface-variant font-medium truncate" title={healthConnectStatus.statusMessage}>
                            {healthConnectStatus.statusMessage}
                          </p>
                        </div>
                      </div>
                    </div>

                    <div className="flex items-center gap-1.5 w-full sm:w-auto">
                      <button
                        type="button"
                        disabled={fetchingHealthConnect}
                        onClick={() => handleSyncActivities(false)}
                        title={language === 'es' ? 'Recargar lista de actividades' : 'Refresh activities list'}
                        className="flex-1 sm:flex-initial min-h-[36px] bg-surface-container hover:bg-surface-container-high text-on-surface text-[11px] font-bold px-3 rounded-xl transition-all flex items-center justify-center gap-1 whitespace-nowrap disabled:opacity-50 cursor-pointer"
                      >
                        <span className={`material-symbols-outlined text-sm ${fetchingHealthConnect ? 'animate-spin' : ''}`}>rotate_right</span>
                        <span>{language === 'es' ? 'Recargar' : 'Refresh'}</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => openHealthConnectApp(language)}
                        title={language === 'es' ? 'Abrir Salud conectada en Ajustes de Android' : 'Open Health Connect in Android Settings'}
                        className="flex-1 sm:flex-initial min-h-[36px] bg-surface-container hover:bg-surface-container-high text-on-surface text-[11px] font-bold px-3 rounded-xl transition-all flex items-center justify-center gap-1 whitespace-nowrap cursor-pointer"
                      >
                        <span className="material-symbols-outlined text-sm">open_in_new</span>
                        <span>{language === 'es' ? 'Abrir App' : 'Open App'}</span>
                      </button>
                    </div>
                  </div>

                  {/* Inline Activities List (Same pattern as Strava) */}
                  {fetchingHealthConnect ? (
                    <div className="flex flex-col items-center justify-center py-8 bg-surface-container-low rounded-2xl border border-outline-variant/10">
                      <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-blue-500"></div>
                      <p className="text-xs text-on-surface-variant font-bold mt-2">
                        {language === 'es' ? 'Obteniendo actividades de Google Health Connect...' : 'Fetching Google Health Connect activities...'}
                      </p>
                    </div>
                  ) : (
                    <div className="space-y-3">
                      <div className="flex items-center justify-between">
                        <span className="text-[10px] uppercase tracking-wider font-black text-on-surface-variant/80">
                          {language === 'es' ? 'Actividades recientes' : 'Recent activities'}
                        </span>
                        {healthConnectActivities.length > 0 && (
                          <button
                            type="button"
                            onClick={importAllHealthConnectActivities}
                            disabled={healthConnectImportingAll || importingHealthConnectId !== null}
                            className="text-xs font-extrabold text-blue-600 dark:text-blue-400 hover:underline flex items-center gap-1 cursor-pointer disabled:opacity-50"
                          >
                            <span className={`material-symbols-outlined text-xs ${healthConnectImportingAll ? 'animate-spin' : ''}`}>
                              {healthConnectImportingAll ? 'sync' : 'cloud_upload'}
                            </span>
                            {healthConnectImportingAll 
                              ? (language === 'es' ? 'Importando...' : 'Importing...') 
                              : (language === 'es' ? 'Importar todas' : 'Import all')}
                          </button>
                        )}
                      </div>

                      {healthConnectActivities.some(a => a.routeConsentRequired) && (
                        <div className="flex items-start gap-2.5 p-3 bg-amber-500/10 border border-amber-500/20 rounded-2xl text-xs text-amber-800 dark:text-amber-300">
                          <span className="material-symbols-outlined text-base text-amber-600 shrink-0 mt-0.5">warning</span>
                          <div className="flex-1 text-[11px] leading-relaxed">
                            <p className="font-bold mb-0.5">
                              {language === 'es' 
                                ? "Permiso de rutas de ejercicio requerido" 
                                : "Exercise route permission required"}
                            </p>
                            <p>
                              {language === 'es'
                                ? "Para ver el mapa GPS de la ruta, activa el permiso 'Rutas de ejercicio' en los Ajustes de Health Connect de Android."
                                : "To view the GPS route map, enable 'Exercise routes' permission in Android Health Connect Settings."}
                            </p>
                            <button
                              type="button"
                              onClick={() => openHealthConnectApp(language)}
                              className="mt-1.5 text-[10px] font-extrabold text-amber-700 dark:text-amber-300 underline flex items-center gap-1 cursor-pointer"
                            >
                              <span className="material-symbols-outlined text-xs">settings</span>
                              {language === 'es' ? "Abrir Ajustes de Health Connect" : "Open Health Connect Settings"}
                            </button>
                          </div>
                        </div>
                      )}

                      {healthConnectActivities.length === 0 ? (
                        <div className="flex flex-col items-center gap-2 text-xs text-on-surface-variant bg-surface-container-low p-4 rounded-2xl border border-outline-variant/10 text-center">
                          <span className="font-extrabold text-blue-600 material-symbols-outlined text-3xl mb-0.5 opacity-60">fitness_center</span>
                          <span className="font-bold text-primary">
                            {language === 'es' 
                              ? 'No se encontraron actividades de Health Connect.' 
                              : 'No Health Connect activities found.'}
                          </span>
                          <span className="opacity-80 text-[11px] leading-relaxed max-w-sm">
                            {healthConnectStatus.isNativeAPK
                              ? (language === 'es'
                                  ? 'Asegúrate de haber otorgado los permisos de lectura y tener entrenamientos registrados en tu móvil o app de salud (Google Fit, Samsung Health, Garmin, etc.).'
                                  : 'Make sure you granted read permissions and have recorded workouts on your device or health app.')
                              : (language === 'es'
                                  ? 'La sincronización con Health Connect está optimizada para la APK nativa en Android.'
                                  : 'Health Connect sync is optimized for the native Android APK.')}
                          </span>
                        </div>
                      ) : (
                        <div className="max-h-72 overflow-y-auto space-y-2 pr-1">
                          {healthConnectActivities.map((hcAct) => {
                            const isAlreadyImported = activities.some(
                              a => a.referenceUrl === `healthconnect://activities/${hcAct.id}`
                            ) || hcAct.isImported;

                            return (
                              <div
                                key={hcAct.id}
                                className="flex items-center justify-between gap-3 p-3 bg-surface-container-low rounded-2xl border border-outline-variant/10 hover:border-outline-variant/30 transition-all"
                              >
                                <div className="min-w-0 flex-1">
                                  <div className="flex items-center gap-1.5 flex-wrap mb-1">
                                    <span className="text-[10px] text-on-surface-variant font-extrabold bg-surface-container px-1.5 py-0.5 rounded">
                                      {(() => {
                                        if (!hcAct.date) return '';
                                        const dateObj = new Date(hcAct.date + 'T12:00:00');
                                        return dateObj.toLocaleDateString(language === 'es' ? 'es-ES' : 'en-US', {
                                          day: 'numeric',
                                          month: 'short',
                                        });
                                      })()}
                                    </span>
                                    <span className="text-[10px] text-emerald-600 dark:text-emerald-400 bg-emerald-500/10 px-1.5 py-0.5 rounded font-black uppercase">
                                      {hcAct.type}
                                    </span>
                                    {hcAct.hasRoute && (
                                      <span className="material-symbols-outlined text-xs text-emerald-600 dark:text-emerald-400" title="Ruta GPX">
                                        route
                                      </span>
                                    )}
                                    {hcAct.routeConsentRequired && (
                                      <span 
                                        className="text-[9px] text-amber-700 dark:text-amber-300 font-extrabold flex items-center gap-0.5 bg-amber-500/10 border border-amber-500/20 px-1.5 py-0.5 rounded cursor-pointer"
                                        title={language === 'es' ? "Para ver el mapa GPS de la ruta, activa el permiso 'Rutas de ejercicio' en los Ajustes de Health Connect de Android." : "To view the GPS route map, enable 'Exercise routes' permission in Android Health Connect Settings."}
                                        onClick={() => openHealthConnectApp(language)}
                                      >
                                        <span className="material-symbols-outlined text-[10px]">warning</span>
                                        {language === 'es' ? 'Permiso Ruta' : 'Route Permission'}
                                      </span>
                                    )}
                                  </div>
                                  <h4 className="text-xs font-black text-primary truncate">
                                    {hcAct.name}
                                  </h4>
                                  <div className="flex items-center gap-2.5 text-[10px] text-on-surface-variant/80 mt-1 flex-wrap font-medium">
                                    {hcAct.distanceKm > 0 && (
                                      <span>{hcAct.distanceKm.toFixed(2)} km</span>
                                    )}
                                    {hcAct.elevationGainMeters > 0 && (
                                      <span>+{hcAct.elevationGainMeters} m</span>
                                    )}
                                    {hcAct.durationMinutes > 0 && (
                                      <span>{hcAct.durationMinutes} min</span>
                                    )}
                                    {hcAct.avgHeartRate > 0 && (
                                      <span className="flex items-center gap-0.5 text-red-500/90 font-bold">
                                        <span className="material-symbols-outlined text-[10px]">favorite</span>
                                        {hcAct.avgHeartRate} ppm
                                      </span>
                                    )}
                                    {hcAct.steps > 0 && (
                                      <span>{hcAct.steps} pasos</span>
                                    )}
                                  </div>
                                </div>

                                <div>
                                  {isAlreadyImported ? (
                                    <span className="text-[10px] font-black text-emerald-600 dark:text-emerald-400 bg-emerald-500/10 border border-emerald-500/20 px-2.5 py-1.5 rounded-xl flex items-center gap-1 whitespace-nowrap">
                                      <span className="material-symbols-outlined text-[10px] font-bold">check</span>
                                      {language === 'es' ? 'Importada' : 'Imported'}
                                    </span>
                                  ) : (
                                    <button
                                      type="button"
                                      disabled={importingHealthConnectId === hcAct.id || healthConnectImportingAll}
                                      onClick={() => handleImportHealthConnectActivity(hcAct)}
                                      className="bg-[#1A73E8] hover:bg-[#1557B0] disabled:bg-[#1A73E8]/40 text-white text-[10px] font-black px-3 py-1.5 rounded-xl transition-all active:scale-95 flex items-center gap-1 shadow-sm shrink-0 cursor-pointer"
                                    >
                                      {importingHealthConnectId === hcAct.id ? (
                                        <>
                                          <span className="material-symbols-outlined text-[10px] animate-spin">rotate_right</span>
                                          {language === 'es' ? 'Guardando...' : 'Saving...'}
                                        </>
                                      ) : (
                                        <>
                                          <span className="material-symbols-outlined text-[10px] font-bold">cloud_download</span>
                                          {language === 'es' ? 'Importar' : 'Import'}
                                        </>
                                      )}
                                    </button>
                                  )}
                                </div>
                              </div>
                            );
                          })}
                        </div>
                      )}
                    </div>
                  )}
                </motion.div>
              )}
            </AnimatePresence>
          </section>
          </>
          )}

          {activeSettingsTab === 'general' && (
          <>
          {/* Card 2: Tipos de Actividad */}
          <section className="bg-surface-container-lowest rounded-3xl border border-outline-variant/10 shadow-sm overflow-hidden">
            <div 
              className="p-6 flex items-center justify-between gap-3 cursor-pointer hover:bg-surface-container-low/50 transition-colors select-none"
              onClick={() => {
                setIsActivityTypesCollapsed(!isActivityTypesCollapsed);
                triggerImpact('light');
              }}
            >
              <div className="flex items-center gap-3 min-w-0">
                <div className="w-10 h-10 rounded-xl bg-primary/10 flex items-center justify-center text-primary shrink-0">
                  <span className="material-symbols-outlined">category</span>
                </div>
                <div className="min-w-0">
                  <h3 className="text-lg font-bold text-primary truncate">{t('activityTypesSettings')}</h3>
                  <p className="text-xs text-on-surface-variant/80 truncate">{t('activityTypesSettingsDesc')}</p>
                </div>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  className="p-2 text-on-surface-variant hover:bg-surface-container-high rounded-full transition-all cursor-pointer"
                >
                  <motion.span
                    animate={{ rotate: isActivityTypesCollapsed ? 0 : 180 }}
                    transition={{ duration: 0.2 }}
                    className="material-symbols-outlined text-xl leading-none block"
                  >
                    expand_more
                  </motion.span>
                </button>
              </div>
            </div>

            <AnimatePresence initial={false}>
              {!isActivityTypesCollapsed && (
                <motion.div
                  initial={{ height: 0, opacity: 0 }}
                  animate={{ height: 'auto', opacity: 1 }}
                  exit={{ height: 0, opacity: 0 }}
                  transition={{ duration: 0.2, ease: 'easeInOut' }}
                  className="px-6 pb-6 border-t border-outline-variant/10 space-y-6 pt-6"
                >
                  {settingsLoading ? (
                    <div className="flex justify-center py-8">
                      <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-primary"></div>
                    </div>
                  ) : (
                    <div className="space-y-8">
                      <div className="space-y-4">
                        <h4 className="text-xs font-black uppercase tracking-widest text-on-surface-variant/70">{t('defaultTypes')}</h4>
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                          {sortedDefaultTypes.map(type => {
                            const isEnabled = enabledDefaultTypes.includes(type);
                            const currentColor = customColors[type] || ACTIVITY_COLORS[type] || '#ffffff';
                            
                            return (
                              <div key={type} className="flex items-center justify-between bg-surface-container-low/40 p-2.5 rounded-2xl border border-outline-variant/10 gap-3">
                                <button
                                  onClick={() => toggleDefaultType(type)}
                                  className={`flex-1 flex items-center gap-2 text-xs font-bold transition-all text-left ${
                                    isEnabled ? 'text-primary' : 'text-on-surface-variant/60'
                                  }`}
                                >
                                  <span className="material-symbols-outlined text-base">
                                    {isEnabled ? 'check_box' : 'check_box_outline_blank'}
                                  </span>
                                  <span className="truncate">{getTranslatedType(type)}</span>
                                </button>
                                
                                <div className="flex items-center gap-2">
                                  {customColors[type] && (
                                    <button 
                                      onClick={() => handleResetActivityColor(type)}
                                      className="text-error/80 hover:text-error hover:bg-error/10 p-1 rounded-lg transition-all flex items-center justify-center cursor-pointer"
                                      title={t('resetColor')}
                                    >
                                      <span className="material-symbols-outlined text-sm">restart_alt</span>
                                    </button>
                                  )}
                                  <label 
                                    className="relative w-6 h-6 rounded-full border border-outline-variant/25 shadow-sm hover:scale-110 active:scale-95 transition-all cursor-pointer shrink-0 block" 
                                    style={{ backgroundColor: currentColor }}
                                    title={t('selectColor')}
                                  >
                                    <input 
                                      type="color"
                                      value={currentColor}
                                      onChange={(e) => handleUpdateActivityColor(type, e.target.value)}
                                      className="absolute inset-0 w-full h-full opacity-0 cursor-pointer"
                                    />
                                  </label>
                                </div>
                              </div>
                            );
                          })}
                        </div>
                      </div>

                      <div className="space-y-4">
                        <div className="flex items-center justify-between">
                          <h4 className="text-xs font-black uppercase tracking-widest text-on-surface-variant/70">{t('customTypes')}</h4>
                          <span className="text-[10px] font-bold text-on-surface-variant/60">
                            {customTypes.length} {language === 'es' ? 'creadas' : 'created'}
                          </span>
                        </div>

                        <div className="space-y-2">
                          {customTypes.length === 0 ? (
                            <div className="text-center py-6 px-4 bg-surface-container-low/20 rounded-2xl border border-dashed border-outline-variant/20">
                              <span className="material-symbols-outlined text-3xl text-on-surface-variant/40 mb-1">dashboard_customize</span>
                              <p className="text-xs text-on-surface-variant italic">{t('noCustomTypes')}</p>
                            </div>
                          ) : (
                            customTypes.map(type => (
                              <div key={type.id} className="flex items-center gap-3 bg-surface-container-low/40 hover:bg-surface-container-low/80 p-3 rounded-2xl border border-outline-variant/10 transition-all">
                                <div 
                                  className="w-9 h-9 rounded-xl flex items-center justify-center shrink-0 shadow-sm border border-black/5" 
                                  style={{ backgroundColor: `${type.color}20`, color: type.color }}
                                >
                                  <ActivityIcon type={type.name} customTypes={customTypes} size="20px" />
                                </div>
                                <div className="flex-1 min-w-0">
                                  <span className="text-sm font-bold text-primary block truncate">{type.name}</span>
                                </div>

                                <div className="flex items-center gap-2 shrink-0">
                                  <label 
                                    className="relative w-6 h-6 rounded-full border border-outline-variant/25 shadow-sm hover:scale-110 active:scale-95 transition-all cursor-pointer block" 
                                    style={{ backgroundColor: type.color }}
                                    title={t('selectColor')}
                                  >
                                    <input 
                                      type="color"
                                      value={type.color}
                                      onChange={(e) => handleUpdateCustomTypeColor(type.id, e.target.value)}
                                      className="absolute inset-0 w-full h-full opacity-0 cursor-pointer"
                                    />
                                  </label>

                                  <button 
                                    type="button"
                                    onClick={() => setEditingCustomType({ id: type.id, name: type.name, color: type.color, icon: type.icon || 'directions_run' })}
                                    className="text-on-surface-variant hover:text-primary hover:bg-primary/10 p-2 rounded-xl transition-colors cursor-pointer"
                                    title={t('editCustomType')}
                                  >
                                    <span className="material-symbols-outlined text-lg">edit</span>
                                  </button>

                                  <button 
                                    type="button"
                                    onClick={() => setDeletingCustomType({ id: type.id, name: type.name })}
                                    className="text-error/80 hover:text-error hover:bg-error/10 p-2 rounded-xl transition-colors cursor-pointer"
                                    title={t('delete')}
                                  >
                                    <span className="material-symbols-outlined text-lg">delete</span>
                                  </button>
                                </div>
                              </div>
                            ))
                          )}
                        </div>

                        {/* Formulario de creación de nueva actividad personalizada */}
                        <div className="bg-surface-container-highest/30 p-4 sm:p-5 rounded-2xl space-y-4 border border-outline-variant/10">
                          <h5 className="text-xs font-bold text-primary flex items-center gap-1.5">
                            <span className="material-symbols-outlined text-base">add_circle</span>
                            {t('addCustomType')}
                          </h5>

                          <div className="flex flex-col gap-2">
                            <label className="text-[10px] uppercase tracking-[0.15em] font-extrabold text-on-surface-variant/70 ml-1">{t('typeName')}</label>
                            <input 
                              value={newTypeName}
                              onChange={(e) => setNewTypeName(e.target.value)}
                              placeholder="Ej. Pádel, Trail Running, Crossfit..."
                              className="bg-surface-container-lowest border border-outline-variant/15 rounded-xl px-4 py-3 text-sm font-bold text-on-surface focus:ring-2 focus:ring-primary/20 transition-all shadow-sm"
                            />
                          </div>

                          <div className="flex flex-col gap-2">
                            <label className="text-[10px] uppercase tracking-[0.15em] font-extrabold text-on-surface-variant/70 ml-1">{t('typeColor')}</label>
                            <div className="flex flex-wrap items-center gap-2">
                              {PRESET_COLORS.map(color => (
                                <button
                                  key={color}
                                  type="button"
                                  onClick={() => setNewTypeColor(color)}
                                  className={`w-7 h-7 rounded-full border-2 transition-all cursor-pointer ${newTypeColor === color ? 'border-primary scale-110 shadow-md ring-2 ring-primary/30' : 'border-transparent'}`}
                                  style={{ backgroundColor: color }}
                                />
                              ))}
                              <label className="relative w-7 h-7 rounded-full border-2 border-dashed border-outline-variant/40 hover:scale-110 active:scale-95 transition-all cursor-pointer shrink-0 block bg-surface-container flex items-center justify-center">
                                <span className="material-symbols-outlined text-xs text-on-surface-variant">palette</span>
                                <input 
                                  type="color"
                                  value={newTypeColor}
                                  onChange={(e) => setNewTypeColor(e.target.value)}
                                  className="absolute inset-0 w-full h-full opacity-0 cursor-pointer"
                                />
                              </label>
                            </div>
                          </div>

                          <div className="flex flex-col gap-2">
                            <label className="text-[10px] uppercase tracking-[0.15em] font-extrabold text-on-surface-variant/70 ml-1">{t('typeIcon')}</label>
                            <div className="grid grid-cols-6 sm:grid-cols-9 gap-1.5 max-h-40 overflow-y-auto p-2 bg-surface-container-lowest rounded-xl border border-outline-variant/15">
                              {PRESET_ACTIVITY_ICONS.map(iconOpt => {
                                const isSelected = newTypeIcon === iconOpt.id;
                                return (
                                  <button
                                    key={iconOpt.id}
                                    type="button"
                                    onClick={() => setNewTypeIcon(iconOpt.id)}
                                    title={iconOpt.label}
                                    className={`p-2 rounded-xl flex items-center justify-center transition-all cursor-pointer ${
                                      isSelected 
                                        ? 'shadow-md scale-105 ring-2' 
                                        : 'bg-surface-container-low text-on-surface-variant hover:bg-surface-container-high hover:text-primary'
                                    }`}
                                    style={isSelected ? { backgroundColor: `${newTypeColor}20`, color: newTypeColor, border: `1.5px solid ${newTypeColor}`, boxShadow: `0 0 0 2px ${newTypeColor}40` } : undefined}
                                  >
                                    <ActivityIcon 
                                      type="CustomTemp" 
                                      customTypes={[{ id: 'temp', name: 'CustomTemp', color: newTypeColor, icon: iconOpt.id }]} 
                                      size="20px" 
                                    />
                                  </button>
                                );
                              })}
                            </div>
                          </div>

                          {/* Live Preview Card */}
                          <div className="flex items-center gap-3 bg-surface-container-lowest/80 p-3 rounded-xl border border-outline-variant/15">
                            <div 
                              className="w-9 h-9 rounded-xl flex items-center justify-center shrink-0 shadow-sm" 
                              style={{ backgroundColor: `${newTypeColor}20`, color: newTypeColor, border: `1.5px solid ${newTypeColor}40` }}
                            >
                              <ActivityIcon type="CustomTemp" customTypes={[{ id: 'temp', name: 'CustomTemp', color: newTypeColor, icon: newTypeIcon }]} size="20px" />
                            </div>
                            <div className="flex-1 min-w-0">
                              <span className="text-sm font-extrabold text-primary block truncate">
                                {newTypeName.trim() || (language === 'es' ? 'Nueva actividad' : 'New activity')}
                              </span>
                              <span className="text-[10px] font-bold text-on-surface-variant/70 uppercase tracking-wider block">
                                {language === 'es' ? 'Vista previa del icono y color' : 'Icon & color preview'}
                              </span>
                            </div>
                          </div>

                          <button 
                            type="button"
                            onClick={addCustomType}
                            disabled={!newTypeName.trim()}
                            className="w-full bg-primary text-on-primary font-bold py-3 rounded-xl hover:opacity-90 transition-all flex items-center justify-center gap-2 disabled:opacity-50 shadow-sm cursor-pointer"
                          >
                            <span className="material-symbols-outlined text-lg">add</span>
                            {t('addCustomType')}
                          </button>
                        </div>
                      </div>
                    </div>
                  )}
                </motion.div>
              )}
            </AnimatePresence>
          </section>
          </>
          )}

          {activeSettingsTab === 'data' && (
          <>
          {/* Card 6: Nube y Sincronización */}
          <section className="bg-surface-container-lowest rounded-3xl border border-outline-variant/10 shadow-sm overflow-hidden">
            <div 
              className="p-6 flex items-center justify-between gap-3 cursor-pointer hover:bg-surface-container-low/50 transition-colors select-none"
              onClick={() => {
                setIsCloudSyncCollapsed(!isCloudSyncCollapsed);
                triggerImpact('light');
              }}
            >
              <div className="flex items-center gap-3 min-w-0">
                <div className="w-10 h-10 rounded-xl bg-primary/10 flex items-center justify-center text-primary shrink-0 animate-pulse">
                  <span className="material-symbols-outlined mb-0.5">cloud</span>
                </div>
                <div className="min-w-0">
                  <h3 className="text-lg font-bold text-primary truncate">
                    {language === 'es' ? 'Nube y Sincronización' : 'Cloud & Sync Status'}
                  </h3>
                  <p className="text-xs text-on-surface-variant/80 truncate">
                    {language === 'es' ? 'Estado de tus datos en tiempo real' : 'Real-time state of your data'}
                  </p>
                </div>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  className="p-2 text-on-surface-variant hover:bg-surface-container-high rounded-full transition-all cursor-pointer"
                >
                  <motion.span
                    animate={{ rotate: isCloudSyncCollapsed ? 0 : 180 }}
                    transition={{ duration: 0.2 }}
                    className="material-symbols-outlined text-xl leading-none block"
                  >
                    expand_more
                  </motion.span>
                </button>
              </div>
            </div>

            <AnimatePresence initial={false}>
              {!isCloudSyncCollapsed && (
                <motion.div
                  initial={{ height: 0, opacity: 0 }}
                  animate={{ height: 'auto', opacity: 1 }}
                  exit={{ height: 0, opacity: 0 }}
                  transition={{ duration: 0.2, ease: 'easeInOut' }}
                  className="px-6 pb-6 border-t border-outline-variant/10 space-y-4 pt-6"
                >
                  {/* Firebase / Firestore */}
                  <div className="bg-surface-container-low p-4 rounded-2xl flex flex-col gap-3 border border-outline-variant/5">
                    <div className="flex items-start justify-between">
                      <div className="flex items-center gap-2">
                        <span className="material-symbols-outlined text-[#F5820D] font-bold">database</span>
                        <span className="text-xs uppercase tracking-[0.15em] font-extrabold text-on-surface-variant/80">
                          Firebase Firestore
                        </span>
                      </div>
                      <div className="flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-black bg-surface-container-highest">
                        {navigator.onLine ? (
                          <>
                            <span className="w-2 h-2 rounded-full bg-green-500 animate-pulse"></span>
                            <span className="text-green-600">ONLINE</span>
                          </>
                        ) : (
                          <>
                            <span className="w-2 h-2 rounded-full bg-red-400"></span>
                            <span className="text-red-500">OFFLINE</span>
                          </>
                        )}
                      </div>
                    </div>

                    <div className="flex items-center justify-between">
                      <div>
                        <p className="text-xs font-bold text-on-surface">
                          {language === 'es' ? 'Estado de sincronización' : 'Sync status'}
                        </p>
                        <div className="text-[11px] text-on-surface-variant/80 leading-relaxed max-w-[210px] sm:max-w-none mt-0.5">
                          {hasPendingWrites ? (
                            <div className="flex flex-col gap-1">
                              <span>
                                {language === 'es' 
                                  ? '⚠️ Tienes cambios pendientes en el dispositivo por guardar en Firebase.'
                                  : '⚠️ You have pending changes on the device waiting to sync with Firebase.'}
                              </span>
                              {pendingWritesDetails && (
                                <div className="text-[10px] text-amber-500 font-bold mt-1 flex flex-wrap gap-x-2 gap-y-0.5 bg-amber-500/10 dark:bg-amber-500/20 px-2 py-1 rounded-lg w-fit">
                                  <span className="opacity-90">{language === 'es' ? 'Pendiente:' : 'Pending:'}</span>
                                  {pendingWritesDetails.activities && (
                                    <span>• {language === 'es' ? 'Actividades' : 'Activities'}</span>
                                  )}
                                  {pendingWritesDetails.settings && (
                                    <span>• {language === 'es' ? 'Ajustes' : 'Settings'}</span>
                                  )}
                                  {pendingWritesDetails.guides && (
                                    <span>• {language === 'es' ? 'Biblioteca' : 'Library'}</span>
                                  )}
                                  {pendingWritesDetails.gear && (
                                    <span>• {language === 'es' ? 'Material' : 'Gear'}</span>
                                  )}
                                  {pendingWritesDetails.packs && (
                                    <span>• {language === 'es' ? 'Kits (Packs)' : 'Kits'}</span>
                                  )}
                                </div>
                              )}
                            </div>
                          ) : (
                            <span>
                              {language === 'es'
                                ? '✅ Todos tus datos están sincronizados y seguros en la nube de Firebase.'
                                : '✅ All your data is perfectly synced and secured in the Firebase cloud.'}
                            </span>
                          )}
                        </div>
                      </div>
                      <span className={`material-symbols-outlined text-2xl px-2 shrink-0 ${hasPendingWrites ? 'text-amber-500' : 'text-green-500'}`}>
                        {hasPendingWrites ? 'sync_problem' : 'cloud_done'}
                      </span>
                    </div>

                    {((hasPendingWrites && (!syncVerifyResult || !syncVerifyResult.success)) || syncVerifyResult) && (
                      <div className="border-t border-outline-variant/10 pt-3 mt-1 flex flex-col gap-2">
                        {hasPendingWrites && (!syncVerifyResult || !syncVerifyResult.success) && (
                          <button
                            onClick={handleVerifySync}
                            disabled={verifyingSync}
                            className="flex items-center justify-center gap-1.5 w-full py-2.5 px-3 rounded-xl bg-primary text-on-primary hover:bg-primary/90 transition-all text-xs font-black shadow-sm disabled:opacity-50 active:scale-95 cursor-pointer"
                          >
                            <span className={`material-symbols-outlined text-[16px] ${verifyingSync ? 'animate-spin' : ''}`}>
                              {verifyingSync ? 'sync' : 'cloud_upload'}
                            </span>
                            {verifyingSync 
                              ? (language === 'es' ? 'Sincronizando con Firebase...' : 'Syncing with Firebase...') 
                              : (language === 'es' ? 'Sincronizar ahora' : 'Sync now')}
                          </button>
                        )}

                        {syncVerifyResult && (
                          <motion.div
                            initial={{ opacity: 0, y: -10 }}
                            animate={{ opacity: 1, y: 0 }}
                            className={`p-2.5 rounded-xl border text-xs flex flex-col gap-1 ${
                              syncVerifyResult.success 
                                ? 'bg-green-500/10 text-green-700 dark:text-green-400 border-green-500/20' 
                                : 'bg-red-500/10 text-red-700 dark:text-red-400 border-red-500/20'
                            }`}
                          >
                            <div className="flex items-center gap-1 font-bold">
                              <span className="material-symbols-outlined text-[16px]">
                                {syncVerifyResult.success ? 'check_circle' : 'error'}
                              </span>
                              <span>{syncVerifyResult.message}</span>
                            </div>
                            <p className="opacity-80 text-[10px] leading-normal">{syncVerifyResult.details}</p>
                          </motion.div>
                        )}
                      </div>
                    )}

                    {isQuotaExceeded && (
                      <div className="bg-red-500/10 text-red-600 dark:text-red-400 border border-red-500/20 px-3 py-2.5 rounded-xl flex items-start gap-2 text-[11px] leading-relaxed font-semibold mt-1">
                        <span className="material-symbols-outlined text-[16px] text-red-500 shrink-0 mt-0.5">cloud_off</span>
                        <div>
                          {language === 'es' ? (
                            <>
                              <strong>Límite de Firebase superado:</strong> Se ha alcanzado la cuota gratuita diaria del servidor. La base de datos está funcionando en modo sin conexión temporal. Tus cambios se guardarán en tu dispositivo y se subirán solos cuando la cuota se reinicie.
                            </>
                          ) : (
                            <>
                              <strong>Firebase limit exceeded:</strong> The server's daily free quota has been reached. The database is working in offline-only mode temporarily. Your changes are saved locally and will auto-sync once the quota resets.
                            </>
                          )}
                        </div>
                      </div>
                    )}
                  </div>

                  {/* Google Sheets / Webhook */}
                  <div className="bg-surface-container-low p-4 rounded-2xl flex flex-col gap-3 border border-outline-variant/5">
                    <div className="flex items-start justify-between">
                      <div className="flex items-center gap-2">
                        <span className="material-symbols-outlined text-green-600 font-bold">table_view</span>
                        <span className="text-xs uppercase tracking-[0.15em] font-extrabold text-on-surface-variant/80">
                          Google Sheets
                        </span>
                      </div>
                      <div className="flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-black bg-surface-container-highest">
                        {webhookUrl ? (
                          <>
                            <span className="w-2 h-2 rounded-full bg-green-500"></span>
                            <span className="text-green-600">{language === 'es' ? 'CONFIGURADO' : 'CONFIGURED'}</span>
                          </>
                        ) : (
                          <>
                            <span className="w-2 h-2 rounded-full bg-outline-variant/50"></span>
                            <span className="text-on-surface-variant/75">{language === 'es' ? 'SIN USAR' : 'NOT CONFIGURED'}</span>
                          </>
                        )}
                      </div>
                    </div>

                    <div className="flex items-center justify-between">
                      <div>
                        <p className="text-xs font-bold text-on-surface">
                          {language === 'es' ? 'Cola de reintentos local' : 'Local retry queue'}
                        </p>
                        <div className="text-[11px] text-on-surface-variant/80 leading-relaxed max-w-[210px] sm:max-w-none mt-0.5">
                          {offlineQueueCount > 0 ? (
                            <span>
                              {language === 'es' 
                                ? `⚠️ Tienes ${offlineQueueCount} cambios pendientes de subir a Sheets. Se subirán al tener conexión.`
                                : `⚠️ You have ${offlineQueueCount} pending Sheets changes. They will retry when connected.`}
                            </span>
                          ) : (
                            <span>
                              {language === 'es'
                                ? '✅ No hay cambios de Sheets pendientes en la cola de reintentos local.'
                                : '✅ No pending Sheets changes remaining in the local retry queue.'}
                            </span>
                          )}
                        </div>
                      </div>
                      <span className={`material-symbols-outlined text-2xl px-2 shrink-0 ${offlineQueueCount > 0 ? 'text-amber-500' : 'text-green-500'}`}>
                        {offlineQueueCount > 0 ? 'pending_actions' : 'check_circle'}
                      </span>
                    </div>

                    {offlineQueueCount > 0 && (
                      <button
                        disabled={syncing || localQueueSyncing}
                        onClick={async () => {
                          setLocalQueueSyncing(true);
                          try {
                            const { syncOfflineQueue } = await import('../utils/offlineQueue');
                            const success = await syncOfflineQueue(user!.uid);
                            if (success) {
                              showToast(language === 'es' ? '¡Cola procesada con éxito!' : 'Queue processed successfully!', 'sync');
                              const queue = await getOfflineQueue(user!.uid);
                              setOfflineQueueCount(queue.length);
                            } else {
                              showToast(language === 'es' ? 'Error al procesar algunos elementos' : 'Error processing some queue items', 'warning');
                            }
                          } catch (err) {
                            console.error(err);
                          } finally {
                            setLocalQueueSyncing(false);
                          }
                        }}
                        className="w-full mt-1 bg-surface-container-highest hover:bg-surface-container-high text-primary font-extrabold py-2.5 rounded-xl text-xs flex items-center justify-center gap-1.5 border border-outline-variant/10 active:scale-95 transition-all disabled:opacity-50 cursor-pointer"
                      >
                        <span className={`material-symbols-outlined text-sm leading-none ${localQueueSyncing ? 'animate-spin' : ''}`}>rotate_right</span>
                        {language === 'es' ? 'Procesar cola local ahora' : 'Process local queue now'}
                      </button>
                    )}
                  </div>
                </motion.div>
              )}
            </AnimatePresence>
          </section>

          {/* Card 3: Exportar CSV y Backup */}
          <CollapsibleCard
            icon="download_for_offline"
            title={`${t('exportCsv')} & Backup`}
            subtitle={language === 'es' ? 'Descarga tus actividades en CSV o JSON' : 'Download your activities in CSV or JSON'}
            isCollapsed={isExportCollapsed}
            onToggle={() => {
              setIsExportCollapsed(!isExportCollapsed);
              triggerImpact('light');
            }}
          >
            <p className="text-on-surface-variant text-sm leading-relaxed">
              {t('csvHelp')}
            </p>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <button 
                onClick={handleExportCSV}
                className="flex items-center justify-center gap-2 bg-surface-container-highest text-primary font-bold py-3 rounded-xl border border-outline-variant/20 hover:bg-surface-container-high transition-colors cursor-pointer"
              >
                <span className="material-symbols-outlined text-lg">download</span>
                {t('exportCsv')}
              </button>
              <button 
                onClick={handleExportJSON}
                className="flex items-center justify-center gap-2 bg-surface-container-highest text-primary font-bold py-3 rounded-xl border border-outline-variant/20 hover:bg-surface-container-high transition-colors cursor-pointer"
              >
                <span className="material-symbols-outlined text-lg">backup</span>
                {t('exportJson')}
              </button>
            </div>
          </CollapsibleCard>

          {/* Card 4: Importar CSV */}
          <CollapsibleCard
            icon="upload_file"
            title={t('importTitle')}
            subtitle={language === 'es' ? 'Restaura tus datos desde un archivo CSV' : 'Restore your data from a CSV file'}
            isCollapsed={isImportCollapsed}
            onToggle={() => {
              setIsImportCollapsed(!isImportCollapsed);
              triggerImpact('light');
            }}
          >
            <div>
              <p className="text-on-surface-variant text-sm leading-relaxed mb-2">
                {t('importDesc')}
              </p>
              <p className="text-xs text-on-surface-variant/70">
                {t('importHelp')}
              </p>
            </div>

            <div className="flex flex-col gap-4">
              <input 
                type="file" 
                accept=".csv,text/csv" 
                ref={fileInputRef}
                onChange={handleFileUpload}
                className="hidden"
                id="csv-upload"
              />
              <label 
                htmlFor="csv-upload"
                className="w-full flex items-center justify-center gap-2 bg-surface-container-highest text-primary font-bold py-3 rounded-xl border border-outline-variant/20 hover:bg-surface-container-high transition-colors cursor-pointer"
              >
                <span className="material-symbols-outlined text-lg">upload_file</span>
                {importing ? t('importing') : t('selectCsv')}
              </label>

              {importResult && (
                <div className={`p-4 rounded-xl text-sm font-bold ${importResult.includes('Success') || importResult.includes('Éxito') || importResult.includes('Succès') ? 'bg-green-100 text-green-800' : 'bg-red-100 text-red-800'}`}>
                  {importResult}
                </div>
              )}
            </div>
          </CollapsibleCard>
          </>
          )}

          {activeSettingsTab === 'integrations' && (
          <>
          {/* Card 7: Integración con Google Sheets */}
          <section
            style={{ order: integrationOrder.indexOf('googleSheets') }}
            className={`settings-integration-card bg-surface-container-lowest rounded-2xl border border-outline-variant/15 shadow-xs overflow-hidden ${isIntegrationHidden('googleSheets', isGoogleSheetsCollapsed) ? 'hidden' : ''}`}
          >
            <div 
              className="px-3.5 py-2.5 sm:px-4 sm:py-3 flex items-center justify-between gap-2.5 cursor-pointer hover:bg-surface-container-low/40 transition-colors select-none"
              onClick={() => {
                setIsGoogleSheetsCollapsed(!isGoogleSheetsCollapsed);
                triggerImpact('light');
              }}
            >
              <div className="flex items-center gap-3 min-w-0">
                <div className="w-9 h-9 rounded-xl bg-green-500/10 flex items-center justify-center text-green-600 shrink-0">
                  <span className="material-symbols-outlined text-[20px]">table_view</span>
                </div>
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <h3 className="text-sm font-bold text-primary truncate">Google Sheets</h3>
                    {integrationConnectedMap.googleSheets && (
                      <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-full text-[10px] font-bold bg-emerald-500/10 text-emerald-700 dark:text-emerald-400 shrink-0">
                        <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" />
                        {language === 'es' ? 'Activo' : 'Active'}
                      </span>
                    )}
                  </div>
                  <p className="text-[11px] text-on-surface-variant/75 truncate">
                    {language === 'es' ? 'Exportación automática a hoja de cálculo' : 'Automatic spreadsheet export'}
                  </p>
                </div>
              </div>
              <div className="flex items-center gap-1 shrink-0">
                {renderIntegrationReorderControls('googleSheets')}
                <button
                  type="button"
                  aria-label={isGoogleSheetsCollapsed ? 'Expandir Google Sheets' : 'Contraer Google Sheets'}
                  className="w-8 h-8 flex items-center justify-center text-on-surface-variant hover:bg-surface-container-high rounded-full transition-colors cursor-pointer"
                >
                  <motion.span
                    animate={{ rotate: isGoogleSheetsCollapsed ? 0 : 180 }}
                    transition={{ duration: 0.2 }}
                    className="material-symbols-outlined text-xl leading-none block"
                  >
                    expand_more
                  </motion.span>
                </button>
              </div>
            </div>

            <AnimatePresence initial={false}>
              {!isGoogleSheetsCollapsed && (
                <motion.div
                  initial={{ height: 0, opacity: 0 }}
                  animate={{ height: 'auto', opacity: 1 }}
                  exit={{ height: 0, opacity: 0 }}
                  transition={{ duration: 0.2, ease: 'easeInOut' }}
                  className="px-3.5 pb-4 pt-3.5 sm:px-5 sm:pb-5 sm:pt-4 border-t border-outline-variant/10 space-y-3.5"
                >
                  <p className="text-on-surface-variant text-xs leading-relaxed">
                    {t('sheetsInstructions')}
                  </p>

                  {/* Collapsible/Accordion instructions block to save extreme amount of height */}
                  <div className="border border-outline-variant/15 rounded-xl overflow-hidden bg-surface-container-low/40">
                    <button
                      type="button"
                      onClick={() => {
                        setShowSheetsInstructions(!showSheetsInstructions);
                        triggerImpact('light');
                      }}
                      className="w-full flex items-center justify-between px-3.5 py-2.5 font-bold text-xs text-primary hover:bg-surface-container-low transition-colors cursor-pointer"
                    >
                      <div className="flex items-center gap-2 min-w-0">
                        <span className="material-symbols-outlined text-green-600 text-base shrink-0">menu_book</span>
                        <span className="truncate">{language === 'es' ? 'Instrucciones y código Apps Script' : 'Instructions & Apps Script code'}</span>
                      </div>
                      <motion.span
                        animate={{ rotate: showSheetsInstructions ? 180 : 0 }}
                        transition={{ duration: 0.2 }}
                        className="material-symbols-outlined text-lg leading-none shrink-0"
                      >
                        expand_more
                      </motion.span>
                    </button>

                    <AnimatePresence initial={false}>
                      {showSheetsInstructions && (
                        <motion.div
                          initial={{ height: 0, opacity: 0 }}
                          animate={{ height: 'auto', opacity: 1 }}
                          exit={{ height: 0, opacity: 0 }}
                          transition={{ duration: 0.23, ease: 'easeInOut' }}
                          className="overflow-hidden border-t border-outline-variant/10"
                        >
                          <div className="p-3.5 space-y-3 bg-surface-container-lowest/50">
                            <div className="space-y-3">
                              <h3 className="font-bold text-primary text-[11px] uppercase tracking-wider">{t('legend')}:</h3>
                              <ol className="list-decimal list-inside text-xs text-on-surface-variant space-y-2">
                                <li>{t('sheetsStep1')}</li>
                                <li>{t('sheetsStep2')}</li>
                                <li>{t('sheetsStep3')}</li>
                              </ol>
                              
                              <div className="relative">
                                <pre className="bg-surface-container-low p-3 rounded-xl text-[10px] overflow-x-auto border border-outline-variant/20 text-on-surface font-mono max-h-52">
                                  <code>{scriptCode}</code>
                                </pre>
                                <button 
                                  onClick={() => {
                                    navigator.clipboard.writeText(scriptCode);
                                    showToast(language === 'es' ? 'Código copiado al portapapeles' : 'Code copied to clipboard', 'content_copy');
                                  }}
                                  className="absolute top-2 right-2 p-2 bg-surface-container-lowest rounded-lg shadow-sm border border-outline-variant/10 text-primary hover:bg-surface-container-high transition-colors cursor-pointer"
                                  title={t('copyCode')}
                                >
                                  <span className="material-symbols-outlined text-sm">content_copy</span>
                                </button>
                              </div>

                              <ol className="list-decimal list-inside text-xs text-on-surface-variant space-y-2" start={4}>
                                <li>{t('sheetsStep4')}</li>
                                <li>{t('sheetsStep5')}</li>
                                <li>{t('sheetsStep6')}</li>
                                <li>{t('sheetsStep7')}</li>
                                <li>{t('sheetsStep8')}</li>
                              </ol>
                            </div>
                          </div>
                        </motion.div>
                      )}
                    </AnimatePresence>
                  </div>

                  <div className="flex flex-col gap-1.5">
                    <label className="text-[11px] font-bold text-primary">Webhook URL de Google Sheets</label>
                    <div className="relative flex items-center">
                      <span className="material-symbols-outlined text-on-surface-variant/50 absolute left-3 text-base leading-none">link</span>
                      <input 
                        value={webhookUrl} 
                        onChange={(e) => setWebhookUrl(e.target.value)} 
                        className="w-full bg-surface-container-low border border-outline-variant/20 rounded-xl pl-9 pr-3 py-2.5 text-xs font-bold text-on-surface focus:ring-2 focus:ring-green-500/20 transition-all" 
                        placeholder={t('webhookPlaceholder')} 
                        type="url"
                      />
                    </div>
                  </div>

                  {debugModeEnabled ? (
                    <div className="flex gap-2">
                      <button 
                        type="button"
                        onClick={handleVerifySheets}
                        disabled={testingSheets || !webhookUrl.trim()}
                        className="flex-1 bg-surface-container-high hover:bg-surface-container-highest text-primary font-bold py-3 rounded-xl border border-outline-variant/20 active:scale-[0.98] transition-all flex items-center justify-center gap-1.5 text-xs disabled:opacity-50 cursor-pointer"
                      >
                        <span className={`material-symbols-outlined text-sm leading-none font-bold ${testingSheets ? 'animate-spin' : ''}`}>
                          {testingSheets ? 'rotate_right' : 'electrical_services'}
                        </span>
                        {testingSheets ? (language === 'es' ? 'Probando...' : 'Testing...') : (language === 'es' ? 'Probar Webhook' : 'Test Webhook')}
                      </button>
                      <button 
                        type="button"
                        onClick={handleSaveSheets}
                        className="flex-1 bg-green-600 hover:bg-green-700 text-white font-extrabold py-3 rounded-xl shadow-md active:scale-[0.98] transition-all flex items-center justify-center gap-2 text-xs cursor-pointer"
                      >
                        <span className="material-symbols-outlined text-sm leading-none font-bold">save</span>
                        {sheetsSaved ? (language === 'es' ? '¡Guardado!' : 'Saved!') : (language === 'es' ? 'Guardar Webhook' : 'Save Webhook')}
                      </button>
                    </div>
                  ) : (
                    <button 
                      type="button"
                      onClick={handleSaveSheets}
                      className="w-full bg-green-600 hover:bg-green-700 text-white font-extrabold py-3 rounded-xl shadow-md active:scale-[0.98] transition-all flex items-center justify-center gap-2 text-xs cursor-pointer"
                    >
                      <span className="material-symbols-outlined text-sm leading-none font-bold">save</span>
                      {sheetsSaved ? (language === 'es' ? '¡Guardado!' : 'Saved!') : (language === 'es' ? 'Guardar Webhook' : 'Save Webhook')}
                    </button>
                  )}

                  {debugModeEnabled && (
                    <button
                      type="button"
                      onClick={() => {
                        triggerImpact('light');
                        setShowSheetsDebugModal(true);
                      }}
                      className="w-full bg-surface-container-high/60 hover:bg-surface-container-high text-primary font-bold py-2.5 rounded-xl border border-outline-variant/20 active:scale-[0.98] transition-all flex items-center justify-center gap-2 text-xs cursor-pointer"
                    >
                      <span className="material-symbols-outlined text-sm leading-none text-amber-500 font-bold">bug_report</span>
                      <span>{language === 'es' ? 'Herramienta de Diagnóstico / Debugger' : 'Diagnostic Tool / Debugger'}</span>
                    </button>
                  )}

                  {/* Troubleshooting tip box */}
                  {debugModeEnabled && (
                    <div className="p-3 bg-amber-500/10 border border-amber-500/20 rounded-xl text-[11px] text-amber-800 dark:text-amber-300 space-y-1.5">
                      <div className="font-bold flex items-center gap-1.5 text-xs">
                        <span className="material-symbols-outlined text-sm">lightbulb</span>
                        <span>{language === 'es' ? '¿No ves los cambios en la hoja?' : 'Not seeing changes in your sheet?'}</span>
                      </div>
                      <ul className="list-disc list-inside space-y-1 text-[11px] leading-relaxed opacity-90 pl-1">
                        <li>
                          {language === 'es' 
                            ? 'Al cambiar el código en Apps Script debes crear una Nueva versión: Implementar > Administrar implementaciones > Editar > Versión: "Nueva versión" > Implementar.'
                            : 'When updating Apps Script code you must create a New version: Deploy > Manage deployments > Edit > Version: "New version" > Deploy.'}
                        </li>
                        <li>
                          {language === 'es'
                            ? 'El script debe crearse desde Extensiones > Apps Script dentro de tu hoja (no como script independiente).'
                            : 'The script must be created via Extensions > Apps Script inside your sheet (not as a standalone script).'}
                        </li>
                        <li>
                          {language === 'es'
                            ? 'En Apps Script ve a "Ejecuciones" (a la izquierda) para ver el registro exacto de cada envío y cualquier error que ocurra.'
                            : 'In Apps Script, click "Executions" on the left menu to view exact execution logs and any errors.'}
                        </li>
                      </ul>
                    </div>
                  )}

                  {debugModeEnabled && sheetsTestResult && (
                    <div className={`p-3 rounded-xl text-xs font-bold leading-relaxed flex items-start gap-2 ${sheetsTestResult.success ? 'bg-green-500/10 text-green-700 dark:text-green-400 border border-green-500/20' : 'bg-red-500/10 text-red-700 dark:text-red-400 border border-red-500/20'}`}>
                      <span className="material-symbols-outlined text-sm shrink-0 mt-0.5">
                        {sheetsTestResult.success ? 'check_circle' : 'error'}
                      </span>
                      <span>{sheetsTestResult.message}</span>
                    </div>
                  )}

                  <div className="pt-4 border-t border-outline-variant/10 space-y-3">
                    <div>
                      <h4 className="text-xs font-bold uppercase tracking-wider text-primary">{t('syncAllTitle')}</h4>
                      <p className="text-[11px] text-on-surface-variant/80 leading-relaxed mt-1">
                        {t('syncAllDesc')}
                      </p>
                    </div>
                    <button 
                      disabled={syncing}
                      onClick={async () => {
                        await handleSyncAll();
                      }}
                      className="w-full bg-surface-container-high hover:bg-surface-container-highest text-primary font-extrabold py-3 rounded-xl border border-outline-variant/20 active:scale-[0.98] transition-all flex items-center justify-center gap-1.5 disabled:opacity-50 text-xs cursor-pointer"
                    >
                      <span className={`material-symbols-outlined text-sm leading-none font-bold ${syncing ? 'animate-spin' : ''}`}>rotate_right</span>
                      {syncing ? t('syncing') : t('syncAllButton')}
                    </button>
                    {syncResult && (
                      <div className={`mt-3 p-3 rounded-xl text-xs font-bold leading-relaxed ${syncResult.includes('Success') || syncResult.includes('Éxito') || syncResult.includes('Succès') ? 'bg-green-100 text-green-800' : 'bg-red-100 text-red-800'}`}>
                        {syncResult}
                      </div>
                    )}
                  </div>
                </motion.div>
              )}
            </AnimatePresence>
          </section>

          {/* Card 8: Almacenamiento de Fotos con Cloudinary */}
          <section
            style={{ order: integrationOrder.indexOf('cloudinary') }}
            className={`settings-integration-card bg-surface-container-lowest rounded-2xl border border-outline-variant/15 shadow-xs overflow-hidden ${isIntegrationHidden('cloudinary', isCloudinaryCollapsed) ? 'hidden' : ''}`}
          >
            <div
              className="px-3.5 py-2.5 sm:px-4 sm:py-3 flex items-center justify-between gap-2.5 cursor-pointer hover:bg-surface-container-low/40 transition-colors"
              onClick={() => {
                setIsCloudinaryCollapsed(!isCloudinaryCollapsed);
                triggerImpact('light');
              }}
            >
              <div className="flex items-center gap-3 min-w-0">
                <div className="w-9 h-9 rounded-xl bg-sky-500/10 flex items-center justify-center text-sky-600 shrink-0">
                  <span className="material-symbols-outlined text-[20px]">cloud_upload</span>
                </div>
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <h3 className="text-sm font-bold text-primary truncate">Cloudinary</h3>
                    {integrationConnectedMap.cloudinary && (
                      <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-full text-[10px] font-bold bg-emerald-500/10 text-emerald-700 dark:text-emerald-400 shrink-0">
                        <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" />
                        {language === 'es' ? 'Activo' : 'Active'}
                      </span>
                    )}
                  </div>
                  <p className="text-[11px] text-on-surface-variant/75 truncate">
                    {language === 'es' ? 'Almacenamiento de fotos en la nube' : 'Cloud photo storage'}
                  </p>
                </div>
              </div>
              <div className="flex items-center gap-1 shrink-0" onClick={(e) => e.stopPropagation()}>
                {renderIntegrationReorderControls('cloudinary')}
                <button 
                  type="button"
                  onClick={() => {
                    setShowCloudinaryInfo(true);
                    triggerImpact('light');
                  }}
                  className="w-8 h-8 rounded-full bg-sky-500/10 hover:bg-sky-500/20 text-sky-600 text-xs font-bold flex items-center justify-center shrink-0 cursor-pointer transition-colors"
                  title={language === 'es' ? 'Ver tutorial de Cloudinary' : 'View Cloudinary tutorial'}
                >
                  ?
                </button>
                <button
                  type="button"
                  aria-label={isCloudinaryCollapsed ? 'Expandir Cloudinary' : 'Contraer Cloudinary'}
                  onClick={() => {
                    setIsCloudinaryCollapsed(!isCloudinaryCollapsed);
                    triggerImpact('light');
                  }}
                  className="w-8 h-8 flex items-center justify-center text-on-surface-variant hover:bg-surface-container-high rounded-full transition-colors cursor-pointer"
                >
                  <motion.span
                    animate={{ rotate: isCloudinaryCollapsed ? 0 : 180 }}
                    transition={{ duration: 0.2 }}
                    className="material-symbols-outlined text-xl leading-none block"
                  >
                    expand_more
                  </motion.span>
                </button>
              </div>
            </div>

            <AnimatePresence initial={false}>
              {!isCloudinaryCollapsed && (
                <motion.div
                  initial={{ height: 0, opacity: 0 }}
                  animate={{ height: 'auto', opacity: 1 }}
                  exit={{ height: 0, opacity: 0 }}
                  transition={{ duration: 0.2, ease: 'easeInOut' }}
                  className="px-3.5 pb-4 pt-3.5 sm:px-5 sm:pb-5 sm:pt-4 space-y-3.5 border-t border-outline-variant/10"
                >
                  <div className="bg-surface-container-low/60 p-3.5 rounded-xl border border-outline-variant/10 space-y-3">
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                      <div className="flex flex-col gap-1">
                        <label className="text-[11px] font-bold text-primary">
                          Cloud Name
                        </label>
                        <input 
                          value={cloudinaryCloudName} 
                          onChange={(e) => setCloudinaryCloudName(e.target.value)} 
                          className="bg-surface-container-lowest border border-outline-variant/20 rounded-xl px-3 py-2 text-xs font-bold text-on-surface focus:ring-2 focus:ring-sky-500/20 transition-all w-full" 
                          placeholder="Ex. dyq9x8p7z" 
                          type="text"
                        />
                      </div>
                      
                      <div className="flex flex-col gap-1">
                        <label className="text-[11px] font-bold text-primary">
                          Upload Preset (Unsigned)
                        </label>
                        <input 
                          value={cloudinaryUploadPreset} 
                          onChange={(e) => setCloudinaryUploadPreset(e.target.value)} 
                          className="bg-surface-container-lowest border border-outline-variant/20 rounded-xl px-3 py-2 text-xs font-bold text-on-surface focus:ring-2 focus:ring-sky-500/20 transition-all w-full" 
                          placeholder="Ex. preset_unsigned_alpine" 
                          type="text"
                        />
                      </div>
                    </div>

                    <details className="border-t border-outline-variant/10 pt-2.5 group">
                      <summary className="flex items-center justify-between gap-2 text-xs font-bold text-sky-700 dark:text-sky-400 cursor-pointer select-none list-none py-1">
                        <span className="flex items-center gap-1.5 min-w-0">
                          <span className="material-symbols-outlined text-base shrink-0">auto_delete</span>
                          <span className="truncate">
                            {language === 'es' ? 'Borrado automático (API Key y Secret)' : 'Auto-deletion (API Key & Secret)'}
                          </span>
                          <span className={`text-[10px] px-1.5 py-0.5 rounded-full font-bold shrink-0 ${cloudinaryApiSecret ? 'bg-emerald-500/10 text-emerald-700 dark:text-emerald-400' : 'bg-surface-container-high text-on-surface-variant'}`}>
                            {cloudinaryApiSecret ? (language === 'es' ? 'Activo' : 'Active') : (language === 'es' ? 'Opcional' : 'Optional')}
                          </span>
                        </span>
                        <span className="material-symbols-outlined text-base shrink-0 transition-transform group-open:rotate-180">expand_more</span>
                      </summary>

                      <div className="pt-2.5 space-y-2.5">
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                          <div className="flex flex-col gap-1">
                            <label className="text-[11px] font-bold text-on-surface-variant">
                              API Key
                            </label>
                            <input 
                              value={cloudinaryApiKey} 
                              onChange={(e) => setCloudinaryApiKey(e.target.value)} 
                              className="bg-surface-container-lowest border border-outline-variant/20 rounded-xl px-3 py-2 text-xs font-bold text-on-surface focus:ring-2 focus:ring-sky-500/20 transition-all w-full font-mono" 
                              placeholder="Ex. 9886a96082a2..." 
                              type="password"
                            />
                          </div>
                          
                          <div className="flex flex-col gap-1">
                            <label className="text-[11px] font-bold text-on-surface-variant">
                              API Secret
                            </label>
                            <input 
                              value={cloudinaryApiSecret} 
                              onChange={(e) => setCloudinaryApiSecret(e.target.value)} 
                              className="bg-surface-container-lowest border border-outline-variant/20 rounded-xl px-3 py-2 text-xs font-bold text-on-surface focus:ring-2 focus:ring-sky-500/20 transition-all w-full font-mono" 
                              placeholder="Ex. aSDF123abc456..." 
                              type="password"
                            />
                          </div>
                        </div>
                        <p className="text-[10px] text-on-surface-variant/80 leading-snug">
                          {language === 'es'
                            ? 'Solo necesario si quieres que al borrar una actividad también se borren sus fotos en Cloudinary.'
                            : 'Only needed if you want deleting an activity to also remove its photos from Cloudinary.'}
                        </p>
                      </div>
                    </details>
                  </div>

                  <div className="flex items-center justify-between bg-surface-container-low/60 px-3.5 py-2.5 rounded-xl border border-outline-variant/10">
                    <div className="flex flex-col gap-0.5 pr-3 min-w-0">
                      <span className="font-bold text-xs text-on-surface">
                        {language === 'es' 
                          ? 'Guardar topos en vías realizadas' 
                          : language === 'fr' 
                          ? 'Enregistrer les topos pour les voies réalisées' 
                          : 'Save topos for completed activities'}
                      </span>
                      <span className="text-[10px] text-on-surface-variant leading-snug">
                        {language === 'es'
                          ? 'Si se desactiva, solo aparecerá en actividades planeadas.'
                          : language === 'fr'
                          ? 'Si désactivé, affiché uniquement pour les activités planifiées.'
                          : 'If disabled, only shown on planned activities.'}
                      </span>
                    </div>
                    <button
                      type="button"
                      role="switch"
                      aria-checked={cloudinarySaveLoggedTopos}
                      onClick={toggleSaveLoggedTopos}
                      className="relative min-h-[44px] min-w-[44px] -my-2 -mr-2 p-2 flex items-center justify-center cursor-pointer shrink-0"
                    >
                      <div className={`w-12 h-6 rounded-full transition-colors relative ${cloudinarySaveLoggedTopos ? 'bg-primary' : 'bg-outline-variant/30'}`}>
                        <div className={`w-5 h-5 bg-surface-container-lowest rounded-full absolute top-0.5 transition-transform ${cloudinarySaveLoggedTopos ? 'translate-x-6' : 'translate-x-0.5'}`}></div>
                      </div>
                    </button>
                  </div>

                  {debugModeEnabled && cloudinaryTestResult && (
                    <div className={`p-4 rounded-xl text-xs flex items-start gap-2 border ${
                      cloudinaryTestResult.canDelete
                        ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-600 dark:text-emerald-400'
                        : cloudinaryTestResult.success
                        ? 'bg-amber-500/10 border-amber-500/30 text-amber-600 dark:text-amber-400'
                        : 'bg-rose-500/10 border-rose-500/30 text-rose-600 dark:text-rose-400'
                    }`}>
                      <span className="material-symbols-outlined text-[18px] shrink-0 mt-0.5">
                        {cloudinaryTestResult.canDelete ? 'verified' : cloudinaryTestResult.success ? 'info' : 'error'}
                      </span>
                      <div className="space-y-1">
                        <p className="font-extrabold leading-snug">
                          {cloudinaryTestResult.canDelete
                            ? (language === 'es' ? '¡Conexión y borrado en Cloudinary verificados!' : 'Cloudinary connection & deletion verified!')
                            : cloudinaryTestResult.success
                            ? (language === 'es' ? 'Solo subidas habilitadas' : 'Uploads only enabled')
                            : (language === 'es' ? 'Fallo en la prueba de conexión' : 'Connection test failed')}
                        </p>
                        <p className="opacity-90 leading-relaxed font-semibold">
                          {cloudinaryTestResult.message}
                        </p>
                        {cloudinaryTestResult.error && (
                          <p className="text-[10px] font-mono opacity-80 mt-1">
                            {cloudinaryTestResult.error}
                          </p>
                        )}
                      </div>
                    </div>
                  )}

                  {debugModeEnabled ? (
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                      <button 
                        type="button"
                        onClick={handleTestCloudinary}
                        disabled={testingCloudinary || !cloudinaryCloudName}
                        className="w-full bg-surface-container hover:bg-surface-container-high text-on-surface border border-outline-variant/30 font-extrabold py-3 rounded-xl shadow-sm active:scale-[0.98] transition-all flex items-center justify-center gap-2 text-xs cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
                      >
                        <span className={`material-symbols-outlined text-sm leading-none font-bold ${testingCloudinary ? 'animate-spin' : ''}`}>
                          {testingCloudinary ? 'sync' : 'network_check'}
                        </span>
                        {testingCloudinary 
                          ? (language === 'es' ? 'Comprobando...' : 'Checking...') 
                          : (language === 'es' ? 'Comprobar Conexión y Borrado' : 'Test Connection & Deletion')}
                      </button>

                      <button 
                        onClick={handleSaveCloudinary}
                        className="w-full bg-sky-600 hover:bg-sky-700 text-white font-extrabold py-3 rounded-xl shadow-md active:scale-[0.98] transition-all flex items-center justify-center gap-2 text-xs cursor-pointer"
                      >
                        <span className="material-symbols-outlined text-sm leading-none font-bold">save</span>
                        {cloudinarySaved ? (language === 'es' ? '¡Guardado!' : 'Saved!') : (language === 'es' ? 'Guardar Credenciales' : 'Save Credentials')}
                      </button>
                    </div>
                  ) : (
                    <button 
                      onClick={handleSaveCloudinary}
                      className="w-full bg-sky-600 hover:bg-sky-700 text-white font-extrabold py-3 rounded-xl shadow-md active:scale-[0.98] transition-all flex items-center justify-center gap-2 text-xs cursor-pointer"
                    >
                      <span className="material-symbols-outlined text-sm leading-none font-bold">save</span>
                      {cloudinarySaved ? (language === 'es' ? '¡Guardado!' : 'Saved!') : (language === 'es' ? 'Guardar Credenciales de Cloudinary' : 'Save Cloudinary Credentials')}
                    </button>
                  )}
                </motion.div>
              )}
            </AnimatePresence>
          </section>
          </>
          )}

          {activeSettingsTab === 'data' && (
          <>
          {/* Card 9: Eliminar todos los datos */}
          <section className="bg-surface-container-lowest rounded-3xl border border-red-500/20 shadow-sm overflow-hidden">
            <div 
              className="p-6 flex items-center justify-between gap-3 cursor-pointer hover:bg-red-500/5 transition-colors select-none"
              onClick={() => {
                setIsDangerZoneCollapsed(!isDangerZoneCollapsed);
                triggerImpact('light');
              }}
            >
              <div className="flex items-center gap-3 min-w-0">
                <div className="w-10 h-10 rounded-xl bg-red-500/10 flex items-center justify-center text-red-600 shrink-0">
                  <span className="material-symbols-outlined font-bold">delete_forever</span>
                </div>
                <div className="min-w-0">
                  <h3 className="text-lg font-bold text-red-600 truncate">
                    {language === 'es' ? 'Eliminar todos los datos' : t('deleteAllTitle')}
                  </h3>
                  <p className="text-xs text-on-surface-variant/80 truncate">
                    {language === 'es' ? 'Borra permanentemente tu cuenta y actividades' : t('deleteAllDesc')}
                  </p>
                </div>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  className="p-2 text-on-surface-variant hover:bg-surface-container-high rounded-full transition-all cursor-pointer"
                >
                  <motion.span
                    animate={{ rotate: isDangerZoneCollapsed ? 0 : 180 }}
                    transition={{ duration: 0.2 }}
                    className="material-symbols-outlined text-xl leading-none block text-red-600"
                  >
                    expand_more
                  </motion.span>
                </button>
              </div>
            </div>

            <AnimatePresence initial={false}>
              {!isDangerZoneCollapsed && (
                <motion.div
                  initial={{ height: 0, opacity: 0 }}
                  animate={{ height: 'auto', opacity: 1 }}
                  exit={{ height: 0, opacity: 0 }}
                  transition={{ duration: 0.2, ease: 'easeInOut' }}
                  className="px-6 pb-6 border-t border-red-500/10 space-y-6 pt-6"
                >
                  <p className="text-on-surface-variant text-sm leading-relaxed">
                    {t('deleteAllDesc')}
                  </p>

                  <button 
                    onClick={() => setShowDeleteAllModal(true)}
                    className="w-full bg-red-600 text-on-primary font-bold py-3 rounded-xl shadow-md active:scale-[0.98] transition-transform flex items-center justify-center gap-2 cursor-pointer"
                  >
                    <span className="material-symbols-outlined text-lg">delete_forever</span>
                    {t('deleteAllButton')}
                  </button>

                  {deleteResult && (
                    <div className={`p-4 rounded-xl text-sm font-bold ${deleteResult.includes('Éxito') || deleteResult.includes('Success') || deleteResult.includes('Succès') ? 'bg-green-100 text-green-800' : 'bg-red-100 text-red-800'}`}>
                      {deleteResult}
                    </div>
                  )}
                </motion.div>
              )}
            </AnimatePresence>
          </section>

          {/* Privacy Center & Legal Notice Card */}
          <div className="bg-surface-container-lowest rounded-3xl p-6 border border-primary/20 shadow-xs space-y-4">
            <div className="flex items-center gap-3.5">
              <div className="w-12 h-12 rounded-2xl bg-primary text-on-primary flex items-center justify-center shadow-xs shrink-0">
                <span className="material-symbols-outlined text-2xl">shield_person</span>
              </div>
              <div className="flex-1 min-w-0">
                <h3 className="text-sm font-black text-primary">
                  {language === 'es' ? 'Centro de Privacidad y Control de Datos' : 'Privacy & Data Control Center'}
                </h3>
                <p className="text-xs text-on-surface-variant leading-relaxed mt-0.5">
                  {language === 'es'
                    ? 'Exporta en JSON/GPX, zonas de privacidad de ruta, revoca Strava/Garmin, gestiona consentimientos o borra tu cuenta.'
                    : 'Export JSON/GPX, route privacy masking, revoke third-party APIs, manage consents, or delete account.'}
                </p>
              </div>
            </div>

            <button
              onClick={() => navigate('/privacy')}
              className="w-full py-3 px-4 rounded-xl bg-primary text-on-primary font-bold text-xs flex items-center justify-center gap-2 hover:brightness-105 active:scale-[0.98] transition-all cursor-pointer shadow-xs"
            >
              <span className="material-symbols-outlined text-base">privacy_tip</span>
              {language === 'es' ? 'Acceder al Centro de Privacidad' : 'Go to Privacy Center'}
            </button>

            <div className="pt-2 border-t border-outline-variant/10 flex flex-wrap items-center justify-center gap-x-4 gap-y-2 text-xs text-on-surface-variant font-medium">
              <Link to="/privacy-policy" className="hover:text-primary underline">
                {language === 'es' ? 'Política de Privacidad' : 'Privacy Policy'}
              </Link>
              <span>•</span>
              <Link to="/terms" className="hover:text-primary underline">
                {language === 'es' ? 'Términos de Uso' : 'Terms of Use'}
              </Link>
              <span>•</span>
              <Link to="/cookies" className="hover:text-primary underline">
                {language === 'es' ? 'Cookies y Caché' : 'Cookies & Cache'}
              </Link>
              <span>•</span>
              <a href="mailto:alpineer.tracker@gmail.com" className="hover:text-primary underline">
                {language === 'es' ? 'Contacto de Privacidad' : 'Privacy Contact'}
              </a>
            </div>

            <p className="text-[10px] text-center text-on-surface-variant/70 leading-relaxed pt-1">
              {language === 'es'
                ? 'Alpine Tracker es un logbook deportivo personal. No realiza afirmaciones médicas ni garantiza rescate, auxilio o navegación fiable.'
                : 'Alpine Tracker is a personal sports logbook. It makes no medical claims and does not promise rescue, emergency assistance, or navigation.'}
            </p>
          </div>
          </>
          )}

          <div style={{ order: 99 }} className="flex justify-center pt-6 pb-4">
            <span className="text-xs font-mono text-on-surface-variant/50">v1.6.8</span>
          </div>
      </div>












      {infoModal && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm"
          onClick={(e) => {
            if (e.target === e.currentTarget) setInfoModal(null);
          }}
        >
          <div className="bg-surface-container-lowest rounded-3xl p-5 w-full max-w-sm shadow-2xl border border-outline-variant/10 text-on-surface animate-in fade-in zoom-in duration-150" onClick={(e) => e.stopPropagation()}>
            <h3 className="text-xl font-extrabold text-primary mb-2 flex items-center gap-2">
              <span className="material-symbols-outlined text-action-info text-2xl">info</span>
              {infoModal.title}
            </h3>
            <p className="text-on-surface-variant mb-6 text-sm">{infoModal.text}</p>
            <div className="flex gap-3 justify-end">
              <button 
                onClick={() => setInfoModal(null)}
                className="px-5 py-2.5 rounded-xl font-bold bg-primary text-on-primary shadow-md hover:shadow-lg transition-all active:scale-95"
              >
                {language === 'es' ? 'Entendido' : 'Got it'}
              </button>
            </div>
          </div>
        </div>
      )}

      {showDeleteAllModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm">
          <div className="bg-surface-container-lowest rounded-3xl p-5 w-full max-w-sm shadow-2xl border border-outline-variant/10 text-on-surface animate-in fade-in zoom-in duration-150">
            <h3 className="text-xl font-extrabold text-primary mb-2">{t('deleteAllTitle')}</h3>
            <p className="text-on-surface-variant mb-6 text-sm">{t('deleteAllConfirm')}</p>
            <div className="flex gap-3 justify-end">
              <button 
                onClick={() => setShowDeleteAllModal(false)}
                className="px-5 py-2.5 rounded-xl font-bold text-on-surface-variant hover:bg-surface-container-highest transition-colors"
              >
                {t('cancel')}
              </button>
              <button 
                onClick={handleDeleteAll}
                disabled={deleting}
                className="px-5 py-2.5 rounded-xl font-bold bg-red-600 text-on-primary shadow-md hover:bg-red-700 hover:shadow-lg transition-all active:scale-95 disabled:opacity-50"
              >
                {deleting ? t('deleting') : t('delete')}
              </button>
            </div>
          </div>
        </div>
      )}

      {showStravaDisconnectModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm">
          <div className="bg-surface-container-lowest rounded-3xl p-5 w-full max-w-sm shadow-2xl border border-outline-variant/10 text-on-surface animate-in fade-in zoom-in duration-150">
            <div className="flex items-center gap-3 mb-4">
              <div className="w-10 h-10 rounded-xl bg-red-500/15 flex items-center justify-center text-red-600 font-bold">
                <span className="material-symbols-outlined font-black">link_off</span>
              </div>
              <h3 className="text-lg font-extrabold text-primary">
                {language === 'es' ? 'Desconectar Strava' : 'Disconnect Strava'}
              </h3>
            </div>
            <p className="text-on-surface-variant mb-6 text-sm leading-relaxed font-semibold">
              {language === 'es' 
                ? '¿Seguro que deseas desconectar tu cuenta de Strava? No se eliminarán tus actividades ya importadas, pero ya no podrás obtener actividades nuevas.' 
                : 'Are you sure you want to disconnect your Strava account? Your already imported activities will not be deleted, but you will not be able to fetch new ones.'}
            </p>
            <div className="flex gap-3 justify-end">
              <button 
                onClick={() => setShowStravaDisconnectModal(false)}
                className="px-4 py-2 rounded-xl font-bold text-xs text-on-surface-variant hover:bg-surface-container-highest transition-colors"
              >
                {language === 'es' ? 'Cancelar' : 'Cancel'}
              </button>
              <button 
                onClick={executeDisconnectStrava}
                className="px-4 py-2 rounded-xl font-bold text-xs bg-red-600 text-white shadow-md hover:bg-red-700 transition-all active:scale-95 text-center flex items-center gap-1.5"
              >
                <span className="material-symbols-outlined text-sm">link_off</span>
                {language === 'es' ? 'Desconectar' : 'Disconnect'}
              </button>
            </div>
          </div>
        </div>
      )}

      {showGarminDisconnectModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm">
          <div className="bg-surface-container-lowest rounded-3xl p-5 w-full max-w-sm shadow-2xl border border-outline-variant/10 text-on-surface animate-in fade-in zoom-in duration-150">
            <div className="flex items-center gap-3 mb-4">
              <div className="w-10 h-10 rounded-xl bg-red-500/15 flex items-center justify-center text-red-600 font-bold">
                <span className="material-symbols-outlined font-black">link_off</span>
              </div>
              <h3 className="text-lg font-extrabold text-primary">
                {language === 'es' ? 'Desconectar Garmin' : 'Disconnect Garmin'}
              </h3>
            </div>
            <p className="text-on-surface-variant mb-6 text-sm leading-relaxed font-semibold">
              {language === 'es' 
                ? '¿Seguro que deseas desconectar tu cuenta de Garmin Connect? No se eliminarán tus actividades ya importadas.' 
                : 'Are you sure you want to disconnect your Garmin Connect account? Your already imported activities will not be deleted.'}
            </p>
            <div className="flex gap-3 justify-end">
              <button 
                onClick={() => setShowGarminDisconnectModal(false)}
                className="px-4 py-2 rounded-xl font-bold text-xs text-on-surface-variant hover:bg-surface-container-highest transition-colors"
              >
                {language === 'es' ? 'Cancelar' : 'Cancel'}
              </button>
              <button 
                onClick={disconnectGarmin}
                className="px-4 py-2 rounded-xl font-bold text-xs bg-red-600 text-white shadow-md hover:bg-red-700 transition-all active:scale-95 text-center flex items-center gap-1.5"
              >
                <span className="material-symbols-outlined text-sm">link_off</span>
                {language === 'es' ? 'Desconectar' : 'Disconnect'}
              </button>
            </div>
          </div>
        </div>
      )}

      {showCorosDisconnectModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm">
          <div className="bg-surface-container-lowest rounded-3xl p-5 w-full max-w-sm shadow-2xl border border-outline-variant/10 text-on-surface animate-in fade-in zoom-in duration-150">
            <div className="flex items-center gap-3 mb-4">
              <div className="w-10 h-10 rounded-xl bg-red-500/15 flex items-center justify-center text-red-600 font-bold">
                <span className="material-symbols-outlined font-black">link_off</span>
              </div>
              <h3 className="text-lg font-extrabold text-primary">
                {language === 'es' ? 'Desconectar COROS' : 'Disconnect COROS'}
              </h3>
            </div>
            <p className="text-on-surface-variant mb-6 text-sm leading-relaxed font-semibold">
              {language === 'es' 
                ? '¿Seguro que deseas desconectar tu reloj COROS? Tus actividades ya importadas se mantendrán intactas en tu diario.' 
                : 'Are you sure you want to disconnect your COROS watch? Your already imported activities will remain safe in your logbook.'}
            </p>
            <div className="flex gap-3 justify-end">
              <button 
                onClick={() => setShowCorosDisconnectModal(false)}
                className="px-4 py-2 rounded-xl font-bold text-xs text-on-surface-variant hover:bg-surface-container-highest transition-colors"
              >
                {language === 'es' ? 'Cancelar' : 'Cancel'}
              </button>
              <button 
                onClick={disconnectCoros}
                className="px-4 py-2 rounded-xl font-bold text-xs bg-red-600 text-white shadow-md hover:bg-red-700 transition-all active:scale-95 text-center flex items-center gap-1.5"
              >
                <span className="material-symbols-outlined text-sm">link_off</span>
                {language === 'es' ? 'Desconectar' : 'Disconnect'}
              </button>
            </div>
          </div>
        </div>
      )}

      {showIntervalsDisconnectModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm">
          <div className="bg-surface-container-lowest rounded-3xl p-5 w-full max-w-sm shadow-2xl border border-outline-variant/10 text-on-surface animate-in fade-in zoom-in duration-150">
            <div className="flex items-center gap-3 mb-4">
              <div className="w-10 h-10 rounded-xl bg-red-500/15 flex items-center justify-center text-red-600 font-bold">
                <span className="material-symbols-outlined font-black">link_off</span>
              </div>
              <h3 className="text-lg font-extrabold text-primary">
                {language === 'es' ? 'Desconectar Puente Intervals.icu' : 'Disconnect Intervals.icu Bridge'}
              </h3>
            </div>
            <p className="text-on-surface-variant mb-6 text-sm leading-relaxed font-semibold">
              {language === 'es' 
                ? '¿Seguro que deseas desconectar el puente de sincronización con Intervals.icu? Las actividades que ya hayas importado seguirán guardadas intactas.' 
                : 'Are you sure you want to disconnect the Intervals.icu bridge? Your imported activities will remain safe in your logbook.'}
            </p>
            <div className="flex gap-3 justify-end">
              <button 
                onClick={() => setShowIntervalsDisconnectModal(false)}
                className="px-4 py-2 rounded-xl font-bold text-xs text-on-surface-variant hover:bg-surface-container-highest transition-colors cursor-pointer"
              >
                {language === 'es' ? 'Cancelar' : 'Cancel'}
              </button>
              <button 
                onClick={disconnectIntervals}
                className="px-4 py-2 rounded-xl font-bold text-xs bg-red-600 text-white shadow-md hover:bg-red-700 transition-all active:scale-95 text-center flex items-center gap-1.5 cursor-pointer"
              >
                <span className="material-symbols-outlined text-sm">link_off</span>
                {language === 'es' ? 'Desconectar' : 'Disconnect'}
              </button>
            </div>
          </div>
        </div>
      )}

      {showIntervalsTutorialModal && (
        <Suspense fallback={null}>
          <IntervalsTutorialModal
            isOpen={showIntervalsTutorialModal}
            onClose={() => setShowIntervalsTutorialModal(false)}
            onConfigureNow={() => {
              setShowIntervalsTutorialModal(false);
              setCorosSyncMethod('intervals');
            }}
          />
        </Suspense>
      )}

      {showStravaImportConfirmModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm">
          <div className="bg-surface-container-lowest rounded-3xl p-5 w-full max-w-sm shadow-2xl border border-outline-variant/10 text-on-surface animate-in fade-in zoom-in duration-150">
            <div className="flex items-center gap-3 mb-4">
              <div className="w-10 h-10 rounded-xl bg-orange-500/15 flex items-center justify-center text-orange-600 font-bold">
                <span className="material-symbols-outlined font-black">directions_run</span>
              </div>
              <h3 className="text-lg font-extrabold text-primary">
                {language === 'es' ? 'Sincronizar Actividades' : 'Sync Activities'}
              </h3>
            </div>
            <p className="text-on-surface-variant mb-6 text-sm leading-relaxed font-semibold">
              {language === 'es' 
                ? `¿Quieres importar las ${stravaUnimportedCount} actividades nuevas encontradas en Strava? Se añadirán a tu historial con distancias, desniveles y tracks de mapas de forma automatizada.` 
                : `Do you want to import the ${stravaUnimportedCount} new activities found on Strava? They will be added to your history with distances, elevation gains, and map tracks automatically.`}
            </p>
            <div className="flex gap-3 justify-end">
              <button 
                onClick={() => setShowStravaImportConfirmModal(false)}
                className="px-4 py-2 rounded-xl font-bold text-xs text-on-surface-variant hover:bg-surface-container-highest transition-colors"
              >
                {language === 'es' ? 'Cancelar' : 'Cancel'}
              </button>
              <button 
                onClick={executeAllStravaImport}
                className="px-4 py-2 rounded-xl font-bold text-xs bg-orange-500 hover:bg-orange-600 text-white shadow-md transition-all active:scale-95 text-center flex items-center gap-1.5"
              >
                <span className="material-symbols-outlined text-sm">cloud_download</span>
                {language === 'es' ? 'Importar Todo' : 'Import All'}
              </button>
            </div>
          </div>
        </div>
      )}

      {showFriendImportConfirmModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm animate-in fade-in duration-150">
          <div className="bg-surface-container-lowest rounded-3xl p-5 w-full max-w-sm shadow-2xl border border-outline-variant/10 text-on-surface animate-in fade-in zoom-in duration-150">
            <div className="flex items-center gap-3 mb-4">
              <div className="w-10 h-10 rounded-xl bg-indigo-500/15 flex items-center justify-center text-indigo-600 dark:text-indigo-400 font-bold">
                <span className="material-symbols-outlined font-black text-xl">group_add</span>
              </div>
              <h3 className="text-lg font-extrabold text-primary">
                {language === 'es' ? 'Importar Actividades' : 'Import Activities'}
              </h3>
            </div>
            <p className="text-on-surface-variant mb-6 text-sm leading-relaxed font-semibold">
              {language === 'es' 
                ? `¿Quieres importar las ${unimportedFriendsCount} actividades compartidas por tus compañeros a tu diario? Se añadirán con sus fotos, fecha y detalles.` 
                : `Do you want to import the ${unimportedFriendsCount} activities shared by your companions to your logbook? They will be added with photos, dates, and details.`}
            </p>
            <div className="flex gap-3 justify-end">
              <button 
                onClick={() => setShowFriendImportConfirmModal(false)}
                className="px-4 py-2 rounded-xl font-bold text-xs text-on-surface-variant hover:bg-surface-container-highest transition-colors"
              >
                {language === 'es' ? 'Cancelar' : 'Cancel'}
              </button>
              <button 
                onClick={() => {
                  setShowFriendImportConfirmModal(false);
                  executeAllFriendsImport();
                }}
                className="px-4 py-2 rounded-xl font-bold text-xs bg-indigo-600 hover:bg-indigo-700 text-white shadow-md transition-all active:scale-95 text-center flex items-center gap-1.5"
              >
                <span className="material-symbols-outlined text-sm">cloud_download</span>
                {language === 'es' ? 'Importar Todo' : 'Import All'}
              </button>
            </div>
          </div>
        </div>
      )}

      {showFriendSyncInfoModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm animate-in fade-in duration-150">
          <div className="bg-surface-container-lowest rounded-3xl p-5 w-full max-w-md shadow-2xl overflow-y-auto max-h-[90dvh] border border-outline-variant/10 text-on-surface space-y-4">
            <div className="flex items-center justify-between border-b border-outline-variant/10 pb-3 gap-3">
              <div className="flex items-center gap-2.5 min-w-0">
                <div className="w-8 h-8 rounded-xl bg-indigo-500/15 flex items-center justify-center text-indigo-600 dark:text-indigo-400 shrink-0">
                  <span className="material-symbols-outlined text-xl">group</span>
                </div>
                <h3 className="text-base font-extrabold text-primary tracking-tight truncate">
                  {language === 'es' ? 'Sincronización con Compañeros' : 'Companion Activity Sync'}
                </h3>
              </div>
              <button 
                onClick={() => setShowFriendSyncInfoModal(false)}
                aria-label="Cerrar"
                className="w-10 h-10 rounded-full bg-surface-container-high/80 hover:bg-surface-container-highest text-on-surface-variant hover:text-on-surface flex items-center justify-center transition-colors active:scale-95 shrink-0 cursor-pointer"
              >
                <span className="material-symbols-outlined text-[20px] leading-none">close</span>
              </button>
            </div>

            <div className="space-y-3 text-xs leading-relaxed text-on-surface-variant font-medium">
              <div className="flex items-start gap-3 p-3 bg-surface-container/50 rounded-2xl border border-outline-variant/10">
                <div className="w-7 h-7 rounded-lg bg-indigo-500/15 text-indigo-600 dark:text-indigo-400 flex items-center justify-center shrink-0 mt-0.5">
                  <span className="material-symbols-outlined text-sm">alternate_email</span>
                </div>
                <div>
                  <h4 className="font-bold text-primary mb-0.5">
                    {language === 'es' ? '1. Comparte tu correo' : '1. Share your email'}
                  </h4>
                  <p>
                    {language === 'es' 
                      ? `Tu correo es "${user?.email || 'tu cuenta de Google'}". Pídele a tus amigos que te añadan como compañero usando este correo al registrar sus rutas.` 
                      : `Your email is "${user?.email || 'your Google account'}". Ask your friends to tag you as a companion with this email when saving routes.`}
                  </p>
                </div>
              </div>

              <div className="flex items-start gap-3 p-3 bg-surface-container/50 rounded-2xl border border-outline-variant/10">
                <div className="w-7 h-7 rounded-lg bg-indigo-500/15 text-indigo-600 dark:text-indigo-400 flex items-center justify-center shrink-0 mt-0.5">
                  <span className="material-symbols-outlined text-sm">rotate_right</span>
                </div>
                <div>
                  <h4 className="font-bold text-primary mb-0.5">
                    {language === 'es' ? '2. Búsqueda automática' : '2. Automatic search'}
                  </h4>
                  <p>
                    {language === 'es'
                      ? 'Al pulsar "Buscar actividades", la app consultará las actividades donde has sido etiquetado por tus amigos.'
                      : 'When clicking "Search activities", the app queries activities where you have been tagged by friends.'}
                  </p>
                </div>
              </div>

              <div className="flex items-start gap-3 p-3 bg-surface-container/50 rounded-2xl border border-outline-variant/10">
                <div className="w-7 h-7 rounded-lg bg-indigo-500/15 text-indigo-600 dark:text-indigo-400 flex items-center justify-center shrink-0 mt-0.5">
                  <span className="material-symbols-outlined text-sm">cloud_download</span>
                </div>
                <div>
                  <h4 className="font-bold text-primary mb-0.5">
                    {language === 'es' ? '3. Clona en tu diario' : '3. Clone into your logbook'}
                  </h4>
                  <p>
                    {language === 'es'
                      ? 'Importa individualmente o todas de golpe. La actividad se guardará con la fecha original, tracks y fotos asociadas.'
                      : 'Import individually or all at once. The activity will be saved with the original date, tracks, and photos.'}
                  </p>
                </div>
              </div>
            </div>

            <div className="pt-2">
              <button
                type="button"
                onClick={() => setShowFriendSyncInfoModal(false)}
                className="w-full py-2.5 px-4 rounded-xl bg-primary text-on-primary font-bold text-xs shadow-md hover:bg-primary/90 transition-all"
              >
                {language === 'es' ? 'Entendido' : 'Got it'}
              </button>
            </div>
          </div>
        </div>
      )}

      {showCloudinaryInfo && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm animate-in fade-in duration-150">
          <div className="bg-surface-container-lowest rounded-3xl p-5 w-full max-w-md shadow-2xl overflow-y-auto max-h-[90dvh] border border-outline-variant/10 text-on-surface space-y-4">
            <div className="flex items-center justify-between border-b border-outline-variant/10 pb-3 gap-3">
              <div className="flex items-center gap-2 min-w-0">
                <span className="material-symbols-outlined text-primary text-xl shrink-0">cloud_upload</span>
                <h3 className="text-lg font-extrabold text-primary tracking-tight truncate">
                  {language === 'es' ? 'Tutorial de Cloudinary' : 'Cloudinary Step-by-Step Tutorial'}
                </h3>
              </div>
              <button 
                onClick={() => setShowCloudinaryInfo(false)}
                aria-label="Cerrar"
                className="w-10 h-10 rounded-full bg-surface-container-high/80 hover:bg-surface-container-highest text-on-surface-variant hover:text-on-surface flex items-center justify-center transition-colors active:scale-95 shrink-0 cursor-pointer"
              >
                <span className="material-symbols-outlined text-[20px] leading-none">close</span>
              </button>
            </div>

            <div className="space-y-4 text-xs leading-relaxed text-on-surface-variant">
              <div>
                <h4 className="font-extrabold text-primary text-sm mb-1">☁️ ¿Qué es Cloudinary?</h4>
                <p>
                  Es una plataforma de almacenamiento en la nube específica para fotos. Al integrarla, todas tus fotos (de actividades, fotos de gear, tiquets/recibos de compra, etc.) se suben a tu cuenta privada de Cloudinary. Así <strong>evitas consumir el límite gratuito de Firebase (1 GB)</strong> y te aseguras de que se sincronicen perfectamente en Google Sheets como <strong>enlaces web que puedes pinchar</strong>.
                </p>
              </div>

              <div className="bg-surface-container-low p-3.5 rounded-xl border border-outline-variant/10 space-y-2">
                <h4 className="font-extrabold text-primary text-xs uppercase tracking-wider">📋 Paso a paso para configurarlo:</h4>
                <ol className="list-decimal list-outside ml-4 space-y-2.5 font-bold text-on-surface">
                  <li>
                    <span className="font-normal text-on-surface-variant">
                      Registra una cuenta gratuita en <strong><a href="https://cloudinary.com" target="_blank" rel="noopener noreferrer" className="text-primary underline font-extrabold">cloudinary.com</a></strong>. No necesitas introducir ninguna tarjeta de crédito.
                    </span>
                  </li>
                  <li>
                    <span className="font-normal text-on-surface-variant">
                      En tu panel principal (Dashboard), verás un apartado llamado <strong className="text-primary text-xs">Cloud Name</strong> o <strong className="text-primary text-xs">Product Environment Name</strong>.
                    </span>
                  </li>
                  <li>
                    <span className="font-normal text-on-surface-variant">
                      Entra en la sección de ajuste de Cloudinary haciendo clic en el icono del <strong className="font-extrabold text-primary">Engranaje (Settings)</strong> situado en la esquina inferior izquierda del menú principal.
                    </span>
                  </li>
                  <li>
                    <span className="font-normal text-on-surface-variant">
                      Pulsa sobre la pestaña o menú lateral <strong className="text-primary font-extrabold">Upload</strong>.
                    </span>
                  </li>
                  <li>
                    <span className="font-normal text-on-surface-variant">
                      Baja hasta encontrar la sección <strong className="text-primary font-extrabold">Upload presets</strong> y haz clic en <strong className="text-[#008060] font-extrabold">Add upload preset</strong>.
                    </span>
                  </li>
                  <li>
                    <span className="font-extrabold text-red-600 uppercase tracking-wide">Muy importante:</span>
                    <span className="font-normal text-on-surface-variant block mt-0.5">
                      Cambia el campo <strong className="text-primary font-extrabold">Signing Mode</strong> de <em>Signed</em> (Firmado) a <em className="text-primary font-extrabold not-italic">Unsigned (No firmado)</em>. Si no lo haces, la aplicación móvil y la web no podrán subir imágenes por seguridad.
                    </span>
                  </li>
                  <li>
                    <span className="font-normal text-on-surface-variant">
                      En la esquina superior izquierda de esa pantalla dale un nombre fácil (ej. <code className="bg-surface-container px-1 py-0.5 rounded text-primary font-mono text-[10px]">preset_unsigned_alpine</code>) y haz clic en <strong className="text-primary font-extrabold">Save (Guardar)</strong> arriba a la derecha.
                    </span>
                  </li>
                  <li>
                    <span className="font-normal text-on-surface-variant">
                      Copia ese nombre de preset y pégalo aquí abajo. ¡Haz clic en Guardar Cambios y listo!
                    </span>
                  </li>
                </ol>
              </div>
            </div>

            <button 
              onClick={() => setShowCloudinaryInfo(false)}
              className="w-full bg-primary text-on-primary font-bold py-3 rounded-xl shadow-md hover:shadow-lg transition-all active:scale-[0.98] flex items-center justify-center gap-1 text-xs"
            >
              <span className="material-symbols-outlined text-sm font-bold">check</span>
              {language === 'es' ? '¡Entendido!' : 'Got it!'}
            </button>
          </div>
        </div>
      )}

      {/* Modal Editar Tipo Personalizado */}
      {editingCustomType && (
        <div className="fixed inset-0 z-[1000] bg-black/60 backdrop-blur-sm flex items-center justify-center p-4">
          <motion.div
            initial={{ scale: 0.9, opacity: 0 }}
            animate={{ scale: 1, opacity: 1 }}
            exit={{ scale: 0.9, opacity: 0 }}
            className="bg-surface-container-lowest border border-outline-variant/15 rounded-3xl p-5 max-w-md w-full shadow-2xl space-y-5"
          >
            <div className="flex items-center justify-between border-b border-outline-variant/10 pb-3 gap-3">
              <div className="flex items-center gap-2 min-w-0">
                <span className="material-symbols-outlined text-primary shrink-0">edit</span>
                <h3 className="text-base font-bold text-primary truncate">{t('editCustomType')}</h3>
              </div>
              <button 
                type="button"
                onClick={() => setEditingCustomType(null)}
                aria-label="Cerrar"
                className="w-10 h-10 rounded-full bg-surface-container-high/80 hover:bg-surface-container-highest text-on-surface-variant hover:text-on-surface flex items-center justify-center transition-colors active:scale-95 shrink-0 cursor-pointer"
              >
                <span className="material-symbols-outlined text-[20px] leading-none">close</span>
              </button>
            </div>

            <div className="space-y-4">
              <div className="flex flex-col gap-2">
                <label className="text-[10px] uppercase tracking-[0.15em] font-extrabold text-on-surface-variant/70 ml-1">{t('typeName')}</label>
                <input 
                  value={editingCustomType.name}
                  onChange={(e) => setEditingCustomType({ ...editingCustomType, name: e.target.value })}
                  placeholder="Ej. Pádel, Trail Running..."
                  className="bg-surface-container-low border border-outline-variant/20 rounded-xl px-4 py-3 text-sm font-bold text-on-surface focus:ring-2 focus:ring-primary/20 transition-all shadow-sm"
                />
              </div>

              <div className="flex flex-col gap-2">
                <label className="text-[10px] uppercase tracking-[0.15em] font-extrabold text-on-surface-variant/70 ml-1">{t('typeColor')}</label>
                <div className="flex flex-wrap items-center gap-2">
                  {PRESET_COLORS.map(color => (
                    <button
                      key={color}
                      type="button"
                      onClick={() => setEditingCustomType({ ...editingCustomType, color })}
                      className={`w-7 h-7 rounded-full border-2 transition-all ${editingCustomType.color === color ? 'border-primary scale-110 shadow-md ring-2 ring-primary/30' : 'border-transparent'}`}
                      style={{ backgroundColor: color }}
                    />
                  ))}
                  <label className="relative w-7 h-7 rounded-full border-2 border-dashed border-outline-variant/40 hover:scale-110 active:scale-95 transition-all cursor-pointer shrink-0 block bg-surface-container flex items-center justify-center">
                    <span className="material-symbols-outlined text-xs text-on-surface-variant">palette</span>
                    <input 
                      type="color"
                      value={editingCustomType.color}
                      onChange={(e) => setEditingCustomType({ ...editingCustomType, color: e.target.value })}
                      className="absolute inset-0 w-full h-full opacity-0 cursor-pointer"
                    />
                  </label>
                </div>
              </div>

              <div className="flex flex-col gap-2">
                <label className="text-[10px] uppercase tracking-[0.15em] font-extrabold text-on-surface-variant/70 ml-1">{t('typeIcon')}</label>
                <div className="grid grid-cols-6 gap-1.5 max-h-48 overflow-y-auto p-2 bg-surface-container-low rounded-xl border border-outline-variant/15">
                  {PRESET_ACTIVITY_ICONS.map(iconOpt => {
                    const isSelected = editingCustomType.icon === iconOpt.id;
                    return (
                      <button
                        key={iconOpt.id}
                        type="button"
                        onClick={() => setEditingCustomType({ ...editingCustomType, icon: iconOpt.id })}
                        title={iconOpt.label}
                        className={`p-2 rounded-xl flex items-center justify-center transition-all ${
                          isSelected 
                            ? 'shadow-md scale-105 ring-2' 
                            : 'bg-surface-container-lowest text-on-surface-variant hover:bg-surface-container-high hover:text-primary'
                        }`}
                        style={isSelected ? { backgroundColor: `${editingCustomType.color}20`, color: editingCustomType.color, border: `1.5px solid ${editingCustomType.color}`, boxShadow: `0 0 0 2px ${editingCustomType.color}40` } : undefined}
                      >
                        <ActivityIcon 
                          type="CustomTemp" 
                          customTypes={[{ id: 'temp', name: 'CustomTemp', color: editingCustomType.color, icon: iconOpt.id }]} 
                          size="20px" 
                        />
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>

            <div className="flex items-center justify-end gap-3 pt-2">
              <button
                type="button"
                onClick={() => setEditingCustomType(null)}
                className="px-4 py-2.5 rounded-xl text-xs font-bold text-on-surface-variant hover:bg-surface-container-high transition-colors"
              >
                {t('cancel')}
              </button>
              <button
                type="button"
                onClick={handleSaveEditedCustomType}
                disabled={!editingCustomType.name.trim()}
                className="px-5 py-2.5 bg-primary text-on-primary rounded-xl text-xs font-bold shadow-md hover:shadow-lg transition-all active:scale-95 disabled:opacity-50"
              >
                {t('done')}
              </button>
            </div>
          </motion.div>
        </div>
      )}

      {/* Modal Eliminar Tipo Personalizado */}
      {deletingCustomType && (
        <div className="fixed inset-0 z-[1000] bg-black/60 backdrop-blur-sm flex items-center justify-center p-4">
          <motion.div
            initial={{ scale: 0.9, opacity: 0 }}
            animate={{ scale: 1, opacity: 1 }}
            exit={{ scale: 0.9, opacity: 0 }}
            className="bg-surface-container-lowest border border-outline-variant/15 rounded-3xl p-5 max-w-sm w-full shadow-2xl space-y-4"
          >
            <div className="flex items-center gap-3 text-error">
              <div className="w-10 h-10 rounded-full bg-error/10 flex items-center justify-center shrink-0">
                <span className="material-symbols-outlined text-xl">delete</span>
              </div>
              <h3 className="text-base font-bold text-primary">{language === 'es' ? 'Eliminar tipo de actividad' : 'Delete activity type'}</h3>
            </div>

            <p className="text-xs text-on-surface-variant leading-relaxed">
              {language === 'es' 
                ? `¿Estás seguro de que deseas eliminar la actividad personalizada "${deletingCustomType.name}"?` 
                : `Are you sure you want to delete custom activity type "${deletingCustomType.name}"?`}
            </p>

            <div className="flex items-center justify-end gap-3 pt-2">
              <button
                type="button"
                onClick={() => setDeletingCustomType(null)}
                className="px-4 py-2.5 rounded-xl text-xs font-bold text-on-surface-variant hover:bg-surface-container-high transition-colors"
              >
                {t('cancel')}
              </button>
              <button
                type="button"
                onClick={confirmDeleteCustomType}
                className="px-5 py-2.5 bg-error text-white rounded-xl text-xs font-bold shadow-md hover:bg-error/90 transition-all active:scale-95"
              >
                {t('delete')}
              </button>
            </div>
          </motion.div>
        </div>
      )}

      {/* Modal Instrucciones GPX / Mapas Salud conectada */}
      <AnimatePresence>
        {showHealthConnectGpxModal && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm">
            <motion.div
              initial={{ opacity: 0, scale: 0.95 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.95 }}
              className="bg-surface-container-lowest max-w-sm w-full rounded-3xl p-5 border border-outline-variant/15 shadow-2xl relative space-y-4"
            >
              <button
                type="button"
                onClick={() => setShowHealthConnectGpxModal(false)}
                aria-label="Cerrar"
                className="absolute top-4 right-4 w-10 h-10 rounded-full bg-surface-container-high/80 hover:bg-surface-container-highest text-on-surface-variant hover:text-on-surface flex items-center justify-center transition-colors active:scale-95 cursor-pointer"
              >
                <span className="material-symbols-outlined text-[20px] leading-none">close</span>
              </button>

              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-2xl bg-surface-container-high border border-outline-variant/15 flex items-center justify-center shrink-0">
                  <span className="material-symbols-outlined text-xl text-primary">map</span>
                </div>
                <div className="pr-6">
                  <h3 className="text-xs font-extrabold text-primary leading-snug">
                    {language === 'es' 
                      ? '¿Cómo activar la lectura de mapas/GPX en Salud conectada?' 
                      : 'How to enable map/GPX routes reading in Health Connect?'}
                  </h3>
                </div>
              </div>

              <p className="text-xs text-on-surface-variant/90 leading-relaxed">
                {language === 'es'
                  ? 'Si quieres importar las rutas GPS completas de tus ejercicios:'
                  : 'If you want to import complete GPS route tracks from your workouts:'}
              </p>

              <div className="p-3 bg-surface-container-low rounded-2xl border border-outline-variant/15 text-center">
                <span className="font-extrabold text-primary text-[11px] leading-snug block">
                  {language === 'es'
                    ? 'Ajustes ➔ Salud conectada ➔ Alpine Tracker ➔ Acceso adicional ➔ Permitir siempre'
                    : 'Settings ➔ Health Connect ➔ Alpine Tracker ➔ Additional access ➔ Allow always'}
                </span>
              </div>

              <div className="pt-2">
                <button
                  type="button"
                  onClick={() => setShowHealthConnectGpxModal(false)}
                  className="w-full bg-primary text-on-primary text-xs font-bold py-2.5 rounded-xl hover:opacity-90 transition-all cursor-pointer shadow-xs"
                >
                  {language === 'es' ? 'Entendido' : 'Got it'}
                </button>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      <Suspense fallback={null}>
        <AnimatePresence>
          {/* Strava Isolated Debug Modal */}
          {showStravaDebugModal && (
            <StravaDebugModal
              isOpen={showStravaDebugModal}
              onClose={() => setShowStravaDebugModal(false)}
              language={language}
              customClientId={settings?.stravaConfig?.customClientId}
              customClientSecret={settings?.stravaConfig?.customClientSecret}
              authHeaderGetter={getAuthHeader}
            />
          )}

          {/* Garmin Isolated Debug Modal */}
          {showGarminDebugModal && (
            <GarminDebugModal
              isOpen={showGarminDebugModal}
              onClose={() => setShowGarminDebugModal(false)}
              language={language}
              currentServerMode={serverMode}
              onServerModeChange={(mode) => {
                setServerMode(mode);
                setServerModeState(mode);
              }}
              authHeaderGetter={getAuthHeader}
              savedEmail={settings?.garminConfig?.email || garminEmail}
              onSessionSaved={(email, acts) => {
                setGarminEmail(email);
                if (acts && acts.length > 0) {
                  setGarminActivities(acts);
                }
                showToast(
                  language === 'es' ? 'Sesión de Garmin guardada con éxito' : 'Garmin session saved successfully',
                  'save'
                );
              }}
            />
          )}

          {/* Google Sheets Isolated Debug Modal */}
          {showSheetsDebugModal && (
            <GoogleSheetsDebugModal
              isOpen={showSheetsDebugModal}
              onClose={() => setShowSheetsDebugModal(false)}
              language={language}
              initialWebhookUrl={webhookUrl || settings?.sheetsConfig?.webhookUrl}
              onSaveWebhookUrl={(url) => {
                setWebhookUrl(url);
              }}
              sampleActivity={activities[0]}
            />
          )}

          {/* COROS Isolated Debug Modal */}
          {debugModeEnabled && showCorosDebugModal && (
            <CorosDebugModal
              language={language}
              authHeaderGetter={getAuthHeader}
              onClose={() => setShowCorosDebugModal(false)}
              onRefresh={() => loadCorosActivities(true)}
            />
          )}
        </AnimatePresence>
      </Suspense>
    </motion.div>
  );
}
