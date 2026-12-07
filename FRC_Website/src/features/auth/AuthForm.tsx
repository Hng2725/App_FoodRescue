import { useRef, useState, type FormEvent, type InputHTMLAttributes, type ReactNode } from "react";
import { FormField } from "../../shared/components/FormField/FormField";
import { PageHeading } from "../../shared/components/PageHeading";
import { Status } from "../../shared/components/Status";
import { apiErrorMessage } from "../../shared/api/http";

type Issues = Record<string, string | undefined>;

export function useAuthForm() {
  const makingRequest = useRef(false);
  const [issues, setIssues] = useState<Issues>({});
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");

  async function submit(
    event: FormEvent<HTMLFormElement>,
    validate: (form: FormData) => Issues,
    action: (form: FormData) => Promise<void>,
  ) {
    event.preventDefault();
    if (makingRequest.current) return;
    const form = new FormData(event.currentTarget);
    const inputIssues = validate(form);
    setError("");
    setIssues(inputIssues);
    if (Object.values(inputIssues).some(Boolean)) return;

    makingRequest.current = true;
    setPending(true);
    try {
      await action(form);
    } catch (cause) {
      setError(apiErrorMessage(cause));
    } finally {
      makingRequest.current = false;
      setPending(false);
    }
  }

  return { submit, issues, pending, error };
}

export function fieldValue(form: FormData, field: string): string {
  const value = form.get(field);
  return typeof value === "string" ? value : "";
}

export function TextField({ label, error, ...input }: InputHTMLAttributes<HTMLInputElement> & {
  label: string;
  error?: string;
}) {
  return (
    <FormField error={error}>
      <FormField.Label>{label}</FormField.Label>
      <FormField.Control>{(attributes) => <input {...input} {...attributes} />}</FormField.Control>
      <FormField.Error />
    </FormField>
  );
}

export function AuthForm({ title, summary, children, footer }: {
  title: string; summary?: string; children: ReactNode; footer?: ReactNode;
}) {
  return (
    <section className="auth-panel page">
      <div className="auth-content">
        <PageHeading title={title}>{summary && <p>{summary}</p>}</PageHeading>
        {children}
        {footer && <div className="auth-footer">{footer}</div>}
      </div>
      <div className="auth-photo" aria-hidden="true" />
    </section>
  );
}

export function SubmitArea({ error, label, pending }: { error: string; label: string; pending: boolean }) {
  return (
    <>
      {error && <Status error>{error}</Status>}
      <button className="button primary" type="submit" disabled={pending}>
        {pending ? "Đang xử lý…" : label}
      </button>
    </>
  );
}
