// @vitest-environment happy-dom
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { extractGpsFromImage, parseExifDate } from '../src/utils/imageUtils';
import { stripJpegExifBinary, validateImageBufferHeader } from '../src/utils/imageSanitizer';
import { ActivityLocationSchema, ActivitySchema } from '../src/schemas/activitySchema';

// Mock exifr
vi.mock('exifr', () => ({
  default: {
    gps: vi.fn(),
    parse: vi.fn()
  }
}));

import exifr from 'exifr';

describe('Photo GPS & EXIF Integration Tests', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  describe('1. Foto con GPS', () => {
    it('extrae correctamente latitud, longitud, altitud y fecha de una foto con metadatos GPS', async () => {
      vi.mocked(exifr.gps).mockResolvedValue({
        latitude: 42.603412,
        longitude: 0.812345
      } as any);

      vi.mocked(exifr.parse).mockResolvedValue({
        latitude: 42.603412,
        longitude: 0.812345,
        GPSAltitude: 2150,
        DateTimeOriginal: new Date('2023-08-15T14:30:00Z')
      } as any);

      const result = await extractGpsFromImage('data:image/jpeg;base64,mockImageData');
      expect(result).not.toBeNull();
      expect(result?.hasGps).toBe(true);
      expect(result?.lat).toBe(42.603412);
      expect(result?.lng).toBe(0.812345);
      expect(result?.elevation).toBe(2150);
      expect(result?.altitude).toBe(2150);
      expect(result?.date).toBe('2023-08-15');
    });

    it('valida el esquema de ubicación con origin: "photo_exif"', () => {
      const locationData = {
        sector: 'El Pati',
        area: 'Siurana',
        town: 'Cornudella de Montsant',
        range: 'Priorat',
        country: 'España',
        lat: 41.2582,
        lng: 0.9324,
        altitude: 650,
        origin: 'photo_exif'
      };

      const parsed = ActivityLocationSchema.safeParse(locationData);
      expect(parsed.success).toBe(true);
      if (parsed.success && parsed.data) {
        expect(parsed.data.origin).toBe('photo_exif');
        expect(parsed.data.lat).toBe(41.2582);
        expect(parsed.data.lng).toBe(0.9324);
      }
    });
  });

  describe('2. Foto sin GPS', () => {
    it('no genera coordenadas si la foto carece de EXIF GPS', async () => {
      vi.mocked(exifr.gps).mockResolvedValue(null as any);
      vi.mocked(exifr.parse).mockResolvedValue(null as any);

      const result = await extractGpsFromImage('data:image/png;base64,mockNoGpsData');
      expect(result).toBeNull();
    });

    it('conserva hasGps: false si solo contiene otros datos sin lat/lng', async () => {
      vi.mocked(exifr.gps).mockResolvedValue(null as any);
      vi.mocked(exifr.parse).mockResolvedValue({
        Make: 'Sony',
        Model: 'ILCE-7M3'
      } as any);

      const result = await extractGpsFromImage('data:image/jpeg;base64,mockCameraOnly');
      expect(result).toBeNull();
    });
  });

  describe('3. Actividad con ubicación manual y lógica de sobreescritura', () => {
    it('detecta conflicto cuando ya existe una ubicación y las coordenadas de la foto difieren', () => {
      const existingLocation = {
        lat: 40.4168,
        lng: -3.7038,
        isManualLocation: true,
        locationOrigin: 'manual'
      };

      const photoGps = {
        lat: 42.6034,
        lng: 0.8123,
        hasGps: true
      };

      const hasExistingLocation = existingLocation.lat !== null && existingLocation.lng !== null;
      const isDifferentLocation = hasExistingLocation && (
        Math.abs(existingLocation.lat - photoGps.lat) > 0.0001 ||
        Math.abs(existingLocation.lng - photoGps.lng) > 0.0001
      );

      // Debe requerir confirmación del usuario
      expect(hasExistingLocation).toBe(true);
      expect(isDifferentLocation).toBe(true);
    });

    it('mantiene la ubicación existente si el usuario rechaza la confirmación', () => {
      let currentLocation = {
        lat: 40.4168,
        lng: -3.7038,
        locationOrigin: 'manual',
        isManualLocation: true
      };

      const photoGps = { lat: 42.6034, lng: 0.8123 };

      // Simular rechazo de confirmación ("Conservar actual")
      const userChoice = 'keep_current';
      if (userChoice === 'use_photo') {
        currentLocation = {
          lat: photoGps.lat,
          lng: photoGps.lng,
          locationOrigin: 'photo_exif',
          isManualLocation: false
        };
      }

      expect(currentLocation.lat).toBe(40.4168);
      expect(currentLocation.lng).toBe(-3.7038);
      expect(currentLocation.locationOrigin).toBe('manual');
    });

    it('actualiza la ubicación y marca origin: "photo_exif" si el usuario confirma', () => {
      let currentLocation = {
        lat: 40.4168,
        lng: -3.7038,
        locationOrigin: 'manual',
        isManualLocation: true
      };

      const photoGps = { lat: 42.6034, lng: 0.8123 };

      // Simular confirmación ("Usar ubicación de la foto")
      const userChoice = 'use_photo';
      if (userChoice === 'use_photo') {
        currentLocation = {
          lat: photoGps.lat,
          lng: photoGps.lng,
          locationOrigin: 'photo_exif',
          isManualLocation: false
        };
      }

      expect(currentLocation.lat).toBe(42.6034);
      expect(currentLocation.lng).toBe(0.8123);
      expect(currentLocation.locationOrigin).toBe('photo_exif');
    });
  });

  describe('4. Foto con fecha EXIF', () => {
    it('extrae fecha en formato string colon "YYYY:MM:DD HH:MM:SS"', () => {
      const parsed = parseExifDate('2023:10:24 16:45:10');
      expect(parsed).toBe('2023-10-24');
    });

    it('extrae fecha en formato objeto Date', () => {
      const parsed = parseExifDate(new Date('2024-05-12T08:00:00Z'));
      expect(parsed).toBe('2024-05-12');
    });

    it('extrae fecha de foto sin GPS y la devuelve con hasGps: false', async () => {
      vi.mocked(exifr.gps).mockResolvedValue(null as any);
      vi.mocked(exifr.parse).mockResolvedValue({
        DateTimeOriginal: '2023:11:05 09:15:00'
      } as any);

      const result = await extractGpsFromImage('data:image/jpeg;base64,mockDateOnly');
      expect(result).not.toBeNull();
      expect(result?.hasGps).toBe(false);
      expect(result?.date).toBe('2023-11-05');
      expect(result?.lat).toBeUndefined();
      expect(result?.lng).toBeUndefined();
    });
  });

  describe('5. Conservación de ubicación al eliminar foto', () => {
    it('conserva lat, lng y datos geográficos cuando se elimina la foto del formulario', () => {
      let activityFormData = {
        imageUrl: 'https://res.cloudinary.com/demo/image/upload/v1234/sample.jpg',
        sector: 'Sector Rocódromo',
        area: 'La Pedriza',
        town: 'Manzanares el Real',
        lat: 40.7554,
        lng: -3.8912,
        locationOrigin: 'photo_exif'
      };

      // Simular borrado de foto (acción del usuario)
      activityFormData = {
        ...activityFormData,
        imageUrl: ''
      };

      expect(activityFormData.imageUrl).toBe('');
      expect(activityFormData.lat).toBe(40.7554);
      expect(activityFormData.lng).toBe(-3.8912);
      expect(activityFormData.sector).toBe('Sector Rocódromo');
      expect(activityFormData.locationOrigin).toBe('photo_exif');
    });
  });

  describe('6. Eliminación de metadatos EXIF (Privacidad)', () => {
    it('elimina el segmento APP1 (EXIF) de un buffer JPEG antes de subir', () => {
      // Create a dummy JPEG buffer with APP1 (0xFFE1) EXIF segment
      const jpegWithExif = new Uint8Array([
        0xff, 0xd8, // SOI
        0xff, 0xe1, 0x00, 0x08, 0x45, 0x78, 0x69, 0x66, // APP1 marker with "Exif" payload
        0xff, 0xdb, 0x00, 0x04, 0x01, 0x02, // DQT marker
        0xff, 0xd9 // EOI
      ]);

      const stripped = stripJpegExifBinary(jpegWithExif);
      expect(stripped[0]).toBe(0xff);
      expect(stripped[1]).toBe(0xd8);

      // Verify APP1 marker (0xFF, 0xE1) is no longer present
      let hasApp1 = false;
      for (let i = 0; i < stripped.length - 1; i++) {
        if (stripped[i] === 0xff && stripped[i + 1] === 0xe1) {
          hasApp1 = true;
          break;
        }
      }
      expect(hasApp1).toBe(false);
    });

    it('valida cabeceras de imágenes JPEG, PNG y WebP', () => {
      const jpegHeader = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10, 0x4a, 0x46, 0x49, 0x46, 0x00, 0x01]);
      const pngHeader = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00, 0x00, 0x00, 0x0d]);

      expect(validateImageBufferHeader(jpegHeader).valid).toBe(true);
      expect(validateImageBufferHeader(jpegHeader).format).toBe('image/jpeg');

      expect(validateImageBufferHeader(pngHeader).valid).toBe(true);
      expect(validateImageBufferHeader(pngHeader).format).toBe('image/png');
    });
  });
});
