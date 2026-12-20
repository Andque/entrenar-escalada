"""
Microservicio FastAPI para integración con Garmin Connect.
Sirve como proxy backend entre la aplicación Express/React y la API no oficial de Garmin Connect
utilizando garminconnect >= 0.2.21 y garth >= 0.4.45.
"""

import os
import sys
import time
import logging
import hashlib
import shutil
from datetime import datetime
from typing import Optional, List, Dict, Any

from fastapi import FastAPI, HTTPException, Body
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel
import garminconnect
from garminconnect import (
    Garmin,
    GarminConnectAuthenticationError,
    GarminConnectConnectionError,
    GarminConnectTooManyRequestsError,
)
import garth

try:
    from garminconnect import GarminConnectMfaRequiredError
except ImportError:
    class GarminConnectMfaRequiredError(Exception):
        pass

def _is_rate_limited(exc: Exception) -> bool:
    if isinstance(exc, GarminConnectTooManyRequestsError):
        return True
    msg = str(exc).lower()
    return (
        "429" in msg
        or "too many requests" in msg
        or "rate limit" in msg
        or "ratelimit" in msg
        or "ip rate limited" in msg
    )

# Configuración de logging detallado
logging.basicConfig(
    level=logging.INFO,
    format="[%(asctime)s] [%(levelname)s] [Garmin Service] %(message)s",
    datefmt="%Y-%m-%d %H:%M:%S",
    stream=sys.stdout
)
logger = logging.getLogger("garmin_service")

