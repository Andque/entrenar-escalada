import { initializeApp } from "firebase/app";
import { getAuth, signInAnonymously } from "firebase/auth";
import { initializeFirestore, doc, getDoc } from "firebase/firestore";
import fs from "fs";
import path from "path";

async function checkDocs() {
  const configPath = path.join(process.cwd(), "firebase-applet-config.json");
  const firebaseConfig = JSON.parse(fs.readFileSync(configPath, "utf8"));
  const app = initializeApp(firebaseConfig);
  const auth = getAuth(app);
  const db = initializeFirestore(app, {}, firebaseConfig.firestoreDatabaseId);

  await signInAnonymously(auth);
  console.log("Logged in anonymously UID:", auth.currentUser?.uid);

  // Check the doc we created earlier: act_galayos_andres_1789028778106
  const actRef = doc(db, "activities", "act_galayos_andres_1789028778106");
  try {
    const snap = await getDoc(actRef);
    console.log("act_galayos_andres_1789028778106 exists?:", snap.exists());
    if (snap.exists()) {
      console.log("Data:", JSON.stringify(snap.data(), null, 2));
    }
  } catch (e: any) {
    console.log("getDoc failed with:", e.code, e.message);
  }

  process.exit(0);
}

checkDocs();
