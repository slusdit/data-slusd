import { NextRequest, NextResponse } from "next/server";
import { getSessionUser } from "@/lib/authGuard";
import { checkRateLimit } from "@/lib/rateLimit";
import { getDocumentTypes, sendFastApiForm } from "@/lib/fastapi-server";
import { needsReview } from "@/lib/docReview";
import { holdForReview } from "@/lib/docReviewMail";
import { MAX_UPLOAD_BYTES, readUploadResponse, userCanUploadDocuments, userMayTestRun } from "@/lib/docUpload";

/**
 * Universal document upload proxy: one PDF to FastAPI POST /docs/upload/, which works out
 * what each page is, splits the file into student documents and files each in Aeries.
 *
 * Access is the "doc-upload" row of the admin Page access tab (lib/docUpload.ts), checked
 * here and not only in the browser; whoever has it may file every document type. A test
 * run (Aeries sandbox) is for admins. The FastAPI token is minted server-side.
 *
 * A file with no known document in it is held for the drop's one email to the review
 * addresses on the admin Settings tab (lib/docReviewMail.ts); ./finish sends it.
 *
 * Answers 200 with a DocUploadResult whenever FastAPI answered, whatever its status code;
 * `{ error }` with a 4xx/5xx status when the request never got that far.
 */

// One request per file; the page sends up to MAX_UPLOAD_FILES (500) one after another, and
// a run of single-form files finishes several a second. This only stops a runaway client.
const UPLOADS_PER_MINUTE = 600;

async function isPdf(file: File): Promise<boolean> {
  if (file.type !== "application/pdf") return false;
  if (!file.name.toLowerCase().endsWith(".pdf")) return false;
  const head = Buffer.from(await file.slice(0, 5).arrayBuffer());
  return head.toString("latin1") === "%PDF-";
}

export async function POST(request: NextRequest) {
  const user = await getSessionUser();
  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  if (!userCanUploadDocuments(user)) {
    return NextResponse.json({ error: "Document upload access required" }, { status: 403 });
  }

  const limit = checkRateLimit(`docs-upload:${user.id}`, {
    maxRequests: UPLOADS_PER_MINUTE,
    windowSeconds: 60,
  });
  if (!limit.success) {
    return NextResponse.json(
      { error: "Too many uploads. Please wait a minute and try again." },
      {
        status: 429,
        headers: { "Retry-After": Math.ceil((limit.reset - Date.now()) / 1000).toString() },
      }
    );
  }

  let formData: FormData;
  try {
    formData = await request.formData();
  } catch {
    return NextResponse.json({ error: "Expected multipart form data" }, { status: 400 });
  }

  const files = formData.getAll("file").filter((v): v is File => v instanceof File);
  if (files.length !== 1) {
    return NextResponse.json({ error: "Send one file per upload" }, { status: 400 });
  }
  const file = files[0];
  if (file.size === 0 || file.size > MAX_UPLOAD_BYTES) {
    return NextResponse.json({ error: `"${file.name}" must be between 1 byte and 10 MB` }, { status: 400 });
  }
  if (!(await isPdf(file))) {
    return NextResponse.json({ error: `"${file.name}" is not a PDF file` }, { status: 400 });
  }

  const testRun = formData.get("test_run") === "true";
  if (testRun && !userMayTestRun(user)) {
    return NextResponse.json({ error: "Test runs are for administrators" }, { status: 403 });
  }

  const requested = formData.get("document_type");
  const documentType = typeof requested === "string" ? requested.trim().toUpperCase() : "";
  if (documentType && !(await getDocumentTypes()).some((type) => type.key === documentType)) {
    return NextResponse.json({ error: "That is not a document type the upload service knows" }, { status: 400 });
  }

  try {
    const answer = await sendFastApiForm("/docs/upload/", () => {
      const upstream = new FormData();
      upstream.append("file", file, file.name);
      upstream.append("test_run", testRun ? "true" : "false");
      if (documentType) upstream.append("document_type", documentType);
      return upstream;
    });
    // The body holds student names and IDs: it goes to the uploader and is not logged.
    const result = readUploadResponse(answer.status, answer.body);
    if (needsReview(result)) {
      const batch = formData.get("batch_id");
      const batchId = typeof batch === "string" && /^[A-Za-z0-9-]{8,64}$/.test(batch) ? batch : "";
      const uploader = { id: user.id, name: user.name ?? "", email: user.email ?? "" };
      const outcome = await holdForReview(uploader, batchId, file, {
        fileName: file.name,
        pages: result.unrecognizedPages.length,
        documentType,
        testRun,
        message: result.message,
      });
      if (outcome !== "off") result.review = outcome;
    }
    return NextResponse.json(result);
  } catch (error) {
    console.error("Document upload proxy error:", error instanceof Error ? error.message : error);
    return NextResponse.json(
      {
        error:
          "The upload service did not answer. Some documents may already have been filed: check in Aeries before uploading this file again.",
      },
      { status: 502 }
    );
  }
}
