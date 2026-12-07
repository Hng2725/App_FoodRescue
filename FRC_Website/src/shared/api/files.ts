import { apiRequest } from "./api-client";
import type { FileCategory, SignedDownload, UploadedFile, UploadInput, UploadIntent } from "./types";

const imageTypes = ["image/jpeg", "image/png", "image/webp"];
const documentTypes = [...imageTypes, "application/pdf"];
const imageAccept = imageTypes.join(",");
export const filePolicies: Record<FileCategory, { accept: string; types: string[]; maxMb: number }> = {
  AVATAR: { accept: imageAccept, types: imageTypes, maxMb: 2 },
  MERCHANT_LOGO: { accept: imageAccept, types: imageTypes, maxMb: 5 },
  STORE_COVER: { accept: imageAccept, types: imageTypes, maxMb: 5 },
  OFFER_IMAGE: { accept: imageAccept, types: imageTypes, maxMb: 5 },
  STUDENT_DOCUMENT: { accept: documentTypes.join(","), types: documentTypes, maxMb: 10 },
  PAYMENT_PROOF: { accept: documentTypes.join(","), types: documentTypes, maxMb: 10 },
  OTHER: { accept: documentTypes.join(","), types: documentTypes, maxMb: 10 },
};

export function fileError(file: File, category: FileCategory): string | undefined {
  const { types, maxMb } = filePolicies[category];
  if (!types.includes(file.type)) return "Định dạng tệp chưa được hỗ trợ.";
  if (file.size === 0 || file.size > maxMb * 1024 * 1024) return "Chọn tệp có dung lượng tối đa " + maxMb + " MB và lớn hơn 0.";
  if (file.name.length > 255) return "Tên tệp vượt quá 255 ký tự.";
}

export async function uploadFile(file: File, category: FileCategory, signal?: AbortSignal): Promise<UploadedFile> {
  const issue = fileError(file, category);
  if (issue) throw new Error(issue);
  const digest = await crypto.subtle.digest("SHA-256", await file.arrayBuffer());
  const checksum = "sha256:" + Array.from(new Uint8Array(digest), (value) => value.toString(16).padStart(2, "0")).join("");
  const body: UploadInput = { category, originalName: file.name, mimeType: file.type, sizeBytes: file.size, checksum };
  const { data: intent } = await apiRequest<UploadIntent>("/files/upload-intents", { method: "POST", body, signal, auth: true });
  const form = new FormData();
  form.set("cacheControl", "3600");
  form.set("", file);
  const stored = await fetch(intent.url, { method: "PUT", credentials: "omit", body: form, signal, redirect: "error" });
  if (!stored.ok) throw new Error("Không tải được tệp lên kho lưu trữ.");
  return (await apiRequest<UploadedFile>("/files/complete", {
    method: "POST", body: { ...body, objectKey: intent.objectKey }, signal, auth: true,
  })).data;
}

export async function downloadFile(id: string, options: { auth?: boolean; signal?: AbortSignal } = {}) {
  return (await apiRequest<SignedDownload>(`/files/${encodeURIComponent(id)}/download`, options)).data;
}
