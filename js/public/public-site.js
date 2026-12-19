import {
  createDocument,
  getPublicSettings,
  getPublishedDocuments,
} from "../services/firestore.service.js";
import {
  normalizeGoogleDriveImageUrl,
  normalizeSafeHttpUrl,
} from "../utils/url-validation.js";
import { normalizePortraitCrop } from "../utils/portrait-crop.js";

const APP_VERSION = "2026.12.19.1";
let page = document.body.dataset.page;
let root = document.querySelector("[data-page-content]");
let pageLoadId = 0;
let isNavigating = false;
let queuedNavigation = null;
let updateAvailable = false;
let lastVersionCheck = 0;
const routeDocumentCache = new Map();
let profile = null;
let siteSettings = {};
let projects = [];
let experience = [];
let skills = [];
let education = [];
let certifications = [];
const DEFAULT_PORTRAIT_URL =
  "https://drive.google.com/file/d/1eMznMrx6KjTtPzDStPCWWJkins2dklTp/view?usp=sharing";

function element(tag, className, text) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
}

function section(title, content, className = "content-section") {
  const wrapper = element("section", className);
  const heading = element("h2", "", title);
  wrapper.append(heading, content);
  return wrapper;
}

function textBlock(text, className = "") {
  return element("p", className, text);
}

function safeExternalLink(url, label, className = "text-link") {
  try {
    const parsed = new URL(url);
    if (
      (parsed.protocol !== "https:" && parsed.protocol !== "http:")
      || parsed.username
      || parsed.password
    ) return null;
    const link = element("a", className, label);
    link.href = parsed.href;
    link.target = "_blank";
    link.rel = "noopener noreferrer";
    return link;
  } catch {
    return null;
  }
}

function addList(parent, items, className = "check-list") {
  const list = element("ul", className);
  items.forEach((item) => list.append(element("li", "", item)));
  parent.append(list);
  return list;
}

function projectCard(project) {
  const card = element("article", "project-card card");
  const visual = element("div", `project-visual ${project.visual || "visual-sage"}`);
  visual.setAttribute("aria-hidden", "true");
  const body = element("div", "project-card-body");
  const meta = element("div", "project-meta");
  meta.append(
    element("span", "eyebrow", project.category),
    element("span", "muted", project.year),
  );
  const title = element("h3");
  const link = element("a", "", project.title);
  link.href = `./project.html?slug=${encodeURIComponent(project.slug)}`;
  title.append(link);
  body.append(meta, title, textBlock(project.summary, "muted"));
  if (project.featured) {
    const badge = element("span", "badge badge-success", "Featured");
    body.append(badge);
  }
  card.append(visual, body);
  return card;
}

function renderProjectGrid(container, list) {
  container.replaceChildren();
  list.forEach((project) => container.append(projectCard(project)));
}

