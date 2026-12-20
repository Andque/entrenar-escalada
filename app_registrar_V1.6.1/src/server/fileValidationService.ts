/**
 * File & GPX Validation Security Service
 * Enforces:
 * 1. Real MIME type validation via magic bytes and extension correlation.
 * 2. File size limits (GPX: 5MB, Images: 10MB, CSV: 5MB).
 * 3. GPX point limits (max 50,000 raw points, cap to prevent memory exhaustion).
 * 4. Strict rejection of NaN, Infinity, impossible geographical coordinates, and invalid timestamps.
 * 5. XXE prevention (rejection of XML containing DOCTYPE or ENTITY definitions).
 * 6. Strict rejection of base64 payloads inside Firestore documents.
 */

export interface ValidatedGpxPoint {
  lat: number;
  lng: number;
  ele?: number;
  time?: string;
}

export interface FileValidationResult {
  valid: boolean;
  detectedMime?: string;
  detectedExtension?: string;
  fileSizeBytes?: number;
  error?: string;
}

// Limits
export const MAX_GPX_FILE_SIZE_BYTES = 5 * 1024 * 1024; // 5 MB
export const MAX_IMAGE_FILE_SIZE_BYTES = 10 * 1024 * 1024; // 10 MB
export const MAX_CSV_FILE_SIZE_BYTES = 5 * 1024 * 1024; // 5 MB
export const MAX_RAW_GPX_POINTS = 50000; // Max raw points in GPX file
export const MAX_OPTIMIZED_POINTS = 4000; // Max points stored in track document

/**
 * Detects real MIME type from initial buffer bytes.
 */
export function detectRealMimeType(buffer: Buffer | Uint8Array): string | null {
  if (!buffer || buffer.length < 4) return null;

  // JPEG: FF D8 FF
  if (buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff) {
    return "image/jpeg";
  }

  // PNG: 89 50 4E 47 0D 0A 1A 0A
  if (
    buffer.length >= 8 &&
    buffer[0] === 0x89 &&
    buffer[1] === 0x50 &&
    buffer[2] === 0x4e &&
    buffer[3] === 0x47 &&
    buffer[4] === 0x0d &&
    buffer[5] === 0x0a &&
    buffer[6] === 0x1a &&
    buffer[7] === 0x0a
  ) {
    return "image/png";
  }

  // GIF: GIF87a or GIF89a
  if (
    buffer.length >= 6 &&
    buffer[0] === 0x47 &&
    buffer[1] === 0x49 &&
    buffer[2] === 0x46 &&
    buffer[3] === 0x38 &&
    (buffer[4] === 0x37 || buffer[4] === 0x39) &&
    buffer[5] === 0x61
  ) {
    return "image/gif";
  }

  // WEBP: RIFF .... WEBP
  if (
    buffer.length >= 12 &&
    buffer[0] === 0x52 &&
    buffer[1] === 0x49 &&
    buffer[2] === 0x46 &&
    buffer[3] === 0x46 &&
    buffer[8] === 0x57 &&
    buffer[9] === 0x45 &&
    buffer[10] === 0x42 &&
    buffer[11] === 0x50
  ) {
    return "image/webp";
  }

  // Check for executable binaries (MZ for PE/DOS, ELF for Linux, etc.)
  if (buffer[0] === 0x4d && buffer[1] === 0x5a) {
    return "application/x-dosexec";
  }
  if (buffer[0] === 0x7f && buffer[1] === 0x45 && buffer[2] === 0x4c && buffer[3] === 0x46) {
    return "application/x-elf";
  }

  // Text / XML / GPX inspection
  // Check the first 1024 bytes for text characters and XML/GPX markers
  const sampleLen = Math.min(buffer.length, 1024);
  const sampleText = Buffer.from(buffer.slice(0, sampleLen)).toString("utf-8");

  // If contains NUL bytes, it is a binary file
  for (let i = 0; i < sampleLen; i++) {
    if (buffer[i] === 0) return "application/octet-stream";
  }

  const cleanSample = sampleText.toLowerCase().trim();
  if (cleanSample.includes("<gpx") || (cleanSample.includes("<?xml") && cleanSample.includes("gpx"))) {
    return "application/gpx+xml";
  }

  if (cleanSample.startsWith("<?xml") || cleanSample.startsWith("<")) {
    return "text/xml";
  }

  // Check CSV: typically contains commas, semicolons or tabs, newline separated
  if (sampleText.includes(",") || sampleText.includes(";") || sampleText.includes("\t")) {
    return "text/csv";
  }

  return "text/plain";
}

/**
 * Validates an uploaded file: MIME type, file extension, and file size.
 */
