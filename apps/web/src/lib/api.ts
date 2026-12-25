import type { Branch, Department, LegalEntity, Party, PartyContact, Country, Currency, ExchangeRate, UnitOfMeasure, CatalogItem, DocumentRecord, DocumentVersion, WorkflowTask, AppNotification, AuditPage, SearchResult, Employee, Role, RoleAssignment, UserProfile, CostCenter, NumberingRule, OfflineOperationInput, OfflineOperationResult, Project, Site, SyncConflict } from '@mou/contracts';

import { csrfToken, deviceId, getAccessToken, getSession, setSession, type Session } from './auth';

export interface ProjectDashboard { projectId: string; code: string; nameAr: string; status: string; participants: { total: number; byRole: Record<string, number> }; phases: { total: number; byStatus: Record<string, number>; parallelGroups: number }; sites: number; tasks: { total: number; open: number }; documents: number; }
export interface ProjectPhase { id: string; code: string; nameAr: string; nameEn: string; sequence: number; status: string; plannedStart: string | null; plannedEnd: string | null; actualStart: string | null; actualEnd: string | null; version: number; }
export interface ProjectParticipant { id: string; partyId: string; partyNameAr: string | null; role: string; startsOn: string | null; endsOn: string | null; status: string; version: number; }
export interface PurchaseRequest { id: string; legalEntityId: string; documentNumber: string | null; requestedBy: string; description: string; amount: number; currency: string; requiredDate: string | null; status: string; workflowInstanceId: string | null; createdAt: string; }
export interface DocumentShare { id: string; granteeType: string; granteeId: string; permission: string; expiresAt: string | null; status: string; createdAt: string; }
export interface DocumentLink { id: string; expiresAt: string; maxUses: number | null; uses: number; remainingUses: number | null; status: string; createdAt: string; token?: string; }
export interface RedeemedLink { documentId: string; titleAr: string | null; documentType: string | null; uses: number; maxUses: number | null; expiresAt: string; }
export interface ApprovalInboxItem {
  id: string; legalEntityId: string; documentType: string; amount: number | null; currency: string | null;
  status: string; currentSequence: number; startedBy: string; createdAt: string;
  stepNameAr: string; stepNameEn: string;
}
const baseUrl = import.meta.env.VITE_API_BASE_URL ?? 'http://localhost:3000/api/v1';
// The legal entity for login comes from deployment configuration, never from a
// pre-authentication entity list (that would leak the company's structure).
// When it is not configured, the login screen asks for the entity id.
export const configuredLegalEntityId: string = import.meta.env.VITE_LEGAL_ENTITY_ID ?? '';

export class HttpError extends Error {
  constructor(public readonly status: number, message: string) {
    super(message);
    this.name = 'HttpError';
  }
}

export function isHttpError(error: unknown): error is HttpError {
  return error instanceof HttpError;
}

function errorMessage(status: number, body: string): string {
  if (!body) return `HTTP ${status}`;
  try {
    const parsed = JSON.parse(body) as { message?: string | string[]; error?: string };
    if (Array.isArray(parsed.message)) return parsed.message.join('؛ ');
    return parsed.message ?? parsed.error ?? body;
  } catch {
    return body;
  }
}

