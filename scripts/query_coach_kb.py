#!/usr/bin/env python3
r"""
Fast, ergonomic CLI to query the 3-layer Climbing Coach Knowledge Base
without loading 1.5 MB of Markdown manuals into agent context.

Layers queried:
  - Layer 1: biblioteca/libros/book_01..08.md (exact lineStart..lineEnd slicing via `show`)
  - Layer 2: biblioteca/motor/indice_protocolos.json (444 fichas),
             tests_benchmarks.json (26 tests / 5 axes),
             reglas_decision.json (28 IF->THEN rules + 22 forbidden combinations),
             matriz_consenso.md (12 cross-book conflict resolution tables)
  - Layer 3: biblioteca/protocolos.json (83 executable v2 protocols),
             biblioteca/reglas_lesiones.json (8 injury clinical rules)

Usage examples:
  .\.venv\Scripts\python.exe scripts/query_coach_kb.py protocols --category finger_max --age-under-16
  .\.venv\Scripts\python.exe scripts/query_coach_kb.py protocols --executable --discipline sport_lead --exclude-injury pulley_a2_a4
  .\.venv\Scripts\python.exe scripts/query_coach_kb.py show b01__eva_lopez_maw_med_maximum_added_weight
  .\.venv\Scripts\python.exe scripts/query_coach_kb.py show max_hang_7_10s --json
  .\.venv\Scripts\python.exe scripts/query_coach_kb.py tests --axis fingers
  .\.venv\Scripts\python.exe scripts/query_coach_kb.py rules --severity hard_constraint
  .\.venv\Scripts\python.exe scripts/query_coach_kb.py rules --forbidden --search mtor
  .\.venv\Scripts\python.exe scripts/query_coach_kb.py injuries --type pulley_a2_a4
  .\.venv\Scripts\python.exe scripts/query_coach_kb.py conflicts --topic crimp
"""

from __future__ import annotations

import argparse
import json
import re
import sys
import unicodedata
from pathlib import Path
from typing import Any

# Ensure clean UTF-8 output on Windows consoles / PowerShell
if hasattr(sys.stdout, "reconfigure"):
    sys.stdout.reconfigure(encoding="utf-8", errors="replace")
if hasattr(sys.stderr, "reconfigure"):
    sys.stderr.reconfigure(encoding="utf-8", errors="replace")

REPO_ROOT = Path(__file__).resolve().parent.parent
BIB_DIR = REPO_ROOT / "biblioteca"
MOTOR_DIR = BIB_DIR / "motor"

INDICE_PATH = MOTOR_DIR / "indice_protocolos.json"
PROTOCOLS_PATH = BIB_DIR / "protocolos.json"
TESTS_PATH = MOTOR_DIR / "tests_benchmarks.json"
RULES_PATH = MOTOR_DIR / "reglas_decision.json"
INJURIES_PATH = BIB_DIR / "reglas_lesiones.json"
CONSENSUS_PATH = MOTOR_DIR / "matriz_consenso.md"

TIER_ORDER = {"novice": 0, "intermediate": 1, "advanced": 2, "elite": 3}

# Map Layer 1 index categories to Layer 3 executable categories (for injury filtering)
INDEX_TO_EXEC_CATEGORY = {
    "aerobic_climbing": "endurance_aerobic",
    "aerobic_general": "aerobic_general",
    "alpine_compact": "endurance_aerobic",
    "anaerobic_pe": "power_endurance",
    "assessment": "assessment",
    "campus": "campus",
    "core": "core",
    "finger_max": "finger_max",
    "finger_pe": "finger_pe",
    "general_strength": "general_strength",
    "mental": "mental_drill",
    "mobility": "mobility_flexibility",
    "muscular_endurance": "endurance_aerobic",
    "periodization": "assessment",
    "power_boulder": "power_boulder",
    "prehab_rehab": "rehab",
    "pull_max": "pull_max",
    "tactics": "mental_drill",
    "technique": "technique_drill",
    "warmup": "warmup",
}


def norm(text: str | None) -> str:
    """Lowercase and strip accents for resilient Spanish/English search."""
    if not text:
        return ""
    nfkd = unicodedata.normalize("NFKD", str(text))
    return "".join(ch for ch in nfkd if not unicodedata.combining(ch)).lower().strip()


def load_json(path: Path) -> Any:
    if not path.exists():
        print(f"ERROR: Missing knowledge base file: {path}", file=sys.stderr)
        sys.exit(1)
    with path.open("r", encoding="utf-8") as fh:
        return json.load(fh)


