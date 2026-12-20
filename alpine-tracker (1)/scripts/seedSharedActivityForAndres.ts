import { initializeApp } from "firebase/app";
import { getAuth, signInAnonymously } from "firebase/auth";
import { initializeFirestore, doc, setDoc, getDoc } from "firebase/firestore";
import fs from "fs";
import path from "path";

async function main() {
  try {
    const configPath = path.join(process.cwd(), "firebase-applet-config.json");
    const firebaseConfig = JSON.parse(fs.readFileSync(configPath, "utf8"));
    const app = initializeApp(firebaseConfig);
    const auth = getAuth(app);
    const db = initializeFirestore(app, {}, firebaseConfig.firestoreDatabaseId);

    console.log("1. Autenticando en Firebase...");
    const userCred = await signInAnonymously(auth);
    const companionUid = userCred.user.uid;
    console.log("✓ Autenticado como compañero UID:", companionUid);

    const activityId = `act_galayos_andres_${Date.now()}`;
    const nowIso = new Date().toISOString();

    const activityData = {
      id: activityId,
      userId: companionUid,
      name: "Vía Rivas-Acuña al Torreón de los Galayos (V+ / 160m)",
      title: "Vía Rivas-Acuña al Torreón de los Galayos (V+ / 160m)",
      date: "2026-09-08",
      type: "escalada_clasica",
      customType: "Escalada Clásica",
      status: "Logged",
      
      // Colaboración y compartición de cordada
      partners: "Andrés Queraltó",
      ropePartners: "Andrés Queraltó",
      partnerEmails: [
        "andres.queralto@gmail.com",
        "andre.queralto@gmail.com",
        "andre.queralto"
      ],
      partnerEmailMap: {
        "Andrés Queraltó": "andres.queralto@gmail.com"
      },
      partnerUids: [],
      userEmail: "carlos.alpino.guia@gmail.com",
      originalAuthorEmail: "carlos.alpino.guia@gmail.com",
      authorName: "Carlos Alpino (Guía UIAGM)",

      // Ubicación geográfica precisa
      location: {
        sector: "Torreón de los Galayos",
        area: "Los Galayos, Gredos Central",
        range: "Sierra de Gredos",
        town: "Guisando (Ávila)",
        country: "España",
        lat: 40.2608,
        lng: -5.1812,
        elevation: 2185,
        origin: "gpx"
      },
      locationOrigin: "gpx",
      hasGpx: true,

      // Datos técnicos de escalada
      technical: {
        grade: "V+",
        sent: "A vista",
        pitches: 5,
        pitchesLed: "Andrés L1, L3, L5; Carlos L2, L4",
        style: "Clásica limpia (Friends & Fisureros)"
      },

      // Métricas y rendimiento físico
      performance: {
        distanceKm: 8.6,
        elevationGainM: 1080,
        maxAltitudeM: 2185,
        minAltitudeM: 1210,
        movingTimeSec: 18000,
        elapsedTimeSec: 21600
      },
      distance: 8.6,
      elevationGain: 1080,
      durationMinutes: 360,
      time: "06:00:00",

      // Comentario de cordada y notas técnicas
      comment: "Inolvidable jornada de escalada clásica alpina en el Torreón de los Galayos compartida con Andrés Queraltó. Excelente tacto del granito y solidez en los emplazamientos. Andrés abrió con total fluidez el largo de la fisura de V+, asegurando impecablemente en la cumbre. Descenso en rápeles limpios por la vertiente sur.",
      comments: "Inolvidable jornada de escalada clásica alpina en el Torreón de los Galayos compartida con Andrés Queraltó.",

      isPublic: false,
      visibility: "shared",
      sharedWith: [],
      revision: 1,
      createdAt: nowIso,
      updatedAt: nowIso
    };

    console.log(`2. Guardando actividad compartida ${activityId} en Firestore...`);
    const actRef = doc(db, "activities", activityId);
    await setDoc(actRef, activityData);
    console.log("✓ Actividad guardada con éxito en 'activities'.");

    // Track GPS real de la aproximación y escalada en Galayos
    const sampleGpxPoints = [
      { lat: 40.2642, lng: -5.1834, ele: 1350, time: "2026-09-08T07:15:00Z" },
      { lat: 40.2635, lng: -5.1828, ele: 1520, time: "2026-09-08T08:00:00Z" },
      { lat: 40.2622, lng: -5.1820, ele: 1780, time: "2026-09-08T08:50:00Z" },
      { lat: 40.2614, lng: -5.1816, ele: 1980, time: "2026-09-08T09:45:00Z" }, // Refugio Victory
      { lat: 40.2608, lng: -5.1812, ele: 2185, time: "2026-09-08T12:30:00Z" }, // Cumbre Torreón
      { lat: 40.2614, lng: -5.1816, ele: 1980, time: "2026-09-08T14:10:00Z" },
      { lat: 40.2642, lng: -5.1834, ele: 1350, time: "2026-09-08T15:45:00Z" }
    ];

    console.log("3. Guardando track GPS en subcolección 'tracks/main'...");
    const trackRef = doc(db, "activities", activityId, "tracks", "main");
    await setDoc(trackRef, {
      points: sampleGpxPoints,
      activityId: activityId,
      userId: companionUid,
      createdAt: nowIso,
      totalDistance: 8.6,
      totalElevation: 1080
    });
    console.log("✓ Track GPS guardado con éxito.");

    // Verificación
    console.log("4. Verificando lectura desde Firestore...");
    const readBack = await getDoc(actRef);
    if (readBack.exists()) {
      const d = readBack.data();
      console.log("✓ ¡Verificado con éxito!");
      console.log("   ID:", d.id);
      console.log("   Título:", d.name);
      console.log("   Compañero autor:", d.authorName);
      console.log("   partnerEmails:", JSON.stringify(d.partnerEmails));
      console.log("   Fecha:", d.date);
    } else {
      console.error("❌ No se encontró el documento recién creado.");
    }

    process.exit(0);
  } catch (err: any) {
    console.error("❌ Error al generar la actividad:", err.message || err);
    process.exit(1);
  }
}

main();
