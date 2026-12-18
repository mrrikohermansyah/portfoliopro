import {
  onAuthStateChanged,
  signInWithEmailAndPassword,
  signOut,
} from "https://www.gstatic.com/firebasejs/11.0.2/firebase-auth.js";
import { authorizedAdminUid } from "../firebase/firebase-config.js";
import { auth } from "../firebase/firebase-init.js";

const ADMIN_UID_PLACEHOLDER = "REPLACE_WITH_AUTHORIZED_ADMIN_UID";

export function isAdminUidConfigured() {
  return Boolean(authorizedAdminUid && authorizedAdminUid !== ADMIN_UID_PLACEHOLDER);
}

export function isAuthorizedAdmin(user) {
  return Boolean(
    user
      && isAdminUidConfigured()
      && user.uid === authorizedAdminUid,
  );
}

export async function signInAdmin(email, password) {
  const normalizedEmail = typeof email === "string" ? email.trim() : "";
  if (!normalizedEmail || typeof password !== "string" || password.length === 0) {
    throw new TypeError("Enter both an email address and password.");
  }

  const credential = await signInWithEmailAndPassword(auth, normalizedEmail, password);
  if (!isAuthorizedAdmin(credential.user)) {
    await signOut(auth);
    throw new Error(
      "This account can sign in, but is not configured as the portfolio administrator.",
    );
  }

  return credential.user;
}

export function subscribeToAuthState(callback, onError) {
  if (typeof callback !== "function") {
    throw new TypeError("An authentication state callback is required.");
  }
  return onAuthStateChanged(auth, callback, onError);
}

export function signOutAdmin() {
  return signOut(auth);
}
