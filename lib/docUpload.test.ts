import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  FALLBACK_DOC_TYPES,
  docTypesFor,
  formatPages,
  problemRows,
  readDocTypes,
  readUploadResponse,
  toCsv,
  userCanUploadDocType,
  userCanUploadDocuments,
  userMayAutoDetect,
  userMayTestRun,
} from "./docUpload";

const keys = (types: { key: string }[]) => types.map((type) => type.key);

describe("who may file which type", () => {
  it("follows the IEP and RFEP upload pages", () => {
    assert.deepEqual(keys(docTypesFor({ roles: ["IEPUPLOAD"] }, FALLBACK_DOC_TYPES)), ["IEP"]);
    assert.deepEqual(keys(docTypesFor({ roles: ["SPED"] }, FALLBACK_DOC_TYPES)), ["IEP"]);
    assert.deepEqual(keys(docTypesFor({ roles: ["RFEPUPLOAD"] }, FALLBACK_DOC_TYPES)), ["RECLASS", "RFEP_MONITORING"]);
    assert.deepEqual(docTypesFor({ roles: ["TEACHER"] }, FALLBACK_DOC_TYPES), []);
    assert.equal(docTypesFor({ admin: true }, FALLBACK_DOC_TYPES).length, 3);
  });

  it("follows a change made on the Page access tab", () => {
    const user = { roles: ["COUNSELOR"], pageRoles: { "rfep-upload": ["COUNSELOR"] } };
    assert.equal(userCanUploadDocType(user, "RFEP_MONITORING"), true);
    assert.equal(userCanUploadDocType(user, "IEP"), false);
    assert.equal(userCanUploadDocType({ roles: ["RFEPUPLOAD"], pageRoles: { "rfep-upload": [] } }, "RECLASS"), false);
  });

  it("keeps a type it does not know for admins", () => {
    assert.equal(userCanUploadDocType({ roles: ["SPED", "RFEPUPLOAD"] }, "504_PLAN"), false);
    assert.equal(userCanUploadDocType({ roles: ["SUPERADMIN"] }, "504_PLAN"), true);
    assert.equal(userCanUploadDocType(null, "IEP"), false);
  });

  it("opens the page for anyone with at least one type", () => {
    assert.equal(userCanUploadDocuments({ roles: ["RFEPUPLOAD"] }), true);
    assert.equal(userCanUploadDocuments({ roles: ["IEPUPLOAD"] }), true);
    assert.equal(userCanUploadDocuments({ roles: ["PRINCIPAL"] }), false);
    assert.equal(userCanUploadDocuments(null), false);
  });

  it("allows detection only when every detectable type is allowed", () => {
    assert.equal(userMayAutoDetect({ roles: ["IEPUPLOAD", "RFEPUPLOAD"] }, FALLBACK_DOC_TYPES), true);
    assert.equal(userMayAutoDetect({ roles: ["RFEPUPLOAD"] }, FALLBACK_DOC_TYPES), false);
    assert.equal(userMayAutoDetect({ roles: ["IEPUPLOAD"] }, FALLBACK_DOC_TYPES), false);
    const withNewType = [...FALLBACK_DOC_TYPES, { key: "504_PLAN", name: "504 Plans" }];
    assert.equal(userMayAutoDetect({ roles: ["IEPUPLOAD", "RFEPUPLOAD"] }, withNewType), false);
    assert.equal(userMayAutoDetect({ admin: true }, withNewType), true);
    assert.equal(userMayAutoDetect({ admin: true }, []), false);
  });

  it("keeps test runs for admins", () => {
    assert.equal(userMayTestRun({ admin: true }), true);
    assert.equal(userMayTestRun({ roles: ["SPED", "RFEPUPLOAD"] }), false);
  });
});

describe("readDocTypes", () => {
  it("lists every category except GENERAL", () => {
    const body = {
      status: "SUCCESS",
      categories: {
        IEP: { code: "11", name: "IEP Documents" },
        RECLASS: { code: "06", name: "Reclassification Documents" },
        RFEP_MONITORING: { code: "06" },
        GENERAL: { code: "99", name: "General Documents" },
        "bad key": { name: "x" },
      },
    };
    assert.deepEqual(readDocTypes(body), [
      { key: "IEP", name: "IEP Documents" },
      { key: "RECLASS", name: "Reclassification Documents" },
      { key: "RFEP_MONITORING", name: "RFEP_MONITORING" },
    ]);
    assert.deepEqual(readDocTypes(null), []);
    assert.deepEqual(readDocTypes({ categories: [] }), []);
  });
});

const PARTIAL = {
  status: "PARTIAL_SUCCESS",
  message: "Filed 2 of 3 document(s); 1 page(s) not recognised",
  test_run: false,
  total_documents: 3,
  uploaded_documents: 2,
  extracted_docs: [
    { file: "a.pdf", stu_id: "123456", student_name: "Doe, Jane", document_type: "RFEP Monitoring Tier 2", pages: 2, handler: "RFEP_MONITORING", document_name: "RFEP Monitoring Tier 2 - ID101", uploaded: true },
    { file: "b.pdf", stu_id: "654321", student_name: "Unknown", document_type: "IEP At A Glance", pages: 4, handler: "IEP", document_name: "IEP At A Glance 03/05/2026 #654321", uploaded: true },
    { file: "c.pdf", stu_id: "111111", student_name: "Unknown", document_type: "IEP At A Glance", pages: 3, handler: "IEP", document_name: "IEP At A Glance unknown_date #111111", uploaded: false },
  ],
  errors: [{ message: "Invalid IEP date format for student 111111", stu_id: "111111", student_name: "Unknown", handler: "IEP" }],
  unrecognized_pages: [1],
};

