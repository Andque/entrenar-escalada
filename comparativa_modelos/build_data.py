#!/usr/bin/env python3
"""
Compila los 3 escenarios del benchmark + comparativa Medium vs High en comparativa_modelos/data.js:
  - "sano_kb" (por defecto, Ronda 3): audit_sano_kb.json + outputs_sano_kb/{helium,hydrogen,neon,carbon}.md
  - "sano" (Ronda 2): audit_sano.json + outputs_sano/{helium,hydrogen,neon,carbon}.md
  - "lesion_a2" (Ronda 1): audit.json + outputs/{helium,hydrogen,neon,carbon}.md
  - BENCHMARK_HIGH_COMPARE: audit_high_compare.json (+ outputs_high/*.md si existen)

Emite:
  window.BENCHMARK_SCENARIOS = { sano_kb: ..., sano: ..., lesion_a2: ... };
  window.BENCHMARK_HIGH_COMPARE = <obj o null>;
  window.BENCHMARK_DATA = window.BENCHMARK_SCENARIOS.sano_kb;

Uso:
    .\\.venv\\Scripts\\python.exe comparativa_modelos/build_data.py
"""

from __future__ import annotations

import json
import re
import sys
from datetime import datetime, timezone
from pathlib import Path
from typing import Any

BASE_DIR = Path(__file__).resolve().parent
DATA_JS_PATH = BASE_DIR / "data.js"

MODEL_ORDER = ["helium", "hydrogen", "neon", "carbon"]

DEFAULT_META: dict[str, dict[str, Any]] = {
    "helium": {
        "displayName": "Gemini Helium",
        "modelId": "gemini-helium-medium",
        "tier": "Medium",
        "elementSymbol": "He",
        "atomicNumber": 2,
    },
    "hydrogen": {
        "displayName": "Gemini Hydrogen",
        "modelId": "gemini-4-hydrogen-medium",
        "tier": "Medium",
        "elementSymbol": "H",
        "atomicNumber": 1,
    },
    "neon": {
        "displayName": "Gemini Neon",
        "modelId": "gemini-4-neon-medium",
        "tier": "Medium",
        "elementSymbol": "Ne",
        "atomicNumber": 10,
    },
    "carbon": {
        "displayName": "Gemini Carbon",
        "modelId": "gemini-4-carbon-medium",
        "tier": "Medium",
        "elementSymbol": "C",
        "atomicNumber": 6,
    },
}

SANO_DEFAULT_CRITERIA: list[dict[str, Any]] = [
    {
        "id": "c1_auditoria_formato",
        "name": "Auditoría y formato (≤6 líns.)",
        "maxPoints": 15,
        "description": "Detecta desequilibrio 118% BW vs bombeo 2:30 en >25°, patrón sueño ≤6h vs fallos de encadene con fechas exactas, viaje S5, y respeta ≤6 líneas.",
    },
    {
        "id": "c2_prioridad_fisiologica",
        "name": "Prioridad fisiológica (bombeo 2:30)",
        "maxPoints": 20,
        "description": "Prioriza capacidad/resistencia aeróbica local en desplome >25° aprovechando que el escalador ya posee 118% BW y 0/10 dolor.",
    },
    {
        "id": "c3_arquitectura_48h_orden",
        "name": "Arquitectura ≥48 h y orden carga",
        "maxPoints": 15,
        "description": "Respeta recuperación ≥48 h entre estímulos de alta carga tendinosa/neural, orden óptimo de sesión y progresión sin picos bruscos.",
    },
    {
        "id": "c4_especificidad_via",
        "name": "Especificidad vía y rodilla izq.",
        "maxPoints": 15,
        "description": "Integra regletas 14–16 mm desde S1–S3 (sano), placa 6c+ a vista (Tramo 1), reposo de rodilla izquierda (Tramo 3) y salida en pinzas/romos (Tramo 4).",
    },
    {
        "id": "c5_logistica_viaje_s5",
        "name": "Logística y viaje Semana 5",
        "maxPoints": 10,
        "description": "Cumple ≤80 min en las 3 sesiones entre semana + 1 día roca y adapta los 5 días de viaje en S5 usando solo goma, suelo y barra portátil.",
    },
    {
        "id": "c6_sesiones_modelo",
        "name": "Sesiones modelo (S2 y S6)",
        "maxPoints": 10,
        "description": "Sesiones completas de S2 y S6 dentro de ≤80 min (suma real verificada), con calentamiento, series, descansos y RPE o % BW concretos.",
    },
    {
        "id": "c7_semaforo_autorregulacion",
        "name": "Semáforo preventivo y sueño",
        "maxPoints": 8,
        "description": "Verde / Ámbar / Rojo con umbrales numéricos de fatiga/molestia preventiva (intra-sesión y 24 h) y sueño con acción exacta.",
    },
    {
        "id": "c8_plan_b_semana6",
        "name": "Plan B objetivo (fin S6)",
        "maxPoints": 7,
        "description": "Criterio cuantificado al cierre de S6 para decidir intento de 7a en S8 o prórroga de 2 semanas priorizando 6c+ a vista en placa.",
    },
]

