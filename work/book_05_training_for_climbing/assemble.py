from pathlib import Path
import re

root = Path(r"d:\Descargas\Entrenar Escalada - copia")
work = root / "work" / "book_05_training_for_climbing"
out_path = root / "biblioteca" / "libros" / "book_05_training_for_climbing.md"

frontmatter_and_intro = """---
titulo: "Training for Climbing: The Definitive Guide to Improving Your Performance"
autor: "Eric J. Hörst (Prólogo: Phil Watts, PhD)"
edicion: "3rd Edition (2016, FalconGuides / Rowman & Littlefield)"
escuela_metodologica: "Fisiología aplicada del entrenamiento de escalada basada en sistemas energéticos (Anaeróbico Aláctico / Anaeróbico Láctico / Aeróbico), Modelo del Gobernador Central, aprendizaje motor (Schmidt), periodización lineal/ondulante (4-3-2-1, 3-2-1, DUP) y tríada Mental-Técnica-Física."
ambito_aplicacion: "Escalada deportiva, búlder, escalada clásica/tradicional, vías de varios largos, big wall y preparación integral para escaladores principiantes, intermedios (accomplished), avanzados/élite, mujeres, mayores de 50 años y jóvenes (6–18 años)."
puntos_fuertes:
  - "Sistematización completa por sistemas energéticos con tabla normativa de cargas/series/descansos (Table 5.4, p. 223), matriz de 4 cuadrantes (Fig. 5.8/Table 5.5, pp. 226–227) y escala RPE 1–10 de zonas de escalada (Fig. 5.9, p. 233)."
  - "Protocolos exactos y clasificados por nivel de dedos y tracción (Tables 8.1–8.9 y 9.1–9.2): Minimum Edge, Max Weight 10-Second y 7-53, HIT System (Max-Strength y Strength-Endurance), Repeaters cortos/largos niveles 1–4, 4x4, Campus Board, Complex Training, ARC y Threshold Intervals."
  - "Cobertura exhaustiva de movilidad/SMR (Armaid, Voodoo Floss, foam roller), estabilizadores de muñeca/manguito/escápula, antagonistas, core anterior/posterior y cadena posterior (Deadlift Table 6.1, p. 330)."
  - "Herramientas completas de autoevaluación (Test de 30 ítems + Table 2.1 + App. C; Table 4.1 técnica), protocolos mentales (ANSWER, relajación progresiva/diferencial, visualización asociada/disociada, Energy-Emotion Matrix) y aprendizaje motor."
  - "Arquitectura de programación lista para aplicar (4-3-2-1, 3-2-1, DUP Table 10.1, Tapering, plantillas Tables 10.2–10.7), nutrición cuantificada (Tables 11.1–11.5), recuperación (G-Tox, ventana 4:1, sueño) y rehabilitación de lesiones (poleas A2/A4, codo medial/lateral, hombro/SLAP, placas de crecimiento)."
---

# *Training for Climbing* (3rd Edition) — Eric J. Hörst

> **Referencia de paginación**: Todas las citas `(p. X)` o `(pp. X–Y)` corresponden estrictamente a la numeración **1-based del archivo PDF fuente** (`05_Training for Climbing (Eric Horst) (z-lib.org) (1)_compressed.pdf`, 652 páginas). Los parámetros no declarados explícitamente por el autor se marcan como `[NO ESPECIFICADO]`.

---

## Índice General del Manual

1. **Glosario Exacto del Autor** (pp. 53–54, 62, 190–233, 243, 351–360, 455–458, 619–628)
2. **Bloque 01**: Autoevaluación, Metas, Entrenamiento Mental y Entrenamiento Técnico / Habilidad (Ch. 2–4, App. C; pp. 56–185, 612–618)
3. **Bloque 02**: Movilidad, SMR, Flexibilidad, Estabilizadores, Antagonistas, Core, Piernas y Aeróbico Inespecífico (Ch. 6–7; pp. 236–343)
4. **Bloque 03**: Entrenamiento de Dedos — Fuerza Máxima, Potencia/Campus, Fuerza-Resistencia y Aeróbico Local (Ch. 8; pp. 344–406)
5. **Bloque 04**: Entrenamiento de Músculos de Tracción y Potencia de Tren Superior (Ch. 9; pp. 407–444)
6. **Bloque 05**: Nutrición de Rendimiento, Aceleración de la Recuperación y Prevención/Rehabilitación de Lesiones (Ch. 11–13; pp. 493–603)
7. **Fase 4 — Bloque de Decisión**: Tests Diagnósticos y Benchmarks, Arquitectura de Programación y Periodización (Ch. 1, 2, 5, 8, 9, 10, App. B–C), Reglas `SI -> HACER` y Errores/Combinaciones Prohibidas

---
"""

