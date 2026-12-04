import "server-only";
import { FALLBACK_DOC_TYPES, readDocTypes, type DocType } from "@/lib/docUpload";

/**
 * Server-side client for the FastAPI service. The service credentials and the
 * minted token never leave the server (finding S6); browser code talks only to
 * the /api/fastapi/* proxy routes.
 */

function serviceUrl(): string {
  const base = process.env.FAST_API_URL;
  if (!base) throw new Error("FAST_API_URL is not configured");
  return base.replace(/\/+$/, "");
}

/** Mint a short-lived service token using the server-only credentials. */
export async function getFastApiToken(): Promise<string> {
  const response = await fetch(`${serviceUrl()}/token/`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      username: process.env.FAST_API_USER,
      password: process.env.FAST_API_PASSWORD,
    }),
    cache: "no-store",
  });
  if (!response.ok) {
    throw new Error(`FastAPI token request failed: ${response.status}`);
  }
  const data = (await response.json()) as { token?: string };
  if (!data.token) {
    throw new Error("FastAPI token response did not include a token");
  }
  return data.token;
}

/** POST multipart form data to a FastAPI endpoint with a fresh service token. */
export async function postFastApiForm(path: string, form: FormData): Promise<unknown> {
  const token = await getFastApiToken();
  const response = await fetch(`${serviceUrl()}${path}`, {
    method: "POST",
    headers: { Authorization: `Bearer ${token}` },
    body: form,
    cache: "no-store",
  });
  if (!response.ok) {
    throw new Error(`FastAPI error: ${response.status}`);
  }
  return response.json();
}

export type FastApiAnswer = { status: number; body: unknown };

/**
 * POST multipart form data and hand back the status code and body whatever they are: the
 * document endpoints say what happened in the body of a 207, 400, 413, 422 or 500 too.
 * `form` is called for each attempt. A 401 is retried once with a new token (nothing is
 * written without one); nothing else is retried, because a retry files documents again.
 * Throws only when the service cannot be reached or does not answer.
 */
export async function sendFastApiForm(path: string, form: () => FormData): Promise<FastApiAnswer> {
  let response: Response | undefined;
  for (let attempt = 0; attempt < 2; attempt++) {
    const token = await getFastApiToken();
    response = await fetch(`${serviceUrl()}${path}`, {
      method: "POST",
      headers: { Authorization: `Bearer ${token}` },
      body: form(),
      cache: "no-store",
    });
    if (response.status !== 401) break;
  }
  const status = response!.status;
  const body: unknown = await response!.json().catch(() => null);
  return { status, body };
}

/** GET a JSON document from the FastAPI service. */
export async function getFastApiJson(path: string): Promise<unknown> {
  const token = await getFastApiToken();
  const response = await fetch(`${serviceUrl()}${path}`, {
    headers: { Authorization: `Bearer ${token}` },
    cache: "no-store",
    signal: AbortSignal.timeout(10_000),
  });
  if (!response.ok) {
    throw new Error(`FastAPI error: ${response.status}`);
  }
  return response.json();
}

const DOC_TYPES_TTL_MS = 10 * 60 * 1000;
let docTypesCache: { at: number; types: DocType[] } | null = null;

/**
 * The document types POST /docs/upload/ accepts, from GET /docs/categories/, so a type
 * added to the API appears without a change here. Falls back to the known list when the
 * service cannot be read.
 */
export async function getDocumentTypes(): Promise<DocType[]> {
  if (docTypesCache && Date.now() - docTypesCache.at < DOC_TYPES_TTL_MS) return docTypesCache.types;
  try {
    const types = readDocTypes(await getFastApiJson("/docs/categories/"));
    if (types.length === 0) return FALLBACK_DOC_TYPES;
    docTypesCache = { at: Date.now(), types };
    return types;
  } catch (error) {
    console.error("Document categories could not be read:", error instanceof Error ? error.message : error);
    return FALLBACK_DOC_TYPES;
  }
}
