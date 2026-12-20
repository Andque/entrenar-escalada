import fs from "fs";
import path from "path";

async function testRestApi() {
  const configPath = path.join(process.cwd(), "firebase-applet-config.json");
  const config = JSON.parse(fs.readFileSync(configPath, "utf8"));
  const { projectId, firestoreDatabaseId, apiKey } = config;

  // Let's test reading public or getting a document via REST API
  const url = `https://firestore.googleapis.com/v1/projects/${projectId}/databases/${firestoreDatabaseId}/documents/activities/act_galayos_andres_1789028778106?key=${apiKey}`;
  console.log("Testing REST API URL:", url);

  const res = await fetch(url);
  console.log("Response status:", res.status);
  const text = await res.text();
  console.log("Response body:", text.substring(0, 300));
  process.exit(0);
}

testRestApi();
