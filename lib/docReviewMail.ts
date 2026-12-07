import "server-only";

import prisma from "./db";
import {
  MAX_REVIEW_EMAIL_BYTES,
  MAX_REVIEW_EMAIL_FILES,
  REVIEW_EMAILS_PER_HOUR,
  normalizeReviewRecipients,
  reviewEmail,
  type ReviewFile,
} from "./docReview";
import { mailConfigured, sendMail } from "./mailer";
import { checkRateLimit } from "./rateLimit";

/** AppSetting holding the addresses, as a JSON list (admin Settings tab). */
export const DOC_REVIEW_KEY = "docUploadReviewEmail";

/** Who unrecognised files are emailed to. Empty means the feature is off. */
export async function getReviewRecipients(): Promise<string[]> {
  try {
    const row = await prisma.appSetting.findUnique({ where: { key: DOC_REVIEW_KEY }, select: { value: true } });
    return row ? normalizeReviewRecipients(JSON.parse(row.value)) : [];
  } catch (error) {
    console.error("Reading the document review setting failed:", error instanceof Error ? error.message : error);
    return [];
  }
}

// One email per drop, not per file. The page sends each file of a drop in its own request
// with the same batch id; the unrecognised ones are held here, in memory only (they can
// hold student records, so nothing is written to disk), and go out as one email when the
// page says the drop is finished. If the page never says so (tab closed), the batch is
// sent after a few idle minutes. A batch too big for one message goes out in parts.

type Uploader = { id: string; name: string; email: string };
type Held = ReviewFile & { content: Buffer };
type Batch = {
  uploader: Uploader;
  files: Held[];
  bytes: number;
  part: number;
  sent: number;
  /** names of files that should have been emailed and were not */
  failed: string[];
  timer?: ReturnType<typeof setTimeout>;
};

const IDLE_MS = 5 * 60 * 1000;
const batches = new Map<string, Batch>();
const batchKey = (userId: string, batchId: string) => `${userId}:${batchId}`;

/** Sends what the batch holds as one email. Never throws. */
async function sendPart(batch: Batch): Promise<void> {
  const files = batch.files;
  if (files.length === 0) return;
  batch.files = [];
  batch.bytes = 0;
  batch.part += 1;
  const fail = (why: string) => {
    // file names can carry student names: only the count is logged
    console.error(`Unrecognised documents not emailed (${files.length} file(s)): ${why}`);
    batch.failed.push(...files.map((file) => file.fileName));
  };

  const to = await getReviewRecipients();
  if (to.length === 0) return fail("no review address is set");
  const limit = checkRateLimit(`docs-review:${batch.uploader.id}`, { maxRequests: REVIEW_EMAILS_PER_HOUR, windowSeconds: 3600 });
  if (!limit.success) return fail(`user ${batch.uploader.id} is over ${REVIEW_EMAILS_PER_HOUR} emails an hour`);
  try {
    await sendMail({
      to,
      ...reviewEmail({ uploaderName: batch.uploader.name, uploaderEmail: batch.uploader.email, files, part: batch.part }),
      attachments: files.map((file) => ({
        filename: file.fileName.replace(/[\r\n"\\/]+/g, "_").slice(0, 150) || "document.pdf",
        content: file.content,
        contentType: "application/pdf",
      })),
    });
    batch.sent += files.length;
  } catch (error) {
    fail(error instanceof Error ? error.message : "send failed");
  }
}

/** "off": nobody to send to. "queued": held for the drop's one email. "sent": gone on its own. "failed": it will not go. */
export type HoldOutcome = "queued" | "sent" | "failed" | "off";

/**
 * Holds an unrecognised file for its drop's email. Without a batch id the file goes out
 * on its own straight away. Never throws: the upload's answer goes back either way.
 */
export async function holdForReview(uploader: Uploader, batchId: string, file: File, details: ReviewFile): Promise<HoldOutcome> {
  if ((await getReviewRecipients()).length === 0) return "off";
  if (!mailConfigured()) {
    console.error("Unrecognised document not emailed: mail is not configured on this server");
    return "failed";
  }
  let content: Buffer;
  try {
    content = Buffer.from(await file.arrayBuffer());
  } catch {
    return "failed";
  }

  if (!batchId) {
    const single: Batch = { uploader, files: [{ ...details, content }], bytes: content.length, part: 0, sent: 0, failed: [] };
    await sendPart(single);
    return single.failed.length > 0 ? "failed" : "sent";
  }

  const key = batchKey(uploader.id, batchId);
  let batch = batches.get(key);
  if (!batch) {
    batch = { uploader, files: [], bytes: 0, part: 0, sent: 0, failed: [] };
    batches.set(key, batch);
  }
  // one message has to stay under the mail server's size limit
  if (batch.files.length >= MAX_REVIEW_EMAIL_FILES || batch.bytes + content.length > MAX_REVIEW_EMAIL_BYTES) {
    await sendPart(batch);
  }
  batch.files.push({ ...details, content });
  batch.bytes += content.length;

  clearTimeout(batch.timer);
  batch.timer = setTimeout(() => void finishReview(uploader.id, batchId), IDLE_MS);
  batch.timer.unref?.();
  return "queued";
}

/** The drop is over: send what is held and say how it went. */
export async function finishReview(userId: string, batchId: string): Promise<{ sent: number; failed: string[] }> {
  const key = batchKey(userId, batchId);
  const batch = batches.get(key);
  if (!batch) return { sent: 0, failed: [] };
  clearTimeout(batch.timer);
  batches.delete(key);
  await sendPart(batch);
  return { sent: batch.sent, failed: batch.failed };
}
