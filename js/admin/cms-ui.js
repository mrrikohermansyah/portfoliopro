import { initializeAdminDrawer } from "../components/admin-shell.js";
import { signOutAdmin } from "../services/auth.service.js";

export function createElement(tag, className = "", text = "") {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== "") node.textContent = text;
  return node;
}

function createNavLink(label, href, active) {
  const link = createElement("a", "", label);
  link.href = href;
  if (active) link.setAttribute("aria-current", "page");
  return link;
}

export function createAdminShell({ title, activeModule }) {
  const root = document.querySelector("#admin-app");
  root.replaceChildren();
  document.body.classList.add("admin-page");

  const shell = createElement("div", "admin-shell");
  const sidebar = createElement("aside", "admin-sidebar");
  sidebar.id = "admin-sidebar";
  sidebar.setAttribute("aria-label", "Administrator navigation");

  const sidebarHeader = createElement("div", "admin-sidebar-header");
  const brand = createElement("a", "brand", "Riko Hermansyah");
  brand.href = "./dashboard.html";
  const closeButton = createElement("button", "icon-button", "×");
  closeButton.id = "sidebar-close";
  closeButton.type = "button";
  closeButton.setAttribute("aria-label", "Close navigation");
  sidebarHeader.append(brand, closeButton);

  const nav = createElement("nav", "admin-nav");
  nav.setAttribute("aria-label", "Admin pages");
  nav.append(createElement("p", "admin-nav-label", "Workspace"));
  nav.append(createNavLink("Overview", "./dashboard.html", activeModule === "overview"));
  nav.append(createElement("p", "admin-nav-label", "Content"));

  [
    ["Projects", "projects", "./projects.html"],
    ["Experience", "experiences", "./experience.html"],
    ["Skills", "skills", "./skills.html"],
    ["Education", "education", "./education.html"],
    ["Certifications", "certifications", "./certifications.html"],
  ].forEach(([label, module, href]) => {
    nav.append(createNavLink(label, href, activeModule === module));
  });
  nav.append(createNavLink("Messages", "./messages.html", activeModule === "messages"));
  nav.append(createElement("p", "admin-nav-label", "Portfolio"));
  nav.append(createNavLink("Profile", "./profile.html", activeModule === "profile"));
  nav.append(createNavLink("Settings", "./settings.html", activeModule === "settings"));

  const sidebarFooter = createElement("div", "admin-sidebar-footer");
  const portfolioLink = createElement("a", "admin-portfolio-link", "View portfolio ↗");
  portfolioLink.href = "../";
  sidebarFooter.append(portfolioLink);
  sidebar.append(sidebarHeader, nav, sidebarFooter);

  const backdrop = createElement("button", "drawer-backdrop");
  backdrop.id = "drawer-backdrop";
  backdrop.type = "button";
  backdrop.hidden = true;
  backdrop.setAttribute("aria-label", "Close navigation");

  const mainColumn = createElement("div", "admin-main");
  const topbar = createElement("header", "admin-topbar");
  const topbarStart = createElement("div", "admin-topbar-start");
  const menuButton = createElement("button", "button button-secondary admin-menu-button");
  menuButton.id = "admin-menu-button";
  menuButton.type = "button";
  menuButton.setAttribute("aria-expanded", "false");
  menuButton.setAttribute("aria-controls", "admin-sidebar");
  menuButton.setAttribute("aria-label", "Open navigation");
  const menuIcon = createElement("span", "menu-icon");
  menuIcon.setAttribute("aria-hidden", "true");
  menuIcon.append(createElement("span"), createElement("span"), createElement("span"));
  const menuLabel = createElement("span", "sr-only", "Open navigation");
  menuButton.append(menuIcon, menuLabel);
  const heading = createElement("div");
  heading.append(
    createElement("p", "eyebrow admin-breadcrumb", "Portfolio CMS"),
    createElement("h1", "admin-page-title", title),
  );
  topbarStart.append(menuButton, heading);

  const account = createElement("div", "admin-account");
  const email = createElement("span", "admin-account-email");
  email.id = "admin-account-email";
  const signOutButton = createElement("button", "button button-secondary", "Sign out");
  signOutButton.type = "button";
  account.append(email, signOutButton);
  topbar.append(topbarStart, account);

  const content = createElement("main", "admin-content");
  content.id = "admin-main";
  content.tabIndex = -1;
  mainColumn.append(topbar, content);
  shell.append(sidebar, backdrop, mainColumn);
  root.append(shell);

  const pageMessage = createElement("div", "admin-page-message");
  pageMessage.hidden = true;
  pageMessage.setAttribute("role", "status");
  pageMessage.setAttribute("aria-live", "polite");
  content.prepend(pageMessage);

  initializeAdminDrawer({
    menuButton,
    closeButton,
    sidebar,
    backdrop,
  });

  signOutButton.addEventListener("click", async () => {
    signOutButton.disabled = true;
    try {
      await signOutAdmin();
      window.location.replace("./login.html");
    } catch (error) {
      console.error("Administrator sign-out failed.", error);
      showMessage(pageMessage, error.message, "error");
      signOutButton.disabled = false;
    }
  });

  return { content, email, pageMessage };
}

export function showMessage(container, message, kind = "success") {
  container.className = `admin-page-message alert ${kind === "error" ? "alert-error" : kind === "warning" ? "alert-warning" : "alert-success"}`;
  container.textContent = message;
  container.hidden = false;
}

export function clearMessage(container) {
  container.textContent = "";
  container.hidden = true;
}

export function makeSafeLink(href, label) {
  const link = createElement("a", "text-link", label);
  link.href = href;
  return link;
}
