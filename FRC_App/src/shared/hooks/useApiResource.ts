import {useQuery, type QueryKey} from '@tanstack/react-query';
import {request} from '../api/client';

export function useApiResource<T>(
  key: QueryKey,
  path: string,
  options?: {enabled?: boolean; auth?: boolean; staleTime?: number},
) {
  return useQuery<T>({
    queryKey: key,
    queryFn: ({signal}) => request<T>(path, {signal, auth: options?.auth}),
    enabled: options?.enabled,
    staleTime: options?.staleTime,
  });
}
