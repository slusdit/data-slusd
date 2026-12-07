// The universal document upload page (/documents/upload): who may file which document
// type, and how the FastAPI answer from POST /docs/upload/ is read. Pure (no session,
// database or Next imports), so it is unit-tested and usable from client components.
//
// The page has its own row on the admin Page access tab ("doc-upload", no roles by default,
// so admins only until some are chosen). Whoever may open it may file every document type:
// the IEP Upload and RFEP Upload pages' roles play no part here.
import { userIsAdmin, type AuthzUser } from "./authorization";
import { userCanOpenPage } from "./pageAccess";

export type DocType = { key: string; name: string };

/** Used when GET /docs/categories/ cannot be read. */
export const FALLBACK_DOC_TYPES: DocType[] = [
  { key: "IEP", name: "IEP Documents" },
  { key: "RECLASS", name: "Reclassification Documents" },
  { key: "RFEP_MONITORING", name: "RFEP Monitoring Documents" },
];

/** Value of the type picker that leaves detection to the API. */
export const AUTO_DETECT = "AUTO";

export const MAX_UPLOAD_BYTES = 10 * 1024 * 1024;
/** files per drop; each is its own request, sent one after another */
export const MAX_UPLOAD_FILES = 500;

/** The body of GET /docs/categories/ as the list of types /docs/upload/ accepts. */
export function readDocTypes(body: unknown): DocType[] {
  const categories = (body as { categories?: unknown } | null)?.categories;
  if (!categories || typeof categories !== "object" || Array.isArray(categories)) return [];
  return Object.entries(categories as Record<string, unknown>)
    .filter(([key]) => /^[A-Z][A-Z0-9_]{0,39}$/.test(key) && key !== "GENERAL")
    .map(([key, value]) => {
      const name = (value as { name?: unknown } | null)?.name;
      return { key, name: typeof name === "string" && name.trim() ? name.trim() : key };
    });
}

/** May open the page and file any document type: roles set on the admin Page access tab; admins always may. */
export function userCanUploadDocuments(user: AuthzUser): boolean {
  return userCanOpenPage(user, "doc-upload");
}

/** A test run writes to the Aeries sandbox, not to student records: admins only. */
export function userMayTestRun(user: AuthzUser): boolean {
  return userIsAdmin(user);
}

// ---------------------------------------------------------------------------------------
// Reading the answer

export type UploadStatus = "SUCCESS" | "PARTIAL_SUCCESS" | "ERROR";

export type UploadedDoc = {
  studentId: string;
  /** "" when the form's name was not read (always so for IEPs) */
  studentName: string;
  documentType: string;
  /** the name the document has in Aeries */
  documentName: string;
  handler: string;
  pages: number | null;
  uploaded: boolean;
  /** why it was not filed, when the API said */
  error: string;
};

export type UploadProblem = { studentId: string; studentName: string; handler: string; message: string };

export type DocUploadResult = {
  status: UploadStatus;
  message: string;
  testRun: boolean;
  documents: UploadedDoc[];
  /** errors that belong to no listed document */
  otherErrors: UploadProblem[];
  /** page numbers in the uploaded file, counted from 1, that are no known document */
  unrecognizedPages: number[];
  /**
   * Set by the proxy route for a file with no known document in it (lib/docReview.ts):
   * "queued" while it waits for the drop's one email to the review addresses, then "sent";
   * "failed" when it will not go. Absent when nobody is set to get it.
   */
  review?: "queued" | "sent" | "failed";
};

const text = (value: unknown): string =>
  typeof value === "string" ? value.trim() : typeof value === "number" ? String(value) : "";
const name = (value: unknown): string => (text(value).toLowerCase() === "unknown" ? "" : text(value));
const list = (value: unknown): unknown[] => (Array.isArray(value) ? value : []);
const record = (value: unknown): Record<string, unknown> =>
  value && typeof value === "object" && !Array.isArray(value) ? (value as Record<string, unknown>) : {};

function failure(message: string): DocUploadResult {
  return { status: "ERROR", message, testRun: false, documents: [], otherErrors: [], unrecognizedPages: [] };
}

/**
 * The answer from POST /docs/upload/ in one shape, whatever the status code.
 *
 * The API answers 200, 207, 400, 413, 422 and 500 with a body that has `status`; FastAPI
 * itself answers 401 and a malformed request (422) with `{detail}` and no `status`. A 207
 * is a success-class code, so the outcome is always taken from the body, never the code.
 */
