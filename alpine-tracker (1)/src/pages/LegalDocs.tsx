import { useLocation, Link } from 'react-router-dom';
import { motion } from 'motion/react';
import { useLanguage } from '../contexts/LanguageContext';

export type LegalTab = 'privacy' | 'terms' | 'cookies';

interface LegalDocsProps {
  initialTab?: LegalTab;
}

export default function LegalDocs({ initialTab }: LegalDocsProps) {
  const { language } = useLanguage();
  const { pathname } = useLocation();
  const activeTab: LegalTab = initialTab ?? (pathname === '/terms' ? 'terms' : pathname === '/cookies' ? 'cookies' : 'privacy');
  const documents = [
    { id: 'privacy', path: '/privacy-policy', label: language === 'es' ? 'Privacidad' : language === 'fr' ? 'Confidentialité' : 'Privacy' },
    { id: 'terms', path: '/terms', label: language === 'es' ? 'Términos' : language === 'fr' ? 'Conditions' : 'Terms' },
    { id: 'cookies', path: '/cookies', label: 'Cookies' },
  ];

  return (
    <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="pb-16 space-y-6">
      {/* Quick Link to Privacy Center */}
      <div className="flex items-center justify-end">
        <Link
          to="/privacy"
          className="alpine-control px-3 py-1.5 rounded-lg bg-primary/10 hover:bg-primary/20 text-primary text-xs font-bold flex items-center gap-1.5 transition-all"
        >
          <span className="material-symbols-outlined text-sm">shield_person</span>
          <span>{language === 'es' ? 'Privacidad' : language === 'fr' ? 'Confidentialité' : 'Privacy'}</span>
        </Link>
      </div>

      {/* Mandatory Sports Logbook Disclaimer Banner */}
      <div className="bg-amber-500/10 border border-amber-500/30 rounded-2xl p-4 flex items-start gap-3 shadow-xs">
        <span className="material-symbols-outlined text-amber-500 text-xl shrink-0 mt-0.5">verified_user</span>
        <div className="text-xs space-y-1">
          <p className="font-extrabold text-amber-700 dark:text-amber-400 uppercase tracking-wider text-[10px]">
            {language === 'es' ? 'Aviso Legal - Logbook Deportivo Personal' : 'Legal Notice - Personal Sports Logbook'}
          </p>
          <p className="text-on-surface-variant leading-relaxed font-medium">
            {language === 'es'
              ? 'Alpine Tracker es un cuaderno de bitácora y planificador deportivo personal diseñado exclusivamente para registrar, organizar y consultar tus actividades de montaña y escalada. No realiza afirmaciones médicas, ni diagnósticos de salud, ni promete seguridad, auxilio, rescate o navegación fiable en entornos de montaña.'
              : 'Alpine Tracker is a personal sports logbook designed exclusively to record, organize, and view your mountain and climbing activities. It makes no medical claims, provides no health diagnoses, and does not promise safety, emergency rescue, or infallible mountain navigation.'}
          </p>
        </div>
      </div>

      <nav aria-label={language === 'es' ? 'Documentos legales' : language === 'fr' ? 'Documents juridiques' : 'Legal documents'} className="audit-legal-nav">
        {documents.map(doc => (
          <Link key={doc.id} to={doc.path} replace aria-current={activeTab === doc.id ? 'page' : undefined}>
            {doc.label}
          </Link>
        ))}
      </nav>

      {/* Tab Content */}
      <div className="alpine-panel legal-reading space-y-7">
        {activeTab === 'privacy' && (
          <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} className="space-y-6">
            <div>
              <h1 className="screen-title alpine-page-heading text-on-surface mb-1">
                {language === 'es' ? 'Política de Privacidad' : 'Privacy Policy'}
              </h1>
              <p className="text-xs text-on-surface-variant">
                {language === 'es'
                  ? 'Última actualización: Septiembre 2026. Conforme al RGPD (UE 2016/679), LOPDGDD 3/2018 y las directrices de datos de Google Play Store.'
                  : 'Last updated: September 2026. Compliant with GDPR (EU 2016/679), Spanish LOPDGDD 3/2018, and Google Play Store User Data Policies.'}
              </p>
            </div>

            {/* 1. Responsable del Tratamiento */}
            <section className="space-y-2">
              <h2 className="text-sm font-black text-primary uppercase tracking-wider">
                {language === 'es' ? '1. Responsable del Tratamiento y Contacto' : '1. Data Controller & Privacy Contact'}
              </h2>
              <p className="text-on-surface-variant text-xs sm:text-sm">
                {language === 'es'
                  ? 'Alpine Tracker actúa como responsable del tratamiento de los datos personales recopilados y tratados a través de la aplicación y sus servicios asociados, de conformidad con el Reglamento General de Protección de Datos (RGPD UE 2016/679) y la Ley Orgánica 3/2018 de Protección de Datos Personales y garantía de los derechos digitales (LOPDGDD).'
                  : 'Alpine Tracker acts as data controller for personal data processed through the application and associated services, under the General Data Protection Regulation (GDPR EU 2016/679) and applicable European data protection legislation.'}
              </p>
              <div className="p-3.5 bg-surface-container-low rounded-2xl border border-outline-variant/15 text-xs text-on-surface space-y-1">
                <p className="font-bold text-primary">
                  {language === 'es' ? 'Canal Oficial de Privacidad y Ejercicio de Derechos:' : 'Official Privacy Channel & Rights Exercise:'}
                </p>
                <p className="text-on-surface-variant">
                  📧 Correo electrónico: <a href="mailto:alpineer.tracker@gmail.com" className="underline text-primary font-bold">alpineer.tracker@gmail.com</a>
                </p>
              </div>
            </section>

            {/* 2. Finalidad del Producto y Naturaleza Exclusiva */}
            <section className="space-y-2">
              <h2 className="text-sm font-black text-primary uppercase tracking-wider">
                {language === 'es' ? '2. Finalidad del Producto y Naturaleza Exclusiva' : '2. Purpose and Sports Logbook Scope'}
              </h2>
              <p className="text-on-surface-variant text-xs sm:text-sm">
                {language === 'es'
                  ? 'El propósito exclusivo de Alpine Tracker es proporcionar un cuaderno de bitácora o diario deportivo personal y planificador técnico para actividades de montaña (escalada en roca deportiva, clásica y artificial, búlder, escalada en hielo, alpinismo, esquí de travesía y de montaña, senderismo, vías ferratas y ciclismo de montaña / BTT). La aplicación permite al usuario registrar voluntariamente sus ascensiones, consultar perfiles altimétricos, gestionar su inventario de material de seguridad y guardar sus recuerdos deportivos.'
                  : 'The exclusive purpose of Alpine Tracker is providing a personal sports logbook and technical planner for mountain activities (rock climbing, mountaineering, ice climbing, ski touring, hiking, via ferrata, and mountain biking). It allows users to voluntarily track routes, inspect elevation profiles, manage equipment, and archive sports memories.'}
              </p>
              <div className="p-3 bg-amber-500/10 border border-amber-500/20 rounded-xl text-xs text-amber-800 dark:text-amber-300 font-medium">
                ⚠️ {language === 'es'
                  ? 'Alpine Tracker NO es un dispositivo médico, de auxilio, ni de telemedicina. Tampoco es un sistema de balizamiento, radiobaliza de emergencia, servicio de rescate en montaña ni navegador con garantías de seguridad sobre el terreno.'
                  : 'Alpine Tracker is NOT a medical device, telemedicine tool, emergency beacon, mountain rescue service, or safety-guaranteed terrain navigator.'}
              </div>
            </section>

            {/* 3. Declaración Prominente de Datos Recopilados (Google Play & RGPD) */}
            <section className="space-y-3">
              <h2 className="text-sm font-black text-primary uppercase tracking-wider">
                {language === 'es' ? '3. Categorías de Datos y Declaración Prominente de Uso' : '3. Categories of Data & Prominent Disclosure'}
              </h2>
              <p className="text-on-surface-variant text-xs sm:text-sm">
                {language === 'es'
                  ? 'En estricto cumplimiento de las directrices de datos de usuario de Google Play Store y el principio de minimización de datos del RGPD, solo tratamos las siguientes categorías de datos:'
                  : 'In strict compliance with Google Play Store User Data Policies and the GDPR data minimization principle, we process only the following categories of data:'}
              </p>

              <div className="space-y-3">
                {/* GPS en primer y segundo plano */}
                <div className="p-3.5 bg-surface-container-low rounded-2xl border border-outline-variant/15 space-y-1.5">
                  <div className="flex items-center gap-2 text-primary font-bold text-xs">
                    <span className="material-symbols-outlined text-base">location_on</span>
                    <span>{language === 'es' ? 'Datos de Ubicación Precisa (Primer y Segundo Plano):' : 'Precise Location Data (Foreground & Background):'}</span>
                  </div>
                  <p className="text-xs text-on-surface-variant">
                    {language === 'es'
                      ? 'Alpine Tracker recopila datos de ubicación precisos (latitud, longitud, altitud, velocidad, timestamp y precisión GPS) tanto en primer plano como en segundo plano (cuando la pantalla está bloqueada o la app se encuentra minimizada), ÚNICAMENTE cuando el usuario inicia deliberadamente una sesión de grabación de actividad deportiva. Esta recopilación finaliza inmediatamente en cuanto el usuario detiene la actividad. La finalidad exclusiva es registrar el track de la ruta, calcular la distancia recorrida, el desnivel positivo/negativo y el perfil altimétrico. Estos datos NUNCA se utilizan con fines publicitarios, NO se venden a terceros, ni se comparten con corredores de datos.'
                      : 'Alpine Tracker collects precise location data in foreground and background (when screen is off or app is minimized) EXCLUSIVELY while the user has an active sports recording session underway. This stops immediately when the user finishes or pauses the activity. Its sole purpose is generating the route track, distance, and elevation profile. Location data is NEVER sold, shared with data brokers, or used for advertising.'}
                  </p>
                </div>

                {/* Métricas de salud */}
                <div className="p-3.5 bg-surface-container-low rounded-2xl border border-outline-variant/15 space-y-1.5">
                  <div className="flex items-center gap-2 text-primary font-bold text-xs">
                    <span className="material-symbols-outlined text-base">favorite</span>
                    <span>{language === 'es' ? 'Datos de Salud y Rendimiento Físico (Health Connect y Garmin):' : 'Health & Performance Data (Health Connect & Garmin):'}</span>
                  </div>
                  <p className="text-xs text-on-surface-variant">
                    {language === 'es'
                      ? 'Si el usuario concede permisos expresos para conectar Android Health Connect o Garmin Connect, la aplicación lee métricas como frecuencia cardíaca o estimación de gasto calórico para asociarlas a la actividad deportiva en el logbook personal. Conforme a las Políticas de Desarrollador de Google Health Connect, estos datos nunca se transfieren a terceros para publicidad ni se emplean para construir perfiles comerciales.'
                      : 'If users grant explicit consent to connect Android Health Connect or Garmin Connect, Alpine Tracker reads metrics such as heart rate or calorie estimates to correlate them with sports logs. Under Google Health Connect Policies, health data is never transferred to third parties for advertising or commercial profiling.'}
                  </p>
                </div>

                {/* Datos de cuenta */}
                <div className="p-3.5 bg-surface-container-low rounded-2xl border border-outline-variant/15 space-y-1.5">
                  <div className="flex items-center gap-2 text-primary font-bold text-xs">
                    <span className="material-symbols-outlined text-base">account_circle</span>
                    <span>{language === 'es' ? 'Datos de Cuenta y Autenticación:' : 'Account & Authentication Data:'}</span>
                  </div>
                  <p className="text-xs text-on-surface-variant">
                    {language === 'es'
                      ? 'Identificador único de usuario (UID de Firebase Authentication), dirección de correo electrónico y nombre de usuario para el control de acceso, verificación criptográfica de sesiones y sincronización privada de los registros deportivos.'
                      : 'Unique User ID (Firebase Authentication UID), email address, and profile name for access control, cryptographic session verification, and secure cloud sync.'}
                  </p>
                </div>

                {/* Archivos, fotos y notas */}
                <div className="p-3.5 bg-surface-container-low rounded-2xl border border-outline-variant/15 space-y-1.5">
                  <div className="flex items-center gap-2 text-primary font-bold text-xs">
                    <span className="material-symbols-outlined text-base">photo_library</span>
                    <span>{language === 'es' ? 'Archivos GPX, Fotografías y Reseñas Técnicas:' : 'GPX Files, Photos & Technical Topos:'}</span>
                  </div>
                  <p className="text-xs text-on-surface-variant">
                    {language === 'es'
                      ? 'Archivos GPX importados, fotografías de actividades o de croquis de escalada y datos de inspección del material aportados voluntariamente para documentar la bitácora personal.'
                      : 'Imported GPX files, route photographs, climbing topos, and equipment inspection logs voluntarily added to document the personal logbook.'}
                  </p>
                </div>
              </div>
            </section>

            {/* 4. Base Jurídica del Tratamiento */}
            <section className="space-y-2">
              <h2 className="text-sm font-black text-primary uppercase tracking-wider">
                {language === 'es' ? '4. Base Jurídica del Tratamiento (RGPD)' : '4. Legal Basis for Processing (GDPR)'}
              </h2>
              <ul className="list-disc pl-5 space-y-1.5 text-xs sm:text-sm text-on-surface-variant">
                <li>
                  <strong className="text-primary">{language === 'es' ? 'Ejecución del servicio (Art. 6.1.b RGPD):' : 'Performance of contract (Art. 6.1.b GDPR):'}</strong> Prestación de las funcionalidades del cuaderno de bitácora deportivo, almacenamiento de actividades y sincronización entre dispositivos.
                </li>
                <li>
                  <strong className="text-primary">{language === 'es' ? 'Consentimiento explícito (Art. 6.1.a y Art. 9.2.a RGPD):' : 'Explicit consent (Art. 6.1.a & Art. 9.2.a GDPR):'}</strong> Para la geolocalización continua GPS (primer y segundo plano) y la importación de datos biométricos o de salud (frecuencia cardíaca). Este consentimiento puede ser revocado en cualquier momento desde los ajustes de la aplicación o el sistema operativo.
                </li>
                <li>
                  <strong className="text-primary">{language === 'es' ? 'Interés legítimo (Art. 6.1.f RGPD):' : 'Legitimate interest (Art. 6.1.f GDPR):'}</strong> Mantenimiento de la seguridad técnica, prevención del fraude informático, limitación de tasa de peticiones y protección de los servidores.
                </li>
              </ul>
            </section>

            {/* 5. Conservación y Política de Eliminación de Cuenta */}
            <section className="space-y-2">
              <h2 className="text-sm font-black text-primary uppercase tracking-wider">
                {language === 'es' ? '5. Conservación de Datos y Eliminación Definitiva de Cuenta' : '5. Data Retention & Account Deletion Policy'}
              </h2>
              <p className="text-on-surface-variant text-xs sm:text-sm">
                {language === 'es'
                  ? 'Tus datos se conservan únicamente mientras mantengas tu cuenta de usuario activa en Alpine Tracker.'
                  : 'Your personal data is retained only while your user account remains active in Alpine Tracker.'}
              </p>
              <div className="p-3.5 bg-surface-container-low rounded-2xl border border-outline-variant/15 space-y-2 text-xs">
                <p className="font-bold text-primary">
                  {language === 'es' ? 'Compromiso Google Play y RGPD de Eliminación de Cuenta y Datos:' : 'Google Play & GDPR Account and Data Deletion Compliance:'}
                </p>
                <p className="text-on-surface-variant">
                  {language === 'es'
                    ? 'Puedes solicitar la eliminación completa e irreversible de tu cuenta y de todos los datos asociados (actividades, coordenadas GPS, fotos, métricas de salud, inventario de material y credenciales) en cualquier momento a través de dos vías directas:'
                    : 'You may request full and permanent erasure of your account and all associated data (activities, GPS tracks, photos, health metrics, and credentials) at any time through two direct channels:'}
                </p>
                <ul className="list-disc pl-5 space-y-1 text-on-surface-variant">
                  <li>
                    {language === 'es' ? 'Dentro de la app: en el botón ' : 'In-app: via the '}
                    <Link to="/privacy" className="underline font-bold text-primary">
                      {language === 'es' ? 'Centro de Privacidad' : 'Privacy Center'}
                    </Link>
                    {language === 'es' ? ' (sección "Eliminar Cuenta y Todos los Datos").' : ' ("Delete Account & All Data" section).'}
                  </li>
                  <li>
                    {language === 'es' ? 'Página web pública de eliminación: accesible en ' : 'Public web deletion endpoint: accessible at '}
                    <Link to="/delete-account" className="underline font-bold text-primary">
                      /delete-account
                    </Link>
                    {language === 'es' ? ' sin necesidad de tener la app instalada.' : ' without needing the app installed.'}
                  </li>
                </ul>
                <p className="text-on-surface-variant font-medium">
                  {language === 'es'
                    ? 'Al confirmar la eliminación, el borrado de Firestore, Cloudinary y Firebase Authentication se efectúa de forma inmediata sin períodos de retención oculta.'
                    : 'Upon confirmation, erasure from Firestore, Cloudinary, and Firebase Authentication takes place immediately without hidden retention periods.'}
                </p>
              </div>
            </section>

            {/* 6. Proveedores y Transferencias Internacionales */}
            <section className="space-y-2">
              <h2 className="text-sm font-black text-primary uppercase tracking-wider">
                {language === 'es' ? '6. Encargados del Tratamiento y Transferencias Internacionales' : '6. Processors & International Transfers'}
              </h2>
              <p className="text-on-surface-variant text-xs sm:text-sm">
                {language === 'es'
                  ? 'Para proporcionar una infraestructura técnica de alta disponibilidad, Alpine Tracker recurre a los siguientes proveedores de confianza, todos ellos sujetos a acuerdos de tratamiento de datos con garantías equivalentes al RGPD:'
                  : 'To provide high-availability technical infrastructure, Alpine Tracker works with trusted service providers bound by GDPR-equivalent data processing terms:'}
              </p>
              <ul className="list-disc pl-5 space-y-1 text-xs sm:text-sm text-on-surface-variant">
                <li>
                  <strong className="text-primary">Google Cloud Platform / Firebase:</strong> Alojamiento de la base de datos Firestore y autenticación con infraestructura ubicada en la Unión Europea y amparada por las Cláusulas Contractuales Tipo (SCC) de la Comisión Europea.
                </li>
                <li>
                  <strong className="text-primary">Cloudinary Ltd.:</strong> Alojamiento y optimización de imágenes fotográficas mediante subidas firmadas en el servidor y certificados SSL/TLS.
                </li>
                <li>
                  <strong className="text-primary">Strava API & Garmin Connect:</strong> Integraciones opcionales autorizadas por el usuario mediante OAuth2; las credenciales se almacenan cifradas en el servidor y nunca se exponen al cliente.
                </li>
              </ul>
            </section>

            {/* 7. Derechos del Usuario (ARSOPOL) y Autoridad de Control */}
            <section className="space-y-2">
              <h2 className="text-sm font-black text-primary uppercase tracking-wider">
                {language === 'es' ? '7. Derechos del Usuario y Autoridad de Control (AEPD)' : '7. User Rights & Supervisory Authority'}
              </h2>
              <p className="text-on-surface-variant text-xs sm:text-sm">
                {language === 'es'
                  ? 'Conforme al RGPD y la LOPDGDD, tienes derecho a ejercer tus derechos de Acceso, Rectificación, Supresión (derecho al olvido), Oposición, Limitación del tratamiento y Portabilidad de los datos (descarga en formatos estándar JSON y GPX en el Centro de Privacidad).'
                  : 'Under GDPR and European data protection regulations, you hold full rights to Access, Rectification, Erasure (right to be forgotten), Objection, Limitation of processing, and Data Portability (export in standard JSON and GPX formats in the Privacy Center).'}
              </p>
              <div className="p-3 bg-surface-container-low rounded-xl border border-outline-variant/15 text-xs text-on-surface space-y-1">
                <p className="font-bold text-primary">
                  {language === 'es' ? 'Reclamación ante la Autoridad de Control:' : 'Right to lodge a complaint with a supervisory authority:'}
                </p>
                <p className="text-on-surface-variant">
                  {language === 'es'
                    ? 'Si consideras que el tratamiento de tus datos personales no se ajusta a la legalidad vigente, tienes derecho a presentar una reclamación ante la Agencia Española de Protección de Datos (AEPD) en www.aepd.es (C/ Jorge Juan, 6, 28001 Madrid) o ante la autoridad de control de protección de datos de tu país de residencia en la Unión Europea.'
                    : 'If you consider that the processing of your personal data infringes applicable law, you have the right to lodge a complaint with the Spanish Data Protection Agency (AEPD) at www.aepd.es or with the data protection supervisory authority of your EU member state of residence.'}
                </p>
              </div>
            </section>
          </motion.div>
        )}

        {activeTab === 'terms' && (
          <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} className="space-y-6">
            <div>
              <h1 className="screen-title text-on-surface mb-1">
                {language === 'es' ? 'Términos de Uso' : 'Terms of Use'}
              </h1>
              <p className="text-xs text-on-surface-variant">
                {language === 'es'
                  ? 'Condiciones generales de uso del cuaderno de bitácora deportivo Alpine Tracker. Última actualización: Septiembre 2026.'
                  : 'General terms and conditions for the Alpine Tracker sports logbook. Last updated: September 2026.'}
              </p>
            </div>

            {/* 1. Objeto y Alcance */}
            <section className="space-y-2">
              <h2 className="text-sm font-black text-primary uppercase tracking-wider">
                {language === 'es' ? '1. Objeto del Servicio' : '1. Scope of the Service'}
              </h2>
              <p className="text-on-surface-variant text-xs sm:text-sm">
                {language === 'es'
                  ? 'Alpine Tracker se proporciona como una herramienta de software de registro, archivo y planificación personal para deportistas de montaña. Su finalidad exclusiva es permitir a escaladores, alpinistas, senderistas y ciclistas recopilar sus actividades, consultar desniveles y estadísticas, y organizar su inventario técnico.'
                  : 'Alpine Tracker is provided as a personal sports software tool for recording, archiving, and planning mountain outings. Its exclusive purpose is to help climbers, mountaineers, hikers, and riders document activities and organize equipment.'}
              </p>
            </section>

            {/* 2. Descargo Estricto de Responsabilidad en Deportes de Montaña */}
            <section className="space-y-3">
              <h2 className="text-sm font-black text-primary uppercase tracking-wider">
                {language === 'es' ? '2. Descargo de Responsabilidad y Asunción de Riesgos' : '2. Mountain Sports Disclaimer & Risk Assumption'}
              </h2>
              <div className="p-4 bg-error/10 border border-error/25 rounded-2xl text-xs sm:text-sm text-error space-y-2 font-medium">
                <p className="font-black uppercase tracking-wider flex items-center gap-1.5">
                  <span className="material-symbols-outlined text-base">warning</span>
                  <span>{language === 'es' ? 'Riesgos Inherentes a la Montaña y Escalada' : 'Inherent Hazards of Mountain Sports'}</span>
                </p>
                <p className="leading-relaxed">
                  {language === 'es'
                    ? 'La escalada en roca (deportiva, clásica, artificial, búlder), el alpinismo, la escalada en hielo, el esquí de travesía, el senderismo de alta montaña y el ciclismo de montaña son actividades intrínsecamente peligrosas que conllevan riesgos graves de accidente, lesiones físicas irreversibles o muerte (incluyendo desprendimientos de roca, avalanchas, condiciones meteorológicas severas, fallos de anclajes o material, caídas en grietas e hipotermia). El usuario asume de forma consciente, voluntaria y exclusiva todos los riesgos objetivos y subjetivos derivados de la práctica deportiva.'
                    : 'Rock climbing, mountaineering, ice climbing, ski touring, and mountain sports entail severe inherent hazards of injury or death. The user consciously, voluntarily, and exclusively assumes all inherent risks associated with outdoor mountaineering activities.'}
                </p>
              </div>
            </section>

            {/* 3. No Apto para Rescate, Navegación Crítica ni Diagnóstico */}
            <section className="space-y-2">
              <h2 className="text-sm font-black text-primary uppercase tracking-wider">
                {language === 'es' ? '3. Limitaciones Imperativas del Software (Seguridad y Rescate)' : '3. Critical Software Limitations (Safety & Rescue)'}
              </h2>
              <ul className="list-disc pl-5 space-y-1.5 text-xs sm:text-sm text-on-surface-variant">
                <li>
                  <strong className="text-primary">{language === 'es' ? 'Sin función de auxilio ni rescate:' : 'No rescue or emergency function:'}</strong> Alpine Tracker NO es un dispositivo de socorro, baliza satelital (PLB / InReach), ni sistema de llamada de emergencia. NUNCA debe considerarse un sustituto de los equipos de rescate oficiales ni de la notificación a servicios de emergencia (112 en la UE).
                </li>
                <li>
                  <strong className="text-primary">{language === 'es' ? 'Navegación orientativa, no infalible:' : 'Advisory, not infallible navigation:'}</strong> Las trazas GPS y mapas visualizados pueden contener inexactitudes por rebotes de señal, cañones o batería agotada. El usuario debe portar siempre mapa en papel, brújula, GPS homologado y equipo de seguridad invernal (DVA, pala y sonda) si transita por terreno con riesgo de aludes.
                </li>
                <li>
                  <strong className="text-primary">{language === 'es' ? 'Sin afirmaciones médicas:' : 'No medical claims or diagnoses:'}</strong> Los cálculos de frecuencia cardíaca o gasto energético no constituyen diagnóstico médico, evaluación cardiológica ni prescripción de entrenamiento.
                </li>
              </ul>
            </section>

            {/* 4. Propiedad Intelectual y Conducta del Usuario */}
            <section className="space-y-2">
              <h2 className="text-sm font-black text-primary uppercase tracking-wider">
                {language === 'es' ? '4. Propiedad del Contenido y Responsabilidad' : '4. User Content & Intellectual Property'}
              </h2>
              <p className="text-on-surface-variant text-xs sm:text-sm">
                {language === 'es'
                  ? 'El usuario conserva la propiedad intelectual íntegra de sus rutas, tracks GPS, topos y fotografías. El usuario se compromete a no subir contenidos difamatorios, ilícitos o que vulneren derechos de propiedad intelectual de terceros (como reseñas comerciales protegidas sin autorización).'
                  : 'Users retain full ownership of their routes, GPS tracks, topos, and photographs. Users agree not to upload defamatory, unlawful, or copyright-infringing content.'}
              </p>
            </section>

            {/* 5. Ley Aplicable y Jurisdicción */}
            <section className="space-y-2">
              <h2 className="text-sm font-black text-primary uppercase tracking-wider">
                {language === 'es' ? '5. Ley Aplicable y Resolución de Controversias' : '5. Governing Law & Dispute Resolution'}
              </h2>
              <p className="text-on-surface-variant text-xs sm:text-sm">
                {language === 'es'
                  ? 'Estos términos se rigen por la legislación española y la normativa comunitaria europea aplicable. Conforme al Reglamento UE 524/2013, la Comisión Europea facilita una plataforma de resolución de litigios en línea disponible en https://ec.europa.eu/consumers/odr.'
                  : 'These terms are governed by the laws of Spain and applicable European Union regulations. The European Commission provides an online dispute resolution platform at https://ec.europa.eu/consumers/odr.'}
              </p>
            </section>
          </motion.div>
        )}

        {activeTab === 'cookies' && (
          <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} className="space-y-6">
            <div>
              <h1 className="screen-title text-on-surface mb-1">
                {language === 'es' ? 'Cookies y Almacenamiento Local' : 'Cookies & Local Storage Policy'}
              </h1>
              <p className="text-xs text-on-surface-variant">
                {language === 'es'
                  ? 'Cumplimiento estricto con el Art. 22.2 de la LSSI-CE y la Directiva ePrivacy europea. Sin cookies publicitarias.'
                  : 'Strict compliance with European ePrivacy Directive and Spanish LSSI-CE Art. 22.2. Zero advertising cookies.'}
              </p>
            </div>

            {/* 1. Ausencia de Cookies Publicitarias */}
            <section className="space-y-2">
              <h2 className="text-sm font-black text-primary uppercase tracking-wider">
                {language === 'es' ? '1. Cero Cookies Publicitarias y de Rastreo' : '1. Zero Advertising or Tracking Cookies'}
              </h2>
              <p className="text-on-surface-variant text-xs sm:text-sm">
                {language === 'es'
                  ? 'Alpine Tracker NO utiliza cookies publicitarias, ni redes de reorientación (retargeting), ni rastreadores de terceros para crear perfiles comerciales. Toda la información almacenada en el dispositivo del usuario responde estrictamente a necesidades técnicas de funcionamiento y disponibilidad fuera de línea en entornos de montaña:'
                  : 'Alpine Tracker does NOT use advertising cookies, retargeting trackers, or third-party marketing beacons. All storage in the user device responds solely to technical operational needs and offline functionality in mountain environments:'}
              </p>
              <ul className="list-disc pl-5 space-y-2 text-xs sm:text-sm text-on-surface-variant">
                <li>
                  <strong className="text-primary">IndexedDB (Cola Offline y Almacén de Imágenes):</strong> Permite guardar de manera segura las rutas, tracks y fotos en el dispositivo cuando no hay cobertura móvil, para su posterior sincronización controlada en cuanto se revalida la sesión.
                </li>
                <li>
                  <strong className="text-primary">localStorage / sessionStorage:</strong> Almacena de forma efímera las preferencias técnicas del usuario (idioma de la interfaz, unidades métricas o imperiales, escalas de graduación de escalada UIAA/francesa) y el token de sesión de Firebase Authentication para evitar desconexiones accidentales.
                </li>
                <li>
                  <strong className="text-primary">CacheStorage (Service Worker):</strong> Almacena en caché los archivos estáticos de la aplicación web progresiva (PWA), estilos e iconos para permitir el funcionamiento de la app sin conexión a internet.
                </li>
              </ul>
            </section>

            {/* 2. Control Total del Usuario */}
            <section className="space-y-2">
              <h2 className="text-sm font-black text-primary uppercase tracking-wider">
                {language === 'es' ? '2. Control y Vaciado de la Caché Local' : '2. User Control & Local Cache Purge'}
              </h2>
              <p className="text-on-surface-variant text-xs sm:text-sm">
                {language === 'es'
                  ? 'Tienes el control absoluto de los datos guardados en tu navegador o dispositivo. En cualquier momento puedes vaciar todas las bases de datos locales, colas offline y cachés desde el '
                  : 'You hold full control over data stored on your device. You can purge all local databases, offline queues, and caches at any time in the '}
                <Link to="/privacy" className="underline font-bold text-primary">
                  {language === 'es' ? 'Centro de Privacidad' : 'Privacy Center'}
                </Link>
                {language === 'es'
                  ? ' mediante el botón "Limpiar Caché y Datos Locales".'
                  : ' via the "Purge Cache & Local Storage" button.'}
              </p>
            </section>
          </motion.div>
        )}
      </div>
    </motion.div>
  );
}
