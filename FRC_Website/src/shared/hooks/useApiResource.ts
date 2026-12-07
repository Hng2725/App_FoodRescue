import { useEffect, useState } from "react";

type ApiResource<T> =
  | { status: "loading"; data?: undefined; error?: undefined }
  | { status: "success"; data: T; error?: undefined }
  | { status: "error"; data?: undefined; error: unknown };

export function useApiResource<T>(load: (signal: AbortSignal) => Promise<T>): ApiResource<T> {
  const [result, setResult] = useState<{
    load: typeof load;
    resource: ApiResource<T>;
  }>();
  useEffect(() => {
    const controller = new AbortController();
    void (async () => {
      try {
        const data = await load(controller.signal);
        if (!controller.signal.aborted) setResult({ load, resource: { status: "success", data } });
      } catch (error) {
        if (!controller.signal.aborted) setResult({ load, resource: { status: "error", error } });
      }
    })();
    return () => controller.abort();
  }, [load]);
  return result?.load === load ? result.resource : { status: "loading" };
}
