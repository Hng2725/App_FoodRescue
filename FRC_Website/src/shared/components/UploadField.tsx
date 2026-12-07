import { useEffect, useRef, useState } from "react";
import { apiErrorMessage, ApiError } from "../api/http";
import { fileError, filePolicies, uploadFile } from "../api/files";
import type { FileCategory, UploadedFile } from "../api/types";
import { FormField } from "./FormField/FormField";
import { Status } from "./Status";

export function UploadField({ category, label, onUploaded }: {
  category: FileCategory;
  label: string;
  onUploaded: (file: UploadedFile) => void | Promise<void>;
}) {
  const active = useRef<AbortController | null>(null);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");
  useEffect(() => () => active.current?.abort(), []);

  async function upload(file: File) {
    if (active.current !== null) return;
    const issue = fileError(file, category);
    setSuccess("");
    setError(issue ?? "");
    if (issue) return;
    const controller = new AbortController();
    active.current = controller;
    setPending(true);
    try {
      const uploaded = await uploadFile(file, category, controller.signal);
      if (controller.signal.aborted) return;
      await onUploaded(uploaded);
      if (!controller.signal.aborted) setSuccess(file.name);
    } catch (cause) {
      if (!controller.signal.aborted) {
        setError(cause instanceof ApiError ? apiErrorMessage(cause) : "Không tải được tệp. Vui lòng thử lại.");
      }
    } finally {
      active.current = null;
      if (!controller.signal.aborted) setPending(false);
    }
  }

  const policy = filePolicies[category];
  return (
    <>
      <FormField error={error}>
        <FormField.Label>{label}</FormField.Label>
        <FormField.Control>{(attributes) => (
          <input {...attributes} type="file" accept={policy.accept} disabled={pending} onChange={(event) => {
            const file = event.currentTarget.files?.[0];
            event.currentTarget.value = "";
            if (file) void upload(file);
          }} />
        )}</FormField.Control>
        <FormField.Error />
      </FormField>
      <p className="field-hint">Tối đa {policy.maxMb} MB.</p>
      {pending && <Status>Đang tải tệp…</Status>}
      {success && <Status>Đã tải lên {success}.</Status>}
    </>
  );
}
