import React, { useState, useEffect, useMemo, useCallback } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { useNavigate } from 'react-router-dom';
import { format } from 'date-fns';
import { collection, query, where, onSnapshot, addDoc, deleteDoc, doc, updateDoc, writeBatch, setDoc, serverTimestamp } from 'firebase/firestore';
import { db } from '../firebase';
import { checkFirestoreQuotaError } from '../utils/firestoreError';
import { uploadToCloudinary, deleteFromCloudinary } from '../utils/cloudinary';
import { useAuth } from '../contexts/AuthContext';
import { useLanguage } from '../contexts/LanguageContext';
import { enqueueActivity, syncOfflineQueue } from '../utils/offlineQueue';
import { syncToGoogleSheets } from '../utils/googleSheetsSync';
import { Camera, CameraResultType, CameraSource } from '@capacitor/camera';
import { Capacitor } from '@capacitor/core';
import { useModalBackHandler } from '../hooks/useModalBackHandler';
import { triggerImpact } from '../utils/haptics';
import { TransformWrapper, TransformComponent } from 'react-zoom-pan-pinch';
import Cropper from 'react-easy-crop';
import { getCroppedImg, compressImage } from '../utils/imageUtils';
import { SafeImage } from '../components/SafeImage';
import { saveOfflineImage, deleteOfflineImage, getOfflineImageSync, getOfflineImage, initOfflineImageStore, resolveDisplayUrl } from '../utils/offlineImageStore';
import { validateBrowserFile, assertNoBase64InDocument } from '../utils/fileValidation';
import {
  DndContext,
  closestCenter,
  KeyboardSensor,
  PointerSensor,
  useSensor,
  useSensors,
  DragEndEvent,
  TouchSensor,
  DragOverlay,
} from '@dnd-kit/core';
import {
  arrayMove,
  SortableContext,
  sortableKeyboardCoordinates,
  rectSortingStrategy,
  useSortable
} from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';

const normalizeStr = (str: string | undefined | null) => {
  if (!str) return '';
  return str.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/\s+/g, ' ').trim();
};

interface GearItem {
  id: string;
  name: string;
  group: string;
  category: string;
  purchaseDate: string;
  lifespanYears: number;
  lengthMeters?: number;
  lengthUnit?: 'm' | 'cm';
  weightGrams?: number;
  imageUrl?: string;
  receiptImageUrl?: string;
  notes?: string;
  isPicked?: boolean;
  status?: 'Owned' | 'Wishlist';
  sortOrder?: number;
  units?: number;
  pickedUnits?: number;
  createdAt?: string;
  updatedAt?: string;
}

const isSlingOrTape = (cat: string = '', nom: string = '') => {
  const text = normalizeStr(`${cat} ${nom}`);
  return ['anillo', 'cinta', 'eslinga', 'dyneema', 'dinema', 'expres', 'sling'].some(kw => text.includes(kw));
};

const isRopeCategory = (cat: string = '', nom: string = '') => {
  const text = normalizeStr(`${cat} ${nom}`);
  if (isSlingOrTape(cat, nom)) return false;
  return ['cuerda', 'cordino'].some(kw => text.includes(kw));
};

const resolveLengthUnit = (item: { lengthUnit?: 'm' | 'cm'; category?: string; name?: string; lengthMeters?: number }): 'm' | 'cm' => {
  if (item.lengthUnit === 'm' || item.lengthUnit === 'cm') return item.lengthUnit;
  if (isSlingOrTape(item.category, item.name)) return 'cm';
  if (isRopeCategory(item.category, item.name)) {
    return (item.lengthMeters ?? 0) > 100 ? 'cm' : 'm';
  }
  return 'cm';
};

const hasAccents = (s: string) => /[\u0300-\u036f]/.test(s.normalize('NFD'));

const normalizeCategoryForSave = (raw: string, existingCategories: string[]): string => {
  const cleaned = raw.trim().replace(/\s+/g, ' ');
  if (!cleaned) return '';
  const targetKey = normalizeStr(cleaned);
  const matches = existingCategories
    .map(c => c.trim().replace(/\s+/g, ' '))
    .filter(c => c && normalizeStr(c) === targetKey);
  if (matches.length > 0) {
    const preferred = matches.find(hasAccents) || matches[0];
    return preferred;
  }
  return cleaned.charAt(0).toUpperCase() + cleaned.slice(1);
};

const getGearExpirationMonths = (purchaseDate: string, lifespanYears: number): number | null => {
  if (lifespanYears === 0) return null;
  const purchase = new Date(purchaseDate || '');
  if (isNaN(purchase.getTime())) return null;
  const expiration = new Date(purchase.getFullYear() + lifespanYears, purchase.getMonth(), purchase.getDate());
  return (expiration.getTime() - Date.now()) / (1000 * 60 * 60 * 24 * 30);
};

const getStatusColor = (purchaseDate: string, lifespanYears: number) => {
  const monthsLeft = getGearExpirationMonths(purchaseDate, lifespanYears);
  if (monthsLeft === null) return 'bg-green-500 text-white';
  if (monthsLeft < 0) return 'bg-yellow-400 text-black'; // Expired (Yellow as requested)
  if (monthsLeft < 12) return 'bg-orange-500 text-white'; // Warning (< 1 year)
  return 'bg-green-500 text-white'; // Good
};

const getStatusText = (purchaseDate: string, lifespanYears: number, t: any) => {
  const monthsLeft = getGearExpirationMonths(purchaseDate, lifespanYears);
  if (monthsLeft === null) return t('noExpiration');
  if (monthsLeft < 0) return t('expired');
  if (monthsLeft < 12) return t('checkSoon');
  return t('goodCondition');
};

interface StaticGearCardProps {
  item: GearItem;
  cachedImage?: string;
  onTogglePicked: () => void;
  onViewPhoto: (url: string) => void;
  onViewInfo: () => void;
  onEdit: () => void;
  t: any;
  isDraggingPreview?: boolean;
  isPackingMode?: boolean;
  onIncrementPicked?: () => void;
  onDecrementPicked?: () => void;
}

const StaticGearCard: React.FC<StaticGearCardProps> = ({
  item,
  cachedImage,
  onTogglePicked,
  onViewPhoto,
  onViewInfo,
  onEdit,
  t,
  isDraggingPreview = false,
  isPackingMode = false,
  onIncrementPicked,
  onDecrementPicked,
}) => {
  const { language } = useLanguage();
  const statusColor = getStatusColor(item.purchaseDate, item.lifespanYears).split(' ')[0];
  const statusText = getStatusText(item.purchaseDate, item.lifespanYears, t);
  const ropeCategory = isRopeCategory(item.category, item.name);
  const resolvedUnit = resolveLengthUnit(item);
  const units = item.units || 1;
  const picked = item.pickedUnits || 0;
  const multipleUnits = units > 1;
  const fullyPacked = isPackingMode && (item.isPicked || (multipleUnits && picked === units)) && (item.units ? picked > 0 : true);
  const partiallyPacked = isPackingMode && multipleUnits && picked > 0 && picked < units;
  const photo = cachedImage || item.imageUrl;
  const photoLabel = language === 'es' ? 'Ver foto' : language === 'fr' ? 'Voir la photo' : 'View photo';
  const detailsLabel = language === 'es' ? 'Ver detalles' : language === 'fr' ? 'Voir les détails' : 'View details';
  const addUnitLabel = language === 'es' ? 'Añadir una unidad' : language === 'fr' ? 'Ajouter une unité' : 'Add one item';
  const removeUnitLabel = language === 'es' ? 'Quitar una unidad' : language === 'fr' ? 'Retirer une unité' : 'Remove one item';
  const metadata = [
    item.category,
    multipleUnits ? '×' + units : '',
    item.weightGrams ? (item.weightGrams >= 1000 ? (item.weightGrams / 1000).toFixed(2) + ' kg' : item.weightGrams + ' g') : '',
    item.lengthMeters ? `${item.lengthMeters} ${resolvedUnit}` : '',
  ].filter(Boolean).join(' · ');

  return (
    <article className={`catalog-gear-row ${isPackingMode ? 'is-packing' : ''} ${fullyPacked ? 'is-packed' : ''} ${isDraggingPreview ? 'alpine-panel' : ''}`}>
      {photo ? (
        <button type="button" className="catalog-gear-photo" onClick={() => onViewPhoto(photo)} aria-label={photoLabel + ': ' + item.name}>
          <SafeImage src={photo} alt="" className="w-full h-full object-cover" docId={item.id} transformations="w_300,h_300,c_fill,q_auto:best,f_auto" showOfflineBadge={false} />
        </button>
      ) : (
        <span className="catalog-gear-photo" aria-hidden="true">
          <span className="material-symbols-outlined">{ropeCategory ? 'all_inclusive' : item.category.toLowerCase().includes('casco') ? 'sports_motorsports' : (item.group === 'Bicicleta' || item.category.toLowerCase().includes('bici')) ? 'pedal_bike' : 'hardware'}</span>
        </span>
      )}
      <button type="button" className="catalog-item-copy catalog-gear-open" onClick={isPackingMode ? onTogglePicked : onViewInfo} aria-pressed={isPackingMode ? fullyPacked : undefined}>
        <strong>{item.name}</strong>
        {metadata && <span>{metadata}</span>}
        {item.imageUrl?.startsWith('offline-pending') && <span className="catalog-gear-local">{t('local', 'Local')}</span>}
        <span className="catalog-gear-state">
          <span aria-hidden="true" className={`catalog-status-dot ${fullyPacked ? 'bg-emerald-500' : partiallyPacked ? 'bg-amber-500' : statusColor}`} />
          {fullyPacked ? (language === 'es' ? 'En la mochila' : language === 'fr' ? 'Dans le sac' : 'Packed') : partiallyPacked ? picked + ' / ' + units : statusText}
        </span>
      </button>
      {isPackingMode ? (
        <button type="button" className="catalog-icon-button" aria-label={detailsLabel + ': ' + item.name} onClick={onViewInfo}>
          <span aria-hidden="true" className="material-symbols-outlined">info</span>
        </button>
      ) : (
        <button type="button" className="catalog-icon-button" aria-label={t('edit') + ': ' + item.name} onClick={onEdit}>
          <span aria-hidden="true" className="material-symbols-outlined">edit</span>
        </button>
      )}
      {isPackingMode && multipleUnits && (
        <div className="catalog-gear-stepper">
          <button type="button" className="catalog-icon-button" aria-label={removeUnitLabel + ': ' + item.name} onClick={onDecrementPicked}>
            <span aria-hidden="true" className="material-symbols-outlined">remove</span>
          </button>
          <span className="tabular-nums" aria-live="polite">{picked} / {units}</span>
          <button type="button" className="catalog-icon-button" aria-label={addUnitLabel + ': ' + item.name} onClick={onIncrementPicked}>
            <span aria-hidden="true" className="material-symbols-outlined">add</span>
          </button>
        </div>
      )}
    </article>
  );
};

const SortableGearCard: React.FC<{ item: GearItem, isPackingMode?: boolean, children: React.ReactNode }> = ({ item, isPackingMode = false, children }) => {
  const {
    attributes,
    listeners,
    setNodeRef,
    transform,
    transition,
    isDragging,
  } = useSortable({ id: item.id, disabled: isPackingMode });

  const style = {
    transform: CSS.Transform.toString(transform),
    transition,
    zIndex: isDragging ? 5 : 1,
    opacity: isDragging ? 0.35 : 1,
  };

  return (
    <div ref={setNodeRef} style={style} className={`relative transition-opacity duration-150 h-full ${isDragging ? 'shadow-inner border border-dashed border-primary/25 bg-surface-container-low rounded-3xl select-none' : ''}`}>
      {/* Drag handle */}
      {!isDragging && !isPackingMode && (
        <div 
          {...attributes} 
          {...listeners} 
          className="catalog-drag cursor-grab active:cursor-grabbing touch-none"
        >
          <span className="material-symbols-outlined text-lg">drag_indicator</span>
        </div>
      )}
      {children}
    </div>
  );
}

