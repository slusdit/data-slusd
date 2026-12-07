"use client";
// The drop zone and results of the universal document upload page. Each dropped PDF goes
// to /api/fastapi/docs-upload on its own, one after another; the answer lists every
// student document found in it and whether it was filed (lib/docUpload.ts).
import { useEffect, useMemo, useState } from "react";
import { AlertTriangle, CheckCircle2, MailCheck, MailX, ChevronsDownUp, ChevronsUpDown, Download, FlaskConical, Loader2, XCircle } from "lucide-react";
import { Dropzone, DropzoneContent, DropzoneEmptyState } from "@/components/ui/shadcn-io/dropzone";
import { Accordion, AccordionContent, AccordionItem, AccordionTrigger } from "@/components/ui/accordion";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Switch } from "@/components/ui/switch";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { finishDocumentUpload, uploadDocument } from "@/lib/fastAPI";
import {
  AUTO_DETECT,
  MAX_UPLOAD_BYTES,
  MAX_UPLOAD_FILES,
  PROBLEM_HEADERS,
  formatPages,
  problemRows,
  toCsv,
  type DocType,
  type DocUploadResult,
  type UploadStatus,
} from "@/lib/docUpload";

type Props = {
  /** the document types the upload service files */
  types: DocType[];
  /** whether the user may send a test run (Aeries sandbox) */
  canTestRun: boolean;
};

type Item = {
  name: string;
  state: "waiting" | "working" | "done" | "failed";
  result?: DocUploadResult;
  /** the upload never reached the service, or was refused before it */
  error?: string;
};

const TONE: Record<UploadStatus, { box: string; text: string; label: string }> = {
  SUCCESS: {
    box: "border-green-200 bg-green-50 dark:border-green-800 dark:bg-green-950",
    text: "text-green-700 dark:text-green-300",
    label: "All filed",
  },
  PARTIAL_SUCCESS: {
    box: "border-yellow-300 bg-yellow-50 dark:border-yellow-700 dark:bg-yellow-950",
    text: "text-yellow-800 dark:text-yellow-200",
    label: "Partly filed",
  },
  ERROR: {
    box: "border-red-200 bg-red-50 dark:border-red-800 dark:bg-red-950",
    text: "text-red-700 dark:text-red-300",
    label: "Nothing filed",
  },
};

const plural = (count: number, word: string) => `${count} ${word}${count === 1 ? "" : "s"}`;