function renderHome() {
  const hero = element("section", "home-hero");
  const copy = element("div", "home-hero-copy");
  copy.append(
    element("p", "eyebrow", profile.location ? `${profile.title} · ${profile.location}` : profile.title),
    element("h1", "hero-title", profile.name),
    textBlock(profile.shortBio, "hero-summary"),
  );
  const actions = element("div", "hero-actions");
  const workLink = element("a", "button", "Explore selected work");
  workLink.href = "./projects.html";
  const contactLink = element("a", "button button-secondary", "Get in touch");
  contactLink.href = "./contact.html";
  actions.append(workLink, contactLink);
  copy.append(actions);

  const portrait = element("div", "portrait-placeholder portrait-crop-frame");
  portrait.setAttribute("role", "img");
  portrait.setAttribute("aria-label", `Portrait of ${profile.name}`);
  const portraitUrl = profile.portraitUrl === undefined ? DEFAULT_PORTRAIT_URL : profile.portraitUrl;
  if (portraitUrl) {
    const portraitImage = element("img");
    const portraitCrop = normalizePortraitCrop(profile.portraitCrop);
    portraitImage.src = normalizeGoogleDriveImageUrl(portraitUrl, { allowEmpty: false });
    portraitImage.alt = "";
    portraitImage.style.objectPosition = `${portraitCrop.x}% ${portraitCrop.y}%`;
    portraitImage.style.transform = `scale(${portraitCrop.zoom})`;
    portrait.append(portraitImage);
  } else {
    const initials = profile.name
      .split(/\s+/)
      .slice(0, 2)
      .map((part) => part.charAt(0))
      .join("")
      .toUpperCase();
    portrait.append(element("span", "", initials));
  }
  hero.append(copy, portrait);
  root.append(hero);

  const featured = projects.filter((project) => project.featured);
  const featuredGrid = element("div", "card-grid project-grid");
  renderProjectGrid(featuredGrid, featured);
  const projectsSection = section("Selected work", featuredGrid);
  if (!featured.length) {
    projectsSection.append(textBlock("Published projects will appear here.", "muted"));
  }
  const moreLink = element("a", "text-link", "View all projects →");
  moreLink.href = "./projects.html";
  projectsSection.append(moreLink);
  root.append(projectsSection);

  const socialLinks = element("div", "flex flex-wrap gap-2 social-links");
  (profile.socials || []).forEach(({ label, url }) => {
    const link = safeExternalLink(url, label);
    if (link) socialLinks.append(link);
  });
  if (socialLinks.childElementCount) {
    root.append(section("Elsewhere", socialLinks));
  }

  const highlights = element("div", "experience-highlights");
  experience.slice(0, 2).forEach((item) => {
    const article = element("article", "experience-highlight card card-pad");
    article.append(
      element("p", "eyebrow", `${item.organization} · ${String(item.start || "").slice(0, 4)}`),
      element("h3", "", item.role),
      textBlock(item.description, "muted"),
    );
    highlights.append(article);
  });
  root.append(section("A little about my work", highlights));

  const skillPreview = element("div", "tag-list");
  skills.slice(0, 3).forEach((group) => {
    group.items.slice(0, 3).forEach((skill) => {
      skillPreview.append(element("span", "badge", skill));
    });
  });
  const skillsSection = section("A few things I bring", skillPreview);
  const skillsLink = element("a", "text-link", "Explore all skills →");
  skillsLink.href = "./skills.html";
  skillsSection.append(skillsLink);
  root.append(skillsSection);

  const cta = element("section", "contact-cta card card-pad");
  cta.append(
    element("p", "eyebrow", "Looking for dependable IT support?"),
    element("h2", "", "Let’s keep your technology running reliably."),
  );
  const ctaLink = element("a", "button button-accent", "Start a conversation");
  ctaLink.href = "./contact.html";
  cta.append(ctaLink);
  root.append(cta);
}

function renderAbout() {
  const intro = element("div", "about-intro");
  intro.append(
    element("p", "eyebrow", profile.title),
    element("h1", "page-title", `Hello, I’m ${profile.name}.`),
    textBlock(profile.shortBio, "lead"),
  );
  root.append(intro);

  const bio = element("div", "prose");
  (profile.biography || []).forEach((paragraph) => bio.append(textBlock(paragraph)));
  root.append(section("A considered approach", bio));

  const principles = element("div", "card-grid");
  [
    ["Keep technology dependable", "Maintain systems and devices so day-to-day work can continue reliably."],
    ["Troubleshoot methodically", "Identify symptoms, isolate causes, and apply fixes while keeping users informed."],
    ["Support people clearly", "Explain technical steps in practical language and follow through on the issue."],
  ].forEach(([title, description]) => {
    const card = element("article", "card card-pad");
    card.append(element("h3", "", title), textBlock(description, "muted"));
    principles.append(card);
  });
  root.append(section("What guides my work", principles));
}

