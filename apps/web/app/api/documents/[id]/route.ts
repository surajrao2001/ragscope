import { NextResponse } from "next/server";
import { getSessionUser } from "@/lib/auth/getSessionUser";
import { apiError } from "@/lib/auth/apiError";
import { createClient } from "@/lib/supabase/server";
import { SupabaseEnvError } from "@/lib/supabase/env";
import { DOCUMENTS_BUCKET } from "@/lib/documents/constants";

export const dynamic = "force-dynamic";

/**
 * Deletes a document's Storage object and its `documents` row.
 * `document_chunks` cascade-deletes via the FK (`on delete cascade`,
 * migration 001) so no separate chunk cleanup is needed here. RLS (the
 * "own documents" policy) scopes both the lookup and the delete to the
 * caller's own rows, so a foreign document id simply resolves to "not
 * found" rather than leaking existence.
 */
export async function DELETE(
  _request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id } = await params;

  const user = await getSessionUser();
  if (!user) {
    return apiError("unauthorized", "Sign in to delete documents.", 401);
  }

  let supabase;
  try {
    supabase = await createClient();
  } catch (error) {
    if (error instanceof SupabaseEnvError) {
      return apiError(error.code, error.message, 503);
    }
    throw error;
  }

  const { data: document, error: fetchError } = await supabase
    .from("documents")
    .select("id, storage_path")
    .eq("id", id)
    .single();

  if (fetchError || !document) {
    return apiError("not_found", "Document not found.", 404);
  }

  const { error: storageError } = await supabase.storage
    .from(DOCUMENTS_BUCKET)
    .remove([document.storage_path]);
  if (storageError) {
    return apiError("storage_delete_failed", storageError.message, 500);
  }

  const { error: deleteError } = await supabase.from("documents").delete().eq("id", id);
  if (deleteError) {
    return apiError("delete_failed", deleteError.message, 500);
  }

  return NextResponse.json({ id });
}
