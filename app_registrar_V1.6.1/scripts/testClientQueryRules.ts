import { initializeApp } from "firebase/app";
import { getAuth, signInAnonymously } from "firebase/auth";
import { initializeFirestore, collection, query, where, getDocs } from "firebase/firestore";
import fs from "fs";
import path from "path";

async function testQueryWithDeployedRules() {
  const configPath = path.join(process.cwd(), "firebase-applet-config.json");
  const config = JSON.parse(fs.readFileSync(configPath, "utf8"));

  const app = initializeApp(config);
  const auth = getAuth(app);
  const db = initializeFirestore(app, {}, config.firestoreDatabaseId);

  console.log("1. Signing in anonymously...");
  const cred = await signInAnonymously(auth);
  console.log("Logged in with UID:", cred.user.uid);

  console.log("2. Attempting query for partnerEmails array-contains 'andres.queralto@gmail.com' without verified email...");
  try {
    const q = query(collection(db, "activities"), where("partnerEmails", "array-contains", "andres.queralto@gmail.com"));
    const snap = await getDocs(q);
    console.log("Query returned docs count:", snap.docs.length);
  } catch (err: any) {
    console.log("Anonymous query result (expected to fail if unauthenticated or email mismatch):", err.code, err.message);
  }

  process.exit(0);
}

testQueryWithDeployedRules();
