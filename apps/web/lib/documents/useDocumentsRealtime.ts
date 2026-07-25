"use client";

import { useEffect, useState } from "react";
import type { QueryClient } from "@tanstack/react-query";
import type { DocumentSummary } from "@ragscope/shared-types";
import { createClient } from "@/lib/supabase/client";
import { SupabaseEnvError } from "@/lib/supabase/env";
import { applyDocumentRealtimeEvent, type DocumentChangePayload } from "./realtime";

export type DocumentsRealtimeStatus = "connecting" | "connected" | "disconnected";

const DOCUMENTS_CHANNEL_NAME = "documents-status";

/**
 * Subscribes to Postgres change events on `documents` (blueprint §10) so
 * status flips (`processing` -> `ready`/`failed`) land in the TanStack
 * Query cache the instant the rag-engine writes them, instead of waiting
 * on the next poll. Row-Level Security (the "own documents" policy in
 * `001_initial.sql`) already scopes every row to its owner -- Supabase
 * Realtime enforces that same policy against the subscriber's JWT before
 * delivering an event, so no extra `filter` is needed here.
 *
 * Requires the `documents` table to be added to the `supabase_realtime`
 * publication and Realtime enabled for the project (see
 * `infra/supabase/migrations/003_realtime_documents.sql`). Returns the
 * channel's connection status so the caller can fall back to polling
 * when Realtime is unreachable or hasn't been enabled.
 */
export function useDocumentsRealtime(queryClient: QueryClient): DocumentsRealtimeStatus {
  const [status, setStatus] = useState<DocumentsRealtimeStatus>("connecting");

  useEffect(() => {
    let supabase;
    try {
      supabase = createClient();
    } catch (error) {
      if (error instanceof SupabaseEnvError) {
        setStatus("disconnected");
        return;
      }
      throw error;
    }

    setStatus("connecting");

    const channel = supabase
      .channel(DOCUMENTS_CHANNEL_NAME)
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "documents" },
        (payload: DocumentChangePayload) => {
          queryClient.setQueryData<DocumentSummary[]>(["documents"], (current) =>
            applyDocumentRealtimeEvent(current ?? [], payload)
          );

          if (payload.eventType === "UPDATE" && payload.new.status !== "processing") {
            // `chunkCount` isn't on the `documents` row -- reconcile it in
            // the background now that ingestion has finished either way.
            void queryClient.invalidateQueries({ queryKey: ["documents"] });
          }
        }
      )
      .subscribe((subscriptionStatus) => {
        if (subscriptionStatus === "SUBSCRIBED") {
          setStatus("connected");
        } else if (
          subscriptionStatus === "CHANNEL_ERROR" ||
          subscriptionStatus === "TIMED_OUT" ||
          subscriptionStatus === "CLOSED"
        ) {
          setStatus("disconnected");
        }
      });

    return () => {
      void supabase.removeChannel(channel);
    };
  }, [queryClient]);

  return status;
}
