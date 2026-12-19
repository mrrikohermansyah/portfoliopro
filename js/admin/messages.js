import { isAuthorizedAdmin, subscribeToAuthState } from "../services/auth.service.js";
import {
  deleteDocument,
  listAdminDocuments,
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
  heading.append(
    createElement("div", "", ""),
  );
  const headingCopy = heading.firstElementChild;
  headingCopy.append(
    createElement("p", "eyebrow", "Content management"),
    createElement("h2", "", "Messages"),
    createElement("p", "muted", "Review and manage contact form submissions."),
  );
  content.append(heading);

  const toolbar = createElement("div", "cms-toolbar card");
  const searchField = createElement("div", "field");
  const searchLabel = createElement("label", "", "Search messages");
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
    ["archived", "Archived"],
  ].forEach(([value, label]) => {
    const option = createElement("option", "", label);
    option.value = value;
    filter.append(option);
  });
  filterField.append(filterLabel, filter);
  toolbar.append(searchField, filterField);

  const count = createElement("p", "muted cms-result-count");
  const region = createElement("div", "message-inbox");
  content.append(toolbar, count, region);

  let documents = [];
  let loading = false;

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

  async function runAction(button, action, message) {
    button.disabled = true;
    try {
      await action();
      await loadMessages();
    } catch (error) {
      console.error("Could not update message.", error);
      showMessage(notice, `Could not update message: ${error.message}`, "error");
      button.disabled = false;
    }
  }

  function render() {
    region.replaceChildren();
    const visible = visibleDocuments();
    count.textContent = `${visible.length} ${visible.length === 1 ? "message" : "messages"}`;

    if (!visible.length) {
      region.append(
        createElement("div", "empty-state"),
      );
      const empty = region.firstElementChild;
      empty.append(
        createElement("h3", "", "No messages found"),
        createElement("p", "muted", "Try another filter or search."),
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
        createElement("span", "muted", ` <${message.email || "No email"}>`),
      );
      const body = createElement("p", "message-body", message.message || "");
      const actions = createElement("div", "cms-row-actions");

      if (message.status !== "read") {
        const markRead = createElement("button", "button button-secondary", "Mark read");
        markRead.type = "button";
        markRead.addEventListener("click", () => runAction(
          markRead,
          () => updateDocument("messages", message.id, { status: "read" }),
          message,
        ));
        actions.append(markRead);
      }

      if (!message.archived) {
        const archive = createElement("button", "button button-secondary", "Archive");
        archive.type = "button";
        archive.addEventListener("click", () => runAction(
          archive,
          () => updateDocument("messages", message.id, { status: "read", archived: true }),
          message,
        ));
        actions.append(archive);
      } else {
        const restore = createElement("button", "button button-secondary", "Restore");
        restore.type = "button";
        restore.addEventListener("click", () => runAction(
          restore,
          () => updateDocument("messages", message.id, { archived: false }),
          message,
        ));
        actions.append(restore);
      }

      const remove = createElement("button", "button button-danger", "Delete");
      remove.type = "button";
      remove.addEventListener("click", async () => {
        if (!window.confirm(`Delete the message "${message.subject || "Untitled"}"? This cannot be undone.`)) return;
        await runAction(remove, () => deleteDocument("messages", message.id), message);
      });
      actions.append(remove);

      card.append(meta, heading, sender, body, actions);
      region.append(card);
    });
  }

  async function loadMessages() {
    if (loading) return;
    loading = true;
    clearMessage(notice);
    region.setAttribute("aria-busy", "true");
    region.replaceChildren(createElement("p", "muted cms-loading", "Loading messages…"));
    try {
      const result = await listAdminDocuments("messages", {
        pageSize: 50,
        sortField: "createdAt",
        direction: "desc",
      });
      documents = result.documents;
      render();
    } catch (error) {
      console.error("Could not load messages.", error);
      region.replaceChildren();
      showMessage(notice, `Could not load messages: ${error.message}`, "error");
    } finally {
      loading = false;
      region.setAttribute("aria-busy", "false");
    }
  }

  searchInput.addEventListener("input", render);
  filter.addEventListener("change", render);
  loadMessages();
}

const shell = createAdminShell({ title: "Messages", activeModule: "messages" });
const loading = createElement("p", "muted cms-loading", "Checking administrator access…");
shell.content.append(loading);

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
    loading.remove();
    initializeMessages({ content: shell.content, notice: shell.pageMessage });
  },
  (error) => {
    loading.textContent = `Unable to verify administrator access: ${error.message}`;
    showMessage(shell.pageMessage, `Unable to verify administrator access: ${error.message}`, "error");
  },
);
