import { Capacitor, CapacitorHttp } from '@capacitor/core';

if (Capacitor.isNativePlatform()) {
  const originalFetch = window.fetch;
  window.fetch = async function (resource: RequestInfo | URL, options?: RequestInit): Promise<Response> {
    let url = '';
    if (typeof resource === 'string') {
      url = resource;
    } else if (resource instanceof URL) {
      url = resource.toString();
    } else if (resource && (resource as any).url) {
      url = (resource as any).url;
    }

    // Omitimos la interceptación nativa (usamos el fetch original de la WebView) para:
    // 1. Firebase/Google APIs (evita bloqueos de gRPC/Port 443)
    // 2. Subidas a Cloudinary
    // 3. Cualquier petición que use FormData (CapacitorHttp no soporta FormData y corrompe los archivos)
    const isFirebase = url.includes('googleapis.com') || url.includes('firebase');
    const isCloudinary = url.includes('cloudinary.com');
    const isFormData = options?.body instanceof FormData;
    const isGeocoding = url.includes('openstreetmap.org') || url.includes('komoot.io');
    if (isFirebase || isCloudinary || isFormData || isGeocoding) {
      return originalFetch.apply(this, arguments as any);
    }

    // Usamos CapacitorHttp explícito para Strava y peticiones a nuestro Backend
    try {
      const nativeOptions: any = {
        url,
        method: options?.method || 'GET',
        headers: options?.headers as any,
      };

      if (options?.body) {
        if (typeof options.body === 'string') {
          try {
            nativeOptions.data = JSON.parse(options.body);
          } catch {
            nativeOptions.data = options.body;
          }
        } else {
          nativeOptions.data = options.body;
        }
      }

      const nativeRes = await CapacitorHttp.request(nativeOptions);
      const responseHeaders = new Headers();

      if (nativeRes.headers) {
        Object.entries(nativeRes.headers).forEach(([key, val]) => {
          responseHeaders.append(key, val as string);
        });
      }

      const responseBody = typeof nativeRes.data === 'string' 
        ? nativeRes.data 
        : JSON.stringify(nativeRes.data);

      return new Response(responseBody, {
        status: nativeRes.status,
        statusText: String(nativeRes.status),
        headers: responseHeaders,
      });
    } catch (err) {
      console.warn("Selective CapacitorHttp fallback to original fetch:", err);
      return originalFetch.apply(this, arguments as any);
    }
  };
}
