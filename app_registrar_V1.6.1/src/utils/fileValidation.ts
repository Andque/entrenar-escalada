/**
 * Client-Side File, GPX & Data Validation Utility
 * Enforces:
 * 1. MIME and file extension validation before upload.
 * 2. GPX point limits, rejection of NaN/Infinity/impossible coordinates.
 * 3. Base64 detection and rejection before sending documents to Firestore.
 */

import {
  detectRealMimeType,
  validateUploadedFile,
  validateGpxPoint,
  validateGpxPointsArray,
  assertNoBase64InDocument,
  MAX_GPX_FILE_SIZE_BYTES,
  MAX_IMAGE_FILE_SIZE_BYTES,
  MAX_RAW_GPX_POINTS,
  MAX_OPTIMIZED_POINTS,
  type ValidatedGpxPoint,
  type FileValidationResult
} from "../server/fileValidationService";

export {
  detectRealMimeType,
  validateUploadedFile,
  validateGpxPoint,
  validateGpxPointsArray,
  assertNoBase64InDocument,
  MAX_GPX_FILE_SIZE_BYTES,
  MAX_IMAGE_FILE_SIZE_BYTES,
  MAX_RAW_GPX_POINTS,
  MAX_OPTIMIZED_POINTS,
  type ValidatedGpxPoint,
  type FileValidationResult
};

/**
 * Validates a File object in the browser.
 */
export async function validateBrowserFile(
  file: File,
  expectedType: "image" | "gpx" | "csv"
): Promise<FileValidationResult> {
  if (!file) {
    return { valid: false, error: "No se seleccionó ningún archivo." };
  }

  // Read first 64KB for magic byte detection
  const slice = file.slice(0, 65536);
  const arrayBuffer = await slice.arrayBuffer();
  const buffer = new Uint8Array(arrayBuffer);

  return validateUploadedFile(buffer, file.name, expectedType);
}