def parse_bool_str(val: str | None) -> bool | None:
    if val is None:
        return None
    v = val.strip().lower()
    if v in ("true", "1", "yes", "y", "si", "sí"):
        return True
    if v in ("false", "0", "no", "n"):
        return False
    raise argparse.ArgumentTypeError(f"Invalid boolean value: {val!r} (use true/false)")


def split_csv_args(values: list[str] | None) -> list[str]:
    if not values:
        return []
    out: list[str] = []
    for v in values:
        for part in v.split(","):
            p = part.strip()
            if p:
                out.append(p)
    return out


def match_book(query: str, book_ids: list[str]) -> bool:
    q = norm(query)
    if re.fullmatch(r"\d{1,2}", q):
        q = f"book_{int(q):02d}"
    return any(q in norm(bid) for bid in book_ids)


def is_youth_u16_forbidden(item: dict[str, Any]) -> bool:
    cat = norm(item.get("category"))
    if cat == "campus":
        return True
    ar = item.get("ageRestrictions") or {}
    if ar.get("youthForbidden") is True:
        return True
    min_age = ar.get("minAge")
    if isinstance(min_age, (int, float)) and min_age >= 16:
        return True
    return False


def cmd_protocols(args: argparse.Namespace) -> int:
    injuries_data = load_json(INJURIES_PATH)
    excluded_injuries = [norm(x) for x in split_csv_args(args.exclude_injury)]
    req_equipment = [norm(x) for x in split_csv_args(args.equipment)]
    only_equipment = [norm(x) for x in split_csv_args(args.only_equipment)]

    # Build forbidden sets from reglas_lesiones.json for active injuries
    forbidden_cats: set[str] = set()
    forbidden_ids: set[str] = set()
    resolved_injury_keys: set[str] = set()
    for inj_q in excluded_injuries:
        matched_keys = [k for k in injuries_data.keys() if inj_q == norm(k) or inj_q in norm(k)]
        if not matched_keys:
            print(
                f"WARNING: Unknown injury '{inj_q}'. Valid keys: {', '.join(injuries_data.keys())}",
                file=sys.stderr,
            )
        for k in matched_keys:
            resolved_injury_keys.add(k)
            rule = injuries_data[k]
            for cat in (rule.get("forbiddenCategories") or {}).get("active", []):
                forbidden_cats.add(norm(cat))
            for pid in (rule.get("forbiddenProtocolIds") or {}).get("active", []):
                forbidden_ids.add(pid)

    search_q = norm(args.search)
    domain_q = norm(args.domain)
    category_q = norm(args.category)
    tier_q = norm(args.tier)
    max_tier_q = norm(args.max_tier)
    discipline_q = norm(args.discipline)

    results: list[dict[str, Any]] = []

    if args.executable:
        source_name = "biblioteca/protocolos.json"
        items = load_json(PROTOCOLS_PATH)
        for p in items:
            if domain_q:
                if domain_q not in norm(p.get("domain")) and domain_q not in norm(p.get("consensusDomain")):
                    continue
            if category_q:
                if category_q not in norm(p.get("category")):
                    continue
            if tier_q and norm(p.get("minTier")) != tier_q:
                continue
            if max_tier_q:
                if TIER_ORDER.get(norm(p.get("minTier")), 99) > TIER_ORDER.get(max_tier_q, 99):
                    continue
            if args.book:
                b_ids = list(p.get("sourceBookIds") or []) + [
                    c.get("sourceId", "") for c in (p.get("citations") or [])
                ]
                if not match_book(args.book, b_ids):
                    continue
            if discipline_q:
                discs = [norm(d) for d in (p.get("disciplines") or [])]
                if not any(discipline_q in d for d in discs):
                    continue
            if req_equipment:
                eqs = [norm(e) for e in (p.get("requiredEquipment") or [])]
                if not any(any(rq in e for e in eqs) for rq in req_equipment):
                    continue
            if only_equipment:
                eqs = [norm(e) for e in (p.get("requiredEquipment") or [])]
                if not all(e in only_equipment for e in eqs):
                    continue
            if args.age_under_16 and is_youth_u16_forbidden(p):
                continue
            if args.high_tendon is not None:
                if bool(p.get("highTendonLoad")) != args.high_tendon:
                    continue
            if resolved_injury_keys:
                if p.get("id") in forbidden_ids:
                    continue
                if norm(p.get("category")) in forbidden_cats:
                    continue
                contra = set(p.get("contraindicatedInjuries") or [])
                if contra.intersection(resolved_injury_keys):
                    continue
            if search_q:
                haystack = " ".join(
                    [
                        str(p.get("id", "")),
                        str(p.get("name", "")),
                        str(p.get("category", "")),
                        str(p.get("consensusDomain", "")),
                        str(p.get("energySystem", "")),
                        str(p.get("intensityPrescription", "")),
                        str(p.get("progressionRule", "")),
                        str(p.get("stopCriterion", "")),
                        " ".join(p.get("coachingCues") or []),
                        " ".join(p.get("gripTypes") or []),
                    ]
                )
                if search_q not in norm(haystack):
                    continue
            results.append(p)
    else:
        source_name = "biblioteca/motor/indice_protocolos.json"
        data = load_json(INDICE_PATH)
        items = data.get("protocols") or []
        for f in items:
            if domain_q and domain_q not in norm(f.get("domain")):
                continue
            if category_q:
                mapped = INDEX_TO_EXEC_CATEGORY.get(norm(f.get("category")), "")
                if category_q not in norm(f.get("category")) and category_q not in norm(mapped):
                    continue
            if tier_q and norm(f.get("minTier")) != tier_q:
                continue
            if max_tier_q:
                if TIER_ORDER.get(norm(f.get("minTier")), 99) > TIER_ORDER.get(max_tier_q, 99):
                    continue
            if args.book and not match_book(args.book, [str(f.get("bookId", ""))]):
                continue
            if discipline_q:
                discs = [norm(d) for d in (f.get("disciplines") or [])]
                if not any(discipline_q in d for d in discs):
                    continue
            if req_equipment:
                eqs = [norm(e) for e in (f.get("equipment") or [])]
                if not any(any(rq in e for e in eqs) for rq in req_equipment):
                    continue
            if only_equipment:
                eqs = [norm(e) for e in (f.get("equipment") or []) if norm(e) != "none"]
                if not all(e in only_equipment for e in eqs):
                    continue
            if args.age_under_16 and is_youth_u16_forbidden(f):
                continue
            if args.high_tendon is not None:
                if bool(f.get("highTendonLoad")) != args.high_tendon:
                    continue
            if resolved_injury_keys:
                f_cat = norm(f.get("category"))
                mapped_cat = norm(INDEX_TO_EXEC_CATEGORY.get(f_cat, f_cat))
                if f_cat in forbidden_cats or mapped_cat in forbidden_cats:
                    continue
                if "youth_epiphysis_growth_plate" in resolved_injury_keys and is_youth_u16_forbidden(f):
                    continue
            if search_q:
                haystack = " ".join(
                    [
                        str(f.get("canonicalId", "")),
                        str(f.get("title", "")),
                        str(f.get("sectionHeading", "")),
                        str(f.get("category", "")),
                        str(f.get("domain", "")),
                        str(f.get("pages", "")),
                        " ".join(f.get("keywords") or []),
                        str(f.get("tablePreview", "")),
                    ]
                )
                if search_q not in norm(haystack):
                    continue
            results.append(f)

    total = len(results)
    limit = args.limit
    shown = results if limit == 0 else results[:limit]

    if args.json:
        payload = {
            "source": source_name,
            "totalMatches": total,
            "returned": len(shown),
            "items": shown,
        }
        print(json.dumps(payload, ensure_ascii=False, indent=2))
        return 0

    mode_label = "EXECUTABLE v2 (protocolos.json)" if args.executable else "INDEXED FICHAS (indice_protocolos.json)"
    print(f"[{mode_label}] {total} matches (showing {len(shown)}):")
    if not shown:
        print("  (no matches)")
        return 0

    for item in shown:
        if args.executable:
            ht = "HTL" if item.get("highTendonLoad") else "low"
            yf = " | YOUTH-FORBIDDEN" if is_youth_u16_forbidden(item) else ""
            eq = ",".join(item.get("requiredEquipment") or ["none"])
            books = ",".join(b.split("_")[0] + "_" + b.split("_")[1] for b in (item.get("sourceBookIds") or []) if "_" in b)
            print(
                f"  - {item['id']} | {item['category']} | {item.get('sessionPlacement','?')} | "
                f"tier={item.get('minTier')} | {ht}{yf} | eq=[{eq}] | books=[{books}]"
            )
            print(f"    {item['name']} ({item.get('durationMinutes','?')}m) — {item.get('intensityPrescription','')}")
        else:
            ht = "HTL" if item.get("highTendonLoad") else "low"
            yf = " | YOUTH-FORBIDDEN" if is_youth_u16_forbidden(item) else ""
            eq = ",".join(item.get("equipment") or ["none"])
            book_short = "_".join(str(item.get("bookId", "")).split("_")[:2])
            print(
                f"  - {item['canonicalId']} | {item['domain']}/{item['category']} | "
                f"tier={item.get('minTier')} | {ht}{yf} | {book_short} {item.get('pages','')} "
                f"(L{item.get('lineStart')}-{item.get('lineEnd')}) | eq=[{eq}]"
            )
            print(f"    {item['title']}")
            preview = (item.get("tablePreview") or "").strip()
            if preview:
                print(f"    Preview: {preview[:160]}{'...' if len(preview) > 160 else ''}")

    if limit > 0 and total > limit:
        print(f"\n  ... {total - limit} more matches omitted. Re-run with --limit 0 or refine filters.")
    return 0


