import { FileStack, Info, Upload } from "lucide-react";
import { auth } from "@/auth";
import AccessDenied from "@/app/components/AccessDenied";
import DocumentUploadDropzone from "@/app/components/DocumentUploadDropzone";
import PageHeader from "@/app/components/PageHeader";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { MAX_UPLOAD_FILES, docTypesFor,userCanUploadDocuments, userMayAutoDetect, userMayTestRun } from "@/lib/docUpload";
import { getDocumentTypes } from "@/lib/fastapi-server";

export const metadata = { title: "Document Upload" };

/** What an upload does to the documents a student already has, per type. */
const REPLACES: { keys: string[]; type: string; effect: string }[] = [
  {
    keys: ["IEP"],
    type: "IEP at a Glance",
    effect: "Replaces the student's previous IEP at a Glance. Only the latest is kept.",
  },
  {
    keys: ["RECLASS"],
    type: "Reclassification",
    effect: "Replaces the student's previous reclassification documents. RFEP Monitoring forms are not touched.",
  },
  {
    keys: ["RFEP_MONITORING"],
    type: "RFEP Monitoring",
    effect: "Earlier forms are kept. Uploading the same form again replaces that one form, so nothing is doubled.",
  },
];

// Universal document upload: one drop area for every student document type the FastAPI
// service files in Aeries. Who may file which type follows the IEP and RFEP upload pages'
// roles (lib/docUpload.ts); the proxy route checks it again.
export default async function DocumentUploadPage() {
  const session = await auth();
  const user = session?.user;
  if (!userCanUploadDocuments(user)) {
    return <AccessDenied />;
  }

  const allTypes = await getDocumentTypes();
  const types = docTypesFor(user, allTypes);
  if (types.length === 0) {
    return <AccessDenied />;
  }
  const canAutoDetect = userMayAutoDetect(user, allTypes);
  const replaces = REPLACES.filter((row) => row.keys.some((key) => types.some((type) => type.key === key)));

  return (
    <div className="container mx-auto max-w-5xl px-4 py-6">
      <PageHeader
        title="Document Upload"
        description="File student documents in Aeries from one place"
        icon={<FileStack className="h-6 w-6" />}
      />

      <Card className="mb-6">
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Info className="h-5 w-5 text-blue-600" />
            Before you upload
          </CardTitle>
          <CardDescription>
            {canAutoDetect
              ? "Drop a PDF and each page is identified, split into one document per student and filed. A file can hold one form or hundreds, of one type or several."
              : "Drop a PDF and it is split into one document per student and filed. A file can hold one form or hundreds."}
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4 text-sm">
          <ul className="list-disc space-y-1 pl-5 text-muted-foreground">
            <li>PDF files only, up to 10 MB each and {MAX_UPLOAD_FILES} files at a time.</li>
            <li>Each form must show the student ID. A student who is not found, or is inactive, is not filed.</li>
            {types.some((type) => type.key === "IEP") && (
              <li>An IEP at a Glance with a blank IEP date is not filed. Correct it in SEIS and upload it again.</li>
            )}
          </ul>
          {replaces.length > 0 && (
            <div>
              <p className="mb-2 font-semibold">What happens to documents a student already has</p>
              <dl className="grid gap-x-4 gap-y-2 sm:grid-cols-[11rem_1fr]">
                {replaces.map((row) => (
                  <div key={row.type} className="contents">
                    <dt className="font-medium">{row.type}</dt>
                    <dd className="text-muted-foreground">{row.effect}</dd>
                  </div>
                ))}
              </dl>
            </div>
          )}
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Upload className="h-5 w-5 text-primary" />
            Upload documents
          </CardTitle>
          <CardDescription>Drag and drop PDF files or click to browse. Filing starts as soon as you drop them.</CardDescription>
        </CardHeader>
        <CardContent>
          <DocumentUploadDropzone types={types} canAutoDetect={canAutoDetect} canTestRun={userMayTestRun(user)} />
        </CardContent>
      </Card>
    </div>
  );
}
