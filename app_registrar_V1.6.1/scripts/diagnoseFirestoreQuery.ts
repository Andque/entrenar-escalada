import { initializeApp } from "firebase/app";
import { getAuth, signInAnonymously } from "firebase/auth";
import { initializeFirestore, collection, query, where, getDocs } from "firebase/firestore";
import fs from "fs";
import path from "path";

async function diagnose() {
  try {
    const configPath = path.join(process.cwd(), "firebase-applet-config.json");
    const firebaseConfig = JSON.parse(fs.readFileSync(configPath, "utf8"));
    const app = initializeApp(firebaseConfig);
    const auth = getAuth(app);
    const db = initializeFirestore(app, {}, firebaseConfig.firestoreDatabaseId);

    console.log("1. Sign in anonymously...");
    const cred = await signInAnonymously(auth);
    console.log("Logged in anonymously with UID:", cred.user.uid);
    console.log("Email:", cred.user.email);
    console.log("Email verified:", cred.user.emailVerified);

    // Let's test reading activities with query
    console.log("2. Querying activities where partnerEmails contains andres.queralto@gmail.com...");
    try {
      const q1 = query(
        collection(db, "activities"),
        where("partnerEmails", "array-contains", "andres.queralto@gmail.com")
      );
      const snap1 = await getDocs(q1);
      console.log(`Found ${snap1.size} activities for andres.queralto@gmail.com`);
      snap1.forEach(d => console.log(" - ID:", d.id, "Title:", d.data().title || d.data().name, "userId:", d.data().userId));
    } catch (e: any) {
      console.error("Query 1 failed:", e.code, e.message);
    }

    try {
      const q2 = query(
        collection(db, "activities"),
        where("partnerEmails", "array-contains", "andre.queralto@gmail.com")
      );
      const snap2 = await getDocs(q2);
      console.log(`Found ${snap2.size} activities for andre.queralto@gmail.com`);
      snap2.forEach(d => console.log(" - ID:", d.id, "Title:", d.data().title || d.data().name));
    } catch (e: any) {
      console.error("Query 2 failed:", e.code, e.message);
    }
  } catch (err: any) {
    console.error("Diagnosis error:", err);
  }
}

diagnose();