function renderProjects() {
  const toolbar = element("div", "project-toolbar");
  const searchField = element("div", "field");
  const searchLabel = element("label", "", "Search projects");
  searchLabel.htmlFor = "project-search";
  const search = element("input", "input");
  search.id = "project-search";
  search.type = "search";
  search.placeholder = "Try a title, tool, or keyword";
  search.autocomplete = "off";
  searchField.append(searchLabel, search);

  const categoryField = element("div", "field");
  const categoryLabel = element("label", "", "Category");
  categoryLabel.htmlFor = "project-category";
  const category = element("select", "input");
  category.id = "project-category";
  const allOption = element("option", "", "All categories");
  allOption.value = "all";
  category.append(allOption);
  [...new Set(projects.map((project) => project.category))]
    .sort((a, b) => a.localeCompare(b))
    .forEach((name) => {
      const option = element("option", "", name);
      option.value = name;
      category.append(option);
    });
  categoryField.append(categoryLabel, category);

  const sortField = element("div", "field");
  const sortLabel = element("label", "", "Sort by");
  sortLabel.htmlFor = "project-sort";
  const sort = element("select", "input");
  sort.id = "project-sort";
  [
    ["featured", "Featured first"],
    ["newest", "Newest"],
    ["oldest", "Oldest"],
    ["title", "Title A–Z"],
  ].forEach(([value, label]) => {
    const option = element("option", "", label);
    option.value = value;
    sort.append(option);
  });
  sortField.append(sortLabel, sort);
  toolbar.append(searchField, categoryField, sortField);
  root.append(toolbar);

  const resultCount = element("p", "muted result-count");
  resultCount.setAttribute("aria-live", "polite");
  const results = element("div", "card-grid project-grid");
  const empty = element("div", "empty-state");
  empty.hidden = true;
  empty.append(
    element("h2", "", "No projects found"),
    textBlock("Try a different search or category."),
  );
  root.append(resultCount, results, empty);

  function update() {
    const query = search.value.trim().toLocaleLowerCase();
    const selectedCategory = category.value;
    const filtered = projects.filter((project) => {
      const searchable = [
        project.title,
        project.category,
        project.summary,
        project.year,
        ...(project.technologies || []),
      ].join(" ").toLocaleLowerCase();
      return (selectedCategory === "all" || project.category === selectedCategory)
        && (!query || searchable.includes(query));
    });

    const sorted = [...filtered];
    if (sort.value === "newest") sorted.sort((a, b) => Number(b.year) - Number(a.year));
    if (sort.value === "oldest") sorted.sort((a, b) => Number(a.year) - Number(b.year));
    if (sort.value === "title") sorted.sort((a, b) => a.title.localeCompare(b.title));
    if (sort.value === "featured") {
      sorted.sort((a, b) => Number(b.featured) - Number(a.featured) || Number(b.year) - Number(a.year));
    }

    renderProjectGrid(results, sorted);
    resultCount.textContent = `${sorted.length} ${sorted.length === 1 ? "project" : "projects"}`;
    empty.hidden = sorted.length > 0;
  }

  search.addEventListener("input", update);
  category.addEventListener("change", update);
  sort.addEventListener("change", update);
  update();
}

function renderProjectDetail() {
  const slug = new URLSearchParams(window.location.search).get("slug");
  const project = projects.find((item) => item.slug === slug);
  if (!project) {
    const empty = element("div", "empty-state");
    empty.append(
      element("h1", "", "Project not found"),
      textBlock("This project may have moved or the link may be incomplete."),
    );
    const back = element("a", "button button-secondary", "Back to projects");
    back.href = "./projects.html";
    empty.append(back);
    root.append(empty);
    return;
  }

  document.title = `${project.title} — ${siteSettings.siteTitle || profile.name}`;
  const description = document.querySelector('meta[name="description"]');
  if (description) description.content = project.summary;
  const socialTitle = document.querySelector('meta[property="og:title"]');
  if (socialTitle) socialTitle.content = document.title;
  const socialDescription = document.querySelector('meta[property="og:description"]');
  if (socialDescription) socialDescription.content = project.summary;

  const hero = element("header", "project-detail-hero");
  hero.append(
    element("p", "eyebrow", `${project.category} · ${project.year}`),
    element("h1", "page-title", project.title),
    textBlock(project.summary, "lead"),
  );
  if (project.featured) hero.append(element("span", "badge badge-success", "Featured project"));
  root.append(hero);

  const cover = element("div", `detail-cover ${project.visual || "visual-sage"}`);
  cover.setAttribute("role", "img");
  cover.setAttribute("aria-label", `${project.title} project visual`);
  root.append(cover);

  if (project.overview) root.append(section("Overview", textBlock(project.overview, "prose")));
  if (project.problem) root.append(section("The problem", textBlock(project.problem, "prose")));
  if (project.objectives?.length) {
    root.append(section("Objectives", addList(document.createElement("div"), project.objectives)));
  }
  if (project.implementation) root.append(section("Implementation", textBlock(project.implementation, "prose")));
  if (project.challenges) root.append(section("Challenges", textBlock(project.challenges, "prose")));
  if (project.outcomes) root.append(section("Outcomes", textBlock(project.outcomes, "prose")));

  const technologyTags = element("div", "tag-list");
  (project.technologies || []).forEach((technology) => {
    technologyTags.append(element("span", "badge", technology));
  });
  if (project.technologies?.length) root.append(section("Tools & disciplines", technologyTags));

  if (project.gallery?.length) {
    const gallery = element("div", "gallery-grid");
    project.gallery.forEach((item) => {
      const figure = element("figure", "gallery-item");
      const visual = element("div", `gallery-visual ${item.visual}`);
      visual.setAttribute("role", "img");
      visual.setAttribute("aria-label", item.alt);
      figure.append(visual, element("figcaption", "muted", item.alt));
      gallery.append(figure);
    });
    root.append(section("Selected views", gallery));
  }

  const links = element("div", "flex flex-wrap gap-2");
  const external = project.externalUrl && safeExternalLink(project.externalUrl, "Visit project", "button button-secondary");
  const github = project.githubUrl && safeExternalLink(project.githubUrl, "View source", "button button-secondary");
  if (external) links.append(external);
  if (github) links.append(github);
  if (external || github) root.append(section("Project links", links));

  const returnLink = element("a", "text-link", "← All projects");
  returnLink.href = "./projects.html";
  root.append(returnLink);
}

