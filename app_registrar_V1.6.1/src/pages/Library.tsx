import { ActivityIcon } from "../components/ActivityIcon";
import React, { useState, useEffect, useMemo } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { collection, query, where, getDocs, deleteDoc, doc, limit, startAfter, orderBy, setDoc } from 'firebase/firestore';
import { db } from '../firebase';
import { checkFirestoreQuotaError } from '../utils/firestoreError';
import { useAuth } from '../contexts/AuthContext';
import { useLanguage } from '../contexts/LanguageContext';
import { enqueueActivity } from '../utils/offlineQueue';
import { Filesystem, Directory, Encoding } from '@capacitor/filesystem';
import { Capacitor, registerPlugin } from '@capacitor/core';

const FileLinker = registerPlugin<any>('FileLinker');

/** Converts file:// URIs to native filesystem paths for FileOpener compatibility */
const toNativePath = (uri: string): string => {
  if (uri.startsWith('file://')) {
    return decodeURIComponent(uri.replace('file://', ''));
  }
  return uri;
};
import { normalizeSearchString, fuzzyMatch } from '../utils/activityUtils';
import { triggerImpact, triggerSelection, triggerNotification } from '../utils/haptics';
import { useModalBackHandler } from '../hooks/useModalBackHandler';
import { syncToGoogleSheets } from '../utils/googleSheetsSync';
import { MapContainer, TileLayer, Marker, Popup, useMapEvents, useMap } from 'react-leaflet';
import 'leaflet/dist/leaflet.css';
import L from 'leaflet';
import { SharedBaseLayersControl, SharedLocateControl } from '../components/map/SharedMapControls';

const dotIcon = L.divIcon({
  className: 'custom-dot-icon',
  html: `<div style="width: 16px; height: 16px; background-color: #0d9488; border-radius: 50%; border: 2px solid white; box-shadow: 0 2px 4px rgba(0,0,0,0.3);"></div>`,
  iconSize: [16, 16],
  iconAnchor: [8, 8]
});

let webOfflineDBPromise: Promise<IDBDatabase> | null = null;

// Simple IndexedDB helper for offline files on Web (reuses a single open connection)
const getWebOfflineDB = (): Promise<IDBDatabase> => {
  if (!webOfflineDBPromise) {
    webOfflineDBPromise = new Promise((resolve, reject) => {
      const request = indexedDB.open('OfflineGuidesDB', 1);
      request.onupgradeneeded = () => {
        const db = request.result;
        if (!db.objectStoreNames.contains('files')) {
          db.createObjectStore('files');
        }
      };
      request.onsuccess = () => {
        const db = request.result;
        db.onclose = () => { webOfflineDBPromise = null; };
        db.onversionchange = () => {
          db.close();
          webOfflineDBPromise = null;
        };
        resolve(db);
      };
      request.onerror = () => {
        webOfflineDBPromise = null;
        reject(request.error);
      };
    });
  }
  return webOfflineDBPromise;
};

const saveWebOfflineFile = async (id: string, data: string): Promise<void> => {
  const db = await getWebOfflineDB();
  return new Promise<void>((resolve, reject) => {
    const transaction = db.transaction('files', 'readwrite');
    const store = transaction.objectStore('files');
    const req = store.put(data, id);
    req.onsuccess = () => resolve();
    req.onerror = () => reject(req.error);
  });
};

const readWebOfflineFile = async (id: string): Promise<string> => {
  const db = await getWebOfflineDB();
  return new Promise<string>((resolve, reject) => {
    const transaction = db.transaction('files', 'readonly');
    const store = transaction.objectStore('files');
    const req = store.get(id);
    req.onsuccess = () => resolve(req.result || '');
    req.onerror = () => reject(req.error);
  });
};

const deleteWebOfflineFile = async (id: string): Promise<void> => {
  const db = await getWebOfflineDB();
  return new Promise<void>((resolve, reject) => {
    const transaction = db.transaction('files', 'readwrite');
    const store = transaction.objectStore('files');
    const req = store.delete(id);
    req.onsuccess = () => resolve();
    req.onerror = () => reject(req.error);
  });
};

const listWebOfflineFiles = async (): Promise<string[]> => {
  try {
    const db = await getWebOfflineDB();
    return new Promise<string[]>((resolve, reject) => {
      const transaction = db.transaction('files', 'readonly');
      const store = transaction.objectStore('files');
      const req = store.getAllKeys();
      req.onsuccess = () => resolve((req.result || []).map(k => String(k)));
      req.onerror = () => reject(req.error);
    });
  } catch (err) {
    console.error("IndexedDB keys fetch error", err);
    return [];
  }
};

interface GuideLink {
  id: string;
  name: string;
  type: string;
  area: string;
  country: string;
  range: string;
  town: string;
  url: string;
  lat?: number;
  lng?: number;
  createdAt?: string;
  updatedAt?: string;
}

function MapUpdater({ position }: { position: [number, number] | null }) {
  const map = useMap();
  useEffect(() => {
    if (position) {
      map.panTo(position);
    }
  }, [position, map]);
  return null;
}

function LocationPicker({ position, setPosition }: { position: [number, number] | null, setPosition: (pos: [number, number]) => void }) {
  useMapEvents({
    click(e) {
      triggerImpact('medium');
      setPosition([e.latlng.lat, e.latlng.lng]);
    },
  });
  return position === null ? null : (
    <Marker position={position} icon={dotIcon} />
  );
}

function MapSetter({ setMap }: { setMap: (map: L.Map | null) => void }) {
  const map = useMap();
  useEffect(() => {
    setMap(map);
    return () => {
      setMap(null);
    };
  }, [map, setMap]);
  return null;
}


function MainMapSearch({ mapInstance }: { mapInstance: L.Map | null }) {
  const { t } = useLanguage();
  const [query, setQuery] = useState('');
  const [isSearching, setIsSearching] = useState(false);

  const handleSearch = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!query.trim() || !mapInstance) return;
    setIsSearching(true);
    try {
      const res = await fetch(`https://nominatim.openstreetmap.org/search?format=json&q=${encodeURIComponent(query)}&limit=1`);
      const data = await res.json();
      if (data && data.length > 0) {
        mapInstance.setView([parseFloat(data[0].lat), parseFloat(data[0].lon)], 10);
      }
    } catch (error) {
      console.error(error);
    } finally {
      setIsSearching(false);
    }
  };

  return (
    <div className="px-4 mb-4">
      <form onSubmit={handleSearch} className="flex bg-surface-container-low rounded-2xl shadow-sm overflow-hidden border border-outline-variant/10">
        <input 
          value={query}
          onChange={e => setQuery(e.target.value)}
          placeholder={t('searchMapArea')}
          className="flex-1 px-4 py-3 bg-transparent border-none outline-none text-sm font-bold text-on-surface"
        />
        <button type="submit" disabled={isSearching} className="px-4 text-primary flex items-center justify-center hover:bg-surface-container transition-colors">
          <span className="material-symbols-outlined">{isSearching ? 'sync' : 'search'}</span>
        </button>
      </form>
    </div>
  );
}

const getTypeColors = (typeKey: string) => {
  const norm = (typeKey || '').toLowerCase();
  if (norm.includes('escalada') || norm.includes('climb') || norm.includes('deportiva')) {
    return { bg: 'bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border-emerald-500/20' };
  }
  if (norm.includes('alpin') || norm.includes('alpine') || norm.includes('mountaineering')) {
    return { bg: 'bg-blue-500/10 text-blue-600 dark:text-blue-400 border-blue-500/20' };
  }
  if (norm.includes('esquí') || norm.includes('ski') || norm.includes('esqui')) {
    return { bg: 'bg-cyan-500/10 text-cyan-600 dark:text-cyan-400 border-cyan-500/20' };
  }
  if (norm.includes('boulder') || norm.includes('bloque')) {
    return { bg: 'bg-amber-500/10 text-amber-600 dark:text-amber-400 border-amber-500/20' };
  }
  if (norm.includes('clasica') || norm.includes('clásica') || norm.includes('trad')) {
    return { bg: 'bg-orange-500/10 text-orange-600 dark:text-orange-400 border-orange-500/20' };
  }
  if (norm.includes('multilargo') || norm.includes('multipitch')) {
    return { bg: 'bg-indigo-500/10 text-indigo-600 dark:text-indigo-400 border-indigo-500/20' };
  }
  if (norm.includes('hielo') || norm.includes('ice')) {
    return { bg: 'bg-teal-500/10 text-teal-600 dark:text-teal-400 border-teal-500/20' };
  }
  if (norm.includes('mixto') || norm.includes('mixed')) {
    return { bg: 'bg-slate-500/10 text-slate-600 dark:text-slate-400 border-slate-500/20' };
  }
  return { bg: 'bg-purple-500/10 text-purple-600 dark:text-purple-400 border-purple-500/20' };
};

