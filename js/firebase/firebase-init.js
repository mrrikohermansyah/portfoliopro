import { initializeApp } from "https://www.gstatic.com/firebasejs/11.0.2/firebase-app.js";
import { getAuth } from "https://www.gstatic.com/firebasejs/11.0.2/firebase-auth.js";
import { getFirestore } from "https://www.gstatic.com/firebasejs/11.0.2/firebase-firestore.js";
import { getStorage } from "https://www.gstatic.com/firebasejs/11.0.2/firebase-storage.js";
import { firebaseAppCheck, firebaseCapabilities, firebaseConfig } from "./firebase-config.js";
import { initializeFirebaseAppCheck } from "./app-check.js";

export const app = initializeApp(firebaseConfig);
export const appCheck = initializeFirebaseAppCheck(app, firebaseAppCheck.reCaptchaV3SiteKey);
export const auth = getAuth(app);
export const firestore = getFirestore(app);
export const storage = firebaseCapabilities.cloudStorageEnabled ? getStorage(app) : null;
