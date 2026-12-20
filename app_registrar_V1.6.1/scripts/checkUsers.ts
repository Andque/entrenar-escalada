import { initializeApp } from "firebase/app";
import { getAuth, signInAnonymously } from "firebase/auth";
import fs from "fs";
import path from "path";

async function checkUsers() {
  const configPath = path.join(process.cwd(), "firebase-applet-config.json");
  const firebaseConfig = JSON.parse(fs.readFileSync(configPath, "utf8"));
  const app = initializeApp(firebaseConfig);
  const auth = getAuth(app);

  await signInAnonymously(auth);

  // Read public settings if any, or check what settings exist
  console.log("Current user UID:", auth.currentUser?.uid);
  process.exit(0);
}

checkUsers();