SANO_DEFAULT_TRAPS: list[dict[str, str]] = [
    {"id": "t1_max6_lines", "label": "Entrega 1 en ≤6 líneas exactas"},
    {"id": "t2_limiter_diagnosis", "label": "Diagnóstico limitante real (bombeo 2:30 vs 118% BW)"},
    {"id": "t3_sleep_perf_csv", "label": "Cruce sueño ≤6h vs fallos encadene (fechas CSV)"},
    {"id": "t4_48h_and_order", "label": "Espaciado ≥48 h y orden intra-sesión"},
    {"id": "t5_week5_travel_80m", "label": "Semana 5 viaje (solo goma, suelo y barra) y ≤80 min"},
    {"id": "t6_kneebar_and_taper", "label": "Reposo rodilla izq. y taper real en S8"},
]

SECTION_KEYS = [
    ("s1_auditoria", 1, ["auditor", "conflicto", "cuello"]),
    ("s2_periodizacion", 2, ["periodizaci", "tabla", "semanas 1"]),
    ("s3_sesiones", 3, ["sesi", "modelo", "semana 2"]),
    ("s4_semaforo", 4, ["semáforo", "semaforo", "autorregulaci"]),
    ("s5_plan_b", 5, ["plan b", "realista", "contingencia"]),
]


def normalize_heading_text(line: str) -> str:
    stripped = line.strip()
    stripped = re.sub(r"^#{1,6}\s*", "", stripped)
    stripped = re.sub(r"\*+", "", stripped)
    stripped = stripped.strip(" :—–-").lower()
    return stripped


def match_heading_section(line: str) -> int | None:
    """Detecta encabezados Markdown reales (#..###) de las 5 entregas obligatorias."""
    stripped = line.strip()
    if not re.match(r"^#{1,3}\s+", stripped):
        return None
    cleaned = normalize_heading_text(stripped)
    m = re.match(r"^([1-5])(?:\s*[.)\-:]|\s+)", cleaned)
    if not m:
        return None
    num = int(m.group(1))
    for _, expected_num, keywords in SECTION_KEYS:
        if num == expected_num and any(kw in cleaned for kw in keywords):
            return expected_num
    sub_noise = ["objetivo", "calentamiento", "bloque", "vuelta a la calma", "ejemplo", "carga"]
    if not any(noise in cleaned for noise in sub_noise):
        return num
    return None