function downloadCsv(rows: string[][]) {
  const url = URL.createObjectURL(new Blob([toCsv([PROBLEM_HEADERS, ...rows])], { type: "text/csv;charset=utf-8;" }));
  const link = document.createElement("a");
  link.href = url;
  link.download = `Document_Upload_Problems_${new Date().toISOString().slice(0, 19).replace(/:/g, "-")}.csv`;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

const itemKey = (index: number) => `file-${index}`;

/** A file still in the queue: nothing to open yet. */
function PendingFile({ item }: { item: Item }) {
  return (
    <div className="flex items-center gap-3 rounded-md border p-3 text-sm">
      {item.state === "working" ? (
        <Loader2 className="h-4 w-4 shrink-0 animate-spin text-primary" />
      ) : (
        <span className="h-4 w-4 shrink-0 rounded-full border" />
      )}
      <span className="min-w-0 break-all font-medium">{item.name}</span>
      <span className="ml-auto shrink-0 text-muted-foreground">{item.state === "working" ? "Working…" : "Waiting"}</span>
    </div>
  );
}

/** A finished file: a heading that stays in view and the details it opens. */
function FileResult({ item, value }: { item: Item; value: string }) {
  const result = item.state === "done" ? item.result : undefined;
  const status: UploadStatus = result?.status ?? "ERROR";
  const tone = TONE[status];
  const Icon = status === "SUCCESS" ? CheckCircle2 : status === "ERROR" ? XCircle : AlertTriangle;
  // what needs attention first
  const documents = [...(result?.documents ?? [])].sort((a, b) => Number(a.uploaded) - Number(b.uploaded));
  const filed = documents.filter((doc) => doc.uploaded).length;

  return (
    <AccordionItem value={value} className={`overflow-hidden rounded-md border ${tone.box}`}>
      <AccordionTrigger className={`gap-3 px-3 py-2.5 text-sm hover:no-underline ${tone.text}`}>
        <span className="flex min-w-0 flex-1 flex-wrap items-center gap-2 text-left">
          <Icon className="h-4 w-4 shrink-0" />
          <span className="min-w-0 break-all font-semibold">{item.name}</span>
          <Badge variant="outline" className={tone.text}>
            {result ? tone.label : "Could not upload"}
          </Badge>
          {result?.testRun && (
            <Badge variant="outline" className="border-purple-400 text-purple-700 dark:text-purple-300">
              Test run: nothing was filed in Aeries
            </Badge>
          )}
        </span>
        {documents.length > 0 && (
          <span className="shrink-0 text-xs font-normal tabular-nums">
            {filed} of {documents.length} filed
          </span>
        )}
      </AccordionTrigger>
      <AccordionContent className="space-y-3 border-t bg-background px-3 pt-3 text-foreground">
        {!result && <p className="text-red-700 dark:text-red-300">{item.error ?? "Upload failed"}</p>}
        {result?.message && <p>{result.message}</p>}

        {(result?.review === "sent" || result?.review === "queued") && (
          <p className="flex items-start gap-2">
            <MailCheck className="mt-0.5 h-4 w-4 shrink-0 text-primary" />
            <span>
              <strong>
                {result.review === "sent"
                  ? "This file was sent to the data team to look at."
                  : "This file is being sent to the data team to look at."}
              </strong>{" "}
              You do not need to send it again. Nothing in it has been filed.
            </span>
          </p>
        )}
        {result?.review === "failed" && (
          <p className="flex items-start gap-2 text-red-700 dark:text-red-300">
            <MailX className="mt-0.5 h-4 w-4 shrink-0" />
            <span>
              <strong>This file could not be sent to the data team.</strong> Nothing in it has been filed. Please email
              the file to them yourself.
            </span>
          </p>
        )}

        {result && result.unrecognizedPages.length > 0 && result.review !== "sent" && result.review !== "queued" && (
          <p>
            <strong>
              {plural(result.unrecognizedPages.length, "page")} not recognised: {formatPages(result.unrecognizedPages)}.
            </strong>{" "}
            <span className="text-muted-foreground">
              These pages of the file were not filed for anyone. Check them and, if they are a known form, upload them
              again with the document type chosen.
            </span>
          </p>
        )}

        {result && result.otherErrors.length > 0 && (
          <ul className="list-disc space-y-1 pl-5 text-red-700 dark:text-red-300">
            {result.otherErrors.map((problem, index) => (
              <li key={index}>
                {problem.studentId && <span className="font-mono">{problem.studentId}: </span>}
                {problem.message}
              </li>
            ))}
          </ul>
        )}

        {documents.length > 0 && (
          <div className="overflow-x-auto">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Result</TableHead>
                  <TableHead>Student ID</TableHead>
                  <TableHead>Student</TableHead>
                  <TableHead>Document</TableHead>
                  <TableHead>Name in Aeries</TableHead>
                  <TableHead className="text-right">Pages</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {documents.map((doc, index) => (
                  <TableRow key={index} className={doc.uploaded ? "" : "bg-red-50 dark:bg-red-950/40"}>
                    <TableCell className="min-w-40">
                      {doc.uploaded ? (
                        <span className="flex items-center gap-1.5 text-green-700 dark:text-green-400">
                          <CheckCircle2 className="h-4 w-4 shrink-0" /> Filed
                        </span>
                      ) : (
                        <span className="flex items-start gap-1.5 text-red-700 dark:text-red-300">
                          <XCircle className="mt-0.5 h-4 w-4 shrink-0" />
                          <span>
                            <span className="font-semibold">Not filed</span>
                            {doc.error && <span className="block text-xs">{doc.error}</span>}
                          </span>
                        </span>
                      )}
                    </TableCell>
                    <TableCell className="font-mono">{doc.studentId.startsWith("unknown_") ? "Not read" : doc.studentId}</TableCell>
                    <TableCell>{doc.studentName || <span className="text-muted-foreground">—</span>}</TableCell>
                    <TableCell>{doc.documentType}</TableCell>
                    <TableCell className="break-all">{doc.documentName}</TableCell>
                    <TableCell className="text-right tabular-nums">{doc.pages ?? ""}</TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
        )}
      </AccordionContent>
    </AccordionItem>
  );
}

export default function DocumentUploadDropzone({ types, canTestRun }: Props) {
  const [type, setType] = useState(AUTO_DETECT);
  const [testRun, setTestRun] = useState(false);
  const [files, setFiles] = useState<File[] | undefined>();
  const [items, setItems] = useState<Item[]>([]);
  const [rejected, setRejected] = useState<string | null>(null);
  /** finished files the user has closed; every other finished file is open */
  const [collapsed, setCollapsed] = useState<string[]>([]);

  const working = items.some((item) => item.state === "waiting" || item.state === "working");

  // Leaving mid-upload loses the answer, and uploading again files the documents twice.
  useEffect(() => {
    if (!working) return;
    const warn = (event: BeforeUnloadEvent) => event.preventDefault();
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [working]);

  const handleDrop = async (dropped: File[]) => {
    if (working || !type || dropped.length === 0) return;
    // one id for the drop, so the files nothing is recognised in are emailed together
    const batchId = crypto.randomUUID();
    const options = { documentType: type === AUTO_DETECT ? undefined : type, testRun: canTestRun && testRun, batchId };
    let queued = false;
    setRejected(null);
    setCollapsed([]);
    setFiles(dropped);
    setItems(dropped.map((file) => ({ name: file.name, state: "waiting" })));
    const update = (index: number, change: Partial<Item>) =>
      setItems((current) => current.map((item, i) => (i === index ? { ...item, ...change } : item)));

    for (let index = 0; index < dropped.length; index++) {
      update(index, { state: "working" });
      try {
        const result = await uploadDocument(dropped[index], options);
        if (result.review === "queued") queued = true;
        update(index, { state: "done", result });
      } catch (error) {
        update(index, { state: "failed", error: error instanceof Error ? error.message : "Upload failed" });
      }
    }

    if (!queued) return;
    try {
      const notSent = await finishDocumentUpload(batchId);
      setItems((current) =>
        current.map((item) =>
          item.result?.review === "queued"
            ? { ...item, result: { ...item.result, review: notSent.includes(item.name) ? "failed" : "sent" } }
            : item
        )
      );
    } catch {
      // the answer was lost, not the email: the server sends what it holds after a few minutes
    }
  };

  const summary = useMemo(() => {
    const finished = items.filter((item) => item.state === "done" || item.state === "failed");
    const documents = finished.flatMap((item) => item.result?.documents ?? []);
    const problems = finished.flatMap((item) =>
      item.result ? problemRows(item.name, item.result) : [[item.name, "", "", "", "", item.error ?? "Upload failed"]]
    );
    return {
      filed: documents.filter((doc) => doc.uploaded).length,
      notFiled: documents.filter((doc) => !doc.uploaded).length,
      problems,
    };
  }, [items]);

  const position = items.findIndex((item) => item.state === "working");
  const finishedKeys = items.flatMap((item, index) => (item.state === "done" || item.state === "failed" ? [itemKey(index)] : []));
  const openKeys = finishedKeys.filter((key) => !collapsed.includes(key));

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-end gap-x-8 gap-y-4">
        <div className="space-y-1.5">
          <Label htmlFor="document-type">Document type</Label>
          <Select value={type} onValueChange={setType} disabled={working}>
            <SelectTrigger id="document-type" className="w-72">
              <SelectValue placeholder="Choose a document type" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value={AUTO_DETECT}>Detect automatically</SelectItem>
              {types.map((option) => (
                <SelectItem key={option.key} value={option.key}>
                  {option.name}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          <p className="max-w-md text-xs text-muted-foreground">
            {type === AUTO_DETECT
              ? "Each page is identified for you, so one file can mix document types. Choose a type only for a file that is not recognised."
              : "Every page of each file is treated as this type."}
          </p>
        </div>

        {canTestRun && (
          <div className="flex items-center gap-2 pb-6">
            <Switch id="test-run" checked={testRun} onCheckedChange={setTestRun} disabled={working} />
            <Label htmlFor="test-run">Test run</Label>
          </div>
        )}
      </div>

      {canTestRun && testRun && (
        <div className="flex items-start gap-2 rounded-md border border-purple-400 bg-purple-50 p-3 text-sm text-purple-900 dark:bg-purple-950 dark:text-purple-200">
          <FlaskConical className="mt-0.5 h-4 w-4 shrink-0" />
          <p>
            <strong>Test run is on.</strong> Files go to the Aeries sandbox and nothing is filed on student records.
            Turn it off to upload for real.
          </p>
        </div>
      )}

      <div
        className={`mx-auto w-full max-w-xl rounded-md border-2 ${
          canTestRun && testRun ? "border-dashed border-purple-400" : "border-primary/50"
        } ${type ? "" : "opacity-50"}`}
      >
        <Dropzone
          accept={{ "application/pdf": [".pdf"] }}
          maxFiles={MAX_UPLOAD_FILES}
          maxSize={MAX_UPLOAD_BYTES}
          onDrop={handleDrop}
          onError={(error) => setRejected(error.message || "Those files cannot be uploaded")}
          src={files}
          disabled={working || !type}
        >
          <DropzoneEmptyState />
          <DropzoneContent />
        </Dropzone>
      </div>

      {rejected && (
        <p role="alert" className="text-center text-sm text-red-700 dark:text-red-300">
          Nothing was uploaded: {rejected}. PDF files only, up to 10 MB each and {MAX_UPLOAD_FILES} at a time.
        </p>
      )}

      {working && (
        <div
          role="status"
          className="rounded-md border border-blue-200 bg-blue-50 p-4 text-sm text-blue-800 dark:border-blue-800 dark:bg-blue-950 dark:text-blue-200"
        >
          <p className="font-medium">
            Working on file {position + 1} of {items.length}…
          </p>
          <p>
            A file with many pages can take a minute or more. Keep this page open and do not upload the same file
            again while it is working.
          </p>
        </div>
      )}

      {items.length > 0 && (
        <div className="space-y-3" aria-live="polite">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <p className="text-sm font-medium">
              {plural(summary.filed, "document")} filed
              {summary.notFiled > 0 && `, ${summary.notFiled} not filed`}
              {items.length > 1 && ` from ${working ? `${finishedKeys.length} of ` : ""}${items.length} files`}
            </p>
            <div className="flex flex-wrap items-center gap-2">
              {finishedKeys.length > 1 && (
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() => setCollapsed(openKeys.length > 0 ? finishedKeys : [])}
                >
                  {openKeys.length > 0 ? (
                    <ChevronsDownUp className="mr-2 h-4 w-4" />
                  ) : (
                    <ChevronsUpDown className="mr-2 h-4 w-4" />
                  )}
                  {openKeys.length > 0 ? "Collapse all" : "Expand all"}
                </Button>
              )}
              {!working && summary.problems.length > 0 && (
                <Button variant="outline" size="sm" onClick={() => downloadCsv(summary.problems)}>
                  <Download className="mr-2 h-4 w-4" />
                  Download problems (CSV)
                </Button>
              )}
            </div>
          </div>
          <Accordion
            type="multiple"
            value={openKeys}
            onValueChange={(open) => setCollapsed(finishedKeys.filter((key) => !open.includes(key)))}
            className="space-y-2"
          >
            {items.map((item, index) =>
              item.state === "done" || item.state === "failed" ? (
                <FileResult key={index} item={item} value={itemKey(index)} />
              ) : (
                <PendingFile key={index} item={item} />
              )
            )}
          </Accordion>
        </div>
      )}
    </div>
  );
}
