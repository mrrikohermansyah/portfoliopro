import { isAuthorizedAdmin, subscribeToAuthState } from "../services/auth.service.js";
import {
  deleteDocument,
  listAdminDocuments,
  subscribeToMessages,
  updateDocument,
} from "../services/firestore.service.js";
import {
  clearMessage,
  createAdminShell,
  createElement,
  showMessage,
} from "./cms-ui.js";

function messageDate(value) {
  if (value && typeof value.toMillis === "function") {
    return new Intl.DateTimeFormat(undefined, {
      dateStyle: "medium",
      timeStyle: "short",
    }).format(new Date(value.toMillis()));
  }
  const date = new Date(value);
  return Number.isNaN(date.getTime())
    ? "Unknown date"
    : new Intl.DateTimeFormat(undefined, {
      dateStyle: "medium",
      timeStyle: "short",
    }).format(date);
}

function initializeMessages({ content, notice }) {
  const heading = createElement("div", "cms-page-heading");
  const headingCopy = createElement("div");
  headingCopy.append(
    createElement("p", "eyebrow", "Content management"),
    createElement("h2", "", "Messages"),
    createElement("p", "muted", "Review and manage contact form submissions."),
  );
  heading.append(headingCopy);
  content.append(heading);

  const toolbar = createElement("div", "cms-toolbar card");
  const searchField = createElement("div", "field");
  const searchLabel = createElement("label", "", "Search this page");
  searchLabel.htmlFor = "message-search";
  const searchInput = createElement("input", "input");
  searchInput.id = "message-search";
  searchInput.type = "search";
  searchInput.placeholder = "Name, email, or subject";
  searchField.append(searchLabel, searchInput);

  const filterField = createElement("div", "field");
  const filterLabel = createElement("label", "", "Show");
  filterLabel.htmlFor = "message-filter";
  const filter = createElement("select", "input");
  filter.id = "message-filter";
  [
    ["all", "All messages"],
    ["unread", "Unread"],
    ["read", "Read"],
    ["archived", "Archived messages"],
  ].forEach(([value, label]) => {
    const option = createElement("option", "", label);
    option.value = value;
    filter.append(option);
  });
  filterField.append(
    filterLabel,
    filter,
    createElement("span", "field-help", "Archived messages are available here and can be restored. Search and filters apply to this page."),
  );
  toolbar.append(searchField, filterField);

  const count = createElement("p", "muted cms-result-count");
  const region = createElement("div", "message-inbox");
  const pagination = createElement("div", "cms-pagination");
  const previousPageButton = createElement("button", "button button-secondary", "Previous page");
  previousPageButton.type = "button";
  const pageLabel = createElement("span", "muted", "Page 1");
  const nextPageButton = createElement("button", "button button-secondary", "Next page");
  nextPageButton.type = "button";
  pagination.append(previousPageButton, pageLabel, nextPageButton);
  const dialog = createElement("dialog", "cms-preview-dialog message-dialog");
  dialog.setAttribute("aria-labelledby", "message-dialog-title");
  const dialogHeader = createElement("header", "cms-preview-header");
  const dialogTitle = createElement("h2", "", "Message");
  dialogTitle.id = "message-dialog-title";
  const closeButton = createElement("button", "icon-button", "×");
  closeButton.type = "button";
  closeButton.setAttribute("aria-label", "Close message");
  closeButton.addEventListener("click", () => dialog.close());
  dialogHeader.append(dialogTitle, closeButton);
  const detail = createElement("div", "message-detail");
  const dialogNotice = createElement("div", "alert message-dialog-notice");
  dialogNotice.hidden = true;
  const dialogFooter = createElement("footer", "message-dialog-footer");
  const previousButton = createElement("button", "button button-secondary", "Previous");
  previousButton.type = "button";
  const position = createElement("span", "muted", "");
  const nextButton = createElement("button", "button button-secondary", "Next");
  nextButton.type = "button";
  dialogFooter.append(previousButton, position, nextButton);
  dialog.append(dialogHeader, dialogNotice, detail, dialogFooter);
  content.append(toolbar, count, region, pagination);
  document.body.append(dialog);

  let documents = [];
  let loading = false;
  let selectedMessageId = null;
  let pageCursors = [null];
  let pageIndex = 0;
  let nextPageCursor = null;
  let hasMore = false;

  function visibleDocuments() {
    const query = searchInput.value.trim().toLocaleLowerCase();
    return documents.filter((message) => {
      if (filter.value === "unread" && (message.status !== "unread" || message.archived)) return false;
      if (filter.value === "read" && (message.status !== "read" || message.archived)) return false;
      if (filter.value === "archived" && !message.archived) return false;
      if (filter.value === "all" && message.archived) return false;
      if (!query) return true;
      return [message.name, message.email, message.subject, message.message]
        .some((value) => String(value || "").toLocaleLowerCase().includes(query));
    });
  }

  async function runAction(button, action) {
    button.disabled = true;
    try {
      await action();
      await loadMessages();
      dialogNotice.hidden = true;
      dialogNotice.textContent = "";
      if (dialog.open) renderDetail();
    } catch (error) {
      console.error("Could not update message.", error);
      dialogNotice.className = "alert alert-error message-dialog-notice";
      dialogNotice.textContent = `Could not update message: ${error.message}`;
      dialogNotice.hidden = false;
      button.disabled = false;
    }
  }

  function detailNavigation() {
    const visible = visibleDocuments();
    const selected = documents.find((message) => message.id === selectedMessageId);
    if (!selected) return [];
    if (!visible.some((message) => message.id === selected.id)) visible.push(selected);
    return visible.sort((a, b) => documents.indexOf(a) - documents.indexOf(b));
  }

  function renderDetail() {
    if (!dialog.open) return;
    const message = documents.find((item) => item.id === selectedMessageId);
    if (!message) {
      dialog.close();
      return;
    }

    const navigation = detailNavigation();
    const index = navigation.findIndex((item) => item.id === message.id);
    previousButton.disabled = index <= 0;
    nextButton.disabled = index < 0 || index >= navigation.length - 1;
    position.textContent = `${index + 1} of ${navigation.length}`;
    dialogTitle.textContent = message.subject || "Untitled message";
    detail.replaceChildren();

    const metadata = createElement("div", "message-detail-meta");
    const sender = createElement("section", "message-detail-sender");
    sender.append(
      createElement("h3", "", message.name || "Unknown sender"),
      createElement("p", "muted", messageDate(message.createdAt)),
    );
    const email = createElement("a", "text-link", message.email || "No email address");
    if (message.email) email.href = `mailto:${encodeURIComponent(message.email)}`;
    const state = createElement(
      "span",
      `badge ${message.status === "unread" ? "badge-warning" : "badge-success"}`,
      message.archived ? "Archived" : message.status === "unread" ? "Unread" : "Read",
    );
    metadata.append(sender, email, state);

    const fullMessage = createElement("p", "message-detail-body", message.message || "");
    const actions = createElement("div", "cms-row-actions message-detail-actions");
    const readButton = createElement(
      "button",
      "button button-secondary",
      message.status === "unread" ? "Mark as read" : "Mark as unread",
    );
    readButton.type = "button";
    readButton.addEventListener("click", () => runAction(
      readButton,
      () => updateDocument("messages", message.id, {
        status: message.status === "unread" ? "read" : "unread",
      }),
    ));
    actions.append(readButton);

    const archiveButton = createElement(
      "button",
      "button button-secondary",
      message.archived ? "Restore from archive" : "Archive",
    );
    archiveButton.type = "button";
    archiveButton.addEventListener("click", () => runAction(
      archiveButton,
      () => updateDocument("messages", message.id, {
        status: message.archived ? message.status : "read",
        archived: !message.archived,
      }),
    ));
    actions.append(archiveButton);

    const deleteButton = createElement("button", "button button-danger", "Delete");
    deleteButton.type = "button";
    deleteButton.addEventListener("click", async () => {
      if (!window.confirm(`Delete the message "${message.subject || "Untitled"}"? This cannot be undone.`)) return;
      await runAction(deleteButton, () => deleteDocument("messages", message.id));
    });
    actions.append(deleteButton);
    detail.append(metadata, fullMessage, actions);
  }

  async function markOpenedMessageRead(message) {
    if (message.status !== "unread") return;
    try {
      await updateDocument("messages", message.id, { status: "read" });
      message.status = "read";
      render();
    } catch (error) {
      console.error("Could not mark message as read.", error);
      dialogNotice.className = "alert alert-error message-dialog-notice";
      dialogNotice.textContent = `Message opened, but its read status could not be updated: ${error.message}`;
      dialogNotice.hidden = false;
    }
  }

  async function openMessage(message) {
    selectedMessageId = message.id;
    dialogNotice.hidden = true;
    dialogNotice.textContent = "";
    if (!dialog.open) dialog.showModal();
    renderDetail();
    await markOpenedMessageRead(message);
  }

  function moveMessage(direction) {
    const navigation = detailNavigation();
    const index = navigation.findIndex((message) => message.id === selectedMessageId);
    const target = navigation[index + direction];
    if (!target) return;
    selectedMessageId = target.id;
    renderDetail();
    markOpenedMessageRead(target);
  }

  previousButton.addEventListener("click", () => moveMessage(-1));
  nextButton.addEventListener("click", () => moveMessage(1));
  dialog.addEventListener("close", () => {
    selectedMessageId = null;
    dialogNotice.hidden = true;
    dialogNotice.textContent = "";
  });

  function render() {
    region.replaceChildren();
    const visible = visibleDocuments();
    count.textContent = `${visible.length} ${visible.length === 1 ? "message" : "messages"} on this page`;

    if (!visible.length) {
      region.append(
        createElement("div", "empty-state"),
      );
      const empty = region.firstElementChild;
      empty.append(
        createElement("h3", "", "No messages found"),
        createElement("p", "muted", hasMore
          ? "No matching messages on this page. Continue to the next page or adjust your search."
          : "Try another filter or search."),
      );
      return;
    }

    visible.forEach((message) => {
      const card = createElement("article", "message-card card");
      if (message.status === "unread" && !message.archived) card.classList.add("message-card-unread");

      const meta = createElement("div", "message-card-meta");
      meta.append(
        createElement("span", "eyebrow", message.status === "unread" ? "Unread" : "Read"),
        createElement("span", "muted", messageDate(message.createdAt)),
      );
      const heading = createElement("h3", "", message.subject || "Untitled message");
      const sender = createElement("p", "message-sender");
      sender.append(
        createElement("strong", "", message.name || "Unknown sender"),
        createElement("span", "muted", ` · ${message.email || "No email"}`),
      );
      const body = createElement(
        "p",
        "message-body",
        (message.message || "").length > 220
          ? `${message.message.slice(0, 220)}…`
          : message.message || "",
      );
      const actions = createElement("div", "cms-row-actions");

      const openButton = createElement("button", "button button-secondary", "Read full message");
      openButton.type = "button";
      openButton.addEventListener("click", () => openMessage(message));
      actions.append(openButton);

      card.append(meta, heading, sender, body, actions);
      region.append(card);
    });
    renderDetail();
  }

  async function loadMessages() {
    if (loading) return;
    loading = true;
    clearMessage(notice);
    previousPageButton.disabled = pageIndex === 0;
    nextPageButton.disabled = true;
    region.setAttribute("aria-busy", "true");
    region.replaceChildren(createElement("p", "muted cms-loading", "Loading messages…"));
    try {
      const result = await listAdminDocuments("messages", {
        pageSize: 20,
        cursor: pageCursors[pageIndex],
        sortField: "createdAt",
        direction: "desc",
      });
      documents = result.documents;
      nextPageCursor = result.nextCursor;
      hasMore = result.hasMore;
      pageLabel.textContent = `Page ${pageIndex + 1}`;
      nextPageButton.disabled = !hasMore;
      render();
    } catch (error) {
      hasMore = false;
      nextPageCursor = null;
      console.error("Could not load messages.", error);
      region.replaceChildren();
      showMessage(notice, `Could not load messages: ${error.message}`, "error");
      if (dialog.open) {
        dialogNotice.className = "alert alert-error message-dialog-notice";
        dialogNotice.textContent = `Could not refresh messages: ${error.message}`;
        dialogNotice.hidden = false;
      }
    } finally {
      loading = false;
      region.setAttribute("aria-busy", "false");
      previousPageButton.disabled = pageIndex === 0;
      nextPageButton.disabled = !hasMore;
    }
  }

  searchInput.addEventListener("input", render);
  filter.addEventListener("change", render);
  previousPageButton.addEventListener("click", () => {
    if (pageIndex === 0 || loading) return;
    pageIndex -= 1;
    loadMessages();
  });
  nextPageButton.addEventListener("click", () => {
    if (!hasMore || !nextPageCursor || loading) return;
    pageCursors[pageIndex + 1] = nextPageCursor;
    pageIndex += 1;
    loadMessages();
  });
  loadMessages();
  return {
    refreshFromRealtime() {
      if (pageIndex === 0 && !loading) loadMessages();
    },
  };
}

