import { createContext, useContext, useId, type ReactNode } from "react";

interface FieldContext {
  id: string;
  error?: string;
}

const Context = createContext<FieldContext | null>(null);

function useField(): FieldContext {
  const value = useContext(Context);
  if (value === null) throw new Error("FormField children must be inside FormField");
  return value;
}

export function FormField({ children, error }: { children: ReactNode; error?: string }) {
  const id = useId();
  return (
    <Context.Provider value={{ id, error }}>
      <div className="form-field">{children}</div>
    </Context.Provider>
  );
}

FormField.Label = function Label({ children }: { children: ReactNode }) {
  const { id } = useField();
  return <label htmlFor={id}>{children}</label>;
};

type ControlProps = { id: string; "aria-describedby"?: string; "aria-invalid"?: true };

FormField.Control = function Control({ children }: { children: (props: ControlProps) => ReactNode }) {
  const { id, error } = useField();
  return children({ id, "aria-invalid": error ? true : undefined, "aria-describedby": error ? id + "-error" : undefined });
};

FormField.Error = function ErrorMessage() {
  const { id, error } = useField();
  return error ? <p className="field-error" id={id + "-error"}>{error}</p> : null;
};