function DateInput({ name, value, onChange, min, className, required }: any) {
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

    const parts = formatted.split('/');
    if (parts[0]) {
      const val = parseInt(parts[0], 10);
      if (val < 1 || val > 31) return; // Día inválido
    }
    if (parts[1]) {
      const val = parseInt(parts[1], 10);
      if (val < 1 || val > 12) return; // Mes inválido
    }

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

export default function Gear() {
  const { user } = useAuth();
  const { t, language } = useLanguage();
  const navigate = useNavigate();

  const formatSafeDate = (dateStr: string | null | undefined) => {
    if (!dateStr) return 's/n';
    try {
      const d = new Date(dateStr);
      if (isNaN(d.getTime())) return 's/n';
      return format(d, 'dd/MM/yyyy');
    } catch {
      return 's/n';
    }
  };

  const cloudinaryConfigured = useMemo(() => {
    const cloudName = localStorage.getItem('cloudinaryCloudName')?.trim();
    const uploadPreset = localStorage.getItem('cloudinaryUploadPreset')?.trim();
    return !!(cloudName && uploadPreset);
  }, []);

  const [gear, setGear] = useState<GearItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [activeId, setActiveId] = useState<string | null>(null);
  const [gearImageMap, setGearImageMap] = useState<Record<string, string>>({});
  const [isSyncingPendingPhotos, setIsSyncingPendingPhotos] = useState(false);

  const [pickedState, setPickedState] = useState<Record<string, { isPicked: boolean, pickedUnits: number }>>(() => {
    try {
      const stored = localStorage.getItem('gear_picked_state');
      return stored ? JSON.parse(stored) : {};
    } catch (e) {
      console.error("Failed to parse gear_picked_state from localStorage", e);
      return {};
    }
  });

  useEffect(() => {
    localStorage.setItem('gear_picked_state', JSON.stringify(pickedState));
  }, [pickedState]);

  const displayGear = React.useMemo(() => {
    return gear.map(item => ({
      ...item,
      isPicked: pickedState[item.id]?.isPicked ?? item.isPicked ?? false,
      pickedUnits: pickedState[item.id]?.pickedUnits ?? item.pickedUnits ?? (item.isPicked ? (item.units || 1) : 0)
    }));
  }, [gear, pickedState]);

  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 5 } }),
    useSensor(TouchSensor, { activationConstraint: { delay: 250, tolerance: 5 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates })
  );
  
  // Filter state
  const [search, setSearch] = useState(() => sessionStorage.getItem('gear-search') || '');
  const [selectedGroups, setSelectedGroups] = useState<string[]>(() => {
    const saved = sessionStorage.getItem('gear-selectedGroups');
    return saved ? JSON.parse(saved) : [];
  });
  const [activeTab, setActiveTab] = useState<'Owned' | 'Wishlist'>(() => {
    return (sessionStorage.getItem('gear-activeTab') as 'Owned' | 'Wishlist') || 'Owned';
  });

  useEffect(() => {
    sessionStorage.setItem('gear-search', search);
  }, [search]);
  useEffect(() => {
    sessionStorage.setItem('gear-selectedGroups', JSON.stringify(selectedGroups));
  }, [selectedGroups]);
  useEffect(() => {
    sessionStorage.setItem('gear-activeTab', activeTab);
    setSelectedGroups([]);
    setSelectedCategories([]);
    setSearch('');
  }, [activeTab]);

  // Modal states
  const [showModal, setShowModal] = useState(false);
  const [showPhotoSourceModal, setShowPhotoSourceModal] = useState(false);
  
  const [editingId, setEditingId] = useState<string | null>(null);
  const [viewingItem, setViewingItem] = useState<GearItem | null>(null);
  const [viewingPhoto, setViewingPhoto] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);
  const [deleteConfirm, setDeleteConfirm] = useState<{ id: string, name: string } | null>(null);

  // Cropper states
  const [imageToCrop, setImageToCrop] = useState<string | null>(null);
  const [crop, setCrop] = useState({ x: 0, y: 0 });
  const [zoom, setZoom] = useState(1);
  const [rotation, setRotation] = useState(0);
  const [croppedAreaPixels, setCroppedAreaPixels] = useState<any>(null);
  const [cropAspect, setCropAspect] = useState<number | undefined>(1);

  // Form state
  const [name, setName] = useState('');
  const [group, setGroup] = useState('gearGroupSport');
  const [category, setCategory] = useState('');
  const [purchaseDate, setPurchaseDate] = useState(new Date().toISOString().split('T')[0]);
  const [lifespanYears, setLifespanYears] = useState(10);
  const [lengthMeters, setLengthMeters] = useState<number | ''>('');
  const [lengthUnit, setLengthUnit] = useState<'m' | 'cm'>('cm');
  const [lengthUnitTouched, setLengthUnitTouched] = useState(false);
  const [weightGrams, setWeightGrams] = useState<number | ''>('');
  const [notes, setNotes] = useState('');
  const [imageUrl, setImageUrl] = useState('');
  const [receiptImageUrl, setReceiptImageUrl] = useState('');
  const [activePhotoType, setActivePhotoType] = useState<'item' | 'receipt'>('item');
  const [itemStatus, setItemStatus] = useState<'Owned' | 'Wishlist'>('Owned');
  const [units, setUnits] = useState<number>(1);
  const [statusAuditFilter, setStatusAuditFilter] = useState<'all' | 'expired' | 'warning' | 'good'>('all');

  useEffect(() => {
    if (imageToCrop) {
      if (activePhotoType === 'receipt') {
        setCropAspect(3 / 4);
      } else {
        setCropAspect(1);
      }
    }
  }, [imageToCrop, activePhotoType]);

  // Ensure hardware/gesture back buttons always close open modals instead of navigating away
  useModalBackHandler(viewingPhoto !== null, () => setViewingPhoto(null), { id: 'gear-viewing-photo' });
  useModalBackHandler(showPhotoSourceModal, () => setShowPhotoSourceModal(false), { id: 'gear-photo-source' });
  useModalBackHandler(deleteConfirm !== null, () => setDeleteConfirm(null), { id: 'gear-delete-confirm' });
  useModalBackHandler(showModal, () => setShowModal(false), { id: 'gear-add-edit-modal' });
  useModalBackHandler(viewingItem !== null, () => setViewingItem(null), { id: 'gear-viewing-item' });
  useModalBackHandler(imageToCrop !== null, () => setImageToCrop(null), { id: 'gear-image-crop' });

  useEffect(() => {
    if (!lengthUnitTouched && !editingId) {
      setLengthUnit(resolveLengthUnit({ category, name }));
    }
  }, [category, name, lengthUnitTouched, editingId]);

  useEffect(() => {
    const anyModalOpen = Boolean(imageToCrop || viewingPhoto || showPhotoSourceModal || deleteConfirm || showModal || viewingItem);
    if (!anyModalOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      if (imageToCrop) setImageToCrop(null);
      else if (viewingPhoto) setViewingPhoto(null);
      else if (showPhotoSourceModal) setShowPhotoSourceModal(false);
      else if (deleteConfirm) setDeleteConfirm(null);
      else if (showModal) setShowModal(false);
      else if (viewingItem) setViewingItem(null);
    };
    document.addEventListener('keydown', handleKeyDown);
    return () => document.removeEventListener('keydown', handleKeyDown);
  }, [imageToCrop, viewingPhoto, showPhotoSourceModal, deleteConfirm, showModal, viewingItem]);

  // Category cross-filters
  const [selectedCategories, setSelectedCategories] = useState<string[]>([]);

  // Packing Center & Kits Mode
  const [isPackingMode, setIsPackingMode] = useState<boolean>(() => {
    return localStorage.getItem('isPackingMode') === 'true';
  });
  const [showOnlyPacked, setShowOnlyPacked] = useState<boolean>(false);
  const togglePackingMode = (val: boolean) => {
    setIsPackingMode(val);
    localStorage.setItem('isPackingMode', String(val));
    if (!val) {
      setShowOnlyPacked(false);
    }
  };
  const [newKitName, setNewKitName] = useState<string>('');
  const [packs, setPacks] = useState<any[]>([]);

  const groups = ['gearGroupSport', 'gearGroupTrad', 'gearGroupIce', 'gearGroupSki', 'gearGroupBike', 'gearGroupCamping', 'gearGroupGuides', 'gearGroupOther'];

  const getGroupKey = (groupName: string | undefined | null) => {
    if (!groupName) return 'gearGroupOther';
    const nm = groupName.trim().toLowerCase();
    
    if (nm === 'geargroupsport' || nm === 'sport' || nm.includes('deportiva') || nm === 'sportive') {
      return 'gearGroupSport';
    }
    if (nm === 'geargrouptrad' || nm === 'trad' || nm.includes('clasica') || nm.includes('clásica') || nm.includes('trad/aid')) {
      return 'gearGroupTrad';
    }
    if (nm === 'geargroupice' || nm === 'ice' || nm.includes('hielo') || nm.includes('alpinismo') || nm === 'ice/alpine' || nm === 'glace/alpinisme') {
      return 'gearGroupIce';
    }
    if (nm === 'geargroupski' || nm === 'ski' || nm.includes('esqui') || nm.includes('esquí') || nm === 'skiing') {
      return 'gearGroupSki';
    }
    if (nm === 'geargroupbike' || nm === 'bike' || nm.includes('bicicleta') || nm === 'cycling' || nm === 'vélo' || nm === 'velo') {
      return 'gearGroupBike';
    }
    if (nm === 'geargroupcamping' || nm.includes('camping')) {
      return 'gearGroupCamping';
    }
    if (nm === 'geargroupguides' || nm.includes('guia') || nm.includes('guía') || nm.includes('topo') || nm === 'guidebooks' || nm === 'topos/livres') {
      return 'gearGroupGuides';
    }
    if (nm === 'geargroupother' || nm === 'other' || nm.includes('otro') || nm === 'autre') {
      return 'gearGroupOther';
    }
    
    const map: Record<string, string> = {
      'Escalada deportiva': 'gearGroupSport',
      'Clásica/Artificial': 'gearGroupTrad',
      'Hielo/Alpinismo': 'gearGroupIce',
      'Esquí': 'gearGroupSki',
      'Bicicleta': 'gearGroupBike',
      'Camping': 'gearGroupCamping',
      'Otros': 'gearGroupOther',
      'sport': 'gearGroupSport',
      'trad': 'gearGroupTrad',
      'ice': 'gearGroupIce',
      'ski': 'gearGroupSki',
      'bike': 'gearGroupBike',
      'camping': 'gearGroupCamping',
      'other': 'gearGroupOther'
    };
    return map[groupName] || groupName;
  };

  const getTranslatedGroup = (groupName: string | undefined | null) => {
    const key = getGroupKey(groupName);
    // @ts-ignore
    return t(key) || groupName || '';
  };

  useEffect(() => {
    if (!user) return;

    // Warm up IndexedDB offline image store
    initOfflineImageStore().catch(() => {});

    const q = query(collection(db, 'gear'), where('userId', '==', user.uid));
    const unsubscribe = onSnapshot(q, (snapshot) => {
      const gearData: GearItem[] = [];
      snapshot.forEach((doc) => {
        gearData.push({ id: doc.id, ...doc.data() } as GearItem);
      });
      const sorted = gearData.sort((a, b) => new Date(b.purchaseDate).getTime() - new Date(a.purchaseDate).getTime());
      setGear(sorted);
      setLoading(false);

      // Pre-warm memory cache for pending offline images to render instantly
      sorted.forEach((item) => {
        if (item.imageUrl?.startsWith('offline-pending')) {
          const syncImg = getOfflineImageSync(item.imageUrl) || getOfflineImageSync('offline-pending-gear-img:' + item.id);
          if (syncImg) {
            setGearImageMap((prev) => (prev[item.id] === syncImg ? prev : { ...prev, [item.id]: syncImg }));
          } else {
            getOfflineImage(item.imageUrl).then((base64) => {
              if (base64) {
                setGearImageMap((prev) => ({ ...prev, [item.id]: base64 }));
              } else {
                getOfflineImage('offline-pending-gear-img:' + item.id).then((fallback) => {
                  if (fallback) {
                    setGearImageMap((prev) => ({ ...prev, [item.id]: fallback }));
                  }
                });
              }
            });
          }
        }
      });
    }, (error) => {
      console.error("Error fetching gear subscription:", error);
      checkFirestoreQuotaError(error);
    });

    // Listen on custom style packs
    const qPacks = query(collection(db, 'packs'), where('userId', '==', user.uid));
    const unsubscribePacks = onSnapshot(qPacks, (snapshot) => {
      const packList: any[] = [];
      snapshot.forEach((doc) => {
        packList.push({ id: doc.id, ...doc.data() });
      });
      setPacks(packList);
    }, (error) => {
      console.error("Error fetching custom packs subscription:", error);
      checkFirestoreQuotaError(error);
    });

    return () => {
      unsubscribe();
      unsubscribePacks();
    };
  }, [user]);

  // Upload a single gear item's pending photo to Cloudinary
  const uploadSingleGearPhoto = async (item: GearItem) => {
    if (!item.imageUrl?.startsWith('offline-pending') && !item.receiptImageUrl?.startsWith('offline-pending')) return;
    setIsSyncingPendingPhotos(true);
    try {
      const updatedFields: any = {};
      if (item.imageUrl?.startsWith('offline-pending')) {
        const localBase64 = getOfflineImageSync(item.imageUrl) || 
          await getOfflineImage(item.imageUrl) || 
          await getOfflineImage('offline-pending-gear-img:' + item.id);
        if (localBase64) {
          const cloudUrl = await uploadToCloudinary(localBase64);
          if (cloudUrl) {
            updatedFields.imageUrl = cloudUrl;
            await deleteOfflineImage(item.imageUrl).catch(() => {});
            await deleteOfflineImage('offline-pending-gear-img:' + item.id).catch(() => {});
            setGearImageMap(prev => ({ ...prev, [item.id]: cloudUrl }));
          }
        }
      }
      if (item.receiptImageUrl?.startsWith('offline-pending')) {
        const localBase64 = getOfflineImageSync(item.receiptImageUrl) || 
          await getOfflineImage(item.receiptImageUrl) || 
          await getOfflineImage('offline-pending-gear-receipt:' + item.id);
        if (localBase64) {
          const cloudUrl = await uploadToCloudinary(localBase64);
          if (cloudUrl) {
            updatedFields.receiptImageUrl = cloudUrl;
            await deleteOfflineImage(item.receiptImageUrl).catch(() => {});
            await deleteOfflineImage('offline-pending-gear-receipt:' + item.id).catch(() => {});
          }
        }
      }
      if (Object.keys(updatedFields).length > 0) {
        await updateDoc(doc(db, 'gear', item.id), {
          ...updatedFields,
          updatedAt: serverTimestamp()
        });
        setToast(language === 'es' ? 'Foto subida a la nube con éxito' : 'Photo uploaded to cloud');
        setTimeout(() => setToast(null), 3000);
      }
    } catch (err: any) {
      console.warn("Failed to upload gear photo to Cloudinary:", err);
      setToast(language === 'es' ? 'Error al subir foto. Verifica Cloudinary en Ajustes.' : 'Upload failed. Check Cloudinary in Settings.');
      setTimeout(() => setToast(null), 4000);
    } finally {
      setIsSyncingPendingPhotos(false);
    }
  };

  // Batch upload all pending gear photos
  const uploadAllPendingGearPhotos = async () => {
    const pendingItems = gear.filter((g) =>
      (g.imageUrl && g.imageUrl.startsWith('offline-pending')) ||
      (g.receiptImageUrl && g.receiptImageUrl.startsWith('offline-pending'))
    );
    if (pendingItems.length === 0) return;
    setIsSyncingPendingPhotos(true);
    let successCount = 0;
    try {
      for (const item of pendingItems) {
        const updatedFields: any = {};
        if (item.imageUrl?.startsWith('offline-pending')) {
          const localBase64 = getOfflineImageSync(item.imageUrl) ||
            await getOfflineImage(item.imageUrl) ||
            await getOfflineImage('offline-pending-gear-img:' + item.id);
          if (localBase64) {
            try {
              const cloudUrl = await uploadToCloudinary(localBase64);
              if (cloudUrl) {
                updatedFields.imageUrl = cloudUrl;
                await deleteOfflineImage(item.imageUrl).catch(() => {});
                await deleteOfflineImage('offline-pending-gear-img:' + item.id).catch(() => {});
                setGearImageMap(prev => ({ ...prev, [item.id]: cloudUrl }));
              }
            } catch (e) {
              console.warn(`Could not upload photo for ${item.name}:`, e);
            }
          }
        }
        if (item.receiptImageUrl?.startsWith('offline-pending')) {
          const localBase64 = getOfflineImageSync(item.receiptImageUrl) ||
            await getOfflineImage(item.receiptImageUrl) ||
            await getOfflineImage('offline-pending-gear-receipt:' + item.id);
          if (localBase64) {
            try {
              const cloudUrl = await uploadToCloudinary(localBase64);
              if (cloudUrl) {
                updatedFields.receiptImageUrl = cloudUrl;
                await deleteOfflineImage(item.receiptImageUrl).catch(() => {});
                await deleteOfflineImage('offline-pending-gear-receipt:' + item.id).catch(() => {});
              }
            } catch (e) {
              console.warn(`Could not upload receipt for ${item.name}:`, e);
            }
          }
        }
        if (Object.keys(updatedFields).length > 0) {
          try {
            await updateDoc(doc(db, 'gear', item.id), {
              ...updatedFields,
              updatedAt: serverTimestamp()
            });
            successCount++;
          } catch (updateErr) {
            console.warn(`Failed to update Firestore doc for ${item.id}:`, updateErr);
          }
        }
      }
      if (user) {
        syncOfflineQueue(user.uid, true).catch(() => {});
      }
      if (successCount > 0) {
        setToast(language === 'es' ? `${successCount} fotos subidas a la nube con éxito` : `${successCount} photos uploaded to cloud`);
        setTimeout(() => setToast(null), 3500);
      }
    } finally {
      setIsSyncingPendingPhotos(false);
    }
  };

  // Auto-sync pending gear photos in the background if Cloudinary is configured and device is online
  useEffect(() => {
    if (!user || !navigator.onLine || !cloudinaryConfigured || isSyncingPendingPhotos) return;
    const hasPending = gear.some(g =>
      (g.imageUrl && g.imageUrl.startsWith('offline-pending')) ||
      (g.receiptImageUrl && g.receiptImageUrl.startsWith('offline-pending'))
    );
    if (hasPending) {
      const timer = setTimeout(() => {
        uploadAllPendingGearPhotos().catch(() => {});
      }, 2000);
      return () => clearTimeout(timer);
    }
  }, [gear.length, cloudinaryConfigured]);

  const resetForm = () => {
    setName('');
    setGroup('gearGroupSport');
    setCategory('');
    setPurchaseDate(new Date().toISOString().split('T')[0]);
    setLifespanYears(10);
    setLengthMeters('');
    setLengthUnit('cm');
    setLengthUnitTouched(false);
    setWeightGrams('');
    setNotes('');
    setImageUrl('');
    setReceiptImageUrl('');
    setEditingId(null);
    setItemStatus(activeTab);
    setUnits(1);
  };

  const togglePicked = async (item: GearItem) => {
    if (!user) return;
    try {
      const isMultiValued = item.units && item.units > 1;
      const currentLocal = pickedState[item.id] || { isPicked: item.isPicked ?? false, pickedUnits: item.pickedUnits ?? 0 };
      if (isMultiValued) {
        const targetPacked = (currentLocal.pickedUnits || 0) > 0 ? 0 : item.units!;
        setPickedState(prev => ({
          ...prev,
          [item.id]: { isPicked: targetPacked === item.units, pickedUnits: targetPacked }
        }));
      } else {
        const nextState = !currentLocal.isPicked;
        setPickedState(prev => ({
          ...prev,
          [item.id]: { isPicked: nextState, pickedUnits: nextState ? 1 : 0 }
        }));
      }
    } catch (error) {
      console.error("Error toggling picked state:", error);
    }
  };

  const incrementPicked = async (item: GearItem) => {
    if (!user) return;
    const maxUnits = item.units || 1;
    const currentLocal = pickedState[item.id] || { isPicked: item.isPicked ?? false, pickedUnits: item.pickedUnits ?? 0 };
    const current = currentLocal.pickedUnits || 0;
    if (current >= maxUnits) return;
    try {
      const target = current + 1;
      setPickedState(prev => ({
        ...prev,
        [item.id]: { isPicked: target === maxUnits, pickedUnits: target }
      }));
    } catch (error) {
      console.error("Error incrementing picked state:", error);
    }
  };

  const decrementPicked = async (item: GearItem) => {
    if (!user) return;
    const currentLocal = pickedState[item.id] || { isPicked: item.isPicked ?? false, pickedUnits: item.pickedUnits ?? 0 };
    const current = currentLocal.pickedUnits || 0;
    if (current <= 0) return;
    try {
      const target = current - 1;
      setPickedState(prev => ({
        ...prev,
        [item.id]: { isPicked: false, pickedUnits: target }
      }));
    } catch (error) {
      console.error("Error decrementing picked state:", error);
    }
  };

  const unpackAllVisible = async () => {
    if (!user || filteredGear.length === 0) return;
    try {
      const updates: Record<string, { isPicked: boolean, pickedUnits: number }> = {};
      filteredGear.forEach(item => {
        if (item.status !== 'Wishlist') {
          updates[item.id] = { isPicked: false, pickedUnits: 0 };
        }
      });
      setPickedState(prev => ({ ...prev, ...updates }));
      setToast('💨 Mochila vaciada');
      setTimeout(() => setToast(null), 3000);
    } catch (error) {
      console.error("Error unpacking all visible:", error);
    }
  };

  const saveCustomKit = async () => {
    if (!user || !newKitName.trim()) return;
    try {
      sessionStorage.setItem('user-initiated-write', 'true');
      window.dispatchEvent(new CustomEvent('user-initiated-write'));
      const packedIds = displayGear
        .filter(item => item.status !== 'Wishlist' && (item.pickedUnits || 0) > 0)
        .map(item => item.id);
      
      if (packedIds.length === 0) {
        setToast('⚠️ Selecciona primero algún material para tu mochila');
        setTimeout(() => setToast(null), 3000);
        return;
      }

      await addDoc(collection(db, 'packs'), {
        userId: user.uid,
        name: newKitName.trim(),
        gearIds: packedIds,
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString()
      });
      setNewKitName('');
      setToast('💾 ¡Kit guardado correctamente!');
      setTimeout(() => setToast(null), 3000);
    } catch (error) {
      console.error("Error saving custom pack:", error);
    }
  };

  const applyCustomKit = async (pack: any) => {
    if (!user || displayGear.length === 0) return;
    try {
      const targetIds = pack.gearIds || [];
      const updates: Record<string, { isPicked: boolean, pickedUnits: number }> = {};
      displayGear.forEach(item => {
        if (item.status !== 'Wishlist') {
          const mustPack = targetIds.includes(item.id);
          updates[item.id] = { isPicked: mustPack, pickedUnits: mustPack ? (item.units || 1) : 0 };
        }
      });
      setPickedState(prev => ({ ...prev, ...updates }));
      setToast(`🎒 Creado kit: ${pack.name}`);
      setTimeout(() => setToast(null), 3000);
    } catch (error) {
      console.error("Error loading custom pack:", error);
    }
  };

  const deleteCustomKit = async (packId: string) => {
    if (!user) return;
    try {
      sessionStorage.setItem('is-deleting-db', 'true');
      setTimeout(() => {
        sessionStorage.removeItem('is-deleting-db');
      }, 5000);
      await deleteDoc(doc(db, 'packs', packId));
      setToast('🗑️ Kit eliminado de tu armario');
      setTimeout(() => setToast(null), 3000);
    } catch (error) {
      console.error("Error deleting custom pack:", error);
    }
  };

  const updateCustomKit = async (packId: string, packName: string) => {
    if (!user) return;
    try {
      sessionStorage.setItem('user-initiated-write', 'true');
      window.dispatchEvent(new CustomEvent('user-initiated-write'));
      const packedIds = displayGear
        .filter(item => item.status !== 'Wishlist' && (item.pickedUnits || 0) > 0)
        .map(item => item.id);

      await updateDoc(doc(db, 'packs', packId), {
        gearIds: packedIds,
        updatedAt: new Date().toISOString()
      });
      setToast(`🔄 Kit "${packName}" actualizado con el contenido actual`);
      setTimeout(() => setToast(null), 3000);
    } catch (error) {
      console.error("Error updating pack:", error);
    }
  };

  const openAddModal = () => {
    resetForm();
    setShowModal(true);
  };

  const openEditModal = (item: GearItem) => {
    setName(item.name);
    setGroup(getGroupKey(item.group || 'Escalada deportiva'));
    setCategory(item.category);
    setPurchaseDate(item.purchaseDate);
    setLifespanYears(item.lifespanYears);
    setLengthMeters(item.lengthMeters || '');
    setLengthUnit(resolveLengthUnit(item));
    setLengthUnitTouched(true);
    setWeightGrams(item.weightGrams ?? '');
    setNotes(item.notes || '');
    setImageUrl(item.imageUrl || '');
    setReceiptImageUrl(item.receiptImageUrl || '');
    setItemStatus(item.status || 'Owned');
    setEditingId(item.id);
    setUnits(item.units || 1);
    setShowModal(true);
  };

  const handleSaveGear = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user || !name) return;

    // Capture state immediately so we can close UI before awaiting Firestore/Cloudinary
    const currentName = name;
    const currentEditingId = editingId;
    const currentItemStatus = itemStatus;
    let currentImageUrl = imageUrl;
    let currentReceiptImageUrl = receiptImageUrl;
    const currentGroup = group;
    const currentCategory = normalizeCategoryForSave(category, gear.map(g => g.category || ''));
    const currentNotes = notes;
    const currentPurchaseDate = purchaseDate;
    const currentLifespanYears = lifespanYears;
    const currentLengthMeters = lengthMeters;
    const currentLengthUnit = lengthUnit;
    const currentWeightGrams = weightGrams !== '' ? Number(weightGrams) : null;
    const currentUnits = units;

    // Immediately close UI modals/popups
    setShowModal(false);
    setViewingItem(null);
    resetForm();
    setSearch('');
    setSelectedCategories([]);
    setSelectedGroups([]);
    setActiveTab(currentItemStatus);

    try {
      sessionStorage.setItem('user-initiated-write', 'true');
      window.dispatchEvent(new CustomEvent('user-initiated-write'));
      const isOnline = navigator.onLine;
      const precalculatedDocId = currentEditingId || doc(collection(db, 'gear')).id;

      let pendingOfflineImage: string | undefined = undefined;
      let pendingOfflineReceiptImage: string | undefined = undefined;
      let finalImageUrl = currentImageUrl;
      let finalReceiptImageUrl = currentReceiptImageUrl;

      // Ensure images are compressed before caching or uploading
      if (currentImageUrl && currentImageUrl.startsWith('data:')) {
        try {
          currentImageUrl = await compressImage(currentImageUrl, 2048, 0.90);
          finalImageUrl = currentImageUrl;
        } catch (e) {
          console.warn("Could not compress currentImageUrl:", e);
        }
        // Immediately store in local memory map so UI renders it with zero delay
        setGearImageMap(prev => ({ ...prev, [precalculatedDocId]: currentImageUrl }));
      }
      if (currentReceiptImageUrl && currentReceiptImageUrl.startsWith('data:')) {
        try {
          currentReceiptImageUrl = await compressImage(currentReceiptImageUrl, 2048, 0.90);
          finalReceiptImageUrl = currentReceiptImageUrl;
        } catch (e) {
          console.warn("Could not compress currentReceiptImageUrl:", e);
        }
      }

      if (!isOnline) {
        if (currentImageUrl && currentImageUrl.startsWith('data:')) {
          pendingOfflineImage = currentImageUrl;
          finalImageUrl = 'offline-pending-gear-img:' + precalculatedDocId;
          await saveOfflineImage(finalImageUrl, currentImageUrl);
        }
        if (currentReceiptImageUrl && currentReceiptImageUrl.startsWith('data:')) {
          pendingOfflineReceiptImage = currentReceiptImageUrl;
          finalReceiptImageUrl = 'offline-pending-gear-receipt:' + precalculatedDocId;
          await saveOfflineImage(finalReceiptImageUrl, currentReceiptImageUrl);
        }
      } else {
        // Online: try Cloudinary upload, fall back to offline queue if failure/timeout occurs
        if (currentImageUrl && currentImageUrl.startsWith('data:')) {
          try {
            finalImageUrl = await uploadToCloudinary(currentImageUrl);
            if (finalImageUrl) {
              setGearImageMap(prev => ({ ...prev, [precalculatedDocId]: finalImageUrl }));
              await deleteOfflineImage('offline-pending-gear-img:' + precalculatedDocId).catch(() => {});
            }
          } catch (err: any) {
            console.warn("Cloudinary gear image upload failed, falling back to offline queue:", err);
            pendingOfflineImage = currentImageUrl;
            finalImageUrl = 'offline-pending-gear-img:' + precalculatedDocId;
            await saveOfflineImage(finalImageUrl, currentImageUrl);
          }
        }
        if (currentReceiptImageUrl && currentReceiptImageUrl.startsWith('data:')) {
          try {
            finalReceiptImageUrl = await uploadToCloudinary(currentReceiptImageUrl);
            if (finalReceiptImageUrl) {
              await deleteOfflineImage('offline-pending-gear-receipt:' + precalculatedDocId).catch(() => {});
            }
          } catch (err: any) {
            console.warn("Cloudinary gear receipt upload failed, falling back to offline queue:", err);
            pendingOfflineReceiptImage = currentReceiptImageUrl;
            finalReceiptImageUrl = 'offline-pending-gear-receipt:' + precalculatedDocId;
            await saveOfflineImage(finalReceiptImageUrl, currentReceiptImageUrl);
          }
        }
      }

      // Security guard: Ensure base64 NEVER reaches Firestore
      if (finalImageUrl && finalImageUrl.startsWith('data:')) {
        pendingOfflineImage = finalImageUrl;
        finalImageUrl = 'offline-pending-gear-img:' + precalculatedDocId;
        await saveOfflineImage(finalImageUrl, pendingOfflineImage);
      }
      if (finalReceiptImageUrl && finalReceiptImageUrl.startsWith('data:')) {
        pendingOfflineReceiptImage = finalReceiptImageUrl;
        finalReceiptImageUrl = 'offline-pending-gear-receipt:' + precalculatedDocId;
        await saveOfflineImage(finalReceiptImageUrl, pendingOfflineReceiptImage);
      }

      if (!isOnline || pendingOfflineImage || pendingOfflineReceiptImage) {
        let gearData: any = {
          userId: user.uid,
          name: currentName,
          group: currentGroup,
          category: currentCategory,
          notes: currentNotes,
          imageUrl: finalImageUrl,
          status: currentItemStatus,
          updatedAt: new Date().toISOString()
        };

        if (currentItemStatus === 'Owned') {
          const parsedUnits = Number(currentUnits) || 1;
          const initialPickedUnits = currentEditingId ? Math.min(gear.find(g => g.id === currentEditingId)?.pickedUnits || 0, parsedUnits) : 0;
          gearData = {
            ...gearData,
            purchaseDate: currentPurchaseDate,
            lifespanYears: currentLifespanYears,
            lengthMeters: currentLengthMeters !== '' ? Number(currentLengthMeters) : null,
            lengthUnit: currentLengthMeters !== '' ? currentLengthUnit : null,
            weightGrams: currentWeightGrams,
            receiptImageUrl: finalReceiptImageUrl,
            units: parsedUnits,
            pickedUnits: initialPickedUnits,
            isPicked: initialPickedUnits === parsedUnits
          };
        } else {
          gearData = {
            ...gearData,
            weightGrams: currentWeightGrams,
            units: 1,
            pickedUnits: 0,
            isPicked: false
          };
        }

        const isOnline = navigator.onLine;
        await enqueueActivity(
          user.uid,
          currentEditingId ? 'update' : 'create',
          precalculatedDocId,
          { ...gearData, imageUrl: finalImageUrl, receiptImageUrl: finalReceiptImageUrl, dataType: 'gear' },
          null,
          isOnline && !pendingOfflineImage && !pendingOfflineReceiptImage,
          false,
          pendingOfflineImage,
          pendingOfflineReceiptImage,
          undefined,
          { dataType: 'gear' }
        );

        const existingCreatedAt = currentEditingId ? (gear.find(g => g.id === currentEditingId)?.createdAt || new Date().toISOString()) : new Date().toISOString();
        assertNoBase64InDocument(gearData);
        setDoc(doc(db, 'gear', precalculatedDocId), {
          ...gearData,
          createdAt: existingCreatedAt
        }).catch(e => console.warn("Local gear setDoc saved to cache:", e));

        setToast(currentEditingId ? (language === 'es' ? 'Material editado' : 'Gear updated') : (language === 'es' ? 'Material guardado' : 'Gear saved'));
        setTimeout(() => setToast(null), 3000);
        return;
      }

      // 2. Draft gearData with the Cloudinary URLs
      let gearData: any = {
        userId: user.uid,
        name: currentName,
        group: currentGroup,
        category: currentCategory,
        notes: currentNotes,
        imageUrl: finalImageUrl,
        status: currentItemStatus,
        updatedAt: new Date().toISOString()
      };

      if (currentItemStatus === 'Owned') {
        const parsedUnits = Number(currentUnits) || 1;
        const initialPickedUnits = currentEditingId ? Math.min(gear.find(g => g.id === currentEditingId)?.pickedUnits || 0, parsedUnits) : 0;
        gearData = {
          ...gearData,
          purchaseDate: currentPurchaseDate,
          lifespanYears: currentLifespanYears,
          lengthMeters: currentLengthMeters !== '' ? Number(currentLengthMeters) : null,
          lengthUnit: currentLengthMeters !== '' ? currentLengthUnit : null,
          weightGrams: currentWeightGrams,
          receiptImageUrl: finalReceiptImageUrl,
          units: parsedUnits,
          pickedUnits: initialPickedUnits,
          isPicked: initialPickedUnits === parsedUnits
        };
      } else {
        gearData = {
          ...gearData,
          weightGrams: currentWeightGrams,
          units: 1,
          pickedUnits: 0,
          isPicked: false
        };
      }

      // 3. Write to Firestore
      assertNoBase64InDocument(gearData);
      let docId = currentEditingId;
      if (currentEditingId) {
        // Clean up overwritten images if any
        const originalItem = gear.find(g => g.id === currentEditingId);
        if (originalItem) {
          if (originalItem.imageUrl && originalItem.imageUrl !== finalImageUrl) {
            deleteFromCloudinary(originalItem.imageUrl, currentEditingId).catch(e => console.warn("Failed to delete stale gear image from Cloudinary:", e));
          }
          if (originalItem.receiptImageUrl && originalItem.receiptImageUrl !== finalReceiptImageUrl) {
            deleteFromCloudinary(originalItem.receiptImageUrl, currentEditingId).catch(e => console.warn("Failed to delete stale receipt image from Cloudinary:", e));
          }
        }
        await updateDoc(doc(db, 'gear', currentEditingId), gearData);
      } else {
        const docRef = await addDoc(collection(db, 'gear'), {
          ...gearData,
          createdAt: new Date().toISOString()
        });
        docId = docRef.id;
      }

      // Sync to Google Sheets if configured
      const webhookUrl = localStorage.getItem('googleSheetsWebhookUrl');
      if (webhookUrl) {
        try {
          const syncData = { id: docId, ...gearData, dataType: 'gear' };
          syncToGoogleSheets(webhookUrl, syncData).catch((e: any) => {
            console.warn("Failed to sync gear to sheets:", e);
          });
        } catch (e: any) {
          console.warn("Failed to prepare sync to sheets:", e);
        }
      }
    } catch (error: any) {
      console.error("Error saving gear: ", error);
      checkFirestoreQuotaError(error);
      if (error.message && !error.message.includes('Quota')) {
        setToast('🚨 ' + (error.message || 'Error guardando'));
        setTimeout(() => setToast(null), 4000);
      }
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

    // Immediately close UI modals/popups
    setDeleteConfirm(null);
    setViewingItem(null);

    // Call Cloudinary deletions in the background
    const itemToDelete = gear.find(g => g.id === targetId);
    if (itemToDelete) {
      if (itemToDelete.imageUrl) {
        deleteFromCloudinary(itemToDelete.imageUrl, targetId).catch(e => console.warn("Failed to delete gear main image from Cloudinary:", e));
      }
      if (itemToDelete.receiptImageUrl) {
        deleteFromCloudinary(itemToDelete.receiptImageUrl, targetId).catch(e => console.warn("Failed to delete gear receipt image from Cloudinary:", e));
      }
    }

    try {
      sessionStorage.setItem('user-initiated-write', 'true');
      window.dispatchEvent(new CustomEvent('user-initiated-write'));
      // Opt-in sync delete
      const webhookUrl = localStorage.getItem('googleSheetsWebhookUrl');
      const isOnline = navigator.onLine;

      if (!isOnline) {
        enqueueActivity(user.uid, 'delete', targetId, { dataType: 'gear' }, null, false, false, undefined, undefined, undefined, { dataType: 'gear' }).catch(() => {});
      } else if (webhookUrl) {
        syncToGoogleSheets(webhookUrl, { id: targetId, action: 'delete', dataType: 'gear' })
          .then(res => {
            if (!res.success) {
              console.warn("Failed to delete gear from sheets:", res.error);
              enqueueActivity(user.uid, 'delete', targetId, { dataType: 'gear' }, null, true, false, undefined, undefined, undefined, { dataType: 'gear' }).catch(() => {});
            }
          })
          .catch(e => {
            console.warn("Failed to delete gear from sheets:", e);
            enqueueActivity(user.uid, 'delete', targetId, { dataType: 'gear' }, null, true, false, undefined, undefined, undefined, { dataType: 'gear' }).catch(() => {});
          });
      }

      sessionStorage.setItem('is-deleting-db', 'true');
      setTimeout(() => {
        sessionStorage.removeItem('is-deleting-db');
      }, 5000);
      deleteDoc(doc(db, 'gear', targetId)).catch(e => console.warn("Local gear deleteDoc deferred:", e));
      setToast(`${targetName} ${t('gearDeleted')}`);
      setTimeout(() => setToast(null), 3000);
    } catch (error) {
      console.error("Error deleting gear: ", error);
      checkFirestoreQuotaError(error);
    }
  };

  const fileInputRef = React.useRef<HTMLInputElement>(null);

  const handleImageUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      const fileValidation = await validateBrowserFile(file, "image");
      if (!fileValidation.valid) {
        setToast(fileValidation.error || (language === 'es' ? 'El archivo de imagen no es válido o excede el límite de tamaño.' : 'Invalid image file or file size exceeds limit.'));
        setTimeout(() => setToast(null), 4000);
        if (fileInputRef.current) fileInputRef.current.value = '';
        return;
      }
      const reader = new FileReader();
      reader.onloadend = () => {
        setImageToCrop(reader.result as string);
        setCrop({ x: 0, y: 0 });
        setZoom(1);
        setRotation(0);
      };
      reader.readAsDataURL(file);
    }
  };

  const handleCameraClick = async (type: 'item' | 'receipt' = 'item') => {
    setActivePhotoType(type);
    if (Capacitor.isNativePlatform()) {
      setShowPhotoSourceModal(true);
    } else {
      fileInputRef.current?.click();
    }
  };

  const handlePhotoSelection = async (source: CameraSource) => {
    setShowPhotoSourceModal(false);
    try {
      const image = await Camera.getPhoto({
        quality: 100, // keep high quality before cropping
        allowEditing: false, // Use our own cropper
        resultType: CameraResultType.DataUrl,
        source: source
      });
      
      if (image.dataUrl) {
        setImageToCrop(image.dataUrl);
        setCrop({ x: 0, y: 0 });
        setZoom(1);
        setRotation(0);
      }
    } catch (error) {
      console.error("Camera error:", error);
    }
  };

  const onCropComplete = useCallback((croppedArea: any, croppedAreaPixels: any) => {
    setCroppedAreaPixels(croppedAreaPixels);
  }, []);

  const showCroppedImage = useCallback(async () => {
    try {
      if (!imageToCrop || !croppedAreaPixels) return;
      let croppedImage = await getCroppedImg(
        imageToCrop,
        croppedAreaPixels,
        rotation
      );
      if (croppedImage) {
        try {
          croppedImage = await compressImage(
            croppedImage,
            2048,
            0.90
          );
        } catch (compErr) {
          console.warn("Could not compress cropped image:", compErr);
        }
      }
      if (activePhotoType === 'receipt') {
        setReceiptImageUrl(croppedImage);
      } else {
        setImageUrl(croppedImage);
      }
      setImageToCrop(null);
      if (fileInputRef.current) fileInputRef.current.value = '';
    } catch (e) {
      console.error(e);
    }
  }, [imageToCrop, croppedAreaPixels, rotation, activePhotoType]);

  const cancelCrop = () => {
    setImageToCrop(null);
    if (fileInputRef.current) fileInputRef.current.value = '';
  };

  const [sortBy, setSortBy] = useState<'date' | 'name' | 'category' | 'manual'>('manual');

  const availableCategories = React.useMemo(() => {
    const matchedGears = displayGear.filter(item => {
      const isWished = item.status === 'Wishlist';
      if (activeTab === 'Owned' && isWished) return false;
      if (activeTab === 'Wishlist' && !isWished) return false;
      const matchesGroup = selectedGroups.length === 0 || selectedGroups.includes(getGroupKey(item.group));
      return matchesGroup;
    });
    const canonicalByNorm = new Map<string, string>();
    matchedGears.forEach(item => {
      const raw = item.category?.trim().replace(/\s+/g, ' ');
      if (!raw) return;
      const key = normalizeStr(raw);
      const existing = canonicalByNorm.get(key);
      if (!existing || (!hasAccents(existing) && hasAccents(raw))) {
        canonicalByNorm.set(key, raw);
      }
    });
    return Array.from(canonicalByNorm.values()).sort((a, b) => a.localeCompare(b, language));
  }, [displayGear, selectedGroups, activeTab, language]);

  // Group gear by 'group'
  const filteredGear = useMemo(() => {
    const selectedCatNorms = new Set(selectedCategories.map(normalizeStr));
    return displayGear.filter(item => {
      const normSearch = normalizeStr(search);
      const matchesSearch = !search || normalizeStr(item.name).includes(normSearch) || normalizeStr(item.category).includes(normSearch);
      const matchesGroup = selectedGroups.length === 0 || selectedGroups.includes(getGroupKey(item.group));
      const isWished = item.status === 'Wishlist';
      if (activeTab === 'Owned' && isWished) return false;
      if (activeTab === 'Wishlist' && !isWished) return false;
      const matchesCategory = selectedCatNorms.size === 0 || selectedCatNorms.has(normalizeStr(item.category || ''));
      if (isPackingMode && showOnlyPacked && activeTab === 'Owned') {
        const isUnitsMutiValued = item.units && item.units > 1;
        const isItemPicked = item.isPicked || (isUnitsMutiValued && (item.pickedUnits || 0) > 0);
        if (!isItemPicked) return false;
      }
      if (activeTab === 'Owned' && statusAuditFilter !== 'all') {
        const months = getGearExpirationMonths(item.purchaseDate, item.lifespanYears);
        if (statusAuditFilter === 'expired') {
          if (months === null || months >= 0) return false;
        } else if (statusAuditFilter === 'warning') {
          if (months === null || months < 0 || months >= 12) return false;
        } else if (statusAuditFilter === 'good') {
          if (months !== null && months < 12) return false;
        }
      }
      return matchesSearch && matchesGroup && matchesCategory;
    }).sort((a, b) => {
      if (sortBy === 'name') {
        return a.name.localeCompare(b.name);
      } else if (sortBy === 'category') {
        return a.category.localeCompare(b.category);
      } else if (sortBy === 'manual') {
         return (a.sortOrder ?? 0) - (b.sortOrder ?? 0);
      } else {
         // date
         if (a.purchaseDate && b.purchaseDate) {
           return new Date(b.purchaseDate).getTime() - new Date(a.purchaseDate).getTime();
         }
         return 0;
      }
    });
  }, [displayGear, search, selectedGroups, activeTab, selectedCategories, isPackingMode, showOnlyPacked, statusAuditFilter, sortBy]);

  const expiredAuditCount = useMemo(() => {
    return displayGear.filter(item => {
      if (item.status === 'Wishlist') return false;
      const m = getGearExpirationMonths(item.purchaseDate, item.lifespanYears);
      return m !== null && m < 0;
    }).length;
  }, [displayGear]);

  const warningAuditCount = useMemo(() => {
    return displayGear.filter(item => {
      if (item.status === 'Wishlist') return false;
      const m = getGearExpirationMonths(item.purchaseDate, item.lifespanYears);
      return m !== null && m >= 0 && m < 12;
    }).length;
  }, [displayGear]);

  const handleDragEnd = async (event: DragEndEvent) => {
    const { active, over } = event;
    if (over && active.id !== over.id) {
      if (sortBy !== 'manual') {
        setSortBy('manual');
      }

      const oldIndex = filteredGear.findIndex(i => i.id === active.id);
      const newIndex = filteredGear.findIndex(i => i.id === over.id);
      
      if (oldIndex !== -1 && newIndex !== -1) {
        const newItems = arrayMove(filteredGear, oldIndex, newIndex) as GearItem[];
        
        // Optimistic update
        setGear(prevGear => {
          const newMap = new Map(prevGear.map(i => [i.id, i]));
          newItems.forEach((item, index) => {
            newMap.set(item.id, { ...item, sortOrder: index });
          });
          return Array.from(newMap.values());
        });

        // Use a Firestore Batch to execute ALL updates atomically in a single request!
        // This avoids multiple snapshot triggers, massive overhead, and prevents rendering lag/flicker.
        try {
          const batch = writeBatch(db);
          let changesCount = 0;
          
          newItems.forEach((item, index) => {
            if (item.sortOrder !== index) {
              const docRef = doc(db, 'gear', item.id);
              batch.update(docRef, { sortOrder: index });
              changesCount++;
            }
          });
          
          if (changesCount > 0) {
            batch.commit().catch(error => {
              console.error("Error committing sort updates batch:", error);
            });
          }
        } catch (error) {
          console.error("Error committing sort updates batch:", error);
        }
      }
    }
  };

  return (
    <motion.div 
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      className="catalog-material pb-[calc(3rem+env(safe-area-inset-bottom))]"
    >
      <div className="catalog-header mb-3">
        <header className="mobile-page-heading catalog-page-heading">
          <h1 className="screen-title text-on-surface">{language === 'es' ? 'Material' : language === 'fr' ? 'Matériel' : 'Gear'}</h1>
          <button type="button" className="catalog-primary" onClick={openAddModal}>
            <span className="material-symbols-outlined" aria-hidden="true">add</span>
            {language === 'es' ? 'Añadir' : language === 'fr' ? 'Ajouter' : 'Add'}
          </button>
        </header>
        <div className="catalog-tabs catalog-view-tabs">
            <button type="button" aria-pressed={activeTab === 'Owned'} onClick={() => setActiveTab('Owned')}>{t('ownedGear', 'Mi material')}</button>
            <button type="button" aria-pressed={activeTab === 'Wishlist'} onClick={() => setActiveTab('Wishlist')}>{t('wishlistGear', 'Lista de deseos')}</button>
        </div>
        <div className="catalog-search">
          <span className="material-symbols-outlined" aria-hidden="true">search</span>
          <input type="search" value={search} onChange={e => setSearch(e.target.value)}
            aria-label={language === 'es' ? 'Buscar material' : language === 'fr' ? 'Rechercher du matériel' : 'Search gear'}
            placeholder={language === 'es' ? 'Buscar material…' : language === 'fr' ? 'Rechercher du matériel…' : 'Search gear…'} />
          {search && (
            <button
              type="button"
              className="catalog-icon-button catalog-clear-search"
              onClick={() => setSearch('')}
              aria-label={language === 'es' ? 'Borrar búsqueda' : language === 'fr' ? 'Effacer la recherche' : 'Clear search'}
            >
              <span className="material-symbols-outlined" aria-hidden="true">close</span>
            </button>
          )}
        </div>
        <details className="catalog-filter">
          <summary>
            <span className="material-symbols-outlined" aria-hidden="true">tune</span>
            <span>{language === 'es' ? 'Filtros y orden' : language === 'fr' ? 'Filtres et tri' : 'Filter and sort'}</span>
            {(selectedGroups.length > 0 || selectedCategories.length > 0 || (activeTab === 'Owned' && statusAuditFilter !== 'all') || sortBy !== 'manual') &&
              <span className="catalog-filter-state">{language === 'es' ? 'Activos' : language === 'fr' ? 'Actifs' : 'Active'}</span>}
            <span className="material-symbols-outlined catalog-chevron" aria-hidden="true">expand_more</span>
          </summary>
          <div className="catalog-filter-fields">
            <label>
              {language === 'es' ? 'Orden' : language === 'fr' ? 'Tri' : 'Order'}
              <select value={sortBy} onChange={e => setSortBy(e.target.value as typeof sortBy)}>
                <option value="manual">{t('Manual') || 'Manual'}</option>
                <option value="date">{t('Fecha') || 'Fecha'}</option>
                <option value="name">{t('Nombre') || 'Nombre'}</option>
                <option value="category">{t('Categoría') || 'Categoría'}</option>
              </select>
            </label>
            {activeTab === 'Owned' && (
              <label>
                {language === 'es' ? 'Estado' : language === 'fr' ? 'État' : 'Condition'}
                <select value={statusAuditFilter} onChange={e => setStatusAuditFilter(e.target.value as typeof statusAuditFilter)}>
                  <option value="all">{t('statusFilterAll')}</option>
                  <option value="expired">{t('expired')}{expiredAuditCount > 0 ? ' (' + expiredAuditCount + ')' : ''}</option>
                  <option value="warning">{t('checkSoon')}{warningAuditCount > 0 ? ' (' + warningAuditCount + ')' : ''}</option>
                  <option value="good">{t('goodCondition')}</option>
                </select>
              </label>
            )}
            <fieldset>
              <legend>{language === 'es' ? 'Grupos' : language === 'fr' ? 'Groupes' : 'Groups'}</legend>
              <div className="catalog-options">
                <button type="button" aria-pressed={selectedGroups.length === 0} onClick={() => setSelectedGroups([])}>{t('all')}</button>
                {groups.filter(group => activeTab === 'Wishlist' || group !== 'gearGroupGuides').map(group => (
                  <button type="button" key={group} aria-pressed={selectedGroups.includes(group)}
                    onClick={() => setSelectedGroups(prev => prev.includes(group) ? prev.filter(value => value !== group) : [...prev, group])}>{t(group)}</button>
                ))}
              </div>
            </fieldset>
            {availableCategories.length > 0 && (
              <fieldset>
                <legend>{language === 'es' ? 'Categorías' : language === 'fr' ? 'Catégories' : 'Categories'}</legend>
                <div className="catalog-options">
                  <button type="button" aria-pressed={selectedCategories.length === 0} onClick={() => setSelectedCategories([])}>{t('all')}</button>
                  {availableCategories.map(category => (
                    <button type="button" key={category} aria-pressed={selectedCategories.includes(category)}
                      onClick={() => setSelectedCategories(prev => prev.includes(category) ? prev.filter(value => value !== category) : [...prev, category])}>{category}</button>
                  ))}
                </div>
              </fieldset>
            )}
          </div>
        </details>
        <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
          <div className="flex flex-wrap items-center gap-2">
            <p className="catalog-count tabular-nums" aria-live="polite">
              {filteredGear.length} {language === 'en' ? (filteredGear.length === 1 ? 'item' : 'items') : language === 'fr' ? (filteredGear.length === 1 ? 'élément' : 'éléments') : (filteredGear.length === 1 ? 'pieza' : 'piezas')}
            </p>
            {activeTab === 'Owned' && expiredAuditCount > 0 && (
              <button
                type="button"
                onClick={() => setStatusAuditFilter(prev => prev === 'expired' ? 'all' : 'expired')}
                className={`min-h-[32px] px-2.5 py-1 rounded-lg text-[11px] font-bold inline-flex items-center gap-1 transition-colors tabular-nums ${
                  statusAuditFilter === 'expired'
                    ? 'bg-error text-on-error'
                    : 'bg-error/10 text-error border border-error/25 hover:bg-error/20'
                }`}
              >
                <span className="material-symbols-outlined text-[14px]" aria-hidden="true">warning</span>
                {expiredAuditCount} {t('expired')}
              </button>
            )}
            {activeTab === 'Owned' && warningAuditCount > 0 && (
              <button
                type="button"
                onClick={() => setStatusAuditFilter(prev => prev === 'warning' ? 'all' : 'warning')}
                className={`min-h-[32px] px-2.5 py-1 rounded-lg text-[11px] font-bold inline-flex items-center gap-1 transition-colors tabular-nums ${
                  statusAuditFilter === 'warning'
                    ? 'bg-amber-600 text-white'
                    : 'bg-amber-500/10 text-amber-700 dark:text-amber-400 border border-amber-500/25 hover:bg-amber-500/20'
                }`}
              >
                <span className="material-symbols-outlined text-[14px]" aria-hidden="true">schedule</span>
                {warningAuditCount} {t('checkSoon')}
              </button>
            )}
          </div>
          {(search.trim() !== '' || selectedGroups.length > 0 || selectedCategories.length > 0 || (activeTab === 'Owned' && statusAuditFilter !== 'all')) && (
            <button
              type="button"
              onClick={() => {
                setSearch('');
                setSelectedGroups([]);
                setSelectedCategories([]);
                setStatusAuditFilter('all');
              }}
              className="min-h-[36px] px-2.5 py-1 rounded-lg text-xs font-bold text-primary hover:bg-primary/10 inline-flex items-center gap-1 transition-colors"
            >
              <span className="material-symbols-outlined text-[15px]" aria-hidden="true">filter_alt_off</span>
              {language === 'es' ? 'Limpiar filtros' : language === 'fr' ? 'Réinitialiser' : 'Clear filters'}
            </button>
          )}
        </div>
      </div>

      {activeTab === 'Owned' && (() => {
        const visibleOwnedGear = filteredGear.filter(g => g.status !== 'Wishlist');
        const totalPieces = visibleOwnedGear.reduce((sum, item) => sum + (item.units || 1), 0);
        const packedPieces = visibleOwnedGear.reduce((sum, item) => sum + (item.pickedUnits || 0), 0);
        const packingProgress = totalPieces > 0 ? Math.round((packedPieces / totalPieces) * 100) : 0;
        const packedWeightGrams = visibleOwnedGear.reduce((sum, item) => {
          const units = item.pickedUnits || 0;
          return sum + (units * (item.weightGrams || 0));
        }, 0);
        const totalWeightGrams = visibleOwnedGear.reduce((sum, item) => {
          const units = item.units || 1;
          return sum + (units * (item.weightGrams || 0));
        }, 0);

        return (
          <div className="catalog-packing mb-4 flex flex-col gap-3">
            <div className="catalog-packing-head">
              <div className="flex items-center gap-2 min-w-0">
                <span className={`material-symbols-outlined text-xl ${isPackingMode ? 'text-emerald-500 animate-pulse' : 'text-on-surface-variant/70'}`}>
                  backpack
                </span>
                <div>
                  <h3 className="text-sm font-bold text-on-surface">
                    {language === 'es' ? 'Preparar mochila' : language === 'fr' ? 'Préparer le sac' : 'Pack for a trip'}
                  </h3>
                </div>
              </div>
              <button
                onClick={() => {
                  togglePackingMode(!isPackingMode);
                }}
                className={`catalog-icon-toggle px-3 py-1.5 rounded-lg text-xs font-bold transition-colors border ${
                  isPackingMode 
                    ? 'bg-emerald-500 text-white border-emerald-500 shadow-sm' 
                    : 'bg-surface-container-high text-on-surface-variant border-outline-variant/30 hover:bg-surface-container-highest'
                }`}
              >
                {isPackingMode ? (language === 'es' ? 'Terminar' : language === 'fr' ? 'Terminer' : 'Finish') : (language === 'es' ? 'Empezar' : language === 'fr' ? 'Commencer' : 'Start')}
              </button>
            </div>

            {isPackingMode && (
              <div className="flex flex-col gap-3 border-t border-outline-variant/10 pt-3 animate-fade-in">
                {/* Weight & Progress Metrics */}
                <div className="flex flex-wrap items-center justify-between gap-2 bg-surface-container-low p-2.5 rounded-2xl border border-outline-variant/5">
                  <div className="flex items-center gap-1.5 font-bold text-xs text-on-surface">
                    <span className="material-symbols-outlined text-sm text-primary">scale</span>
                    <span>{t('totalPackWeight')}:</span>
                    <span className="font-mono font-black text-primary">
                      {packedWeightGrams >= 1000 ? `${(packedWeightGrams / 1000).toFixed(2)} kg` : `${packedWeightGrams} g`}
                    </span>
                    {totalWeightGrams > packedWeightGrams && (
                      <span className="text-[10px] text-on-surface-variant/70 font-mono">
                        (de {totalWeightGrams >= 1000 ? `${(totalWeightGrams / 1000).toFixed(2)} kg` : `${totalWeightGrams} g`})
                      </span>
                    )}
                  </div>
                  <div className="flex items-center gap-2">
                    <span className="text-[11px] font-bold text-on-surface-variant">
                      {packedPieces} / {totalPieces} {language === 'es' ? 'piezas' : 'items'}
                    </span>
                    <span className="text-xs font-mono font-black text-emerald-500">
                      {packingProgress}%
                    </span>
                  </div>
                </div>

                {/* Progress bar */}
                <div className="w-full h-2 bg-surface-container-high rounded-full overflow-hidden">
                  <div 
                    className="h-full bg-gradient-to-r from-emerald-500 to-teal-400 rounded-full transition-all duration-300"
                    style={{ width: `${Math.min(100, Math.max(0, packingProgress))}%` }}
                  />
                </div>
                {/* Master Pack / Unpack buttons */}
                <div className="flex gap-2">
                  <button
                    onClick={() => setShowOnlyPacked(!showOnlyPacked)}
                    className={`flex-1 font-bold py-2 rounded-xl text-[10px] uppercase tracking-wider active:scale-95 transition-all flex items-center justify-center gap-1.5 border transition-colors ${
                      showOnlyPacked 
                        ? 'bg-amber-500 text-white border-amber-600 shadow-sm'
                        : 'bg-surface-container-high hover:bg-surface-container-highest text-primary border-outline-variant/10'
                    }`}
                  >
                    <span className="material-symbols-outlined text-xs">
                      {showOnlyPacked ? 'visibility_off' : 'backpack'}
                    </span>
                    {showOnlyPacked ? 'Ver Todo' : 'Ver Mochila'}
                  </button>
                  <button
                    onClick={unpackAllVisible}
                    className="flex-1 bg-surface-container-high hover:bg-surface-container-highest text-error font-bold py-2 rounded-xl text-[10px] uppercase tracking-wider active:scale-95 transition-all flex items-center justify-center gap-1.5 border border-outline-variant/10"
                  >
                    <span className="material-symbols-outlined text-xs">restart_alt</span>
                    Vaciar Todo
                  </button>
                </div>

                {/* Save current packing configuration as custom kit */}
                <div className="flex flex-col gap-1.5 bg-surface-container-low p-2.5 rounded-2xl border border-outline-variant/5">
                  <span className="text-[9px] uppercase tracking-widest font-extrabold text-on-surface-variant/70 ml-1">
                    Guardar Combinación Actual Como Kit
                  </span>
                  <div className="flex gap-2">
                    <input
                      type="text"
                      value={newKitName}
                      onChange={(e) => setNewKitName(e.target.value)}
                      placeholder="Ej. Mi Kit de Rápel Rápido"
                      className="flex-1 bg-surface-container-high border-none rounded-xl px-3 py-2 text-xs font-bold text-on-surface focus:ring-1 focus:ring-primary/20 placeholder:text-on-surface-variant/40"
                    />
                    <button
                      onClick={saveCustomKit}
                      disabled={!newKitName.trim() || packedPieces === 0}
                      className="px-3 bg-primary hover:bg-primary-dark disabled:opacity-40 disabled:hover:bg-primary text-on-primary font-bold rounded-xl text-xs active:scale-95 transition-all flex items-center gap-1"
                    >
                      <span className="material-symbols-outlined text-sm">save</span>
                      Guardar
                    </button>
                  </div>
                </div>

                {/* Custom registered kits */}
                <div className="flex flex-col gap-2 bg-surface-container-low p-2.5 rounded-2xl border border-outline-variant/5">
                  <span className="text-[10px] uppercase tracking-widest font-extrabold text-on-surface-variant/70 ml-1">
                    Mis Kits de Mochila Guardados
                  </span>
                  {packs.length === 0 ? (
                    <p className="text-[11px] text-on-surface-variant/60 italic ml-1 py-1">
                      No tienes ningún kit guardado. Prepara tu mochila arriba y guárdala como plantilla.
                    </p>
                  ) : (
                    <div className="flex flex-col gap-1.5 max-h-56 overflow-y-auto pr-1">
                      {packs.map(pack => (
                        <div key={pack.id} className="flex items-center justify-between bg-surface-container-high/65 p-2 rounded-xl border border-outline-variant/5 gap-2">
                          <div className="flex flex-col min-w-0 flex-1 text-left">
                            <span className="text-[11px] font-black text-on-surface truncate">{pack.name}</span>
                            <span className="text-[9px] text-on-surface-variant/75 font-mono">
                              {pack.gearIds ? pack.gearIds.length : 0} artículos
                            </span>
                          </div>
                          <div className="flex items-center gap-1.5 shrink-0">
                            <button
                              onClick={() => applyCustomKit(pack)}
                              className="px-2.5 py-1.5 bg-emerald-500/15 hover:bg-emerald-500/25 text-emerald-500 text-[9px] font-black uppercase tracking-wider rounded-lg transition-all active:scale-95"
                              title="Cargar plantilla en mochila"
                            >
                              Cargar
                            </button>
                            <button
                              onClick={() => updateCustomKit(pack.id, pack.name)}
                              className="p-1.5 text-on-surface-variant/65 hover:text-primary transition-all active:scale-90 hover:bg-surface-container-highest rounded-lg flex items-center justify-center border border-outline-variant/5"
                              title="Sobreescribir plantilla con mi mochila actual"
                            >
                              <span className="material-symbols-outlined text-[15px]">rotate_right</span>
                            </button>
                            <button
                              onClick={() => deleteCustomKit(pack.id)}
                              className="p-1.5 text-on-surface-variant/60 hover:text-error transition-all active:scale-90 hover:bg-surface-container-highest rounded-lg flex items-center justify-center border border-outline-variant/5"
                              title="Eliminar plantilla"
                            >
                              <span className="material-symbols-outlined text-[15px]">delete</span>
                            </button>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            )}
          </div>
        );
      })()}

      {/* Pending Photos Banner */}
      {(() => {
        const pendingCount = gear.filter(g =>
          (g.imageUrl && g.imageUrl.startsWith('offline-pending')) ||
          (g.receiptImageUrl && g.receiptImageUrl.startsWith('offline-pending'))
        ).length;
        if (pendingCount === 0) return null;
        return (
          <div className="mb-4 p-3.5 bg-amber-500/10 border border-amber-500/20 rounded-2xl flex flex-wrap sm:flex-nowrap items-center justify-between gap-3 text-xs">
            <div className="flex items-center gap-2 text-amber-800 dark:text-amber-200 font-medium">
              <span className="material-symbols-outlined text-lg text-amber-500 shrink-0">cloud_off</span>
              <span>
                {language === 'es'
                  ? `${pendingCount} foto${pendingCount > 1 ? 's' : ''} de material guardada${pendingCount > 1 ? 's' : ''} localmente en este dispositivo.`
                  : `${pendingCount} gear photo(s) stored locally on this device.`}
              </span>
            </div>
            {cloudinaryConfigured ? (
              <button
                onClick={uploadAllPendingGearPhotos}
                disabled={isSyncingPendingPhotos}
                className="px-3.5 py-1.5 bg-primary text-on-primary font-bold rounded-xl active:scale-95 transition-transform shrink-0 flex items-center gap-1.5 shadow-sm disabled:opacity-50"
              >
                <span className={`material-symbols-outlined text-sm ${isSyncingPendingPhotos ? 'animate-spin' : ''}`}>
                  {isSyncingPendingPhotos ? 'sync' : 'cloud_upload'}
                </span>
                <span>
                  {isSyncingPendingPhotos
                    ? (language === 'es' ? 'Subiendo a la nube...' : 'Uploading...')
                    : (language === 'es' ? 'Subir todas a la nube' : 'Upload all')}
                </span>
              </button>
            ) : (
              <button
                onClick={() => navigate('/settings')}
                className="px-3 py-1.5 bg-amber-500/20 hover:bg-amber-500/30 text-amber-800 dark:text-amber-200 font-bold rounded-xl active:scale-95 transition-transform shrink-0 flex items-center gap-1"
              >
                <span className="material-symbols-outlined text-sm">settings</span>
                <span>{language === 'es' ? 'Configurar Cloudinary' : 'Configure Cloudinary'}</span>
              </button>
            )}
          </div>
        );
      })()}

      {loading ? (
        <div className="flex justify-center py-12">
          <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-primary"></div>
        </div>
      ) : filteredGear.length === 0 ? (() => {
        const hasGearInTab = gear.some(item => (item.status || 'Owned') === activeTab);
        const hasFilters = Boolean(search.trim() || selectedGroups.length > 0 || selectedCategories.length > 0 || showOnlyPacked || statusAuditFilter !== 'all');
        return (
          <div className="text-center py-10 px-6 bg-surface-container-lowest rounded-3xl border border-outline-variant/20 flex flex-col items-center justify-center">
            <div className="w-14 h-14 rounded-2xl bg-surface-container-low border border-outline-variant/15 flex items-center justify-center text-on-surface-variant/60 mb-3">
              <span className="material-symbols-outlined text-3xl">
                {hasGearInTab ? 'search_off' : (activeTab === 'Wishlist' ? 'bookmark_add' : 'backpack')}
              </span>
            </div>
            <p className="text-on-surface font-bold text-sm">
              {hasGearInTab
                ? (language === 'es' ? 'No hay material que coincida' : language === 'fr' ? 'Aucun matériel trouvé' : 'No matching gear')
                : activeTab === 'Wishlist'
                ? (language === 'es' ? 'Tu lista de deseos está vacía' : language === 'fr' ? 'Votre liste de souhaits est vide' : 'Your wishlist is empty')
                : (language === 'es' ? 'Aún no tienes material registrado' : language === 'fr' ? 'Aucun matériel enregistré' : 'No gear logged yet')}
            </p>
            <p className="text-xs text-on-surface-variant/80 mt-1 max-w-xs leading-relaxed">
              {hasGearInTab
                ? (language === 'es' ? 'Ajusta o limpia los filtros activos para ver todo tu inventario.' : language === 'fr' ? 'Ajustez ou réinitialisez les filtres pour afficher votre inventaire.' : 'Adjust or clear active filters to view your inventory.')
                : (language === 'es' ? 'Añade cuerdas, arneses, piolets o material técnico para controlar peso y vida útil.' : language === 'fr' ? 'Ajoutez cordes, baudriers ou matériel technique pour suivre poids et durée de vie.' : 'Add ropes, harnesses, or technical gear to track weight and lifespan.')}
            </p>
            <div className="mt-4 flex flex-wrap items-center justify-center gap-2">
              {hasGearInTab && hasFilters ? (
                <button
                  type="button"
                  onClick={() => {
                    triggerImpact('light');
                    setSearch('');
                    setSelectedGroups([]);
                    setSelectedCategories([]);
                    setShowOnlyPacked(false);
                    setStatusAuditFilter('all');
                  }}
                  className="px-4 py-2.5 bg-surface-container-high hover:bg-surface-container-highest text-primary font-bold text-xs rounded-xl transition-colors flex items-center gap-1.5 cursor-pointer"
                >
                  <span className="material-symbols-outlined text-base">filter_alt_off</span>
                  <span>{language === 'es' ? 'Limpiar filtros' : language === 'fr' ? 'Effacer les filtres' : 'Clear filters'}</span>
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => {
                    triggerImpact('light');
                    resetForm();
                    setItemStatus(activeTab);
                    setShowModal(true);
                  }}
                  className="px-4 py-2.5 bg-primary text-on-primary font-bold text-xs rounded-xl hover:brightness-105 active:scale-[0.98] transition-all flex items-center gap-1.5 cursor-pointer"
                >
                  <span className="material-symbols-outlined text-base">add</span>
                  <span>{t('addGear') || (language === 'es' ? 'Añadir material' : 'Add gear')}</span>
                </button>
              )}
            </div>
          </div>
        );
      })() : (
        <DndContext 
          sensors={sensors}
          collisionDetection={closestCenter}
          onDragStart={(event) => setActiveId(event.active.id as string)}
          onDragEnd={(event) => {
            handleDragEnd(event);
            setActiveId(null);
          }}
          onDragCancel={() => setActiveId(null)}
        >
          <SortableContext 
            items={filteredGear.map(i => i.id)}
            strategy={rectSortingStrategy}
          >
            <div className="catalog-list catalog-gear-list">
              {filteredGear.map((item) => (
                <SortableGearCard key={item.id} item={item} isPackingMode={isPackingMode}>
                  <StaticGearCard
                    item={item}
                    cachedImage={gearImageMap[item.id]}
                    onTogglePicked={() => togglePicked(item)}
                    onViewPhoto={(url) => setViewingPhoto(gearImageMap[item.id] || url)}
                    onViewInfo={() => setViewingItem(item)}
                    onEdit={() => openEditModal(item)}
                    t={t}
                    isPackingMode={isPackingMode}
                    onIncrementPicked={() => incrementPicked(item)}
                    onDecrementPicked={() => decrementPicked(item)}
                  />
                </SortableGearCard>
              ))}
            </div>
          </SortableContext>

          <DragOverlay adjustScale={true}>
            {activeId ? (
              (() => {
                const draggedItem = gear.find(i => i.id === activeId);
                if (!draggedItem) return null;
                return (
                  <StaticGearCard
                    item={draggedItem}
                    cachedImage={gearImageMap[draggedItem.id]}
                    onTogglePicked={() => {}}
                    onViewPhoto={() => {}}
                    onViewInfo={() => {}}
                    onEdit={() => {}}
                    t={t}
                    isDraggingPreview={true}
                    isPackingMode={isPackingMode}
                  />
                );
              })()
            ) : null}
          </DragOverlay>
        </DndContext>
      )}

      {/* View Pack Modal */}
      <AnimatePresence>
        {viewingItem && (
          <div className="fixed inset-0 z-[150] flex items-end sm:items-center justify-center sm:p-4 bg-black/60 backdrop-blur-sm" onClick={() => setViewingItem(null)}>
            <motion.div 
              initial={{ opacity: 0, y: 100 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: 100 }}
              onClick={(e) => e.stopPropagation()}
              className="catalog-sheet catalog-sheet-flush w-full max-w-md overflow-y-auto custom-scrollbar"
            >
              {(gearImageMap[viewingItem.id] || viewingItem.imageUrl) ? (
                <div className="w-full aspect-video bg-surface-container-highest relative">
                  <SafeImage 
                    src={gearImageMap[viewingItem.id] || viewingItem.imageUrl} 
                    alt={viewingItem.name} 
                    className="w-full h-full object-cover" 
                    docId={viewingItem.id}
                  />
                  <button onClick={() => setViewingItem(null)} aria-label={language === 'es' ? 'Cerrar' : language === 'fr' ? 'Fermer' : 'Close'} className="absolute top-4 right-4 w-10 h-10 bg-black/60 hover:bg-black/80 backdrop-blur-sm rounded-full flex items-center justify-center text-white transition-colors active:scale-95 z-10 cursor-pointer">
                    <span className="material-symbols-outlined text-[20px] leading-none">close</span>
                  </button>
                </div>
              ) : (
                <div className="w-full h-32 bg-surface-container-highest flex items-center justify-center relative">
                  <span className="material-symbols-outlined text-5xl text-on-surface-variant/30">
                    {isRopeCategory(viewingItem.category, viewingItem.name) ? 'all_inclusive' : 
                     viewingItem.category.toLowerCase().includes('casco') ? 'sports_motorsports' : 
                     (viewingItem.group === 'Bicicleta' || viewingItem.category.toLowerCase().includes('bici')) ? 'pedal_bike' : 'hardware'}
                  </span>
                  <button onClick={() => setViewingItem(null)} aria-label="Cerrar" className="absolute top-4 right-4 w-10 h-10 rounded-full bg-surface-container-high/80 hover:bg-surface-container-highest text-on-surface-variant hover:text-on-surface flex items-center justify-center transition-colors active:scale-95 shadow-sm z-10 cursor-pointer">
                    <span className="material-symbols-outlined text-[20px] leading-none">close</span>
                  </button>
                </div>
              )}
              
              <div className="p-5">
                <div className="mb-4">
                  <div className="flex items-center gap-2 mb-1">
                    <span className="text-[10px] font-black uppercase tracking-widest text-on-surface-variant bg-surface-container py-1 px-2 rounded-md">{viewingItem.category}</span>
                    <span className="text-[10px] font-bold uppercase tracking-widest text-on-surface-variant/70">{getTranslatedGroup(viewingItem.group || 'Otros')}</span>
                  </div>
                  <h3 className="text-2xl font-extrabold text-on-surface leading-tight break-words">{viewingItem.name}</h3>
                </div>

                {viewingItem.imageUrl?.startsWith('offline-pending') && (
                  <div className="mb-6 p-3 bg-amber-500/10 border border-amber-500/20 rounded-2xl flex items-center justify-between gap-2">
                    <div className="flex items-center gap-1.5 text-amber-800 dark:text-amber-200 text-xs font-semibold">
                      <span className="material-symbols-outlined text-sm text-amber-500">cloud_off</span>
                      <span>{language === 'es' ? 'Foto guardada localmente' : 'Photo stored locally'}</span>
                    </div>
                    {cloudinaryConfigured && (
                      <button
                        onClick={() => uploadSingleGearPhoto(viewingItem)}
                        disabled={isSyncingPendingPhotos}
                        className="px-3 py-1 bg-primary text-on-primary text-xs font-bold rounded-xl active:scale-95 transition-transform flex items-center gap-1 disabled:opacity-50"
                      >
                        <span className={`material-symbols-outlined text-xs ${isSyncingPendingPhotos ? 'animate-spin' : ''}`}>
                          {isSyncingPendingPhotos ? 'sync' : 'cloud_upload'}
                        </span>
                        <span>{isSyncingPendingPhotos ? (language === 'es' ? 'Subiendo...' : 'Uploading...') : (language === 'es' ? 'Subir a la nube' : 'Upload')}</span>
                      </button>
                    )}
                  </div>
                )}

                <div className="grid grid-cols-2 gap-4 mb-6">
                  <div className="bg-surface-container-low p-4 rounded-2xl border border-outline-variant/10">
                    <p className="text-[10px] uppercase font-bold text-on-surface-variant/70 mb-1">{t('purchaseDate')}</p>
                    <p className="font-bold text-on-surface">{formatSafeDate(viewingItem.purchaseDate)}</p>
                  </div>
                  
                  {viewingItem.lengthMeters && (
                    <div className="bg-surface-container-low p-4 rounded-2xl border border-outline-variant/10">
                      <p className="text-[10px] uppercase font-bold text-on-surface-variant/70 mb-1">
                        {resolveLengthUnit(viewingItem) === 'm' ? t('lengthMeters') : (t('lengthCm') || 'Longitud (cm)')}
                      </p>
                      <p className="font-bold text-secondary">
                        {viewingItem.lengthMeters} {resolveLengthUnit(viewingItem)}
                      </p>
                    </div>
                  )}

                  {viewingItem.weightGrams ? (
                    <div className="bg-surface-container-low p-4 rounded-2xl border border-outline-variant/10">
                      <p className="text-[10px] uppercase font-bold text-on-surface-variant/70 mb-1">{t('weight')}</p>
                      <p className="font-bold text-primary font-mono">
                        {viewingItem.weightGrams >= 1000 ? `${(viewingItem.weightGrams / 1000).toFixed(2)} kg` : `${viewingItem.weightGrams} g`}
                      </p>
                    </div>
                  ) : null}

                  <div className="bg-surface-container-low p-4 rounded-2xl border border-outline-variant/10 col-span-full flex items-center gap-4">
                    <div className={`w-3 h-3 rounded-full shrink-0 ${getStatusColor(viewingItem.purchaseDate, viewingItem.lifespanYears).split(' ')[0]}`}></div>
                    <div>
                      <p className="text-[10px] uppercase font-bold text-on-surface-variant/70 mb-0.5">Estado actual</p>
                      <p className="font-bold text-on-surface">{getStatusText(viewingItem.purchaseDate, viewingItem.lifespanYears, t)}</p>
                    </div>
                  </div>
                </div>

                {viewingItem.notes && (
                  <div className="bg-surface-container-low p-4 rounded-2xl border border-outline-variant/10 mb-6">
                    <p className="text-[10px] uppercase font-bold text-on-surface-variant/70 mb-2">{t('notesOptional')}</p>
                    <p className="text-sm text-on-surface leading-relaxed">{viewingItem.notes}</p>
                  </div>
                )}

                      {viewingItem.receiptImageUrl && (
                        <div className="bg-surface-container-low p-4 rounded-2xl border border-outline-variant/10 mb-6">
                          <p className="text-[10px] uppercase font-bold text-on-surface-variant/70 mb-3">{t('receiptPhoto')}</p>
                          <button 
                            onClick={() => setViewingPhoto(viewingItem.receiptImageUrl || null)}
                            className="w-full rounded-xl overflow-hidden border border-outline-variant/20 shadow-sm active:scale-[0.98] transition-transform"
                          >
                            <SafeImage src={viewingItem.receiptImageUrl} alt="Recibo" className="w-full h-auto object-contain max-h-[60dvh] bg-white" transformations="w_2000,c_limit,q_auto:best,f_auto" />
                          </button>
                        </div>
                      )}
                
                <div className="flex gap-3">
                  <button onClick={() => { setViewingItem(null); openEditModal(viewingItem); }} className="flex-1 bg-primary/10 text-primary font-bold py-3 rounded-xl active:scale-95 transition-transform flex items-center justify-center gap-2">
                    <span className="material-symbols-outlined text-sm">edit</span>
                    Editar
                  </button>
                  <button onClick={() => { setViewingItem(null); handleDelete(viewingItem.id, viewingItem.name); }} className="flex-1 bg-error/10 text-error font-bold py-3 rounded-xl active:scale-95 transition-transform flex items-center justify-center gap-2" title="Dar de baja este material de Firebase y Google Sheets">
                    <span className="material-symbols-outlined text-sm">gavel</span>
                    Dar de baja
                  </button>
                </div>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* Full Photo Viewer */}
      <AnimatePresence>
        {viewingPhoto && (
          <motion.div 
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-[200] bg-black/85 flex items-center justify-center p-4 py-safe"
            onClick={() => setViewingPhoto(null)}
          >
            <button onClick={() => setViewingPhoto(null)} aria-label="Cerrar" className="absolute top-[max(1rem,env(safe-area-inset-top,0px))] right-[max(1rem,env(safe-area-inset-right,0px))] sm:top-6 sm:right-6 w-11 h-11 bg-black/60 hover:bg-black/80 rounded-full flex items-center justify-center text-white transition-colors active:scale-95 z-20 cursor-pointer">
              <span className="material-symbols-outlined text-[20px] leading-none">close</span>
            </button>
            
            <TransformWrapper>
              <TransformComponent wrapperStyle={{ width: '100%', height: '100%' }} contentStyle={{ width: '100%', height: '100%', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                <motion.img 
                  initial={{ scale: 0.9, opacity: 0 }}
                  animate={{ scale: 1, opacity: 1 }}
                  src={
                    viewingPhoto.startsWith('data:') 
                      ? viewingPhoto 
                      : (getOfflineImageSync(viewingPhoto) || resolveDisplayUrl(viewingPhoto).displayUrl || viewingPhoto)
                  } 
                  alt="Full view" 
                  className="max-w-full max-h-[90dvh] object-contain shadow-2xl rounded-lg"
                  onClick={(e) => e.stopPropagation()}
                />
              </TransformComponent>
            </TransformWrapper>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Toast Notification */}
      <AnimatePresence>
        {toast && (
          <motion.div
            initial={{ opacity: 0, y: 50, x: '-50%' }}
            animate={{ opacity: 1, y: 0, x: '-50%' }}
            exit={{ opacity: 0, y: 50, x: '-50%' }}
            className="fixed bottom-[calc(1.5rem+env(safe-area-inset-bottom,0px))] left-1/2 z-[150] bg-primary text-on-primary px-6 py-3 rounded-full shadow-lg font-bold text-sm flex items-center gap-2 max-w-[90vw]"
          >
            <span className="material-symbols-outlined text-sm">check_circle</span>
            {toast}
          </motion.div>
        )}
      </AnimatePresence>

      {/* Add/Edit Modal */}
      {showModal && (
        <div className="fixed inset-0 z-[100] flex items-end sm:items-center justify-center sm:p-4 bg-black/55 animate-in fade-in duration-150">
          <motion.div 
            initial={{ opacity: 0, y: 100 }}
            animate={{ opacity: 1, y: 0 }}
            className="catalog-sheet w-full max-w-md overflow-y-auto"
          >
            <div className="catalog-sheet-head">
              <h3 className="text-xl font-extrabold text-on-surface">{editingId ? t('editGear') : t('addGear')}</h3>
              <button onClick={() => setShowModal(false)} aria-label="Cerrar" className="catalog-icon-button shrink-0">
                <span className="material-symbols-outlined text-[20px] leading-none">close</span>
              </button>
            </div>

            <form onSubmit={handleSaveGear} className="space-y-4">
              <div>
                <label htmlFor="catalog-gear-name">{t('gearName')}</label>
                <input
                  id="catalog-gear-name"
                  required
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder={t('gearNamePlaceholder')}
                  className="w-full bg-surface-container-low border-none rounded-xl px-4 py-3 text-sm font-bold text-on-surface focus:ring-2 focus:ring-primary/20"
                />
              </div>

              <div>
                <label className="text-[10px] uppercase tracking-[0.15em] font-extrabold text-on-surface-variant/70 ml-1">Estado</label>
                <select 
                  value={itemStatus}
                  onChange={(e) => setItemStatus(e.target.value as 'Owned' | 'Wishlist')}
                  className="w-full bg-surface-container-low border-none rounded-xl px-4 py-3 text-sm font-bold text-primary focus:ring-2 focus:ring-primary/20"
                >
                  <option value="Owned">{t('ownedGear', 'Mi Material')}</option>
                  <option value="Wishlist">{t('wishlistGear', 'Lista de deseos')}</option>
                </select>
              </div>

              <div>
                <label className="text-[10px] uppercase tracking-[0.15em] font-extrabold text-on-surface-variant/70 ml-1">{t('gearGroup')}</label>
                <select 
                  value={group}
                  onChange={(e) => setGroup(e.target.value)}
                  className="w-full bg-surface-container-low border-none rounded-xl px-4 py-3 text-sm font-bold text-primary focus:ring-2 focus:ring-primary/20"
                >
                  {groups.filter(g => itemStatus === 'Wishlist' || g !== 'gearGroupGuides').map(g => <option key={g} value={g}>{getTranslatedGroup(g)}</option>)}
                </select>
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div className={itemStatus === 'Wishlist' ? 'col-span-2' : ''}>
                  <label className="text-[10px] uppercase tracking-[0.15em] font-extrabold text-on-surface-variant/70 ml-1">{t('gearCategory')}</label>
                  <input 
                    type="text"
                    required
                    value={category}
                    onChange={(e) => setCategory(e.target.value)}
                    placeholder={t('gearCategoryPlaceholder')}
                    className="w-full bg-surface-container-low border-none rounded-xl px-4 py-3 text-sm font-bold text-on-surface focus:ring-2 focus:ring-primary/20"
                  />
                </div>
                {itemStatus === 'Owned' && (
                  <div>
                    <label className="text-[10px] uppercase tracking-[0.15em] font-extrabold text-on-surface-variant/70 ml-1">{t('lifespanYears')}</label>
                    <input 
                      type="number"
                      required
                      min="0"
                      value={lifespanYears}
                      onChange={(e) => setLifespanYears(e.target.value ? parseInt(e.target.value) : 0)}
                      className="w-full bg-surface-container-low border-none rounded-xl px-4 py-3 text-sm font-bold text-on-surface focus:ring-2 focus:ring-primary/20"
                    />
                  </div>
                )}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                {itemStatus === 'Owned' && (
                  <div>
                    <label className="text-[10px] uppercase tracking-[0.15em] font-extrabold text-on-surface-variant/70 ml-1">Unidades</label>
                    <input 
                      type="number"
                      required
                      min="1"
                      value={units}
                      onChange={(e) => setUnits(e.target.value ? Math.max(1, parseInt(e.target.value)) : 1)}
                      placeholder="Cantidad total (por defecto 1)"
                      className="w-full bg-surface-container-low border-none rounded-xl px-4 py-3 text-sm font-bold text-on-surface focus:ring-2 focus:ring-primary/20"
                    />
                  </div>
                )}

                <div className={itemStatus !== 'Owned' ? 'col-span-full' : ''}>
                  <label className="text-[10px] uppercase tracking-[0.15em] font-extrabold text-on-surface-variant/70 ml-1">
                    {t('weightGrams')}
                  </label>
                  <div className="relative">
                    <input 
                      type="number"
                      min="0"
                      step="1"
                      value={weightGrams}
                      onChange={(e) => setWeightGrams(e.target.value ? Number(e.target.value) : '')}
                      placeholder={t('weightGramsPlaceholder')}
                      className="w-full bg-surface-container-low border-none rounded-xl px-4 py-3 text-sm font-bold text-on-surface focus:ring-2 focus:ring-primary/20"
                    />
                    {weightGrams !== '' && Number(weightGrams) >= 1000 && (
                      <span className="absolute right-3 top-1/2 -translate-y-1/2 text-[10px] font-bold text-on-surface-variant/70 font-mono pointer-events-none">
                        ≈ {(Number(weightGrams) / 1000).toFixed(2)} kg
                      </span>
                    )}
                  </div>
                </div>
              </div>

              {itemStatus === 'Owned' && (
                <>
                  <div>
                    <label className="text-[10px] uppercase tracking-[0.15em] font-extrabold text-on-surface-variant/70 ml-1">
                      {lengthUnit === 'm' ? t('lengthMeters') : (t('lengthCm') || 'Longitud (cm)')}
                    </label>
                    <div className="flex items-stretch gap-2">
                      <input 
                        type="number"
                        min="0"
                        step="any"
                        value={lengthMeters}
                        onChange={(e) => setLengthMeters(e.target.value ? Number(e.target.value) : '')}
                        placeholder={lengthUnit === 'm' ? t('lengthPlaceholder') : 'Ej. 120'}
                        className="flex-1 min-w-0 bg-surface-container-low border-none rounded-xl px-4 py-3 text-sm font-bold text-on-surface focus:ring-2 focus:ring-primary/20"
                      />
                      <div className="inline-flex rounded-xl bg-surface-container-low p-1 shrink-0" role="group" aria-label={t('lengthUnit', 'Unidad')}>
                        <button
                          type="button"
                          aria-pressed={lengthUnit === 'cm'}
                          onClick={() => { setLengthUnit('cm'); setLengthUnitTouched(true); }}
                          className={`min-w-[44px] px-3 rounded-lg text-xs font-extrabold transition-colors ${
                            lengthUnit === 'cm'
                              ? 'bg-primary text-on-primary shadow-xs'
                              : 'text-on-surface-variant hover:text-on-surface'
                          }`}
                        >
                          cm
                        </button>
                        <button
                          type="button"
                          aria-pressed={lengthUnit === 'm'}
                          onClick={() => { setLengthUnit('m'); setLengthUnitTouched(true); }}
                          className={`min-w-[44px] px-3 rounded-lg text-xs font-extrabold transition-colors ${
                            lengthUnit === 'm'
                              ? 'bg-primary text-on-primary shadow-xs'
                              : 'text-on-surface-variant hover:text-on-surface'
                          }`}
                        >
                          m
                        </button>
                      </div>
                    </div>
                  </div>

                  <div>
                    <label className="text-[10px] uppercase tracking-[0.15em] font-extrabold text-on-surface-variant/70 ml-1">{t('purchaseDate')}</label>
                    <DateInput 
                      required
                      value={purchaseDate}
                      onChange={(e: any) => setPurchaseDate(e.target.value)}
                      className="w-full bg-surface-container-low border-none rounded-xl px-4 py-3 text-sm font-bold text-on-surface focus:ring-2 focus:ring-primary/20"
                    />
                  </div>
                </>
              )}

              <div>
                <label className="text-[10px] uppercase tracking-[0.15em] font-extrabold text-on-surface-variant/70 ml-1">{t('notesOptional')}</label>
                <textarea 
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  placeholder={t('notesPlaceholder')}
                  rows={2}
                  className="w-full bg-surface-container-low border-none rounded-xl px-4 py-3 text-sm font-bold text-on-surface focus:ring-2 focus:ring-primary/20 resize-none"
                />
              </div>

              {!cloudinaryConfigured ? (
                <div className="bg-amber-500/10 border border-amber-500/20 rounded-2xl p-4 flex flex-col gap-2">
                  <div className="flex items-center gap-2 text-amber-600 font-bold text-sm">
                    <span className="material-symbols-outlined text-lg">warning</span>
                    <span>{language === 'es' ? 'Subida de fotos deshabilitada' : language === 'fr' ? 'Téléchargement de photos desactivé' : 'Photo Upload Disabled'}</span>
                  </div>
                  <p className="text-xs text-on-surface-variant leading-relaxed">
                    {language === 'es' 
                      ? 'Para añadir imágenes a tus equipos sin saturar tu cuota gratuita de base de datos (límite de 1GB), primero debes configurar una plantilla de Cloudinary gratuita en tus Ajustes.' 
                      : language === 'fr'
                      ? 'Pour ajouter des photos de matériel sans saturer votre base de données (1 Go gratuits), configurez d\'abord votre compte Cloudinary gratuit dans vos Paramètres.'
                      : 'To add photos to your gear without overwhelming your 1GB free database storage, you must configure a free Cloudinary account in Settings first.'}
                  </p>
                  <div className="flex gap-2 mt-1">
                    <button 
                      type="button"
                      onClick={() => {
                        navigate('/settings');
                      }}
                      className="text-xs font-bold text-primary bg-primary/10 hover:bg-primary/20 transition-all rounded-xl px-3.5 py-2 inline-flex items-center gap-1 active:scale-95 cursor-pointer"
                    >
                      <span className="material-symbols-outlined text-sm">settings</span>
                      {language === 'es' ? 'Ir a Ajustes' : language === 'fr' ? 'Aller aux paramètres' : 'Go to Settings'}
                    </button>
                  </div>
                </div>
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div className={itemStatus === 'Wishlist' ? 'col-span-1 sm:col-span-2' : ''}>
                    <label className="text-[10px] uppercase tracking-[0.15em] font-extrabold text-on-surface-variant/70 ml-1">{t('photoOptional')}</label>
                    <div className="flex items-center gap-4 mt-1">
                      {imageUrl && (
                        <div className="w-16 h-16 rounded-xl overflow-hidden shrink-0 border border-outline-variant/20">
                          <SafeImage src={imageUrl} alt="Preview" className="w-full h-full object-cover" />
                        </div>
                      )}
                      <button 
                        type="button"
                        onClick={() => handleCameraClick('item')}
                        className="flex-1 bg-surface-container-low border border-dashed border-outline-variant/50 rounded-xl px-4 py-3 text-xs font-bold text-primary flex flex-col items-center justify-center gap-1 hover:bg-surface-container-highest transition-colors min-h-[72px]"
                      >
                        <span className="material-symbols-outlined text-lg">add_a_photo</span>
                        {t('uploadPhoto')}
                      </button>
                    </div>
                  </div>

                  {itemStatus === 'Owned' && (
                    <div>
                      <label className="text-[10px] uppercase tracking-[0.15em] font-extrabold text-on-surface-variant/70 ml-1">{t('receiptPhotoOptional')}</label>
                      <div className="flex items-center gap-4 mt-1">
                        {receiptImageUrl && (
                          <div className="w-16 h-16 rounded-xl overflow-hidden shrink-0 border border-outline-variant/20">
                            <SafeImage src={receiptImageUrl} alt="Recibo" className="w-full h-full object-cover" />
                          </div>
                        )}
                        <button 
                          type="button"
                          onClick={() => handleCameraClick('receipt')}
                          className="flex-1 bg-surface-container-low border border-dashed border-outline-variant/50 rounded-xl px-4 py-3 text-xs font-bold text-primary flex flex-col items-center justify-center gap-1 hover:bg-surface-container-highest transition-colors min-h-[72px]"
                        >
                          <span className="material-symbols-outlined text-lg">receipt_long</span>
                          {t('uploadPhoto')}
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              )}

              <button 
                type="submit"
                className="w-full bg-primary text-on-primary font-bold py-3 rounded-xl mt-6 active:scale-[0.98] transition-transform shadow-lg shadow-primary/20"
              >
                {editingId ? t('saveChanges') : t('saveGear')}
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
            <h3 className="text-xl font-black text-on-surface mb-2">Dar de baja material</h3>
            <p className="text-on-surface-variant text-sm mb-6">
              ¿Estás seguro de que quieres dar de baja a <strong>{deleteConfirm.name}</strong>? Esta acción lo eliminará de forma irreversible de Firebase y de tu planilla de Google Sheets.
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

      <AnimatePresence>
        {showPhotoSourceModal && (
          <motion.div 
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-[200] flex items-end sm:items-center justify-center sm:p-4 bg-black/60 backdrop-blur-sm"
            onClick={() => setShowPhotoSourceModal(false)}
          >
            <motion.div 
              initial={{ y: '100%' }}
              animate={{ y: 0 }}
              exit={{ y: '100%' }}
              transition={{ type: 'spring', damping: 25, stiffness: 200 }}
              className="bg-surface-container-lowest w-full max-w-md rounded-t-3xl sm:rounded-3xl p-5 pb-[max(1.25rem,env(safe-area-inset-bottom,0px))] shadow-2xl border border-outline-variant/10"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="w-12 h-1.5 bg-outline-variant/30 rounded-full mx-auto mb-6 sm:hidden"></div>
              <h3 className="text-xl font-black text-primary mb-6 text-center">{t('uploadPhoto')}</h3>
              
              <div className="flex flex-col gap-3">
                <button 
                  onClick={() => handlePhotoSelection(CameraSource.Camera)}
                  className="w-full bg-primary text-on-primary rounded-2xl py-4 px-6 flex items-center justify-center gap-3 shadow-md active:scale-[0.98] transition-transform"
                >
                  <span className="material-symbols-outlined text-2xl">photo_camera</span>
                  <span className="text-base font-bold">{t('camera')}</span>
                </button>
                
                <button 
                  onClick={() => handlePhotoSelection(CameraSource.Photos)}
                  className="w-full bg-primary text-on-primary rounded-2xl py-4 px-6 flex items-center justify-center gap-3 shadow-md active:scale-[0.98] transition-transform"
                >
                  <span className="material-symbols-outlined text-2xl">photo_library</span>
                  <span className="text-base font-bold">{t('gallery')}</span>
                </button>
              </div>
              
              <button 
                onClick={() => setShowPhotoSourceModal(false)}
                className="w-full mt-6 py-3 text-on-surface-variant font-bold text-sm"
              >
                {t('cancel') || 'Cancelar'}
              </button>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Hidden file input for web fallback uploads */}
      <input 
        type="file" 
        ref={fileInputRef} 
        accept="image/*" 
        style={{ display: 'none' }} 
        onChange={handleImageUpload} 
      />

      <AnimatePresence>
        {imageToCrop && (
          <motion.div 
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-[300] flex flex-col bg-black"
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
                  { label: "1:1", value: 1 },
                  { label: "16:9", value: 16/9 },
                  { label: "4:3", value: 4/3 },
                  { label: "3:4", value: 3/4 },
                  { label: "9:16", value: 9/16 },
                ].map(aspect => (
                  <button
                    key={aspect.label}
                    type="button"
                    onClick={() => setCropAspect(aspect.value)}
                    className={`px-4 py-1.5 rounded-full whitespace-nowrap text-sm font-bold transition-colors ${cropAspect === aspect.value ? 'bg-primary text-white' : 'bg-surface-container-high hover:bg-surface-container-highest text-on-surface'}`}
                  >
                    {aspect.label}
                  </button>
                ))}
              </div>
              
              <div className="flex items-center gap-4 text-on-surface-variant">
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
              <div className="flex items-center gap-4 text-on-surface-variant">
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
                  className="flex-1 py-3 font-bold text-on-surface bg-surface-container-high rounded-xl"
                >
                  {t('cancel') || 'Cancelar'}
                </button>
                <button
                  type="button"
                  onClick={showCroppedImage}
                  className="flex-1 py-3 font-bold text-on-primary bg-primary rounded-xl"
                >
                  {t('confirm') || 'Confirmar'}
                </button>
              </div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

    </motion.div>
  );
}