app = FastAPI(
    title="Microservicio Garmin Connect FastAPI",
    description="Proxy para sincronización con Garmin Connect mediante garminconnect y garth"
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# ------------------------------------------------------------------------------
# Modelos Pydantic de entrada
# ------------------------------------------------------------------------------

class Credentials(BaseModel):
    email: str
    password: Optional[str] = ""
    sessionFiles: Optional[Dict[str, str]] = None

class ActivitiesRequest(BaseModel):
    email: str
    password: Optional[str] = ""
    sessionFiles: Optional[Dict[str, str]] = None
    limit: Optional[int] = 20
    forceRefresh: Optional[bool] = False

class StatsRequest(BaseModel):
    email: str
    password: Optional[str] = ""
    sessionFiles: Optional[Dict[str, str]] = None
    date: Optional[str] = None
    forceRefresh: Optional[bool] = False

class MfaRequest(BaseModel):
    email: Optional[str] = None
    mfa_code: Optional[str] = None

# ------------------------------------------------------------------------------
# User-Agent Móvil Oficial
# ------------------------------------------------------------------------------

def configure_garth_user_agent():
    ua = "GarminConnect/4.75 Android"
    try:
        if hasattr(garth, "client"):
            garth.client.USER_AGENT = ua
            if hasattr(garth.client, "sess") and hasattr(garth.client.sess, "headers"):
                garth.client.sess.headers["User-Agent"] = ua
        if hasattr(garth, "USER_AGENT"):
            garth.USER_AGENT = ua
    except Exception as e:
        logger.warning(f"Error al configurar User-Agent en garth: {e}")

configure_garth_user_agent()

# ------------------------------------------------------------------------------
# Caché en memoria: email -> (Garmin_instance, timestamp)
# TTL: 25 minutos (1500 segundos)
# ------------------------------------------------------------------------------

clients_cache: Dict[str, tuple[Garmin, float]] = {}
CLIENT_CACHE_TTL = 25 * 60

# ------------------------------------------------------------------------------
# Utilidades de Sesión, Reintentos y MFA
# ------------------------------------------------------------------------------

def get_session_dir(email: str) -> str:
    """Retorna la ruta del directorio persistente para los tokens de garth de un email."""
    email_clean = email.lower().strip()
    email_hash = hashlib.sha256(email_clean.encode("utf-8")).hexdigest()
    session_dir = os.path.join(".garmin_sessions", email_hash)
    os.makedirs(session_dir, exist_ok=True)
    return session_dir

def get_session_files_data(session_dir: str) -> Dict[str, str]:
    """Lee y devuelve los archivos de sesión guardados como diccionario filename -> content."""
    files_data = {}
    if os.path.exists(session_dir):
        try:
            for fname in os.listdir(session_dir):
                fpath = os.path.join(session_dir, fname)
                if os.path.isfile(fpath) and os.path.getsize(fpath) > 0:
                    with open(fpath, "r", encoding="utf-8") as f:
                        content = f.read()
                        if content.strip():
                            files_data[fname] = content
        except Exception as e:
            logger.warning(f"Error al leer archivos de sesión en {session_dir}: {e}")
    return files_data

def validate_and_clean_session_dir(session_dir: str) -> bool:
    """
    Verifica que el directorio de sesión exista, contenga archivos y NINGUNO sea de 0 bytes.
    Si hay archivos de 0 bytes o corruptos, elimina la carpeta para evitar JSONDecodeError.
    """
    if not os.path.exists(session_dir):
        return False
    try:
        files = [f for f in os.listdir(session_dir) if os.path.isfile(os.path.join(session_dir, f))]
        if not files:
            return False
        for f in files:
            file_path = os.path.join(session_dir, f)
            if os.path.getsize(file_path) == 0:
                logger.warning(f"Archivo de sesión de 0 bytes detectado ({f}). Limpiando directorio {session_dir}.")
                shutil.rmtree(session_dir, ignore_errors=True)
                os.makedirs(session_dir, exist_ok=True)
                return False
        return True
    except Exception as e:
        logger.error(f"Error al validar directorio de sesión {session_dir}: {e}")
        return False

def check_mfa_error(e: Exception) -> None:
    """
    Inspecciona si el error se debe a la exigencia de MFA / 2FA / TOTP / Verificación.
    Lanza HTTPException 401 específica si se detecta MFA.
    """
    if isinstance(e, GarminConnectMfaRequiredError):
        logger.warning(f"GarminConnectMfaRequiredError detectado: {e}")
        raise HTTPException(
            status_code=401,
            detail="MFA_REQUIRED: La cuenta de Garmin Connect tiene activada la verificación en dos pasos (2FA/MFA). Para permitir la sincronización, desactiva temporalmente la verificación en dos pasos en la configuración de seguridad de tu cuenta en Garmin.com."
        )
    err_str = str(e)
    err_lower = err_str.lower()
    mfa_keywords = ["mfa", "needs_mfa", "two-factor", "2fa", "totp", "verif", "factor"]
    
    if any(keyword in err_lower for keyword in mfa_keywords):
        logger.warning(f"MFA/2FA requerido para la cuenta. Detalle: {err_str}")
        raise HTTPException(
            status_code=401,
            detail="MFA_REQUIRED: La cuenta de Garmin Connect tiene activada la verificación en dos pasos (2FA/MFA). Para permitir la sincronización, desactiva temporalmente la verificación en dos pasos en la configuración de seguridad de tu cuenta en Garmin.com."
        )

def execute_with_retry(func, *args, **kwargs):
    """
    Ejecuta una función reintentando con delays de [2, 5, 12] segundos ante errores de conexión/red.
    NO reintenta en errores 429, 401 o MFA.
    """
    delays = [2, 5, 12]
    last_exception = None
    
    for attempt, delay in enumerate([0] + delays):
        if delay > 0:
            logger.info(f"Reintentando llamada a Garmin tras error de red (intento {attempt}/{len(delays)}). Esperando {delay}s...")
            time.sleep(delay)
        try:
            return func(*args, **kwargs)
        except Exception as e:
            err_lower = str(e).lower()
            # 429 Rate limit -> NO reintentar aquí
            if _is_rate_limited(e):
                raise e
            # MFA -> NO reintentar
            if isinstance(e, GarminConnectMfaRequiredError) or any(k in err_lower for k in ["mfa", "needs_mfa", "two-factor", "2fa", "totp", "verif", "factor"]):
                raise e
            # 401 Unauthorized -> NO reintentar
            if isinstance(e, GarminConnectAuthenticationError) or "401" in err_lower or "unauthorized" in err_lower or "credentials" in err_lower:
                raise e
            last_exception = e
            
    if last_exception:
        raise last_exception

def get_garmin_client(
    email: str,
    password: str = "",
    session_files: Optional[Dict[str, str]] = None,
    force_refresh: bool = False
) -> Garmin:
    """
    Obtiene una instancia autenticada de Garmin usando python-garminconnect (cyberjunky).
    Utiliza caché en memoria (25 min), persistencia garth/tokenstore en .garmin_sessions/<hash>,
    restaura sessionFiles si vienen en la petición POST,
    y realiza login con client.login(session_dir) guardando tokens automáticamente.
    """
    configure_garth_user_agent()
    now = time.time()
    cache_key = email.lower().strip()
    session_dir = get_session_dir(email)

    # 0. Si se pasaron session_files en el cuerpo de la petición POST, restaurarlos
    if session_files and isinstance(session_files, dict):
        try:
            os.makedirs(session_dir, exist_ok=True)
            written = 0
            for fname, fcontent in session_files.items():
                if isinstance(fcontent, str) and fcontent.strip():
                    fpath = os.path.join(session_dir, fname)
                    with open(fpath, "w", encoding="utf-8") as f:
                        f.write(fcontent)
                    written += 1
            if written > 0:
                logger.info(f"Restaurados {written} archivos de sesión recibidos en la petición POST para {cache_key}")
        except Exception as e:
            logger.warning(f"Error al escribir session_files para {cache_key}: {e}")

    # 1. Comprobar caché en memoria
    if not force_refresh and cache_key in clients_cache:
        client, timestamp = clients_cache[cache_key]
        if now - timestamp < CLIENT_CACHE_TTL:
            logger.info(f"Reusando cliente de Garmin desde caché en memoria para {cache_key}")
            return client

    # 2. Intentar garth.load() desde disco sin re-login por contraseña
    if not force_refresh and validate_and_clean_session_dir(session_dir):
        try:
            logger.info(f"Cargando tokens de sesión con client.garth.load('{session_dir}') para {cache_key}")
            client = Garmin(email, password or "")
            configure_garth_user_agent()
            client.garth.load(session_dir)
            clients_cache[cache_key] = (client, now)
            return client
        except Exception as e:
            err_str = str(e)
            logger.warning(f"Fallo al cargar tokens con garth.load para {cache_key}: {err_str}")
            check_mfa_error(e)
            if _is_rate_limited(e):
                logger.error(f"429 Too Many Requests detectado durante garth.load para {cache_key}. NO se purga la sesión.")
                raise HTTPException(
                    status_code=429,
                    detail="429 Too Many Requests: Límite de peticiones de Garmin Connect alcanzado. Por favor, reintenta más tarde."
                )
            # Purga en errores normales de sesión para permitir login fresco si se incluyó contraseña
            shutil.rmtree(session_dir, ignore_errors=True)
            os.makedirs(session_dir, exist_ok=True)

    # Si no hay contraseña válida disponible y falló la carga por tokens
    if not password or not password.strip():
        raise HTTPException(
            status_code=401,
            detail="La sesión guardada de Garmin ha expirado o no es válida. Por favor, vuelve a ingresar tu contraseña para conectar de nuevo."
        )

    # 3. Login con python-garminconnect (client.login(tokenstore))
    try:
        logger.info(f"Iniciando login fresco en Garmin Connect para {cache_key}")
        
        def _do_login():
            configure_garth_user_agent()
            c = Garmin(email, password)
            if hasattr(c, "garth") and hasattr(c.garth, "client"):
                c.garth.client.USER_AGENT = "GarminConnect/4.75 Android"
            try:
                c.login(session_dir)
            except Exception as login_err:
                check_mfa_error(login_err)
                if _is_rate_limited(login_err):
                    logger.warning(f"429 Rate limit detectado en login fresco para {cache_key}. Esperando 3s antes de reintentar...")
                    time.sleep(3)
                    c = Garmin(email, password)
                    configure_garth_user_agent()
                    c.login(session_dir)
                else:
                    raise login_err

            # Si garth.dump no se invocó automáticamente por tokenstore, asegurar la persistencia
            try:
                c.garth.dump(session_dir)
            except Exception:
                pass
            return c

        client = execute_with_retry(_do_login)
        logger.info(f"Login exitoso y tokens guardados en {session_dir}")
        clients_cache[cache_key] = (client, now)
        return client

    except HTTPException:
        raise
    except GarminConnectMfaRequiredError as mfa_err:
        check_mfa_error(mfa_err)
        raise HTTPException(
            status_code=401,
            detail="MFA_REQUIRED: La cuenta de Garmin Connect requiere verificación en dos pasos (2FA/MFA)."
        )
    except GarminConnectAuthenticationError as auth_err:
        logger.warning(f"GarminConnectAuthenticationError para {cache_key}: {auth_err}")
        raise HTTPException(
            status_code=401,
            detail="Credenciales de Garmin Connect incorrectas o sesión no autorizada."
        )
    except GarminConnectTooManyRequestsError as rate_err:
        logger.error(f"GarminConnectTooManyRequestsError para {cache_key}: {rate_err}")
        raise HTTPException(
            status_code=429,
            detail="429 Too Many Requests: Límite de peticiones de Garmin Connect alcanzado. Por favor, reintenta más tarde."
        )
    except GarminConnectConnectionError as conn_err:
        logger.error(f"GarminConnectConnectionError para {cache_key}: {conn_err}")
        raise HTTPException(
            status_code=503,
            detail="Error de conexión con los servidores de Garmin Connect. Por favor, reintenta en unos minutos."
        )
    except Exception as e:
        check_mfa_error(e)
        if _is_rate_limited(e):
            raise HTTPException(
                status_code=429,
                detail="429 Too Many Requests: Límite de peticiones de Garmin Connect alcanzado. Por favor, reintenta más tarde."
            )
        err_str = str(e)
        if "401" in err_str or "unauthorized" in err_str.lower() or "credentials" in err_str.lower():
            raise HTTPException(
                status_code=401,
                detail="Credenciales de Garmin Connect incorrectas o sesión no autorizada."
            )
        else:
            raise HTTPException(
                status_code=400,
                detail=f"Error al autenticar en Garmin Connect: {err_str}"
            )

# ------------------------------------------------------------------------------
# Endpoints FastAPI (Soportan tanto /garmin/... como /api/garmin/... y /health)
# ------------------------------------------------------------------------------

@app.get("/")
@app.get("/health")
@app.get("/garmin/health")
@app.get("/api/garmin/health")
def health_check():
    """Retorna la salud del microservicio, versión instalada de garminconnect y sesiones en caché."""
    version = getattr(garminconnect, "__version__", ">=0.2.21")
    return {
        "status": "ok",
        "garminconnect_version": version,
        "cached_sessions": len(clients_cache)
    }

@app.post("/garmin/login")
@app.post("/api/garmin/login")
def login(creds: Credentials):
    """
    Inicia sesión en Garmin Connect, valida credenciales y persiste tokens garth.
    """
    client = get_garmin_client(creds.email, creds.password or "", session_files=creds.sessionFiles)
    full_name = "Usuario Garmin"
    try:
        full_name = client.get_full_name() or "Usuario Garmin"
    except Exception:
        try:
            profile = client.get_user_profile()
            full_name = profile.get("fullName") or profile.get("userName") or profile.get("username") or "Usuario Garmin"
        except Exception:
            pass

    session_files_data = get_session_files_data(get_session_dir(creds.email))
    res_data = {
        "success": True,
        "email": creds.email,
        "fullName": full_name
    }
    if session_files_data:
        res_data["sessionFiles"] = session_files_data
    return res_data

@app.post("/garmin/activities")
@app.post("/api/garmin/activities")
def get_activities(req: ActivitiesRequest):
    """
    Recupera las actividades recientes de Garmin Connect formateadas en formato estandarizado.
    """
    client = get_garmin_client(req.email, req.password or "", session_files=req.sessionFiles, force_refresh=req.forceRefresh or False)
    limit_num = req.limit if req.limit and req.limit > 0 else 20

    def _fetch_acts():
        return client.get_activities(0, limit_num)

    try:
        raw_acts = execute_with_retry(_fetch_acts)
    except HTTPException:
        raise
    except Exception as e:
        check_mfa_error(e)
        if _is_rate_limited(e):
            raise HTTPException(
                status_code=429,
                detail="429 Too Many Requests: Límite de peticiones de Garmin Connect alcanzado. Por favor, reintenta más tarde."
            )
        err_str = str(e)
        if "401" in err_str or "unauthorized" in err_str.lower():
            raise HTTPException(status_code=401, detail="No autorizado en Garmin Connect (401).")
        else:
            raise HTTPException(status_code=400, detail=f"Error al obtener actividades de Garmin: {err_str}")

    activities = []
    if isinstance(raw_acts, list):
        for act in raw_acts:
            type_key = "other"
            act_type = act.get("activityType")
            if isinstance(act_type, dict):
                type_key = act_type.get("typeKey", "other")
            elif isinstance(act_type, str):
                type_key = act_type

            act_id = act.get("activityId", "")

            activities.append({
                "id": str(act_id),
                "name": act.get("activityName") or "Actividad Garmin",
                "type": type_key,
                "startTime": act.get("startTimeLocal") or act.get("startTimeGMT"),
                "distance": float(act.get("distance") or 0),       # metros
                "duration": float(act.get("duration") or 0),       # segundos
                "elapsedDuration": float(act.get("elapsedDuration") or 0),
                "elevationGain": float(act.get("elevationGain") or 0),
                "averageSpeed": float(act.get("averageSpeed") or 0), # m/s
                "maxSpeed": float(act.get("maxSpeed") or 0),
                "averageHR": act.get("averageHR") or act.get("averageHeartRate"),
                "maxHR": act.get("maxHR") or act.get("maxHeartRate"),
                "calories": act.get("calories"),
                "referenceUrl": f"https://connect.garmin.com/modern/activity/{act_id}"
            })

    session_files_data = get_session_files_data(get_session_dir(req.email))
    res_data = {
        "success": True,
        "activities": activities,
        "count": len(activities)
    }
    if session_files_data:
        res_data["sessionFiles"] = session_files_data
    return res_data

@app.post("/garmin/stats")
@app.post("/api/garmin/stats")
def get_stats(req: StatsRequest):
    """
    Obtiene las estadísticas diarias del usuario para la fecha indicada (o el día de hoy).
    """
    client = get_garmin_client(req.email, req.password or "", session_files=req.sessionFiles, force_refresh=req.forceRefresh or False)
    target_date = req.date or datetime.now().strftime("%Y-%m-%d")

    def _fetch_summary():
        try:
            return client.get_user_summary(target_date)
        except Exception as e:
            logger.warning(f"Error en get_user_summary para {target_date}: {e}")
            return None

    try:
        summary = execute_with_retry(_fetch_summary)
    except HTTPException:
        raise
    except Exception as e:
        check_mfa_error(e)
        if _is_rate_limited(e):
            raise HTTPException(
                status_code=429,
                detail="429 Too Many Requests: Límite de peticiones de Garmin Connect alcanzado."
            )
        err_str = str(e)
        if "401" in err_str or "unauthorized" in err_str.lower():
            raise HTTPException(status_code=401, detail="No autorizado en Garmin Connect (401).")
        else:
            raise HTTPException(status_code=400, detail=f"Error al obtener estadísticas: {err_str}")

    steps = 0
    calories = 0
    distanceMeters = 0.0
    averageHeartRate = None

    if summary and isinstance(summary, dict):
        steps = int(summary.get("totalSteps") or 0)
        calories = int(summary.get("totalKilocalories") or summary.get("activeKilocalories") or 0)
        distanceMeters = float(summary.get("totalDistanceMeters") or 0.0)
        averageHeartRate = summary.get("restingHeartRate") or summary.get("averageHeartRate")

    session_files_data = get_session_files_data(get_session_dir(req.email))
    res_data = {
        "success": True,
        "date": target_date,
        "steps": steps,
        "calories": calories,
        "distanceMeters": distanceMeters,
        "averageHeartRate": averageHeartRate
    }
    if session_files_data:
        res_data["sessionFiles"] = session_files_data
    return res_data

@app.post("/garmin/test")
@app.post("/api/garmin/test")
def test_garmin(creds: Credentials):
    """
    Diagnóstico completo de integración con Garmin Connect.
    Verifica perfil, pasos de hoy y las últimas 5 actividades.
    """
    client = get_garmin_client(creds.email, creds.password or "", session_files=creds.sessionFiles)

    full_name = "Usuario Garmin"
    try:
        full_name = client.get_full_name() or "Usuario Garmin"
    except Exception:
        try:
            profile = client.get_user_profile()
            full_name = profile.get("fullName") or profile.get("userName") or profile.get("username") or "Usuario Garmin"
        except Exception:
            pass

    today_str = datetime.now().strftime("%Y-%m-%d")
    steps = 0
    try:
        summary = client.get_user_summary(today_str)
        if summary and isinstance(summary, dict) and "totalSteps" in summary:
            steps = int(summary["totalSteps"])
    except Exception as e:
        if _is_rate_limited(e):
            raise HTTPException(
                status_code=429,
                detail="429 Too Many Requests: Límite de peticiones de Garmin Connect alcanzado."
            )
        logger.warning(f"Error al consultar pasos de hoy para test: {e}")

    recent_activities = []
    try:
        raw_acts = client.get_activities(0, 5)
        if isinstance(raw_acts, list):
            for act in raw_acts:
                type_key = "other"
                act_type = act.get("activityType")
                if isinstance(act_type, dict):
                    type_key = act_type.get("typeKey", "other")
                elif isinstance(act_type, str):
                    type_key = act_type

                act_id = act.get("activityId", "")

                recent_activities.append({
                    "id": str(act_id),
                    "name": act.get("activityName") or "Actividad Garmin",
                    "type": type_key,
                    "startTime": act.get("startTimeLocal") or act.get("startTimeGMT"),
                    "distance": float(act.get("distance") or 0),
                    "duration": float(act.get("duration") or 0),
                    "elapsedDuration": float(act.get("elapsedDuration") or 0),
                    "elevationGain": float(act.get("elevationGain") or 0),
                    "averageSpeed": float(act.get("averageSpeed") or 0),
                    "maxSpeed": float(act.get("maxSpeed") or 0),
                    "averageHR": act.get("averageHR") or act.get("averageHeartRate"),
                    "maxHR": act.get("maxHR") or act.get("maxHeartRate"),
                    "calories": act.get("calories"),
                    "referenceUrl": f"https://connect.garmin.com/modern/activity/{act_id}"
                })
    except Exception as e:
        if _is_rate_limited(e):
            raise HTTPException(
                status_code=429,
                detail="429 Too Many Requests: Límite de peticiones de Garmin Connect alcanzado."
            )
        logger.warning(f"Error al consultar actividades para test: {e}")

    session_files_data = get_session_files_data(get_session_dir(creds.email))
    res_data = {
        "success": True,
        "message": "Diagnóstico de conexión con Garmin Connect completado con éxito",
        "email": creds.email,
        "fullName": full_name,
        "today": today_str,
        "dailySteps": steps,
        "recentActivitiesCount": len(recent_activities),
        "recentActivities": recent_activities
    }
    if session_files_data:
        res_data["sessionFiles"] = session_files_data
    return res_data

@app.post("/garmin/mfa")
@app.post("/api/garmin/mfa")
def mfa_instructions(req: Optional[MfaRequest] = None):
    """
    Retorna instrucciones para la desactivación del 2FA / MFA en Garmin Connect.
    """
    return {
        "success": False,
        "message": "Instrucciones para desactivar la verificación en dos pasos (2FA) en Garmin Connect: Inicia sesión en Garmin.com > Configuración de la cuenta > Seguridad y desactiva la verificación en dos pasos."
    }

# ------------------------------------------------------------------------------
# Arranque con Uvicorn
# ------------------------------------------------------------------------------

if __name__ == "__main__":
    import uvicorn
    port = 5001
    logger.info(f"Iniciando servicio Garmin FastAPI en 127.0.0.1:{port}...")
    uvicorn.run("garmin_service:app", host="127.0.0.1", port=port, reload=False)
