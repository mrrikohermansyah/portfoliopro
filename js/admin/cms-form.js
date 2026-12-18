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
import { normalizePortraitCrop } from "../utils/portrait-crop.js";
import {
  clearMessage,
  createElement,
  makeSafeLink,
  showMessage,
} from "./cms-ui.js";

function fieldValueForInput(field, value) {
  if (field.type === "portrait-crop") {
    const crop = value === undefined || value === null ? field.defaultValue : value;
    return JSON.stringify(normalizePortraitCrop(crop));
  }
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
  } else if (field.type === "portrait-crop") {
    input = createElement("input");
    input.type = "hidden";
    input.value = textValue;
    label.removeAttribute("for");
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
  const cropEditor = field.type === "portrait-crop"
    ? createPortraitCropEditor(input)
    : null;
  if (cropEditor) wrapper.append(cropEditor.container);
  wrapper.append(error);
  return { wrapper, input, cropEditor };
}

function fieldToValue(field, input) {
  const value = input.type === "checkbox" ? input.checked : input.value.trim();
  if (field.type === "portrait-crop") return normalizePortraitCrop(value);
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

function createPortraitCropEditor(cropInput) {
  const container = createElement("div", "cms-portrait-crop-editor");
  const preview = createElement("div", "portrait-crop-frame cms-portrait-crop-preview");
  preview.setAttribute("role", "group");
  preview.setAttribute("aria-label", "Portrait crop preview. Drag to reposition the image.");
  const status = createElement("p", "field-help", "Enter a shared Google Drive image link to preview the crop.");
  status.setAttribute("role", "status");
  const image = createElement("img");
  image.alt = "";
  image.draggable = false;
  image.addEventListener("load", () => {
    status.textContent = "";
  });
  image.addEventListener("error", () => {
    status.textContent = "Could not load the portrait. Check that the Drive link is shared and points to an image.";
  });
  preview.append(image);

  const controls = createElement("div", "cms-crop-controls");
  const crop = normalizePortraitCrop(cropInput.value);
  const ranges = {};
  const outputs = {};

  [
    { key: "x", label: "Horizontal position", min: 0, max: 100, step: 1 },
    { key: "y", label: "Vertical position", min: 0, max: 100, step: 1 },
    { key: "zoom", label: "Zoom", min: 1, max: 3, step: 0.05 },
  ].forEach(({ key, label: controlLabel, min, max, step }) => {
    const label = createElement("label", "cms-crop-control");
    const name = createElement("span", "", controlLabel);
    const range = createElement("input", "cms-crop-range");
    range.type = "range";
    range.min = String(min);
    range.max = String(max);
    range.step = String(step);
    range.value = String(crop[key]);
    range.setAttribute("aria-label", controlLabel);
    const output = createElement("output", "cms-crop-value");
    label.append(name, range, output);
    controls.append(label);
    ranges[key] = range;
    outputs[key] = output;
  });

  const reset = createElement("button", "button button-secondary cms-crop-reset", "Reset crop");
  reset.type = "button";

  function applyCrop(nextCrop) {
    const next = normalizePortraitCrop(nextCrop);
    Object.keys(ranges).forEach((key) => {
      ranges[key].value = String(next[key]);
      outputs[key].value = key === "zoom"
        ? `${Math.round(next[key] * 100)}%`
        : `${Math.round(next[key])}%`;
    });
    image.style.objectPosition = `${next.x}% ${next.y}%`;
    image.style.transform = `scale(${next.zoom})`;
    cropInput.value = JSON.stringify(next);
  }

  Object.keys(ranges).forEach((key) => {
    ranges[key].addEventListener("input", () => {
      applyCrop({
        x: Number(ranges.x.value),
        y: Number(ranges.y.value),
        zoom: Number(ranges.zoom.value),
      });
    });
  });

  reset.addEventListener("click", () => {
    applyCrop({ x: 50, y: 50, zoom: 1 });
  });

  let dragStart = null;
  preview.addEventListener("pointerdown", (event) => {
    if (event.button !== 0 || !image.naturalWidth) return;
    dragStart = {
      pointerId: event.pointerId,
      clientX: event.clientX,
      clientY: event.clientY,
      x: Number(ranges.x.value),
      y: Number(ranges.y.value),
    };
    preview.setPointerCapture(event.pointerId);
    event.preventDefault();
  });
  preview.addEventListener("pointermove", (event) => {
    if (!dragStart || event.pointerId !== dragStart.pointerId) return;
    const coverScale = Math.max(
      preview.clientWidth / image.naturalWidth,
      preview.clientHeight / image.naturalHeight,
    );
    const zoom = Number(ranges.zoom.value);
    const overflowX = Math.max(
      0,
      (image.naturalWidth * coverScale - preview.clientWidth) * zoom,
    );
    const overflowY = Math.max(
      0,
      (image.naturalHeight * coverScale - preview.clientHeight) * zoom,
    );
    const x = overflowX
      ? dragStart.x - ((event.clientX - dragStart.clientX) / overflowX) * 100
      : dragStart.x;
    const y = overflowY
      ? dragStart.y - ((event.clientY - dragStart.clientY) / overflowY) * 100
      : dragStart.y;
    applyCrop({ x, y, zoom });
  });
  const endDrag = () => {
    dragStart = null;
  };
  preview.addEventListener("pointerup", endDrag);
  preview.addEventListener("pointercancel", endDrag);

  container.append(preview, status, controls, reset);
  applyCrop(crop);

  return {
    container,
    setImageSource(value) {
      let source;
      try {
        source = normalizeGoogleDriveImageUrl(value);
      } catch (error) {
        image.removeAttribute("src");
        status.textContent = error.message;
        return;
      }
      if (!source) {
        image.removeAttribute("src");
        status.textContent = "Enter a shared Google Drive image link to preview the crop.";
      } else if (image.src !== source) {
        image.src = source;
        status.textContent = "Loading portrait preview…";
      }
    },
  };
}

function valueForPreview(field, input) {
  if (input.type === "checkbox") return input.checked ? "Yes" : "No";
  if (field.type === "portrait-crop") {
    const crop = normalizePortraitCrop(input.value);
    return `Horizontal ${Math.round(crop.x)}%, vertical ${Math.round(crop.y)}%, zoom ${Math.round(crop.zoom * 100)}%`;
  }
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
    const mediaMessage = module.collection === "profile"
      ? "Image uploads are unavailable on Firebase Spark. Set the portrait in Profile using a publicly shared Google Drive link."
      : "Image uploads are unavailable on Firebase Spark. No Storage upload is attempted.";
    const mediaWarning = createElement(
      "div",
      "alert alert-warning cms-form-notice",
      mediaMessage,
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
  let portraitCropEditor = null;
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
    const { wrapper, input, cropEditor } = createField(field, defaults[field.key]);
    formGrid.append(wrapper);
    inputs.set(field.key, input);
    if (cropEditor) portraitCropEditor = cropEditor;
  });

  if (portraitCropEditor) {
    const portraitUrl = inputs.get("portraitUrl");
    portraitCropEditor.setImageSource(portraitUrl.value);
    portraitUrl.addEventListener("input", () => {
      portraitCropEditor.setImageSource(portraitUrl.value);
    });
  }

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
