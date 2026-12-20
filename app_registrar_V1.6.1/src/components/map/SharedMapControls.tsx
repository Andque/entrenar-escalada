import { useEffect, useState } from 'react';
import { LayersControl, TileLayer, useMap } from 'react-leaflet';
import L from 'leaflet';
import { Geolocation } from '@capacitor/geolocation';
import { Capacitor } from '@capacitor/core';
import { useLanguage } from '../../contexts/LanguageContext';
import { triggerImpact } from '../../utils/haptics';

interface LatLngMarker {
  lat: number;
  lng: number;
}

export function SharedMapBounds({
  markers,
  shouldFit,
  onFitComplete,
}: {
  markers: LatLngMarker[];
  shouldFit: boolean;
  onFitComplete?: () => void;
}) {
  const map = useMap();

  useEffect(() => {
    if (shouldFit && markers.length > 0) {
      const bounds = L.latLngBounds(markers.map((m) => [m.lat, m.lng]));
      map.fitBounds(bounds, { padding: [50, 50], maxZoom: 10, animate: false });
      if (onFitComplete) {
        onFitComplete();
      }
    }
  }, [markers, map, shouldFit, onFitComplete]);

  return null;
}

export function SharedLocateControl({
  onShowToast,
}: {
  onShowToast?: (
    msg: string,
    type?: 'success' | 'warning' | 'error' | 'info',
    icon?: string
  ) => void;
}) {
  const map = useMap();
  const { t } = useLanguage();
  const [isLocating, setIsLocating] = useState(false);

  const locateUser = async () => {
    if (isLocating) return;
    setIsLocating(true);

    const onLocationFound = (lat: number, lng: number) => {
      map.flyTo([lat, lng], 13, {
        duration: 0.4,
      });

      const radius = 20;
      const circle = L.circle([lat, lng], radius, {
        color: '#00336e',
        fillColor: '#00336e',
        fillOpacity: 0.15,
        weight: 1,
      }).addTo(map);

      const marker = L.circleMarker([lat, lng], {
        radius: 6,
        color: '#ffffff',
        fillColor: '#00336e',
        fillOpacity: 1,
        weight: 2,
      }).addTo(map);

      setTimeout(() => {
        map.removeLayer(circle);
        map.removeLayer(marker);
      }, 5000);

      setIsLocating(false);
    };

    const onLocationError = (error: any) => {
      console.error('Location error:', error);
      setIsLocating(false);

      const isIframe = window !== window.top;
      let errorMsg = t('gpsError');
      let icon = 'location_off';
      if (error?.code === 1 || error === 'Permission denied') {
        errorMsg = t('gpsPermissionDenied');
        if (isIframe) {
          errorMsg += ' ' + t('gpsIframeNotice');
        }
        icon = 'lock';
      } else if (error?.code === 2) {
        errorMsg = t('gpsUnavailable');
        icon = 'gps_off';
      } else if (error?.code === 3) {
        errorMsg = t('gpsTimeout');
        icon = 'timer_off';
      }

      if (onShowToast) {
        onShowToast(errorMsg, 'warning', icon);
      }

      map.locate({ setView: true, maxZoom: 13 });
    };

    try {
      if (Capacitor.isNativePlatform() || Capacitor.getPlatform() !== 'web') {
        const permission = await Geolocation.checkPermissions();
        if (permission.location !== 'granted') {
          const request = await Geolocation.requestPermissions();
          if (request.location !== 'granted') {
            onLocationError('Permission denied');
            return;
          }
        }
        const coordinates = await Geolocation.getCurrentPosition({
          enableHighAccuracy: true,
          timeout: 10000,
        });
        onLocationFound(coordinates.coords.latitude, coordinates.coords.longitude);
      } else if ('geolocation' in navigator) {
        navigator.geolocation.getCurrentPosition(
          (position) => {
            onLocationFound(position.coords.latitude, position.coords.longitude);
          },
          (error) => {
            onLocationError(error);
          },
          { enableHighAccuracy: true, timeout: 15000, maximumAge: 10000 }
        );
      } else {
        map
          .locate({ setView: true, maxZoom: 13 })
          .once('locationfound', (e) => onLocationFound(e.latlng.lat, e.latlng.lng))
          .once('locationerror', (e) => onLocationError(e));
      }
    } catch (error) {
      onLocationError(error);
    }
  };

  return (
    <div
      className="leaflet-bottom leaflet-left mb-1 ml-1"
      style={{ pointerEvents: 'auto', zIndex: 1000 }}
    >
      <button
        type="button"
        onClick={(e) => {
          e.preventDefault();
          triggerImpact('light');
          locateUser();
        }}
        className={`w-11 h-11 bg-surface-container-lowest flex items-center justify-center hover:bg-surface-container-high text-primary shadow-lg rounded-xl border border-outline-variant/20 ${
          isLocating ? 'opacity-50' : ''
        }`}
        title={t('myLocation', 'Mi ubicación')}
        aria-label={t('myLocation', 'Mi ubicación')}
        disabled={isLocating}
      >
        <span
          className={`material-symbols-outlined text-xl ${isLocating ? 'animate-spin' : ''}`}
        >
          {isLocating ? 'sync' : 'my_location'}
        </span>
      </button>
    </div>
  );
}

