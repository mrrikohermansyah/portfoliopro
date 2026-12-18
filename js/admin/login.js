import {
  isAdminUidConfigured,
  isAuthorizedAdmin,
  signInAdmin,
  subscribeToAuthState,
} from "../services/auth.service.js";

const form = document.querySelector("#admin-login-form");
const emailInput = document.querySelector("#login-email");
const passwordInput = document.querySelector("#login-password");
const submitButton = document.querySelector("#login-submit");
const submitLabel = document.querySelector(".login-submit-label");
const spinner = document.querySelector(".login-spinner");
const errorBox = document.querySelector("#login-error");
const configWarning = document.querySelector("#login-config-warning");
let isSubmitting = false;

function showError(message) {
  errorBox.textContent = message;
  errorBox.hidden = false;
}

function setLoading(loading) {
  submitButton.disabled = loading;
  submitButton.setAttribute("aria-busy", String(loading));
  submitLabel.textContent = loading ? "Signing in…" : "Sign in";
  spinner.hidden = !loading;
}

if (!isAdminUidConfigured()) {
  configWarning.textContent =
    "Administrator access is not configured. Add the administrator UID to Firebase config and Firestore rules.";
  configWarning.hidden = false;
  submitButton.disabled = true;
}

subscribeToAuthState(
  (user) => {
    if (user && isAuthorizedAdmin(user)) {
      window.location.replace("./dashboard.html");
    }
  },
  (error) => {
    showError(`Unable to check sign-in status: ${error.message}`);
  },
);

form.addEventListener("submit", async (event) => {
  event.preventDefault();
  if (isSubmitting) return;
  errorBox.hidden = true;

  if (!form.reportValidity()) return;

  isSubmitting = true;
  setLoading(true);
  try {
    await signInAdmin(emailInput.value, passwordInput.value);
    window.location.replace("./dashboard.html");
  } catch (error) {
    console.error("Administrator sign-in failed.", error);
    showError(error.message || "Sign-in failed. Check your account and try again.");
  } finally {
    isSubmitting = false;
    setLoading(false);
  }
});
