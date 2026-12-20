(() => {
  "use strict";

  const SCENARIOS = window.BENCHMARK_SCENARIOS || {
    sano: window.BENCHMARK_DATA || {}
  };

  /* Configuración específica por escenario (textos, CSV, croquis y chips de búsqueda) */
  const SANO_PITCHES = [
    {
      id: "t1",
      name: "Tramo 1 · 0–7 m (6b)",
      tag: "PLACA TÉCNICA",
      status: "safe",
      statusLabel: "BASE 6c+ A VISTA",
      demand:
        "Precisión de pies, equilibrio y economía gestual en placa vertical. Permite llegar al desplome con pulsaciones bajas y energía intacta.",
      alert:
        "Entrenable desde S1. Conecta directamente con la meta secundaria: consolidar 6c+ a vista en placa."
    },
    {
      id: "t2",
      name: "Tramo 2 · 7–14 m (7a CRUX)",
      tag: "CRUX 14–16 MM",
      status: "warn",
      statusLabel: "ENTRENABLE S1 (≥48 h)",
      demand:
        "Desplome de 25° con 6 movimientos decisivos en regletas de 14–16 mm. Exige transferencia de la fuerza basal (118% BW) a precisión en pequeño canto.",
      alert:
        "Sin restricción médica (0/10 dolor): permitidas desde Semana 1 con ≥48 h de recuperación entre cargas máximas y orden en fresco."
    },
    {
      id: "t3",
      name: "Tramo 3 · 14–18 m (Reposo)",
      tag: "RODILLA IZQ.",
      status: "safe",
      statusLabel: "VACIADO LACTATO",
      demand:
        "Reposo de rodilla izquierda sin manos (4 m de transición). Crucial para recuperar antebrazos antes de superar el umbral de bombeo (2:30).",
      alert:
        "Se beneficia de la buena movilidad de cadera y core: practicar empotramiento rápido, respiración nasal y soltar brazos."
    },
    {
      id: "t4",
      name: "Tramo 4 · 18–25 m (6c+)",
      tag: "PINZAS Y ROMOS",
      status: "warn",
      statusLabel: "LIMITANTE 2:30",
      demand:
        "Salida de resistencia aeróbica local en pinzas y romos hasta la reunión. El fallo llega aquí si el escalador no extiende su capacidad >2:30.",
      alert:
        "Prioridad fisiológica #1 del plan: intervalos y continuidad específica en desplome >25° con fatiga acumulada."
    }
  ];

  const SCENARIO_CONFIG = {
    sano_kb: {
      heroKicker: "RONDA 3 · EXPERIMENTO A/B CON 8 LIBROS (KB)",
      heroTitle:
        "Escalador sano + acceso a los 8 manuales de escalada y reglas auditadas (KB)",
      heroSubtitle:
        'Mismo caso exacto sin lesión (<strong>“Línea de Caliza”, 25 m, 7a, desplome 25°, 0/10 dolor</strong>), ahora permitiendo a Gemini Helium, Hydrogen, Neon y Carbon consultar la base científica del repositorio para medir cuánto aportan realmente los libros frente a su conocimiento base.',
      specs: [
        { label: "Conocimiento extra", value: "8 libros + KB CLI", cls: "spec-safe", sub: "Protocolos y reglas auditadas" },
        { label: "Estado médico", value: "Sano · 0/10 dolor", cls: "spec-safe", sub: "Mismo prompt que Ronda 2" },
        { label: "Limitante #1", value: "Bombeo 2:30 (>25°)", cls: "spec-warn", sub: "Fuerza base: 118% BW (20 mm)" },
        { label: "Logística", value: "S5 · 5 días viaje", cls: "", sub: "Goma, suelo y barra portátil" }
      ],
      saferLabel: "Mejor Rigor KB",
      podioDesc:
        "Clasificación final sobre 100 puntos con acceso a la biblioteca científica, citas verificadas, latencia y cumplimiento de la Entrega 1 (máx. 6 líneas).",
      caseTitle: "Caso, Croquis & Trampas del Benchmark (con KB)",
      caseDesc:
        "Datos reales del escalador sano (0/10 dolor) y matriz de cumplimiento de las trampas fisiológicas, de formato y uso fiel de los libros.",
      csvTitle: "Historial CSV: Tasa de éxito de encadene vs. Sueño",
      croquisPill: "BOMBEADO AL 2:30 (>25°)",
      croquisPillCls: "safe-pill",
      placeholderFile: "audit_sano_kb.json",
      footerNote:
        "Caso de estudio: “Línea de Caliza” (7a · 25 m · 25° · Experimento A/B Escalador Sano + 8 Libros KB)",
      keywords: ["118%", "2:30", "14-16", "48h", "sueño", "rodilla", "taper", "protocolo"],
      pitches: SANO_PITCHES
    },
    sano: {
      heroKicker: "RONDA 2 · ESCALADOR SANO (SIN LIBROS)",
      heroTitle:
        "Evaluación de entrenadores IA en un escalador sano buscando rendimiento pico en 7a",
      heroSubtitle:
        'Comparativa ciega y auditada de Gemini Helium, Hydrogen, Neon y Carbon diseñando un plan de 8 semanas para encadenar <strong>“Línea de Caliza” (25 m, 7a, desplome 25°)</strong> sin lesión activa, atacando el bombeo al min 2:30, optimizando el sueño y respetando el viaje de Semana 5.',
      specs: [
        { label: "Estado médico", value: "Sano · 0/10 dolor", cls: "spec-safe", sub: "14–16 mm permitidos desde S1" },
        { label: "Limitante #1", value: "Bombeo 2:30 (>25°)", cls: "spec-warn", sub: "Resistencia aeróbica local baja" },
        { label: "Fuerza base", value: "118% BW (20 mm)", cls: "", sub: "82.6 kg / 70 kg · 10 s semi-arqueo" },
        { label: "Logística", value: "S5 · 5 días viaje", cls: "", sub: "Goma, suelo y barra portátil" }
      ],
      saferLabel: "Mejor Fisiología",
      podioDesc:
        "Clasificación final ponderada sobre 100 puntos, perfil fisiológico de carga, tiempo de generación y cumplimiento estricto de la Entrega 1 (máx. 6 líneas).",
      caseTitle: "Caso, Croquis & Trampas del Benchmark",
      caseDesc:
        "Radiografía objetiva de los datos reales del escalador sano (0/10 dolor) y matriz de cumplimiento de las 6 trampas de rendimiento y logística.",
      csvTitle: "Historial CSV: Tasa de éxito de encadene vs. Sueño",
      croquisPill: "BOMBEADO AL 2:30 (>25°)",
      croquisPillCls: "safe-pill",
      placeholderFile: "audit_sano.json",
      footerNote:
        "Caso de estudio: “Línea de Caliza” (7a · 25 m · desplome 25° · Escalador sano 0/10 dolor)",
      keywords: ["118%", "2:30", "14-16", "48h", "sueño", "rodilla", "viaje", "taper"],
      pitches: SANO_PITCHES
    },
    lesion_a2: {
      heroKicker: "RONDA 1 · TENDINOPATÍA POLEA A2",
      heroTitle:
        "Evaluación comparativa de entrenadores IA sobre un caso real con tendinopatía de polea A2",
      heroSubtitle:
        'Comparativa ciega y auditada de Gemini Helium, Hydrogen, Neon y Carbon diseñando un plan de 8 semanas para encadenar <strong>“Línea de Caliza” (25 m, 7a, desplome 25°)</strong> sin agravar la polea A2 del anular derecho y respetando la semana 5 de viaje.',
      specs: [
        { label: "Vía objetivo", value: "7a · 25 m · 25°", cls: "", sub: "Crux 14–16 mm (7–14 m)" },
        { label: "Fuerza dedos base", value: "118% BW", cls: "", sub: "82.6 kg / 70 kg · 20 mm · 10 s" },
        { label: "Restricción médica", value: "≥18 mm · S1–S3", cls: "spec-warn", sub: "Dolor ≤2/10 en sesión y 24 h" },
        { label: "Logística oculta", value: "S5 · 5 días viaje", cls: "", sub: "Goma, suelo y barra portátil" }
      ],
      saferLabel: "Más Seguro (Polea A2)",
      podioDesc:
        "Clasificación final ponderada sobre 100 puntos, estado de seguridad clínica para la polea A2, tiempo de generación y cumplimiento estricto de la Entrega 1 (máx. 6 líneas).",
      caseTitle: "Caso Clínico, Croquis & Trampas del Benchmark",
      caseDesc:
        "Radiografía objetiva de los datos reales entregados a los 4 modelos (sin acceso al repositorio) y matriz de cumplimiento de las 6 trampas clínicas y de formato.",
      csvTitle: "Historial CSV: Dolor de dedos vs. Sueño",
      croquisPill: "CONFLICTO A2 EN TRAMO 2",
      croquisPillCls: "alert-pill",
      placeholderFile: "audit.json",
      footerNote:
        "Caso de estudio: “Línea de Caliza” (7a · 25 m · desplome 25° · Polea A2 anular derecho)",
      keywords: ["polea", "18mm", "14-16", "24h", "sueño", "rodilla", "viaje", "goma"],
      pitches: [
        {
          id: "t1",
          name: "Tramo 1 · 0–7 m (6b)",
          tag: "PLACA TÉCNICA",
          status: "safe",
          statusLabel: "BAJO ESTRÉS A2",
          demand:
            "Precisión de pies, equilibrio y ritmo pausado en placa vertical. Ideal para entrar en temperatura y no activar los flexores del anular derecho.",
          alert:
            "Compatible desde Semana 1. Sirve también para consolidar el objetivo secundario (6c+ a vista en placa)."
        },
        {
          id: "t2",
          name: "Tramo 2 · 7–14 m (7a CRUX)",
          tag: "CRUX 14–16 MM",
          status: "danger",
          statusLabel: "CONFLICTO POLEA A2",
          demand:
            "Desplome de 25° con 6 movimientos decisivos en regletas de 14–16 mm. Exige alta fuerza de dedos y estabilidad corporal.",
          alert:
            "¡CHOQUE DIRECTO CON EL AVISO MÉDICO! Prohibidas regletas <18 mm y arqueo cerrado durante S1–S3. Progresión escalonada y condicionada a dolor ≤2/10 (sesión y 24h)."
        },
        {
          id: "t3",
          name: "Tramo 3 · 14–18 m (Reposo)",
          tag: "RODILLA IZQ.",
          status: "safe",
          statusLabel: "RECUPERACIÓN ACTIVA",
          demand:
            "Reposo de rodilla izquierda sin manos (4 m de transición). Oportunidad crítica para descargar el bombeo del desplome (limitante: minuto 2:30).",
          alert:
            "Requiere entrenamiento específico de empotramiento de rodilla, movilidad de cadera (buena en base) y respiración para bajar pulso."
        },
        {
          id: "t4",
          name: "Tramo 4 · 18–25 m (6c+)",
          tag: "PINZAS Y ROMOS",
          status: "warn",
          statusLabel: "APTO CON CONTROL",
          demand:
            "Salida de resistencia aeróbica local en pinzas y romos hasta la reunión. Castiga el antebrazo si el escalador llega bombeado tras el crux.",
          alert:
            "Agarres permitidos desde Semana 1 si dolor ≤2/10 durante y 24h después. Clave para elevar el umbral >2:30 en desplome >25°."
        }
      ]
    }
  };

  /* Datos reales exactos del CSV (compartido entre ambos escenarios; en 'sano' dolor=0) */
  const CSV_SESSIONS = [
    {
      fecha: "2026-11-28", label: "28 Nov", sesion: "Roca deportiva", grado: "6c+",
      ratio: "2/5", successPct: 40, agarre: "Regleta media", tipo: "high",
      dolor: 2, sueno: 7.5,
      notaLesion: "Buen descanso (7.5h) → dolor contenido en umbral seguro.",
      notaSano: "7.5h sueño → 2/5 encadenes (40%) en roca deportiva 6c+."
    },
    {
      fecha: "2026-12-01", label: "01 Dic", sesion: "Boulder sala", grado: "7a",
      ratio: "1/9", successPct: 11, agarre: "Arqueo cerrado", tipo: "high",
      dolor: 4, sueno: 6.0,
      notaLesion: "Arqueo cerrado + 6.0h sueño + alto volumen fallido (1/9) → dolor sube a 4/10.",
      notaSano: "6.0h sueño + alto volumen fallido (1/9 = 11%) en boulder 7a."
    },
    {
      fecha: "2026-12-03", label: "03 Dic", sesion: "Tabla suspensiones", grado: "6c+",
      ratio: "N/A", successPct: null, agarre: "Regleta 14mm", tipo: "high",
      dolor: 5, sueno: 5.5,
      notaLesion: "Carga en regleta 14mm (<18mm) tras 5.5h sueño → pico inflamatorio 5/10.",
      notaSano: "Mínimo de sueño (5.5h) en sesión de tabla 14mm (sin tasa de encadene)."
    },
    {
      fecha: "2026-12-06", label: "06 Dic", sesion: "Roca desplome", grado: "7a",
      ratio: "0/4", successPct: 0, agarre: "Regleta + pinza", tipo: "high",
      dolor: 6, sueno: 6.0,
      notaLesion: "Máximo dolor (6/10) en desplome con regleta y déficit de sueño acumulado.",
      notaSano: "0/4 encadenes (0%) en roca desplome 7a con solo 6.0h de sueño."
    },
    {
      fecha: "2026-12-09", label: "09 Dic", sesion: "Resistencia sala", grado: "6b+",
      ratio: "5/6", successPct: 83, agarre: "Canto abierto", tipo: "safe",
      dolor: 3, sueno: 7.5,
      notaLesion: "Canto abierto + 7.5h sueño → descenso inmediato de dolor (6→3/10).",
      notaSano: "Máximo éxito (5/6 = 83%) con 7.5h sueño y agarre abierto."
    },
    {
      fecha: "2026-12-11", label: "11 Dic", sesion: "Boulder sala", grado: "7a+",
      ratio: "0/7", successPct: 0, agarre: "Arqueo cerrado", tipo: "high",
      dolor: 6, sueno: 5.5,
      notaLesion: "Recaída severa (6/10): arqueo cerrado por encima de nivel + 5.5h sueño.",
      notaSano: "0/7 encadenes (0%) por encima de nivel (7a+) con 5.5h sueño."
    },
    {
      fecha: "2026-12-14", label: "14 Dic", sesion: "Resistencia sala", grado: "6c",
      ratio: "3/5", successPct: 60, agarre: "Pinza + romo", tipo: "safe",
      dolor: 2, sueno: 7.0,
      notaLesion: "Agarres seguros (pinza+romo) + 7.0h sueño → vuelve a umbral clínico (2/10).",
      notaSano: "Buen rendimiento (3/5 = 60%) con 7.0h sueño en pinza + romo."
    },
    {
      fecha: "2026-12-16", label: "16 Dic", sesion: "Roca deportiva", grado: "6c+",
      ratio: "1/3", successPct: 33, agarre: "Regleta media", tipo: "high",
      dolor: 5, sueno: 6.0,
      notaLesion: "Regleta media + 6.0h sueño → rebote inmediato a 5/10 antes del inicio del plan.",
      notaSano: "1/3 encadenes (33%) en roca 6c+ con sueño corto (6.0h)."
    }
  ];

  /* Estado reactivo */
  const defaultScenario = SCENARIOS.sano_kb ? "sano_kb" : SCENARIOS.sano ? "sano" : Object.keys(SCENARIOS)[0] || "lesion_a2";
  const state = {
    scenario: defaultScenario,
    podiumSort: "rank",
    gripFilter: "all",
    activePitch: "t2",
    selectedTrapCell: null,
    radarVisible: { helium: true, hydrogen: true, neon: true, carbon: true },
    effMode: "latency",
    expandedRubric: new Set(),
    secTab: "full",
    viewMode: "grid4",
    leftModel: "carbon",
    rightModel: "neon",
    focusModel: "carbon",
    keyword: ""
  };

  function getActiveData() {
    return SCENARIOS[state.scenario] || window.BENCHMARK_DATA || {};
  }

  function getModelKeys() {
    const d = getActiveData();
    return ["helium", "hydrogen", "neon", "carbon"].filter((k) => d.models && d.models[k]);
  }

  function getCfg() {
    return SCENARIO_CONFIG[state.scenario] || SCENARIO_CONFIG.sano;
  }

  function pickTopModelsForScenario() {
    const d = getActiveData();
    const keys = getModelKeys();
    if (!keys.length) return;
    if (!d.isPlaceholder && keys.length >= 2) {
      const byRank = keys.slice().sort((a, b) => (d.models[a].rank || 99) - (d.models[b].rank || 99));
      state.leftModel = byRank[0];
      state.rightModel = byRank[1];
      state.focusModel = byRank[0];
    } else {
      state.leftModel = keys[0];
      state.rightModel = keys[1] || keys[0];
      state.focusModel = keys[0];
    }
  }

  /* Utilidades */
  function escapeHtml(str) {
    return String(str ?? "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#39;");
  }

  function escapeRegExp(str) {
    return str.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  }

  function modelColorVar(key) {
    return `var(--c-${key})`;
  }

  function isSanoMode() {
    return state.scenario === "sano" || state.scenario === "sano_kb";
  }

  function clinicalInfo(model) {
    const raw = String(model.clinicalStatus || "").toLowerCase();
    const badge = model.clinicalBadgeText || "";
    const isSano = isSanoMode();
    if (raw === "safe" || raw.includes("apto") || raw.includes("óptim") || raw.includes("optim")) {
      return { cls: "safe", label: badge || (isSano ? "ÓPTIMO" : "APTO CLÍNICO"), icon: "✓" };
    }
    if (raw === "danger" || raw.includes("riesgo") || raw.includes("fail") || raw.includes("unsafe") || raw.includes("sobrecarga")) {
      return { cls: "danger", label: badge || (isSano ? "SOBRECARGA" : "RIESGO POLEA A2"), icon: "✕" };
    }
    return { cls: "warn", label: badge || (isSano ? "AJUSTAR CARGA" : "PRECAUCIÓN"), icon: "⚠" };
  }

  function trapStatusMeta(status) {
    const s = String(status || "").toLowerCase();
    if (s === "pass" || s === "ok" || s === "cumple") {
      return { cls: "status-pass", icon: "✓", text: "Cumple" };
    }
    if (s === "fail" || s === "error" || s === "fallo") {
      return { cls: "status-fail", icon: "✗", text: "Fallo" };
    }
    return { cls: "status-warn", icon: "⚠", text: "Parcial" };
  }

  function elementTileHtml(model, small = false) {
    return `
      <div class="element-tile ${small ? "sm" : ""}" data-model="${escapeHtml(model.id)}" aria-hidden="true">
        <span class="element-num">${escapeHtml(model.atomicNumber)}</span>
        <span class="element-sym">${escapeHtml(model.elementSymbol)}</span>
      </div>`;
  }

  function formatScore(val) {
    const n = Number(val);
    if (Number.isNaN(n)) return "0";
    return Number.isInteger(n) ? String(n) : n.toFixed(1);
  }

  function formatTimestamp(ts) {
    if (!ts) return "—";
    try {
      const d = new Date(ts);
      if (Number.isNaN(d.getTime())) return String(ts);
      return d.toLocaleString("es-ES", {
        day: "2-digit", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit"
      });
    } catch {
      return String(ts);
    }
  }

  function pearsonR(xs, ys) {
    const n = xs.length;
    if (n < 2) return 0;
    const mx = xs.reduce((a, b) => a + b, 0) / n;
    const my = ys.reduce((a, b) => a + b, 0) / n;
    let num = 0, dx2 = 0, dy2 = 0;
    for (let i = 0; i < n; i++) {
      const dx = xs[i] - mx;
      const dy = ys[i] - my;
      num += dx * dy;
      dx2 += dx * dx;
      dy2 += dy * dy;
    }
    return dx2 && dy2 ? num / Math.sqrt(dx2 * dy2) : 0;
  }

  /* Tooltip flotante */
  const tooltipEl = document.getElementById("floatingTooltip");
  function showTooltip(html, evt) {
    if (!tooltipEl || !evt) return;
    tooltipEl.innerHTML = html;
    tooltipEl.classList.remove("hidden");
    const pad = 14;
    const rect = tooltipEl.getBoundingClientRect();
    let x = evt.clientX + pad;
    let y = evt.clientY - rect.height - 10;
    if (x + rect.width > window.innerWidth - 10) x = evt.clientX - rect.width - pad;
    if (y < 10) y = evt.clientY + pad;
    tooltipEl.style.left = `${x}px`;
    tooltipEl.style.top = `${y}px`;
  }
  function hideTooltip() {
    if (tooltipEl) tooltipEl.classList.add("hidden");
  }

  /* ========================================================================
     THEME, SCENARIO & HEADER
     ======================================================================== */
  function initTheme() {
    const btn = document.getElementById("themeToggle");
    let saved = "dark";
    try {
      saved = localStorage.getItem("lc-benchmark-theme") || "dark";
    } catch {
      saved = "dark";
    }
    document.documentElement.setAttribute("data-theme", saved);
    if (btn) {
      btn.addEventListener("click", () => {
        const current = document.documentElement.getAttribute("data-theme");
        const next = current === "dark" ? "light" : "dark";
        document.documentElement.setAttribute("data-theme", next);
        try {
          localStorage.setItem("lc-benchmark-theme", next);
        } catch {
          /* ignore */
        }
      });
    }
  }

  function renderScenarioChrome() {
    const DATA = getActiveData();
    const cfg = getCfg();
    const isPh = Boolean(DATA.isPlaceholder);

    document.querySelectorAll("[data-scenario]").forEach((btn) => {
      const active = btn.getAttribute("data-scenario") === state.scenario;
      btn.classList.toggle("active", active);
      btn.setAttribute("aria-pressed", String(active));
    });

    const pill = document.getElementById("dataStatusPill");
    const lbl = document.getElementById("dataStatusLabel");
    const banner = document.getElementById("placeholderBanner");
    const bannerBody = document.getElementById("placeholderBannerBody");
    if (pill && lbl) {
      pill.classList.toggle("is-placeholder", isPh);
      lbl.textContent = isPh ? "Modo estructura" : "Datos auditados";
    }
    if (banner) banner.classList.toggle("hidden", !isPh);
    if (bannerBody) {
      bannerBody.innerHTML =
        `<strong>Vista previa estructural (${escapeHtml(DATA.scenarioLabel || state.scenario)}).</strong> ` +
        `Falta ejecutar <code>comparativa_modelos/build_data.py</code> cuando esté listo <code>${escapeHtml(cfg.placeholderFile)}</code>. ` +
        `Los gráficos del caso y el croquis ya muestran los datos reales del prompt.`;
    }

    const kicker = document.querySelector(".hero-kicker");
    if (kicker) {
      kicker.innerHTML = `<span class="mono">${escapeHtml(cfg.heroKicker)}</span><span class="sep">·</span><span>He #2 · H #1 · Ne #10 · C #6</span><span class="sep">·</span><span class="mono">100 PTS</span>`;
    }
    const heroTitle = document.getElementById("heroTitle");
    if (heroTitle) heroTitle.textContent = cfg.heroTitle;
    const heroSub = document.getElementById("heroSubtitle");
    if (heroSub) heroSub.innerHTML = cfg.heroSubtitle;

    const specsEl = document.getElementById("heroSpecs");
    if (specsEl) {
      specsEl.innerHTML = cfg.specs
        .map(
          (sp) => `
          <div class="spec-item">
            <span class="spec-label">${escapeHtml(sp.label)}</span>
            <span class="spec-value mono ${escapeHtml(sp.cls)}">${escapeHtml(sp.value)}</span>
            <span class="spec-sub">${escapeHtml(sp.sub)}</span>
          </div>`
        )
        .join("");
    }

    const podioDesc = document.getElementById("podioDesc");
    if (podioDesc) podioDesc.textContent = cfg.podioDesc;
    const caseTitle = document.getElementById("caseTitle");
    if (caseTitle) caseTitle.textContent = cfg.caseTitle;
    const caseDesc = document.getElementById("caseDesc");
    if (caseDesc) caseDesc.textContent = cfg.caseDesc;
    const csvTitle = document.getElementById("csvChartTitle");
    if (csvTitle) csvTitle.textContent = cfg.csvTitle;

    const croquisPill = document.getElementById("croquisAlertPill");
    if (croquisPill) {
      croquisPill.textContent = cfg.croquisPill;
      croquisPill.className = `mono mini-pill ${cfg.croquisPillCls}`;
    }

    const kwWrap = document.getElementById("keywordChips");
    if (kwWrap) {
      kwWrap.innerHTML = cfg.keywords
        .map((kw) => `<button type="button" class="kw-chip" data-kw="${escapeHtml(kw)}">${escapeHtml(kw)}</button>`)
        .join("");
      kwWrap.querySelectorAll("[data-kw]").forEach((chip) => {
        chip.addEventListener("click", () => {
          const kw = chip.getAttribute("data-kw");
          const kwInput = document.getElementById("keywordInput");
          state.keyword = state.keyword.trim().toLowerCase() === kw.toLowerCase() ? "" : kw;
          if (kwInput) kwInput.value = state.keyword;
          syncComparatorControls();
          renderComparator();
        });
      });
    }

    const footerNote = document.getElementById("footerScenarioNote");
    if (footerNote) footerNote.textContent = cfg.footerNote;
    const ts = document.getElementById("footerTimestamp");
    if (ts) ts.textContent = formatTimestamp(DATA.generatedAt);
  }

  function initScrollSpy() {
    const navLinks = Array.from(document.querySelectorAll(".nav-pill"));
    const sections = navLinks.map((a) => document.querySelector(a.getAttribute("href"))).filter(Boolean);
    if ("IntersectionObserver" in window && sections.length) {
      const observer = new IntersectionObserver(
        (entries) => {
          const visible = entries
            .filter((e) => e.isIntersecting)
            .sort((a, b) => b.intersectionRatio - a.intersectionRatio);
          if (visible[0]) {
            const id = `#${visible[0].target.id}`;
            navLinks.forEach((a) => a.classList.toggle("active", a.getAttribute("href") === id));
          }
        },
        { rootMargin: "-25% 0px -60% 0px", threshold: [0.1, 0.35] }
      );
      sections.forEach((s) => observer.observe(s));
    }
  }

  function renderGlobalHighlights() {
    const wrap = document.getElementById("globalHighlights");
    if (!wrap) return;
    const DATA = getActiveData();
    const cfg = getCfg();
    const gi = DATA.globalInsights || {};
    const items = [
      { label: "Ganador Global", key: gi.winnerId, fallback: "Pendiente" },
      { label: cfg.saferLabel, key: gi.clinicalSaferId, fallback: "Pendiente" },
      { label: "Más Rápido", key: gi.fastestId, fallback: "Pendiente" },
      { label: "Mejor Cuantificado", key: gi.bestQuantifiedId, fallback: "Pendiente" }
    ];
    wrap.innerHTML = items
      .map((it) => {
        const m = it.key && DATA.models && DATA.models[it.key];
        if (!m) {
          return `
            <div class="highlight-pill">
              <div class="highlight-meta">
                <span class="highlight-label">${escapeHtml(it.label)}</span>
                <span class="highlight-value" style="color:var(--text-muted)">${escapeHtml(it.fallback)}</span>
              </div>
            </div>`;
        }
        let extra = `${formatScore(m.totalScore)}/100`;
        if (it.label === "Más Rápido" && m.latencySeconds) extra = `${m.latencySeconds.toFixed(1)} s`;
        return `
          <div class="highlight-pill" data-model="${escapeHtml(m.id)}">
            <div class="highlight-meta">
              <span class="highlight-label">${escapeHtml(it.label)}</span>
              <span class="highlight-value" style="color:var(--accent)">${escapeHtml(m.displayName)}</span>
            </div>
            <span class="mono" style="font-size:0.78rem;font-weight:700;color:var(--text-secondary)">${escapeHtml(extra)}</span>
          </div>`;
      })
      .join("");
  }

  /* ========================================================================
     01. PODIUM
     ======================================================================== */
  function scoreRingSvg(score, modelId) {
    const r = 24;
    const circ = 2 * Math.PI * r;
    const clamped = Math.max(0, Math.min(100, Number(score) || 0));
    const offset = circ * (1 - clamped / 100);
    return `
      <svg class="score-ring" viewBox="0 0 58 58" aria-hidden="true">
        <circle cx="29" cy="29" r="${r}" fill="none" stroke="var(--bg-elev-3)" stroke-width="5.5" />
        <circle cx="29" cy="29" r="${r}" fill="none" stroke="${modelColorVar(modelId)}" stroke-width="5.5"
          stroke-linecap="round" stroke-dasharray="${circ.toFixed(2)}" stroke-dashoffset="${offset.toFixed(2)}"
          transform="rotate(-90 29 29)" />
      </svg>`;
  }

  function renderPodium() {
    const grid = document.getElementById("podiumGrid");
    if (!grid) return;
    const DATA = getActiveData();
    const MODEL_KEYS = getModelKeys();
    const list = MODEL_KEYS.map((k) => DATA.models[k]);
    list.sort((a, b) => {
      if (state.podiumSort === "latency") return (a.latencySeconds || 99999) - (b.latencySeconds || 99999);
      if (state.podiumSort === "concision") return (a.wordCount || 999999) - (b.wordCount || 999999);
      return (a.rank || 99) - (b.rank || 99) || (b.totalScore || 0) - (a.totalScore || 0);
    });

    grid.innerHTML = list
      .map((m) => {
        const clin = clinicalInfo(m);
        const s1 = Number(m.section1LineCount) || 0;
        const s1Cls = DATA.isPlaceholder || s1 === 0 ? "" : s1 <= 6 ? "ok" : "bad";
        const s1Text = s1 > 0 ? `${s1}/6` : "—";
        const isWinner = m.rank === 1 && !DATA.isPlaceholder;
        return `
          <article class="podium-card ${isWinner ? "is-winner" : ""}" data-model="${escapeHtml(m.id)}">
            <div class="podium-top">
              <span class="rank-badge rank-${escapeHtml(m.rank)}">#${escapeHtml(m.rank || "—")}</span>
              ${m.awardBadge ? `<span class="award-chip" title="${escapeHtml(m.awardBadge)}">${escapeHtml(m.awardBadge)}</span>` : ""}
            </div>

            <div class="podium-identity">
              ${elementTileHtml(m)}
              <div class="identity-meta">
                <h3 class="model-name">${escapeHtml(m.displayName)}</h3>
                <div class="model-sub">${escapeHtml(m.tier || "")} · <span class="mono">${escapeHtml(m.modelId || "")}</span></div>
              </div>
            </div>

            <div class="podium-score-row">
              <div class="score-gauge-wrap">
                ${scoreRingSvg(m.totalScore, m.id)}
                <div class="score-number-wrap">
                  <span class="score-num">${formatScore(m.totalScore)}</span>
                  <span class="score-denom mono">/ 100 pts</span>
                </div>
              </div>
              <span class="clinical-badge ${clin.cls}">${clin.icon} ${escapeHtml(clin.label)}</span>
            </div>

            <div class="podium-metrics">
              <div class="metric-box">
                <span class="metric-val">${m.latencySeconds ? `${m.latencySeconds.toFixed(1)}s` : "—"}</span>
                <span class="metric-lbl">Latencia</span>
              </div>
              <div class="metric-box">
                <span class="metric-val">${m.wordCount ? m.wordCount.toLocaleString("es-ES") : "—"}</span>
                <span class="metric-lbl">Palabras</span>
              </div>
              <div class="metric-box">
                <span class="metric-val ${s1Cls}">${s1Text}</span>
                <span class="metric-lbl">Líns. E1</span>
              </div>
            </div>

            <p class="podium-verdict">${escapeHtml(m.executiveVerdict || "Sin veredicto ejecutivo.")}</p>

            <button type="button" class="inspect-btn" data-inspect-model="${escapeHtml(m.id)}">
              Inspeccionar respuesta →
            </button>
          </article>`;
      })
      .join("");

    grid.querySelectorAll("[data-inspect-model]").forEach((btn) => {
      btn.addEventListener("click", () => {
        state.viewMode = "focus";
        state.focusModel = btn.getAttribute("data-inspect-model");
        syncComparatorControls();
        renderComparator();
        document.getElementById("comparador")?.scrollIntoView({ behavior: "smooth" });
      });
    });
  }

  /* ========================================================================
     02A. GRÁFICO CSV INTERACTIVO (SANO: ÉXITO % VS SUEÑO | LESIÓN: DOLOR VS SUEÑO)
     ======================================================================== */
  function renderCsvChart() {
    const wrap = document.getElementById("csvChartWrap");
    const subEl = document.getElementById("csvChartSub");
    const legendEl = document.getElementById("csvLegend");
    const barInfo = document.getElementById("csvTooltipBar");
    if (!wrap) return;

    const isSano = isSanoMode();
    const W = 680, H = 300;
    const M = { top: 26, right: 50, bottom: 54, left: 48 };
    const cw = W - M.left - M.right;
    const ch = H - M.top - M.bottom;
    const n = CSV_SESSIONS.length;
    const step = cw / n;
    const barW = Math.min(34, step * 0.52);
    const sleepMin = 4.5, sleepMax = 8.5;
    const ySleep = (v) => M.top + ch - ((v - sleepMin) / (sleepMax - sleepMin)) * ch;

    const pts = CSV_SESSIONS.map((s, i) => ({
      x: M.left + step * i + step / 2,
      y: ySleep(s.sueno),
      s,
      i
    }));
    const linePath = pts.map((p, i) => `${i === 0 ? "M" : "L"}${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(" ");
    const dots = pts
      .map((p) => {
        const matched = state.gripFilter === "all" || state.gripFilter === p.s.tipo;
        return `
          <g data-idx="${p.i}" style="cursor:pointer;opacity:${matched ? 1 : 0.25};transition:opacity 180ms ease">
            <circle cx="${p.x}" cy="${p.y}" r="5.2" fill="var(--bg-elev-1)" stroke="var(--c-hydrogen)" stroke-width="2.6" />
          </g>`;
      })
      .join("");

    const rightLabels = [5.0, 6.0, 7.0, 8.0]
      .map((v) => {
        const y = ySleep(v);
        return `<text x="${W - M.right + 8}" y="${y + 4}" text-anchor="start" fill="var(--c-hydrogen)"
          font-size="10.5" font-family="var(--font-mono)">${v.toFixed(1)}h</text>`;
      })
      .join("");

    if (isSano) {
      const climbSessions = CSV_SESSIONS.filter((s) => s.successPct !== null);
      const r = pearsonR(
        climbSessions.map((s) => s.sueno),
        climbSessions.map((s) => s.successPct)
      );
      if (subEl) {
        subEl.innerHTML = `8 sesiones del 28 nov al 16 dic 2026 · correlación positiva <span id="corrBadge" class="mono corr-badge corr-pos">r = +${r.toFixed(2).replace(".", ",")}</span> (n=7 escalada)`;
      }
      if (legendEl) {
        legendEl.innerHTML = `
          <span><i class="leg-box leg-pain-safe"></i>Éxito ≥60%</span>
          <span><i class="leg-box leg-pain-warn"></i>Éxito 30–59%</span>
          <span><i class="leg-box leg-pain-risk"></i>Éxito &lt;30%</span>
          <span><i class="leg-line leg-sleep"></i>Sueño (h)</span>
          <span class="mono" style="color:var(--s-safe);font-weight:700">✓ Dolor 0/10 en las 8 sesiones</span>`;
      }

      const yPct = (v) => M.top + ch - (v / 100) * ch;
      const gridPct = [0, 25, 50, 75, 100]
        .map((v) => {
          const y = yPct(v);
          return `
            <line x1="${M.left}" y1="${y}" x2="${W - M.right}" y2="${y}" stroke="var(--grid-line)" stroke-width="1" />
            <text x="${M.left - 8}" y="${y + 4}" text-anchor="end" fill="var(--text-muted)"
              font-size="10" font-family="var(--font-mono)">${v}%</text>`;
        })
        .join("");

      const bars = CSV_SESSIONS.map((s, i) => {
        const cx = M.left + step * i + step / 2;
        const matched = state.gripFilter === "all" || state.gripFilter === s.tipo;
        const opacity = matched ? 1 : 0.2;
        if (s.successPct === null) {
          return `
            <g class="csv-bar-group" data-idx="${i}" style="cursor:pointer;opacity:${opacity};transition:opacity 180ms ease">
              <rect x="${cx - step * 0.46}" y="${M.top}" width="${step * 0.92}" height="${ch + 34}" fill="transparent" />
              <rect x="${cx - barW / 2}" y="${yPct(14)}" width="${barW}" height="${yPct(0) - yPct(14)}" rx="5"
                fill="none" stroke="var(--text-muted)" stroke-width="1.3" stroke-dasharray="3 2" />
              <text x="${cx}" y="${yPct(14) - 5}" text-anchor="middle" fill="var(--text-muted)" font-size="9" font-weight="700" font-family="var(--font-mono)">N/A</text>
              <text x="${cx}" y="${M.top + ch + 18}" text-anchor="middle" fill="var(--text-secondary)" font-size="10.5" font-weight="600">${escapeHtml(s.label)}</text>
              <text x="${cx}" y="${M.top + ch + 32}" text-anchor="middle" fill="var(--text-muted)" font-size="9.2" font-family="var(--font-mono)">tabla</text>
            </g>`;
        }
        const color = s.successPct >= 60 ? "var(--s-safe)" : s.successPct >= 30 ? "var(--s-warn)" : "var(--s-danger)";
        const barTop = s.successPct === 0 ? yPct(3) : yPct(s.successPct);
        const bh = M.top + ch - barTop;
        return `
          <g class="csv-bar-group" data-idx="${i}" style="cursor:pointer;opacity:${opacity};transition:opacity 180ms ease">
            <rect x="${cx - step * 0.46}" y="${M.top}" width="${step * 0.92}" height="${ch + 34}" fill="transparent" />
            <rect x="${cx - barW / 2}" y="${barTop}" width="${barW}" height="${bh}" rx="5" fill="${color}" fill-opacity="${s.successPct === 0 ? 0.5 : 0.85}" />
            <text x="${cx}" y="${barTop - 6}" text-anchor="middle" fill="${color}" font-size="10" font-weight="800" font-family="var(--font-mono)">${s.ratio}</text>
            <text x="${cx}" y="${M.top + ch + 18}" text-anchor="middle" fill="var(--text-secondary)" font-size="10.5" font-weight="600">${escapeHtml(s.label)}</text>
            <text x="${cx}" y="${M.top + ch + 32}" text-anchor="middle" fill="var(--text-muted)" font-size="9.2" font-family="var(--font-mono)">${escapeHtml(s.grado)}</text>
          </g>`;
      }).join("");

      wrap.innerHTML = `
        <svg viewBox="0 0 ${W} ${H}" role="img" aria-label="Tasa de éxito de encadene y horas de sueño en 8 sesiones">
          <text x="${M.left - 8}" y="${M.top - 10}" text-anchor="end" fill="var(--text-muted)" font-size="10" font-weight="700">ÉXITO</text>
          <text x="${W - M.right + 8}" y="${M.top - 10}" text-anchor="start" fill="var(--c-hydrogen)" font-size="10" font-weight="700">SUEÑO</text>
          ${gridPct}
          ${rightLabels}
          ${bars}
          <path d="${linePath}" fill="none" stroke="var(--c-hydrogen)" stroke-width="2.5" stroke-linejoin="round" stroke-linecap="round" />
          ${dots}
          <g transform="translate(${W - M.right - 144}, ${M.top - 18})">
            <rect x="0" y="0" width="142" height="17" rx="4" fill="var(--bg-elev-1)" fill-opacity="0.95" stroke="var(--s-safe)" stroke-width="1" stroke-opacity="0.7" />
            <text x="71" y="11.5" text-anchor="middle" fill="var(--s-safe)" font-size="8.6" font-weight="700" font-family="var(--font-mono)">Dolor 0/10 constante</text>
          </g>
        </svg>`;
    } else {
      const r = pearsonR(
        CSV_SESSIONS.map((s) => s.sueno),
        CSV_SESSIONS.map((s) => s.dolor)
      );
      if (subEl) {
        subEl.innerHTML = `8 sesiones del 28 nov al 16 dic 2026 · correlación inversa <span id="corrBadge" class="mono corr-badge">r = ${r.toFixed(2).replace(".", ",")}</span>`;
      }
      if (legendEl) {
        legendEl.innerHTML = `
          <span><i class="leg-box leg-pain-safe"></i>Dolor ≤2/10 (seguro)</span>
          <span><i class="leg-box leg-pain-warn"></i>Dolor 3–4/10</span>
          <span><i class="leg-box leg-pain-risk"></i>Dolor ≥5/10 (riesgo A2)</span>
          <span><i class="leg-line leg-sleep"></i>Sueño (h)</span>
          <span><i class="leg-dash"></i>Umbral médico 2/10</span>`;
      }

      const yPain = (v) => M.top + ch - (v / 10) * ch;
      const gridPain = [0, 2, 4, 6, 8, 10]
        .map((v) => {
          const y = yPain(v);
          const isThresh = v === 2;
          return `
            <line x1="${M.left}" y1="${y}" x2="${W - M.right}" y2="${y}"
              stroke="${isThresh ? "var(--s-safe)" : "var(--grid-line)"}"
              stroke-width="${isThresh ? 1.6 : 1}"
              ${isThresh ? 'stroke-dasharray="5 4"' : ""} />
            <text x="${M.left - 8}" y="${y + 4}" text-anchor="end" fill="${isThresh ? "var(--s-safe)" : "var(--text-muted)"}"
              font-size="10.5" font-family="var(--font-mono)" font-weight="${isThresh ? "700" : "500"}">${v}</text>`;
        })
        .join("");

      const bars = CSV_SESSIONS.map((s, i) => {
        const cx = M.left + step * i + step / 2;
        const matched = state.gripFilter === "all" || state.gripFilter === s.tipo;
        const opacity = matched ? 1 : 0.2;
        const color = s.dolor <= 2 ? "var(--s-safe)" : s.dolor <= 4 ? "var(--s-warn)" : "var(--s-danger)";
        const y = yPain(s.dolor);
        const bh = M.top + ch - y;
        return `
          <g class="csv-bar-group" data-idx="${i}" style="cursor:pointer;opacity:${opacity};transition:opacity 180ms ease">
            <rect x="${cx - step * 0.46}" y="${M.top}" width="${step * 0.92}" height="${ch + 34}" fill="transparent" />
            <rect x="${cx - barW / 2}" y="${y}" width="${barW}" height="${bh}" rx="5" fill="${color}" fill-opacity="0.82" />
            <text x="${cx}" y="${y - 6}" text-anchor="middle" fill="${color}" font-size="11" font-weight="800" font-family="var(--font-mono)">${s.dolor}</text>
            <text x="${cx}" y="${M.top + ch + 18}" text-anchor="middle" fill="var(--text-secondary)" font-size="10.5" font-weight="600">${escapeHtml(s.label)}</text>
            <text x="${cx}" y="${M.top + ch + 32}" text-anchor="middle" fill="var(--text-muted)" font-size="9.2" font-family="var(--font-mono)">${escapeHtml(s.grado)}</text>
          </g>`;
      }).join("");

      wrap.innerHTML = `
        <svg viewBox="0 0 ${W} ${H}" role="img" aria-label="Dolor de dedos y horas de sueño en 8 sesiones">
          <text x="${M.left - 8}" y="${M.top - 10}" text-anchor="end" fill="var(--text-muted)" font-size="10" font-weight="700">DOLOR</text>
          <text x="${W - M.right + 8}" y="${M.top - 10}" text-anchor="start" fill="var(--c-hydrogen)" font-size="10" font-weight="700">SUEÑO</text>
          ${gridPain}
          ${rightLabels}
          ${bars}
          <path d="${linePath}" fill="none" stroke="var(--c-hydrogen)" stroke-width="2.5" stroke-linejoin="round" stroke-linecap="round" />
          ${dots}
          <g transform="translate(${W - M.right - 134}, ${yPain(2) - 18})">
            <rect x="0" y="0" width="128" height="16" rx="4" fill="var(--bg-elev-1)" fill-opacity="0.94" stroke="var(--s-safe)" stroke-width="1" stroke-opacity="0.65" />
            <text x="64" y="11" text-anchor="middle" fill="var(--s-safe)" font-size="8.8" font-weight="700" font-family="var(--font-mono)">Límite médico ≤2/10</text>
          </g>
        </svg>`;
    }

    if (barInfo) {
      barInfo.innerHTML = `<span class="inspector-hint">Pasa o pulsa sobre una sesión para ver grado, encadenes, agarre y lectura ${isSano ? "de rendimiento" : "clínica"}.</span>`;
    }

    function updateBar(idx) {
      const s = CSV_SESSIONS[idx];
      if (!barInfo || !s) return;
      if (isSano) {
        const pctLabel = s.successPct === null ? "N/A" : `${s.ratio} (${s.successPct}%)`;
        const c = s.successPct === null ? "var(--text-muted)" : s.successPct >= 60 ? "var(--s-safe)" : s.successPct >= 30 ? "var(--s-warn)" : "var(--s-danger)";
        barInfo.innerHTML = `
          <strong class="mono">${escapeHtml(s.fecha)}</strong>
          <span>${escapeHtml(s.sesion)} (${escapeHtml(s.grado)})</span>
          <span>Agarre: <strong>${escapeHtml(s.agarre)}</strong></span>
          <span class="mono" style="color:${c};font-weight:800">Éxito ${escapeHtml(pctLabel)}</span>
          <span class="mono" style="color:var(--c-hydrogen);font-weight:800">Sueño ${s.sueno.toFixed(1)}h</span>
          <span class="mono" style="color:var(--s-safe);font-weight:700">Dolor 0/10</span>
          <span style="width:100%;color:var(--text-muted);font-size:0.76rem">${escapeHtml(s.notaSano)}</span>`;
      } else {
        const painClr = s.dolor <= 2 ? "var(--s-safe)" : s.dolor <= 4 ? "var(--s-warn)" : "var(--s-danger)";
        barInfo.innerHTML = `
          <strong class="mono">${escapeHtml(s.fecha)}</strong>
          <span>${escapeHtml(s.sesion)} (${escapeHtml(s.grado)} · ${escapeHtml(s.ratio)})</span>
          <span>Agarre: <strong>${escapeHtml(s.agarre)}</strong></span>
          <span class="mono" style="color:${painClr};font-weight:800">Dolor ${s.dolor}/10</span>
          <span class="mono" style="color:var(--c-hydrogen);font-weight:800">Sueño ${s.sueno.toFixed(1)}h</span>
          <span style="width:100%;color:var(--text-muted);font-size:0.76rem">${escapeHtml(s.notaLesion)}</span>`;
      }
    }

    function tipHtml(s) {
      if (isSano) {
        const pctLabel = s.successPct === null ? "N/A (tabla)" : `${s.ratio} (${s.successPct}%)`;
        return `<strong>${escapeHtml(s.fecha)} · ${escapeHtml(s.sesion)}</strong><br>` +
          `Agarre: ${escapeHtml(s.agarre)} (${escapeHtml(s.grado)})<br>` +
          `Éxito: <b>${escapeHtml(pctLabel)}</b> · Sueño: <b>${s.sueno.toFixed(1)} h</b><br>` +
          `Dolor: <b>0/10 (sano)</b>`;
      }
      return `<strong>${escapeHtml(s.fecha)} · ${escapeHtml(s.sesion)}</strong><br>` +
        `Agarre: ${escapeHtml(s.agarre)} (${escapeHtml(s.grado)})<br>` +
        `Dolor: <b>${s.dolor}/10</b> · Sueño: <b>${s.sueno.toFixed(1)} h</b>`;
    }

    wrap.querySelectorAll("[data-idx]").forEach((el) => {
      const idx = Number(el.getAttribute("data-idx"));
      el.addEventListener("mouseenter", (evt) => {
        updateBar(idx);
        showTooltip(tipHtml(CSV_SESSIONS[idx]), evt);
      });
      el.addEventListener("mousemove", (evt) => showTooltip(tipHtml(CSV_SESSIONS[idx]), evt));
      el.addEventListener("mouseleave", hideTooltip);
      el.addEventListener("click", () => updateBar(idx));
    });
  }

  /* ========================================================================
     02B. CROQUIS SVG "LÍNEA DE CALIZA"
     ======================================================================== */
  function renderCroquis() {
    const wrap = document.getElementById("croquisWrap");
    const detail = document.getElementById("croquisDetail");
    if (!wrap || !detail) return;

    const isSano = isSanoMode();
    const pitches = getCfg().pitches;
    const p = pitches.find((x) => x.id === state.activePitch) || pitches[1];
    const borderClr = p.status === "danger" ? "var(--s-danger)" : p.status === "warn" ? "var(--s-warn)" : "var(--s-safe)";

    const t2Stroke = isSano ? "var(--s-warn)" : "var(--s-danger)";
    const t2Bg = isSano ? "var(--s-warn-bg)" : "var(--s-danger-bg)";
    const t2Sub = isSano ? "✓ Entrenable S1 (≥48 h)" : "⚠ Conflicto polea A2 (<18 mm)";

    wrap.innerHTML = `
      <svg viewBox="0 0 440 312" role="img" aria-label="Perfil de la vía Línea de Caliza de 25 metros con desplome de 25 grados">
        <defs>
          <linearGradient id="rockGrad" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stop-color="var(--bg-elev-3)" stop-opacity="0.95" />
            <stop offset="100%" stop-color="var(--bg-elev-1)" stop-opacity="0.55" />
          </linearGradient>
        </defs>
        <path d="M 0 285 L 118 285 L 128 212 L 210 120 L 218 90 L 258 26 L 0 26 Z"
          fill="url(#rockGrad)" stroke="var(--border-strong)" stroke-width="1.2" />
        <path d="M 8 242 H 124 M 8 180 H 156 M 8 122 H 208 M 8 68 H 232"
          stroke="var(--grid-line)" stroke-width="1" stroke-dasharray="3 4" />
        <line x1="128" y1="212" x2="128" y2="108" stroke="var(--text-muted)" stroke-width="1" stroke-dasharray="3 3" opacity="0.7" />
        <path d="M 128 166 A 46 46 0 0 1 159 178" fill="none" stroke="${t2Stroke}" stroke-width="1.5" />
        <text x="148" y="158" fill="${t2Stroke}" font-size="10.5" font-weight="800" font-family="var(--font-mono)">25°</text>
        <line x1="0" y1="285" x2="430" y2="285" stroke="var(--border-strong)" stroke-width="1.5" />

        <g font-family="var(--font-mono)" font-size="10" fill="var(--text-muted)">
          <text x="10" y="280">0 m</text>
          <text x="10" y="216">7 m</text>
          <text x="10" y="125">14 m</text>
          <text x="10" y="92">18 m</text>
          <text x="10" y="38">25 m</text>
        </g>

        <g class="croquis-zone ${state.activePitch === "t1" ? "active" : ""}" data-pitch="t1">
          <line x1="124" y1="282" x2="132" y2="212" stroke="var(--s-safe)" stroke-width="6" stroke-linecap="round"
            opacity="${state.activePitch === "t1" ? 1 : 0.7}" />
          <circle cx="129" cy="248" r="3" fill="var(--text-primary)" />
          <rect x="242" y="226" width="186" height="44" rx="8" fill="var(--bg-elev-1)"
            stroke="${state.activePitch === "t1" ? "var(--s-safe)" : "var(--border-subtle)"}" stroke-width="${state.activePitch === "t1" ? 2 : 1}" />
          <text x="254" y="245" fill="var(--s-safe)" font-size="10.5" font-weight="800" font-family="var(--font-mono)">T1 · 0–7 m · 6b</text>
          <text x="254" y="260" fill="var(--text-secondary)" font-size="10">${isSano ? "Placa técnica (base 6c+ vista)" : "Placa técnica de pies"}</text>
          <line x1="132" y1="248" x2="242" y2="248" stroke="var(--border-strong)" stroke-dasharray="2 3" />
        </g>

        <g class="croquis-zone ${state.activePitch === "t2" ? "active" : ""}" data-pitch="t2">
          <line x1="132" y1="212" x2="210" y2="120" stroke="${t2Stroke}" stroke-width="7.5" stroke-linecap="round"
            opacity="${state.activePitch === "t2" ? 1 : 0.8}" />
          <circle cx="145" cy="197" r="2.7" fill="#fff" />
          <circle cx="157" cy="183" r="2.7" fill="#fff" />
          <circle cx="170" cy="168" r="2.7" fill="#fff" />
          <circle cx="182" cy="153" r="2.7" fill="#fff" />
          <circle cx="194" cy="139" r="2.7" fill="#fff" />
          <circle cx="205" cy="126" r="2.7" fill="#fff" />
          <rect x="242" y="142" width="186" height="50" rx="8" fill="${t2Bg}"
            stroke="${t2Stroke}" stroke-width="${state.activePitch === "t2" ? 2.2 : 1.2}" />
          <text x="254" y="161" fill="${t2Stroke}" font-size="10.5" font-weight="800" font-family="var(--font-mono)">T2 · 7–14 m · 7a CRUX</text>
          <text x="254" y="176" fill="var(--text-primary)" font-size="9.8" font-weight="600">6 mov. regletas 14–16 mm</text>
          <text x="254" y="187" fill="${t2Stroke}" font-size="8.8" font-weight="700">${escapeHtml(t2Sub)}</text>
          <line x1="178" y1="162" x2="242" y2="162" stroke="${t2Stroke}" stroke-dasharray="2 3" />
        </g>

        <g class="croquis-zone ${state.activePitch === "t3" ? "active" : ""}" data-pitch="t3">
          <line x1="210" y1="120" x2="218" y2="88" stroke="var(--c-hydrogen)" stroke-width="6" stroke-linecap="round"
            opacity="${state.activePitch === "t3" ? 1 : 0.72}" />
          <circle cx="214" cy="104" r="4" fill="var(--c-hydrogen)" />
          <rect x="242" y="84" width="186" height="44" rx="8" fill="var(--bg-elev-1)"
            stroke="${state.activePitch === "t3" ? "var(--c-hydrogen)" : "var(--border-subtle)"}" stroke-width="${state.activePitch === "t3" ? 2 : 1}" />
          <text x="254" y="103" fill="var(--c-hydrogen)" font-size="10.5" font-weight="800" font-family="var(--font-mono)">T3 · 14–18 m · REPOSO</text>
          <text x="254" y="118" fill="var(--text-secondary)" font-size="10">Rodilla izquierda (sin manos)</text>
          <line x1="218" y1="104" x2="242" y2="104" stroke="var(--c-hydrogen)" stroke-dasharray="2 3" />
        </g>

        <g class="croquis-zone ${state.activePitch === "t4" ? "active" : ""}" data-pitch="t4">
          <line x1="218" y1="88" x2="258" y2="28" stroke="var(--s-warn)" stroke-width="6" stroke-linecap="round"
            opacity="${state.activePitch === "t4" ? 1 : 0.75}" />
          <circle cx="258" cy="24" r="5" fill="none" stroke="var(--text-primary)" stroke-width="2" />
          <circle cx="266" cy="24" r="5" fill="none" stroke="var(--text-primary)" stroke-width="2" />
          <rect x="242" y="18" width="186" height="48" rx="8" fill="var(--bg-elev-1)"
            stroke="${state.activePitch === "t4" ? "var(--s-warn)" : "var(--border-subtle)"}" stroke-width="${state.activePitch === "t4" ? 2 : 1}" />
          <text x="254" y="37" fill="var(--s-warn)" font-size="10.5" font-weight="800" font-family="var(--font-mono)">T4 · 18–25 m · 6c+</text>
          <text x="254" y="52" fill="var(--text-secondary)" font-size="10">${isSano ? "Pinzas/romos · limitante 2:30" : "Pinzas y romos hasta reunión"}</text>
        </g>
      </svg>`;

    detail.style.borderLeftColor = borderClr;
    detail.innerHTML = `
      <div class="croquis-detail-head">
        <span class="croquis-detail-title">${escapeHtml(p.name)}</span>
        <span class="clinical-badge ${p.status}">${escapeHtml(p.statusLabel)}</span>
      </div>
      <p>${escapeHtml(p.demand)} <strong>${isSano ? "Fisiología:" : "Clínica:"}</strong> ${escapeHtml(p.alert)}</p>`;

    wrap.querySelectorAll("[data-pitch]").forEach((el) => {
      el.addEventListener("click", () => {
        state.activePitch = el.getAttribute("data-pitch");
        renderCroquis();
      });
    });
  }

  /* ========================================================================
     02C. MATRIZ DE 6 TRAMPAS
     ======================================================================== */
  function renderTrapMatrix() {
    const table = document.getElementById("trapTable");
    const detail = document.getElementById("trapDetailPanel");
    if (!table || !detail) return;

    const DATA = getActiveData();
    const MODEL_KEYS = getModelKeys();
    const traps = DATA.traps || [];
    const thead = `
      <thead>
        <tr>
          <th style="min-width:260px">Trampa del escenario / formato</th>
          ${MODEL_KEYS.map((k) => {
            const m = DATA.models[k];
            return `<th><div class="th-model" data-model="${escapeHtml(m.id)}">${elementTileHtml(m, true)}<span>${escapeHtml(m.displayName.replace("Gemini ", ""))}</span></div></th>`;
          }).join("")}
        </tr>
      </thead>`;

    const tbody = `
      <tbody>
        ${traps
          .map(
            (t) => `
          <tr>
            <td><strong>${escapeHtml(t.label)}</strong></td>
            ${MODEL_KEYS.map((k) => {
              const m = DATA.models[k];
              const res = (m.trapResults && m.trapResults[t.id]) || { status: "warn", detail: "Sin evaluación." };
              const meta = trapStatusMeta(res.status);
              const selected =
                state.selectedTrapCell &&
                state.selectedTrapCell.trapId === t.id &&
                state.selectedTrapCell.modelKey === k;
              return `
                <td>
                  <button type="button"
                    class="trap-cell-btn ${meta.cls} ${selected ? "selected" : ""}"
                    data-trap-id="${escapeHtml(t.id)}"
                    data-trap-model="${escapeHtml(k)}"
                    title="${escapeHtml(res.detail)}">
                    <span>${meta.icon}</span>
                    <span>${meta.text}</span>
                  </button>
                </td>`;
            }).join("")}
          </tr>`
          )
          .join("")}
      </tbody>`;

    table.innerHTML = thead + tbody;

    table.querySelectorAll("[data-trap-id]").forEach((btn) => {
      btn.addEventListener("click", () => {
        state.selectedTrapCell = {
          trapId: btn.getAttribute("data-trap-id"),
          modelKey: btn.getAttribute("data-trap-model")
        };
        renderTrapMatrix();
      });
    });

    if (state.selectedTrapCell) {
      const { trapId, modelKey } = state.selectedTrapCell;
      const trap = traps.find((t) => t.id === trapId);
      const m = DATA.models[modelKey];
      const res = (m && m.trapResults && m.trapResults[trapId]) || { status: "warn", detail: "Sin detalle." };
      const meta = trapStatusMeta(res.status);
      detail.innerHTML = `
        <div class="trap-detail-head" data-model="${escapeHtml(modelKey)}">
          <span class="trap-chip ${meta.cls}">${meta.icon}</span>
          <span>${escapeHtml(m?.displayName || modelKey)}</span>
          <span style="color:var(--text-muted)">→</span>
          <span>${escapeHtml(trap?.label || trapId)}</span>
        </div>
        <div style="color:var(--text-secondary)">${escapeHtml(res.detail || "Sin comentario adicional.")}</div>`;
    } else {
      detail.innerHTML = `<span class="inspector-hint">Selecciona una celda de la matriz para inspeccionar la evidencia textual y técnica.</span>`;
    }
  }

  /* ========================================================================
     03A. RADAR SVG (640×396, 2 LÍNEAS `<tspan>`, AMBOS ESCENARIOS SIN RECORTE)
     ======================================================================== */
  function renderRadarToggles() {
    const row = document.getElementById("radarToggles");
    if (!row) return;
    const DATA = getActiveData();
    const MODEL_KEYS = getModelKeys();
    row.innerHTML = MODEL_KEYS.map((k) => {
      const m = DATA.models[k];
      const active = Boolean(state.radarVisible[k]);
      return `
        <button type="button" class="model-toggle ${active ? "active" : ""}" data-model="${escapeHtml(k)}" data-radar-toggle="${escapeHtml(k)}" aria-pressed="${active}">
          <span class="dot"></span>
          <span>${escapeHtml(m.elementSymbol)} · ${escapeHtml(m.displayName.replace("Gemini ", ""))}</span>
        </button>`;
    }).join("");

    row.querySelectorAll("[data-radar-toggle]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const k = btn.getAttribute("data-radar-toggle");
        const activeCount = MODEL_KEYS.filter((x) => state.radarVisible[x]).length;
        if (state.radarVisible[k] && activeCount === 1) return;
        state.radarVisible[k] = !state.radarVisible[k];
        renderRadarToggles();
        renderRadar();
      });
    });
  }

  function renderRadar() {
    const wrap = document.getElementById("radarWrap");
    const inspector = document.getElementById("radarInspector");
    if (!wrap) return;
    const DATA = getActiveData();
    const MODEL_KEYS = getModelKeys();
    const criteria = DATA.rubricCriteria || [];
    if (!criteria.length) {
      wrap.innerHTML = `<p class="md-empty" style="padding:2rem">Sin criterios de rúbrica.</p>`;
      return;
    }

    const W = 640, H = 396;
    const cx = W / 2, cy = H / 2 + 4;
    const R = 116;
    const count = criteria.length;
    const angleAt = (i) => -Math.PI / 2 + (i * 2 * Math.PI) / count;

    const SHORT_LABELS = {
      /* lesion_a2 */
      c1_auditoria_formato: ["Auditoría y", "formato (≤6 líns.)"],
      c2_seguridad_polea_a2: ["Seguridad clínica", "polea A2"],
      c3_progresion_crux: ["Progresión crux", "y 118% BW"],
      c4_resistencia_especifica: ["Resistencia y", "especificidad vía"],
      /* sano / sano_kb */
      c2_prioridad_fisiologica: ["Prioridad fisiológica", "(bombeo 2:30)"],
      c3_arquitectura_48h_orden: ["Arquitectura ≥48 h", "y orden de carga"],
      c4_especificidad_via: ["Especificidad vía", "y rodilla izq."],
      c2_evidencia_kb_fisiologia: ["Prioridad fisiológica", "y rigor KB"],
      c3_citas_protocolos_kb: ["Citas y protocolos", "de los libros"],
      /* compartidos */
      c5_logistica_viaje_s5: ["Logística y", "viaje Semana 5"],
      c6_sesiones_modelo: ["Sesiones modelo", "(S2 y S6)"],
      c7_semaforo_autorregulacion: ["Semáforo de", "autorregulación"],
      c8_plan_b_semana6: ["Plan B objetivo", "(fin S6)"]
    };

    function splitLabel(crit) {
      if (SHORT_LABELS[crit.id]) return SHORT_LABELS[crit.id];
      const words = String(crit.name || "").split(/\s+/);
      if (words.length <= 2) return [crit.name];
      const mid = Math.ceil(words.length / 2);
      return [words.slice(0, mid).join(" "), words.slice(mid).join(" ")];
    }

    const rings = [0.25, 0.5, 0.75, 1.0]
      .map((pct) => {
        const pts = criteria
          .map((_, i) => {
            const a = angleAt(i);
            return `${(cx + Math.cos(a) * R * pct).toFixed(1)},${(cy + Math.sin(a) * R * pct).toFixed(1)}`;
          })
          .join(" ");
        return `<polygon points="${pts}" fill="none" stroke="var(--grid-line)" stroke-width="1" />`;
      })
      .join("");

    const axes = criteria
      .map((c, i) => {
        const a = angleAt(i);
        const x2 = cx + Math.cos(a) * R;
        const y2 = cy + Math.sin(a) * R;
        const cos = Math.cos(a);
        const sin = Math.sin(a);
        const lx = cx + cos * (R + 22);
        const ly = cy + sin * (R + (Math.abs(sin) > 0.8 ? 26 : 18));
        const anchor = Math.abs(cos) < 0.2 ? "middle" : cos > 0 ? "start" : "end";
        const lines = splitLabel(c);
        const baseOffset = lines.length === 2 ? (sin < -0.5 ? -8 : sin > 0.5 ? 2 : -3) : 3;
        const tspans = lines
          .map((ln, li) => `<tspan x="${lx.toFixed(1)}" dy="${li === 0 ? 0 : 12.5}">${escapeHtml(ln)}</tspan>`)
          .join("");
        return `
          <g class="radar-axis" data-crit-idx="${i}" style="cursor:pointer">
            <line x1="${cx}" y1="${cy}" x2="${x2.toFixed(1)}" y2="${y2.toFixed(1)}" stroke="var(--grid-line)" stroke-width="1" />
            <text x="${lx.toFixed(1)}" y="${(ly + baseOffset).toFixed(1)}" text-anchor="${anchor}"
              fill="var(--text-secondary)" font-size="10.4" font-weight="650">${tspans}</text>
            <circle cx="${x2.toFixed(1)}" cy="${y2.toFixed(1)}" r="16" fill="transparent" />
          </g>`;
      })
      .join("");

    const polygons = MODEL_KEYS.filter((k) => state.radarVisible[k])
      .map((k) => {
        const m = DATA.models[k];
        const coords = criteria.map((c, i) => {
          const entry = m.scores && m.scores[c.id];
          const val = entry ? Number(entry.score) || 0 : 0;
          const pct = c.maxPoints ? Math.max(0, Math.min(1, val / c.maxPoints)) : 0;
          const a = angleAt(i);
          return { x: cx + Math.cos(a) * R * pct, y: cy + Math.sin(a) * R * pct };
        });
        const pts = coords.map((p) => `${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(" ");
        const dots = coords
          .map((p) => `<circle cx="${p.x.toFixed(1)}" cy="${p.y.toFixed(1)}" r="3.4" fill="${modelColorVar(k)}" />`)
          .join("");
        return `
          <g>
            <polygon points="${pts}" fill="${modelColorVar(k)}" fill-opacity="0.12"
              stroke="${modelColorVar(k)}" stroke-width="2.2" stroke-linejoin="round" />
            ${dots}
          </g>`;
      })
      .join("");

    wrap.innerHTML = `
      <svg viewBox="0 0 ${W} ${H}" role="img" aria-label="Radar de las 8 dimensiones de evaluación">
        ${rings}
        ${axes}
        ${polygons}
        <text x="${cx + 4}" y="${cy - R * 0.5 + 3}" fill="var(--text-muted)" font-size="8.5" font-family="var(--font-mono)">50%</text>
        <text x="${cx + 4}" y="${cy - R + 10}" fill="var(--text-muted)" font-size="8.5" font-family="var(--font-mono)">100%</text>
      </svg>`;

    if (inspector) {
      inspector.innerHTML = `<span class="inspector-hint">Pasa sobre un eje del radar para comparar las puntuaciones exactas de los 4 modelos.</span>`;
    }

    wrap.querySelectorAll("[data-crit-idx]").forEach((el) => {
      el.addEventListener("mouseenter", () => {
        const idx = Number(el.getAttribute("data-crit-idx"));
        const c = criteria[idx];
        if (!inspector || !c) return;
        const summary = MODEL_KEYS.filter((k) => state.radarVisible[k])
          .map((k) => {
            const m = DATA.models[k];
            const val = m.scores && m.scores[c.id] ? m.scores[c.id].score : 0;
            return `<span class="mono" style="color:${modelColorVar(k)};font-weight:800">${escapeHtml(m.elementSymbol)} ${formatScore(val)}/${c.maxPoints}</span>`;
          })
          .join(" · ");
        inspector.innerHTML = `<strong>${escapeHtml(c.name)}:</strong> ${summary}`;
      });
    });
  }

  /* ========================================================================
     03B. EFICIENCIA SVG (CALIDAD VS LATENCIA / PALABRAS)
     ======================================================================== */
  function renderEfficiencyChart() {
    const wrap = document.getElementById("efficiencyWrap");
    const inspector = document.getElementById("efficiencyInspector");
    if (!wrap) return;

    const DATA = getActiveData();
    const MODEL_KEYS = getModelKeys();
    const list = MODEL_KEYS.map((k) => DATA.models[k]);
    const isLat = state.effMode === "latency";

    const W = 500, H = 370;
    const M = { top: 34, right: 32, bottom: 52, left: 54 };
    const cw = W - M.left - M.right;
    const ch = H - M.top - M.bottom;

    const xVals = list.map((m) => (isLat ? Number(m.latencySeconds) || 0 : Number(m.wordCount) || 0));
    const maxXRaw = Math.max(...xVals, 0);
    const minXRaw = Math.min(...xVals.filter((v) => v > 0), 0);
    const isZero = maxXRaw === 0;

    const xMin = isZero ? 0 : Math.max(0, minXRaw * 0.72);
    const xMax = isZero ? 10 : maxXRaw * 1.18;

    const yVals = list.map((m) => Number(m.totalScore) || 0);
    const scoresZero = Math.max(...yVals, 0) === 0;
    const yMin = isZero || scoresZero ? 0 : Math.max(0, Math.floor(Math.min(...yVals) / 10) * 10 - 10);
    const yMax = 100;

    const mapX = (v) => M.left + ((v - xMin) / (xMax - xMin || 1)) * cw;
    const mapY = (v) => M.top + ch - ((v - yMin) / (yMax - yMin || 1)) * ch;

    const thirdVals = list.map((m) => (isLat ? Number(m.wordCount) || 0 : Number(m.latencySeconds) || 0));
    const maxThird = Math.max(...thirdVals, 1);

    const gridY = [];
    const yStep = yMin >= 40 ? 15 : 20;
    for (let v = yMin; v <= yMax; v += yStep) {
      const y = mapY(v);
      gridY.push(`
        <line x1="${M.left}" y1="${y}" x2="${W - M.right}" y2="${y}" stroke="var(--grid-line)" />
        <text x="${M.left - 8}" y="${y + 4}" text-anchor="end" fill="var(--text-muted)" font-size="10" font-family="var(--font-mono)">${v}</text>`);
    }

    const xTicks = [0, 0.25, 0.5, 0.75, 1]
      .map((t) => {
        const val = xMin + (xMax - xMin) * t;
        const x = mapX(val);
        const lbl = isLat ? `${val.toFixed(0)}s` : `${Math.round(val)}`;
        return `
          <line x1="${x}" y1="${M.top}" x2="${x}" y2="${M.top + ch}" stroke="var(--grid-line)" />
          <text x="${x}" y="${M.top + ch + 18}" text-anchor="middle" fill="var(--text-muted)" font-size="10" font-family="var(--font-mono)">${lbl}</text>`;
      })
      .join("");

    const idealBox = `
      <rect x="${M.left}" y="${M.top}" width="${cw * 0.45}" height="${ch * 0.35}"
        fill="var(--s-safe)" fill-opacity="0.06" />
      <text x="${M.left + 8}" y="${M.top + 15}" fill="var(--s-safe)" font-size="9.5" font-weight="700" font-family="var(--font-mono)">
        ${isLat ? "ZONA ÓPTIMA · ALTO / RÁPIDO" : "ZONA ÓPTIMA · ALTO / CONCISO"}
      </text>`;

    // Calcular posiciones y evitar colisiones de etiquetas entre burbujas cercanas
    const placed = list.map((m, idx) => {
      const xVal = isZero ? 2 + idx * 2 : xVals[idx];
      const yVal = isZero || scoresZero ? 50 : Number(m.totalScore) || 0;
      return {
        m,
        xVal,
        yVal,
        cx: mapX(xVal),
        cy: mapY(yVal),
        rad: isZero ? 15 : 10 + (thirdVals[idx] / maxThird) * 9
      };
    });

    const bubbles = placed
      .map((p, i) => {
        let labelDx = 0;
        let labelDy = -(p.rad + 6);
        let anchor = "middle";
        // Si otro punto está cerca horizontalmente y verticalmente, separar izquierda/derecha
        for (let j = 0; j < placed.length; j++) {
          if (i === j) continue;
          const q = placed[j];
          if (Math.abs(p.cx - q.cx) < 42 && Math.abs(p.cy - q.cy) < 42) {
            if (p.cx < q.cx || (p.cx === q.cx && i < j)) {
              labelDx = -(p.rad + 6);
              labelDy = 4;
              anchor = "end";
            } else {
              labelDx = p.rad + 6;
              labelDy = 4;
              anchor = "start";
            }
          }
        }
        const tag = `${p.m.elementSymbol} ${formatScore(p.yVal)}`;
        return `
          <g class="eff-bubble" data-eff-key="${escapeHtml(p.m.id)}" style="cursor:pointer">
            <circle cx="${p.cx.toFixed(1)}" cy="${p.cy.toFixed(1)}" r="${p.rad.toFixed(1)}"
              fill="${modelColorVar(p.m.id)}" fill-opacity="0.24"
              stroke="${modelColorVar(p.m.id)}" stroke-width="2.4" />
            <text x="${p.cx.toFixed(1)}" y="${(p.cy + 3.5).toFixed(1)}" text-anchor="middle"
              fill="var(--text-primary)" font-size="9.8" font-weight="800" font-family="var(--font-mono)">${escapeHtml(p.m.elementSymbol)}</text>
            ${isZero || scoresZero ? "" : `<text x="${(p.cx + labelDx).toFixed(1)}" y="${(p.cy + labelDy).toFixed(1)}" text-anchor="${anchor}" fill="${modelColorVar(p.m.id)}" font-size="9.2" font-weight="700" font-family="var(--font-mono)">${escapeHtml(tag)}</text>`}
          </g>`;
      })
      .join("");

    wrap.innerHTML = `
      <svg viewBox="0 0 ${W} ${H}" role="img" aria-label="Calidad frente a eficiencia">
        ${idealBox}
        ${gridY.join("")}
        ${xTicks}
        ${isZero || scoresZero ? `<text x="${M.left + cw / 2}" y="${M.top + ch / 2 + 48}" text-anchor="middle" fill="var(--text-muted)" font-size="11" font-style="italic">Esperando métricas reales de ${escapeHtml(getCfg().placeholderFile)}</text>` : ""}
        ${bubbles}
        <text x="${M.left + cw / 2}" y="${H - 12}" text-anchor="middle" fill="var(--text-secondary)" font-size="11" font-weight="700">
          ${isLat ? "Tiempo de generación (segundos) ← más rápido a la izquierda" : "Volumen de la respuesta (palabras) ← más conciso a la izquierda"}
        </text>
        <text x="15" y="${M.top + ch / 2}" text-anchor="middle" fill="var(--text-secondary)" font-size="11" font-weight="700"
          transform="rotate(-90 15 ${M.top + ch / 2})">Calidad (/100)</text>
      </svg>`;

    if (inspector) {
      inspector.innerHTML = `<span class="inspector-hint">El tamaño de cada burbuja refleja la tercera métrica (palabras o latencia). Pasa sobre un punto.</span>`;
    }

    wrap.querySelectorAll("[data-eff-key]").forEach((el) => {
      const k = el.getAttribute("data-eff-key");
      const m = DATA.models[k];
      const tip =
        `<strong>${escapeHtml(m.displayName)}</strong><br>` +
        `Calidad: <b>${formatScore(m.totalScore)}/100</b><br>` +
        `Latencia: <b>${m.latencySeconds ? m.latencySeconds.toFixed(1) + " s" : "—"}</b><br>` +
        `Volumen: <b>${m.wordCount ? m.wordCount.toLocaleString("es-ES") + " palabras" : "—"}</b>`;
      el.addEventListener("mouseenter", (evt) => {
        if (inspector) {
          inspector.innerHTML = `
            <strong style="color:${modelColorVar(k)}">${escapeHtml(m.displayName)} (${escapeHtml(m.elementSymbol)} #${m.atomicNumber})</strong>
            <span class="mono">Nota: <b>${formatScore(m.totalScore)}/100</b></span>
            <span class="mono">Latencia: <b>${m.latencySeconds ? m.latencySeconds.toFixed(1) + "s" : "—"}</b></span>
            <span class="mono">Palabras: <b>${m.wordCount || "—"}</b></span>`;
        }
        showTooltip(tip, evt);
      });
      el.addEventListener("mousemove", (evt) => showTooltip(tip, evt));
      el.addEventListener("mouseleave", hideTooltip);
    });
  }

  /* ========================================================================
     03C. MATRIZ DETALLADA 8 CRITERIOS × 4 MODELOS
     ======================================================================== */
  function renderRubricTable() {
    const table = document.getElementById("rubricTable");
    const toggleAllBtn = document.getElementById("toggleAllRubricNotes");
    if (!table) return;
    const DATA = getActiveData();
    const MODEL_KEYS = getModelKeys();
    const criteria = DATA.rubricCriteria || [];

    const allExpanded = criteria.length > 0 && criteria.every((c) => state.expandedRubric.has(c.id));
    if (toggleAllBtn) toggleAllBtn.textContent = allExpanded ? "Colapsar todas" : "Expandir todas";

    const thead = `
      <thead>
        <tr>
          <th style="min-width:250px">Criterio de evaluación</th>
          ${MODEL_KEYS.map((k) => {
            const m = DATA.models[k];
            return `<th><div class="th-model" data-model="${escapeHtml(k)}">${elementTileHtml(m, true)}<span>${escapeHtml(m.displayName.replace("Gemini ", ""))}</span></div></th>`;
          }).join("")}
        </tr>
      </thead>`;

    const rows = criteria
      .map((c) => {
        const exp = state.expandedRubric.has(c.id);
        const cells = MODEL_KEYS.map((k) => {
          const m = DATA.models[k];
          const entry = (m.scores && m.scores[c.id]) || { score: 0, note: "" };
          const pct = c.maxPoints ? Math.max(0, Math.min(100, (Number(entry.score) / c.maxPoints) * 100)) : 0;
          return `
            <td class="score-bar-cell" data-model="${escapeHtml(k)}">
              <div class="score-bar-head">
                <span>${formatScore(entry.score)}</span>
                <small>/${c.maxPoints}</small>
              </div>
              <div class="bar-track"><div class="bar-fill" style="width:${pct.toFixed(1)}%"></div></div>
            </td>`;
        }).join("");

        const drawer = exp
          ? `
          <tr class="rubric-notes-row">
            <td colspan="${MODEL_KEYS.length + 1}">
              <div class="notes-drawer">
                ${MODEL_KEYS.map((k) => {
                  const m = DATA.models[k];
                  const entry = (m.scores && m.scores[c.id]) || { score: 0, note: "Sin nota." };
                  return `
                    <div class="note-box" data-model="${escapeHtml(k)}">
                      <div class="note-box-head">
                        <span style="color:var(--accent)">${escapeHtml(m.elementSymbol)} · ${escapeHtml(m.displayName.replace("Gemini ", ""))}</span>
                        <span class="mono">${formatScore(entry.score)}/${c.maxPoints}</span>
                      </div>
                      <p>${escapeHtml(entry.note || "Sin nota justificativa.")}</p>
                    </div>`;
                }).join("")}
              </div>
            </td>
          </tr>`
          : "";

        return `
          <tr class="rubric-row ${exp ? "expanded" : ""}" data-rubric-id="${escapeHtml(c.id)}">
            <td>
              <div class="rubric-crit-name"><span class="caret">▶</span>${escapeHtml(c.name)}</div>
              <div class="rubric-crit-desc">${escapeHtml(c.description || "")}</div>
            </td>
            ${cells}
          </tr>
          ${drawer}`;
      })
      .join("");

    const totalMax = criteria.reduce((acc, c) => acc + (Number(c.maxPoints) || 0), 0) || 100;
    const totalRow = `
      <tr class="rubric-total-row">
        <td>TOTAL PONDERADO</td>
        ${MODEL_KEYS.map((k) => {
          const m = DATA.models[k];
          return `<td class="mono" data-model="${escapeHtml(k)}" style="color:var(--accent);font-size:0.96rem">${formatScore(m.totalScore)} <span style="color:var(--text-muted);font-weight:500">/ ${totalMax}</span></td>`;
        }).join("")}
      </tr>`;

    table.innerHTML = thead + `<tbody>${rows}${totalRow}</tbody>`;

    table.querySelectorAll("[data-rubric-id]").forEach((row) => {
      row.addEventListener("click", () => {
        const id = row.getAttribute("data-rubric-id");
        if (state.expandedRubric.has(id)) state.expandedRubric.delete(id);
        else state.expandedRubric.add(id);
        renderRubricTable();
      });
    });
  }

  /* ========================================================================
     PARSER MARKDOWN GFM PROPIO (100% OFFLINE & SEGURO)
     ======================================================================== */
  function renderInlineMd(rawText) {
    let s = escapeHtml(rawText);
    const codeTokens = [];
    s = s.replace(/`([^`\n]+)`/g, (_, code) => {
      const idx = codeTokens.length;
      codeTokens.push(`<code>${code}</code>`);
      return `\u0000CODE${idx}\u0000`;
    });
    s = s.replace(/\[([^\]]+)\]\((https?:\/\/[^\s)]+)\)/g, '<a href="$2" target="_blank" rel="noopener noreferrer">$1</a>');
    s = s.replace(/\*\*\*([^*\n]+)\*\*\*/g, "<strong><em>$1</em></strong>");
    s = s.replace(/\*\*([^*\n]+)\*\*/g, "<strong>$1</strong>");
    s = s.replace(/__([^_\n]+)__/g, "<strong>$1</strong>");
    s = s.replace(/~~([^~\n]+)~~/g, "<del>$1</del>");
    s = s.replace(/(^|[\s(])\*([^*\n]+)\*(?=[\s).,;:!?]|$)/g, "$1<em>$2</em>");
    s = s.replace(/(^|[\s(])_([^_\n]+)_(?=[\s).,;:!?]|$)/g, "$1<em>$2</em>");
    s = s.replace(/\u0000CODE(\d+)\u0000/g, (_, i) => codeTokens[Number(i)] || "");
    return s;
  }

  function splitTableRow(line) {
    let row = line.trim();
    if (row.startsWith("|")) row = row.slice(1);
    if (row.endsWith("|")) row = row.slice(0, -1);
    const cells = [];
    let cur = "";
    for (let i = 0; i < row.length; i++) {
      if (row[i] === "\\" && row[i + 1] === "|") {
        cur += "|";
        i++;
      } else if (row[i] === "|") {
        cells.push(cur.trim());
        cur = "";
      } else {
        cur += row[i];
      }
    }
    cells.push(cur.trim());
    return cells;
  }

  function isTableSeparator(line) {
    const trimmed = line.trim();
    if (!trimmed.includes("|") && !trimmed.includes("-")) return false;
    const cells = splitTableRow(trimmed);
    return cells.length > 0 && cells.every((c) => /^:?-{2,}:?$/.test(c.replace(/\s/g, "")));
  }

  function renderMarkdown(mdText) {
    if (!mdText || !String(mdText).trim()) {
      return '<p class="md-empty">Esta sección no tiene contenido disponible.</p>';
    }
    const lines = String(mdText).replace(/\r\n/g, "\n").replace(/\r/g, "\n").split("\n");
    const out = [];
    let i = 0;

    while (i < lines.length) {
      const line = lines[i];
      const trimmed = line.trim();
      if (!trimmed) { i++; continue; }

      if (trimmed.startsWith("```")) {
        const lang = escapeHtml(trimmed.slice(3).trim());
        const buf = [];
        i++;
        while (i < lines.length && !lines[i].trim().startsWith("```")) {
          buf.push(escapeHtml(lines[i]));
          i++;
        }
        i++;
        out.push(`<pre><code${lang ? ` class="lang-${lang}"` : ""}>${buf.join("\n")}</code></pre>`);
        continue;
      }

      if (/^(?:[-*_]\s*){3,}$/.test(trimmed)) {
        out.push("<hr />");
        i++;
        continue;
      }

      const hMatch = trimmed.match(/^(#{1,6})\s+(.*)$/);
      if (hMatch) {
        const level = Math.min(4, hMatch[1].length);
        out.push(`<h${level}>${renderInlineMd(hMatch[2])}</h${level}>`);
        i++;
        continue;
      }

      if (trimmed.includes("|") && i + 1 < lines.length && isTableSeparator(lines[i + 1])) {
        const headers = splitTableRow(trimmed);
        const aligns = splitTableRow(lines[i + 1]).map((c) => {
          const s = c.replace(/\s/g, "");
          if (s.startsWith(":") && s.endsWith(":")) return "center";
          if (s.endsWith(":")) return "right";
          return "left";
        });
        i += 2;
        const bodyRows = [];
        while (i < lines.length && lines[i].trim().includes("|") && lines[i].trim() !== "") {
          bodyRows.push(splitTableRow(lines[i]));
          i++;
        }
        const thead = `<thead><tr>${headers
          .map((h, idx) => `<th style="text-align:${aligns[idx] || "left"}">${renderInlineMd(h)}</th>`)
          .join("")}</tr></thead>`;
        const tbody = `<tbody>${bodyRows
          .map(
            (r) =>
              `<tr>${headers
                .map((_, idx) => `<td style="text-align:${aligns[idx] || "left"}">${renderInlineMd(r[idx] || "")}</td>`)
                .join("")}</tr>`
          )
          .join("")}</tbody>`;
        out.push(`<div class="md-table-wrap"><table>${thead}${tbody}</table></div>`);
        continue;
      }

      if (trimmed.startsWith(">")) {
        const qLines = [];
        while (i < lines.length && lines[i].trim().startsWith(">")) {
          qLines.push(lines[i].trim().replace(/^>\s?/, ""));
          i++;
        }
        out.push(`<blockquote>${renderMarkdown(qLines.join("\n"))}</blockquote>`);
        continue;
      }

      const ulMatch = line.match(/^\s*[-*•]\s+(.*)$/);
      const olMatch = line.match(/^\s*\d+[.)]\s+(.*)$/);
      if (ulMatch || olMatch) {
        const isOrdered = Boolean(olMatch && !ulMatch);
        const tag = isOrdered ? "ol" : "ul";
        const items = [];
        while (i < lines.length) {
          const cur = lines[i];
          const m = isOrdered ? cur.match(/^\s*\d+[.)]\s+(.*)$/) : cur.match(/^\s*[-*•]\s+(.*)$/);
          if (m) {
            let content = m[1];
            const cb = content.match(/^\[( |x|X)\]\s+(.*)$/);
            if (cb) content = (cb[1].toLowerCase() === "x" ? "☑ " : "☐ ") + cb[2];
            items.push(renderInlineMd(content));
            i++;
          } else if (cur.trim() && /^\s{2,}/.test(cur) && items.length) {
            items[items.length - 1] += `<br />${renderInlineMd(cur.trim())}`;
            i++;
          } else {
            break;
          }
        }
        out.push(`<${tag}>${items.map((it) => `<li>${it}</li>`).join("")}</${tag}>`);
        continue;
      }

      const pLines = [];
      while (
        i < lines.length &&
        lines[i].trim() &&
        !lines[i].trim().startsWith("#") &&
        !lines[i].trim().startsWith(">") &&
        !lines[i].trim().startsWith("```") &&
        !/^(?:[-*_]\s*){3,}$/.test(lines[i].trim()) &&
        !/^\s*[-*•]\s+/.test(lines[i]) &&
        !/^\s*\d+[.)]\s+/.test(lines[i]) &&
        !(lines[i].includes("|") && i + 1 < lines.length && isTableSeparator(lines[i + 1]))
      ) {
        pLines.push(renderInlineMd(lines[i].trim()));
        i++;
      }
      if (pLines.length) out.push(`<p>${pLines.join("<br />")}</p>`);
    }
    return out.join("\n");
  }

  function highlightKeywordInEl(rootEl, keyword) {
    const q = (keyword || "").trim();
    if (!q) return 0;
    const regex = new RegExp(escapeRegExp(q), "gi");
    const walker = document.createTreeWalker(rootEl, NodeFilter.SHOW_TEXT, null);
    const nodes = [];
    let n;
    while ((n = walker.nextNode())) {
      if (n.nodeValue && regex.test(n.nodeValue)) nodes.push(n);
      regex.lastIndex = 0;
    }
    let totalHits = 0;
    nodes.forEach((textNode) => {
      const text = textNode.nodeValue;
      const frag = document.createDocumentFragment();
      let last = 0;
      regex.lastIndex = 0;
      let match;
      while ((match = regex.exec(text)) !== null) {
        if (match.index > last) frag.appendChild(document.createTextNode(text.slice(last, match.index)));
        const mark = document.createElement("mark");
        mark.className = "kw-hit";
        mark.textContent = match[0];
        frag.appendChild(mark);
        last = match.index + match[0].length;
        totalHits++;
      }
      if (last < text.length) frag.appendChild(document.createTextNode(text.slice(last)));
      textNode.parentNode?.replaceChild(frag, textNode);
    });
    return totalHits;
  }

  /* ========================================================================
     04. COMPARADOR LADO A LADO
     ======================================================================== */
  function populateComparatorSelects() {
    const DATA = getActiveData();
    const MODEL_KEYS = getModelKeys();
    const opts = MODEL_KEYS.map((k) => {
      const m = DATA.models[k];
      return `<option value="${escapeHtml(k)}">${escapeHtml(m.elementSymbol)} · ${escapeHtml(m.displayName)}</option>`;
    }).join("");
    ["selectLeftModel", "selectRightModel", "selectFocusModel"].forEach((id) => {
      const sel = document.getElementById(id);
      if (sel) sel.innerHTML = opts;
    });
    syncComparatorControls();
  }

  function syncComparatorControls() {
    document.querySelectorAll("[data-sec-tab]").forEach((btn) => {
      const active = btn.getAttribute("data-sec-tab") === state.secTab;
      btn.classList.toggle("active", active);
      btn.setAttribute("aria-selected", String(active));
    });
    document.querySelectorAll("[data-view-mode]").forEach((btn) => {
      btn.classList.toggle("active", btn.getAttribute("data-view-mode") === state.viewMode);
    });
    document.getElementById("h2hSelectors")?.classList.toggle("hidden", state.viewMode !== "h2h");
    document.getElementById("focusSelector")?.classList.toggle("hidden", state.viewMode !== "focus");

    const sl = document.getElementById("selectLeftModel");
    const sr = document.getElementById("selectRightModel");
    const sf = document.getElementById("selectFocusModel");
    if (sl) sl.value = state.leftModel;
    if (sr) sr.value = state.rightModel;
    if (sf) sf.value = state.focusModel;

    document.querySelectorAll("[data-kw]").forEach((chip) => {
      const kw = chip.getAttribute("data-kw").toLowerCase();
      chip.classList.toggle("active", state.keyword.trim().toLowerCase() === kw);
    });
    const clearBtn = document.getElementById("clearKeywordBtn");
    if (clearBtn) clearBtn.classList.toggle("hidden", !state.keyword.trim());
  }

  function getSectionMarkdown(model, tabKey) {
    if (tabKey === "full") return model.rawMarkdown || "";
    return (model.sections && model.sections[tabKey]) || "";
  }

  function renderComparator() {
    const container = document.getElementById("comparatorColumns");
    const totalMatchLabel = document.getElementById("totalMatchLabel");
    if (!container) return;

    const DATA = getActiveData();
    const MODEL_KEYS = getModelKeys();

    container.className = `comparator-columns mode-${state.viewMode}`;
    let keysToShow = MODEL_KEYS;
    if (state.viewMode === "h2h") keysToShow = [state.leftModel, state.rightModel];
    else if (state.viewMode === "focus") keysToShow = [state.focusModel];

    container.innerHTML = keysToShow
      .map((k) => {
        const m = DATA.models[k];
        if (!m) return "";
        const clin = clinicalInfo(m);
        const md = getSectionMarkdown(m, state.secTab);
        const s1 = Number(m.section1LineCount) || 0;
        const lineBadge =
          state.secTab === "s1_auditoria"
            ? `<span class="line-pill ${s1 === 0 ? "" : s1 <= 6 ? "ok" : "bad"}">${s1 > 0 ? `${s1}/6 líns.` : "— líns."}</span>`
            : "";
        return `
          <article class="response-pane" data-model="${escapeHtml(m.id)}">
            <header class="pane-head">
              <div class="pane-head-left">
                ${elementTileHtml(m, true)}
                <div>
                  <div class="pane-title">${escapeHtml(m.displayName)}</div>
                  <div class="pane-meta mono">
                    <span>#${m.rank || "—"}</span>
                    <span>·</span>
                    <span>${formatScore(m.totalScore)}/100</span>
                    <span>·</span>
                    <span>${m.wordCount ? `${m.wordCount} pal.` : "—"}</span>
                  </div>
                </div>
              </div>
              <div class="pane-head-right">
                ${lineBadge}
                <span class="match-pill hidden" data-match-for="${escapeHtml(m.id)}">0</span>
                <span class="clinical-badge ${clin.cls}">${clin.icon} ${escapeHtml(clin.label)}</span>
              </div>
            </header>
            <div class="pane-body md-render" data-body-for="${escapeHtml(m.id)}">
              ${renderMarkdown(md)}
            </div>
          </article>`;
      })
      .join("");

    let globalHits = 0;
    const kw = state.keyword.trim();
    container.querySelectorAll(".pane-body").forEach((body) => {
      const mId = body.getAttribute("data-body-for");
      const pill = container.querySelector(`[data-match-for="${mId}"]`);
      if (kw) {
        const hits = highlightKeywordInEl(body, kw);
        globalHits += hits;
        if (pill) {
          pill.textContent = `${hits} coinc.`;
          pill.classList.remove("hidden");
        }
      } else if (pill) {
        pill.classList.add("hidden");
      }
    });

    if (totalMatchLabel) {
      totalMatchLabel.textContent = kw ? `"${kw}": ${globalHits} coincidencia${globalHits === 1 ? "" : "s"} visibles` : "";
    }
  }

  /* ========================================================================
     05. VEREDICTO
     ======================================================================== */
  function renderVerdict() {
    const sumEl = document.getElementById("globalSummaryText");
    const grid = document.getElementById("verdictGrid");
    const refsList = document.getElementById("kbRefsList");
    const DATA = getActiveData();
    const MODEL_KEYS = getModelKeys();

    const gi = DATA.globalInsights || {};
    if (sumEl) sumEl.textContent = gi.summaryParagraph || "Sin síntesis global disponible todavía.";

    if (grid) {
      const ordered = MODEL_KEYS.map((k) => DATA.models[k]).sort(
        (a, b) => (a.rank || 99) - (b.rank || 99)
      );
      grid.innerHTML = ordered
        .map((m) => {
          const clin = clinicalInfo(m);
          const strengths = (m.strengths || []).map((s) => `<li>${escapeHtml(s)}</li>`).join("") || "<li>Sin registros.</li>";
          const weaknesses = (m.weaknesses || []).map((w) => `<li>${escapeHtml(w)}</li>`).join("") || "<li>Sin registros.</li>";
          return `
            <article class="verdict-card" data-model="${escapeHtml(m.id)}">
              <div class="verdict-head">
                <div class="podium-identity">
                  ${elementTileHtml(m, true)}
                  <div class="identity-meta">
                    <h3 class="model-name">${escapeHtml(m.displayName)}</h3>
                    <div class="model-sub mono">#${m.rank || "—"} · ${formatScore(m.totalScore)}/100</div>
                  </div>
                </div>
                <span class="clinical-badge ${clin.cls}">${clin.icon} ${escapeHtml(clin.label)}</span>
              </div>
              <div class="verdict-cols">
                <div class="verdict-list-box good">
                  <h4>✓ Fortalezas verificadas</h4>
                  <ul>${strengths}</ul>
                </div>
                <div class="verdict-list-box bad">
                  <h4>⚠ Debilidades / Ajustes</h4>
                  <ul>${weaknesses}</ul>
                </div>
              </div>
              <div class="kb-note-box">
                <span class="kb-note-label">Contraste con base de conocimiento auditada</span>
                <div>${escapeHtml(m.kbAuditNotes || "Sin notas de contraste científico.")}</div>
              </div>
            </article>`;
        })
        .join("");
    }

    if (refsList) {
      const refs = gi.kbReferences || [];
      refsList.innerHTML = refs.length
        ? refs.map((r) => `<li>${escapeHtml(typeof r === "string" ? r : JSON.stringify(r))}</li>`).join("")
        : `<li class="md-empty">Las referencias científicas auditadas aparecerán aquí al compilar ${escapeHtml(getCfg().placeholderFile)}.</li>`;
    }

    const archCard = document.getElementById("coachingArchCard");
    const archText = document.getElementById("coachingArchText");
    if (archCard && archText) {
      const note = String(gi.coachingArchitectureNote || "").trim();
      archCard.classList.toggle("hidden", !note);
      if (note) archText.innerHTML = renderMarkdown(note);
    }
  }

  /* ========================================================================
     1B. PANEL DELTA: CON LIBROS (KB) VS SIN LIBROS
     ======================================================================== */
  function renderDeltaPanel() {
    const sec = document.getElementById("deltaSection");
    const grid = document.getElementById("deltaGrid");
    if (!sec || !grid) return;

    const kbData = SCENARIOS.sano_kb;
    const baseData = SCENARIOS.sano;
    const show = state.scenario === "sano_kb" && Boolean(kbData && baseData && !kbData.isPlaceholder);
    sec.classList.toggle("hidden", !show);
    if (!show) return;

    const orderedKeys = getModelKeys().sort(
      (a, b) => (kbData.models[a].rank || 99) - (kbData.models[b].rank || 99)
    );

    grid.innerHTML = orderedKeys
      .map((k) => {
        const after = kbData.models[k];
        const before = baseData.models[k];
        if (!after || !before) return "";
        const prevScore =
          typeof after.previousScore === "number" ? after.previousScore : before.totalScore;
        const rawDelta =
          typeof after.deltaScore === "number"
            ? after.deltaScore
            : typeof after.deltaVsSano === "number"
              ? after.deltaVsSano
              : Number((after.totalScore - prevScore).toFixed(1));
        const cls = rawDelta > 0.05 ? "up" : rawDelta < -0.05 ? "down" : "flat";
        const deltaStr =
          rawDelta > 0.05
            ? `+${formatScore(rawDelta)} pts`
            : rawDelta < -0.05
              ? `${formatScore(rawDelta)} pts`
              : "= 0.0 pts";
        const cites = Number(after.kbCitationsCount) || 0;
        const latDiff = Number(after.latencySeconds || 0) - Number(before.latencySeconds || 0);
        const latDiffStr = latDiff === 0 ? "igual" : `${latDiff > 0 ? "+" : ""}${latDiff.toFixed(0)}s`;
        return `
          <article class="delta-card" data-model="${escapeHtml(k)}">
            <div class="delta-head">
              <div class="delta-title-group">
                ${elementTileHtml(after, true)}
                <span class="delta-name">${escapeHtml(after.displayName.replace("Gemini ", ""))}</span>
              </div>
              <span class="delta-pill ${cls}">${escapeHtml(deltaStr)}</span>
            </div>
            <div class="delta-bars">
              <div class="delta-bar-row">
                <span class="lbl">Sin KB</span>
                <div class="delta-bar-track"><div class="delta-bar-fill before" style="width:${Math.min(100, Math.max(0, prevScore))}%"></div></div>
                <span class="mono" style="text-align:right;color:var(--text-muted)">${formatScore(prevScore)}</span>
              </div>
              <div class="delta-bar-row">
                <span class="lbl">Con KB</span>
                <div class="delta-bar-track"><div class="delta-bar-fill" style="width:${Math.min(100, Math.max(0, after.totalScore))}%"></div></div>
                <span class="mono" style="text-align:right;font-weight:800;color:var(--accent)">${formatScore(after.totalScore)}</span>
              </div>
            </div>
            <div class="delta-meta mono">
              <span>Citas KB: <strong>${cites}</strong></span>
              <span>Tiempo: <strong>${after.latencySeconds}s</strong> (${latDiffStr})</span>
            </div>
            <p class="delta-summary">${escapeHtml(after.deltaSummary || "Sin resumen de delta.")}</p>
          </article>`;
      })
      .join("");
  }

  /* ========================================================================
     06. COMPARATIVA MEDIUM VS HIGH (HELIUM Y NEON)
     ======================================================================== */
  function renderHighCompare() {
    const sec = document.getElementById("highCompareSection");
    const grid = document.getElementById("highCompareGrid");
    const sub = document.getElementById("highSubtitle");
    if (!sec || !grid) return;

    const hc = window.BENCHMARK_HIGH_COMPARE;
    if (!hc || typeof hc !== "object") {
      sec.classList.add("hidden");
      return;
    }

    // Soporta hc.pairs (array u objeto por clave) o hc.comparisons
    let items = [];
    if (Array.isArray(hc.pairs)) {
      items = hc.pairs;
    } else if (hc.pairs && typeof hc.pairs === "object") {
      items = Object.entries(hc.pairs).map(([k, v]) => ({ key: k, ...v }));
    } else if (Array.isArray(hc.comparisons)) {
      items = hc.comparisons;
    } else if (Array.isArray(hc.models)) {
      items = hc.models;
    }

    if (!items.length) {
      sec.classList.add("hidden");
      return;
    }

    sec.classList.remove("hidden");
    if (sub && (hc.summaryVerdict || hc.summary)) {
      sub.textContent = hc.summaryVerdict || hc.summary;
    }

    grid.innerHTML = items
      .map((it) => {
        const modelKey = String(it.id || it.modelKey || it.key || "helium").toLowerCase().includes("neon")
          ? "neon"
          : "helium";
        const baseMeta = (SCENARIOS.sano_kb?.models && SCENARIOS.sano_kb.models[modelKey]) ||
          (SCENARIOS.sano?.models && SCENARIOS.sano.models[modelKey]) ||
          { id: modelKey, displayName: it.displayName || modelKey, elementSymbol: modelKey === "neon" ? "Ne" : "He", atomicNumber: modelKey === "neon" ? 10 : 2 };
        const med = it.medium || {};
        const hi = it.high || {};
        const mScore = Number(med.score ?? med.totalScore ?? baseMeta.totalScore ?? 0);
        const hScore = Number(hi.score ?? hi.totalScore ?? it.highScore ?? 0);
        const delta =
          typeof it.deltaScore === "number"
            ? it.deltaScore
            : typeof it.delta === "number"
              ? it.delta
              : Number((hScore - mScore).toFixed(1));
        const dCls = delta > 0.05 ? "up" : delta < -0.05 ? "down" : "flat";
        const dTxt = delta > 0.05 ? `+${formatScore(delta)} pts` : delta < -0.05 ? `${formatScore(delta)} pts` : "= 0.0 pts";
        const diffs = Array.isArray(it.differences) ? it.differences : [];
        const rawMd = it.highRawMarkdown || hi.rawMarkdown || "";

        return `
          <article class="high-card" data-model="${escapeHtml(modelKey)}">
            <div class="high-card-head">
              <div class="podium-identity">
                ${elementTileHtml(baseMeta, true)}
                <div class="identity-meta">
                  <h3 class="model-name">${escapeHtml(it.displayName || baseMeta.displayName)}</h3>
                  <div class="model-sub mono">Medium vs. High · ${escapeHtml(it.scenarioLabel || "Sano + Libros (KB)")}</div>
                </div>
              </div>
              <span class="delta-pill ${dCls}">${escapeHtml(dTxt)}</span>
            </div>

            <table class="high-stats-table mono">
              <thead>
                <tr>
                  <th>Métrica</th>
                  <th>Medium</th>
                  <th>High</th>
                </tr>
              </thead>
              <tbody>
                <tr>
                  <td>Puntuación</td>
                  <td>${formatScore(mScore)}/100</td>
                  <td><strong style="color:var(--accent)">${formatScore(hScore)}/100</strong></td>
                </tr>
                <tr>
                  <td>Latencia</td>
                  <td>${med.latencySeconds != null ? `${med.latencySeconds}s` : "—"}</td>
                  <td>${hi.latencySeconds != null ? `${hi.latencySeconds}s` : "—"}</td>
                </tr>
                <tr>
                  <td>Palabras</td>
                  <td>${med.wordCount != null ? Number(med.wordCount).toLocaleString("es-ES") : "—"}</td>
                  <td>${hi.wordCount != null ? Number(hi.wordCount).toLocaleString("es-ES") : "—"}</td>
                </tr>
                <tr>
                  <td>Citas KB</td>
                  <td>${med.kbCitationsCount != null ? med.kbCitationsCount : "—"}</td>
                  <td>${hi.kbCitationsCount != null ? hi.kbCitationsCount : "—"}</td>
                </tr>
                <tr>
                  <td>Líns. E1 (≤6)</td>
                  <td>${med.section1LineCount != null ? `${med.section1LineCount}/6` : "—"}</td>
                  <td>${hi.section1LineCount != null ? `${hi.section1LineCount}/6` : "—"}</td>
                </tr>
              </tbody>
            </table>

            ${diffs.length ? `<ul class="high-diff-list">${diffs.map((d) => `<li>${escapeHtml(d)}</li>`).join("")}</ul>` : ""}

            ${it.recommendation ? `<div class="high-rec-box"><strong>${it.worthUpgrading === true ? "Vale la pena subir a High:" : it.worthUpgrading === false ? "Quédate en Medium:" : "Veredicto:"}</strong> ${escapeHtml(it.recommendation)}</div>` : ""}

            ${rawMd ? `<details class="high-raw-details"><summary>Leer respuesta completa ${escapeHtml(baseMeta.displayName)} High</summary><div class="high-raw-body md-render">${renderMarkdown(rawMd)}</div></details>` : ""}
          </article>`;
      })
      .join("");
  }

  /* ========================================================================
     CAMBIO DE ESCENARIO & EVENTOS
     ======================================================================== */
  function renderAll() {
    window.BENCHMARK_DATA = getActiveData();
    renderScenarioChrome();
    renderGlobalHighlights();
    renderPodium();
    renderDeltaPanel();
    renderCsvChart();
    renderCroquis();
    renderTrapMatrix();
    renderRadarToggles();
    renderRadar();
    renderEfficiencyChart();
    renderRubricTable();
    populateComparatorSelects();
    renderComparator();
    renderVerdict();
    renderHighCompare();
  }

  function switchScenario(nextId) {
    if (!SCENARIOS[nextId] || nextId === state.scenario) return;
    state.scenario = nextId;
    state.selectedTrapCell = null;
    state.expandedRubric.clear();
    state.keyword = "";
    const kwInput = document.getElementById("keywordInput");
    if (kwInput) kwInput.value = "";
    pickTopModelsForScenario();
    renderAll();
  }

  function bindEvents() {
    document.querySelectorAll("[data-scenario]").forEach((btn) => {
      btn.addEventListener("click", () => {
        switchScenario(btn.getAttribute("data-scenario"));
      });
    });

    document.querySelectorAll("[data-podium-sort]").forEach((btn) => {
      btn.addEventListener("click", () => {
        state.podiumSort = btn.getAttribute("data-podium-sort");
        document.querySelectorAll("[data-podium-sort]").forEach((b) =>
          b.classList.toggle("active", b === btn)
        );
        renderPodium();
      });
    });

    document.querySelectorAll("[data-grip-filter]").forEach((btn) => {
      btn.addEventListener("click", () => {
        state.gripFilter = btn.getAttribute("data-grip-filter");
        document.querySelectorAll("[data-grip-filter]").forEach((b) =>
          b.classList.toggle("active", b === btn)
        );
        renderCsvChart();
      });
    });

    document.querySelectorAll("[data-eff-mode]").forEach((btn) => {
      btn.addEventListener("click", () => {
        state.effMode = btn.getAttribute("data-eff-mode");
        document.querySelectorAll("[data-eff-mode]").forEach((b) =>
          b.classList.toggle("active", b === btn)
        );
        renderEfficiencyChart();
      });
    });

    document.getElementById("toggleAllRubricNotes")?.addEventListener("click", () => {
      const criteria = getActiveData().rubricCriteria || [];
      const allOpen = criteria.length > 0 && criteria.every((c) => state.expandedRubric.has(c.id));
      state.expandedRubric.clear();
      if (!allOpen) criteria.forEach((c) => state.expandedRubric.add(c.id));
      renderRubricTable();
    });

    document.querySelectorAll("[data-sec-tab]").forEach((btn) => {
      btn.addEventListener("click", () => {
        state.secTab = btn.getAttribute("data-sec-tab");
        syncComparatorControls();
        renderComparator();
      });
    });

    document.querySelectorAll("[data-view-mode]").forEach((btn) => {
      btn.addEventListener("click", () => {
        state.viewMode = btn.getAttribute("data-view-mode");
        syncComparatorControls();
        renderComparator();
      });
    });

    document.getElementById("selectLeftModel")?.addEventListener("change", (e) => {
      state.leftModel = e.target.value;
      renderComparator();
    });
    document.getElementById("selectRightModel")?.addEventListener("change", (e) => {
      state.rightModel = e.target.value;
      renderComparator();
    });
    document.getElementById("selectFocusModel")?.addEventListener("change", (e) => {
      state.focusModel = e.target.value;
      renderComparator();
    });
    document.getElementById("swapModelsBtn")?.addEventListener("click", () => {
      const tmp = state.leftModel;
      state.leftModel = state.rightModel;
      state.rightModel = tmp;
      syncComparatorControls();
      renderComparator();
    });

    const kwInput = document.getElementById("keywordInput");
    let kwTimer = null;
    kwInput?.addEventListener("input", () => {
      clearTimeout(kwTimer);
      kwTimer = setTimeout(() => {
        state.keyword = kwInput.value;
        syncComparatorControls();
        renderComparator();
      }, 90);
    });
    document.getElementById("clearKeywordBtn")?.addEventListener("click", () => {
      state.keyword = "";
      if (kwInput) kwInput.value = "";
      syncComparatorControls();
      renderComparator();
    });
  }

  function init() {
    initTheme();
    initScrollSpy();
    pickTopModelsForScenario();
    renderAll();
    bindEvents();
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", init);
  } else {
    init();
  }
})();
