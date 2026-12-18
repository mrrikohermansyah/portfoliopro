import {
  createDocument,
  deleteDocument,
  getAdminDocument,
  isProjectSlugInUse,
  saveSingletonDocument,
  updateDocument,
} from "../services/firestore.service.js";
import {
  normalizeGoogleDriveImageUrl,
  normalizeSafeHttpUrl,
} from "../utils/url-validation.js";
import {
  clearMessage,
  createElement,
  makeSafeLink,
  showMessage,
} from "./cms-ui.js";

function fieldValueForInput(field, value) {
  if (value === undefined || value === null) {
    return field.defaultValue === undefined ? "" : String(field.defaultValue);
  }
  if (field.type === "lines") return Array.isArray(value) ? value.join("\n") : String(value);
  if (field.type === "links") {
    return Array.isArray(value)
      ? value.map((link) => `${link.label || ""} | ${link.url || ""}`).join("\n")
      : "";
  }
  if (field.type === "month") return String(value).slice(0, 7);
  if (field.type === "checkbox") return Boolean(value);
  return String(value);
}

function createField(field, value) {
  const wrapper = createElement("div", field.fullWidth ? "field cms-field-full" : "field");
  const id = `cms-field-${field.key}`;
  const label = createElement("label", "", field.label);
  label.htmlFor = id;
  if (field.required) {
    const required = createElement("span", "required", " *");
    required.setAttribute("aria-hidden", "true");
    label.append(required);
  }

  let input;
  const textValue = fieldValueForInput(field, value);
  if (field.type === "textarea" || field.type === "lines" || field.type === "links") {
    input = createElement("textarea", "input");
    input.rows = field.type === "textarea" ? 5 : 6;
    input.value = textValue;
    if (field.type === "lines") input.placeholder = "One item per line";
    if (field.type === "links") input.placeholder = "Label | https://example.com";
  } else if (field.type === "select") {
    input = createElement("select", "input");
    field.options.forEach((optionData) => {
      const option = createElement("option", "", optionData.label);
      option.value = optionData.value;
      input.append(option);
    });
    input.value = textValue;
  } else if (field.type === "checkbox") {
    input = createElement("input", "cms-checkbox");
    input.type = "checkbox";
    input.checked = Boolean(value === undefined ? field.defaultValue : value);
    label.prepend(input);
    label.classList.add("cms-checkbox-label");
    input.name = field.key;
    if (field.required) input.required = true;
    input.id = id;
    wrapper.append(label);
    const help = field.help ? createElement("span", "field-help", field.help) : null;
    if (help) wrapper.append(help);
    return { wrapper, input };
  } else {
    input = createElement("input", "input");
    input.type = field.type;
    input.value = textValue;
  }

  input.id = id;
  input.name = field.key;
  if (field.required) input.required = true;
  if (field.maxLength) input.maxLength = field.maxLength;
  if (field.min !== undefined) input.min = String(field.min);
  if (field.max !== undefined) input.max = String(field.max);
  if (field.step !== undefined) input.step = String(field.step);
  if (field.pattern) input.pattern = field.pattern;
  if (field.type === "url") input.placeholder = "https://";
  if (field.type === "drive-image") {
    input.type = "url";
    input.placeholder = "https://drive.google.com/file/d/…/view";
  }
  if (field.type === "email") input.autocomplete = "email";
  if (field.type === "url" || field.type === "drive-image") input.autocomplete = "url";

  const help = field.help ? createElement("span", "field-help", field.help) : null;
  const error = createElement("span", "field-error");
  error.id = `${id}-error`;
  input.setAttribute("aria-describedby", error.id);
  wrapper.append(label, input);
  if (help) wrapper.append(help);
  wrapper.append(error);
  return { wrapper, input };
}

function fieldToValue(field, input) {
  const value = input.type === "checkbox" ? input.checked : input.value.trim();
  if (field.type === "lines") {
    return value.split(/\r?\n/).map((line) => line.trim()).filter(Boolean);
  }
  if (field.type === "links") {
    if (!value) return [];
    return value.split(/\r?\n/).map((line, index) => {
      const [label, url, ...rest] = line.split("|").map((part) => part.trim());
      if (!label || !url || rest.length) {
        throw new TypeError(`Social link on line ${index + 1} must use “Label | https://example.com”.`);
      }
      return { label, url: normalizeSafeHttpUrl(url, { allowEmpty: false }) };
    });
  }
  if (field.type === "url") return normalizeSafeHttpUrl(value);
  if (field.type === "drive-image") return normalizeGoogleDriveImageUrl(value);
  if (field.type === "number") return value === "" ? null : Number(value);
  if (field.type === "month") return value ? `${value}-01` : "";
  return value;
}