describe("readUploadResponse", () => {
  it("reads a 207 as partial and puts each error on its document", () => {
    const result = readUploadResponse(207, PARTIAL);
    assert.equal(result.status, "PARTIAL_SUCCESS");
    assert.equal(result.documents.length, 3);
    assert.deepEqual(result.documents.map((doc) => doc.uploaded), [true, true, false]);
    assert.equal(result.documents[2].error, "Invalid IEP date format for student 111111");
    assert.equal(result.documents[1].studentName, "", "Unknown is shown as no name");
    assert.equal(result.documents[0].studentName, "Doe, Jane");
    assert.deepEqual(result.otherErrors, []);
    assert.deepEqual(result.unrecognizedPages, [1]);
    assert.equal(result.testRun, false);
  });

  it("matches two errors for one student to two documents", () => {
    const doc = { stu_id: "5", handler: "RFEP_MONITORING", uploaded: false };
    const result = readUploadResponse(422, {
      status: "ERROR",
      message: "Nothing filed",
      extracted_docs: [doc, doc],
      errors: [
        { message: "first", stu_id: "5", handler: "RFEP_MONITORING" },
        { message: "second", stu_id: "5", handler: "RFEP_MONITORING" },
        { message: "stray", stu_id: "9", handler: "IEP" },
      ],
    });
    assert.deepEqual(result.documents.map((d) => d.error), ["first", "second"]);
    assert.deepEqual(result.otherErrors.map((e) => e.message), ["stray"]);
    assert.equal(result.status, "ERROR");
  });

  it("does not call it a success when something was not filed", () => {
    const result = readUploadResponse(200, { ...PARTIAL, status: "SUCCESS" });
    assert.equal(result.status, "PARTIAL_SUCCESS");
    const none = readUploadResponse(200, { status: "SUCCESS", message: "ok", extracted_docs: [] });
    assert.equal(none.status, "ERROR");
  });

  it("reads a clean success and the test run flag", () => {
    const result = readUploadResponse(200, {
      status: "SUCCESS",
      message: "Filed 1 of 1 document(s)",
      test_run: true,
      extracted_docs: [PARTIAL.extracted_docs[0]],
      errors: [],
      unrecognized_pages: [],
    });
    assert.equal(result.status, "SUCCESS");
    assert.equal(result.testRun, true);
  });

  it("reads the short error bodies", () => {
    const tooLarge = readUploadResponse(413, { status: "ERROR", message: "File too large" });
    assert.equal(tooLarge.status, "ERROR");
    assert.equal(tooLarge.message, "File too large");
    assert.deepEqual(tooLarge.documents, []);
  });

  it("reads FastAPI's own errors, which have no status", () => {
    assert.equal(readUploadResponse(401, { detail: "Could not validate credentials" }).message, "Could not validate credentials");
    const invalid = readUploadResponse(422, { detail: [{ loc: ["body", "file"], msg: "Field required" }] });
    assert.equal(invalid.status, "ERROR");
    assert.match(invalid.message, /HTTP 422/);
    assert.equal(readUploadResponse(502, "<html>").status, "ERROR");
    assert.equal(readUploadResponse(500, null).status, "ERROR");
  });
});

describe("the problems file", () => {
  it("lists documents not filed and stray pages", () => {
    const rows = problemRows("batch.pdf", readUploadResponse(207, PARTIAL));
    assert.equal(rows.length, 2);
    assert.deepEqual(rows[0], ["batch.pdf", "111111", "", "IEP At A Glance", "IEP At A Glance unknown_date #111111", "Invalid IEP date format for student 111111"]);
    assert.equal(rows[1][5], "Pages not recognised: 1");
  });

  it("has one row for a file that failed outright, none for a clean one", () => {
    assert.deepEqual(problemRows("x.pdf", readUploadResponse(400, { status: "ERROR", message: "Not a PDF" })), [
      ["x.pdf", "", "", "", "", "Not a PDF"],
    ]);
    const clean = readUploadResponse(200, { status: "SUCCESS", extracted_docs: [PARTIAL.extracted_docs[0]] });
    assert.deepEqual(problemRows("x.pdf", clean), []);
  });

  it("formats pages and CSV cells", () => {
    assert.equal(formatPages([3, 1, 2, 7, 9, 10]), "1-3, 7, 9-10");
    assert.equal(formatPages([]), "");
    assert.equal(toCsv([["a", 'say "hi"', "x,y"], ["=SUM(A1)", "-1", "ok"]]), 'a,"say ""hi""","x,y"\r\n\'=SUM(A1),\'-1,ok');
  });
});