def cmd_show(args: argparse.Namespace) -> int:
    target_id = args.canonical_id.strip()

    # 1. Check Layer 1/2 indexed fichas
    indice = load_json(INDICE_PATH)
    ficha = next((x for x in indice.get("protocols", []) if x.get("canonicalId") == target_id), None)

    # 2. Check Layer 3 executable protocols
    exec_protos = load_json(PROTOCOLS_PATH)
    exec_proto = next((x for x in exec_protos if x.get("id") == target_id), None)

    if ficha is not None:
        book_path = REPO_ROOT / ficha["bookFile"]
        if not book_path.exists():
            print(f"ERROR: Book file not found: {book_path}", file=sys.stderr)
            return 1
        lines = book_path.read_text(encoding="utf-8").splitlines()
        start = max(1, int(ficha["lineStart"]))
        end = min(len(lines), int(ficha["lineEnd"]))
        excerpt = "\n".join(lines[start - 1 : end])

        if args.json:
            payload = {
                "kind": "indexed_ficha",
                "metadata": ficha,
                "lineStart": start,
                "lineEnd": end,
                "content": excerpt,
            }
            print(json.dumps(payload, ensure_ascii=False, indent=2))
            return 0

        print(f"=== {ficha['canonicalId']} ===")
        print(
            f"Book: {ficha['bookId']} ({ficha['bookFile']}#L{start}-L{end}) | Pages: {ficha.get('pages')}"
        )
        print(
            f"Domain: {ficha.get('domain')} | Category: {ficha.get('category')} | "
            f"Tier: {ficha.get('minTier')} | highTendonLoad: {ficha.get('highTendonLoad')}"
        )
        print(f"Section: {ficha.get('sectionHeading')}")
        print("-" * 78)
        print(excerpt)
        return 0

    if exec_proto is not None:
        if args.json:
            print(json.dumps(exec_proto, ensure_ascii=False, indent=2))
            return 0
        print(f"=== EXECUTABLE PROTOCOL v2: {exec_proto['id']} ===")
        print(json.dumps(exec_proto, ensure_ascii=False, indent=2))
        return 0

    # Helpful suggestions on miss
    q = norm(target_id)
    suggestions: list[str] = []
    for x in exec_protos:
        if q in norm(x.get("id")) or q in norm(x.get("name")):
            suggestions.append(f"[exec] {x['id']} — {x['name']}")
    for x in indice.get("protocols", []):
        if q in norm(x.get("canonicalId")) or q in norm(x.get("title")):
            suggestions.append(f"[ficha] {x['canonicalId']} — {x['title']}")

    if args.json:
        print(
            json.dumps(
                {"error": f"ID not found: {target_id}", "suggestions": suggestions[:10]},
                ensure_ascii=False,
                indent=2,
            )
        )
    else:
        print(f"ERROR: Protocol ID '{target_id}' not found in indice_protocolos.json or protocolos.json.", file=sys.stderr)
        if suggestions:
            print("Did you mean:", file=sys.stderr)
            for s in suggestions[:10]:
                print(f"  - {s}", file=sys.stderr)
    return 1


