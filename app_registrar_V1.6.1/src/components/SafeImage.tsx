import React, { useState, useEffect, useMemo, useRef } from 'react';
import { Camera, CloudOff } from 'lucide-react';
import { useOfflineImage, UseOfflineImageOptions } from '../hooks/useOfflineImage';
import { getCloudinaryBlurUrl } from '../utils/cloudinary';

export interface SafeImageProps
  extends Omit<React.ImgHTMLAttributes<HTMLImageElement>, 'src'>,
    UseOfflineImageOptions {
  src?: string | null;
  alt?: string;
  className?: string;
  fallbackIcon?: string;
  fallbackText?: string;
  showOfflineBadge?: boolean;
  containerClassName?: string;
  /** Optional low-res preview or already-loaded thumbnail URL for instantaneous blur preview */
  previewSrc?: string;
  /** Enable progressive blur-up placeholder instead of blank/black void (default: true) */
  enableBlurUp?: boolean;
}

export function SafeImage({
  src,
  alt = 'Image',
  className = 'w-full h-full object-cover',
  fallbackIcon = 'photo_camera',
  fallbackText,
  showOfflineBadge = true,
  transformations = 'w_1200,q_auto:good,f_auto',
  containerClassName = '',
  disableOptimization = false,
  docId,
  fallbackSrc,
  autoCacheRemote = true,
  previewSrc,
  enableBlurUp = true,
  onClick,
  ...imgProps
}: SafeImageProps) {
  const {
    src: effectiveSrc,
    isLoading,
    isOfflineFallback,
    isPendingOffline,
    hasError,
    handleError,
    handleLoad,
  } = useOfflineImage(src, {
    transformations,
    disableOptimization,
    docId,
    fallbackSrc,
    autoCacheRemote,
  });

  const [isHighResLoaded, setIsHighResLoaded] = useState(false);
  const imgRef = useRef<HTMLImageElement>(null);

  // Check if image is already cached in memory
  useEffect(() => {
    if (imgRef.current && imgRef.current.complete && imgRef.current.naturalWidth > 0) {
      setIsHighResLoaded(true);
    } else {
      setIsHighResLoaded(false);
    }
  }, [effectiveSrc]);

  // Determine low-quality placeholder URL
  const lqipUrl = useMemo(() => {
    if (previewSrc) return previewSrc;
    if (!enableBlurUp || !src) return null;
    if (src.startsWith('data:') || (effectiveSrc && effectiveSrc.startsWith('data:'))) {
      return null;
    }
    if (src.includes('cloudinary.com')) {
      return getCloudinaryBlurUrl(src, 600);
    }
    return null;
  }, [previewSrc, enableBlurUp, src, effectiveSrc]);

  const isOfflineSource = isPendingOffline || isOfflineFallback;
  const isContain = className.includes('object-contain');
  const fitClass = isContain ? 'object-contain' : 'object-cover';

  // 1. Loading state: smooth, non-intrusive skeleton placeholder
  if (isLoading && !effectiveSrc) {
    return (
      <div
        className={`w-full h-full min-h-[48px] flex items-center justify-center bg-surface-container-high/30 animate-pulse select-none ${className} ${containerClassName}`}
        onClick={onClick}
      >
        <Camera className="w-5 h-5 opacity-20 text-on-surface-variant" />
      </div>
    );
  }

  // 2. Resolved image state: render image with progressive blur-up and discreet offline indicator
  if (effectiveSrc && !hasError) {
    const showBlur = Boolean(enableBlurUp && lqipUrl && lqipUrl !== effectiveSrc && !isHighResLoaded);

    return (
      <div
        className={`relative overflow-hidden bg-surface-container-high/25 ${containerClassName || 'w-full h-full'}`}
        onClick={onClick}
      >
        {/* Primary Main Image (rendered first in DOM so document/test queries match it directly) */}
        <img
          ref={imgRef}
          src={effectiveSrc}
          alt={alt}
          className={`${className} relative z-10 transition-opacity duration-300 ${
            isHighResLoaded ? 'opacity-100' : 'opacity-0'
          }`}
          onError={handleError}
          onLoad={(e) => {
            setIsHighResLoaded(true);
            handleLoad(e);
            imgProps.onLoad?.(e);
          }}
          referrerPolicy="no-referrer"
          loading="lazy"
          decoding="async"
          {...imgProps}
        />

        {/* Blurry LQIP / Progressive Layer: shown instantly instead of black void while high-res loads */}
        {showBlur && (
          <img
            src={lqipUrl!}
            alt=""
            aria-hidden="true"
            data-testid="safe-image-lqip"
            className={`absolute inset-0 w-full h-full ${fitClass} filter blur-md scale-105 pointer-events-none select-none transition-opacity duration-500 z-0`}
            style={{ opacity: isHighResLoaded ? 0 : 0.95 }}
          />
        )}

        {/* Soft neutral shimmer placeholder when high-res is still decoding */}
        {!isHighResLoaded && !showBlur && (
          <div
            className="absolute inset-0 bg-surface-container-high/35 animate-pulse flex items-center justify-center pointer-events-none z-0"
            aria-hidden="true"
          >
            <Camera className="w-5 h-5 opacity-20 text-on-surface-variant" />
          </div>
        )}

        {isOfflineSource && showOfflineBadge && (
          <div 
            className="absolute top-2 right-2 z-20 px-2 py-0.5 rounded-md bg-black/60 backdrop-blur-md border border-white/15 text-white text-[10px] font-medium flex items-center gap-1.5 shadow-sm select-none pointer-events-none"
            data-testid="offline-image-badge"
          >
            <CloudOff className="w-3 h-3 text-amber-400 shrink-0" />
            <span className="tracking-wide">{isPendingOffline ? 'Pendiente de subir' : 'Caché'}</span>
          </div>
        )}
      </div>
    );
  }

  // 3. Fallback placeholder when no photo exists or image could not be loaded
  return (
    <div
      className={`w-full h-full min-h-[48px] flex items-center justify-center bg-surface-container-high/30 text-on-surface-variant select-none ${className} ${containerClassName}`}
      onClick={onClick}
    >
      <Camera className="w-6 h-6 opacity-30 text-on-surface-variant" />
    </div>
  );
}

export default SafeImage;

