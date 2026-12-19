import {
  addDoc,
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  getCountFromServer,
  limit,
  onSnapshot,
  orderBy,
  query,
  runTransaction,
  serverTimestamp,
  startAfter,
  updateDoc,
  where,
} from "https://www.gstatic.com/firebasejs/11.0.2/firebase-firestore.js";
import { firestore } from "../firebase/firebase-init.js";

const COLLECTIONS = new Set([
  "profile",
  "projects",
  "experiences",
  "skills",
  "education",
  "certifications",
  "messages",
  "settings",
  "admin_activity",
]);
const PUBLISHED_COLLECTIONS = new Set([
  "profile",
  "projects",
  "experiences",
  "skills",
  "education",
  "certifications",
]);
const PAGE_SIZE_MAX = 50;
const PUBLIC_CACHE_TTL_MS = 120_000;
const CACHE_INVALIDATION_STORAGE_KEY = "portfolio-public-cache-invalidation";
const publicDataCache = new Map();

function cachedPublicData(cacheKey, load) {
  const cached = publicDataCache.get(cacheKey);
  if (cached && cached.expiresAt > Date.now()) return cached.promise;

  const entry = { expiresAt: Number.POSITIVE_INFINITY, promise: null };
  entry.promise = load().then(
    (value) => {
      if (publicDataCache.get(cacheKey) === entry) {
        entry.expiresAt = Date.now() + PUBLIC_CACHE_TTL_MS;
      }
      return value;
    },
    (error) => {
      if (publicDataCache.get(cacheKey) === entry) publicDataCache.delete(cacheKey);
      throw error;
    },
  );
  publicDataCache.set(cacheKey, entry);
  return entry.promise;
}

function invalidatePublicData(collectionName) {
  if (PUBLISHED_COLLECTIONS.has(collectionName)) {
    [...publicDataCache.keys()]
      .filter((key) => key.startsWith(`${collectionName}:`))
      .forEach((key) => publicDataCache.delete(key));
  }
  if (collectionName === "settings") publicDataCache.delete("settings:site");
}

function announcePublicDataChange(collectionName) {
  invalidatePublicData(collectionName);
  if (
    typeof window === "undefined"
    || (!PUBLISHED_COLLECTIONS.has(collectionName) && collectionName !== "settings")
  ) return;
  try {
    window.localStorage.setItem(CACHE_INVALIDATION_STORAGE_KEY, JSON.stringify({
      collectionName,
      timestamp: Date.now(),
    }));
  } catch (error) {
    console.warn("Could not notify other tabs about updated portfolio content.", error);
  }
}

if (typeof window !== "undefined") {
  window.addEventListener("storage", (event) => {
    if (event.key !== CACHE_INVALIDATION_STORAGE_KEY || !event.newValue) return;
    try {
      const { collectionName } = JSON.parse(event.newValue);
      if (PUBLISHED_COLLECTIONS.has(collectionName) || collectionName === "settings") {
        invalidatePublicData(collectionName);
      }
    } catch (error) {
      console.warn("Could not process a portfolio cache invalidation event.", error);
    }
  });
}

function collectionRef(collectionName, publicRead = false) {
  const allowed = publicRead ? PUBLISHED_COLLECTIONS : COLLECTIONS;
  if (!allowed.has(collectionName)) {
    throw new TypeError(`Unsupported Firestore collection: ${collectionName}`);
  }
  return collection(firestore, collectionName);
}

function validatedPageSize(pageSize, fallback) {
  const size = pageSize === undefined ? fallback : pageSize;
  if (!Number.isInteger(size) || size < 1 || size > PAGE_SIZE_MAX) {
    throw new RangeError(`Page size must be an integer between 1 and ${PAGE_SIZE_MAX}.`);
  }
  return size;
}

function validatedDocumentId(documentId) {
  if (typeof documentId !== "string" || documentId.trim().length === 0 || documentId.includes("/")) {
    throw new TypeError("A valid Firestore document ID is required.");
  }
  return documentId;
}

function editableData(data) {
  if (!data || typeof data !== "object" || Array.isArray(data)) {
    throw new TypeError("Firestore document data must be an object.");
  }
  if ("id" in data || "createdAt" in data || "updatedAt" in data) {
    throw new TypeError("Document IDs and timestamps are managed by the Firestore service.");
  }
  return data;
}

function documentWithId(snapshot) {
  return { id: snapshot.id, ...snapshot.data() };
}

export async function getPublishedDocuments(
  collectionName,
  { pageSize = 12, cursor = null, sortField = "sortOrder" } = {},
) {
  const size = validatedPageSize(pageSize, 12);
  if (sortField !== null && !["createdAt", "updatedAt", "sortOrder"].includes(sortField)) {
    throw new TypeError("Unsupported published-content sort field.");
  }
  const cursorId = cursor ? cursor.id : "first";
  return cachedPublicData(`${collectionName}:${size}:${sortField || "none"}:${cursorId}`, async () => {
    const constraints = [where("status", "==", "published")];
    if (sortField) constraints.push(orderBy(sortField, "asc"));
    if (cursor) constraints.push(startAfter(cursor));
    constraints.push(limit(size + 1));

    const snapshot = await getDocs(query(collectionRef(collectionName, true), ...constraints));
    const page = snapshot.docs.slice(0, size);
    return {
      documents: page.map(documentWithId),
      nextCursor: page.at(-1) || null,
      hasMore: snapshot.size > size,
    };
  });
}