def cmd_tests(args: argparse.Namespace) -> int:
    data = load_json(TESTS_PATH)
    tests = data.get("tests") or []
    axis_q = norm(args.axis)
    type_q = norm(args.test_type)
    search_q = norm(args.search)

    filtered: list[dict[str, Any]] = []
    for t in tests:
        if axis_q and axis_q not in norm(t.get("axis")):
            continue
        if type_q:
            types = [norm(t.get("testType"))] + [norm(x) for x in (t.get("additionalTestTypes") or [])]
            if not any(type_q in x for x in types if x):
                continue
        if search_q:
            haystack = " ".join(
                [
                    str(t.get("id", "")),
                    str(t.get("name", "")),
                    str(t.get("axis", "")),
                    str(t.get("testType", "")),
                    str(t.get("whatItMeasures", "")),
                    str(t.get("protocol", "")),
                    str(t.get("bottleneckIfLow", "")),
                    str(t.get("ageOrInjuryRestrictions", "")),
                    json.dumps(t.get("thresholds") or {}, ensure_ascii=False),
                ]
            )
            if search_q not in norm(haystack):
                continue
        filtered.append(t)

    if args.json:
        print(
            json.dumps(
                {
                    "source": "biblioteca/motor/tests_benchmarks.json",
                    "axes": data.get("axes"),
                    "totalMatches": len(filtered),
                    "tests": filtered,
                },
                ensure_ascii=False,
                indent=2,
            )
        )
        return 0

    print(f"[DIAGNOSTIC TESTS] {len(filtered)} matches (axes: {', '.join(data.get('axes', []))}):")
    for t in filtered:
        cites = ", ".join(f"{c['sourceId']} p.{c.get('pages','?')}" for c in (t.get("citations") or []))
        print(f"\n  - {t['id']} | axis={t['axis']} | testType={t.get('testType')} | unit={t.get('unit')}")
        print(f"    Name: {t['name']}")
        print(f"    Measures: {t.get('whatItMeasures')}")
        print(f"    Protocol: {t.get('protocol')}")
        thresholds = t.get("thresholds") or {}
        if thresholds:
            th_str = " ; ".join(f"{k}: {v}" for k, v in thresholds.items())
            print(f"    Thresholds: {th_str}")
        print(f"    Bottleneck if low: {t.get('bottleneckIfLow')}")
        if t.get("ageOrInjuryRestrictions"):
            print(f"    Restrictions: {t.get('ageOrInjuryRestrictions')}")
        print(f"    Citations: {cites}")
    return 0


