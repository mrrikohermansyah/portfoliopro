import {
  addDoc,
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  getCountFromServer,
  limit,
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
}

export async function getPublishedDocument(collectionName, documentId) {
  const snapshot = await getDoc(
    doc(collectionRef(collectionName, true), validatedDocumentId(documentId)),
  );
  if (!snapshot.exists() || snapshot.data().status !== "published") {
    return null;
  }
  return documentWithId(snapshot);
}

export async function getPublicSettings() {
  const snapshot = await getDoc(doc(collectionRef("settings"), "site"));
  return snapshot.exists() ? documentWithId(snapshot) : null;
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
  });
}

export function updateDocument(collectionName, documentId, data) {
  return updateDoc(
    doc(collectionRef(collectionName), validatedDocumentId(documentId)),
    { ...editableData(data), updatedAt: serverTimestamp() },
  );
}

export function deleteDocument(collectionName, documentId) {
  return deleteDoc(doc(collectionRef(collectionName), validatedDocumentId(documentId)));
}
