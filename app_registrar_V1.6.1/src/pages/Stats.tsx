import { useState, useEffect, useMemo, useCallback, useLayoutEffect, useRef } from 'react';
import { useSearchParams, Link } from 'react-router-dom';
import { motion, AnimatePresence } from 'motion/react';
import { format, parseISO } from 'date-fns';
import { useLanguage } from '../contexts/LanguageContext';
import { shouldDisplayGrade, isValidSent, isGradeActivity, isRopeActivity } from '../constants/activityTypes';
import { normalizeActivityType, getActivityColor as getCol, getTranslatedType as getTrans, normalizeSearchString } from '../utils/activityUtils';
import { groupMatadas } from '../utils/matadaUtils';
import { useActivities } from '../contexts/ActivitiesContext';
import TypeStats from './TypeStats';
import { ActivityIcon } from '../components/ActivityIcon';
import { MapContainer, Marker, useMap } from 'react-leaflet';
import MarkerClusterGroup from 'react-leaflet-cluster';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import { doc, writeBatch } from 'firebase/firestore';
import { db } from '../firebase';
import { useAuth } from '../contexts/AuthContext';
import { COMPLETED_ACTIVITY_PLACEHOLDER } from '../constants/images';
import CompanionActivitiesModal from '../components/CompanionActivitiesModal';
import YearlyActivityHeatmap from '../components/YearlyActivityHeatmap';
import { triggerImpact, triggerSelection, triggerPopupOpen, triggerPopupClose } from '../utils/haptics';
import { useModalBackHandler } from '../hooks/useModalBackHandler';
import { calculateTotalStats, fetchOrSyncUserStats, getStatsFromLocalCache, loadAggregatedStatsFromFirestore, CalculatedStats } from '../services/statsService';
import { savePartnerEmailMapping, extractPartnerEmails, extractPartnerEmailMapping, EMAIL_REGEX, maskEmail } from '../utils/friendSyncUtils';
import { SafeImage } from '../components/SafeImage';
import { SharedMapBounds, SharedLocateControl, SharedBaseLayersControl } from '../components/map/SharedMapControls';

const PLACEHOLDER_IMAGE = COMPLETED_ACTIVITY_PLACEHOLDER;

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