def cmd_rules(args: argparse.Namespace) -> int:
    data = load_json(RULES_PATH)
    search_q = norm(args.search)

    if args.forbidden:
        combos = data.get("forbiddenCombinations") or []
        filtered = []
        for c in combos:
            if search_q:
                hay = " ".join(
                    [
                        str(c.get("id", "")),
                        str(c.get("rule", "")),
                        str(c.get("rationale", "")),
                        str(c.get("validatorCheckHint", "")),
                    ]
                )
                if search_q not in norm(hay):
                    continue
            filtered.append(c)

        if args.json:
            print(
                json.dumps(
                    {
                        "source": "biblioteca/motor/reglas_decision.json#forbiddenCombinations",
                        "totalMatches": len(filtered),
                        "forbiddenCombinations": filtered,
                    },
                    ensure_ascii=False,
                    indent=2,
                )
            )
            return 0

        print(f"[FORBIDDEN COMBINATIONS] {len(filtered)} matches:")
        for c in filtered:
            cites = ", ".join(f"{x['sourceId']} p.{x.get('pages','?')}" for x in (c.get("citations") or []))
            print(f"\n  - {c['id']}")
            print(f"    Rule: {c['rule']}")
            print(f"    Rationale: {c['rationale']}")
            print(f"    Check hint: {c.get('validatorCheckHint')}")
            print(f"    Citations: {cites}")
        return 0

    rules = data.get("rules") or []
    domain_q = norm(args.domain)
    sev_q = norm(args.severity)

    filtered_rules = []
    for r in rules:
        if domain_q and domain_q not in norm(r.get("domain")):
            continue
        if sev_q and sev_q != norm(r.get("severity")):
            continue
        if search_q:
            hay = " ".join(
                [
                    str(r.get("id", "")),
                    str(r.get("domain", "")),
                    str(r.get("condition", "")),
                    str(r.get("action", "")),
                    " ".join(r.get("triggerMetrics") or []),
                    " ".join(r.get("appliesTo") or []),
                ]
            )
            if search_q not in norm(hay):
                continue
        filtered_rules.append(r)

    if args.json:
        print(
            json.dumps(
                {
                    "source": "biblioteca/motor/reglas_decision.json#rules",
                    "totalMatches": len(filtered_rules),
                    "rules": filtered_rules,
                },
                ensure_ascii=False,
                indent=2,
            )
        )
        return 0

    print(f"[DECISION RULES] {len(filtered_rules)} matches:")
    for r in filtered_rules:
        cites = ", ".join(f"{x['sourceId']} p.{x.get('pages','?')}" for x in (r.get("citations") or []))
        print(f"\n  - [{r['severity'].upper()}] {r['id']} (domain={r['domain']}, appliesTo={','.join(r.get('appliesTo') or [])})")
        print(f"    IF:   {r['condition']}")
        print(f"    THEN: {r['action']}")
        print(f"    Triggers: {', '.join(r.get('triggerMetrics') or [])}")
        print(f"    Citations: {cites}")
    return 0