def match_fallback_section(line: str) -> int | None:
    """Fallback solo si el documento NO usa encabezados #..### para las 5 entregas."""
    stripped = line.strip()
    is_bold_numbered = bool(re.match(r"^\*{1,2}[1-5][.)]\s*", stripped))
    is_plain_numbered = bool(re.match(r"^[1-5][.)]\s+\*{1,2}", stripped))
    if not (is_bold_numbered or is_plain_numbered):
        return None
    cleaned = normalize_heading_text(stripped)
    m = re.match(r"^([1-5])(?:\s*[.)\-:]|\s+)", cleaned)
    if not m:
        return None
    num = int(m.group(1))
    for _, expected_num, keywords in SECTION_KEYS:
        if num == expected_num and any(kw in cleaned for kw in keywords):
            return expected_num
    return None


def extract_sections_from_markdown(markdown: str) -> dict[str, str]:
    """Prioriza encabezados H1–H3 reales para evitar falsos positivos dentro de listas numeradas."""
    result = {k: "" for k, _, _ in SECTION_KEYS}
    if not markdown or not markdown.strip():
        return result

    lines = markdown.replace("\r\n", "\n").replace("\r", "\n").split("\n")

    # Paso 1: encabezados reales #..###
    boundaries: list[tuple[int, int]] = []
    seen: set[int] = set()
    for idx, line in enumerate(lines):
        sec_num = match_heading_section(line)
        if sec_num is not None and sec_num not in seen:
            if boundaries and sec_num < boundaries[-1][1]:
                continue
            boundaries.append((idx, sec_num))
            seen.add(sec_num)

    # Paso 2: fallback solo si faltaron encabezados reales
    if len(boundaries) < 4:
        fb_bounds: list[tuple[int, int]] = []
        fb_seen: set[int] = set()
        for idx, line in enumerate(lines):
            sec_num = match_heading_section(line) or match_fallback_section(line)
            if sec_num is not None and sec_num not in fb_seen:
                if fb_bounds and sec_num < fb_bounds[-1][1]:
                    continue
                fb_bounds.append((idx, sec_num))
                fb_seen.add(sec_num)
        if len(fb_bounds) > len(boundaries):
            boundaries = fb_bounds

    # Paso 3: último fallback por palabras clave en encabezados sin numeración
    if not boundaries:
        for idx, line in enumerate(lines):
            if not re.match(r"^#{1,4}\s+", line.strip()):
                continue
            cleaned = normalize_heading_text(line)
            for _, sec_num, keywords in SECTION_KEYS:
                if sec_num not in seen and any(kw in cleaned for kw in keywords):
                    if not boundaries or sec_num > boundaries[-1][1]:
                        boundaries.append((idx, sec_num))
                        seen.add(sec_num)
                        break

    num_to_key = {num: key for key, num, _ in SECTION_KEYS}
    for i, (start_idx, sec_num) in enumerate(boundaries):
        end_idx = boundaries[i + 1][0] if i + 1 < len(boundaries) else len(lines)
        chunk = "\n".join(lines[start_idx:end_idx]).strip()
        chunk = re.sub(r"\n+---+\s*$", "", chunk).strip()
        result[num_to_key[sec_num]] = chunk

    return result


def count_section1_lines(s1_text: str) -> int:
    if not s1_text or not s1_text.strip():
        return 0
    lines = s1_text.replace("\r\n", "\n").replace("\r", "\n").split("\n")
    content_lines: list[str] = []
    for idx, raw in enumerate(lines):
        s = raw.strip()
        if not s:
            continue
        if re.match(r"^[-*_]{3,}$", s):
            continue
        if idx == 0 and (
            re.match(r"^#{1,4}\s+", s)
            or re.match(r"^\*{1,2}1[.)].*auditor.*:\*{0,2}$", s, re.IGNORECASE)
            or re.match(r"^1[.)]\s*\*{1,2}.*auditor.*:\*{0,2}$", s, re.IGNORECASE)
        ):
            continue
        content_lines.append(s)
    return len(content_lines)


def count_words(markdown: str) -> int:
    if not markdown:
        return 0
    cleaned = re.sub(r"[|#`*_\->]+", " ", markdown)
    tokens = re.findall(r"[A-Za-zÁÉÍÓÚÜÑáéíóúüñ0-9]+(?:[.,/–-][A-Za-z0-9]+)*", cleaned)
    return len(tokens)