export function validateUploadedFile(
  buffer: Buffer | Uint8Array,
  fileName: string,
  expectedType: "image" | "gpx" | "csv"
): FileValidationResult {
  if (!buffer || buffer.length === 0) {
    return { valid: false, error: "El archivo está vacío." };
  }

  const size = buffer.length;
  const extMatch = fileName.toLowerCase().match(/\.([a-z0-9]+)$/);
  const ext = extMatch ? extMatch[1] : "";
  const detectedMime = detectRealMimeType(buffer);

  if (expectedType === "gpx") {
    if (size > MAX_GPX_FILE_SIZE_BYTES) {
      return {
        valid: false,
        error: `El archivo GPX supera el tamaño máximo permitido de 5 MB (${(size / (1024 * 1024)).toFixed(2)} MB).`
      };
    }
    if (ext !== "gpx" && ext !== "xml") {
      return {
        valid: false,
        error: `Extensión de archivo inválida (.${ext}). Se esperaba un archivo .gpx.`
      };
    }
    if (detectedMime !== "application/gpx+xml" && detectedMime !== "text/xml") {
      return {
        valid: false,
        detectedMime: detectedMime || "unknown",
        error: `El contenido del archivo no corresponde a un formato GPX válido (detectado: ${detectedMime}).`
      };
    }

    // Check for XXE injections: rejection of DOCTYPE or ENTITY in XML
    const fullText = Buffer.from(buffer).toString("utf-8");
    if (/<!DOCTYPE\b/i.test(fullText) || /<!ENTITY\b/i.test(fullText)) {
      return {
        valid: false,
        error: "Contenido XML no permitido: se han detectado declaraciones DOCTYPE o ENTITY (protección contra ataques XXE)."
      };
    }
  } else if (expectedType === "image") {
    if (size > MAX_IMAGE_FILE_SIZE_BYTES) {
      return {
        valid: false,
        error: `La imagen supera el tamaño máximo permitido de 10 MB (${(size / (1024 * 1024)).toFixed(2)} MB).`
      };
    }
    const allowedImageExts = ["jpg", "jpeg", "png", "webp", "gif"];
    if (!allowedImageExts.includes(ext)) {
      return {
        valid: false,
        error: `Extensión de imagen no permitida (.${ext}). Extensiones válidas: ${allowedImageExts.join(", ")}.`
      };
    }
    const allowedMimes = ["image/jpeg", "image/png", "image/webp", "image/gif"];
    if (!detectedMime || !allowedMimes.includes(detectedMime)) {
      return {
        valid: false,
        detectedMime: detectedMime || "unknown",
        error: `El tipo MIME real (${detectedMime || "desconocido"}) no coincide con una imagen válida permitida.`
      };
    }
  } else if (expectedType === "csv") {
    if (size > MAX_CSV_FILE_SIZE_BYTES) {
      return {
        valid: false,
        error: `El archivo CSV supera el tamaño máximo permitido de 5 MB.`
      };
    }
    if (ext !== "csv" && ext !== "txt") {
      return {
        valid: false,
        error: `Extensión no válida para importación CSV (.${ext}). Se requiere archivo .csv.`
      };
    }
    if (detectedMime !== "text/csv" && detectedMime !== "text/plain") {
      return {
        valid: false,
        error: `El contenido no es un archivo de texto o CSV válido (detectado: ${detectedMime}).`
      };
    }
  }

  return {
    valid: true,
    detectedMime: detectedMime || undefined,
    detectedExtension: ext,
    fileSizeBytes: size
  };
}

/**
 * Validates a single GPS point.
 * Strictly rejects NaN, Infinity, -Infinity, coordinates outside Earth, and invalid timestamps.
 */
