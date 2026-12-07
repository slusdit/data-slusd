import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { needsReview, normalizeReviewRecipients, parseReviewRecipients, reviewEmail } from "./docReview";
import { readUploadResponse } from "./docUpload";

describe("review recipients", () => {
  it("reads addresses split by commas, semicolons, spaces or lines", () => {
    assert.deepEqual(parseReviewRecipients("A@slusd.us, b@slusd.us;c@slusd.us\n a@slusd.us "), {
      ok: true,
      addresses: ["a@slusd.us", "b@slusd.us", "c@slusd.us"],
    });
    assert.deepEqual(parseReviewRecipients(""), { ok: true, addresses: [] });
  });

  it("refuses anything outside the district, or not an address", () => {
    assert.equal(parseReviewRecipients("someone@gmail.com").ok, false);
    assert.equal(parseReviewRecipients("a@slusd.us, x@slusd.us.example.com").ok, false);
    assert.equal(parseReviewRecipients("not-an-address").ok, false);
    assert.equal(parseReviewRecipients(null).ok, false);
    assert.equal(parseReviewRecipients("a@slusd.us b@slusd.us c@slusd.us d@slusd.us e@slusd.us f@slusd.us").ok, false);
  });

  it("trusts a saved setting only when every address passes", () => {
    assert.deepEqual(normalizeReviewRecipients(["a@slusd.us", "b@slusd.us"]), ["a@slusd.us", "b@slusd.us"]);
    assert.deepEqual(normalizeReviewRecipients(["a@slusd.us", "x@evil.example"]), []);
    assert.deepEqual(normalizeReviewRecipients("a@slusd.us"), []);
    assert.deepEqual(normalizeReviewRecipients(null), []);
  });
});

describe("needsReview", () => {
  it("is for a file with no known document in it", () => {
    const nothing = readUploadResponse(422, { status: "ERROR", message: "No known documents found", unrecognized_pages: [1, 2] });
    assert.equal(needsReview(nothing), true);
  });

  it("is not for a file that was partly recognised, failed for another reason, or was fine", () => {
    const doc = { stu_id: "1", handler: "IEP", uploaded: true };
    assert.equal(needsReview(readUploadResponse(207, { status: "PARTIAL_SUCCESS", extracted_docs: [doc], unrecognized_pages: [3] })), false);
    assert.equal(needsReview(readUploadResponse(200, { status: "SUCCESS", extracted_docs: [doc] })), false);
    assert.equal(needsReview(readUploadResponse(400, { status: "ERROR", message: "Only PDF files are supported" })), false);
    assert.equal(needsReview(readUploadResponse(500, { status: "ERROR", message: "Database problem" })), false);
    const notFiled = { stu_id: "1", handler: "IEP", uploaded: false };
    assert.equal(needsReview(readUploadResponse(422, { status: "ERROR", extracted_docs: [notFiled], unrecognized_pages: [2] })), false);
  });
});

describe("reviewEmail", () => {
  const file = { fileName: "one.pdf", pages: 3, documentType: "", testRun: false, message: "No known documents found in the uploaded PDF." };

  it("lists every file of the drop in one message", () => {
    const mail = reviewEmail({
      uploaderName: "Pat Lee",
      uploaderEmail: "plee@slusd.us",
      files: [file, { ...file, fileName: "two.pdf", pages: 1, documentType: "IEP", testRun: true }],
    });
    assert.equal(mail.subject, "Document Upload: 2 files not recognised (from Pat Lee)");
    assert.match(mail.text, /Uploaded by: Pat Lee <plee@slusd\.us>/);
    assert.match(mail.text, /1\. one\.pdf\n   Pages: 3\n   Document type chosen: Detect automatically\n   Answer/);
    assert.match(mail.text, /2\. two\.pdf\n   Pages: 1\n   Document type chosen: IEP\n   Test run: yes/);
  });

  it("words a single file and a later part", () => {
    const one = reviewEmail({ uploaderName: "", uploaderEmail: "plee@slusd.us", files: [file] });
    assert.equal(one.subject, "Document Upload: file not recognised (from plee@slusd.us)");
    const later = reviewEmail({ uploaderName: "Pat Lee", uploaderEmail: "", files: [file], part: 2 });
    assert.equal(later.subject, "Document Upload: file not recognised (from Pat Lee, part 2)");
    assert.match(later.text, /other parts/);
  });

  it("keeps a file name on one line", () => {
    const mail = reviewEmail({ uploaderName: "Pat Lee", uploaderEmail: "", files: [{ ...file, fileName: "odd\r\nBcc: x@evil.example.pdf" }] });
    assert.match(mail.text, /1\. odd Bcc: x@evil\.example\.pdf\n/);
  });
});
