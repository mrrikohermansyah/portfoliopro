import {
  deleteObject,
  getDownloadURL,
  ref,
  uploadBytesResumable,
} from "https://www.gstatic.com/firebasejs/11.0.2/firebase-storage.js";
import { firebaseCapabilities } from "../firebase/firebase-config.js";
import { storage } from "../firebase/firebase-init.js";

const MAX_FILE_SIZE = 10 * 1024 * 1024;
const ALLOWED_IMAGE_TYPES = new Set(["image/jpeg", "image/png", "image/webp"]);
const ALLOWED_FOLDERS = new Set(["projects", "profile", "gallery", "thumbnails"]);

function requireCloudStorage() {
  if (!firebaseCapabilities.cloudStorageEnabled || !storage) {
    throw new Error(
      "Firebase Cloud Storage is disabled. Firebase requires the Blaze plan for Storage access; no upload was attempted.",
    );
  }
}

export async function uploadPortfolioImage(file, { folder, onProgress } = {}) {
  requireCloudStorage();
  if (!(file instanceof File)) {
    throw new TypeError("Choose an image file to upload.");
  }
  if (!ALLOWED_FOLDERS.has(folder)) {
    throw new TypeError("Choose a supported portfolio image folder.");
  }
  if (!ALLOWED_IMAGE_TYPES.has(file.type)) {
    throw new TypeError("Image must be JPEG, PNG, or WebP.");
  }
  if (file.size === 0 || file.size >= MAX_FILE_SIZE) {
    throw new RangeError("Image size must be greater than 0 and less than 10 MB.");
  }
  if (onProgress !== undefined && typeof onProgress !== "function") {
    throw new TypeError("Upload progress callback must be a function.");
  }

  const safeName = file.name.normalize("NFKC").replace(/[^a-zA-Z0-9._-]/g, "-");
  if (!safeName || safeName === "." || safeName === "..") {
    throw new TypeError("The image filename is invalid.");
  }

  const storagePath = `portfolio/${folder}/${crypto.randomUUID()}-${safeName}`;
  const uploadRef = ref(storage, storagePath);
  const task = uploadBytesResumable(uploadRef, file, { contentType: file.type });
  if (onProgress) {
    task.on("state_changed", (snapshot) => {
      onProgress(snapshot.totalBytes === 0 ? 0 : snapshot.bytesTransferred / snapshot.totalBytes);
    });
  }

  const snapshot = await task;
  const downloadURL = await getDownloadURL(snapshot.ref);
  return {
    downloadURL,
    storagePath: snapshot.ref.fullPath,
    contentType: file.type,
    size: file.size,
  };
}

export async function deletePortfolioFile(storagePath) {
  requireCloudStorage();
  if (typeof storagePath !== "string" || !storagePath.startsWith("portfolio/")) {
    throw new TypeError("A portfolio Storage path is required.");
  }
  await deleteObject(ref(storage, storagePath));
}
