import { initializeApp } from "firebase/app";
import { getAuth, signInAnonymously } from "firebase/auth";
import { initializeFirestore, doc, setDoc } from "firebase/firestore";
import fs from "fs";
import path from "path";

async function seedActivities() {
  const configPath = path.join(process.cwd(), "firebase-applet-config.json");
  const config = JSON.parse(fs.readFileSync(configPath, "utf8"));

  const app = initializeApp(config);
  const auth = getAuth(app);
  const db = initializeFirestore(app, {}, config.firestoreDatabaseId);

  console.log("1. Autenticando en Firebase...");
  const cred = await signInAnonymously(auth);
  const companionUid = cred.user.uid;
  console.log("✓ Autenticado con UID:", companionUid);

  const nowIso = new Date().toISOString();

  // Actividad 1: Carlos Alpino guía a Andrés Queraltó
  const act1Id = `act_galayos_andres_${Date.now()}`;
  const act1 = {
    id: act1Id,
    userId: companionUid,
    name: "Vía Rivas-Acuña al Torreón de los Galayos (V+ / 160m)",
    title: "Vía Rivas-Acuña al Torreón de los Galayos (V+ / 160m)",
    date: "2026-09-08",
    type: "escalada_clasica",
    customType: "Escalada Clásica",
    status: "Logged",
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
    technical: {
      grade: "V+",
      sent: "A vista",
      pitches: 5,
      pitchesLed: "Andrés L1, L3, L5; Carlos L2, L4",
      style: "Clásica limpia (Friends & Fisureros)"
    },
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
    comment: "Inolvidable jornada de escalada clásica alpina en el Torreón de los Galayos compartida con Andrés Queraltó. Excelente tacto del granito y solidez en los emplazamientos.",
    comments: "Inolvidable jornada de escalada clásica alpina en el Torreón de los Galayos compartida con Andrés Queraltó.",
    isPublic: false,
    visibility: "shared",
    sharedWith: [],
    revision: 1,
    createdAt: nowIso,
    updatedAt: nowIso
  };

  // Actividad 2: Creada por Andre Queraltó (para que aparezca si se busca por andre.queralto)
  const act2Id = `act_aspe_andre_${Date.now()}`;
  const act2 = {
    id: act2Id,
    userId: companionUid,
    name: "Arista de los Murciélagos al Pico Aspe (AD+ / 450m)",
    title: "Arista de los Murciélagos al Pico Aspe (AD+ / 450m)",
    date: "2026-09-05",
    type: "alpinismo",
    customType: "Alpinismo",
    status: "Logged",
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
    userEmail: "andre.queralto@gmail.com",
    originalAuthorEmail: "andre.queralto@gmail.com",
    authorName: "Andre Queralto",
    location: {
      sector: "Pico Aspe",
      area: "Valle de Aísa",
      range: "Pirineos",
      town: "Aísa (Huesca)",
      country: "España",
      lat: 42.7621,
      lng: -0.5658,
      elevation: 2645,
      origin: "gpx"
    },
    locationOrigin: "gpx",
    hasGpx: true,
    technical: {
      grade: "AD+",
      sent: "Encadenado",
      pitches: 8,
      style: "Alpino clásico"
    },
    performance: {
      distanceKm: 12.4,
      elevationGainM: 1250,
      maxAltitudeM: 2645,
      minAltitudeM: 1400,
      movingTimeSec: 21600,
      elapsedTimeSec: 25200
    },
    distance: 12.4,
    elevationGain: 1250,
    durationMinutes: 420,
    time: "07:00:00",
    comment: "Magnífica arista pirenaica en el Pico Aspe con roca caliza de gran calidad en los resaltes.",
    comments: "Magnífica arista pirenaica en el Pico Aspe con roca caliza de gran calidad en los resaltes.",
    isPublic: false,
    visibility: "shared",
    sharedWith: [],
    revision: 1,
    createdAt: nowIso,
    updatedAt: nowIso
  };

  console.log("2. Guardando actividad 1:", act1Id);
  await setDoc(doc(db, "activities", act1Id), act1);
  console.log("✓ Actividad 1 guardada correctamente en Firestore");

  console.log("3. Guardando actividad 2:", act2Id);
  await setDoc(doc(db, "activities", act2Id), act2);
  console.log("✓ Actividad 2 guardada correctamente en Firestore");

  process.exit(0);
}

seedActivities().catch(err => {
  console.error("Error seeding activities:", err);
  process.exit(1);
});