export function validateGpxPoint(pt: any): { valid: boolean; error?: string; point?: ValidatedGpxPoint } {
  if (!pt || typeof pt !== "object") {
    return { valid: false, error: "Punto de GPS inválido (no es un objeto)." };
  }

  const { lat, lng, ele, time } = pt;

  // 1. Latitude validation: must be finite, not NaN, between -90 and +90
  if (typeof lat !== "number" || !Number.isFinite(lat) || Number.isNaN(lat)) {
    return { valid: false, error: `Latitud inválida: valor no numérico, NaN o infinito (${lat}).` };
  }
  if (lat < -90.0 || lat > 90.0) {
    return { valid: false, error: `Coordenada de latitud imposible en la Tierra: ${lat} (debe estar entre -90 y +90).` };
  }

  // 2. Longitude validation: must be finite, not NaN, between -180 and +180
  if (typeof lng !== "number" || !Number.isFinite(lng) || Number.isNaN(lng)) {
    return { valid: false, error: `Longitud inválida: valor no numérico, NaN o infinito (${lng}).` };
  }
  if (lng < -180.0 || lng > 180.0) {
    return { valid: false, error: `Coordenada de longitud imposible en la Tierra: ${lng} (debe estar entre -180 y +180).` };
  }

  // 3. Elevation validation (if present): must be finite, not NaN, between -500m and 9000m
  let cleanEle: number | undefined = undefined;
  if (ele !== undefined && ele !== null) {
    if (typeof ele !== "number" || !Number.isFinite(ele) || Number.isNaN(ele)) {
      return { valid: false, error: `Elevación inválida: valor no numérico, NaN o infinito (${ele}).` };
    }
    if (ele < -500.0 || ele > 9000.0) {
      return { valid: false, error: `Elevación imposible en la superficie terrestre: ${ele} m (debe estar entre -500m y 9000m).` };
    }
    cleanEle = Math.round(ele * 10) / 10;
  }

  // 4. Timestamp validation (if present): must be valid parseable date, between 1980 and 2100
  let cleanTime: string | undefined = undefined;
  if (time !== undefined && time !== null) {
    if (typeof time !== "string" || time.trim() === "") {
      return { valid: false, error: "Timestamp de GPS inválido (cadena vacía o tipo erróneo)." };
    }
    const epoch = Date.parse(time);
    if (Number.isNaN(epoch)) {
      return { valid: false, error: `Timestamp de fecha y hora inválido: "${time}".` };
    }
    const dateObj = new Date(epoch);
    const year = dateObj.getUTCFullYear();
    if (year < 1980 || year > 2100) {
      return { valid: false, error: `Año de fecha GPS fuera de rango admisible: ${year}.` };
    }
    cleanTime = dateObj.toISOString();
  }

  return {
    valid: true,
    point: {
      lat: Math.round(lat * 1000000) / 1000000,
      lng: Math.round(lng * 1000000) / 1000000,
      ...(cleanEle !== undefined ? { ele: cleanEle } : {}),
      ...(cleanTime !== undefined ? { time: cleanTime } : {})
    }
  };
}

/**
 * Validates an array of GPX points:
 * - Checks raw count against MAX_RAW_GPX_POINTS
 * - Validates each individual point rejecting NaN, Infinity, impossible coords, and invalid timestamps
 */
export function validateGpxPointsArray(points: any[]): {
  valid: boolean;
  error?: string;
  points?: ValidatedGpxPoint[];
  pointCount?: number;
} {
  if (!Array.isArray(points)) {
    return { valid: false, error: "El track de puntos GPX debe ser un array." };
  }

  if (points.length > MAX_RAW_GPX_POINTS) {
    return {
      valid: false,
      error: `El track contiene ${points.length} puntos, superando el límite de seguridad de ${MAX_RAW_GPX_POINTS} puntos.`
    };
  }

  const validated: ValidatedGpxPoint[] = [];

  for (let i = 0; i < points.length; i++) {
    const check = validateGpxPoint(points[i]);
    if (!check.valid || !check.point) {
      return {
        valid: false,
        error: `Error en punto GPX #${i + 1}: ${check.error}`
      };
    }
    validated.push(check.point);
  }

  return {
    valid: true,
    points: validated,
    pointCount: validated.length
  };
}

/**
 * Validates GPX XML content string for XXE or malicious entity definitions.
 */
export function validateGpxXmlContent(xmlString: string): { valid: boolean; error?: string } {
  if (!xmlString || typeof xmlString !== "string") {
    return { valid: false, error: "Contenido XML inválido o vacío." };
  }
  if (/<!DOCTYPE\b/i.test(xmlString) || /<!ENTITY\b/i.test(xmlString) || /SYSTEM\b/i.test(xmlString)) {
    return {
      valid: false,
      error: "Contenido XML no permitido: se han detectado declaraciones DOCTYPE o entidades externas (protección contra ataques XXE)."
    };
  }
  return { valid: true };
}

// Aliases for convenience & test compatibility
export const validateBufferFile = validateUploadedFile;
export const detectMimeFromMagicBytes = detectRealMimeType;

/**
 * Verifies that a Firestore data object contains NO base64 payloads.
 * Strictly enforces:
 * "no guardar base64 dentro de documentos Firestore."
 * Throws an Error if any property contains a base64 data URI or raw base64 string (>500 chars).
 */
export function assertNoBase64InDocument(data: any, path = "root"): void {
  if (data === null || data === undefined) return;

  if (typeof data === "string") {
    if (data.startsWith("data:")) {
      throw new Error(
        `Violación de seguridad en '${path}': No se permite almacenar datos en formato base64 ("data:") en Firestore. Las fotos deben subirse a Cloudinary o guardarse temporalmente en almacenamiento local offline.`
      );
    }
    if (data.length > 500 && /^[A-Za-z0-9+/=]{500,}$/.test(data)) {
      throw new Error(
        `Violación de seguridad en '${path}': Cadena base64 detectada. No se permite almacenar contenido base64 en Firestore.`
      );
    }
    return;
  }

  if (Array.isArray(data)) {
    for (let i = 0; i < data.length; i++) {
      assertNoBase64InDocument(data[i], `${path}[${i}]`);
    }
    return;
  }

  if (typeof data === "object") {
    for (const [key, value] of Object.entries(data)) {
      assertNoBase64InDocument(value, `${path}.${key}`);
    }
  }
}
