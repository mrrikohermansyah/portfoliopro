import { cmsModules, singletonModules } from "./cms-config.js";
import { initializeCmsForm } from "./cms-form.js";
import { initializeCmsList } from "./cms-list.js";
import {
  clearMessage,
  createAdminShell,
  createElement,
  showMessage,
} from "./cms-ui.js";
import { isAuthorizedAdmin, subscribeToAuthState } from "../services/auth.service.js";

const moduleKey = document.body.dataset.adminModule;
const pageView = document.body.dataset.adminView;
const module = cmsModules[moduleKey] || singletonModules[moduleKey];
const isSingleton = Boolean(singletonModules[moduleKey]);
const title = isSingleton
  ? module?.title
  : pageView === "form"
    ? `${module?.singular || "Content"} editor`
    : module?.title;

if (!module || !title) {
  throw new Error("This CMS page is not configured.");
}

document.title = `${title} — Portfolio Admin`;
const shell = createAdminShell({ title, activeModule: moduleKey });
const loading = createElement("p", "muted cms-loading", "Checking administrator access…");
shell.content.append(loading);

async function initializePage() {
  loading.remove();
  if (isSingleton) {
    await initializeCmsForm({
      module,
      content: shell.content,
      notice: shell.pageMessage,
      singleton: true,
    });
    return;
  }

  if (pageView === "list") {
    initializeCmsList({
      module,
      content: shell.content,
      notice: shell.pageMessage,
    });
    const noticeText = new URLSearchParams(window.location.search).get("notice");
    if (noticeText === "Entry deleted.") {
      showMessage(shell.pageMessage, noticeText);
    } else if (noticeText === "Entry deleted, but activity could not be recorded.") {
      showMessage(shell.pageMessage, noticeText, "warning");
    }
    return;
  }

  if (pageView === "form") {
    await initializeCmsForm({
      module,
      content: shell.content,
      notice: shell.pageMessage,
    });
    return;
  }

  throw new Error("Unsupported CMS page.");
}

let pageStarted = false;
subscribeToAuthState(
  (user) => {
    if (!user || !isAuthorizedAdmin(user)) {
      window.location.replace("./login.html");
      return;
    }

    shell.email.textContent = user.email || "Administrator";
    if (pageStarted) return;
    pageStarted = true;
    initializePage().catch((error) => {
      console.error("Could not initialize CMS page.", error);
      clearMessage(shell.pageMessage);
      showMessage(shell.pageMessage, `Could not open this CMS page: ${error.message}`, "error");
    });
  },
  (error) => {
    loading.textContent = `Unable to verify administrator access: ${error.message}`;
    showMessage(shell.pageMessage, `Unable to verify administrator access: ${error.message}`, "error");
  },
);