mapa_text = (work / "mapa.md").read_text(encoding="utf-8")
# Extract section 2 (Glosario Exacto del Autor) from mapa.md cleanly
m_start = mapa_text.index("## 2. Glosario Exacto del Autor")
m_end = mapa_text.index("## 3. Bloques Temáticos para Fase 3 y Fase 4")
glossary_section = mapa_text[m_start:m_end].strip()

# Also append additional key official glossary definitions from pp. 619-628 for completeness
extra_glossary = """
### E. Términos Adicionales del Glosario Oficial del Autor (pp. 619–628)
- **Active recovery** (p. 619): Restauración de homeostasis tras ejercicio vigoroso mediante movimiento ligero continuo; acelera la eliminación de lactato sanguíneo.
- **Ape index** (p. 619): Envergadura de punta a punta de dedos menos estatura; un valor positivo indica alcance superior a la media.
- **Backstepping** (p. 620): Canteo exterior en un pie retrasado mientras se escala con el costado hacia la pared.
- **Barndoor** (p. 620): Giro lateral descontrolado del cuerpo ("efecto puerta") por mal equilibrio o posicionamiento.
- **Blocked practice / Variable practice / Random practice** (pp. 620, 626–627): Repetición idéntica de una tarea (*blocked*), práctica variando múltiples condiciones de una misma clase de gesto (*variable*) y práctica de distintas clases de gestos en orden aleatorio (*random*).
- **Deadpoint / Dynamic move (Dyno) / Lunge** (pp. 621, 624): *Deadpoint* es el instante de detención/ingravidez en el punto más alto de un movimiento dinámico; *dynamic move/dyno* es un salto explosivo hacia una presa fuera de alcance estático; *lunge* es un lanzamiento explosivo a todo o nada hacia una presa lejana.
- **Drop-knee** (p. 621): *Backstep* exagerado en desplomes donde la rodilla interna cae hacia el suelo creando una posición estable en oposición.
- **Flagging** (p. 622): Cruzar o extender una pierna libre para evitar *barndoor* y desplazar el centro de masa.
- **Hangdogging / Working / Wired** (pp. 623, 628): Ensayar una vía chapa a chapa colgándose de la cuerda (*hangdogging*), trabajar pasos en *toprope* o *hangdogging* (*working*), y conocer una secuencia al dedillo (*wired*).
- **On-sight / Flash / Redpoint** (pp. 622, 625–626): Escalar a vista al primer intento sin información previa (*on-sight*), al primer intento con beta (*flash*), y encadenar de primero de abajo a arriba sin caídas (*redpoint*).
- **Tendinopathy / Tendinitis / Tendinosis** (p. 627): *Tendinopathy* es término general para lesión tendinosa; *tendinitis* implica inflamación aguda con hinchazón; *tendinosis* es dolor crónico por microlesiones acumuladas con curación fallida, sin inflamación.
- **Trigger point** (p. 627): Espasmo o contractura muscular persistente asociada a fatiga local o lesión.
"""

blocks = [
    "bloque_01.md",
    "bloque_02.md",
    "bloque_03.md",
    "bloque_04.md",
    "bloque_05.md",
    "bloque_decision.md",
]

parts = [frontmatter_and_intro.strip(), glossary_section + "\n" + extra_glossary.strip()]
for b in blocks:
    parts.append((work / b).read_text(encoding="utf-8").strip())

final_text = "\n\n---\n\n".join(parts) + "\n"
out_path.write_text(final_text, encoding="utf-8")

# Verification stats
lines = final_text.splitlines()
h3_count = sum(1 for l in lines if l.startswith("### "))
pages_dir = work / "pages"
pngs = sorted(p.name for p in pages_dir.glob("*.png")) if pages_dir.exists() else []
manual_flags = re.findall(r"\[REVISAR MANUALMENTE[^\]]*\]", final_text)

print(f"Wrote {out_path}")
print(f"Lines: {len(lines)}, Bytes: {len(final_text.encode('utf-8'))}")
print(f"### sections: {h3_count}")
print(f"Rendered PNGs ({len(pngs)}): {', '.join(pngs)}")
print(f"Manual review flags: {len(manual_flags)}")
# Verify zero truncation of every block
for b in blocks:
    b_txt = (work / b).read_text(encoding="utf-8").strip()
    assert b_txt in final_text, f"TRUNCATION DETECTED IN {b}"
print("Zero truncation verified for all 6 blocks.")
