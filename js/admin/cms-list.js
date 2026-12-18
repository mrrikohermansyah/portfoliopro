import {
  createDocument,
  deleteDocument,
  listAdminDocuments,
  updateDocument,
} from "../services/firestore.service.js";
import {
  clearMessage,
  createElement,
  makeSafeLink,
  showMessage,
} from "./cms-ui.js";

const PAGE_SIZE = 20;

function valueFor(document, field) {
  const value = document[field.key];
  if (field.kind === "status") {
    const badge = createElement("span", `badge ${value === "published" ? "badge-success" : "badge-warning"}`, value || "draft");
    return badge;
  }
  if (field.kind === "array-count") {
    return createElement("span", "", String(Array.isArray(value) ? value.length : 0));
  }
  if (field.kind === "end-date" && document.current) {
    return createElement("span", "", "Present");
  }
  if (field.kind === "month" && value) {
    const [year, month] = String(value).split("-");
    const date = new Date(Number(year), Number(month || "1") - 1);
    return createElement("span", "", new Intl.DateTimeFormat(undefined, {
      month: "short",
      year: "numeric",
    }).format(date));
  }
  if (Array.isArray(value)) return createElement("span", "", value.join(", "));
  if (value === true) return createElement("span", "", "Yes");
  if (value === false) return createElement("span", "", "No");
  return createElement("span", "", value === undefined || value === null || value === "" ? "—" : String(value));
}

function searchableText(document, fields) {
  return fields
    .map((field) => {
      const value = document[field];
      return Array.isArray(value) ? value.join(" ") : value || "";
    })
    .join(" ")
    .toLocaleLowerCase();
}

function modifiedAt(document) {
  const value = document.updatedAt;
  if (value && typeof value.toMillis === "function") return value.toMillis();
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? 0 : date.getTime();
}

function createPreviewDialog(module) {
  const dialog = createElement("dialog", "cms-preview-dialog");
  dialog.setAttribute("aria-labelledby", "cms-preview-title");
  const header = createElement("header", "cms-preview-header");
  const heading = createElement("h2", "", "Preview");
  heading.id = "cms-preview-title";
  const close = createElement("button", "icon-button", "×");
  close.type = "button";
  close.setAttribute("aria-label", "Close preview");
  close.addEventListener("click", () => dialog.close());
  header.append(heading, close);
  const body = createElement("div", "cms-preview-body");
  dialog.append(header, body);
  document.body.append(dialog);

  function show(document) {
    body.replaceChildren();
    const titleField = module.columns[0].key;
    body.append(createElement("p", "eyebrow", module.singular));
    body.append(createElement("h3", "", String(document[titleField] || "Untitled")));
    module.fields.forEach((field) => {
      const value = document[field.key];
      if (value === undefined || value === null || value === "") return;
      const group = createElement("div", "cms-preview-field");
      group.append(createElement("h4", "", field.label));
      const rendered = Array.isArray(value) ? value.join("\n") : String(value);
      group.append(createElement("p", "", rendered));
      body.append(group);
    });
    dialog.showModal();
  }

  return show;
}