export default function Library() {
  const { user } = useAuth();
  const { t, language } = useLanguage();
  const [links, setLinks] = useState<GuideLink[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [lastVisible, setLastVisible] = useState<any>(null);
  const [hasMore, setHasMore] = useState(true);
  const isFetchingRef = React.useRef(false);
  const [showAddModal, setShowAddModal] = useState(false);
  const [viewMode, setViewMode] = useState<'list' | 'map'>(() => {
    return (localStorage.getItem('lib-viewMode') as 'list' | 'map') || 'list';
  });
  const [activeLayer, setActiveLayer] = useState<string>(() => {
    return localStorage.getItem('libraryActiveLayer') || 'OpenStreetMap';
  });

  useEffect(() => {
    localStorage.setItem('lib-viewMode', viewMode);
  }, [viewMode]);

  useEffect(() => {
    localStorage.setItem('libraryActiveLayer', activeLayer);
  }, [activeLayer]);

  // Filters
  const [filterCountry, setFilterCountry] = useState(() => sessionStorage.getItem('lib-filterCountry') || '');
  const [filterRange, setFilterRange] = useState(() => sessionStorage.getItem('lib-filterRange') || '');
  const [filterTown, setFilterTown] = useState(() => sessionStorage.getItem('lib-filterTown') || '');
  const [searchQuery, setSearchQuery] = useState(() => sessionStorage.getItem('lib-searchQuery') || '');
  const [expandedGuideId, setExpandedGuideId] = useState<string | null>(null);
  const [filterType, setFilterType] = useState<string>(() => sessionStorage.getItem('lib-filterType') || 'All');
  const [filterOfflineOnly, setFilterOfflineOnly] = useState<boolean>(() => sessionStorage.getItem('lib-filterOffline') === 'true');

  useEffect(() => {
    sessionStorage.setItem('lib-filterCountry', filterCountry);
  }, [filterCountry]);
  useEffect(() => {
    sessionStorage.setItem('lib-filterRange', filterRange);
  }, [filterRange]);
  useEffect(() => {
    sessionStorage.setItem('lib-filterTown', filterTown);
  }, [filterTown]);
  useEffect(() => {
    sessionStorage.setItem('lib-searchQuery', searchQuery);
  }, [searchQuery]);
  useEffect(() => {
    sessionStorage.setItem('lib-filterType', filterType);
  }, [filterType]);
  useEffect(() => {
    sessionStorage.setItem('lib-filterOffline', String(filterOfflineOnly));
  }, [filterOfflineOnly]);

  // Form state
  const [name, setName] = useState('');
  const [type, setType] = useState('climbing');
  const [area, setArea] = useState('');
  const [country, setCountry] = useState('');
  const [range, setRange] = useState('');
  const [town, setTown] = useState('');
  const [url, setUrl] = useState('');
  const [position, setPosition] = useState<[number, number] | null>(null);
  const [isSearching, setIsSearching] = useState(false);
  const [searchStatus, setSearchStatus] = useState<'idle' | 'found' | 'not_found'>('idle');
  const [editingId, setEditingId] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);
  const [mapInstance, setMapInstance] = useState<L.Map | null>(null);
  const [deleteConfirm, setDeleteConfirm] = useState<{ id: string, name: string } | null>(null);
  const [offlineFiles, setOfflineFiles] = useState<Record<string, boolean>>({});
  const [selectedOpenOption, setSelectedOpenOption] = useState<GuideLink | null>(null);

  const checkOfflineFiles = async () => {
    try {
      const map: Record<string, boolean> = {};
      if (!Capacitor.isNativePlatform()) {
        const keys = await listWebOfflineFiles();
        for (const k of keys) {
          map[k] = true;
        }
      } else {
        const result = await Filesystem.readdir({
          path: 'guides_offline',
          directory: Directory.Data
        });
        for (const f of result.files) {
          if (f.name.startsWith('guide_')) {
            const id = f.name.replace('guide_', '').replace('.data', '');
            map[id] = true;
          }
        }
      }
      setOfflineFiles(map);
    } catch(e) {
      // folder or db doesn't exist/empty
    }
  };

  useEffect(() => {
    checkOfflineFiles();
  }, []);

  // Ensure hardware/gesture back buttons always close open modals instead of navigating away
  useModalBackHandler(selectedOpenOption !== null, () => setSelectedOpenOption(null), { id: 'library-open-option' });
  useModalBackHandler(deleteConfirm !== null, () => setDeleteConfirm(null), { id: 'library-delete-confirm' });
  useModalBackHandler(showAddModal, () => { setShowAddModal(false); resetForm(); }, { id: 'library-add-modal' });

  const fetchGuides = async (isLoadMore = false) => {
    if (!user) return;
    if (isFetchingRef.current) return;
    isFetchingRef.current = true;

    if (isLoadMore) {
      setLoadingMore(true);
    } else {
      setLoading(true);
    }

    try {
      let q = query(
        collection(db, 'guides'),
        where('userId', '==', user.uid),
        orderBy('createdAt', 'desc'),
        limit(20)
      );

      if (isLoadMore && lastVisible) {
        q = query(
          collection(db, 'guides'),
          where('userId', '==', user.uid),
          orderBy('createdAt', 'desc'),
          startAfter(lastVisible),
          limit(20)
        );
      }

      const snapshot = await getDocs(q);
      const docs = snapshot.docs;
      
      const newLinks: GuideLink[] = [];
      docs.forEach(doc => {
        const data = doc.data();
        newLinks.push({ 
          id: doc.id, 
          name: data.name || '',
          type: data.type || 'Escalada',
          area: data.area || '',
          country: data.country || '',
          range: data.range || data.region || '',
          town: data.town || data.sector || data.area || '',
          url: data.url || '',
          lat: data.lat,
          lng: data.lng,
          createdAt: data.createdAt || '',
          updatedAt: data.updatedAt || ''
        });
      });

      if (docs.length > 0) {
        setLastVisible(docs[docs.length - 1]);
      }
      
      if (docs.length < 20) {
        setHasMore(false);
      }

      if (isLoadMore) {
        setLinks(prev => {
          const combined = [...prev, ...newLinks];
          const uniqueIds = new Set();
          const updated = combined.filter(item => {
            if (uniqueIds.has(item.id)) return false;
            uniqueIds.add(item.id);
            return true;
          });
          localStorage.setItem(`cached_guides_${user.uid}`, JSON.stringify(updated));
          return updated;
        });
      } else {
        const uniqueIds = new Set();
        const updated = newLinks.filter(item => {
          if (uniqueIds.has(item.id)) return false;
          uniqueIds.add(item.id);
          return true;
        });
        setLinks(updated);
        localStorage.setItem(`cached_guides_${user.uid}`, JSON.stringify(updated));
      }
    } catch (e: any) {
      console.error("Error fetching guides:", e);
      if (e.code === 'failed-precondition' || e.message?.includes('index') || e.message?.includes('INDEX')) {
        // Fallback without sort if index is missing
        console.warn("Missing index, using fallback without sort");
        try {
          const fallbackQ = query(
            collection(db, 'guides'),
            where('userId', '==', user.uid),
            limit(50)
          );
          const snapshot = await getDocs(fallbackQ);
          const docs = snapshot.docs;
          const newLinks: GuideLink[] = [];
          docs.forEach(doc => {
            const data = doc.data();
            newLinks.push({ 
              id: doc.id, 
              name: data.name || '',
              type: data.type || 'Escalada',
              area: data.area || '',
              country: data.country || '',
              range: data.range || data.region || '',
              town: data.town || data.sector || data.area || '',
              url: data.url || '',
              lat: data.lat,
              lng: data.lng,
              createdAt: data.createdAt || '',
              updatedAt: data.updatedAt || ''
            });
          });
          
          // Sort client-side by createdAt descending (or id if missing)
          newLinks.sort((a: any, b: any) => {
            const dateA = a.createdAt || '';
            const dateB = b.createdAt || '';
            return dateB.localeCompare(dateA);
          });
          
          const uniqueIds = new Set();
          const updated = newLinks.filter(item => {
            if (uniqueIds.has(item.id)) return false;
            uniqueIds.add(item.id);
            return true;
          });
          setLinks(updated);
          localStorage.setItem(`cached_guides_${user.uid}`, JSON.stringify(updated));
          setHasMore(false);
        } catch (fallbackErr) {
          console.error("Fallback query for guides also failed:", fallbackErr);
        }
      }
      checkFirestoreQuotaError(e);
    } finally {
      setLoading(false);
      setLoadingMore(false);
      isFetchingRef.current = false;
    }
  };

  useEffect(() => {
    if (user) {
      const cached = localStorage.getItem(`cached_guides_${user.uid}`);
      if (cached) {
        try {
          const parsed = JSON.parse(cached);
          if (Array.isArray(parsed) && parsed.length > 0) {
            const uniqueIds = new Set();
            const uniqueParsed = parsed.filter(item => {
              if (uniqueIds.has(item.id)) return false;
              uniqueIds.add(item.id);
              return true;
            });
            setLinks(uniqueParsed);
          }
        } catch (e) {
          console.error("Failed to parse cached guides:", e);
        }
      }
      fetchGuides();
    }
  }, [user]);

  const handleAddLink = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user || !name || !url) return;

    let formattedUrl = url.trim();
    if (formattedUrl && !/^https?:\/\//i.test(formattedUrl)) {
      formattedUrl = 'https://' + formattedUrl;
    }

    const currentEditingId = editingId;
    const docId = currentEditingId || doc(collection(db, 'guides')).id;
    const existingCreatedAt = currentEditingId 
      ? (links.find(g => g.id === currentEditingId)?.createdAt || new Date().toISOString()) 
      : new Date().toISOString();

    const guideData = {
      userId: user.uid,
      name,
      type,
      area,
      country,
      range,
      town,
      url: formattedUrl,
      lat: position ? position[0] : null,
      lng: position ? position[1] : null,
      updatedAt: new Date().toISOString()
    };

    // Construct the optimistic guide item
    const optimisticGuide: GuideLink = {
      id: docId,
      name,
      type,
      area,
      country,
      range,
      town,
      url: formattedUrl,
      lat: position ? position[0] : null,
      lng: position ? position[1] : null,
      createdAt: existingCreatedAt,
      updatedAt: guideData.updatedAt
    };

    // 1. Immediately update UI state and localStorage (Optimistic UI)
    setLinks(prev => {
      let updated: GuideLink[];
      if (currentEditingId) {
        updated = prev.map(g => g.id === currentEditingId ? optimisticGuide : g);
      } else {
        updated = [optimisticGuide, ...prev];
      }
      localStorage.setItem(`cached_guides_${user.uid}`, JSON.stringify(updated));
      return updated;
    });

    // Immediately close the modals and reset the form
    setShowAddModal(false);
    resetForm();
    mapInstance?.closePopup();

    try {
      sessionStorage.setItem('user-initiated-write', 'true');
      window.dispatchEvent(new CustomEvent('user-initiated-write'));
      const isOnline = navigator.onLine;

      // 2. Try Firestore save
      let firestoreSynced = false;
      try {
        await setDoc(doc(db, 'guides', docId), {
          ...guideData,
          createdAt: existingCreatedAt
        }, { merge: true });
        
        firestoreSynced = isOnline;
        triggerNotification('success');
        setToast(currentEditingId ? 'Enlace editado con éxito' : 'Enlace creado con éxito');
        setTimeout(() => setToast(null), 3000);
      } catch (firestoreErr) {
        console.warn("Firestore save deferred or failed:", firestoreErr);
        firestoreSynced = false;
        triggerNotification('success');
        setToast(currentEditingId ? 'Enlace editado (guardado local)' : 'Enlace creado (guardado local)');
        setTimeout(() => setToast(null), 3000);
      }

      // 3. Enqueue in background offline queue
      const webhookUrl = localStorage.getItem('googleSheetsWebhookUrl');
      const action = currentEditingId ? 'update' : 'create';
      
      await enqueueActivity(
        user.uid,
        action,
        docId,
        { ...guideData, createdAt: existingCreatedAt, id: docId, dataType: 'guide' },
        null,
        firestoreSynced,
        false
      );

      // 4. Trigger sheets sync background fetch if online and webhook is set
      if (isOnline && webhookUrl) {
        try {
          const syncData = { 
            id: docId, 
            ...guideData, 
            region: range, 
            sector: town,  
            dataType: 'guide' 
          };

          syncToGoogleSheets(webhookUrl, syncData).catch(e => {
            console.warn("Google Sheets sync failed:", e);
          });
        } catch (e) {
          console.warn("Failed to prepare Sheets sync:", e);
        }
      }

    } catch (error) {
      console.error("Error saving guide link: ", error);
      checkFirestoreQuotaError(error);
    }
  };

  const resetForm = () => {
    setName('');
    setType('climbing');
    setArea('');
    setCountry('');
    setRange('');
    setTown('');
    setUrl('');
    setPosition(null);
    setEditingId(null);
  };

  const openEditModal = (link: GuideLink) => {
    setEditingId(link.id);
    setName(link.name);
    setType(link.type || t('climbing'));
    setArea(link.area || '');
    setCountry(link.country || '');
    setRange(link.range || '');
    setTown(link.town || '');
    setUrl(link.url || '');
    setPosition(link.lat && link.lng ? [link.lat, link.lng] : null);
    setShowAddModal(true);
  };

  const fileInputRef = React.useRef<HTMLInputElement>(null);
  const [activeUploadId, setActiveUploadId] = useState<string | null>(null);

  const handleOpenDoc = async (link: GuideLink, e?: React.MouseEvent) => {
    if (e) {
      e.preventDefault();
      e.stopPropagation();
    }
    
    if (offlineFiles[link.id]) {
      setSelectedOpenOption(link);
      return;
    }
    window.open(link.url, '_blank');
  };

  const openOfflineDocDirectly = async (link: GuideLink) => {
    try {
      let b64 = '';
      let mimeType = 'application/pdf';

      if (!Capacitor.isNativePlatform()) {
        const dataStr = await readWebOfflineFile(link.id);
        if (!dataStr) {
          throw new Error('No web offline data found');
        }
        if (dataStr.includes('|||')) {
           const parts = dataStr.split('|||');
           mimeType = parts[0];
           b64 = parts[1];
        } else {
           b64 = dataStr;
        }
      } else {
        const result = await Filesystem.readFile({
          path: `guides_offline/guide_${link.id}.data`,
          directory: Directory.Data,
          encoding: Encoding.UTF8
        });
        
        let dataStr = typeof result.data === 'string' ? result.data : '';
        if (!dataStr) {
          throw new Error('No native data found');
        }

        if (dataStr.startsWith('persistable_uri|||')) {
          const parts = dataStr.split('|||');
          const persistentUri = parts[1];
          const persistentMimeType = parts[2] || 'application/pdf';

          setToast(language === 'es' ? 'Preparando archivo...' : 'Preparing file...');
          
          try {
            // 1. Copiar temporalmente a caché para dar acceso al visor externo
            const cacheResult = await FileLinker.copyToCache({ uri: persistentUri });
            
            // 2. Abrir el archivo desde la caché
            const { FileOpener } = await import('@capacitor-community/file-opener');
            await FileOpener.open({
              filePath: toNativePath(cacheResult.path),
              contentType: persistentMimeType,
              openWithDefault: true
            });
          } catch (accessErr: any) {
            console.error("Failed to access persistable URI. Possibly deleted, moved, or permissions revoked:", accessErr);
            const errMsg = language === 'es'
              ? 'Error: El archivo ya no es accesible. Puede haber sido eliminado, movido o los permisos de acceso revocados por el sistema.'
              : 'Error: The file is no longer accessible. It may have been deleted, moved, or access permissions revoked by the system.';
            setToast(errMsg);
            setTimeout(() => setToast(null), 5000);
          }
          return;
        }

        // Para los archivos base64 antiguos, opcionalmente pedimos permisos pero sin bloquear si falla
        try {
          const permStatus = await Filesystem.checkPermissions();
          if ((permStatus as any).public !== 'granted') {
            const reqStatus = await Filesystem.requestPermissions();
            if ((reqStatus as any).public !== 'granted') {
              console.warn("Storage permission not granted, but proceeding with cache folder...");
            }
          }
        } catch (err) {
          console.error('Error checking or requesting storage permissions:', err);
        }

        if (dataStr.includes('|||')) {
           const parts = dataStr.split('|||');
           mimeType = parts[0];
           b64 = parts[1];
        } else {
           b64 = dataStr;
        }
      }

      if (Capacitor.isNativePlatform()) {
        let ext = 'pdf';
        if (mimeType.includes('png')) ext = 'png';
        else if (mimeType.includes('jpeg') || mimeType.includes('jpg')) ext = 'jpg';
        else if (mimeType.includes('txt')) ext = 'txt';
        else if (mimeType.includes('zip') || mimeType.includes('csv')) ext = 'zip';

        const tempFileName = `guia_offline_${link.id}.${ext}`;
        
        await Filesystem.writeFile({
          path: tempFileName,
          data: b64,
          directory: Directory.Cache
        });
        
        const uriResult = await Filesystem.getUri({
          path: tempFileName,
          directory: Directory.Cache
        });

        try {
          // Try raising system default app to open the file directly
          const { FileOpener } = await import('@capacitor-community/file-opener');
          await FileOpener.open({
            filePath: toNativePath(uriResult.uri),
            contentType: mimeType,
            openWithDefault: true
          });
        } catch (openerErr) {
          console.warn("FileOpener failed/not found, launching fallback share sheet:", openerErr);
          // Fallback to standard Capacitor Share sheet
          const { Share } = await import('@capacitor/share');
          await Share.share({
            title: `Guía: ${link.name}`,
            url: uriResult.uri
          });
        }
        return;
      } else {
        // On Web, use standard base64 blob anchor download
        const dataUrl = `data:${mimeType};base64,${b64}`;
        const req = await fetch(dataUrl);
        const blob = await req.blob();
        const blobUrl = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = blobUrl;
        a.target = '_blank';
        a.download = link.name;
        a.click();
        return;
      }
    } catch (err) {
      console.error("Error opening offline file:", err);
      setToast('Error al abrir archivo offline');
      setTimeout(() => setToast(null), 3000);
    }
  };

  const triggerOfflineUpload = async (id: string, e?: React.MouseEvent) => {
    if (e) {
      e.stopPropagation();
      e.preventDefault();
    }
    setActiveUploadId(id);

    if (Capacitor.isNativePlatform()) {
      if (Capacitor.getPlatform() === 'android') {
        try {
          setToast(language === 'es' ? 'Abriendo selector de archivos...' : 'Opening file selector...');
          const result = await FileLinker.pickPersistentFile();
          
          if (result && result.uri) {
            setToast(language === 'es' ? 'Vinculando archivo local...' : 'Linking local file...');
            await new Promise(resolve => setTimeout(resolve, 100));
            
            try {
              await Filesystem.mkdir({ path: 'guides_offline', directory: Directory.Data, recursive: true });
            } catch (err) {}

            await Filesystem.writeFile({
              path: `guides_offline/guide_${id}.data`,
              data: `persistable_uri|||${result.uri}|||${result.mimeType || 'application/pdf'}|||${result.name || 'document.pdf'}`,
              directory: Directory.Data,
              encoding: Encoding.UTF8
            });
            
            checkOfflineFiles();
            setToast(language === 'es' ? 'Archivo vinculado correctamente' : 'File linked successfully');
            setTimeout(() => setToast(null), 3000);
            setActiveUploadId(null);
            return;
          }
        } catch (err: any) {
          console.error('FileLinker error:', err);
          if (err.message && err.message.includes('cancelled')) {
            setToast(language === 'es' ? 'Vinculación cancelada' : 'Linking cancelled');
          } else {
            setToast(language === 'es' ? `Error: ${err.message || err}` : `Error: ${err.message || err}`);
          }
          setTimeout(() => setToast(null), 3000);
          setActiveUploadId(null);
          return;
        }
      }

      try {
        const permStatus = await Filesystem.checkPermissions();
        if ((permStatus as any).public !== 'granted') {
          const reqStatus = await Filesystem.requestPermissions();
          if ((reqStatus as any).public !== 'granted') {
            setToast(language === 'es' ? 'Permiso de almacenamiento denegado' : 'Storage permission denied');
            setTimeout(() => setToast(null), 3000);
            return;
          }
        }
      } catch (err) {
        console.error('Error checking or requesting storage permissions:', err);
      }
    }

    // Trigger file picker asynchronously to keep UI responsive
    setTimeout(() => {
      fileInputRef.current?.click();
    }, 50);
  };

  const handleOfflineFileSelected = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || !activeUploadId) return;

    try {
      setToast('Guardando archivo offline...');
      // Yield to the main UI thread to render the toast first and prevent freezing the interface
      await new Promise(resolve => setTimeout(resolve, 150));

      const base64 = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(reader.result as string);
        reader.onerror = reject;
        reader.readAsDataURL(file);
      });

      // Split data URI
      const parts = base64.split(',');
      const prefix = parts[0];
      const b64Data = parts[1];
      const mimeMatch = prefix.match(/:(.*?);/);
      const mimeType = mimeMatch ? mimeMatch[1] : 'application/pdf';

      if (!Capacitor.isNativePlatform()) {
        await saveWebOfflineFile(activeUploadId, `${mimeType}|||${b64Data}`);
      } else {
        // Ensure directory exists
        try {
          await Filesystem.mkdir({ path: 'guides_offline', directory: Directory.Data, recursive: true });
        } catch (err) {}

        // Write file asynchronously (Filesystem uses separate native threads for I/O)
        await Filesystem.writeFile({
          path: `guides_offline/guide_${activeUploadId}.data`,
          data: `${mimeType}|||${b64Data}`,
          directory: Directory.Data,
          encoding: Encoding.UTF8
        });
      }

      checkOfflineFiles();
      setToast('Archivo guardado offline');
      setTimeout(() => setToast(null), 3000);
    } catch (err) {
      console.error("Failed to save offline file:", err);
      setToast('Error al guardar el archivo');
      setTimeout(() => setToast(null), 3000);
    }
    setActiveUploadId(null);
    if (fileInputRef.current) fileInputRef.current.value = '';
  };

  const handleAutocomplete = async () => {
    const query = [area, town, range, country]
      .filter(Boolean)
      .join(', ');
    
    if (!query) return;

    setIsSearching(true);
    setSearchStatus('idle');
    
    try {
      const photonLang = ['en', 'de', 'fr', 'it'].includes(language) ? language : 'en';
      let lat, lng;
      
      try {
        // Step 1: Search for the place to get coordinates
        const searchRes = await fetch(`https://photon.komoot.io/api/?q=${encodeURIComponent(query)}&limit=1&lang=${photonLang}`);
        if (!searchRes.ok) throw new Error('Photon API error');
        const searchData = await searchRes.json();
        
        if (searchData && searchData.features && searchData.features.length > 0) {
          const feature = searchData.features[0];
          [lng, lat] = feature.geometry.coordinates;
        } else {
          throw new Error('No results from Photon');
        }
      } catch (e) {
        console.warn("Photon autocomplete failed, trying Nominatim", e);
        const nomRes = await fetch(`https://nominatim.openstreetmap.org/search?format=json&q=${encodeURIComponent(query)}&limit=1&accept-language=${language}`);
        const nomData = await nomRes.json();
        if (nomData && nomData.length > 0) {
          lat = parseFloat(nomData[0].lat);
          lng = parseFloat(nomData[0].lon);
        }
      }
      
      if (lat !== undefined && lng !== undefined) {
        // Step 2: Reverse geocode with Nominatim for better language support
        const reverseRes = await fetch(`https://nominatim.openstreetmap.org/reverse?format=json&lat=${lat}&lon=${lng}&accept-language=${language}`);
        const reverseData = await reverseRes.json();
        
        if (reverseData && reverseData.address) {
          const addr = reverseData.address;
          const townVal = addr.city || addr.town || addr.village || addr.hamlet || addr.suburb || addr.neighbourhood;
          const rangeVal = addr.municipality || addr.county || addr.mountain_range || addr.state_district || addr.state || addr.region;
          
          setCountry(addr.country || country || '');
          setTown(townVal || town || '');
          setRange(rangeVal || range || '');
          setPosition([lat, lng]);
          setSearchStatus('found');
        } else {
          setSearchStatus('not_found');
        }
        setTimeout(() => setSearchStatus('idle'), 3000);
      } else {
        setSearchStatus('not_found');
        setTimeout(() => setSearchStatus('idle'), 3000);
      }
    } catch (error) {
      console.error("Autocomplete failed:", error);
      setSearchStatus('not_found');
    } finally {
      setIsSearching(false);
    }
  };

  const handleDelete = (id: string, itemName: string) => {
    setDeleteConfirm({ id, name: itemName });
  };

  const confirmDelete = async () => {
    if (!user) return;
    if (!deleteConfirm) return;
    const targetId = deleteConfirm.id;
    const targetName = deleteConfirm.name;

    // Immediately close UI modals and popups
    setDeleteConfirm(null);
    mapInstance?.closePopup();
    triggerImpact('heavy');

    // 1. Immediately update UI state and localStorage (Optimistic UI)
    const updated = links.filter(link => link.id !== targetId);
    setLinks(updated);
    localStorage.setItem(`cached_guides_${user.uid}`, JSON.stringify(updated));

    try {
      // Opt-in sync delete
      const webhookUrl = localStorage.getItem('googleSheetsWebhookUrl');
      const isOnline = navigator.onLine;

      if (!isOnline) {
        enqueueActivity(user.uid, 'delete', targetId, { dataType: 'guide' }, null, false, false).catch(() => {});
      } else if (webhookUrl) {
        syncToGoogleSheets(webhookUrl, { id: targetId, action: 'delete', dataType: 'guide' })
          .then(res => {
            if (!res.success) {
              console.warn("Failed to delete guide from sheets:", res.error);
              enqueueActivity(user.uid, 'delete', targetId, { dataType: 'guide' }, null, true, false).catch(() => {});
            }
          })
          .catch(e => {
            console.warn("Failed to delete guide from sheets:", e);
            enqueueActivity(user.uid, 'delete', targetId, { dataType: 'guide' }, null, true, false).catch(() => {});
          });
      }

      // Delete local offline guide if it exists
      if (offlineFiles[targetId]) {
        try {
          if (Capacitor.isNativePlatform()) {
            await Filesystem.deleteFile({
              path: `guides_offline/guide_${targetId}.data`,
              directory: Directory.Data
            });
          } else {
            await deleteWebOfflineFile(targetId);
          }
        } catch (e) {
          console.warn("Could not delete local file for deleted guide:", e);
        }
      }

      sessionStorage.setItem('is-deleting-db', 'true');
      setTimeout(() => {
        sessionStorage.removeItem('is-deleting-db');
      }, 5000);

      // Try Firestore delete
      try {
        await deleteDoc(doc(db, 'guides', targetId));
      } catch (firestoreErr) {
        console.warn("Firestore delete deferred or failed:", firestoreErr);
        // If firestore delete failed directly, enqueue it to be processed later by the queue
        await enqueueActivity(user.uid, 'delete', targetId, { dataType: 'guide' }, null, false, false);
      }

      checkOfflineFiles();
      setToast(`${targetName} ${t('guideDeleted')}`);
      setTimeout(() => setToast(null), 3000);
    } catch (error) {
      console.error("Error deleting guide link: ", error);
      checkFirestoreQuotaError(error);
    }
  };

  // Filter logic
  const allGuideTypes = useMemo(() => {
    const raw = links.map(l => l.type || 'Escalada').filter(Boolean);
    return Array.from(new Set(raw));
  }, [links]);

  const filteredLinks = useMemo(() => {
    return links.filter(link => {
      if (filterCountry && normalizeSearchString(link.country) !== normalizeSearchString(filterCountry)) return false;
      if (filterRange && normalizeSearchString(link.range) !== normalizeSearchString(filterRange)) return false;
      if (filterTown && normalizeSearchString(link.town) !== normalizeSearchString(filterTown)) return false;
      if (filterType !== 'All' && normalizeSearchString(link.type || '') !== normalizeSearchString(filterType)) return false;
      if (filterOfflineOnly && !offlineFiles[link.id]) return false;
      
      if (searchQuery.trim()) {
        const query = searchQuery.trim();
        const matchesName = fuzzyMatch(link.name, query);
        const matchesArea = fuzzyMatch(link.area, query);
        const matchesRange = fuzzyMatch(link.range, query);
        const matchesTown = fuzzyMatch(link.town, query);
        const matchesCountry = fuzzyMatch(link.country, query);
        const matchesType = fuzzyMatch(link.type, query);
        
        if (!matchesName && !matchesArea && !matchesRange && !matchesTown && !matchesCountry && !matchesType) {
          return false;
        }
      }
      return true;
    });
  }, [links, filterCountry, filterRange, filterTown, filterType, filterOfflineOnly, offlineFiles, searchQuery]);

  // Unique values for filters
  const countries = useMemo(() => Array.from(new Set(links.map(l => l.country).filter(Boolean))), [links]);
  const ranges = useMemo(() => Array.from(new Set(links.filter(l => !filterCountry || l.country === filterCountry).map(l => l.range).filter(Boolean))), [links, filterCountry]);
  const towns = useMemo(() => Array.from(new Set(links.filter(l => (!filterCountry || l.country === filterCountry) && (!filterRange || l.range === filterRange)).map(l => l.town).filter(Boolean))), [links, filterCountry, filterRange]);

  const groupedLinks = useMemo(() => {
    const normGroups: Record<string, { display: string; links: GuideLink[] }> = {};
    
    filteredLinks.forEach(link => {
      // Normalize each path component to ignore accents, uppercase/lowercase, and whitespace differences
      const partsNorm = [
        normalizeSearchString(link.country),
        normalizeSearchString(link.range),
        normalizeSearchString(link.town),
        normalizeSearchString(link.area || t('general'))
      ].filter(Boolean);
      
      const normKey = partsNorm.join('|');
      
      if (!normGroups[normKey]) {
        // Construct display name using original case from this first link
        const displayParts = [
          link.country,
          link.range,
          link.town,
          link.area || t('general')
        ].filter(Boolean);
        const display = displayParts.join(' > ');
        
        normGroups[normKey] = {
          display,
          links: []
        };
      }
      
      normGroups[normKey].links.push(link);
    });
    
    // Convert to a record with display name as the key
    const result: Record<string, GuideLink[]> = {};
    Object.values(normGroups).forEach(g => {
      result[g.display] = g.links;
    });
    return result;
  }, [filteredLinks, t]);

  const groupedMapLinks = useMemo(() => {
    const groups: Record<string, GuideLink[]> = {};
    filteredLinks.forEach(link => {
      if (link.lat && link.lng) {
        const key = `${link.lat.toFixed(4)},${link.lng.toFixed(4)}`; 
        if (!groups[key]) groups[key] = [];
        groups[key].push(link);
      }
    });
    return Object.values(groups);
  }, [filteredLinks]);

  const getTranslatedType = (typeKey: string) => {
    const map: Record<string, string> = {
      'Escalada': 'guideTypeClimbing',
      'Deportiva': 'guideTypeClimbing',
      'Alpinismo': 'guideTypeAlpine',
      'Esquí de Travesía': 'guideTypeSki',
      'Esquí de travesía': 'guideTypeSki',
      'Bloque': 'guideTypeBouldering',
      'Otros': 'guideTypeOther',
      'climbing': 'guideTypeClimbing',
      'alpine': 'guideTypeAlpine',
      'ski': 'guideTypeSki',
      'bouldering': 'guideTypeBouldering',
      'other': 'guideTypeOther',
      'clasica': 'clasica',
      'Clásica': 'clasica',
      'multilargo': 'multilargo',
      'Multilargo': 'multilargo',
      'hielo': 'hielo',
      'Hielo': 'hielo',
      'mixto': 'mixto',
      'Mixto': 'mixto'
    };
    const key = map[typeKey] || typeKey;
    // @ts-ignore
    return t(key) || typeKey;
  };

  return (
    <motion.div 
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      className={`catalog-library flex flex-col ${viewMode === 'map' ? 'catalog-library-map' : ''}`}
    >
      <div className="catalog-header shrink-0">
        <header className="mobile-page-heading catalog-page-heading">
          <h1 className="screen-title text-on-surface">{language === 'es' ? 'Biblioteca' : language === 'fr' ? 'Bibliothèque' : 'Library'}</h1>
          <button
            type="button"
            className="catalog-primary"
            onClick={() => { triggerImpact('light'); resetForm(); setShowAddModal(true); }}
          >
            <span className="material-symbols-outlined" aria-hidden="true">add</span>
            {language === 'es' ? 'Añadir' : language === 'fr' ? 'Ajouter' : 'Add'}
          </button>
        </header>
        <div className="catalog-tabs catalog-view-tabs">
            <button type="button" aria-pressed={viewMode === 'list'} onClick={() => { triggerSelection(); setViewMode('list'); }}>{t('listView')}</button>
            <button type="button" aria-pressed={viewMode === 'map'} onClick={() => { triggerSelection(); setViewMode('map'); }}>{t('mapView')}</button>
        </div>
        <div className="catalog-search">
          <span className="material-symbols-outlined" aria-hidden="true">search</span>
          <input
            type="search"
            aria-label={t('searchGuidesPlaceholder')}
            placeholder={language === 'es' ? 'Buscar guías…' : language === 'fr' ? 'Rechercher des guides…' : 'Search guides…'}
            value={searchQuery}
            onChange={e => setSearchQuery(e.target.value)}
          />
          {searchQuery && <button type="button" className="catalog-icon-button catalog-clear-search" onClick={() => setSearchQuery('')}
            aria-label={language === 'es' ? 'Borrar búsqueda' : language === 'fr' ? 'Effacer la recherche' : 'Clear search'}>
            <span className="material-symbols-outlined" aria-hidden="true">close</span>
          </button>}
        </div>

        <details className="catalog-filter">
          <summary>
            <span className="material-symbols-outlined" aria-hidden="true">tune</span>
            <span>{language === 'es' ? 'Filtros' : language === 'fr' ? 'Filtres' : 'Filters'}</span>
            {(filterType !== 'All' || filterOfflineOnly || filterCountry || filterRange || filterTown) && <span className="catalog-filter-state">{language === 'es' ? 'Activos' : language === 'fr' ? 'Actifs' : 'Active'}</span>}
            <span className="material-symbols-outlined catalog-chevron" aria-hidden="true">expand_more</span>
          </summary>
          <div className="catalog-filter-fields">
            <label>
              {language === 'es' ? 'Modalidad' : language === 'fr' ? 'Discipline' : 'Activity type'}
              <select value={filterType} onChange={e => { triggerSelection(); setFilterType(e.target.value); }}>
                <option value="All">{t('all')}</option>
                {allGuideTypes.map(type => <option key={type} value={type}>{getTranslatedType(type)}</option>)}
              </select>
            </label>
            {viewMode === 'list' && <>
              <label>
                {language === 'es' ? 'País' : language === 'fr' ? 'Pays' : 'Country'}
                <select value={filterCountry} onChange={e => { setFilterCountry(e.target.value); setFilterRange(''); setFilterTown(''); }}>
                  <option value="">{t('allCountriesFilter')}</option>
                  {countries.map(country => <option key={country} value={country}>{country}</option>)}
                </select>
              </label>
              <label>
                {language === 'es' ? 'Región' : language === 'fr' ? 'Région' : 'Region'}
                <select value={filterRange} onChange={e => { setFilterRange(e.target.value); setFilterTown(''); }} disabled={!filterCountry && ranges.length === 0}>
                  <option value="">{t('allRegionsFilter')}</option>
                  {ranges.map(range => <option key={range} value={range}>{range}</option>)}
                </select>
              </label>
              <label>
                {language === 'es' ? 'Población' : language === 'fr' ? 'Ville' : 'Town'}
                <select value={filterTown} onChange={e => setFilterTown(e.target.value)} disabled={!filterRange && towns.length === 0}>
                  <option value="">{t('allTownsFilter')}</option>
                  {towns.map(town => <option key={town} value={town}>{town}</option>)}
                </select>
              </label>
            </>}
            <label className="catalog-checkbox">
              <input type="checkbox" checked={filterOfflineOnly} onChange={e => { triggerSelection(); setFilterOfflineOnly(e.target.checked); }} />
              {language === 'es' ? 'Disponibles sin conexión' : language === 'fr' ? 'Disponibles hors ligne' : 'Available offline'}
            </label>
          </div>
        </details>
        <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
          <p className="catalog-count tabular-nums" aria-live="polite">{filteredLinks.length} {language === 'en' ? (filteredLinks.length === 1 ? 'guide' : 'guides') : (filteredLinks.length === 1 ? (language === 'fr' ? 'guide' : 'guía') : (language === 'fr' ? 'guides' : 'guías'))}</p>
          {(filterType !== 'All' || filterOfflineOnly || filterCountry || filterRange || filterTown || searchQuery.trim() !== '') && (
            <button
              type="button"
              onClick={() => {
                triggerSelection();
                setSearchQuery('');
                setFilterType('All');
                setFilterOfflineOnly(false);
                setFilterCountry('');
                setFilterRange('');
                setFilterTown('');
              }}
              className="min-h-[36px] px-2.5 py-1 rounded-lg text-xs font-bold text-primary hover:bg-primary/10 inline-flex items-center gap-1 transition-colors"
            >
              <span className="material-symbols-outlined text-[15px]" aria-hidden="true">filter_alt_off</span>
              {language === 'es' ? 'Limpiar filtros' : language === 'fr' ? 'Réinitialiser' : 'Clear filters'}
            </button>
          )}
        </div>
      </div>

      {loading ? (
        <div className="flex justify-center py-12 flex-1">
          <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-primary"></div>
        </div>
      ) : (
        <div className="flex-1 relative flex flex-col">
          {viewMode === 'map' && <MainMapSearch mapInstance={mapInstance} />}
          {viewMode === 'map' ? (
            <div className="alpine-panel flex-1 w-full relative z-0 overflow-hidden min-h-[240px]">
              <MapContainer 
                center={[40.4168, -3.7038]} // Default to Spain
                zoom={5} 
                className="w-full h-full"
              >
                <SharedBaseLayersControl activeLayer={activeLayer} onSelectLayer={setActiveLayer} />
                <MapSetter setMap={setMapInstance} />
                <SharedLocateControl />
                {groupedMapLinks.map((group, idx) => {
                  const first = group[0];
                  return (
                    <Marker key={idx} position={[first.lat!, first.lng!]} icon={dotIcon}>
                      <Popup className="rounded-2xl max-h-64 overflow-y-auto">
                        <div className="p-1 space-y-3">
                          <h3 className="font-black text-xs text-on-surface-variant uppercase tracking-wider border-b border-outline-variant/20 pb-1 mb-2">
                            {first.area || first.town} {first.range ? `(${first.range})` : ''}
                          </h3>
                          {group.map(link => {
                            const typeColor = getTypeColors(link.type);
                            return (
                              <div key={link.id} className="bg-surface-container-lowest rounded-xl p-2 border border-outline-variant/10">
                                <span className={`text-[9px] font-bold uppercase tracking-wider ${typeColor.bg} px-2 py-0.5 rounded-full mb-1 inline-flex items-center gap-1 border`}>
                                  <ActivityIcon type={link.type} size="14px" />
                                  {getTranslatedType(link.type)}
                                </span>
                                <h4 className="font-bold text-primary text-sm mb-1">{link.name}</h4>
                                <div className="flex gap-2 mt-2">
                                  <button 
                                    onClick={(e) => handleOpenDoc(link, e)}
                                    className="bg-primary text-on-primary text-xs font-bold min-h-[40px] px-3 py-1.5 rounded-lg inline-flex items-center justify-center gap-1 flex-1"
                                  >
                                    {offlineFiles[link.id] ? <span className="material-symbols-outlined text-[14px]">offline_pin</span> : null}
                                    {t('openLink')}
                                  </button>
                                  <button 
                                    onClick={(e) => triggerOfflineUpload(link.id, e)}
                                    className="bg-surface-container-high text-primary text-xs font-bold min-h-[40px] px-3 py-1.5 rounded-lg inline-flex items-center justify-center min-w-[40px]"
                                    title={offlineFiles[link.id] ? "Actualizar archivo offline" : "Cargar archivo offline"}
                                  >
                                    <span className="material-symbols-outlined text-[16px]">{offlineFiles[link.id] ? 'offline_pin' : 'upload_file'}</span>
                                  </button>
                                </div>
                              </div>
                            );
                          })}
                        </div>
                      </Popup>
                    </Marker>
                  );
                })}
              </MapContainer>
            </div>
          ) : (
            <div className="pb-4">
              {filteredLinks.length === 0 ? (() => {
                const hasGuides = links.length > 0;
                const hasFilters = Boolean(searchQuery || filterCountry || filterRange || filterTown || filterType !== 'All' || filterOfflineOnly);
                return (
                  <div className="bg-surface-container-lowest rounded-3xl p-8 text-center border border-outline-variant/20 flex flex-col items-center justify-center">
                    <div className="w-14 h-14 rounded-2xl bg-surface-container-low border border-outline-variant/15 flex items-center justify-center text-on-surface-variant/60 mb-3">
                      <span className="material-symbols-outlined text-2xl">
                        {hasGuides ? 'search_off' : 'menu_book'}
                      </span>
                    </div>
                    <p className="text-on-surface font-bold text-sm">{t('noGuides')}</p>
                    <p className="text-xs text-on-surface-variant/80 mt-1 max-w-xs leading-relaxed">
                      {hasGuides
                        ? (language === 'es' ? 'Ninguna guía coincide con los filtros actuales.' : language === 'fr' ? 'Aucun topo ne correspond aux filtres actuels.' : 'No guides match your current filters.')
                        : (language === 'es' ? 'Guarda enlaces o archivos PDF offline de reseñas y croquis para consultarlos en montaña.' : language === 'fr' ? 'Enregistrez vos liens ou PDF hors-ligne de topos pour y accéder en montagne.' : 'Save links or offline PDF topos so they are always available in the mountains.')}
                    </p>
                    <div className="mt-4">
                      {hasGuides && hasFilters ? (
                        <button
                          type="button"
                          onClick={() => {
                            triggerImpact('light');
                            setSearchQuery('');
                            setFilterCountry('');
                            setFilterRange('');
                            setFilterTown('');
                            setFilterType('All');
                            setFilterOfflineOnly(false);
                          }}
                          className="px-4 py-2.5 bg-surface-container-high hover:bg-surface-container-highest text-primary font-bold text-xs rounded-xl transition-colors flex items-center gap-1.5 cursor-pointer"
                        >
                          <span className="material-symbols-outlined text-base">filter_alt_off</span>
                          <span>{t('clearFilters') || (language === 'es' ? 'Limpiar filtros' : 'Clear filters')}</span>
                        </button>
                      ) : (
                        <button
                          type="button"
                          onClick={() => {
                            triggerImpact('light');
                            resetForm();
                            setShowAddModal(true);
                          }}
                          className="px-4 py-2.5 bg-primary text-on-primary font-bold text-xs rounded-xl hover:brightness-105 active:scale-[0.98] transition-all flex items-center gap-1.5 cursor-pointer"
                        >
                          <span className="material-symbols-outlined text-base">add</span>
                          <span>{t('addGuide') || (language === 'es' ? 'Añadir guía' : 'Add guide')}</span>
                        </button>
                      )}
                    </div>
                  </div>
                );
              })() : (
                <div className="catalog-groups">
                  {Object.entries(groupedLinks).map(([groupName, groupLinks]: [string, GuideLink[]]) => (
                    <section key={groupName}>
                      <h3 className="catalog-group-title">{groupName}</h3>
                      <ul className="catalog-list">
                        {groupLinks.map(link => {
                          const isOffline = !!offlineFiles[link.id];
                          const actionsOpen = expandedGuideId === link.id;
                          const crumbs = [link.country, link.range, link.town, link.area].filter(Boolean);
                          return (
                            <li key={link.id} className="catalog-guide">
                              <button type="button" className="catalog-guide-open" onClick={e => handleOpenDoc(link, e)}>
                                <span className="catalog-item-icon" aria-hidden="true"><ActivityIcon type={link.type} size="20px" /></span>
                                <span className="catalog-item-copy">
                                  <strong>{link.name}</strong>
                                  <span>{[getTranslatedType(link.type), ...crumbs].filter(Boolean).join(' · ')}</span>
                                  {isOffline && <span className="catalog-offline">{t('localFile', 'Offline')}</span>}
                                </span>
                              </button>
                              <button type="button" className="catalog-icon-button" aria-expanded={actionsOpen}
                                aria-label={(language === 'es' ? 'Acciones de ' : language === 'fr' ? 'Actions pour ' : 'Actions for ') + link.name}
                                onClick={() => setExpandedGuideId(actionsOpen ? null : link.id)}>
                                <span className="material-symbols-outlined" aria-hidden="true">more_horiz</span>
                              </button>
                              {actionsOpen && <div className="catalog-action-list">
                                  {link.url && <button type="button" onClick={() => {
                                    triggerSelection();
                                    if (navigator.clipboard) {
                                      navigator.clipboard.writeText(link.url);
                                      setToast(language === 'es' ? 'Enlace copiado al portapapeles' : language === 'fr' ? 'Lien copié' : 'Link copied to clipboard');
                                      setTimeout(() => setToast(null), 2500);
                                    }
                                  }}>{language === 'es' ? 'Copiar enlace' : language === 'fr' ? 'Copier le lien' : 'Copy link'}</button>}
                                  <button type="button" onClick={e => triggerOfflineUpload(link.id, e)}>
                                    {isOffline
                                      ? (language === 'es' ? 'Actualizar archivo sin conexión' : language === 'fr' ? 'Actualiser le fichier hors ligne' : 'Update offline file')
                                      : (language === 'es' ? 'Cargar archivo sin conexión' : language === 'fr' ? 'Ajouter un fichier hors ligne' : 'Upload offline file')}
                                  </button>
                                  <button type="button" onClick={() => openEditModal(link)}>{t('edit')}</button>
                                  <button type="button" className="text-error" onClick={() => handleDelete(link.id, link.name)}>{t('delete')}</button>
                              </div>}
                            </li>
                          );
                        })}
                      </ul>
                    </section>
                  ))}
                </div>
              )}
              {hasMore && !loading && (
                <div className="flex justify-center mt-6">
                  <button 
                    onClick={() => fetchGuides(true)}
                    disabled={loadingMore}
                    className="flex items-center gap-2 bg-surface-container-high text-primary font-bold px-6 py-3 rounded-full hover:opacity-90 disabled:opacity-50"
                  >
                    {loadingMore ? (
                      <><span className="material-symbols-outlined animate-spin">rotate_right</span> Cargas...</>
                    ) : (
                       <>{t('loadMore', 'Cargar más')}</>
                    )}
                  </button>
                </div>
              )}
            </div>
          )}
        </div>
      )}

      {/* Add Modal */}
      <AnimatePresence>
        {toast && (
          <motion.div 
            initial={{ opacity: 0, y: 50 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: 50 }}
            className="fixed bottom-[calc(1.5rem+env(safe-area-inset-bottom,0px))] left-1/2 -translate-x-1/2 bg-surface-container-highest text-on-surface px-6 py-3 rounded-full shadow-lg z-[200] font-bold text-sm max-w-[90vw]"
          >
            {toast}
          </motion.div>
        )}
        {showAddModal && (
          <div className="fixed inset-0 z-[150] flex items-end sm:items-center justify-center sm:p-4 bg-black/55 animate-in fade-in duration-150">
            <motion.div 
              initial={{ opacity: 0, y: 100 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: 100 }}
              className="catalog-sheet w-full max-w-md overflow-y-auto"
            >
              <div className="catalog-sheet-head">
                <h3 className="text-xl font-extrabold text-on-surface">{editingId ? t('editGuide') : t('addGuide')}</h3>
                <button onClick={() => { setShowAddModal(false); resetForm(); }} aria-label="Cerrar" className="catalog-icon-button shrink-0">
                  <span className="material-symbols-outlined text-[20px] leading-none">close</span>
                </button>
              </div>

              <form onSubmit={handleAddLink} className="space-y-4">
                <div>
                  <label htmlFor="catalog-guide-name">{t('guideName')}</label>
                  <input
                    id="catalog-guide-name"
                    required
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder={t('guideNamePlaceholder')}
                    className="w-full bg-surface-container-low border-none rounded-xl px-4 py-3 text-sm font-bold text-on-surface focus:ring-2 focus:ring-primary/20"
                  />
                </div>

                <div>
                  <label className="text-[10px] uppercase tracking-[0.15em] font-extrabold text-on-surface-variant/70 ml-1">{t('guideType')}</label>
                  <select 
                    value={type}
                    onChange={(e) => setType(e.target.value)}
                    className="w-full bg-surface-container-low border-none rounded-xl px-4 py-3 text-sm font-bold text-on-surface focus:ring-2 focus:ring-primary/20"
                  >
                    <option value="climbing">{t('guideTypeClimbing')}</option>
                    <option value="alpine">{t('guideTypeAlpine')}</option>
                    <option value="ski">{t('guideTypeSki')}</option>
                    <option value="bouldering">{t('guideTypeBouldering')}</option>
                    <option value="other">{t('guideTypeOther')}</option>
                  </select>
                </div>

                <div>
                  <div className="flex items-center justify-between h-5 ml-1 mb-1">
                    <label className="text-[10px] uppercase tracking-[0.15em] font-extrabold text-on-surface-variant/70">{t('areaLabel')}</label>
                    <button 
                      type="button"
                      onClick={handleAutocomplete}
                      disabled={isSearching || !area}
                      className="text-[10px] font-bold text-primary flex items-center gap-1 hover:underline disabled:opacity-50"
                    >
                      <span className={`material-symbols-outlined text-xs ${isSearching ? 'animate-spin' : ''}`}>
                        {searchStatus === 'found' ? 'check_circle' : searchStatus === 'not_found' ? 'error' : 'magic_button'}
                      </span>
                      {isSearching ? t('searching') : t('searchLocation')}
                    </button>
                  </div>
                  <input 
                    value={area}
                    onChange={(e) => setArea(e.target.value)}
                    placeholder={t('areaPlaceholder')}
                    className="w-full bg-surface-container-low border-none rounded-xl px-4 py-3 text-sm font-bold text-on-surface focus:ring-2 focus:ring-primary/20"
                  />
                </div>

                <div className="grid grid-cols-2 gap-4">
                  <div>
                    <label className="text-[10px] uppercase tracking-[0.15em] font-extrabold text-on-surface-variant/70 ml-1">{t('town') || 'Pueblo'}</label>
                    <input 
                      value={town}
                      onChange={(e) => setTown(e.target.value)}
                      placeholder={t('townPlaceholder') || 'Ej. Benasque'}
                      className="w-full bg-surface-container-low border-none rounded-xl px-4 py-3 text-sm font-bold text-on-surface focus:ring-2 focus:ring-primary/20"
                    />
                  </div>
                  <div>
                    <label className="text-[10px] uppercase tracking-[0.15em] font-extrabold text-on-surface-variant/70 ml-1">{t('range')}</label>
                    <input 
                      value={range}
                      onChange={(e) => setRange(e.target.value)}
                      placeholder={t('rangePlaceholder') || 'Ej. Pirineos'}
                      className="w-full bg-surface-container-low border-none rounded-xl px-4 py-3 text-sm font-bold text-on-surface focus:ring-2 focus:ring-primary/20"
                    />
                  </div>
                </div>

                <div>
                  <label className="text-[10px] uppercase tracking-[0.15em] font-extrabold text-on-surface-variant/70 ml-1">{t('country')}</label>
                  <input 
                    value={country}
                    onChange={(e) => setCountry(e.target.value)}
                    placeholder={t('guideCountryPlaceholder')}
                    className="w-full bg-surface-container-low border-none rounded-xl px-4 py-3 text-sm font-bold text-on-surface focus:ring-2 focus:ring-primary/20"
                  />
                </div>

                <div>
                  <label className="text-[10px] uppercase tracking-[0.15em] font-extrabold text-on-surface-variant/70 ml-1">{t('guideUrl')}</label>
                  <input 
                    type="url"
                    required
                    value={url}
                    onChange={(e) => setUrl(e.target.value)}
                    placeholder={t('guideUrlPlaceholder')}
                    className="w-full bg-surface-container-low border-none rounded-xl px-4 py-3 text-sm font-bold text-on-surface focus:ring-2 focus:ring-primary/20"
                  />
                </div>

                <div>
                  <label className="text-[10px] uppercase tracking-[0.15em] font-extrabold text-on-surface-variant/70 ml-1 mb-1 block">{t('mapLocationOptional')}</label>
                  <div className="flex gap-2 mb-2">
                    <input 
                      id="modal-map-search"
                      placeholder={t('searchPlacePlaceholder')}
                      className="flex-1 bg-surface-container-low border-none rounded-xl px-4 py-2 text-xs font-bold text-on-surface focus:ring-2 focus:ring-primary/20"
                      onKeyDown={async (e) => {
                        if (e.key === 'Enter') {
                          e.preventDefault();
                          const q = (e.target as HTMLInputElement).value;
                          if (!q) return;
                          try {
                            const res = await fetch(`https://nominatim.openstreetmap.org/search?format=json&q=${encodeURIComponent(q)}&limit=1`);
                            const data = await res.json();
                            if (data && data.length > 0) {
                              setPosition([parseFloat(data[0].lat), parseFloat(data[0].lon)]);
                            }
                          } catch (err) {
                            console.error(err);
                          }
                        }
                      }}
                    />
                  </div>
                  <div className="h-48 rounded-xl overflow-hidden relative z-0 border border-outline-variant/20">
                    <MapContainer 
                      center={position || [40.4168, -3.7038]} 
                      zoom={position ? 10 : 4} 
                      className="w-full h-full"
                    >
                      <TileLayer
                        url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
                      />
                      <MapUpdater position={position} />
                      <LocationPicker position={position} setPosition={setPosition} />
                    </MapContainer>
                  </div>
                </div>

                <button 
                  type="submit"
                  className="w-full bg-primary text-on-primary font-bold py-3 rounded-xl mt-6 active:scale-[0.98] transition-transform"
                >
                  {editingId ? t('saveChanges') : t('saveGuide')}
                </button>
              </form>
            </motion.div>
          </div>
        )}

        {deleteConfirm && (
          <div className="fixed inset-0 z-[200] flex items-center justify-center p-4 bg-black/55 animate-in fade-in duration-150">
            <motion.div 
              initial={{ opacity: 0, scale: 0.9 }}
              animate={{ opacity: 1, scale: 1 }}
              className="bg-surface-container-lowest w-full max-w-sm rounded-3xl p-5 shadow-2xl border border-outline-variant/10 text-center"
            >
              <div className="w-16 h-16 bg-error/10 text-error rounded-full flex items-center justify-center mx-auto mb-4">
                <span className="material-symbols-outlined text-3xl">delete_forever</span>
              </div>
              <h3 className="text-xl font-black text-on-surface mb-2">{t('deleteGuideTitle')}</h3>
              <p className="text-on-surface-variant text-sm mb-6">
                {t('deleteConfirmPrefix')} <strong>{deleteConfirm.name}</strong>. {t('deleteConfirmSuffix')}
              </p>
              <div className="flex gap-3">
                <button 
                  onClick={() => setDeleteConfirm(null)}
                  className="flex-1 bg-surface-container-highest text-on-surface font-bold py-3 rounded-xl active:scale-[0.98] transition-transform"
                >
                  {t('cancel')}
                </button>
                <button 
                  onClick={confirmDelete}
                  className="flex-1 bg-error text-on-error font-bold py-3 rounded-xl active:scale-[0.98] transition-transform"
                >
                  {t('delete')}
                </button>
              </div>
            </motion.div>
          </div>
        )}

        {selectedOpenOption && (
          <div className="fixed inset-0 z-[205] flex items-end sm:items-center justify-center sm:p-4 bg-black/55 animate-in fade-in duration-150">
            <motion.div 
              initial={{ opacity: 0, scale: 0.9, y: 50 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.9, y: 50 }}
              className="catalog-sheet w-full max-w-sm overflow-y-auto"
            >
              <div className="catalog-sheet-head">
                <div className="w-10 h-10 rounded-full bg-primary/10 text-primary flex items-center justify-center shrink-0">
                  <span className="material-symbols-outlined">library_books</span>
                </div>
                <h3 className="text-lg font-extrabold text-on-surface flex-1 text-start break-words min-w-0">
                  {selectedOpenOption.name}
                </h3>
                <button 
                  onClick={() => setSelectedOpenOption(null)} 
                  aria-label="Cerrar"
                  className="w-10 h-10 rounded-full bg-surface-container-high/80 hover:bg-surface-container-highest text-on-surface-variant hover:text-on-surface flex items-center justify-center transition-colors active:scale-95 shrink-0 cursor-pointer"
                >
                  <span className="material-symbols-outlined text-[20px] leading-none">close</span>
                </button>
              </div>
              
              <p className="text-on-surface-variant text-xs text-left mb-6 leading-relaxed">
                {language === 'es' ? 'Esta guía está guardada en el dispositivo. ¿Cómo prefieres verla?' : 
                 language === 'fr' ? 'Ce guide est enregistré sur l\'appareil. Comment préférez-vous le visionner?' :
                 'This guide is saved on your device. How would you like to view it?'}
              </p>

              <div className="space-y-2.5">
                <button 
                  onClick={() => {
                    const opt = selectedOpenOption;
                    setSelectedOpenOption(null);
                    openOfflineDocDirectly(opt);
                  }}
                  className="w-full flex items-center gap-3 bg-primary text-on-primary font-bold py-3.5 px-4 rounded-2xl active:scale-[0.98] transition-all hover:brightness-105"
                >
                  <span className="material-symbols-outlined">offline_pin</span>
                  <div className="text-left flex-1">
                    <div className="text-sm font-black leading-tight">
                      {language === 'es' ? 'Abrir versión Offline' : 
                       language === 'fr' ? 'Ouvrir version Offline' : 
                       'Open Offline Version'}
                    </div>
                    <div className="text-[10px] opacity-80 font-normal leading-tight">
                      {language === 'es' ? 'Cargar archivo guardado localmente' : 
                       language === 'fr' ? 'Charger le fichier local' : 
                       'Load locally saved file'}
                    </div>
                  </div>
                </button>

                <button 
                  onClick={() => {
                    const opt = selectedOpenOption;
                    setSelectedOpenOption(null);
                    window.open(opt.url, '_blank');
                  }}
                  className="w-full flex items-center gap-3 bg-surface-container border border-outline-variant/30 text-on-surface font-bold py-3.5 px-4 rounded-2xl active:scale-[0.98] transition-all hover:bg-surface-container-high"
                >
                  <span className="material-symbols-outlined">public</span>
                  <div className="text-left flex-1">
                    <div className="text-sm font-black leading-tight">
                      {language === 'es' ? 'Abrir enlace Online' : 
                       language === 'fr' ? 'Ouvrir le lien Online' : 
                       'Open Online Link'}
                    </div>
                    <div className="text-[10px] text-on-surface-variant font-normal leading-tight">
                      {language === 'es' ? 'Acceder al sitio web original' : 
                       language === 'fr' ? 'Accéder au site original' : 
                       'Access original website'}
                    </div>
                  </div>
                </button>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>
      <input 
        type="file" 
        ref={fileInputRef} 
        onChange={handleOfflineFileSelected} 
        className="hidden" 
        accept="application/pdf,image/*,.doc,.docx" 
      />
    </motion.div>
  );
}