function formatMonth(value) {
  if (!value) return "";
  const [year, month] = value.split("-");
  const date = new Date(Number(year), Number(month || "1") - 1);
  return new Intl.DateTimeFormat("en", { month: "short", year: "numeric" }).format(date);
}

function renderExperience() {
  const timeline = element("div", "timeline");
  [...experience]
    .sort((a, b) => b.start.localeCompare(a.start))
    .forEach((item) => {
      const article = element("article", "timeline-item card card-pad");
      const end = item.current ? "Present" : formatMonth(item.end) || "—";
      article.append(
        element("p", "eyebrow", `${formatMonth(item.start)} — ${end}`),
        element("h2", "", item.role),
        element("p", "experience-org", `${item.organization} · ${item.location}`),
        textBlock(item.description, "muted"),
      );
      if (item.highlights?.length) addList(article, item.highlights);
      timeline.append(article);
    });
  root.append(timeline.childElementCount
    ? timeline
    : element("p", "muted empty-state", "No published experience entries yet."));
}

function renderSkills() {
  const grid = element("div", "card-grid skills-grid");
  skills.forEach((group) => {
    const card = element("article", "card card-pad skill-group");
    card.append(element("h2", "", group.category));
    const tags = element("div", "tag-list");
    (group.items || []).forEach((item) => tags.append(element("span", "badge", item)));
    card.append(tags);
    grid.append(card);
  });
  root.append(grid.childElementCount
    ? grid
    : element("p", "muted empty-state", "No published skill groups yet."));
}

function renderEducation() {
  const list = element("div", "timeline");
  education.forEach((item) => {
    const card = element("article", "timeline-item card card-pad");
    const end = item.end === undefined || item.end === null || item.end === "" ? "Present" : item.end;
    card.append(
      element("p", "eyebrow", `${item.start} — ${end}`),
      element("h2", "", item.program),
      element("p", "experience-org", `${item.institution} · ${item.location}`),
      textBlock(item.description, "muted"),
    );
    list.append(card);
  });
  root.append(list.childElementCount
    ? list
    : element("p", "muted empty-state", "No published education entries yet."));
}

function renderCertifications() {
  const list = element("div", "card-grid certification-grid");
  certifications.forEach((item) => {
    const card = element("article", "card card-pad");
    card.append(
      element("p", "eyebrow", formatMonth(item.issued)),
      element("h2", "", item.name),
      textBlock(item.issuer, "muted"),
    );
    if (item.credentialId) {
      card.append(textBlock(`Credential ID: ${item.credentialId}`, "field-help"));
    }
    const link = item.credentialUrl && safeExternalLink(item.credentialUrl, "View credential →");
    if (link) card.append(link);
    list.append(card);
  });
  root.append(list.childElementCount
    ? list
    : element("p", "muted empty-state", "No published certifications yet."));
}

