import ReactNativeBlobUtil from 'react-native-blob-util';

type HttpMethod = Parameters<typeof ReactNativeBlobUtil.fetch>[0];

export async function nativeTransport(url: string, init: RequestInit) {
  const {signal} = init;
  if (signal?.aborted) throw new Error('Request aborted');
  // The React Native fetch polyfill does not honor RequestInit.redirect.
  const task = ReactNativeBlobUtil.config({followRedirect: false, timeout: 15_000}).fetch(
    (init.method ?? 'GET') as HttpMethod,
    url,
    init.headers as Record<string, string>,
    typeof init.body === 'string' ? init.body : undefined,
  );
  const cancel = () => {task.cancel();};
  signal?.addEventListener('abort', cancel);
  try {
    if (signal?.aborted) cancel();
    const response = await task;
    const {status} = response.info();
    return {status, ok: status >= 200 && status < 300, json: async (): Promise<unknown> => response.json()};
  } finally {
    signal?.removeEventListener('abort', cancel);
  }
}
