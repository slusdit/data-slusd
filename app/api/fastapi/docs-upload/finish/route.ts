import { NextRequest, NextResponse } from "next/server";
import { getSessionUser } from "@/lib/authGuard";
import { finishReview } from "@/lib/docReviewMail";
import { userCanUploadDocuments } from "@/lib/docUpload";

/**
 * The Document Upload page calls this once after the last file of a drop: the files of
 * that drop no known form was found in go out as one email (lib/docReviewMail.ts).
 * Answers { sent, failed } where failed lists the names of files that were not emailed.
 * A batch is the caller's own: the key includes their user id.
 */
export async function POST(request: NextRequest) {
  const user = await getSessionUser();
  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  if (!userCanUploadDocuments(user)) {
    return NextResponse.json({ error: "Document upload access required" }, { status: 403 });
  }
  const body = (await request.json().catch(() => null)) as { batchId?: unknown } | null;
  const batchId = body?.batchId;
  if (typeof batchId !== "string" || !/^[A-Za-z0-9-]{8,64}$/.test(batchId)) {
    return NextResponse.json({ error: "Unknown upload" }, { status: 400 });
  }
  return NextResponse.json(await finishReview(user.id, batchId));
}
