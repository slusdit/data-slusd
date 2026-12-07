// lib/fastAPI.ts - browser-side client for the /api/fastapi/* proxy routes.
// The FastAPI service token is minted server-side (lib/fastapi-server.ts);
// the browser never sees credentials or tokens.

import type { DocUploadResult } from "@/lib/docUpload";

export async function uploadIEP(files: File[]) {
  return postFiles("/api/fastapi/upload", files);
}

/**
 * One PDF to the universal document upload (app/api/fastapi/docs-upload). Resolves with
 * what was filed and what was not; throws when the upload never reached the service.
 * Never retried here: a second attempt files the documents again.
 */
export async function uploadDocument(
  file: File,
  options: { documentType?: string; testRun?: boolean; batchId?: string } = {}
): Promise<DocUploadResult> {
  const formData = new FormData();
  formData.append("file", file);
  if (options.documentType) formData.append("document_type", options.documentType);
  if (options.testRun) formData.append("test_run", "true");
  if (options.batchId) formData.append("batch_id", options.batchId);

  let response: Response;
  try {
    response = await fetch("/api/fastapi/docs-upload", { method: "POST", body: formData });
  } catch {
    throw new Error(
      "The connection was lost before an answer came back. Some documents may already have been filed: check in Aeries before uploading this file again."
    );
  }
  const body = await response.json().catch(() => null);
  if (!response.ok) {
    throw new Error(body?.error || `Upload failed (HTTP ${response.status})`);
  }
  return body as DocUploadResult;
}

/**
 * Tells the server a drop is over, so the files nothing was recognised in go out as one
 * email. Resolves with the names of files that could not be emailed.
 */
export async function finishDocumentUpload(batchId: string): Promise<string[]> {
  const response = await fetch("/api/fastapi/docs-upload/finish", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ batchId }),
  });
  if (!response.ok) throw new Error(`HTTP ${response.status}`);
  const body = (await response.json()) as { failed?: unknown };
  return Array.isArray(body.failed) ? body.failed.filter((name): name is string => typeof name === "string") : [];
}

async function postFiles(url: string, files: File[]) {
  const formData = new FormData();
  files.forEach((file) => {
    formData.append("file", file);
  });

  const response = await fetch(url, {
    method: "POST",
    body: formData,
  });

  if (!response.ok) {
    let message = `Upload failed (HTTP ${response.status})`;
    try {
      const body = await response.json();
      if (body?.error) message = body.error;
    } catch {
      // non-JSON error body; keep the generic message
    }
    throw new Error(message);
  }

  return response.json();
}
