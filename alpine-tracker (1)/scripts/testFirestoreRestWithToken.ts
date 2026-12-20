import { initializeApp } from "firebase/app";
import { getAuth, signInAnonymously } from "firebase/auth";
import fs from "fs";
import path from "path";

async function testWithToken() {
  const configPath = path.join(process.cwd(), "firebase-applet-config.json");
  const config = JSON.parse(fs.readFileSync(configPath, "utf8"));
  const { projectId, firestoreDatabaseId, apiKey } = config;

  const app = initializeApp(config);
  const auth = getAuth(app);
  const cred = await signInAnonymously(auth);
  const token = await cred.user.getIdToken();

  const url = `https://firestore.googleapis.com/v1/projects/${projectId}/databases/${firestoreDatabaseId}/documents/activities/act_galayos_andres_1789028778106?key=${apiKey}`;
  const res = await fetch(url, {
    headers: {
      Authorization: `Bearer ${token}`
    }
  });

  console.log("Response status:", res.status);
  const text = await res.text();
  console.log("Response body:", text.substring(0, 300));
  process.exit(0);
}

testWithToken();
