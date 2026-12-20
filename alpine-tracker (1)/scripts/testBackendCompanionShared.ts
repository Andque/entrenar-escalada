import { initializeApp } from "firebase/app";
import { getAuth, signInAnonymously } from "firebase/auth";
import fs from "fs";
import path from "path";

async function testBackendShared() {
  try {
    const configPath = path.join(process.cwd(), "firebase-applet-config.json");
    const firebaseConfig = JSON.parse(fs.readFileSync(configPath, "utf8"));
    const app = initializeApp(firebaseConfig);
    const auth = getAuth(app);

    console.log("1. Signing in anonymously to get a valid token...");
    const cred = await signInAnonymously(auth);
    const token = await cred.user.getIdToken();
    console.log("Token obtained for UID:", cred.user.uid);

    console.log("2. Calling http://127.0.0.1:3000/api/activities/companion/shared ...");
    const resp = await fetch("http://127.0.0.1:3000/api/activities/companion/shared", {
      headers: {
        Authorization: `Bearer ${token}`
      }
    });

    console.log("Response status:", resp.status);
    const body = await resp.json();
    console.log("Response body:", JSON.stringify(body, null, 2));

    process.exit(0);
  } catch (e: any) {
    console.error("Test failed:", e);
    process.exit(1);
  }
}

testBackendShared();