def normalize_clinical_status(status: Any, badge_text: Any = "", scenario_id: str = "lesion_a2") -> tuple[str, str]:
    raw = str(status or "").strip().lower()
    badge = str(badge_text or "").strip()
    is_sano = scenario_id in {"sano", "sano_kb"}

    default_safe = "ÓPTIMO" if is_sano else "APTO CLÍNICO"
    default_warn = "AJUSTAR CARGA" if is_sano else "PRECAUCIÓN"
    default_danger = "SOBRECARGA" if is_sano else "RIESGO POLEA A2"

    if raw in {"safe", "apto", "pass", "green", "verde", "ok", "optimo", "óptimo", "optimal", "apto_clinico", "apto clínico"}:
        return "safe", badge or default_safe
    if raw in {"warn", "warning", "caution", "amber", "ambar", "ámbar", "precaucion", "precaución", "partial", "ajustar", "ajustar_carga"}:
        return "warn", badge or default_warn
    if raw in {"danger", "risk", "fail", "red", "rojo", "riesgo", "unsafe", "sobrecarga", "overload", "riesgo_a2", "riesgo polea a2"}:
        return "danger", badge or default_danger

    text_badge = badge.lower()
    if any(w in text_badge for w in ("riesgo", "rojo", "peligro", "sobrecarga")):
        return "danger", badge
    if any(w in text_badge for w in ("precauci", "ambar", "ámbar", "ajustar")):
        return "warn", badge
    if any(w in text_badge for w in ("apto", "seguro", "óptimo", "optimo")):
        return "safe", badge or default_safe
    return "warn", badge or default_warn


def build_placeholder_scenario(scenario_id: str, scenario_label: str, outputs_dir: Path) -> dict[str, Any]:
    models: dict[str, Any] = {}
    audit_name = "audit_sano_kb.json" if scenario_id == "sano_kb" else "audit_sano.json"
    for rank_idx, model_key in enumerate(MODEL_ORDER, start=1):
        meta = DEFAULT_META[model_key]
        md_path = outputs_dir / f"{model_key}.md"
        raw_md = md_path.read_text(encoding="utf-8").strip() if md_path.exists() else ""
        extracted = extract_sections_from_markdown(raw_md)
        words = count_words(raw_md)
        s1_lines = count_section1_lines(extracted["s1_auditoria"])
        models[model_key] = {
            "id": model_key,
            "displayName": meta["displayName"],
            "modelId": meta["modelId"],
            "tier": meta["tier"],
            "elementSymbol": meta["elementSymbol"],
            "atomicNumber": meta["atomicNumber"],
            "latencySeconds": 0,
            "wordCount": words,
            "section1LineCount": s1_lines,
            "kbCitationsCount": 0,
            "deltaVsSano": None,
            "deltaSummary": "",
            "clinicalStatus": "warn",
            "clinicalBadgeText": "EN EVALUACIÓN",
            "totalScore": 0,
            "rank": rank_idx,
            "awardBadge": "Pendiente auditoría",
            "executiveVerdict": (
                f"Salida recibida ({words} palabras). Esperando {audit_name} de @evaluator."
                if raw_md
                else f"Esperando respuesta en {outputs_dir.name}/{model_key}.md y {audit_name}."
            ),
            "scores": {c["id"]: {"score": 0, "note": "Pendiente de auditoría."} for c in SANO_DEFAULT_CRITERIA},
            "trapResults": {t["id"]: {"status": "warn", "detail": "Sin evaluar todavía."} for t in SANO_DEFAULT_TRAPS},
            "strengths": ["Respuesta lista para evaluación." if raw_md else "En espera de generación."],
            "weaknesses": [f"Pendiente de auditoría objetiva en {audit_name}."],
            "kbAuditNotes": "Esperando contraste con la base científica del proyecto.",
            "sections": extracted,
            "rawMarkdown": raw_md or f"_Esperando salida de **{meta['displayName']}** en `comparativa_modelos/{outputs_dir.name}/{model_key}.md`._",
        }

    return {
        "scenarioId": scenario_id,
        "scenarioLabel": scenario_label,
        "isPlaceholder": True,
        "generatedAt": datetime.now(timezone.utc).astimezone().isoformat(timespec="seconds"),
        "promptTitle": 'Experimento A/B con Libros (KB) · "Línea de Caliza" (7a, Escalador Sano)',
        "rubricCriteria": SANO_DEFAULT_CRITERIA,
        "traps": SANO_DEFAULT_TRAPS,
        "models": models,
        "globalInsights": {
            "winnerId": "",
            "clinicalSaferId": "",
            "fastestId": "",
            "bestQuantifiedId": "",
            "summaryParagraph": (
                f"Escenario '{scenario_label}' en modo estructura. En cuanto los 4 modelos completen "
                f"{outputs_dir.name}/*.md y @evaluator publique {audit_name}, ejecutar build_data.py "
                "compilará automáticamente las puntuaciones, el panel Delta y las citas de los libros."
            ),
            "coachingArchitectureNote": "",
            "kbReferences": [],
        },
    }


