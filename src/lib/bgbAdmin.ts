import { adminFetch, type ApiResult } from '@/lib/adminFetch';

// Короткий вызов админского API турниров BGB
export function bgbApi(resource: string, method: 'GET' | 'POST' | 'PATCH' | 'DELETE', body?: unknown): Promise<ApiResult> {
  return adminFetch(`/api/admin/bgb/${resource}`, method, body);
}