const shell = createAdminShell({ title: "Messages", activeModule: "messages" });
const loading = createElement("p", "muted cms-loading", "Checking administrator access…");
shell.content.append(loading);

let pageStarted = false;
let authorized = false;
let inbox = null;
let unsubscribeMessages = null;

function startMessageSubscription() {
  if (!authorized || !inbox || unsubscribeMessages) return;
  unsubscribeMessages = subscribeToMessages(
    () => inbox.refreshFromRealtime(),
    (error) => {
      console.error("Realtime message updates failed.", error);
      showMessage(shell.pageMessage, `Realtime message updates failed: ${error.message}`, "error");
    },
  );
}

function stopMessageSubscription() {
  if (!unsubscribeMessages) return;
  unsubscribeMessages();
  unsubscribeMessages = null;
}

window.addEventListener("pagehide", stopMessageSubscription);
window.addEventListener("pageshow", (event) => {
  if (event.persisted) startMessageSubscription();
});

subscribeToAuthState(
  (user) => {
    if (!user || !isAuthorizedAdmin(user)) {
      window.location.replace("./login.html");
      return;
    }
    authorized = true;
    shell.email.textContent = user.email || "Administrator";
    if (pageStarted) return;
    pageStarted = true;
    loading.remove();
    inbox = initializeMessages({ content: shell.content, notice: shell.pageMessage });
    startMessageSubscription();
  },
  (error) => {
    loading.textContent = `Unable to verify administrator access: ${error.message}`;
    showMessage(shell.pageMessage, `Unable to verify administrator access: ${error.message}`, "error");
  },
);
