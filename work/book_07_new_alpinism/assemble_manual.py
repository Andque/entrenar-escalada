from pathlib import Path
import re

work = Path("work/book_07_new_alpinism")
out = Path("biblioteca/libros/book_07_new_alpinism.md")

frontmatter = '''---
titulo: "Training for the New Alpinism: A Manual for the Climber as Athlete"
autor: "Steve House & Scott Johnston"
edicion: "1st Edition, 2014, Patagonia Books (Ventura, CA), ISBN 978-1-938340-23-9 (print) / 978-1-938340-24-6 (ebook), 570 pp. PDF"
escuela_metodologica: "Fisiología de resistencia escandinava/soviética aplicada al alpinismo y la escalada (periodización por bloques Transición -> Base -> Específico -> Taper, alta base aeróbica en Zona 1 <= AeT, fuerza máxima neuromuscular 85-90% 1RM sin fallo y conversión a resistencia muscular local ME)"
ambito_aplicacion: "Alpinismo técnico y de altitud, montañismo de resistencia, escalada en pared larga/hielo/mixto y construcción de base aeróbica, fuerza máxima relativa, core y gestión de fatiga para escaladores"
puntos_fuertes:
  - "Sistema completo de zonas FC y ventilación (Recovery, Z1-Z5, AeT nasal, AnT/break-away breathing, ADS) con tiempos de recuperación y supercompensación de Jan Olbrecht"
  - "Fisiología celular exacta de la resistencia (lipólisis vs glucólisis, pH 7.1/6.9/6.4, biogénesis mitocondrial, citocromo-c, inhibición de PGC-1alpha mRNA y Lactate Shuttle)"
  - "Periodización completa de fuerza sin hipertrofia (General Strength 50-60%, Scott's Killer Core 10 ejercicios, Max Strength 85-90% 1RM nunca al fallo, Plan Especial Dominadas 8 sem, Hill Sprints 12 sem, Water Jug Carries ME 12 sem)"
  - "Batería diagnóstica objetiva (Alpine Combine, Test FC máx real en cuesta, monitorización RHR/HRV/escala A-F) y reglas explícitas de sobreentrenamiento, enfermedad y tapering"
  - "Bloque alpino compacto con cifras exactas de nutrición, hidratación, fisiología/aclimatación a la altitud (Houston, Sistema Soviético, Russian Rest) y fortaleza mental"
---

# Manual Técnico de Referencia: *Training for the New Alpinism* — Steve House & Scott Johnston (`book_07_new_alpinism`)

> **Nota de trazabilidad:** Todas las citas `(p. X)` remiten a la numeración exacta 1-based (`pagina_pdf`) del PDF fuente de 570 páginas. Las tablas e infografías incrustadas como imagen en el PDF han sido verificadas visualmente mediante renderizado PNG (`work/book_07_new_alpinism/pages/`). Los parámetros no especificados por los autores aparecen como `[NO ESPECIFICADO]`.

## Índice del Manual
1. [Glosario Exacto del Autor](#glosario-exacto-del-autor)
2. [Bloque 1: Metodología de la Resistencia, Zonas de Intensidad, Fatiga, Recuperación y Sobreentrenamiento (Cap. 2, pp. 41–119)](#bloque-1-metodología-de-la-resistencia-zonas-de-intensidad-fatiga-recuperación-y-sobreentrenamiento-cap-2-pp-41119)
3. [Bloque 2: Fisiología de la Resistencia, Base Aeróbica, Sustratos Energéticos, Fibras ST/FT y Umbrales AeT/AnT (Cap. 3, pp. 120–170)](#bloque-2-fisiología-de-la-resistencia-base-aeróbica-sustratos-energéticos-fibras-stft-y-umbrales-aetant-cap-3-pp-120170)
4. [Bloque 3: Teoría y Metodología de la Fuerza, Core y Fuerza General en Período de Transición (Caps. 4, 5 y 7, pp. 171–203, 219–263)](#bloque-3-teoría-y-metodología-de-la-fuerza-core-y-fuerza-general-en-período-de-transición-caps-4-5-y-7-pp-171203-219263)
5. [Bloque 4: Período Base (Fuerza Máxima, Resistencia Muscular ME, Plan de Base), Período Específico, Entrenar Escalando y Tapering (Caps. 8, 9, 10 y 14, pp. 264–332, 505–535)](#bloque-4-período-base-fuerza-máxima-resistencia-muscular-me-plan-de-base-período-específico-entrenar-escalando-y-tapering-caps-8-9-10-y-14-pp-264332-505535)
6. [Bloque Alpino Compacto: Nutrición, Hidratación, Altitud y Fortaleza Mental (Caps. 11, 12, 13 y Apéndice, pp. 335–502, 550–556)](#bloque-alpino-compacto-nutrición-hidratación-altitud-y-fortaleza-mental-caps-11-12-13-y-apéndice-pp-335502-550556)
7. [Bloque de Decisión (Fase 4): Tests Diagnósticos, Benchmarks, Periodización, Reglas SI→ENTONCES y Errores Prohibidos](#bloque-de-decisión-fase-4-tests-diagnósticos-benchmarks-periodización-reglas-sientonces-y-errores-prohibidos)

---
'''

mapa_text = (work / "mapa.md").read_text(encoding="utf-8")
m = re.search(r"## 2\. Glosario Exacto del Autor.*?(?=\n---\n\n## 3\.)", mapa_text, re.S)
assert m, "Glossary section not found in mapa.md"
glossary_sec = m.group(0).replace(
    "## 2. Glosario Exacto del Autor (Steve House & Scott Johnston)",
    "## Glosario Exacto del Autor",
)

parts = [frontmatter, glossary_sec, "\n---\n"]
blocks = [
    "bloque_01.md",
    "bloque_02.md",
    "bloque_03.md",
    "bloque_04.md",
    "bloque_alpino_compacto.md",
    "bloque_decision.md",
]
for b in blocks:
    txt = (work / b).read_text(encoding="utf-8").strip()
    lines = txt.splitlines()
    if lines and lines[0].startswith("# "):
        lines[0] = "#" + lines[0]
    parts.append("\n".join(lines))
    parts.append("\n---\n")

final_text = "\n".join(parts)
if final_text.endswith("\n---\n"):
    final_text = final_text[:-5]
final_text = final_text.rstrip() + "\n"
out.write_text(final_text, encoding="utf-8")

# Integrity stats
lines = final_text.splitlines()
proto_tables = len(re.findall(r"\| Tipo de ejercicio / agarre / regleta \|", final_text))
revisar = re.findall(r"\[REVISAR MANUALMENTE[^\]]*\]", final_text)
pngs = sorted(p.name for p in (work / "pages").glob("*.png"))
print(f"Assembled: {out} -> {len(lines)} lines, {len(final_text.encode('utf-8'))} bytes")
print(f"6-col protocol tables: {proto_tables}")
print(f"REVISAR MANUALMENTE tags: {revisar}")
print(f"Rendered PNGs ({len(pngs)}): {pngs}")

# Check all markdown tables have consistent column counts (ignoring escaped \|)
in_tbl = False
expected = 0
bad = []
for idx, line in enumerate(lines, 1):
    s = line.strip()
    if s.startswith("|") and s.endswith("|"):
        cleaned = s.replace("\\|", "")
        cols = cleaned.count("|") - 1
        if not in_tbl:
            in_tbl = True
            expected = cols
        elif cols != expected:
            bad.append((idx, expected, cols, s[:90]))
    else:
        in_tbl = False
print(f"Table column mismatches: {len(bad)}", bad[:10])