def cmd_injuries(args: argparse.Namespace) -> int:
    data = load_json(INJURIES_PATH)
    type_q = norm(args.type)

    if type_q:
        matched = {k: v for k, v in data.items() if type_q == norm(k) or type_q in norm(k) or type_q in norm(v.get("label"))}
        if not matched:
            if args.json:
                print(json.dumps({"error": f"No injury rule matching '{args.type}'", "availableKeys": list(data.keys())}, ensure_ascii=False, indent=2))
            else:
                print(f"ERROR: No injury rule matching '{args.type}'. Available keys: {', '.join(data.keys())}", file=sys.stderr)
            return 1
    else:
        matched = data

    if args.json:
        print(
            json.dumps(
                {
                    "source": "biblioteca/reglas_lesiones.json",
                    "totalMatches": len(matched),
                    "injuries": matched,
                },
                ensure_ascii=False,
                indent=2,
            )
        )
        return 0

    print(f"[INJURY RULES] {len(matched)} rules:")
    for key, rule in matched.items():
        print(f"\n=== {key} — {rule.get('label')} ===")
        print(f"  Max acceptable pain (0-10): {rule.get('maxAcceptablePainScale0to10')}/10")
        print(f"  24h pain rule: {rule.get('rule24hCheck')}")
        print(f"  Deload / Stop trigger: {rule.get('deloadTrigger')}")

        fc = rule.get("forbiddenCategories") or {}
        fp = rule.get("forbiddenProtocolIds") or {}
        rp = rule.get("requiredPrehabProtocolIds") or {}
        gr = rule.get("gripRestrictions") or {}
        for status in ("active", "recovering", "history"):
            cats = fc.get(status)
            pids = fp.get(status)
            prehabs = rp.get(status)
            grip = gr.get(status)
            if cats or pids or prehabs or grip:
                print(f"  [{status.upper()}]")
                if cats is not None:
                    print(f"    Forbidden categories: {', '.join(cats) if cats else '(none)'}")
                if pids is not None:
                    print(f"    Forbidden protocols ({len(pids)}): {', '.join(pids) if pids else '(none)'}")
                if prehabs is not None:
                    print(f"    Required prehab: {', '.join(prehabs) if prehabs else '(none)'}")
                if grip:
                    print(f"    Grip/Load restriction: {grip}")

        rtc = rule.get("returnToClimbCriteria") or []
        if rtc:
            print("  Return-to-climb criteria:")
            for item in rtc:
                print(f"    - {item}")
        cites = ", ".join(f"{c['sourceId']} ({c.get('pages','?')})" for c in (rule.get("citations") or []))
        print(f"  Citations: {cites}")
    return 0