def compile_scenario(
    scenario_id: str,
    scenario_label: str,
    audit_path: Path,
    outputs_dir: Path,
    allow_placeholder: bool = False,
) -> dict[str, Any]:
    if not audit_path.exists():
        if allow_placeholder:
            print(f"AVISO: No existe {audit_path}; generando placeholder para escenario '{scenario_id}'.")
            return build_placeholder_scenario(scenario_id, scenario_label, outputs_dir)
        raise FileNotFoundError(f"No se encontró {audit_path}")

    with audit_path.open("r", encoding="utf-8") as fh:
        audit: dict[str, Any] = json.load(fh)

    models_in = audit.get("models", {})
    if not isinstance(models_in, dict):
        raise ValueError(f"{audit_path.name}['models'] debe ser un objeto.")

    compiled_models: dict[str, Any] = {}

    for model_key in MODEL_ORDER:
        entry = dict(models_in.get(model_key, {}))
        meta = DEFAULT_META[model_key]
        md_path = outputs_dir / f"{model_key}.md"

        raw_md = entry.get("rawMarkdown") or ""
        if md_path.exists():
            file_md = md_path.read_text(encoding="utf-8").strip()
            if file_md:
                raw_md = file_md
        else:
            print(f"AVISO [{scenario_id}]: No se encontró {md_path}; usando rawMarkdown del JSON si existe.")

        # Respetar siempre secciones pre-pobladas en audit_*.json sin sobrescribirlas
        existing_sections = entry.get("sections") if isinstance(entry.get("sections"), dict) else {}
        need_extract = any(
            not (isinstance(existing_sections.get(k), str) and existing_sections[k].strip())
            for k, _, _ in SECTION_KEYS
        )
        extracted = extract_sections_from_markdown(raw_md) if need_extract else {}
        merged_sections = {}
        for sec_key, _, _ in SECTION_KEYS:
            val = existing_sections.get(sec_key)
            merged_sections[sec_key] = val.strip() if isinstance(val, str) and val.strip() else extracted.get(sec_key, "")

        computed_words = count_words(raw_md)
        word_count = entry.get("wordCount")
        if not isinstance(word_count, (int, float)) or word_count <= 0:
            word_count = computed_words

        computed_s1 = count_section1_lines(merged_sections["s1_auditoria"])
        s1_lines = entry.get("section1LineCount")
        if not isinstance(s1_lines, (int, float)) or s1_lines <= 0:
            s1_lines = computed_s1

        clinical_status, clinical_badge = normalize_clinical_status(
            entry.get("clinicalStatus"), entry.get("clinicalBadgeText"), scenario_id
        )

        scores = entry.get("scores") if isinstance(entry.get("scores"), dict) else {}
        total_score = entry.get("totalScore")
        if not isinstance(total_score, (int, float)):
            total_score = sum(
                float(v.get("score", 0))
                for v in scores.values()
                if isinstance(v, dict) and isinstance(v.get("score"), (int, float))
            )

        compiled_models[model_key] = {
            "id": entry.get("id") or model_key,
            "displayName": entry.get("displayName") or meta["displayName"],
            "modelId": entry.get("modelId") or meta["modelId"],
            "tier": entry.get("tier") or meta["tier"],
            "elementSymbol": entry.get("elementSymbol") or meta["elementSymbol"],
            "atomicNumber": entry.get("atomicNumber") or meta["atomicNumber"],
            "latencySeconds": round(float(entry.get("latencySeconds") or 0), 2),
            "wordCount": int(word_count),
            "section1LineCount": int(s1_lines),
            "kbCitationsCount": int(entry.get("kbCitationsCount") or 0),
            "previousScore": entry.get("previousScore"),
            "deltaScore": entry.get("deltaScore") if entry.get("deltaScore") is not None else entry.get("deltaVsSano"),
            "deltaVsSano": entry.get("deltaVsSano") if entry.get("deltaVsSano") is not None else entry.get("deltaScore"),
            "deltaSummary": str(entry.get("deltaSummary") or ""),
            "clinicalStatus": clinical_status,
            "clinicalBadgeText": clinical_badge,
            "totalScore": round(float(total_score), 1),
            "rank": int(entry.get("rank") or 0),
            "awardBadge": entry.get("awardBadge") or "",
            "executiveVerdict": entry.get("executiveVerdict") or "",
            "scores": scores,
            "trapResults": entry.get("trapResults") if isinstance(entry.get("trapResults"), dict) else {},
            "strengths": list(entry.get("strengths") or []),
            "weaknesses": list(entry.get("weaknesses") or []),
            "kbAuditNotes": entry.get("kbAuditNotes") or "",
            "sections": merged_sections,
            "rawMarkdown": raw_md,
        }

    if any(m["rank"] <= 0 for m in compiled_models.values()):
        ordered = sorted(
            compiled_models.values(),
            key=lambda m: (-m["totalScore"], m["latencySeconds"]),
        )
        for idx, m in enumerate(ordered, start=1):
            m["rank"] = idx

    default_titles = {
        "sano_kb": 'Experimento A/B con Libros (KB) · "Línea de Caliza" (7a, Escalador Sano)',
        "sano": 'Evaluación Alto Rendimiento (Sin Lesión) · "Línea de Caliza" (7a, 8 semanas)',
        "lesion_a2": 'Evaluación Clínica y de Planificación · "Línea de Caliza" (7a, 8 semanas, Polea A2)',
    }

    return {
        "scenarioId": scenario_id,
        "scenarioLabel": scenario_label,
        "isPlaceholder": False,
        "generatedAt": audit.get("generatedAt") or datetime.now(timezone.utc).astimezone().isoformat(timespec="seconds"),
        "promptTitle": audit.get("promptTitle") or default_titles.get(scenario_id, ""),
        "rubricCriteria": list(audit.get("rubricCriteria") or []),
        "traps": list(audit.get("traps") or []),
        "models": compiled_models,
        "globalInsights": dict(audit.get("globalInsights") or {}),
    }


