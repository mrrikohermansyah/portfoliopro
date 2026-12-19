import { initializeAdminDrawer } from "../components/admin-shell.js";
import {
  getCollectionCount,
  listAdminDocuments,
  subscribeToUnreadMessageCount,
} from "../services/firestore.service.js";
import {
  isAuthorizedAdmin,
  signOutAdmin,
  subscribeToAuthState,
} from "../services/auth.service.js";
import { firebaseConfig } from "../firebase/firebase-config.js";

const accountEmail = document.querySelector("#admin-account-email");
const dashboardError = document.querySelector("#dashboard-error");
const retryButton = document.querySelector("#dashboard-retry");
const statsSection = document.querySelector("#overview-stats");
const activityPanel = document.querySelector("#activity-panel");
const activityList = document.querySelector("#activity-list");
const signOutButton = document.querySelector("#admin-sign-out");

initializeAdminDrawer({
  menuButton: document.querySelector("#admin-menu-button"),
  closeButton: document.querySelector("#sidebar-close"),
  sidebar: document.querySelector("#admin-sidebar"),
  backdrop: document.querySelector("#drawer-backdrop"),
});

function showDashboardError(error) {
  console.error("Dashboard overview failed to load.", error);
  dashboardError.textContent = error.code === "permission-denied"
    ? `Firestore denied dashboard access. Publish the current firestore.rules to Firebase project ${firebaseConfig.projectId}, verify this signed-in account is the configured administrator, then reload.`
    : `Could not load the dashboard overview: ${error.message}. Check Firestore setup and deployed rules.`;
  dashboardError.hidden = false;
  retryButton.hidden = false;
  statsSection.setAttribute("aria-busy", "false");
  activityPanel.setAttribute("aria-busy", "false");
}

function formatActivityDate(value) {
  const date = value && typeof value.toDate === "function"
    ? value.toDate()
    : new Date(value);
  if (Number.isNaN(date.getTime())) return "Date unavailable";
  return new Intl.DateTimeFormat(undefined, {
    dateStyle: "medium",
    timeStyle: "short",
  }).format(date);
}

function renderActivity(documents) {
  activityList.replaceChildren();
  if (!documents.length) {
    const empty = document.createElement("div");
    empty.className = "empty-state activity-empty";
    const heading = document.createElement("h3");
    heading.textContent = "Nothing here yet";
    const message = document.createElement("p");
    message.className = "muted";
    message.textContent = "Your recent portfolio changes will appear here.";
    empty.append(heading, message);
    activityList.append(empty);
    return;
  }

  documents.forEach((item) => {
    const row = document.createElement("article");
    row.className = "activity-item";
    const detail = document.createElement("p");
    const action = typeof item.action === "string" ? item.action : "Updated portfolio content";
    const target = typeof item.targetTitle === "string"
      ? item.targetTitle
      : typeof item.collection === "string"
        ? item.collection
        : "portfolio";
    detail.textContent = `${action}: ${target}`;
    const date = document.createElement("p");
    date.className = "activity-time";
    date.textContent = formatActivityDate(item.createdAt);
    row.append(detail, date);
    activityList.append(row);
  });
}

async function loadOverview() {
  dashboardError.hidden = true;
  retryButton.hidden = true;
  statsSection.setAttribute("aria-busy", "true");
  activityPanel.setAttribute("aria-busy", "true");
  activityList.replaceChildren();
  const loading = document.createElement("p");
  loading.className = "muted";
  loading.textContent = "Loading activity…";
  activityList.append(loading);

  try {
    const [projects, experiences, skills, certifications, messages, activity] = await Promise.all([
      getCollectionCount("projects"),
      getCollectionCount("experiences"),
      getCollectionCount("skills"),
      getCollectionCount("certifications"),
      getCollectionCount("messages", [{ field: "status", value: "unread" }]),
      listAdminDocuments("admin_activity", {
        pageSize: 5,
        sortField: "createdAt",
        direction: "desc",
      }),
    ]);

    document.querySelector('[data-stat="projects"]').textContent = String(projects);
    document.querySelector('[data-stat="experiences"]').textContent = String(experiences);
    document.querySelector('[data-stat="skills"]').textContent = String(skills);
    document.querySelector('[data-stat="certifications"]').textContent = String(certifications);
    document.querySelector('[data-stat="messages"]').textContent = String(messages);
    renderActivity(activity.documents);
    statsSection.setAttribute("aria-busy", "false");
    activityPanel.setAttribute("aria-busy", "false");
  } catch (error) {
    showDashboardError(error);
  }
}

let authorized = false;
let unsubscribeUnreadMessages = null;

function startUnreadMessageSubscription() {
  if (!authorized || unsubscribeUnreadMessages) return;
  unsubscribeUnreadMessages = subscribeToUnreadMessageCount(
    (count) => {
      document.querySelector('[data-stat="messages"]').textContent = String(count);
    },
    (error) => {
      console.error("Realtime unread-message updates failed.", error);
      unsubscribeUnreadMessages = null;
      showDashboardError(error);
    },
  );
}

function stopUnreadMessageSubscription() {
  if (!unsubscribeUnreadMessages) return;
  unsubscribeUnreadMessages();
  unsubscribeUnreadMessages = null;
}

window.addEventListener("pagehide", stopUnreadMessageSubscription);
window.addEventListener("pageshow", (event) => {
  if (event.persisted) startUnreadMessageSubscription();
});

subscribeToAuthState(
  (user) => {
    if (!user || !isAuthorizedAdmin(user)) {
      window.location.replace("./login.html");
      return;
    }
    authorized = true;
    accountEmail.textContent = user.email || "Administrator";
    loadOverview();
    startUnreadMessageSubscription();
  },
  (error) => {
    showDashboardError(error);
  },
);

retryButton.addEventListener("click", () => {
  loadOverview();
  startUnreadMessageSubscription();
});
signOutButton.addEventListener("click", async () => {
  signOutButton.disabled = true;
  try {
    await signOutAdmin();
    window.location.replace("./login.html");
  } catch (error) {
    console.error("Administrator sign-out failed.", error);
    showDashboardError(error);
    signOutButton.disabled = false;
  }
});