export function initializeCmsList({ module, content, notice }) {
  const pageHeader = createElement("div", "cms-page-heading");
  const headingGroup = createElement("div");
  headingGroup.append(
    createElement("p", "eyebrow", "Content management"),
    createElement("h2", "", module.title),
    createElement("p", "muted", `Create, organize, preview, and publish ${module.title.toLocaleLowerCase()}.`),
  );
  const createLink = makeSafeLink(`./${module.formPage}`, `Add ${module.singular.toLocaleLowerCase()}`);
  createLink.className = "button button-accent";
  pageHeader.append(headingGroup, createLink);

  const toolbar = createElement("div", "cms-toolbar card");
  const searchField = createElement("div", "field");
  const searchLabel = createElement("label", "", "Search this page");
  searchLabel.htmlFor = "cms-search";
  const searchInput = createElement("input", "input");
  searchInput.id = "cms-search";
  searchInput.type = "search";
  searchInput.autocomplete = "off";
  searchInput.placeholder = `Search ${module.title.toLocaleLowerCase()}`;
  searchField.append(searchLabel, searchInput);

  const statusField = createElement("div", "field");
  const statusLabel = createElement("label", "", "Visibility");
  statusLabel.htmlFor = "cms-status-filter";
  const statusFilter = createElement("select", "input");
  statusFilter.id = "cms-status-filter";
  [
    ["all", "All statuses"],
    ["published", "Published"],
    ["draft", "Draft"],
  ].forEach(([value, label]) => {
    const option = createElement("option", "", label);
    option.value = value;
    statusFilter.append(option);
  });
  statusField.append(statusLabel, statusFilter);

  const sortField = createElement("div", "field");
  const sortLabel = createElement("label", "", "Sort this page");
  sortLabel.htmlFor = "cms-sort";
  const sortSelect = createElement("select", "input");
  sortSelect.id = "cms-sort";
  [
    ["newest", "Recently updated"],
    ["oldest", "Least recently updated"],
    ["title", "Title A–Z"],
  ].forEach(([value, label]) => {
    const option = createElement("option", "", label);
    option.value = value;
    sortSelect.append(option);
  });
  sortField.append(sortLabel, sortSelect);
  toolbar.append(searchField, statusField, sortField);

  const resultCount = createElement("p", "muted cms-result-count");
  resultCount.setAttribute("aria-live", "polite");
  const tableRegion = createElement("div", "cms-table-region");
  tableRegion.setAttribute("aria-busy", "true");
  const pagination = createElement("div", "cms-pagination");
  const previousButton = createElement("button", "button button-secondary", "Previous");
  previousButton.type = "button";
  const pageLabel = createElement("span", "muted", "Page 1");
  const nextButton = createElement("button", "button button-secondary", "Next");
  nextButton.type = "button";
  pagination.append(previousButton, pageLabel, nextButton);

  const preview = createPreviewDialog(module);
  content.append(pageHeader, toolbar, resultCount, tableRegion, pagination);

  let pageCursors = [null];
  let pageIndex = 0;
  let hasMore = false;
  let currentDocuments = [];
  let nextPageCursor = null;
  let isLoading = false;

  function visibleDocuments() {
    const queryText = searchInput.value.trim().toLocaleLowerCase();
    let documents = currentDocuments.filter((document) => (
      !queryText || searchableText(document, module.searchFields).includes(queryText)
    ));

    if (sortSelect.value === "title") {
      const titleField = module.columns[0].key;
      documents = [...documents].sort((a, b) => (
        String(a[titleField] || "").localeCompare(String(b[titleField] || ""))
      ));
    } else if (sortSelect.value === "oldest") {
      documents = [...documents].sort((a, b) => modifiedAt(a) - modifiedAt(b));
    } else {
      documents = [...documents].sort((a, b) => modifiedAt(b) - modifiedAt(a));
    }
    return documents;
  }

  async function addActivity(action, document) {
    await createDocument("admin_activity", {
      action,
      collection: module.collection,
      targetTitle: String(document[module.columns[0].key] || module.singular),
    });
  }

  function renderTable() {
    tableRegion.replaceChildren();
    const documents = visibleDocuments();
    resultCount.textContent = `${documents.length} ${documents.length === 1 ? "entry" : "entries"} on this page`;

    if (documents.length === 0) {
      const empty = createElement("div", "empty-state");
      empty.append(
        createElement("h3", "", currentDocuments.length ? "No matching entries" : `No ${module.title.toLocaleLowerCase()} yet`),
        createElement("p", "muted", currentDocuments.length
          ? "Try another search or visibility filter."
          : `Add your first ${module.singular.toLocaleLowerCase()} to get started.`),
      );
      tableRegion.append(empty);
      return;
    }

    const wrapper = createElement("div", "table-wrap");
    const table = createElement("table", "data-table");
    const head = createElement("thead");
    const headerRow = createElement("tr");
    module.columns.forEach((column) => headerRow.append(createElement("th", "", column.label)));
    headerRow.append(createElement("th", "", "Actions"));
    head.append(headerRow);
    const body = createElement("tbody");

    documents.forEach((document) => {
      const row = createElement("tr");
      module.columns.forEach((column) => {
        const cell = createElement("td");
        cell.dataset.label = column.label;
        cell.append(valueFor(document, column));
        row.append(cell);
      });

      const actions = createElement("td", "cms-row-actions");
      actions.dataset.label = "Actions";
      const edit = makeSafeLink(`./${module.formPage}?id=${encodeURIComponent(document.id)}`, "Edit");
      edit.className = "button button-secondary";
      const previewButton = createElement("button", "button button-secondary", "Preview");
      previewButton.type = "button";
      previewButton.addEventListener("click", () => preview(document));
      const publishButton = createElement(
        "button",
        "button button-secondary",
        document.status === "published" ? "Unpublish" : "Publish",
      );
      publishButton.type = "button";
      publishButton.addEventListener("click", async () => {
        publishButton.disabled = true;
        try {
          const nextStatus = document.status === "published" ? "draft" : "published";
          await updateDocument(module.collection, document.id, { status: nextStatus });
          let activityFailed = false;
          try {
            await addActivity(nextStatus === "published" ? "Published" : "Moved to draft", document);
          } catch (activityError) {
            console.error("Could not record CMS activity.", activityError);
            activityFailed = true;
          }
          await loadPage();
          showMessage(
            notice,
            activityFailed
              ? `${module.singular} visibility updated, but its activity could not be recorded.`
              : `${module.singular} visibility updated.`,
            activityFailed ? "warning" : "success",
          );
        } catch (error) {
          console.error("Could not update content visibility.", error);
          showMessage(notice, `Could not update visibility: ${error.message}`, "error");
          publishButton.disabled = false;
        }
      });
      const deleteButton = createElement("button", "button button-danger", "Delete");
      deleteButton.type = "button";
      deleteButton.addEventListener("click", async () => {
        const title = String(document[columnKey()] || module.singular);
        if (!window.confirm(`Delete "${title}"? This cannot be undone.`)) return;
        deleteButton.disabled = true;
        try {
          await deleteDocument(module.collection, document.id);
          let activityFailed = false;
          try {
            await addActivity("Deleted", document);
          } catch (activityError) {
            console.error("Could not record CMS activity.", activityError);
            activityFailed = true;
          }
          await loadPage();
          showMessage(
            notice,
            activityFailed
              ? `${module.singular} deleted, but its activity could not be recorded.`
              : `${module.singular} deleted.`,
            activityFailed ? "warning" : "success",
          );
        } catch (error) {
          console.error("Could not delete content.", error);
          showMessage(notice, `Could not delete this entry: ${error.message}`, "error");
          deleteButton.disabled = false;
        }
      });
      actions.append(edit, previewButton, publishButton, deleteButton);
      row.append(actions);
      body.append(row);
    });

    table.append(head, body);
    wrapper.append(table);
    tableRegion.append(wrapper);
  }

  function columnKey() {
    return module.columns[0].key;
  }

  async function loadPage() {
    if (isLoading) return;
    isLoading = true;
    tableRegion.setAttribute("aria-busy", "true");
    previousButton.disabled = pageIndex === 0;
    nextButton.disabled = true;
    tableRegion.replaceChildren(createElement("p", "muted cms-loading", "Loading content…"));
    clearMessage(notice);

    try {
      const status = statusFilter.value;
      const result = await listAdminDocuments(module.collection, {
        pageSize: PAGE_SIZE,
        cursor: pageCursors[pageIndex],
        sortField: "updatedAt",
        direction: "desc",
        ...(status === "all" ? {} : { status }),
      });
      currentDocuments = result.documents;
      hasMore = result.hasMore;
      nextPageCursor = result.nextCursor;
      nextButton.disabled = !hasMore;
      pageLabel.textContent = `Page ${pageIndex + 1}`;
      renderTable();
    } catch (error) {
      hasMore = false;
      nextPageCursor = null;
      console.error(`Could not load ${module.title.toLocaleLowerCase()}.`, error);
      const errorBox = createElement("div", "alert alert-error");
      errorBox.setAttribute("role", "alert");
      errorBox.textContent = `Could not load ${module.title.toLocaleLowerCase()}: ${error.message}`;
      tableRegion.replaceChildren(errorBox);
    } finally {
      isLoading = false;
      tableRegion.setAttribute("aria-busy", "false");
      previousButton.disabled = pageIndex === 0;
      nextButton.disabled = !hasMore;
    }
  }

  searchInput.addEventListener("input", renderTable);
  sortSelect.addEventListener("change", renderTable);
  statusFilter.addEventListener("change", () => {
    pageCursors = [null];
    pageIndex = 0;
    loadPage();
  });
  previousButton.addEventListener("click", () => {
    if (pageIndex === 0 || isLoading) return;
    pageIndex -= 1;
    loadPage();
  });
  nextButton.addEventListener("click", () => {
    if (!hasMore || isLoading) return;
    if (!nextPageCursor) return;
    pageCursors[pageIndex + 1] = nextPageCursor;
    pageIndex += 1;
    loadPage();
  });

  loadPage();
}
