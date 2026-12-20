/**
 * Cloudinary Secure Backend Service
 * Enforces server-side signed uploads and signed asset deletions.
 * The Cloudinary API Secret NEVER leaves this backend server.
 */

import crypto from "crypto";
import { getAdminFirestore } from "./firebaseAdmin.ts";

export interface CloudinarySignatureResult {
  signature?: string;
  timestamp?: number;
  apiKey?: string;
  cloudName?: string;
  folder?: string;
  isConfigured: boolean;
}

export interface CloudinarySignOptions {
  userId: string;
  folder?: string;
  publicId?: string;
  tags?: string;
  customCloudName?: string;
  customApiKey?: string;
  customApiSecret?: string;
}

/**
 * Gets Cloudinary credentials safely from server environment.
 * Fallback to user-scoped credentials if configured securely in server vault.
 */
export function getCloudinaryConfig(custom?: { cloudName?: string; apiKey?: string; apiSecret?: string }) {
  const cloudName = (custom?.cloudName || process.env.CLOUDINARY_CLOUD_NAME || "").trim();
  const apiKey = (custom?.apiKey || process.env.CLOUDINARY_API_KEY || "").trim();
  const apiSecret = (custom?.apiSecret || process.env.CLOUDINARY_API_SECRET || "").trim();

  return {
    cloudName,
    apiKey,
    apiSecret,
    isConfigured: Boolean(cloudName && apiKey && apiSecret),
  };
}

/**
 * Computes standard Cloudinary SHA-1 signature from sorted parameters and API Secret.
 */
export function generateCloudinarySignature(params: Record<string, string | number>, apiSecret: string): string {
  const sortedKeys = Object.keys(params)
    .filter(k => k !== "file" && k !== "cloud_name" && k !== "resource_type" && k !== "api_key")
    .sort();

  const toSign = sortedKeys.map(k => `${k}=${params[k]}`).join("&") + apiSecret;
  return crypto.createHash("sha1").update(toSign).digest("hex");
}

/**
 * Creates signed upload parameters for the authenticated user.
 * Automatically scopes assets to the user's isolated folder: `alpine_tracker/${userId}`
 */
export function createUploadSignature(options: CloudinarySignOptions): CloudinarySignatureResult {
  const { cloudName, apiKey, apiSecret, isConfigured } = getCloudinaryConfig({
    cloudName: options.customCloudName,
    apiKey: options.customApiKey,
    apiSecret: options.customApiSecret,
  });

  if (!isConfigured) {
    return {
      isConfigured: false,
    };
  }

  const timestamp = Math.floor(Date.now() / 1000);
  // Restrict upload folder strictly to the user's namespace
  const sanitizedUserId = options.userId.replace(/[^a-zA-Z0-9_\-]/g, "");
  const folder = `alpine_tracker/${sanitizedUserId}`;

  const paramsToSign: Record<string, string | number> = {
    folder,
    timestamp,
  };

  if (options.tags) {
    paramsToSign.tags = options.tags;
  }

  const signature = generateCloudinarySignature(paramsToSign, apiSecret);

  return {
    signature,
    timestamp,
    apiKey,
    cloudName,
    folder,
    isConfigured: true,
  };
}

/**
 * Extracts publicId and resource type from a Cloudinary URL or raw identifier
 */
