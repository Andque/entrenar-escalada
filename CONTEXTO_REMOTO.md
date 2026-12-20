# Contexto de Arranque — Entrenamiento de Escalada (Entorno Remoto)

Usa este archivo como primer mensaje o contexto de referencia al abrir una conversación en **Remote Agents** (`https://antigravity.google.com`) con este repositorio conectado.

## Qué es este proyecto
Sistema completo de planificación, seguimiento y coaching de escalada basado en evidencia científica:
- **Base de conocimiento auditada (3 capas):** `biblioteca/` (8 manuales + 13 estudios científicos, motor de consenso, 83 protocolos v2, 26 tests diagnósticos, 8 reglas clínicas de lesión).
- **Libros fuente (PDF):** los 8 archivos `01_...pdf` a `08_...pdf` en la raíz del proyecto (~172 MB en total).
- **Procesado y auditorías:** `work/` (carpetas `book_01_...` a `book_08_...`, `sim_ia_6m/` y reportes `*.md`).
- **Estado vivo del escalador:** `training/` (`profile.json`, `plan.json`, `plan.md`, `logs.json`, `benchmarks.json`, `sends.json`, `checkins.json`).
- **CLIs de coaching y validación:** `scripts/` (`build_coach_context.py`, `query_coach_kb.py`, `validar_plan.py`, `sync_coach_bundle.py`).
- **Skill y reglas del Coach IA:** `.agent/skills/climbing-planner/SKILL.md` (y `.agent/rules/climbing-coach.md` si existe).
- **Apps del ecosistema:** `dashboard/` (Dashboard PC Vite + API Express), `mobile-app/` (Atlas Escalada / Capacitor Android), `app_registrar_V1.6.1/`, `alpine-tracker (1)/`.
- **Documentación principal:** `GUIA_USO_SISTEMA.md`.

## Reglas clave para el Coach IA en la nube
1. **No cargar los 8 manuales completos ni todos los PDFs en contexto.** Consultar siempre Capa 2 y Capa 3 con `scripts/query_coach_kb.py` y sacar solo los fragmentos necesarios con `show <canonicalId>`.
2. **En Linux/cloud usar `python3` en lugar de `.\.venv\Scripts\python.exe`:**
   ```bash
   python3 scripts/build_coach_context.py --format markdown
   python3 scripts/query_coach_kb.py <subcommand> [flags]
   python3 scripts/validar_plan.py --plan training/plan.json --profile training/profile.json --logs training/logs.json
   python3 scripts/sync_coach_bundle.py <export|import|pyramid-report|progression-report> [flags]
   ```
3. **Puerta obligatoria:** cualquier creación o ajuste de plan en `training/plan.json` debe pasar `scripts/validar_plan.py` con exit code `0`.

## Qué NO está en este repositorio (excluido por `.gitignore`)
- `.venv/` (entorno virtual de Python de Windows).
- `node_modules/`, `dist/`, `dev-dist/`, `__pycache__/`, cachés y builds de Android/Gradle.
- `*.apk` (`AlpineTracker-v1.6.9.apk`, `AtlasEscalada-v2.1-debug.apk`, `mobile-app/AtlasEscalada.apk`) y `alpine-tracker (1).zip`.
- `tmp/` (PDFs temporales y capturas de comprobación).
- `.env` y credenciales/keystores de Android.

## Prompt sugerido para iniciar la conversación remota
> Lee `CONTEXTO_REMOTO.md`, `.agent/skills/climbing-planner/SKILL.md` y ejecuta `python3 scripts/build_coach_context.py --format markdown`. Confírmame mi estado actual y seguimos con mi planificación semanal de escalada desde el móvil.
