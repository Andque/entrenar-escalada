import React, { useState, useEffect, useRef, useMemo, useCallback } from 'react';
import { deleteFromCloudinary, getOptimizedCloudinaryUrl, fetchGpxFromCloudinary, uploadGpxToCloudinary } from '../utils/cloudinary';
import { motion, AnimatePresence } from 'motion/react';
import { useParams, useNavigate, useSearchParams } from 'react-router-dom';
import { doc, getDoc, getDocFromCache, collection, query, where, getDocs, writeBatch, updateDoc } from 'firebase/firestore';
import { NotificationType } from '@capacitor/haptics';
import { Capacitor } from '@capacitor/core';
import { Filesystem, Directory } from '@capacitor/filesystem';
import { Share } from '@capacitor/share';
import { triggerNotification, triggerImpact } from '../utils/haptics';
import { db } from '../firebase';
import { format, parseISO } from 'date-fns';
import { useLanguage } from '../contexts/LanguageContext';
import { useAuth } from '../contexts/AuthContext';
import { checkFirestoreQuotaError, handleFirestoreError, OperationType } from '../utils/firestoreError';
import { removeActivityFromQueue, enqueueActivity } from '../utils/offlineQueue';
import { updateUserStats } from '../utils/userStats';
import { syncToGoogleSheets } from '../utils/googleSheetsSync';
import { normalizeActivityType, getTranslatedType, detectClimbingStyles, getActivityColor, isClimbingOrVerticalType } from '../utils/activityUtils';
import { HighlightedNotes } from '../components/HighlightedNotes';
import { ClimbingStyleFullBadges } from '../components/ClimbingStyleBadges';
import { GarminConnectBadge, GarminDeviceAttribution } from '../components/GarminBrandBadge';
import { isRopeActivity } from '../constants/activityTypes';
import { parseGpxStringToPoints } from '../utils/gpxUtils';
import { groupMatadas, calculateMatadaSummary, MatadaSummaryData } from '../utils/matadaUtils';
import ElevationProfile from '../components/ElevationProfile';
import { useModalBackHandler } from '../hooks/useModalBackHandler';
import { SafeImage } from '../components/SafeImage';
import { useActivities } from '../contexts/ActivitiesContext';
import { touchActivityAccess } from '../utils/cacheManager';
import { MapContainer, Marker, useMap, Polyline, Tooltip, CircleMarker } from 'react-leaflet';
import { SharedBaseLayersControl, SharedLocateControl } from '../components/map/SharedMapControls';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import { TransformWrapper, TransformComponent } from 'react-zoom-pan-pinch';
import CompanionActivitiesModal from '../components/CompanionActivitiesModal';
import { ActivityIcon } from '../components/ActivityIcon';
import { ActivityDetailSkeleton } from '../components/Skeletons';
import RouteProjectHistory, { getRouteProjectSummary } from '../components/RouteProjectHistory';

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

const SUFFERFEST_COLORS = [
  '#2563eb', // Vivid Blue
  '#ea580c', // Vivid Orange
  '#059669', // Emerald Green
  '#e11d48', // Crimson Rose
  '#7c3aed', // Purple / Violet
  '#d97706', // Amber
  '#0891b2', // Cyan
  '#db2777', // Pink
];

const createStageMarkerIcon = (numberStr: string, color: string, isActive: boolean = false) => {
  const size = isActive ? 28 : 22;
  const borderWidth = isActive ? 3 : 2;
  const shadow = isActive ? '0 3px 10px rgba(0,0,0,0.6), 0 0 0 2px rgba(255,255,255,0.9)' : '0 2px 6px rgba(0,0,0,0.4)';
  return L.divIcon({
    className: 'custom-stage-marker',
    html: `<div style="background-color: ${color}; color: white; width: ${size}px; height: ${size}px; border-radius: 50%; border: ${borderWidth}px solid white; display: flex; align-items: center; justify-content: center; font-size: ${isActive ? '13px' : '11px'}; font-weight: 900; box-shadow: ${shadow};">
             ${numberStr}
           </div>`,
    iconSize: [size, size],
    iconAnchor: [size / 2, size / 2],
    popupAnchor: [0, -size / 2]
  });
};


function GPXBounds({ track }: { track: Array<{lat: number, lng: number}> }) {
  const map = useMap();
  const lastKeyRef = useRef<string>('');
  const isInitialRef = useRef<boolean>(true);

  useEffect(() => {
    if (!map || !track || track.length === 0) return;

    const trackKey = track.length === 1 
      ? `pt_${track[0].lat.toFixed(5)}_${track[0].lng.toFixed(5)}`
      : `tr_${track.length}_${track[0].lat.toFixed(5)}_${track[0].lng.toFixed(5)}_${track[track.length - 1].lat.toFixed(5)}_${track[track.length - 1].lng.toFixed(5)}`;

    if (lastKeyRef.current === trackKey) return;
    lastKeyRef.current = trackKey;

    const isInitial = isInitialRef.current;
    if (isInitial) {
      isInitialRef.current = false;
    }

    map.invalidateSize();

    if (track.length === 1) {
      map.setView([track[0].lat, track[0].lng], 15, { animate: !isInitial });
    } else {
      const bounds = L.latLngBounds(track.map(p => [p.lat, p.lng]));
      map.fitBounds(bounds, { padding: [35, 35], maxZoom: 16, animate: !isInitial });
    }
  }, [track, map]);

  return null;
}

function decimateTrackPoints<T extends { lat: number; lng: number }>(points: T[], maxPoints = 1200): T[] {
  if (!points || points.length <= 1500) return points;
  const total = points.length;
  const step = (total - 1) / (maxPoints - 1);
  const result: T[] = [];
  result.push(points[0]);
  for (let i = 1; i < maxPoints - 1; i++) {
    const idx = Math.round(i * step);
    result.push(points[idx]);
  }
  result.push(points[total - 1]);
  return result;
}