function newIdempotencyKey(): string {
  const webCrypto = globalThis.crypto;
  if (webCrypto && typeof webCrypto.randomUUID === 'function') return webCrypto.randomUUID();
  return `idem-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
}

let refreshInFlight: Promise<boolean> | null = null;

async function rawRequest<T>(path: string, init?: RequestInit): Promise<T> {
  const accessToken = getAccessToken();
  const csrf = csrfToken();
  const response = await fetch(`${baseUrl}${path}`, {
    ...init,
    credentials: 'include',
    headers: {
      ...(init?.body instanceof FormData ? {} : { 'Content-Type': 'application/json' }),
      ...(accessToken ? { Authorization: `Bearer ${accessToken}` } : {}),
      ...(csrf ? { 'x-csrf-token': csrf } : {}),
      ...(init?.headers ?? {}),
    },
  });
  if (!response.ok) {
    throw new HttpError(response.status, errorMessage(response.status, await response.text()));
  }
  return response.json() as Promise<T>;
}

async function refreshSession(): Promise<boolean> {
  if (!refreshInFlight) {
    refreshInFlight = (async () => {
      try {
        // Refresh token travels only as the HttpOnly cookie; the CSRF header
        // is added by rawRequest from the double-submit cookie.
        const session = await rawRequest<Session>('/auth/refresh', { method: 'POST' });
        setSession(session);
        return true;
      } catch {
        setSession(null);
        return false;
      } finally {
        refreshInFlight = null;
      }
    })();
  }
  return refreshInFlight;
}

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  // A rejected fetch means no HTTP response was received (network/offline).
  // HTTP responses, including 400/409/500, become HttpError below.
  try {
    return await rawRequest<T>(path, init);
  } catch (error) {
    // One automatic refresh on 401, then the original request is retried once.
    // Auth endpoints themselves never trigger this loop.
    if (isHttpError(error) && error.status === 401 && !path.startsWith('/auth/')) {
      if (await refreshSession()) return rawRequest<T>(path, init);
    }
    throw error;
  }
}

export const authApi = {
  async login(input: { legalEntityId: string; email: string; password: string; totpCode?: string }): Promise<Session> {
    const session = await rawRequest<Session & { totpEnrollmentRequired?: boolean }>('/auth/login', {
      method: 'POST',
      body: JSON.stringify({ ...input, deviceId: deviceId(), deviceName: 'web' }),
    });
    setSession(session);
    return session;
  },
  async restore(): Promise<Session | null> {
    if (getSession()) return getSession();
    return (await refreshSession()) ? getSession() : null;
  },
  async logout(): Promise<void> {
    try {
      // Revokes the server session and clears the refresh/CSRF cookies.
      await rawRequest('/auth/logout', { method: 'POST' });
    } finally {
      setSession(null);
    }
  },
  async changePassword(currentPassword: string, newPassword: string): Promise<unknown> {
    return request('/auth/change-password', { method: 'POST', body: JSON.stringify({ currentPassword, newPassword }) });
  },
  async sessions(): Promise<{ id: string; deviceId: string; deviceName: string | null; createdAt: string; scope: string; current?: boolean; revokedAt: string | null; lastSeenAt: string | null }[]> {
    return request('/auth/sessions');
  },
  async revokeOtherSessions(): Promise<{ revoked: number }> {
    return request('/auth/sessions/revoke-others', { method: 'POST', body: JSON.stringify({}) });
  },
  async revokeSession(id: string): Promise<unknown> {
    return request(`/auth/sessions/${id}`, { method: 'DELETE' });
  },
  async enrollTotp(currentPassword?: string): Promise<{ secret: string; otpauthUrl: string }> {
    return request('/auth/totp/enroll', { method: 'POST', body: JSON.stringify(currentPassword ? { currentPassword } : {}) });
  },
  async verifyTotp(code: string): Promise<{ totpEnabled: boolean; recoveryCodes: string[] }> {
    const result = await request<{ totpEnabled: boolean; recoveryCodes: string[] }>('/auth/totp/verify', {
      method: 'POST', body: JSON.stringify({ code }),
    });
    const session = getSession();
    if (session) setSession({ ...session, scope: 'full', totpSecret: undefined, otpauthUrl: undefined, user: { ...session.user, totpEnabled: true } });
    return result;
  },
};


export async function exportAuditCsv(legalEntityId: string, filters: { entityType?: string; action?: string; actorId?: string; from?: string; to?: string }): Promise<{ blob: Blob; truncated: boolean; total: number | null; filename: string | null }> {
  const params = new URLSearchParams({ legalEntityId });
  for (const [key, value] of Object.entries(filters)) if (value) params.set(key, value);
  const attempt = async () => {
    const accessToken = getAccessToken();
    return fetch(`${baseUrl}/audit-events/export.csv?${params.toString()}`, {
      credentials: 'include',
      headers: { ...(accessToken ? { Authorization: `Bearer ${accessToken}` } : {}) },
    });
  };
  let response = await attempt();
  if (response.status === 401 && await refreshSession()) response = await attempt();
  if (!response.ok) throw new HttpError(response.status, errorMessage(response.status, await response.text()));
  const disposition = response.headers.get('Content-Disposition') ?? '';
  const filename = /filename="?([^";]+)"?/.exec(disposition)?.[1] ?? null;
  const totalHeader = response.headers.get('X-Total-Count');
  return { blob: await response.blob(), truncated: response.headers.get('X-Truncated') === 'true',
    total: totalHeader === null ? null : Number(totalHeader), filename };
}

export const api = {
  legalEntities: () => request<LegalEntity[]>('/legal-entities'),
  createLegalEntity: (body: unknown) => request<LegalEntity>('/legal-entities', { method: 'POST', body: JSON.stringify(body) }),
  createBranch: (body: unknown) => request<Branch>('/branches', { method: 'POST', body: JSON.stringify(body) }),
  tasks: (legalEntityId: string) => request<WorkflowTask[]>(`/tasks?legalEntityId=${encodeURIComponent(legalEntityId)}`),
  createTask: (body: unknown) => request<WorkflowTask>('/tasks', { method: 'POST', body: JSON.stringify(body) }),
  updateTask: (id: string, body: unknown) => request<WorkflowTask>(`/tasks/${id}`, { method: 'PATCH', body: JSON.stringify(body) }),
  notifications: (legalEntityId: string) => request<AppNotification[]>(`/notifications?legalEntityId=${encodeURIComponent(legalEntityId)}&unreadOnly=true`),
  markNotificationRead: (id: string, legalEntityId: string) => request<AppNotification>(`/notifications/${id}/read`, { method: 'POST', body: JSON.stringify({ legalEntityId }) }),
  approvalsInbox: (legalEntityId: string) => request<ApprovalInboxItem[]>(`/approvals/inbox?legalEntityId=${encodeURIComponent(legalEntityId)}`),
  taskComments: (id: string, legalEntityId: string) => request<{ id: string; body: string; createdBy: string; createdAt: string }[]>(`/tasks/${id}/comments?legalEntityId=${encodeURIComponent(legalEntityId)}`),
  addTaskComment: (id: string, body: unknown) => request(`/tasks/${id}/comments`, { method: 'POST', body: JSON.stringify(body) }),
  notificationsAll: (legalEntityId: string, unreadOnly: boolean) => request<AppNotification[]>(`/notifications?legalEntityId=${encodeURIComponent(legalEntityId)}&unreadOnly=${unreadOnly}`),
  myTasks: (legalEntityId: string) => request<WorkflowTask[]>(`/tasks/mine?legalEntityId=${encodeURIComponent(legalEntityId)}`),
  decideApproval: (id: string, legalEntityId: string, action: 'approve' | 'reject' | 'return', reason?: string) =>
    request(`/workflow-instances/${id}/decisions`, {
      method: 'POST',
      body: JSON.stringify({ legalEntityId, action, ...(reason ? { reason } : {}) }),
      headers: { 'x-confirm-action': 'approve', 'x-confirm-target': id, 'x-idempotency-key': newIdempotencyKey() },
    }),
  auditEventsFiltered: (legalEntityId: string, filters: { entityType?: string; action?: string; actorId?: string; from?: string; to?: string; limit: number; offset: number }) => {
    const params = new URLSearchParams({ legalEntityId, limit: String(filters.limit), offset: String(filters.offset) });
    for (const [key, value] of Object.entries(filters)) if (value && key !== 'limit' && key !== 'offset') params.set(key, String(value));
    return request<AuditPage>(`/audit-events?${params.toString()}`);
  },
  auditEvents: (legalEntityId: string) => request<AuditPage>(`/audit-events?legalEntityId=${encodeURIComponent(legalEntityId)}&limit=30&offset=0`),
  numberingRules: (legalEntityId: string) => request<NumberingRule[]>(`/numbering-rules?legalEntityId=${encodeURIComponent(legalEntityId)}`),
  createNumberingRule: (body: unknown) => request<NumberingRule>('/numbering-rules', { method: 'POST', body: JSON.stringify(body) }),
  costCenters: (legalEntityId: string) => request<CostCenter[]>(`/cost-centers?legalEntityId=${encodeURIComponent(legalEntityId)}`),
  createCostCenter: (body: unknown) => request<CostCenter>('/cost-centers', { method: 'POST', body: JSON.stringify(body) }),
  userProfiles: (legalEntityId: string) => request<UserProfile[]>(`/user-profiles?legalEntityId=${encodeURIComponent(legalEntityId)}`),
  createUserProfile: (body: unknown) => request<UserProfile>('/user-profiles', { method: 'POST', body: JSON.stringify(body) }),
  selfApproval: (legalEntityId: string) => request<{ id: string; allowSelfApproval: boolean }>(`/legal-entities/${legalEntityId}/settings`),
  setSelfApproval: (legalEntityId: string, allowSelfApproval: boolean) => request<{ id: string; allowSelfApproval: boolean }>(`/legal-entities/${legalEntityId}/settings`, { method: 'PATCH', body: JSON.stringify({ allowSelfApproval }) }),
  authUsers: (legalEntityId: string) => request<{ id: string; email: string; actorId: string; totpEnabled: boolean; status: string; createdAt: string }[]>(`/auth/users?legalEntityId=${encodeURIComponent(legalEntityId)}`),
  createAuthUser: (body: unknown) => request('/auth/users', { method: 'POST', body: JSON.stringify(body) }),
  createRoleAssignment: (body: unknown) => request('/role-assignments', { method: 'POST', body: JSON.stringify(body) }),
  archiveRoleAssignment: (id: string, legalEntityId: string) => request(`/role-assignments/${id}/archive`, { method: 'POST', body: JSON.stringify({ legalEntityId }) }),
  roles: (legalEntityId: string) => request<Role[]>(`/roles?legalEntityId=${encodeURIComponent(legalEntityId)}`),
  createRole: (body: unknown) => request<Role>('/roles', { method: 'POST', body: JSON.stringify(body) }),
  roleAssignments: (legalEntityId: string) => request<RoleAssignment[]>(`/role-assignments?legalEntityId=${encodeURIComponent(legalEntityId)}`),
  employees: (legalEntityId: string) => request<Employee[]>(`/employees?legalEntityId=${encodeURIComponent(legalEntityId)}`),
  createEmployee: (body: unknown) => request<Employee>('/employees', { method: 'POST', body: JSON.stringify(body) }),
  search: (legalEntityId: string, q: string) => request<SearchResult[]>(`/search?legalEntityId=${encodeURIComponent(legalEntityId)}&q=${encodeURIComponent(q)}`),
  projectFinancials: (id: string, legalEntityId: string) => request<{ restricted: boolean; currencies: { currency: string; approvedRequests: { count: number; amount: number }; issuedOrders: { count: number; amount: number }; recordedPayments: { count: number; amount: number }; remainingOnIssuedOrders: number }[] }>(`/projects/${id}/financials?legalEntityId=${encodeURIComponent(legalEntityId)}`),
  projectDashboard: (id: string, legalEntityId: string) => request<ProjectDashboard>(`/projects/${id}/dashboard?legalEntityId=${encodeURIComponent(legalEntityId)}`),
  projectPhases: (id: string, legalEntityId: string) => request<ProjectPhase[]>(`/projects/${id}/phases?legalEntityId=${encodeURIComponent(legalEntityId)}`),
  createProjectPhase: (id: string, body: unknown) => request<ProjectPhase>(`/projects/${id}/phases`, { method: 'POST', body: JSON.stringify(body) }),
  updateProjectPhase: (id: string, body: unknown) => request<ProjectPhase>(`/project-phases/${id}`, { method: 'PATCH', body: JSON.stringify(body) }),
  projectParticipants: (id: string, legalEntityId: string) => request<ProjectParticipant[]>(`/projects/${id}/participants?legalEntityId=${encodeURIComponent(legalEntityId)}`),
  createProjectParticipant: (id: string, body: unknown) => request<ProjectParticipant>(`/projects/${id}/participants`, { method: 'POST', body: JSON.stringify(body) }),
  updateProjectParticipant: (id: string, body: unknown) => request<ProjectParticipant>(`/project-participants/${id}`, { method: 'PATCH', body: JSON.stringify(body) }),
  importPreview: (kind: string, body: unknown) => request<{ total: number; valid: number; invalid: number; rows: { line: number; ok: boolean; error: string | null }[] }>(`/imports/${kind}/preview`, { method: 'POST', body: JSON.stringify(body) }),
  importCommit: (kind: string, body: unknown) => request<{ created: number; rejected: number }>(`/imports/${kind}/commit`, { method: 'POST', body: JSON.stringify(body) }),
  supplierInvoices: (legalEntityId: string) => request<{ id: string; documentNumber: string | null; purchaseOrderId: string; supplierInvoiceNumber: string; invoiceDate: string; dueDate: string | null; amount: number; currency: string; status: string; receivedValue?: number | null }[]>(`/supplier-invoices?legalEntityId=${encodeURIComponent(legalEntityId)}`),
  createSupplierInvoice: (body: unknown) => request('/supplier-invoices', { method: 'POST', body: JSON.stringify(body) }),
  approveSupplierInvoice: (id: string, legalEntityId: string) => request(`/supplier-invoices/${id}/approve`, { method: 'POST', body: JSON.stringify({ legalEntityId }) }),
  voidSupplierInvoice: (id: string, legalEntityId: string, reason: string) => request(`/supplier-invoices/${id}/void`, { method: 'POST', body: JSON.stringify({ legalEntityId, reason }) }),
  payments: (legalEntityId: string) => request<{ id: string; documentNumber: string | null; purchaseOrderId: string; amount: number; currency: string; paidOn: string; method: string; status: string }[]>(`/payments?legalEntityId=${encodeURIComponent(legalEntityId)}`),
  createPayment: (body: unknown) => request('/payments', { method: 'POST', body: JSON.stringify(body) }),
  voidPayment: (id: string, legalEntityId: string, reason: string) => request(`/payments/${id}/void`, { method: 'POST', body: JSON.stringify({ legalEntityId, reason }) }),
  purchaseOrder: (id: string, legalEntityId: string) => request<{ id: string; documentNumber: string | null; supplierPartyId: string; currency: string; total: number; status: string; createdAt?: string; lines?: { id?: string; lineNo: number; description: string; quantity: number; unitPrice: number; lineTotal: number; receivedQuantity?: number; remainingQuantity?: number }[] }>(`/purchase-orders/${id}?legalEntityId=${encodeURIComponent(legalEntityId)}`),
  purchasesReport: (legalEntityId: string, from: string, to: string) => request<{ from: string; to: string;
    orders: { count: number; byCurrency: { currency: string; amount: number }[]; rows: { number: string | null; date: string; party: string | null; status: string; amount: number; currency: string }[] };
    invoices: { count: number; byCurrency: { currency: string; amount: number }[]; rows: { number: string | null; date: string; status: string; amount: number; currency: string }[] };
    payments: { count: number; byCurrency: { currency: string; amount: number }[]; rows: { number: string | null; date: string; status: string; amount: number; currency: string }[] };
    remaining: { byCurrency: { currency: string; amount: number }[] } }>(
    `/reports/purchases?legalEntityId=${encodeURIComponent(legalEntityId)}&from=${from}&to=${to}`),
  receipts: (legalEntityId: string) => request<{ id: string; purchaseOrderId: string; documentNumber: string | null; receivedOn: string; status: string }[]>(`/purchase-order-receipts?legalEntityId=${encodeURIComponent(legalEntityId)}`),
  cancelReceipt: (id: string, legalEntityId: string, reason: string) => request<{ id: string; status: string }>(`/purchase-order-receipts/${id}/cancel`, { method: 'POST', body: JSON.stringify({ legalEntityId, reason }) }),
  createReceipt: (body: { legalEntityId: string; purchaseOrderId: string; receivedOn: string; notes?: string | null; lines?: { purchaseOrderLineId: string; quantity: number }[] }) =>
    request<{ id: string; documentNumber: string | null; receivedOn: string; status: string; lines: { lineNo: number; description: string; quantity: number; unitPrice: number; lineTotal: number }[] }>('/purchase-order-receipts', { method: 'POST', body: JSON.stringify(body) }),
  purchaseOrders: (legalEntityId: string) => request<{ id: string; documentNumber: string | null; purchaseRequestId: string; supplierPartyId: string; currency: string; total: number; status: string }[]>(`/purchase-orders?legalEntityId=${encodeURIComponent(legalEntityId)}`),
  createPurchaseOrder: (body: unknown) => request('/purchase-orders', { method: 'POST', body: JSON.stringify(body) }),
  issuePurchaseOrder: (id: string, legalEntityId: string) => request(`/purchase-orders/${id}/issue`, { method: 'POST', body: JSON.stringify({ legalEntityId }) }),
  cancelPurchaseOrder: (id: string, legalEntityId: string) => request(`/purchase-orders/${id}/cancel`, { method: 'POST', body: JSON.stringify({ legalEntityId }) }),
  withdrawPurchaseRequest: (id: string, legalEntityId: string, reason: string) =>
    request<{ id: string; status: string }>(`/purchase-requests/${id}/withdraw`, { method: 'POST', body: JSON.stringify({ legalEntityId, reason }) }),
  purchaseRequests: (legalEntityId: string) => request<PurchaseRequest[]>(`/purchase-requests?legalEntityId=${encodeURIComponent(legalEntityId)}`),
  createPurchaseRequest: (body: unknown) => request<PurchaseRequest>('/purchase-requests', { method: 'POST', body: JSON.stringify(body) }),
  submitPurchaseRequest: (id: string, legalEntityId: string) => request<PurchaseRequest>(`/purchase-requests/${id}/submit`, { method: 'POST', body: JSON.stringify({ legalEntityId }) }),
  cancelPurchaseRequest: (id: string, legalEntityId: string) => request<PurchaseRequest>(`/purchase-requests/${id}/cancel`, { method: 'POST', body: JSON.stringify({ legalEntityId }) }),
  documentShares: (id: string, legalEntityId: string) => request<DocumentShare[]>(`/documents/${id}/shares?legalEntityId=${encodeURIComponent(legalEntityId)}`),
  createDocumentShare: (id: string, body: unknown) => request<DocumentShare>(`/documents/${id}/shares`, { method: 'POST', body: JSON.stringify(body) }),
  revokeDocumentShare: (id: string, legalEntityId: string) => request<DocumentShare>(`/document-shares/${id}/revoke`, { method: 'POST', body: JSON.stringify({ legalEntityId }) }),
  documentLinks: (id: string, legalEntityId: string) => request<DocumentLink[]>(`/documents/${id}/links?legalEntityId=${encodeURIComponent(legalEntityId)}`),
  createDocumentLink: (id: string, body: unknown) => request<DocumentLink>(`/documents/${id}/links`, { method: 'POST', body: JSON.stringify(body) }),
  revokeDocumentLink: (id: string, legalEntityId: string) => request<DocumentLink>(`/document-links/${id}/revoke`, { method: 'POST', body: JSON.stringify({ legalEntityId }) }),
  redeemDocumentLink: (token: string) => request<RedeemedLink>('/document-links/redeem', { method: 'POST', body: JSON.stringify({ token }) }),
  documentPolicy: (legalEntityId: string) => request<{ maxSizeBytes: number; allowedMimeTypes: string[]; retentionDays: number | null } | null>(`/document-policies?legalEntityId=${encodeURIComponent(legalEntityId)}`),
  saveDocumentPolicy: (body: unknown) => request('/document-policies', { method: 'PUT', body: JSON.stringify(body) }),
  documents: (legalEntityId: string) => request<DocumentRecord[]>(`/documents?legalEntityId=${encodeURIComponent(legalEntityId)}`),
  createDocument: (body: unknown) => request<DocumentRecord>('/documents', { method: 'POST', body: JSON.stringify(body) }),
  documentVersions: (id: string, legalEntityId: string) => request<DocumentVersion[]>(`/documents/${id}/versions?legalEntityId=${encodeURIComponent(legalEntityId)}`),
  createDocumentVersion: (id: string, body: unknown) => request<DocumentVersion>(`/documents/${id}/versions`, { method: 'POST', body: JSON.stringify(body) }),
  uploadDocumentVersion: (id: string, legalEntityId: string, file: File) => {
    const form = new FormData();
    form.append('file', file);
    return request<DocumentVersion>(`/documents/${id}/versions/upload?legalEntityId=${encodeURIComponent(legalEntityId)}`, { method: 'POST', body: form });
  },
  downloadDocumentVersion: async (id: string, versionId: string, legalEntityId: string, fileName: string) => {
    const accessToken = getAccessToken();
    const response = await fetch(`${baseUrl}/documents/${id}/versions/${versionId}/download?legalEntityId=${encodeURIComponent(legalEntityId)}`, {
      credentials: 'include',
      headers: { ...(accessToken ? { Authorization: `Bearer ${accessToken}` } : {}) },
    });
    if (!response.ok) throw new HttpError(response.status, errorMessage(response.status, await response.text()));
    const url = URL.createObjectURL(await response.blob());
    const link = document.createElement('a');
    link.href = url; link.download = fileName; link.click();
    URL.revokeObjectURL(url);
  },
  catalogItems: (legalEntityId: string) => request<CatalogItem[]>(`/catalog-items?legalEntityId=${encodeURIComponent(legalEntityId)}`),
  createCatalogItem: (body: unknown) => request<CatalogItem>('/catalog-items', { method: 'POST', body: JSON.stringify(body) }),
  archiveCatalogItem: (id: string, legalEntityId: string, expectedVersion: number) => request<CatalogItem>(`/catalog-items/${id}/archive`, { method: 'POST', body: JSON.stringify({ legalEntityId, expectedVersion }) }),
  archiveExchangeRate: (id: string, legalEntityId: string, expectedVersion: number) => request<ExchangeRate>(`/reference/exchange-rates/${id}/archive`, { method: 'POST', body: JSON.stringify({ legalEntityId, expectedVersion }) }),
  countries: () => request<Country[]>('/reference/countries'),
  createCountry: (body: unknown) => request<Country>('/reference/countries', { method: 'POST', body: JSON.stringify(body) }),
  currencies: () => request<Currency[]>('/reference/currencies'),
  createCurrency: (body: unknown) => request<Currency>('/reference/currencies', { method: 'POST', body: JSON.stringify(body) }),
  units: () => request<UnitOfMeasure[]>('/reference/units'),
  createUnit: (body: unknown) => request<UnitOfMeasure>('/reference/units', { method: 'POST', body: JSON.stringify(body) }),
  exchangeRates: (legalEntityId: string) => request<ExchangeRate[]>(`/reference/exchange-rates?legalEntityId=${encodeURIComponent(legalEntityId)}`),
  createExchangeRate: (body: unknown) => request<ExchangeRate>('/reference/exchange-rates', { method: 'POST', body: JSON.stringify(body) }),
  supplierStatement: (id: string, legalEntityId: string, from?: string, to?: string) => request<{ restricted: boolean; orders: { id: string; documentNumber: string | null; amount: number; currency: string; status: string; date: string; receivedValue?: number }[]; invoices: { id: string; supplierInvoiceNumber: string; amount: number; currency: string; status: string; date: string }[]; payments: { id: string; documentNumber: string | null; amount: number; currency: string; status: string; date: string }[]; totals: { currency: string; ordersTotal: number; invoicesTotal: number; paymentsTotal: number; receivedTotal?: number; balance: number }[] }>(`/parties/${id}/statement?legalEntityId=${encodeURIComponent(legalEntityId)}${from ? `&from=${from}` : ''}${to ? `&to=${to}` : ''}`),
  parties: (legalEntityId: string) => request<Party[]>(`/parties?legalEntityId=${encodeURIComponent(legalEntityId)}`),
  createParty: (body: unknown) => request<Party>('/parties', { method: 'POST', body: JSON.stringify(body) }),
  partyContacts: (partyId: string, legalEntityId: string) => request<PartyContact[]>(`/parties/${partyId}/contacts?legalEntityId=${encodeURIComponent(legalEntityId)}`),
  createPartyContact: (partyId: string, body: unknown) => request<PartyContact>(`/parties/${partyId}/contacts`, { method: 'POST', body: JSON.stringify(body) }),
  departments: (legalEntityId: string) => request<Department[]>(`/departments?legalEntityId=${encodeURIComponent(legalEntityId)}`),
  createDepartment: (body: unknown) => request<Department>('/departments', { method: 'POST', body: JSON.stringify(body) }),
  archiveDepartment: (id: string, legalEntityId: string, expectedVersion: number) =>
    request<Department>(`/departments/${id}/archive`, { method: 'POST', body: JSON.stringify({ legalEntityId, expectedVersion }) }),
  branches: (legalEntityId: string) => request<Branch[]>(`/branches?legalEntityId=${encodeURIComponent(legalEntityId)}`),
  projects: (legalEntityId: string, search = '') => request<Project[]>(`/projects?legalEntityId=${encodeURIComponent(legalEntityId)}${search ? `&search=${encodeURIComponent(search)}` : ''}`),
  createProject: (body: unknown) => request<Project>('/projects', { method: 'POST', body: JSON.stringify(body) }),
  // Archiving is a confirmed sensitive operation (P1-08B.4): the request has to repeat the action,
  // name the object it acts on, and carry a replay-safe key, or the API answers 428.
  archiveProject: (id: string, legalEntityId: string, expectedVersion: number, idempotencyKey: string = newIdempotencyKey()) =>
    request<Project>(`/projects/${id}/archive`, {
      method: 'POST',
      body: JSON.stringify({ legalEntityId, expectedVersion }),
      headers: { 'x-confirm-action': 'archive', 'x-confirm-target': id, 'x-idempotency-key': idempotencyKey },
    }),
  sites: (projectId: string, legalEntityId: string) =>
    request<Site[]>(`/projects/${projectId}/sites?legalEntityId=${encodeURIComponent(legalEntityId)}`),
  createSite: (projectId: string, body: unknown) =>
    request<Site>(`/projects/${projectId}/sites`, { method: 'POST', body: JSON.stringify(body) }),
  sync: (operations: OfflineOperationInput[]) =>
    request<OfflineOperationResult[]>('/offline/operations', { method: 'POST', body: JSON.stringify({ operations }) }),
  conflicts: (legalEntityId: string) => request<SyncConflict[]>(`/offline/conflicts?legalEntityId=${encodeURIComponent(legalEntityId)}`),
  resolveConflict: (id: string, legalEntityId: string, resolution: 'keep_server' | 'apply_client') =>
    request<SyncConflict>(`/offline/conflicts/${id}/resolve`, { method: 'POST', body: JSON.stringify({ legalEntityId, resolution }) }),
};
