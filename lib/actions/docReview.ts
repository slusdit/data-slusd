"use server";

/**
 * The admin Settings tab's "Unrecognised documents" setting: who is emailed a file the
 * Document Upload page could not recognise. Admins only; changes are audited. Returns
 * { ok, error } instead of throwing, because a production build hides a thrown message.
 */
import prisma from "@/lib/db";
import { requireAdmin } from "@/lib/authGuard";
import { recordAudit } from "@/lib/auditLog";
import { parseReviewRecipients } from "@/lib/docReview";
import { DOC_REVIEW_KEY, getReviewRecipients } from "@/lib/docReviewMail";
import { mailConfigured, mailFrom, sendMail } from "@/lib/mailer";

type Result = { ok: true; addresses: string[] } | { ok: false; error: string };

export async function setDocReviewRecipients(input: string): Promise<Result> {
  let actor;
  try {
    actor = await requireAdmin();
  } catch {
    return { ok: false, error: "Admin access required." };
  }
  const parsed = parseReviewRecipients(input);
  if (!parsed.ok) return parsed;
  try {
    const before = await getReviewRecipients();
    const value = JSON.stringify(parsed.addresses);
    await prisma.appSetting.upsert({
      where: { key: DOC_REVIEW_KEY },
      update: { value, updatedBy: actor.id },
      create: { key: DOC_REVIEW_KEY, value, label: "Unrecognised document review email", updatedBy: actor.id },
    });
    await recordAudit({
      actor,
      action: "docReview.setRecipients",
      entity: "AppSetting",
      entityId: DOC_REVIEW_KEY,
      before: { addresses: before },
      after: { addresses: parsed.addresses },
    });
    return { ok: true, addresses: parsed.addresses };
  } catch (error) {
    console.error("Saving the document review addresses failed:", error);
    return { ok: false, error: "The addresses could not be saved. Try again." };
  }
}

/** Sends a short message, with no attachment, to the saved addresses to prove mail works. */
export async function sendDocReviewTest(): Promise<{ ok: true; sentTo: string[] } | { ok: false; error: string }> {
  let actor;
  try {
    actor = await requireAdmin();
  } catch {
    return { ok: false, error: "Admin access required." };
  }
  const to = await getReviewRecipients();
  if (to.length === 0) return { ok: false, error: "Save at least one address first." };
  if (!mailConfigured()) return { ok: false, error: "Mail is not set up on this server (SMTP settings in .env)." };
  try {
    await sendMail({
      to,
      subject: "Document Upload: test message",
      text: [
        "This is a test from the admin Settings tab.",
        `Files the Document Upload page cannot recognise will be emailed to this address from ${mailFrom()}, with the PDF attached.`,
        `Sent by ${actor.email ?? "an administrator"}.`,
      ].join("\n"),
    });
    return { ok: true, sentTo: to };
  } catch (error) {
    const reason = error instanceof Error ? error.message : "unknown error";
    console.error("Document review test email failed:", reason);
    // shown to an admin only: the mail server's reason is what they need to fix the setup
    return { ok: false, error: `The mail server refused it: ${reason.slice(0, 300)}` };
  }
}