export default function ActivityDetail() {
  const { id } = useParams();
  const { activities, loading: activitiesLoading } = useActivities();
  const { user } = useAuth();
  const { t, language } = useLanguage();
  const navigate = useNavigate();
  const [activity, setActivity] = useState<any>(null);
  const [gearDetails, setGearDetails] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [showDeleteModal, setShowDeleteModal] = useState(false);
  const [isDeleting, setIsDeleting] = useState(false);
  const [deleteError, setDeleteError] = useState<string | null>(null);
  const [showMapModal, setShowMapModal] = useState(false);
  const [showImageModal, setShowImageModal] = useState(false);
  const [showCroquisModal, setShowCroquisModal] = useState(false);
  const [searchParams, setSearchParams] = useSearchParams();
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
  const [activeSlideIndex, setActiveSlideIndex] = useState(0);

  const slides = useMemo(() => {
    const list: { url: string; type: 'photo' | 'croquis' }[] = [];
    if (activity?.imageUrl) {
      list.push({ url: activity.imageUrl, type: 'photo' });
    }
    if (activity?.croquisUrl) {
      list.push({ url: activity.croquisUrl, type: 'croquis' });
    }
    return list;
  }, [activity?.imageUrl, activity?.croquisUrl]);

  const routeProjectSummary = useMemo(() => {
    return getRouteProjectSummary(activity, activities);
  }, [activity, activities]);

  const [showSlideBadge, setShowSlideBadge] = useState(true);
  const [width, setWidth] = useState(0);

  useEffect(() => {
    if (slides.length <= 1) return;
    setShowSlideBadge(true);
    const timer = setTimeout(() => {
      setShowSlideBadge(false);
    }, 1800);
    return () => clearTimeout(timer);
  }, [activeSlideIndex, slides.length]);
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!containerRef.current) return;
    const resizeObserver = new ResizeObserver((entries) => {
      for (let entry of entries) {
        setWidth(entry.contentRect.width);
      }
    });
    resizeObserver.observe(containerRef.current);
    return () => resizeObserver.disconnect();
  }, [slides.length]);

  const isNavigatingAway = useRef(false);
  const hasDraggedRef = useRef(false);

  // Ensure hardware/gesture back buttons always close open modals instead of navigating away
  useModalBackHandler(showImageModal, () => setShowImageModal(false), { id: 'detail-image-modal' });
  useModalBackHandler(showCroquisModal, () => setShowCroquisModal(false), { id: 'detail-croquis-modal' });
  useModalBackHandler(showMapModal, () => setShowMapModal(false), { id: 'detail-map-modal' });
  useModalBackHandler(showDeleteModal, () => setShowDeleteModal(false), { id: 'detail-delete-modal' });

  const [hoveredPoint, setHoveredPoint] = useState<{ lat: number, lng: number, ele?: number } | null>(null);
  const [lockedIndex, setLockedIndex] = useState<number | null>(null);
  const mapRef = useRef<L.Map | null>(null);
  const lastMapPanRef = useRef<number>(0);
  const rafHoverRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (rafHoverRef.current !== null) {
        cancelAnimationFrame(rafHoverRef.current);
      }
    };
  }, []);

  const handleHoverPoint = useCallback((p: { lat: number, lng: number, ele?: number } | null) => {
    if (rafHoverRef.current !== null) {
      cancelAnimationFrame(rafHoverRef.current);
    }
    rafHoverRef.current = requestAnimationFrame(() => {
      rafHoverRef.current = null;
      setHoveredPoint(p);
      if (!p || !mapRef.current) return;

      const map = mapRef.current;
      const now = Date.now();
      const latLng: [number, number] = [p.lat, p.lng];

      try {
        const bounds = map.getBounds();
        // Ensure bounds are valid and check with 15% inner padding
        const isOutsideOrNearEdge = !bounds.pad(-0.15).contains(latLng);

        if (isOutsideOrNearEdge) {
          // When outside or reaching screen boundary, pan immediately to keep in view (throttled to 100ms)
          if (now - lastMapPanRef.current > 100) {
            lastMapPanRef.current = now;
            map.panTo(latLng, { animate: true, duration: 0.25 });
          }
        } else {
          // While within inner viewport, smoothly follow every 220ms so point stays comfortably centered
          if (now - lastMapPanRef.current > 220) {
            lastMapPanRef.current = now;
            map.panTo(latLng, { animate: true, duration: 0.25 });
          }
        }
      } catch {
        if (now - lastMapPanRef.current > 150) {
          lastMapPanRef.current = now;
          map.panTo(latLng, { animate: true, duration: 0.25 });
        }
      }
    });
  }, []);

  const [gpxTrackState, setGpxTrackState] = useState<any[] | null>(null);
  const [gpxTrackActivityId, setGpxTrackActivityId] = useState<string | null>(null);
  const [gpxLoading, setGpxLoading] = useState(false);

  // Sufferfest / Matada Multi-Track logic
  const [sufferfestTracksMap, setSufferfestTracksMap] = useState<Record<string, Array<{lat: number, lng: number}>>>({});
  const [isGeneralMapActive, setIsGeneralMapActive] = useState(false);

  const sufferfestEvent = useMemo(() => {
    if (!activity || !activities || activities.length === 0) return null;
    const allEvents = groupMatadas(activities);
    const foundEvent = allEvents.find((e: any) => e.acts.some((a: any) => a.id === activity.id));
    if (foundEvent && foundEvent.acts.length > 0) {
      return foundEvent;
    }
    if (activity.isMatada) {
      return {
        id: activity.id,
        startDate: activity.date,
        endDate: activity.date,
        matadaName: activity.matadaName || '',
        acts: [activity]
      };
    }
    return null;
  }, [activity, activities]);

  const isMatadaComponent = useMemo(() => {
    if (!sufferfestEvent) return false;
    return (sufferfestEvent.acts && sufferfestEvent.acts.length > 1) || Boolean(activity?.isMatada);
  }, [sufferfestEvent, activity?.isMatada]);

  const matadaSummary = useMemo<MatadaSummaryData | null>(() => {
    return calculateMatadaSummary(sufferfestEvent);
  }, [sufferfestEvent]);

  const matadaCurrentStageIndex = useMemo(() => {
    if (!sufferfestEvent || !sufferfestEvent.acts || !activity) return -1;
    return sufferfestEvent.acts.findIndex((a: any) => a.id === activity.id);
  }, [sufferfestEvent, activity]);

  const getStageSnippet = useCallback((stageAct: any) => {
    if (!stageAct) return '';
    const d = stageAct.distance || stageAct.performance?.distanceKm;
    const r = stageAct.technical?.routeLengthM || stageAct.routeLengthM;
    const g = stageAct.elevationGain || stageAct.performance?.elevationGainM;
    const gr = (stageAct.technical?.grade || stageAct.grade || '').trim();
    const p = stageAct.technical?.pitches || stageAct.pitches;

    if (d && Number(d) > 0) {
      const numD = Number(d);
      return `${numD >= 10 ? Math.round(numD) : numD.toFixed(1)} km`;
    }
    if (r && Number(r) > 0) {
      return `${r} m`;
    }
    if (p && Number(p) > 0) {
      return `${p} lg${gr ? ` · ${gr}` : ''}`;
    }
    if (gr && gr !== '-') {
      return gr;
    }
    if (g && Number(g) > 0) {
      return `+${Math.round(Number(g))} m`;
    }
    return '';
  }, []);

  const formatMinutesDuration = useCallback((mins: number) => {
    if (!mins || mins <= 0) return '0 min';
    const h = Math.floor(mins / 60);
    const m = mins % 60;
    if (h === 0) return `${m} min`;
    return `${h}h ${m > 0 ? `${m}m` : ''}`.trim();
  }, []);

  useEffect(() => {
    if (!sufferfestEvent || sufferfestEvent.acts.length <= 1) {
      setSufferfestTracksMap({});
      return;
    }

    let isMounted = true;

    const fetchAllSufferfestTracks = async () => {
      const tracksObj: Record<string, Array<{lat: number, lng: number}>> = {};

      await Promise.all(
        sufferfestEvent.acts.map(async (act: any) => {
          if (Array.isArray(act.gpxTrack) && act.gpxTrack.length > 0) {
            tracksObj[act.id] = act.gpxTrack;
          } else if (typeof act.gpxTrack === 'string' && act.gpxTrack.trim().length > 0) {
            const pts = parseGpxStringToPoints(act.gpxTrack);
            if (pts.length > 0) {
              tracksObj[act.id] = pts;
            }
          } else if (act.gpxUrl) {
            try {
              const pts = await fetchGpxFromCloudinary(act.gpxUrl);
              if (pts && pts.length > 0) {
                tracksObj[act.id] = pts;
              }
            } catch (e) {
              console.warn(`Failed to fetch gpxUrl for sufferfest act ${act.id}`, e);
            }
          } else if (act.hasGpx) {
            try {
              const snap = await getDoc(doc(db, 'activities', act.id, 'tracks', 'main'));
              if (snap.exists() && snap.data().points && snap.data().points.length > 0) {
                tracksObj[act.id] = snap.data().points;
              } else if (act.location?.lat != null && act.location?.lng != null) {
                const lat = parseFloat(act.location.lat);
                const lng = parseFloat(act.location.lng);
                if (!isNaN(lat) && !isNaN(lng)) {
                  tracksObj[act.id] = [{ lat, lng }];
                }
              }
            } catch (e) {
              console.warn(`Failed to load track for sufferfest act ${act.id}`, e);
              if (act.location?.lat != null && act.location?.lng != null) {
                const lat = parseFloat(act.location.lat);
                const lng = parseFloat(act.location.lng);
                if (!isNaN(lat) && !isNaN(lng)) {
                  tracksObj[act.id] = [{ lat, lng }];
                }
              }
            }
          } else if (act.location?.lat != null && act.location?.lng != null) {
            const lat = parseFloat(act.location.lat);
            const lng = parseFloat(act.location.lng);
            if (!isNaN(lat) && !isNaN(lng)) {
              tracksObj[act.id] = [{ lat, lng }];
            }
          }
        })
      );

      if (isMounted) {
        setSufferfestTracksMap(tracksObj);
      }
    };

    fetchAllSufferfestTracks();

    return () => {
      isMounted = false;
    };
  }, [sufferfestEvent]);

  const getHaversineDistKm = (lat1: number, lon1: number, lat2: number, lon2: number) => {
    const R = 6371;
    const dLat = (lat2 - lat1) * Math.PI / 180;
    const dLon = (lon2 - lon1) * Math.PI / 180;
    const a = 
      Math.sin(dLat / 2) * Math.sin(dLat / 2) +
      Math.cos(lat1 * Math.PI / 180) * Math.cos(lat2 * Math.PI / 180) * 
      Math.sin(dLon / 2) * Math.sin(dLon / 2);
    const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
    return R * c;
  };

  const sufferfestStageInfo = useMemo(() => {
    if (!sufferfestEvent || !sufferfestEvent.acts) return [];

    const getDateStr = (d: any) => {
      if (!d) return '';
      if (typeof d === 'string') return d.split('T')[0];
      if (typeof d.toDate === 'function') return d.toDate().toISOString().split('T')[0];
      return new Date(d).toISOString().split('T')[0];
    };

    const calcTrackStats = (points: Array<{ lat: number, lng: number, ele?: number }>) => {
      if (!points || points.length < 2) {
        return { distKm: 0, eleGainM: 0, eleLossM: 0, slopePct: 0 };
      }
      let distKm = 0;
      let eleGainM = 0;
      let eleLossM = 0;
      for (let i = 0; i < points.length - 1; i++) {
        const p1 = points[i];
        const p2 = points[i + 1];
        const d = getHaversineDistKm(p1.lat, p1.lng, p2.lat, p2.lng);
        distKm += d;
        if (p1.ele !== undefined && p2.ele !== undefined) {
          const diff = p2.ele - p1.ele;
          if (diff > 0) eleGainM += diff;
          else if (diff < 0) eleLossM += Math.abs(diff);
        }
      }
      let slopePct = 0;
      const firstEle = points[0].ele ?? 1000;
      const lastEle = points[points.length - 1].ele ?? firstEle;
      if (distKm > 0) {
        const totalEleDiff = lastEle - firstEle;
        slopePct = (totalEleDiff / (distKm * 1000)) * 100;
      }
      return { distKm, eleGainM: Math.round(eleGainM), eleLossM: Math.round(eleLossM), slopePct };
    };

    const acts = sufferfestEvent.acts;
    const uniqueDates = new Set(acts.map((a: any) => getDateStr(a.date)).filter(Boolean));
    const isMultiDayJourney = uniqueDates.size === acts.length && acts.length > 1;

    const initialStages = acts.map((act: any, idx: number) => {
      const color = SUFFERFEST_COLORS[idx % SUFFERFEST_COLORS.length];
      let stageLabel = '';
      if (isMultiDayJourney) {
        stageLabel = `Día ${idx + 1}: ${act.name}`;
      } else if (acts.length > 1) {
        stageLabel = act.name || `Actividad ${idx + 1}`;
      } else {
        stageLabel = act.name;
      }

      let rawPoints: Array<{lat: number, lng: number, ele?: number}> = sufferfestTracksMap[act.id] || (
        act.id === gpxTrackActivityId && gpxTrackState && gpxTrackState.length > 0 ? gpxTrackState : (
          act.location?.lat != null && act.location?.lng != null && !isNaN(parseFloat(act.location.lat)) && !isNaN(parseFloat(act.location.lng))
            ? [{ lat: parseFloat(act.location.lat), lng: parseFloat(act.location.lng) }] 
            : []
        )
      );

      const hasRealGpx = Boolean(rawPoints && rawPoints.length > 1);

      return {
        act,
        index: idx,
        color,
        stageLabel,
        isMultiDayJourney,
        dateStr: getDateStr(act.date),
        rawPoints,
        hasRealGpx
      };
    });

    return initialStages.map((stage, idx) => {
      if (stage.hasRealGpx) {
        const computed = calcTrackStats(stage.rawPoints);
        return {
          act: stage.act,
          index: stage.index,
          color: stage.color,
          stageLabel: stage.stageLabel,
          isMultiDayJourney: stage.isMultiDayJourney,
          dateStr: stage.dateStr,
          points: stage.rawPoints,
          hasRealGpx: true,
          computedDist: computed.distKm,
          computedGain: computed.eleGainM,
          computedLoss: computed.eleLossM,
          computedSlope: computed.slopePct
        };
      }

      // Find end point of previous activity with points
      let prevEndPoint: { lat: number, lng: number, ele?: number } | null = null;
      for (let p = idx - 1; p >= 0; p--) {
        const prevStage = initialStages[p];
        if (prevStage.rawPoints && prevStage.rawPoints.length > 0) {
          const lastPt = prevStage.rawPoints[prevStage.rawPoints.length - 1];
          const ele = lastPt.ele !== undefined && !isNaN(lastPt.ele)
            ? lastPt.ele
            : (prevStage.act.location?.ele ? parseFloat(prevStage.act.location.ele) : undefined);
          prevEndPoint = { ...lastPt, ele };
          break;
        }
      }

      // Find start point of next activity with points
      let nextStartPoint: { lat: number, lng: number, ele?: number } | null = null;
      for (let n = idx + 1; n < initialStages.length; n++) {
        const nextStage = initialStages[n];
        if (nextStage.rawPoints && nextStage.rawPoints.length > 0) {
          const firstPt = nextStage.rawPoints[0];
          const ele = firstPt.ele !== undefined && !isNaN(firstPt.ele)
            ? firstPt.ele
            : (nextStage.act.location?.ele ? parseFloat(nextStage.act.location.ele) : undefined);
          nextStartPoint = { ...firstPt, ele };
          break;
        }
      }

      const currentLocPoint = stage.rawPoints && stage.rawPoints.length > 0 ? stage.rawPoints[0] : null;
      const synthPoints: Array<{ lat: number, lng: number, ele?: number }> = [];

      const areClose = (p1: { lat: number, lng: number }, p2: { lat: number, lng: number }) => {
        return Math.abs(p1.lat - p2.lat) < 0.00001 && Math.abs(p1.lng - p2.lng) < 0.00001;
      };

      if (prevEndPoint && nextStartPoint) {
        synthPoints.push(prevEndPoint);
        if (!areClose(prevEndPoint, nextStartPoint)) {
          synthPoints.push(nextStartPoint);
        }
      } else if (prevEndPoint) {
        synthPoints.push(prevEndPoint);
        if (currentLocPoint && !areClose(prevEndPoint, currentLocPoint)) {
          synthPoints.push(currentLocPoint);
        }
      } else if (nextStartPoint) {
        if (currentLocPoint) {
          synthPoints.push(currentLocPoint);
          if (!areClose(currentLocPoint, nextStartPoint)) {
            synthPoints.push(nextStartPoint);
          }
        } else {
          synthPoints.push(nextStartPoint);
        }
      }

      const finalPoints = synthPoints.length > 0 ? synthPoints : stage.rawPoints;

      // Ensure points have elevation for stats calculation
      const actGain = stage.act.performance?.elevationGainM || 0;
      const pointsWithEle = finalPoints.map((pt, pIdx) => {
        if (pt.ele !== undefined && !isNaN(pt.ele)) return pt;
        const baseEle = prevEndPoint?.ele !== undefined ? prevEndPoint.ele : 1000;
        const ele = pIdx === 0 ? baseEle : baseEle + actGain;
        return { ...pt, ele };
      });

      let computedDist = 0;
      let computedGain = 0;
      let computedLoss = 0;
      let computedSlope = 0;

      if (prevEndPoint && nextStartPoint) {
        computedDist = getHaversineDistKm(prevEndPoint.lat, prevEndPoint.lng, nextStartPoint.lat, nextStartPoint.lng);
        if (prevEndPoint.ele !== undefined && nextStartPoint.ele !== undefined) {
          const eleDiff = nextStartPoint.ele - prevEndPoint.ele;
          computedGain = eleDiff > 0 ? Math.round(eleDiff) : 0;
          if (computedDist > 0) {
            computedSlope = (eleDiff / (computedDist * 1000)) * 100;
          }
        } else {
          computedGain = stage.act.performance?.elevationGainM || 0;
        }
      } else if (prevEndPoint) {
        const targetPt = currentLocPoint || prevEndPoint;
        computedDist = getHaversineDistKm(prevEndPoint.lat, prevEndPoint.lng, targetPt.lat, targetPt.lng);
        if (prevEndPoint.ele !== undefined && targetPt.ele !== undefined) {
          const eleDiff = targetPt.ele - prevEndPoint.ele;
          computedGain = eleDiff > 0 ? Math.round(eleDiff) : 0;
          if (computedDist > 0) {
            computedSlope = (eleDiff / (computedDist * 1000)) * 100;
          }
        } else {
          computedGain = stage.act.performance?.elevationGainM || 0;
        }
      } else if (nextStartPoint) {
        const startPt = currentLocPoint || nextStartPoint;
        computedDist = getHaversineDistKm(startPt.lat, startPt.lng, nextStartPoint.lat, nextStartPoint.lng);
        if (startPt.ele !== undefined && nextStartPoint.ele !== undefined) {
          const eleDiff = nextStartPoint.ele - startPt.ele;
          computedGain = eleDiff > 0 ? Math.round(eleDiff) : 0;
          if (computedDist > 0) {
            computedSlope = (eleDiff / (computedDist * 1000)) * 100;
          }
        } else {
          computedGain = stage.act.performance?.elevationGainM || 0;
        }
      } else {
        const computed = calcTrackStats(pointsWithEle);
        computedDist = computed.distKm;
        computedGain = computed.eleGainM;
        computedLoss = computed.eleLossM;
        computedSlope = computed.slopePct;
      }

      return {
        act: stage.act,
        index: stage.index,
        color: stage.color,
        stageLabel: stage.stageLabel,
        isMultiDayJourney: stage.isMultiDayJourney,
        dateStr: stage.dateStr,
        points: pointsWithEle,
        hasRealGpx: false,
        computedDist,
        computedGain,
        computedLoss,
        computedSlope
      };
    });
  }, [sufferfestEvent, sufferfestTracksMap, activity, gpxTrackState, gpxTrackActivityId]);

  const singleTrackStats = useMemo(() => {
    if (!gpxTrackState || gpxTrackState.length < 2) return null;
    let distKm = 0;
    let gainM = 0;
    let lossM = 0;
    for (let i = 0; i < gpxTrackState.length - 1; i++) {
      const p1 = gpxTrackState[i];
      const p2 = gpxTrackState[i + 1];
      distKm += getHaversineDistKm(p1.lat, p1.lng, p2.lat, p2.lng);
      if (p1.ele !== undefined && p2.ele !== undefined) {
        const diff = p2.ele - p1.ele;
        if (diff > 0) gainM += diff;
        else if (diff < 0) lossM += Math.abs(diff);
      }
    }
    return {
      distKm: distKm.toFixed(2),
      gainM: Math.round(gainM),
      lossM: Math.round(lossM),
    };
  }, [gpxTrackState]);

  const sufferfestConnectingLines = useMemo(() => {
    if (sufferfestStageInfo.length <= 1) return [];

    const isClimbingType = (rawType: any) => {
      const norm = normalizeActivityType(rawType);
      return ['Clásica', 'Deportiva', 'Multilargo', 'Bloque', 'Psicobloc', 'Artificial', 'Hielo', 'Dry tooling', 'Mixto'].includes(norm);
    };

    const lines: Array<{
      id: string;
      fromName: string;
      toName: string;
      fromColor: string;
      toColor: string;
      positions: Array<[number, number]>;
      isClimbingLine: boolean;
      label: string;
      color: string;
      climbingName?: string;
    }> = [];

    const stagesWithPoints = sufferfestStageInfo.filter(s => s.points && s.points.length > 0);

    for (let i = 0; i < stagesWithPoints.length - 1; i++) {
      const stageA = stagesWithPoints[i];
      const stageB = stagesWithPoints[i + 1];

      const lastPointA = stageA.points[stageA.points.length - 1];
      const firstPointB = stageB.points[0];

      const latDiff = Math.abs(lastPointA.lat - firstPointB.lat);
      const lngDiff = Math.abs(lastPointA.lng - firstPointB.lng);

      if (latDiff > 0.00005 || lngDiff > 0.00005) {
        const idxA = sufferfestStageInfo.findIndex(s => s.act.id === stageA.act.id);
        const idxB = sufferfestStageInfo.findIndex(s => s.act.id === stageB.act.id);

        const rangeStages = idxA !== -1 && idxB !== -1 ? sufferfestStageInfo.slice(idxA, idxB + 1) : [stageA, stageB];
        const climbingStages = rangeStages.filter(s => isClimbingType(s.act.type));

        const isClimbingLine = climbingStages.length > 0;
        let label = `${stageA.stageLabel} ➔ ${stageB.stageLabel}`;
        let color = stageA.color || '#f59e0b';
        let climbingName = '';

        if (isClimbingLine) {
          climbingName = climbingStages.map(s => s.act.name || s.stageLabel).filter(Boolean).join(' + ');
          label = climbingName ? `Escalada: ${climbingName}` : `Escalada (${stageA.stageLabel} ➔ ${stageB.stageLabel})`;
          color = climbingStages[0]?.color || '#ea580c';
        }

        lines.push({
          id: `conn-${stageA.act.id}-${stageB.act.id}`,
          fromName: stageA.stageLabel,
          toName: stageB.stageLabel,
          fromColor: stageA.color,
          toColor: stageB.color,
          positions: [
            [lastPointA.lat, lastPointA.lng],
            [firstPointB.lat, firstPointB.lng]
          ],
          isClimbingLine,
          label,
          color,
          climbingName
        });
      }
    }

    return lines;
  }, [sufferfestStageInfo]);

  const sufferfestMasterBounds = useMemo(() => {
    const allCoords: Array<{lat: number, lng: number}> = [];
    sufferfestStageInfo.forEach(stage => {
      stage.points.forEach(p => allCoords.push(p));
    });
    if (allCoords.length === 0 && activity?.location?.lat && activity?.location?.lng) {
      allCoords.push({ lat: parseFloat(activity.location.lat), lng: parseFloat(activity.location.lng) });
    }
    return allCoords;
  }, [sufferfestStageInfo, activity]);

  const savedScrollYRef = useRef<number>(0);

  const handleOpenMapModal = useCallback(() => {
    savedScrollYRef.current = window.scrollY;
    setShowMapModal(true);
  }, []);

  const handleCloseMapModal = useCallback(() => {
    const targetY = savedScrollYRef.current;
    setShowMapModal(false);

    const applyScroll = () => {
      window.scrollTo({ top: targetY, behavior: 'instant' as ScrollBehavior });
    };
    applyScroll();
    requestAnimationFrame(applyScroll);
    setTimeout(applyScroll, 50);
    setTimeout(applyScroll, 120);
  }, []);

  const getStagePoints = useCallback((stage: any): Array<{lat: number, lng: number}> => {
    if (!stage) return [];
    const points: Array<{lat: number, lng: number}> = [];

    if (stage.points && stage.points.length > 0) {
      stage.points.forEach((p: any) => points.push({ lat: p.lat, lng: p.lng }));
    }

    if (sufferfestConnectingLines && sufferfestConnectingLines.length > 0) {
      const stageIdx = sufferfestStageInfo.findIndex(s => s.act.id === stage.act.id);
      sufferfestConnectingLines.forEach(line => {
        const isDirectMatch = line.id.includes(stage.act.id) || 
          (line.climbingName && stage.act.name && line.climbingName.includes(stage.act.name));

        let isSpanMatch = false;
        if (stageIdx !== -1) {
          const lineStageIndices = sufferfestStageInfo
            .map((s, idx) => line.id.includes(s.act.id) ? idx : -1)
            .filter(idx => idx !== -1);
          if (lineStageIndices.length >= 2) {
            const minIdx = Math.min(...lineStageIndices);
            const maxIdx = Math.max(...lineStageIndices);
            if (stageIdx >= minIdx && stageIdx <= maxIdx) {
              isSpanMatch = true;
            }
          }
        }

        if (isDirectMatch || isSpanMatch) {
          line.positions.forEach((pos: [number, number]) => points.push({ lat: pos[0], lng: pos[1] }));
        }
      });
    }

    if (points.length === 0 && stage.act?.location?.lat && stage.act?.location?.lng) {
      const lat = parseFloat(stage.act.location.lat);
      const lng = parseFloat(stage.act.location.lng);
      if (!isNaN(lat) && !isNaN(lng)) {
        points.push({ lat, lng });
      }
    }

    return points;
  }, [sufferfestConnectingLines, sufferfestStageInfo]);

  const activeStageTrack = useMemo(() => {
    if (isGeneralMapActive && sufferfestMasterBounds.length > 0) {
      return sufferfestMasterBounds;
    }
    const currentStage = sufferfestStageInfo.find(s => s.act.id === activity?.id);
    if (currentStage) {
      const pts = getStagePoints(currentStage);
      if (pts.length > 0) return pts;
    }
    if (gpxTrackState && gpxTrackState.length > 0) {
      return gpxTrackState;
    }
    if (activity?.location?.lat && activity?.location?.lng) {
      return [{ lat: parseFloat(activity.location.lat), lng: parseFloat(activity.location.lng) }];
    }
    return sufferfestMasterBounds;
  }, [isGeneralMapActive, sufferfestStageInfo, activity, gpxTrackState, sufferfestMasterBounds, getStagePoints]);

  // Combined track for all united GPXs in chronological stage order
  const sufferfestCombinedTrack = useMemo(() => {
    if (!sufferfestStageInfo || sufferfestStageInfo.length <= 1) return null;

    const allPts: Array<{ lat: number; lng: number; ele?: number }> = [];

    sufferfestStageInfo.forEach((stage) => {
      const stagePts = stage.points || [];
      if (stagePts.length === 0) return;

      stagePts.forEach((p) => {
        allPts.push({
          lat: p.lat,
          lng: p.lng,
          ele: p.ele !== undefined && !isNaN(p.ele) ? p.ele : undefined
        });
      });
    });

    if (allPts.length <= 1) return null;
    return allPts.length > 3000 ? decimateTrackPoints(allPts, 2500) : allPts;
  }, [sufferfestStageInfo]);

  // Combined statistics across all united GPXs / stages
  const sufferfestCombinedStats = useMemo(() => {
    if (!sufferfestStageInfo || sufferfestStageInfo.length <= 1) return null;

    let totalDistKm = 0;
    let totalGainM = 0;
    let totalLossM = 0;
    let totalDurationMinutes = 0;
    let totalMovingTimeSec = 0;
    let totalPitches = 0;
    let hasAnyDist = false;
    let hasAnyGain = false;

    sufferfestStageInfo.forEach(stage => {
      const act = stage.act;
      // Distance: prefer actual activity performance distance or computed distance from real GPX
      const d = act.performance?.distanceKm ?? (stage.hasRealGpx ? stage.computedDist : (stage.computedDist || 0));
      if (typeof d === 'number' && d > 0) {
        totalDistKm += d;
        hasAnyDist = true;
      }

      // Elevation Gain
      const g = act.performance?.elevationGainM ?? (stage.hasRealGpx ? stage.computedGain : (stage.computedGain || 0));
      if (typeof g === 'number' && g > 0) {
        totalGainM += g;
        hasAnyGain = true;
      }

      // Elevation Loss
      const l = act.performance?.elevationLossM ?? stage.computedLoss ?? 0;
      if (typeof l === 'number' && l > 0) {
        totalLossM += l;
      }

      // Duration
      const dur = act.durationMinutes || act.duration || (act.performance?.movingTimeSec ? Math.round(act.performance.movingTimeSec / 60) : 0);
      if (typeof dur === 'number' && dur > 0) {
        totalDurationMinutes += dur;
      }
      if (act.performance?.movingTimeSec) {
        totalMovingTimeSec += act.performance.movingTimeSec;
      }

      // Pitches
      const p = Number(act.technical?.pitches);
      if (!isNaN(p) && p > 0) {
        totalPitches += p;
      }
    });

    // Fallback distance calculation from combined track if stages had no stored distance
    if (!hasAnyDist && sufferfestCombinedTrack && sufferfestCombinedTrack.length > 1) {
      for (let i = 0; i < sufferfestCombinedTrack.length - 1; i++) {
        totalDistKm += getHaversineDistKm(
          sufferfestCombinedTrack[i].lat,
          sufferfestCombinedTrack[i].lng,
          sufferfestCombinedTrack[i + 1].lat,
          sufferfestCombinedTrack[i + 1].lng
        );
      }
      if (totalDistKm > 0) hasAnyDist = true;
    }

    // Combined avg speed
    let avgSpeedKmh: number | null = null;
    const effectiveHours = totalMovingTimeSec > 0 ? (totalMovingTimeSec / 3600) : (totalDurationMinutes > 0 ? (totalDurationMinutes / 60) : 0);
    if (totalDistKm > 0 && effectiveHours > 0) {
      avgSpeedKmh = Number((totalDistKm / effectiveHours).toFixed(1));
    }

    return {
      totalDistKm: hasAnyDist ? Number(totalDistKm.toFixed(2)) : 0,
      totalGainM: hasAnyGain ? Math.round(totalGainM) : 0,
      totalLossM: Math.round(totalLossM),
      totalDurationMinutes,
      totalPitches,
      avgSpeedKmh,
      stageCount: sufferfestStageInfo.length
    };
  }, [sufferfestStageInfo, sufferfestCombinedTrack]);

  const elevationProfileTrack = useMemo(() => {
    if (isGeneralMapActive && sufferfestCombinedTrack && sufferfestCombinedTrack.length > 1) {
      return sufferfestCombinedTrack;
    }
    let pts: any[] = [];
    if (gpxTrackState && gpxTrackState.length > 1) {
      pts = gpxTrackState;
    } else if (isMatadaComponent && activity) {
      if (activeStageTrack && activeStageTrack.length > 1) {
        pts = activeStageTrack;
      } else {
        const stageTrack = sufferfestTracksMap[activity.id];
        if (stageTrack && stageTrack.length > 1) {
          pts = stageTrack;
        }
      }
    }
    return pts && pts.length > 1500 ? decimateTrackPoints(pts, 1200) : pts;
  }, [isGeneralMapActive, sufferfestCombinedTrack, gpxTrackState, activity, isMatadaComponent, activeStageTrack, sufferfestTracksMap]);

  const initialMapCenter = useMemo<[number, number]>(() => {
    if (activeStageTrack && activeStageTrack.length > 0) {
      return [activeStageTrack[0].lat, activeStageTrack[0].lng];
    }
    if (activity?.location?.lat != null && activity?.location?.lng != null) {
      const lat = parseFloat(activity.location.lat);
      const lng = parseFloat(activity.location.lng);
      if (!isNaN(lat) && !isNaN(lng)) {
        return [lat, lng];
      }
    }
    if (sufferfestMasterBounds && sufferfestMasterBounds.length > 0) {
      return [sufferfestMasterBounds[0].lat, sufferfestMasterBounds[0].lng];
    }
    return [40.4168, -3.7038];
  }, [activeStageTrack, activity, sufferfestMasterBounds]);

  const hasValidMapData = useMemo(() => {
    if (activity?.location?.lat != null && activity?.location?.lng != null) {
      const lat = parseFloat(activity.location.lat);
      const lng = parseFloat(activity.location.lng);
      if (!isNaN(lat) && !isNaN(lng)) return true;
    }
    if (gpxTrackState && gpxTrackState.length > 0) return true;
    if (activeStageTrack && activeStageTrack.length > 0) return true;
    if (sufferfestMasterBounds && sufferfestMasterBounds.length > 0) return true;
    return false;
  }, [activity, gpxTrackState, activeStageTrack, sufferfestMasterBounds]);

  const currentStageInfo = useMemo(() => {
    return sufferfestStageInfo.find(s => s.act.id === activity?.id);
  }, [sufferfestStageInfo, activity?.id]);

  const sortedStagesForMap = useMemo(() => {
    if (!sufferfestStageInfo || sufferfestStageInfo.length === 0) return [];
    if (isGeneralMapActive) return sufferfestStageInfo;
    // Render non-active stages first, and the currently selected stage last so it sits on top in SVG layer order
    return [...sufferfestStageInfo].sort((a, b) => {
      const aCurrent = a.act.id === activity?.id;
      const bCurrent = b.act.id === activity?.id;
      if (aCurrent && !bCurrent) return 1;
      if (!aCurrent && bCurrent) return -1;
      return a.index - b.index;
    });
  }, [sufferfestStageInfo, activity?.id, isGeneralMapActive]);

  const isSyntheticTrack = useMemo(() => {
    if (isGeneralMapActive && sufferfestCombinedTrack && sufferfestCombinedTrack.length > 1) {
      return false;
    }
    if (currentStageInfo) {
      return !currentStageInfo.hasRealGpx;
    }
    return !gpxTrackState || gpxTrackState.length <= 1;
  }, [isGeneralMapActive, sufferfestCombinedTrack, currentStageInfo, gpxTrackState]);

  const displayKm = useMemo(() => {
    if (isGeneralMapActive && sufferfestCombinedStats && sufferfestCombinedStats.totalDistKm > 0) {
      return sufferfestCombinedStats.totalDistKm;
    }
    const manualKm = activity?.performance?.distanceKm ?? currentStageInfo?.act?.performance?.distanceKm;
    if (manualKm !== undefined && manualKm !== null && manualKm > 0) {
      return manualKm;
    }
    if (isSyntheticTrack) {
      return '-';
    }
    if (currentStageInfo && currentStageInfo.computedDist > 0) {
      return Number(currentStageInfo.computedDist.toFixed(2));
    }
    return 0;
  }, [isGeneralMapActive, sufferfestCombinedStats, activity?.performance?.distanceKm, currentStageInfo, isSyntheticTrack]);

  // Memoize GPX lat/lng coordinate tuples to avoid creating thousands of arrays on every render/hover
  const gpxPositions = useMemo<[number, number][]>(() => {
    if (isGeneralMapActive && sufferfestCombinedTrack && sufferfestCombinedTrack.length > 0) {
      return sufferfestCombinedTrack.map(p => [p.lat, p.lng]);
    }
    if (!gpxTrackState || gpxTrackState.length === 0) return [];
    return gpxTrackState.map((p: any) => [p.lat, p.lng]);
  }, [isGeneralMapActive, sufferfestCombinedTrack, gpxTrackState]);

  const displayMeters = useMemo(() => {
    if (isGeneralMapActive && sufferfestCombinedStats && sufferfestCombinedStats.totalGainM > 0) {
      return sufferfestCombinedStats.totalGainM;
    }
    const manualMeters = activity?.performance?.elevationGainM ?? currentStageInfo?.act?.performance?.elevationGainM;
    if (manualMeters !== undefined && manualMeters !== null && manualMeters > 0) {
      return manualMeters;
    }
    if (!isSyntheticTrack && currentStageInfo && currentStageInfo.computedGain > 0) {
      return currentStageInfo.computedGain;
    }
    return 0;
  }, [isGeneralMapActive, sufferfestCombinedStats, activity?.performance?.elevationGainM, currentStageInfo, isSyntheticTrack]);

  const displaySpeed = useMemo(() => {
    if (isGeneralMapActive && sufferfestCombinedStats?.avgSpeedKmh) {
      return sufferfestCombinedStats.avgSpeedKmh.toFixed(1);
    }
    const storedSpeed = Number(
      activity?.performance?.averageSpeedKmh ?? currentStageInfo?.act?.performance?.averageSpeedKmh
    );
    if (Number.isFinite(storedSpeed) && storedSpeed > 0) {
      return storedSpeed.toFixed(1);
    }
    return '-';
  }, [isGeneralMapActive, sufferfestCombinedStats, activity?.performance?.averageSpeedKmh, currentStageInfo?.act?.performance?.averageSpeedKmh]);

  const handleSelectStageInModal = useCallback((stage: any) => {
    if (!stage || !stage.act) return;
    setIsGeneralMapActive(false);

    if (stage.act.id !== activity?.id) {
      if (sufferfestTracksMap[stage.act.id] && sufferfestTracksMap[stage.act.id].length > 0) {
        setGpxTrackState(sufferfestTracksMap[stage.act.id]);
        setGpxTrackActivityId(stage.act.id);
        setGpxLoading(false);
      } else if (stage.points && stage.points.length > 1) {
        setGpxTrackState(stage.points);
        setGpxTrackActivityId(stage.act.id);
        setGpxLoading(false);
      } else if (stage.act.gpxTrack && stage.act.gpxTrack.length > 0) {
        setGpxTrackState(stage.act.gpxTrack);
        setGpxTrackActivityId(stage.act.id);
        setGpxLoading(false);
      }
      setActivity(stage.act);
      touchActivityAccess(stage.act);
      if (!Capacitor.isNativePlatform()) {
        window.history.replaceState(window.history.state, '', `/activity/${stage.act.id}`);
      }
    }
  }, [activity, touchActivityAccess, sufferfestTracksMap]);

  const handleShowGeneralMapInModal = useCallback(() => {
    setIsGeneralMapActive(true);
    if (mapRef.current && sufferfestMasterBounds.length > 0) {
      mapRef.current.invalidateSize();
      if (sufferfestMasterBounds.length > 1) {
        const bounds = L.latLngBounds(sufferfestMasterBounds.map(p => [p.lat, p.lng]));
        mapRef.current.fitBounds(bounds, { padding: [40, 40], animate: true });
      } else {
        mapRef.current.setView([sufferfestMasterBounds[0].lat, sufferfestMasterBounds[0].lng], 14, { animate: true });
      }
    }
  }, [sufferfestMasterBounds]);

  // Persist map layer selection
  const [activeLayer, setActiveLayer] = useState(() => localStorage.getItem('selectedMapLayer') || 'OpenStreetMap');

  useEffect(() => {
    localStorage.setItem('selectedMapLayer', activeLayer);
  }, [activeLayer]);

  useEffect(() => {
    if (showMapModal) {
      const t1 = setTimeout(() => {
        if (mapRef.current) mapRef.current.invalidateSize();
      }, 100);
      const t2 = setTimeout(() => {
        if (mapRef.current) mapRef.current.invalidateSize();
      }, 300);
      return () => {
        clearTimeout(t1);
        clearTimeout(t2);
      };
    }
  }, [showMapModal]);

  useEffect(() => {
    if (activitiesLoading) return;
    
    let active = true;
    
    if (id) {
      const found = activities.find(a => a.id === id);
      if (found) {
        if (active) {
          setActivity(found);
          touchActivityAccess(found);
        }
        
        // Fetch gear details if gearIds exists, in chunks of 30 to respect Firestore limits
        if (found.gearIds && found.gearIds.length > 0) {
          const gearIds = found.gearIds;
          const chunkSize = 30;
          const chunks = [];
          for (let i = 0; i < gearIds.length; i += chunkSize) {
            chunks.push(gearIds.slice(i, i + chunkSize));
          }

          const promises = chunks.map(chunk => {
            const q = query(collection(db, 'gear'), where('__name__', 'in', chunk));
            return getDocs(q);
          });

          Promise.all(promises).then(snaps => {
            if (!active) return;
            const results: any[] = [];
            snaps.forEach(snap => {
              snap.docs.forEach(docSnap => {
                results.push({
                  id: docSnap.id,
                  ...docSnap.data()
                });
              });
            });
            setGearDetails(results);
          }).catch(err => {
            console.error("Failed to fetch gear batch details in chunks:", err);
          });
        }
        if (active) setLoading(false);
      } else {
        // Fallback: Fetch directly from Firestore for friend/public activities or direct link
        getDoc(doc(db, 'activities', id)).then(snap => {
          if (!active) return;
          if (snap.exists()) {
            const data = { id: snap.id, ...snap.data(), type: normalizeActivityType(snap.data().type) } as any;
            setActivity(data);
            touchActivityAccess(data);

            if (data.gearIds && data.gearIds.length > 0) {
              const gearIds = data.gearIds;
              const chunkSize = 30;
              const chunks = [];
              for (let i = 0; i < gearIds.length; i += chunkSize) {
                chunks.push(gearIds.slice(i, i + chunkSize));
              }

              const promises = chunks.map(chunk => {
                const q = query(collection(db, 'gear'), where('__name__', 'in', chunk));
                return getDocs(q);
              });

              Promise.all(promises).then(snaps => {
                if (!active) return;
                const results: any[] = [];
                snaps.forEach(snap => {
                  snap.docs.forEach(docSnap => {
                    results.push({
                      id: docSnap.id,
                      ...docSnap.data()
                    });
                  });
                });
                setGearDetails(results);
              }).catch(err => {
                console.error("Failed to fetch gear batch details in chunks:", err);
              });
            }
          }
        }).catch(async (err) => {
          console.warn("Could not fetch activity directly, trying cache:", err);
          checkFirestoreQuotaError(err);
          try {
            const cachedSnap = await getDocFromCache(doc(db, 'activities', id));
            if (active && cachedSnap.exists()) {
              const data = { id: cachedSnap.id, ...cachedSnap.data(), type: normalizeActivityType(cachedSnap.data().type) } as any;
              setActivity(data);
            }
          } catch (cacheErr) {
            console.warn("Cache fallback also failed:", cacheErr);
          }
        }).finally(() => {
          if (active) setLoading(false);
        });
      }
    }

    return () => {
      active = false;
    };
  }, [id, activities, activitiesLoading]);

  // Separated useEffect to load GPX track and reset interactive state whenever active activity changes (e.g. stage selector)
  useEffect(() => {
    if (activitiesLoading || !activity?.id) return;

    let active = true;

    // Reset map hover and locked/fixed index to avoid showing "bolita" on wrong positions of previous stage
    setHoveredPoint(null);
    setLockedIndex(null);

    // If we already have the track of the current active activity in gpxTrackState, do not trigger a reload
    if (gpxTrackActivityId === activity.id && gpxTrackState && gpxTrackState.length > 0) {
      if (active) setGpxLoading(false);
      return;
    }

    if (sufferfestTracksMap[activity.id] && sufferfestTracksMap[activity.id].length > 0) {
      if (active) {
        setGpxTrackState(sufferfestTracksMap[activity.id]);
        setGpxTrackActivityId(activity.id);
        setGpxLoading(false);
      }
      return;
    }

    if (active) setGpxLoading(true);

    const fallbackLoadFromFirestore = () => {
      getDoc(doc(db, 'activities', activity.id, 'tracks', 'main')).then(snap => {
        if (!active) return;
        if (snap.exists() && snap.data().points && Array.isArray(snap.data().points) && snap.data().points.length > 0) {
          const pts = snap.data().points;
          setGpxTrackState(pts);
          setGpxTrackActivityId(activity.id);
          setSufferfestTracksMap(prev => ({ ...prev, [activity.id]: pts }));
          // Seamless background migration: upload track to Cloudinary and attach gpxUrl
          if (pts.length > 0 && !activity.gpxUrl) {
            uploadGpxToCloudinary(pts, activity.id).then(url => {
              if (url) {
                updateDoc(doc(db, 'activities', activity.id), { gpxUrl: url }).catch(() => {});
              }
            }).catch(() => {});
          }
        } else if (Array.isArray(activity.gpxTrack) && activity.gpxTrack.length > 0) {
          setGpxTrackState(activity.gpxTrack);
          setGpxTrackActivityId(activity.id);
        } else if (typeof activity.gpxTrack === 'string' && activity.gpxTrack.trim().length > 0) {
          const pts = parseGpxStringToPoints(activity.gpxTrack);
          if (pts.length > 0) {
            setGpxTrackState(pts);
            setGpxTrackActivityId(activity.id);
            setSufferfestTracksMap(prev => ({ ...prev, [activity.id]: pts }));
          } else {
            setGpxTrackState(null);
            setGpxTrackActivityId(null);
          }
        } else {
          setGpxTrackState(null);
          setGpxTrackActivityId(null);
        }
      }).catch(async (e) => {
        console.error("Failed to load GPX track for active activity:", e);
        checkFirestoreQuotaError(e);
        if (active) {
          let cachedPoints: any[] | null = null;
          try {
            const cachedSnap = await getDocFromCache(doc(db, 'activities', activity.id, 'tracks', 'main'));
            if (cachedSnap.exists() && cachedSnap.data().points && Array.isArray(cachedSnap.data().points) && cachedSnap.data().points.length > 0) {
              cachedPoints = cachedSnap.data().points;
            }
          } catch (cacheErr) {}

          if (cachedPoints && cachedPoints.length > 0) {
            setGpxTrackState(cachedPoints);
            setGpxTrackActivityId(activity.id);
            setSufferfestTracksMap(prev => ({ ...prev, [activity.id]: cachedPoints! }));
          } else if (Array.isArray(activity.gpxTrack) && activity.gpxTrack.length > 0) {
            setGpxTrackState(activity.gpxTrack);
            setGpxTrackActivityId(activity.id);
          } else if (typeof activity.gpxTrack === 'string' && activity.gpxTrack.trim().length > 0) {
            const pts = parseGpxStringToPoints(activity.gpxTrack);
            setGpxTrackState(pts.length > 0 ? pts : null);
            setGpxTrackActivityId(activity.id);
          } else {
            setGpxTrackState(null);
            setGpxTrackActivityId(null);
          }
        }
      }).finally(() => {
        if (active) setGpxLoading(false);
      });
    };

    // 1. If activity already has a Cloudinary gpxUrl, fetch directly from CDN (0 Firestore read quota consumed!)
    if (activity.gpxUrl) {
      fetchGpxFromCloudinary(activity.gpxUrl).then(pts => {
        if (!active) return;
        if (pts && pts.length > 0) {
          setGpxTrackState(pts);
          setGpxTrackActivityId(activity.id);
          setSufferfestTracksMap(prev => ({ ...prev, [activity.id]: pts }));
          setGpxLoading(false);
        } else {
          fallbackLoadFromFirestore();
        }
      }).catch(() => {
        if (active) fallbackLoadFromFirestore();
      });
    } else {
      fallbackLoadFromFirestore();
    }

    return () => {
      active = false;
    };
  }, [activity?.id, activitiesLoading]);

  const isActivityOwner = useMemo(() => {
    if (!user?.uid || !activity) return false;
    if (activity.userId) {
      return activity.userId === user.uid;
    }
    if (user.email && activity.userEmail) {
      return activity.userEmail.toLowerCase() === user.email.toLowerCase();
    }
    return true;
  }, [user?.uid, user?.email, activity]);

  const confirmDelete = async () => {
    if (!user || !id || isDeleting) return;
    if (!isActivityOwner) {
      setDeleteError(
        language === 'es'
          ? 'No tienes permisos para eliminar una actividad compartida de otro usuario.'
          : 'You do not have permission to delete another user\'s shared activity.'
      );
      return;
    }

    setDeleteError(null);
    setIsDeleting(true);

    // Determine target page before deletion
    const targetPath = activity?.status === 'Planned' ? '/planned' : '/';

    try {
      sessionStorage.setItem('user-initiated-write', 'true');
      window.dispatchEvent(new CustomEvent('user-initiated-write'));

      const webhookUrl = localStorage.getItem('googleSheetsWebhookUrl');
      const isOnline = navigator.onLine;
      const activityRef = doc(db, 'activities', id);

      if (!isOnline) {
        if (activity?.isPendingOffline) {
          await removeActivityFromQueue(id).catch(() => {});
        } else {
          await enqueueActivity(
            user.uid,
            'delete',
            id,
            { dataType: 'activity' },
            null,
            false,
            !webhookUrl,
            undefined,
            undefined,
            undefined,
            { dataType: 'activity' }
          ).catch(err => {
            console.warn("Failed to enqueue deletion in offline queue:", err);
          });
        }

        isNavigatingAway.current = true;
        triggerNotification(NotificationType.Warning);
        setShowDeleteModal(false);
        navigate(targetPath, { replace: true });
        return;
      }

      // Online: check whether the document actually exists on Firestore before committing batch delete
      const remoteSnap = await getDoc(activityRef);

      if (!remoteSnap.exists()) {
        // Activity only existed locally (e.g. unsynced offline item or already deleted on server)
        await removeActivityFromQueue(id).catch(() => {});
      } else {
        const remoteData = remoteSnap.data();
        const ownsRemote =
          remoteData?.userId === user.uid ||
          (!remoteData?.userId && user.email && remoteData?.userEmail?.toLowerCase() === user.email.toLowerCase());

        if (!ownsRemote) {
          setDeleteError(
            language === 'es'
              ? 'No tienes permisos para eliminar esta actividad.'
              : 'You do not have permission to delete this activity.'
          );
          setIsDeleting(false);
          return;
        }

        // Remove any stale local queue mutations for this ID first
        await removeActivityFromQueue(id).catch(() => {});

        // Delete associated Cloudinary assets (non-blocking)
        if (activity && activity.imageUrl) {
          deleteFromCloudinary(activity.imageUrl, id).catch(e => {
            console.warn("Failed to delete activity image from Cloudinary:", e);
          });
        }
        if (activity && activity.croquisUrl) {
          deleteFromCloudinary(activity.croquisUrl, id).catch(e => {
            console.warn("Failed to delete activity croquis from Cloudinary:", e);
          });
        }
        if (activity && Array.isArray(activity.photos)) {
          activity.photos.forEach(photoUrl => {
            if (photoUrl) {
              deleteFromCloudinary(photoUrl, id).catch(e => {
                console.warn("Failed to delete activity gallery photo from Cloudinary:", e);
              });
            }
          });
        }
        if (activity && activity.gpxUrl && activity.gpxUrl.includes('cloudinary.com')) {
          deleteFromCloudinary(activity.gpxUrl, id).catch(e => {
            console.warn("Failed to delete activity GPX track from Cloudinary:", e);
          });
        }

        // Opt-in sync delete for Google Sheets
        if (webhookUrl) {
          syncToGoogleSheets(webhookUrl, { id, action: 'delete', dataType: 'activity' }).catch(e => {
            console.warn("Failed to delete activity from sheets:", e);
          });
        }

        // Set deletion flag to suppress "Sincronizado con la nube" notification
        sessionStorage.setItem('is-deleting-db', 'true');
        setTimeout(() => {
          sessionStorage.removeItem('is-deleting-db');
        }, 5000);

        const batch = writeBatch(db);
        batch.delete(activityRef);

        const trackRef = doc(db, 'activities', id, 'tracks', 'main');
        const trackSnap = await getDoc(trackRef).catch(() => null);
        if (trackSnap?.exists()) {
          batch.delete(trackRef);
        }

        await batch.commit();
      }

      // Decrement aggregated stats separately with nested maps so stats edge cases never block activity deletion
      if (user && activity && activity.status === 'Logged' && activity.date) {
        let year = NaN;
        if (typeof activity.date === 'string') {
          year = parseInt(activity.date.split('-')[0], 10);
        } else if (typeof activity.date?.toDate === 'function') {
          year = activity.date.toDate().getFullYear();
        } else {
          const parsedDate = new Date(activity.date);
          if (!isNaN(parsedDate.getTime())) year = parsedDate.getFullYear();
        }
        if (!isNaN(year)) {
          const distanceDelta = -(activity.performance?.distanceKm || 0);
          const elevationDelta = -(activity.performance?.elevationGainM || 0);
          const allPartners = [activity.partners, activity.ropePartners].filter(Boolean).join(',');
          updateUserStats(
            user.uid,
            year,
            distanceDelta,
            elevationDelta,
            -1,
            activity.type,
            allPartners
          ).catch(statsErr => {
            console.warn("Non-fatal error updating user_stats after deletion:", statsErr);
          });
        }
      }

      isNavigatingAway.current = true;
      triggerNotification(NotificationType.Warning);
      setShowDeleteModal(false);
      navigate(targetPath, { replace: true });
    } catch (error: any) {
      console.error("Error committing deletion:", error);
      handleFirestoreError(error, OperationType.DELETE, `activities/${id}`, user);
      setDeleteError(
        language === 'es'
          ? 'No se pudo eliminar la actividad por permisos insuficientes o un error de red.'
          : 'Could not delete activity due to insufficient permissions or a network error.'
      );
      setIsDeleting(false);
    }
  };

  const [copiedToast, setCopiedToast] = useState(false);

  const locationSubtitle = useMemo(() => {
    if (!activity?.location) return '';
    const parts = [
      activity.location.sector,
      activity.location.area,
      activity.location.town,
      activity.location.range,
      activity.location.country
    ].filter(Boolean);
    return parts.join(' • ');
  }, [activity?.location]);

  const formattedDateString = useMemo(() => {
    if (!activity) return '';
    const formatDateObj = (d: any) => {
      if (!d) return '';
      try {
        if (typeof d === 'string') {
          return format(parseISO(d), 'dd/MM/yyyy');
        } else if (typeof d.toDate === 'function') {
          return format(d.toDate(), 'dd/MM/yyyy');
        } else {
          return format(new Date(d), 'dd/MM/yyyy');
        }
      } catch {
        return '';
      }
    };

    const startStr = formatDateObj(activity.date);
    const endStr = activity.endDate ? formatDateObj(activity.endDate) : '';
    const toConnector = language === 'es' ? 'al' : language === 'fr' ? 'au' : 'to';

    if (startStr) {
      if (endStr && startStr !== endStr) {
        return `${startStr} ${toConnector} ${endStr}`;
      }
      return startStr;
    }
    if (activity.status === 'Planned') {
      return '';
    }
    return t('unknownDate');
  }, [activity, language, t]);

  const handleShare = useCallback(async () => {
    triggerImpact('light');
    if (!activity) return;
    const isVertical = isClimbingOrVerticalType(activity.type);
    const transType = getTranslatedType(activity.type, t);

    // Build rich mountain summary (Ficha Alpina)
    const lines: string[] = [];
    lines.push(`🏔️ Alpine Tracker: ${activity.name || 'Actividad'}`);
    if (locationSubtitle) {
      lines.push(`📍 ${locationSubtitle}`);
    }
    if (formattedDateString) {
      lines.push(`📅 ${formattedDateString}`);
    }

    const grade = activity.technical?.grade && activity.technical.grade !== '-' ? ` [${activity.technical.grade}]` : '';
    lines.push(`🧗 ${transType}${grade}`);

    const metricsParts: string[] = [];
    if (activity.performance?.elevationGainM) {
      metricsParts.push(`+${activity.performance.elevationGainM}m desnivel`);
    }
    if (!isVertical && displayKm && displayKm !== '-' && displayKm > 0) {
      metricsParts.push(`${displayKm} km`);
    }
    if (activity.durationMinutes) {
      const h = Math.floor(activity.durationMinutes / 60);
      const m = activity.durationMinutes % 60;
      metricsParts.push(h > 0 ? `${h}h ${m > 0 ? `${m}m` : ''}`.trim() : `${m}m`);
    }
    if (metricsParts.length > 0) {
      lines.push(`📊 ${metricsParts.join(' | ')}`);
    }

    const companions = [activity.partners, activity.ropePartners].filter(Boolean).join(', ');
    if (companions) {
      lines.push(`👥 Con: ${companions}`);
    }

    if (activity.comment) {
      const trimmedComment = activity.comment.trim();
      const shortComment = trimmedComment.length > 140 ? trimmedComment.slice(0, 137) + '...' : trimmedComment;
      lines.push(`📝 "${shortComment}"`);
    }

    lines.push(`\n🔗 ${window.location.href}`);
    const summaryText = lines.join('\n');

    const shareData = {
      title: activity.name || 'Alpine Tracker',
      text: summaryText,
      url: window.location.href,
    };

    if (navigator.share && navigator.canShare && navigator.canShare(shareData)) {
      try {
        await navigator.share(shareData);
        return;
      } catch (err: any) {
        if (err.name !== 'AbortError') {
          console.warn('Share failed:', err);
        }
      }
    }

    try {
      await navigator.clipboard.writeText(summaryText);
      setCopiedToast(true);
      setTimeout(() => setCopiedToast(false), 2600);
    } catch (err) {
      console.warn('Clipboard copy failed:', err);
    }
  }, [activity, displayKm, locationSubtitle, formattedDateString, t]);

  const handleDownloadGPX = useCallback(async () => {
    if (!gpxTrackState || gpxTrackState.length === 0) return;
    triggerImpact('light');
    const safeName = (activity?.name || 'activity').replace(/[/\\?%*:|"<>]/g, '_');
    const trkpts = gpxTrackState
      .filter((p: any) => p && typeof p.lat === 'number' && typeof p.lng === 'number')
      .map((p: any) => {
        const ele = typeof p.ele === 'number' ? `\n        <ele>${p.ele.toFixed(1)}</ele>` : '';
        const time = p.time ? `\n        <time>${p.time}</time>` : '';
        return `      <trkpt lat="${p.lat}" lon="${p.lng}">${ele}${time}\n      </trkpt>`;
      })
      .join('\n');

    const isGarminActivity = Boolean(activity?.garminId || activity?.source === 'garmin');
    const creatorString = isGarminActivity ? "Alpine Tracker with Garmin Connect" : "Alpine Tracker";

    const gpxContent = `<?xml version="1.0" encoding="UTF-8"?>
<gpx version="1.1" creator="${creatorString}" xmlns="http://www.topografix.com/GPX/1/1">
  <metadata>
    <name>${safeName}</name>
    <time>${new Date().toISOString()}</time>
  </metadata>
  <trk>
    <name>${safeName}</name>
    <trkseg>
${trkpts}
    </trkseg>
  </trk>
</gpx>`;

    const blob = new Blob([gpxContent], { type: 'application/gpx+xml' });
    if (Capacitor.isNativePlatform()) {
      try {
        const file = await Filesystem.writeFile({
          path: `${safeName}.gpx`,
          data: gpxContent,
          directory: Directory.Cache,
          recursive: true,
        });
        await Share.share({
          title: `${safeName}.gpx`,
          text: 'Archivo GPX exportado desde Alpine Tracker',
          url: file.uri,
          dialogTitle: 'Guardar o compartir GPX',
        });
      } catch (error) {
        console.error('Error exporting GPX on native platform:', error);
      }
      return;
    }
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${safeName}.gpx`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  }, [activity, gpxTrackState]);

  if (loading) return <ActivityDetailSkeleton />;
  if (!activity) return <div className="text-center mt-12 text-on-surface-variant font-medium p-8 bg-surface-container-lowest rounded-3xl border border-white/5">{t('activityNotFound')}</div>;

  return (
    <>
      <motion.div 
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        transition={{ duration: 0.15, ease: "easeOut" }}
        style={{ viewTransitionName: `activity-card-${activity.id}` }}
        className="activity-screen space-y-5 sm:space-y-6 pb-24 max-w-4xl mx-auto"
      >
        {/* Top Mobile Hero & Action Bar */}
        <section className="activity-header space-y-3">
          {/* Top Line: Sport Tag, Date, Badges (Left) vs Delete Button (Right) - Guaranteed single horizontal row */}
          <div className="flex items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-x-2 gap-y-1 min-w-0 flex-1 py-0.5">
              {/* Activity Type Icon - Vector SVG */}
              <div 
                className="inline-flex items-center justify-center w-9 h-9 sm:w-10 sm:h-10 rounded-xl sm:rounded-2xl shadow-xs shrink-0 p-1.5 transition-all border"
                style={{ 
                  backgroundColor: `${getActivityColor(activity.type)}22`,
                  color: getActivityColor(activity.type),
                  borderColor: `${getActivityColor(activity.type)}45`
                }}
                title={getTranslatedType(activity.type, t)}
                aria-label={getTranslatedType(activity.type, t)}
              >
                <ActivityIcon type={activity.type} size={24} className="sm:w-[26px] sm:h-[26px] drop-shadow-xs" />
              </div>

              {/* Date Pill */}
              {activity.status !== 'Planned' && formattedDateString && formattedDateString !== t('unknownDate') && (
                <div className="inline-flex items-center gap-1 text-on-surface-variant text-xs font-semibold">
                  <span className="material-symbols-outlined text-[13px] opacity-70">calendar_today</span>
                  <span>{formattedDateString}</span>
                </div>
              )}

              {/* Sufferfest / Matada Badge - Icon only */}
              {(activity.isMatada || isMatadaComponent) && (
                <div 
                  className="inline-flex items-center justify-center w-7 h-7 rounded-full bg-amber-500/15 text-amber-600 dark:text-amber-400 border border-amber-500/30 shadow-xs shrink-0"
                  title={sufferfestEvent?.matadaName || t('matada')}
                  aria-label={sufferfestEvent?.matadaName || t('matada')}
                >
                  <span className="material-symbols-outlined text-[15px] leading-none">bolt</span>
                </div>
              )}

              {/* Planned Status Badge */}
              {activity.status === 'Planned' && (
                <div className="inline-flex items-center gap-1 px-2.5 py-1 bg-emerald-500/15 text-emerald-700 dark:text-emerald-400 border border-emerald-500/30 rounded-full text-xs font-extrabold uppercase tracking-wider shrink-0">
                  <span className="material-symbols-outlined text-[14px]">event_upcoming</span>
                  <span>{t('planned')}</span>
                </div>
              )}
            </div>

            {/* Quick Actions: Share & Delete Buttons */}
            <div className="flex items-center gap-1.5 shrink-0">
              <button 
                onClick={handleShare}
                className="audit-detail-action"
                title={language === 'es' ? 'Compartir actividad' : language === 'fr' ? 'Partager l\'activité' : 'Share activity'}
                aria-label={language === 'es' ? 'Compartir actividad' : language === 'fr' ? 'Partager l\'activité' : 'Share activity'}
              >
                <span className="material-symbols-outlined text-base">share</span>
              </button>
              {isActivityOwner && (
                <button type="button" className="audit-detail-action" aria-label={t('edit')} title={t('edit')}
                  onClick={() => navigate('/log?edit=' + encodeURIComponent(activity.id), { viewTransition: true })}>
                  <span className="material-symbols-outlined" aria-hidden="true">edit</span>
                </button>
              )}
              {isActivityOwner && (
                <button 
                  onClick={() => {
                    setDeleteError(null);
                    setShowDeleteModal(true);
                  }} 
                  className="audit-detail-action audit-detail-action-danger"
                  title={t('delete')}
                  aria-label={t('delete')}
                >
                  <span className="material-symbols-outlined text-base">delete</span>
                </button>
              )}
            </div>
          </div>

          {/* Activity Name & Location */}
          <div className="alpine-page-heading space-y-1 min-w-0">
            <h1 className="screen-title text-on-surface">
              {activity.name}
            </h1>

            {/* Title-Level Garmin Attribution per Official Developer API Guidelines */}
            {(activity.garminId || activity.source === 'garmin' || activity.referenceUrl?.includes('garmin.com')) && (
              <GarminDeviceAttribution
                deviceModel={activity.deviceModel || activity.garminDeviceName}
                className="mt-0.5"
              />
            )}

            {locationSubtitle && (
              <div className="flex items-center gap-1.5 text-xs font-semibold text-on-surface-variant/80 min-w-0 max-w-full overflow-hidden">
                <span className="material-symbols-outlined text-sm text-primary shrink-0">pin_drop</span>
                <span className="min-w-0 wrap-anywhere">{locationSubtitle}</span>
              </div>
            )}

            {activity.isPendingOffline && (
              <div className="inline-flex items-center gap-1.5 text-xs font-bold text-amber-600 dark:text-amber-400 bg-amber-500/10 border border-amber-500/20 px-2.5 py-1 rounded-lg">
                <span className="material-symbols-outlined text-sm animate-pulse">cloud_sync</span>
                <span>Pendiente de sincronizar</span>
              </div>
            )}

            {activity.status === 'Planned' && isActivityOwner && (
              <div className="pt-2">
                <button
                  type="button"
                  onClick={() => {
                    triggerImpact('medium');
                    const params = new URLSearchParams({
                      status: 'Logged',
                      copyFromId: activity.id,
                      name: activity.name || '',
                      type: activity.type || '',
                      grade: activity.technical?.grade || ''
                    });
                    navigate(`/log?${params.toString()}`);
                  }}
                  className="inline-flex items-center justify-center gap-2 min-h-[44px] px-4 py-2.5 rounded-xl bg-primary text-on-primary font-bold text-xs sm:text-sm shadow-xs hover:opacity-95 active:scale-[0.98] transition-all cursor-pointer"
                >
                  <span className="material-symbols-outlined text-[18px]">check_circle</span>
                  <span>
                    {language === 'es'
                      ? 'Completar y registrar actividad'
                      : language === 'fr'
                      ? 'Compléter et enregistrer l\'activité'
                      : 'Complete & log activity'}
                  </span>
                </button>
              </div>
            )}
          </div>
        </section>

        {/* 2. Barra de Etapas y Navegación Rápida en ActivityDetail (Matadas / Sufferfests) */}
        {sufferfestEvent && sufferfestEvent.acts && sufferfestEvent.acts.length > 1 && (
          <section className="bg-surface-container-lowest p-3.5 sm:p-4 rounded-3xl border border-amber-500/25 shadow-xs space-y-2.5">
            <div className="flex items-center justify-between gap-2 px-1">
              <div className="flex items-center gap-2 min-w-0">
                <span className="flex items-center justify-center w-6 h-6 rounded-lg bg-amber-500/15 text-amber-600 dark:text-amber-400 shrink-0">
                  <span className="material-symbols-outlined text-sm font-bold leading-none">bolt</span>
                </span>
                <div className="min-w-0 flex items-center gap-2 flex-wrap">
                  <span className="text-xs font-black uppercase tracking-wider text-amber-700 dark:text-amber-400 truncate">
                    {sufferfestEvent.matadaName || t('matada')}
                  </span>
                  <span className="text-[10px] font-extrabold px-2 py-0.5 rounded-full bg-surface-container-high text-on-surface-variant shrink-0">
                    {language === 'es'
                      ? `Etapa ${matadaCurrentStageIndex + 1} de ${sufferfestEvent.acts.length}`
                      : `Stage ${matadaCurrentStageIndex + 1} of ${sufferfestEvent.acts.length}`}
                  </span>
                </div>
              </div>
              <span className="text-[11px] text-on-surface-variant/80 font-semibold shrink-0 hidden sm:inline">
                {t('tapToNavigateStage')}
              </span>
            </div>

            {/* Horizontal Scroll Track */}
            <div className="overflow-x-auto no-scrollbar py-1">
              <div className="flex items-center gap-2 min-w-max px-0.5">
                {sufferfestEvent.acts.map((stageAct: any, idx: number) => {
                  const isCurrent = stageAct.id === activity.id;
                  const snippet = getStageSnippet(stageAct);
                  return (
                    <React.Fragment key={stageAct.id}>
                      <button
                        type="button"
                        onClick={() => {
                          if (!isCurrent) {
                            triggerImpact('light');
                            navigate(`/activity/${stageAct.id}`, { viewTransition: true });
                          }
                        }}
                        disabled={isCurrent}
                        className={`group flex items-center gap-2.5 px-3.5 py-2 rounded-2xl transition-all select-none text-left ${
                          isCurrent
                            ? 'bg-amber-500/15 border-2 border-amber-500 shadow-xs text-amber-950 dark:text-amber-200 cursor-default'
                            : 'bg-surface-container-low hover:bg-surface-container-high border border-outline-variant/20 hover:border-amber-500/40 text-on-surface active:scale-[0.98] cursor-pointer'
                        }`}
                        title={stageAct.name || `Etapa ${idx + 1}`}
                      >
                        {/* Stage number & Sport Icon */}
                        <div className="flex items-center gap-1.5 shrink-0">
                          <span
                            className={`w-5 h-5 rounded-full text-[10px] font-black flex items-center justify-center font-mono ${
                              isCurrent
                                ? 'bg-amber-500 text-yellow-950 shadow-xs'
                                : 'bg-surface-container-high text-on-surface-variant'
                            }`}
                          >
                            {idx + 1}
                          </span>
                          <div
                            className="w-6 h-6 rounded-lg flex items-center justify-center p-0.5"
                            style={{
                              backgroundColor: `${getActivityColor(stageAct.type)}22`,
                              color: getActivityColor(stageAct.type)
                            }}
                          >
                            <ActivityIcon type={stageAct.type} size={15} />
                          </div>
                        </div>

                        {/* Stage Name & Metric */}
                        <div className="min-w-0">
                          <div className="flex items-center gap-1.5">
                            <p className="text-xs font-extrabold truncate max-w-[130px] sm:max-w-[180px] leading-tight text-on-surface">
                              {stageAct.name || `Etapa ${idx + 1}`}
                            </p>
                            {isCurrent && (
                              <span className="text-[9px] font-black uppercase tracking-wider bg-amber-500 text-yellow-950 px-1.5 py-0.5 rounded font-mono shrink-0 shadow-2xs">
                                {t('currentStage')}
                              </span>
                            )}
                          </div>
                          <p className="text-[10px] font-semibold text-on-surface-variant/80 truncate">
                            {snippet ? snippet : getTranslatedType(stageAct.type, t)}
                          </p>
                        </div>
                      </button>

                      {/* Arrow divider */}
                      {idx < sufferfestEvent.acts.length - 1 && (
                        <span className="material-symbols-outlined text-sm text-outline-variant/40 shrink-0 select-none">
                          arrow_forward
                        </span>
                      )}
                    </React.Fragment>
                  );
                })}
              </div>
            </div>
          </section>
        )}

      {slides.length > 0 ? (
        <section className="w-full relative group">
          <div ref={containerRef} className="w-full h-80 md:h-[480px] rounded-3xl overflow-hidden shadow-lg relative bg-surface-container-lowest border border-outline-variant/10 flex items-center justify-center">
            {/* Sliding track container with real-time swipe preview */}
            <motion.div
              className="flex h-full w-full cursor-grab active:cursor-grabbing"
              drag={slides.length > 1 ? "x" : false}
              dragConstraints={{ left: -((slides.length - 1) * width), right: 0 }}
              dragElastic={0.25}
              animate={{ x: -activeSlideIndex * width }}
              transition={{ type: "spring", stiffness: 280, damping: 28 }}
              onPointerDown={() => {
                hasDraggedRef.current = false;
              }}
              onDragStart={() => {
                hasDraggedRef.current = true;
              }}
              onDragEnd={(e, info) => {
                if (slides.length <= 1) return;
                const threshold = 50;
                const velocity = info.velocity.x;
                if (info.offset.x < -threshold || velocity < -200) {
                  setActiveSlideIndex(prev => Math.min(slides.length - 1, prev + 1));
                } else if (info.offset.x > threshold || velocity > 200) {
                  setActiveSlideIndex(prev => Math.max(0, prev - 1));
                }
              }}
            >
              {slides.map((slide, index) => (
                <div
                  key={index}
                  className="w-full h-full shrink-0 select-none flex items-center justify-center relative overflow-hidden"
                  onClick={() => {
                    if (hasDraggedRef.current) return;
                    if (slide.type === 'photo') {
                      setShowImageModal(true);
                    } else {
                      setShowCroquisModal(true);
                    }
                  }}
                >
                  <SafeImage
                    src={slide.url}
                    alt={`${activity.name} - Slide ${index + 1}`}
                    className={`w-full h-full pointer-events-none select-none ${
                      slide.type === 'photo' 
                        ? 'object-cover' 
                        : 'object-contain p-4 bg-surface-container-lowest'
                    }`}
                    transformations={slide.type === 'photo' ? 'w_1600,c_limit,q_auto:best,f_auto' : undefined}
                    disableOptimization={slide.type !== 'photo'}
                    enableBlurUp={slide.type === 'photo'}
                  />
                </div>
              ))}
            </motion.div>

            {/* Carousel Badge (Fades away after 1.8s so image stays unobstructed) */}
            {slides.length > 1 && (
              <div 
                className={`absolute top-4 left-4 z-10 bg-black/60 backdrop-blur-md text-white px-3.5 py-1.5 rounded-full text-xs font-extrabold flex items-center gap-1.5 shadow-md transition-opacity duration-500 pointer-events-none ${
                  showSlideBadge ? 'opacity-100' : 'opacity-0'
                }`}
              >
                <span className="material-symbols-outlined text-sm">
                  {slides[activeSlideIndex].type === 'photo' ? 'photo_camera' : 'map'}
                </span>
                <span>
                  {slides[activeSlideIndex].type === 'photo' 
                    ? (language === 'es' ? 'Foto' : language === 'fr' ? 'Photo' : 'Photo') 
                    : t('croquis')}
                </span>
              </div>
            )}

            {/* Sliding Controls (Only if > 1 slide) */}
            {slides.length > 1 && (
              <>
                {/* Dots Indicator */}
                <div className="absolute bottom-4 left-1/2 -translate-x-1/2 z-10 flex gap-1.5 px-3 py-1.5 rounded-full bg-black/30 backdrop-blur-md">
                  {slides.map((_, i) => (
                    <button
                      key={i}
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        setActiveSlideIndex(i);
                      }}
                      className={`w-2.5 h-2.5 rounded-full transition-all duration-200 ${
                        i === activeSlideIndex ? 'bg-white scale-110' : 'bg-white/50 hover:bg-white/75'
                      }`}
                      aria-label={`Go to slide ${i + 1}`}
                    />
                  ))}
                </div>
              </>
            )}
          </div>
        </section>
      ) : null}

        {/* 3. Bento de Resumen de la Matada con Desglose Multidisciplinar */}
        {matadaSummary && sufferfestEvent && sufferfestEvent.acts && sufferfestEvent.acts.length > 1 && (
          <section className="bg-gradient-to-br from-amber-500/10 via-surface-container-lowest to-surface-container-lowest p-4 sm:p-6 rounded-3xl border border-amber-500/25 shadow-sm space-y-5">
            {/* Bento Header */}
            <div className="flex items-center justify-between gap-3 border-b border-amber-500/15 pb-3.5">
              <div className="flex items-center gap-3 min-w-0">
                <div className="w-10 h-10 rounded-2xl bg-amber-500/20 border border-amber-500/30 flex items-center justify-center text-amber-600 dark:text-amber-400 shrink-0 shadow-xs">
                  <span className="material-symbols-outlined font-black text-xl">bolt</span>
                </div>
                <div className="min-w-0">
                  <div className="flex items-center gap-2 flex-wrap">
                    <h3 className="font-black text-lg text-primary tracking-tight leading-tight">
                      {matadaSummary.eventName}
                    </h3>
                    <span className="text-[10px] font-black uppercase tracking-wider px-2 py-0.5 rounded-full bg-amber-500/15 text-amber-700 dark:text-amber-300 border border-amber-500/30">
                      {matadaSummary.totalActivities} {language === 'es' ? 'etapas unidas' : 'stages'}
                    </span>
                  </div>
                  <p className="text-xs text-on-surface-variant font-medium mt-0.5">
                    {t('combinedTotals')} • {formattedDateString}
                  </p>
                </div>
              </div>
            </div>

            {/* Totales Combinados Grid */}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 sm:gap-3">
              {/* 1. Distancia Total */}
              <div className="p-3.5 sm:p-4 rounded-2xl bg-surface-container-low/80 border border-outline-variant/15 flex flex-col justify-between">
                <div className="flex items-center justify-between gap-1.5 mb-1.5">
                  <span className="text-[10px] font-extrabold uppercase tracking-widest text-on-surface-variant/80">
                    {t('totalDistance')}
                  </span>
                  <span className="material-symbols-outlined text-sm text-amber-600 dark:text-amber-400">
                    straighten
                  </span>
                </div>
                <div className="flex items-baseline gap-1">
                  <span className="text-2xl sm:text-3xl font-black text-on-surface tracking-tight font-headline">
                    {matadaSummary.totalDistanceKm}
                  </span>
                  <span className="text-xs font-bold text-on-surface-variant">km</span>
                </div>
                <p className="text-[10px] text-on-surface-variant/70 font-medium mt-1">
                  {language === 'es' ? 'Recorrido global' : 'Combined track'}
                </p>
              </div>

              {/* 2. Desnivel Positivo Total */}
              <div className="p-3.5 sm:p-4 rounded-2xl bg-surface-container-low/80 border border-outline-variant/15 flex flex-col justify-between">
                <div className="flex items-center justify-between gap-1.5 mb-1.5">
                  <span className="text-[10px] font-extrabold uppercase tracking-widest text-on-surface-variant/80">
                    {t('totalElevationGain')}
                  </span>
                  <span className="material-symbols-outlined text-sm text-amber-600 dark:text-amber-400">
                    trending_up
                  </span>
                </div>
                <div className="flex items-baseline gap-1">
                  <span className="text-2xl sm:text-3xl font-black text-on-surface tracking-tight font-headline">
                    +{matadaSummary.totalElevationGainM.toLocaleString()}
                  </span>
                  <span className="text-xs font-bold text-on-surface-variant">m</span>
                </div>
                <p className="text-[10px] text-on-surface-variant/70 font-medium mt-1">
                  {language === 'es' ? 'Ascenso acumulado' : 'Total ascent'}
                </p>
              </div>

              {/* 3. Tiempo Total */}
              <div className="p-3.5 sm:p-4 rounded-2xl bg-surface-container-low/80 border border-outline-variant/15 flex flex-col justify-between">
                <div className="flex items-center justify-between gap-1.5 mb-1.5">
                  <span className="text-[10px] font-extrabold uppercase tracking-widest text-on-surface-variant/80">
                    {t('totalMovingTime')}
                  </span>
                  <span className="material-symbols-outlined text-sm text-amber-600 dark:text-amber-400">
                    timer
                  </span>
                </div>
                <div className="flex items-baseline gap-1">
                  <span className="text-2xl sm:text-3xl font-black text-on-surface tracking-tight font-headline">
                    {formatMinutesDuration(matadaSummary.totalDurationMinutes)}
                  </span>
                </div>
                <p className="text-[10px] text-on-surface-variant/70 font-medium mt-1">
                  {language === 'es' ? 'En movimiento' : 'Moving time'}
                </p>
              </div>

              {/* 4. Grado Máximo Escalado (o Desnivel Negativo si no hay vías) */}
              {matadaSummary.maxGradeInfo ? (
                <div className="p-3.5 sm:p-4 rounded-2xl bg-amber-500/10 border border-amber-500/30 flex flex-col justify-between">
                  <div className="flex items-center justify-between gap-1.5 mb-1.5">
                    <span className="text-[10px] font-extrabold uppercase tracking-widest text-amber-700 dark:text-amber-400">
                      {t('maxGradeAchieved')}
                    </span>
                    <span className="material-symbols-outlined text-sm text-amber-600 dark:text-amber-400">
                      military_tech
                    </span>
                  </div>
                  <div className="flex items-baseline gap-1">
                    <span className="text-2xl sm:text-3xl font-black text-amber-900 dark:text-amber-200 tracking-tight font-headline">
                      {matadaSummary.maxGradeInfo.grade}
                    </span>
                  </div>
                  <p className="text-[10px] text-amber-800/80 dark:text-amber-300/80 font-bold truncate mt-1" title={matadaSummary.maxGradeInfo.activityName}>
                    {matadaSummary.maxGradeInfo.activityName}
                  </p>
                </div>
              ) : (
                <div className="p-3.5 sm:p-4 rounded-2xl bg-surface-container-low/80 border border-outline-variant/15 flex flex-col justify-between">
                  <div className="flex items-center justify-between gap-1.5 mb-1.5">
                    <span className="text-[10px] font-extrabold uppercase tracking-widest text-on-surface-variant/80">
                      {language === 'es' ? 'Desnivel - total' : 'Elevation Loss'}
                    </span>
                    <span className="material-symbols-outlined text-sm text-amber-600 dark:text-amber-400">
                      trending_down
                    </span>
                  </div>
                  <div className="flex items-baseline gap-1">
                    <span className="text-2xl sm:text-3xl font-black text-on-surface tracking-tight font-headline">
                      -{matadaSummary.totalElevationLossM.toLocaleString()}
                    </span>
                    <span className="text-xs font-bold text-on-surface-variant">m</span>
                  </div>
                  <p className="text-[10px] text-on-surface-variant/70 font-medium mt-1">
                    {language === 'es' ? 'Descenso acumulado' : 'Total descent'}
                  </p>
                </div>
              )}
            </div>

            {/* Desglose por disciplina / deporte */}
            {matadaSummary.disciplines.length > 0 && (
              <div className="pt-2 border-t border-amber-500/15 space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <h4 className="text-xs font-black uppercase tracking-wider text-on-surface flex items-center gap-1.5">
                    <span className="material-symbols-outlined text-[16px] text-amber-600 dark:text-amber-400">
                      category
                    </span>
                    <span>{t('disciplineBreakdown')}</span>
                  </h4>
                  <span className="text-[11px] font-bold text-on-surface-variant/70">
                    {matadaSummary.disciplines.length} {language === 'es' ? 'disciplinas' : 'disciplines'}
                  </span>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
                  {matadaSummary.disciplines.map(disc => {
                    const color = getActivityColor(disc.type);
                    return (
                      <div
                        key={disc.normalizedType}
                        className="p-3 rounded-2xl bg-surface-container-low/70 border border-outline-variant/15 flex flex-col justify-between gap-2.5 transition-all hover:border-outline-variant/30"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <div className="flex items-center gap-2 min-w-0">
                            <div
                              className="w-8 h-8 rounded-xl flex items-center justify-center p-1 shrink-0"
                              style={{
                                backgroundColor: `${color}22`,
                                color: color,
                                borderColor: `${color}45`
                              }}
                            >
                              <ActivityIcon type={disc.type} size={18} />
                            </div>
                            <div className="min-w-0">
                              <p className="text-xs font-bold text-on-surface truncate">
                                {getTranslatedType(disc.type, t)}
                              </p>
                              <p className="text-[10px] text-on-surface-variant font-medium">
                                {disc.count} {disc.count === 1 ? (language === 'es' ? 'etapa' : 'stage') : (language === 'es' ? 'etapas' : 'stages')}
                              </p>
                            </div>
                          </div>

                          {disc.maxGrade && (
                            <span className="px-2 py-0.5 rounded-lg bg-primary/10 border border-primary/20 text-primary font-black text-xs font-mono shrink-0">
                              {disc.maxGrade}
                            </span>
                          )}
                        </div>

                        {/* Metrics row */}
                        <div className="flex items-center gap-3 text-xs pt-1 border-t border-outline-variant/10 text-on-surface-variant font-semibold">
                          {disc.distanceKm > 0 && (
                            <div className="flex items-center gap-1">
                              <span className="material-symbols-outlined text-[13px] opacity-70">straighten</span>
                              <span>{disc.distanceKm} km</span>
                            </div>
                          )}
                          {disc.elevationGainM > 0 && (
                            <div className="flex items-center gap-1">
                              <span className="material-symbols-outlined text-[13px] opacity-70">trending_up</span>
                              <span>+{disc.elevationGainM} m</span>
                            </div>
                          )}
                          {disc.durationMinutes > 0 && (
                            <div className="flex items-center gap-1">
                              <span className="material-symbols-outlined text-[13px] opacity-70">timer</span>
                              <span>{formatMinutesDuration(disc.durationMinutes)}</span>
                            </div>
                          )}
                        </div>

                        {/* Proportion bar */}
                        {matadaSummary.totalDistanceKm > 0 && disc.percentDistance > 0 && (
                          <div className="space-y-1">
                            <div className="w-full bg-surface-container-high h-1.5 rounded-full overflow-hidden">
                              <div
                                className="h-full rounded-full transition-all duration-300"
                                style={{
                                  width: `${Math.min(100, Math.max(5, disc.percentDistance))}%`,
                                  backgroundColor: color
                                }}
                              />
                            </div>
                            <div className="flex justify-between text-[9px] text-on-surface-variant/60 font-medium">
                              <span>{disc.percentDistance}% {language === 'es' ? 'de la distancia' : 'of distance'}</span>
                            </div>
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>
            )}
          </section>
        )}

        {/* Key Metrics / Technical & Physical Performance (Dynamic cards) */}
        {(() => {
          const isClimbing = isClimbingOrVerticalType(activity.type);

          // Calculate time/duration if present (combines across all stages when isGeneralMapActive)
          const effectiveDurationMinutes = isGeneralMapActive && sufferfestCombinedStats && sufferfestCombinedStats.totalDurationMinutes > 0
            ? sufferfestCombinedStats.totalDurationMinutes
            : (activity.durationMinutes || activity.duration || (activity.performance?.movingTimeSec ? Math.round(activity.performance.movingTimeSec / 60) : 0));
          const timeFormatted = isGeneralMapActive && sufferfestCombinedStats && sufferfestCombinedStats.totalDurationMinutes > 0
            ? (effectiveDurationMinutes >= 60 ? `${Math.floor(effectiveDurationMinutes / 60)}h ${effectiveDurationMinutes % 60 > 0 ? `${effectiveDurationMinutes % 60}m` : ''}`.trim() : `${effectiveDurationMinutes} min`)
            : (activity.time || (effectiveDurationMinutes > 0 ? (effectiveDurationMinutes >= 60 ? `${Math.floor(effectiveDurationMinutes / 60)}h ${effectiveDurationMinutes % 60 > 0 ? `${effectiveDurationMinutes % 60}m` : ''}`.trim() : `${effectiveDurationMinutes} min`) : null));

          // Build list of valid metric cards
          const cards: Array<{
            id: string;
            label: string;
            value: string | number;
            unit?: string;
            icon: string;
            isHighlighted?: boolean;
            isBadge?: boolean;
          }> = [];

          // 1. Distance (Omitted for vertical/climbing activities such as ice, rock climbing, etc.)
          if (!isClimbing && typeof displayKm === 'number' && displayKm > 0) {
            cards.push({
              id: 'distance',
              label: language === 'es' ? 'Distancia' : 'Distance',
              value: displayKm,
              unit: 'km',
              icon: 'route',
            });
          }

          // 2. Elevation Gain
          if (typeof displayMeters === 'number' && displayMeters > 0) {
            cards.push({
              id: 'elevation',
              label: t('elevationGain'),
              value: `+${displayMeters}`,
              unit: 'm',
              icon: 'trending_up',
            });
          }

          // 2b. Elevation Loss (when combined or available)
          const effectiveLoss = isGeneralMapActive && sufferfestCombinedStats && sufferfestCombinedStats.totalLossM > 0
            ? sufferfestCombinedStats.totalLossM
            : (activity.performance?.elevationLossM ? Math.round(Number(activity.performance.elevationLossM)) : null);
          if (effectiveLoss && effectiveLoss > 0) {
            cards.push({
              id: 'loss',
              label: language === 'es' ? 'Desnivel -' : 'Elevation Loss',
              value: `-${effectiveLoss}`,
              unit: 'm',
              icon: 'trending_down',
            });
          }

          // 3. Time / Duration
          if (timeFormatted && timeFormatted.trim() !== '' && timeFormatted !== '-') {
            cards.push({
              id: 'time',
              label: language === 'es' ? 'Tiempo' : 'Time',
              value: timeFormatted,
              icon: 'timer',
            });
          }

          // 4. Grade / Dificultad
          if (activity.technical?.grade && activity.technical.grade.trim() && activity.technical.grade !== '-') {
            cards.push({
              id: 'grade',
              label: t('grade'),
              value: activity.technical.grade,
              icon: 'military_tech',
              isHighlighted: true,
            });
          }

          // 5. Climbing Style
          if (activity.technical?.style && activity.technical.style.trim() && activity.technical.style !== '-') {
            cards.push({
              id: 'style',
              label: language === 'es' ? 'Estilo' : 'Style',
              value: activity.technical.style,
              icon: 'flag',
            });
          }

          // 6. Sent / Encadene (Only for activities where it is editable in the form: climbing activities)
          if (isClimbing) {
            const rawSent = activity.technical?.sent ? String(activity.technical.sent).trim() : '';
            const isActuallySent = Boolean(rawSent && rawSent !== '-' && rawSent.toLowerCase() !== 'no' && rawSent.toLowerCase() !== 'false');
            cards.push({
              id: 'sent',
              label: t('sent'),
              value: isActuallySent ? rawSent : '-',
              icon: isActuallySent ? 'verified' : 'radio_button_unchecked',
              isBadge: isActuallySent,
            });
          }

          // 7. Pitches / Largos (Bento rule: omit if single pitch / 1 largo)
          const effectivePitches = isGeneralMapActive && sufferfestCombinedStats && sufferfestCombinedStats.totalPitches > 0
            ? sufferfestCombinedStats.totalPitches
            : Number(activity.technical?.pitches);
          if (!isNaN(effectivePitches) && effectivePitches > 1) {
            cards.push({
              id: 'pitches',
              label: t('pitches'),
              value: effectivePitches,
              icon: 'height',
            });

            // 8. Pitches Led / Largos de 1º (only relevant for multi-pitch)
            if (!isGeneralMapActive && activity.technical?.pitchesLed != null && activity.technical.pitchesLed !== '' && activity.technical.pitchesLed !== '-' && String(activity.technical.pitchesLed).trim() !== '0') {
              cards.push({
                id: 'pitchesLed',
                label: t('pitchesLed'),
                value: activity.technical.pitchesLed,
                icon: 'person',
              });
            }
          }

          // 9. Attempts / Pegues
          if (!isGeneralMapActive && activity.technical?.attempts != null && activity.technical.attempts !== '' && activity.technical.attempts !== '-' && String(activity.technical.attempts).trim() !== '0') {
            cards.push({
              id: 'attempts',
              label: t('attempts'),
              value: activity.technical.attempts,
              icon: 'repeat',
            });
          }

          // 10. Speed (Unit km/h is omitted from value as it is in the header/label)
          if (!isClimbing && displaySpeed && displaySpeed !== '-' && displaySpeed !== '0' && displaySpeed !== '0.0' && displaySpeed !== '0 km/h' && displaySpeed !== '0.0 km/h') {
            cards.push({
              id: 'speed',
              label: t('averageSpeed'),
              value: displaySpeed,
              icon: 'speed',
            });
          }

          // 11. Heart Rate
          const hr = (activity as any).heartRate || (activity as any).performance?.avgHeartRate || (activity as any).performance?.averageHeartRate;
          if (!isGeneralMapActive && hr && Number(hr) > 0) {
            cards.push({
              id: 'heartRate',
              label: language === 'es' ? 'Frecuencia cardíaca' : 'Avg Heart Rate',
              value: `${hr} bpm`,
              icon: 'favorite',
            });
          }

          // 12. Calories
          const cals = activity.calories || activity.performance?.calories;
          if (!isGeneralMapActive && cals && Number(cals) > 0) {
            cards.push({
              id: 'calories',
              label: language === 'es' ? 'Calorías' : 'Calories',
              value: `${cals} kcal`,
              icon: 'local_fire_department',
            });
          }

          if (cards.length === 0) return null;

          return (
            <section className="alpine-panel activity-performance" aria-labelledby="activity-performance-title">
              <h2 id="activity-performance-title" className="activity-section-title">{t('technicalPerformance')}</h2>
              <dl className="activity-metrics">
                {cards.map(card => (
                  <div key={card.id} className="activity-metric" data-highlighted={card.isHighlighted || undefined}>
                    <dt>
                      <span className="material-symbols-outlined" aria-hidden="true">{card.icon}</span>
                      {card.label}
                    </dt>
                    <dd>
                      <span className={card.isBadge ? 'activity-metric-badge' : 'activity-metric-value'}>{card.value}</span>
                      {card.unit && !card.isBadge && <span className="activity-metric-unit">{card.unit}</span>}
                    </dd>
                  </div>
                ))}
              </dl>
            </section>
          );
        })()}

        {/* Location & Interactive Route Section - Only render if map or location info exists */}
        {(() => {
          const hasLocationDetails = Boolean(
            (activity.location?.sector && activity.location.sector.trim()) ||
            (activity.location?.area && activity.location.area.trim()) ||
            (activity.location?.town && activity.location.town.trim()) ||
            (activity.location?.range && activity.location.range.trim()) ||
            (activity.location?.country && activity.location.country.trim())
          );
          
          if (!hasValidMapData && !hasLocationDetails) return null;

          return (
            <section className="alpine-panel p-4 sm:p-6 space-y-4">
              <div className="flex items-center justify-between gap-3 border-b border-outline-variant/10 pb-3">
                <div className="flex items-center gap-3">
                  <div className="w-10 h-10 rounded-xl bg-surface-container-low flex items-center justify-center text-primary shrink-0">
                    <span className="material-symbols-outlined">map</span>
                  </div>
                  <div>
                    <div className="flex items-center gap-2 flex-wrap">
                      <h3 className="font-extrabold text-lg text-primary tracking-tight leading-tight">
                        {t('location')}
                      </h3>
                      {(activity.locationOrigin === 'photo_exif' || activity.location?.origin === 'photo_exif') && (
                        <span 
                          className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-primary/10 text-primary border border-primary/20"
                          title={language === 'es' ? 'Ubicación obtenida de la foto' : 'Location obtained from photo'}
                        >
                          <span className="material-symbols-outlined text-[12px]">photo_camera</span>
                          <span>{language === 'es' ? 'Ubicación obtenida de la foto' : 'Location obtained from photo'}</span>
                        </span>
                      )}
                    </div>
                    <p className="text-xs text-on-surface-variant font-medium">
                      {hasValidMapData 
                        ? (language === 'es' ? 'Ruta y perfil topográfico' : 'Route & elevation profile') 
                        : (locationSubtitle || t('location'))}
                    </p>
                  </div>
                </div>

                <div className="flex gap-1.5 items-center">
                  {gpxLoading && (
                    <span className="flex items-center gap-1 px-2.5 py-1.5 bg-primary/10 text-primary rounded-xl font-bold text-xs" title="Cargando GPX...">
                      <span className="material-symbols-outlined text-sm animate-spin">rotate_right</span>
                    </span>
                  )}
                  {gpxTrackState && gpxTrackState.length > 0 && (
                    <button 
                      onClick={handleDownloadGPX}
                      className="flex items-center gap-1 px-2.5 py-1.5 bg-surface-container-high hover:bg-surface-container-highest text-on-surface rounded-xl font-bold text-xs transition-colors border border-outline-variant/15 active:scale-95"
                      title={language === 'es' ? 'Descargar track GPX' : 'Download GPX'}
                    >
                      <span className="material-symbols-outlined text-sm">download</span>
                      <span className="hidden sm:inline">GPX</span>
                    </button>
                  )}
                  {hasValidMapData && (
                    <button 
                      onClick={handleOpenMapModal}
                      className="flex items-center gap-1.5 px-3 py-1.5 bg-primary text-on-primary rounded-xl font-bold text-xs hover:opacity-90 transition-all shadow-xs active:scale-95"
                      title={language === 'es' ? 'Ver mapa y perfil en pantalla completa' : 'Fullscreen'}
                    >
                      <span className="material-symbols-outlined text-sm">fullscreen</span>
                      <span>{t('viewMap')}</span>
                    </button>
                  )}
                </div>
              </div>

              {/* Sufferfest Multi-Stage Quick Pills */}
              {sufferfestStageInfo.length > 1 && (
                <div className="flex gap-1.5 overflow-x-auto no-scrollbar py-0.5">
                  {sufferfestStageInfo.map((stage) => {
                    const isCurrent = stage.act.id === activity.id && !isGeneralMapActive;
                    return (
                      <button
                        key={stage.act.id}
                        type="button"
                        onClick={() => handleSelectStageInModal(stage)}
                        className={`shrink-0 px-2.5 py-1 rounded-xl text-xs font-extrabold flex items-center gap-1.5 transition-all border ${
                          isCurrent 
                            ? 'bg-primary text-on-primary border-primary shadow-xs' 
                            : 'bg-surface-container-low hover:bg-surface-container-high text-on-surface border-outline-variant/20'
                        }`}
                      >
                        <span className="w-2 h-2 rounded-full shrink-0 shadow-xs" style={{ backgroundColor: stage.color }} />
                        <span className="truncate max-w-[140px]">{stage.stageLabel}</span>
                      </button>
                    );
                  })}
                  {sufferfestMasterBounds.length > 1 && (
                    <button
                      type="button"
                      onClick={handleShowGeneralMapInModal}
                      className={`shrink-0 px-2.5 py-1 rounded-xl text-xs font-extrabold flex items-center gap-1.5 transition-all border ${
                        isGeneralMapActive
                          ? 'bg-primary text-on-primary border-primary shadow-xs'
                          : 'bg-surface-container-low hover:bg-surface-container-high text-on-surface border-outline-variant/20'
                      }`}
                    >
                      <span className="material-symbols-outlined text-[13px]">map</span>
                      <span>{language === 'es' ? 'General' : 'Overview'}</span>
                    </button>
                  )}
                </div>
              )}

              {/* Geographical Location Tags - Only render tags with real values */}
              {hasLocationDetails && (
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
                  {activity.location?.sector && activity.location.sector.trim() && (
                    <div className="col-span-2 sm:col-span-3 p-3.5 bg-surface-container-low/70 rounded-2xl border border-outline-variant/10 flex items-center gap-3">
                      <div className="w-8 h-8 rounded-xl bg-surface-container flex items-center justify-center text-primary shrink-0">
                        <span className="material-symbols-outlined text-sm">layers</span>
                      </div>
                      <div className="min-w-0 flex-1">
                        <div className="text-[9px] font-extrabold text-on-surface-variant/70 uppercase tracking-widest leading-none">
                          {t('sector')}
                        </div>
                        <div className="font-black text-on-surface text-base truncate mt-0.5">
                          {activity.location.sector}
                        </div>
                      </div>
                    </div>
                  )}

                  {activity.location?.area && activity.location.area.trim() && (
                    <div className="p-3 bg-surface-container-low/70 rounded-2xl border border-outline-variant/10 flex items-center gap-2.5">
                      <span className="material-symbols-outlined text-sm text-primary shrink-0">map</span>
                      <div className="min-w-0 flex-1">
                        <div className="text-[9px] font-extrabold text-on-surface-variant/70 uppercase tracking-widest leading-none">
                          {t('areaLabel')}
                        </div>
                        <div className="font-bold text-xs text-on-surface truncate mt-0.5">
                          {activity.location.area}
                        </div>
                      </div>
                    </div>
                  )}

                  {activity.location?.town && activity.location.town.trim() && (
                    <div className="p-3 bg-surface-container-low/70 rounded-2xl border border-outline-variant/10 flex items-center gap-2.5">
                      <span className="material-symbols-outlined text-sm text-primary shrink-0">location_city</span>
                      <div className="min-w-0 flex-1">
                        <div className="text-[9px] font-extrabold text-on-surface-variant/70 uppercase tracking-widest leading-none">
                          {t('town')}
                        </div>
                        <div className="font-bold text-xs text-on-surface truncate mt-0.5">
                          {activity.location.town}
                        </div>
                      </div>
                    </div>
                  )}

                  {activity.location?.range && activity.location.range.trim() && (
                    <div className="p-3 bg-surface-container-low/70 rounded-2xl border border-outline-variant/10 flex items-center gap-2.5">
                      <span className="material-symbols-outlined text-sm text-primary shrink-0">landscape</span>
                      <div className="min-w-0 flex-1">
                        <div className="text-[9px] font-extrabold text-on-surface-variant/70 uppercase tracking-widest leading-none">
                          {t('range')}
                        </div>
                        <div className="font-bold text-xs text-on-surface truncate mt-0.5">
                          {activity.location.range}
                        </div>
                      </div>
                    </div>
                  )}

                  {activity.location?.country && activity.location.country.trim() && (
                    <div className="p-3 bg-surface-container-low/70 rounded-2xl border border-outline-variant/10 flex items-center gap-2.5">
                      <span className="material-symbols-outlined text-sm text-primary shrink-0">public</span>
                      <div className="min-w-0 flex-1">
                        <div className="text-[9px] font-extrabold text-on-surface-variant/70 uppercase tracking-widest leading-none">
                          {t('country')}
                        </div>
                        <div className="font-bold text-xs text-on-surface truncate mt-0.5">
                          {activity.location.country}
                        </div>
                      </div>
                    </div>
                  )}
                </div>
              )}
            </section>
          );
        })()}

        {/* Equipamiento Utilizado (Gear Details) Card */}
        {gearDetails && gearDetails.length > 0 && (
          <section className="bg-surface-container-lowest p-4 sm:p-6 rounded-3xl border border-outline-variant/10 shadow-sm space-y-3">
            <div className="flex items-center gap-3 border-b border-outline-variant/10 pb-3">
              <div className="w-10 h-10 rounded-xl bg-surface-container-low flex items-center justify-center text-primary shrink-0">
                <span className="material-symbols-outlined">backpack</span>
              </div>
              <div>
                <h3 className="font-extrabold text-lg text-primary tracking-tight leading-tight">
                  {language === 'es' ? 'Equipamiento utilizado' : 'Gear & Equipment'}
                </h3>
                <p className="text-xs text-on-surface-variant font-medium">
                  {language === 'es' ? 'Material registrado en la actividad' : 'Gear logged in activity'}
                </p>
              </div>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              {gearDetails.map((gear: any) => (
                <div key={gear.id} className="p-3 bg-surface-container-low/70 rounded-2xl border border-outline-variant/10 flex items-center gap-3">
                  <div className="w-8 h-8 rounded-lg bg-surface-container flex items-center justify-center text-primary shrink-0">
                    <span className="material-symbols-outlined text-sm">
                      {gear.category === 'rope' ? 'cable' : gear.category === 'shoes' ? 'footwear' : 'hardware'}
                    </span>
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="font-bold text-sm text-on-surface truncate">
                      {gear.name || gear.model || 'Material'}
                    </div>
                    {gear.brand && (
                      <div className="text-xs text-on-surface-variant truncate">
                        {gear.brand}
                      </div>
                    )}
                  </div>
                </div>
              ))}
            </div>
          </section>
        )}

        {/* Cordada & Compañeros / Partners Section */}
        {(activity.status !== 'Planned' || activity.referenceUrl) && (
          <section className="bg-surface-container-lowest p-4 sm:p-6 rounded-3xl border border-outline-variant/10 shadow-sm space-y-3">
            <div className="flex items-center gap-3 border-b border-outline-variant/10 pb-3">
              <div className="w-10 h-10 rounded-xl bg-surface-container-low flex items-center justify-center text-primary shrink-0">
                <span className="material-symbols-outlined">
                  {activity.status === 'Planned' ? 'link' : (isRopeActivity(activity.type) ? 'diversity_3' : 'group')}
                </span>
              </div>
              <div>
                <h3 className="font-extrabold text-lg text-primary tracking-tight leading-tight">
                  {activity.status === 'Planned' ? 'URL' : (isRopeActivity(activity.type) ? t('basicInfo') : t('partners'))}
                </h3>
                <p className="text-xs text-on-surface-variant font-medium">
                  {activity.status === 'Planned' 
                    ? (language === 'es' ? 'Enlace de referencia' : 'Reference link')
                    : (language === 'es' ? 'Participantes de la actividad' : 'Activity participants')}
                </p>
              </div>
            </div>

            <div className="space-y-3">
              {activity.status !== 'Planned' && (() => {
                const isRope = isRopeActivity(activity.type);
                const ropeList = isRope && activity.ropePartners ? activity.ropePartners.split(',').map((p: string) => p.trim()).filter(Boolean) : [];
                const companionsList = activity.partners ? activity.partners.split(',').map((p: string) => p.trim()).filter(Boolean) : [];
                const isSolo = ropeList.length === 0 && companionsList.length === 0;

                if (isSolo) {
                  return (
                    <div className="flex items-center gap-2 py-1 text-on-surface-variant">
                      <span className="material-symbols-outlined text-outline text-base">person</span>
                      <span className="font-semibold text-sm">{t('solo')}</span>
                    </div>
                  );
                }

                return (
                  <div className="space-y-3">
                    {isRope && ropeList.length > 0 && (
                      <div className="flex flex-col gap-1.5">
                        <span className="text-[10px] font-extrabold uppercase tracking-wider text-primary flex items-center gap-1.5">
                          <span className="material-symbols-outlined text-xs">diversity_3</span>
                          {t('ropePartners')}
                        </span>
                        <div className="flex flex-wrap gap-2">
                          {ropeList.map((pName: string, index: number) => (
                            <button
                              key={`rope-${index}`}
                              onClick={() => setSelectedPartner(pName)}
                              className="px-3.5 py-2 bg-primary/10 text-primary font-bold text-xs rounded-xl hover:bg-primary/20 transition-colors border border-primary/20 active:scale-95 flex items-center gap-1.5 shadow-xs"
                            >
                              <span className="material-symbols-outlined text-sm">link</span>
                              <span>{pName}</span>
                            </button>
                          ))}
                        </div>
                      </div>
                    )}

                    {companionsList.length > 0 && (
                      <div className="flex flex-col gap-1.5">
                        {isRope && ropeList.length > 0 && (
                          <span className="text-[10px] font-extrabold uppercase tracking-wider text-on-surface-variant/80 flex items-center gap-1.5">
                            <span className="material-symbols-outlined text-xs">group</span>
                            {t('partners')}
                          </span>
                        )}
                        <div className="flex flex-wrap gap-2">
                          {companionsList.map((pName: string, index: number) => (
                            <button
                              key={`companion-${index}`}
                              onClick={() => setSelectedPartner(pName)}
                              className="px-3.5 py-2 bg-surface-container-high text-on-surface font-bold text-xs rounded-xl hover:bg-surface-container-highest transition-colors border border-outline-variant/20 active:scale-95 flex items-center gap-1.5 shadow-xs"
                            >
                              <span className="material-symbols-outlined text-sm text-on-surface-variant">person</span>
                              <span>{pName}</span>
                            </button>
                          ))}
                        </div>
                      </div>
                    )}
                  </div>
                );
              })()}

              {user?.uid && activity.userId !== user.uid && (activity.userEmail || activity.originalAuthorEmail) && (
                <div className="pt-3 border-t border-outline-variant/10 flex items-center gap-2 text-xs text-primary font-bold">
                  <span className="material-symbols-outlined text-sm">handshake</span>
                  <span>{language === 'es' ? `Actividad compartida por: ${activity.userEmail || activity.originalAuthorEmail}` : `Shared by: ${activity.userEmail || activity.originalAuthorEmail}`}</span>
                </div>
              )}

              {/* Garmin Connect Reference URL or Source Badge conforming to Connect IQ Brand Guidelines */}
              {(activity.garminId || activity.source === 'garmin' || (activity.referenceUrl && activity.referenceUrl.includes('garmin.com'))) && (
                <div className="pt-2 flex items-center justify-between gap-3 border-t border-outline-variant/10 flex-wrap">
                  <span className="text-[11px] text-on-surface-variant font-medium">
                    {language === 'es' ? 'Sincronizada con Garmin Connect' : 'Synced with Garmin Connect'}
                  </span>
                  <GarminConnectBadge
                    url={activity.referenceUrl?.includes('garmin.com') ? activity.referenceUrl : (activity.garminId ? `https://connect.garmin.com/modern/activity/${activity.garminId}` : undefined)}
                    size="sm"
                    title={language === 'es' ? 'Ver en Garmin Connect' : 'View on Garmin Connect'}
                  />
                </div>
              )}

              {activity.status === 'Planned' && activity.referenceUrl && !activity.referenceUrl.includes('garmin.com') && (
                <a 
                  href={activity.referenceUrl} 
                  target="_blank" 
                  rel="noopener noreferrer" 
                  className="font-semibold text-sm text-primary hover:underline break-all block p-3 bg-surface-container-low rounded-2xl border border-outline-variant/10"
                >
                  {activity.referenceUrl}
                </a>
              )}
            </div>
          </section>
        )}

        {/* Field Notes & Climbing Styles Section */}
        {(() => {
          const detectedStyles = detectClimbingStyles(activity);
          const hasComment = Boolean(activity.comment && activity.comment.trim());
          const hasStyles = detectedStyles.length > 0;

          if (!hasComment && !hasStyles) return null;

          return (
            <section className="alpine-panel p-4 sm:p-6 space-y-4">
              <div className="flex items-center justify-between gap-3 border-b border-outline-variant/10 pb-3">
                <div className="flex items-center gap-3">
                  <div className="w-10 h-10 rounded-xl bg-surface-container-low flex items-center justify-center text-primary shrink-0">
                    <span className="material-symbols-outlined">notes</span>
                  </div>
                  <div>
                    <h3 className="font-extrabold text-lg text-primary tracking-tight leading-tight">
                      {t('comment')}
                    </h3>
                    <p className="text-xs text-on-surface-variant font-medium">
                      {language === 'es' ? 'Cuaderno de campo y sensaciones' : 'Field journal & notes'}
                    </p>
                  </div>
                </div>
              </div>

              {hasComment && (
                <div className="text-on-surface italic leading-relaxed text-sm sm:text-base whitespace-pre-wrap bg-surface-container-low/40 p-4 rounded-2xl border border-outline-variant/10">
                  <HighlightedNotes text={activity.comment} activeStyles={detectedStyles} />
                </div>
              )}

              {hasStyles && (
                <div className={hasComment ? "pt-2 border-t border-outline-variant/10" : ""}>
                  <div className="text-[10px] font-extrabold uppercase tracking-widest text-on-surface-variant/70 mb-2 flex items-center gap-1.5">
                    <span className="material-symbols-outlined text-xs text-primary">sell</span>
                    <span>{language === 'es' ? 'Estilos de escalada' : 'Climbing styles'}</span>
                  </div>
                  <ClimbingStyleFullBadges activity={activity} alwaysIconOnly={true} maxVisible="auto" />
                </div>
              )}
            </section>
          );
        })()}

        {/* Planned Activity Completion CTA Button */}
        {activity.status === 'Planned' && isActivityOwner && (
          <section className="pt-2">
            <button 
              onClick={() => {
                triggerNotification(NotificationType.Success);
                navigate(`/log?edit=${activity.id}&complete=true`, { viewTransition: true });
              }}
              className="w-full bg-emerald-600 hover:bg-emerald-700 text-white font-black py-4 sm:py-5 rounded-2xl sm:rounded-3xl shadow-lg active:scale-[0.98] transition-all flex items-center justify-center gap-3 text-base sm:text-lg uppercase tracking-wider"
            >
              <span className="material-symbols-outlined text-2xl">check_circle</span>
              <span>{t('done')}</span>
            </button>
          </section>
        )}

        {/* Route Project History / Historial de la vía y proyectos (abajo del todo) */}
        <RouteProjectHistory
          currentActivity={activity}
          allActivities={activities}
          summary={routeProjectSummary}
        />

      </motion.div>

      {/* Models / Overlays completely freed from routing transition container to prevent header blocking issues */}
      <AnimatePresence>
        {showMapModal && hasValidMapData && (
          <>
            <motion.div 
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.16 }}
              className="fixed inset-0 z-[100] bg-black/60 backdrop-blur-sm gpu-layer"
              onClick={handleCloseMapModal}
            />
            {/* Modal positioning container */}
            <div className="fixed inset-0 z-[101] flex items-center justify-center p-2 sm:p-4 pointer-events-none">
              <motion.div 
                initial={{ opacity: 0, y: 14 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: 14 }}
                transition={{ duration: 0.16, ease: "easeOut" }}
                className="bg-surface-container-lowest rounded-3xl overflow-hidden shadow-2xl w-full max-w-3xl max-h-[94dvh] sm:max-h-[92dvh] flex flex-col pointer-events-auto border border-outline-variant/10 gpu-layer"
                onClick={e => e.stopPropagation()}
              >
              <div className="px-5 py-4 border-b border-outline-variant/10 flex justify-between items-center bg-surface-container-lowest gap-3">
                <h3 className="font-bold text-base sm:text-lg text-primary flex items-center gap-2">
                  <span className="material-symbols-outlined">map</span>
                  {t('location')}
                </h3>
                <button 
                  onClick={handleCloseMapModal}
                  aria-label="Cerrar"
                  className="w-10 h-10 rounded-full bg-surface-container-high/80 hover:bg-surface-container-highest text-on-surface-variant hover:text-on-surface flex items-center justify-center transition-colors active:scale-95 shrink-0 cursor-pointer"
                >
                  <span className="material-symbols-outlined text-[20px] leading-none">close</span>
                </button>
              </div>
              <div className="overflow-y-auto flex-1 flex flex-col">
                {/* Sufferfest Multi-Stage Header Overlay */}
                {sufferfestStageInfo.length > 1 && (
                  <div className="bg-surface-container-lowest border-b border-outline-variant/10 p-3 flex flex-col gap-2 shrink-0">
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <div className="w-6 h-6 rounded-lg bg-gradient-to-br from-yellow-400 to-yellow-600 flex items-center justify-center text-yellow-950 font-black shadow-sm">
                          <span className="material-symbols-outlined text-[14px]">bolt</span>
                        </div>
                        <span className="font-extrabold text-sm text-primary">
                          {sufferfestEvent?.matadaName || t('matada')}
                        </span>
                        <span className="text-[10px] font-bold text-yellow-600 bg-yellow-500/10 px-2 py-0.5 rounded-full uppercase tracking-wider">
                          {sufferfestStageInfo.length} {sufferfestStageInfo.length === 1 ? 'etapa' : 'etapas'}
                        </span>
                      </div>
                      <div className="text-xs font-bold text-on-surface-variant">
                        {(() => {
                          const totalDist = sufferfestStageInfo.reduce((acc, s) => acc + (s.act.performance?.distanceKm || s.computedDist || 0), 0);
                          const totalGain = sufferfestStageInfo.reduce((acc, s) => acc + (s.act.performance?.elevationGainM || s.computedGain || 0), 0);
                          if (totalDist <= 0 && totalGain <= 0) return null;
                          return (
                            <>
                              {totalDist > 0 && <span>{totalDist.toFixed(1)} km</span>}
                              {totalDist > 0 && totalGain > 0 && <span> • </span>}
                              {totalGain > 0 && <span>+{totalGain} m</span>}
                            </>
                          );
                        })()}
                      </div>
                    </div>

                    {/* Stage Pills */}
                    <div className="flex gap-1.5 overflow-x-auto no-scrollbar py-0.5">
                      {sufferfestStageInfo.map((stage) => {
                        const isCurrent = stage.act.id === activity.id && !isGeneralMapActive;
                        return (
                          <button
                            key={stage.act.id}
                            type="button"
                            onClick={() => handleSelectStageInModal(stage)}
                            className={`shrink-0 px-2.5 py-1 rounded-xl text-xs font-extrabold flex items-center gap-1.5 transition-all border ${
                              isCurrent 
                                ? 'bg-primary text-on-primary border-primary shadow-sm' 
                                : 'bg-surface-container-low hover:bg-surface-container-high text-on-surface border-outline-variant/20'
                            }`}
                          >
                            <span className="w-2.5 h-2.5 rounded-full shrink-0 shadow-sm" style={{ backgroundColor: stage.color }} />
                            <span className="truncate max-w-[160px]">{stage.stageLabel}</span>
                          </button>
                        );
                      })}
                      {sufferfestMasterBounds.length > 1 && (
                        <button
                          type="button"
                          onClick={handleShowGeneralMapInModal}
                          className={`shrink-0 px-2.5 py-1 rounded-xl text-xs font-extrabold flex items-center gap-1.5 transition-all border ${
                            isGeneralMapActive
                              ? 'bg-primary text-on-primary border-primary shadow-sm'
                              : 'bg-surface-container-low hover:bg-surface-container-high text-on-surface border-outline-variant/20'
                          }`}
                          title="Ver recorrido completo"
                        >
                          <span className="material-symbols-outlined text-[14px]">map</span>
                          <span>Mapa general</span>
                        </button>
                      )}
                    </div>
                  </div>
                )}

                <div className="h-[32dvh] sm:h-[36dvh] md:h-[40dvh] min-h-[195px] sm:min-h-[225px] max-h-[440px] w-full relative z-0 shrink-0">
                  <MapContainer 
                    center={initialMapCenter} 
                    zoom={13} 
                    preferCanvas={true}
                    style={{ height: '100%', width: '100%' }}
                    ref={mapRef}
                  >
                    <SharedBaseLayersControl activeLayer={activeLayer} onSelectLayer={setActiveLayer} />
                    <SharedLocateControl />

                    {sufferfestStageInfo.length > 1 ? (
                      <>
                        {/* 1. Connecting Lines between tracks */}
                        {sufferfestConnectingLines.map((line) => (
                          <Polyline 
                            key={line.id}
                            positions={line.positions} 
                            color={line.color || (line.isClimbingLine ? '#ea580c' : '#f59e0b')} 
                            weight={line.isClimbingLine ? 4.5 : 3.5} 
                            dashArray={line.isClimbingLine ? "5, 5" : "6, 8"} 
                            opacity={0.95}
                            eventHandlers={{
                              click: () => {
                                if (mapRef.current && line.positions.length > 1) {
                                  const bounds = L.latLngBounds(line.positions);
                                  mapRef.current.fitBounds(bounds, { padding: [50, 50] });
                                }
                              }
                            }}
                          >
                            <Tooltip sticky direction="top">
                              <span className="font-bold text-xs">{line.label}</span>
                            </Tooltip>
                          </Polyline>
                        ))}

                        {/* 2. Track Polylines & Stage Markers - rendered with active/selected stage on top */}
                        {sortedStagesForMap.map((stage) => {
                          const isCurrentAct = stage.act.id === activity.id && !isGeneralMapActive;
                          const hasTrack = stage.points.length > 1;

                          return (
                            <React.Fragment key={stage.act.id}>
                              {hasTrack ? (
                                <>
                                  {/* High-contrast underlay halo for the active track so it pops over overlapping tracks */}
                                  {isCurrentAct && (
                                    <Polyline 
                                      positions={stage.points.map(p => [p.lat, p.lng])} 
                                      color="#ffffff" 
                                      weight={10} 
                                      opacity={0.95}
                                    />
                                  )}

                                  <Polyline 
                                    positions={stage.points.map(p => [p.lat, p.lng])} 
                                    color={stage.color} 
                                    weight={isGeneralMapActive ? 5 : (isCurrentAct ? 6.5 : 4)} 
                                    opacity={isGeneralMapActive ? 0.85 : (isCurrentAct ? 1 : 0.55)}
                                    eventHandlers={{
                                      click: () => handleSelectStageInModal(stage)
                                    }}
                                  >
                                    <Tooltip sticky direction="top">
                                      <div className="flex flex-col gap-0.5 p-1">
                                        <span className="font-extrabold text-xs" style={{ color: stage.color }}>{stage.stageLabel}</span>
                                        {(() => {
                                          const dist = stage.act.performance?.distanceKm || (stage.hasRealGpx ? stage.computedDist : 0);
                                          const gain = stage.act.performance?.elevationGainM || (stage.hasRealGpx ? stage.computedGain : 0);
                                          const loss = stage.act.performance?.elevationLossM || (stage.hasRealGpx ? stage.computedLoss : 0);
                                          if (dist <= 0 && gain <= 0 && (!loss || loss <= 0)) return null;
                                          return (
                                            <span className="text-[10px] opacity-80">
                                              {dist > 0 ? `${dist.toFixed(1)} km` : ''}
                                              {dist > 0 && (gain > 0 || (loss && loss > 0)) ? ' • ' : ''}
                                              {gain > 0 ? `+${gain} m` : ''}
                                              {loss && loss > 0 ? ` / -${loss} m` : ''}
                                            </span>
                                          );
                                        })()}
                                      </div>
                                    </Tooltip>
                                  </Polyline>

                                  {/* Stage Start Marker (Hidden in General Map view or while scrubbing to keep only one marker) */}
                                  {!isGeneralMapActive && !hoveredPoint && lockedIndex === null && (
                                    <Marker 
                                      position={[stage.points[0].lat, stage.points[0].lng]} 
                                      icon={createStageMarkerIcon(`${stage.index + 1}`, stage.color, isCurrentAct)} 
                                      zIndexOffset={isCurrentAct ? 1000 : 0}
                                      eventHandlers={{
                                        click: () => handleSelectStageInModal(stage)
                                      }}
                                    >
                                      <Tooltip direction="top">
                                        <span className="font-bold text-xs">{stage.stageLabel} (Inicio)</span>
                                      </Tooltip>
                                    </Marker>
                                  )}

                                  {/* Stage End Marker */}
                                  {!isGeneralMapActive && !hoveredPoint && lockedIndex === null && stage.points.length > 1 && (
                                    <CircleMarker 
                                      center={[stage.points[stage.points.length - 1].lat, stage.points[stage.points.length - 1].lng]} 
                                      radius={isCurrentAct ? 6.5 : 4.5} 
                                      color="#ffffff" 
                                      weight={isCurrentAct ? 2.5 : 1.5} 
                                      fillColor={stage.color} 
                                      fillOpacity={isCurrentAct ? 1 : 0.75} 
                                    >
                                      <Tooltip direction="top">
                                        <span className="font-bold text-xs">{stage.stageLabel} (Fin)</span>
                                      </Tooltip>
                                    </CircleMarker>
                                  )}
                                </>
                              ) : (
                                !isGeneralMapActive && !hoveredPoint && lockedIndex === null && stage.points.length === 1 && (
                                  <Marker 
                                    position={[stage.points[0].lat, stage.points[0].lng]} 
                                    icon={createStageMarkerIcon(`${stage.index + 1}`, stage.color, isCurrentAct)}
                                    zIndexOffset={isCurrentAct ? 1000 : 0}
                                    eventHandlers={{
                                      click: () => handleSelectStageInModal(stage)
                                    }}
                                  >
                                    <Tooltip direction="top">
                                      <span className="font-bold text-xs">{stage.stageLabel}</span>
                                    </Tooltip>
                                  </Marker>
                                )
                              )}
                            </React.Fragment>
                          );
                        })}

                        {activeStageTrack.length > 0 && (
                          <GPXBounds track={activeStageTrack} />
                        )}
                      </>
                    ) : (
                      <>
                        {gpxPositions.length === 0 && !hoveredPoint && lockedIndex === null && (
                          <Marker position={initialMapCenter} icon={customIcon} />
                        )}
                        {gpxPositions.length > 0 && (
                          <Polyline 
                            positions={gpxPositions} 
                            color="#0062d1" 
                            weight={4} 
                            opacity={0.8}
                          >
                            <Tooltip sticky direction="top">
                              <div className="flex flex-col gap-0.5 p-1">
                                <span className="font-extrabold text-xs text-primary">{activity.title || 'Track GPX'}</span>
                                {(() => {
                                  const isVerticalAct = isClimbingOrVerticalType(activity.type);
                                  const dist = !isVerticalAct ? (displayKm || (singleTrackStats ? singleTrackStats.distKm : null)) : null;
                                  const gain = typeof displayMeters === 'number' && displayMeters > 0 
                                    ? displayMeters 
                                    : (singleTrackStats ? singleTrackStats.gainM : null);
                                  const loss = activity.performance?.elevationLossM || (singleTrackStats ? singleTrackStats.lossM : null);
                                  if (!dist && !gain && !loss) return null;
                                  return (
                                    <span className="text-[10px] opacity-80">
                                      {dist ? `${dist} km` : ''}
                                      {dist && (gain || loss) ? ' • ' : ''}
                                      {gain ? `+${gain} m` : ''}
                                      {loss ? ` / -${loss} m` : ''}
                                    </span>
                                  );
                                })()}
                              </div>
                            </Tooltip>
                          </Polyline>
                        )}
                        {activeStageTrack.length > 0 && (
                          <GPXBounds track={activeStageTrack} />
                        )}
                      </>
                    )}

                    {/* Shared interactive layer for track click selection, hover point, and locked point (works for both single activities and matadas) */}
                    {(() => {
                      const currentTrackForClicks = (isGeneralMapActive && sufferfestCombinedTrack && sufferfestCombinedTrack.length > 0)
                        ? sufferfestCombinedTrack
                        : gpxTrackState;

                      return (
                        <>
                          {gpxPositions.length > 0 && currentTrackForClicks && currentTrackForClicks.length > 0 && (
                            <Polyline 
                              positions={gpxPositions} 
                              color="#0062d1" 
                              weight={24}  
                              opacity={0}
                              eventHandlers={{
                                click: (e) => {
                                  const clickedLatLng = e.latlng;
                                  let minDistance = Infinity;
                                  let closestIdx = -1;
                                  currentTrackForClicks.forEach((p: any, idx: number) => {
                                    const d = Math.pow(p.lat - clickedLatLng.lat, 2) + Math.pow(p.lng - clickedLatLng.lng, 2);
                                    if (d < minDistance) {
                                      minDistance = d;
                                      closestIdx = idx;
                                    }
                                  });
                                  if (closestIdx !== -1) {
                                    setLockedIndex(closestIdx);
                                    if (mapRef.current && currentTrackForClicks[closestIdx]) {
                                      mapRef.current.panTo([currentTrackForClicks[closestIdx].lat, currentTrackForClicks[closestIdx].lng]);
                                    }
                                  }
                                }
                              }}
                            />
                          )}

                          {hoveredPoint && (
                            <CircleMarker 
                              center={[hoveredPoint.lat, hoveredPoint.lng]} 
                              radius={7} 
                              color="#ffffff" 
                              weight={2.5} 
                              fillColor="#1a4a8e" 
                              fillOpacity={1} 
                            >
                              <Tooltip direction="top">
                                <span className="font-bold text-xs">
                                  {hoveredPoint.ele !== undefined ? `${Math.round(hoveredPoint.ele)} m` : 'Punto'}
                                </span>
                              </Tooltip>
                            </CircleMarker>
                          )}

                          {!hoveredPoint && currentTrackForClicks && lockedIndex !== null && currentTrackForClicks[lockedIndex] && (
                            <CircleMarker 
                              center={[currentTrackForClicks[lockedIndex].lat, currentTrackForClicks[lockedIndex].lng]} 
                              radius={9} 
                              color="#ffffff" 
                              weight={3} 
                              fillColor="#ea580c" 
                              fillOpacity={1} 
                            >
                              <Tooltip direction="top">
                                <span className="font-bold text-xs">
                                  {(currentTrackForClicks[lockedIndex] as any).ele !== undefined 
                                    ? `${Math.round((currentTrackForClicks[lockedIndex] as any).ele)} m` 
                                    : 'Punto fijado'}
                                </span>
                              </Tooltip>
                            </CircleMarker>
                          )}
                        </>
                      );
                    })()}
                  </MapContainer>
                </div>
                {elevationProfileTrack && elevationProfileTrack.length > 0 && (
                  <div className="w-full bg-surface-container-lowest p-1 sm:p-2 border-t border-outline-variant/10 shrink-0">
                    <ElevationProfile 
                      track={elevationProfileTrack} 
                      onHoverPoint={handleHoverPoint} 
                      activityAvgSpeed={isGeneralMapActive && sufferfestCombinedStats?.avgSpeedKmh ? sufferfestCombinedStats.avgSpeedKmh : activity.performance?.averageSpeedKmh}
                      isSynthetic={isSyntheticTrack}
                      userElevationGain={typeof displayMeters === 'number' ? displayMeters : (activity.performance?.elevationGainM || 0)}
                      userDistance={displayKm}
                      lockedIndex={lockedIndex}
                      onLockedIndexChange={(idx) => {
                        setLockedIndex(idx);
                        if (idx !== null && elevationProfileTrack && elevationProfileTrack[idx] && mapRef.current) {
                          const pt = elevationProfileTrack[idx];
                          mapRef.current.panTo([pt.lat, pt.lng], { animate: true, duration: 0.25 });
                        }
                      }}
                      onClickPoint={(p) => {
                        if (p && mapRef.current) {
                          mapRef.current.panTo([p.lat, p.lng], { animate: true, duration: 0.25 });
                        }
                      }}
                    />
                  </div>
                )}
              </div>
            </motion.div>
          </div>
        </>
      )}
      </AnimatePresence>

      {showDeleteModal && (
        <div className="fixed inset-0 z-[110] flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm animate-in fade-in duration-150">
          <div className="bg-surface-container-lowest rounded-3xl p-5 w-full max-w-sm shadow-2xl border border-outline-variant/10">
            <h3 className="text-xl font-extrabold text-primary mb-2">{t('deleteActivityTitle')}</h3>
            <p className="text-on-surface-variant mb-4 text-sm">{t('deleteActivityConfirm')}</p>
            {deleteError && (
              <p className="mb-4 text-xs font-bold text-red-600 dark:text-red-400 bg-red-500/10 border border-red-500/20 rounded-xl px-3 py-2">
                {deleteError}
              </p>
            )}
            <div className="flex gap-3 justify-end">
              <button 
                onClick={() => {
                  setDeleteError(null);
                  setShowDeleteModal(false);
                }}
                disabled={isDeleting}
                className="px-5 py-2.5 rounded-xl font-bold text-on-surface-variant hover:bg-surface-container-highest transition-colors disabled:opacity-50"
              >
                {t('cancel')}
              </button>
              <button 
                onClick={confirmDelete}
                disabled={isDeleting}
                className="px-5 py-2.5 rounded-xl font-bold bg-red-600 text-on-primary shadow-md hover:bg-red-700 hover:shadow-lg transition-all active:scale-95 disabled:opacity-50 disabled:cursor-not-allowed flex items-center gap-2"
              >
                {isDeleting && <span className="animate-spin rounded-full h-3 w-3 border-b border-on-primary"></span>}
                {isDeleting ? (language === 'es' ? 'Eliminando...' : language === 'fr' ? 'Suppression...' : 'Deleting...') : t('delete')}
              </button>
            </div>
          </div>
        </div>
      )}

      <AnimatePresence>
        {showImageModal && activity?.imageUrl && (
          <motion.div 
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.16 }}
            className="fixed inset-0 z-[120] flex items-center justify-center p-4 sm:p-8 bg-black/85 gpu-layer"
          >
            <div className="absolute inset-0 z-0" onClick={() => setShowImageModal(false)} />
            <button 
              className="absolute top-[max(1rem,env(safe-area-inset-top,0px))] right-[max(1rem,env(safe-area-inset-right,0px))] sm:top-6 sm:right-6 w-11 h-11 flex items-center justify-center rounded-full bg-black/60 hover:bg-black/80 text-white transition-colors active:scale-95 z-20 cursor-pointer"
              onClick={() => setShowImageModal(false)}
              aria-label="Cerrar"
            >
              <span className="material-symbols-outlined text-[20px] leading-none">close</span>
            </button>
            <div className="w-full h-full relative z-10" onClick={(e) => e.stopPropagation()}>
              <TransformWrapper>
                <TransformComponent wrapperStyle={{ width: '100%', height: '100%' }} contentStyle={{ width: '100%', height: '100%', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                  <div className="max-w-full max-h-[90dvh] overflow-hidden rounded-xl shadow-2xl flex items-center justify-center bg-surface-container-high/20">
                    <SafeImage
                      src={activity.imageUrl}
                      previewSrc={getOptimizedCloudinaryUrl(activity.imageUrl, 'w_1600,c_limit,q_auto:best,f_auto')}
                      alt={activity.name}
                      className="max-w-full max-h-[90dvh] object-contain"
                      transformations="w_3200,c_limit,q_auto:best,f_auto"
                      loading="eager"
                      enableBlurUp={true}
                    />
                  </div>
                </TransformComponent>
              </TransformWrapper>
            </div>
          </motion.div>
        )}

        {showCroquisModal && activity?.croquisUrl && (
          <motion.div 
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.16 }}
            className="fixed inset-0 z-[120] flex items-center justify-center p-4 sm:p-8 bg-black/85 gpu-layer"
          >
            <div className="absolute inset-0 z-0" onClick={() => setShowCroquisModal(false)} />
            <button 
              className="absolute top-[max(1rem,env(safe-area-inset-top,0px))] right-[max(1rem,env(safe-area-inset-right,0px))] sm:top-6 sm:right-6 w-11 h-11 flex items-center justify-center rounded-full bg-black/60 hover:bg-black/80 text-white transition-colors active:scale-95 z-20 cursor-pointer"
              onClick={() => setShowCroquisModal(false)}
              aria-label="Cerrar"
            >
              <span className="material-symbols-outlined text-[20px] leading-none">close</span>
            </button>
            <div className="w-full h-full relative z-10" onClick={(e) => e.stopPropagation()}>
              <TransformWrapper>
                <TransformComponent wrapperStyle={{ width: '100%', height: '100%' }} contentStyle={{ width: '100%', height: '100%', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                  <div className="max-w-full max-h-[90dvh] overflow-hidden rounded-xl shadow-2xl flex items-center justify-center bg-surface-container-high/20">
                    <SafeImage
                      src={activity.croquisUrl}
                      alt={`${activity.name} Croquis`}
                      className="max-w-full max-h-[90dvh] object-contain"
                      disableOptimization={true}
                      enableBlurUp={true}
                    />
                  </div>
                </TransformComponent>
              </TransformWrapper>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      <AnimatePresence>
        {copiedToast && (
          <motion.div
            initial={{ opacity: 0, y: 24, scale: 0.95 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 24, scale: 0.95 }}
            transition={{ duration: 0.18 }}
            className="fixed bottom-[calc(1.5rem+env(safe-area-inset-bottom,0px))] left-1/2 -translate-x-1/2 z-[150] bg-surface-container-highest/95 text-on-surface px-4 py-3 rounded-2xl shadow-2xl border border-primary/30 backdrop-blur-md flex items-center gap-2.5 font-bold text-xs select-none pointer-events-none"
          >
            <span className="material-symbols-outlined text-emerald-500 text-lg">check_circle</span>
            <span>{t('summaryCopied')}</span>
          </motion.div>
        )}
      </AnimatePresence>

      <CompanionActivitiesModal 
        partnerName={selectedPartner} 
        onClose={() => setSelectedPartner(null)} 
        activities={activities} 
      />
    </>
  );
}
