# Auditoría de Seguridad, Privacidad y Producción Móvil - Alpine Tracker
**Fecha:** 2026-09-02  
**Autor:** Senior Security, Privacy & Production Mobile Engineer  
**Objetivo:** Erradicación total de secretos en cliente/Firestore, proxy backend seguro, sanitización EXIF de imágenes, control de sesiones Garmin/Strava y política de retención/borrado.

---

## 1. Inventario Exhaustivo de Datos Sensibles

| Tipo de Dato | Ubicaciones Anteriores (Vulnerables) | Destino Seguro / Mitigación Obligatoria | Clasificación de Seguridad |
|---|---|---|---|
| **Cloudinary API Secret** | `localStorage.cloudinaryApiSecret`, Firestore `settings.cloudinaryApiSecret`, UI inputs en `Settings.tsx` | Eliminado del cliente y Firestore. Reside ÚNICAMENTE en variable de entorno backend (`CLOUDINARY_API_SECRET`). Se proveen endpoints firmados en servidor para subida y borrado. | **CRÍTICO** |
| **Cloudinary API Key** | `localStorage.cloudinaryApiKey`, Firestore `settings.cloudinaryApiKey` | Eliminado de `localStorage` y Firestore. Reside en backend (`CLOUDINARY_API_KEY`) para firma HMAC-SHA1. | **ALTO** |
| **Gemini API Key** | `localStorage.aiApiKey`, Firestore `settings.aiApiKey`, parámetro HTTP `userApiKey` | Eliminado de `localStorage`, Firestore y cuerpos HTTP de cliente. Reside en servidor (`GEMINI_API_KEY`) mediante `/api/ai/extract-activity-from-url` o `/api/ai/proxy`. | **CRÍTICO** |
| **Tokens Strava (Access / Refresh)** | `localStorage.pending_strava_tokens`, Firestore `settings.stravaConfig.accessToken`, URLs query strings (`?stravaToken=...`) | Eliminados de `localStorage` y query strings. Cifrados con AES-256-GCM en Firestore (`encryptedAccessToken`, `encryptedRefreshToken`) con clave de servidor `STRAVA_TOKEN_ENCRYPTION_KEY`. Servidor nunca devuelve tokens en JSON ni los acepta en query string. | **CRÍTICO** |
| **Secretos Strava (Custom Client Secret)** | `localStorage`, Firestore `settings.stravaCustomClientSecret` | Eliminados del cliente y Firestore. Residen exclusivamente en el backend (`STRAVA_CLIENT_SECRET`). | **CRÍTICO** |
| **Credenciales Garmin (Email y Contraseña)** | En memoria cliente, campos de entrada en `Settings.tsx` | NUNCA persistir contraseña en ningún medio (ni disco, ni Firestore, ni `localStorage`). Uso efímero en memoria solo durante la llamada autenticada. | **CRÍTICO** |
| **Sesiones Garmin (garth tokens)** | `.garmin_sessions/` sin cifrar, `localStorage.garmin_session_files`, Firestore `garmin_sessions/{hash}` y `settings.garminConfig.sessionFiles` | Eliminados de `localStorage` y Firestore plano. Requieren consentimiento explícito (`garminSessionConsent: true`). Si hay consentimiento, cifrado AES-256-GCM exclusivo en backend. Si no hay consentimiento, memoria volátil con TTL efímero. | **CRÍTICO** |
| **Metadatos EXIF / GPS en Fotos** | Fotos subidas directamente a Cloudinary o guardadas en `IndexedDB` con tags EXIF (GPSLatitude, GPSLongitude, Camera Serial, Timestamp) | Sanitización obligatoria antes de la subida: eliminación de bloques EXIF/GPS en cliente mediante re-codificación en canvas y validación en backend. | **ALTO** |
| **URLs de Imágenes Privadas** | URLs públicas estáticas directas de Cloudinary almacenadas en actividades privadas | Para actividades privadas, las URLs no deben ser predecibles ni permanentes públicas sin control de acceso. Borrado automático en Cloudinary al borrar la actividad. | **ALTO** |
| **Coordenadas GPS y GPX Tracks** | Firestore `activities.gpxTrack`, `activities/{id}/tracks`, `IndexedDB.OfflineQueueDB` | Restringidos a propietario o usuarios compartidos (UID-based). Excluidos de lecturas públicas (`isPermittedPublicActivity`). Validación estricta anti-XXE y rangos de lat/lng (-90..90, -180..180). | **ALTO** |
| **Métricas de Salud (HR, Calorías)** | Firestore `activities.healthMetrics`, `heartRate`, `calories` | Privacidad médica estricta. Excluidos terminantemente de cualquier lectura pública en Firestore rules. | **ALTO** |
| **Correos y UIDs de Usuarios** | Firestore `partnerEmails`, `partnerUids`, `userEmail` | Protección anti-enumeración de usuarios. Solo visibles para participantes de la actividad. | **MEDIO** |

---

## 2. Mapa de Flujos de Autenticación y Autorización