// Component to track and save map state for stats
function MapStateTracker() {
  const map = useMap();
  
  useEffect(() => {
    const onMove = () => {
      const center = map.getCenter();
      const zoom = map.getZoom();
      sessionStorage.setItem('statsMapState', JSON.stringify({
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

// Component to handle flying to a selected location in stats
function MapFlyToController({ selectedLocation }: { selectedLocation: any }) {
  const map = useMap();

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

export default function Stats() {
  const { activities, settings, loading } = useActivities();
  const { user } = useAuth();
  const { t, language } = useLanguage();
  const [searchParams, setSearchParams] = useSearchParams();
  const currentYear = new Date().getFullYear();
  
  const [selectedMatadaId, setSelectedMatadaId] = useState<string | null>(null);
  const [selectedHeatmapDate, setSelectedHeatmapDate] = useState<string | null>(null);
  const [editingMatada, setEditingMatada] = useState(false);
  const [tempMatadaName, setTempMatadaName] = useState('');
  
  const [selectedYear, setSelectedYear] = useState<number | string>(() => {
    const saved = sessionStorage.getItem('statsSelectedYear');
    if (saved === 'all') return 'all';
    return saved ? parseInt(saved, 10) : currentYear;
  });

  useEffect(() => {
    sessionStorage.setItem('statsSelectedYear', selectedYear.toString());
  }, [selectedYear]);

  const [customTypes, setCustomTypes] = useState<{ id: string, name: string, color: string }[]>([]);
  const [selectedLocation, setSelectedLocation] = useState<any>(null);
  const [hoveredType, setHoveredType] = useState<string | null>(null);
  const selectedPartner = searchParams.get('partner');
  const setSelectedPartner = useCallback((partnerName: string | null) => {
    setSearchParams(prev => {
      const newParams = new URLSearchParams(prev);
      if (partnerName) {
        newParams.set('partner', partnerName);
      } else {
        newParams.delete('partner');
      }
      return newParams;
    }, { replace: !partnerName, preventScrollReset: true });
  }, [setSearchParams]);

  const [modalTransition, setModalTransition] = useState<any>({ type: 'spring', damping: 25, stiffness: 200 });

  const isPopStateRef = useRef(false);

  // Set fast transition on popstate (back button / swipe back gesture)
  useEffect(() => {
    const handlePopState = () => {
      setModalTransition({ duration: 0.05 });
      isPopStateRef.current = true;
      setTimeout(() => {
        isPopStateRef.current = false;
      }, 500);
    };
    window.addEventListener('popstate', handlePopState);
    return () => window.removeEventListener('popstate', handlePopState);
  }, []);

  // Scroll to "top-partners" section when a partner is selected
  useEffect(() => {
    if (selectedPartner) {
      const element = document.getElementById('top-partners');
      if (element) {
        setTimeout(() => {
          element.scrollIntoView({ behavior: 'auto', block: 'center' });
        }, 120);
      }
    }
  }, [selectedPartner]);

  // Partner Manager Modal States
  const [showPartnerManager, setShowPartnerManager] = useState(false);
  const [partnerSelectedYear, setPartnerSelectedYear] = useState<number | string>('all');
  const [shouldReopenPartnerManager, setShouldReopenPartnerManager] = useState(false);
  const [partnerSearch, setPartnerSearch] = useState('');
  const [editingPartnerName, setEditingPartnerName] = useState<string | null>(null);
  const [newPartnerName, setNewPartnerName] = useState('');
  const [editingEmailPartner, setEditingEmailPartner] = useState<string | null>(null);
  const [partnerEmailInput, setPartnerEmailInput] = useState('');
  const [syncPastEmail, setSyncPastEmail] = useState(true);
  const [isSavingEmail, setIsSavingEmail] = useState(false);
  const [isRenaming, setIsRenaming] = useState(false);
  const [renameProgress, setRenameProgress] = useState('');
  const [isAddingPartner, setIsAddingPartner] = useState(false);
  const [newPartnerNameInput, setNewPartnerNameInput] = useState('');
  const [newPartnerEmailInput, setNewPartnerEmailInput] = useState('');
  const [newPartnerSyncPast, setNewPartnerSyncPast] = useState(true);
  const [isSavingNewPartner, setIsSavingNewPartner] = useState(false);
  const [partnerToDelete, setPartnerToDelete] = useState<{
    name: string;
    count: number;
    activityIds: string[];
    years: number[];
  } | null>(null);
  const [isDeletingPartner, setIsDeletingPartner] = useState(false);
  const [toastMessage, setToastMessage] = useState<string | null>(null);
  const [toastType, setToastType] = useState<'success' | 'error' | null>(null);

  useEffect(() => {
    if (showPartnerManager) {
      setPartnerSelectedYear(selectedYear);
    }
  }, [showPartnerManager, selectedYear]);

  const showLocalToast = useCallback((msg: string, type: 'success' | 'error' = 'success') => {
    setToastMessage(msg);
    setToastType(type);
    const id = setTimeout(() => {
      setToastMessage(null);
      setToastType(null);
    }, 3500);
    return () => clearTimeout(id);
  }, []);

  const loadingActivities = loading;

  const getDateString = useCallback((dateVal: any) => {
    if (!dateVal) return null;
    if (typeof dateVal === 'string') return dateVal.split('T')[0];
    if (typeof dateVal.toDate === 'function') return dateVal.toDate().toISOString().split('T')[0];
    return new Date(dateVal).toISOString().split('T')[0];
  }, []);

  // Compute available stats years dynamically from activities loaded in memory
  const availableYears = useMemo(() => {
    const years = new Set<number>([currentYear]);
    activities.forEach(a => {
      if (a.status === 'Logged' && a.date) {
        try {
          const yr = new Date(a.date).getFullYear();
          if (!isNaN(yr)) {
            years.add(yr);
          }
        } catch (e) {
          // ignore
        }
      }
    });
    return Array.from(years).sort((a, b) => b - a);
  }, [activities, currentYear]);

  // Compute selected year's activities dynamically (reacts in real-time)
  const activitiesOfSelectedYear = useMemo(() => {
    return activities.filter(a => {
      if (a.status !== 'Logged') return false;
      if (selectedYear === 'all') return true;
      if (!a.date) return false;
      try {
        const yr = new Date(a.date).getFullYear().toString();
        return yr === selectedYear.toString();
      } catch (e) {
        return false;
      }
    });
  }, [activities, selectedYear]);

  // Cached stats state for zero-latency initial render
  const [cachedStats, setCachedStats] = useState<CalculatedStats | null>(() => {
    return user?.uid ? getStatsFromLocalCache(user.uid, selectedYear) : null;
  });

  // Automatically calculate total altitude and distance across all logged activities
  const liveComputedStats = useMemo(() => {
    return calculateTotalStats(activities, selectedYear);
  }, [activities, selectedYear]);

  // Unified stats object prioritizing live computed stats when activities are available, or cached stats
  const stats = useMemo(() => {
    if (activities.length > 0 || !cachedStats) {
      return liveComputedStats;
    }
    return cachedStats;
  }, [activities.length, liveComputedStats, cachedStats]);

  // Synchronize statistics with local cache and Firestore aggregated user_stats doc when loading stats page
  useEffect(() => {
    if (!user?.uid) return;

    if (!loadingActivities && activities.length > 0) {
      fetchOrSyncUserStats(user.uid, selectedYear, activities).then(res => {
        setCachedStats(res);
      });
    } else if (activities.length === 0 && loadingActivities) {
      loadAggregatedStatsFromFirestore(user.uid, selectedYear).then(res => {
        if (res) {
          setCachedStats(res);
        }
      });
    }
  }, [user?.uid, selectedYear, activities, loadingActivities]);

  const groupedBySector = useMemo(() => {
    if (!selectedLocation) return [];
    const map: Record<string, { sector: string, locationObj?: any, acts: any[] }> = {};
    
    selectedLocation.acts.forEach((a: any) => {
      const rawSector = a.location?.sector || '';
      const trimmedSector = rawSector.trim();
      const sectorKey = trimmedSector.toLowerCase();
      const finalSectorKey = sectorKey || 'otros';
      const finalDisplaySectorName = trimmedSector || 'Otros';
      
      if (!map[finalSectorKey]) {
        map[finalSectorKey] = {
          sector: finalDisplaySectorName,
          locationObj: a.location,
          acts: []
        };
      }
      map[finalSectorKey].acts.push(a);
    });
    
    return Object.values(map);
  }, [selectedLocation]);
  
  // Persist map layer selection
  const [activeLayer, setActiveLayer] = useState(() => localStorage.getItem('selectedMapLayer') || 'OpenStreetMap');

  useEffect(() => {
    localStorage.setItem('selectedMapLayer', activeLayer);
  }, [activeLayer]);

  // Load initial map state
  const initialMapState = useMemo(() => {
    const saved = sessionStorage.getItem('statsMapState');
    if (saved) return JSON.parse(saved);
    return { lat: 40.4168, lng: -3.7038, zoom: 5 };
  }, []);

  const [shouldFitBounds, setShouldFitBounds] = useState(!sessionStorage.getItem('statsMapState'));


  const selectedType = searchParams.get('type');
  const setSelectedType = useCallback((type: string | null) => {
    if (type) {
      sessionStorage.setItem('stats-scroll', window.scrollY.toString());
      setSearchParams({ type });
    } else {
      setSearchParams({}, { replace: true });
    }
  }, [setSearchParams]);

  useLayoutEffect(() => {
    if (!selectedType && !loadingActivities && activities.length > 0) {
      const scrollPos = sessionStorage.getItem('stats-scroll');
      if (scrollPos) {
        window.scrollTo({
          top: parseInt(scrollPos, 10),
          behavior: 'instant' as any
        });
        sessionStorage.removeItem('stats-scroll');
      }
    }
  }, [selectedType, loadingActivities, activities.length]);

  useEffect(() => {
    if (!selectedType) {
      setHoveredType(null);
    }
  }, [selectedType]);

  useEffect(() => {
    if (settings && settings.customTypes) {
      const normalized = (settings.customTypes as any[]).map(ct => ({
        ...ct,
        name: normalizeActivityType(ct.name)
      }));
      setCustomTypes(normalized);
    }
  }, [settings]);

  const getActivityColor = useCallback((type: string) => {
    return getCol(type, customTypes, settings?.customColors || {});
  }, [customTypes, settings?.customColors]);

  const getTranslatedType = useCallback((type: string) => {
    return getTrans(type, t, customTypes);
  }, [t, customTypes]);

  const distEntries = useMemo(() => {
    return Object.entries(stats.distribution)
      .filter(([_, val]) => (val as number) > 0)
      .sort((a, b) => (b[1] as number) - (a[1] as number));
  }, [stats.distribution]);

  const totalActivities = useMemo(() => {
    return distEntries.reduce((acc, [_, val]) => acc + (val as number), 0);
  }, [distEntries]);

  const matadasGrouped = useMemo(() => {
    const events = groupMatadas(activitiesOfSelectedYear);
    // reverse to show newest first
    return events.sort((a, b) => b.startDate.localeCompare(a.startDate));
  }, [activitiesOfSelectedYear, getDateString]);

  const matadasCount = matadasGrouped.length;
  const showMatadasList = searchParams.get('modal') === 'matadas';
  
  const openMatadasModal = () => {
    setSearchParams(prev => {
      prev.set('modal', 'matadas');
      return prev;
    }, { preventScrollReset: true });
  };
  
  const closeMatadasModal = () => {
    setSearchParams(prev => {
      prev.delete('modal');
      return prev;
    }, { replace: true, preventScrollReset: true });
  };


  // Calculated partners list based on the chosen year's downloaded activities (safe and quick)
  const partnerStats = useMemo(() => {
    const partnersMap: Record<string, { originalName: string, days: Set<string> }> = {};
    
    activitiesOfSelectedYear.forEach(a => {
      const dateStr = getDateString(a.date);
      if (!dateStr) return;

      if (selectedYear !== 'all' && new Date(a.date).getFullYear().toString() !== selectedYear.toString()) return;

      if (a.status === 'Logged') {
        const allP = [a.partners, a.ropePartners].filter(Boolean).join(',');
        if (allP) {
          const partnersList = allP.split(',').map((p: string) => p.trim());
          partnersList.forEach((p: string) => {
            if (!p) return;
            const key = normalizeSearchString(p);
            if (!key) return;
            if (!partnersMap[key]) {
              partnersMap[key] = { originalName: p, days: new Set() };
            } else {
              // Keep the casing with mixed/capital letters if available
              const current = partnersMap[key].originalName;
              if (current === current.toLowerCase() && p !== p.toLowerCase()) {
                partnersMap[key].originalName = p;
              }
            }
            partnersMap[key].days.add(dateStr);
          });
        }
      }
    });

    return Object.values(partnersMap)
      .map(({ originalName, days }) => ({ name: originalName, count: days.size }))
      .sort((a, b) => b.count - a.count)
      .slice(0, 3);
  }, [activitiesOfSelectedYear, getDateString, selectedYear]);

  // Computed list of all partners across ALL activities, with count of unique days, list of activity ids and years
  const allPartners = useMemo(() => {
    const partnersMap: Record<string, { name: string, daysSet: Set<string>, activityIds: string[], years: number[] }> = {};
    
    activities.forEach(a => {
      if (a.status === 'Logged') {
        const allP = [a.partners, a.ropePartners].filter(Boolean).join(',');
        if (allP) {
          const partnersList = allP.split(',').map((p: string) => p.trim()).filter(Boolean);
          const year = a.date ? new Date(a.date).getFullYear() : null;
          const dateStr = getDateString(a.date);
          partnersList.forEach((p: string) => {
            const key = normalizeSearchString(p);
            if (!key) return;
            if (!partnersMap[key]) {
              partnersMap[key] = { name: p, daysSet: new Set<string>(), activityIds: [], years: [] };
            } else {
              // Keep the casing with mixed/capital letters if available
              const current = partnersMap[key].name;
              if (current === current.toLowerCase() && p !== p.toLowerCase()) {
                partnersMap[key].name = p;
              }
            }
            partnersMap[key].daysSet.add(dateStr);
            if (!partnersMap[key].activityIds.includes(a.id)) {
              partnersMap[key].activityIds.push(a.id);
            }
            if (year && !partnersMap[key].years.includes(year)) {
              partnersMap[key].years.push(year);
            }
          });
        }
      }
    });

    // 2. Also populate from saved partnerEmailMap so user sees all linked companions
    if (settings?.partnerEmailMap) {
      Object.keys(settings.partnerEmailMap).forEach(savedName => {
        const key = normalizeSearchString(savedName);
        if (key && !partnersMap[key]) {
          partnersMap[key] = { name: savedName, daysSet: new Set<string>(), activityIds: [], years: [] };
        }
      });
    }

    return Object.values(partnersMap)
      .map(p => ({
        name: p.name,
        count: p.daysSet.size, // Count is unique days!
        activityIds: p.activityIds,
        years: p.years
      }))
      .sort((a, b) => b.count - a.count);
  }, [activities, getDateString, settings?.partnerEmailMap]);

  // Computed list of partners filtered/counted for the selected partner year
  const partnersByYear = useMemo(() => {
    const partnersMap: Record<string, { name: string, daysSet: Set<string>, activityIds: string[], years: number[] }> = {};
    
    activities.forEach(a => {
      if (a.status === 'Logged') {
        const year = a.date ? new Date(a.date).getFullYear() : null;
        if (partnerSelectedYear !== 'all' && year !== partnerSelectedYear) return;

        const allP = [a.partners, a.ropePartners].filter(Boolean).join(',');
        if (allP) {
          const partnersList = allP.split(',').map((p: string) => p.trim()).filter(Boolean);
          const dateStr = getDateString(a.date);
          partnersList.forEach((p: string) => {
            const key = normalizeSearchString(p);
            if (!key) return;
            if (!partnersMap[key]) {
              partnersMap[key] = { name: p, daysSet: new Set<string>(), activityIds: [], years: [] };
            } else {
              const current = partnersMap[key].name;
              if (current === current.toLowerCase() && p !== p.toLowerCase()) {
                partnersMap[key].name = p;
              }
            }
            if (dateStr) {
              partnersMap[key].daysSet.add(dateStr);
            }
            if (!partnersMap[key].activityIds.includes(a.id)) {
              partnersMap[key].activityIds.push(a.id);
            }
            if (year && !partnersMap[key].years.includes(year)) {
              partnersMap[key].years.push(year);
            }
          });
        }
      }
    });

    // If viewing all years, also include saved partners from settings
    if (partnerSelectedYear === 'all' && settings?.partnerEmailMap) {
      Object.keys(settings.partnerEmailMap).forEach(savedName => {
        const key = normalizeSearchString(savedName);
        if (key && !partnersMap[key]) {
          partnersMap[key] = { name: savedName, daysSet: new Set<string>(), activityIds: [], years: [] };
        }
      });
    }

    return Object.values(partnersMap)
      .map(p => ({
        name: p.name,
        count: p.daysSet.size,
        activityIds: p.activityIds,
        years: p.years
      }))
      .sort((a, b) => b.count - a.count);
  }, [activities, getDateString, partnerSelectedYear, settings?.partnerEmailMap]);

  const filteredPartners = useMemo(() => {
    if (!partnerSearch.trim()) return partnersByYear;
    const cleanSearch = normalizeSearchString(partnerSearch);
    return partnersByYear.filter(p => normalizeSearchString(p.name).includes(cleanSearch));
  }, [partnersByYear, partnerSearch]);

  const handleRenamePartner = async (oldName: string, newName: string, activityIds: string[], years: number[]) => {
    const trimmedNew = newName.trim();
    if (!trimmedNew || trimmedNew === oldName) return;
    if (!user) return;
    
    setIsRenaming(true);
    setRenameProgress(language === 'es' ? 'Iniciando actualización...' : 'Starting update...');
    
    try {
      const { doc, writeBatch, increment } = await import('firebase/firestore');
      const batch = writeBatch(db);
      let count = 0;
      const keyToReplace = normalizeSearchString(oldName);
      
      // Batch updates to each activity
      for (const actId of activityIds) {
        const act = activities.find(a => a.id === actId);
        if (!act) continue;
        
        const updatePayload: Record<string, any> = {};

        if (act.partners) {
          const partnersList = act.partners.split(',').map((p: string) => p.trim());
          const updatedList = partnersList.map((p: string) => 
            normalizeSearchString(p) === keyToReplace ? trimmedNew : p
          );
          updatePayload.partners = updatedList.filter(Boolean).join(', ');
        }

        if (act.ropePartners) {
          const ropeList = act.ropePartners.split(',').map((p: string) => p.trim());
          const updatedRopeList = ropeList.map((p: string) => 
            normalizeSearchString(p) === keyToReplace ? trimmedNew : p
          );
          updatePayload.ropePartners = updatedRopeList.filter(Boolean).join(', ');
        }
        
        const actRef = doc(db, 'activities', actId);
        batch.update(actRef, updatePayload);
        
        count++;
        setRenameProgress(
          language === 'es' 
            ? `Preparando actividad ${count} de ${activityIds.length}...` 
            : `Preparing activity ${count} of ${activityIds.length}...`
        );
      }
      
      // Update user_stats increments for each affected year
      years.forEach(year => {
        const statsRef = doc(db, 'user_stats', `${user.uid}_${year}`);
        
        // Find all activities of this year that were affected
        const activitiesInYear = activities.filter(a => 
          activityIds.includes(a.id) && 
          a.date && 
          new Date(a.date).getFullYear() === year
        );
        
        // Count how many times each variation appeared in this year's activities
        const variationCounts: Record<string, number> = {};
        
        activitiesInYear.forEach(a => {
          const allP = [a.partners, a.ropePartners].filter(Boolean).join(',');
          if (allP) {
            const partnersList = allP.split(',').map((p: string) => p.trim()).filter(Boolean);
            partnersList.forEach((p: string) => {
              if (normalizeSearchString(p) === keyToReplace) {
                const sanitized = p.replace(/\./g, '_');
                variationCounts[sanitized] = (variationCounts[sanitized] || 0) + 1;
              }
            });
          }
        });
        
        const updateObj: Record<string, any> = {
          userId: user.uid,
          year: year
        };
        let totalCount = 0;
        Object.entries(variationCounts).forEach(([sanitizedVar, valCount]) => {
          updateObj[`partners.${sanitizedVar}`] = increment(-valCount);
          totalCount += valCount;
        });
        
        if (totalCount > 0) {
          const sanitizedNew = trimmedNew.replace(/\./g, '_');
          updateObj[`partners.${sanitizedNew}`] = increment(totalCount);
          batch.set(statsRef, updateObj, { merge: true });
        }
      });
      
      setRenameProgress(language === 'es' ? 'Guardando en base de datos...' : 'Saving to database...');
      await batch.commit();
      
      showLocalToast(
        language === 'es' 
          ? `Se ha renombrado a "${oldName}" como "${trimmedNew}" correctamente.` 
          : `Successfully renamed "${oldName}" to "${trimmedNew}".`, 
        'success'
      );
      
      setEditingPartnerName(null);
      setNewPartnerName('');
    } catch (err: any) {
      console.error('Error renaming partner:', err);
      showLocalToast(
        language === 'es' 
          ? `Error al renombrar: ${err.message || err}` 
          : `Failed to rename: ${err.message || err}`, 
        'error'
      );
    } finally {
      setIsRenaming(false);
      setRenameProgress('');
    }
  };

  const handleSavePartnerEmail = async (partnerName: string) => {
    if (!user) return;
    const cleanEmail = partnerEmailInput.trim();
    if (cleanEmail && !EMAIL_REGEX.test(cleanEmail)) {
      showLocalToast(
        language === 'es' ? 'Introduce un correo de Google válido' : 'Please enter a valid Google email',
        'error'
      );
      return;
    }
    setIsSavingEmail(true);
    try {
      const res = await savePartnerEmailMapping(
        user.uid,
        partnerName,
        partnerEmailInput,
        settings,
        syncPastEmail,
        activities
      );
      const isUnlinking = !partnerEmailInput.trim();
      showLocalToast(
        language === 'es'
          ? (isUnlinking
              ? `Correo desvinculado de ${partnerName}`
              : `Correo vinculado a ${partnerName}${res.updatedCount > 0 ? ` (${res.updatedCount} actividades actualizadas)` : ''}`)
          : (isUnlinking
              ? `Email unlinked from ${partnerName}`
              : `Email linked to ${partnerName}${res.updatedCount > 0 ? ` (${res.updatedCount} activities updated)` : ''}`),
        'success'
      );
      setEditingEmailPartner(null);
      setPartnerEmailInput('');
    } catch (err: any) {
      console.error('Error saving partner email:', err);
      showLocalToast(language === 'es' ? 'Error al guardar el correo' : 'Error saving email', 'error');
    } finally {
      setIsSavingEmail(false);
    }
  };

  const handleAddNewPartner = async () => {
    if (!user) return;
    const partnerName = newPartnerNameInput.trim();
    const partnerEmail = newPartnerEmailInput.trim();
    if (!partnerName) {
      showLocalToast(
        language === 'es' ? 'Introduce el nombre o apodo del compañero' : 'Please enter partner name or nickname',
        'error'
      );
      return;
    }
    if (partnerEmail && !EMAIL_REGEX.test(partnerEmail)) {
      showLocalToast(
        language === 'es' ? 'Introduce un correo de Google válido' : 'Please enter a valid Google email',
        'error'
      );
      return;
    }
    setIsSavingNewPartner(true);
    try {
      const res = await savePartnerEmailMapping(
        user.uid,
        partnerName,
        partnerEmail,
        settings,
        newPartnerSyncPast,
        activities
      );
      showLocalToast(
        language === 'es'
          ? (partnerEmail
              ? `Compañero "${partnerName}" añadido y vinculado a ${partnerEmail}${res.updatedCount > 0 ? ` (${res.updatedCount} actividades actualizadas)` : ''}`
              : `Compañero "${partnerName}" añadido`)
          : (partnerEmail
              ? `Partner "${partnerName}" added and linked to ${partnerEmail}${res.updatedCount > 0 ? ` (${res.updatedCount} activities updated)` : ''}`
              : `Partner "${partnerName}" added`),
        'success'
      );
      setIsAddingPartner(false);
      setNewPartnerNameInput('');
      setNewPartnerEmailInput('');
    } catch (err: any) {
      console.error('Error saving new partner:', err);
      showLocalToast(language === 'es' ? 'Error al guardar el compañero' : 'Error saving partner', 'error');
    } finally {
      setIsSavingNewPartner(false);
    }
  };

  const confirmDeletePartner = async () => {
    if (!partnerToDelete || !user) return;
    const { name: oldName, activityIds, years } = partnerToDelete;
    setIsDeletingPartner(true);
    try {
      const { doc, writeBatch, increment, setDoc } = await import('firebase/firestore');
      const batch = writeBatch(db);
      const keyToReplace = normalizeSearchString(oldName);

      // 1. Remove from all affected activities
      for (const actId of activityIds) {
        const act = activities.find(a => a.id === actId);
        if (!act) continue;

        const updatePayload: Record<string, any> = {};

        if (act.partners) {
          const partnersList = act.partners.split(',').map((p: string) => p.trim());
          const updatedList = partnersList.filter((p: string) => 
            normalizeSearchString(p) !== keyToReplace
          );
          updatePayload.partners = updatedList.join(', ');
        }

        if (act.ropePartners) {
          const ropeList = act.ropePartners.split(',').map((p: string) => p.trim());
          const updatedRopeList = ropeList.filter((p: string) => 
            normalizeSearchString(p) !== keyToReplace
          );
          updatePayload.ropePartners = updatedRopeList.join(', ');
        }

        const newPartnersStr = updatePayload.partners !== undefined ? updatePayload.partners : (act.partners || '');
        const newRopeStr = updatePayload.ropePartners !== undefined ? updatePayload.ropePartners : (act.ropePartners || '');
        
        // Recompute partnerEmails & partnerEmailMap (solo cordada para actividades con cuerda)
        const isRope = isRopeActivity(act.type);
        const computedEmails = extractPartnerEmails(isRope ? '' : newPartnersStr, newRopeStr, settings?.partnerEmailMap || {}, act.type);
        const computedMap = extractPartnerEmailMapping(isRope ? '' : newPartnersStr, newRopeStr, settings?.partnerEmailMap || {}, act.type);
        
        updatePayload.partnerEmails = computedEmails;
        updatePayload.partnerEmailMap = computedMap;
        updatePayload.updatedAt = new Date().toISOString();

        const actRef = doc(db, 'activities', actId);
        batch.update(actRef, updatePayload);
      }

      // 2. Decrement user_stats for each year
      years.forEach(year => {
        const statsRef = doc(db, 'user_stats', `${user.uid}_${year}`);
        const activitiesInYear = activities.filter(a => 
          activityIds.includes(a.id) && 
          a.date && 
          new Date(a.date).getFullYear() === year
        );
        
        const variationCounts: Record<string, number> = {};
        activitiesInYear.forEach(a => {
          const allP = [a.partners, a.ropePartners].filter(Boolean).join(',');
          if (allP) {
            const partnersList = allP.split(',').map((p: string) => p.trim()).filter(Boolean);
            partnersList.forEach((p: string) => {
              if (normalizeSearchString(p) === keyToReplace) {
                const sanitized = p.replace(/\./g, '_');
                variationCounts[sanitized] = (variationCounts[sanitized] || 0) + 1;
              }
            });
          }
        });
        
        const updateObj: Record<string, any> = { userId: user.uid, year };
        let totalCount = 0;
        Object.entries(variationCounts).forEach(([sanitizedVar, valCount]) => {
          updateObj[`partners.${sanitizedVar}`] = increment(-valCount);
          totalCount += valCount;
        });
        
        if (totalCount > 0) {
          batch.set(statsRef, updateObj, { merge: true });
        }
      });

      // 3. Remove from settings.partnerEmailMap if present
      if (settings?.partnerEmailMap) {
        const newMap = { ...settings.partnerEmailMap };
        let mapChanged = false;
        Object.keys(newMap).forEach(k => {
          if (normalizeSearchString(k) === keyToReplace) {
            delete newMap[k];
            mapChanged = true;
          }
        });
        if (mapChanged) {
          const settingsRef = doc(db, 'settings', user.uid);
          await setDoc(settingsRef, { partnerEmailMap: newMap }, { merge: true });
        }
      }

      await batch.commit();

      showLocalToast(
        language === 'es'
          ? `Se ha eliminado a "${oldName}" de tus actividades y del directorio.`
          : `Removed "${oldName}" from your activities and directory.`,
        'success'
      );
      setPartnerToDelete(null);
      setEditingPartnerName(null);
      setNewPartnerName('');
    } catch (err: any) {
      console.error('Error deleting partner:', err);
      showLocalToast(
        language === 'es' ? `Error al eliminar compañero: ${err.message || err}` : `Error deleting partner: ${err.message || err}`,
        'error'
      );
    } finally {
      setIsDeletingPartner(false);
    }
  };
  
  const typeActivities = useMemo(() => {
    if (!selectedType) return [];
    return activitiesOfSelectedYear.filter(a => (a.type || 'Other') === selectedType);
  }, [activitiesOfSelectedYear, selectedType]);

  const createPieChartIcon = useCallback((acts: any[], size: number) => {
    const total = acts.length;
    if (total === 1) {
      const color = getActivityColor(normalizeActivityType(acts[0].type));
      return L.divIcon({
        className: 'custom-leaflet-marker',
        html: `<div style="background-color: ${color}; width: ${size}px; height: ${size}px; border-radius: 50%; border: 2px solid white; box-shadow: 0 2px 4px rgba(0,0,0,0.4);"></div>`,
        iconSize: [size, size],
        iconAnchor: [size/2, size/2],
        popupAnchor: [0, -size/2],
        customActs: acts
      } as any);
    }

    const colorCounts: Record<string, number> = {};
    acts.forEach(act => {
      const type = normalizeActivityType(act.type);
      const color = getActivityColor(type);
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
      html: `<div style="width: ${size}px; height: ${size}px; border-radius: 50%; background: ${gradient}; display: flex; align-items: center; justify-content: center; box-shadow: 0 2px 5px rgba(0,0,0,0.4);">
               <div style="width: ${innerSize}px; height: ${innerSize}px; background: white; border-radius: 50%; display: flex; align-items: center; justify-content: center; font-size: ${size > 40 ? 14 : 11}px; font-weight: bold; color: #333;">
                 ${total}
               </div>
             </div>`,
      iconSize: [size, size],
      iconAnchor: [size/2, size/2],
      popupAnchor: [0, -size/2],
      customActs: acts
    } as any);
  }, [getActivityColor]);

  const createClusterCustomIcon = useCallback(function (cluster: any) {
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
  }, [createPieChartIcon]);

  const markerData = useMemo(() => {
    const geocodeCache: Record<string, { lat: number, lng: number }> = JSON.parse(localStorage.getItem('geocodeCache') || '{}');
    const grouped: Record<string, {lat: number, lng: number, locString: string, acts: any[], color: string, groupKey: string}> = {};

    activitiesOfSelectedYear.forEach(a => {
      let lat: number | null = null;
      let lng: number | null = null;
      let locString = '';

      if (typeof a.location?.lat === 'number' && typeof a.location?.lng === 'number') {
        lat = a.location.lat;
        lng = a.location.lng;
        locString = `COORD:${lat},${lng}`;
      } else {
        locString = [a.location?.area, a.location?.town, a.location?.range, a.location?.country]
          .filter(Boolean)
          .join(', ');
        if (geocodeCache[locString]) {
          lat = geocodeCache[locString].lat;
          lng = geocodeCache[locString].lng;
        }
      }

      if (lat !== null && lng !== null) {
        const type = normalizeActivityType(a.type);
        const rLat = Math.round(lat * 1000) / 1000;
        const rLng = Math.round(lng * 1000) / 1000;
        const groupKey = `${rLat},${rLng}|TYPE:${type}`;
        
        if (!grouped[groupKey]) {
          grouped[groupKey] = {
            lat,
            lng,
            locString,
            acts: [],
            color: getActivityColor(type),
            groupKey
          };
        }
        grouped[groupKey].acts.push(a);
      }
    });

    return Object.values(grouped);
  }, [activitiesOfSelectedYear, getActivityColor]);

  const removeMapParams = useCallback(() => {
    triggerPopupClose();
    setModalTransition({ type: 'spring', damping: 25, stiffness: 200 });
    const newParams = new URLSearchParams(searchParams);
    newParams.delete('lat');
    newParams.delete('lng');
    newParams.delete('mapType');
    setSearchParams(newParams, { replace: true, preventScrollReset: true });
  }, [searchParams, setSearchParams]);

  const setMapParams = useCallback((lat: number, lng: number, mapType: string) => {
    triggerPopupOpen();
    setModalTransition({ type: 'spring', damping: 25, stiffness: 200 });
    const newParams = new URLSearchParams(searchParams);
    newParams.set('lat', lat.toString());
    newParams.set('lng', lng.toString());
    newParams.set('mapType', mapType);
    setSearchParams(newParams, { preventScrollReset: true });
  }, [searchParams, setSearchParams]);

  // Sync selectedLocation state with URL search parameters (lat, lng, mapType)
  useEffect(() => {
    // Only synchronize state to URL if markerData has loaded to avoid clearing query params on mount
    if (markerData.length === 0) return;

    const latParam = searchParams.get('lat');
    const lngParam = searchParams.get('lng');
    const mapTypeParam = searchParams.get('mapType');
    if (latParam && lngParam) {
      const lat = parseFloat(latParam);
      const lng = parseFloat(lngParam);
      if (!isNaN(lat) && !isNaN(lng)) {
        const found = markerData.find(m => {
          const latMatch = Math.abs(m.lat - lat) < 0.00005;
          const lngMatch = Math.abs(m.lng - lng) < 0.00005;
          if (!latMatch || !lngMatch) return false;
          if (mapTypeParam) {
            const normalizedMType = m.groupKey.split('|TYPE:')[1];
            return normalizedMType === mapTypeParam;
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

  // Ensure hardware/gesture back buttons always close open modals instead of navigating away
  useModalBackHandler(!!selectedMatadaId, () => setSelectedMatadaId(null), { id: 'stats-matada-detail' });
  useModalBackHandler(!!selectedHeatmapDate, () => setSelectedHeatmapDate(null), { id: 'stats-heatmap-date' });
  useModalBackHandler(showPartnerManager, () => setShowPartnerManager(false), { id: 'stats-partner-manager' });
  useModalBackHandler(showMatadasList, closeMatadasModal, { id: 'stats-matadas-list', skipHistoryPush: true });
  useModalBackHandler(!!selectedLocation, () => {
    setModalTransition({ duration: 0.05 });
    setSearchParams(prev => {
      const copy = new URLSearchParams(prev);
      copy.delete('lat');
      copy.delete('lng');
      copy.delete('mapType');
      return copy;
    }, { replace: true, preventScrollReset: true });
  }, { id: 'stats-location-modal', skipHistoryPush: true });
  useModalBackHandler(!!selectedType, () => setSelectedType(null), { id: 'stats-type-subview', lockScroll: false, skipHistoryPush: true });

  if (selectedType) {
    return (
      <TypeStats 
        type={selectedType} 
        activities={typeActivities} 
        color={getActivityColor(selectedType)} 
        onBack={() => {
          triggerImpact('light');
          setSelectedType(null);
        }} 
      />
    );
  }

  const updateExistingMatadaName = async (dayActivities: any[]) => {
    try {
      sessionStorage.setItem('user-initiated-write', 'true');
      window.dispatchEvent(new CustomEvent('user-initiated-write'));
      const batch = writeBatch(db);
      const newName = tempMatadaName.trim();
      dayActivities.forEach(a => {
        if (a.isMatada) {
          batch.update(doc(db, 'activities', a.id), {
            matadaName: newName || null,
            isMatada: newName ? true : false,
            updatedAt: new Date().toISOString()
          });
        }
      });
      await batch.commit();
      setEditingMatada(false);
      if (!newName) {
        setSelectedMatadaId(null);
      }
    } catch (error) {
      console.error('Error updating existing matada name', error);
    }
  };

  const renderMatadaModal = () => {
    if (!selectedMatadaId) return null;
    const dayGroup = matadasGrouped.find(g => g.id === selectedMatadaId);
    if (!dayGroup) return null;
    const dayActivities = dayGroup.acts;
    const existingMatadaName = dayGroup.matadaName;
    const isMultiDay = dayGroup.startDate !== dayGroup.endDate;
    const displayDate = isMultiDay 
      ? `${formatSafeDate(dayGroup.startDate, 'd MMM yyyy')} - ${formatSafeDate(dayGroup.endDate, 'd MMM yyyy')}`
      : formatSafeDate(dayGroup.startDate, 'EEEE, d MMMM');
    const displaySubDate = isMultiDay ? (t('activitiesForDay') || 'Actividades de la matada') : (existingMatadaName ? formatSafeDate(dayGroup.startDate, 'EEEE, d MMMM') : (t('activitiesForDay') || 'Actividades del día'));


    let bikeKm = 0;
    let bikeElev = 0;
    let bikeCount = 0;
    let hikeKm = 0;
    let hikeElev = 0;
    let hikeCount = 0;
    let climbElev = 0;
    let climbCount = 0;
    let maxGrade = '';
    const grades: string[] = [];
    const otherCategoryMap: Record<string, { type: string; km: number; elev: number; count: number }> = {};

    dayActivities.forEach((a: any) => {
      const t = normalizeActivityType(a.type);
      if (t === 'Bicicleta') {
        bikeCount++;
        bikeKm += a.performance?.distanceKm || 0;
        bikeElev += a.performance?.elevationGainM || 0;
      } else if (t === 'Andar' || t === 'Approach') {
        hikeCount++;
        hikeKm += a.performance?.distanceKm || 0;
        hikeElev += a.performance?.elevationGainM || 0;
      } else if (['Clásica', 'Deportiva', 'Multilargo', 'Bloque', 'Psicobloc', 'Artificial', 'Hielo', 'Dry tooling', 'Mixto', 'Vía ferrata'].includes(t)) {
        climbCount++;
        climbElev += a.performance?.elevationGainM || 0;
        if (a.technical?.grade && a.technical.grade !== '-') {
          grades.push(a.technical.grade);
        }
      } else {
        if (!otherCategoryMap[t]) {
          otherCategoryMap[t] = { type: t, km: 0, elev: 0, count: 0 };
        }
        otherCategoryMap[t].count++;
        otherCategoryMap[t].km += a.performance?.distanceKm || 0;
        otherCategoryMap[t].elev += a.performance?.elevationGainM || 0;
      }
    });
    
    grades.sort();
    if (grades.length > 0) maxGrade = grades[grades.length - 1];

    interface SummaryCardItem {
      id: string;
      title: string;
      primary: string;
      unit?: string;
      secondary?: string | null;
      isGrade?: boolean;
    }

    const summaryCards: SummaryCardItem[] = [];

    const locale = language === 'es' ? 'es-ES' : language === 'fr' ? 'fr-FR' : 'en-US';
    const fmtDec = (val: number) => new Intl.NumberFormat(locale, { minimumFractionDigits: 1, maximumFractionDigits: 1 }).format(val);
    const fmtInt = (val: number) => new Intl.NumberFormat(locale, { maximumFractionDigits: 0 }).format(val);

    if (bikeCount > 0) {
      summaryCards.push({
        id: 'bike',
        title: language === 'es' ? 'Bici' : language === 'fr' ? 'Vélo' : 'Bike',
        primary: bikeKm > 0 ? fmtDec(bikeKm) : fmtInt(bikeCount),
        unit: bikeKm > 0 ? 'km' : (language === 'es' ? 'act' : 'acts'),
        secondary: bikeElev > 0 ? `${fmtInt(bikeElev)}m+` : null
      });
    }

    if (hikeCount > 0) {
      summaryCards.push({
        id: 'hike',
        title: language === 'es' ? 'Andar' : language === 'fr' ? 'Marche' : 'Hike',
        primary: hikeKm > 0 ? fmtDec(hikeKm) : fmtInt(hikeCount),
        unit: hikeKm > 0 ? 'km' : (language === 'es' ? 'act' : 'acts'),
        secondary: hikeElev > 0 ? `${fmtInt(hikeElev)}m+` : null
      });
    }

    if (climbCount > 0 || grades.length > 0 || climbElev > 0) {
      summaryCards.push({
        id: 'climb',
        title: language === 'es' ? 'Escalada' : language === 'fr' ? 'Escalade' : 'Climbing',
        primary: maxGrade || (climbCount > 0 ? fmtInt(climbCount) : '-'),
        unit: maxGrade ? '' : (language === 'es' ? 'vías' : 'routes'),
        secondary: climbElev > 0 ? `${fmtInt(climbElev)}m+` : null,
        isGrade: !!maxGrade
      });
    }

    Object.values(otherCategoryMap).forEach(other => {
      summaryCards.push({
        id: other.type,
        title: other.type,
        primary: other.km > 0 ? fmtDec(other.km) : fmtInt(other.count),
        unit: other.km > 0 ? 'km' : (language === 'es' ? 'act' : 'acts'),
        secondary: other.elev > 0 ? `${fmtInt(other.elev)}m+` : null
      });
    });

    return (
      <div className="fixed inset-0 z-[110] flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm" onClick={() => setSelectedMatadaId(null)}>
        <motion.div 
          initial={{ opacity: 0, scale: 0.95, y: 20 }}
          animate={{ opacity: 1, scale: 1, y: 0 }}
          exit={{ opacity: 0, scale: 0.95, y: 20 }}
          onClick={e => e.stopPropagation()}
          className="bg-surface-container-lowest rounded-3xl w-full max-w-md overflow-hidden shadow-2xl border border-outline-variant/10 flex flex-col max-h-[85dvh]"
        >
          <div className="px-5 py-4 border-b border-outline-variant/10 flex items-center justify-between bg-surface-container-lowest gap-3 shrink-0">
            <div className="min-w-0">
              <h4 className="text-xl font-black text-primary tracking-tight truncate">
                {existingMatadaName || displayDate}
              </h4>
              <p className="text-xs font-bold text-on-surface-variant uppercase tracking-widest">
                {existingMatadaName ? displayDate : displaySubDate}
              </p>
            </div>
            <button onClick={() => setSelectedMatadaId(null)} aria-label="Cerrar" className="w-10 h-10 rounded-full bg-surface-container-high/80 hover:bg-surface-container-highest text-on-surface-variant hover:text-on-surface flex items-center justify-center transition-colors active:scale-95 shrink-0 cursor-pointer">
              <span className="material-symbols-outlined text-[20px] leading-none">close</span>
            </button>
          </div>
          
          <div className="p-5 space-y-4 overflow-y-auto">
            <div className="bg-gradient-to-br from-yellow-500/10 to-transparent border border-yellow-500/10 rounded-2xl p-4 flex flex-col gap-3">
              <div className="flex items-center justify-between gap-2 border-b border-yellow-500/10 pb-2 mb-1">
                {editingMatada ? (
                  <div className="flex items-center gap-2 w-full animate-in fade-in duration-150">
                    <input 
                      type="text"
                      value={tempMatadaName}
                      onChange={(e) => setTempMatadaName(e.target.value)}
                      placeholder="Nombre (vacío para eliminar)"
                      className="bg-surface-container-lowest border border-white/5 rounded-xl px-3 py-1.5 text-xs font-bold text-on-surface focus:outline-none focus:ring-2 focus:ring-yellow-500/50 flex-grow"
                      autoFocus
                    />
                    <button 
                      onClick={() => updateExistingMatadaName(dayActivities)}
                      className="bg-yellow-500 hover:bg-yellow-400 text-yellow-950 font-black px-2.5 py-1.5 rounded-lg text-xs tracking-wide"
                    >
                      OK
                    </button>
                    <button 
                      onClick={() => setEditingMatada(false)}
                      className="bg-surface-container-high hover:bg-surface-container-highest px-2.5 py-1.5 rounded-lg text-xs font-bold text-on-surface"
                    >
                      ✕
                    </button>
                  </div>
                ) : (
                  <div className="flex items-center justify-between w-full group animate-in fade-in duration-150">
                    <div className="flex items-center gap-2">
                      <div className="w-6 h-6 rounded-lg bg-gradient-to-br from-yellow-400 to-yellow-600 flex items-center justify-center text-yellow-950 shadow-sm">
                        <span className="material-symbols-outlined text-[14px]">bolt</span>
                      </div>
                      <h5 className="font-bold text-yellow-700 dark:text-yellow-500 text-sm tracking-tight truncate max-w-[200px]">
                        {existingMatadaName || "Actividad Combinada"}
                      </h5>
                    </div>
                    <button 
                      onClick={() => {
                        setEditingMatada(true);
                        setTempMatadaName(existingMatadaName);
                      }}
                      className="text-on-surface-variant hover:text-on-surface opacity-60 hover:opacity-100 transition-opacity p-1 hover:bg-white/5 rounded-md flex items-center"
                      title="Editar nombre"
                    >
                      <span className="material-symbols-outlined text-sm">edit</span>
                    </button>
                  </div>
                )}
              </div>
              {summaryCards.length > 0 && (
                <div className={`grid gap-2 ${
                  summaryCards.length === 1 ? 'grid-cols-1' :
                  summaryCards.length === 2 ? 'grid-cols-2' :
                  summaryCards.length === 3 ? 'grid-cols-3' :
                  'grid-cols-2 sm:grid-cols-4'
                }`}>
                  {summaryCards.map(card => (
                    <div key={card.id} className="bg-surface-container-lowest/50 p-2.5 rounded-xl flex flex-col justify-center items-center border border-white/5">
                      <span className="text-xs font-bold text-on-surface-variant uppercase tracking-wider block mb-0.5">{card.title}</span>
                      <div className="flex items-baseline gap-1">
                        <span className={`font-black ${card.isGrade ? 'text-primary text-xl' : 'text-on-surface text-lg'}`}>{card.primary}</span>
                        {card.unit && <span className="text-xs font-bold text-on-surface-variant">{card.unit}</span>}
                      </div>
                      {card.secondary && <div className="text-xs font-bold text-tertiary">{card.secondary}</div>}
                    </div>
                  ))}
                </div>
              )}
            </div>
            
            {(() => {
              const actsByDate: Record<string, any[]> = {};
              dayActivities.forEach((act: any) => {
                const d = act.date ? (typeof act.date === 'string' ? act.date.split('T')[0] : new Date(act.date).toISOString().split('T')[0]) : 'unknown';
                if (!actsByDate[d]) actsByDate[d] = [];
                actsByDate[d].push(act);
              });
              
              const sortedDates = Object.keys(actsByDate).sort();
              
              return sortedDates.map((dateStr, index) => (
                <div key={dateStr} className="mb-4">
                  {sortedDates.length > 1 && (
                    <h6 className="text-xs font-black uppercase tracking-widest text-yellow-600 dark:text-yellow-500 mb-2 pl-2">
                      Día {index + 1}: {formatSafeDate(dateStr, 'dd MMM')}
                    </h6>
                  )}
                  {actsByDate[dateStr].map(activity => (
                    <Link 
                      key={activity.id} 
                      to={`/activity/${activity.id}`}
                      onClick={() => sessionStorage.setItem('stats-scroll', window.scrollY.toString())}
                      className="flex items-center gap-4 p-4 rounded-3xl bg-surface-container-low hover:bg-surface-container-high transition-all border border-white/5 group shadow-sm mb-2"
                    >
                      <div className={`w-12 h-12 rounded-xl overflow-hidden flex-shrink-0 flex items-center justify-center ${activity.imageUrl ? 'bg-surface-container-highest' : 'bg-[#1A4A8A]'}`}>
                        {activity.imageUrl ? (
                          <SafeImage src={activity.imageUrl} alt={activity.name} className="w-full h-full object-cover" transformations="w_200,q_auto,f_auto" />
                        ) : (
                          <img src={PLACEHOLDER_IMAGE} alt="Placeholder" className="w-full h-full object-contain" referrerPolicy="no-referrer" />
                        )}
                      </div>
                      <div className="flex-grow min-w-0">
                        <div className="flex items-center gap-2 mb-0.5">
                          <span className="w-2 h-2 rounded-full bg-yellow-500"></span>
                          <span className="text-[9px] min-[400px]:text-[10px] sm:text-xs flex items-center gap-0.5 font-black uppercase tracking-wider text-yellow-600 dark:text-yellow-500 max-w-[100px] min-[400px]:max-w-[140px] sm:max-w-none">
                            <span className="truncate">{getTranslatedType(activity.type)}</span>
                            <span className="material-symbols-outlined text-[10px] sm:text-xs shrink-0">bolt</span>
                          </span>
                          {activity.isPendingOffline && (
                            <span className="inline-flex items-center gap-0.5 text-[9px] font-bold text-amber-600 dark:text-amber-400 bg-amber-500/10 border border-amber-500/20 px-1.5 py-0.5 rounded shrink-0">
                              <span className="material-symbols-outlined text-[10px] animate-pulse">cloud_sync</span>
                              <span>Pendiente de sincronizar</span>
                            </span>
                          )}
                        </div>
                        <h5 className="font-bold text-on-surface truncate">{activity.name}</h5>
                      </div>
                      {shouldDisplayGrade(activity.type, activity.technical?.grade) && (
                        <div className="shrink-0 px-1.5 py-0.5 sm:px-2 sm:py-1 bg-primary/10 rounded-lg text-[10px] sm:text-xs font-black text-primary border border-primary/20">
                          {activity.technical.grade}
                        </div>
                      )}
                      <span className="material-symbols-outlined text-outline/40 group-hover:text-primary transition-colors ml-2">arrow_forward</span>
                    </Link>
                  ))}
                </div>
              ));
            })()}
          </div>
        </motion.div>
      </div>
    );
  };

  const renderHeatmapDayModal = () => {
    if (!selectedHeatmapDate) return null;

    const dayActivities = activities.filter(a => {
      if (a.status !== 'Logged') return false;
      const d = getDateString(a.date);
      return d === selectedHeatmapDate;
    });

    if (dayActivities.length === 0) return null;

    return (
      <div 
        className="fixed inset-0 z-[120] flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm" 
        onClick={() => setSelectedHeatmapDate(null)}
      >
        <motion.div 
          initial={{ opacity: 0, scale: 0.95, y: 20 }}
          animate={{ opacity: 1, scale: 1, y: 0 }}
          exit={{ opacity: 0, scale: 0.95, y: 20 }}
          onClick={e => e.stopPropagation()}
          className="bg-surface-container-lowest rounded-3xl w-full max-w-md overflow-hidden shadow-2xl border border-outline-variant/10 flex flex-col max-h-[85dvh]"
        >
          <div className="px-5 py-4 border-b border-outline-variant/10 flex items-center justify-between bg-surface-container-lowest shrink-0 gap-3">
            <div className="min-w-0">
              <h4 className="text-xl font-black text-primary tracking-tight truncate">
                {formatSafeDate(selectedHeatmapDate, 'EEEE, d MMMM yyyy')}
              </h4>
              <p className="text-xs font-bold text-on-surface-variant uppercase tracking-widest mt-0.5">
                {dayActivities.length} {dayActivities.length === 1 ? (language === 'es' ? 'Actividad' : 'Activity') : (language === 'es' ? 'Actividades' : 'Activities')}
              </p>
            </div>
            <button 
              onClick={() => setSelectedHeatmapDate(null)} 
              aria-label="Cerrar"
              className="w-10 h-10 rounded-full bg-surface-container-high/80 hover:bg-surface-container-highest text-on-surface-variant hover:text-on-surface flex items-center justify-center transition-colors active:scale-95 shrink-0 cursor-pointer"
            >
              <span className="material-symbols-outlined text-[20px] leading-none">close</span>
            </button>
          </div>
          
          <div className="p-5 space-y-3 overflow-y-auto min-h-0 bg-surface/50">
            {dayActivities.map((a: any) => (
              <Link 
                key={a.id} 
                to={`/activity/${a.id}`} 
                onClick={() => {
                  setSelectedHeatmapDate(null);
                  sessionStorage.setItem('stats-scroll', window.scrollY.toString());
                }} 
                className="bg-surface-container-low p-4 rounded-2xl border border-white/5 shadow-sm flex items-center justify-between hover:bg-surface-container-high active:scale-[0.98] transition-all group"
              >
                <div>
                  <p className="font-bold text-on-surface mb-0.5 group-hover:text-primary transition-colors">{a.name}</p>
                  <div className="flex flex-wrap items-center gap-2 mt-1">
                    <span 
                      className="text-xs font-black uppercase tracking-wider text-white px-2 py-0.5 rounded-full" 
                      style={{ backgroundColor: getActivityColor(a.type) }}
                    >
                      {getTranslatedType(normalizeActivityType(a.type))}
                    </span>
                    {a.technical?.grade && (
                      <span className="text-xs font-bold bg-surface-container-high text-on-surface px-2 py-0.5 rounded-lg border border-white/5 inline-flex items-center gap-1">
                        <span>{a.technical.grade}</span>
                        {isValidSent(a.technical?.sent) && (
                          <span 
                            className="material-symbols-outlined text-[13px] text-emerald-600/90 dark:text-emerald-400/90 shrink-0 select-none"
                            style={{ fontVariationSettings: '"FILL" 1' }}
                            title={language === 'es' ? `Actividad encadenada: ${a.technical.sent}` : `Sent: ${a.technical.sent}`}
                          >
                            check_circle
                          </span>
                        )}
                      </span>
                    )}
                    {isValidSent(a.technical?.sent) ? (
                      <span 
                        className="inline-flex items-center gap-1 text-[10px] font-black uppercase tracking-wider px-2 py-0.5 rounded-md bg-emerald-500/15 text-emerald-700 dark:text-emerald-400 border border-emerald-500/30 shadow-2xs"
                        title={language === 'es' ? `Encadenada: ${a.technical.sent}` : `Sent: ${a.technical.sent}`}
                      >
                        <span className="material-symbols-outlined text-[11px] shrink-0" style={{ fontVariationSettings: '"FILL" 1' }}>
                          check_circle
                        </span>
                        <span>{a.technical.sent}</span>
                      </span>
                    ) : isGradeActivity(a.type) ? (
                      <span 
                        className="inline-flex items-center gap-1 text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded-md bg-surface-container-high/80 text-on-surface-variant/75 border border-outline-variant/15"
                        title={language === 'es' ? 'No encadenada' : 'Not sent'}
                      >
                        <span className="material-symbols-outlined text-[11px] shrink-0 text-on-surface-variant/50">
                          radio_button_unchecked
                        </span>
                        <span>{language === 'es' ? 'No encadenado' : language === 'fr' ? 'Non enchaîné' : 'Not sent'}</span>
                      </span>
                    ) : null}
                    {a.technical?.attempts && a.technical.attempts !== '0' && a.technical.attempts !== '-' && (
                      <span 
                        className="text-[10px] font-bold uppercase tracking-wider px-1.5 py-0.5 rounded-md bg-surface-container-highest text-on-surface-variant/80"
                        title={language === 'es' ? `${a.technical.attempts} intentos/pegues` : `${a.technical.attempts} attempts`}
                      >
                        {a.technical.attempts} {Number(a.technical.attempts) === 1 ? (language === 'es' ? 'pegue' : 'att') : (language === 'es' ? 'pegues' : 'atts')}
                      </span>
                    )}
                    {a.technical?.style && (
                      <span className="text-xs font-medium text-on-surface-variant">
                        {a.technical.style}
                      </span>
                    )}
                    {a.isPendingOffline && (
                      <span className="text-[10px] font-bold text-amber-600 dark:text-amber-400 bg-amber-500/10 border border-amber-500/20 px-1.5 py-0.5 rounded flex items-center gap-1 shrink-0">
                        <span className="material-symbols-outlined text-[12px] animate-pulse">cloud_sync</span>
                        <span>Pendiente de sincronizar</span>
                      </span>
                    )}
                  </div>
                  {a.location?.area && (
                    <p className="text-xs text-on-surface-variant/80 font-medium mt-1.5 flex items-center gap-1">
                      <span className="material-symbols-outlined text-xs">location_on</span>
                      {a.location.area}
                    </p>
                  )}
                </div>
                <span className="material-symbols-outlined text-outline/40 group-hover:text-primary transition-colors">arrow_forward</span>
              </Link>
            ))}
          </div>
        </motion.div>
      </div>
    );
  };

  return (
    <div className="pb-12">
      <section className="alpine-page-heading mobile-page-heading">
        <div className="min-w-0">
          <h1 className="screen-title text-on-surface">{t('yearInReview')}</h1>
          {activities.some(a => a.isPendingOffline) && (
            <div className="mt-1.5 inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-amber-500/10 border border-amber-500/20 text-amber-600 dark:text-amber-400 text-xs font-bold">
              <span className="material-symbols-outlined text-[15px] animate-pulse">cloud_sync</span>
              <span>Pendiente de sincronizar</span>
            </div>
          )}
        </div>
        <select 
          value={selectedYear} 
          onChange={(e) => {
            triggerSelection();
            const val = e.target.value;
            const yr = val === 'all' ? 'all' : parseInt(val, 10);
            setSelectedYear(yr);
            setShouldFitBounds(true);
            sessionStorage.removeItem('statsMapState');
            sessionStorage.removeItem('statsSelectedLocationKey');
          }}
          aria-label={language === 'es' ? 'Año' : language === 'fr' ? 'Année' : 'Year'}
          className="alpine-control bg-surface-container-lowest border border-outline-variant/35 rounded-xl px-3.5 py-2 text-sm font-bold text-primary focus:ring-2 focus:ring-primary/20 shadow-sm outline-none cursor-pointer shrink-0"
        >
          {availableYears.map(year => (
            <option key={year} value={year}>{year}</option>
          ))}
          <option value="all">{t('all') || 'Todos'}</option>
        </select>
      </section>

      <div className="alpine-panel alpine-metrics metric-overview grid grid-cols-2 md:grid-cols-4 mb-6 sm:mb-8">
        <div className="min-w-0">
          <div className="w-7 h-7 rounded-lg bg-primary/10 flex items-center justify-center text-primary shrink-0">
            <span className="material-symbols-outlined text-xl sm:text-2xl">calendar_month</span>
          </div>
          <div className="min-w-0">
            <p className="text-[9px] sm:text-[10px] font-extrabold uppercase tracking-[0.12em] text-on-surface-variant/85 mb-0.5 truncate">{t('totalDays')}</p>
            <p className="text-xl sm:text-3xl font-black text-on-surface font-headline truncate">{new Intl.NumberFormat(language === 'es' ? 'es-ES' : language === 'fr' ? 'fr-FR' : 'en-US', { maximumFractionDigits: 0 }).format(stats.totalDays)}</p>
          </div>
        </div>

        <div className="min-w-0">
          <div className="w-7 h-7 rounded-lg bg-primary/10 flex items-center justify-center text-primary shrink-0">
            <span className="material-symbols-outlined text-xl sm:text-2xl">route</span>
          </div>
          <div className="min-w-0">
            <p className="text-[9px] sm:text-[10px] font-extrabold uppercase tracking-[0.12em] text-on-surface-variant/85 mb-0.5 truncate">{t('distanceKm')}</p>
            <p className="text-xl sm:text-3xl font-black text-on-surface font-headline truncate">{new Intl.NumberFormat(language === 'es' ? 'es-ES' : language === 'fr' ? 'fr-FR' : 'en-US', { minimumFractionDigits: 0, maximumFractionDigits: 1 }).format(Number(stats.totalDistance) || 0)} <span className="text-xs sm:text-sm font-bold text-on-surface-variant">km</span></p>
          </div>
        </div>

        <div className="min-w-0">
          <div className="w-7 h-7 rounded-lg bg-primary/10 flex items-center justify-center text-primary shrink-0">
            <span className="material-symbols-outlined text-xl sm:text-2xl">trending_up</span>
          </div>
          <div className="min-w-0">
            <p className="text-[9px] sm:text-[10px] font-extrabold uppercase tracking-[0.12em] text-on-surface-variant/85 mb-0.5 truncate">{t('totalVertical')}</p>
            <p className="text-xl sm:text-3xl font-black text-on-surface font-headline truncate">{new Intl.NumberFormat(language === 'es' ? 'es-ES' : language === 'fr' ? 'fr-FR' : 'en-US', { maximumFractionDigits: 0 }).format(stats.totalElevation)} <span className="text-xs sm:text-sm font-bold text-on-surface-variant">m</span></p>
          </div>
        </div>

        <div
          role={matadasCount > 0 ? 'button' : undefined}
          tabIndex={matadasCount > 0 ? 0 : undefined}
          onClick={() => {
            if (matadasCount > 0) openMatadasModal();
          }}
          onKeyDown={(e) => {
            if (matadasCount > 0 && (e.key === 'Enter' || e.key === ' ')) {
              e.preventDefault();
              openMatadasModal();
            }
          }}
          className={`min-w-0 !bg-amber-500/8 dark:!bg-amber-500/10 transition-colors ${matadasCount > 0 ? 'cursor-pointer hover:!bg-amber-500/14 active:!bg-amber-500/18' : ''}`}
        >
          <div className="flex items-center justify-between gap-2 text-amber-600 dark:text-amber-400">
            <span className="material-symbols-outlined text-xl sm:text-2xl">bolt</span>
            {matadasCount > 0 && (
              <span className="material-symbols-outlined text-base opacity-70" aria-hidden="true">chevron_right</span>
            )}
          </div>
          <div className="min-w-0">
            <p className="text-[9px] sm:text-[10px] font-extrabold uppercase tracking-[0.12em] text-amber-800 dark:text-amber-400 mb-0.5 truncate">Matadas</p>
            <p className="text-xl sm:text-3xl font-black text-amber-900 dark:text-amber-300 font-headline truncate">{matadasCount}</p>
          </div>
        </div>
      </div>

      <section className="alpine-panel p-4 sm:p-6 mb-8">
        <div className="mb-5">
          <div>
            <h2 className="text-xl font-extrabold text-on-surface">
              {t('activityTypesTitle')}
            </h2>
          </div>
        </div>
        
        {totalActivities === 0 ? (
          <div className="flex flex-col items-center justify-center py-16 text-center relative z-10">
            <span className="material-symbols-outlined text-on-surface-variant/20 text-7xl mb-4">analytics</span>
            <p className="text-sm font-bold text-on-surface-variant">
              {language === 'es' ? 'No hay actividades registradas en este período' : language === 'fr' ? 'Aucune activité enregistrée sur cette période' : 'No activities logged in this period'}
            </p>
          </div>
        ) : (
          <div className="flex flex-col lg:flex-row items-center justify-center gap-6 sm:gap-12 lg:gap-16 relative z-10">
            
            {/* Donut Chart Visual Wrapper */}
            <div className="relative w-[200px] h-[200px] sm:w-[260px] sm:h-[260px] flex items-center justify-center shrink-0">
              
              <svg aria-hidden="true" focusable="false" viewBox="0 0 100 100" className="w-full h-full transform -rotate-90 relative z-10">
                {/* Background tracks */}
                <circle
                  cx="50"
                  cy="50"
                  r={38}
                  fill="none"
                  stroke="currentColor"
                  strokeWidth={5}
                  className="text-on-surface-variant/5"
                />
                
                {/* Active Segment Circles with Colliding Edges */}
                {(() => {
                  let accumulatedDistance = 0;
                  const radius = 38;
                  const strokeWidth = 5.5;
                  const circumference = 2 * Math.PI * radius; // ~238.76
                  
                  return distEntries.map(([key, value]) => {
                    const count = value as number;
                    const percentage = count / totalActivities;
                    const strokeLength = percentage * circumference;
                    
                    const strokeOffset = -accumulatedDistance;
                    accumulatedDistance += strokeLength;
                    
                    const isHovered = hoveredType === key;
                    const isAnyHovered = hoveredType !== null;
                    const isOtherHovered = isAnyHovered && !isHovered;
                    const color = getActivityColor(key);
                    
                    return (
                      <circle
                        key={key}
                        cx="50"
                        cy="50"
                        r={radius}
                        fill="none"
                        stroke={color}
                        strokeWidth={isHovered ? strokeWidth + 1.5 : strokeWidth}
                        strokeDasharray={`${strokeLength} ${circumference}`}
                        strokeDashoffset={strokeOffset}
                        strokeLinecap="butt"
                        className="transition-all duration-300 cursor-pointer origin-center"
                        style={{
                          opacity: isOtherHovered ? 0.6 : 1
                        }}
                        onMouseEnter={() => setHoveredType(key)}
                        onMouseLeave={() => setHoveredType(null)}
                        onClick={() => {
                          triggerImpact('light');
                          setSelectedType(key);
                        }}
                      />
                    );
                  });
                })()}
              </svg>
              
              {/* Inner content display */}
              <div className="absolute w-[130px] h-[130px] sm:w-[174px] sm:h-[174px] rounded-full flex flex-col items-center justify-center z-20 overflow-hidden pointer-events-none">
                
                <div className="px-2 sm:px-4 text-center pointer-events-none select-none relative z-10 w-full">
                  <AnimatePresence mode="wait">
                    {hoveredType ? (
                      <motion.div
                        key={hoveredType}
                        initial={{ opacity: 0, y: 8, scale: 0.95 }}
                        animate={{ opacity: 1, y: 0, scale: 1 }}
                        exit={{ opacity: 0, y: -8, scale: 0.95 }}
                        transition={{ duration: 0.18 }}
                        className="flex flex-col items-center justify-center w-full"
                      >
                        <ActivityIcon type={hoveredType} size="2.25rem" className="mb-0.5 sm:mb-1" style={{ color: getActivityColor(hoveredType) }} />
                        <span className="text-xs sm:text-sm font-bold uppercase tracking-wider whitespace-normal break-words max-w-[110px] sm:max-w-[145px] leading-tight px-1" style={{ color: getActivityColor(hoveredType) }}>
                          {getTranslatedType(hoveredType)}
                        </span>
                        <span className="text-xl sm:text-3xl font-black text-on-surface font-headline leading-none mt-1 sm:mt-1.5">
                          {stats.distribution[hoveredType] || 0}
                        </span>
                        <span className="text-xs sm:text-sm font-bold text-on-surface-variant/60 uppercase tracking-widest mt-0.5 sm:mt-1">
                          {Math.round(((stats.distribution[hoveredType] || 0) / totalActivities) * 100)}%
                        </span>
                      </motion.div>
                    ) : (
                      <motion.div
                        key="total"
                        initial={{ opacity: 0, y: -8, scale: 0.95 }}
                        animate={{ opacity: 1, y: 0, scale: 1 }}
                        exit={{ opacity: 0, y: 8, scale: 0.95 }}
                        transition={{ duration: 0.18 }}
                        className="flex flex-col items-center justify-center w-full"
                      >
                        <span className="material-symbols-outlined text-on-surface-variant/40 text-base sm:text-xl mb-0.5 sm:mb-1">analytics</span>
                        <span className="text-xs sm:text-sm font-bold uppercase tracking-wider text-on-surface-variant/70">
                          {t('total', 'Total')}
                        </span>
                        <span className="text-2xl sm:text-4xl font-black text-primary font-headline leading-none mt-0.5 sm:mt-1">
                          {totalActivities}
                        </span>
                        <span className="text-xs font-bold text-on-surface-variant/50 uppercase tracking-wider mt-0.5 sm:mt-1">
                          {language === 'es' ? 'actividades' : language === 'fr' ? 'activités' : 'activities'}
                        </span>
                      </motion.div>
                    )}
                  </AnimatePresence>
                </div>
              </div>
            </div>

            <ul className="stats-distribution-list w-full max-w-2xl">
              {distEntries.map(([key, value]) => {
                const count = value as number;
                const percentage = Math.round((count / totalActivities) * 100);
                const color = getActivityColor(key);
                return (
                  <li key={key}>
                    <button type="button" className="stats-distribution-row"
                      onMouseEnter={() => setHoveredType(key)}
                      onMouseLeave={() => setHoveredType(null)}
                      onFocus={() => setHoveredType(key)}
                      onBlur={() => setHoveredType(null)}
                      onClick={() => { triggerImpact('light'); setSelectedType(key); }}>
                      <span className="stats-distribution-icon" aria-hidden="true" style={{ color }}>
                        <ActivityIcon type={key} size="20px" />
                      </span>
                      <span className="stats-distribution-label">{getTranslatedType(key)}</span>
                      <span className="tabular-nums">{count}</span>
                      <span className="tabular-nums stats-distribution-percent">{percentage}%</span>
                    </button>
                  </li>
                );
              })}
            </ul>
          </div>
        )}
      </section>

      <AnimatePresence>
        {showMatadasList && matadasGrouped.length > 0 && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm" onClick={closeMatadasModal}>
            <motion.div 
              initial={{ opacity: 0, scale: 0.95, y: 20 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.95, y: 20 }}
              onClick={e => e.stopPropagation()}
              className="bg-surface-container-lowest w-full max-w-xl max-h-[85dvh] rounded-3xl shadow-2xl flex flex-col overflow-hidden border border-outline-variant/10 ring-1 ring-yellow-500/20"
            >
              <div className="px-5 py-4 border-b border-outline-variant/10 flex items-center justify-between bg-gradient-to-r from-yellow-500/10 to-transparent shrink-0 gap-3">
                <div className="flex items-center gap-3.5 min-w-0">
                  <div className="w-11 h-11 rounded-2xl bg-gradient-to-r from-yellow-500 to-yellow-600 flex items-center justify-center text-yellow-50 shadow-inner shrink-0">
                    <span className="material-symbols-outlined text-2xl">bolt</span>
                  </div>
                  <div className="min-w-0">
                    <h2 className="text-xl font-black text-yellow-600 dark:text-yellow-500 font-headline uppercase tracking-tight truncate">Las Matadas</h2>
                    <p className="text-xs text-yellow-700 dark:text-yellow-400 font-medium mt-0.5">{matadasGrouped.length} jornadas combinadas</p>
                  </div>
                </div>
                <button onClick={closeMatadasModal} aria-label="Cerrar" className="w-10 h-10 rounded-full bg-surface-container-high/80 hover:bg-surface-container-highest text-on-surface-variant hover:text-on-surface flex items-center justify-center transition-colors active:scale-95 shrink-0 cursor-pointer">
                  <span className="material-symbols-outlined text-[20px] leading-none">close</span>
                </button>
              </div>
              
              <div className="p-5 overflow-y-auto min-h-0 bg-surface/50">
                <div className="ml-3 sm:ml-5 border-l-2 border-yellow-500/20 space-y-8 py-2">
                  {matadasGrouped.map(({ id, startDate, endDate, matadaName, acts }) => {
                    let bikeKm = 0; let hikeKm = 0; let climbElev = 0;
                    let types = new Set<string>();
                    acts.forEach(a => {
                      const t = normalizeActivityType(a.type);
                      types.add(t);
                      if (t === 'Bicicleta') bikeKm += a.performance?.distanceKm || 0;
                      else if (t === 'Andar' || t === 'Approach') hikeKm += a.performance?.distanceKm || 0;
                      else climbElev += a.performance?.elevationGainM || 0;
                    });
                    
                    const isMultiDay = startDate !== endDate;
                    const dateStr = isMultiDay 
                      ? `${formatSafeDate(startDate, 'd MMM')} - ${formatSafeDate(endDate, 'd MMM')}`
                      : formatSafeDate(startDate, 'dd MMM yyyy');

                    return (
                      <div 
                        key={id} 
                        className="relative pl-6 sm:pl-8 group cursor-pointer"
                        onClick={() => setSelectedMatadaId(id)}
                      >
                        <div className="absolute -left-[7px] top-1 w-3 h-3 bg-yellow-500 rounded-full ring-4 ring-surface-container-lowest group-hover:scale-125 group-hover:bg-yellow-400 transition-all shadow-[0_0_8px_rgba(255,215,0,0.5)]"></div>
                        
                        <div className="flex flex-col group-hover:translate-x-1 transition-transform">
                          {matadaName && (
                            <h4 className="text-base font-black text-yellow-600 dark:text-yellow-500 tracking-tight leading-tight mb-1">
                              {matadaName}
                            </h4>
                          )}
                          <div className="flex items-baseline gap-3 mb-1">
                            <span className="text-sm font-bold text-on-surface tracking-tight">{dateStr}</span>
                            <span className="text-xs font-black text-yellow-600 dark:text-yellow-500 uppercase tracking-wider bg-yellow-500/10 px-2 py-0.5 rounded-full border border-yellow-500/20">{Array.from(types).join(' + ')}</span>
                          </div>
                          
                          <div className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-on-surface-variant font-medium bg-surface-container-lowest p-3 rounded-xl border border-white/5 inline-flex shadow-sm mt-1">
                            {bikeKm > 0 && <span className="flex items-center gap-1"><span className="material-symbols-outlined text-sm">directions_bike</span>{new Intl.NumberFormat(language === 'es' ? 'es-ES' : language === 'fr' ? 'fr-FR' : 'en-US', { maximumFractionDigits: 0 }).format(bikeKm)} km</span>}
                            {hikeKm > 0 && <span className="flex items-center gap-1"><span className="material-symbols-outlined text-sm">hiking</span>{new Intl.NumberFormat(language === 'es' ? 'es-ES' : language === 'fr' ? 'fr-FR' : 'en-US', { maximumFractionDigits: 0 }).format(hikeKm)} km</span>}
                            {climbElev > 0 && <span className="flex items-center gap-1"><span className="material-symbols-outlined text-sm">terrain</span><span className="text-primary font-bold">{new Intl.NumberFormat(language === 'es' ? 'es-ES' : language === 'fr' ? 'fr-FR' : 'en-US', { maximumFractionDigits: 0 }).format(climbElev)} m+</span></span>}
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      <section id="top-partners" className="alpine-panel p-4 sm:p-6 mb-6">
        <div className="mb-5 flex items-center justify-between gap-3">
          <h2 className="text-xl font-extrabold text-on-surface truncate">{t('topPartners')}</h2>
          <button
            onClick={() => setShowPartnerManager(true)}
            className="text-xs font-bold text-primary bg-primary/10 hover:bg-primary/20 active:scale-[0.98] px-3.5 py-2 min-h-[44px] rounded-xl transition-all duration-150 flex items-center gap-1.5 border border-primary/15 cursor-pointer shrink-0"
          >
            <span className="material-symbols-outlined text-lg">groups</span>
            <span>{language === 'es' ? 'Ver Todos' : 'View All'}</span>
          </button>
        </div>
        
        {partnerStats.length > 0 ? (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
            {partnerStats.map((partner, index) => (
              <button 
                key={partner.name} 
                onClick={() => setSelectedPartner(partner.name)}
                className="bg-surface-container-low/70 p-3.5 rounded-xl border border-outline-variant/25 flex items-center gap-3.5 text-left w-full hover:bg-surface-container/80 hover:border-primary/30 transition-all duration-150 active:scale-[0.99] min-h-[56px]"
              >
                <div className="w-10 h-10 rounded-xl bg-surface-container flex items-center justify-center text-primary font-black text-base shrink-0 tabular-nums">
                  {index + 1}
                </div>
                <div className="min-w-0 flex-1">
                  <p className="font-bold text-on-surface truncate">{partner.name}</p>
                  <p className="text-xs text-on-surface-variant font-medium tabular-nums">{partner.count} {t('days')}</p>
                </div>
              </button>
            ))}
          </div>
        ) : (
          <div className="text-center py-6 text-on-surface-variant/70 italic text-sm">
            {language === 'es' 
              ? 'No hay compañeros de cordada registrados para el año seleccionado.' 
              : 'No climbing partners logged for the selected year.'}
          </div>
        )}
      </section>

      {markerData.length > 0 && (
        <section className="alpine-panel p-4 sm:p-6 mb-6 overflow-hidden animate-in fade-in slide-in-from-bottom duration-300">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-4">
            <div className="flex items-center gap-3 min-w-0">
              <div className="w-10 h-10 rounded-xl bg-primary/10 flex items-center justify-center text-primary shrink-0">
                <span className="material-symbols-outlined text-2xl">map</span>
              </div>
              <div className="min-w-0">
                <div className="flex items-center gap-2 flex-wrap">
                  <h2 className="text-xl font-extrabold text-on-surface truncate">
                    {t('mapYearTitle')}
                  </h2>
                  <span className="bg-primary/10 text-primary text-[10px] font-black px-2.5 py-0.5 rounded-full border border-primary/20">
                    {markerData.length} {markerData.length === 1 ? (language === 'es' ? 'ubicación' : 'location') : (language === 'es' ? 'ubicaciones' : 'locations')}
                  </span>
                </div>
                <p className="text-xs text-on-surface-variant font-medium mt-0.5">
                  {selectedYear === 'all' 
                    ? (language === 'es' ? 'Todas las actividades geolocalizadas' : 'All geolocated activities')
                    : (language === 'es' ? `Actividades geolocalizadas de ${selectedYear}` : `Geolocated activities from ${selectedYear}`)}
                </p>
              </div>
            </div>

            <div className="flex items-center gap-2 self-end sm:self-center">
              <button
                type="button"
                onClick={() => setShouldFitBounds(true)}
                className="px-3 py-2 min-h-[40px] rounded-xl bg-surface-container hover:bg-surface-container-high text-primary text-xs font-bold transition-all flex items-center gap-1.5 active:scale-95 shadow-2xs cursor-pointer border border-outline-variant/20"
                title={language === 'es' ? 'Centrar mapa en todas las actividades' : 'Fit all activities on map'}
              >
                <span className="material-symbols-outlined text-base">center_focus_strong</span>
                <span>{language === 'es' ? 'Enfocar todo' : 'Fit all'}</span>
              </button>
            </div>
          </div>
          
          <div className="h-[320px] sm:h-[440px] rounded-xl overflow-hidden shadow-inner border border-outline-variant/25 relative z-0">
            <MapContainer 
              center={[initialMapState.lat, initialMapState.lng]} 
              zoom={initialMapState.zoom} 
              style={{ height: '100%', width: '100%', backgroundColor: '#f8fafc' }}
              zoomControl={true}
            >
              <MapStateTracker />
              <MapFlyToController selectedLocation={selectedLocation} />
              <SharedLocateControl onShowToast={(msg, type) => showLocalToast(msg, type === 'error' ? 'error' : 'success')} />
              <SharedBaseLayersControl activeLayer={activeLayer} onSelectLayer={setActiveLayer} />
              <SharedMapBounds markers={markerData} shouldFit={shouldFitBounds} onFitComplete={() => setShouldFitBounds(false)} />

              <MarkerClusterGroup 
                chunkedLoading 
                iconCreateFunction={createClusterCustomIcon}
              >
                {markerData.map((data, index) => (
                  <Marker 
                    key={`${data.groupKey}-${index}`} 
                    position={[data.lat, data.lng]}
                    icon={createPieChartIcon(data.acts, data.acts.length > 1 ? 28 : 16)}
                    eventHandlers={{
                      click: () => {
                        const mType = data.groupKey.split('|TYPE:')[1] || '';
                        setMapParams(data.lat, data.lng, mType);
                      }
                    }}
                  />
                ))}
              </MarkerClusterGroup>
            </MapContainer>
          </div>
        </section>
      )}

      {/* Yearly Activity Heatmap Section */}
      <section className="alpine-panel p-4 sm:p-6 mb-8 animate-in fade-in slide-in-from-bottom duration-300">
        <div className="mb-4">
          <h2 className="text-xl font-extrabold text-on-surface">
            {language === 'es' ? 'Frecuencia de actividades' : language === 'fr' ? "Fréquence d'activités" : 'Activity Frequency'}
          </h2>
        </div>

        <YearlyActivityHeatmap
          activities={activities}
          selectedYear={selectedYear}
          onDayClick={setSelectedHeatmapDate}
          getActivityColor={getActivityColor}
          getTranslatedType={getTranslatedType}
          normalizeActivityType={normalizeActivityType}
          language={language}
        />
      </section>

      <AnimatePresence>
        {selectedLocation && (
          <>
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={modalTransition}
              onClick={removeMapParams}
              className="fixed inset-0 bg-black/60 backdrop-blur-sm z-[1000]"
            />
            <motion.div
              initial={{ y: '100%' }}
              animate={{ y: 0 }}
              exit={{ y: '100%' }}
              transition={modalTransition}
              className="fixed bottom-0 left-0 right-0 bg-surface rounded-t-3xl z-[1001] max-h-[85dvh] flex flex-col shadow-[0_-8px_30px_rgba(0,0,0,0.12)] border-t border-outline-variant/10 pb-safe"
            >
              <div className="w-full flex justify-center pt-3 pb-1 shrink-0 cursor-pointer" onClick={removeMapParams}>
                <div className="w-12 h-1.5 bg-outline-variant/40 rounded-full" />
              </div>
              
              <div className="px-5 py-4 border-b border-outline-variant/10 shrink-0 flex justify-between items-center gap-3">
                 <div className="min-w-0">
                   <div className="font-black text-xl text-primary leading-tight">
                      {selectedLocation.locString.startsWith('COORD:') ? (
                        selectedLocation.acts[0]?.location?.area || selectedLocation.acts[0]?.location?.town || (language === 'es' ? 'Ubicación' : 'Location')
                      ) : (
                        selectedLocation.locString
                      )}
                   </div>
                   {(() => {
                     const totalUniqueCount = groupedBySector.reduce((acc: number, g: any) => acc + g.acts.length, 0);
                     return (
                       <p className="text-xs text-on-surface-variant/80 font-bold uppercase mt-0.5 tracking-wider">
                         {totalUniqueCount} {totalUniqueCount === 1 ? (language === 'es' ? 'actividad' : 'activity') : (language === 'es' ? 'actividades' : 'activities')} {selectedYear !== 'all' ? `en ${selectedYear}` : ''}
                       </p>
                     );
                   })()}
                 </div>
                 <button onClick={removeMapParams} aria-label="Cerrar" className="w-10 h-10 rounded-full bg-surface-container-high/80 hover:bg-surface-container-highest text-on-surface-variant hover:text-on-surface flex items-center justify-center transition-colors active:scale-95 shrink-0 cursor-pointer">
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
                              {group.acts.length} {group.acts.length === 1 ? (language === 'es' ? 'vía' : 'route') : (language === 'es' ? 'vías' : 'routes')}
                            </span>
                          </div>
                        )}
                        <div className="flex flex-col gap-2">
                          {group.acts.map((a: any) => {
                            const grade = a.technical?.grade || a.grade || a.difficulty;
                            const actType = normalizeActivityType(a.type);
                            const typeColor = getActivityColor(actType);

                            return (
                              <Link 
                                key={a.id} 
                                to={`/activity/${a.id}`} 
                                onClick={() => {
                                  sessionStorage.setItem('stats-scroll', window.scrollY.toString());
                                  const persistence = localStorage.getItem('popupPersistence') !== 'false';
                                  if (!persistence) {
                                    const url = new URL(window.location.href);
                                    url.searchParams.delete('lat');
                                    url.searchParams.delete('lng');
                                    url.searchParams.delete('mapType');
                                    window.history.replaceState(null, '', url.pathname + url.search);
                                  }
                                }} 
                                className="bg-surface-container-lowest hover:bg-surface-container-low p-3.5 rounded-2xl border border-outline-variant/20 flex items-center justify-between gap-3 active:scale-[0.98] transition-all group shadow-2xs"
                              >
                                <div className="flex items-center gap-3 min-w-0 flex-1">
                                  <div 
                                    className="w-3 h-3 rounded-full shrink-0 shadow-xs"
                                    style={{ backgroundColor: typeColor }}
                                    title={getTranslatedType(actType)}
                                  />
                                  <div className="min-w-0 flex-1">
                                    <p className="font-bold text-sm text-on-surface truncate group-hover:text-primary transition-colors">
                                      {a.name}
                                    </p>
                                    <div className="flex items-center gap-1.5 text-xs text-on-surface-variant mt-0.5 flex-wrap">
                                      <span className="font-medium">{getTranslatedType(actType)}</span>
                                      <span>•</span>
                                      <span>{formatSafeDate(a.date)}</span>
                                      {a.technical?.pitches && Number(a.technical.pitches) > 1 && (
                                        <>
                                          <span>•</span>
                                          <span className="font-mono text-[11px] font-bold text-on-surface-variant">{a.technical.pitches} L</span>
                                        </>
                                      )}
                                      {isValidSent(a.technical?.sent) ? (
                                        <>
                                          <span>•</span>
                                          <span className="inline-flex items-center gap-0.5 text-[10px] font-black uppercase text-emerald-700 dark:text-emerald-400 bg-emerald-500/15 border border-emerald-500/30 px-1.5 py-0.5 rounded">
                                            <span className="material-symbols-outlined text-[11px]" style={{ fontVariationSettings: '"FILL" 1' }}>check_circle</span>
                                            <span>{a.technical.sent}</span>
                                          </span>
                                        </>
                                      ) : isGradeActivity(actType) ? (
                                        <>
                                          <span>•</span>
                                          <span className="inline-flex items-center gap-0.5 text-[10px] font-bold uppercase text-on-surface-variant/75 bg-surface-container-high/80 border border-outline-variant/15 px-1.5 py-0.5 rounded">
                                            <span className="material-symbols-outlined text-[11px] text-on-surface-variant/50">radio_button_unchecked</span>
                                            <span>{language === 'es' ? 'No encadenado' : language === 'fr' ? 'Non enchaîné' : 'Not sent'}</span>
                                          </span>
                                        </>
                                      ) : null}
                                      {a.isPendingOffline && (
                                        <span className="text-[9px] font-bold text-amber-600 dark:text-amber-400 bg-amber-500/10 border border-amber-500/20 px-1.5 py-0.5 rounded flex items-center gap-0.5 shrink-0">
                                          <span className="material-symbols-outlined text-[10px] animate-pulse">cloud_sync</span>
                                          <span>Pendiente de sincronizar</span>
                                        </span>
                                      )}
                                    </div>
                                  </div>
                                </div>
                                
                                <div className="flex items-center gap-2 shrink-0">
                                  {grade && grade !== '-' && (
                                    <div className="px-2 py-0.5 bg-primary/10 rounded-lg text-xs font-black text-primary border border-primary/20 tracking-wider font-mono shadow-2xs inline-flex items-center gap-1">
                                      <span>{grade}</span>
                                      {isValidSent(a.technical?.sent) && (
                                        <span 
                                          className="material-symbols-outlined text-[13px] text-emerald-600/90 dark:text-emerald-400/90 shrink-0 select-none"
                                          style={{ fontVariationSettings: '"FILL" 1' }}
                                          title={language === 'es' ? `Encadenada: ${a.technical.sent}` : `Sent: ${a.technical.sent}`}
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
              </div>
            </motion.div>
          </>
        )}
      </AnimatePresence>

      <AnimatePresence>
        {selectedMatadaId && renderMatadaModal()}
      </AnimatePresence>

      <AnimatePresence>
        {selectedHeatmapDate && renderHeatmapDayModal()}
      </AnimatePresence>

      <CompanionActivitiesModal 
        partnerName={selectedPartner} 
        onClose={() => {
          setSelectedPartner(null);
          if (shouldReopenPartnerManager) {
            setShowPartnerManager(true);
            setShouldReopenPartnerManager(false);
          }
        }} 
        activities={activities} 
      />

      <AnimatePresence>
        {showPartnerManager && (
          <>
            <motion.div 
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              className="fixed inset-0 z-[120] flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm"
              onClick={() => {
                if (!isRenaming) {
                  setShowPartnerManager(false);
                  setPartnerSearch('');
                  setEditingPartnerName(null);
                  setNewPartnerName('');
                  setIsAddingPartner(false);
                  setNewPartnerNameInput('');
                  setNewPartnerEmailInput('');
                }
              }}
            >
              <motion.div 
                initial={{ scale: 0.95, opacity: 0, y: 20 }}
                animate={{ scale: 1, opacity: 1, y: 0 }}
                exit={{ scale: 0.95, opacity: 0, y: 20 }}
                className="bg-surface-container-lowest rounded-3xl p-5 shadow-2xl w-full max-w-lg flex flex-col max-h-[85dvh] border border-outline-variant/10"
                onClick={e => e.stopPropagation()}
              >
                {/* Header */}
                <div className="flex items-start justify-between pb-4 border-b border-outline-variant/10 gap-3">
                  <div className="flex items-center gap-3 min-w-0">
                    <div className="w-10 h-10 rounded-xl bg-primary/10 flex items-center justify-center text-primary shrink-0">
                      <span className="material-symbols-outlined text-2xl">groups</span>
                    </div>
                    <div className="min-w-0">
                      <h3 className="font-extrabold text-xl text-primary tracking-tight leading-tight">
                        {language === 'es' ? 'Compañeros de Cordada' : 'Climbing Partners'}
                      </h3>
                      <p className="text-xs text-on-surface-variant font-medium mt-0.5">
                        {allPartners.length} {allPartners.length === 1 ? (language === 'es' ? 'compañero total' : 'partner total') : (language === 'es' ? 'compañeros totales' : 'partners total')}
                      </p>
                    </div>
                  </div>
                  <button 
                    onClick={() => {
                      if (!isRenaming) {
                        setShowPartnerManager(false);
                        setPartnerSearch('');
                        setEditingPartnerName(null);
                        setNewPartnerName('');
                        setIsAddingPartner(false);
                        setNewPartnerNameInput('');
                        setNewPartnerEmailInput('');
                      }
                    }}
                    aria-label="Cerrar"
                    className="w-10 h-10 rounded-full bg-surface-container-high/80 hover:bg-surface-container-highest text-on-surface-variant hover:text-on-surface flex items-center justify-center transition-colors active:scale-95 shrink-0 cursor-pointer"
                    disabled={isRenaming}
                  >
                    <span className="material-symbols-outlined text-[20px] leading-none">close</span>
                  </button>
                </div>

                {/* Search, Year & Add Partner button */}
                <div className="pt-4 pb-2 flex items-center gap-2">
                  <div className="relative flex-1">
                    <span className="material-symbols-outlined absolute left-3 top-1/2 -translate-y-1/2 text-on-surface-variant/70 text-lg">search</span>
                    <input
                      type="text"
                      placeholder={language === 'es' ? 'Buscar compañero...' : 'Search partner...'}
                      value={partnerSearch}
                      onChange={(e) => setPartnerSearch(e.target.value)}
                      disabled={isRenaming}
                      className="w-full pl-10 pr-4 py-2.5 rounded-xl text-sm font-bold bg-surface-container border border-outline-variant/5 focus:ring-2 focus:ring-primary/20 focus:border-primary/30 outline-none transition-all placeholder:text-on-surface-variant/50 text-on-surface"
                    />
                    {partnerSearch && (
                      <button 
                        onClick={() => setPartnerSearch('')}
                        className="absolute right-3 top-1/2 -translate-y-1/2 text-on-surface-variant/50 hover:text-on-surface"
                      >
                        <span className="material-symbols-outlined text-base">clear</span>
                      </button>
                    )}
                  </div>

                  <select
                    value={partnerSelectedYear}
                    onChange={(e) => {
                      const val = e.target.value;
                      setPartnerSelectedYear(val === 'all' ? 'all' : parseInt(val, 10));
                    }}
                    disabled={isRenaming}
                    className="bg-surface-container border border-outline-variant/5 rounded-xl px-3 py-2.5 text-sm font-bold text-primary focus:ring-2 focus:ring-primary/20 outline-none cursor-pointer"
                  >
                    <option value="all">{language === 'es' ? 'Todos' : 'All'}</option>
                    {availableYears.map(year => (
                      <option key={year} value={year}>{year}</option>
                    ))}
                  </select>

                  <button
                    onClick={() => {
                      setIsAddingPartner(!isAddingPartner);
                      setEditingPartnerName(null);
                      setEditingEmailPartner(null);
                    }}
                    disabled={isRenaming}
                    className={`h-10 px-3 rounded-xl text-xs font-bold flex items-center gap-1.5 transition-all cursor-pointer shadow-sm shrink-0 ${
                      isAddingPartner
                        ? 'bg-primary/20 text-primary border border-primary/30'
                        : 'bg-primary text-white hover:bg-primary-hover active:scale-95'
                    }`}
                    title={language === 'es' ? 'Añadir nuevo compañero' : 'Add new partner'}
                  >
                    <span className="material-symbols-outlined text-base">
                      {isAddingPartner ? 'close' : 'person_add'}
                    </span>
                    <span className="hidden sm:inline">
                      {isAddingPartner 
                        ? (language === 'es' ? 'Cerrar' : 'Close') 
                        : (language === 'es' ? 'Añadir' : 'Add')}
                    </span>
                  </button>
                </div>

                {/* Add Partner Form */}
                <AnimatePresence>
                  {isAddingPartner && (
                    <motion.div
                      initial={{ opacity: 0, height: 0 }}
                      animate={{ opacity: 1, height: 'auto' }}
                      exit={{ opacity: 0, height: 0 }}
                      className="overflow-hidden mb-3 pt-1 shrink-0"
                    >
                      <div className="p-4 rounded-2xl bg-surface-container/70 border border-primary/30 shadow-md space-y-3.5">
                        <div className="flex items-center justify-between">
                          <div className="flex items-center gap-2 text-xs font-black uppercase tracking-wider text-primary">
                            <span className="material-symbols-outlined text-base">person_add</span>
                            <span>{language === 'es' ? 'Añadir o vincular compañero' : 'Add or link partner'}</span>
                          </div>
                          <button
                            onClick={() => {
                              setIsAddingPartner(false);
                              setNewPartnerNameInput('');
                              setNewPartnerEmailInput('');
                            }}
                            className="text-on-surface-variant/70 hover:text-on-surface p-1 rounded-lg transition-colors cursor-pointer"
                          >
                            <span className="material-symbols-outlined text-base">close</span>
                          </button>
                        </div>

                        <div className="space-y-3">
                          <div>
                            <label className="block text-xs font-bold text-on-surface mb-1.5">
                              {language === 'es' ? 'Nombre o apodo' : 'Name or nickname'} <span className="text-red-500">*</span>
                            </label>
                            <input
                              type="text"
                              placeholder={language === 'es' ? 'Ej. Carlos o El Rubio' : 'e.g. Carlos'}
                              value={newPartnerNameInput}
                              onChange={(e) => setNewPartnerNameInput(e.target.value)}
                              className="w-full px-3.5 py-2.5 rounded-xl text-sm font-semibold bg-surface-container-high border border-outline-variant/30 focus:border-primary focus:ring-2 focus:ring-primary/20 outline-none transition-all placeholder:text-on-surface-variant/50 text-on-surface"
                              autoFocus
                              onKeyDown={(e) => {
                                if (e.key === 'Enter') {
                                  handleAddNewPartner();
                                } else if (e.key === 'Escape') {
                                  setIsAddingPartner(false);
                                }
                              }}
                            />
                          </div>

                          <div>
                            <label className="block text-xs font-bold text-on-surface mb-1.5">
                              {language === 'es' ? 'Correo Google (para sincronizar actividades)' : 'Google Email (to sync activities)'}
                            </label>
                            <div className="relative">
                              <span className="material-symbols-outlined absolute left-3 top-1/2 -translate-y-1/2 text-on-surface-variant/70 text-lg">alternate_email</span>
                              <input
                                type="email"
                                placeholder={language === 'es' ? 'ejemplo@gmail.com' : 'example@gmail.com'}
                                value={newPartnerEmailInput}
                                onChange={(e) => setNewPartnerEmailInput(e.target.value)}
                                className="w-full pl-10 pr-3.5 py-2.5 rounded-xl text-sm font-semibold bg-surface-container-high border border-outline-variant/30 focus:border-primary focus:ring-2 focus:ring-primary/20 outline-none transition-all placeholder:text-on-surface-variant/50 text-on-surface"
                                onKeyDown={(e) => {
                                  if (e.key === 'Enter') {
                                    handleAddNewPartner();
                                  } else if (e.key === 'Escape') {
                                    setIsAddingPartner(false);
                                  }
                                }}
                              />
                            </div>
                          </div>

                          {newPartnerEmailInput.trim() && (
                            <label className="flex items-center gap-2 cursor-pointer pt-0.5 select-none">
                              <input
                                type="checkbox"
                                checked={newPartnerSyncPast}
                                onChange={(e) => setNewPartnerSyncPast(e.target.checked)}
                                className="w-4 h-4 rounded border-outline-variant text-primary focus:ring-primary/20 accent-primary cursor-pointer"
                              />
                              <span className="text-xs text-on-surface-variant font-medium">
                                {language === 'es' 
                                  ? 'Actualizar actividades pasadas con este nombre para que pueda importarlas' 
                                  : 'Update past activities with this name so they can import them'}
                              </span>
                            </label>
                          )}

                          <div className="flex items-center gap-2 pt-1.5">
                            <button
                              onClick={handleAddNewPartner}
                              disabled={!newPartnerNameInput.trim() || isSavingNewPartner}
                              className="flex-1 py-2.5 px-4 rounded-xl bg-primary text-white text-xs font-bold hover:bg-primary-hover active:scale-95 transition-all shadow-md disabled:opacity-40 disabled:scale-100 flex items-center justify-center gap-1.5 cursor-pointer"
                            >
                              {isSavingNewPartner ? (
                                <span className="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin"></span>
                              ) : (
                                <>
                                  <span className="material-symbols-outlined text-base">check</span>
                                  <span>{language === 'es' ? 'Guardar compañero' : 'Save partner'}</span>
                                </>
                              )}
                            </button>
                            <button
                              onClick={() => {
                                setIsAddingPartner(false);
                                setNewPartnerNameInput('');
                                setNewPartnerEmailInput('');
                              }}
                              className="py-2.5 px-4 rounded-xl bg-surface-container-high hover:bg-surface-container-highest text-xs font-bold text-on-surface transition-all active:scale-95 cursor-pointer"
                            >
                              {language === 'es' ? 'Cancelar' : 'Cancel'}
                            </button>
                          </div>
                        </div>
                      </div>
                    </motion.div>
                  )}
                </AnimatePresence>

                {/* Rename progress overlay if isRenaming */}
                {isRenaming ? (
                  <div className="flex-1 flex flex-col items-center justify-center py-12 space-y-4">
                    <div className="w-12 h-12 border-4 border-primary/20 border-t-primary rounded-full animate-spin"></div>
                    <div className="text-center">
                      <p className="font-extrabold text-on-surface">{language === 'es' ? 'Guardando cambios' : 'Saving changes'}</p>
                      <p className="text-xs text-on-surface-variant font-medium mt-1 animate-pulse">{renameProgress}</p>
                    </div>
                  </div>
                ) : (
                  /* Partners List */
                  <div className="flex-1 overflow-y-auto py-3 pr-1 space-y-2 min-h-0">
                    {filteredPartners.length === 0 ? (
                      <div className="text-center py-12 text-on-surface-variant/70 italic text-sm">
                        {language === 'es' ? 'No se encontraron compañeros.' : 'No partners found.'}
                      </div>
                    ) : (
                      filteredPartners.map((partner) => {
                        const isEditingThis = editingPartnerName === partner.name;
                        const isEditingEmailThis = editingEmailPartner === partner.name;
                        const linkedEmail = settings?.partnerEmailMap?.[partner.name] || '';

                        return (
                          <div 
                            key={partner.name}
                            className={`p-3 rounded-2xl border transition-all duration-150 ${
                              isEditingThis || isEditingEmailThis
                                ? 'bg-primary/5 border-primary/30 shadow-md ring-1 ring-primary/10' 
                                : 'bg-surface-container/20 border-white/5 hover:bg-surface-container/40'
                            }`}
                          >
                            {isEditingThis ? (
                              <div className="space-y-3">
                                <div className="flex items-center justify-between">
                                  <span className="text-xs font-bold uppercase tracking-wider text-primary">
                                    {language === 'es' ? 'Renombrando compañero' : 'Renaming partner'}
                                  </span>
                                  <span className="text-xs font-bold text-on-surface-variant">
                                    {language === 'es' ? `${partner.count} actividades afectadas` : `${partner.count} activities affected`}
                                  </span>
                                </div>
                                <div className="flex items-center gap-2">
                                  <input
                                    type="text"
                                    value={newPartnerName}
                                    onChange={(e) => setNewPartnerName(e.target.value)}
                                    placeholder={language === 'es' ? 'Dejar vacío para eliminar...' : 'Leave empty to delete...'}
                                    className="flex-1 px-3 py-2 rounded-xl text-sm font-bold bg-surface-container-lowest border border-outline-variant/10 focus:ring-2 focus:ring-primary/20 focus:border-primary/30 outline-none transition-all text-on-surface"
                                    autoFocus
                                    onKeyDown={(e) => {
                                      if (e.key === 'Enter') {
                                        if (!newPartnerName.trim()) {
                                          setPartnerToDelete({ name: partner.name, count: partner.count, activityIds: partner.activityIds, years: partner.years });
                                        } else {
                                          handleRenamePartner(partner.name, newPartnerName, partner.activityIds, partner.years);
                                        }
                                      } else if (e.key === 'Escape') {
                                        setEditingPartnerName(null);
                                        setNewPartnerName('');
                                      }
                                    }}
                                  />
                                  {!newPartnerName.trim() ? (
                                    <button
                                      onClick={() => setPartnerToDelete({ name: partner.name, count: partner.count, activityIds: partner.activityIds, years: partner.years })}
                                      className="h-9 px-3 rounded-xl bg-red-500/15 hover:bg-red-500/25 text-red-500 border border-red-500/30 flex items-center justify-center gap-1 active:scale-90 transition-all shadow-sm cursor-pointer shrink-0 text-xs font-bold"
                                      title={language === 'es' ? 'Eliminar compañero' : 'Delete partner'}
                                    >
                                      <span className="material-symbols-outlined text-base">delete</span>
                                      <span>{language === 'es' ? 'Eliminar' : 'Delete'}</span>
                                    </button>
                                  ) : (
                                    <button
                                      onClick={() => handleRenamePartner(partner.name, newPartnerName, partner.activityIds, partner.years)}
                                      disabled={newPartnerName.trim() === partner.name}
                                      className="w-9 h-9 rounded-xl bg-primary text-white flex items-center justify-center hover:bg-primary-hover active:scale-90 transition-all disabled:opacity-40 disabled:scale-100 shadow-md cursor-pointer shrink-0"
                                      title={language === 'es' ? 'Confirmar nuevo nombre' : 'Confirm new name'}
                                    >
                                      <span className="material-symbols-outlined text-lg">check</span>
                                    </button>
                                  )}
                                  <button
                                    onClick={() => {
                                      setEditingPartnerName(null);
                                      setNewPartnerName('');
                                    }}
                                    className="w-9 h-9 rounded-xl bg-surface-container hover:bg-surface-container-high flex items-center justify-center text-on-surface active:scale-90 transition-all cursor-pointer shrink-0"
                                    title={language === 'es' ? 'Cancelar' : 'Cancel'}
                                  >
                                    <span className="material-symbols-outlined text-lg">close</span>
                                  </button>
                                </div>
                                <p className="text-xs text-on-surface-variant/80 font-medium leading-relaxed italic">
                                  {!newPartnerName.trim()
                                    ? (language === 'es' 
                                        ? `⚠️ Has borrado el nombre. Pulsa en "Eliminar" (o Enter) para borrar este compañero de tu registro y estadísticas.`
                                        : `⚠️ With an empty name, click "Delete" (or Enter) to remove this partner from your log and stats.`)
                                    : (language === 'es' 
                                        ? `⚠️ Esto buscará y reemplazará el nombre "${partner.name}" en todas sus actividades y estadísticas.`
                                        : `⚠️ This will search and replace the name "${partner.name}" across all of their activities and statistics.`)}
                                </p>
                              </div>
                            ) : isEditingEmailThis ? (
                              <div className="space-y-3">
                                <div className="flex items-center justify-between">
                                  <span className="text-xs font-bold uppercase tracking-wider text-primary flex items-center gap-1">
                                    <span className="material-symbols-outlined text-sm">alternate_email</span>
                                    {language === 'es' ? `Correo Google de ${partner.name}` : `Google Email for ${partner.name}`}
                                  </span>
                                  {linkedEmail && (
                                    <button
                                      onClick={() => {
                                        setPartnerEmailInput('');
                                        handleSavePartnerEmail(partner.name);
                                      }}
                                      className="text-[10px] font-bold text-red-500 hover:underline"
                                    >
                                      {language === 'es' ? 'Eliminar correo' : 'Remove email'}
                                    </button>
                                  )}
                                </div>
                                <div className="flex items-center gap-2">
                                  <input
                                    type="email"
                                    value={partnerEmailInput}
                                    onChange={(e) => setPartnerEmailInput(e.target.value)}
                                    placeholder={language === 'es' ? 'ejemplo@gmail.com' : 'example@gmail.com'}
                                    className="flex-1 px-3 py-2 rounded-xl text-sm font-bold bg-surface-container-lowest border border-outline-variant/10 focus:ring-2 focus:ring-primary/20 focus:border-primary/30 outline-none transition-all text-on-surface"
                                    autoFocus
                                    onKeyDown={(e) => {
                                      if (e.key === 'Enter') {
                                        handleSavePartnerEmail(partner.name);
                                      } else if (e.key === 'Escape') {
                                        setEditingEmailPartner(null);
                                        setPartnerEmailInput('');
                                      }
                                    }}
                                  />
                                  <button
                                    onClick={() => handleSavePartnerEmail(partner.name)}
                                    disabled={isSavingEmail}
                                    className="w-9 h-9 rounded-xl bg-primary text-white flex items-center justify-center hover:bg-primary-hover active:scale-90 transition-all disabled:opacity-40 disabled:scale-100 shadow-md cursor-pointer shrink-0"
                                    title={language === 'es' ? 'Guardar correo' : 'Save email'}
                                  >
                                    <span className="material-symbols-outlined text-lg">check</span>
                                  </button>
                                  <button
                                    onClick={() => {
                                      setEditingEmailPartner(null);
                                      setPartnerEmailInput('');
                                    }}
                                    className="w-9 h-9 rounded-xl bg-surface-container hover:bg-surface-container-high flex items-center justify-center text-on-surface active:scale-90 transition-all cursor-pointer shrink-0"
                                    title={language === 'es' ? 'Cancelar' : 'Cancel'}
                                  >
                                    <span className="material-symbols-outlined text-lg">close</span>
                                  </button>
                                </div>
                                <label className="flex items-center gap-2 cursor-pointer pt-0.5">
                                  <input
                                    type="checkbox"
                                    checked={syncPastEmail}
                                    onChange={(e) => setSyncPastEmail(e.target.checked)}
                                    className="rounded border-outline-variant text-primary focus:ring-primary/20"
                                  />
                                  <span className="text-[11px] text-on-surface-variant font-medium">
                                    {language === 'es' 
                                      ? 'Actualizar actividades anteriores para que pueda importarlas' 
                                      : 'Update past activities so your friend can import them'}
                                  </span>
                                </label>
                              </div>
                            ) : (
                              <div className="flex items-center justify-between gap-3">
                                <div 
                                  className="flex-1 min-w-0 cursor-pointer"
                                  onClick={() => {
                                    setShouldReopenPartnerManager(true);
                                    setShowPartnerManager(false);
                                    setSelectedPartner(partner.name);
                                  }}
                                  title={language === 'es' ? `Ver actividades con ${partner.name}` : `View activities with ${partner.name}`}
                                >
                                  <div className="flex items-center gap-2 flex-wrap">
                                    <p className="font-extrabold text-on-surface truncate text-sm hover:text-primary transition-colors">{partner.name}</p>
                                    {linkedEmail && (
                                      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-primary/10 text-primary text-[10px] font-bold truncate max-w-[180px]" title={linkedEmail}>
                                        <span className="material-symbols-outlined text-[11px]">alternate_email</span>
                                        {maskEmail(linkedEmail)}
                                      </span>
                                    )}
                                  </div>
                                  <p className="text-xs text-on-surface-variant font-medium mt-0.5">
                                    {partner.count} {partner.count === 1 ? (language === 'es' ? 'día' : 'day') : (language === 'es' ? 'días' : 'days')}
                                  </p>
                                </div>
                                <div className="flex items-center gap-1">
                                  <button
                                    onClick={() => {
                                      setEditingEmailPartner(partner.name);
                                      setPartnerEmailInput(linkedEmail);
                                    }}
                                    className={`w-8 h-8 rounded-xl flex items-center justify-center active:scale-90 transition-all cursor-pointer ${
                                      linkedEmail 
                                        ? 'bg-primary/15 text-primary hover:bg-primary/25' 
                                        : 'bg-surface-container hover:bg-surface-container-high text-on-surface-variant hover:text-primary'
                                    }`}
                                    title={language === 'es' ? (linkedEmail ? 'Editar correo de Google' : 'Vincular correo de Google') : (linkedEmail ? 'Edit Google email' : 'Link Google email')}
                                  >
                                    <span className="material-symbols-outlined text-base">alternate_email</span>
                                  </button>
                                  <button
                                    onClick={() => {
                                      setEditingPartnerName(partner.name);
                                      setNewPartnerName(partner.name);
                                    }}
                                    className="w-8 h-8 rounded-xl bg-surface-container hover:bg-surface-container-high flex items-center justify-center text-on-surface-variant hover:text-primary active:scale-90 transition-all cursor-pointer"
                                    title={language === 'es' ? 'Cambiar nombre' : 'Rename partner'}
                                  >
                                    <span className="material-symbols-outlined text-base">edit</span>
                                  </button>
                                  <button
                                    onClick={() => {
                                      setShouldReopenPartnerManager(true);
                                      setShowPartnerManager(false);
                                      setSelectedPartner(partner.name);
                                    }}
                                    className="w-8 h-8 rounded-xl bg-surface-container hover:bg-surface-container-high flex items-center justify-center text-on-surface-variant hover:text-primary active:scale-90 transition-all cursor-pointer"
                                    title={language === 'es' ? 'Ver actividades' : 'View activities'}
                                  >
                                    <span className="material-symbols-outlined text-base">visibility</span>
                                  </button>
                                </div>
                              </div>
                            )}
                          </div>
                        );
                      })
                    )}
                  </div>
                )}
              </motion.div>
            </motion.div>
          </>
        )}
      </AnimatePresence>

      {/* Delete Partner Confirmation Modal */}
      <AnimatePresence>
        {partnerToDelete && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-[160] flex items-center justify-center bg-black/60 backdrop-blur-sm p-4"
            onClick={() => {
              if (!isDeletingPartner) setPartnerToDelete(null);
            }}
          >
            <motion.div
              initial={{ scale: 0.95, opacity: 0, y: 10 }}
              animate={{ scale: 1, opacity: 1, y: 0 }}
              exit={{ scale: 0.95, opacity: 0, y: 10 }}
              onClick={(e) => e.stopPropagation()}
              className="bg-surface-container-lowest border border-outline-variant/15 rounded-3xl p-5 max-w-md w-full shadow-2xl space-y-4"
            >
              <div className="flex items-center gap-3">
                <div className="w-11 h-11 rounded-2xl bg-red-500/15 text-red-500 flex items-center justify-center shrink-0">
                  <span className="material-symbols-outlined text-2xl">delete_forever</span>
                </div>
                <div>
                  <h3 className="text-base font-extrabold text-on-surface font-headline">
                    {language === 'es' ? '¿Eliminar compañero?' : 'Delete partner?'}
                  </h3>
                  <p className="text-xs text-on-surface-variant font-medium">
                    {partnerToDelete.name}
                  </p>
                </div>
              </div>

              <p className="text-xs text-on-surface-variant/90 font-medium leading-relaxed">
                {language === 'es'
                  ? `Se eliminará a "${partnerToDelete.name}" de ${partnerToDelete.count} ${partnerToDelete.count === 1 ? 'actividad' : 'actividades'} y de tu directorio de correos vinculados.`
                  : `This will remove "${partnerToDelete.name}" from ${partnerToDelete.count} ${partnerToDelete.count === 1 ? 'activity' : 'activities'} and your linked email directory.`}
              </p>

              <div className="flex items-center gap-2 pt-2">
                <button
                  onClick={() => setPartnerToDelete(null)}
                  disabled={isDeletingPartner}
                  className="flex-1 py-2.5 px-4 rounded-xl bg-surface-container hover:bg-surface-container-high text-xs font-bold text-on-surface transition-all active:scale-95 cursor-pointer disabled:opacity-40"
                >
                  {language === 'es' ? 'Cancelar' : 'Cancel'}
                </button>
                <button
                  onClick={confirmDeletePartner}
                  disabled={isDeletingPartner}
                  className="flex-1 py-2.5 px-4 rounded-xl bg-red-600 hover:bg-red-700 text-white text-xs font-bold transition-all active:scale-95 shadow-md flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-40"
                >
                  {isDeletingPartner ? (
                    <span className="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin"></span>
                  ) : (
                    <>
                      <span className="material-symbols-outlined text-base">delete</span>
                      <span>{language === 'es' ? 'Eliminar' : 'Delete'}</span>
                    </>
                  )}
                </button>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Local Toast Overlay */}
      <AnimatePresence>
        {toastMessage && (
          <motion.div
            initial={{ opacity: 0, y: 50, scale: 0.95 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 20, scale: 0.95 }}
            className="fixed bottom-[calc(5rem+env(safe-area-inset-bottom,0px))] left-1/2 -translate-x-1/2 z-[200] max-w-sm w-[90%] px-4 py-3 rounded-2xl shadow-xl flex items-center gap-2.5 border backdrop-blur-md"
            style={{
              backgroundColor: toastType === 'error' ? 'rgba(239, 68, 68, 0.92)' : 'rgba(26, 74, 142, 0.92)',
              borderColor: toastType === 'error' ? 'rgba(248, 113, 113, 0.2)' : 'rgba(147, 197, 253, 0.2)',
              color: '#ffffff'
            }}
          >
            <span className="material-symbols-outlined text-xl shrink-0">
              {toastType === 'error' ? 'error' : 'check_circle'}
            </span>
            <span className="text-xs font-bold leading-normal">{toastMessage}</span>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
