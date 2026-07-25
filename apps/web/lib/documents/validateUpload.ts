import { MAX_UPLOAD_BYTES, UPLOADABLE_SOURCE_TYPES, type UploadableSourceType } from "@ragscope/shared-types";

export interface UploadFileLike {
  name: string;
  size: number;
}

export type UploadValidationResult =
  | { ok: true; sourceType: UploadableSourceType }
  | { ok: false; code: string; message: string };

const EXTENSION_TO_SOURCE_TYPE: Record<string, UploadableSourceType> = {
  pdf: "pdf",
  txt: "txt",
  md: "md",
};

/**
 * Pure validation of an upload candidate: extension allow-list + size
 * ceiling (blueprint §13). Dependency-free so it runs identically
 * client-side (instant feedback before the network round trip) and
 * server-side in the `/api/documents` route handler, which is the actual
 * source of truth since a client-side check is trivially bypassable.
 */
export function validateUpload(file: UploadFileLike): UploadValidationResult {
  const extension = file.name.split(".").pop()?.toLowerCase() ?? "";
  const sourceType = EXTENSION_TO_SOURCE_TYPE[extension];

  if (!sourceType) {
    return {
      ok: false,
      code: "unsupported_file_type",
      message: `Unsupported file type "${extension ? `.${extension}` : "unknown"}". Allowed types: ${UPLOADABLE_SOURCE_TYPES.join(", ")}.`,
    };
  }

  if (file.size <= 0) {
    return { ok: false, code: "empty_file", message: "File is empty." };
  }

  if (file.size > MAX_UPLOAD_BYTES) {
    const limitMb = MAX_UPLOAD_BYTES / (1024 * 1024);
    return {
      ok: false,
      code: "file_too_large",
      message: `File exceeds the ${limitMb}MB upload limit.`,
    };
  }

  return { ok: true, sourceType };
}
