import { useState } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { useLanguage } from '../contexts/LanguageContext';
import { useModalBackHandler } from '../hooks/useModalBackHandler';

interface IntervalsTutorialModalProps {
  isOpen: boolean;
  onClose: () => void;
  onConfigureNow?: () => void;
}

export function IntervalsTutorialModal({ isOpen, onClose, onConfigureNow }: IntervalsTutorialModalProps) {
  const { language } = useLanguage();
  const [activeStep, setActiveStep] = useState<number>(1);

  useModalBackHandler(isOpen, onClose, { id: 'intervals-tutorial-modal' });

  if (!isOpen) return null;

  const isEs = language === 'es';

  const steps = [
    {
      step: 1,
      tag: isEs ? 'Paso 1: App de COROS' : 'Step 1: COROS App',
      icon: 'smartphone',
      iconColor: 'text-[#8B1E2D]',
      bgColor: 'bg-[#8B1E2D]/10',
      title: isEs ? 'Vincular COROS con Intervals.icu' : 'Link COROS to Intervals.icu',
      desc: isEs
        ? 'En tu smartphone, abre la app oficial de COROS y conecta tu cuenta con el puente de Intervals.icu:'
        : 'On your smartphone, open the official COROS app and link your account with Intervals.icu:',
      bullets: isEs
        ? [
            'Abre la app **COROS** en tu móvil y pulsa en la pestaña **Perfil** (abajo a la derecha).',
            'Toca en **Ajustes** (icono de engranaje) y entra en **Aplicaciones de terceros**.',
            'Localiza **Intervals.icu** en la lista y pulsa **Vincular**.',
            'Inicia sesión con tu cuenta de Intervals.icu y autoriza la conexión.'
          ]
        : [
            'Open the **COROS** app on your phone and tap **Profile** (bottom right).',
            'Tap **Settings** (gear icon) and go to **Third-party apps**.',
            'Find **Intervals.icu** in the list and tap **Link**.',
            'Log into your Intervals.icu account and approve the sync.'
          ],
      tip: isEs
        ? '⚡ ¡Automático! En cuanto termines cualquier actividad y tu reloj sincronice con el móvil, se enviará de inmediato a Intervals.icu en segundo plano.'
        : '⚡ Automatic! As soon as you finish a workout and sync with your phone, it transfers automatically to Intervals.icu in the background.'
    },
    {
      step: 2,
      tag: isEs ? 'Paso 2: Intervals.icu' : 'Step 2: Intervals.icu',
      icon: 'key',
      iconColor: 'text-amber-500',
      bgColor: 'bg-amber-500/10',
      title: isEs ? 'Obtener tu API Key personal' : 'Get your personal API Key',
      desc: isEs
        ? 'Intervals.icu cuenta con una API REST pública y gratuita para acceder a tus actividades y archivos GPX/FIT:'
        : 'Intervals.icu provides a free public REST API to access your workouts and GPX/FIT files:',
      bullets: isEs
        ? [
            'Entra en tu navegador a **intervals.icu** (el registro es 100% gratuito).',
            'Ve a **Settings** (icono de engranaje en el menú superior o lateral).',
            'Desplázate hacia abajo hasta la sección **API access**.',
            'Copia tu **API Key** personal (o pulsa "Generate API Key" si no tienes una creada).'
          ]
        : [
            'Open your browser to **intervals.icu** (account is 100% free).',
            'Go to **Settings** (gear icon in the top/side navigation).',
            'Scroll down to the **API access** section.',
            'Copy your personal **API Key** (or click "Generate API Key" if empty).'
          ],
      linkText: isEs ? 'Abrir Ajustes de Intervals.icu (Settings)' : 'Open Intervals.icu Settings',
      linkUrl: 'https://intervals.icu/settings',
      tip: isEs
        ? '🔑 No necesitas permisos de desarrollador corporativo de COROS. Tu clave personal te da acceso instantáneo a todas tus actividades.'
        : '🔑 No corporate COROS partner approval needed. Your personal API key gives you immediate access to your activities.'
    },
    {
      step: 3,
      tag: isEs ? 'Paso 3: Alpine Tracker' : 'Step 3: Alpine Tracker',
      icon: 'hub',
      iconColor: 'text-blue-500',
      bgColor: 'bg-blue-500/10',
      title: isEs ? 'Guardar tu clave en esta app' : 'Save your API key here',
      desc: isEs
        ? 'Pega la clave obtenida para activar el puente con tu reloj:'
        : 'Paste your API key here to activate the bridge with your watch:',
      bullets: isEs
        ? [
            'En el apartado de **COROS (Puente Intervals.icu)** de los ajustes, pega tu clave en el campo **API Key**.',
            'El ID de Atleta por defecto es **0** (tu perfil personal). Puedes dejarlo tal cual.',
            'Pulsa **Probar y Guardar Conexión**.',
            'La app verificará tus credenciales y quedará conectada de forma permanente y segura.'
          ]
        : [
            'Under **COROS (Intervals.icu Bridge)** in Settings, paste your key into the **API Key** field.',
            'The default Athlete ID is **0** (your personal profile). You can leave it as is.',
            'Click **Test & Save Connection**.',
            'The app will verify your credentials and remain securely linked.'
          ],
      tip: isEs
        ? '🔒 Tu clave se guarda en tu documento privado y viaja cifrada con HTTPS en todo momento.'
        : '🔒 Your key is saved in your private profile and sent strictly over secure HTTPS.'
    },
    {
      step: 4,
      tag: isEs ? 'Paso 4: ¡Todo listo!' : 'Step 4: Ready to Go!',
      icon: 'route',
      iconColor: 'text-emerald-500',
      bgColor: 'bg-emerald-500/10',
      title: isEs ? 'Exportar GPX y Sincronizar' : 'Export GPX & Auto-Sync',
      desc: isEs
        ? 'Disfruta de todas las ventajas de tener tus rutas y datos completos:'
        : 'Enjoy full access to your routes and GPS files:',
      bullets: isEs
        ? [
            '**Sincronizar en 1 clic:** Pulsa "Obtener actividades" para cargar los últimos entrenamientos de tu COROS.',
            '**Exportar GPX directo:** Cada actividad incluye un botón "Descargar GPX" para guardar el archivo en tu dispositivo.',
            '**Mapas y altimetrías:** Al pulsar "Importar", la app descarga automáticamente las series temporales (Streams: lat, lon, elevación, pulso) para pintar el mapa interactivo en tu diario.',
            '**Archivos FIT originales:** Acceso directo al archivo binario original si lo necesitas.'
          ]
        : [
            '**1-Click Sync:** Tap "Fetch activities" to pull the latest workouts from your COROS.',
            '**Direct GPX Export:** Each activity has a "Download GPX" button to save files instantly.',
            '**Interactive Maps & Elevation:** Importing automatically downloads GPS streams (lat, lon, altitude, HR) to draw maps in your logbook.',
            '**Original FIT files:** Direct access to original files whenever needed.'
          ],
      tip: isEs
        ? '💡 Puedes alternar en cualquier momento entre el Puente Intervals.icu y el protocolo oficial COROS MCP.'
        : '💡 You can switch anytime between the Intervals.icu Bridge and official COROS MCP protocol.'
    }
  ];

  const currentStepData = steps[activeStep - 1];

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm">
      <motion.div
        initial={{ opacity: 0, scale: 0.95, y: 15 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        exit={{ opacity: 0, scale: 0.95, y: 15 }}
        transition={{ duration: 0.2 }}
        className="bg-surface-container-lowest w-full max-w-xl rounded-3xl border border-outline-variant/15 shadow-2xl overflow-hidden flex flex-col max-h-[90dvh] pb-safe"
      >
        {/* Modal Header */}
        <div className="px-5 py-4 border-b border-outline-variant/10 flex items-center justify-between gap-3 bg-surface-container-low/40">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-10 h-10 rounded-2xl bg-[#8B1E2D]/10 flex items-center justify-center text-[#8B1E2D] shrink-0">
              <span className="material-symbols-outlined text-xl">menu_book</span>
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <h3 className="text-sm sm:text-base font-extrabold text-primary truncate">
                  {isEs ? 'Tutorial: COROS ⇄ Intervals.icu' : 'Tutorial: COROS ⇄ Intervals.icu'}
                </h3>
                <span className="text-[10px] font-black uppercase px-2 py-0.5 rounded-full bg-[#8B1E2D]/15 text-[#8B1E2D] shrink-0">
                  {isEs ? 'Exportar GPX' : 'GPX Export'}
                </span>
              </div>
              <p className="text-xs text-on-surface-variant">
                {isEs ? 'Sincronización en 2º plano sin fricciones' : 'Frictionless background synchronization'}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Cerrar"
            className="w-10 h-10 rounded-full bg-surface-container-high/80 hover:bg-surface-container-highest text-on-surface-variant hover:text-on-surface flex items-center justify-center transition-colors active:scale-95 shrink-0 cursor-pointer"
          >
            <span className="material-symbols-outlined text-[20px] leading-none">close</span>
          </button>
        </div>

        {/* Step Indicator Tabs */}
        <div className="px-5 pt-3 pb-2 flex items-center justify-between gap-1 border-b border-outline-variant/10 bg-surface-container-lowest overflow-x-auto">
          {steps.map((s) => {
            const isCurrent = s.step === activeStep;
            const isCompleted = s.step < activeStep;
            return (
              <button
                key={s.step}
                type="button"
                onClick={() => setActiveStep(s.step)}
                className={`flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-bold transition-all shrink-0 cursor-pointer ${
                  isCurrent
                    ? 'bg-[#8B1E2D] text-white shadow-xs'
                    : isCompleted
                    ? 'bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 hover:bg-emerald-500/20'
                    : 'text-on-surface-variant hover:bg-surface-container-high'
                }`}
              >
                <span className="w-4 h-4 rounded-full flex items-center justify-center text-[10px] font-black bg-black/10">
                  {isCompleted ? '✓' : s.step}
                </span>
                <span className="hidden sm:inline">{s.tag}</span>
              </button>
            );
          })}
        </div>

        {/* Modal Body / Active Step Content */}
        <div className="p-6 overflow-y-auto space-y-4 flex-1">
          <AnimatePresence mode="wait">
            <motion.div
              key={activeStep}
              initial={{ opacity: 0, x: 10 }}
              animate={{ opacity: 1, x: 0 }}
              exit={{ opacity: 0, x: -10 }}
              transition={{ duration: 0.18 }}
              className="space-y-4"
            >
              {/* Step Header */}
              <div className="flex items-start gap-3.5">
                <div className={`w-11 h-11 rounded-2xl ${currentStepData.bgColor} ${currentStepData.iconColor} flex items-center justify-center shrink-0`}>
                  <span className="material-symbols-outlined text-2xl">{currentStepData.icon}</span>
                </div>
                <div>
                  <div className="text-[11px] font-black uppercase tracking-wider text-on-surface-variant/70">
                    {currentStepData.tag}
                  </div>
                  <h4 className="text-base font-extrabold text-primary mt-0.5">
                    {currentStepData.title}
                  </h4>
                  <p className="text-xs text-on-surface-variant mt-1 leading-relaxed">
                    {currentStepData.desc}
                  </p>
                </div>
              </div>

              {/* Step Action Bullets */}
              <div className="bg-surface-container-low rounded-2xl p-4 border border-outline-variant/10 space-y-2.5">
                {currentStepData.bullets.map((bullet, idx) => {
                  // Render basic bold formatting
                  const parts = bullet.split(/\*\*(.*?)\*\*/g);
                  return (
                    <div key={idx} className="flex items-start gap-2.5 text-xs text-on-surface">
                      <div className="w-5 h-5 rounded-lg bg-surface-container flex items-center justify-center text-[11px] font-black text-primary shrink-0 mt-0.5">
                        {idx + 1}
                      </div>
                      <div className="leading-relaxed">
                        {parts.map((p, i) => (i % 2 === 1 ? <strong key={i} className="font-extrabold text-primary">{p}</strong> : p))}
                      </div>
                    </div>
                  );
                })}
              </div>

              {/* Direct Link button if available */}
              {currentStepData.linkUrl && (
                <div className="pt-1">
                  <a
                    href={currentStepData.linkUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-2 bg-[#8B1E2D]/10 hover:bg-[#8B1E2D]/20 text-[#8B1E2D] font-black text-xs px-4 py-2 rounded-xl transition-all border border-[#8B1E2D]/20"
                  >
                    <span>{currentStepData.linkText}</span>
                    <span className="material-symbols-outlined text-sm">open_in_new</span>
                  </a>
                </div>
              )}

              {/* Pro Tip Callout */}
              <div className="p-3.5 bg-gradient-to-r from-amber-500/10 via-surface-container-low to-surface-container-low rounded-xl border border-amber-500/20 text-xs text-on-surface-variant leading-relaxed">
                {currentStepData.tip}
              </div>
            </motion.div>
          </AnimatePresence>
        </div>

        {/* Modal Footer Controls */}
        <div className="p-4 px-6 border-t border-outline-variant/10 flex items-center justify-between gap-3 bg-surface-container-low/40">
          <button
            type="button"
            onClick={() => setActiveStep(prev => Math.max(1, prev - 1))}
            disabled={activeStep === 1}
            className="px-3.5 py-2 rounded-xl text-xs font-bold text-on-surface-variant hover:bg-surface-container-high disabled:opacity-30 disabled:pointer-events-none transition-colors cursor-pointer"
          >
            {isEs ? 'Anterior' : 'Previous'}
          </button>

          <div className="flex items-center gap-2">
            {activeStep < 4 ? (
              <button
                type="button"
                onClick={() => setActiveStep(prev => Math.min(4, prev + 1))}
                className="bg-[#8B1E2D] hover:bg-[#721824] text-white px-4 py-2 rounded-xl text-xs font-extrabold flex items-center gap-1.5 shadow-xs cursor-pointer active:scale-95 transition-all"
              >
                <span>{isEs ? 'Siguiente paso' : 'Next step'}</span>
                <span className="material-symbols-outlined text-sm">arrow_forward</span>
              </button>
            ) : (
              <button
                type="button"
                onClick={() => {
                  onClose();
                  if (onConfigureNow) onConfigureNow();
                }}
                className="bg-emerald-600 hover:bg-emerald-700 text-white px-4 py-2 rounded-xl text-xs font-black flex items-center gap-1.5 shadow-xs cursor-pointer active:scale-95 transition-all"
              >
                <span className="material-symbols-outlined text-sm">check_circle</span>
                <span>{isEs ? '¡Entendido, ir a configurar!' : 'Got it, configure now!'}</span>
              </button>
            )}
          </div>
        </div>
      </motion.div>
    </div>
  );
}