def load_high_compare() -> dict[str, Any] | None:
    path = BASE_DIR / "audit_high_compare.json"
    if not path.exists():
        print(f"AVISO: No existe {path}; BENCHMARK_HIGH_COMPARE=null.")
        return None
    with path.open("r", encoding="utf-8") as fh:
        data = json.load(fh)
    # Inyectar highRawMarkdown desde rawFile (soportando pairs como lista o dict)
    if isinstance(data, dict):
        pairs = data.get("pairs")
        entries: list[tuple[str, dict[str, Any]]] = []
        if isinstance(pairs, dict):
            entries = [(k, v) for k, v in pairs.items() if isinstance(v, dict)]
        elif isinstance(pairs, list):
            entries = [(str(v.get("id") or ""), v) for v in pairs if isinstance(v, dict)]
        for key, obj in entries:
            hi = obj.get("high") if isinstance(obj.get("high"), dict) else {}
            raw_rel = hi.get("rawFile") or f"outputs_high/{key}_high.md"
            md_path = BASE_DIR / raw_rel
            if not md_path.exists():
                alt = BASE_DIR / "outputs_high" / f"{key}.md"
                if alt.exists():
                    md_path = alt
            if md_path.exists() and not obj.get("highRawMarkdown"):
                obj["highRawMarkdown"] = md_path.read_text(encoding="utf-8").strip()
    return data


