import { initializeAppCheck, ReCaptchaV3Provider } from "https://www.gstatic.com/firebasejs/11.0.2/firebase-app-check.js";

export function initializeFirebaseAppCheck(app, siteKey) {
  if (!siteKey || siteKey.startsWith("YOUR_")) {
    return null;
  }

  return initializeAppCheck(app, {
    provider: new ReCaptchaV3Provider(siteKey),
    isTokenAutoRefreshEnabled: true,
  });
}