export function extractPublicIdAndType(imageUrl: string): {
  publicId: string | null;
  resourceType: "image" | "raw" | "video";
  cloudName?: string;
  originalExtension?: string;
} {
  if (!imageUrl) return { publicId: null, resourceType: "image" };

  // Extract cloudName from URL if present
  let cloudName: string | undefined;
  const cloudMatch = imageUrl.match(/res\.cloudinary\.com\/([^/]+)\//);
  if (cloudMatch) {
    cloudName = cloudMatch[1];
  }

  if (!imageUrl.includes("http")) {
    const isRaw = imageUrl.endsWith(".json") || imageUrl.endsWith(".gpx") || imageUrl.endsWith(".csv") || imageUrl.endsWith(".pdf");
    const lastDot = imageUrl.lastIndexOf(".");
    const originalExtension = lastDot !== -1 ? imageUrl.substring(lastDot) : undefined;
    return { publicId: imageUrl, resourceType: isRaw ? "raw" : "image", cloudName, originalExtension };
  }
  if (!imageUrl.includes("cloudinary.com")) {
    return { publicId: null, resourceType: "image", cloudName };
  }

  try {
    // Match /<resource_type>/<delivery_type>/...
    const match = imageUrl.match(/\/(image|raw|video|auto)\/(upload|authenticated|private)\/(?:fl_[^/]+\/)?(?:s--[^/]+--\/)?(.*)/);
    if (!match || match.length < 4) return { publicId: null, resourceType: "image", cloudName };

    let afterUpload = match[3];

    // Strip URL query parameters or hash
    afterUpload = afterUpload.split(/[?#]/)[0];

    // Check for version tag (v\d+), which directly precedes the public_id
    const versionMatch = afterUpload.match(/(?:^|\/)v\d+\/(.*)$/);
    let publicPath = versionMatch ? versionMatch[1] : afterUpload;

    // If no version tag, filter leading transformation segments
    if (!versionMatch) {
      const segments = afterUpload.split("/");
      const cleanSegments: string[] = [];
      let pastTransforms = false;
      for (const seg of segments) {
        if (!pastTransforms) {
          const isFileExt = /\.(jpe?g|png|webp|gif|svg|avif|bmp|tiff|heic|mp4|mov|webm|gpx|json|pdf|csv|txt)$/i.test(seg);
          const isTransform = !isFileExt && /^(?:(?:[a-z]{1,4}|dpr|fps)_[^/]+(?:,[^/]+)*)$/i.test(seg);
          if (isTransform) {
            continue;
          }
          pastTransforms = true;
        }
        cleanSegments.push(seg);
      }
      publicPath = cleanSegments.join("/");
    }

    if (!publicPath) return { publicId: null, resourceType: "image", cloudName };

    const lastDot = publicPath.lastIndexOf(".");
    const originalExtension = lastDot !== -1 ? publicPath.substring(lastDot) : undefined;

    const isRawExtension = /\.(json|gpx|csv|pdf|txt|xml)$/i.test(publicPath);
    const isVideoExtension = /\.(mp4|mov|webm|avi|mkv)$/i.test(publicPath);
    const detectedType = match[1] === "raw" || isRawExtension
      ? "raw"
      : (match[1] === "video" || isVideoExtension ? "video" : "image");

    if (detectedType === "raw") {
      // Raw assets in Cloudinary retain their extension in the publicId
      return { publicId: publicPath, resourceType: "raw", cloudName, originalExtension };
    }

    // For images and videos, strip standard file extension from the publicId
    const cleanPublicId = lastDot !== -1 ? publicPath.substring(0, lastDot) : publicPath;
    return { publicId: cleanPublicId, resourceType: detectedType, cloudName, originalExtension };
  } catch {
    return { publicId: null, resourceType: "image", cloudName };
  }
}

/**
 * Securely deletes an asset from Cloudinary after verifying user ownership.
 */
export async function deleteCloudinaryAsset(
  userId: string,
  publicIdOrUrl: string,
  activityId?: string,
  custom?: { cloudName?: string; apiKey?: string; apiSecret?: string }
): Promise<{ success: boolean; result?: string; error?: string; notConfigured?: boolean }> {
  const { publicId, resourceType, cloudName: urlCloudName, originalExtension } = extractPublicIdAndType(publicIdOrUrl);
  if (!publicId) {
    return { success: false, error: "Identificador público de imagen no válido." };
  }

  // Retrieve user-specific Cloudinary credentials from passed params, Firestore settings, or global server env
  let customCloudName = (custom?.cloudName || "").trim();
  let customApiKey = (custom?.apiKey || "").trim();
  let customApiSecret = (custom?.apiSecret || "").trim();

  if (!customApiKey || !customApiSecret || !customCloudName) {
    try {
      const db = getAdminFirestore();
      if (db) {
        const userDoc = await db.collection("settings").doc(userId).get();
        if (userDoc.exists) {
          const uData = userDoc.data();
          if (!customCloudName && uData?.cloudinaryCloudName) customCloudName = uData.cloudinaryCloudName.trim();
          if (!customApiKey && uData?.cloudinaryApiKey) customApiKey = uData.cloudinaryApiKey.trim();
          if (!customApiSecret && uData?.cloudinaryApiSecret) customApiSecret = uData.cloudinaryApiSecret.trim();
        }
      }
    } catch (dbErr) {
      console.warn("[CloudinaryDelete] Firestore settings lookup note:", dbErr);
    }
  }

  if (!customCloudName && urlCloudName) {
    customCloudName = urlCloudName;
  }

  const { cloudName, apiKey, apiSecret, isConfigured } = getCloudinaryConfig({
    cloudName: customCloudName,
    apiKey: customApiKey,
    apiSecret: customApiSecret,
  });

  if (!isConfigured) {
    return {
      success: false,
      notConfigured: true,
      error: "Cloudinary no está configurado con API Key y API Secret para eliminación automática de fotos.",
    };
  }

  // Authorization Checks:
  // 1) Verify if the public_id starts with the user's isolated folder namespace
  const sanitizedUserId = userId.replace(/[^a-zA-Z0-9_\-]/g, "");
  const userFolderPrefix = `alpine_tracker/${sanitizedUserId}/`;
  const isNamespaceOwned = publicId.startsWith(userFolderPrefix) || publicId.startsWith(`alpine_tracker/${userId}`);

  // 2) If the user provided their own Cloudinary account credentials (API Key & Secret),
  // they are the authenticated owner of the destination cloud bucket.
  const isUserAccountOwner = Boolean(customApiKey && customApiSecret);

  // 3) Check if it belongs to an activity or gear item owned by the user in Firestore
  let isEntityOwned = false;
  if (!isNamespaceOwned && !isUserAccountOwner) {
    try {
      const db = getAdminFirestore();
      if (db) {
        if (activityId) {
          const actDoc = await db.collection("activities").doc(activityId).get();
          if (actDoc.exists) {
            const data = actDoc.data();
            if (data && data.userId === userId) {
              const urls = [data.imageUrl, data.croquisUrl, data.receiptImageUrl, data.gpxUrl, ...(Array.isArray(data.photos) ? data.photos : [])].filter(Boolean);
              if (urls.some((u: any) => typeof u === "string" && (u.includes(publicId) || u === publicIdOrUrl))) {
                isEntityOwned = true;
              }
            }
          }

          if (!isEntityOwned) {
            const gearDoc = await db.collection("gear").doc(activityId).get();
            if (gearDoc.exists) {
              const gData = gearDoc.data();
              if (gData && gData.userId === userId) {
                const gUrls = [gData.imageUrl, gData.receiptImageUrl].filter(Boolean);
                if (gUrls.some((u: any) => typeof u === "string" && (u.includes(publicId) || u === publicIdOrUrl))) {
                  isEntityOwned = true;
                }
              }
            }
          }
        }

        if (!isEntityOwned) {
          const actSnap = await db.collection("activities").where("userId", "==", userId).limit(50).get();
          for (const doc of actSnap.docs) {
            const d = doc.data();
            const allUrls = [d.imageUrl, d.croquisUrl, d.receiptImageUrl, d.gpxUrl, ...(Array.isArray(d.photos) ? d.photos : [])].filter(Boolean);
            if (allUrls.some((u: any) => typeof u === "string" && (u.includes(publicId) || u === publicIdOrUrl))) {
              isEntityOwned = true;
              break;
            }
          }
        }

        if (!isEntityOwned) {
          const gearSnap = await db.collection("gear").where("userId", "==", userId).limit(50).get();
          for (const doc of gearSnap.docs) {
            const gd = doc.data();
            const allUrls = [gd.imageUrl, gd.receiptImageUrl].filter(Boolean);
            if (allUrls.some((u: any) => typeof u === "string" && (u.includes(publicId) || u === publicIdOrUrl))) {
              isEntityOwned = true;
              break;
            }
          }
        }
      }
    } catch (dbErr) {
      console.warn("[CloudinaryDelete] Error verifying asset ownership in Firestore:", dbErr);
    }
  }

  if (!isNamespaceOwned && !isUserAccountOwner && !isEntityOwned) {
    return {
      success: false,
      error: "Acceso denegado: No tienes autorización para eliminar esta imagen.",
    };
  }

  // Internal helper to invoke Cloudinary destroy API with signature
  const executeDestroy = async (targetId: string, endpointType: string) => {
    const timestamp = Math.floor(Date.now() / 1000);
    const signature = generateCloudinarySignature({ public_id: targetId, timestamp }, apiSecret);

    const formData = new URLSearchParams();
    formData.append("public_id", targetId);
    formData.append("timestamp", timestamp.toString());
    formData.append("api_key", apiKey);
    formData.append("signature", signature);

    const destroyEndpoint = endpointType === "raw" ? "raw/destroy" : "image/destroy";
    const response = await fetch(`https://api.cloudinary.com/v1_1/${cloudName}/${destroyEndpoint}`, {
      method: "POST",
      body: formData,
      headers: {
        "Content-Type": "application/x-www-form-urlencoded",
      },
    });

    const data = await response.json().catch(() => ({}));
    return { ok: response.ok, status: response.status, data };
  };

  try {
    // 1st attempt: using detected resource type and clean publicId
    let result = await executeDestroy(publicId, resourceType);

    // If result was "not found", attempt fallback variants:
    if (result.ok && result.data?.result === "not found") {
      if (resourceType === "image" && originalExtension) {
        // Fallback A: Maybe uploaded with extension in public_id
        const retryWithExt = await executeDestroy(`${publicId}${originalExtension}`, "image");
        if (retryWithExt.ok && retryWithExt.data?.result === "ok") {
          return { success: true, result: "ok" };
        }
      }

      // Fallback B: Maybe uploaded as raw resource (or vice-versa)
      const altType = resourceType === "raw" ? "image" : "raw";
      const altId = altType === "raw" && originalExtension && !publicId.endsWith(originalExtension)
        ? `${publicId}${originalExtension}`
        : publicId;
      const retryAlt = await executeDestroy(altId, altType);
      if (retryAlt.ok && retryAlt.data?.result === "ok") {
        return { success: true, result: "ok" };
      }
    }

    if (result.ok && (result.data?.result === "ok" || result.data?.result === "not found")) {
      return { success: true, result: result.data.result };
    }

    return {
      success: false,
      error: result.data?.error?.message || `Error al eliminar en Cloudinary (${result.status}).`,
    };
  } catch (err: any) {
    return { success: false, error: err?.message || "Error de red al conectar con Cloudinary." };
  }
}

/**
 * Validates Cloudinary connection and verifies if credentials allow deleting assets.
 */
export async function verifyCloudinaryConnection(
  userId: string,
  custom?: { cloudName?: string; apiKey?: string; apiSecret?: string }
): Promise<{
  success: boolean;
  message: string;
  isConfigured: boolean;
  canDelete: boolean;
  cloudName?: string;
  error?: string;
}> {
  let customCloudName = custom?.cloudName;
  let customApiKey = custom?.apiKey;
  let customApiSecret = custom?.apiSecret;

  if (!customCloudName || !customApiKey || !customApiSecret) {
    try {
      const db = getAdminFirestore();
      const userDoc = await db.collection("settings").doc(userId).get();
      if (userDoc.exists) {
        const uData = userDoc.data();
        if (!customCloudName && uData?.cloudinaryCloudName) customCloudName = uData.cloudinaryCloudName;
        if (!customApiKey && uData?.cloudinaryApiKey) customApiKey = uData.cloudinaryApiKey;
        if (!customApiSecret && uData?.cloudinaryApiSecret) customApiSecret = uData.cloudinaryApiSecret;
      }
    } catch (_) {}
  }

  const { cloudName, apiKey, apiSecret } = getCloudinaryConfig({
    cloudName: customCloudName,
    apiKey: customApiKey,
    apiSecret: customApiSecret,
  });

  if (!cloudName) {
    return {
      success: false,
      isConfigured: false,
      canDelete: false,
      message: "Falta configurar el Cloud Name de Cloudinary.",
    };
  }

  if (!apiKey || !apiSecret) {
    return {
      success: true,
      isConfigured: false,
      canDelete: false,
      cloudName,
      message: "Cloud Name presente (permite subidas no firmadas). Para habilitar el borrado automático de fotos, ingresa también tu API Key y API Secret.",
    };
  }

  // Ping Cloudinary Admin API with Basic Authentication to verify API Key & Secret
  try {
    const authHeader = `Basic ${Buffer.from(`${apiKey}:${apiSecret}`).toString("base64")}`;
    const pingRes = await fetch(`https://api.cloudinary.com/v1_1/${cloudName}/ping`, {
      method: "GET",
      headers: {
        Authorization: authHeader,
      },
    });

    if (pingRes.ok) {
      return {
        success: true,
        isConfigured: true,
        canDelete: true,
        cloudName,
        message: "Conexión con Cloudinary verificada con éxito. El borrado automático de fotos está 100% operativo.",
      };
    }

    const errorData = await pingRes.json().catch(() => ({}));
    const errDetail = errorData.error?.message || pingRes.statusText;
    return {
      success: false,
      isConfigured: true,
      canDelete: false,
      cloudName,
      error: `Error de autenticación con Cloudinary (${pingRes.status}): ${errDetail}`,
      message: "Las credenciales no fueron aceptadas por Cloudinary. Revisa el Cloud Name, API Key y API Secret.",
    };
  } catch (err: any) {
    return {
      success: false,
      isConfigured: true,
      canDelete: false,
      cloudName,
      error: err?.message || "No se pudo contactar con los servidores de Cloudinary.",
      message: "Error de red al comprobar credenciales de Cloudinary.",
    };
  }
}