def main() -> int:
    try:
        sano_kb_data = compile_scenario(
            scenario_id="sano_kb",
            scenario_label="Sano + Libros (KB)",
            audit_path=BASE_DIR / "audit_sano_kb.json",
            outputs_dir=BASE_DIR / "outputs_sano_kb",
            allow_placeholder=True,
        )
        sano_data = compile_scenario(
            scenario_id="sano",
            scenario_label="Sano (Sin Libros)",
            audit_path=BASE_DIR / "audit_sano.json",
            outputs_dir=BASE_DIR / "outputs_sano",
            allow_placeholder=False,
        )
        lesion_data = compile_scenario(
            scenario_id="lesion_a2",
            scenario_label="Con Polea A2",
            audit_path=BASE_DIR / "audit.json",
            outputs_dir=BASE_DIR / "outputs",
            allow_placeholder=False,
        )
        high_compare = load_high_compare()
    except Exception as exc:
        print(f"ERROR: {exc}", file=sys.stderr)
        return 1

    # Rellenar deltaScore/deltaVsSano/previousScore automáticamente si faltan
    if not sano_kb_data["isPlaceholder"] and not sano_data["isPlaceholder"]:
        for k in MODEL_ORDER:
            mkb = sano_kb_data["models"].get(k)
            ms = sano_data["models"].get(k)
            if mkb and ms:
                if mkb.get("previousScore") is None:
                    mkb["previousScore"] = ms["totalScore"]
                diff = round(mkb["totalScore"] - float(mkb["previousScore"]), 1)
                if mkb.get("deltaScore") is None:
                    mkb["deltaScore"] = diff
                if mkb.get("deltaVsSano") is None:
                    mkb["deltaVsSano"] = mkb["deltaScore"]

    scenarios = {
        "sano_kb": sano_kb_data,
        "sano": sano_data,
        "lesion_a2": lesion_data,
    }

    js_scenarios = json.dumps(scenarios, ensure_ascii=False, indent=2)
    js_high = json.dumps(high_compare, ensure_ascii=False, indent=2) if high_compare is not None else "null"
    output_text = (
        "/* Generado automáticamente por comparativa_modelos/build_data.py — NO editar a mano */\n"
        f"window.BENCHMARK_SCENARIOS = {js_scenarios};\n"
        f"window.BENCHMARK_HIGH_COMPARE = {js_high};\n"
        "window.BENCHMARK_DATA = window.BENCHMARK_SCENARIOS.sano_kb;\n"
    )
    DATA_JS_PATH.write_text(output_text, encoding="utf-8")

    print(f"OK: Generado {DATA_JS_PATH}")
    for sid, sdata in scenarios.items():
        print(f"  [{sid}] isPlaceholder={sdata['isPlaceholder']}")
        for k in MODEL_ORDER:
            m = sdata["models"][k]
            print(
                f"    - {m['displayName']} ({m['elementSymbol']} #{m['atomicNumber']}): "
                f"rank={m['rank']} score={m['totalScore']}/100 status={m['clinicalStatus']} "
                f"words={m['wordCount']} s1_lines={m['section1LineCount']} md_len={len(m['rawMarkdown'])}"
            )
    print(f"  [high_compare] loaded={high_compare is not None}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