def parse_conflicts_md(md_text: str) -> tuple[str, list[dict[str, Any]]]:
    """Extract Section 1 hierarchy and Section 2 conflict sections from matriz_consenso.md."""
    lines = md_text.splitlines()
    # Extract Section 1
    sec1_start = next((i for i, l in enumerate(lines) if l.startswith("## 1.")), None)
    sec2_start = next((i for i, l in enumerate(lines) if l.startswith("## 2.")), None)
    hierarchy = ""
    if sec1_start is not None:
        end_i = sec2_start if sec2_start is not None else len(lines)
        hierarchy = "\n".join(lines[sec1_start:end_i]).strip()

    # Extract each ### Conflicto block
    conflict_indices = [i for i, l in enumerate(lines) if re.match(r"^###\s+Conflicto\s+\d+", l)]
    conflicts: list[dict[str, Any]] = []
    for idx, start_i in enumerate(conflict_indices):
        end_i = conflict_indices[idx + 1] if idx + 1 < len(conflict_indices) else len(lines)
        block_lines = lines[start_i:end_i]
        # Strip trailing horizontal rule/blank lines
        while block_lines and block_lines[-1].strip() in ("", "---"):
            block_lines.pop()
        heading = block_lines[0].lstrip("#").strip()
        m = re.match(r"Conflicto\s+(\d+)\s*[—-]\s*(.*)", heading)
        num = int(m.group(1)) if m else idx + 1
        title = m.group(2).strip() if m else heading
        body = "\n".join(block_lines).strip()

        # Extract default rule column from markdown table row if present
        default_rule = ""
        for bl in block_lines:
            if bl.startswith("|") and not bl.startswith("|---") and not bl.startswith("| Posición"):
                cols = [c.strip() for c in bl.strip("|").split("|")]
                if len(cols) >= 3:
                    default_rule = cols[2].replace("<br>", " ")
                    break

        conflicts.append(
            {
                "number": num,
                "heading": heading,
                "title": title,
                "lineStart": start_i + 1,
                "lineEnd": start_i + len(block_lines),
                "defaultRule": default_rule,
                "markdown": body,
            }
        )
    return hierarchy, conflicts


def cmd_conflicts(args: argparse.Namespace) -> int:
    if not CONSENSUS_PATH.exists():
        print(f"ERROR: Missing file: {CONSENSUS_PATH}", file=sys.stderr)
        return 1
    md_text = CONSENSUS_PATH.read_text(encoding="utf-8")
    hierarchy, conflicts = parse_conflicts_md(md_text)

    topic_q = norm(args.topic)
    include_hierarchy = False
    if topic_q:
        if topic_q in ("hierarchy", "jerarquia", "arbitros", "domains", "dominios"):
            include_hierarchy = True
            matched = []
        else:
            matched = [
                c
                for c in conflicts
                if topic_q in norm(c["heading"]) or topic_q in norm(c["markdown"])
            ]
    else:
        matched = conflicts

    if args.json:
        payload: dict[str, Any] = {
            "source": "biblioteca/motor/matriz_consenso.md",
            "totalMatches": len(matched),
            "conflicts": matched,
        }
        if include_hierarchy or not topic_q:
            payload["evidenceHierarchy"] = hierarchy
        print(json.dumps(payload, ensure_ascii=False, indent=2))
        return 0

    if include_hierarchy:
        print(hierarchy)
        return 0

    print(f"[CONFLICT RESOLUTION MATRIX] {len(matched)} matches:")
    if not matched:
        print(f"  No conflicts matched topic '{args.topic}'. Available conflicts:")
        for c in conflicts:
            print(f"    {c['number']:2d}. {c['title']}")
        return 0

    for c in matched:
        if topic_q or args.full:
            print("\n" + c["markdown"])
        else:
            print(f"\n  {c['number']:2d}. {c['title']} (L{c['lineStart']}-L{c['lineEnd']})")
            if c["defaultRule"]:
                preview = c["defaultRule"][:220]
                print(f"      Default: {preview}{'...' if len(c['defaultRule']) > 220 else ''}")
    if not topic_q and not args.full:
        print("\nTip: pass --topic <keyword> (e.g. crimp, campus, taper, youth, stretch) or --full to view complete tables.")
    return 0