function renderContact() {
  const intro = element("div", "contact-intro");
  intro.append(
    textBlock("Have a project, question, or kind thought to share? Send a note and I’ll be glad to hear from you."),
  );
  const contactEmail = siteSettings.contactEmail || profile.email;
  if (/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(contactEmail)) {
    const email = element("a", "text-link", contactEmail);
    email.href = `mailto:${encodeURIComponent(contactEmail)}`;
    intro.append(email);
  }
  root.append(intro);

  const form = document.querySelector("#contact-form");
  const status = document.querySelector("#contact-status");
  const submitButton = form.querySelector('button[type="submit"]');
  form.hidden = false;
  form.addEventListener("submit", async (event) => {
    event.preventDefault();
    if (submitButton.disabled) return;

    const data = new FormData(form);
    const name = String(data.get("name") || "").trim();
    const email = String(data.get("email") || "").trim();
    const subject = String(data.get("subject") || "").trim();
    const message = String(data.get("message") || "").trim();
    let valid = true;

    [
      ["contact-name", "name-error", name.length >= 2 && name.length <= 100, "Enter a name between 2 and 100 characters."],
      ["contact-email", "email-error", /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) && email.length <= 254, "Enter a valid email address."],
      ["contact-subject", "subject-error", subject.length >= 3 && subject.length <= 150, "Enter a subject between 3 and 150 characters."],
      ["contact-message", "message-error", message.length >= 10 && message.length <= 5000, "Enter a message between 10 and 5,000 characters."],
    ].forEach(([inputId, errorId, isValid, errorMessage]) => {
      const input = document.getElementById(inputId);
      const error = document.getElementById(errorId);
      input.setAttribute("aria-invalid", isValid ? "false" : "true");
      error.textContent = isValid ? "" : errorMessage;
      if (!isValid) valid = false;
    });

    if (!valid) {
      status.hidden = false;
      status.className = "alert alert-error";
      status.textContent = "Please correct the highlighted fields.";
      form.querySelector('[aria-invalid="true"]')?.focus();
      return;
    }

    submitButton.disabled = true;
    submitButton.setAttribute("aria-busy", "true");
    status.hidden = false;
    status.className = "alert";
    status.textContent = "Sending your message…";

    try {
      await createDocument("messages", {
        name,
        email,
        subject,
        message,
        status: "unread",
        archived: false,
      });
      form.reset();
      status.className = "alert alert-success";
      status.textContent = "Thanks — your message has been sent.";
    } catch (error) {
      console.error("Could not send contact message.", error);
      status.className = "alert alert-error";
      status.textContent = "Your message could not be sent. Please try again.";
    } finally {
      submitButton.disabled = false;
      submitButton.removeAttribute("aria-busy");
    }
  });
}

function renderPage() {
  if (!root) return;
  const renderers = {
    home: renderHome,
    about: renderAbout,
    projects: renderProjects,
    project: renderProjectDetail,
    experience: renderExperience,
    skills: renderSkills,
    education: renderEducation,
    certifications: renderCertifications,
    contact: renderContact,
  };
  (renderers[page] || renderHome)();
}

function updateSiteIdentity() {
  document.querySelectorAll(".brand").forEach((brand) => {
    const nameNode = [...brand.childNodes].find((node) => node.nodeType === Node.TEXT_NODE);
    if (nameNode) nameNode.nodeValue = profile.name;
  });
  document.querySelectorAll(".footer-inner > span").forEach((footer) => {
    const nameNodes = [...footer.childNodes].filter((node) => node.nodeType === Node.TEXT_NODE);
    if (nameNodes.length) nameNodes[nameNodes.length - 1].nodeValue = ` ${profile.name}`;
  });

  const labels = {
    home: profile.title,
    about: "About",
    projects: "Selected work",
    project: "Project",
    experience: "Experience",
    skills: "Skills",
    education: "Education",
    certifications: "Certifications",
    contact: "Contact",
  };
  document.title = `${labels[page] || "Portfolio"} — ${siteSettings.siteTitle || profile.name}`;
  const description = document.querySelector('meta[name="description"]');
  const metaDescription = siteSettings.metaDescription || profile.shortBio;
  if (description && metaDescription) description.content = metaDescription;
  const socialTitle = document.querySelector('meta[property="og:title"]');
  if (socialTitle) socialTitle.content = document.title;
  const socialDescription = document.querySelector('meta[property="og:description"]');
  if (socialDescription && metaDescription) socialDescription.content = metaDescription;

  if (siteSettings.canonicalUrl) {
    let canonical = document.querySelector('link[rel="canonical"]');
    if (!canonical) {
      canonical = document.createElement("link");
      canonical.rel = "canonical";
      document.head.append(canonical);
    }
    const canonicalBase = new URL(
      normalizeSafeHttpUrl(siteSettings.canonicalUrl, { allowEmpty: false }),
    );
    canonicalBase.search = "";
    canonicalBase.hash = "";
    if (!canonicalBase.pathname.endsWith("/")) canonicalBase.pathname += "/";
    const currentFile = window.location.pathname.split("/").pop();
    const canonicalUrl = new URL(currentFile === "index.html" ? "" : currentFile, canonicalBase);
    if (page === "project") {
      const slug = new URLSearchParams(window.location.search).get("slug");
      if (slug) canonicalUrl.searchParams.set("slug", slug);
    }
    canonical.href = canonicalUrl.href;
  }
  if (siteSettings.announcement) {
    const announcement = element("div", "alert alert-warning", siteSettings.announcement);
    announcement.setAttribute("role", "status");
    root.prepend(announcement);
  }
}

