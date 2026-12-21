import type { Branch, LegalEntity, OfflineOperationInput, OfflineOperationResult, Project, Site, SyncConflict } from '@mou/contracts';
const baseUrl = import.meta.env.VITE_API_BASE_URL ?? 'http://localhost:3000/api/v1';
async function request<T>(path: string, init?: RequestInit): Promise<T> {
  const response = await fetch(`${baseUrl}${path}`, {
    ...init,
    headers: { 'Content-Type': 'application/json', 'x-actor-id': 'local-manager', 'x-actor-role': 'project_manager', ...(init?.headers ?? {}) },
  });
  if (!response.ok) throw new Error((await response.text()) || `HTTP ${response.status}`);
  return response.json() as Promise<T>;
}
export const api = {
  legalEntities: () => request<LegalEntity[]>('/legal-entities'),
  branches: () => request<Branch[]>('/branches'),
  projects: (search = '') => request<Project[]>(`/projects${search ? `?search=${encodeURIComponent(search)}` : ''}`),
  createProject: (body: unknown) => request<Project>('/projects', { method: 'POST', body: JSON.stringify(body) }),
  archiveProject: (id: string, expectedVersion: number) => request<Project>(`/projects/${id}/archive`, { method: 'POST', body: JSON.stringify({ expectedVersion }) }),
  sites: (projectId: string) => request<Site[]>(`/projects/${projectId}/sites`),
  createSite: (projectId: string, body: unknown) => request<Site>(`/projects/${projectId}/sites`, { method: 'POST', body: JSON.stringify(body) }),
  sync: (operations: OfflineOperationInput[]) => request<OfflineOperationResult[]>('/offline/operations', { method: 'POST', body: JSON.stringify({ operations }) }),
  conflicts: () => request<SyncConflict[]>('/offline/conflicts'),
  resolveConflict: (id: string, resolution: 'keep_server' | 'apply_client') =>
    request<SyncConflict>(`/offline/conflicts/${id}/resolve`, { method: 'POST', body: JSON.stringify({ resolution }) }),
};
