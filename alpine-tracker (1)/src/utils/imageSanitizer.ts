/**
 * Image Sanitizer & EXIF Metadata Remover
 * 
 * Strict Privacy & Security Protections:
 * 1. Strips all EXIF metadata (GPS latitude, GPS longitude, altitude, camera serials, timestamps)
 *    before any image is uploaded or stored.
 * 2. Validates image MIME formats (JPEG, PNG, WebP only).
 * 3. Enforces strict file size limits (max 10MB).
 * 4. Works in both browser environments (via HTML5 Canvas) and Node.js environments (via Buffer parsing).
 */

export interface SanitizeImageResult {
  blob: Blob;
  dataUrl: string;
  format: 'image/jpeg' | 'image/png' | 'image/webp';
  originalSize: number;
  sanitizedSize: number;
  exifStripped: boolean;
}

export const MAX_IMAGE_SIZE_BYTES = 10 * 1024 * 1024; // 10MB

/**
 * Validates magic bytes / format of an image buffer or Uint8Array
 */
export function validateImageBufferHeader(buffer: Uint8Array): { valid: boolean; format: string | null } {
  if (!buffer || buffer.length < 12) {
    return { valid: false, format: null };
  }

  // JPEG: FF D8 FF
  if (buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff) {
    return { valid: true, format: 'image/jpeg' };
  }

  // PNG: 89 50 4E 47 0D 0A 1A 0A
  if (
    buffer[0] === 0x89 &&
    buffer[1] === 0x50 &&
    buffer[2] === 0x4e &&
    buffer[3] === 0x47 &&
    buffer[4] === 0x0d &&
    buffer[5] === 0x0a &&
    buffer[6] === 0x1a &&
    buffer[7] === 0x0a
  ) {
    return { valid: true, format: 'image/png' };
  }

  // WebP: RIFF .... WEBP
  if (
    buffer[0] === 0x52 &&
    buffer[1] === 0x49 &&
    buffer[2] === 0x46 &&
    buffer[3] === 0x46 &&
    buffer[8] === 0x57 &&
    buffer[9] === 0x45 &&
    buffer[10] === 0x42 &&
    buffer[11] === 0x50
  ) {
    return { valid: true, format: 'image/webp' };
  }

  return { valid: false, format: null };
}

/**
 * Strips JPEG EXIF markers (APP1 / 0xFFE1) from binary JPEG buffer.
 * Replaces APP1 segment with standard markers or removes it cleanly.
 */
export function stripJpegExifBinary(buffer: Uint8Array): Uint8Array {
  if (buffer.length < 4 || buffer[0] !== 0xff || buffer[1] !== 0xd8) {
    return buffer; // Not a JPEG
  }

  const cleanChunks: Uint8Array[] = [buffer.subarray(0, 2)]; // Keep SOI (FF D8)
  let pos = 2;

  while (pos < buffer.length - 1) {
    if (buffer[pos] !== 0xff) {
      cleanChunks.push(buffer.subarray(pos));
      break;
    }

    const marker = buffer[pos + 1];

    // SOS (Start of Scan) or EOI (End of Image) -> copy remaining data
    if (marker === 0xda || marker === 0xd9) {
      cleanChunks.push(buffer.subarray(pos));
      break;
    }

    // Read segment length (Big Endian 16-bit, including the 2 bytes of length)
    if (pos + 3 >= buffer.length) break;
    const segmentLength = (buffer[pos + 2] << 8) | buffer[pos + 3];

    // APP1 marker (0xFFE1) contains EXIF metadata
    if (marker === 0xe1) {
      // Skip this entire EXIF segment
      pos += 2 + segmentLength;
    } else {
      // Keep other valid segments (e.g. DHT, DQT, SOF)
      cleanChunks.push(buffer.subarray(pos, pos + 2 + segmentLength));
      pos += 2 + segmentLength;
    }
  }

  // Combine chunks into a single cleaned Uint8Array
  const totalLength = cleanChunks.reduce((acc, chunk) => acc + chunk.length, 0);
  const result = new Uint8Array(totalLength);
  let offset = 0;
  for (const chunk of cleanChunks) {
    result.set(chunk, offset);
    offset += chunk.length;
  }
  return result;
}

/**
 * In-browser image sanitization using HTML5 Canvas.
 * Drawing to a canvas and re-exporting to blob inherently drops all EXIF metadata.
 */
export async function sanitizeImageInBrowser(
  fileOrBlob: Blob | File,
  targetFormat: 'image/jpeg' | 'image/png' | 'image/webp' = 'image/jpeg',
  quality = 0.88
): Promise<SanitizeImageResult> {
  if (!fileOrBlob) {
    throw new Error('No se proporcionó ningún archivo de imagen.');
  }

  if (fileOrBlob.size > MAX_IMAGE_SIZE_BYTES) {
    throw new Error(`La imagen supera el límite máximo permitido de ${MAX_IMAGE_SIZE_BYTES / (1024 * 1024)}MB.`);
  }

  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Error al leer el archivo de imagen.'));

    reader.onload = () => {
      const dataUrl = reader.result as string;
      const img = new Image();

      img.onerror = () => reject(new Error('Formato de imagen corrupto o no compatible.'));

      img.onload = () => {
        try {
          const canvas = document.createElement('canvas');
          canvas.width = img.naturalWidth || img.width;
          canvas.height = img.naturalHeight || img.height;

          const ctx = canvas.getContext('2d');
          if (!ctx) {
            return reject(new Error('No se pudo inicializar el contexto de procesamiento gráfico.'));
          }

          // Draw the image onto canvas. This discards all non-pixel metadata (EXIF/GPS/XMP)
          ctx.drawImage(img, 0, 0);

          canvas.toBlob(
            (sanitizedBlob) => {
              if (!sanitizedBlob) {
                return reject(new Error('Error al generar la imagen sanitizada.'));
              }

              const cleanDataUrl = canvas.toDataURL(targetFormat, quality);
              resolve({
                blob: sanitizedBlob,
                dataUrl: cleanDataUrl,
                format: targetFormat,
                originalSize: fileOrBlob.size,
                sanitizedSize: sanitizedBlob.size,
                exifStripped: true,
              });
            },
            targetFormat,
            quality
          );
        } catch (err) {
          reject(err);
        }
      };

      img.src = dataUrl;
    };

    reader.readAsDataURL(fileOrBlob);
  });
}