const collectionsForPage = {
  home: ["projects", "experiences", "skills"],
  about: [],
  projects: ["projects"],
  project: ["projects"],
  experience: ["experiences"],
  skills: ["skills"],
  education: ["education"],
  certifications: ["certifications"],
  contact: [],
};

async function loadPublicCollection(collectionName) {
  const result = await getPublishedDocuments(collectionName, {
    pageSize: 50,
    sortField: null,
  });
  return result.documents.sort((a, b) => (
    Number(a.sortOrder || 0) - Number(b.sortOrder || 0)
  ));
}

export async function initializePublicPage() {
  page = document.body.dataset.page;
  root = document.querySelector("[data-page-content]");
  profile = null;
  siteSettings = {};
  projects = [];
  experience = [];
  skills = [];
  education = [];
  certifications = [];
  const currentPage = page;
  const currentRoot = root;
  const requestId = ++pageLoadId;
  if (!currentRoot) return;
  currentRoot.replaceChildren(textBlock("Loading portfolio…", "muted"));
  try {
    const names = collectionsForPage[currentPage] || collectionsForPage.home;
    const [profiles, settings, ...collections] = await Promise.all([
      loadPublicCollection("profile"),
      getPublicSettings(),
      ...names.map((name) => loadPublicCollection(name)),
    ]);
    if (requestId !== pageLoadId) return;
    profile = profiles.find((item) => item.id === "primary");
    if (!profile) {
      const contactForm = document.querySelector("#contact-form");
      if (contactForm) contactForm.hidden = true;
      const empty = element("div", "empty-state");
      empty.append(
        element("h1", "", "Portfolio not published yet"),
        textBlock("The portfolio owner needs to publish a profile before this site can be viewed."),
      );
      const adminLink = element("a", "button button-secondary", "Admin sign in");
      adminLink.href = "./admin/login.html";
      empty.append(adminLink);
      currentRoot.replaceChildren(empty);
      return;
    }
    siteSettings = settings || {};

    collections.forEach((items, index) => {
      const name = names[index];
      if (name === "projects") projects = items;
      if (name === "experiences") experience = items;
      if (name === "skills") skills = items;
      if (name === "education") education = items;
      if (name === "certifications") certifications = items;
    });
    currentRoot.replaceChildren();
    updateSiteIdentity();
    renderPage();
  } catch (error) {
    if (requestId !== pageLoadId) return;
    console.error("Could not load published portfolio content.", error);
    const text = error.code === "permission-denied"
      ? "Portfolio data access is not configured. The site owner must publish the Firestore access rules."
      : "Portfolio content is temporarily unavailable. Please try again later.";
    const message = element("div", "alert alert-error", text);
    message.setAttribute("role", "alert");
    currentRoot.replaceChildren(message);
  }
}

export function initializeNavigation() {
  const toggle = document.querySelector("#nav-toggle");
  const links = document.querySelector("#site-nav");
  if (!toggle || !links) return;

  toggle.setAttribute("aria-expanded", "false");
  toggle.querySelector(".sr-only").textContent = "Open navigation";
  links.classList.remove("is-open");
  toggle.addEventListener("click", () => {
    const expanded = toggle.getAttribute("aria-expanded") === "true";
    setPublicNavigationOpen(!expanded);
  });

  links.addEventListener("click", (event) => {
    if (event.target.closest("a")) {
      setPublicNavigationOpen(false);
    }
  });
}

