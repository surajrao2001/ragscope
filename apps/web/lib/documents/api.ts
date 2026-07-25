import type { ApiError, DocumentSummary } from "@ragscope/shared-types";

/** Client-side fetch helpers for the documents dashboard (consumed via TanStack Query). */

async function parseErrorResponse(response: Response): Promise<Error> {
  try {
    const body = (await response.json()) as ApiError;
    return new Error(body.error?.message ?? `Request failed with status ${response.status}`);
  } catch {
    return new Error(`Request failed with status ${response.status}`);
  }
}

export async function fetchDocuments(): Promise<DocumentSummary[]> {
  const response = await fetch("/api/documents");
  if (!response.ok) throw await parseErrorResponse(response);
  const body = (await response.json()) as { documents: DocumentSummary[] };
  return body.documents;
}

export async function uploadDocument(file: File): Promise<DocumentSummary> {
  const formData = new FormData();
  formData.append("file", file);

  const response = await fetch("/api/documents", { method: "POST", body: formData });
  if (!response.ok) throw await parseErrorResponse(response);
  const body = (await response.json()) as { document: DocumentSummary };
  return body.document;
}

export async function deleteDocument(id: string): Promise<void> {
  const response = await fetch(`/api/documents/${id}`, { method: "DELETE" });
  if (!response.ok) throw await parseErrorResponse(response);
}