export function SharedBaseLayersControl({
  activeLayer,
  onSelectLayer,
}: {
  activeLayer: string;
  onSelectLayer: (layer: string) => void;
}) {
  const { t } = useLanguage();

  return (
    <LayersControl position="topright">
      <LayersControl.BaseLayer
        checked={activeLayer === 'OpenStreetMap'}
        name={t('mapLayerOSM')}
      >
        <TileLayer
          attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
          url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
          eventHandlers={{ add: () => onSelectLayer('OpenStreetMap') }}
        />
      </LayersControl.BaseLayer>

      <LayersControl.BaseLayer
        checked={activeLayer === 'Satélite (Esri)'}
        name={t('mapLayerSatellite')}
      >
        <TileLayer
          attribution="Tiles &copy; Esri &mdash; Source: Esri, i-cubed, USDA, USGS, AEX, GeoEye, Getmapping, Aerogrid, IGN, IGP, UPR-EBP, and the GIS User Community"
          url="https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}"
          eventHandlers={{ add: () => onSelectLayer('Satélite (Esri)') }}
        />
      </LayersControl.BaseLayer>

      <LayersControl.BaseLayer
        checked={activeLayer === 'Topográfico (OpenTopo)'}
        name={t('mapLayerTopo')}
      >
        <TileLayer
          attribution='Map data: &copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors, <a href="http://viewfinderpanoramas.org">SRTM</a> | Map style: &copy; <a href="https://opentopomap.org">OpenTopoMap</a> (<a href="https://creativecommons.org/licenses/by-sa/3.0/">CC-BY-SA</a>)'
          url="https://{s}.tile.opentopomap.org/{z}/{x}/{y}.png"
          maxZoom={17}
          eventHandlers={{ add: () => onSelectLayer('Topográfico (OpenTopo)') }}
        />
      </LayersControl.BaseLayer>

      <LayersControl.BaseLayer
        checked={activeLayer === 'Google Maps (Híbrido)'}
        name={t('mapLayerGoogleHybrid')}
      >
        <TileLayer
          attribution="&copy; Google"
          url="https://mt1.google.com/vt/lyrs=y&x={x}&y={y}&z={z}"
          eventHandlers={{ add: () => onSelectLayer('Google Maps (Híbrido)') }}
        />
      </LayersControl.BaseLayer>

      <LayersControl.BaseLayer
        checked={activeLayer === 'Google Maps (Relieve)'}
        name={t('mapLayerGoogleTerrain')}
      >
        <TileLayer
          attribution="&copy; Google"
          url="https://mt1.google.com/vt/lyrs=p&x={x}&y={y}&z={z}"
          eventHandlers={{ add: () => onSelectLayer('Google Maps (Relieve)') }}
        />
      </LayersControl.BaseLayer>
    </LayersControl>
  );
}