function valueForPreview(field, input) {
  if (input.type === "checkbox") return input.checked ? "Yes" : "No";
  const value = input.value.trim();
  if (field.type === "lines") return value.split(/\r?\n/).map((line) => line.trim()).filter(Boolean).join("\n");
  if (field.type === "links") return value;
  if (field.type === "month" && value) return value;
  return value;
}

function addPreviewDialog(fields, inputs, titleForPreview) {
  const dialog = createElement("dialog", "cms-preview-dialog");
  dialog.setAttribute("aria-labelledby", "cms-preview-heading");
  const header = createElement("header", "cms-preview-header");
  const close = createElement("button", "icon-button", "×");
  close.type = "button";
  close.setAttribute("aria-label", "Close preview");
  close.addEventListener("click", () => dialog.close());
  const heading = createElement("h2", "", "Form preview");
  heading.id = "cms-preview-heading";
  header.append(heading, close);
  const body = createElement("div", "cms-preview-body");
  dialog.append(header, body);
  document.body.append(dialog);

  return () => {
    body.replaceChildren();
    body.append(createElement("h3", "", titleForPreview()));
    fields.forEach((field) => {
      const content = valueForPreview(field, inputs.get(field.key));
      if (!content) return;
      const item = createElement("section", "cms-preview-field");
      item.append(createElement("h4", "", field.label));
      item.append(createElement("p", "", content));
      body.append(item);
    });
    dialog.showModal();
  };
}