def build_parser() -> argparse.ArgumentParser:
    sub_common = argparse.ArgumentParser(add_help=False)
    sub_common.add_argument(
        "--json",
        dest="json_sub",
        action="store_true",
        default=False,
        help="Output machine-readable JSON",
    )

    parser = argparse.ArgumentParser(
        prog="query_coach_kb.py",
        description="Fast CLI to query the 3-layer Climbing Coach Knowledge Base.",
    )
    parser.add_argument(
        "--json",
        dest="json_root",
        action="store_true",
        default=False,
        help="Output machine-readable JSON",
    )
    sub = parser.add_subparsers(dest="command", required=True)

    # protocols
    p_proto = sub.add_parser(
        "protocols",
        parents=[sub_common],
        help="Filter indexed book fichas (444) or --executable v2 protocols (83).",
    )
    p_proto.add_argument("--executable", action="store_true", help="Query biblioteca/protocolos.json (83 executable v2 protocols)")
    p_proto.add_argument("--domain", help="Filter by domain (e.g. climbing, strength, mobility, prehab_mental, tactics)")
    p_proto.add_argument("--category", help="Filter by category (e.g. finger_max, campus, warmup, power_boulder, technique)")
    p_proto.add_argument("--tier", help="Exact minTier match (novice|intermediate|advanced|elite)")
    p_proto.add_argument("--max-tier", dest="max_tier", help="Cumulative eligibility up to tier (novice|intermediate|advanced|elite)")
    p_proto.add_argument("--book", help="Filter by book id or number (e.g. book_04, 04, beastmaking)")
    p_proto.add_argument("--discipline", help="Filter by discipline (boulder|sport_lead|trad_multipitch|alpine|competition)")
    p_proto.add_argument("--equipment", action="append", help="Require equipment (repeatable or comma-separated)")
    p_proto.add_argument("--only-equipment", dest="only_equipment", action="append", help="Keep only protocols executable with this available equipment list")
    p_proto.add_argument("--exclude-injury", dest="exclude_injury", action="append", help="Exclude protocols contraindicated for injuryType (repeatable/CSV)")
    p_proto.add_argument("--age-under-16", dest="age_under_16", action="store_true", help="Exclude protocols forbidden for youth <16 years")
    p_proto.add_argument(
        "--high-tendon",
        dest="high_tendon",
        nargs="?",
        const="true",
        type=parse_bool_str,
        default=None,
        help="Filter by highTendonLoad (true/false; bare flag means true)",
    )
    p_proto.add_argument("--search", help="Case/accent-insensitive text search")
    p_proto.add_argument("--limit", type=int, default=25, help="Max results to return (0 = unlimited, default 25)")
    p_proto.set_defaults(func=cmd_protocols)

    # show
    p_show = sub.add_parser(
        "show",
        parents=[sub_common],
        help="Show exact verbatim protocol excerpt from book_XX.md or full JSON from protocolos.json.",
    )
    p_show.add_argument("canonical_id", help="canonicalId from indice_protocolos.json or id from protocolos.json")
    p_show.set_defaults(func=cmd_show)

    # tests
    p_tests = sub.add_parser(
        "tests",
        parents=[sub_common],
        help="Filter the 26 diagnostic tests across the 5 axes (tests_benchmarks.json).",
    )
    p_tests.add_argument("--axis", help="Axis (fingers|pull_strength|endurance_pyramid|mobility_core|mental_tactics)")
    p_tests.add_argument("--test-type", dest="test_type", help="Filter by BenchmarkTestType")
    p_tests.add_argument("--search", help="Case/accent-insensitive text search")
    p_tests.set_defaults(func=cmd_tests)

    # rules
    p_rules = sub.add_parser(
        "rules",
        parents=[sub_common],
        help="Filter the 28 IF->THEN decision rules or --forbidden (22 forbidden combinations).",
    )
    p_rules.add_argument("--domain", help="Filter rules by domain (e.g. deloads, injury_pain, fatigue_monitoring, youth_under_16)")
    p_rules.add_argument("--severity", help="Filter rules by severity (hard_constraint|warning|info)")
    p_rules.add_argument("--forbidden", action="store_true", help="List forbiddenCombinations instead of IF->THEN rules")
    p_rules.add_argument("--search", help="Case/accent-insensitive text search")
    p_rules.set_defaults(func=cmd_rules)

    # injuries
    p_inj = sub.add_parser(
        "injuries",
        parents=[sub_common],
        help="Inspect clinical injury rules from biblioteca/reglas_lesiones.json (8 injury types).",
    )
    p_inj.add_argument("--type", help="InjuryType key or substring (e.g. pulley_a2_a4, elbow, shoulder, youth)")
    p_inj.set_defaults(func=cmd_injuries)

    # conflicts
    p_conf = sub.add_parser(
        "conflicts",
        parents=[sub_common],
        help="Search/extract the 12 cross-book conflict resolution tables from matriz_consenso.md.",
    )
    p_conf.add_argument("--topic", help="Keyword to search (e.g. crimp, campus, taper, repeaters, stretch, youth, hierarchy)")
    p_conf.add_argument("--full", action="store_true", help="Print full Markdown tables even without --topic")
    p_conf.set_defaults(func=cmd_conflicts)

    return parser


def main(argv: list[str] | None = None) -> int:
    parser = build_parser()
    args = parser.parse_args(argv)
    args.json = bool(getattr(args, "json_root", False) or getattr(args, "json_sub", False))
    return args.func(args)


if __name__ == "__main__":
    sys.exit(main())
