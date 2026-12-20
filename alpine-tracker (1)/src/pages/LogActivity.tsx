import { useState, ChangeEvent, FormEvent, useRef, useEffect, useCallback, useMemo } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { useNavigate, useSearchParams, useLocation } from 'react-router-dom';
import { collection, doc, updateDoc, getDoc, writeBatch } from 'firebase/firestore';
import { NotificationType } from '@capacitor/haptics';
import { Geolocation } from '@capacitor/geolocation';
import { Capacitor } from '@capacitor/core';
import { triggerNotification, triggerImpact, triggerSelection } from '../utils/haptics';
import { db, auth } from '../firebase';
import { updateUserStats } from '../utils/userStats';
import { checkFirestoreQuotaError } from '../utils/firestoreError';
import { syncToGoogleSheets } from '../utils/googleSheetsSync';
import { enqueueActivity } from '../utils/offlineQueue';
import { useAuth } from '../contexts/AuthContext';
import { useLanguage } from '../contexts/LanguageContext';
import { DEFAULT_ACTIVITY_TYPES, isRopeActivity, isGradeActivity } from '../constants/activityTypes';
import { normalizeActivityType, getTranslatedType as getTrans, normalizeSearchString, levenshteinDistance, findBestHistoricalLocationMatch, sanitizeForFirestore, isClimbingOrVerticalType } from '../utils/activityUtils';
import { useActivities } from '../contexts/ActivitiesContext';
import { MapContainer, Marker, useMapEvents, useMap, Polyline } from 'react-leaflet';
import { SharedBaseLayersControl } from '../components/map/SharedMapControls';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import Cropper from 'react-easy-crop';
import { getCroppedImg, compressImage, extractGpsFromImage } from '../utils/imageUtils';
import { uploadToCloudinary, deleteFromCloudinary, uploadGpxToCloudinary, fetchGpxFromCloudinary } from '../utils/cloudinary';
import { useModalBackHandler } from '../hooks/useModalBackHandler';
import { optimizeTrackPoints, parseGpxStringToPoints, computeProfessionalGpxMetrics } from '../utils/gpxUtils';
import { extractPartnerEmails, extractPartnerEmailMapping } from '../utils/friendSyncUtils';
import { openHealthConnectApp } from '../utils/healthConnect';
import { SafeImage } from '../components/SafeImage';
import { saveOfflineImage, deleteOfflineImage } from '../utils/offlineImageStore';
import { ClimbingStyleSelector } from '../components/ClimbingStyleBadges';
import { validateBrowserFile, assertNoBase64InDocument } from '../utils/fileValidation';

// Point reduction and dynamic optimization via curvature-aware optimizeTrackPoints from gpxUtils
const simplifyTrack = (points: any[], _epsilon?: number) => {
  const mappedPoints = points.map(p => {
    const res: any = { lat: p.lat, lng: p.lng };
    if (p.ele !== undefined && p.ele !== null && !isNaN(p.ele)) {
      res.ele = Math.round(Number(p.ele) * 10) / 10;
    }
    if (p.time) res.time = p.time;
    return res;
  });
  return optimizeTrackPoints(mappedPoints, 6000);
};

// Fix Leaflet default icon issue
import iconRetinaUrl from 'leaflet/dist/images/marker-icon-2x.png';
import iconUrl from 'leaflet/dist/images/marker-icon.png';
import shadowUrl from 'leaflet/dist/images/marker-shadow.png';

const customIcon = L.icon({
  iconUrl,
  iconRetinaUrl,
  shadowUrl,
  iconSize: [25, 41],
  iconAnchor: [12, 41],
  popupAnchor: [1, -34],
  shadowSize: [41, 41]
});

// Helper for reverse geocoding via OpenStreetMap (Nominatim) with Photon fallback
async function reverseGeocodeCoords(lat: number, lng: number) {
  try {
    const res = await fetch(`https://nominatim.openstreetmap.org/reverse?format=json&lat=${lat}&lon=${lng}&zoom=16`, {
      headers: {
        'Accept-Language': 'es, en'
      }
    });
    if (res.ok) {
      const data = await res.json();
      if (data && data.address) {
        const a = data.address;
        const town = a.city || a.town || a.village || a.municipality || a.hamlet || a.suburb || a.city_district || '';
        const range = a.mountain_range || a.county || a.state_district || a.province || a.state || a.region || '';
        const country = a.country || '';
        return { town, range, country, rawAddress: a };
      }
    }
  } catch (err) {
    console.warn("Nominatim reverse geocoding error:", err);
  }

  // Fallback to Photon
  try {
    const res = await fetch(`https://photon.komoot.io/reverse?lon=${lng}&lat=${lat}`);
    if (res.ok) {
      const data = await res.json();
      if (data && data.features && data.features.length > 0) {
        const props = data.features[0].properties;
        const town = props.city || props.town || props.village || props.hamlet || '';
        const range = props.state || props.county || props.region || '';
        const country = props.country || '';
        return { town, range, country, rawAddress: props };
      }
    }
  } catch (err) {
    console.warn("Photon reverse geocoding error:", err);
  }

  return null;
}

function LocationPicker({ position, setPosition, onLocationFound }: { position: [number, number] | null, setPosition: (pos: [number, number]) => void, onLocationFound?: (props: any) => void }) {
  useMapEvents({
    async click(e) {
      triggerImpact('medium');
      const newPos: [number, number] = [e.latlng.lat, e.latlng.lng];
      setPosition(newPos);
      
      if (onLocationFound) {
        try {
          const geoResult = await reverseGeocodeCoords(e.latlng.lat, e.latlng.lng);
          if (geoResult) {
            onLocationFound({
              city: geoResult.town,
              town: geoResult.town,
              mountain_range: geoResult.range,
              state: geoResult.range,
              country: geoResult.country
            });
          }
        } catch (err) {
          console.error("Reverse geocoding failed", err);
        }
      }
    },
  });
  return position ? <Marker position={position} icon={customIcon} /> : null;
}

function LocateControl({ onLocationFound, onError }: { onLocationFound?: (lat: number, lng: number, props?: any) => void, onError?: (msg: string) => void }) {
  const map = useMap();
  const { t } = useLanguage();
  const [isLocating, setIsLocating] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (containerRef.current) {
      L.DomEvent.disableClickPropagation(containerRef.current);
      L.DomEvent.disableScrollPropagation(containerRef.current);
    }
  }, []);

  const locateUser = async () => {
    if (isLocating) return;
    triggerImpact('light');
    setIsLocating(true);
    
    const handleLocationSuccess = async (lat: number, lng: number) => {
      triggerNotification('success');
      map.flyTo([lat, lng], 14, {
        duration: 1.0
      });

      let detectedProps: any = null;
      try {
        const geoResult = await reverseGeocodeCoords(lat, lng);
        if (geoResult) {
          detectedProps = {
            city: geoResult.town,
            town: geoResult.town,
            mountain_range: geoResult.range,
            state: geoResult.range,
            country: geoResult.country
          };
        }
      } catch (e) {
        console.warn("Reverse geocode failed in LocateControl:", e);
      }

      if (onLocationFound) {
        onLocationFound(lat, lng, detectedProps);
      }
      setIsLocating(false);
    };

    const handleLocationError = (error: any) => {
      console.error('Location error:', error);
      triggerNotification('warning');
      setIsLocating(false);
      
      // Check if we might be in an iframe (like AI Studio preview)
      const isIframe = window !== window.top;
      
      let errorMsg = t('locationError');
      if (error?.code === 1 || error === 'Permission denied') {
        errorMsg = t('locationPermissionDenied');
        if (isIframe) {
          errorMsg += ' ' + t('locationIframeNote');
        }
      } else if (error?.code === 2) {
        errorMsg = t('locationUnavailable');
      } else if (error?.code === 3) {
        errorMsg = t('locationTimeout');
      }
      
      if (onError) {
        onError(errorMsg);
      }
      
      // Fallback to leaflet locate
      map.locate({ setView: true, maxZoom: 14 })
         .once('locationfound', (e) => {
           if (onLocationFound) onLocationFound(e.latlng.lat, e.latlng.lng);
         });
    };

    try {
      if (Capacitor.isNativePlatform()) {
        const permission = await Geolocation.checkPermissions();
        if (permission.location !== 'granted') {
          const request = await Geolocation.requestPermissions();
          if (request.location !== 'granted') {
            handleLocationError('Permission denied');
            return;
          }
        }
        try {
          const coordinates = await Geolocation.getCurrentPosition({ 
            enableHighAccuracy: true,
            timeout: 10000
          });
          handleLocationSuccess(coordinates.coords.latitude, coordinates.coords.longitude);
        } catch (err) {
          console.warn("High accuracy native geolocation failed, trying low accuracy...", err);
          const lowAccCoordinates = await Geolocation.getCurrentPosition({ 
            enableHighAccuracy: false,
            timeout: 15000
          });
          handleLocationSuccess(lowAccCoordinates.coords.latitude, lowAccCoordinates.coords.longitude);
        }
      } else if ("geolocation" in navigator) {
        navigator.geolocation.getCurrentPosition(
          (position) => {
            handleLocationSuccess(position.coords.latitude, position.coords.longitude);
          },
          (error) => {
            console.warn("High accuracy geolocation failed, trying low accuracy...", error);
            navigator.geolocation.getCurrentPosition(
              (pos) => {
                handleLocationSuccess(pos.coords.latitude, pos.coords.longitude);
              },
              (err) => {
                handleLocationError(err);
              },
              { enableHighAccuracy: false, timeout: 15000, maximumAge: 60000 }
            );
          },
          { enableHighAccuracy: true, timeout: 10000, maximumAge: 10000 }
        );
      } else {
        handleLocationError('Geolocation not supported');
      }
    } catch (error) {
      handleLocationError(error);
    }
  };

  return (
    <div 
      ref={containerRef} 
      className="leaflet-bottom leaflet-left mb-1 ml-1" 
      style={{ pointerEvents: 'auto', zIndex: 1000 }}
      onClick={(e) => e.stopPropagation()}
      onMouseDown={(e) => e.stopPropagation()}
      onMouseUp={(e) => e.stopPropagation()}
      onTouchStart={(e) => e.stopPropagation()}
      onTouchEnd={(e) => e.stopPropagation()}
    >
      <button 
        type="button"
        onClick={(e) => { 
          e.preventDefault(); 
          e.stopPropagation(); 
          locateUser(); 
        }}
        onMouseDown={(e) => e.stopPropagation()}
        onMouseUp={(e) => e.stopPropagation()}
        className={`w-10 h-10 bg-surface-container-lowest flex items-center justify-center hover:bg-surface-container-high text-primary shadow-lg rounded-xl border border-outline-variant/10 ${isLocating ? 'opacity-50' : ''}`}
        title={t('myLocation')}
        disabled={isLocating}
      >
        <span className={`material-symbols-outlined text-xl ${isLocating ? 'animate-pulse' : ''}`}>
          {isLocating ? 'location_searching' : 'my_location'}
        </span>
      </button>
    </div>
  );
}

function MapSearch({ setPosition, onLocationFound }: { setPosition: (pos: [number, number]) => void, onLocationFound?: (props: any) => void }) {
  const map = useMap();
  const [query, setQuery] = useState('');
  const { language, t } = useLanguage();
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (containerRef.current) {
      L.DomEvent.disableClickPropagation(containerRef.current);
      L.DomEvent.disableScrollPropagation(containerRef.current);
    }
  }, []);

  const handleSearch = async (e: FormEvent) => {
    e.preventDefault();
    if (!query.trim()) return;
    try {
      const photonLang = ['en', 'de', 'fr', 'it'].includes(language) ? language : 'en';
      let lat: number | undefined;
      let lng: number | undefined;
      let props: any = null;

      // 1. Try Photon first
      try {
        const response = await fetch(`https://photon.komoot.io/api/?q=${encodeURIComponent(query.trim())}&limit=1&lang=${photonLang}`);
        if (response.ok) {
          const data = await response.json();
          if (data && data.features && data.features.length > 0) {
            const feature = data.features[0];
            [lng, lat] = feature.geometry.coordinates;
            props = feature.properties;
          }
        }
      } catch (err) {
        console.warn("Photon search error:", err);
      }

      // 2. Fallback to Nominatim if Photon didn't find coordinates
      if (lat === undefined || lng === undefined) {
        try {
          const nomRes = await fetch(`https://nominatim.openstreetmap.org/search?format=json&q=${encodeURIComponent(query.trim())}&limit=1&accept-language=${language}`);
          if (nomRes.ok) {
            const nomData = await nomRes.json();
            if (nomData && nomData.length > 0) {
              lat = parseFloat(nomData[0].lat);
              lng = parseFloat(nomData[0].lon);
            }
          }
        } catch (err) {
          console.warn("Nominatim search error:", err);
        }
      }

      if (lat !== undefined && lng !== undefined) {
        setPosition([lat, lng]);
        map.flyTo([lat, lng], 14, { duration: 1.0 });
        if (onLocationFound) {
          const geoResult = await reverseGeocodeCoords(lat, lng);
          if (geoResult) {
            onLocationFound({
              city: geoResult.town,
              town: geoResult.town,
              mountain_range: geoResult.range,
              state: geoResult.range,
              country: geoResult.country
            });
          } else if (props) {
            onLocationFound(props);
          }
        }
      }
    } catch (error) {
      console.error("Search failed", error);
    }
  };

  return (
    <div ref={containerRef} className="leaflet-top leaflet-right mt-2 mr-12" style={{ pointerEvents: 'auto' }}>
      <div className="leaflet-control flex shadow-md rounded-md overflow-hidden bg-surface-container-lowest border border-outline-variant/20">
        <input 
          type="text" 
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter') {
              e.preventDefault();
              handleSearch(e as any);
            }
          }}
          placeholder={t('searchPlace')}
          className="px-2 py-1.5 text-xs border-none focus:outline-none w-32 sm:w-48"
        />
        <button 
          type="button"
          onClick={handleSearch}
          className="bg-primary text-on-primary px-2 flex items-center justify-center hover:bg-primary/90 transition-colors"
        >
          <span className="material-symbols-outlined text-sm">search</span>
        </button>
      </div>
    </div>
  );
}

function DateInput({ name, value, onChange, min, className, required, invalid }: any) {
  const [inputValue, setInputValue] = useState(() => {
    if (!value) return '';
    const [y, m, d] = value.split('-');
    if (y && m && d) return `${d}/${m}/${y}`;
    return value;
  });

  useEffect(() => {
    if (value) {
      const [y, m, d] = value.split('-');
      if (y && m && d) setInputValue(`${d}/${m}/${y}`);
    } else {
      setInputValue('');
    }
  }, [value]);

  const handleTextChange = (e: any) => {
    const digits = e.target.value.replace(/\D/g, '');
    let formatted = '';
    for (let i = 0; i < digits.length; i++) {
      if (i === 2 || i === 4) formatted += '/';
      formatted += digits[i];
    }
    if (formatted.length > 10) formatted = formatted.substring(0, 10);
    setInputValue(formatted);
    
    if (formatted.length === 10) {
      const [d, m, y] = formatted.split('/');
      if (d && m && y && d.length === 2 && m.length === 2 && y.length === 4) {
        onChange({ target: { name, value: `${y}-${m}-${d}` } });
      }
    } else if (formatted === '') {
      onChange({ target: { name, value: '' } });
    }
  };

  const handleDateChange = (e: any) => {
    onChange({ target: { name, value: e.target.value } });
  };

  return (
    <div className={`relative flex items-center ${className}`} style={{ padding: 0, backgroundColor: 'transparent', border: 'none', boxShadow: 'none' }}>
      <input
        required={required}
        aria-invalid={invalid || undefined}
        data-required-invalid={invalid ? "true" : undefined}
        type="text"
        inputMode="numeric"
        placeholder="DD/MM/YYYY"
        value={inputValue}
        onChange={handleTextChange}
        className={className}
        style={{ width: '100%', paddingRight: '3rem' }}
        onBlur={() => {
          if (value) {
            const [y, m, d] = value.split('-');
            if (y && m && d) setInputValue(`${d}/${m}/${y}`);
          } else {
            setInputValue('');
          }
        }}
      />
      
      <div className="absolute right-3 w-8 h-8 flex items-center justify-center">
        <span className="material-symbols-outlined text-on-surface-variant pointer-events-none">calendar_month</span>
        <input
          type="date"
          name={name}
          aria-invalid={invalid || undefined}
          min={min}
          value={value || ''}
          onChange={handleDateChange}
          lang="en-GB"
          className="absolute inset-0 opacity-0 cursor-pointer w-full h-full"
        />
      </div>
    </div>
  );
}

