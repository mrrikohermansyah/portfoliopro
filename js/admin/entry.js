import { isAuthorizedAdmin, subscribeToAuthState } from "../services/auth.service.js";

const status = document.querySelector("#entry-status");
const loginLink = document.querySelector("#entry-login");

subscribeToAuthState(
  (user) => {
    window.location.replace(user && isAuthorizedAdmin(user) ? "./dashboard.html" : "./login.html");
  },
  (error) => {
    status.textContent = `Unable to check administrator sign-in: ${error.message}`;
    loginLink.hidden = false;
  },
);