export function readUploadResponse(httpStatus: number, body: unknown): DocUploadResult {
  const data = record(body);
  if (typeof data.status !== "string") {
    const detail = text(data.detail);
    return failure(detail || `The upload service did not accept the request (HTTP ${httpStatus}).`);
  }

  const problems: UploadProblem[] = list(data.errors).map((entry) => {
    const error = typeof entry === "string" ? { message: entry } : record(entry);
    return {
      studentId: text(error.stu_id),
      studentName: name(error.student_name),
      handler: text(error.handler),
      message: text(error.message) || "Not filed",
    };
  });

  // Each error belongs to one document that was not filed, matched by student and type.
  const unmatched = [...problems];
  const documents: UploadedDoc[] = list(data.extracted_docs).map((entry) => {
    const doc = record(entry);
    const studentId = text(doc.stu_id);
    const handler = text(doc.handler);
    const uploaded = doc.uploaded === true;
    let error = "";
    if (!uploaded) {
      const at = unmatched.findIndex((problem) => problem.studentId === studentId && problem.handler === handler);
      if (at >= 0) error = unmatched.splice(at, 1)[0].message;
    }
    return {
      studentId,
      studentName: name(doc.student_name),
      documentType: text(doc.document_type),
      documentName: text(doc.document_name) || text(doc.file),
      handler,
      pages: typeof doc.pages === "number" ? doc.pages : null,
      uploaded,
      error,
    };
  });

  const unrecognizedPages = list(data.unrecognized_pages).filter((page): page is number => Number.isInteger(page));
  const filed = documents.filter((doc) => doc.uploaded).length;
  const clean = filed === documents.length && problems.length === 0 && unrecognizedPages.length === 0;

  // Never report more than the documents show: a "SUCCESS" with something not filed is partial.
  let status: UploadStatus = data.status === "SUCCESS" || data.status === "PARTIAL_SUCCESS" ? data.status : "ERROR";
  if (status === "SUCCESS" && !clean) status = filed > 0 ? "PARTIAL_SUCCESS" : "ERROR";
  if (status !== "ERROR" && filed === 0) status = "ERROR";

  return {
    status,
    message: text(data.message) || (status === "ERROR" ? "Nothing was filed." : ""),
    testRun: data.test_run === true,
    documents,
    otherErrors: unmatched,
    unrecognizedPages,
  };
}

/** Page numbers as short ranges: [1, 2, 3, 7] is "1-3, 7". */
export function formatPages(pages: readonly number[]): string {
  const sorted = [...new Set(pages)].sort((a, b) => a - b);
  const parts: string[] = [];
  for (let i = 0; i < sorted.length; i++) {
    let end = i;
    while (end + 1 < sorted.length && sorted[end + 1] === sorted[end] + 1) end++;
    parts.push(end > i ? `${sorted[i]}-${sorted[end]}` : String(sorted[i]));
    i = end;
  }
  return parts.join(", ");
}

/** Everything that needs a second look in one uploaded file, as rows for the CSV. */
export function problemRows(fileName: string, result: DocUploadResult): string[][] {
  const rows = result.documents
    .filter((doc) => !doc.uploaded)
    .map((doc) => [fileName, doc.studentId, doc.studentName, doc.documentType, doc.documentName, doc.error || "Not filed"]);
  for (const problem of result.otherErrors) {
    rows.push([fileName, problem.studentId, problem.studentName, problem.handler, "", problem.message]);
  }
  if (result.unrecognizedPages.length > 0) {
    rows.push([fileName, "", "", "", "", `Pages not recognised: ${formatPages(result.unrecognizedPages)}`]);
  }
  if (rows.length === 0 && result.status === "ERROR") rows.push([fileName, "", "", "", "", result.message]);
  if (result.review === "sent" || result.review === "queued") rows.push([fileName, "", "", "", "", "Sent to the data team to look at"]);
  return rows;
}

export const PROBLEM_HEADERS = ["File", "Student ID", "Student", "Document type", "Aeries name", "Problem"];

/** CSV text; cells that a spreadsheet would run as a formula are made plain text. */
export function toCsv(rows: readonly (readonly string[])[]): string {
  const cell = (value: string) => {
    const safe = /^[=+\-@\t\r]/.test(value) ? `'${value}` : value;
    return /[",\n\r]/.test(safe) ? `"${safe.replace(/"/g, '""')}"` : safe;
  };
  return rows.map((row) => row.map(cell).join(",")).join("\r\n");
}