export default function LogActivity() {
  const { user } = useAuth();
  const { activities, settings, loading: activitiesLoading } = useActivities();
  const { t, language } = useLanguage();
  const navigate = useNavigate();
  const location = useLocation();
  const [searchParams, setSearchParams] = useSearchParams();
  const defaultStatus = searchParams.get('status') || 'Logged';
  const getLocalTodayStr = () => {
    const now = new Date();
    const y = now.getFullYear();
    const m = String(now.getMonth() + 1).padStart(2, '0');
    const d = String(now.getDate()).padStart(2, '0');
    return `${y}-${m}-${d}`;
  };
  const defaultDate = searchParams.get('date') || getLocalTodayStr();
  const editId = searchParams.get('edit');
  const editSource = useMemo(() => editId ? activities.find(activity => activity.id === editId) : undefined, [activities, editId]);
  const removedGpxForEdit = useRef<string | null>(null);
  const editUnavailableMessage = language === 'es'
    ? 'No se ha podido cargar la actividad para editarla. Vuelve al detalle e inténtalo de nuevo.'
    : language === 'fr'
      ? 'Impossible de charger cette activité. Rouvrez sa fiche et réessayez.'
      : 'This activity could not be loaded. Open its details and try again.';
  const newSessionFromId = searchParams.get('newSessionFrom');
  const copyFromId = searchParams.get('copyFromId');
  const isCompleting = searchParams.get('complete') === 'true';
  const fileInputRef = useRef<HTMLInputElement>(null);
  const croquisInputRef = useRef<HTMLInputElement>(null);
  const targetActivityIdRef = useRef<string>(editId || doc(collection(db, 'activities')).id);
  const initializedKeyRef = useRef<string | null>(null);
  const hasUserEditedFieldsRef = useRef<Set<string>>(new Set());
  const sameDayInheritedRef = useRef<{
    date: string;
    sector: string;
    area: string;
    town: string;
    range: string;
    country: string;
    partners: string;
    ropePartners: string;
    lat: number | null;
    lng: number | null;
  } | null>(null);

  useEffect(() => {
    if (editId) {
      targetActivityIdRef.current = editId;
    }
  }, [editId]);

  const allowSaveLoggedTopos = () => {
    const localSetting = localStorage.getItem('cloudinarySaveLoggedTopos');
    if (localSetting !== null) {
      return localSetting === 'true';
    }
    if (settings && settings.cloudinarySaveLoggedTopos !== undefined) {
      return settings.cloudinarySaveLoggedTopos !== false;
    }
    return true;
  };

  const [formData, setFormData] = useState({
    name: '',
    date: defaultDate,
    endDate: '',
    type: 'Deportiva',
    status: isCompleting ? 'Logged' : defaultStatus,
    partners: '',
    ropePartners: '',
    sector: '',
    area: '',
    town: '',
    range: '',
    country: '',
    grade: '',
    sent: '-',
    attempts: '',
    referenceUrl: '',
    distanceKm: '',
    averageSpeedKmh: '',
    elevationGainM: '',
    comment: '',
    imageUrl: '',
    croquisUrl: '',
    pitches: '',
    pitchesLed: '',
    lat: null as number | null,
    lng: null as number | null,
    gearIds: [] as string[],
    climbingStyles: [] as string[],
    gpxTrack: null as any,
    isManualLocation: false as boolean,
    locationOrigin: '' as string,
    isManualGpx: false as boolean,
    routeConsentRequired: false as boolean,
    friendActivityId: '' as string,
    originalAuthorEmail: '' as string
  });

  const [isMultiDay, setIsMultiDay] = useState(false);
  const [loading, setLoading] = useState(false);
  const [isSearchingLocation, setIsSearchingLocation] = useState(false);
  const [searchStatus, setSearchStatus] = useState<'idle' | 'found' | 'not_found'>('idle');
  const [photoGpsNotice, setPhotoGpsNotice] = useState<string | null>(null);
  const [pendingGpsConfirmation, setPendingGpsConfirmation] = useState<{ lat: number; lng: number; elevation?: number; date?: string } | null>(null);
  const [fetching, setFetching] = useState(!!editId);
  const [enabledTypes, setEnabledTypes] = useState<string[]>(DEFAULT_ACTIVITY_TYPES);
  const [customTypes, setCustomTypes] = useState<{ id: string, name: string, color: string }[]>([]);
  const [nameWarning, setNameWarning] = useState<string | null>(null);
  const [matchingPlannedActivity, setMatchingPlannedActivity] = useState<any | null>(null);
  const [mapToast, setMapToast] = useState<string | null>(null);
  const [formToast, setFormToast] = useState<{ text: string; type: 'error' | 'warning' } | null>(null);
  const formToastTimerRef = useRef<number | null>(null);
  const showFormToast = useCallback((text: string, type: 'error' | 'warning' = 'error') => {
    setFormToast({ text, type });
    triggerImpact(type === 'error' ? 'heavy' : 'medium');
    if (formToastTimerRef.current) window.clearTimeout(formToastTimerRef.current);
    formToastTimerRef.current = window.setTimeout(() => setFormToast(null), 5000);
  }, []);
  const [gpxStorageMode, setGpxStorageMode] = useState<'precision' | 'balanced' | 'storage'>('balanced');
  const [gpxPreview, setGpxPreview] = useState<{ originalPoints: number; points: number; distanceKm: string; elevationM: string; elevationGainM?: string; elevationLossM?: string; speedKmh: string; fileName: string } | null>(null);
  const [validationMessage, setValidationMessage] = useState<string | null>(null);
  const [isBrowserOnline, setIsBrowserOnline] = useState(() => typeof navigator === 'undefined' ? true : navigator.onLine);

  useEffect(() => {
    const handleOnline = () => setIsBrowserOnline(true);
    const handleOffline = () => setIsBrowserOnline(false);
    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);
    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
    };
  }, []);

  useEffect(() => {
    const rawUrl = searchParams.get('url') || searchParams.get('share_url') || searchParams.get('text');
    if (rawUrl) {
      let targetUrl = '';
      const match = rawUrl.match(/https?:\/\/[^\s]+/);
      if (match) {
        targetUrl = match[0];
      } else if (rawUrl.startsWith('http')) {
        targetUrl = rawUrl;
      }

      if (targetUrl) {
        setFormData(prev => ({ ...prev, status: 'Planned', referenceUrl: targetUrl }));
      }
    }
  }, [searchParams]);

  const handleMergeWithPlanned = () => {
    if (!matchingPlannedActivity) return;
    setSearchParams({ edit: matchingPlannedActivity.id, complete: 'true' });
  };

  // States and effects for autosave drafts
  const [showDraftPrompt, setShowDraftPrompt] = useState(false);
  const [draftData, setDraftData] = useState<any>(null);

  useEffect(() => {
    if (editId) return;
    const rawDraft = localStorage.getItem('alpine_tracker_draft');
    if (rawDraft) {
      try {
        const parsed = JSON.parse(rawDraft);
        if (parsed && parsed.formData && parsed.formData.name) {
          setDraftData(parsed);
          setShowDraftPrompt(true);
        }
      } catch (e) {
        console.error("Failed to parse draft from localStorage:", e);
      }
    }
  }, [editId]);

  const handleRestoreDraft = () => {
    if (draftData) {
      initializedKeyRef.current = `draft:${defaultDate}`;
      sameDayInheritedRef.current = null;
      ['name', 'date', 'type', 'sector', 'area', 'town', 'range', 'country', 'partners', 'ropePartners', 'grade'].forEach(f => {
        hasUserEditedFieldsRef.current.add(f);
      });
      setFormData(draftData.formData);
      setIsMultiDay(draftData.isMultiDay || false);
      setShowDraftPrompt(false);
      triggerImpact('light');
    }
  };

  const handleDismissDraft = () => {
    localStorage.removeItem('alpine_tracker_draft');
    setShowDraftPrompt(false);
  };

  useEffect(() => {
    if (editId) return;

    const isDefault = formData.name === '' && 
                      formData.comment === '' && 
                      formData.sector === '' && 
                      formData.area === '' && 
                      formData.town === '' &&
                      formData.partners === '' &&
                      formData.ropePartners === '' &&
                      formData.distanceKm === '';
    
    if (isDefault) {
      localStorage.removeItem('alpine_tracker_draft');
      return;
    }

    const timer = setTimeout(() => {
      localStorage.setItem('alpine_tracker_draft', JSON.stringify({
        formData,
        isMultiDay,
        savedAt: Date.now()
      }));
    }, 1000);

    return () => clearTimeout(timer);
  }, [formData, isMultiDay, editId]);

  useEffect(() => {
    if (!formData.name || formData.name.trim().length === 0) {
      setNameWarning(null);
      setMatchingPlannedActivity(null);
      return;
    }
    const nameNorm = normalizeSearchString(formData.name);
    
    // Ignore if the name hasn't changed from the original when editing
    if (editId) {
      const original = activities.find(a => a.id === editId);
      if (original && normalizeSearchString(original.name) === nameNorm && original.status === formData.status) {
        setNameWarning(null);
        setMatchingPlannedActivity(null);
        return;
      }
    }

    const existing = activities.find(a => 
      a.id !== editId && 
      normalizeSearchString(a.name) === nameNorm
    );
    
    if (existing) {
      let locStr = '';
      if (existing.location) {
        const parts = [existing.location.sector, existing.location.area, existing.location.town].filter(Boolean);
        if (parts.length > 0) {
          locStr = ` en ${parts.join(', ')}`;
        }
      }
      if (existing.status === 'Planned') {
        setNameWarning(`Ya tienes un proyecto planeado llamado "${existing.name}"${locStr}.`);
        if (formData.status === 'Logged') {
          setMatchingPlannedActivity(existing);
        } else {
          setMatchingPlannedActivity(null);
        }
      } else {
        setNameWarning(`Ya tienes una actividad registrada llamada "${existing.name}"${locStr}.`);
        setMatchingPlannedActivity(null);
      }
    } else {
      setNameWarning(null);
      setMatchingPlannedActivity(null);
    }
  }, [formData.name, formData.status, activities, editId]);
  const [showMapModal, setShowMapModal] = useState(false);
  const [tempMapPosition, setTempMapPosition] = useState<[number, number] | null>(null);
  const [tempLocationProps, setTempLocationProps] = useState<any>(null);

  // States for Image Cropper
  const [imageToCrop, setImageToCrop] = useState<string | null>(null);
  const [croppingType, setCroppingType] = useState<'image' | 'croquis' | null>(null);
  const [crop, setCrop] = useState({ x: 0, y: 0 });
  const [rotation, setRotation] = useState(0);
  const [zoom, setZoom] = useState(1);
  const [croppedAreaPixels, setCroppedAreaPixels] = useState<any>(null);
  const [cropAspect, setCropAspect] = useState<number | undefined>(undefined);
  const [originalAspect, setOriginalAspect] = useState<number | undefined>(undefined);

  useEffect(() => {
    if (imageToCrop) {
      const img = new Image();
      img.src = imageToCrop;
      img.onload = () => {
        if (img.naturalWidth && img.naturalHeight) {
          const asp = img.naturalWidth / img.naturalHeight;
          setOriginalAspect(asp);
          setCropAspect(asp);
        }
      };
    } else {
      setOriginalAspect(undefined);
    }
  }, [imageToCrop]);

  // State for image full screen preview modal
  const [previewModalUrl, setPreviewModalUrl] = useState<string | null>(null);

  // Ensure hardware/gesture back buttons always close open modals instead of navigating away
  useModalBackHandler(pendingGpsConfirmation !== null, () => setPendingGpsConfirmation(null), { id: 'log-gps-modal' });
  useModalBackHandler(previewModalUrl !== null, () => setPreviewModalUrl(null), { id: 'log-preview-modal' });
  useModalBackHandler(imageToCrop !== null, () => {
    setImageToCrop(null);
    setCroppingType(null);
  }, { id: 'log-crop-modal' });
  useModalBackHandler(showMapModal, () => setShowMapModal(false), { id: 'log-map-modal' });

  // Persist map layer selection
  const [activeLayer, setActiveLayer] = useState(() => localStorage.getItem('selectedMapLayer') || 'OpenStreetMap');

  useEffect(() => {
    localStorage.setItem('selectedMapLayer', activeLayer);
  }, [activeLayer]);

  useEffect(() => {
    if (settings) {
      if (settings.enabledDefaultTypes) {
        const normalized = Array.from(new Set((settings.enabledDefaultTypes as string[]).map(t => normalizeActivityType(t))));
        setEnabledTypes(normalized);
      }
      if (settings.customTypes) {
        const normalized = (settings.customTypes as any[]).map(ct => ({
          ...ct,
          name: normalizeActivityType(ct.name)
        }));
        setCustomTypes(normalized);
      }
    }
  }, [settings]);

  useEffect(() => {
    if (activitiesLoading) return;

    const getActDateStr = (dVal: any): string => {
      if (!dVal) return '';
      if (typeof dVal === 'string') return dVal.split('T')[0];
      if (typeof dVal.toDate === 'function') return dVal.toDate().toISOString().split('T')[0];
      return new Date(dVal).toISOString().split('T')[0];
    };

    const initKey = editId
      ? `edit:${editId}:${isCompleting}`
      : newSessionFromId
        ? `session:${newSessionFromId}:${defaultDate}`
        : copyFromId
          ? `copy:${copyFromId}:${defaultDate}`
          : `new:${defaultDate}`;

    if (initializedKeyRef.current === initKey) {
      return;
    }

    if (editId) {
      const data = editSource;
      if (data) {
        removedGpxForEdit.current = null;
        initializedKeyRef.current = initKey;
        hasUserEditedFieldsRef.current.clear();
        sameDayInheritedRef.current = null;

        setFormData(prev => ({
          name: data.name || '',
          date: isCompleting ? (defaultDate || getLocalTodayStr()) : (
            data.date ? getActDateStr(data.date) : getLocalTodayStr()
          ),
          endDate: isCompleting ? '' : (data.endDate ? getActDateStr(data.endDate) : ''),
          type: normalizeActivityType(data.type) || 'Deportiva',
          status: isCompleting ? 'Logged' : (data.status || 'Logged'),
          partners: data.partners || '',
          ropePartners: data.ropePartners || '',
          sector: data.location?.sector || '',
          area: data.location?.area || '',
          town: data.location?.town || '',
          range: data.location?.range || '',
          country: data.location?.country || '',
          grade: data.technical?.grade || '',
          sent: isCompleting ? '-' : (data.technical?.sent || '-'),
          attempts: data.technical?.attempts || '',
          referenceUrl: data.referenceUrl || '',
          distanceKm: data.performance?.distanceKm?.toString() || '',
          averageSpeedKmh: data.performance?.averageSpeedKmh?.toString() || '',
          elevationGainM: data.performance?.elevationGainM?.toString() || '',
          comment: data.comment || '',
          climbingStyles: (data.climbingStyles && Array.isArray(data.climbingStyles)) ? data.climbingStyles : [],
          imageUrl: data.imageUrl || '',
          croquisUrl: data.croquisUrl || '',
          pitches: data.technical?.pitches?.toString() || '',
          pitchesLed: data.technical?.pitchesLed?.toString() || '',
          lat: data.location?.lat ?? null,
          lng: data.location?.lng ?? null,
          gearIds: data.gearIds || [],
          gpxTrack: typeof data.gpxTrack === 'string' && data.gpxTrack.trim().length > 0
            ? optimizeTrackPoints(parseGpxStringToPoints(data.gpxTrack))
            : (data.gpxTrack || null),
          isManualGpx: data.isManualGpx || false,
          isManualLocation: data.isManualLocation || false,
          locationOrigin: data.locationOrigin || data.location?.origin || (data.isManualLocation ? 'manual' : (data.hasGpx ? 'gpx' : (data.location?.lat != null ? 'auto' : ''))),
          routeConsentRequired: prev.routeConsentRequired || false,
          friendActivityId: data.friendActivityId || '',
          originalAuthorEmail: data.originalAuthorEmail || ''
        }));
        setIsMultiDay(!isCompleting && !!data.endDate);

        if (data.hasGpx) {
          setFetching(true);
          if (data.gpxUrl) {
            fetchGpxFromCloudinary(data.gpxUrl)
              .then(points => {
                if (points && points.length > 0) {
                  setFormData(prev => ({
                    ...prev,
                    gpxTrack: points,
                    lat: prev.lat ?? points[0].lat,
                    lng: prev.lng ?? points[0].lng
                  }));
                } else {
                  return getDoc(doc(db, 'activities', editId, 'tracks', 'main')).then(snap => {
                    if (snap.exists()) {
                      const trackData = snap.data();
                      if (trackData && trackData.points) {
                        let trackPts = trackData.points;
                        if (typeof trackPts === 'string' && trackPts.trim().length > 0) {
                          trackPts = optimizeTrackPoints(parseGpxStringToPoints(trackPts));
                        }
                        setFormData(prev => ({
                          ...prev,
                          gpxTrack: trackPts,
                          lat: prev.lat ?? (Array.isArray(trackPts) && trackPts.length > 0 ? trackPts[0].lat : null),
                          lng: prev.lng ?? (Array.isArray(trackPts) && trackPts.length > 0 ? trackPts[0].lng : null)
                        }));
                      }
                    }
                  });
                }
              })
              .catch(err => {
                console.error("Error fetching GPX track from Cloudinary for editing:", err);
              })
              .finally(() => {
                setFetching(false);
              });
          } else {
            getDoc(doc(db, 'activities', editId, 'tracks', 'main'))
              .then(snap => {
                if (snap.exists()) {
                  const trackData = snap.data();
                  if (trackData && trackData.points) {
                    let trackPts = trackData.points;
                    if (typeof trackPts === 'string' && trackPts.trim().length > 0) {
                      trackPts = optimizeTrackPoints(parseGpxStringToPoints(trackPts));
                    }
                    setFormData(prev => ({
                      ...prev,
                      gpxTrack: trackPts,
                      lat: prev.lat ?? (Array.isArray(trackPts) && trackPts.length > 0 ? trackPts[0].lat : null),
                      lng: prev.lng ?? (Array.isArray(trackPts) && trackPts.length > 0 ? trackPts[0].lng : null)
                    }));
                  }
                }
              })
              .catch(err => {
                console.error("Error fetching GPX track for editing:", err);
              })
              .finally(() => {
                setFetching(false);
              });
          }
        } else {
          setFetching(false);
        }
      } else {
        setFetching(false);
      }
    } else if (newSessionFromId || copyFromId) {
      const sourceId = newSessionFromId || copyFromId;
      const source = activities.find(a => a.id === sourceId);
      const paramName = searchParams.get('name');
      const paramType = searchParams.get('type');
      const paramGrade = searchParams.get('grade');

      if (source || paramName) {
        initializedKeyRef.current = initKey;
        hasUserEditedFieldsRef.current.clear();
        sameDayInheritedRef.current = null;
        setFormData(prev => ({
          ...prev,
          name: source?.name || paramName || prev.name || '',
          type: normalizeActivityType(source?.type || paramType || prev.type) || 'Deportiva',
          status: 'Logged',
          partners: source?.partners || '',
          ropePartners: source?.ropePartners || '',
          sector: source?.location?.sector || '',
          area: source?.location?.area || '',
          town: source?.location?.town || '',
          range: source?.location?.range || '',
          country: source?.location?.country || '',
          lat: source?.location?.lat ?? null,
          lng: source?.location?.lng ?? null,
          locationOrigin: source?.location?.lat != null ? (source?.locationOrigin || source?.location?.origin || (source?.isManualLocation ? 'manual' : 'auto')) : '',
          isManualLocation: !!source?.isManualLocation,
          grade: source?.technical?.grade || paramGrade || '',
          sent: '-',
          attempts: '',
          pitches: source?.technical?.pitches ? String(source.technical.pitches) : '',
          referenceUrl: source?.referenceUrl || '',
          croquisUrl: source?.croquisUrl || '',
          climbingStyles: (source?.climbingStyles && Array.isArray(source.climbingStyles)) ? source.climbingStyles : [],
          date: defaultDate,
        }));
      }
      setFetching(false);
    } else {
      initializedKeyRef.current = initKey;

      // Skip same-day autofill if page opened with explicit imported activity state
      const stateData = location.state as any;
      if (stateData?.importedFriendActivity || stateData?.healthConnectActivity || stateData?.importedGpxContent) {
        setFetching(false);
        return;
      }

      // It's a new activity. Autofill partner, rope partners, and location once from an activity on defaultDate
      const targetDate = defaultDate;
      const matchingActivity = activities.find(a => {
        const aDateStr = getActDateStr(a.date);
        return aDateStr === targetDate && (
          (a.partners && a.partners.trim().length > 0) ||
          (a.ropePartners && a.ropePartners.trim().length > 0)
        );
      });

      const matchingLocationActivity = activities.find(a => {
        const aDateStr = getActDateStr(a.date);
        return aDateStr === targetDate && a.location && (
          (a.location.sector && a.location.sector.trim().length > 0) ||
          (a.location.area && a.location.area.trim().length > 0) ||
          (a.location.town && a.location.town.trim().length > 0) ||
          (a.location.range && a.location.range.trim().length > 0) ||
          (a.location.country && a.location.country.trim().length > 0) ||
          (a.location.lat !== undefined && a.location.lat !== null) ||
          (a.location.lng !== undefined && a.location.lng !== null)
        );
      });

      if (matchingActivity || matchingLocationActivity) {
        setFormData(prev => {
          const isRope = isRopeActivity(prev.type);
          const matchedRope = matchingActivity ? (matchingActivity.ropePartners || (isRope ? matchingActivity.partners : '')) : '';
          const matchedGeneral = matchingActivity ? (matchingActivity.partners || (!isRope ? matchingActivity.ropePartners : '')) : '';

          const nextPartners = hasUserEditedFieldsRef.current.has('partners') ? prev.partners : (prev.partners || matchedGeneral);
          const nextRopePartners = hasUserEditedFieldsRef.current.has('ropePartners') ? prev.ropePartners : (prev.ropePartners || matchedRope);
          const nextSector = hasUserEditedFieldsRef.current.has('sector') ? prev.sector : (prev.sector || (matchingLocationActivity?.location?.sector || ''));
          const nextArea = hasUserEditedFieldsRef.current.has('area') ? prev.area : (prev.area || (matchingLocationActivity?.location?.area || ''));
          const nextTown = hasUserEditedFieldsRef.current.has('town') ? prev.town : (prev.town || (matchingLocationActivity?.location?.town || ''));
          const nextRange = hasUserEditedFieldsRef.current.has('range') ? prev.range : (prev.range || (matchingLocationActivity?.location?.range || ''));
          const nextCountry = hasUserEditedFieldsRef.current.has('country') ? prev.country : (prev.country || (matchingLocationActivity?.location?.country || ''));
          const hasExplicitLocation = prev.isManualLocation || prev.locationOrigin === 'photo_exif' || prev.locationOrigin === 'gpx' || (prev.lat !== null && prev.lng !== null);
          const inheritedLat = hasExplicitLocation ? prev.lat : (matchingLocationActivity?.location?.lat ?? null);
          const inheritedLng = hasExplicitLocation ? prev.lng : (matchingLocationActivity?.location?.lng ?? null);

          sameDayInheritedRef.current = {
            date: targetDate,
            sector: matchingLocationActivity?.location?.sector || '',
            area: matchingLocationActivity?.location?.area || '',
            town: matchingLocationActivity?.location?.town || '',
            range: matchingLocationActivity?.location?.range || '',
            country: matchingLocationActivity?.location?.country || '',
            partners: matchedGeneral,
            ropePartners: matchedRope,
            lat: matchingLocationActivity?.location?.lat ?? null,
            lng: matchingLocationActivity?.location?.lng ?? null,
          };

          return {
            ...prev,
            partners: nextPartners,
            ropePartners: nextRopePartners,
            sector: nextSector,
            area: nextArea,
            town: nextTown,
            range: nextRange,
            country: nextCountry,
            lat: inheritedLat,
            lng: inheritedLng,
            locationOrigin: (!hasExplicitLocation && inheritedLat !== null && inheritedLng !== null) ? 'same_day' : prev.locationOrigin
          };
        });
      }
      setFetching(false);
    }
  }, [editId, editSource, newSessionFromId, copyFromId, activities, activitiesLoading, isCompleting, defaultDate, location.state, searchParams]);

  useEffect(() => {
    if (location.state) {
      const stateData = location.state as any;
      if (stateData.routeConsentRequired) {
        setFormData(prev => ({ ...prev, routeConsentRequired: true }));
      }
      if (stateData.importedFriendActivity) {
        const friendAct = stateData.importedFriendActivity;
        let pts: any[] = [];
        if (friendAct.gpxTrack && typeof friendAct.gpxTrack === 'string' && friendAct.gpxTrack.trim().length > 0) {
          pts = optimizeTrackPoints(parseGpxStringToPoints(friendAct.gpxTrack));
        } else if (Array.isArray(friendAct.gpxTrack)) {
          pts = friendAct.gpxTrack;
        }
        const firstLat = (typeof friendAct.lat === 'number' && !isNaN(friendAct.lat)) ? friendAct.lat : (pts.length > 0 ? pts[0].lat : null);
        const firstLng = (typeof friendAct.lng === 'number' && !isNaN(friendAct.lng)) ? friendAct.lng : (pts.length > 0 ? pts[0].lng : null);

        setFormData(prev => ({
          ...prev,
          name: friendAct.name || prev.name,
          type: friendAct.type || prev.type,
          date: friendAct.date || prev.date,
          endDate: friendAct.endDate || prev.endDate,
          partners: friendAct.partners !== undefined ? friendAct.partners : prev.partners,
          ropePartners: friendAct.ropePartners !== undefined ? friendAct.ropePartners : prev.ropePartners,
          sector: friendAct.sector || prev.sector,
          area: friendAct.area || prev.area,
          town: friendAct.town || prev.town,
          range: friendAct.range || prev.range,
          country: friendAct.country || prev.country,
          grade: friendAct.grade || prev.grade,
          sent: friendAct.sent || '-',
          attempts: friendAct.attempts || '',
          pitches: friendAct.pitches ? String(friendAct.pitches) : prev.pitches,
          pitchesLed: friendAct.pitchesLed ? String(friendAct.pitchesLed) : '',
          distanceKm: friendAct.distanceKm || prev.distanceKm,
          elevationGainM: friendAct.elevationGainM || prev.elevationGainM,
          averageSpeedKmh: friendAct.averageSpeedKmh || prev.averageSpeedKmh,
          comment: '', // Clear comment for imported activities
          imageUrl: friendAct.imageUrl || friendAct.photo || (Array.isArray(friendAct.photos) && friendAct.photos.length > 0 ? friendAct.photos[0] : '') || prev.imageUrl,
          croquisUrl: friendAct.croquisUrl || friendAct.croquis || prev.croquisUrl,
          gpxTrack: pts.length > 0 ? pts : (prev.gpxTrack || null),
          lat: firstLat !== null ? firstLat : prev.lat,
          lng: firstLng !== null ? firstLng : prev.lng,
          isManualLocation: !!friendAct.isManualLocation,
          isManualGpx: !!friendAct.isManualGpx,
          referenceUrl: friendAct.referenceUrl || prev.referenceUrl,
          friendActivityId: friendAct.friendActivityId || prev.friendActivityId || '',
          originalAuthorEmail: friendAct.originalAuthorEmail || ''
        }));
        if (friendAct.endDate) {
          setIsMultiDay(true);
        }
      }
      if (stateData.healthConnectActivity) {
        const hcAct = stateData.healthConnectActivity;
        let pts: any[] = [];
        if (hcAct.gpxTrack && typeof hcAct.gpxTrack === 'string' && hcAct.gpxTrack.trim().length > 0) {
          pts = optimizeTrackPoints(parseGpxStringToPoints(hcAct.gpxTrack));
        } else if (Array.isArray(hcAct.gpxTrack)) {
          pts = hcAct.gpxTrack;
        }
        const firstLat = (typeof hcAct.lat === 'number' && !isNaN(hcAct.lat)) ? hcAct.lat : (pts.length > 0 ? pts[0].lat : null);
        const firstLng = (typeof hcAct.lng === 'number' && !isNaN(hcAct.lng)) ? hcAct.lng : (pts.length > 0 ? pts[0].lng : null);

        setFormData(prev => ({
          ...prev,
          name: hcAct.name || prev.name,
          type: hcAct.type || prev.type,
          date: hcAct.date || prev.date,
          distanceKm: hcAct.distanceKm ? String(hcAct.distanceKm) : prev.distanceKm,
          elevationGainM: hcAct.elevationGainMeters ? String(hcAct.elevationGainMeters) : prev.elevationGainM,
          gpxTrack: pts.length > 0 ? pts : prev.gpxTrack,
          lat: firstLat !== null ? firstLat : prev.lat,
          lng: firstLng !== null ? firstLng : prev.lng,
          referenceUrl: hcAct.id ? `healthconnect://activities/${hcAct.id}` : prev.referenceUrl,
          routeConsentRequired: hcAct.routeConsentRequired || false
        }));
      }
    }

    if (location.state && (location.state as any).importedGpxContent) {
      const text = (location.state as any).importedGpxContent;
      const fileName = (location.state as any).importedGpxFileName || 'Ruta Importada';
      if (text && text.length > 5000000) {
        showFormToast("El archivo GPX es demasiado grande para ser procesado. El límite recomendado es de ~5MB. Por favor, simplifica el track en alguna herramienta externa antes de subirlo.", 'warning');
        return;
      }
      try {
        const parser = new DOMParser();
        const xmlDoc = parser.parseFromString(text, "text/xml");
        const trkpts = xmlDoc.getElementsByTagName("trkpt");
        
        let points = [];
        for (let i = 0; i < trkpts.length; i++) {
          const lat = parseFloat(trkpts[i].getAttribute("lat") || "0");
          const lon = parseFloat(trkpts[i].getAttribute("lon") || "0");
          const eleNode = trkpts[i].getElementsByTagName("ele")[0];
          const ele = eleNode ? parseFloat(eleNode.textContent || "0") : undefined;
          const timeNode = trkpts[i].getElementsByTagName("time")[0];
          const time = timeNode ? timeNode.textContent || undefined : undefined;
          points.push({ lat, lng: lon, ele, time });
        }

        let calculatedDistance = 0;
        let calculatedElevationGain = 0;
        for (let i = 1; i < points.length; i++) {
          const p1 = points[i - 1];
          const p2 = points[i];
          const R = 6371; // km
          const dLat = (p2.lat - p1.lat) * Math.PI / 180;
          const dLon = (p2.lng - p1.lng) * Math.PI / 180;
          const a = 
            Math.sin(dLat / 2) * Math.sin(dLat / 2) +
            Math.cos(p1.lat * Math.PI / 180) * Math.cos(p2.lat * Math.PI / 180) * 
            Math.sin(dLon / 2) * Math.sin(dLon / 2);
          const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
          const dist = R * c;
          calculatedDistance += dist;
          
          if (p1.ele !== undefined && p2.ele !== undefined && !isNaN(p1.ele) && !isNaN(p2.ele)) {
            const diff = p2.ele - p1.ele;
            if (diff > 0) {
              calculatedElevationGain += diff;
            }
          }
        }

        const roundedDistance = calculatedDistance > 0 ? (Math.round(calculatedDistance * 100) / 100).toString() : '';
        const roundedElevation = calculatedElevationGain > 0 ? Math.round(calculatedElevationGain).toString() : '';

        let calculatedSpeedKmh = '';
        const firstWithTime = points.find(p => p.time);
        const lastWithTime = [...points].reverse().find(p => p.time);
        if (firstWithTime && lastWithTime && firstWithTime.time && lastWithTime.time) {
          const startTime = new Date(firstWithTime.time).getTime();
          const endTime = new Date(lastWithTime.time).getTime();
          const diffMs = endTime - startTime;
          if (diffMs > 0) {
            const diffHours = diffMs / (1000 * 60 * 60);
            const speed = calculatedDistance / diffHours;
            if (speed > 0 && speed < 150) {
              calculatedSpeedKmh = (Math.round(speed * 10) / 10).toString();
            }
          }
        }

        // Simplify track heavily reducing points required to represent shape and stripping times to save DB space
        points = simplifyTrack(points, 0.0001);

        let cleanName = fileName;
        if (cleanName.toLowerCase().endsWith('.gpx')) {
          cleanName = cleanName.substring(0, cleanName.length - 4);
        }
        cleanName = cleanName.replace(/_/g, ' ')
                     .replace(/-/g, ' ')
                     .replace(/\b\w/g, (c: string) => c.toUpperCase());

        setFormData(prev => {
          const isClimbOrAlpinism = ['Clásica', 'Deportiva', 'Multilargo', 'Bloque', 'Psicobloc', 'Artificial', 'Hielo', 'Dry tooling', 'Mixto', 'Alpinismo'].includes(normalizeActivityType(prev.type));
          return {
            ...prev,
            name: cleanName,
            gpxTrack: points,
            distanceKm: roundedDistance || prev.distanceKm,
            averageSpeedKmh: isClimbOrAlpinism ? '' : (calculatedSpeedKmh || prev.averageSpeedKmh),
            elevationGainM: roundedElevation || prev.elevationGainM,
            lat: points.length > 0 ? points[0].lat : prev.lat,
            lng: points.length > 0 ? points[0].lng : prev.lng,
          };
        });

        if (points.length > 0) {
          const firstPoint = points[0];
          fetch(`https://nominatim.openstreetmap.org/reverse?format=json&lat=${firstPoint.lat}&lon=${firstPoint.lng}&accept-language=${language}`)
            .then(res => res.json())
            .then(nomData => {
              if (nomData && nomData.address) {
                const addr = nomData.address;
                const town = addr.city || addr.town || addr.village || addr.hamlet || '';
                const range = addr.mountain_range || addr.state || addr.region || addr.county || '';
                setFormData(prev => ({
                  ...prev,
                  country: addr.country || prev.country,
                  town: town || prev.town,
                  range: range || prev.range,
                }));
              }
            })
            .catch(err => console.error("Auto reverse geocode from deep linked GPX failed", err));
        }

        window.history.replaceState({}, document.title);
      } catch (err) {
        console.error("Failed to parse imported GPX from deep link", err);
      }
    }
  }, [location.state, language]);

  // Autocomplete suggestions helper
  const getUniqueSuggestions = (field: 'sector' | 'area' | 'town' | 'range' | 'country') => {
    const values = activities
      .map(a => a.location?.[field]?.trim())
      .filter(Boolean);
    const frequency: Record<string, number> = {};
    values.forEach(v => {
      frequency[v] = (frequency[v] || 0) + 1;
    });
    return Object.keys(frequency).sort((a, b) => frequency[b] - frequency[a]);
  };

  const findSimilarSuggestion = (field: 'sector' | 'area' | 'town' | 'range' | 'country') => {
    const typed = formData[field]?.trim();
    if (!typed || typed.length < 2) return null;

    const uniqueVals = getUniqueSuggestions(field);
    const typedNorm = normalizeSearchString(typed);
    if (!typedNorm) return null;

    // Helper to strip common Spanish/French/English articles
    const stripArticles = (s: string) => {
      return s
        .replace(/^(el|la|los|las|les|le|the|de|di|da|un|una|des|du)\s+/gi, '')
        .trim();
    };

    const typedClean = normalizeSearchString(stripArticles(typed));

    for (const val of uniqueVals) {
      if (val.trim().toLowerCase() === typed.trim().toLowerCase()) continue; // Ignore if they only differ by case or surrounding spaces

      const valNorm = normalizeSearchString(val);
      if (valNorm === typedNorm) {
        // Differ only by accents, casing or spaces (e.g. "Guisando" vs "guisando" or "Guisando ")
        return val;
      }

      // Check with articles stripped (e.g. "La Pedriza" vs "Pedriza")
      const valClean = normalizeSearchString(stripArticles(val));
      if (valClean === typedClean && valClean.length > 2) {
        return val;
      }

      // Levenshtein distance check for spelling typos
      if (typedNorm.length >= 4 && valNorm.length >= 4) {
        const dist = levenshteinDistance(typedNorm, valNorm);
        if (dist > 0 && dist <= 2) {
          return val;
        }
      }
    }

    return null;
  };

  const renderSimilarityWarning = (field: 'sector' | 'area' | 'town' | 'range' | 'country') => {
    const sug = findSimilarSuggestion(field);
    if (!sug) return null;

    return (
      <div className="mt-1.5 flex flex-wrap items-center gap-1.5 text-[11px] text-amber-500 animate-fade-in bg-amber-500/5 border border-amber-500/10 rounded-xl px-3 py-1.5 leading-tight">
        <span className="material-symbols-outlined text-[13px] text-amber-500 shrink-0">info</span>
        <span>
          {language === 'es' 
            ? '¿Quisiste decir ' 
            : language === 'fr' 
            ? 'Vouliez-vous dire ' 
            : 'Did you mean '}
          <button
            type="button"
            onClick={() => {
              const matchedAct = activities.find(
                a => a.location?.[field]?.trim().toLowerCase() === sug.trim().toLowerCase()
              );
              
              setFormData(prev => {
                const updated = { ...prev };
                updated[field] = sug;
                
                if (matchedAct?.location) {
                  const loc = matchedAct.location;
                  
                  if (loc.lat !== undefined && loc.lat !== null) {
                    updated.lat = loc.lat;
                  }
                  if (loc.lng !== undefined && loc.lng !== null) {
                    updated.lng = loc.lng;
                  }
                  if (loc.lat !== undefined && loc.lat !== null && loc.lng !== undefined && loc.lng !== null) {
                    updated.locationOrigin = 'auto';
                    updated.isManualLocation = false;
                  }
                  
                  if (loc.area) updated.area = loc.area;
                  if (loc.town) updated.town = loc.town;
                  if (loc.range) updated.range = loc.range;
                  if (loc.country) updated.country = loc.country;
                }
                return updated;
              });

              triggerImpact('light');
            }}
            className="font-extrabold underline hover:text-amber-600 active:scale-95 transition-all inline mx-0.5"
          >
            {sug}
          </button>
          {language === 'es' 
            ? '? Evita duplicados.' 
            : language === 'fr' 
            ? ' ? Évitez les doublons.' 
            : '? Avoid duplicates.'}
        </span>
      </div>
    );
  };

  const handleChange = useCallback((e: ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>) => {
    const { name, value } = e.target;
    hasUserEditedFieldsRef.current.add(name);
    if (name === 'type' || name === 'status' || name === 'style' || name === 'grade') {
      triggerSelection();
    }
    setFormData(prev => {
      if (name === 'type') {
        const isClimbOrAlpinism = ['Clásica', 'Deportiva', 'Multilargo', 'Bloque', 'Psicobloc', 'Artificial', 'Hielo', 'Dry tooling', 'Mixto', 'Alpinismo'].includes(normalizeActivityType(value));
        const extra = normalizeActivityType(value) === 'Deportiva' ? { pitches: '1', pitchesLed: '' } : {};
        
        let newPartners = prev.partners || '';
        let newRopePartners = prev.ropePartners || '';

        // If previous activity was a rope activity and new activity is NOT, migrate ropePartners to partners (evitando duplicados)
        if (isRopeActivity(prev.type) && !isRopeActivity(value) && prev.ropePartners && prev.ropePartners.trim().length > 0) {
          const currentGeneralList = (prev.partners || '').split(',').map(p => p.trim()).filter(Boolean);
          const currentRopeList = prev.ropePartners.split(',').map(p => p.trim()).filter(Boolean);

          currentRopeList.forEach(rp => {
            if (!currentGeneralList.some(gp => normalizeSearchString(gp) === normalizeSearchString(rp))) {
              currentGeneralList.push(rp);
            }
          });

          newPartners = currentGeneralList.join(', ');
          newRopePartners = '';
        }

        return { 
          ...prev, 
          [name]: value, 
          partners: newPartners,
          ropePartners: newRopePartners,
          averageSpeedKmh: isClimbOrAlpinism ? '' : prev.averageSpeedKmh,
          ...extra 
        };
      }
      if (name === 'pitches' && value === '1') {
        return { ...prev, pitches: value, pitchesLed: '' };
      }
      if (name === 'date') {
        const targetDate = value;
        const getActDateStr = (dVal: any) => {
          if (!dVal) return '';
          if (typeof dVal === 'string') return dVal.split('T')[0];
          if (typeof dVal.toDate === 'function') return dVal.toDate().toISOString().split('T')[0];
          return new Date(dVal).toISOString().split('T')[0];
        };

        const matchingActivity = activities.find(a => {
          if (a.id === editId) return false;
          return getActDateStr(a.date) === targetDate && (
            (a.partners && a.partners.trim().length > 0) ||
            (a.ropePartners && a.ropePartners.trim().length > 0)
          );
        });

        const matchingLocationActivity = activities.find(a => {
          if (a.id === editId) return false;
          return getActDateStr(a.date) === targetDate && a.location && (
            (a.location.sector && a.location.sector.trim().length > 0) ||
            (a.location.area && a.location.area.trim().length > 0) ||
            (a.location.town && a.location.town.trim().length > 0) ||
            (a.location.range && a.location.range.trim().length > 0) ||
            (a.location.country && a.location.country.trim().length > 0) ||
            (a.location.lat !== undefined && a.location.lat !== null) ||
            (a.location.lng !== undefined && a.location.lng !== null)
          );
        });

        const isRope = isRopeActivity(prev.type);
        const matchedRope = matchingActivity ? (matchingActivity.ropePartners || (isRope ? matchingActivity.partners : '')) : '';
        const matchedGeneral = matchingActivity ? (matchingActivity.partners || (!isRope ? matchingActivity.ropePartners : '')) : '';

        const canAutoUpdate = (field: string, currentVal: string) => {
          if (editId) return currentVal.trim().length === 0;
          if (!hasUserEditedFieldsRef.current.has(field)) return true;
          const prevInherited = sameDayInheritedRef.current ? (sameDayInheritedRef.current as any)[field] : undefined;
          return prevInherited !== undefined && currentVal === prevInherited;
        };

        const preserveExplicitCoords =
          prev.isManualLocation ||
          prev.locationOrigin === 'manual' ||
          prev.locationOrigin === 'photo_exif' ||
          prev.locationOrigin === 'gpx' ||
          (Array.isArray(prev.gpxTrack) && prev.gpxTrack.length > 0);

        const nextSector = canAutoUpdate('sector', prev.sector) ? (matchingLocationActivity?.location?.sector || '') : prev.sector;
        const nextArea = canAutoUpdate('area', prev.area) ? (matchingLocationActivity?.location?.area || '') : prev.area;
        const nextTown = canAutoUpdate('town', prev.town) ? (matchingLocationActivity?.location?.town || '') : prev.town;
        const nextRange = canAutoUpdate('range', prev.range) ? (matchingLocationActivity?.location?.range || '') : prev.range;
        const nextCountry = canAutoUpdate('country', prev.country) ? (matchingLocationActivity?.location?.country || '') : prev.country;

        const locationWasModifiedByUser =
          !canAutoUpdate('sector', prev.sector) ||
          !canAutoUpdate('area', prev.area) ||
          !canAutoUpdate('town', prev.town) ||
          !canAutoUpdate('range', prev.range) ||
          !canAutoUpdate('country', prev.country);

        const nextLat = preserveExplicitCoords
          ? prev.lat
          : (locationWasModifiedByUser ? prev.lat : (matchingLocationActivity?.location?.lat ?? null));
        const nextLng = preserveExplicitCoords
          ? prev.lng
          : (locationWasModifiedByUser ? prev.lng : (matchingLocationActivity?.location?.lng ?? null));
        const nextOrigin = preserveExplicitCoords
          ? prev.locationOrigin
          : (!locationWasModifiedByUser && nextLat !== null && nextLng !== null ? 'same_day' : '');

        if (!editId) {
          sameDayInheritedRef.current = (matchingActivity || matchingLocationActivity) ? {
            date: targetDate,
            sector: matchingLocationActivity?.location?.sector || '',
            area: matchingLocationActivity?.location?.area || '',
            town: matchingLocationActivity?.location?.town || '',
            range: matchingLocationActivity?.location?.range || '',
            country: matchingLocationActivity?.location?.country || '',
            partners: matchedGeneral,
            ropePartners: matchedRope,
            lat: matchingLocationActivity?.location?.lat ?? null,
            lng: matchingLocationActivity?.location?.lng ?? null,
          } : null;
        }

        return { 
          ...prev, 
          date: value,
          partners: canAutoUpdate('partners', prev.partners) ? matchedGeneral : prev.partners,
          ropePartners: canAutoUpdate('ropePartners', prev.ropePartners) ? matchedRope : prev.ropePartners,
          sector: nextSector,
          area: nextArea,
          town: nextTown,
          range: nextRange,
          country: nextCountry,
          lat: nextLat,
          lng: nextLng,
          locationOrigin: nextOrigin,
        };
      }

      if (name === 'sector' || name === 'area' || name === 'town' || name === 'range' || name === 'country') {
        const hasGpx = Array.isArray(prev.gpxTrack) && prev.gpxTrack.length > 0;
        const hasLockedCoords = prev.isManualLocation || prev.locationOrigin === 'manual' || prev.locationOrigin === 'photo_exif' || prev.locationOrigin === 'gpx' || hasGpx;
        if (!hasLockedCoords && (prev.lat !== null || prev.lng !== null)) {
          // When varying sector/area/town/range/country on the same day (or after auto-fill),
          // unbind the previous inherited coordinates so a new sector doesn't inherit the wrong GPS pin.
          return {
            ...prev,
            [name]: value,
            lat: null,
            lng: null,
            locationOrigin: ''
          };
        }
      }

      return { ...prev, [name]: value };
    });
  }, [activities, editId]);

  const applyPhotoGpsData = async (gpsData: { lat: number; lng: number; elevation?: number; date?: string }) => {
    setFormData(prev => ({
      ...prev,
      lat: gpsData.lat,
      lng: gpsData.lng,
      locationOrigin: 'photo_exif',
      isManualLocation: false,
      elevationGainM: (!prev.elevationGainM && gpsData.elevation) ? String(gpsData.elevation) : prev.elevationGainM,
      date: (!prev.date && gpsData.date && prev.status === 'Logged') ? gpsData.date : prev.date
    }));
    setTempMapPosition([gpsData.lat, gpsData.lng]);
    setPhotoGpsNotice(language === 'es' ? 'Ubicación obtenida de la foto' : 'Location obtained from photo');
    setTimeout(() => {
      setPhotoGpsNotice(null);
    }, 6000);

    // Reverse geocode to auto-fill town/range/country if missing
    try {
      const geo = await reverseGeocodeCoords(gpsData.lat, gpsData.lng);
      if (geo) {
        setFormData(prev => ({
          ...prev,
          town: prev.town || geo.town || '',
          range: prev.range || geo.range || '',
          country: prev.country || geo.country || ''
        }));
      }
    } catch (err) {
      console.warn("Reverse geocode photo GPS error:", err);
    }
  };

  const handlePhotoGpsExtraction = async (gpsData: any) => {
    if (!gpsData) return;

    if (gpsData.hasGps && gpsData.lat !== undefined && gpsData.lng !== undefined) {
      const hasExistingCoords = formData.lat !== null && formData.lng !== null;
      const isDifferent = hasExistingCoords && (
        Math.abs(formData.lat! - gpsData.lat) > 0.0001 ||
        Math.abs(formData.lng! - gpsData.lng) > 0.0001
      );

      // If already has manual or different location, request confirmation before overwriting
      if (hasExistingCoords && isDifferent) {
        setPendingGpsConfirmation({
          lat: gpsData.lat,
          lng: gpsData.lng,
          elevation: gpsData.elevation,
          date: gpsData.date
        });
      } else {
        // No location or same location -> apply directly
        await applyPhotoGpsData({
          lat: gpsData.lat,
          lng: gpsData.lng,
          elevation: gpsData.elevation,
          date: gpsData.date
        });
      }
    } else if (gpsData.date) {
      if (!formData.date && formData.status === 'Logged') {
        setFormData(prev => ({ ...prev, date: gpsData.date! }));
      }
    }
  };

  const handleImageUpload = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      const fileValidation = await validateBrowserFile(file, "image");
      if (!fileValidation.valid) {
        showFormToast(fileValidation.error || "El archivo de imagen no es válido o excede el límite de tamaño.", 'warning');
        if (fileInputRef.current) fileInputRef.current.value = '';
        return;
      }

      // 1. Extract GPS EXIF metadata if available in the photo
      try {
        const gpsData = await extractGpsFromImage(file);
        await handlePhotoGpsExtraction(gpsData);
      } catch (err) {
        console.warn("Could not read EXIF GPS metadata from photo:", err);
      }

      const reader = new FileReader();
      reader.onloadend = () => {
        setImageToCrop(reader.result as string);
        setCroppingType('image');
        setCrop({ x: 0, y: 0 });
        setZoom(1);
        setRotation(0);
        setCropAspect(undefined);
      };
      reader.readAsDataURL(file);
    }
  };

  const onCropComplete = useCallback((croppedArea: any, croppedAreaPixels: any) => {
    setCroppedAreaPixels(croppedAreaPixels);
  }, []);

  const showCroppedImage = useCallback(async () => {
    try {
      if (!imageToCrop || !croppedAreaPixels) return;
      const croppedImage = await getCroppedImg(
        imageToCrop,
        croppedAreaPixels,
        rotation
      );
      if (croppingType === 'croquis') {
        const finalCroquis = croppedImage;
        setFormData(prev => ({ ...prev, croquisUrl: finalCroquis }));
        // Guarda la imagen en IndexedDB inmediatamente para disponibilidad offline y subida instantánea
        const targetId = editId || targetActivityIdRef.current;
        saveOfflineImage('offline-pending-croquis:' + targetId, finalCroquis).catch(e => console.warn('[LogActivity] Error caching croquis offline:', e));
      } else {
        const finalImg = croppedImage;
        setFormData(prev => ({ ...prev, imageUrl: finalImg }));
        // Guarda la imagen en IndexedDB inmediatamente para disponibilidad offline y subida instantánea
        const targetId = editId || targetActivityIdRef.current;
        saveOfflineImage('offline-pending:' + targetId, finalImg).catch(e => console.warn('[LogActivity] Error caching image offline:', e));
      }
      setImageToCrop(null);
      setCroppingType(null);
      if (fileInputRef.current) fileInputRef.current.value = '';
      if (croquisInputRef.current) croquisInputRef.current.value = '';
    } catch (e) {
      console.error(e);
    }
  }, [imageToCrop, croppedAreaPixels, rotation, croppingType]);

  const cancelCrop = () => {
    setImageToCrop(null);
    setCroppingType(null);
    if (fileInputRef.current) fileInputRef.current.value = '';
    if (croquisInputRef.current) croquisInputRef.current.value = '';
  };

  const handleCroquisUpload = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      const fileValidation = await validateBrowserFile(file, "image");
      if (!fileValidation.valid) {
        showFormToast(fileValidation.error || "El croquis no es un archivo de imagen válido o excede el límite de tamaño.", 'warning');
        if (croquisInputRef.current) croquisInputRef.current.value = '';
        return;
      }

      // Extract GPS EXIF metadata from croquis/topo if available and coords are not set
      try {
        const gpsData = await extractGpsFromImage(file);
        if (gpsData && gpsData.lat !== undefined && gpsData.lng !== undefined) {
          setFormData(prev => ({
            ...prev,
            lat: (prev.lat === null || prev.lat === undefined) ? gpsData.lat : prev.lat,
            lng: (prev.lng === null || prev.lng === undefined) ? gpsData.lng : prev.lng
          }));
        }
      } catch (err) {
        console.warn("Could not read EXIF GPS metadata from croquis:", err);
      }

      const reader = new FileReader();
      reader.onloadend = () => {
        setImageToCrop(reader.result as string);
        setCroppingType('croquis');
        setCrop({ x: 0, y: 0 });
        setZoom(1);
        setRotation(0);
        setCropAspect(undefined); // Start with free/unlocked aspect ratio for sketches/topos
      };
      reader.readAsDataURL(file);
    }
  };

  const handleGpxUpload = async (e: ChangeEvent<HTMLInputElement>) => {
    const target = e.target;
    const file = target.files?.[0];
    if (file) {
      const fileValidation = await validateBrowserFile(file, "gpx");
      if (!fileValidation.valid) {
        showFormToast(fileValidation.error || "El archivo no es un GPX válido.", 'warning');
        target.value = '';
        return;
      }

      const reader = new FileReader();
      reader.onload = async (event) => {
        const text = event.target?.result as string;
        if (!text || text.length > 5000000) {
          showFormToast("El archivo GPX es demasiado grande para ser procesado. El límite recomendado es de ~5MB.", 'warning');
          target.value = '';
          return;
        }
        try {
          // Parse using parseGpxStringToPoints with XXE, bounds, timestamp, and limit protections
          let points = parseGpxStringToPoints(text);
          if (!points || points.length === 0) {
            showFormToast("No se encontraron puntos de track válidos en el archivo GPX.", 'warning');
            target.value = '';
            return;
          }

          // Calculate professional sports metrics (Strava/Garmin standards) before downsampling
          const gpxMetrics = computeProfessionalGpxMetrics(points);
          const roundedDistance = gpxMetrics.distanceKm > 0 ? gpxMetrics.distanceKm.toFixed(2) : '';
          const roundedElevation = gpxMetrics.elevationGainM > 0 ? Math.round(gpxMetrics.elevationGainM).toString() : '';
          const roundedLoss = gpxMetrics.elevationLossM > 0 ? Math.round(gpxMetrics.elevationLossM).toString() : '0';
          const effectiveSpeed = gpxMetrics.movingSpeedKmh > 0 ? gpxMetrics.movingSpeedKmh : gpxMetrics.totalAvgSpeedKmh;
          const calculatedSpeedKmh = effectiveSpeed > 0 ? effectiveSpeed.toFixed(1) : '';

          const originalPointCount = points.length;
          try {
            // Keep a local copy of the original GPX when the browser has enough storage.
            localStorage.setItem(`summitlog:gpx-original:${targetActivityIdRef.current}`, text);
          } catch (storageError) {
            console.warn('Original GPX could not be cached locally; continuing with optimized track.', storageError);
          }

          // Yield once for large files so the UI can paint the preview before optimization.
          await new Promise(resolve => setTimeout(resolve, 0));
          if (gpxStorageMode === 'precision') {
            points = optimizeTrackPoints(points, 5000);
          } else if (gpxStorageMode === 'storage') {
            points = simplifyTrack(points, 0.0005);
          } else {
            points = simplifyTrack(points, 0.0001);
          }
          setGpxPreview({
            originalPoints: originalPointCount,
            points: points.length,
            distanceKm: roundedDistance || '0',
            elevationM: roundedElevation || '0',
            elevationGainM: roundedElevation || '0',
            elevationLossM: roundedLoss || '0',
            speedKmh: calculatedSpeedKmh || '0',
            fileName: file.name
          });

          let newCountry = formData.country;
          let newTown = formData.town;
          let newRange = formData.range;

          if (points.length > 0) {
            const firstPoint = points[0];
            // Try to reverse geocode the first point if fields are empty and network is online
            if (navigator.onLine && (!formData.country || !formData.town || !formData.range)) {
              try {
                const controller = new AbortController();
                const timeoutId = setTimeout(() => controller.abort(), 1500);
                const nomRes = await fetch(`https://nominatim.openstreetmap.org/reverse?format=json&lat=${firstPoint.lat}&lon=${firstPoint.lng}&accept-language=${language}`, { signal: controller.signal });
                clearTimeout(timeoutId);
                if (nomRes.ok) {
                  const nomData = await nomRes.json();
                  if (nomData && nomData.address) {
                    const addr = nomData.address;
                    const town = addr.city || addr.town || addr.village || addr.hamlet;
                    const range = addr.mountain_range || addr.state || addr.region || addr.county;
                    
                    if (!newCountry) newCountry = addr.country || '';
                    if (!newTown) newTown = town || '';
                    if (!newRange) newRange = range || '';
                  }
                }
              } catch (err) {
                console.warn("[LogActivity] Reverse geocoding skipped or timed out:", err);
              }
            }
          }

          setFormData(prev => {
            const isClimbOrAlpinism = ['Clásica', 'Deportiva', 'Multilargo', 'Bloque', 'Psicobloc', 'Artificial', 'Hielo', 'Dry tooling', 'Mixto', 'Alpinismo'].includes(normalizeActivityType(prev.type));
            return { 
              ...prev, 
              gpxTrack: points,
              lat: points.length > 0 ? points[0].lat : prev.lat,
              lng: points.length > 0 ? points[0].lng : prev.lng,
              locationOrigin: points.length > 0 ? 'gpx' : prev.locationOrigin,
              country: prev.country || newCountry,
              town: prev.town || newTown,
              range: prev.range || newRange,
              distanceKm: roundedDistance || prev.distanceKm,
              averageSpeedKmh: isClimbOrAlpinism ? '' : (calculatedSpeedKmh || prev.averageSpeedKmh),
              elevationGainM: roundedElevation || prev.elevationGainM
            };
          });
        } catch (error) {
          console.error("Error parsing GPX:", error);
        }
      };
      reader.readAsText(file);
    }
  };

  const handleAutocomplete = async () => {
    // 1. FIRST PRIORITY: Look up matching location in recorded activities history.
    // If an activity already exists with the same Escuela, Pueblo y País or Sector, bind identical coordinates immediately!
    const localMatch = findBestHistoricalLocationMatch(
      {
        sector: formData.sector,
        area: formData.area,
        town: formData.town,
        range: formData.range,
        country: formData.country
      },
      activities,
      editId
    );

    if (localMatch && localMatch.location) {
      const loc = localMatch.location;
      const hasMatchedCoords = loc.lat !== undefined && loc.lat !== null && loc.lng !== undefined && loc.lng !== null;
      setFormData(prev => ({
        ...prev,
        lat: (loc.lat !== undefined && loc.lat !== null) ? loc.lat : prev.lat,
        lng: (loc.lng !== undefined && loc.lng !== null) ? loc.lng : prev.lng,
        locationOrigin: hasMatchedCoords ? 'auto' : prev.locationOrigin,
        isManualLocation: hasMatchedCoords ? false : prev.isManualLocation,
        area: prev.area || loc.area || '',
        town: prev.town || loc.town || '',
        range: prev.range || loc.range || '',
        country: prev.country || loc.country || '',
        // Do not auto-fill sector during autodetection as sector depends on specific route
        sector: prev.sector || '',
      }));
      setSearchStatus('found');
      setTimeout(() => setSearchStatus('idle'), 3000);
      return;
    }

    // 2. If no historical record match, generate intelligent query candidates for external geocoding
    const candidates = [
      [formData.sector, formData.area, formData.town, formData.country],
      [formData.area, formData.town, formData.range, formData.country],
      [formData.sector, formData.area, formData.country],
      [formData.town, formData.range, formData.country],
      [formData.area, formData.country],
      [formData.sector, formData.country],
      [formData.town, formData.country],
      [formData.range, formData.country]
    ];

    let query = '';
    for (const cand of candidates) {
      const q = cand.map(s => s?.trim()).filter(Boolean).join(', ');
      if (q && q.length >= 2) {
        query = q;
        break;
      }
    }
    
    if (!query) return;

    setIsSearchingLocation(true);
    setSearchStatus('idle');
    
    try {
      const photonLang = ['en', 'de', 'fr', 'it'].includes(language) ? language : 'en';
      let lat: number | undefined;
      let lng: number | undefined;
      
      // Step 1: Search Photon
      try {
        const searchRes = await fetch(`https://photon.komoot.io/api/?q=${encodeURIComponent(query)}&limit=1&lang=${photonLang}`);
        if (searchRes.ok) {
          const searchData = await searchRes.json();
          if (searchData && searchData.features && searchData.features.length > 0) {
            const feature = searchData.features[0];
            [lng, lat] = feature.geometry.coordinates;
          }
        }
      } catch (e) {
        console.warn("Photon autocomplete failed, trying Nominatim", e);
      }

      // Step 2: Fallback to Nominatim if needed
      if (lat === undefined || lng === undefined) {
        try {
          const nomRes = await fetch(`https://nominatim.openstreetmap.org/search?format=json&q=${encodeURIComponent(query)}&limit=1&accept-language=${language}`);
          if (nomRes.ok) {
            const nomData = await nomRes.json();
            if (nomData && nomData.length > 0) {
              lat = parseFloat(nomData[0].lat);
              lng = parseFloat(nomData[0].lon);
            }
          }
        } catch (e) {
          console.warn("Nominatim search failed:", e);
        }
      }
      
      if (lat !== undefined && lng !== undefined) {
        // Step 3: Reverse geocode to get clean address components
        const geoResult = await reverseGeocodeCoords(lat, lng);
        setFormData(prev => ({
          ...prev,
          lat: lat,
          lng: lng,
          locationOrigin: 'auto',
          isManualLocation: false,
          country: geoResult?.country || prev.country || '',
          town: geoResult?.town || prev.town || '',
          range: geoResult?.range || prev.range || ''
        }));
        setSearchStatus('found');
        setTimeout(() => setSearchStatus('idle'), 3000);
      } else {
        setSearchStatus('not_found');
        setTimeout(() => setSearchStatus('idle'), 3000);
      }
    } catch (error) {
      console.error("Autocomplete failed:", error);
      setSearchStatus('not_found');
      setTimeout(() => setSearchStatus('idle'), 3000);
    } finally {
      setIsSearchingLocation(false);
    }
  };

  useEffect(() => {
    window.dispatchEvent(new CustomEvent('activity-form-saving', { detail: { saving: loading } }));
    return () => {
      window.dispatchEvent(new CustomEvent('activity-form-saving', { detail: { saving: false } }));
    };
  }, [loading]);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (loading || !user || fetching || (editId && (!editSource || (editSource.userId && editSource.userId !== user.uid)))) return;

    const missingFields: string[] = [];
    if (!formData.name.trim()) missingFields.push(language === 'es' ? 'nombre de la actividad' : 'activity name');
    if (formData.status === 'Logged' && !formData.date) missingFields.push(language === 'es' ? 'fecha' : 'date');
    if (formData.status === 'Logged' && isMultiDay && !formData.endDate) missingFields.push(language === 'es' ? 'fecha final' : 'end date');
    if (missingFields.length > 0) {
      setValidationMessage((language === 'es' ? 'Completa los campos obligatorios: ' : 'Complete the required fields: ') + missingFields.join(', ') + '.');
      requestAnimationFrame(() => {
        const firstInvalid = document.querySelector('[data-required-invalid="true"]') as HTMLElement | null;
        firstInvalid?.scrollIntoView({ behavior: 'smooth', block: 'center' });
        firstInvalid?.focus();
      });
      return;
    }
    setValidationMessage(null);

    // Esperar a que Firebase Auth termine de restaurar la sesión antes de decidir
    // si el guardado debe ir a Firestore o a la cola offline (máx 300ms para evitar esperas lentas).
    if (!auth.currentUser && typeof (auth as any).authStateReady === 'function') {
      try {
        await Promise.race([
          (auth as any).authStateReady(),
          new Promise(resolve => setTimeout(resolve, 300))
        ]);
      } catch {}
    }

    setLoading(true);

    // Determine the target URL to return to before any potential navigation side-effects occur
    const getBackTarget = () => {
      try {
        const stackStr = sessionStorage.getItem('customHistoryStack');
        if (stackStr) {
          const stack: string[] = JSON.parse(stackStr);
          for (let i = stack.length - 1; i >= 0; i--) {
            const path = stack[i];
            if (path && !path.startsWith('/log') && !path.startsWith('/activity/')) {
              return path;
            }
          }
        }
      } catch (err) {
        console.error("Error parsing customHistoryStack:", err);
      }
      return formData.status === 'Planned' ? '/planned' : '/';
    };
    const backTarget = getBackTarget();

    const targetId = editId || targetActivityIdRef.current;
    let finalImageUrl = formData.imageUrl;
    let pendingOfflineImage: string | undefined = undefined;
    const isOnline = navigator.onLine;

    const originalActivity = editSource;
    let finalGpxUrl = originalActivity?.gpxUrl || '';
    const isTransitioningFromPlannedToLogged = isCompleting || (originalActivity?.status === 'Planned' && formData.status === 'Logged');

    let processedCroquisUrl = formData.croquisUrl;

    if (formData.status === 'Logged' && !allowSaveLoggedTopos()) {
      processedCroquisUrl = '';
    } else if (processedCroquisUrl && (isTransitioningFromPlannedToLogged || formData.status === 'Logged')) {
      if (processedCroquisUrl.startsWith('data:') && processedCroquisUrl.length > 200000) {
        try {
          processedCroquisUrl = await compressImage(processedCroquisUrl, 2048, 0.90);
        } catch (err) {
          console.warn("Failed to compress topo image on completion:", err);
        }
      }
    }

    let finalCroquisUrl = processedCroquisUrl;
    let pendingOfflineCroquis: string | undefined = undefined;

    // Cachear inmediatamente las imágenes offline en IndexedDB para disponibilidad instantánea en la UI
    if (formData.imageUrl && formData.imageUrl.startsWith('data:')) {
      saveOfflineImage('offline-pending:' + targetId, formData.imageUrl).catch(e => console.warn(e));
    }
    if (processedCroquisUrl && processedCroquisUrl.startsWith('data:')) {
      saveOfflineImage('offline-pending-croquis:' + targetId, processedCroquisUrl).catch(e => console.warn(e));
    }

    // Subida concurrente rápida a Cloudinary con timeout ágil (2500ms).
    // Si la conexión es lenta o excede 2.5s, se delega automáticamente a la cola offline en segundo plano
    // Pipeline ultrarrápido de subida:
    // Con las imágenes optimizadas a ~200KB, intentamos una subida exprés a Cloudinary de máx 900ms.
    // Si la conexión tarda más o no responde de inmediato, se delega automáticamente a la cola offline/background
    // para que la actividad se guarde de forma instantánea (<1s) sin bloquear jamás al usuario.
    const uploadFastWithTimeout = async (dataUrl: string, timeoutMs = 900): Promise<string | null> => {
      try {
        const uploadPromise = uploadToCloudinary(dataUrl);
        const timeoutPromise = new Promise<null>((_, reject) =>
          setTimeout(() => reject(new Error('Cloudinary timeout')), timeoutMs)
        );
        return await Promise.race([uploadPromise, timeoutPromise]);
      } catch (err) {
        console.warn("[LogActivity] Subida a Cloudinary rápida delegada a segundo plano:", err);
        return null;
      }
    };

    const needsImageUpload = !!(formData.imageUrl && formData.imageUrl.startsWith('data:'));
    const needsCroquisUpload = !!(processedCroquisUrl && processedCroquisUrl.startsWith('data:'));
    const hasGpxTrack = !!(formData.gpxTrack && (Array.isArray(formData.gpxTrack) ? formData.gpxTrack.length > 0 : String(formData.gpxTrack).trim().length > 0));
    const preserveStoredTrack = !hasGpxTrack && !!(originalActivity?.hasGpx || originalActivity?.gpxUrl) && removedGpxForEdit.current !== editId;
    if (!hasGpxTrack && !preserveStoredTrack) {
      finalGpxUrl = '';
    }

    // Subida asíncrona de GPX a Cloudinary en segundo plano (no bloqueante para guardar al instante)
    if (isOnline && hasGpxTrack && (!finalGpxUrl || originalActivity?.gpxTrack !== formData.gpxTrack)) {
      uploadGpxToCloudinary(formData.gpxTrack, targetId).then(gpxCdnUrl => {
        if (gpxCdnUrl) {
          updateDoc(doc(db, 'activities', targetId), { gpxUrl: gpxCdnUrl }).catch(() => {});
        }
      }).catch(gpxErr => {
        console.warn("[LogActivity] Subida de GPX a CDN en segundo plano omitida:", gpxErr);
      });
    }

    if (isOnline && (needsImageUpload || needsCroquisUpload)) {
      const [uploadedImageResult, uploadedCroquisResult] = await Promise.all([
        needsImageUpload ? uploadFastWithTimeout(formData.imageUrl!) : Promise.resolve(null),
        needsCroquisUpload ? uploadFastWithTimeout(processedCroquisUrl!) : Promise.resolve(null)
      ]);

      if (needsImageUpload) {
        if (uploadedImageResult) {
          finalImageUrl = uploadedImageResult;
          deleteOfflineImage('offline-pending:' + targetId).catch(() => {});
        } else {
          pendingOfflineImage = formData.imageUrl;
          finalImageUrl = 'offline-pending:' + targetId;
        }
      }

      if (needsCroquisUpload) {
        if (uploadedCroquisResult) {
          finalCroquisUrl = uploadedCroquisResult;
          deleteOfflineImage('offline-pending-croquis:' + targetId).catch(() => {});
        } else {
          pendingOfflineCroquis = processedCroquisUrl;
          finalCroquisUrl = 'offline-pending-croquis:' + targetId;
        }
      }
    } else {
      if (needsImageUpload) {
        pendingOfflineImage = formData.imageUrl;
        finalImageUrl = 'offline-pending:' + targetId;
      }
      if (needsCroquisUpload) {
        pendingOfflineCroquis = processedCroquisUrl;
        finalCroquisUrl = 'offline-pending-croquis:' + targetId;
      }
    }

    // Strict Security Guard: Never allow base64 strings into Firestore documents
    if (finalImageUrl && finalImageUrl.startsWith('data:')) {
      pendingOfflineImage = finalImageUrl;
      finalImageUrl = 'offline-pending:' + targetId;
      await saveOfflineImage(finalImageUrl, pendingOfflineImage);
    }
    if (finalCroquisUrl && finalCroquisUrl.startsWith('data:')) {
      pendingOfflineCroquis = finalCroquisUrl;
      finalCroquisUrl = 'offline-pending-croquis:' + targetId;
      await saveOfflineImage(finalCroquisUrl, pendingOfflineCroquis);
    }

    try {
      let latVal = formData.lat;
      let lngVal = formData.lng;

      // Only look up historical location coordinates when coordinates are not already explicitly set
      // (manual pin, photo EXIF, GPX track, or already resolved).
      const hasExplicitOrLockedCoords =
        hasGpxTrack ||
        formData.isManualLocation ||
        formData.locationOrigin === 'manual' ||
        formData.locationOrigin === 'photo_exif' ||
        formData.locationOrigin === 'gpx';

      if (!hasExplicitOrLockedCoords && (latVal === null || lngVal === null || latVal === undefined || lngVal === undefined)) {
        const localMatch = findBestHistoricalLocationMatch(
          {
            sector: formData.sector,
            area: formData.area,
            town: formData.town,
            range: formData.range,
            country: formData.country
          },
          activities,
          editId
        );

        if (localMatch && localMatch.location.lat !== undefined && localMatch.location.lat !== null && localMatch.location.lng !== undefined && localMatch.location.lng !== null) {
          latVal = localMatch.location.lat;
          lngVal = localMatch.location.lng;
        }
      }

      // Geocodificación asíncrona no bloqueante:
      // Si faltan coordenadas y el usuario especificó ubicación, guardamos la actividad al instante
      // y resolvemos las coordenadas asíncronamente en segundo plano para no congelar la pantalla.
      const queryParts = [formData.sector, formData.area, formData.town, formData.range, formData.country]
        .map(s => s?.trim())
        .filter(Boolean);
      const queryStr = queryParts.length > 0 ? queryParts.join(', ') : '';

      if ((latVal === null || lngVal === null || latVal === undefined || lngVal === undefined) && queryStr && isOnline) {
        const bgActivityId = targetId;
        (async () => {
          try {
            let bgLat: number | null = null;
            let bgLng: number | null = null;
            const controller = new AbortController();
            const timeoutId = setTimeout(() => controller.abort(), 3000);
            const searchRes = await fetch(`https://photon.komoot.io/api/?q=${encodeURIComponent(queryStr)}&limit=1`, { signal: controller.signal });
            clearTimeout(timeoutId);
            if (searchRes.ok) {
              const searchData = await searchRes.json();
              if (searchData?.features?.length > 0) {
                const coords = searchData.features[0].geometry.coordinates;
                bgLng = coords[0];
                bgLat = coords[1];
              }
            }
            if (bgLat === null || bgLng === null) {
              const controller2 = new AbortController();
              const timeoutId2 = setTimeout(() => controller2.abort(), 3000);
              const nomRes = await fetch(`https://nominatim.openstreetmap.org/search?format=json&q=${encodeURIComponent(queryStr)}&limit=1`, { signal: controller2.signal });
              clearTimeout(timeoutId2);
              if (nomRes.ok) {
                const nomData = await nomRes.json();
                if (nomData?.length > 0) {
                  bgLat = parseFloat(nomData[0].lat);
                  bgLng = parseFloat(nomData[0].lon);
                }
              }
            }
            if (bgLat !== null && bgLng !== null) {
              const docRef = doc(db, 'activities', bgActivityId);
              await updateDoc(docRef, {
                'location.lat': bgLat,
                'location.lng': bgLng,
                'location.origin': 'auto',
                locationOrigin: 'auto'
              });
            }
          } catch (bgErr) {
            console.warn("[BackgroundGeocode] Geocodificación en segundo plano completada:", bgErr);
          }
        })();
      }

      const isRope = isRopeActivity(formData.type);
      // Vincular la persona con la actividad SOLO con la de cordada (ropePartners) para escalada clásica, multilargo y actividades de cuerda; nunca con "gente con la que has ido" (partners).
      const computedPartnerEmails = extractPartnerEmails(
        isRope ? '' : formData.partners,
        formData.ropePartners || '',
        settings?.partnerEmailMap || {},
        formData.type
      );
      const computedPartnerEmailMap = extractPartnerEmailMapping(
        isRope ? '' : formData.partners,
        formData.ropePartners || '',
        settings?.partnerEmailMap || {},
        formData.type
      );

      const locationData: any = {
        sector: formData.sector || '',
        area: formData.area || '',
        town: formData.town || '',
        range: formData.range || '',
        country: formData.country || '',
        lat: latVal ?? null,
        lng: lngVal ?? null,
        isManual: !!formData.isManualLocation
      };

      const resolvedLocationOrigin =
        formData.locationOrigin ||
        (formData.isManualLocation
          ? 'manual'
          : (latVal !== null && latVal !== undefined ? 'auto' : null));

      if (resolvedLocationOrigin !== null) {
        locationData.origin = resolvedLocationOrigin;
      }

      let activityData: any = {
        userId: user.uid,
        userEmail: user.email ? user.email.toLowerCase() : '',
        name: formData.name,
        type: formData.type,
        status: formData.status,
        partners: formData.partners || '',
        ropePartners: isRopeActivity(formData.type) ? (formData.ropePartners || '').trim() : '',
        partnerEmails: computedPartnerEmails,
        partnerEmailMap: computedPartnerEmailMap,
        location: locationData,
        isManualLocation: !!formData.isManualLocation,
        isManualGpx: !!formData.isManualGpx,
        technical: {
          grade: formData.grade || '',
          sent: formData.sent || '',
          attempts: formData.attempts || '',
          pitches: normalizeActivityType(formData.type) === 'Deportiva' ? 1 : (formData.pitches ? parseInt(formData.pitches) : null),
          pitchesLed: normalizeActivityType(formData.type) === 'Deportiva' ? '' : (formData.pitchesLed || '')
        },
        performance: {
          distanceKm: formData.distanceKm ? parseFloat(formData.distanceKm) : 0,
          averageSpeedKmh: (formData.averageSpeedKmh && !['Clásica', 'Deportiva', 'Multilargo', 'Bloque', 'Psicobloc', 'Artificial', 'Hielo', 'Dry tooling', 'Mixto'].includes(normalizeActivityType(formData.type))) ? parseFloat(formData.averageSpeedKmh) : 0,
          elevationGainM: formData.elevationGainM ? parseInt(formData.elevationGainM) : 0
        },
        referenceUrl: formData.referenceUrl || (formData.status === 'Planned' ? formData.referenceUrl : ''),
        friendActivityId: formData.friendActivityId || (formData.referenceUrl?.startsWith('friend://') ? formData.referenceUrl.replace('friend://', '') : ''),
        originalAuthorEmail: formData.originalAuthorEmail || '',
        comment: formData.comment || '',
        climbingStyles: formData.climbingStyles || [],
        imageUrl: finalImageUrl || '',
        croquisUrl: finalCroquisUrl || '',
        gpxUrl: finalGpxUrl || null,
        gearIds: formData.gearIds || [],
        hasGpx: hasGpxTrack || preserveStoredTrack,
        updatedAt: new Date().toISOString()
      };

      if (resolvedLocationOrigin !== null) {
        activityData.locationOrigin = resolvedLocationOrigin;
      }

      if (formData.status === 'Planned') {
        activityData.date = '';
        activityData.endDate = null;
      } else {
        activityData.date = formData.date ? new Date(formData.date).toISOString() : new Date().toISOString();
        if (isMultiDay && formData.endDate) {
          activityData.endDate = new Date(formData.endDate).toISOString();
        } else {
          activityData.endDate = null;
        }
      }

      // Deep clean all undefined fields so Firestore WriteBatch.set() never throws Unsupported field value: undefined
      activityData = sanitizeForFirestore(activityData);

      const batch = writeBatch(db);

      const commitBatchWithTimeout = async (b: any, timeoutMs = 3500) => {
        return await Promise.race([
          b.commit(),
          new Promise((_, reject) => {
            const err = new Error('deadline-exceeded');
            (err as any).code = 'deadline-exceeded';
            setTimeout(() => reject(err), timeoutMs);
          })
        ]);
      };

      if (editId) {
        const original = editSource;

        // Add activity update to the batch
        assertNoBase64InDocument(activityData);
        const activityRef = doc(db, 'activities', editId);
        batch.set(activityRef, activityData, { merge: true });

        // Add GPX saving to the batch
        if (formData.gpxTrack && formData.gpxTrack.length > 0) {
          const trackRef = doc(db, 'activities', editId, 'tracks', 'main');
          const trackPoints = Array.isArray(formData.gpxTrack) ? formData.gpxTrack.slice(0, 5000) : parseGpxStringToPoints(formData.gpxTrack)?.slice(0, 5000) || [];
          if (trackPoints.length > 0) {
            batch.set(trackRef, { points: trackPoints, userId: user.uid, activityId: editId });
          }
        } else if (original?.hasGpx && removedGpxForEdit.current === editId) {
          const trackRef = doc(db, 'activities', editId, 'tracks', 'main');
          batch.delete(trackRef);
        }

        // Update stats using updateUserStats helper (fire-and-forget so offline never blocks save)
        if (formData.status === 'Logged') {
          const year = parseInt((activityData.date || '').split('-')[0], 10) || new Date().getFullYear();
          
          let distChange = activityData.performance?.distanceKm || 0;
          let elevChange = activityData.performance?.elevationGainM || 0;
          const origIsLogged = original?.status === 'Logged';
          let countChange = 0;
          const currentAllPartners = [activityData.partners, activityData.ropePartners].filter(Boolean).join(', ');
          const origAllPartners = original ? [original.partners, original.ropePartners].filter(Boolean).join(', ') : '';
          
          if (origIsLogged && original?.date?.toString().startsWith(year.toString())) {
             distChange -= (original.performance?.distanceKm || 0);
             elevChange -= (original.performance?.elevationGainM || 0);
             countChange = 0; // Count stays the same
             
             updateUserStats(
               user.uid,
               year,
               distChange,
               elevChange,
               countChange,
               activityData.type,
               currentAllPartners,
               original.type,
               origAllPartners
             ).catch(e => console.warn("updateUserStats offline/background:", e));
          } else {
              countChange = 1;
              updateUserStats(
                user.uid,
                year,
                distChange,
                elevChange,
                countChange,
                activityData.type,
                currentAllPartners
              ).catch(e => console.warn("updateUserStats offline/background:", e));
           }
        }

        const isDisconnected = !isOnline || pendingOfflineImage || pendingOfflineCroquis || !auth.currentUser;

        if (isDisconnected) {
          await enqueueActivity(
            user.uid,
            'update',
            editId,
            activityData,
            formData.gpxTrack,
            false,
            false,
            pendingOfflineImage,
            undefined,
            pendingOfflineCroquis,
            { baseRevision: original?.revision || 1 }
          );

          if (navigator.onLine && auth.currentUser) {
            try {
              await commitBatchWithTimeout(batch);
            } catch (commitErr: any) {
              console.warn(`[Firestore] Batch update deferred offline (code: ${commitErr?.code || 'unknown'}, message: ${commitErr?.message}):`, commitErr);
            }
          }
        } else {
          // Online flow: await batch write directly
          let committed = false;
          try {
            await commitBatchWithTimeout(batch);
            committed = true;
          } catch (error: any) {
            console.error('Error real guardando actividad (update):', {
              code: error?.code,
              message: error?.message,
              error
            });

            if (error?.code === 'unavailable' ||
                error?.code === 'deadline-exceeded' ||
                !navigator.onLine) {
              await enqueueActivity(
                user.uid,
                'update',
                editId,
                activityData,
                formData.gpxTrack,
                false,
                false,
                pendingOfflineImage,
                undefined,
                pendingOfflineCroquis,
                { baseRevision: original?.revision || 1 }
              );
            } else {
              throw error;
            }
          }

          if (committed) {
            if (original && original.imageUrl && original.imageUrl !== finalImageUrl) {
              deleteFromCloudinary(original.imageUrl, editId).catch(e => console.warn("Failed to delete stale activity image from Cloudinary:", e));
            }
            if (original && original.croquisUrl && original.croquisUrl !== finalCroquisUrl) {
              deleteFromCloudinary(original.croquisUrl, editId).catch(e => console.warn("Failed to delete stale activity croquis from Cloudinary:", e));
            }
            if (original && original.gpxUrl && original.gpxUrl !== finalGpxUrl && original.gpxUrl.includes('cloudinary.com')) {
              deleteFromCloudinary(original.gpxUrl, editId).catch(e => console.warn("Failed to delete stale activity GPX from Cloudinary:", e));
            }
            if (original && Array.isArray((original as any).photos)) {
              const currentPhotos = Array.isArray((activityData as any).photos) ? (activityData as any).photos : [];
              (original as any).photos.forEach((p: string) => {
                if (p && !currentPhotos.includes(p) && p.includes('cloudinary.com')) {
                  deleteFromCloudinary(p, editId).catch(e => console.warn("Failed to delete removed gallery photo from Cloudinary:", e));
                }
              });
            }
          }

          // Google Sheets Sync on Update in the background (non-blocking)
          const webhookUrl = localStorage.getItem('googleSheetsWebhookUrl');
          if (webhookUrl) {
            try {
              const syncData = { ...activityData, id: editId, dataType: 'activity' };
              syncToGoogleSheets(webhookUrl, syncData).then(res => {
                if (!res.success) {
                  console.warn("Background Google Sheets sync returned error, queuing retry:", res.error);
                  enqueueActivity(user.uid, 'update', editId, activityData, formData.gpxTrack, true, false).catch(err => {
                    console.warn("Failed to enqueue for retry after background sync failed:", err);
                  });
                }
              }).catch(e => {
                console.warn("Background Google Sheets sync failed (queuing retry):", e);
                enqueueActivity(user.uid, 'update', editId, activityData, formData.gpxTrack, true, false).catch(err => {
                  console.warn("Failed to enqueue for retry after background fetch failed:", err);
                });
              });
            } catch (e: any) {
              console.warn("Failed to initiate sync:", e);
              enqueueActivity(user.uid, 'update', editId, activityData, formData.gpxTrack, true, false).catch(null);
            }
          }
        }

        triggerNotification(NotificationType.Success);
        navigate(backTarget, { replace: true });
      } else {
        // Use targetId generated at the start of handleSubmit to keep consistency with the queue
        const newDocRef = doc(db, 'activities', targetId);

        const finalData = sanitizeForFirestore({
          ...activityData,
          createdAt: new Date().toISOString()
        });

        // Add activity creation to the batch
        assertNoBase64InDocument(finalData);
        batch.set(newDocRef, finalData);

        // Add GPX saving to the batch (subcollection)
        if (formData.gpxTrack && formData.gpxTrack.length > 0) {
          const trackRef = doc(db, 'activities', targetId, 'tracks', 'main');
          const trackPoints = Array.isArray(formData.gpxTrack) ? formData.gpxTrack.slice(0, 5000) : parseGpxStringToPoints(formData.gpxTrack)?.slice(0, 5000) || [];
          if (trackPoints.length > 0) {
            batch.set(trackRef, { points: trackPoints, userId: user.uid, activityId: targetId });
          }
        }

        // Add Stats update using updateUserStats helper (fire-and-forget so offline never blocks save)
        if (formData.status === 'Logged') {
          const year = parseInt((finalData.date || '').split('-')[0], 10) || new Date().getFullYear();
          const currentAllPartners = [activityData.partners, activityData.ropePartners].filter(Boolean).join(', ');
          updateUserStats(
            user.uid,
            year,
            activityData.performance?.distanceKm || 0,
            activityData.performance?.elevationGainM || 0,
            1,
            activityData.type,
            currentAllPartners
          ).catch(e => console.warn("updateUserStats offline/background:", e));
        }

        const isDisconnected = !isOnline || pendingOfflineImage || pendingOfflineCroquis || !auth.currentUser;

        if (isDisconnected) {
          await enqueueActivity(
            user.uid,
            'create',
            targetId,
            finalData,
            formData.gpxTrack,
            false,
            false,
            pendingOfflineImage,
            undefined,
            pendingOfflineCroquis,
            { baseRevision: 1 }
          );

          if (navigator.onLine && auth.currentUser) {
            try {
              await commitBatchWithTimeout(batch);
            } catch (commitErr: any) {
              console.warn(`[Firestore] Batch commit deferred offline (code: ${commitErr?.code || 'unknown'}, message: ${commitErr?.message}):`, commitErr);
            }
          }
        } else {
          // Online flow: await batch write directly
          try {
            await commitBatchWithTimeout(batch);
          } catch (error: any) {
            console.error('Error real guardando actividad (create):', {
              code: error?.code,
              message: error?.message,
              error
            });

            if (error?.code === 'unavailable' ||
                error?.code === 'deadline-exceeded' ||
                !navigator.onLine) {
              await enqueueActivity(
                user.uid,
                'create',
                targetId,
                finalData,
                formData.gpxTrack,
                false,
                false,
                pendingOfflineImage,
                undefined,
                pendingOfflineCroquis,
                { baseRevision: 1 }
              );
            } else {
              throw error;
            }
          }

          // Google Sheets Sync
          const webhookUrl = localStorage.getItem('googleSheetsWebhookUrl');
          if (webhookUrl) {
            try {
              const syncData = { ...finalData, id: targetId, dataType: 'activity' };
              syncToGoogleSheets(webhookUrl, syncData).then(res => {
                if (!res.success) {
                  console.warn("Background Google Sheets sync returned error, queuing retry:", res.error);
                  enqueueActivity(user.uid, 'create', targetId, finalData, formData.gpxTrack, true, false).catch(err => {
                    console.warn("Failed to enqueue Google Sheets sync retry after fetch failure:", err);
                  });
                }
              }).catch(e => {
                console.warn("Background Google Sheets sync failed (queuing retry):", e);
                enqueueActivity(user.uid, 'create', targetId, finalData, formData.gpxTrack, true, false).catch(err => {
                  console.warn("Failed to enqueue Google Sheets sync retry after fetch failure:", err);
                });
              });
            } catch (e: any) {
              console.warn("Failed to initiate sync:", e);
              enqueueActivity(user.uid, 'create', targetId, finalData, formData.gpxTrack, true, false).catch(null);
            }
          }
        }

        try { localStorage.removeItem('alpine_tracker_draft'); } catch { /* The activity is already saved. */ }
        triggerNotification(NotificationType.Success);
        navigate(backTarget, { replace: true });
      }
    } catch (error: any) {
      console.error(`[Firestore] Error saving document (code: ${error?.code || 'unknown'}, message: ${error?.message}):`, error);
      const isQuota = checkFirestoreQuotaError(error);
      if (error.message?.includes('exceeds the maximum allowed size')) {
        showFormToast(t('errorSizeLimit'), 'error');
      } else if (!isQuota) {
        const errorDetail = error?.code ? ` (${error.code}: ${error.message})` : (error?.message ? ` (${error.message})` : '');
        showFormToast(`${t('errorSaving')}${errorDetail}`, 'error');
      }
      return;
    } finally {
      setLoading(false);
    }
  };

  const getTranslatedType = useCallback((type: string) => {
    return getTrans(type, t, customTypes);
  }, [t, customTypes]);

  const allTypes = useMemo(() => {
    return Array.from(new Set([
      ...enabledTypes.map(t => normalizeActivityType(t)),
      ...customTypes.map(ct => normalizeActivityType(ct.name))
    ])).sort((a, b) => {
      if (a === 'Other') return 1;
      if (b === 'Other') return -1;
      return getTranslatedType(a).localeCompare(getTranslatedType(b));
    });
  }, [enabledTypes, customTypes, getTranslatedType]);

  if (fetching || (editId && activitiesLoading && !editSource)) {
    return <div className="flex justify-center items-center h-64" role="status" aria-label={t('loading', 'Cargando')}><div aria-hidden="true" className="animate-spin rounded-full h-12 w-12 border-b-2 border-primary" /></div>;
  }
  if (editId && (!editSource || (editSource.userId && editSource.userId !== user?.uid))) {
    return <p className="alpine-panel p-4 text-sm text-on-surface" role="alert">{editUnavailableMessage}</p>;
  }

  const showAttempts = formData.status === 'Logged' && ['Clásica', 'Deportiva', 'Bloque', 'Psicobloc', 'Dry tooling', 'Mixto'].includes(formData.type);

  return (
    <motion.div 
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      transition={{ duration: 0.15, ease: "easeOut" }}
      style={{ viewTransitionName: editId ? `activity-card-${editId}` : undefined }}
      className="pb-[calc(3rem+env(safe-area-inset-bottom))]"
    >
      <AnimatePresence>
        {formToast && (
          <motion.div
            initial={{ opacity: 0, y: -16, scale: 0.96 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: -16, scale: 0.96 }}
            role="alert"
            className={`fixed top-[calc(1rem+env(safe-area-inset-top,0px))] left-3 right-3 sm:left-auto sm:right-6 sm:max-w-md z-50 p-3.5 rounded-2xl shadow-xl border flex items-center gap-3 backdrop-blur-md ${
              formToast.type === 'error'
                ? 'bg-error/95 text-on-error border-error/25'
                : 'bg-amber-600/95 text-white border-amber-400/25'
            }`}
          >
            <span className="material-symbols-outlined text-lg shrink-0">
              {formToast.type === 'error' ? 'error' : 'warning'}
            </span>
            <p className="text-xs font-bold flex-1 leading-snug">{formToast.text}</p>
            <button
              type="button"
              onClick={() => setFormToast(null)}
              aria-label="Cerrar aviso"
              className="p-1 rounded-lg hover:bg-black/15 cursor-pointer"
            >
              <span className="material-symbols-outlined text-sm leading-none">close</span>
            </button>
          </motion.div>
        )}
      </AnimatePresence>
      <header className="alpine-page-heading mobile-page-heading activity-form-heading text-on-surface">
        <div className="relative z-10">
          <h1 className="screen-title mb-2">
            {editId ? t('updateActivity') : (formData.status === 'Planned' ? t('savePlan') : t('logActivity'))}
          </h1>
          <p className="text-on-surface-variant text-sm font-medium">
            {editId ? t('updateActivityDesc') : (formData.status === 'Planned' ? t('savePlanDesc') : t('logActivityDesc'))}
          </p>
        </div>
      </header>

      <form id="activity-form" onSubmit={handleSubmit} className="alpine-activity-form space-y-6" aria-busy={loading}>
        {!isBrowserOnline && (
          <div role="status" className="flex items-center gap-2 rounded-2xl border border-amber-500/20 bg-amber-500/10 px-3 py-2 text-xs font-semibold text-amber-700 dark:text-amber-300">
            <span className="material-symbols-outlined text-base">cloud_off</span>
            <span>{language === 'es' ? 'Modo offline: se guardará localmente y se sincronizará al recuperar la conexión.' : 'Offline mode: saved locally and synced when connection returns.'}</span>
          </div>
        )}
        {validationMessage && (
          <div role="alert" className="flex items-start gap-2 rounded-2xl border border-error/30 bg-error/10 px-4 py-3 text-sm font-semibold text-error">
            <span className="material-symbols-outlined text-base">error</span>
            <span>{validationMessage}</span>
          </div>
        )}
        {showDraftPrompt && (
          <div className="bg-primary/10 border border-primary/20 p-4 rounded-3xl flex flex-col sm:flex-row items-center justify-between gap-4 mb-6 animate-fade-in shadow-sm">
            <div className="flex items-center gap-3">
              <span className="material-symbols-outlined text-primary text-2xl">restore</span>
              <div className="text-left">
                <h4 className="text-sm font-bold text-primary">
                  {language === 'es' ? '¿Restaurar borrador anterior?' : language === 'fr' ? 'Restaurer le brouillon précédent ?' : 'Restore previous draft?'}
                </h4>
                <p className="text-xs text-on-surface-variant leading-normal">
                  {language === 'es' 
                    ? `Tienes un borrador guardado automáticamente para "${draftData?.formData?.name || 'sin nombre'}"` 
                    : language === 'fr'
                    ? `Vous avez un brouillon enregistré automatiquement pour "${draftData?.formData?.name || 'sans nom'}"`
                    : `You have an autosaved draft for "${draftData?.formData?.name || 'untitled'}"`
                  }
                </p>
              </div>
            </div>
            <div className="flex gap-2 shrink-0">
              <button
                type="button"
                onClick={handleDismissDraft}
                className="px-4 py-2 rounded-2xl text-xs font-bold bg-surface-container-high text-on-surface-variant active:scale-95 duration-100 transition-all border border-outline-variant/10"
              >
                {language === 'es' ? 'Descartar' : language === 'fr' ? 'Ignorer' : 'Dismiss'}
              </button>
              <button
                type="button"
                onClick={handleRestoreDraft}
                className="px-4 py-2 rounded-2xl text-xs font-bold bg-primary text-on-primary shadow-sm active:scale-95 duration-100 transition-all"
              >
                {language === 'es' ? 'Restaurar' : language === 'fr' ? 'Restaurer' : 'Restore'}
              </button>
            </div>
          </div>
        )}

        {!editId && (
          <div className="flex justify-center mb-6">
            <div className="alpine-segment w-full p-1 rounded-xl flex gap-1">
              <button
                type="button"
                onClick={() => setFormData({...formData, status: 'Logged'})}
                className={`flex-1 px-3 py-2 rounded-lg text-sm font-bold transition-colors ${formData.status === 'Logged' ? 'bg-primary text-on-primary shadow-md' : 'text-on-surface-variant hover:bg-surface-container-highest'}`}
              >
                {t('logged')}
              </button>
              <button
                type="button"
                onClick={() => setFormData({...formData, status: 'Planned', imageUrl: ''})}
                className={`flex-1 px-3 py-2 rounded-lg text-sm font-bold transition-colors ${formData.status === 'Planned' ? 'bg-primary text-on-primary shadow-md' : 'text-on-surface-variant hover:bg-surface-container-highest'}`}
              >
                {t('planned')}
              </button>
            </div>
          </div>
        )}

        {/* 1. INFORMACIÓN BÁSICA */}
        <section className="alpine-panel p-4 sm:p-6 space-y-4">
          <div className="flex items-center gap-3 border-b border-outline-variant/10 pb-3">
            <div className="w-9 h-9 rounded-xl bg-surface-container-lowest flex items-center justify-center shadow-sm text-primary">
              <span className="material-symbols-outlined text-lg">info</span>
            </div>
            <h3 className="font-extrabold text-lg text-primary tracking-tight leading-tight">
              {t('basicInfo')}
            </h3>
          </div>

          {/* Nombre de Actividad / Vía */}
          <div className="flex flex-col gap-1.5">
            <label className="text-[10px] uppercase tracking-[0.15em] font-extrabold text-on-surface-variant/70 ml-1">{t('activityName')}</label>
            <input 
              required 
              name="name" 
              value={formData.name} 
              onChange={handleChange} 
              data-required-invalid={!formData.name.trim() && !!validationMessage ? 'true' : undefined} 
              aria-invalid={!formData.name.trim() && !!validationMessage} 
              className={`bg-surface-container-lowest rounded-xl px-4 py-3 text-sm font-bold text-on-surface focus:ring-2 focus:ring-[#1a4a8e]/20 transition-all shadow-sm ${!formData.name.trim() && validationMessage ? 'border-2 border-error' : 'border-none'}`} 
              placeholder={t('activityNamePlaceholder')} 
              type="text"
            />
            {nameWarning && (
              <div className="flex items-start gap-1 ml-1 text-tertiary">
                <span className="material-symbols-outlined text-[14px]">warning</span>
                <span className="text-xs font-medium">{nameWarning}</span>
              </div>
            )}
            {matchingPlannedActivity && (
              <div className="mt-1 bg-primary/10 border border-primary/20 rounded-xl p-2.5 flex items-center justify-between gap-3 text-primary animate-fadeIn shadow-sm">
                <div className="flex items-center gap-2 min-w-0">
                  <span className="material-symbols-outlined text-primary text-lg shrink-0 animate-pulse">merge</span>
                  <p className="text-[11px] sm:text-xs font-semibold leading-tight">
                    {t('mergePlannedAlert')}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={handleMergeWithPlanned}
                  className="bg-primary text-on-primary hover:bg-primary/95 px-2.5 py-1.5 rounded-lg text-xs font-bold transition-all shadow-sm flex items-center gap-1 shrink-0 active:scale-95 cursor-pointer"
                >
                  <span className="material-symbols-outlined text-sm">handshake</span>
                  <span>{t('mergeButton')}</span>
                </button>
              </div>
            )}
          </div>

          {/* Fecha (y varios días) */}
          {formData.status === 'Logged' && (
            <div className="flex flex-col gap-2">
              <div className="flex items-center justify-between">
                <label className="text-[10px] uppercase tracking-[0.15em] font-extrabold text-on-surface-variant/70 ml-1">{t('date')}</label>
                <label className="flex items-center gap-1.5 cursor-pointer text-xs font-bold text-on-surface-variant">
                  <span>{language === 'es' ? 'Varios días' : 'Multi-day'}</span>
                  <input 
                    type="checkbox" 
                    checked={isMultiDay} 
                    onChange={(e) => {
                      setIsMultiDay(e.target.checked);
                      if (!e.target.checked) setFormData(f => ({...f, endDate: ''}));
                    }}
                    className="rounded border-outline-variant/30 text-primary focus:ring-primary"
                  />
                </label>
              </div>
              
              <div className={`grid ${isMultiDay ? 'grid-cols-2 gap-3' : 'grid-cols-1'}`}>
                <DateInput 
                  required 
                  name="date" 
                  value={formData.date} 
                  onChange={handleChange} 
                  invalid={!!validationMessage && !formData.date} 
                  className="bg-surface-container-lowest border-none rounded-xl px-4 py-2.5 text-sm font-bold text-on-surface focus:ring-2 focus:ring-[#1a4a8e]/20 transition-all shadow-sm w-full" 
                />
                {isMultiDay && (
                  <DateInput 
                    required 
                    name="endDate" 
                    value={formData.endDate} 
                    onChange={handleChange} 
                    min={formData.date} 
                    invalid={!!validationMessage && !formData.endDate} 
                    className="bg-surface-container-lowest border-none rounded-xl px-4 py-2.5 text-sm font-bold text-on-surface focus:ring-2 focus:ring-[#1a4a8e]/20 transition-all shadow-sm w-full" 
                  />
                )}
              </div>
            </div>
          )}

          {/* Compañero de cordada y gente con la que has ido */}
          {formData.status === 'Logged' && (
            <div className="space-y-3.5">
              {isRopeActivity(formData.type) && (
                <div className="flex flex-col gap-1.5">
                  <div className="flex items-center gap-1.5 ml-1">
                    <span className="material-symbols-outlined text-sm text-[#1a4a8e]">diversity_3</span>
                    <label className="text-[10px] uppercase tracking-[0.15em] font-extrabold text-[#1a4a8e]">{t('ropePartners')}</label>
                  </div>
                  <input 
                    name="ropePartners" 
                    value={formData.ropePartners} 
                    onChange={handleChange} 
                    className="bg-surface-container-lowest border border-outline-variant/20 rounded-xl px-4 py-2.5 text-sm font-bold text-on-surface focus:ring-2 focus:ring-[#1a4a8e]/20 transition-all shadow-sm" 
                    placeholder={t('ropePartnersPlaceholder')} 
                    type="text"
                  />
                  <p className="text-[10px] text-on-surface-variant/70 ml-1 italic">
                    {language === 'es' ? 'Persona(s) con las que te encordaste. Se vinculará la actividad con ellos.' : t('ropePartnersHint')}
                  </p>
                </div>
              )}

              <div className="flex flex-col gap-1.5">
                <div className="flex items-center gap-1.5 ml-1">
                  <span className="material-symbols-outlined text-sm text-on-surface-variant/70">group</span>
                  <label className="text-[10px] uppercase tracking-[0.15em] font-extrabold text-on-surface-variant/70">{t('partners')}</label>
                </div>
                <input 
                  name="partners" 
                  value={formData.partners} 
                  onChange={handleChange} 
                  className="bg-surface-container-lowest border-none rounded-xl px-4 py-2.5 text-sm font-bold text-on-surface focus:ring-2 focus:ring-[#1a4a8e]/20 transition-all shadow-sm" 
                  placeholder={t('partnersPlaceholder')} 
                  type="text"
                />
                <p className="text-[10px] text-on-surface-variant/70 ml-1 italic">
                  {isRopeActivity(formData.type)
                    ? (language === 'es' ? 'Compañeros o grupo que te acompañó (no se vinculará la cordada con ellos).' : 'Companions or group who came along (not linked as rope team).')
                    : t('partnersHint')}
                </p>
              </div>
            </div>
          )}
        </section>

        {/* 2. DETALLES TÉCNICOS */}
        <section className="alpine-panel p-4 sm:p-6 space-y-4">
          <div className="flex items-center gap-3 border-b border-outline-variant/10 pb-3">
            <div className="w-9 h-9 rounded-xl bg-surface-container-lowest flex items-center justify-center shadow-sm text-primary">
              <span className="material-symbols-outlined text-lg">architecture</span>
            </div>
            <h3 className="font-extrabold text-lg text-primary tracking-tight leading-tight">
              {t('technicalDetails')}
            </h3>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            <div className="flex flex-col gap-1.5">
              <label className="text-[10px] uppercase tracking-[0.15em] font-extrabold text-on-surface-variant/70 ml-1">{t('type')}</label>
              <select 
                name="type" 
                value={formData.type} 
                onChange={handleChange} 
                className="bg-surface-container-lowest border-none rounded-xl px-3.5 py-2.5 text-xs sm:text-sm font-bold text-on-surface focus:ring-2 focus:ring-[#1a4a8e]/20 transition-all shadow-sm"
              >
                {allTypes.map(type => (
                  <option key={type} value={type}>{getTranslatedType(type)}</option>
                ))}
              </select>
            </div>

            {isGradeActivity(formData.type) && (
              <div className="flex flex-col gap-1.5">
                <label className="text-[10px] uppercase tracking-[0.15em] font-extrabold text-on-surface-variant/70 ml-1">{t('grade')}</label>
                <input 
                  name="grade" 
                  value={formData.grade} 
                  onChange={handleChange} 
                  className="bg-surface-container-lowest border-none rounded-xl px-3.5 py-2.5 text-xs sm:text-sm font-bold text-on-surface focus:ring-2 focus:ring-[#1a4a8e]/20 transition-all shadow-sm" 
                  placeholder={t('gradePlaceholder')} 
                  type="text"
                />
              </div>
            )}

            {formData.status === 'Logged' && showAttempts && (
              <div className="flex flex-col gap-1.5">
                <label className="text-[10px] uppercase tracking-[0.15em] font-extrabold text-on-surface-variant/70 ml-1">{t('attempts')}</label>
                <input 
                  name="attempts" 
                  value={formData.attempts} 
                  onChange={handleChange} 
                  inputMode="numeric" 
                  className="bg-surface-container-lowest border-none rounded-xl px-3.5 py-2.5 text-xs sm:text-sm font-bold text-on-surface focus:ring-2 focus:ring-[#1a4a8e]/20 transition-all shadow-sm" 
                  placeholder={t('attemptsPlaceholder')} 
                  type="number" 
                  min="1"
                />
              </div>
            )}

            {formData.status === 'Logged' && !['Esquí de travesía', 'Esquí alpino', 'Andar', 'Bicicleta'].includes(formData.type) && (
              <div className="flex flex-col gap-1.5">
                <label className="text-[10px] uppercase tracking-[0.15em] font-extrabold text-on-surface-variant/70 ml-1">{t('sent')}</label>
                <select 
                  name="sent" 
                  value={formData.sent} 
                  onChange={handleChange} 
                  className="bg-surface-container-lowest border-none rounded-xl px-3.5 py-2.5 text-xs sm:text-sm font-bold text-primary focus:ring-2 focus:ring-[#1a4a8e]/20 uppercase shadow-sm"
                >
                  <option value="-">-</option>
                  <option value="redpoint">redpoint</option>
                  <option value="flash">flash</option>
                  <option value="onsight">onsight</option>
                </select>
              </div>
            )}
          </div>

          {['Multilargo', 'Clásica', 'Alpinismo', 'Artificial', 'Hielo', 'Dry tooling', 'Mixto'].includes(formData.type) && (
            <div className="grid grid-cols-2 gap-3.5 pt-1">
              <div className="flex flex-col gap-1.5">
                <label className="text-[10px] uppercase tracking-[0.15em] font-extrabold text-on-surface-variant/70 ml-1">{t('pitches')}</label>
                <input 
                  name="pitches" 
                  value={formData.pitches} 
                  onChange={handleChange} 
                  inputMode="numeric" 
                  className="bg-surface-container-lowest border-none rounded-xl px-4 py-2.5 text-sm font-bold text-on-surface focus:ring-2 focus:ring-[#1a4a8e]/20 transition-all shadow-sm" 
                  placeholder={t('pitchesPlaceholder')} 
                  type="number" 
                  min="1"
                />
              </div>
              {formData.status === 'Logged' && (
                <div className="flex flex-col gap-1.5">
                  <label className="text-[10px] uppercase tracking-[0.15em] font-extrabold text-on-surface-variant/70 ml-1">{t('pitchesLed')}</label>
                  <input 
                    name="pitchesLed" 
                    value={formData.pitchesLed} 
                    onChange={handleChange} 
                    disabled={formData.pitches === '1'}
                    className={`bg-surface-container-lowest border-none rounded-xl px-4 py-2.5 text-sm font-bold text-on-surface focus:ring-2 focus:ring-[#1a4a8e]/20 transition-all shadow-sm ${formData.pitches === '1' ? 'opacity-50 cursor-not-allowed' : ''}`} 
                    placeholder={t('pitchesLedPlaceholder')} 
                    type="text"
                  />
                </div>
              )}
            </div>
          )}

          {formData.status === 'Planned' && (
            <div className="flex flex-col gap-1.5 pt-1">
              <label className="text-[10px] uppercase tracking-[0.15em] font-extrabold text-on-surface-variant/70 ml-1">{t('referenceUrl')}</label>
              <input 
                name="referenceUrl" 
                value={formData.referenceUrl || ''} 
                onChange={handleChange} 
                className="w-full bg-surface-container-lowest border-none rounded-xl px-4 py-2.5 text-sm text-on-surface focus:ring-2 focus:ring-[#1a4a8e]/20 transition-all shadow-sm" 
                placeholder="https://..." 
                type="text"
              />
            </div>
          )}
        </section>

        {/* 3. UBICACIÓN */}
        <section className="alpine-panel p-4 sm:p-6 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-outline-variant/10 pb-3">
            <div className="flex items-center gap-3">
              <div className="w-9 h-9 rounded-xl bg-surface-container-lowest flex items-center justify-center shadow-sm text-primary">
                <span className="material-symbols-outlined text-lg">location_on</span>
              </div>
              <h3 className="font-extrabold text-lg text-primary tracking-tight leading-tight">
                {t('location')}
              </h3>
            </div>

            <div className="flex items-center gap-2 flex-wrap ml-auto">
              {formData.lat !== null && formData.lng !== null && (
                <span className="text-[11px] font-semibold text-on-surface-variant/80 flex items-center gap-1 bg-surface-container-lowest px-2 py-1 rounded-lg">
                  <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 inline-block"></span>
                  {formData.lat.toFixed(4)}, {formData.lng.toFixed(4)}
                </span>
              )}
              {formData.locationOrigin === 'photo_exif' && (
                <span 
                  className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-primary/10 text-primary border border-primary/20"
                  title={language === 'es' ? 'Ubicación obtenida de la foto' : 'Location obtained from photo'}
                >
                  <span className="material-symbols-outlined text-[12px]">photo_camera</span>
                  <span>{language === 'es' ? 'Foto EXIF' : 'Photo EXIF'}</span>
                </span>
              )}
              {formData.lat !== null && formData.lng !== null && (
                <button
                  type="button"
                  onClick={() => {
                    setFormData(prev => ({
                      ...prev,
                      lat: null,
                      lng: null,
                      locationOrigin: '',
                      isManualLocation: false
                    }));
                    setTempMapPosition(null);
                  }}
                  className="flex items-center gap-1 bg-surface-container-highest hover:bg-error/10 text-on-surface-variant hover:text-error px-2.5 py-1.5 rounded-lg text-xs font-bold transition-colors"
                  title={language === 'es' ? 'Quitar coordenadas' : 'Clear coordinates'}
                >
                  <span className="material-symbols-outlined text-sm">location_off</span>
                  <span className="hidden sm:inline">{language === 'es' ? 'Quitar coords' : 'Clear coords'}</span>
                </button>
              )}
              <button
                type="button"
                onClick={handleAutocomplete}
                disabled={isSearchingLocation || (!formData.sector && !formData.area && !formData.town && !formData.range && !formData.country)}
                className="flex items-center gap-1 bg-surface-container-highest hover:bg-surface-container-highest/80 text-primary px-2.5 py-1.5 rounded-lg text-xs font-bold transition-colors disabled:opacity-40 cursor-pointer"
                title={language === 'es' ? 'Buscar coordenadas automáticamente' : 'Auto-locate coordinates'}
              >
                <span className={`material-symbols-outlined text-sm ${isSearchingLocation ? 'animate-spin' : ''}`}>
                  {searchStatus === 'found' ? 'check_circle' : searchStatus === 'not_found' ? 'error' : 'magic_button'}
                </span>
                <span>
                  {searchStatus === 'found' ? (language === 'es' ? 'Encontrado' : 'Found') : (language === 'es' ? 'Autolocalizar' : 'Auto-locate')}
                </span>
              </button>
              {['Bicicleta', 'Esquí alpino', 'Esquí de travesía', 'Andar', 'Alpinismo', 'Otro'].includes(formData.type) && (
                <select
                  value={gpxStorageMode}
                  onChange={(e) => setGpxStorageMode(e.target.value as 'precision' | 'balanced' | 'storage')}
                  className="max-w-[140px] bg-surface-container-highest text-primary rounded-lg px-2 py-1.5 text-[11px] font-bold border-none"
                  title={language === 'es' ? 'Calidad del track GPX' : 'GPX track quality'}
                >
                  <option value="precision">{language === 'es' ? 'GPX: precisión' : 'GPX: precision'}</option>
                  <option value="balanced">{language === 'es' ? 'GPX: equilibrado' : 'GPX: balanced'}</option>
                  <option value="storage">{language === 'es' ? 'GPX: ahorro' : 'GPX: storage saving'}</option>
                </select>
              )}
              {['Bicicleta', 'Esquí alpino', 'Esquí de travesía', 'Andar', 'Alpinismo', 'Otro'].includes(formData.type) && (
                <label 
                  className="flex items-center gap-1 bg-surface-container-highest hover:bg-surface-container-highest/80 text-primary px-2.5 py-1.5 rounded-lg text-xs font-bold transition-colors cursor-pointer"
                  title="GPX"
                >
                  <span className="material-symbols-outlined text-sm">route</span>
                  <span>GPX</span>
                  <input type="file" accept=".gpx" className="hidden" onChange={handleGpxUpload} />
                </label>
              )}
              <button 
                type="button" 
                onClick={() => {
                  setTempMapPosition(formData.lat && formData.lng ? [formData.lat, formData.lng] : null);
                  setShowMapModal(true);
                }}
                className="flex items-center gap-1 bg-surface-container-highest hover:bg-surface-container-highest/80 text-primary px-2.5 py-1.5 rounded-lg text-xs font-bold transition-colors cursor-pointer"
                title={t('selectOnMap')}
              >
                <span className="material-symbols-outlined text-sm">map</span>
                <span>{t('selectOnMap')}</span>
              </button>
            </div>
          </div>

          {photoGpsNotice && (
            <motion.div 
              initial={{ opacity: 0, y: -6 }} 
              animate={{ opacity: 1, y: 0 }} 
              exit={{ opacity: 0, y: -6 }}
              className="flex items-center justify-between gap-2 p-3 bg-primary/10 border border-primary/20 rounded-2xl text-xs text-primary"
            >
              <div className="flex items-center gap-2">
                <span className="material-symbols-outlined text-base">photo_camera</span>
                <span className="font-bold">{photoGpsNotice}</span>
              </div>
              <button 
                type="button" 
                onClick={() => setPhotoGpsNotice(null)} 
                className="text-primary hover:opacity-70"
              >
                <span className="material-symbols-outlined text-sm">close</span>
              </button>
            </motion.div>
          )}

          {formData.routeConsentRequired && (
            <div className="flex items-start gap-2.5 p-3.5 bg-amber-500/10 border border-amber-500/20 rounded-2xl text-xs text-amber-800 dark:text-amber-300">
              <span className="material-symbols-outlined text-lg text-amber-600 shrink-0 mt-0.5">warning</span>
              <div className="flex-1 text-xs leading-relaxed">
                <p className="font-extrabold mb-0.5">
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
                  className="mt-2 text-xs font-black text-amber-700 dark:text-amber-300 underline flex items-center gap-1 cursor-pointer"
                >
                  <span className="material-symbols-outlined text-sm">settings</span>
                  {language === 'es' ? "Abrir Ajustes de Health Connect" : "Open Health Connect Settings"}
                </button>
              </div>
            </div>
          )}

          {formData.gpxTrack && formData.gpxTrack.length > 0 && (
            <div className="bg-primary/10 text-primary py-2 px-3.5 rounded-xl text-xs font-bold flex items-center gap-2">
              <span className="material-symbols-outlined text-base">route</span>
              <div className="flex flex-wrap items-center gap-2 flex-1 min-w-0">
                <span>{t('trackLoaded') || 'Ruta GPX cargada'} ({formData.gpxTrack.length} pts)</span>
                {gpxPreview && (
                  <span className="text-[11px] font-semibold opacity-80">
                    {gpxPreview.distanceKm} km · +{gpxPreview.elevationGainM || gpxPreview.elevationM}m · {gpxPreview.speedKmh} km/h
                  </span>
                )}
              </div>
              <button 
                type="button" 
                onClick={() => {
                  removedGpxForEdit.current = editId;
                  setFormData(prev => ({ ...prev, gpxTrack: null }));
                }}
                className="ml-auto text-error flex items-center hover:opacity-75"
                title={language === 'es' ? 'Quitar track' : 'Remove track'}
              >
                <span className="material-symbols-outlined text-base">close</span>
              </button>
            </div>
          )}

          {/* Sector */}
          <div className="flex flex-col gap-1.5">
            <label className="text-[10px] uppercase tracking-[0.15em] font-extrabold text-on-surface-variant/70 ml-1">{t('sector')}</label>
            <input 
              name="sector" 
              value={formData.sector} 
              onChange={handleChange} 
              className="bg-surface-container-lowest border-none rounded-xl px-4 py-2.5 text-sm font-bold text-on-surface focus:ring-2 focus:ring-[#1a4a8e]/20 transition-all shadow-sm w-full" 
              placeholder={t('sectorPlaceholder')} 
              type="text"
              autoComplete="off"
            />
            {renderSimilarityWarning('sector')}
          </div>

          {/* Zona, Pueblo, Municipio, País */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5 sm:gap-4">
            <div className="flex flex-col gap-1.5">
              <div className="h-4 flex items-center ml-1">
                <label className="text-[10px] uppercase tracking-[0.15em] font-extrabold text-on-surface-variant/70">{t('areaLabel')}</label>
              </div>
              <input 
                name="area" 
                value={formData.area} 
                onChange={handleChange} 
                className="bg-surface-container-lowest border-none rounded-xl px-3.5 py-2.5 text-xs sm:text-sm font-bold text-on-surface focus:ring-2 focus:ring-[#1a4a8e]/20 transition-all shadow-2xs w-full" 
                placeholder={t('areaPlaceholder')} 
                type="text"
                autoComplete="off"
              />
              {renderSimilarityWarning('area')}
            </div>
            <div className="flex flex-col gap-1.5">
              <div className="h-4 flex items-center ml-1">
                <label className="text-[10px] uppercase tracking-[0.15em] font-extrabold text-on-surface-variant/70">{t('town')}</label>
              </div>
              <input 
                name="town" 
                value={formData.town} 
                onChange={handleChange} 
                className="bg-surface-container-lowest border-none rounded-xl px-3.5 py-2.5 text-xs sm:text-sm font-bold text-on-surface focus:ring-2 focus:ring-[#1a4a8e]/20 transition-all shadow-2xs w-full" 
                placeholder={t('townPlaceholder')} 
                type="text"
                autoComplete="off"
              />
              {renderSimilarityWarning('town')}
            </div>

            <div className="flex flex-col gap-1.5">
              <div className="h-4 flex items-center ml-1">
                <label className="text-[10px] uppercase tracking-[0.15em] font-extrabold text-on-surface-variant/70">{t('range')}</label>
              </div>
              <input 
                name="range" 
                value={formData.range} 
                onChange={handleChange} 
                className="bg-surface-container-lowest border-none rounded-xl px-3.5 py-2.5 text-xs sm:text-sm font-bold text-on-surface focus:ring-2 focus:ring-[#1a4a8e]/20 transition-all shadow-2xs w-full" 
                placeholder={t('rangePlaceholder')} 
                type="text"
                autoComplete="off"
              />
              {renderSimilarityWarning('range')}
            </div>
            <div className="flex flex-col gap-1.5">
              <div className="h-4 flex items-center ml-1">
                <label className="text-[10px] uppercase tracking-[0.15em] font-extrabold text-on-surface-variant/70">{t('country')}</label>
              </div>
              <input 
                name="country" 
                value={formData.country} 
                onChange={handleChange} 
                className="bg-surface-container-lowest border-none rounded-xl px-3.5 py-2.5 text-xs sm:text-sm font-bold text-on-surface focus:ring-2 focus:ring-[#1a4a8e]/20 transition-all shadow-2xs w-full" 
                placeholder={t('countryPlaceholder')} 
                type="text"
                autoComplete="off"
              />
              {renderSimilarityWarning('country')}
            </div>
          </div>
        </section>

        <AnimatePresence>
          {showMapModal && (
            <>
              <motion.div 
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                className="fixed inset-0 z-[100] bg-black/60 backdrop-blur-sm"
                onClick={() => setShowMapModal(false)}
              />
              {/* Modal positioning container */}
              <div className="fixed inset-0 z-[101] flex items-stretch justify-center p-0 sm:items-center sm:p-4 pointer-events-none">
                <motion.div 
                  initial={{ scale: 0.95, opacity: 0 }}
                  animate={{ scale: 1, opacity: 1 }}
                  exit={{ scale: 0.95, opacity: 0 }}
                  className="bg-surface sm:rounded-3xl overflow-hidden shadow-2xl border border-outline-variant/10 w-full max-w-2xl h-[100dvh] sm:h-[min(760px,calc(100dvh-2rem))] flex flex-col pointer-events-auto"
                >
                <div className="px-5 py-4 border-b border-outline-variant/10 flex justify-between items-center bg-surface-container-lowest gap-3">
                  <h3 className="font-bold text-lg text-on-surface">{t('selectLocation')}</h3>
                  <button 
                    type="button"
                    onClick={() => setShowMapModal(false)}
                    aria-label="Cerrar"
                    className="w-10 h-10 rounded-full bg-surface-container-high/80 hover:bg-surface-container-highest text-on-surface-variant hover:text-on-surface flex items-center justify-center transition-colors active:scale-95 shrink-0 cursor-pointer"
                  >
                    <span className="material-symbols-outlined text-[20px] leading-none">close</span>
                  </button>
                </div>
                <div className="flex-1 min-h-0 w-full relative">
                  <AnimatePresence>
                    {mapToast && (
                      <motion.div 
                        initial={{ opacity: 0, y: -10 }}
                        animate={{ opacity: 1, y: 0 }}
                        exit={{ opacity: 0, y: -10 }}
                        className="absolute top-3 left-3 right-14 z-[1000] bg-surface-container-lowest/95 backdrop-blur-md border border-amber-500/30 rounded-2xl p-3 shadow-xl flex items-start justify-between gap-2"
                      >
                        <div className="flex items-start gap-2 min-w-0">
                          <span className="material-symbols-outlined text-amber-500 text-lg shrink-0 mt-0.5">warning</span>
                          <p className="text-xs font-bold text-on-surface leading-tight">{mapToast}</p>
                        </div>
                        <button 
                          onClick={() => setMapToast(null)} 
                          className="text-on-surface-variant hover:text-on-surface p-0.5 rounded-lg shrink-0"
                        >
                          <span className="material-symbols-outlined text-sm">close</span>
                        </button>
                      </motion.div>
                    )}
                  </AnimatePresence>
                  <MapContainer 
                    center={tempMapPosition || [40.4168, -3.7038]} 
                    zoom={tempMapPosition ? 12 : 5} 
                    style={{ height: '100%', width: '100%' }}
                  >
                    <SharedBaseLayersControl activeLayer={activeLayer} onSelectLayer={setActiveLayer} />
                    <LocateControl 
                      onError={(msg) => setMapToast(msg)}
                      onLocationFound={async (lat, lng, detectedProps) => {
                      setTempMapPosition([lat, lng]);
                      if (detectedProps) {
                        setTempLocationProps(detectedProps);
                      } else {
                        try {
                          const geoResult = await reverseGeocodeCoords(lat, lng);
                          if (geoResult) {
                            setTempLocationProps({
                              city: geoResult.town,
                              town: geoResult.town,
                              mountain_range: geoResult.range,
                              state: geoResult.range,
                              country: geoResult.country
                            });
                          }
                        } catch (e) {
                          console.warn("Reverse geocode on locate control failed:", e);
                        }
                      }
                    }} />
                    <MapSearch setPosition={setTempMapPosition} onLocationFound={setTempLocationProps} />
                    <LocationPicker 
                      position={tempMapPosition} 
                      setPosition={setTempMapPosition} 
                      onLocationFound={setTempLocationProps}
                    />
                    {formData.gpxTrack && formData.gpxTrack.length > 0 && (
                      <Polyline 
                        positions={formData.gpxTrack.map((p: any) => [p.lat, p.lng])} 
                        color="#0062d1" 
                        weight={4} 
                        opacity={0.8}
                      />
                    )}
                  </MapContainer>
                </div>
                <div className="p-4 pb-[calc(1rem+env(safe-area-inset-bottom))] bg-surface-container-lowest flex flex-col sm:flex-row justify-between items-center gap-4">
                  <div className="flex-1 min-w-0 w-full">
                    {tempLocationProps && (
                      <div className="text-xs text-on-surface-variant/80 bg-surface-container px-3 py-2 rounded-xl border border-outline-variant/10">
                        <span className="font-bold text-primary block mb-0.5">{t('detectedLocation')}</span>
                        <span className="truncate block">
                          {[tempLocationProps.city || tempLocationProps.town || tempLocationProps.village || tempLocationProps.hamlet, tempLocationProps.state || tempLocationProps.region, tempLocationProps.country].filter(Boolean).join(', ')}
                        </span>
                      </div>
                    )}
                  </div>
                  <div className="flex gap-3 shrink-0">
                    <button 
                      type="button"
                      onClick={() => {
                        triggerSelection();
                        setShowMapModal(false);
                      }}
                      className="min-h-12 flex-1 sm:flex-none px-5 py-2.5 rounded-xl text-sm font-bold text-on-surface-variant hover:bg-surface-container transition-colors"
                    >
                      {t('cancel')}
                    </button>
                    <button 
                      type="button"
                      onClick={() => {
                        triggerNotification('success');
                        if (tempMapPosition) {
                          hasUserEditedFieldsRef.current.add('lat');
                          hasUserEditedFieldsRef.current.add('lng');
                          setFormData(prev => {
                            const town = tempLocationProps?.city || tempLocationProps?.town || tempLocationProps?.village || tempLocationProps?.hamlet;
                            const range = tempLocationProps?.mountain_range || tempLocationProps?.state || tempLocationProps?.region || tempLocationProps?.county;
                            
                            return { 
                              ...prev, 
                              lat: tempMapPosition[0], 
                              lng: tempMapPosition[1],
                              isManualLocation: true,
                              locationOrigin: 'manual',
                              country: tempLocationProps?.country || prev.country,
                              town: town || prev.town,
                              range: range || prev.range
                            };
                          });
                        }
                        setShowMapModal(false);
                      }}
                      className="min-h-12 flex-1 sm:flex-none px-5 py-2.5 rounded-xl text-sm font-bold bg-primary text-on-primary hover:bg-primary/90 transition-colors shadow-sm"
                    >
                      {t('confirm')}
                    </button>
                  </div>
                </div>
                </motion.div>
              </div>
            </>
          )}
        </AnimatePresence>

        {/* 4. RENDIMIENTO */}
        <section className="alpine-panel p-4 sm:p-6 space-y-4">
          <div className="flex items-center gap-3 border-b border-outline-variant/10 pb-3">
            <div className="w-9 h-9 rounded-xl bg-surface-container-lowest flex items-center justify-center shadow-sm text-primary">
              <span className="material-symbols-outlined text-lg">monitoring</span>
            </div>
            <h3 className="font-extrabold text-lg text-primary tracking-tight leading-tight">
              {t('performance')}
            </h3>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5 sm:gap-4">
            <div className="flex flex-col gap-1.5">
              <div className="h-4 flex items-center ml-1">
                <label className="text-[10px] uppercase tracking-[0.15em] font-extrabold text-on-surface-variant/70">{t('elevationGain')}</label>
              </div>
              <div className="relative">
                <input name="elevationGainM" value={formData.elevationGainM} onChange={handleChange} inputMode="numeric" className="w-full bg-surface-container-lowest border-none rounded-xl px-3.5 py-2.5 text-xs sm:text-sm font-bold text-on-surface focus:ring-2 focus:ring-[#1a4a8e]/20 transition-all shadow-2xs pr-8" placeholder="0" type="number"/>
                <span className="absolute right-3.5 top-2.5 sm:top-3 text-[10px] font-black text-outline/40">M</span>
              </div>
            </div>
            {!isClimbingOrVerticalType(formData.type) && (
              <div className="flex flex-col gap-1.5">
                <div className="h-4 flex items-center ml-1">
                  <label className="text-[10px] uppercase tracking-[0.15em] font-extrabold text-on-surface-variant/70">{t('distance')}</label>
                </div>
                <div className="relative">
                  <input name="distanceKm" value={formData.distanceKm} onChange={handleChange} inputMode="decimal" className="w-full bg-surface-container-lowest border-none rounded-xl px-3.5 py-2.5 text-xs sm:text-sm font-bold text-on-surface focus:ring-2 focus:ring-[#1a4a8e]/20 transition-all shadow-2xs pr-10" placeholder="0.0" step="0.1" type="number"/>
                  <span className="absolute right-3.5 top-2.5 sm:top-3 text-[10px] font-black text-outline/40">KM</span>
                </div>
              </div>
            )}
            {!isClimbingOrVerticalType(formData.type) && (normalizeActivityType(formData.type) === 'Bicicleta' || formData.gpxTrack || formData.averageSpeedKmh) && (
              <div className="flex flex-col gap-1.5">
                <div className="h-4 flex items-center ml-1">
                  <label className="text-[10px] uppercase tracking-[0.15em] font-extrabold text-on-surface-variant/70">{t('averageSpeed')}</label>
                </div>
                <div className="relative">
                  <input name="averageSpeedKmh" value={formData.averageSpeedKmh} onChange={handleChange} inputMode="decimal" className="w-full bg-surface-container-lowest border-none rounded-xl px-3.5 py-2.5 text-xs sm:text-sm font-bold text-on-surface focus:ring-2 focus:ring-[#1a4a8e]/20 transition-all shadow-2xs pr-12" placeholder="0.0" step="0.1" type="number"/>
                  <span className="absolute right-3.5 top-2.5 sm:top-3 text-[10px] font-black text-outline/40">KM/H</span>
                </div>
              </div>
            )}
          </div>
        </section>

        {/* 5. FOTOS */}
        <section className="alpine-panel p-4 sm:p-6 space-y-4">
          <div className="flex items-center gap-3 border-b border-outline-variant/10 pb-3">
            <div className="w-9 h-9 rounded-xl bg-surface-container-lowest flex items-center justify-center shadow-sm text-primary">
              <span className="material-symbols-outlined text-lg">photo_camera</span>
            </div>
            <h3 className="font-extrabold text-lg text-primary tracking-tight leading-tight">
              {language === 'es' ? 'Fotos' : language === 'fr' ? 'Photos' : 'Photos'}
            </h3>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            {/* Foto de actividad */}
            <div>
              <div className="h-4 flex items-center ml-1 mb-1.5">
                <label className="text-[10px] uppercase tracking-[0.15em] font-extrabold text-on-surface-variant/70">
                  {language === 'es' ? 'Foto de la actividad' : 'Activity Photo'}
                </label>
              </div>
              <input 
                ref={fileInputRef} 
                type="file" 
                accept="image/*" 
                className="hidden" 
                onChange={handleImageUpload} 
              />
              {formData.imageUrl ? (
                <div className="relative rounded-xl overflow-hidden border border-outline-variant/20 bg-surface-container-lowest">
                  <img 
                    src={formData.imageUrl} 
                    alt="Foto actividad" 
                    className="w-full h-36 object-cover" 
                  />
                  <div className="absolute top-2 right-2 flex gap-1.5">
                    <button
                      type="button"
                      onClick={() => fileInputRef.current?.click()}
                      className="bg-black/60 hover:bg-black/80 text-white p-1.5 rounded-lg text-xs font-bold backdrop-blur-xs transition-colors flex items-center"
                      title={language === 'es' ? 'Cambiar foto' : 'Change photo'}
                    >
                      <span className="material-symbols-outlined text-sm">edit</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setFormData(prev => ({ ...prev, imageUrl: '' }))}
                      className="bg-black/60 hover:bg-error text-white p-1.5 rounded-lg text-xs font-bold backdrop-blur-xs transition-colors flex items-center"
                      title={language === 'es' ? 'Eliminar foto' : 'Delete photo'}
                    >
                      <span className="material-symbols-outlined text-sm">delete</span>
                    </button>
                  </div>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="w-full flex items-center justify-center gap-2 p-4 rounded-xl border-2 border-dashed border-outline-variant/30 hover:border-primary/50 bg-surface-container-lowest text-on-surface-variant hover:text-primary transition-colors cursor-pointer text-xs font-bold"
                >
                  <span className="material-symbols-outlined text-lg">add_a_photo</span>
                  <span>{language === 'es' ? 'Añadir foto' : 'Add photo'}</span>
                </button>
              )}
            </div>

            {/* Croquis / Topo */}
            <div>
              <div className="h-4 flex items-center ml-1 mb-1.5">
                <label className="text-[10px] uppercase tracking-[0.15em] font-extrabold text-on-surface-variant/70">
                  {language === 'es' ? 'Croquis / Topo' : 'Route topo / sketch'}
                </label>
              </div>
              <input 
                ref={croquisInputRef} 
                type="file" 
                accept="image/*" 
                className="hidden" 
                onChange={handleCroquisUpload} 
              />
              {formData.croquisUrl ? (
                <div className="relative rounded-xl overflow-hidden border border-outline-variant/20 bg-surface-container-lowest">
                  <img 
                    src={formData.croquisUrl} 
                    alt="Croquis / Topo" 
                    className="w-full h-36 object-contain bg-surface-container-highest" 
                  />
                  <div className="absolute top-2 right-2 flex gap-1.5">
                    <button
                      type="button"
                      onClick={() => croquisInputRef.current?.click()}
                      className="bg-black/60 hover:bg-black/80 text-white p-1.5 rounded-lg text-xs font-bold backdrop-blur-xs transition-colors flex items-center"
                      title={language === 'es' ? 'Cambiar croquis' : 'Change sketch'}
                    >
                      <span className="material-symbols-outlined text-sm">edit</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setFormData(prev => ({ ...prev, croquisUrl: '' }))}
                      className="bg-black/60 hover:bg-error text-white p-1.5 rounded-lg text-xs font-bold backdrop-blur-xs transition-colors flex items-center"
                      title={language === 'es' ? 'Eliminar croquis' : 'Delete sketch'}
                    >
                      <span className="material-symbols-outlined text-sm">delete</span>
                    </button>
                  </div>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => croquisInputRef.current?.click()}
                  className="w-full flex items-center justify-center gap-2 p-4 rounded-xl border-2 border-dashed border-outline-variant/30 hover:border-primary/50 bg-surface-container-lowest text-on-surface-variant hover:text-primary transition-colors cursor-pointer text-xs font-bold"
                >
                  <span className="material-symbols-outlined text-lg">draw</span>
                  <span>{language === 'es' ? 'Añadir croquis / topo' : 'Add sketch / topo'}</span>
                </button>
              )}
            </div>
          </div>
        </section>

        {/* 6. COMENTARIO */}
        <section className="alpine-panel p-4 sm:p-6 space-y-4">
          <div className="flex items-center gap-3 border-b border-outline-variant/10 pb-3">
            <div className="w-9 h-9 rounded-xl bg-surface-container-lowest flex items-center justify-center shadow-sm text-primary">
              <span className="material-symbols-outlined text-lg">chat</span>
            </div>
            <h3 className="font-extrabold text-lg text-primary tracking-tight leading-tight">
              {t('comment')}
            </h3>
          </div>

          <div className="flex flex-col gap-1.5">
            <textarea 
              name="comment" 
              aria-label={t('comment')}
              value={formData.comment} 
              onChange={handleChange} 
              className="w-full bg-surface-container-lowest border-none rounded-xl p-3.5 text-xs sm:text-sm font-medium text-on-surface focus:ring-2 focus:ring-primary/20 transition-all shadow-2xs" 
              placeholder={t('commentPlaceholder')} 
              rows={3}
            />
          </div>

          <ClimbingStyleSelector
            comment={formData.comment}
            selectedStyleIds={formData.climbingStyles}
            onChange={(newIds) => setFormData(prev => ({ ...prev, climbingStyles: newIds }))}
            language={language}
          />
        </section>

        <div className="pt-2 pb-4">
          <button
            type="submit"
            disabled={loading}
            onClick={() => triggerImpact('medium')}
            className="w-full min-h-[52px] py-3.5 px-6 rounded-2xl bg-primary text-on-primary font-headline font-black text-sm sm:text-base uppercase tracking-wider shadow-md hover:opacity-95 active:scale-[0.99] disabled:opacity-60 transition-all flex items-center justify-center gap-2 cursor-pointer"
          >
            <span className={`material-symbols-outlined text-[20px] ${loading ? 'animate-spin' : ''}`}>
              {loading ? 'progress_activity' : 'save'}
            </span>
            <span>
              {loading
                ? t('saving')
                : editId
                ? (language === 'es' ? 'Guardar cambios' : language === 'fr' ? 'Enregistrer les modifications' : 'Save changes')
                : t('saveActivity')}
            </span>
          </button>
        </div>
      </form>

      <AnimatePresence>
        {imageToCrop && (
          <motion.div 
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-[200] flex flex-col bg-black"
          >
            <div className="flex-1 relative">
              <Cropper
                image={imageToCrop}
                crop={crop}
                zoom={zoom}
                rotation={rotation}
                aspect={cropAspect}
                onCropChange={setCrop}
                onCropComplete={onCropComplete}
                onZoomChange={setZoom}
                onRotationChange={setRotation}
              />
            </div>
            
            <div className="p-4 bg-surface text-on-surface flex flex-col gap-4 pb-8">
              <div className="flex gap-2 overflow-x-auto custom-scrollbar pb-2">
                {[
                  { label: t('fullPhoto'), value: originalAspect },
                  { label: "16:9", value: 16/9 },
                  { label: "4:3", value: 4/3 },
                  { label: "1:1", value: 1 },
                  { label: "3:4", value: 3/4 },
                  { label: "9:16", value: 9/16 },
                ].map((aspect, idx) => {
                  const isFullPhoto = aspect.label === t('fullPhoto');
                  const isActive = isFullPhoto
                    ? (cropAspect === undefined || (originalAspect !== undefined && cropAspect !== undefined && Math.abs(cropAspect - originalAspect) < 0.01))
                    : (cropAspect !== undefined && aspect.value !== undefined && Math.abs(cropAspect - aspect.value) < 0.01);
                  return (
                    <button
                      key={idx}
                      type="button"
                      onClick={() => setCropAspect(isFullPhoto ? originalAspect : aspect.value)}
                      className={`px-4 py-1.5 rounded-full whitespace-nowrap text-sm font-bold transition-colors ${isActive ? 'bg-primary text-white' : 'bg-surface-container-high hover:bg-surface-container-highest text-on-surface'}`}
                    >
                      {aspect.label}
                    </button>
                  );
                })}
              </div>
              
              <div className="flex items-center gap-4">
                <span className="material-symbols-outlined">zoom_in</span>
                <input
                  type="range"
                  value={zoom}
                  min={1}
                  max={3}
                  step={0.1}
                  aria-labelledby="Zoom"
                  onChange={(e) => setZoom(Number(e.target.value))}
                  className="w-full flex-1"
                />
              </div>
              <div className="flex items-center gap-4">
                <span className="material-symbols-outlined">rotate_right</span>
                <input
                  type="range"
                  value={rotation}
                  min={0}
                  max={360}
                  step={1}
                  aria-labelledby="Rotation"
                  onChange={(e) => setRotation(Number(e.target.value))}
                  className="w-full flex-1"
                />
              </div>
              <div className="flex gap-4">
                <button
                  type="button"
                  onClick={cancelCrop}
                  className="flex-1 py-3 font-bold text-on-surface-variant bg-surface-container-high rounded-xl"
                >
                  {t('cancel')}
                </button>
                <button
                  type="button"
                  onClick={showCroppedImage}
                  className="flex-1 py-3 font-bold text-on-primary bg-primary rounded-xl"
                >
                  {t('confirm')}
                </button>
              </div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {previewModalUrl && (
        <div 
          className="fixed inset-0 z-[300] bg-black/85 backdrop-blur-sm flex items-center justify-center p-4 animate-in fade-in duration-200"
          onClick={() => setPreviewModalUrl(null)}
        >
          <button
            type="button"
            onClick={() => setPreviewModalUrl(null)}
            className="absolute top-[max(1rem,env(safe-area-inset-top,0px))] right-[max(1rem,env(safe-area-inset-right,0px))] sm:top-6 sm:right-6 w-11 h-11 bg-black/60 hover:bg-black/80 active:scale-95 text-white rounded-full flex items-center justify-center z-10 transition-colors cursor-pointer"
            aria-label="Cerrar"
          >
            <span className="material-symbols-outlined text-[20px] leading-none">close</span>
          </button>
          <div className="relative max-w-full max-h-[90dvh] flex items-center justify-center" onClick={(e) => e.stopPropagation()}>
            <SafeImage 
              src={previewModalUrl} 
              alt="Full preview" 
              className="max-w-full max-h-[88dvh] object-contain rounded-2xl shadow-2xl"
              showOfflineBadge={false}
            />
          </div>
        </div>
      )}

      {pendingGpsConfirmation && (
        <div className="fixed inset-0 z-[400] flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm animate-fadeIn" data-testid="gps-confirmation-modal">
          <div className="bg-surface-container-low rounded-3xl p-5 max-w-md w-full shadow-2xl border border-outline-variant/15 flex flex-col gap-4">
            <div className="flex items-center gap-3 text-primary">
              <div className="w-10 h-10 rounded-2xl bg-primary/10 flex items-center justify-center shrink-0">
                <span className="material-symbols-outlined text-2xl">add_location_alt</span>
              </div>
              <div>
                <h4 className="font-bold text-base text-on-surface">
                  {language === 'es' ? '¿Actualizar ubicación con la foto?' : 'Update location with photo?'}
                </h4>
                <p className="text-xs text-on-surface-variant">
                  {language === 'es' ? 'Coordenadas GPS detectadas en la foto' : 'GPS coordinates detected in photo'}
                </p>
              </div>
            </div>

            <p className="text-xs text-on-surface leading-relaxed">
              {language === 'es'
                ? `La foto contiene coordenadas GPS (${pendingGpsConfirmation.lat.toFixed(4)}, ${pendingGpsConfirmation.lng.toFixed(4)}). Ya tienes una ubicación definida. ¿Deseas reemplazarla por la ubicación de la foto?`
                : `The photo contains GPS coordinates (${pendingGpsConfirmation.lat.toFixed(4)}, ${pendingGpsConfirmation.lng.toFixed(4)}). You already have a location set. Do you want to overwrite it with the photo location?`}
            </p>

            <div className="flex items-center justify-end gap-3 mt-2">
              <button
                type="button"
                onClick={() => setPendingGpsConfirmation(null)}
                className="px-4 py-2 text-xs font-bold text-on-surface-variant hover:bg-surface-container rounded-xl transition-colors"
                data-testid="gps-keep-current-btn"
              >
                {language === 'es' ? 'Conservar actual' : 'Keep current'}
              </button>
              <button
                type="button"
                onClick={async () => {
                  const toApply = pendingGpsConfirmation;
                  setPendingGpsConfirmation(null);
                  await applyPhotoGpsData(toApply);
                }}
                className="px-4 py-2 text-xs font-bold bg-primary text-on-primary rounded-xl hover:opacity-90 transition-opacity shadow-sm"
                data-testid="gps-use-photo-btn"
              >
                {language === 'es' ? 'Usar ubicación de la foto' : 'Use photo location'}
              </button>
            </div>
          </div>
        </div>
      )}
    </motion.div>
  );
}