function setPublicNavigationOpen(isOpen) {
  const toggle = document.querySelector("#nav-toggle");
  const links = document.querySelector("#site-nav");
  if (!toggle || !links) return;
  toggle.setAttribute("aria-expanded", String(isOpen));
  toggle.querySelector(".sr-only").textContent = isOpen ? "Close navigation" : "Open navigation";
  links.classList.toggle("is-open", isOpen);
}

export function initializeFooter() {
  const year = document.querySelector("[data-current-year]");
  if (year) year.textContent = String(new Date().getFullYear());
}

function updatePageHead(nextDocument) {
  document.title = nextDocument.title;
  document.documentElement.lang = nextDocument.documentElement.lang || "en";
  [
    'meta[name="theme-color"]',
    'meta[name="description"]',
    'meta[property="og:type"]',
    'meta[property="og:title"]',
    'meta[property="og:description"]',
  ].forEach((selector) => {
    const nextMeta = nextDocument.head.querySelector(selector);
    const currentMeta = document.head.querySelector(selector);
    if (!nextMeta) {
      currentMeta?.remove();
    } else if (currentMeta) {
      currentMeta.content = nextMeta.content;
    } else {
      document.head.append(document.importNode(nextMeta, true));
    }
  });

  const nextCanonical = nextDocument.head.querySelector('link[rel="canonical"]');
  const currentCanonical = document.head.querySelector('link[rel="canonical"]');
  if (!nextCanonical) {
    currentCanonical?.remove();
  } else if (currentCanonical) {
    currentCanonical.href = nextCanonical.href;
  } else {
    document.head.append(document.importNode(nextCanonical, true));
  }
}

function showUpdateNotice() {
  const main = document.querySelector("#main-content");
  if (!main) return;
  const existingNotice = main.querySelector(".app-update-notice");
  if (!updateAvailable) {
    existingNotice?.remove();
    return;
  }
  if (existingNotice) return;
  const notice = element("div", "alert alert-warning app-update-notice");
  const message = element("span", "", "A new version is available.");
  const reload = element("button", "button button-secondary", "Reload now");
  reload.type = "button";
  reload.addEventListener("click", () => window.location.reload());
  notice.append(message, reload);
  main.prepend(notice);
}

async function checkForAppUpdate() {
  lastVersionCheck = Date.now();
  try {
    const versionUrl = new URL("./app-version.json", window.location.href);
    versionUrl.searchParams.set("check", String(lastVersionCheck));
    const response = await fetch(versionUrl, { cache: "no-store" });
    if (!response.ok) throw new Error(`Version check returned HTTP ${response.status}.`);
    const manifest = await response.json();
    if (typeof manifest.version !== "string" || !manifest.version) {
      throw new TypeError("The app version manifest is invalid.");
    }
    updateAvailable = manifest.version !== APP_VERSION;
    showUpdateNotice();
  } catch (error) {
    console.warn("Could not check for a portfolio update.", error);
  }
}

function showNavigationError(error) {
  console.error("Could not navigate to the requested page.", error);
  const main = document.querySelector("#main-content");
  if (!main) return;
  const notice = element(
    "div",
    "alert alert-error spa-navigation-error",
    "This page could not be opened right now. Please try again.",
  );
  notice.setAttribute("role", "alert");
  main.prepend(notice);
}

