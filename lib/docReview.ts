// Files the document upload could not recognise at all are emailed, PDFs attached, to the
// addresses a super admin sets on the admin Settings tab, so someone can look at the
// forms: one email for a whole drop. Pure rules and wording here; sending is
// lib/docReviewMail.ts.
import type { DocUploadResult } from "./docUpload";

/** The PDF may hold student records, so it only ever goes to district mailboxes. */
export const REVIEW_EMAIL_DOMAIN = "slusd.us";
export const MAX_REVIEW_RECIPIENTS = 5;
/** review emails one uploader can cause in an hour */
export const REVIEW_EMAILS_PER_HOUR = 20;
/** attachments in one email: Gmail takes 25 MB a message, and attachments grow by a third when encoded */
export const MAX_REVIEW_EMAIL_BYTES = 17 * 1024 * 1024;
export const MAX_REVIEW_EMAIL_FILES = 100;

const ADDRESS = /^[a-z0-9][a-z0-9._%+-]*@[a-z0-9.-]+\.[a-z]{2,}$/;

export type Recipients = { ok: true; addresses: string[] } | { ok: false; error: string };

/** Addresses typed by an admin (commas, semicolons, spaces or new lines between them), checked. */
export function parseReviewRecipients(input: unknown): Recipients {
  if (typeof input !== "string") return { ok: false, error: "Type one or more email addresses." };
  const addresses = [...new Set(input.split(/[\s,;]+/).map((part) => part.trim().toLowerCase()).filter(Boolean))];
  for (const address of addresses) {
    if (!ADDRESS.test(address)) return { ok: false, error: `"${address}" is not an email address.` };
    if (!address.endsWith(`@${REVIEW_EMAIL_DOMAIN}`)) {
      return { ok: false, error: `"${address}" is not an @${REVIEW_EMAIL_DOMAIN} address. These files can hold student records.` };
    }
  }
  if (addresses.length > MAX_REVIEW_RECIPIENTS) return { ok: false, error: `At most ${MAX_REVIEW_RECIPIENTS} addresses.` };
  return { ok: true, addresses };
}

/** The saved setting as it may be trusted: district addresses only. */
export function normalizeReviewRecipients(value: unknown): string[] {
  if (!Array.isArray(value)) return [];
  const parsed = parseReviewRecipients(value.filter((item) => typeof item === "string").join(","));
  return parsed.ok ? parsed.addresses : [];
}

/** Nothing in the file was a known form: no document found, and pages left over. */
export function needsReview(result: DocUploadResult): boolean {
  return result.documents.length === 0 && result.unrecognizedPages.length > 0;
}

const oneLine = (value: string) => value.replace(/[\r\n\t]+/g, " ").trim().slice(0, 200);

/** One unrecognised file, as the email describes it. */
export type ReviewFile = {
  fileName: string;
  pages: number;
  /** the type the uploader chose, "" when it was left to detection */
  documentType: string;
  testRun: boolean;
  /** the upload service's answer */
  message: string;
};

export type ReviewBatch = {
  uploaderName: string;
  uploaderEmail: string;
  files: ReviewFile[];
  /** 1 for a drop's first email; a drop too big for one message goes out in parts */
  part?: number;
};

/** One email for every unrecognised file of a drop: each is listed, and attached in the same order. */
export function reviewEmail(batch: ReviewBatch): { subject: string; text: string } {
  const who = oneLine(batch.uploaderName) || oneLine(batch.uploaderEmail) || "a user";
  const count = batch.files.length;
  const what = count === 1 ? "file" : `${count} files`;
  const part = (batch.part ?? 1) > 1 ? `, part ${batch.part}` : "";
  return {
    subject: `Document Upload: ${what} not recognised (from ${who}${part})`,
    text: [
      count === 1
        ? "A file dropped on the Document Upload page was not recognised as any known form, so nothing in it was filed in Aeries. The file is attached."
        : `${count} files dropped on the Document Upload page were not recognised as any known form, so nothing in them was filed in Aeries. The files are attached.`,
      "",
      `Uploaded by: ${who}${batch.uploaderEmail ? ` <${oneLine(batch.uploaderEmail)}>` : ""}`,
      ...(part ? ["This upload had more unrecognised files than fit in one message; the rest are in the other parts."] : []),
      "",
      ...batch.files.flatMap((file, index) => [
        `${index + 1}. ${oneLine(file.fileName)}`,
        `   Pages: ${file.pages}`,
        `   Document type chosen: ${file.documentType || "Detect automatically"}`,
        ...(file.testRun ? ["   Test run: yes (Aeries sandbox)"] : []),
        `   Answer from the upload service: ${oneLine(file.message) || "none"}`,
        "",
      ]),
      "The attachments may contain student records. Do not forward them outside the district.",
      "This mailbox is not read; reply to the uploader instead.",
    ].join("\n"),
  };
}
