import { useState, useEffect, useMemo, useCallback, useRef, FormEvent } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { format, parseISO } from 'date-fns';
import { useActivities } from '../contexts/ActivitiesContext';
import { useLanguage } from '../contexts/LanguageContext';
import { normalizeActivityType, getTranslatedType, getActivityColor, normalizeSearchString, activityMatchesSearch, findBestHistoricalLocationMatch } from '../utils/activityUtils';
import { isValidSent } from '../constants/activityTypes';
import { triggerImpact, triggerSelection, triggerNotification, triggerPopupOpen, triggerPopupClose } from '../utils/haptics';
import { MapContainer, Marker, useMap } from 'react-leaflet';
import MarkerClusterGroup from 'react-leaflet-cluster';
import { Link, useSearchParams } from 'react-router-dom';
import { Capacitor } from '@capacitor/core';
import { useModalBackHandler } from '../hooks/useModalBackHandler';
import { doc, updateDoc } from 'firebase/firestore';
import { db } from '../firebase';
import { checkFirestoreQuotaError } from '../utils/firestoreError';
import { syncToGoogleSheets } from '../utils/googleSheetsSync';
import { SharedMapBounds, SharedLocateControl, SharedBaseLayersControl } from '../components/map/SharedMapControls';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';

const formatSafeDate = (dateVal: any, formatStr = 'dd/MM/yyyy') => {
  if (!dateVal) return '';
  try {
    const d = typeof dateVal === 'string' ? parseISO(dateVal) : new Date(dateVal);
    if (isNaN(d.getTime())) return '';
    return format(d, formatStr);
  } catch (error) {
    console.warn("Error formatting date", dateVal, error);
    return '';
  }
};

// Component to track and save map state
function MapStateTracker() {
  const map = useMap();
  
  useEffect(() => {
    const onMove = () => {
      const center = map.getCenter();
      const zoom = map.getZoom();
      sessionStorage.setItem('mapState', JSON.stringify({
        lat: center.lat,
        lng: center.lng,
        zoom: zoom
      }));
    };

    map.on('moveend', onMove);
    map.on('zoomend', onMove);
    
    return () => {
      map.off('moveend', onMove);
      map.off('zoomend', onMove);
    };
  }, [map]);
  
  return null;
}

interface SearchResultItem {
  id: string;
  category: 'sector' | 'zone' | 'route' | 'external';
  title: string;
  subtitle: string;
  badge: string;
  badgeColor: string;
  icon: string;
  lat: number;
  lng: number;
  zoom: number;
  score: number;
  hasCoords: boolean;
  actCount?: number;
  acts?: any[];
}