```
[ Cliente Web / Móvil ]
        │
        ├── 1. Firebase Auth (Google / Email) ──> Firebase ID Token (JWT con firma asimétrica de Google)
        │
        ├── 2. Solicitudes Backend (/api/*)
        │       │ (Header: Authorization: Bearer <Firebase_ID_Token>)
        │       ▼
        │   [ authMiddleware.ts (requireFirebaseUser) ]
        │       ├── admin.auth().verifyIdToken(token)
        │       ├── Inyección de req.user (uid, email)
        │       ├── Verificación de pertenencia estricta (req.user.uid == targetUserId)
        │       └── Rechazo inmediato (401 / 403) ante cualquier anomalía
        │
        ├── 3. Servicio Strava
        │       ├── Iniciar OAuth: GET /api/auth/strava/url (asocia state a req.user.uid)
        │       ├── Callback: GET /api/auth/strava/callback?code=...&state=...
        │       │     ├── Intercambio de código por tokens con API oficial de Strava
        │       │     ├── Cifrado AES-256-GCM en backend (iv, authTag, encryptedData)
        │       │     ├── Guardado en Firestore privado del usuario (/settings/{uid})
        │       │     └── Respuesta sin tokens: postMessage seguro a ventana origen
        │       ├── Consulta: GET /api/strava/activities (Backend descifra internamente y consulta Strava)
        │       └── Desconexión: POST /api/auth/strava/disconnect (Revocación + borrado seguro)
        │
        ├── 4. Servicio Garmin
        │       ├── POST /api/garmin/test o /api/garmin/activities (con Firebase ID token)
        │       ├── Body: email, password (efímero, NO guardado), garminSessionConsent (bool)
        │       ├── Backend ejecuta autenticación en memoria
        │       ├── Si garminSessionConsent == true: Cifra tokens de sesión con AES-256-GCM en backend
        │       ├── Si garminSessionConsent == false: Conserva sesión SOLO en memoria RAM con TTL
        │       └── NUNCA devuelve sessionFiles al cliente ni guarda contraseña
        │
        ├── 5. Servicio Cloudinary
        │       ├── POST /api/cloudinary/sign (con Firebase ID token)
        │       │     ├── Valida parámetros (folder, timestamp, eager, tags)
        │       │     └── Genera firma HMAC-SHA1 en backend con CLOUDINARY_API_SECRET
        │       │     └── Cliente realiza upload directo a Cloudinary usando la firma
        │       ├── POST /api/cloudinary/delete (con Firebase ID token)
        │       │     ├── Valida que la imagen pertenezca a una actividad propiedad del usuario
        │       │     └── Ejecuta borrado firmado desde el backend con API Secret
        │
        └── 6. Servicio Gemini AI
                ├── POST /api/ai/extract-activity-from-url (con Firebase ID token)
                └── Backend invoca Google GenAI SDK con GEMINI_API_KEY del servidor
```

---

## 3. Matriz de Riesgos

| ID | Riesgo | Severidad | Impacto | Vector de Ataque | Mitigación Implementada |
|---|---|---|---|---|---|
| **RSK-01** | Exposición de `cloudinaryApiSecret` en cliente (`localStorage`, Firestore y UI) | **CRÍTICA** | Compromiso total de la cuenta Cloudinary; borrado o inyección de activos de todos los usuarios. | Lectura de `localStorage`, inspección de Firestore rules o DevTools. | Eliminar completamente `cloudinaryApiSecret` de cliente y Firestore. Servicio backend `/api/cloudinary/sign` y `/api/cloudinary/delete`. Script de migración. |
| **RSK-02** | Exposición de `aiApiKey` (Gemini) en `localStorage` y Firestore | **CRÍTICA** | Robo de cuota de API de Google Gemini, facturación no autorizada, abuso de IA. | Robo vía XSS, inspección local o volcado de Firestore `settings`. | Erradicación total en cliente y Firestore. Todas las llamadas a Gemini se canalizan exclusivamente por backend con `GEMINI_API_KEY`. Script de migración. |
| **RSK-03** | Credenciales y sesiones de Garmin almacenadas sin cifrar en `.garmin_sessions/` y `localStorage` | **CRÍTICA** | Suplantación de identidad en Garmin Connect, robo de credenciales y rutas privadas. | Acceso físico, volcado de base de datos o lectura de `localStorage.garmin_session_files`. | Jamás persistir contraseña. Exigir consentimiento explícito para sesión. Cifrar sesiones con AES-256-GCM. Limpiar `localStorage`. |
| **RSK-04** | Tokens de Strava en query strings (`?stravaToken=...`) y `localStorage` | **CRÍTICA** | Filtración en logs de servidor, historial del navegador, referrers HTTP. | Inspección de URLs y logs web. | Eliminar soporte de `stravaToken` en query string. Cifrado AES-256-GCM en Firestore. Acceso interno exclusivo en backend. |
| **RSK-05** | Fuga de privacidad por metadatos EXIF (coordenadas GPS de escalador/domicilio) en fotos | **ALTA** | Descubrimiento de ubicación privada, vivienda o sectores protegidos. | Descarga de foto y extracción de cabeceras EXIF GPS. | Módulo cliente/servidor de sanitización EXIF mediante re-renderizado Canvas/strip de metadatos antes de subir. |
| **RSK-06** | Fotos huérfanas retenidas indefinidamente tras eliminar una actividad | **ALTA** | Costes de almacenamiento y permanencia de datos privados del usuario tras solicitar borrado. | Eliminación de actividad sin desencadenar borrado en CDN Cloudinary. | Orquestador de eliminación: al borrar actividad se invoca borrado en Cloudinary para todas sus imágenes asociadas. |
| **RSK-07** | Fuga de rutas privadas mediante URLs estáticas predecibles en CDN | **ALTA** | Exposición no intencionada de actividades privadas. | Acceso directo a URLs de Cloudinary sin autenticación. | Generación de nombres aleatorios no predecibles (UUIDv4) con carpetas por usuario y opción de proxy/signed delivery. |
| **RSK-08** | Secretos residuales en Firestore y `localStorage` de usuarios existentes | **ALTA** | Persistencia de tokens desactualizados o secretos expuestos antes del parche. | Consulta de documentos antiguos de `settings`. | Tarea de migración automatizada en el arranque/login que elimina campos sensibles de Firestore y `localStorage`, alertando al usuario si debe reconectar. |