async function navigateTo(url, { pushHistory = true } = {}) {
  if (isNavigating) {
    queuedNavigation = { url, pushHistory };
    return;
  }
  isNavigating = true;
  const currentMain = document.querySelector("#main-content");
  if (currentMain) currentMain.setAttribute("aria-busy", "true");
  let bodyReplaced = false;

  try {
    let nextDocument = routeDocumentCache.get(url.pathname);
    if (!nextDocument) {
      const response = await fetch(url.href, {
        headers: { Accept: "text/html" },
      });
      if (!response.ok) throw new Error(`Page request returned HTTP ${response.status}.`);
      nextDocument = new DOMParser().parseFromString(await response.text(), "text/html");
    }
    const pageScript = Array.from(nextDocument.querySelectorAll('script[type="module"][src]'))
      .find((script) => new URL(script.getAttribute("src"), url).pathname.endsWith("/js/public/public-site.js"));
    if (!nextDocument.body.dataset.page || !pageScript || !nextDocument.querySelector("#main-content")) {
      throw new Error("The requested URL is not a supported public page.");
    }
    routeDocumentCache.set(url.pathname, nextDocument);

    if (pushHistory) history.pushState({}, "", url.href);
    updatePageHead(nextDocument);
    Array.from(document.body.attributes).forEach((attribute) => {
      document.body.removeAttribute(attribute.name);
    });
    Array.from(nextDocument.body.attributes).forEach((attribute) => {
      document.body.setAttribute(attribute.name, attribute.value);
    });
    const content = Array.from(nextDocument.body.childNodes)
      .filter((node) => node.nodeName !== "SCRIPT")
      .map((node) => document.importNode(node, true));
    document.body.replaceChildren(...content);
    bodyReplaced = true;

    const main = document.querySelector("#main-content");
    main.setAttribute("aria-busy", "true");
    const scriptUrl = new URL(pageScript.getAttribute("src"), url);
    const pageModule = await import(scriptUrl.href);
    pageModule.initializeNavigation();
    pageModule.initializeFooter();
    await pageModule.initializePublicPage();
    showUpdateNotice();
    main.setAttribute("aria-busy", "false");
    window.scrollTo(0, 0);

    if (url.hash) {
      let targetId = url.hash.slice(1);
      try {
        targetId = decodeURIComponent(targetId);
      } catch {
        targetId = url.hash.slice(1);
      }
      const target = document.getElementById(targetId);
      if (target) target.scrollIntoView();
    }
    main.setAttribute("tabindex", "-1");
    main.focus({ preventScroll: true });
  } catch (error) {
    if (bodyReplaced) {
      console.error("Could not initialize the requested page.", error);
      window.location.assign(url.href);
    } else {
      showNavigationError(error);
      const main = document.querySelector("#main-content");
      if (main) main.setAttribute("aria-busy", "false");
    }
  } finally {
    isNavigating = false;
    if (queuedNavigation) {
      const next = queuedNavigation;
      queuedNavigation = null;
      navigateTo(next.url, { pushHistory: next.pushHistory });
    }
  }
}

function initializeSpaNavigation() {
  document.addEventListener("click", (event) => {
    const toggle = document.querySelector("#nav-toggle");
    const links = document.querySelector("#site-nav");
    if (
      event.target instanceof Node
      && toggle?.getAttribute("aria-expanded") === "true"
      && !toggle.contains(event.target)
      && !links?.contains(event.target)
    ) {
      setPublicNavigationOpen(false);
    }

    if (!(event.target instanceof Element)) return;
    const link = event.target.closest("a[href]");
    if (
      !link
      || event.defaultPrevented
      || event.button !== 0
      || event.metaKey
      || event.ctrlKey
      || event.shiftKey
      || event.altKey
      || link.hasAttribute("download")
      || (link.target && link.target !== "_self")
    ) return;

    const url = new URL(link.href, window.location.href);
    if (
      url.origin !== window.location.origin
      || (url.protocol !== "http:" && url.protocol !== "https:")
      || url.pathname.split("/").includes("admin")
      || (url.pathname === window.location.pathname && url.search === window.location.search)
    ) return;

    event.preventDefault();
    navigateTo(url);
  });
  document.addEventListener("keydown", (event) => {
    const toggle = document.querySelector("#nav-toggle");
    if (event.key !== "Escape" || toggle?.getAttribute("aria-expanded") !== "true") return;
    setPublicNavigationOpen(false);
    toggle.focus();
  });
  const desktopQuery = window.matchMedia("(min-width: 48rem)");
  const closeOnDesktop = () => {
    if (desktopQuery.matches) setPublicNavigationOpen(false);
  };
  window.addEventListener("resize", closeOnDesktop);
  if (typeof desktopQuery.addEventListener === "function") {
    desktopQuery.addEventListener("change", closeOnDesktop);
  } else {
    desktopQuery.addListener(closeOnDesktop);
  }
  window.addEventListener("popstate", () => {
    navigateTo(new URL(window.location.href), { pushHistory: false });
  });
}

initializeNavigation();
initializeFooter();
initializeSpaNavigation();
initializePublicPage();
checkForAppUpdate();
window.setInterval(() => {
  if (Date.now() - lastVersionCheck >= 5 * 60 * 1000) checkForAppUpdate();
}, 60 * 1000);
document.addEventListener("visibilitychange", () => {
  if (document.visibilityState === "visible" && Date.now() - lastVersionCheck >= 60 * 1000) {
    checkForAppUpdate();
  }
});