export async function initializeCmsForm({
  module,
  content,
  notice,
  singleton = false,
}) {
  const query = new URLSearchParams(window.location.search);
  let documentId = singleton ? module.documentId : query.get("id");
  let isEditing = !singleton && Boolean(documentId);
  const pageHeader = createElement("div", "cms-page-heading");
  const headingGroup = createElement("div");
  const title = createElement("h2", "", `${isEditing ? "Edit" : "Add"} ${singleton ? module.title : module.singular}`);
  headingGroup.append(
    createElement("p", "eyebrow", singleton ? "Portfolio setup" : `${module.title} management`),
    title,
    createElement("p", "muted", "Fields are saved to Cloud Firestore. Changes are preserved if a save fails."),
  );
  const returnLink = makeSafeLink(singleton ? "./dashboard.html" : `./${module.listPage}`, singleton ? "Back to overview" : `Back to ${module.title.toLocaleLowerCase()}`);
  returnLink.className = "button button-secondary";
  pageHeader.append(headingGroup, returnLink);
  content.append(pageHeader);

  if (module.collection === "projects" || module.collection === "profile") {
    const mediaWarning = createElement(
      "div",
      "alert alert-warning cms-form-notice",
      "Image uploads are unavailable on Firebase Spark. Set the portrait in Profile using a publicly shared Google Drive link.",
    );
    content.append(mediaWarning);
  }
  if (module.collection === "settings") {
    const publicSettingsWarning = createElement(
      "div",
      "alert alert-warning cms-media-warning",
      "These settings are publicly readable. Do not enter passwords, API keys, or other secrets.",
    );
    content.append(publicSettingsWarning);
  }

  const form = createElement("form", "cms-form card");
  form.noValidate = true;
  const formGrid = createElement("div", "cms-form-grid");
  const fields = module.fields;
  const inputs = new Map();
  const defaults = {};
  fields.forEach((field) => {
    defaults[field.key] = field.defaultValue;
  });

  let existing = null;
  if (singleton || isEditing) {
    try {
      existing = await getAdminDocument(module.collection, documentId);
      if (!existing && !singleton) {
        showMessage(notice, `${singleton ? module.title : module.singular} could not be found.`, "error");
        return;
      }
      if (existing) {
        isEditing = true;
        title.textContent = `Edit ${singleton ? module.title : module.singular}`;
        fields.forEach((field) => {
          if (existing[field.key] !== undefined) defaults[field.key] = existing[field.key];
        });
      }
    } catch (error) {
      console.error("Could not load CMS record.", error);
      showMessage(notice, `Could not load this record: ${error.message}`, "error");
      return;
    }
  }

  fields.forEach((field) => {
    const { wrapper, input } = createField(field, defaults[field.key]);
    formGrid.append(wrapper);
    inputs.set(field.key, input);
  });

  const currentRole = inputs.get("current");
  const endMonth = inputs.get("end");
  if (currentRole && endMonth) {
    const updateEndMonth = () => {
      endMonth.disabled = currentRole.checked;
      if (currentRole.checked) endMonth.value = "";
    };
    currentRole.addEventListener("change", updateEndMonth);
    updateEndMonth();
  }

  const fieldset = createElement("div", "cms-form-actions");
  const saveButton = createElement("button", "button button-accent", "Save changes");
  saveButton.type = "submit";
  const previewButton = createElement("button", "button button-secondary", "Preview");
  previewButton.type = "button";
  const backButton = makeSafeLink(singleton ? "./dashboard.html" : `./${module.listPage}`, "Cancel");
  backButton.className = "button button-secondary";
  fieldset.append(saveButton, previewButton, backButton);

  let deleteButton = null;
  if (!singleton) {
    deleteButton = createElement("button", "button button-danger cms-form-delete", `Delete ${module.singular.toLocaleLowerCase()}`);
    deleteButton.type = "button";
    deleteButton.hidden = !isEditing;
    fieldset.append(deleteButton);
  }

  form.append(formGrid, fieldset);
  content.append(form);

  const preview = addPreviewDialog(fields, inputs, () => {
    const titleField = module.columns ? module.columns[0].key : fields[0].key;
    return inputs.get(titleField)?.value.trim() || `Preview ${module.title.toLocaleLowerCase()}`;
  });
  previewButton.addEventListener("click", preview);

  form.addEventListener("input", (event) => {
    event.target.setCustomValidity("");
  });

  form.addEventListener("submit", async (event) => {
    event.preventDefault();
    clearMessage(notice);
    if (!form.reportValidity()) return;

    let data;
    try {
      data = Object.fromEntries(fields.map((field) => [
        field.key,
        fieldToValue(field, inputs.get(field.key)),
      ]));
    } catch (error) {
      showMessage(notice, error.message, "error");
      return;
    }

    const existedBeforeSave = singleton ? Boolean(existing) : Boolean(documentId);
    if (currentRole?.checked) data.end = "";
    if (module.collection === "projects") {
      try {
        if (await isProjectSlugInUse(data.slug, documentId)) {
          inputs.get("slug").setCustomValidity("This project slug is already in use.");
          inputs.get("slug").reportValidity();
          return;
        }
      } catch (error) {
        console.error("Could not validate project slug.", error);
        showMessage(notice, `Could not check the project slug: ${error.message}`, "error");
        return;
      }
    }

    saveButton.disabled = true;
    saveButton.setAttribute("aria-busy", "true");
    saveButton.textContent = "Saving…";
    try {
      if (singleton) {
        await saveSingletonDocument(module.collection, module.documentId, data);
        documentId = module.documentId;
        existing = data;
      } else if (documentId) {
        await updateDocument(module.collection, documentId, data);
        existing = data;
      } else {
        documentId = await createDocument(module.collection, data);
        isEditing = true;
        existing = data;
        const url = new URL(window.location.href);
        url.searchParams.set("id", documentId);
        window.history.replaceState({}, "", url);
        deleteButton.hidden = false;
        title.textContent = `Edit ${module.singular}`;
      }

      let activityFailed = false;
      try {
        await createDocument("admin_activity", {
          action: existedBeforeSave ? "Updated" : "Created",
          collection: module.collection,
          targetTitle: String(data[module.columns?.[0]?.key || fields[0].key] || module.title),
        });
      } catch (activityError) {
        console.error("Could not record CMS activity.", activityError);
        activityFailed = true;
      }
      showMessage(
        notice,
        activityFailed
          ? "Changes saved, but recent activity could not be recorded."
          : "Changes saved successfully.",
        activityFailed ? "warning" : "success",
      );
    } catch (error) {
      console.error("Could not save CMS record.", error);
      showMessage(notice, `Could not save changes: ${error.message}`, "error");
    } finally {
      saveButton.disabled = false;
      saveButton.removeAttribute("aria-busy");
      saveButton.textContent = "Save changes";
    }
  });

  if (deleteButton) {
    deleteButton.addEventListener("click", async () => {
      const titleField = module.columns[0].key;
      const label = inputs.get(titleField).value.trim() || module.singular;
      if (!window.confirm(`Delete "${label}"? This cannot be undone.`)) return;
      deleteButton.disabled = true;
      try {
        await deleteDocument(module.collection, documentId);
        let activityFailed = false;
        try {
          await createDocument("admin_activity", {
            action: "Deleted",
            collection: module.collection,
            targetTitle: label,
          });
        } catch (activityError) {
          console.error("Could not record CMS activity.", activityError);
          activityFailed = true;
        }
        window.location.replace(
          `./${module.listPage}?notice=${encodeURIComponent(
            activityFailed ? "Entry deleted, but activity could not be recorded." : "Entry deleted.",
          )}`,
        );
      } catch (error) {
        console.error("Could not delete CMS record.", error);
        showMessage(notice, `Could not delete this entry: ${error.message}`, "error");
        deleteButton.disabled = false;
      }
    });
  }
}