export async function getPublishedDocument(collectionName, documentId) {
  const id = validatedDocumentId(documentId);
  return cachedPublicData(`${collectionName}:document:${id}`, async () => {
    const snapshot = await getDoc(doc(collectionRef(collectionName, true), id));
    if (!snapshot.exists() || snapshot.data().status !== "published") {
      return null;
    }
    return documentWithId(snapshot);
  });
}

export async function getPublicSettings() {
  return cachedPublicData("settings:site", async () => {
    const snapshot = await getDoc(doc(collectionRef("settings"), "site"));
    return snapshot.exists() ? documentWithId(snapshot) : null;
  });
}

export function subscribeToMessages(onChange, onError) {
  if (typeof onChange !== "function" || typeof onError !== "function") {
    throw new TypeError("Message subscription callbacks are required.");
  }
  return onSnapshot(
    query(collectionRef("messages"), orderBy("createdAt", "desc"), limit(20)),
    (snapshot) => onChange(snapshot.docs.map(documentWithId)),
    onError,
  );
}

export function subscribeToUnreadMessageCount(onChange, onError) {
  if (typeof onChange !== "function" || typeof onError !== "function") {
    throw new TypeError("Unread-message subscription callbacks are required.");
  }
  return onSnapshot(
    query(collectionRef("messages"), where("status", "==", "unread")),
    (snapshot) => onChange(snapshot.size),
    onError,
  );
}

export async function listAdminDocuments(
  collectionName,
  {
    pageSize = 20,
    cursor = null,
    sortField = "updatedAt",
    direction = "desc",
    status,
  } = {},
) {
  const size = validatedPageSize(pageSize, 20);
  if (!["createdAt", "updatedAt", "sortOrder"].includes(sortField)) {
    throw new TypeError("Unsupported Firestore sort field.");
  }
  if (direction !== "asc" && direction !== "desc") {
    throw new TypeError("Sort direction must be 'asc' or 'desc'.");
  }

  const constraints = [];
  if (status !== undefined) {
    if (status !== "draft" && status !== "published") {
      throw new TypeError("Status filter must be 'draft' or 'published'.");
    }
    constraints.push(where("status", "==", status));
  } else {
    constraints.push(orderBy(sortField, direction));
  }
  if (cursor) constraints.push(startAfter(cursor));
  constraints.push(limit(size + 1));

  const snapshot = await getDocs(query(collectionRef(collectionName), ...constraints));
  const page = snapshot.docs.slice(0, size);
  return {
    documents: page.map(documentWithId),
    nextCursor: page.at(-1) || null,
    hasMore: snapshot.size > size,
  };
}

export async function getAdminDocument(collectionName, documentId) {
  const snapshot = await getDoc(
    doc(collectionRef(collectionName), validatedDocumentId(documentId)),
  );
  return snapshot.exists() ? documentWithId(snapshot) : null;
}

export async function isProjectSlugInUse(slug, excludeDocumentId = null) {
  if (typeof slug !== "string" || slug.trim().length === 0) {
    throw new TypeError("A project slug is required.");
  }
  const snapshot = await getDocs(query(
    collectionRef("projects"),
    where("slug", "==", slug),
    limit(2),
  ));
  return snapshot.docs.some((document) => document.id !== excludeDocumentId);
}

export async function getCollectionCount(collectionName, filters = []) {
  if (!Array.isArray(filters)) {
    throw new TypeError("Firestore count filters must be an array.");
  }
  const constraints = filters.map((filter) => {
    if (
      !filter
      || filter.field !== "status"
      || typeof filter.value !== "string"
    ) {
      throw new TypeError("Only status equality filters are supported for collection counts.");
    }
    return where(filter.field, "==", filter.value);
  });
  const snapshot = await getCountFromServer(query(collectionRef(collectionName), ...constraints));
  return snapshot.data().count;
}

export async function createDocument(collectionName, data) {
  const timestamp = serverTimestamp();
  const snapshot = await addDoc(collectionRef(collectionName), {
    ...editableData(data),
    createdAt: timestamp,
    updatedAt: timestamp,
  });
  announcePublicDataChange(collectionName);
  return snapshot.id;
}

export function saveSingletonDocument(collectionName, documentId, data) {
  const reference = doc(collectionRef(collectionName), validatedDocumentId(documentId));
  const documentData = editableData(data);
  return runTransaction(firestore, async (transaction) => {
    const snapshot = await transaction.get(reference);
    if (snapshot.exists()) {
      transaction.update(reference, {
        ...documentData,
        updatedAt: serverTimestamp(),
      });
      return;
    }
    transaction.set(reference, {
      ...documentData,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  }).then(() => announcePublicDataChange(collectionName));
}

export async function updateDocument(collectionName, documentId, data) {
  await updateDoc(
    doc(collectionRef(collectionName), validatedDocumentId(documentId)),
    { ...editableData(data), updatedAt: serverTimestamp() },
  );
  announcePublicDataChange(collectionName);
}

export async function deleteDocument(collectionName, documentId) {
  await deleteDoc(doc(collectionRef(collectionName), validatedDocumentId(documentId)));
  announcePublicDataChange(collectionName);
}