export default function MapPage() {
  const { activities: allActivities, settings } = useActivities();
  const { t, language } = useLanguage();
  const [searchParams, setSearchParams] = useSearchParams();
  
  const [statusFilter, setStatusFilter] = useState<'Logged' | 'Planned'>(() => {
    return (sessionStorage.getItem('mapStatusFilter') as 'Logged' | 'Planned') || 'Logged';
  });
  
  const [showUnmatchedOnly, setShowUnmatchedOnly] = useState<boolean>(() => {
    return sessionStorage.getItem('mapShowUnmatchedOnly') === 'true';
  });

  const isSmartPinAuditEnabled = useMemo(() => {
    return localStorage.getItem('smartPinAuditEnabled') === 'true';
  }, []);

  const [selectedTypes, setSelectedTypes] = useState<string[]>(() => {
    const saved = sessionStorage.getItem('mapSelectedTypes');
    return saved ? JSON.parse(saved) : [];
  });

  useEffect(() => {
    sessionStorage.setItem('mapStatusFilter', statusFilter);
  }, [statusFilter]);

  useEffect(() => {
    sessionStorage.setItem('mapShowUnmatchedOnly', showUnmatchedOnly ? 'true' : 'false');
  }, [showUnmatchedOnly]);

  useEffect(() => {
    sessionStorage.setItem('mapSelectedTypes', JSON.stringify(selectedTypes));
  }, [selectedTypes]);
  
  const [customTypes, setCustomTypes] = useState<{ id: string, name: string, color: string }[]>([]);

  // Cache rendered marker HTML strings by color/size/relocating state without sharing mutable L.DivIcon instances
  const singleHtmlCacheRef = useRef<Map<string, string>>(new Map());

  const createPieChartIcon = (acts: any[], size: number, isRelocating = false) => {
    const total = acts.length;
    const haloHtml = isRelocating ? `
      <div class="marker-relocating-halo">
        <div class="marker-relocating-halo-ping"></div>
        <div class="marker-relocating-halo-ring"></div>
      </div>
    ` : '';

    if (total === 1) {
      const color = getActivityColor(normalizeActivityType(acts[0].type), customTypes, settings?.customColors || {});
      const cacheKey = `${color}_${size}_${isRelocating ? 1 : 0}`;
      let html = singleHtmlCacheRef.current.get(cacheKey);
      if (!html) {
        html = `<div style="position: relative; width: ${size}px; height: ${size}px; display: flex; align-items: center; justify-content: center; cursor: ${isRelocating ? 'grab' : 'pointer'};">
                 ${haloHtml}
                 <div style="background-color: ${color}; width: ${size}px; height: ${size}px; border-radius: 50%; border: ${isRelocating ? '3px solid #ffffff' : '2px solid white'}; box-shadow: ${isRelocating ? '0 0 12px rgba(0,0,0,0.6)' : '0 2px 4px rgba(0,0,0,0.4)'};"></div>
               </div>`;
        singleHtmlCacheRef.current.set(cacheKey, html);
      }

      return L.divIcon({
        className: 'custom-leaflet-marker',
        html,
        iconSize: [size, size],
        iconAnchor: [size/2, size/2],
        popupAnchor: [0, -size/2],
        customActs: acts
      } as any);
    }

    const colorCounts: Record<string, number> = {};
    acts.forEach(act => {
      const type = normalizeActivityType(act.type);
      const color = getActivityColor(type, customTypes, settings?.customColors || {});
      colorCounts[color] = (colorCounts[color] || 0) + 1;
    });

    let gradientStops: string[] = [];
    let currentPercentage = 0;
    Object.entries(colorCounts).forEach(([color, count]) => {
      const percentage = (count / total) * 100;
      gradientStops.push(`${color} ${currentPercentage}% ${currentPercentage + percentage}%`);
      currentPercentage += percentage;
    });
    
    const gradient = `conic-gradient(${gradientStops.join(', ')})`;
    const innerSize = size - (size > 30 ? 8 : 6);

    return L.divIcon({
      className: 'custom-leaflet-marker',
      html: `<div style="position: relative; width: ${size}px; height: ${size}px; display: flex; align-items: center; justify-content: center; cursor: ${isRelocating ? 'grab' : 'pointer'};">
               ${haloHtml}
               <div style="width: ${size}px; height: ${size}px; border-radius: 50%; background: ${gradient}; display: flex; align-items: center; justify-content: center; box-shadow: ${isRelocating ? '0 0 14px rgba(0,0,0,0.6)' : '0 2px 5px rgba(0,0,0,0.4)'}; border: ${isRelocating ? '2px solid white' : 'none'};">
                 <div style="width: ${innerSize}px; height: ${innerSize}px; background: white; border-radius: 50%; display: flex; align-items: center; justify-content: center; font-size: ${size > 40 ? 14 : 11}px; font-weight: bold; color: #333;">
                   ${total}
                 </div>
               </div>
             </div>`,
      iconSize: [size, size],
      iconAnchor: [size/2, size/2],
      popupAnchor: [0, -size/2],
      customActs: acts
    } as any);
  };

  const createClusterCustomIcon = function (cluster: any) {
    const markers = cluster.getAllChildMarkers();
    const allActs: any[] = [];
    
    markers.forEach((m: any) => {
      if (m.options.icon && m.options.icon.options.customActs) {
        allActs.push(...m.options.icon.options.customActs);
      }
    });

    const total = allActs.length;
    const size = total > 100 ? 48 : total > 20 ? 40 : 32;
    return createPieChartIcon(allActs, size);
  };
  
  const [markerData, setMarkerData] = useState<Array<{lat: number, lng: number, locString: string, acts: any[], color: string, groupKey: string}>>([]);
  const [isGeocoding, setIsGeocoding] = useState(false);
  const [editingLocation, setEditingLocation] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [toast, setToast] = useState<{ message: string; type: 'success' | 'warning' | 'error' | 'info'; icon?: string } | null>(null);
  const toastTimeoutRef = useRef<NodeJS.Timeout | null>(null);

  const showToast = useCallback((message: string, type: 'success' | 'warning' | 'error' | 'info' = 'info', icon?: string) => {
    if (toastTimeoutRef.current) clearTimeout(toastTimeoutRef.current);
    setToast({ message, type, icon });
    if (type === 'success') triggerNotification('success');
    else if (type === 'error') triggerNotification('error');
    else if (type === 'warning') triggerNotification('warning');
    else triggerImpact('light');
    toastTimeoutRef.current = setTimeout(() => {
      setToast(null);
    }, 4500);
  }, []);

  const [selectedLocation, setSelectedLocation] = useState<any>(null);
  const [modalTransition, setModalTransition] = useState<any>({ type: 'spring', damping: 25, stiffness: 200 });

  const openLocationWithSpring = useCallback((lat: number, lng: number, type: string) => {
    triggerPopupOpen();
    setModalTransition({ type: 'spring', damping: 25, stiffness: 200 });
    setSearchParams({ lat: lat.toString(), lng: lng.toString(), type }, { preventScrollReset: true });
  }, [setSearchParams]);

  const closeLocationWithSpring = useCallback(() => {
    triggerPopupClose();
    setModalTransition({ type: 'spring', damping: 25, stiffness: 200 });
    setSearchParams({}, { replace: true, preventScrollReset: true });
  }, [setSearchParams]);

  // Set fast transition on popstate (back button / swipe back gesture)
  useEffect(() => {
    const handlePopState = () => {
      setModalTransition({ duration: 0.05 });
    };
    window.addEventListener('popstate', handlePopState);
    return () => window.removeEventListener('popstate', handlePopState);
  }, []);
  
  // Guarantee hardware/swipe back button closes location modal first (URL searchParams already manage history)
  useModalBackHandler(!!selectedLocation, closeLocationWithSpring, { id: 'map-location-modal', skipHistoryPush: true });

  // Sync selectedLocation state with URL search parameters (lat, lng)
  useEffect(() => {
    // Only synchronize state to URL if markerData has loaded to avoid clearing query params on mount
    if (markerData.length === 0) return;

    const latParam = searchParams.get('lat');
    const lngParam = searchParams.get('lng');
    const typeParam = searchParams.get('type');
    if (latParam && lngParam) {
      const lat = parseFloat(latParam);
      const lng = parseFloat(lngParam);
      if (!isNaN(lat) && !isNaN(lng)) {
        const found = markerData.find(m => {
          const latMatch = Math.abs(m.lat - lat) < 0.00005;
          const lngMatch = Math.abs(m.lng - lng) < 0.00005;
          if (!latMatch || !lngMatch) return false;
          if (typeParam) {
            const normalizedMType = m.groupKey.split('|TYPE:')[1];
            return normalizedMType === typeParam;
          }
          return true;
        });
        if (found) {
          if (!selectedLocation || Math.abs(selectedLocation.lat - found.lat) > 0.00005 || Math.abs(selectedLocation.lng - found.lng) > 0.00005) {
            setSelectedLocation(found);
          }
          return;
        }
      }
    }
    if (selectedLocation !== null) {
      setSelectedLocation(null);
    }
  }, [searchParams, markerData, selectedLocation]);
  
  // Load initial map state
  const initialMapState = useMemo(() => {
    const saved = sessionStorage.getItem('mapState');
    if (saved) return JSON.parse(saved);
    return { lat: 40.4168, lng: -3.7038, zoom: 5 };
  }, []);

  // Persist map layer selection
  const [activeLayer, setActiveLayer] = useState(() => localStorage.getItem('selectedMapLayer') || 'OpenStreetMap');

  useEffect(() => {
    localStorage.setItem('selectedMapLayer', activeLayer);
  }, [activeLayer]);

  const [shouldFitBounds, setShouldFitBounds] = useState(!sessionStorage.getItem('mapState'));

  useEffect(() => {
    if (settings?.customTypes) {
      const normalized = (settings.customTypes as any[]).map(ct => ({
        ...ct,
        name: normalizeActivityType(ct.name)
      }));
      setCustomTypes(normalized);
    }
  }, [settings]);

  // Audit activities to check if their existing coordinates match the auto-pinning ("magic button") logic
  const activityMismatchMap = useMemo(() => {
    const mismatchMap = new Map<string, boolean>();
    
    allActivities.forEach(a => {
      const loc = a.location;
      if (!loc || loc.lat == null || loc.lng == null) {
        mismatchMap.set(a.id, false);
        return;
      }
      const lat = parseFloat(loc.lat);
      const lng = parseFloat(loc.lng);
      if (isNaN(lat) || isNaN(lng)) {
        mismatchMap.set(a.id, false);
        return;
      }

      // Check against historical match (excluding this specific activity)
      const historicalMatch = findBestHistoricalLocationMatch(loc, allActivities, a.id);
      if (historicalMatch?.location?.lat != null && historicalMatch?.location?.lng != null) {
        const hLat = Number(historicalMatch.location.lat);
        const hLng = Number(historicalMatch.location.lng);
        if (!isNaN(hLat) && !isNaN(hLng)) {
          // Haversine / Euclidean distance check: ~500m discrepancy (0.005 deg)
          const dLat = Math.abs(lat - hLat);
          const dLng = Math.abs(lng - hLng);
          const isDeviated = (dLat > 0.005 || dLng > 0.005);
          mismatchMap.set(a.id, isDeviated);
          return;
        }
      }
      mismatchMap.set(a.id, false);
    });

    return mismatchMap;
  }, [allActivities]);

  const unmatchedActivitiesCount = useMemo(() => {
    return allActivities.filter(a => activityMismatchMap.get(a.id) === true).length;
  }, [allActivities, activityMismatchMap]);

  const filteredActivities = useMemo(() => {
    return allActivities.filter(a => {
      if (a.status !== statusFilter) return false;
      if (selectedTypes.length > 0 && !selectedTypes.includes(normalizeActivityType(a.type))) return false;
      if (isSmartPinAuditEnabled && showUnmatchedOnly && !activityMismatchMap.get(a.id)) return false;
      return true;
    });
  }, [allActivities, statusFilter, selectedTypes, showUnmatchedOnly, activityMismatchMap, isSmartPinAuditEnabled]);

  // Synchronously compute marker data from activities with explicit coordinates from Firestore
  useEffect(() => {
    const activitiesWithCoords: Array<{lat: number, lng: number, act: any, locString: string}> = [];
    
    filteredActivities.forEach(a => {
      if (a.location?.lat && a.location?.lng) {
        const lat = parseFloat(a.location.lat);
        const lng = parseFloat(a.location.lng);
        if (!isNaN(lat) && !isNaN(lng)) {
          const locString = `COORD:${lat},${lng}`;
          activitiesWithCoords.push({ lat, lng, act: a, locString });
        }
      }
    });

    const buildMarkerData = (items: typeof activitiesWithCoords) => {
      const grouped: Record<string, {lat: number, lng: number, locString: string, acts: any[], color: string, groupKey: string}> = {};
      
      items.forEach(item => {
        // Round to nearest 0.005 degrees (~500m) to group nearby points
        const rLat = Math.round(item.lat * 200) / 200;
        const rLng = Math.round(item.lng * 200) / 200;
        const type = normalizeActivityType(item.act.type);
        const groupKey = `${rLat},${rLng}|TYPE:${type}`;
        
        if (!grouped[groupKey]) {
          grouped[groupKey] = {
            lat: item.lat, // Use the exact lat/lng of the first item in the group
            lng: item.lng,
            locString: item.locString,
            acts: [],
            color: getActivityColor(type, customTypes, settings?.customColors || {}),
            groupKey
          };
        }
        grouped[groupKey].acts.push(item.act);
      });
      
      return Object.values(grouped);
    };

    setMarkerData(buildMarkerData(activitiesWithCoords));
    setIsGeocoding(false);
  }, [filteredActivities, customTypes, getActivityColor]);

  const handleDragEnd = async (e: any, locString: string, groupKey: string) => {
    const marker = e.target;
    const position = marker.getLatLng();
    
    // Update cache
    const geocodeCache = JSON.parse(localStorage.getItem('geocodeCache') || '{}');
    geocodeCache[locString] = { lat: position.lat, lng: position.lng };
    localStorage.setItem('geocodeCache', JSON.stringify(geocodeCache));
    
    // Update state
    setMarkerData(prev => prev.map(m => 
      m.groupKey === groupKey ? { ...m, lat: position.lat, lng: position.lng } : m
    ));

    // Update activities in Firestore
    const group = markerData.find(m => m.groupKey === groupKey);
    if (group && group.acts) {
      try {
        await Promise.all(group.acts.map(act => {
          const actRef = doc(db, 'activities', act.id);
          return updateDoc(actRef, {
            'location.lat': position.lat,
            'location.lng': position.lng
          });
        }));

        // Sync to Sheets
        const webhookUrl = localStorage.getItem('googleSheetsWebhookUrl');
        if (webhookUrl) {
          group.acts.forEach(act => {
            const syncData = {
              ...act,
              id: act.id,
              dataType: 'activity',
              location: {
                ...act.location,
                lat: position.lat,
                lng: position.lng
              }
            };
            syncToGoogleSheets(webhookUrl, syncData).catch(e => {
              console.warn("Failed to sync drag position to sheet for act:", act.id, e);
            });
          });
        }
      } catch (err) {
        console.error("Error updating activities location:", err);
        checkFirestoreQuotaError(err);
      }
    }
    
    setEditingLocation(null);
    triggerNotification('success');
    showToast(t('locationSaved'), 'success', 'check_circle');
  };

  const searchContainerRef = useRef<HTMLDivElement>(null);
  const [showSearchResults, setShowSearchResults] = useState(false);
  const [externalSearchResults, setExternalSearchResults] = useState<SearchResultItem[]>([]);
  const [isSearchingExternal, setIsSearchingExternal] = useState(false);

  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (searchContainerRef.current && !searchContainerRef.current.contains(e.target as Node)) {
        setShowSearchResults(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  // Extract sectors, zones, and routes index from all registered activities
  const searchIndex = useMemo(() => {
    type SectorIndexEntry = {
      name: string;
      area?: string;
      town?: string;
      country?: string;
      acts: any[];
      latSum: number;
      lngSum: number;
      coordsCount: number;
      firstValidLat?: number;
      firstValidLng?: number;
    };

    type ZoneIndexEntry = {
      name: string;
      town?: string;
      country?: string;
      acts: any[];
      latSum: number;
      lngSum: number;
      coordsCount: number;
      firstValidLat?: number;
      firstValidLng?: number;
    };

    type RouteItem = {
      id: string;
      name: string;
      type?: string;
      grade?: string;
      sector?: string;
      area?: string;
      town?: string;
      lat?: number;
      lng?: number;
      act: any;
    };

    if (!allActivities || allActivities.length === 0) {
      return {
        sectorsMap: {} as Record<string, SectorIndexEntry>,
        zonesMap: {} as Record<string, ZoneIndexEntry>,
        routesList: [] as RouteItem[]
      };
    }

    const sectorsMap: Record<string, SectorIndexEntry> = {};
    const zonesMap: Record<string, ZoneIndexEntry> = {};
    const routesMap = new Map<string, RouteItem>();

    allActivities.forEach(a => {
      const sectorRaw = a.location?.sector?.trim();
      const areaRaw = a.location?.area?.trim();
      const townRaw = a.location?.town?.trim();
      const rangeRaw = a.location?.range?.trim();
      const countryRaw = a.location?.country?.trim();

      let lat: number | undefined;
      let lng: number | undefined;
      if (a.location?.lat && a.location?.lng) {
        const parsedLat = parseFloat(a.location.lat);
        const parsedLng = parseFloat(a.location.lng);
        if (!isNaN(parsedLat) && !isNaN(parsedLng)) {
          lat = parsedLat;
          lng = parsedLng;
        }
      }

      // 1. Add to Routes / Vías Registradas (deduplicating repeated routes, keeping newest date)
      if (a.name && a.name.trim()) {
        const routeKey = `${normalizeSearchString(a.name)}|${normalizeSearchString(sectorRaw)}|${normalizeSearchString(areaRaw || townRaw)}`;
        const existing = routesMap.get(routeKey);
        const curDate = a.date ? new Date(a.date).getTime() : 0;
        const exDate = existing?.act?.date ? new Date(existing.act.date).getTime() : 0;

        if (!existing || curDate > exDate) {
          routesMap.set(routeKey, {
            id: a.id || String(Math.random()),
            name: a.name.trim(),
            type: a.type,
            grade: a.technical?.grade || a.grade || a.difficulty,
            sector: sectorRaw,
            area: areaRaw,
            town: townRaw,
            lat,
            lng,
            act: a
          });
        }
      }

      // 2. Add to Sectors
      if (sectorRaw) {
        const key = sectorRaw.toLowerCase();
        if (!sectorsMap[key]) {
          sectorsMap[key] = {
            name: sectorRaw,
            area: areaRaw,
            town: townRaw,
            country: countryRaw,
            acts: [],
            latSum: 0,
            lngSum: 0,
            coordsCount: 0
          };
        }
        sectorsMap[key].acts.push(a);
        if (areaRaw && !sectorsMap[key].area) sectorsMap[key].area = areaRaw;
        if (townRaw && !sectorsMap[key].town) sectorsMap[key].town = townRaw;
        if (lat !== undefined && lng !== undefined) {
          sectorsMap[key].latSum += lat;
          sectorsMap[key].lngSum += lng;
          sectorsMap[key].coordsCount += 1;
          if (sectorsMap[key].firstValidLat === undefined) {
            sectorsMap[key].firstValidLat = lat;
            sectorsMap[key].firstValidLng = lng;
          }
        }
      }

      // 3. Add to Zones (Area / Macizo / Town)
      const zoneName = areaRaw || rangeRaw || townRaw;
      if (zoneName) {
        const key = zoneName.toLowerCase();
        if (!zonesMap[key]) {
          zonesMap[key] = {
            name: zoneName,
            town: townRaw !== zoneName ? townRaw : undefined,
            country: countryRaw,
            acts: [],
            latSum: 0,
            lngSum: 0,
            coordsCount: 0
          };
        }
        zonesMap[key].acts.push(a);
        if (lat !== undefined && lng !== undefined) {
          zonesMap[key].latSum += lat;
          zonesMap[key].lngSum += lng;
          zonesMap[key].coordsCount += 1;
          if (zonesMap[key].firstValidLat === undefined) {
            zonesMap[key].firstValidLat = lat;
            zonesMap[key].firstValidLng = lng;
          }
        }
      }
    });

    const routesList = Array.from(routesMap.values());
    return { sectorsMap, zonesMap, routesList };
  }, [allActivities]);

  // Compute local search results prioritizing Sectors > Zones > Routes
  const localSearchResults = useMemo(() => {
    const query = normalizeSearchString(searchQuery);
    if (!query) return [];

    const results: SearchResultItem[] = [];

    // PRIORIDAD 1: Sectores de escalada
    (Object.values(searchIndex.sectorsMap) as Array<typeof searchIndex.sectorsMap[string]>).forEach(sec => {
      const secNorm = normalizeSearchString(sec.name);
      const areaNorm = normalizeSearchString(sec.area);
      const townNorm = normalizeSearchString(sec.town);

      const matchesName = secNorm.includes(query);
      const matchesLocation = areaNorm.includes(query) || townNorm.includes(query);
      const matchesActs = sec.acts.some(a => activityMatchesSearch(a, searchQuery));

      if (matchesName || matchesLocation || matchesActs) {
        let lat = sec.coordsCount > 0 ? sec.latSum / sec.coordsCount : sec.firstValidLat;
        let lng = sec.coordsCount > 0 ? sec.lngSum / sec.coordsCount : sec.firstValidLng;

        let score = 0;
        if (secNorm === query) score += 300;
        else if (secNorm.startsWith(query)) score += 200;
        else if (matchesName) score += 120;
        else if (matchesActs) score += 90;
        else score += 60;

        const locationParts = [sec.area, sec.town, sec.country].filter(Boolean);
        const sub = locationParts.length > 0 ? locationParts.join(' • ') : 'Sector de escalada';
        const countStr = `${sec.acts.length} ${sec.acts.length === 1 ? 'vía/actividad' : 'vías/actividades'}`;

        results.push({
          id: `sec-${sec.name}`,
          category: 'sector',
          title: sec.name,
          subtitle: `${sub} (${countStr})`,
          badge: 'Sector',
          badgeColor: 'bg-amber-500/10 text-amber-600 dark:text-amber-400 border-amber-500/20',
          icon: 'grid_view',
          lat: lat || 0,
          lng: lng || 0,
          zoom: 14,
          score,
          hasCoords: lat !== undefined && lng !== undefined,
          actCount: sec.acts.length,
          acts: sec.acts
        });
      }
    });

    // PRIORIDAD 2: Zonas de escalada / Áreas
    (Object.values(searchIndex.zonesMap) as Array<typeof searchIndex.zonesMap[string]>).forEach(zone => {
      const zoneNorm = normalizeSearchString(zone.name);
      const townNorm = normalizeSearchString(zone.town);

      if (zoneNorm.includes(query) || townNorm.includes(query)) {
        let lat = zone.coordsCount > 0 ? zone.latSum / zone.coordsCount : zone.firstValidLat;
        let lng = zone.coordsCount > 0 ? zone.lngSum / zone.coordsCount : zone.firstValidLng;

        let score = 0;
        if (zoneNorm === query) score += 250;
        else if (zoneNorm.startsWith(query)) score += 180;
        else score += 100;

        const locationParts = [zone.town, zone.country].filter(Boolean);
        const sub = locationParts.length > 0 ? locationParts.join(' • ') : 'Zona de escalada';
        const countStr = `${zone.acts.length} ${zone.acts.length === 1 ? 'actividad' : 'actividades'}`;

        results.push({
          id: `zone-${zone.name}`,
          category: 'zone',
          title: zone.name,
          subtitle: `${sub} (${countStr})`,
          badge: 'Zona',
          badgeColor: 'bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border-emerald-500/20',
          icon: 'landscape',
          lat: lat || 0,
          lng: lng || 0,
          zoom: 12,
          score,
          hasCoords: lat !== undefined && lng !== undefined,
          actCount: zone.acts.length,
          acts: zone.acts
        });
      }
    });

    // PRIORIDAD 3: Vías de escalada / Actividades registradas
    searchIndex.routesList.forEach(route => {
      const nameNorm = normalizeSearchString(route.name);
      const sectorNorm = normalizeSearchString(route.sector);
      const matchesActivity = activityMatchesSearch(route.act, searchQuery);

      if (nameNorm.includes(query) || (sectorNorm && sectorNorm.includes(query)) || matchesActivity) {
        let lat = route.lat;
        let lng = route.lng;

        if ((lat === undefined || lng === undefined) && route.sector) {
          const sec = searchIndex.sectorsMap[route.sector.toLowerCase()];
          if (sec && sec.coordsCount > 0) {
            lat = sec.latSum / sec.coordsCount;
            lng = sec.lngSum / sec.coordsCount;
          }
        }

        let score = 0;
        if (nameNorm === query) score += 200;
        else if (nameNorm.startsWith(query)) score += 140;
        else if (nameNorm.includes(query)) score += 80;
        else if (matchesActivity) score += 60;
        else score += 40;

        const details = [
          route.type ? getTranslatedType(route.type, t, customTypes) : null,
          route.grade ? `Grado: ${route.grade}` : null,
          route.sector ? `Sector: ${route.sector}` : (route.area || route.town)
        ].filter(Boolean).join(' • ');

        results.push({
          id: `route-${route.id}`,
          category: 'route',
          title: route.name,
          subtitle: details || 'Vía / Actividad registrada',
          badge: 'Vía',
          badgeColor: 'bg-sky-500/10 text-sky-600 dark:text-sky-400 border-sky-500/20',
          icon: 'route',
          lat: lat || 0,
          lng: lng || 0,
          zoom: 15,
          score,
          hasCoords: lat !== undefined && lng !== undefined,
          acts: [route.act]
        });
      }
    });

    // Ordenar por categoría (Sector > Zona > Vía) y luego por puntuación
    const categoryOrder: Record<string, number> = { sector: 0, zone: 1, route: 2, external: 3 };

    results.sort((a, b) => {
      if (categoryOrder[a.category] !== categoryOrder[b.category]) {
        return categoryOrder[a.category] - categoryOrder[b.category];
      }
      if (a.hasCoords !== b.hasCoords) {
        return a.hasCoords ? -1 : 1;
      }
      return b.score - a.score;
    });

    return results.slice(0, 8);
  }, [searchQuery, searchIndex, t, customTypes]);

  // Debounced search for external "real" places (Geocoding - Photon)
  useEffect(() => {
    const q = searchQuery.trim();
    if (q.length < 2) {
      setExternalSearchResults([]);
      setIsSearchingExternal(false);
      return;
    }

    const timer = setTimeout(async () => {
      setIsSearchingExternal(true);
      try {
        const response = await fetch(`https://photon.komoot.io/api/?q=${encodeURIComponent(q)}&limit=4`);
        if (response.ok) {
          const data = await response.json();
          if (data && data.features) {
            const externalItems: SearchResultItem[] = data.features.map((feat: any, idx: number) => {
              const props = feat.properties || {};
              const [lng, lat] = feat.geometry.coordinates;
              const name = props.name || props.street || props.city || q;
              const details = [props.city, props.state, props.country].filter(Boolean).join(', ');
              return {
                id: `ext-${idx}-${name}`,
                category: 'external',
                title: name,
                subtitle: details || 'Lugar geográfico',
                badge: 'Lugar',
                badgeColor: 'bg-purple-500/10 text-purple-600 dark:text-purple-400 border-purple-500/20',
                icon: 'public',
                lat,
                lng,
                zoom: props.type === 'house' || props.type === 'building' ? 16 : 12,
                score: 10,
                hasCoords: true
              };
            });
            setExternalSearchResults(externalItems);
          }
        }
      } catch (err) {
        console.warn("External geocoding error:", err);
      } finally {
        setIsSearchingExternal(false);
      }
    }, 220);

    return () => clearTimeout(timer);
  }, [searchQuery]);

  const combinedSearchResults = useMemo(() => {
    return [...localSearchResults, ...externalSearchResults];
  }, [localSearchResults, externalSearchResults]);

  const selectSearchResultItem = async (item: SearchResultItem) => {
    setSearchQuery(item.title);
    setShowSearchResults(false);

    let targetLat = item.lat;
    let targetLng = item.lng;

    // Direct geocode fallback if item has no valid coordinates stored
    if (!item.hasCoords || (targetLat === 0 && targetLng === 0)) {
      try {
        setIsGeocoding(true);
        const queryStr = `${item.title} ${item.subtitle.replace(/\(.*\)/, '')}`;
        const res = await fetch(`https://photon.komoot.io/api/?q=${encodeURIComponent(queryStr)}&limit=1`);
        if (res.ok) {
          const data = await res.json();
          if (data?.features?.length > 0) {
            const [lng, lat] = data.features[0].geometry.coordinates;
            targetLat = lat;
            targetLng = lng;
          }
        }
      } catch (e) {
        console.warn("Geocoding fallback failed", e);
      } finally {
        setIsGeocoding(false);
      }
    }

    if (targetLat && targetLng) {
      // Find matching marker on map if available
      const matchingMarker = markerData.find(m => {
        const latDiff = Math.abs(m.lat - targetLat);
        const lngDiff = Math.abs(m.lng - targetLng);
        return latDiff < 0.002 && lngDiff < 0.002;
      });

      if (matchingMarker) {
        setSelectedLocation(matchingMarker);
        openLocationWithSpring(matchingMarker.lat, matchingMarker.lng, matchingMarker.groupKey.split('|TYPE:')[1]);
      } else {
        (window as any).dispatchEvent(new CustomEvent('map-fly-to', { detail: { lat: targetLat, lng: targetLng, zoom: item.zoom || 14 } }));
      }
    }
  };

  const handleSearch = async (e: FormEvent) => {
    e.preventDefault();
    if (!searchQuery.trim()) return;

    if (combinedSearchResults.length > 0) {
      selectSearchResultItem(combinedSearchResults[0]);
    } else {
      try {
        setIsGeocoding(true);
        const response = await fetch(`https://photon.komoot.io/api/?q=${encodeURIComponent(searchQuery)}&limit=1`);
        if (response.ok) {
          const data = await response.json();
          if (data?.features?.length > 0) {
            const [lng, lat] = data.features[0].geometry.coordinates;
            (window as any).dispatchEvent(new CustomEvent('map-fly-to', { detail: { lat, lng, zoom: 12 } }));
            setShowSearchResults(false);
          }
        }
      } catch (e) {
        console.error("Search failed", e);
      } finally {
        setIsGeocoding(false);
      }
    }
  };

  // Component to handle flying to a location
  function MapController() {
    const map = useMap();

    useEffect(() => {
      const handler = (e: any) => {
        map.flyTo([e.detail.lat, e.detail.lng], e.detail.zoom || 10, {
          duration: 0.35,
          easeLinearity: 0.25
        });
      };
      window.addEventListener('map-fly-to', handler);
      return () => window.removeEventListener('map-fly-to', handler);
    }, [map]);

    // Fly to selectedLocation when it changes
    useEffect(() => {
      if (selectedLocation) {
        const currentZoom = map.getZoom();
        // Zoom 10 es un poco más lejano (aprox. 40km). Si ya estamos más cerca (zoom > 10), mantenemos ese zoom.
        const targetZoom = currentZoom > 10 ? currentZoom : 10;

        map.flyTo([selectedLocation.lat, selectedLocation.lng], targetZoom, {
          duration: 0.5,
          easeLinearity: 0.25
        });
      }
    }, [selectedLocation, map]);

    return null;
  }

  const allTypes = useMemo(() => {
    const uniqueMap = new Map();
    allActivities.forEach(a => {
      if (a.status === statusFilter && a.type) {
        const normalized = normalizeActivityType(a.type);
        if (!uniqueMap.has(normalized)) {
          uniqueMap.set(normalized, normalized);
        }
      }
    });
    return Array.from(uniqueMap.values()).sort((a, b) => {
      if (a === 'Other') return 1;
      if (b === 'Other') return -1;
      return getTranslatedType(a, t, customTypes).localeCompare(getTranslatedType(b, t, customTypes));
    });
  }, [allActivities, statusFilter, t, customTypes]);

  const toggleType = (type: string) => {
    setSelectedTypes(prev => 
      prev.includes(type) 
        ? prev.filter(t => t !== type)
        : [...prev, type]
    );
  };

  const groupedBySector = useMemo(() => {
    if (!selectedLocation) return [];
    const map: Record<string, { sector: string, locationObj?: any, acts: any[] }> = {};
    
    selectedLocation.acts.forEach((a: any) => {
      const rawSector = a.location?.sector || '';
      const trimmedSector = rawSector.trim();
      const sectorKey = trimmedSector.toLowerCase();
      const finalSectorKey = sectorKey || '_none_';
      const finalDisplaySectorName = trimmedSector || '';
      
      if (!map[finalSectorKey]) {
        map[finalSectorKey] = {
          sector: finalDisplaySectorName,
          locationObj: a.location,
          acts: []
        };
      }
      map[finalSectorKey].acts.push(a);
    });
    
    // Deduplicate repeated routes in each sector, showing each route only once with its newest date
    return Object.values(map).map(group => {
      const uniqueRouteMap = new Map<string, any>();

      group.acts.forEach((act: any) => {
        const nameKey = normalizeSearchString(act.name) || act.id || String(Math.random());
        const existing = uniqueRouteMap.get(nameKey);

        if (!existing) {
          uniqueRouteMap.set(nameKey, act);
        } else {
          const existingTime = existing.date ? new Date(existing.date).getTime() : 0;
          const currentTime = act.date ? new Date(act.date).getTime() : 0;
          if (currentTime > existingTime) {
            uniqueRouteMap.set(nameKey, act);
          }
        }
      });

      const uniqueActs = Array.from(uniqueRouteMap.values()).sort((a, b) => {
        const timeA = a.date ? new Date(a.date).getTime() : 0;
        const timeB = b.date ? new Date(b.date).getTime() : 0;
        return timeB - timeA;
      });

      return {
        ...group,
        acts: uniqueActs
      };
    });
  }, [selectedLocation]);

  return (
    <div className="h-[calc(100dvh-8.75rem-env(safe-area-inset-top,0px)-env(safe-area-inset-bottom,0px))] min-h-[360px] flex flex-col overflow-hidden">
      <section className="alpine-page-heading mobile-page-heading map-page-heading shrink-0">
        <h1 className="screen-title text-on-surface">{t('mapView')}</h1>
        <div className="flex items-center gap-2 shrink-0">
          {isGeocoding && (
            <div role="status" className="map-search-status">
              <span className="material-symbols-outlined text-sm animate-spin" aria-hidden="true">rotate_right</span>
              {t('searching')}
            </div>
          )}
          <span className="px-2.5 py-1 rounded-full bg-primary/10 text-primary font-bold text-xs border border-primary/20 flex items-center gap-1 shadow-xs tabular-nums" aria-live="polite">
            <span className="material-symbols-outlined text-[14px]">location_on</span>
            <span>{markerData.length}</span>
          </span>
        </div>
      </section>

      <div className="flex flex-col gap-1.5 mb-2 shrink-0">
        <div className="flex flex-col gap-1.5">
          <div className="flex items-center justify-between gap-2 w-full">
            <div className="alpine-segment map-view-options flex p-0.5 rounded-lg w-full">
              <button
                aria-pressed={statusFilter === 'Logged'}
                onClick={() => {
                  triggerSelection();
                  setStatusFilter('Logged');
                }}
                className={`flex-1 px-3 py-1 rounded-md text-xs font-bold transition-colors ${statusFilter === 'Logged' ? 'bg-primary text-on-primary shadow-sm' : 'text-on-surface-variant'}`}
              >
                {t('logged')}
              </button>
              <button
                aria-pressed={statusFilter === 'Planned'}
                onClick={() => {
                  triggerSelection();
                  setStatusFilter('Planned');
                }}
                className={`flex-1 px-3 py-1 rounded-md text-xs font-bold transition-colors ${statusFilter === 'Planned' ? 'bg-primary text-on-primary shadow-sm' : 'text-on-surface-variant'}`}
              >
                {t('planned')}
              </button>
            </div>
          </div>

          <div ref={searchContainerRef} className="relative w-full z-30">
            <form onSubmit={handleSearch} className="relative w-full">
              <input
                type="text"
                aria-label={t('searchPlacePlaceholder')}
                placeholder={t('searchPlacePlaceholder')}
                value={searchQuery}
                onFocus={() => setShowSearchResults(true)}
                onChange={(e) => {
                  setSearchQuery(e.target.value);
                  setShowSearchResults(true);
                }}
                className="map-search-input w-full bg-surface-container-lowest rounded-xl pl-9 pr-12 text-on-surface focus:ring-2 focus:ring-primary/20"
              />
              <span className="material-symbols-outlined absolute left-2.5 top-1/2 -translate-y-1/2 text-on-surface-variant text-lg pointer-events-none">
                search
              </span>

              {searchQuery && (
                <button
                  type="button"
                  onClick={() => {
                    setSearchQuery('');
                    setShowSearchResults(false);
                  }}
                  aria-label={t('clearSearch', 'Limpiar búsqueda')}
                  className="mobile-icon-control absolute right-0 top-1/2 -translate-y-1/2"
                >
                  <span className="material-symbols-outlined text-base">close</span>
                </button>
              )}
            </form>

            {/* Autocomplete Dropdown */}
            {showSearchResults && searchQuery.trim().length > 0 && (
              <div className="absolute top-full left-0 right-0 mt-1 bg-surface-container-lowest border border-outline-variant/20 rounded-2xl shadow-xl overflow-hidden z-[1000] max-h-80 overflow-y-auto divide-y divide-outline-variant/10">
                {combinedSearchResults.length > 0 ? (
                  combinedSearchResults.map((item) => (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => selectSearchResultItem(item)}
                      className="w-full text-left p-2.5 min-h-[48px] hover:bg-surface-container-low transition-colors flex items-center justify-between gap-2.5 group"
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        <div className={`w-8 h-8 rounded-xl flex items-center justify-center shrink-0 border ${item.badgeColor}`}>
                          <span className="material-symbols-outlined text-base">{item.icon}</span>
                        </div>
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center gap-1.5 flex-wrap">
                            <span className="font-bold text-xs text-on-surface truncate group-hover:text-primary transition-colors">
                              {item.title}
                            </span>
                            <span className={`text-[9px] font-black uppercase tracking-wider px-1.5 py-0.5 rounded-md border shrink-0 ${item.badgeColor}`}>
                              {item.badge}
                            </span>
                          </div>
                          <p className="text-[10px] text-on-surface-variant truncate mt-0.5">
                            {item.subtitle}
                          </p>
                        </div>
                      </div>
                      <span className="material-symbols-outlined text-sm text-on-surface-variant/40 group-hover:text-primary group-hover:translate-x-0.5 transition-all shrink-0">
                        north_east
                      </span>
                    </button>
                  ))
                ) : (
                  <div className="p-4 text-center text-xs font-medium text-on-surface-variant">
                    {isSearchingExternal ? (
                      <div className="flex items-center justify-center gap-2">
                        <span className="material-symbols-outlined text-base animate-spin text-primary">rotate_right</span>
                        <span>Buscando sectores, zonas y lugares...</span>
                      </div>
                    ) : (
                      <span>Sin resultados para "{searchQuery}"</span>
                    )}
                  </div>
                )}
              </div>
            )}
          </div>
        </div>

        <div className="relative w-full overflow-hidden">
          <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar py-0.5 snap-x">
            <button
              onClick={() => {
                triggerSelection();
                setSelectedTypes([]);
              }}
              className={`shrink-0 snap-start min-h-[40px] px-3.5 py-1.5 rounded-full text-xs font-bold transition-all border ${selectedTypes.length === 0 ? 'bg-primary text-on-primary border-primary shadow-sm' : 'bg-surface-container-lowest text-on-surface-variant border-outline-variant/30'}`}
            >
              {t('all')}
            </button>
            {allTypes.map(type => (
              <button
                key={type}
                onClick={() => {
                  triggerSelection();
                  toggleType(type);
                }}
                className={`shrink-0 snap-start min-h-[40px] px-3.5 py-1.5 rounded-full text-xs font-bold transition-all border flex items-center gap-1.5 ${selectedTypes.includes(type) ? 'bg-primary text-on-primary border-primary shadow-sm' : 'bg-surface-container-lowest text-on-surface-variant border-outline-variant/30'}`}
              >
                <div 
                  className="w-2 h-2 rounded-full" 
                  style={{ backgroundColor: getActivityColor(type, customTypes, settings?.customColors || {}) }}
                />
                {getTranslatedType(type, t, customTypes)}
              </button>
            ))}

            {/* Smart Auto-Pin Mismatch Audit Toggle (Hidden unless activated via 5-click easter egg in Settings) */}
            {isSmartPinAuditEnabled && (
              <button
                onClick={() => setShowUnmatchedOnly(!showUnmatchedOnly)}
                title={t('filterUnmatchedOnly') || 'Ver ubicaciones con desajuste inteligente'}
                className={`shrink-0 snap-start min-h-[40px] px-3.5 py-1.5 rounded-full text-xs font-bold transition-all border flex items-center gap-1.5 ${
                  showUnmatchedOnly 
                    ? 'bg-amber-600 dark:bg-amber-500 text-white border-amber-600 dark:border-amber-500 shadow-sm' 
                    : unmatchedActivitiesCount > 0 
                      ? 'bg-amber-500/10 text-amber-700 dark:text-amber-300 border-amber-500/30 hover:bg-amber-500/20' 
                      : 'bg-surface-container-lowest text-on-surface-variant/60 border-outline-variant/30'
                }`}
              >
                <span className="material-symbols-outlined text-[13px] animate-none">
                  {showUnmatchedOnly ? 'auto_fix_high' : 'auto_fix_normal'}
                </span>
                <span>{t('unmatchedLocations')}</span>
                {unmatchedActivitiesCount > 0 && (
                  <span className={`px-1.5 py-0.2 rounded-full text-[9px] font-black tabular-nums ${
                    showUnmatchedOnly 
                      ? 'bg-white/25 text-white' 
                      : 'bg-amber-500/20 text-amber-800 dark:text-amber-200'
                  }`}>
                    {unmatchedActivitiesCount}
                  </span>
                )}
              </button>
            )}
          </div>
        </div>
      </div>

      {/* Floating non-intrusive toast notifications for GPS & Actions */}
      <AnimatePresence>
        {toast && (
          <motion.div
            initial={{ opacity: 0, y: -20, scale: 0.95 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: -20, scale: 0.95 }}
            transition={{ duration: 0.2 }}
            className="fixed top-[calc(1rem+env(safe-area-inset-top,0px))] left-3 right-3 sm:left-auto sm:right-6 sm:max-w-md z-[2000] pointer-events-auto"
          >
            <div className={`p-3.5 rounded-2xl shadow-2xl backdrop-blur-xl border flex items-start gap-3 ${
              toast.type === 'success'
                ? 'bg-surface-container-lowest/95 text-on-surface border-emerald-500/40 shadow-emerald-950/20'
                : toast.type === 'warning'
                ? 'bg-surface-container-lowest/95 text-on-surface border-amber-500/40 shadow-amber-950/20'
                : toast.type === 'error'
                ? 'bg-surface-container-lowest/95 text-on-surface border-rose-500/40 shadow-rose-950/20'
                : 'bg-surface-container-lowest/95 text-on-surface border-outline-variant/30'
            }`}>
              <div className={`w-8 h-8 rounded-xl flex items-center justify-center shrink-0 ${
                toast.type === 'success'
                  ? 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 border border-emerald-500/20'
                  : toast.type === 'warning'
                  ? 'bg-amber-500/15 text-amber-600 dark:text-amber-400 border border-amber-500/20'
                  : toast.type === 'error'
                  ? 'bg-rose-500/15 text-rose-600 dark:text-rose-400 border border-rose-500/20'
                  : 'bg-primary/10 text-primary border border-primary/20'
              }`}>
                <span className="material-symbols-outlined text-lg">
                  {toast.icon || (toast.type === 'success' ? 'check_circle' : toast.type === 'warning' ? 'warning' : toast.type === 'error' ? 'error' : 'info')}
                </span>
              </div>
              <div className="flex-1 min-w-0 pt-0.5">
                <p className="text-xs font-bold leading-snug text-on-surface">
                  {toast.message}
                </p>
              </div>
              <button
                onClick={() => setToast(null)}
                className="text-on-surface-variant hover:text-on-surface transition-colors p-0.5 -mr-1 rounded-lg hover:bg-surface-container"
              >
                <span className="material-symbols-outlined text-base">close</span>
              </button>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      <div className="alpine-panel map-viewport flex-1 overflow-hidden relative z-0 min-h-[200px]">
        {/* Compact, non-intrusive floating pill when in relocation mode */}
        <AnimatePresence>
          {editingLocation && (
            <motion.div
              initial={{ opacity: 0, y: -16, scale: 0.94 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: -16, scale: 0.94 }}
              transition={{ duration: 0.2, ease: 'easeOut' }}
              className="absolute top-2.5 left-1/2 -translate-x-1/2 z-[1000] bg-surface-container-lowest/95 backdrop-blur-md border border-primary/30 rounded-full px-3 py-1.5 shadow-lg flex items-center gap-2 max-w-[92vw] pointer-events-auto"
            >
              <span className="material-symbols-outlined text-primary text-sm animate-pulse shrink-0">
                edit_location
              </span>
              <span className="text-[11px] font-black text-primary uppercase tracking-wide truncate">
                {t('dragToMove')}
              </span>
              <button
                onClick={() => setEditingLocation(null)}
                aria-label={t('cancel')}
                className="w-7 h-7 rounded-full bg-surface-container-high hover:bg-surface-container-highest text-on-surface flex items-center justify-center shrink-0 ml-1 active:scale-95 transition-all shadow-2xs"
              >
                <span className="material-symbols-outlined text-sm">close</span>
              </button>
            </motion.div>
          )}
        </AnimatePresence>

        <MapContainer 
          center={[initialMapState.lat, initialMapState.lng]} 
          zoom={initialMapState.zoom} 
          style={{ height: '100%', width: '100%', backgroundColor: '#f8fafc' }}
          zoomControl={true}
        >
          <SharedBaseLayersControl activeLayer={activeLayer} onSelectLayer={setActiveLayer} />
          
          <MapController />
          <MapStateTracker />
          {!Capacitor.isNativePlatform() && <SharedLocateControl onShowToast={showToast} />}
          {markerData.length > 0 && <SharedMapBounds markers={markerData} shouldFit={shouldFitBounds} onFitComplete={() => setShouldFitBounds(false)} />}

          <MarkerClusterGroup 
            chunkedLoading 
            iconCreateFunction={createClusterCustomIcon}
          >
            {markerData.map((data, index) => {
              const isRelocating = editingLocation === data.groupKey;
              return (
                <Marker 
                  key={`${data.groupKey}-${index}`} 
                  position={[data.lat, data.lng]}
                  icon={createPieChartIcon(data.acts, data.acts.length > 1 ? 28 : 16, isRelocating)}
                  draggable={isRelocating}
                  zIndexOffset={isRelocating ? 1000 : 0}
                  eventHandlers={{
                    dragstart: () => triggerImpact('light'),
                    dragend: (e) => handleDragEnd(e, data.locString, data.groupKey),
                    click: () => {
                      triggerSelection();
                      if (!isRelocating) {
                        const type = data.groupKey.split('|TYPE:')[1] || '';
                        openLocationWithSpring(data.lat, data.lng, type);
                      }
                    }
                  }}
                />
              );
            })}
          </MarkerClusterGroup>
        </MapContainer>
      </div>

      <AnimatePresence>
        {selectedLocation && (
          <>
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={modalTransition}
              onClick={closeLocationWithSpring}
              className="fixed inset-0 bg-black/60 backdrop-blur-sm z-[1000]"
            />
            <motion.div
              initial={{ y: '100%' }}
              animate={{ y: 0 }}
              exit={{ y: '100%' }}
              transition={modalTransition}
              className="fixed bottom-0 left-0 right-0 bg-surface rounded-t-3xl z-[1001] max-h-[85dvh] flex flex-col shadow-[0_-8px_30px_rgba(0,0,0,0.12)] border-t border-outline-variant/10 pb-safe"
            >
              <div className="w-full flex justify-center pt-3 pb-1 shrink-0 cursor-pointer" onClick={closeLocationWithSpring}>
                <div className="w-12 h-1.5 bg-outline-variant/40 rounded-full" />
              </div>
              
              <div className="px-5 py-4 border-b border-outline-variant/10 shrink-0 flex justify-between items-center gap-3">
                 <div className="min-w-0">
                   <div className="flex items-center gap-2 flex-wrap">
                     <div className="font-black text-xl text-primary leading-tight">
                       {selectedLocation.locString.startsWith('COORD:') ? (
                         selectedLocation.acts[0]?.location?.area || selectedLocation.acts[0]?.location?.town || 'Ubicación'
                       ) : (
                         selectedLocation.locString
                       )}
                     </div>
                     {(() => {
                       if (!isSmartPinAuditEnabled) return null;
                       const hasMismatch = selectedLocation.acts.some((act: any) => activityMismatchMap.get(act.id));
                       if (hasMismatch) {
                         return (
                           <span 
                             title={t('mismatchSmartPin')}
                             className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-black uppercase tracking-wider bg-amber-500/15 text-amber-700 dark:text-amber-300 border border-amber-500/30"
                           >
                             <span className="material-symbols-outlined text-[11px]">auto_fix_normal</span>
                             {t('unmatchedLocations')}
                           </span>
                         );
                       }
                       return null;
                     })()}
                   </div>
                   {(() => {
                     const totalUniqueCount = groupedBySector.reduce((acc: number, g: any) => acc + g.acts.length, 0);
                     return (
                       <p className="text-xs text-on-surface-variant/80 font-bold uppercase mt-0.5 tracking-wider">
                         {totalUniqueCount} {totalUniqueCount === 1 ? (language === 'es' ? 'vía' : 'actividad') : (language === 'es' ? 'vías' : 'actividades')}
                       </p>
                     );
                   })()}
                 </div>
                 <button onClick={closeLocationWithSpring} aria-label="Cerrar" className="w-10 h-10 rounded-full bg-surface-container-high/80 hover:bg-surface-container-highest text-on-surface-variant hover:text-on-surface flex items-center justify-center transition-colors active:scale-95 shrink-0 cursor-pointer">
                   <span className="material-symbols-outlined text-[20px] leading-none">close</span>
                 </button>
              </div>

              <div className="overflow-y-auto p-5 flex-1">
                 <div className="flex flex-col gap-3">
                   {groupedBySector.map((group: any, gIdx: number) => (
                      <div key={gIdx} className="space-y-2 mb-2">
                        {group.sector && (
                          <div className="flex items-center justify-between px-1 text-primary/90 mt-1">
                            <div className="flex items-center gap-1.5">
                              <span className="material-symbols-outlined text-base">landscape</span>
                              <span className="font-black text-xs uppercase tracking-wider">{group.sector}</span>
                            </div>
                            <span className="text-[10px] font-bold text-on-surface-variant/70 bg-surface-container-high px-2 py-0.5 rounded-full">
                              {group.acts.length} {group.acts.length === 1 ? 'vía' : 'vías'}
                            </span>
                          </div>
                        )}
                        <div className="flex flex-col gap-2">
                          {group.acts.map((a: any) => {
                            const grade = a.technical?.grade || a.grade || a.difficulty;
                            const actType = normalizeActivityType(a.type);
                            const typeColor = getActivityColor(actType, customTypes, settings?.customColors || {});

                            return (
                              <Link 
                                key={a.id} 
                                to={`/activity/${a.id}`} 
                                onClick={() => {
                                  const persistence = localStorage.getItem('popupPersistence') !== 'false';
                                  if (!persistence) {
                                    const url = new URL(window.location.href);
                                    url.searchParams.delete('lat');
                                    url.searchParams.delete('lng');
                                    url.searchParams.delete('type');
                                    window.history.replaceState(null, '', url.pathname + url.search);
                                  }
                                }}
                                className="bg-surface-container-lowest hover:bg-surface-container-low p-3.5 rounded-2xl border border-outline-variant/20 flex items-center justify-between gap-3 active:scale-[0.98] transition-all group shadow-sm"
                              >
                                <div className="flex items-center gap-3 min-w-0 flex-1">
                                  <div 
                                    className="w-3 h-3 rounded-full shrink-0 shadow-xs"
                                    style={{ backgroundColor: typeColor }}
                                    title={getTranslatedType(actType, t, customTypes)}
                                  />
                                  <div className="min-w-0 flex-1">
                                    <p className="font-bold text-sm text-on-surface truncate group-hover:text-primary transition-colors">
                                      {a.name}
                                    </p>
                                    <div className="flex items-center gap-1.5 text-xs text-on-surface-variant mt-0.5 flex-wrap">
                                      <span className="font-medium">{getTranslatedType(actType, t, customTypes)}</span>
                                      <span>•</span>
                                      <span>{a.status === 'Planned' ? t('planned') : formatSafeDate(a.date)}</span>
                                      {a.technical?.pitches && Number(a.technical.pitches) > 1 && (
                                        <>
                                          <span>•</span>
                                          <span className="font-mono text-[11px] font-bold text-on-surface-variant">{a.technical.pitches} L</span>
                                        </>
                                      )}
                                      {isSmartPinAuditEnabled && activityMismatchMap.get(a.id) && (
                                        <>
                                          <span>•</span>
                                          <span className="inline-flex items-center gap-0.5 text-[10px] font-bold text-amber-600 dark:text-amber-400">
                                            <span className="material-symbols-outlined text-[12px]">auto_fix_normal</span>
                                            <span>{t('mismatchSmartPin')}</span>
                                          </span>
                                        </>
                                      )}
                                    </div>
                                  </div>
                                </div>
                                
                                {/* Badges de grado compactas y estilizadas */}
                                <div className="flex items-center gap-2 shrink-0">
                                  {grade && grade !== '-' && (
                                    <div className="px-2 py-0.5 bg-primary/10 rounded-lg text-xs font-black text-primary border border-primary/20 tracking-wider font-mono shadow-2xs flex items-center gap-1">
                                      <span>{grade}</span>
                                      {isValidSent(a.technical?.sent) && (
                                        <span 
                                          className="material-symbols-outlined text-[13px] sm:text-[14px] text-emerald-600/80 dark:text-emerald-400/80 shrink-0 select-none"
                                          style={{ fontVariationSettings: '"FILL" 1' }}
                                          title={`Actividad encadenada: ${a.technical.sent}`}
                                          aria-label={`Actividad encadenada: ${a.technical.sent}`}
                                        >
                                          check_circle
                                        </span>
                                      )}
                                    </div>
                                  )}
                                  <span className="material-symbols-outlined text-sm text-on-surface-variant/40 group-hover:text-primary group-hover:translate-x-0.5 transition-all">
                                    chevron_right
                                  </span>
                                </div>
                              </Link>
                            );
                          })}
                        </div>
                      </div>
                    ))}
                 </div>
                 
                 <div className="mt-4 pt-3 border-t border-outline-variant/10 flex justify-center">
                    {editingLocation === selectedLocation.groupKey ? (
                      <div className="text-xs text-primary font-bold bg-primary/10 border border-primary/20 p-2.5 rounded-xl text-center w-full flex items-center justify-center gap-2">
                        <span className="material-symbols-outlined text-sm animate-pulse">edit_location</span>
                        {t('dragToMove') || 'Arrastra el marcador en el mapa para corregir'}
                      </div>
                    ) : (
                      <button 
                        onClick={() => {
                          triggerImpact('medium');
                          setEditingLocation(selectedLocation.groupKey);
                          closeLocationWithSpring();
                        }}
                        className="w-full sm:w-auto px-5 py-2.5 bg-surface-container-high hover:bg-surface-container-highest text-primary font-black text-xs uppercase tracking-wider rounded-xl border border-primary/15 flex items-center justify-center gap-2 active:scale-95 transition-all shadow-xs"
                      >
                        <span className="material-symbols-outlined text-base">edit_location</span>
                        {t('correctLocation')}
                      </button>
                    )}
                 </div>
              </div>
            </motion.div>
          </>
        )}
      </AnimatePresence>
    </div>
  );
}
