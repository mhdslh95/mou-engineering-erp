import { FormEvent, useCallback, useEffect, useMemo, useState } from 'react';
import { Archive, Building2, CloudOff, FolderKanban, MapPin, Moon, Plus, RefreshCw, Search, Sun, Wifi, type LucideIcon } from 'lucide-react';
import { permissionCatalog } from './lib/permissions';
import type { Branch, Department, LegalEntity, Party, PartyContact, Country, Currency, ExchangeRate, UnitOfMeasure, CatalogItem, DocumentRecord, DocumentVersion, WorkflowTask, AppNotification, AuditEvent, SearchResult, Employee, Role, RoleAssignment, UserProfile, CostCenter, NumberingRule, Project, ProjectStatus, Site, SiteStatus, SyncConflict } from '@mou/contracts';
import { api, authApi, configuredLegalEntityId, isHttpError, type ApprovalInboxItem, type DocumentLink, type DocumentShare, type PurchaseRequest, type ProjectDashboard, type ProjectParticipant, type ProjectPhase , exportAuditCsv } from './lib/api';
import { getSession, onSessionChange, type Session } from './lib/auth';
import { enqueue, loadQueue, removeOperations } from './lib/offline-queue';
import { Button } from './components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from './components/ui/card';
import { Input } from './components/ui/input';
import { Badge } from './components/ui/badge';

const statusAr: Record<ProjectStatus, string> = { planned: 'مخطط', active: 'نشط', on_hold: 'متوقف', completed: 'مكتمل', archived: 'مؤرشف' };
const statusOptions = Object.entries(statusAr) as [ProjectStatus, string][];
const selectClass = 'h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm';


function LoginScreen() {
  const [legalEntityId, setLegalEntityId] = useState(configuredLegalEntityId);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [totpCode, setTotpCode] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  async function submit(event: FormEvent) {
    event.preventDefault(); setBusy(true); setError('');
    try {
      await authApi.login({ legalEntityId: legalEntityId.trim(), email: email.trim(), password, ...(totpCode.trim() ? { totpCode: totpCode.trim() } : {}) });
    } catch (err) {
      setError(isHttpError(err) ? `فشل تسجيل الدخول (${err.status}): ${err.message}` : 'تعذر الاتصال بالـAPI.');
    } finally { setBusy(false); }
  }
  return (
    <main className="mx-auto grid min-h-screen max-w-md content-center gap-5 px-4 py-6">
      <Card>
        <CardHeader><CardTitle>تسجيل الدخول</CardTitle></CardHeader>
        <CardContent>
          <form className="grid gap-3" onSubmit={submit}>
            {error && <div role="alert" className="rounded-lg border border-red-300 bg-red-50 p-3 text-sm text-red-800">{error}</div>}
            {!configuredLegalEntityId && (
              <label className="grid gap-1 text-sm">معرّف الكيان القانوني
                <Input value={legalEntityId} onChange={e => setLegalEntityId(e.target.value)} required dir="ltr" />
              </label>
            )}
            <label className="grid gap-1 text-sm">البريد الإلكتروني
              <Input type="email" value={email} onChange={e => setEmail(e.target.value)} required dir="ltr" autoComplete="username" />
            </label>
            <label className="grid gap-1 text-sm">كلمة السر
              <Input type="password" value={password} onChange={e => setPassword(e.target.value)} required dir="ltr" autoComplete="current-password" />
            </label>
            <label className="grid gap-1 text-sm">كود التحقق TOTP (لو مفعّل)
              <Input value={totpCode} onChange={e => setTotpCode(e.target.value)} dir="ltr" inputMode="numeric" autoComplete="one-time-code" />
            </label>
            <Button type="submit" disabled={busy}>{busy ? 'جارٍ الدخول…' : 'دخول'}</Button>
          </form>
        </CardContent>
      </Card>

    </main>
  );
}

function TotpEnrolmentScreen({ session }: { session: Session }) {
  const [secret, setSecret] = useState(session.totpSecret ?? '');
  const [otpauthUrl, setOtpauthUrl] = useState(session.otpauthUrl ?? '');
  const [code, setCode] = useState('');
  const [recoveryCodes, setRecoveryCodes] = useState<string[]>([]);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    if (secret) return;
    // Restored enrolment session without the one-time secret: ask the API for a
    // fresh enrolment secret instead of leaving the user half-signed-in.
    authApi.enrollTotp().then(r => { setSecret(r.secret); setOtpauthUrl(r.otpauthUrl); })
      .catch(() => setError('تعذر بدء تسجيل TOTP. سجّل خروج وادخل من جديد.'));
  }, [secret]);
  async function submit(event: FormEvent) {
    event.preventDefault(); setBusy(true); setError('');
    try {
      const result = await authApi.verifyTotp(code.trim());
      setRecoveryCodes(result.recoveryCodes);
    } catch (err) {
      setError(isHttpError(err) ? `فشل التحقق (${err.status}): ${err.message}` : 'تعذر الاتصال بالـAPI.');
    } finally { setBusy(false); }
  }
  if (recoveryCodes.length) {
    return (
      <main className="mx-auto grid min-h-screen max-w-md content-center gap-5 px-4 py-6">
        <Card><CardHeader><CardTitle>تم تفعيل التحقق بخطوتين</CardTitle></CardHeader>
          <CardContent className="grid gap-3">
            <p className="text-sm">احفظ أكواد الاسترداد دي في مكان آمن؛ كل كود بيستخدم مرة واحدة:</p>
            <ul dir="ltr" className="grid gap-1 font-mono text-sm">{recoveryCodes.map(c => <li key={c}>{c}</li>)}</ul>
            <Button onClick={() => setRecoveryCodes([])}>متابعة</Button>
          </CardContent></Card>
      </main>
    );
  }
  return (
    <main className="mx-auto grid min-h-screen max-w-md content-center gap-5 px-4 py-6">
      <Card>
        <CardHeader><CardTitle>تسجيل التحقق بخطوتين (TOTP)</CardTitle></CardHeader>
        <CardContent>
          <form className="grid gap-3" onSubmit={submit}>
            {error && <div role="alert" className="rounded-lg border border-red-300 bg-red-50 p-3 text-sm text-red-800">{error}</div>}
            <p className="text-sm">حسابك إداري والتحقق بخطوتين إلزامي. ضيف السر ده في تطبيق المصادقة، أو افتح رابط الإعداد من نفس الجهاز:</p>
            {secret && <p dir="ltr" className="break-all rounded bg-muted p-3 font-mono text-sm">{secret}</p>}
            {otpauthUrl && <a className="text-sm underline" href={otpauthUrl}>فتح رابط إعداد TOTP</a>}
            <label className="grid gap-1 text-sm">الكود من تطبيق المصادقة
              <Input value={code} onChange={e => setCode(e.target.value)} required dir="ltr" inputMode="numeric" autoComplete="one-time-code" />
            </label>
            <Button type="submit" disabled={busy || !secret}>{busy ? 'جارٍ التحقق…' : 'تحقق وتفعيل'}</Button>
            <Button type="button" variant="outline" onClick={() => void authApi.logout()}>تسجيل خروج</Button>
          </form>
        </CardContent>
      </Card>
    </main>
  );
}

export default function App() {
  const [session, setSessionState] = useState<Session | null>(getSession());
  const [restoring, setRestoring] = useState(!getSession());
  const [projects, setProjects] = useState<Project[]>([]);
  const [sites, setSites] = useState<Site[]>([]);
  const [entities, setEntities] = useState<LegalEntity[]>([]);
  const [branches, setBranches] = useState<Branch[]>([]);
  const [departments, setDepartments] = useState<Department[]>([]);
  const [parties, setParties] = useState<Party[]>([]);
  const [statementPartyId, setStatementPartyId] = useState('');
  const [statementFrom, setStatementFrom] = useState('');
  const [statementTo, setStatementTo] = useState('');
  const [statement, setStatement] = useState<{ restricted: boolean; orders: { id: string; documentNumber: string | null; amount: number; currency: string; status: string; date: string; receivedValue?: number }[]; invoices: { id: string; supplierInvoiceNumber: string; amount: number; currency: string; status: string; date: string }[]; payments: { id: string; documentNumber: string | null; amount: number; currency: string; status: string; date: string }[]; totals: { currency: string; ordersTotal: number; invoicesTotal: number; paymentsTotal: number; receivedTotal?: number; balance: number }[] } | null>(null);
  const [selectedParty, setSelectedParty] = useState<Party | null>(null);
  const [partyContacts, setPartyContacts] = useState<PartyContact[]>([]);
  const [countries, setCountries] = useState<Country[]>([]);
  const [currencies, setCurrencies] = useState<Currency[]>([]);
  const [units, setUnits] = useState<UnitOfMeasure[]>([]);
  const [exchangeRates, setExchangeRates] = useState<ExchangeRate[]>([]);
  const [catalogItems, setCatalogItems] = useState<CatalogItem[]>([]);
  const [tasks, setTasks] = useState<WorkflowTask[]>([]);
  const [inbox, setInbox] = useState<ApprovalInboxItem[]>([]);
  const [myTasks, setMyTasks] = useState<WorkflowTask[]>([]);
  const [inboxError, setInboxError] = useState('');
  const [decisionReason, setDecisionReason] = useState<Record<string, string>>({});
  const [confirming, setConfirming] = useState<{ id: string; action: 'approve' | 'reject' } | null>(null);
  const [numberingRules, setNumberingRules] = useState<NumberingRule[]>([]);
  const [costCenters, setCostCenters] = useState<CostCenter[]>([]);
  const [userProfiles, setUserProfiles] = useState<UserProfile[]>([]);
  const [roles, setRoles] = useState<Role[]>([]);
  const [passwordForm, setPasswordForm] = useState({ current: '', next: '', confirm: '' });
  const [totpSecret, setTotpSecret] = useState<{ secret: string; otpauthUrl: string } | null>(null);
  const [totpCode, setTotpCode] = useState('');
  const [reenrollPassword, setReenrollPassword] = useState('');
  const [recoveryCodes, setRecoveryCodes] = useState<string[]>([]);
  const [mySessions, setMySessions] = useState<{ id: string; deviceId: string; deviceName: string | null; createdAt: string; scope: string; current?: boolean }[] | null>(null);
  const [selfApproval, setSelfApproval] = useState<boolean | null>(null);
  const [authUsers, setAuthUsers] = useState<{ id: string; email: string; actorId: string; totpEnabled: boolean; status: string; createdAt: string }[] | null>(null);
  const [userForm, setUserForm] = useState({ email: '', actorId: '', password: '' });
  const [assignForm, setAssignForm] = useState({ actorId: '', roleId: '' });
  const [roleAssignments, setRoleAssignments] = useState<RoleAssignment[]>([]);
  const [employees, setEmployees] = useState<Employee[]>([]);
  const [auditEvents, setAuditEvents] = useState<AuditEvent[]>([]);
  const [activityFilters, setActivityFilters] = useState({ entityType: '', action: '', actorId: '', from: '', to: '' });
  const [activityPage, setActivityPage] = useState(0);
  const [activityRows, setActivityRows] = useState<AuditEvent[] | null>(null);
  const [searchDone, setSearchDone] = useState(false);
  const [searchResults, setSearchResults] = useState<SearchResult[]>([]);
  const [searchQuery, setSearchQuery] = useState("");
  const [notifications, setNotifications] = useState<AppNotification[]>([]);
  const [documents, setDocuments] = useState<DocumentRecord[]>([]);
  const [selectedDocument, setSelectedDocument] = useState<DocumentRecord | null>(null);
  const [shares, setShares] = useState<DocumentShare[]>([]);
  const [links, setLinks] = useState<DocumentLink[]>([]);
  const [shareForm, setShareForm] = useState({ granteeType: 'actor', granteeId: '', permission: 'view', expiresAt: '' });
  const [linkForm, setLinkForm] = useState({ days: '7', maxUses: '' });
  const [newToken, setNewToken] = useState('');
  const [redeemToken, setRedeemToken] = useState('');
  const [purchaseRequests, setPurchaseRequests] = useState<PurchaseRequest[]>([]);
  const [receipts, setReceipts] = useState<{ id: string; purchaseOrderId: string; documentNumber: string | null; receivedOn: string; status: string }[]>([]);
  const [receiptDate, setReceiptDate] = useState(new Date().toISOString().slice(0, 10));
  const [receiptForm, setReceiptForm] = useState<{ orderId: string; lines: { id: string; description: string; ordered: number; received?: number; remaining?: number; quantity: string }[] } | null>(null);
  const [receiptNotes, setReceiptNotes] = useState('');
  const [purchaseOrders, setPurchaseOrders] = useState<{ id: string; documentNumber: string | null; purchaseRequestId: string; supplierPartyId: string; currency: string; total: number; status: string; createdAt?: string }[]>([]);
  const [orderStatusFilter, setOrderStatusFilter] = useState('');
  const [orderForm, setOrderForm] = useState({ purchaseRequestId: '', supplierPartyId: '', currency: 'EGP', total: '', notes: '' });
  const [serverReport, setServerReport] = useState<Awaited<ReturnType<typeof api.purchasesReport>> | null>(null);
  const [reportFrom, setReportFrom] = useState(new Date().toISOString().slice(0, 8) + '01');
  const [reportTo, setReportTo] = useState(new Date().toISOString().slice(0, 10));

  const [payments, setPayments] = useState<{ id: string; documentNumber: string | null; purchaseOrderId: string; amount: number; currency: string; paidOn: string; method: string; status: string }[]>([]);
  const [paymentOrderFilter, setPaymentOrderFilter] = useState('');
  const [paymentForm, setPaymentForm] = useState({ purchaseOrderId: '', amount: '', currency: 'EGP', paidOn: '', method: 'تحويل', reference: '' });
  const [voidReason, setVoidReason] = useState('');
  const [docPolicy, setDocPolicy] = useState<{ maxSizeBytes: number; allowedMimeTypes: string[]; retentionDays: number | null } | null>(null);
  const [docPolicyLoaded, setDocPolicyLoaded] = useState(false);
  const [policyForm, setPolicyForm] = useState({ maxSizeMb: '', mimeTypes: '', retentionDays: '' });
  const [supplierInvoices, setSupplierInvoices] = useState<{ id: string; documentNumber: string | null; purchaseOrderId: string; supplierInvoiceNumber: string; invoiceDate: string; dueDate: string | null; amount: number; currency: string; status: string; receivedValue?: number | null }[]>([]);
  const [invoiceOrderFilter, setInvoiceOrderFilter] = useState('');
  const [printDoc, setPrintDoc] = useState<{ title: string; number: string; date: string; supplier: string; status: string; description: string; amount: number; currency: string; supplierInvoiceNumber?: string; numberLabel?: string; lines?: { lineNo: number; description: string; quantity: number; unitPrice: number; lineTotal: number; receivedQuantity?: number; remainingQuantity?: number }[] } | null>(null);
  const [orderLines, setOrderLines] = useState<{ description: string; quantity: string; unitPrice: string }[]>([]);
  const [invoiceStatusFilter, setInvoiceStatusFilter] = useState('');
  const [invoiceForm, setInvoiceForm] = useState({ purchaseOrderId: '', supplierInvoiceNumber: '', invoiceDate: '', dueDate: '', amount: '', currency: 'EGP', notes: '' });
  const [invoiceVoidReason, setInvoiceVoidReason] = useState('');
  const [importKind, setImportKind] = useState('parties');
  const [importCsv, setImportCsv] = useState('');
  const [importResult, setImportResult] = useState<{ total: number; valid: number; invalid: number; rows: { line: number; ok: boolean; error: string | null }[] } | null>(null);
  const [dashboard, setDashboard] = useState<ProjectDashboard | null>(null);
  const [financials, setFinancials] = useState<{ restricted: boolean; currencies: { currency: string; approvedRequests: { count: number; amount: number }; issuedOrders: { count: number; amount: number }; recordedPayments: { count: number; amount: number }; remainingOnIssuedOrders: number }[] } | null>(null);
  const [phases, setPhases] = useState<ProjectPhase[]>([]);
  const [participants, setParticipants] = useState<ProjectParticipant[]>([]);
  const [phaseForm, setPhaseForm] = useState({ code: '', nameAr: '', nameEn: '', plannedStart: '', plannedEnd: '' });
  const [participantForm, setParticipantForm] = useState({ partyId: '', role: 'contractor', startsOn: '', endsOn: '' });
  const [prForm, setPrForm] = useState({ description: '', amount: '', currency: 'EGP', costCenterId: '', projectId: '', supplierPartyId: '', requiredDate: '' });
  const [documentVersions, setDocumentVersions] = useState<DocumentVersion[]>([]);
  const [selected, setSelected] = useState<Project | null>(null);
  const [search, setSearch] = useState('');
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [offlineMode, setOfflineMode] = useState(false);
  const [queueCount, setQueueCount] = useState(loadQueue().length);
  const [conflicts, setConflicts] = useState<SyncConflict[]>([]);
  const [dark, setDark] = useState(false);
  const [selectedEntityId, setSelectedEntityId] = useState('');
  useEffect(() => {
    if (!selectedEntityId || !reportFrom || !reportTo) return;
    void (async () => {
      try { setServerReport(await api.purchasesReport(selectedEntityId, reportFrom, reportTo)); }
      catch { setServerReport(null); }
    })();
  }, [selectedEntityId, reportFrom, reportTo]);

  const [selectedBranchId, setSelectedBranchId] = useState('');
  const [projectForm, setProjectForm] = useState<{ code: string; nameAr: string; nameEn: string; currency: string; managerName: string; status: ProjectStatus }>({ code: '', nameAr: '', nameEn: '', currency: 'EGP', managerName: '', status: 'planned' });
  const [numberingForm, setNumberingForm] = useState({ documentType: 'document', prefix: 'DOC-', padding: 6 });
  const [costCenterForm, setCostCenterForm] = useState({ code: '', nameAr: '', nameEn: '' });
  const [profileForm, setProfileForm] = useState({ actorId: '', displayNameAr: '', displayNameEn: '', email: '' });
  const [roleForm, setRoleForm] = useState({ code: '', nameAr: '', nameEn: '', permissions: ['projects.read'] as string[] });
  const [employeeForm, setEmployeeForm] = useState({ code: '', nameAr: '', nameEn: '', jobTitle: '', email: '' });
  const [taskForm, setTaskForm] = useState({ titleAr: '', titleEn: '', assigneeId: 'local-admin', priority: 'normal', dueAt: '', projectId: '', siteId: '' });
  const [taskTab, setTaskTab] = useState<'mine' | 'all'>('mine');
  const [taskStatusFilter, setTaskStatusFilter] = useState('');
  const [taskPriorityFilter, setTaskPriorityFilter] = useState('');
  const [taskProjectFilter, setTaskProjectFilter] = useState('');
  const [selectedTask, setSelectedTask] = useState<WorkflowTask | null>(null);
  const [taskComments, setTaskComments] = useState<{ id: string; body: string; createdBy: string; createdAt: string }[]>([]);
  const [commentBody, setCommentBody] = useState('');
  const [notifUnreadOnly, setNotifUnreadOnly] = useState(true);
  const [allNotifications, setAllNotifications] = useState<AppNotification[]>([]);
  const [documentForm, setDocumentForm] = useState({ documentType: 'contract', titleAr: '', titleEn: '', referenceCode: '' });
  const [versionForm, setVersionForm] = useState({ fileName: '', mimeType: 'application/pdf', sizeBytes: '', sha256: '' });
  const [catalogForm, setCatalogForm] = useState({ itemType: 'material', code: '', nameAr: '', nameEn: '', category: '', unitId: '' });
  const [referenceForm, setReferenceForm] = useState({ countryCode: '', countryAr: '', countryEn: '', currencyCode: '', currencyAr: '', currencyEn: '', unitCode: '', unitAr: '', unitEn: '', unitSymbol: '', unitCategory: 'quantity', fromCurrency: 'USD', toCurrency: 'EGP', rate: '', effectiveDate: '' });
  const [partyForm, setPartyForm] = useState({ code: '', nameAr: '', nameEn: '', partyType: 'company', role: 'client' });
  const [contactForm, setContactForm] = useState({ name: '', jobTitle: '', email: '', phone: '' });
  const [entityForm, setEntityForm] = useState({ code: '', nameAr: '', nameEn: '', countryCode: 'EG', baseCurrency: 'EGP' });
  const [branchForm, setBranchForm] = useState({ code: '', nameAr: '', nameEn: '' });
  const [departmentForm, setDepartmentForm] = useState({ code: '', nameAr: '', nameEn: '' });
  const [siteForm, setSiteForm] = useState<{ code: string; nameAr: string; nameEn: string; address: string; status: SiteStatus }>({ code: '', nameAr: '', nameEn: '', address: '', status: 'planned' });

  const refresh = useCallback(async () => {
    setError('');
    try {
      const entityRows = await api.legalEntities();
      setEntities(entityRows);
      const entityId = entityRows.some(e => e.id === selectedEntityId) ? selectedEntityId : entityRows[0]?.id ?? '';
      if (entityId !== selectedEntityId) setSelectedEntityId(entityId);
      if (!entityId) { setProjects([]); setBranches([]); setDepartments([]); setParties([]); setSelectedParty(null); setPartyContacts([]); setConflicts([]); setSelected(null); setSites([]); return; }
      const [projectRows, branchRows, departmentRows, partyRows, conflictRows, countryRows, currencyRows, unitRows, rateRows, catalogRows, documentRows, taskRows, notificationRows, auditPage, employeeRows, roleRows, assignmentRows, profileRows, costCenterRows, numberingRows] = await Promise.all([
        api.projects(entityId, search), api.branches(entityId), api.departments(entityId), api.parties(entityId), api.conflicts(entityId), api.countries(), api.currencies(), api.units(), api.exchangeRates(entityId), api.catalogItems(entityId), api.documents(entityId), api.tasks(entityId), api.notifications(entityId), api.auditEvents(entityId), api.employees(entityId), api.roles(entityId), api.roleAssignments(entityId), api.userProfiles(entityId), api.costCenters(entityId), api.numberingRules(entityId),
      ]);
      setProjects(projectRows); setBranches(branchRows); setDepartments(departmentRows); setParties(partyRows); setConflicts(conflictRows); setCountries(countryRows); setCurrencies(currencyRows); setUnits(unitRows); setExchangeRates(rateRows); setCatalogItems(catalogRows); setDocuments(documentRows); setTasks(taskRows); setNotifications(notificationRows); setAuditEvents(auditPage.items); setEmployees(employeeRows); setRoles(roleRows); setRoleAssignments(assignmentRows); setUserProfiles(profileRows); setCostCenters(costCenterRows); setNumberingRules(numberingRows);
      if (!branchRows.some(b => b.id === selectedBranchId)) setSelectedBranchId(branchRows[0]?.id ?? '');
      const current = selected ? projectRows.find(p => p.id === selected.id) ?? null : projectRows[0] ?? null;
      setSelected(current);
      setSites(current ? await api.sites(current.id, entityId) : []);
    } catch {
      setError('تعذر الاتصال بالـAPI. تأكد من تشغيل PostgreSQL والـAPI محليًا، أو فعّل وضع Offline لإضافة عمليات لقائمة المزامنة.');
    }
  }, [search, selected?.id, selectedBranchId, selectedEntityId]);

  async function previewImport() { try { setImportResult(await api.importPreview(importKind, { legalEntityId: selectedEntityId, csv: importCsv })); } catch (e) { setError(e instanceof Error ? e.message : 'تعذّرت المعاينة / Preview failed'); } }
  async function commitImport() { try { const r = await api.importCommit(importKind, { legalEntityId: selectedEntityId, csv: importCsv }); setNotice(`اتحفظ ${r.created} صف واترفض ${r.rejected}. / Saved ${r.created}, rejected ${r.rejected}.`); setImportResult(null); await refresh(); } catch (e) { setError(e instanceof Error ? e.message : 'تعذّر التنفيذ / Import failed'); } }
  useEffect(() => onSessionChange(setSessionState), []);
  useEffect(() => { void authApi.restore().finally(() => setRestoring(false)); }, []);
  useEffect(() => { if (session?.scope === 'full') void refresh(); }, [refresh, session?.scope]);
  const loadInbox = useCallback(async () => {
    if (!selectedEntityId) return;
    try { setInbox(await api.approvalsInbox(selectedEntityId)); setInboxError(''); }
    catch (err) { setInbox([]); setInboxError(isHttpError(err) && err.status === 403 ? 'لا توجد صلاحية موافقات مالية لهذا الحساب. / No finance approval permission.' : 'تعذر تحميل صندوق الموافقات. / Could not load the approvals inbox.'); }
    try { setMyTasks(await api.myTasks(selectedEntityId)); } catch { setMyTasks([]); }
    try { setPurchaseRequests(await api.purchaseRequests(selectedEntityId)); } catch { setPurchaseRequests([]); }
    try { setPurchaseOrders(await api.purchaseOrders(selectedEntityId)); } catch { setPurchaseOrders([]); }
    try { setPayments(await api.payments(selectedEntityId)); } catch { setPayments([]); }
    try { setSupplierInvoices(await api.supplierInvoices(selectedEntityId)); } catch { setSupplierInvoices([]); }
    try { setAuthUsers(await api.authUsers(selectedEntityId)); } catch { setAuthUsers(null); }
    try { setSelfApproval((await api.selfApproval(selectedEntityId)).allowSelfApproval); } catch { setSelfApproval(null); }
    try { setReceipts(await api.receipts(selectedEntityId)); } catch { setReceipts([]); }
    try { const policy = await api.documentPolicy(selectedEntityId); setDocPolicy(policy); setDocPolicyLoaded(true);
      if (policy) setPolicyForm({ maxSizeMb: String(policy.maxSizeBytes / 1048576), mimeTypes: policy.allowedMimeTypes.join(', '), retentionDays: policy.retentionDays === null ? '' : String(policy.retentionDays) }); }
    catch { setDocPolicy(null); setDocPolicyLoaded(true); }
  }, [selectedEntityId]);
  useEffect(() => { if (session?.scope === 'full') void loadInbox(); }, [loadInbox, session?.scope]);
  const loadBoard = useCallback(async () => {
    if (!selected || !selectedEntityId) { setDashboard(null); setPhases([]); setParticipants([]); return; }
    try {
      const [dash, phaseRows, participantRows] = await Promise.all([
        api.projectDashboard(selected.id, selectedEntityId),
        api.projectPhases(selected.id, selectedEntityId),
        api.projectParticipants(selected.id, selectedEntityId)]);
      setDashboard(dash); setPhases(phaseRows); setParticipants(participantRows);
      try { setFinancials(await api.projectFinancials(selected.id, selectedEntityId)); } catch { setFinancials(null); }
    } catch (err) { setError(isHttpError(err) ? `تعذر تحميل لوحة المشروع (${err.status}): ${err.message}` : 'تعذر تحميل لوحة المشروع.'); }
  }, [selected, selectedEntityId]);
  useEffect(() => { if (session?.scope === 'full') void loadBoard(); }, [loadBoard, session?.scope]);
  useEffect(() => { document.documentElement.classList.toggle('dark', dark); }, [dark]);

  const stats = useMemo(() => ({
    total: projects.length,
    active: projects.filter(p => p.status === 'active').length,
    sites: sites.length,
    conflicts: conflicts.length,
  }), [projects, sites, conflicts]);

  async function submitProject(event: FormEvent) {
    event.preventDefault();
    const entity = entities.find(e => e.id === selectedEntityId);
    if (!entity) { setError('اختر كيانًا قانونيًا أولًا. لو القائمة فارغة شغّل db:seed محليًا.'); return; }
    const payload = { id: crypto.randomUUID(), ...projectForm, legalEntityId: entity.id,
      branchId: selectedBranchId || null };
    if (offlineMode) {
      enqueue('project.create', payload); setQueueCount(loadQueue().length);
      setNotice('أُضيف المشروع إلى قائمة Offline وسيُزامن بمعرّف عملية وIdempotency Key.');
    } else {
      try { await api.createProject(payload); setNotice('تم إنشاء المشروع وحفظه في قاعدة البيانات.'); await refresh(); }
      catch (err) {
        if (isHttpError(err)) setError(`رفض الخادم إنشاء المشروع (${err.status}): ${err.message}`);
        else { enqueue('project.create', payload); setQueueCount(loadQueue().length); setError('انقطع الاتصال، فحُفظت العملية في قائمة Offline بدل فقدها.'); }
      }
    }
    setProjectForm({ code: '', nameAr: '', nameEn: '', currency: 'EGP', managerName: '', status: 'planned' });
  }

  async function submitSite(event: FormEvent) {
    event.preventDefault();
    if (!selected) return;
    const payload = { id: crypto.randomUUID(), projectId: selected.id, legalEntityId: selected.legalEntityId, ...siteForm };
    if (offlineMode) {
      enqueue('site.create', payload); setQueueCount(loadQueue().length); setNotice('أُضيف الموقع إلى قائمة Offline.');
    } else {
      try { await api.createSite(selected.id, payload); setNotice('تم إنشاء الموقع.'); await refresh(); }
      catch (err) {
        if (isHttpError(err)) setError(`رفض الخادم إنشاء الموقع (${err.status}): ${err.message}`);
        else { enqueue('site.create', payload); setQueueCount(loadQueue().length); setError('انقطع الاتصال، فحُفظ الموقع في قائمة Offline.'); }
      }
    }
    setSiteForm({ code: '', nameAr: '', nameEn: '', address: '', status: 'planned' });
  }

  async function syncQueue() {
    const queue = loadQueue();
    if (!queue.length) { setNotice('قائمة Offline فارغة.'); return; }
    try {
      const results = await api.sync(queue);
      const done = results.filter(r => r.status === 'synced' || r.status === 'duplicate' || r.status === 'failed').map(r => r.operationId);
      removeOperations(done); setQueueCount(loadQueue().length);
      const conflictCount = results.filter(r => r.status === 'conflict').length;
      const failed = results.filter(r => r.status === 'failed');
      if (failed.length) setError(`فشلت ${failed.length} عملية على الخادم: ${failed.map(r => r.message).join('؛ ')}`);
      setNotice(conflictCount ? `اكتملت المزامنة، وظهر ${conflictCount} تعارض يحتاج قرارًا.` : 'اكتملت المزامنة.');
      await refresh();
    } catch (err) {
      if (isHttpError(err)) setError(`رفض الخادم المزامنة (${err.status}): ${err.message} — العمليات ما زالت محفوظة محليًا.`);
      else setError('تعذرت المزامنة لانقطاع الاتصال؛ العمليات ما زالت محفوظة محليًا.');
    }
  }

  async function resolve(conflict: SyncConflict, resolution: 'keep_server' | 'apply_client') {
    try {
      await api.resolveConflict(conflict.id, selectedEntityId, resolution);
      removeOperations([conflict.operationId]); setQueueCount(loadQueue().length);
      setNotice(resolution === 'keep_server' ? 'تم الاحتفاظ بنسخة الخادم.' : 'تم تطبيق نسخة العميل بعد مراجعة التعارض.');
      await refresh();
    } catch (err) {
      setError(isHttpError(err) ? `رفض الخادم حل التعارض (${err.status}): ${err.message}` : 'تعذر حل التعارض لانقطاع الاتصال.');
    }
  }

  async function archiveSelected() {
    if (!selected) return;
    try {
      await api.archiveProject(selected.id, selected.legalEntityId, selected.version);
      setNotice('تمت أرشفة المشروع.');
      await refresh();
    } catch (err) {
      setError(isHttpError(err) ? `رفض الخادم أرشفة المشروع (${err.status}): ${err.message}` : 'تعذرت الأرشفة لانقطاع الاتصال؛ لم يتغير المشروع.');
    }
  }

  async function submitEntity(event: FormEvent) {
    event.preventDefault();
    try {
      const entity = await api.createLegalEntity(entityForm);
      setSelectedEntityId(entity.id); setEntityForm({ code: '', nameAr: '', nameEn: '', countryCode: 'EG', baseCurrency: 'EGP' });
      setNotice('تم إنشاء الكيان القانوني.'); await refresh();
    } catch (err) { setError(isHttpError(err) ? `رفض الخادم إنشاء الكيان (${err.status}): ${err.message}` : 'تعذر إنشاء الكيان لانقطاع الاتصال.'); }
  }
  async function submitBranch(event: FormEvent) {
    event.preventDefault(); if (!selectedEntityId) return;
    try {
      await api.createBranch({ legalEntityId: selectedEntityId, ...branchForm });
      setBranchForm({ code: '', nameAr: '', nameEn: '' }); setNotice('تم إنشاء الفرع.'); await refresh();
    } catch (err) { setError(isHttpError(err) ? `رفض الخادم إنشاء الفرع (${err.status}): ${err.message}` : 'تعذر إنشاء الفرع لانقطاع الاتصال.'); }
  }
  async function submitDepartment(event: FormEvent) {
    event.preventDefault(); if (!selectedEntityId) return;
    try {
      await api.createDepartment({ legalEntityId: selectedEntityId, branchId: selectedBranchId || null, ...departmentForm });
      setDepartmentForm({ code: '', nameAr: '', nameEn: '' }); setNotice('تم إنشاء الإدارة.'); await refresh();
    } catch (err) { setError(isHttpError(err) ? `رفض الخادم إنشاء الإدارة (${err.status}): ${err.message}` : 'تعذر إنشاء الإدارة لانقطاع الاتصال.'); }
  }

  async function submitParty(event: FormEvent) {
    event.preventDefault(); if (!selectedEntityId) return;
    try {
      const party = await api.createParty({ legalEntityId: selectedEntityId, code: partyForm.code, nameAr: partyForm.nameAr, nameEn: partyForm.nameEn, partyType: partyForm.partyType, roles: [partyForm.role] });
      setSelectedParty(party); setPartyContacts([]); setPartyForm({ code: '', nameAr: '', nameEn: '', partyType: 'company', role: 'client' });
      setNotice('تم إنشاء الطرف.'); await refresh();
    } catch (err) { setError(isHttpError(err) ? `رفض الخادم إنشاء الطرف (${err.status}): ${err.message}` : 'تعذر إنشاء الطرف لانقطاع الاتصال.'); }
  }
  async function chooseParty(party: Party) {
    setSelectedParty(party);
    try { setPartyContacts(await api.partyContacts(party.id, party.legalEntityId)); }
    catch (err) { setError(isHttpError(err) ? `تعذر تحميل جهات الاتصال (${err.status}): ${err.message}` : 'تعذر تحميل جهات الاتصال.'); }
  }
  async function submitContact(event: FormEvent) {
    event.preventDefault(); if (!selectedParty) return;
    try {
      await api.createPartyContact(selectedParty.id, { legalEntityId: selectedParty.legalEntityId, ...contactForm, isPrimary: partyContacts.length === 0 });
      setContactForm({ name: '', jobTitle: '', email: '', phone: '' }); setNotice('تمت إضافة جهة الاتصال.');
      setPartyContacts(await api.partyContacts(selectedParty.id, selectedParty.legalEntityId));
    } catch (err) { setError(isHttpError(err) ? `رفض الخادم إضافة جهة الاتصال (${err.status}): ${err.message}` : 'تعذر إضافة جهة الاتصال لانقطاع الاتصال.'); }
  }

  async function submitReference(event: FormEvent) {
    event.preventDefault();
    try {
      if (referenceForm.countryCode) await api.createCountry({ code: referenceForm.countryCode, nameAr: referenceForm.countryAr, nameEn: referenceForm.countryEn });
      if (referenceForm.currencyCode) await api.createCurrency({ code: referenceForm.currencyCode, nameAr: referenceForm.currencyAr, nameEn: referenceForm.currencyEn });
      if (referenceForm.unitCode) await api.createUnit({ code: referenceForm.unitCode, nameAr: referenceForm.unitAr, nameEn: referenceForm.unitEn, symbol: referenceForm.unitSymbol, category: referenceForm.unitCategory });
      if (referenceForm.rate && selectedEntityId) await api.createExchangeRate({ legalEntityId: selectedEntityId, fromCurrency: referenceForm.fromCurrency, toCurrency: referenceForm.toCurrency, rate: Number(referenceForm.rate), effectiveDate: referenceForm.effectiveDate });
      setNotice('تم حفظ البيانات المرجعية.'); await refresh();
    } catch (err) { setError(isHttpError(err) ? `رفض الخادم البيانات المرجعية (${err.status}): ${err.message}` : 'تعذر حفظ البيانات المرجعية لانقطاع الاتصال.'); }
  }

  async function submitCatalog(event: FormEvent) {
    event.preventDefault(); if (!selectedEntityId) return;
    try {
      await api.createCatalogItem({ legalEntityId: selectedEntityId, ...catalogForm, unitId: catalogForm.unitId || null });
      setCatalogForm({ itemType: 'material', code: '', nameAr: '', nameEn: '', category: '', unitId: '' });
      setNotice('تم إنشاء بند الكتالوج.'); await refresh();
    } catch (err) { setError(isHttpError(err) ? `رفض الخادم بند الكتالوج (${err.status}): ${err.message}` : 'تعذر إنشاء بند الكتالوج لانقطاع الاتصال.'); }
  }

  async function submitNumbering(event: FormEvent) {
    event.preventDefault(); if (!selectedEntityId) return;
    try {
      await api.createNumberingRule({ legalEntityId: selectedEntityId, ...numberingForm });
      setNotice('تم إنشاء قاعدة الترقيم.'); await refresh();
    } catch (err) { setError(isHttpError(err) ? `رفض الخادم قاعدة الترقيم (${err.status}): ${err.message}` : 'تعذر إنشاء قاعدة الترقيم.'); }
  }
  async function submitCostCenter(event: FormEvent) {
    event.preventDefault(); if (!selectedEntityId) return;
    try {
      await api.createCostCenter({ legalEntityId: selectedEntityId, ...costCenterForm });
      setCostCenterForm({ code: '', nameAr: '', nameEn: '' }); setNotice('تم إنشاء مركز التكلفة.'); await refresh();
    } catch (err) { setError(isHttpError(err) ? `رفض الخادم مركز التكلفة (${err.status}): ${err.message}` : 'تعذر إنشاء مركز التكلفة.'); }
  }
  async function submitProfile(event: FormEvent) {
    event.preventDefault(); if (!selectedEntityId) return;
    try {
      await api.createUserProfile({ legalEntityId: selectedEntityId, ...profileForm, email: profileForm.email || null });
      setProfileForm({ actorId: '', displayNameAr: '', displayNameEn: '', email: '' }); setNotice('تم إنشاء ملف المستخدم.'); await refresh();
    } catch (err) { setError(isHttpError(err) ? `رفض الخادم ملف المستخدم (${err.status}): ${err.message}` : 'تعذر إنشاء ملف المستخدم.'); }
  }
  async function submitRole(event: FormEvent) {
    event.preventDefault(); if (!selectedEntityId) return;
    try {
      await api.createRole({ legalEntityId: selectedEntityId, code: roleForm.code, nameAr: roleForm.nameAr, nameEn: roleForm.nameEn, permissions: roleForm.permissions });
      setRoleForm({ code: '', nameAr: '', nameEn: '', permissions: ['projects.read'] }); setNotice('تم إنشاء الدور.'); await refresh();
    } catch (err) { setError(isHttpError(err) ? `رفض الخادم الدور (${err.status}): ${err.message}` : 'تعذر إنشاء الدور.'); }
  }
  async function submitEmployee(event: FormEvent) {
    event.preventDefault(); if (!selectedEntityId) return;
    try {
      await api.createEmployee({ legalEntityId: selectedEntityId, ...employeeForm, email: employeeForm.email || null, jobTitle: employeeForm.jobTitle || null });
      setEmployeeForm({ code: '', nameAr: '', nameEn: '', jobTitle: '', email: '' }); setNotice('تم إنشاء الموظف.'); await refresh();
    } catch (err) { setError(isHttpError(err) ? `رفض الخادم الموظف (${err.status}): ${err.message}` : 'تعذر إنشاء الموظف.'); }
  }
  async function submitSearch(event: FormEvent) {
    event.preventDefault(); if (!selectedEntityId) return;
    try { setSearchResults(await api.search(selectedEntityId, searchQuery)); setSearchDone(true); }
    catch (err) { setSearchDone(true); setSearchResults([]);
      setError(isHttpError(err) && err.status === 403 ? 'لا توجد صلاحية البحث العام (master_data.read). / No master_data.read permission.'
        : isHttpError(err) ? `تعذر البحث (${err.status}): ${err.message}` : 'تعذر البحث.'); }
  }
  async function submitTask(event: FormEvent) {
    event.preventDefault(); if (!selectedEntityId) return;
    try {
      await api.createTask({ legalEntityId: selectedEntityId, titleAr: taskForm.titleAr, titleEn: taskForm.titleEn, assigneeId: taskForm.assigneeId, priority: taskForm.priority, status: 'todo', dueAt: taskForm.dueAt || null, projectId: taskForm.projectId || selected?.id || null, siteId: taskForm.siteId || null });
      setTaskForm({ titleAr: '', titleEn: '', assigneeId: 'local-admin', priority: 'normal', dueAt: '', projectId: '', siteId: '' }); setNotice('تم إنشاء المهمة.'); await refresh();
    } catch (err) { setError(isHttpError(err) ? `رفض الخادم المهمة (${err.status}): ${err.message}` : 'تعذر إنشاء المهمة لانقطاع الاتصال.'); }
  }
  async function advanceTask(task: WorkflowTask) {
    const next = task.status === 'todo' ? 'in_progress' : task.status === 'in_progress' ? 'done' : null;
    if (!next) return;
    try { await api.updateTask(task.id, { legalEntityId: task.legalEntityId, expectedVersion: task.version, status: next }); await refresh(); }
    catch (err) { setError(isHttpError(err) ? `تعذر تحديث المهمة (${err.status}): ${err.message}` : 'تعذر تحديث المهمة.'); }
  }
  async function submitDocument(event: FormEvent) {
    event.preventDefault(); if (!selectedEntityId) return;
    try {
      const doc = await api.createDocument({ legalEntityId: selectedEntityId, projectId: selected?.id ?? null, ...documentForm, referenceCode: documentForm.referenceCode || null });
      setSelectedDocument(doc); setDocumentVersions([]); setDocumentForm({ documentType: 'contract', titleAr: '', titleEn: '', referenceCode: '' });
      setNotice('تم إنشاء المستند.'); await refresh();
    } catch (err) { setError(isHttpError(err) ? `رفض الخادم المستند (${err.status}): ${err.message}` : 'تعذر إنشاء المستند لانقطاع الاتصال.'); }
  }
  async function loadSharing(doc: DocumentRecord) {
    try {
      const [shareRows, linkRows] = await Promise.all([
        api.documentShares(doc.id, doc.legalEntityId), api.documentLinks(doc.id, doc.legalEntityId)]);
      setShares(shareRows); setLinks(linkRows);
    } catch (err) { setShares([]); setLinks([]); setError(isHttpError(err) ? `تعذر تحميل المشاركات واللينكات (${err.status}): ${err.message}` : 'تعذر تحميل المشاركات واللينكات.'); }
  }
  async function chooseDocument(doc: DocumentRecord) {
    setSelectedDocument(doc); setNewToken('');
    try { setDocumentVersions(await api.documentVersions(doc.id, doc.legalEntityId)); }
    catch (err) { setError(isHttpError(err) ? `تعذر تحميل إصدارات المستند (${err.status}): ${err.message}` : 'تعذر تحميل إصدارات المستند.'); }
    await loadSharing(doc);
  }
  async function submitPhase(event: FormEvent) {
    event.preventDefault(); if (!selected) return;
    try {
      await api.createProjectPhase(selected.id, {
        legalEntityId: selectedEntityId, code: phaseForm.code, nameAr: phaseForm.nameAr, nameEn: phaseForm.nameEn,
        ...(phaseForm.plannedStart ? { plannedStart: phaseForm.plannedStart } : {}),
        ...(phaseForm.plannedEnd ? { plannedEnd: phaseForm.plannedEnd } : {}),
      });
      setPhaseForm({ code: '', nameAr: '', nameEn: '', plannedStart: '', plannedEnd: '' });
      setNotice('تمت إضافة المرحلة. / Phase created.'); await loadBoard();
    } catch (err) { setError(isHttpError(err) ? `رفض الخادم المرحلة (${err.status}): ${err.message}` : 'تعذر إنشاء المرحلة.'); }
  }
  async function changePhaseStatus(phase: ProjectPhase, status: string) {
    try {
      await api.updateProjectPhase(phase.id, { legalEntityId: selectedEntityId, expectedVersion: phase.version, status });
      await loadBoard();
    } catch (err) {
      if (isHttpError(err) && err.status === 409) {
        setError(`انتقال حالة غير مسموح من ${phase.status} إلى ${status}. المسموح: planned ← active/cancelled، active ← blocked/completed/cancelled، blocked ← active/cancelled، والمكتملة والملغاة نهائيتان. / Invalid phase transition ${phase.status} to ${status}. Allowed: planned to active/cancelled, active to blocked/completed/cancelled, blocked to active/cancelled; completed and cancelled are final.`);
      } else setError(isHttpError(err) ? `فشل تعديل المرحلة (${err.status}): ${err.message}` : 'فشل تعديل المرحلة.');
    }
  }
  async function submitParticipant(event: FormEvent) {
    event.preventDefault(); if (!selected) return;
    try {
      await api.createProjectParticipant(selected.id, {
        legalEntityId: selectedEntityId, partyId: participantForm.partyId, role: participantForm.role,
        ...(participantForm.startsOn ? { startsOn: participantForm.startsOn } : {}),
        ...(participantForm.endsOn ? { endsOn: participantForm.endsOn } : {}),
      });
      setParticipantForm({ ...participantForm, partyId: '' });
      setNotice('تمت إضافة المشارك. / Participant added.'); await loadBoard();
    } catch (err) { setError(isHttpError(err) ? `رفض الخادم المشارك (${err.status}): ${err.message}` : 'تعذر إضافة المشارك.'); }
  }
  async function endParticipant(participant: ProjectParticipant) {
    try {
      await api.updateProjectParticipant(participant.id, { legalEntityId: selectedEntityId, expectedVersion: participant.version, status: 'ended' });
      await loadBoard();
    } catch (err) { setError(isHttpError(err) ? `فشل تعديل المشارك (${err.status}): ${err.message}` : 'فشل تعديل المشارك.'); }
  }
  async function submitPurchaseRequest(event: FormEvent) {
    event.preventDefault(); if (!selectedEntityId) return;
    try {
      await api.createPurchaseRequest({
        legalEntityId: selectedEntityId, description: prForm.description,
        amount: Number(prForm.amount), currency: prForm.currency,
        ...(prForm.costCenterId ? { costCenterId: prForm.costCenterId } : {}),
        ...(prForm.projectId ? { projectId: prForm.projectId } : {}),
        ...(prForm.supplierPartyId ? { supplierPartyId: prForm.supplierPartyId } : {}),
        ...(prForm.requiredDate ? { requiredDate: prForm.requiredDate } : {}),
      });
      setPrForm({ ...prForm, description: '', amount: '' });
      setNotice('تم إنشاء مسودة طلب الشراء. / Draft purchase request created.');
      setPurchaseRequests(await api.purchaseRequests(selectedEntityId));
    } catch (err) { setError(isHttpError(err) ? `رفض الخادم الطلب (${err.status}): ${err.message}` : 'تعذر إنشاء طلب الشراء.'); }
  }
  async function actOnPurchaseRequest(pr: PurchaseRequest, action: 'submit' | 'cancel') {
    try {
      if (action === 'submit') await api.submitPurchaseRequest(pr.id, pr.legalEntityId);
      else await api.cancelPurchaseRequest(pr.id, pr.legalEntityId);
      setNotice(action === 'submit' ? 'تم تقديم الطلب للموافقة. / Submitted for approval.' : 'تم إلغاء الطلب. / Cancelled.');
      setPurchaseRequests(await api.purchaseRequests(pr.legalEntityId));
    } catch (err) { setError(isHttpError(err) ? `فشل الإجراء (${err.status}): ${err.message}` : 'فشل الإجراء.'); }
  }
  async function submitShare(event: FormEvent) {
    event.preventDefault(); if (!selectedDocument) return;
    try {
      await api.createDocumentShare(selectedDocument.id, {
        legalEntityId: selectedDocument.legalEntityId, granteeType: shareForm.granteeType,
        granteeId: shareForm.granteeId, permission: shareForm.permission,
        ...(shareForm.expiresAt ? { expiresAt: new Date(shareForm.expiresAt).toISOString() } : {}),
      });
      setShareForm({ ...shareForm, granteeId: '' }); setNotice('تمت إضافة المشاركة. / Share created.');
      await loadSharing(selectedDocument);
    } catch (err) { setError(isHttpError(err) ? `رفض الخادم المشاركة (${err.status}): ${err.message}` : 'تعذر إنشاء المشاركة.'); }
  }
  async function submitLink(event: FormEvent) {
    event.preventDefault(); if (!selectedDocument) return;
    try {
      const created = await api.createDocumentLink(selectedDocument.id, {
        legalEntityId: selectedDocument.legalEntityId,
        expiresAt: new Date(Date.now() + Number(linkForm.days) * 86400000).toISOString(),
        ...(linkForm.maxUses ? { maxUses: Number(linkForm.maxUses) } : {}),
      });
      setNewToken(created.token ?? ''); setNotice('تم إنشاء اللينك. التوكن يظهر مرة واحدة. / Link created; token shown once.');
      await loadSharing(selectedDocument);
    } catch (err) { setError(isHttpError(err) ? `رفض الخادم اللينك (${err.status}): ${err.message}` : 'تعذر إنشاء اللينك.'); }
  }
  async function revokeShare(share: DocumentShare) {
    if (!selectedDocument) return;
    try { await api.revokeDocumentShare(share.id, selectedDocument.legalEntityId); await loadSharing(selectedDocument); }
    catch (err) { setError(isHttpError(err) ? `فشل إلغاء المشاركة (${err.status}): ${err.message}` : 'فشل إلغاء المشاركة.'); }
  }
  async function revokeLink(link: DocumentLink) {
    if (!selectedDocument) return;
    try { await api.revokeDocumentLink(link.id, selectedDocument.legalEntityId); await loadSharing(selectedDocument); }
    catch (err) { setError(isHttpError(err) ? `فشل إلغاء اللينك (${err.status}): ${err.message}` : 'فشل إلغاء اللينك.'); }
  }
  async function submitRedeem(event: FormEvent) {
    event.preventDefault();
    try {
      const redeemed = await api.redeemDocumentLink(redeemToken.trim());
      setRedeemToken('');
      setNotice(`تم استرداد اللينك: ${redeemed.titleAr ?? redeemed.documentType ?? redeemed.documentId} (استخدام ${redeemed.uses}${redeemed.maxUses ? ` من ${redeemed.maxUses}` : ''}).`);
    } catch (err) {
      const message = isHttpError(err) ? err.message : '';
      setError(message.includes('revoked') ? 'اللينك ملغي. / Link has been revoked.'
        : message.includes('expired') ? 'اللينك منتهي. / Link has expired.'
        : message.includes('use limit') ? 'اللينك استنفد عدد استخداماته. / Link use limit reached.'
        : isHttpError(err) ? `فشل الاسترداد (${err.status}): ${message}` : 'فشل الاسترداد.');
    }
  }
  async function submitDocumentVersion(event: FormEvent) {
    event.preventDefault(); if (!selectedDocument) return;
    try {
      await api.createDocumentVersion(selectedDocument.id, { legalEntityId: selectedDocument.legalEntityId, fileName: versionForm.fileName, mimeType: versionForm.mimeType, sizeBytes: Number(versionForm.sizeBytes), sha256: versionForm.sha256 });
      setVersionForm({ fileName: '', mimeType: 'application/pdf', sizeBytes: '', sha256: '' }); setNotice('تمت إضافة إصدار المستند.');
      setDocumentVersions(await api.documentVersions(selectedDocument.id, selectedDocument.legalEntityId));
    } catch (err) { setError(isHttpError(err) ? `رفض الخادم إصدار المستند (${err.status}): ${err.message}` : 'تعذر إضافة إصدار المستند لانقطاع الاتصال.'); }
  }

  async function decide(item: ApprovalInboxItem, action: 'approve' | 'reject') {
    const reason = (decisionReason[item.id] ?? '').trim();
    if (action === 'reject' && reason.length < 3) { setError('سبب الرفض إلزامي. / A rejection reason is required.'); return; }
    if (confirming?.id !== item.id || confirming.action !== action) { setConfirming({ id: item.id, action }); return; }
    try {
      await api.decideApproval(item.id, item.legalEntityId, action, reason || undefined);
      setConfirming(null); setNotice(action === 'approve' ? 'تمت الموافقة. / Approved.' : 'تم الرفض. / Rejected.');
      await loadInbox();
    } catch (err) { setError(isHttpError(err) ? `فشل القرار (${err.status}): ${err.message}` : 'فشل القرار. / Decision failed.'); }
  }

  async function changeTaskStatus(task: WorkflowTask, status: string) {
    try { await api.updateTask(task.id, { legalEntityId: selectedEntityId, expectedVersion: task.version, status }); await refresh(); await loadInbox(); }
    catch (err) { setError(isHttpError(err) ? `رفض السيرفر انتقال الحالة (${err.status}): ${err.message} / Server rejected the status transition.` : 'تعذر تغيير حالة المهمة. / Could not change task status.'); }
  }
  async function chooseTask(task: WorkflowTask) {
    setSelectedTask(task);
    try { setTaskComments(await api.taskComments(task.id, selectedEntityId)); } catch { setTaskComments([]); }
  }
  async function submitComment(event: FormEvent) {
    event.preventDefault(); if (!selectedTask || !commentBody.trim()) return;
    try { await api.addTaskComment(selectedTask.id, { legalEntityId: selectedEntityId, body: commentBody }); setCommentBody(''); await chooseTask(selectedTask); }
    catch (err) { setError(isHttpError(err) ? `رفض السيرفر التعليق (${err.status}): ${err.message}` : 'تعذر إضافة التعليق.'); }
  }
  async function loadNotifications(unreadOnly: boolean) {
    setNotifUnreadOnly(unreadOnly);
    try { setAllNotifications(await api.notificationsAll(selectedEntityId, unreadOnly)); } catch { setAllNotifications([]); }
  }
  async function markAllNotificationsRead() {
    try { for (const note of allNotifications.filter(n => !n.readAt)) await api.markNotificationRead(note.id, selectedEntityId); await loadNotifications(notifUnreadOnly); await refresh(); }
    catch (err) { setError(isHttpError(err) ? `تعذر تعليم الكل كمقروء (${err.status}): ${err.message}` : 'تعذر تعليم الكل كمقروء.'); }
  }

  async function submitPurchaseOrder(event: FormEvent) {
    event.preventDefault(); if (!selectedEntityId) return;
    try { await api.createPurchaseOrder({ legalEntityId: selectedEntityId, purchaseRequestId: orderForm.purchaseRequestId,
      supplierPartyId: orderForm.supplierPartyId, currency: orderForm.currency,
      total: orderLines.length > 0 ? orderLines.reduce((sum, l) => sum + Number(l.quantity || 0) * Number(l.unitPrice || 0), 0) : Number(orderForm.total),
      notes: orderForm.notes || null,
      ...(orderLines.length > 0 ? { lines: orderLines.map(l => ({ description: l.description, quantity: Number(l.quantity), unitPrice: Number(l.unitPrice) })) } : {}) });
      setNotice('تم إنشاء أمر الشراء. / Purchase order created.'); await loadInbox(); }
    catch (err) { setError(isHttpError(err) ? `رفض السيرفر أمر الشراء (${err.status}): ${err.message} / Server rejected the purchase order.` : 'تعذر إنشاء أمر الشراء. / Could not create purchase order.'); }
  }
  async function actOnOrder(id: string, action: 'issue' | 'cancel') {
    try { if (action === 'issue') await api.issuePurchaseOrder(id, selectedEntityId); else await api.cancelPurchaseOrder(id, selectedEntityId); await loadInbox(); }
    catch (err) { setError(isHttpError(err) ? `رفض السيرفر (${err.status}): ${err.message} / Server rejected.` : 'تعذر تنفيذ الإجراء. / Action failed.'); }
  }

  async function submitPayment(event: FormEvent) {
    event.preventDefault(); if (!selectedEntityId) return;
    try { await api.createPayment({ legalEntityId: selectedEntityId, purchaseOrderId: paymentForm.purchaseOrderId,
      amount: Number(paymentForm.amount), currency: paymentForm.currency, paidOn: paymentForm.paidOn,
      method: paymentForm.method, reference: paymentForm.reference || null });
      setNotice('اتسجل الدفع. / Payment recorded.'); await loadInbox(); }
    catch (err) { setError(isHttpError(err) ? `رفض السيرفر الدفع (${err.status}): ${err.message} / Server rejected the payment.` : 'تعذر تسجيل الدفع. / Could not record payment.'); }
  }
  async function voidPaymentById(id: string) {
    if (!voidReason.trim()) { setError('سبب الإلغاء إلزامي. / Void reason is required.'); return; }
    try { await api.voidPayment(id, selectedEntityId, voidReason); setVoidReason(''); await loadInbox(); }
    catch (err) { setError(isHttpError(err) ? `رفض السيرفر الإلغاء (${err.status}): ${err.message} / Server rejected the void.` : 'تعذر إلغاء الدفع. / Could not void payment.'); }
  }

  async function submitSupplierInvoice(event: FormEvent) {
    event.preventDefault(); if (!selectedEntityId) return;
    try { await api.createSupplierInvoice({ legalEntityId: selectedEntityId, purchaseOrderId: invoiceForm.purchaseOrderId,
      supplierInvoiceNumber: invoiceForm.supplierInvoiceNumber, invoiceDate: invoiceForm.invoiceDate,
      dueDate: invoiceForm.dueDate || null, amount: Number(invoiceForm.amount), currency: invoiceForm.currency,
      notes: invoiceForm.notes || null });
      setNotice('اتسجلت الفاتورة. / Invoice recorded.'); await loadInbox(); }
    catch (err) { setError(isHttpError(err) ? `رفض السيرفر الفاتورة (${err.status}): ${err.message} / Server rejected the invoice.` : 'تعذر تسجيل الفاتورة. / Could not record invoice.'); }
  }
  async function actOnInvoice(id: string, action: 'approve' | 'void') {
    if (action === 'void' && !invoiceVoidReason.trim()) { setError('سبب الإلغاء إلزامي. / Void reason is required.'); return; }
    try { if (action === 'approve') await api.approveSupplierInvoice(id, selectedEntityId);
      else { await api.voidSupplierInvoice(id, selectedEntityId, invoiceVoidReason); setInvoiceVoidReason(''); }
      await loadInbox(); }
    catch (err) { setError(isHttpError(err) ? `رفض السيرفر (${err.status}): ${err.message} / Server rejected.` : 'تعذر تنفيذ الإجراء. / Action failed.'); }
  }

  async function submitDocumentPolicy(event: FormEvent) {
    event.preventDefault(); if (!selectedEntityId) return;
    try { const saved = await api.saveDocumentPolicy({ legalEntityId: selectedEntityId,
      maxSizeBytes: Math.round(Number(policyForm.maxSizeMb) * 1048576),
      allowedMimeTypes: policyForm.mimeTypes.split(',').map(s => s.trim()).filter(Boolean),
      retentionDays: policyForm.retentionDays ? Number(policyForm.retentionDays) : null }) as typeof docPolicy;
      setDocPolicy(saved); setNotice('اتحفظت سياسة المستندات. / Document policy saved.'); }
    catch (err) { setError(isHttpError(err) ? `رفض السيرفر حفظ السياسة (${err.status}): ${err.message} / Server rejected the policy.` : 'تعذر حفظ السياسة. / Could not save policy.'); }
  }

  async function loadStatement() {
    if (!statementPartyId || !selectedEntityId) return;
    try { setStatement(await api.supplierStatement(statementPartyId, selectedEntityId, statementFrom || undefined, statementTo || undefined)); }
    catch (err) { setError(isHttpError(err) ? `تعذر تحميل كشف الحساب (${err.status}): ${err.message} / Could not load statement.` : 'تعذر تحميل كشف الحساب.'); }
  }

  async function submitAuthUser(event: FormEvent) {
    event.preventDefault(); if (!selectedEntityId) return;
    try { await api.createAuthUser({ legalEntityId: selectedEntityId, ...userForm });
      setUserForm({ email: '', actorId: '', password: '' });
      setNotice('اتعمل حساب الدخول. / Login account created.');
      setAuthUsers(await api.authUsers(selectedEntityId)); }
    catch (err) { setError(isHttpError(err) ? `رفض السيرفر إنشاء الحساب (${err.status}): ${err.message} / Server rejected account creation.` : 'تعذر إنشاء الحساب. / Could not create account.'); }
  }
  async function submitAssignment(event: FormEvent) {
    event.preventDefault(); if (!selectedEntityId) return;
    try { await api.createRoleAssignment({ legalEntityId: selectedEntityId, ...assignForm });
      setNotice('اتربط الحساب بالدور. / Role assigned.'); await refresh(); }
    catch (err) { setError(isHttpError(err) ? `رفض السيرفر الربط (${err.status}): ${err.message} / Server rejected assignment.` : 'تعذر الربط. / Could not assign.'); }
  }
  async function archiveAssignment(id: string) {
    try { await api.archiveRoleAssignment(id, selectedEntityId); await refresh(); }
    catch (err) { setError(isHttpError(err) ? `رفض السيرفر الأرشفة (${err.status}): ${err.message} / Server rejected archive.` : 'تعذرت الأرشفة. / Could not archive.'); }
  }

  async function loadActivity(page: number) {
    if (!selectedEntityId) return;
    try { const result = await api.auditEventsFiltered(selectedEntityId, {
      entityType: activityFilters.entityType || undefined, action: activityFilters.action || undefined,
      actorId: activityFilters.actorId || undefined, from: activityFilters.from || undefined,
      to: activityFilters.to || undefined, limit: 20, offset: page * 20 });
      setActivityRows((result as { items?: AuditEvent[] }).items ?? (result as unknown as AuditEvent[]));
      setActivityPage(page); }
    catch (err) { setActivityRows(null);
      setError(isHttpError(err) && err.status === 403 ? 'لا توجد صلاحية سجل النشاط (audit.read). / No audit.read permission.'
        : isHttpError(err) ? `تعذر تحميل سجل النشاط (${err.status}): ${err.message}` : 'تعذر تحميل سجل النشاط.'); }
  }
  async function exportActivityCsv() {
    try {
      const { blob, truncated, total, filename } = await exportAuditCsv(selectedEntityId, {
        entityType: activityFilters.entityType || undefined, action: activityFilters.action || undefined,
        actorId: activityFilters.actorId || undefined, from: activityFilters.from || undefined,
        to: activityFilters.to || undefined });
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url; link.download = filename ?? 'audit-events.csv';
      document.body.appendChild(link); link.click(); link.remove();
      URL.revokeObjectURL(url);
      setNotice(truncated
        ? `نزل ملف CSV لكن النتيجة مقتطعة${total !== null ? ` من إجمالي ${total}` : ''}. / CSV downloaded but truncated${total !== null ? ` of ${total} total` : ''}.`
        : 'نزل ملف CSV بنفس الفلترة. / CSV downloaded with the same filters.');
    } catch (err) {
      setError(isHttpError(err) && err.status === 403 ? 'لا توجد صلاحية سجل النشاط (audit.read). / No audit.read permission.'
        : isHttpError(err) ? `تعذر تصدير CSV (${err.status}): ${err.message} / CSV export failed.` : 'تعذر تصدير CSV. / CSV export failed.');
    }
  }

  async function submitChangePassword(event: FormEvent) {
    event.preventDefault();
    if (passwordForm.next !== passwordForm.confirm) { setError('كلمة السر الجديدة وتأكيدها مش متطابقين. / New password and confirmation do not match.'); return; }
    try { await authApi.changePassword(passwordForm.current, passwordForm.next);
      setPasswordForm({ current: '', next: '', confirm: '' });
      setNotice('اتغيرت كلمة السر. / Password changed.'); }
    catch (err) { setError(isHttpError(err) && (err.status === 401 || err.status === 400)
      ? `كلمة السر الحالية غلط أو الجديدة مش مطابقة للسياسة (${err.status}): ${err.message} / Current password wrong or new password rejected.`
      : 'تعذر تغيير كلمة السر. / Could not change password.'); }
  }
  async function startTotpEnroll() {
    if (!session) { setError('انتهت الجلسة، سجّل دخول تاني. / Session ended, sign in again.'); return; }
    const totpEnabled = session?.user?.totpEnabled ?? false;
    try { setTotpSecret(await authApi.enrollTotp(totpEnabled ? reenrollPassword : undefined)); }
    catch (err) { setError(isHttpError(err) && err.status === 401
      ? `كلمة السر الحالية غلط (${err.status}): ${err.message} / Current password is wrong.`
      : isHttpError(err) ? `تعذر بدء التفعيل (${err.status}): ${err.message} / Could not start enrolment.` : 'تعذر بدء التفعيل.'); }
  }
  async function submitTotpVerify(event: FormEvent) {
    event.preventDefault();
    try { const result = await authApi.verifyTotp(totpCode);
      setTotpSecret(null); setTotpCode(''); setReenrollPassword('');
      setRecoveryCodes(result.recoveryCodes);
      setNotice('اتفعّل التحقق بخطوتين. / Two-factor enabled.'); }
    catch (err) { setError(isHttpError(err) ? `الكود غلط (${err.status}): ${err.message} / Wrong code.` : 'تعذر التحقق.'); }
  }
  async function loadMySessions() {
    try { setMySessions((await authApi.sessions()).filter(s => !s.revokedAt)); }
    catch (err) { setMySessions([]);
      setError(isHttpError(err) ? `تعذر تحميل الجلسات (${err.status}): ${err.message} / Could not load sessions.` : 'تعذر تحميل الجلسات.'); }
  }
  async function revokeMySession(id: string) {
    try { await authApi.revokeSession(id); await loadMySessions();
      setNotice('اتلغت الجلسة. / Session revoked.'); }
    catch (err) { setError(isHttpError(err) ? `تعذر إلغاء الجلسة (${err.status}): ${err.message} / Could not revoke session.` : 'تعذر إلغاء الجلسة.'); }
  }

  async function revokeOtherSessions() {
    if (!window.confirm('إلغاء كل الجلسات التانية؟ / Revoke all other sessions?')) return;
    try { const result = await authApi.revokeOtherSessions();
      setNotice(`اتلغت ${result.revoked} جلسة. / Revoked ${result.revoked} sessions.`);
      await loadMySessions(); }
    catch (err) { setError(isHttpError(err) ? `تعذر إلغاء الجلسات (${err.status}): ${err.message} / Could not revoke sessions.` : 'تعذر إلغاء الجلسات.'); }
  }
  async function openNotification(note: AppNotification) {
    try {
      await api.markNotificationRead(note.id, selectedEntityId);
      setNotifications(rows => rows.filter(r => r.id !== note.id));
    } catch (err) { setError(isHttpError(err) ? `فشل تعليم الإشعار (${err.status}): ${err.message}` : 'فشل تعليم الإشعار.'); }
  }
  if (restoring) return <main className="mx-auto grid min-h-screen max-w-md content-center px-4"><p>جارٍ استعادة الجلسة…</p></main>;
  if (!session) return <LoginScreen />;
  if (session.scope !== 'full') return <TotpEnrolmentScreen session={session} />;

  return (
    <div className="min-h-screen">
      <header className="border-b bg-card">
        <div className="mx-auto flex max-w-7xl items-center justify-between px-4 py-4">
          <div className="flex items-center gap-3">
            <div className="rounded-xl bg-primary p-2 text-primary-foreground"><Building2 /></div>
            <div><h1 className="text-xl font-bold">MOu Engineering ERP</h1><p className="text-sm text-muted-foreground">المرحلة الأولى — المشروعات والمواقع</p></div>
          </div>
          <div className="flex gap-2">
            <Button variant="outline" onClick={() => setOfflineMode(v => !v)}>{offlineMode ? <CloudOff /> : <Wifi />}{offlineMode ? 'Offline' : 'Online'}</Button>
            <Button variant="outline" onClick={() => void authApi.logout()}>تسجيل خروج</Button>
            <Button variant="ghost" aria-label="تبديل المظهر" onClick={() => setDark(v => !v)}>{dark ? <Sun /> : <Moon />}</Button>
          </div>
        </div>
      </header>

      <main aria-label="المحتوى الرئيسي" className="mx-auto grid max-w-7xl gap-5 px-4 py-6">
        {error && <div role="alert" className="rounded-lg border border-red-300 bg-red-50 p-4 text-red-800 dark:bg-red-950 dark:text-red-100">{error}</div>}
        {notice && <div role="status" aria-live="polite" className="rounded-lg border border-emerald-300 bg-emerald-50 p-4 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-100">{notice}</div>}

        <section aria-label="الرئيسية" className="grid gap-4">
          <div><h2 className="text-lg font-bold">أهلًا {session.user.email}</h2>
            <p className="text-sm text-muted-foreground">{entities.find(e => e.id === selectedEntityId)?.nameAr ?? 'اختر كيانًا قانونيًا'} · Home</p></div>
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {([
              ['مشاريع نشطة / Active projects', projects.filter(p => p.status === 'active').length, 'section-projects'],
              ['موافقات مستنية قرارك / Pending approvals', inbox.length, 'section-approvals'],
              ['مهامي المفتوحة / My open tasks', myTasks.filter(task => task.status === 'todo' || task.status === 'in_progress').length, 'section-tasks'],
              ['إشعارات غير مقروءة / Unread notifications', notifications.length, 'section-notifications'],
              ['طلبات شراء مسودة أو مستنية / Draft or pending purchase requests', purchaseRequests.filter(r => r.status === 'draft' || r.status === 'submitted').length, 'section-purchase-requests'],
              ['المستندات / Documents', documents.length, 'section-documents'],
              ['أوامر شراء صادرة / Issued purchase orders', purchaseOrders.filter(o => o.status === 'issued').length, 'section-purchase-orders'],
            ] as [string, number, string][]).map(([label, value, target]) => (
              <button key={label} type="button" onClick={() => document.getElementById(target)?.scrollIntoView({ behavior: 'smooth' })}
                className="rounded-lg border bg-card p-5 text-right shadow-sm hover:bg-muted">
                <p className="text-sm text-muted-foreground">{label}</p><p className="text-3xl font-bold">{value}</p>
              </button>
            ))}
          </div>
          {inboxError && <p role="alert" className="text-sm text-red-700">{inboxError}</p>}
          <Card><CardHeader><CardTitle>آخر النشاط · Recent activity</CardTitle></CardHeader><CardContent>
            {auditEvents.length === 0
              ? <p className="text-sm text-muted-foreground">لا نشاط مسجل بعد. / No activity yet.</p>
              : <div className="grid gap-2">{auditEvents.slice(0, 5).map(event => (
                  <div key={event.id} className="rounded-lg border p-3 text-sm">{event.action} · {event.entityType} · {event.actorId} · {event.createdAt?.slice(0, 16).replace('T', ' ')}</div>))}</div>}
          </CardContent></Card>
        </section>

        <section className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {([
            ['إجمالي المشروعات', stats.total, FolderKanban], ['مشروعات نشطة', stats.active, Building2],
            ['مواقع المشروع المختار', stats.sites, MapPin], ['تعارضات مفتوحة', stats.conflicts, CloudOff],
          ] as [string, number, LucideIcon][]).map(([label, value, Icon]) => (
            <Card key={label}><CardContent className="flex items-center justify-between p-5">
              <div><p className="text-sm text-muted-foreground">{label}</p><p className="text-3xl font-bold">{value}</p></div>
              <Icon className="text-primary" />
            </CardContent></Card>
          ))}
        </section>

        <section className="grid gap-5 lg:grid-cols-[1.4fr_1fr]">
          <Card id="section-projects">
            <CardHeader className="gap-3">
              <div className="flex items-center justify-between"><CardTitle>المشروعات</CardTitle>
                <Button variant="outline" onClick={() => void refresh()}><RefreshCw />تحديث</Button></div>
              <select aria-label="الكيان القانوني" className={selectClass} value={selectedEntityId}
                onChange={e => { setSelectedEntityId(e.target.value); setSelectedBranchId(''); setSelected(null); }}>
                {entities.length === 0 && <option value="">لا توجد كيانات قانونية</option>}
                {entities.map(entity => <option key={entity.id} value={entity.id}>{entity.nameAr} · {entity.code}</option>)}
              </select>
              <div className="relative"><Search className="absolute right-3 top-3 h-4 w-4 text-muted-foreground" />
                <Input aria-label="ابحث بالكود أو الاسم" className="pr-9" placeholder="ابحث بالكود أو الاسم" value={search} onChange={e => setSearch(e.target.value)} /></div>
            </CardHeader>
            <CardContent className="grid gap-3">
              {projects.length === 0 && <p className="text-muted-foreground">لا توجد مشروعات معروضة بعد.</p>}
              {projects.map(project => (
                <button key={project.id} onClick={() => { setSelected(project); void api.sites(project.id, project.legalEntityId).then(setSites).catch(() => setError('تعذر تحميل مواقع المشروع.')); }}
                  className={`rounded-lg border p-4 text-right transition hover:bg-muted ${selected?.id === project.id ? 'ring-2 ring-ring' : ''}`}>
                  <div className="flex items-center justify-between gap-3">
                    <div><p className="font-bold">{project.nameAr}</p><p className="text-sm text-muted-foreground">{project.code} · {project.nameEn} · v{project.version}</p></div>
                    <Badge>{statusAr[project.status]}</Badge>
                  </div>
                  <p className="mt-2 text-sm text-muted-foreground">المدير: {project.managerName ?? '—'} · العملة: {project.currency}</p>
                </button>
              ))}
            </CardContent>
          </Card>

          <div className="grid content-start gap-5">
            <Card><CardHeader><CardTitle>مشروع جديد</CardTitle></CardHeader><CardContent>
              <form className="grid gap-3" onSubmit={submitProject}>
                <Input aria-label="الكود مثال PRJ-002" required placeholder="الكود مثال PRJ-002" value={projectForm.code} onChange={e => setProjectForm({ ...projectForm, code: e.target.value })} />
                <Input aria-label="الاسم بالعربية" required placeholder="الاسم بالعربية" value={projectForm.nameAr} onChange={e => setProjectForm({ ...projectForm, nameAr: e.target.value })} />
                <Input aria-label="Name in English" required placeholder="Name in English" value={projectForm.nameEn} onChange={e => setProjectForm({ ...projectForm, nameEn: e.target.value })} />
                <div className="grid grid-cols-2 gap-3">
                  <Input aria-label="EGP" required maxLength={3} placeholder="EGP" value={projectForm.currency} onChange={e => setProjectForm({ ...projectForm, currency: e.target.value.toUpperCase() })} />
                  <Input aria-label="مدير المشروع" placeholder="مدير المشروع" value={projectForm.managerName} onChange={e => setProjectForm({ ...projectForm, managerName: e.target.value })} />
                </div>
                <select aria-label="فرع المشروع" className={selectClass} value={selectedBranchId} onChange={e => setSelectedBranchId(e.target.value)}>
                  <option value="">بدون فرع</option>
                  {branches.map(branch => <option key={branch.id} value={branch.id}>{branch.nameAr} · {branch.code}</option>)}
                </select>
                <select aria-label="حالة المشروع" className={selectClass} value={projectForm.status}
                  onChange={e => setProjectForm({ ...projectForm, status: e.target.value as ProjectStatus })}>
                  {statusOptions.map(([value, label]) => <option key={value} value={value}>{label}</option>)}
                </select>
                <Button type="submit"><Plus />إنشاء مشروع</Button>
              </form>
            </CardContent></Card>

            <Card><CardHeader><CardTitle>مزامنة Offline</CardTitle></CardHeader><CardContent className="grid gap-3">
              <p className="text-sm text-muted-foreground">عمليات منتظرة: <strong>{queueCount}</strong>. كل عملية لها Operation ID وIdempotency Key، والتعارض لا يكتب فوق الخادم صامتًا.</p>
              <Button onClick={() => void syncQueue()}><RefreshCw />مزامنة الآن</Button>
              {conflicts.map(conflict => (
                <div key={conflict.id} className="rounded-lg border border-amber-300 p-3 text-sm">
                  <p className="font-semibold">تعارض {conflict.entityType} — نسخة العميل مبنية على v{conflict.baseVersion} والخادم v{conflict.serverVersion}</p>
                  <div className="mt-3 flex gap-2">
                    <Button variant="outline" onClick={() => void resolve(conflict, 'keep_server')}>نسخة الخادم</Button>
                    <Button onClick={() => void resolve(conflict, 'apply_client')}>تطبيق نسختي</Button>
                  </div>
                </div>
              ))}
            </CardContent></Card>
          </div>
        </section>

        <section className="grid gap-5 lg:grid-cols-[1.4fr_1fr]">
          <Card><CardHeader><CardTitle>مواقع {selected?.nameAr ?? 'المشروع'}</CardTitle></CardHeader><CardContent className="grid gap-3">
            {sites.length === 0 && <p className="text-muted-foreground">لا توجد مواقع لهذا المشروع بعد.</p>}
            {sites.map(site => <div key={site.id} className="flex items-center justify-between rounded-lg border p-4">
              <div><p className="font-bold">{site.nameAr}</p><p className="text-sm text-muted-foreground">{site.code} · {site.address ?? 'بدون عنوان'} · v{site.version}</p></div>
              <Badge>{statusAr[site.status]}</Badge></div>)}
            {selected && selected.status !== 'archived' && (
              <Button variant="destructive" onClick={() => void archiveSelected()}>
                <Archive />أرشفة المشروع المختار
              </Button>)}
          </CardContent></Card>

          <Card><CardHeader><CardTitle>موقع جديد</CardTitle></CardHeader><CardContent>
            <form className="grid gap-3" onSubmit={submitSite}>
              <Input aria-label="الكود مثال SITE-02" required placeholder="الكود مثال SITE-02" value={siteForm.code} onChange={e => setSiteForm({ ...siteForm, code: e.target.value })} />
              <Input aria-label="الاسم بالعربية" required placeholder="الاسم بالعربية" value={siteForm.nameAr} onChange={e => setSiteForm({ ...siteForm, nameAr: e.target.value })} />
              <Input aria-label="Name in English" required placeholder="Name in English" value={siteForm.nameEn} onChange={e => setSiteForm({ ...siteForm, nameEn: e.target.value })} />
              <Input aria-label="العنوان" placeholder="العنوان" value={siteForm.address} onChange={e => setSiteForm({ ...siteForm, address: e.target.value })} />
              <select aria-label="حالة الموقع" className={selectClass} value={siteForm.status}
                onChange={e => setSiteForm({ ...siteForm, status: e.target.value as SiteStatus })}>
                {statusOptions.map(([value, label]) => <option key={value} value={value}>{label}</option>)}
              </select>
              <Button type="submit" disabled={!selected}><Plus />إنشاء موقع</Button>
            </form>
          </CardContent></Card>
        </section>
        <section className="grid gap-5 lg:grid-cols-3">
          <Card><CardHeader><CardTitle>كيان قانوني جديد</CardTitle></CardHeader><CardContent>
            <form className="grid gap-3" onSubmit={submitEntity}>
              <Input aria-label="الكود" required placeholder="الكود" value={entityForm.code} onChange={e=>setEntityForm({...entityForm,code:e.target.value})} />
              <Input aria-label="الاسم بالعربية" required placeholder="الاسم بالعربية" value={entityForm.nameAr} onChange={e=>setEntityForm({...entityForm,nameAr:e.target.value})} />
              <Input aria-label="Name in English" required placeholder="Name in English" value={entityForm.nameEn} onChange={e=>setEntityForm({...entityForm,nameEn:e.target.value})} />
              <div className="grid grid-cols-2 gap-3">
                <Input aria-label="EG" required maxLength={2} placeholder="EG" value={entityForm.countryCode} onChange={e=>setEntityForm({...entityForm,countryCode:e.target.value.toUpperCase()})} />
                <Input aria-label="EGP" required maxLength={3} placeholder="EGP" value={entityForm.baseCurrency} onChange={e=>setEntityForm({...entityForm,baseCurrency:e.target.value.toUpperCase()})} />
              </div>
              <Button type="submit"><Plus />إنشاء كيان</Button>
            </form>
          </CardContent></Card>
          <Card><CardHeader><CardTitle>فرع جديد</CardTitle></CardHeader><CardContent>
            <form className="grid gap-3" onSubmit={submitBranch}>
              <Input aria-label="الكود" required placeholder="الكود" value={branchForm.code} onChange={e=>setBranchForm({...branchForm,code:e.target.value})} />
              <Input aria-label="الاسم بالعربية" required placeholder="الاسم بالعربية" value={branchForm.nameAr} onChange={e=>setBranchForm({...branchForm,nameAr:e.target.value})} />
              <Input aria-label="Name in English" required placeholder="Name in English" value={branchForm.nameEn} onChange={e=>setBranchForm({...branchForm,nameEn:e.target.value})} />
              <Button type="submit" disabled={!selectedEntityId}><Plus />إنشاء فرع</Button>
            </form>
            <div className="mt-4 grid gap-2">{branches.map(branch=><div key={branch.id} className="rounded-lg border p-3 text-sm">{branch.nameAr} · {branch.code} <Badge>{branch.status === 'active' ? 'نشط' : 'مؤرشف'}</Badge></div>)}</div>
          </CardContent></Card>
          <Card><CardHeader><CardTitle>إدارة جديدة</CardTitle></CardHeader><CardContent>
            <form className="grid gap-3" onSubmit={submitDepartment}>
              <Input aria-label="الكود" required placeholder="الكود" value={departmentForm.code} onChange={e=>setDepartmentForm({...departmentForm,code:e.target.value})} />
              <Input aria-label="الاسم بالعربية" required placeholder="الاسم بالعربية" value={departmentForm.nameAr} onChange={e=>setDepartmentForm({...departmentForm,nameAr:e.target.value})} />
              <Input aria-label="Name in English" required placeholder="Name in English" value={departmentForm.nameEn} onChange={e=>setDepartmentForm({...departmentForm,nameEn:e.target.value})} />
              <Button type="submit" disabled={!selectedEntityId}><Plus />إنشاء إدارة</Button>
            </form>
            <div className="mt-4 grid gap-2">{departments.map(department=><div key={department.id} className="flex items-center justify-between rounded-lg border p-3 text-sm">
              <span>{department.nameAr} · {department.code}</span><Badge>{department.status === 'active' ? 'نشط' : 'مؤرشف'}</Badge></div>)}</div>
          </CardContent></Card>
        </section>
        <section className="grid gap-5 lg:grid-cols-2">
                    <Card id="section-supplier-statement"><CardHeader><CardTitle>كشف حساب المورد · Supplier statement</CardTitle></CardHeader><CardContent>
            <div className="mb-3 flex flex-wrap gap-2">
              <select aria-label="مورد كشف الحساب" className="h-10 rounded-md border bg-background px-3 text-sm" value={statementPartyId} onChange={e => setStatementPartyId(e.target.value)}>
                <option value="">اختر موردًا / Supplier</option>{parties.map(party => <option key={party.id} value={party.id}>{party.nameAr}</option>)}
              </select>
              <Input aria-label="كشف الحساب من تاريخ" type="date" value={statementFrom} onChange={e => setStatementFrom(e.target.value)} />
              <Input aria-label="كشف الحساب إلى تاريخ" type="date" value={statementTo} onChange={e => setStatementTo(e.target.value)} />
              <Button type="button" onClick={() => void loadStatement()}>عرض الكشف / Show</Button>
            </div>
            {statement?.restricted && <p role="alert" className="text-sm text-red-700">لا توجد صلاحية مالية لهذا الحساب. / No finance permission for this account.</p>}
            {statement && !statement.restricted && statement.totals.length === 0 &&
              <p className="text-sm text-muted-foreground">لا حركة لهذا المورد. / No activity for this supplier.</p>}
            {statement?.totals.map(total => <div key={total.currency} className="mb-2 grid gap-1 rounded-lg border p-3 text-sm">
              <strong>{total.currency}</strong>
              <span>أوامر {total.ordersTotal} · فواتير معتمدة {total.invoicesTotal} · مدفوعات {total.paymentsTotal} · قيمة المستلم / Received value {total.receivedTotal ?? 0} · الرصيد {total.balance}</span>
            </div>)}
            {statement && !statement.restricted && <div className="grid gap-1 text-sm">
              {statement.orders.map(o => <span key={o.id}>أمر شراء {o.documentNumber ?? o.id.slice(0, 8)} · {o.date} · {o.amount} {o.currency} · قيمة المستلم / Received value {o.receivedValue ?? 0} <Badge>{o.status}</Badge></span>)}
              {statement.invoices.map(inv => <span key={inv.id}>فاتورة {inv.supplierInvoiceNumber} · {inv.date} · {inv.amount} {inv.currency} <Badge>{inv.status}</Badge></span>)}
              {statement.payments.map(pay => <span key={pay.id}>دفع {pay.documentNumber ?? pay.id.slice(0, 8)} · {pay.date} · {pay.amount} {pay.currency} <Badge>{pay.status}</Badge></span>)}
            </div>}
          </CardContent></Card>
<Card><CardHeader><CardTitle>الأطراف</CardTitle></CardHeader><CardContent>
            <form className="grid gap-3" onSubmit={submitParty}>
              <Input aria-label="الكود" required placeholder="الكود" value={partyForm.code} onChange={e=>setPartyForm({...partyForm,code:e.target.value})} />
              <Input aria-label="الاسم بالعربية" required placeholder="الاسم بالعربية" value={partyForm.nameAr} onChange={e=>setPartyForm({...partyForm,nameAr:e.target.value})} />
              <Input aria-label="Name in English" required placeholder="Name in English" value={partyForm.nameEn} onChange={e=>setPartyForm({...partyForm,nameEn:e.target.value})} />
              <div className="grid grid-cols-2 gap-3">
                <select aria-label="نوع الطرف" className="h-10 rounded-md border bg-background px-3" value={partyForm.partyType} onChange={e=>setPartyForm({...partyForm,partyType:e.target.value})}>
                  <option value="company">شركة</option><option value="person">شخص</option>
                </select>
                <select aria-label="دور الطرف" className="h-10 rounded-md border bg-background px-3" value={partyForm.role} onChange={e=>setPartyForm({...partyForm,role:e.target.value})}>
                  <option value="client">عميل</option><option value="consultant">استشاري</option><option value="contractor">مقاول</option>
                  <option value="subcontractor">مقاول باطن</option><option value="supplier">مورد</option><option value="partner">شريك</option>
                  <option value="government">جهة حكومية</option><option value="other">أخرى</option>
                </select>
              </div>
              <Button type="submit" disabled={!selectedEntityId}><Plus />إنشاء طرف</Button>
            </form>
            <div className="mt-4 grid gap-2">{parties.map(party=><button key={party.id} type="button" onClick={()=>void chooseParty(party)} className="rounded-lg border p-3 text-right text-sm hover:bg-accent">
              {party.nameAr} · {party.code} <Badge>{party.roles.join(', ')}</Badge></button>)}</div>
          </CardContent></Card>
          <Card><CardHeader><CardTitle>جهات اتصال {selectedParty ? selectedParty.nameAr : ''}</CardTitle></CardHeader><CardContent>
            <form className="grid gap-3" onSubmit={submitContact}>
              <Input aria-label="الاسم" required placeholder="الاسم" value={contactForm.name} onChange={e=>setContactForm({...contactForm,name:e.target.value})} />
              <Input aria-label="المسمى الوظيفي" placeholder="المسمى الوظيفي" value={contactForm.jobTitle} onChange={e=>setContactForm({...contactForm,jobTitle:e.target.value})} />
              <Input aria-label="البريد الإلكتروني" type="email" placeholder="البريد الإلكتروني" value={contactForm.email} onChange={e=>setContactForm({...contactForm,email:e.target.value})} />
              <Input aria-label="الهاتف" placeholder="الهاتف" value={contactForm.phone} onChange={e=>setContactForm({...contactForm,phone:e.target.value})} />
              <Button type="submit" disabled={!selectedParty}><Plus />إضافة جهة اتصال</Button>
            </form>
            <div className="mt-4 grid gap-2">{partyContacts.map(contact=><div key={contact.id} className="rounded-lg border p-3 text-sm">
              {contact.name}{contact.jobTitle ? ` · ${contact.jobTitle}` : ''} {contact.isPrimary && <Badge>أساسية</Badge>}
              <div className="text-muted-foreground">{contact.email ?? ''} {contact.phone ?? ''}</div></div>)}</div>
          </CardContent></Card>
        </section>
        <section className="grid gap-5 lg:grid-cols-2">
          <Card><CardHeader><CardTitle>بيانات مرجعية</CardTitle></CardHeader><CardContent>
            <form className="grid gap-3" onSubmit={submitReference}>
              <div className="grid grid-cols-3 gap-3">
                <Input aria-label="EG" maxLength={2} placeholder="EG" value={referenceForm.countryCode} onChange={e=>setReferenceForm({...referenceForm,countryCode:e.target.value.toUpperCase()})} />
                <Input aria-label="الدولة بالعربية" placeholder="الدولة بالعربية" value={referenceForm.countryAr} onChange={e=>setReferenceForm({...referenceForm,countryAr:e.target.value})} />
                <Input aria-label="Country" placeholder="Country" value={referenceForm.countryEn} onChange={e=>setReferenceForm({...referenceForm,countryEn:e.target.value})} />
              </div>
              <div className="grid grid-cols-3 gap-3">
                <Input aria-label="EGP" maxLength={3} placeholder="EGP" value={referenceForm.currencyCode} onChange={e=>setReferenceForm({...referenceForm,currencyCode:e.target.value.toUpperCase()})} />
                <Input aria-label="العملة بالعربية" placeholder="العملة بالعربية" value={referenceForm.currencyAr} onChange={e=>setReferenceForm({...referenceForm,currencyAr:e.target.value})} />
                <Input aria-label="Currency" placeholder="Currency" value={referenceForm.currencyEn} onChange={e=>setReferenceForm({...referenceForm,currencyEn:e.target.value})} />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <Input aria-label="كود الوحدة" placeholder="كود الوحدة" value={referenceForm.unitCode} onChange={e=>setReferenceForm({...referenceForm,unitCode:e.target.value})} />
                <Input aria-label="الرمز" placeholder="الرمز" value={referenceForm.unitSymbol} onChange={e=>setReferenceForm({...referenceForm,unitSymbol:e.target.value})} />
                <Input aria-label="الوحدة بالعربية" placeholder="الوحدة بالعربية" value={referenceForm.unitAr} onChange={e=>setReferenceForm({...referenceForm,unitAr:e.target.value})} />
                <Input aria-label="Unit" placeholder="Unit" value={referenceForm.unitEn} onChange={e=>setReferenceForm({...referenceForm,unitEn:e.target.value})} />
              </div>
              <div className="grid grid-cols-4 gap-3">
                <Input aria-label="من عملة" maxLength={3} value={referenceForm.fromCurrency} onChange={e=>setReferenceForm({...referenceForm,fromCurrency:e.target.value.toUpperCase()})} />
                <Input aria-label="إلى عملة" maxLength={3} value={referenceForm.toCurrency} onChange={e=>setReferenceForm({...referenceForm,toCurrency:e.target.value.toUpperCase()})} />
                <Input aria-label="السعر" type="number" step="0.0001" placeholder="السعر" value={referenceForm.rate} onChange={e=>setReferenceForm({...referenceForm,rate:e.target.value})} />
                <Input type="date" aria-label="تاريخ" value={referenceForm.effectiveDate} onChange={e=>setReferenceForm({...referenceForm,effectiveDate:e.target.value})} />
              </div>
              <Button type="submit"><Plus />حفظ مرجعي</Button>
            </form>
          </CardContent></Card>
          <Card><CardHeader><CardTitle>المرجعيات الحالية</CardTitle></CardHeader><CardContent>
            <div className="grid gap-3 text-sm">
              <div><strong>الدول:</strong> {countries.map(c=>`${c.nameAr} (${c.code})`).join('، ') || 'لا يوجد'}</div>
              <div><strong>العملات:</strong> {currencies.map(c=>`${c.nameAr} (${c.code})`).join('، ') || 'لا يوجد'}</div>
              <div><strong>الوحدات:</strong> {units.map(u=>`${u.nameAr} (${u.symbol})`).join('، ') || 'لا يوجد'}</div>
              <div><strong>أسعار الصرف:</strong> {exchangeRates.map(r=>`${r.fromCurrency}/${r.toCurrency} ${r.rate} @ ${r.effectiveDate}`).join('، ') || 'لا يوجد'}</div>
            </div>
          </CardContent></Card>
        </section>
        <section className="grid gap-5 lg:grid-cols-2">
          <Card><CardHeader><CardTitle>كتالوج المواد والمعدات والمهن</CardTitle></CardHeader><CardContent>
            <form className="grid gap-3" onSubmit={submitCatalog}>
              <select aria-label="نوع البند" className="h-10 rounded-md border bg-background px-3" value={catalogForm.itemType} onChange={e=>setCatalogForm({...catalogForm,itemType:e.target.value})}>
                <option value="material">مادة</option><option value="equipment_type">نوع معدة</option><option value="trade">مهنة</option>
              </select>
              <Input aria-label="الكود" required placeholder="الكود" value={catalogForm.code} onChange={e=>setCatalogForm({...catalogForm,code:e.target.value})} />
              <Input aria-label="الاسم بالعربية" required placeholder="الاسم بالعربية" value={catalogForm.nameAr} onChange={e=>setCatalogForm({...catalogForm,nameAr:e.target.value})} />
              <Input aria-label="Name in English" required placeholder="Name in English" value={catalogForm.nameEn} onChange={e=>setCatalogForm({...catalogForm,nameEn:e.target.value})} />
              <Input aria-label="التصنيف" required placeholder="التصنيف" value={catalogForm.category} onChange={e=>setCatalogForm({...catalogForm,category:e.target.value})} />
              <select aria-label="وحدة القياس" className="h-10 rounded-md border bg-background px-3" value={catalogForm.unitId} onChange={e=>setCatalogForm({...catalogForm,unitId:e.target.value})}>
                <option value="">بدون وحدة</option>{units.map(unit=><option key={unit.id} value={unit.id}>{unit.nameAr} ({unit.symbol})</option>)}
              </select>
              <Button type="submit" disabled={!selectedEntityId}><Plus />إنشاء بند</Button>
            </form>
          </CardContent></Card>
          <Card><CardHeader><CardTitle>بنود الكتالوج</CardTitle></CardHeader><CardContent>
            <div className="grid gap-2">{catalogItems.map(item=><div key={item.id} className="flex items-center justify-between rounded-lg border p-3 text-sm">
              <span>{item.nameAr} · {item.code} · {item.category}</span><Badge>{item.itemType}</Badge></div>)}</div>
          </CardContent></Card>
        </section>
        <section className="grid gap-5 lg:grid-cols-2">
                    <Card id="section-document-policy"><CardHeader><CardTitle>سياسة المستندات · Document policy</CardTitle></CardHeader><CardContent>
            {docPolicyLoaded && !docPolicy && <p className="text-sm text-muted-foreground">لا توجد سياسة مستندات معرّفة لهذا الكيان بعد. / No document policy defined for this entity yet.</p>}
            {docPolicy && <div className="grid gap-1 text-sm">
              <span>أقصى حجم: {(docPolicy.maxSizeBytes / 1048576).toFixed(2)} MB</span>
              <span>الأنواع المسموحة: {docPolicy.allowedMimeTypes.join(', ')}</span>
              <span>الاحتفاظ: {docPolicy.retentionDays === null ? 'غير محددة / Not set' : `${docPolicy.retentionDays} يوم`}</span>
            </div>}
            <form className="mt-4 grid gap-2" onSubmit={submitDocumentPolicy}>
              <Input aria-label="أقصى حجم بالميجابايت" required type="number" min="0.01" step="0.01" placeholder="أقصى حجم (MB) / Max size MB" value={policyForm.maxSizeMb} onChange={e => setPolicyForm({ ...policyForm, maxSizeMb: e.target.value })} />
              <Input aria-label="أنواع الملفات المسموحة" required placeholder="application/pdf, image/png" value={policyForm.mimeTypes} onChange={e => setPolicyForm({ ...policyForm, mimeTypes: e.target.value })} />
              <Input aria-label="مدة الاحتفاظ بالأيام" type="number" min="1" placeholder="الاحتفاظ بالأيام (اختياري) / Retention days" value={policyForm.retentionDays} onChange={e => setPolicyForm({ ...policyForm, retentionDays: e.target.value })} />
              <Button type="submit">{docPolicy ? 'حفظ السياسة / Save policy' : 'إنشاء السياسة / Create policy'}</Button>
            </form>
          </CardContent></Card>
<Card id="section-documents"><CardHeader><CardTitle>المستندات</CardTitle></CardHeader><CardContent>
            <form className="grid gap-3" onSubmit={submitDocument}>
              <Input aria-label="نوع المستند" required placeholder="نوع المستند" value={documentForm.documentType} onChange={e=>setDocumentForm({...documentForm,documentType:e.target.value})} />
              <Input aria-label="العنوان بالعربية" required placeholder="العنوان بالعربية" value={documentForm.titleAr} onChange={e=>setDocumentForm({...documentForm,titleAr:e.target.value})} />
              <Input aria-label="Title in English" required placeholder="Title in English" value={documentForm.titleEn} onChange={e=>setDocumentForm({...documentForm,titleEn:e.target.value})} />
              <Input aria-label="كود مرجعي" placeholder="كود مرجعي" value={documentForm.referenceCode} onChange={e=>setDocumentForm({...documentForm,referenceCode:e.target.value})} />
              <Button type="submit" disabled={!selectedEntityId}><Plus />إنشاء مستند</Button>
            </form>
            <div className="mt-4 grid gap-2">{documents.map(doc=><button key={doc.id} type="button" onClick={()=>void chooseDocument(doc)} className="rounded-lg border p-3 text-right text-sm hover:bg-accent">
              {doc.titleAr} · {doc.documentType} {doc.referenceCode && <Badge>{doc.referenceCode}</Badge>}</button>)}</div>
          </CardContent></Card>
          <Card><CardHeader><CardTitle>إصدارات {selectedDocument ? selectedDocument.titleAr : 'المستند'}</CardTitle></CardHeader><CardContent>
            <form className="grid gap-3" onSubmit={submitDocumentVersion}>
              <Input aria-label="اسم الملف" required placeholder="اسم الملف" value={versionForm.fileName} onChange={e=>setVersionForm({...versionForm,fileName:e.target.value})} />
              <Input aria-label="MIME type" required placeholder="MIME type" value={versionForm.mimeType} onChange={e=>setVersionForm({...versionForm,mimeType:e.target.value})} />
              <Input aria-label="الحجم بالبايت" required type="number" min="0" placeholder="الحجم بالبايت" value={versionForm.sizeBytes} onChange={e=>setVersionForm({...versionForm,sizeBytes:e.target.value})} />
              <Input aria-label="SHA-256" required placeholder="SHA-256" value={versionForm.sha256} onChange={e=>setVersionForm({...versionForm,sha256:e.target.value})} />
              <Button type="submit" disabled={!selectedDocument}><Plus />إضافة إصدار</Button>
            </form>
            <label className="mt-4 grid gap-1 text-sm">رفع ملف فعلي كإصدار جديد
              <Input type="file" aria-label="اختيار ملف" disabled={!selectedDocument} onChange={async e=>{const file=e.target.files?.[0]; if(!file||!selectedDocument)return; try{await api.uploadDocumentVersion(selectedDocument.id,selectedDocument.legalEntityId,file); setDocumentVersions(await api.documentVersions(selectedDocument.id,selectedDocument.legalEntityId)); setNotice('تم رفع الملف وحفظه.');}catch(err){setError(isHttpError(err)?`اترفض الرفع حسب سياسة المستندات (${err.status}): ${err.message} / Upload rejected by the document policy.`:'فشل الرفع. / Upload failed.');} e.target.value='';}} />
            </label>
            <div className="mt-4 grid gap-2">{documentVersions.map(version=><div key={version.id} className="flex items-center justify-between rounded-lg border p-3 text-sm">
              <span>v{version.versionNumber} · {version.fileName} · {version.sizeBytes} bytes</span>
              {version.storageKey && selectedDocument && <Button variant="outline" onClick={()=>void api.downloadDocumentVersion(selectedDocument.id,version.id,selectedDocument.legalEntityId,version.fileName).catch(err=>setError(isHttpError(err)?`فشل التنزيل (${err.status}): ${err.message}`:'فشل التنزيل.'))}>تنزيل</Button>}
              </div>)}</div>
          </CardContent></Card>
        </section>
        <section className="grid gap-5 lg:grid-cols-2">
          <Card><CardHeader><CardTitle>مشاركة {selectedDocument ? selectedDocument.titleAr : 'المستند'} · Shares</CardTitle></CardHeader><CardContent>
            {!selectedDocument && <p className="text-sm text-muted-foreground">اختر مستندًا أولًا. / Select a document first.</p>}
            {selectedDocument && shares.length === 0 && <p className="text-sm text-muted-foreground">لا توجد مشاركات. / No shares.</p>}
            <div className="grid gap-2">{shares.map(share => <div key={share.id} className="flex items-center justify-between rounded-lg border p-3 text-sm">
              <span>{share.granteeType} · {share.granteeId} · {share.permission} · {share.expiresAt ? share.expiresAt.slice(0, 10) : 'من غير انتهاء'} <Badge>{share.status}</Badge></span>
              {share.status === 'active' && <Button type="button" variant="outline" onClick={() => void revokeShare(share)}>إلغاء</Button>}
            </div>)}</div>
            <form className="mt-4 grid gap-3" onSubmit={submitShare}>
              <select aria-label="نوع المشارك" className="h-10 rounded-md border bg-background px-3 text-sm" value={shareForm.granteeType} onChange={e => setShareForm({ ...shareForm, granteeType: e.target.value })}>
                <option value="actor">مستخدم / actor</option><option value="party">طرف / party</option>
              </select>
              <Input aria-label="معرف المشارك (UUID)" required placeholder="معرف المشارك (UUID)" value={shareForm.granteeId} onChange={e => setShareForm({ ...shareForm, granteeId: e.target.value })} />
              <select aria-label="مستوى الوصول" className="h-10 rounded-md border bg-background px-3 text-sm" value={shareForm.permission} onChange={e => setShareForm({ ...shareForm, permission: e.target.value })}>
                <option value="view">عرض / view</option><option value="download">تنزيل / download</option><option value="edit">تحرير / edit</option>
              </select>
              <Input type="date" aria-label="تاريخ" value={shareForm.expiresAt} onChange={e => setShareForm({ ...shareForm, expiresAt: e.target.value })} />
              <Button type="submit" disabled={!selectedDocument}><Plus />إنشاء مشاركة</Button>
            </form>
          </CardContent></Card>
          <Card><CardHeader><CardTitle>اللينكات المؤقتة · Temporary links</CardTitle></CardHeader><CardContent>
            {selectedDocument && links.length === 0 && <p className="text-sm text-muted-foreground">لا توجد لينكات. / No links.</p>}
            <div className="grid gap-2">{links.map(link => <div key={link.id} className="flex items-center justify-between rounded-lg border p-3 text-sm">
              <span>{link.createdAt.slice(0, 10)} ← {link.expiresAt.slice(0, 10)} · المتبقي {link.remainingUses ?? '∞'} <Badge>{link.status}</Badge></span>
              {link.status === 'active' && <Button type="button" variant="outline" onClick={() => void revokeLink(link)}>إلغاء</Button>}
            </div>)}</div>
            <form className="mt-4 grid gap-3" onSubmit={submitLink}>
              <Input aria-label="مدة الصلاحية بالأيام" required type="number" min="1" max="30" placeholder="مدة الصلاحية بالأيام" value={linkForm.days} onChange={e => setLinkForm({ ...linkForm, days: e.target.value })} />
              <Input aria-label="حد الاستخدامات (اختياري)" type="number" min="1" placeholder="حد الاستخدامات (اختياري)" value={linkForm.maxUses} onChange={e => setLinkForm({ ...linkForm, maxUses: e.target.value })} />
              <Button type="submit" disabled={!selectedDocument}><Plus />إنشاء لينك</Button>
            </form>
            {newToken && <div className="mt-4 grid gap-2 rounded-lg border p-3 text-sm">
              <span>التوكن (يظهر مرة واحدة):</span><code className="break-all">{newToken}</code>
              <Button type="button" variant="outline" onClick={() => { void navigator.clipboard?.writeText(newToken); setNewToken(''); }}>نسخ وإخفاء</Button>
            </div>}
            <form className="mt-4 grid gap-3" onSubmit={submitRedeem}>
              <Input aria-label="الصق توكن لينك لاسترداده" required placeholder="الصق توكن لينك لاسترداده" value={redeemToken} onChange={e => setRedeemToken(e.target.value)} />
              <Button type="submit" variant="outline">استرداد لينك</Button>
            </form>
          </CardContent></Card>
        </section>
        <section className="grid gap-5 lg:grid-cols-2">
          <Card><CardHeader><CardTitle>لوحة المشروع {dashboard ? dashboard.nameAr : ''} · Project board</CardTitle></CardHeader><CardContent>
            {!dashboard && <p className="text-sm text-muted-foreground">اختر مشروعًا لعرض لوحته. / Select a project.</p>}
            {dashboard && <div className="grid gap-2 text-sm">
              <span>المواقع {dashboard.sites} · المستندات {dashboard.documents}</span>
              <span>المراحل {dashboard.phases.total} (نشطة {dashboard.phases.byStatus.active ?? 0}، مكتملة {dashboard.phases.byStatus.completed ?? 0}، متوقفة {dashboard.phases.byStatus.blocked ?? 0}، مخططة {dashboard.phases.byStatus.planned ?? 0})</span>
              <span>المهام المفتوحة {dashboard.tasks.open} من {dashboard.tasks.total} · المشاركون النشطون {dashboard.participants.total}</span>
            </div>}
            <div className="mt-4 grid gap-2">
              <h3 className="font-bold">الملخص المالي · Financial summary</h3>
              {!financials && <p className="text-sm text-muted-foreground">اختر مشروعًا لعرض ملخصه المالي. / Select a project.</p>}
              {financials?.restricted && <p role="alert" className="text-sm text-red-700">لا توجد صلاحية مالية لهذا الحساب. / No finance permission for this account.</p>}
              {financials && !financials.restricted && financials.currencies.length === 0 &&
                <p className="text-sm text-muted-foreground">لا نشاط مالي على المشروع بعد. / No financial activity yet.</p>}
              {financials?.currencies.map(c => <div key={c.currency} className="grid gap-1 rounded-lg border p-3 text-sm">
                <strong>{c.currency}</strong>
                <span>طلبات معتمدة {c.approvedRequests.count} · {c.approvedRequests.amount}</span>
                <span>أوامر صادرة {c.issuedOrders.count} · {c.issuedOrders.amount}</span>
                <span>مدفوعات مسجلة {c.recordedPayments.count} · {c.recordedPayments.amount}</span>
                <span>المتبقي على الأوامر الصادرة {c.remainingOnIssuedOrders}</span>
              </div>)}
            </div>
            <div className="mt-4 grid gap-2">
              {dashboard && phases.length === 0 && <p className="text-sm text-muted-foreground">لا توجد مراحل. / No phases.</p>}
              {phases.map(phase => <div key={phase.id} className="grid gap-2 rounded-lg border p-3 text-sm">
                <span>{phase.sequence}. {phase.nameAr} ({phase.code}) <Badge>{phase.status}</Badge></span>
                <span>مخطط {phase.plannedStart ?? '—'} ← {phase.plannedEnd ?? '—'} · فعلي {phase.actualStart ?? '—'} ← {phase.actualEnd ?? '—'}</span>
                <select aria-label="حالة المرحلة" className="h-10 rounded-md border bg-background px-3 text-sm" value={phase.status} onChange={e => void changePhaseStatus(phase, e.target.value)}>
                  <option value="planned">planned</option><option value="active">active</option><option value="blocked">blocked</option><option value="completed">completed</option><option value="cancelled">cancelled</option>
                </select>
              </div>)}
            </div>
            <form className="mt-4 grid gap-3" onSubmit={submitPhase}>
              <Input aria-label="كود المرحلة" required placeholder="كود المرحلة" value={phaseForm.code} onChange={e => setPhaseForm({ ...phaseForm, code: e.target.value })} />
              <Input aria-label="اسم المرحلة بالعربية" required placeholder="اسم المرحلة بالعربية" value={phaseForm.nameAr} onChange={e => setPhaseForm({ ...phaseForm, nameAr: e.target.value })} />
              <Input aria-label="Phase name in English" required placeholder="Phase name in English" value={phaseForm.nameEn} onChange={e => setPhaseForm({ ...phaseForm, nameEn: e.target.value })} />
              <Input type="date" aria-label="تاريخ" value={phaseForm.plannedStart} onChange={e => setPhaseForm({ ...phaseForm, plannedStart: e.target.value })} />
              <Input type="date" aria-label="تاريخ" value={phaseForm.plannedEnd} onChange={e => setPhaseForm({ ...phaseForm, plannedEnd: e.target.value })} />
              <Button type="submit" disabled={!selected}><Plus />إنشاء مرحلة</Button>
            </form>
          </CardContent></Card>
          <Card><CardHeader><CardTitle>مشاركو المشروع · Participants</CardTitle></CardHeader><CardContent>
            {dashboard && participants.length === 0 && <p className="text-sm text-muted-foreground">لا يوجد مشاركون. / No participants.</p>}
            <div className="grid gap-2">{participants.map(participant => <div key={participant.id} className="flex items-center justify-between rounded-lg border p-3 text-sm">
              <span>{participant.partyNameAr ?? participant.partyId} · {participant.role} · {participant.startsOn ?? '—'} ← {participant.endsOn ?? '—'} <Badge>{participant.status === 'ended' ? 'منتهي' : participant.status}</Badge></span>
              {participant.status === 'active' && <Button type="button" variant="outline" onClick={() => void endParticipant(participant)}>إنهاء</Button>}
            </div>)}</div>
            <form className="mt-4 grid gap-3" onSubmit={submitParticipant}>
              <Input aria-label="معرف الطرف (UUID)" required placeholder="معرف الطرف (UUID)" value={participantForm.partyId} onChange={e => setParticipantForm({ ...participantForm, partyId: e.target.value })} />
              <select aria-label="دور المشارك" className="h-10 rounded-md border bg-background px-3 text-sm" value={participantForm.role} onChange={e => setParticipantForm({ ...participantForm, role: e.target.value })}>
                <option value="client">client</option><option value="consultant">consultant</option><option value="contractor">contractor</option><option value="subcontractor">subcontractor</option><option value="supplier">supplier</option><option value="funder">funder</option><option value="partner">partner</option>
              </select>
              <Input type="date" aria-label="تاريخ" value={participantForm.startsOn} onChange={e => setParticipantForm({ ...participantForm, startsOn: e.target.value })} />
              <Input type="date" aria-label="تاريخ" value={participantForm.endsOn} onChange={e => setParticipantForm({ ...participantForm, endsOn: e.target.value })} />
              <Button type="submit" disabled={!selected}><Plus />إضافة مشارك</Button>
            </form>
          </CardContent></Card>
        </section>
        <section className="grid gap-5 lg:grid-cols-2">
          <Card><CardHeader><CardTitle>استيراد CSV · CSV import</CardTitle></CardHeader><CardContent>
            <div className="grid gap-2">
              <select aria-label="نوع الاستيراد" className="h-10 rounded-md border bg-background px-3 text-sm" value={importKind} onChange={e => { setImportKind(e.target.value); setImportResult(null); }}>
                <option value="parties">أطراف / Parties</option><option value="catalog-items">أصناف / Catalog items</option><option value="employees">موظفون / Employees</option>
              </select>
              <textarea aria-label="محتوى CSV" className="min-h-32 rounded-md border bg-background p-3 text-sm" dir="ltr" value={importCsv} onChange={e => setImportCsv(e.target.value)} placeholder="code,nameAr,nameEn" />
              <Input aria-label="اختيار ملف CSV" type="file" accept=".csv,text/csv" onChange={e => { const f = e.target.files?.[0]; if (f) void f.text().then(setImportCsv); }} />
              <div className="flex gap-2"><Button type="button" onClick={() => void previewImport()}>معاينة / Preview</Button>
              <Button type="button" disabled={!importResult || importResult.valid === 0} onClick={() => void commitImport()}>تنفيذ الاستيراد / Commit</Button></div>
              {importResult && <div className="grid gap-1 text-sm"><p>الصفوف {importResult.total} · صالح {importResult.valid} · مرفوض {importResult.invalid}</p>
                {importResult.rows.filter(r => !r.ok).map(r => <p key={r.line} role="alert" className="text-red-700">سطر {r.line}: {r.error}</p>)}</div>}
            </div>
          </CardContent></Card>
                                        <Card id="section-purchases-report"><CardHeader><CardTitle>تقرير المشتريات · Purchases report</CardTitle></CardHeader><CardContent>
          <div className="grid gap-3 text-sm">
            <div className="flex flex-wrap gap-2">
              <Input aria-label="من تاريخ" type="date" value={reportFrom} onChange={e => setReportFrom(e.target.value)} />
              <Input aria-label="إلى تاريخ" type="date" value={reportTo} onChange={e => setReportTo(e.target.value)} />
            </div>
            <div className="text-muted-foreground">الفترة: {reportFrom} ← {reportTo}{serverReport ? ` · ${[...new Set([...serverReport.orders.byCurrency, ...serverReport.invoices.byCurrency, ...serverReport.payments.byCurrency].map(c => c.currency))].join(' · ')}` : ''}</div>
            {serverReport === null
              ? <div>جارٍ تحميل التقرير من السيرفر… / Loading report…</div>
              : <>
                <div>أوامر الشراء: {serverReport.orders.count} ({serverReport.orders.byCurrency.map(c => `${c.amount} ${c.currency}`).join(' · ') || '0'}) · فواتير الموردين: {serverReport.invoices.count} ({serverReport.invoices.byCurrency.map(c => `${c.amount} ${c.currency}`).join(' · ') || '0'}) · المدفوع: {serverReport.payments.byCurrency.map(c => `${c.amount} ${c.currency}`).join(' · ') || '0'} · المتبقي: {serverReport.remaining.byCurrency.map(c => `${c.amount} ${c.currency}`).join(' · ') || '0'}</div>
                <div className="flex flex-wrap gap-2">
                  <Button type="button" variant="outline" onClick={() => { const blob = new Blob([[['number','date','party','status','amount','currency'], ...serverReport.orders.rows.map(r => [r.number ?? '', r.date, r.party ?? '', r.status, String(r.amount), r.currency])].map(r => r.join(',')).join('\n')], { type: 'text/csv' }); const url = URL.createObjectURL(blob); const a = document.createElement('a'); a.href = url; a.download = 'purchase-orders.csv'; a.click(); URL.revokeObjectURL(url); }}>تصدير CSV أوامر</Button>
                  <Button type="button" variant="outline" onClick={() => { const blob = new Blob([[['number','date','status','amount','currency'], ...serverReport.invoices.rows.map(r => [r.number ?? '', r.date, r.status, String(r.amount), r.currency])].map(r => r.join(',')).join('\n')], { type: 'text/csv' }); const url = URL.createObjectURL(blob); const a = document.createElement('a'); a.href = url; a.download = 'supplier-invoices.csv'; a.click(); URL.revokeObjectURL(url); }}>تصدير CSV فواتير</Button>
                  <Button type="button" variant="outline" onClick={() => { const blob = new Blob([[['number','date','status','amount','currency'], ...serverReport.payments.rows.map(r => [r.number ?? '', r.date, r.status, String(r.amount), r.currency])].map(r => r.join(',')).join('\n')], { type: 'text/csv' }); const url = URL.createObjectURL(blob); const a = document.createElement('a'); a.href = url; a.download = 'payments.csv'; a.click(); URL.revokeObjectURL(url); }}>تصدير CSV مدفوعات</Button>
                  <Button type="button" variant="outline" onClick={() => setPrintDoc({ title: 'تقرير المشتريات / Purchases report', number: `${serverReport.from} → ${serverReport.to}`, numberLabel: 'الفترة / Period', date: serverReport.to, supplier: '', status: '', description: `أوامر ${serverReport.orders.count} (${serverReport.orders.byCurrency.map(c => `${c.amount} ${c.currency}`).join(' · ') || '0'}) · فواتير ${serverReport.invoices.count} (${serverReport.invoices.byCurrency.map(c => `${c.amount} ${c.currency}`).join(' · ') || '0'}) · مدفوع ${serverReport.payments.byCurrency.map(c => `${c.amount} ${c.currency}`).join(' · ') || '0'} · متبقي ${serverReport.remaining.byCurrency.map(c => `${c.amount} ${c.currency}`).join(' · ') || '0'}`, amount: serverReport.remaining.byCurrency[0]?.amount ?? 0, currency: serverReport.remaining.byCurrency[0]?.currency ?? '' })}>طباعة التقرير / Print report</Button>
                </div>
                <div>{serverReport.orders.rows.map((r, i) => <div key={i}>{r.number ?? '—'} · {r.date} · {r.status} · {r.amount} {r.currency}</div>)}</div>
                <div>{serverReport.invoices.rows.map((r, i) => <div key={i}>{r.number ?? '—'} · {r.date} · {r.amount} {r.currency} · {r.status}</div>)}</div>
                <div>{serverReport.payments.rows.map((r, i) => <div key={i}>{r.number ?? '—'} · {r.date} · {r.amount} {r.currency} · {r.status}</div>)}</div>
              </>}
          </div>
        </CardContent></Card>
        <Card id="section-supplier-invoices"><CardHeader><CardTitle>فواتير الموردين · Supplier invoices</CardTitle></CardHeader><CardContent>
            <div className="mb-3 flex flex-wrap gap-2">
              <select aria-label="فلتر فواتير أمر الشراء" className="h-10 rounded-md border bg-background px-3 text-sm" value={invoiceOrderFilter} onChange={e => setInvoiceOrderFilter(e.target.value)}>
                <option value="">كل أوامر الشراء</option>{purchaseOrders.map(o => <option key={o.id} value={o.id}>{o.documentNumber ?? o.id.slice(0, 8)}</option>)}
              </select>
              <select aria-label="فلتر حالة الفاتورة" className="h-10 rounded-md border bg-background px-3 text-sm" value={invoiceStatusFilter} onChange={e => setInvoiceStatusFilter(e.target.value)}>
                <option value="">كل الحالات</option>{['draft', 'approved', 'void'].map(s => <option key={s} value={s}>{s}</option>)}
              </select>
            </div>
            {supplierInvoices.filter(inv => (!invoiceOrderFilter || inv.purchaseOrderId === invoiceOrderFilter) && (!invoiceStatusFilter || inv.status === invoiceStatusFilter)).length === 0
              ? <p className="text-sm text-muted-foreground">لا توجد فواتير موردين. / No supplier invoices.</p>
              : <div className="grid gap-2">{supplierInvoices.filter(inv => (!invoiceOrderFilter || inv.purchaseOrderId === invoiceOrderFilter) && (!invoiceStatusFilter || inv.status === invoiceStatusFilter)).map(inv =>
                  <div key={inv.id} className="rounded-lg border p-3 text-sm">
                    <span>{inv.supplierInvoiceNumber} · {inv.purchaseOrderId.slice(0, 8)} · {inv.amount} {inv.currency}{inv.receivedValue != null ? ` · قيمة المستلم / Received value ${inv.receivedValue}` : ''} · {inv.invoiceDate}{inv.dueDate ? ` ← ${inv.dueDate}` : ''} <Badge>{inv.status}</Badge></span>
                    <div className="mt-2"><Button type="button" variant="outline" onClick={() => setPrintDoc({ title: 'فاتورة مورد / Supplier invoice', number: inv.documentNumber ?? inv.supplierInvoiceNumber, date: inv.invoiceDate, supplier: parties.find(pt => pt.id === purchaseOrders.find(o => o.id === inv.purchaseOrderId)?.supplierPartyId)?.nameAr ?? purchaseOrders.find(o => o.id === inv.purchaseOrderId)?.supplierPartyId ?? '', supplierInvoiceNumber: inv.supplierInvoiceNumber, status: inv.status, description: '', amount: inv.amount, currency: inv.currency })}>طباعة / Print</Button></div>
                    {inv.status !== 'void' && <div className="mt-2 flex flex-wrap gap-1">
                      {inv.status === 'draft' && <Button type="button" variant="outline" onClick={() => void actOnInvoice(inv.id, 'approve')}>موافقة / Approve</Button>}
                      <Input aria-label="سبب إلغاء الفاتورة" placeholder="سبب الإلغاء / Void reason" value={invoiceVoidReason} onChange={e => setInvoiceVoidReason(e.target.value)} />
                      <Button type="button" variant="outline" onClick={() => void actOnInvoice(inv.id, 'void')}>إلغاء / Void</Button>
                    </div>}
                  </div>)}</div>}
            <form className="mt-4 grid gap-2" onSubmit={submitSupplierInvoice}>
              <select aria-label="أمر شراء الفاتورة" required className="h-10 rounded-md border bg-background px-3 text-sm" value={invoiceForm.purchaseOrderId} onChange={e => setInvoiceForm({ ...invoiceForm, purchaseOrderId: e.target.value })}>
                <option value="">اختر أمرًا صادرًا / Issued order</option>
                {purchaseOrders.filter(o => o.status === 'issued').map(o => { const invoiced = supplierInvoices.filter(inv => inv.purchaseOrderId === o.id && inv.status !== 'void').reduce((sum, inv) => sum + inv.amount, 0);
                  return <option key={o.id} value={o.id}>{o.documentNumber ?? o.id.slice(0, 8)} · غير المفوتر {o.total - invoiced} {o.currency}</option>; })}
              </select>
              <Input aria-label="رقم فاتورة المورد" required placeholder="رقم فاتورة المورد / Supplier invoice number" value={invoiceForm.supplierInvoiceNumber} onChange={e => setInvoiceForm({ ...invoiceForm, supplierInvoiceNumber: e.target.value })} />
              <Input aria-label="تاريخ الفاتورة" required type="date" value={invoiceForm.invoiceDate} onChange={e => setInvoiceForm({ ...invoiceForm, invoiceDate: e.target.value })} />
              <Input aria-label="تاريخ استحقاق الفاتورة" type="date" value={invoiceForm.dueDate} onChange={e => setInvoiceForm({ ...invoiceForm, dueDate: e.target.value })} />
              <Input aria-label="مبلغ الفاتورة" required type="number" min="0.01" step="0.01" placeholder="المبلغ / Amount" value={invoiceForm.amount} onChange={e => setInvoiceForm({ ...invoiceForm, amount: e.target.value })} />
              <Button type="submit">تسجيل فاتورة / Record invoice</Button>
            </form>
          </CardContent></Card>
<Card id="section-payments"><CardHeader><CardTitle>المدفوعات · Payments</CardTitle></CardHeader><CardContent>
            <select aria-label="فلتر مدفوعات أمر الشراء" className="mb-3 h-10 rounded-md border bg-background px-3 text-sm" value={paymentOrderFilter} onChange={e => setPaymentOrderFilter(e.target.value)}>
              <option value="">كل أوامر الشراء</option>{purchaseOrders.map(o => <option key={o.id} value={o.id}>{o.documentNumber ?? o.id.slice(0, 8)}</option>)}
            </select>
            {payments.filter(pay => !paymentOrderFilter || pay.purchaseOrderId === paymentOrderFilter).length === 0
              ? <p className="text-sm text-muted-foreground">لا توجد مدفوعات مسجلة. / No payments recorded.</p>
              : <div className="grid gap-2">{payments.filter(pay => !paymentOrderFilter || pay.purchaseOrderId === paymentOrderFilter).map(pay =>
                  <div key={pay.id} className="rounded-lg border p-3 text-sm">
                    <span>{pay.documentNumber ?? pay.id.slice(0, 8)} · {pay.purchaseOrderId.slice(0, 8)} · {pay.amount} {pay.currency} · {pay.paidOn} · {pay.method} <Badge>{pay.status}</Badge></span>
                    {pay.status === 'recorded' && <div className="mt-2 flex gap-1">
                      <Input aria-label="سبب إلغاء الدفع" placeholder="سبب الإلغاء / Void reason" value={voidReason} onChange={e => setVoidReason(e.target.value)} />
                      <Button type="button" variant="outline" onClick={() => void voidPaymentById(pay.id)}>إلغاء / Void</Button>
                    </div>}
                  </div>)}</div>}
            <form className="mt-4 grid gap-2" onSubmit={submitPayment}>
              <select aria-label="أمر الشراء الصادر" required className="h-10 rounded-md border bg-background px-3 text-sm" value={paymentForm.purchaseOrderId} onChange={e => setPaymentForm({ ...paymentForm, purchaseOrderId: e.target.value })}>
                <option value="">اختر أمرًا صادرًا / Issued order</option>
                {purchaseOrders.filter(o => o.status === 'issued').map(o => { const paid = payments.filter(pay => pay.purchaseOrderId === o.id && pay.status === 'recorded').reduce((sum, pay) => sum + pay.amount, 0);
                  return <option key={o.id} value={o.id}>{o.documentNumber ?? o.id.slice(0, 8)} · المتبقي {o.total - paid} {o.currency}</option>; })}
              </select>
              <Input aria-label="مبلغ الدفع" required type="number" min="0.01" step="0.01" placeholder="المبلغ / Amount" value={paymentForm.amount} onChange={e => setPaymentForm({ ...paymentForm, amount: e.target.value })} />
              <Input aria-label="تاريخ الدفع" required type="date" value={paymentForm.paidOn} onChange={e => setPaymentForm({ ...paymentForm, paidOn: e.target.value })} />
              <Input aria-label="طريقة الدفع" required placeholder="طريقة الدفع / Method" value={paymentForm.method} onChange={e => setPaymentForm({ ...paymentForm, method: e.target.value })} />
              <Input aria-label="مرجع الدفع" placeholder="مرجع / Reference" value={paymentForm.reference} onChange={e => setPaymentForm({ ...paymentForm, reference: e.target.value })} />
              <Button type="submit">تسجيل دفع / Record payment</Button>
            </form>
          </CardContent></Card>
<div className="flex flex-wrap gap-2"><Input type="date" aria-label="تاريخ الاستلام" value={receiptDate} onChange={e => setReceiptDate(e.target.value)} /><Input aria-label="ملاحظات الاستلام" placeholder="ملاحظات الاستلام / Receipt notes" value={receiptNotes} onChange={e => setReceiptNotes(e.target.value)} /></div>
        <Card id="section-purchase-orders"><CardHeader><CardTitle>أوامر الشراء · Purchase orders</CardTitle></CardHeader><CardContent>
            <select aria-label="فلتر حالة أمر الشراء" className="mb-3 h-10 rounded-md border bg-background px-3 text-sm" value={orderStatusFilter} onChange={e => setOrderStatusFilter(e.target.value)}>
              <option value="">كل الحالات</option>{['draft', 'issued', 'cancelled'].map(s => <option key={s} value={s}>{s}</option>)}
            </select>
            {purchaseOrders.filter(o => !orderStatusFilter || o.status === orderStatusFilter).length === 0
              ? <p className="text-sm text-muted-foreground">لا توجد أوامر شراء. / No purchase orders.</p>
              : <div className="grid gap-2">{purchaseOrders.filter(o => !orderStatusFilter || o.status === orderStatusFilter).map(order =>
                  <div key={order.id} className="rounded-lg border p-3 text-sm">
                    <span>{order.documentNumber ?? order.id.slice(0, 8)} · {order.supplierPartyId} · {order.total} {order.currency} <Badge>{order.status}</Badge></span>
                    <div className="mt-2 flex gap-1">
                      {order.status === 'draft' && <Button type="button" variant="outline" onClick={() => void actOnOrder(order.id, 'issue')}>إصدار / Issue</Button>}
                      {order.status !== 'cancelled' && <Button type="button" variant="outline" onClick={() => void actOnOrder(order.id, 'cancel')}>إلغاء / Cancel</Button>}
                      {order.status === 'issued' && <Button type="button" variant="outline" onClick={() => void (async () => {
                        try {
                          const detail = await api.purchaseOrder(order.id, selectedEntityId);
                          setReceiptForm({ orderId: order.id, lines: (detail.lines ?? []).map(l => ({ id: l.id ?? '', description: l.description, ordered: l.quantity, received: l.receivedQuantity ?? 0, remaining: l.remainingQuantity ?? l.quantity, quantity: String(l.remainingQuantity ?? l.quantity) })) });
                        } catch (err) { setError(isHttpError(err) ? `تعذر جلب بنود أمر الشراء (${err.status}): ${err.message}` : 'تعذر جلب بنود أمر الشراء.'); }
                      })()}>استلام / Receive</Button>}
                      {receiptForm?.orderId === order.id && <span className="flex flex-wrap items-center gap-2">
                        {receiptForm.lines.map((l, i) => <label key={l.id || i} className="flex items-center gap-1">{l.description} · المطلوب / Ordered {l.ordered} · المستلم / Received {l.received ?? 0} · الباقي / Remaining {l.remaining ?? l.ordered}
                          <Input aria-label={`كمية استلام ${l.description}`} type="number" min="0" step="any" disabled={(l.remaining ?? l.ordered) === 0} value={l.quantity} onChange={e => setReceiptForm({ ...receiptForm, lines: receiptForm.lines.map((x, j) => j === i ? { ...x, quantity: e.target.value } : x) })} /></label>)}
                        <Button type="button" onClick={() => void (async () => {
                          const lines = receiptForm.lines.map(l => ({ purchaseOrderLineId: l.id, quantity: Number(l.quantity) || 0 })).filter(l => l.quantity > 0);
                          if (lines.length === 0) { setError('أدخل كمية استلام أكبر من صفر. / Enter a receipt quantity above zero.'); return; }
                          try {
                            const receipt = await api.createReceipt({ legalEntityId: selectedEntityId, purchaseOrderId: order.id, receivedOn: receiptDate, notes: receiptNotes || null, lines });
                            try { setReceipts(await api.receipts(selectedEntityId)); } catch { /* keep */ }
                            setReceiptForm(null); setReceiptNotes('');
                            setNotice(`تم الاستلام / Received ${receipt.documentNumber ?? ''} ${receipt.receivedOn}`);
                          } catch (err) { setError(isHttpError(err) ? `تعذر الاستلام (${err.status}): ${err.message}` : 'تعذر الاستلام.'); }
                        })()} aria-label="تأكيد الاستلام">تأكيد الاستلام / Confirm receipt</Button>
                      </span>}
                      {receipts.filter(r => r.purchaseOrderId === order.id && r.status === 'received').map(r => <span key={r.id} className="flex items-center gap-2 text-sm">مستلم · {r.documentNumber ?? 'بدون رقم'} · {r.receivedOn}
                        <Button type="button" variant="outline" onClick={() => void (async () => {
                          const reason = window.prompt('سبب إلغاء الاستلام / Reason') ?? '';
                          if (!reason) return;
                          try { await api.cancelReceipt(r.id, selectedEntityId, reason); setReceiptForm(null); setReceipts(await api.receipts(selectedEntityId)); }
                          catch (err) { setError(isHttpError(err) ? `تعذر إلغاء الاستلام (${err.status}): ${err.message}` : 'تعذر إلغاء الاستلام.'); }
                        })()}>إلغاء الاستلام / Cancel receipt</Button></span>)}
                      <Button type="button" variant="outline" onClick={() => void (async () => {
                        try {
                          const detail = await api.purchaseOrder(order.id, selectedEntityId);
                          setPrintDoc({ title: 'أمر شراء / Purchase order', number: detail.documentNumber ?? order.documentNumber ?? order.id.slice(0, 8),
                            date: detail.createdAt ? detail.createdAt.slice(0, 10) : 'غير متاح',
                            supplier: parties.find(pt => pt.id === detail.supplierPartyId)?.nameAr ?? detail.supplierPartyId,
                            status: detail.status, description: '', amount: detail.total, currency: detail.currency, lines: detail.lines });
                        } catch (err) { setError(isHttpError(err) ? `تعذر جلب تفاصيل أمر الشراء (${err.status}): ${err.message}` : 'تعذر جلب تفاصيل أمر الشراء.'); }
                      })()}>طباعة / Print</Button>
                    </div>
                  </div>)}</div>}
            <form className="mt-4 grid gap-2" onSubmit={submitPurchaseOrder}>
              <select aria-label="طلب الشراء المعتمد" required className="h-10 rounded-md border bg-background px-3 text-sm" value={orderForm.purchaseRequestId} onChange={e => setOrderForm({ ...orderForm, purchaseRequestId: e.target.value })}>
                <option value="">اختر طلبًا معتمدًا / Approved request</option>
                {purchaseRequests.filter(r => r.status === 'approved').map(r => <option key={r.id} value={r.id}>{r.documentNumber ?? r.id.slice(0, 8)} · {r.description}</option>)}
              </select>
              <Input aria-label="معرّف المورد" required placeholder="معرّف المورد / Supplier party ID" value={orderForm.supplierPartyId} onChange={e => setOrderForm({ ...orderForm, supplierPartyId: e.target.value })} />
              <Input aria-label="إجمالي أمر الشراء" required type="number" min="0.01" step="0.01" placeholder="الإجمالي / Total" value={orderForm.total} onChange={e => setOrderForm({ ...orderForm, total: e.target.value })} />
              <Input aria-label="ملاحظات أمر الشراء" placeholder="ملاحظات / Notes" value={orderForm.notes} onChange={e => setOrderForm({ ...orderForm, notes: e.target.value })} />
              {orderLines.map((line, i) => <div key={i} className="flex flex-wrap gap-1">
                <Input aria-label={`وصف البند ${i + 1}`} placeholder="وصف البند" value={line.description} onChange={e => setOrderLines(orderLines.map((l, j) => j === i ? { ...l, description: e.target.value } : l))} />
                <Input aria-label={`كمية البند ${i + 1}`} type="number" min="0.0001" step="any" placeholder="الكمية" value={line.quantity} onChange={e => setOrderLines(orderLines.map((l, j) => j === i ? { ...l, quantity: e.target.value } : l))} />
                <Input aria-label={`سعر البند ${i + 1}`} type="number" min="0" step="any" placeholder="سعر الوحدة" value={line.unitPrice} onChange={e => setOrderLines(orderLines.map((l, j) => j === i ? { ...l, unitPrice: e.target.value } : l))} />
                <span className="self-center text-sm">{Number(line.quantity || 0) * Number(line.unitPrice || 0)}</span>
                <Button type="button" variant="outline" onClick={() => setOrderLines(orderLines.filter((_, j) => j !== i))}>حذف بند</Button>
              </div>)}
              <div className="flex items-center gap-2">
                <Button type="button" variant="outline" onClick={() => setOrderLines([...orderLines, { description: '', quantity: '', unitPrice: '' }])}>إضافة بند / Add line</Button>
                {orderLines.length > 0 && <span className="text-sm font-bold">إجمالي البنود: {orderLines.reduce((sum, l) => sum + Number(l.quantity || 0) * Number(l.unitPrice || 0), 0)}</span>}
              </div>
              <Button type="submit">إنشاء أمر شراء / Create order</Button>
            </form>
          </CardContent></Card>
<Card id="section-purchase-requests"><CardHeader><CardTitle>طلبات الشراء · Purchase requests</CardTitle></CardHeader><CardContent>
            {purchaseRequests.length === 0 && <p className="text-sm text-muted-foreground">لا توجد طلبات شراء. / No purchase requests.</p>}
            <div className="grid gap-2">{purchaseRequests.map(pr => <div key={pr.id} className="grid gap-2 rounded-lg border p-3 text-sm">
              <span>{pr.documentNumber ?? 'مسودة'} · {pr.description}</span>
              <span>{pr.amount} {pr.currency} · الطالب {pr.requestedBy} <Badge>{pr.status}</Badge></span>
              <div className="flex gap-2">
                {(pr.status === 'draft' || pr.status === 'returned') && <Button type="button" onClick={() => void actOnPurchaseRequest(pr, 'submit')}>تقديم للموافقة</Button>}
                {(pr.status === 'draft' || pr.status === 'returned' || (pr.status === 'approved' && !purchaseOrders.some(o => o.purchaseRequestId === pr.id && (o.status === 'draft' || o.status === 'issued')))) && <Button type="button" variant="outline" onClick={() => { if (pr.status !== 'approved' || window.confirm('إلغاء طلب معتمد؟ / Cancel approved request?')) void actOnPurchaseRequest(pr, 'cancel'); }}>إلغاء / Cancel</Button>}
                {pr.status === 'submitted' && <Button type="button" variant="outline" onClick={() => void (async () => {
                  const reason = window.prompt('سبب سحب الطلب / Withdraw reason') ?? '';
                  if (!reason) return;
                  try { await api.withdrawPurchaseRequest(pr.id, selectedEntityId, reason); setNotice('تم سحب الطلب. / Withdrawn.'); await refresh(); }
                  catch (err) { setError(isHttpError(err) ? `تعذر السحب (${err.status}): ${err.message}` : 'تعذر السحب.'); }
                })()}>سحب الطلب / Withdraw</Button>}
              </div>
            </div>)}</div>
          </CardContent></Card>
          <Card><CardHeader><CardTitle>طلب شراء جديد · New purchase request</CardTitle></CardHeader><CardContent>
            <form className="grid gap-3" onSubmit={submitPurchaseRequest}>
              <Input aria-label="الوصف / Description" required placeholder="الوصف / Description" value={prForm.description} onChange={e => setPrForm({ ...prForm, description: e.target.value })} />
              <Input aria-label="المبلغ / Amount" required type="number" min="0.01" step="0.01" placeholder="المبلغ / Amount" value={prForm.amount} onChange={e => setPrForm({ ...prForm, amount: e.target.value })} />
              <Input aria-label="العملة / Currency" required maxLength={3} placeholder="العملة / Currency" value={prForm.currency} onChange={e => setPrForm({ ...prForm, currency: e.target.value.toUpperCase() })} />
              <Input aria-label="مركز التكلفة (UUID، اختياري)" placeholder="مركز التكلفة (UUID، اختياري)" value={prForm.costCenterId} onChange={e => setPrForm({ ...prForm, costCenterId: e.target.value })} />
              <Input aria-label="المشروع (UUID، اختياري)" placeholder="المشروع (UUID، اختياري)" value={prForm.projectId} onChange={e => setPrForm({ ...prForm, projectId: e.target.value })} />
              <Input aria-label="المورد (UUID، اختياري)" placeholder="المورد (UUID، اختياري)" value={prForm.supplierPartyId} onChange={e => setPrForm({ ...prForm, supplierPartyId: e.target.value })} />
              <Input type="date" aria-label="تاريخ" value={prForm.requiredDate} onChange={e => setPrForm({ ...prForm, requiredDate: e.target.value })} />
              <Button type="submit" disabled={!selectedEntityId}><Plus />إنشاء مسودة</Button>
            </form>
          </CardContent></Card>
        </section>
        <section className="grid gap-5 lg:grid-cols-2">
                    <Card id="section-tasks"><CardHeader><CardTitle>المهام · Tasks</CardTitle></CardHeader><CardContent>
            <div className="mb-3 flex flex-wrap gap-2">
              <Button type="button" variant={taskTab === 'mine' ? 'default' : 'outline'} onClick={() => setTaskTab('mine')}>مهامي / My tasks</Button>
              <Button type="button" variant={taskTab === 'all' ? 'default' : 'outline'} onClick={() => setTaskTab('all')}>كل المهام / All tasks</Button>
              <select aria-label="فلتر حالة المهمة" className="h-10 rounded-md border bg-background px-3 text-sm" value={taskStatusFilter} onChange={e => setTaskStatusFilter(e.target.value)}>
                <option value="">كل الحالات</option>{['todo', 'in_progress', 'blocked', 'done', 'cancelled'].map(s => <option key={s} value={s}>{s}</option>)}
              </select>
              <select aria-label="فلتر أولوية المهمة" className="h-10 rounded-md border bg-background px-3 text-sm" value={taskPriorityFilter} onChange={e => setTaskPriorityFilter(e.target.value)}>
                <option value="">كل الأولويات</option>{['low', 'normal', 'high', 'critical'].map(s => <option key={s} value={s}>{s}</option>)}
              </select>
              <select aria-label="فلتر مشروع المهمة" className="h-10 rounded-md border bg-background px-3 text-sm" value={taskProjectFilter} onChange={e => setTaskProjectFilter(e.target.value)}>
                <option value="">كل المشاريع</option>{projects.map(pr => <option key={pr.id} value={pr.id}>{pr.nameAr}</option>)}
              </select>
            </div>
            {(() => { const rows = (taskTab === 'mine' ? myTasks : tasks)
              .filter(task => !taskStatusFilter || task.status === taskStatusFilter)
              .filter(task => !taskPriorityFilter || task.priority === taskPriorityFilter)
              .filter(task => !taskProjectFilter || task.projectId === taskProjectFilter);
              return rows.length === 0
                ? <p className="text-sm text-muted-foreground">لا توجد مهام مطابقة. / No matching tasks.</p>
                : <div className="grid gap-2">{rows.map(task => { const overdue = task.dueAt && new Date(task.dueAt) < new Date() && task.status !== 'done' && task.status !== 'cancelled';
                    return <div key={task.id} className={`rounded-lg border p-3 text-sm ${overdue ? 'border-red-400 bg-red-50 dark:bg-red-950' : ''}`}>
                      <button type="button" className="font-bold" onClick={() => void chooseTask(task)}>{task.titleAr} · {task.titleEn}</button>
                      <div>{task.assigneeId} · {task.priority} · <Badge>{task.status}</Badge>{task.dueAt ? ` · ${task.dueAt.slice(0, 10)}` : ''}{overdue ? ' · متأخرة / Overdue' : ''}</div>
                      <div className="mt-2 flex flex-wrap gap-1">{['todo', 'in_progress', 'blocked', 'done', 'cancelled'].filter(s => s !== task.status).map(s =>
                        <Button key={s} type="button" variant="outline" onClick={() => void changeTaskStatus(task, s)}>{s}</Button>)}</div>
                    </div>; })}</div>; })()}
            {selectedTask && <div className="mt-4 grid gap-2">
              <h3 className="font-bold">تعليقات: {selectedTask.titleAr}</h3>
              {taskComments.length === 0 ? <p className="text-sm text-muted-foreground">لا تعليقات بعد. / No comments yet.</p>
                : taskComments.map(c => <div key={c.id} className="rounded-lg border p-3 text-sm">{c.body} · {c.createdBy} · {c.createdAt.slice(0, 16).replace('T', ' ')}</div>)}
              <form className="flex gap-2" onSubmit={submitComment}>
                <Input aria-label="تعليق جديد" placeholder="تعليق جديد / New comment" value={commentBody} onChange={e => setCommentBody(e.target.value)} />
                <Button type="submit">إضافة / Add</Button>
              </form>
            </div>}
          </CardContent></Card>
          <Card id="section-notifications"><CardHeader><CardTitle>الإشعارات · Notifications</CardTitle></CardHeader><CardContent>
            <div className="mb-3 flex flex-wrap gap-2">
              <Button type="button" variant={notifUnreadOnly ? 'default' : 'outline'} onClick={() => void loadNotifications(true)}>غير مقروء / Unread</Button>
              <Button type="button" variant={!notifUnreadOnly ? 'default' : 'outline'} onClick={() => void loadNotifications(false)}>الكل / All</Button>
              <Button type="button" variant="outline" onClick={() => void markAllNotificationsRead()}>تعليم الكل كمقروء / Mark all read</Button>
            </div>
            {(allNotifications.length ? allNotifications : notifications).length === 0
              ? <p className="text-sm text-muted-foreground">لا توجد إشعارات. / No notifications.</p>
              : <div className="grid gap-2">{(allNotifications.length ? allNotifications : notifications).map(note =>
                  <button key={note.id} type="button" className="rounded-lg border p-3 text-right text-sm" onClick={() => void openNotification(note)}>
                    <strong>{note.title}</strong><div>{note.body}</div>{note.readAt ? <Badge>مقروء</Badge> : <Badge>غير مقروء</Badge>}
                  </button>)}</div>}
          </CardContent></Card>
<Card id="section-approvals"><CardHeader><CardTitle>الموافقات والمهام · Approvals inbox</CardTitle></CardHeader><CardContent>
            {inboxError && <p className="text-sm text-muted-foreground">{inboxError}</p>}
            {!inboxError && inbox.length === 0 && <p className="text-sm text-muted-foreground">لا توجد موافقات معلقة. / No pending approvals.</p>}
            <div className="grid gap-2">{inbox.map(item => {
              const ageDays = Math.max(0, Math.floor((Date.now() - new Date(item.createdAt).getTime()) / 86400000));
              return <div key={item.id} className="grid gap-2 rounded-lg border p-3 text-sm">
                <span>{item.documentType} · {item.stepNameAr} · الطالب {item.startedBy}</span>
                <span>{item.amount != null ? `${item.amount} ${item.currency ?? ''}` : 'من غير مبلغ'} · منذ {ageDays} يوم</span>
                <Input aria-label="سبب الرفض (إلزامي عند الرفض) / Rejection reason" placeholder="سبب الرفض (إلزامي عند الرفض) / Rejection reason" value={decisionReason[item.id] ?? ''} onChange={e => setDecisionReason({ ...decisionReason, [item.id]: e.target.value })} />
                <div className="flex gap-2">
                  <Button type="button" onClick={() => void decide(item, 'approve')}>{confirming?.id === item.id && confirming.action === 'approve' ? 'تأكيد الموافقة؟' : 'موافقة'}</Button>
                  <Button type="button" variant="outline" onClick={() => void decide(item, 'reject')}>{confirming?.id === item.id && confirming.action === 'reject' ? 'تأكيد الرفض؟' : 'رفض'}</Button>
                </div>
              </div>;
            })}</div>
          </CardContent></Card>
          <Card><CardHeader><CardTitle>مهامي · My tasks</CardTitle></CardHeader><CardContent>
            {myTasks.length === 0 && <p className="text-sm text-muted-foreground">لا توجد مهام مسندة إليك. / No tasks assigned to you.</p>}
            <div className="grid gap-2">{myTasks.map(task => <div key={task.id} className="flex items-center justify-between rounded-lg border p-3 text-sm">
              <span>{task.titleAr} <Badge>{task.status}</Badge></span>
              {(task.status === 'todo' || task.status === 'in_progress') && <Button type="button" variant="outline" onClick={() => void advanceTask(task).then(loadInbox)}>{task.status === 'todo' ? 'بدء' : 'إنهاء'}</Button>}
            </div>)}</div>
          </CardContent></Card>
        </section>
        <section className="grid gap-5 lg:grid-cols-2">
          <Card><CardHeader><CardTitle>مهام سير العمل</CardTitle></CardHeader><CardContent>
            <form className="grid gap-3" onSubmit={submitTask}>
              <Input aria-label="عنوان المهمة بالعربية" required placeholder="عنوان المهمة بالعربية" value={taskForm.titleAr} onChange={e=>setTaskForm({...taskForm,titleAr:e.target.value})} />
              <Input aria-label="Task title in English" required placeholder="Task title in English" value={taskForm.titleEn} onChange={e=>setTaskForm({...taskForm,titleEn:e.target.value})} />
              <Input aria-label="المسؤول" required placeholder="المسؤول" value={taskForm.assigneeId} onChange={e=>setTaskForm({...taskForm,assigneeId:e.target.value})} />
              <select aria-label="أولوية المهمة" className="h-10 rounded-md border bg-background px-3 text-sm" value={taskForm.priority} onChange={e=>setTaskForm({...taskForm,priority:e.target.value})}>
                <option value="low">منخفضة</option><option value="normal">عادية</option><option value="high">عالية</option><option value="critical">حرجة</option>
              </select>
              <Input aria-label="تاريخ استحقاق المهمة" type="date" value={taskForm.dueAt} onChange={e=>setTaskForm({...taskForm,dueAt:e.target.value})} />
              <select aria-label="مشروع المهمة" className="h-10 rounded-md border bg-background px-3 text-sm" value={taskForm.projectId} onChange={e=>setTaskForm({...taskForm,projectId:e.target.value})}>
                <option value="">المشروع المختار / Selected project</option>{projects.map(pr=><option key={pr.id} value={pr.id}>{pr.nameAr}</option>)}
              </select>
              <select aria-label="موقع المهمة" className="h-10 rounded-md border bg-background px-3 text-sm" value={taskForm.siteId} onChange={e=>setTaskForm({...taskForm,siteId:e.target.value})}>
                <option value="">بدون موقع / No site</option>{sites.map(s=><option key={s.id} value={s.id}>{s.nameAr}</option>)}
              </select>
              <Button type="submit" disabled={!selectedEntityId}><Plus />إنشاء مهمة</Button>
            </form>
            <div className="mt-4 grid gap-2">{tasks.map(task=><div key={task.id} className="flex items-center justify-between rounded-lg border p-3 text-sm">
              <span>{task.titleAr} · {task.assigneeId} <Badge>{task.status}</Badge></span>
              {(task.status==='todo'||task.status==='in_progress') && <Button type="button" variant="outline" onClick={()=>void advanceTask(task)}>{task.status==='todo'?'بدء':'إنهاء'}</Button>}
            </div>)}</div>
          </CardContent></Card>
          <Card><CardHeader><CardTitle>الإشعارات غير المقروءة ({notifications.length})</CardTitle></CardHeader><CardContent>
            <div className="grid gap-2">{notifications.length===0 && <p className="text-sm text-muted-foreground">لا توجد إشعارات غير مقروءة. / No unread notifications.</p>}{notifications.map(note=><button key={note.id} type="button" className="rounded-lg border p-3 text-right text-sm" onClick={()=>void openNotification(note)}><strong>{note.title}</strong><div>{note.body}</div></button>)}</div>
          </CardContent></Card>
        </section>
        <section className="grid gap-5 lg:grid-cols-2">
          <Card><CardHeader><CardTitle>البحث الشامل</CardTitle></CardHeader><CardContent>
            <form className="flex gap-2" onSubmit={submitSearch}>
              <Input aria-label="ابحث بالكود أو الاسم" required minLength={2} placeholder="ابحث بالكود أو الاسم" value={searchQuery} onChange={e=>setSearchQuery(e.target.value)} />
              <Button type="submit" disabled={!selectedEntityId}>بحث</Button>
            </form>
            {searchDone && searchResults.length === 0 && <p className="mt-4 text-sm text-muted-foreground">لا نتائج. / No results.</p>}
            <div className="mt-4 grid gap-2">{searchResults.map(result => {
              const target = ({ project: 'section-projects', party: 'section-supplier-statement', document: 'section-documents', task: 'section-tasks' } as Record<string, string>)[result.type];
              return <button key={`${result.type}-${result.id}`} type="button" className="rounded-lg border p-3 text-right text-sm"
                onClick={() => { if (target) document.getElementById(target)?.scrollIntoView({ behavior: 'smooth' }); }}>
                <Badge>{result.type}</Badge> {result.code ?? ''} {result.titleAr} {(result as { status?: string }).status ?? ''}</button>; })}</div>
          </CardContent></Card>
          <Card id="section-activity"><CardHeader><CardTitle>سجل النشاط · Activity log</CardTitle></CardHeader><CardContent>
            <div className="mb-3 flex flex-wrap gap-2">
              <Input aria-label="فلتر نوع الكيان" placeholder="نوع الكيان / Entity type" value={activityFilters.entityType} onChange={e => setActivityFilters({ ...activityFilters, entityType: e.target.value })} />
              <Input aria-label="فلتر الحدث" placeholder="الحدث / Action" value={activityFilters.action} onChange={e => setActivityFilters({ ...activityFilters, action: e.target.value })} />
              <Input aria-label="فلتر المستخدم" placeholder="المستخدم / Actor" value={activityFilters.actorId} onChange={e => setActivityFilters({ ...activityFilters, actorId: e.target.value })} />
              <Input aria-label="النشاط من تاريخ" type="date" value={activityFilters.from} onChange={e => setActivityFilters({ ...activityFilters, from: e.target.value })} />
              <Input aria-label="النشاط إلى تاريخ" type="date" value={activityFilters.to} onChange={e => setActivityFilters({ ...activityFilters, to: e.target.value })} />
              <Button type="button" onClick={() => void loadActivity(0)}>تطبيق الفلتر / Filter</Button>
              <Button type="button" variant="outline" onClick={() => void exportActivityCsv()}>تصدير CSV / Export CSV</Button>
            </div>
            {(activityRows ?? auditEvents).length === 0
              ? <p className="text-sm text-muted-foreground">لا أحداث مطابقة. / No matching events.</p>
              : <div className="grid max-h-80 gap-2 overflow-auto">{(activityRows ?? auditEvents).slice(0, 20).map(event => <div key={event.id} className="rounded-lg border p-3 text-sm">
                  {event.action} · {event.entityType} · {event.actorId}</div>)}</div>}
            <div className="mt-3 flex gap-2">
              <Button type="button" variant="outline" disabled={activityPage === 0} onClick={() => void loadActivity(activityPage - 1)}>السابق / Previous</Button>
              <Button type="button" variant="outline" onClick={() => void loadActivity(activityPage + 1)}>التالي / Next</Button>
            </div>
          </CardContent></Card>
        </section>
        <Card><CardHeader><CardTitle>الموظفون</CardTitle></CardHeader><CardContent>
          <form className="grid gap-3 md:grid-cols-2" onSubmit={submitEmployee}>
            <Input aria-label="الكود" required placeholder="الكود" value={employeeForm.code} onChange={e=>setEmployeeForm({...employeeForm,code:e.target.value})} />
            <Input aria-label="الاسم بالعربية" required placeholder="الاسم بالعربية" value={employeeForm.nameAr} onChange={e=>setEmployeeForm({...employeeForm,nameAr:e.target.value})} />
            <Input aria-label="Name in English" required placeholder="Name in English" value={employeeForm.nameEn} onChange={e=>setEmployeeForm({...employeeForm,nameEn:e.target.value})} />
            <Input aria-label="المسمى الوظيفي" placeholder="المسمى الوظيفي" value={employeeForm.jobTitle} onChange={e=>setEmployeeForm({...employeeForm,jobTitle:e.target.value})} />
            <Input aria-label="البريد الإلكتروني" type="email" placeholder="البريد الإلكتروني" value={employeeForm.email} onChange={e=>setEmployeeForm({...employeeForm,email:e.target.value})} />
            <Button type="submit" disabled={!selectedEntityId}><Plus />إنشاء موظف</Button>
          </form>
          <div className="mt-4 grid gap-2">{employees.map(employee=><div key={employee.id} className="rounded-lg border p-3 text-sm">
            {employee.code} · {employee.nameAr} {employee.jobTitle && <Badge>{employee.jobTitle}</Badge>}</div>)}</div>
        </CardContent></Card>
                        <Card id="section-account-security"><CardHeader><CardTitle>حسابي والأمان · My account & security</CardTitle></CardHeader><CardContent>
          <div className="grid gap-4">
            <form className="grid gap-2" onSubmit={submitChangePassword}>
              <strong>تغيير كلمة السر / Change password</strong>
              <Input aria-label="كلمة السر الحالية" required type="password" placeholder="كلمة السر الحالية / Current password" value={passwordForm.current} onChange={e => setPasswordForm({ ...passwordForm, current: e.target.value })} />
              <Input aria-label="كلمة السر الجديدة" required type="password" minLength={12} placeholder="كلمة السر الجديدة / New password" value={passwordForm.next} onChange={e => setPasswordForm({ ...passwordForm, next: e.target.value })} />
              <Input aria-label="تأكيد كلمة السر الجديدة" required type="password" minLength={12} placeholder="تأكيد الجديدة / Confirm new password" value={passwordForm.confirm} onChange={e => setPasswordForm({ ...passwordForm, confirm: e.target.value })} />
              <Button type="submit">تغيير كلمة السر / Change password</Button>
            </form>
            <div className="grid gap-2">
              <strong>التحقق بخطوتين / Two-factor authentication</strong>
              {recoveryCodes.length > 0 && <div className="grid gap-2 rounded-lg border border-amber-300 p-3 text-sm">
                <strong>أكواد الاسترداد — تظهر مرة واحدة، احفظها في مكان آمن. / Recovery codes — shown once, save them.</strong>
                <div className="grid grid-cols-2 gap-1">{recoveryCodes.map(code => <code key={code} dir="ltr">{code}</code>)}</div>
                <div className="flex gap-2">
                  <Button type="button" variant="outline" onClick={() => void navigator.clipboard.writeText(recoveryCodes.join('\n'))}>نسخ / Copy</Button>
                  <Button type="button" onClick={() => setRecoveryCodes([])}>حفظتها / Saved</Button>
                </div>
              </div>}
              {session?.user?.totpEnabled && !totpSecret
                ? <div className="grid gap-2">
                    <p className="text-sm text-muted-foreground">مفعّل على حسابك. / Enabled on your account.</p>
                    <Input aria-label="كلمة السر الحالية لإعادة التفعيل" type="password" placeholder="كلمة السر الحالية لإعادة التفعيل / Current password to re-enrol" value={reenrollPassword} onChange={e => setReenrollPassword(e.target.value)} />
                    <Button type="button" variant="outline" onClick={() => void startTotpEnroll()}>إعادة التفعيل / Re-enrol</Button>
                  </div>
                : <div className="grid gap-2">
                    {!session?.user?.totpEnabled && <p className="text-sm text-muted-foreground">غير مفعّل. / Not enabled.</p>}
                    {!totpSecret && <Button type="button" onClick={() => void startTotpEnroll()}>بدء التفعيل / Start enrolment</Button>}
                    {totpSecret && <div className="grid gap-2 text-sm">
                      <span>ضيف السر ده في تطبيق المصادقة: <code dir="ltr">{totpSecret.secret}</code></span>
                      <span dir="ltr" className="break-all">{totpSecret.otpauthUrl}</span>
                      <form className="grid gap-2" onSubmit={submitTotpVerify}>
                        <Input aria-label="كود التحقق" required inputMode="numeric" pattern="[0-9]{6}" placeholder="كود ٦ أرقام / 6-digit code" value={totpCode} onChange={e => setTotpCode(e.target.value)} />
                        <Button type="submit">تأكيد التفعيل / Verify</Button>
                      </form>
                    </div>}
                  </div>}
            </div>
            <div className="grid gap-2">
              <strong>الجلسات النشطة / Active sessions</strong>
              <div className="flex flex-wrap gap-2">
                <Button type="button" variant="outline" onClick={() => void loadMySessions()}>عرض الجلسات / Load sessions</Button>
                <Button type="button" variant="outline" onClick={() => void revokeOtherSessions()}>إلغاء كل الجلسات التانية / Revoke all other sessions</Button>
              </div>
              {mySessions !== null && mySessions.length === 0 && <p className="text-sm text-muted-foreground">لا جلسات ظاهرة. / No sessions shown.</p>}
              {mySessions?.map(s => <div key={s.id} className="flex flex-wrap items-center gap-2 rounded-lg border p-3 text-sm">
                <span>{s.deviceName ?? s.deviceId} · {s.createdAt?.slice(0, 10)} · {s.scope}{s.current ? ' · الحالية / Current' : ''}</span>
                {!s.current && <Button type="button" variant="outline" onClick={() => void revokeMySession(s.id)}>إلغاء / Revoke</Button>}
              </div>)}
            </div>
          </div>
        </CardContent></Card>
<Card id="section-users-access"><CardHeader><CardTitle>المستخدمون والوصول · Users & access</CardTitle></CardHeader><CardContent>
          {selfApproval !== null && <div className="mb-4 grid gap-2 rounded-lg border border-amber-300 p-3 text-sm">
            <span>الاعتماد الذاتي / Self-approval: {selfApproval ? 'مفعّل / On' : 'مقفول / Off'}</span>
            <span className="text-muted-foreground">ده بيسمح لنفس الشخص يعتمد طلبه، وهيتسجل في سجل النشاط كاعتماد ذاتي.</span>
            <Button type="button" variant="outline" onClick={() => void (async () => { try { setSelfApproval((await api.setSelfApproval(selectedEntityId, !selfApproval)).allowSelfApproval); } catch (err) { setError(isHttpError(err) ? `تعذر تغيير الإعداد (${err.status}): ${err.message}` : 'تعذر تغيير الإعداد.'); } })()}>{selfApproval ? 'إطفاء / Turn off' : 'تشغيل / Turn on'}</Button>
          </div>}
          {authUsers === null
            ? <p role="alert" className="text-sm text-red-700">القسم ده لمن عنده صلاحية إدارة الأدوار بس. / This section needs the roles.manage permission.</p>
            : <div className="grid gap-4">
              {authUsers.length === 0
                ? <p className="text-sm text-muted-foreground">لا توجد حسابات دخول بعد. / No login accounts yet.</p>
                : <div className="grid gap-2">{authUsers.map(u => <div key={u.id} className="rounded-lg border p-3 text-sm">
                    <span>{u.email} · {u.actorId} · TOTP {u.totpEnabled ? 'مفعّل / Enabled' : 'غير مفعّل / Disabled'} · {u.status} · {u.createdAt.slice(0, 10)}</span>
                  </div>)}</div>}
              <form className="grid gap-2" onSubmit={submitAuthUser}>
                <p className="text-sm text-muted-foreground">سياسة كلمة السر: 12 حرف على الأقل، حرف كبير وصغير ورقم. / Password policy: at least 12 characters with upper, lower, and a digit.</p>
                <Input aria-label="بريد حساب الدخول" required type="email" placeholder="البريد / Email" value={userForm.email} onChange={e => setUserForm({ ...userForm, email: e.target.value })} />
                <Input aria-label="Actor ID لحساب الدخول" required placeholder="Actor ID" value={userForm.actorId} onChange={e => setUserForm({ ...userForm, actorId: e.target.value })} />
                <Input aria-label="كلمة السر الأولية" required type="password" minLength={12} placeholder="كلمة سر أولية / Initial password" value={userForm.password} onChange={e => setUserForm({ ...userForm, password: e.target.value })} />
                <Button type="submit">إنشاء حساب دخول / Create login account</Button>
              </form>
              <form className="grid gap-2" onSubmit={submitAssignment}>
                <select aria-label="حساب الربط بالدور" required className="h-10 rounded-md border bg-background px-3 text-sm" value={assignForm.actorId} onChange={e => setAssignForm({ ...assignForm, actorId: e.target.value })}>
                  <option value="">اختر حسابًا / Account</option>{authUsers.map(u => <option key={u.id} value={u.actorId}>{u.email} ({u.actorId})</option>)}
                </select>
                <select aria-label="دور الربط" required className="h-10 rounded-md border bg-background px-3 text-sm" value={assignForm.roleId} onChange={e => setAssignForm({ ...assignForm, roleId: e.target.value })}>
                  <option value="">اختر دورًا / Role</option>{roles.map(role => <option key={role.id} value={role.id}>{role.nameAr} ({role.code})</option>)}
                </select>
                <Button type="submit">ربط بالدور / Assign role</Button>
              </form>
              <div className="grid gap-2">
                {roleAssignments.length === 0 && <p className="text-sm text-muted-foreground">لا إسنادات أدوار. / No role assignments.</p>}
                {roleAssignments.map(a => <div key={a.id} className="flex flex-wrap items-center gap-2 rounded-lg border p-3 text-sm">
                  <span>{a.actorId} · {roles.find(r => r.id === a.roleId)?.nameAr ?? a.roleId.slice(0, 8)} <Badge>{a.status}</Badge></span>
                  {a.status === 'active' && <Button type="button" variant="outline" onClick={() => void archiveAssignment(a.id)}>أرشفة / Archive</Button>}
                </div>)}
              </div>
            </div>}
        </CardContent></Card>
<Card><CardHeader><CardTitle>الأدوار والصلاحيات</CardTitle></CardHeader><CardContent>
          <form className="grid gap-3 md:grid-cols-2" onSubmit={submitRole}>
            <Input aria-label="الكود" required placeholder="الكود" value={roleForm.code} onChange={e=>setRoleForm({...roleForm,code:e.target.value})} />
            <Input aria-label="اسم الدور بالعربية" required placeholder="اسم الدور بالعربية" value={roleForm.nameAr} onChange={e=>setRoleForm({...roleForm,nameAr:e.target.value})} />
            <Input aria-label="Role name in English" required placeholder="Role name in English" value={roleForm.nameEn} onChange={e=>setRoleForm({...roleForm,nameEn:e.target.value})} />
            <fieldset className="md:col-span-2 grid gap-1 sm:grid-cols-2">
              <legend className="mb-1 text-sm text-muted-foreground">الصلاحيات</legend>
              {permissionCatalog.map(permission=><label key={permission.key} className="flex items-center gap-2 text-sm">
                <input type="checkbox" checked={roleForm.permissions.includes(permission.key)} onChange={e=>setRoleForm({...roleForm,permissions:e.target.checked?[...roleForm.permissions,permission.key]:roleForm.permissions.filter(key=>key!==permission.key)})} />
                <span>{permission.label}</span>
                <code className="text-xs text-muted-foreground">{permission.key}</code>
              </label>)}
            </fieldset>
            <Button type="submit" disabled={!selectedEntityId}><Plus />إنشاء دور</Button>
          </form>
          <div className="mt-4 grid gap-2">{roles.map(role=><div key={role.id} className="rounded-lg border p-3 text-sm">
            {role.code} · {role.nameAr} · {role.permissions.join(', ')}</div>)}</div>
          <div className="mt-4 text-sm text-muted-foreground">إسنادات نشطة/مؤرشفة: {roleAssignments.length}</div>
        </CardContent></Card>
        <Card><CardHeader><CardTitle>ملفات المستخدمين</CardTitle></CardHeader><CardContent>
          <form className="grid gap-3 md:grid-cols-2" onSubmit={submitProfile}>
            <Input aria-label="Actor ID" required placeholder="Actor ID" value={profileForm.actorId} onChange={e=>setProfileForm({...profileForm,actorId:e.target.value})} />
            <Input aria-label="الاسم بالعربية" required placeholder="الاسم بالعربية" value={profileForm.displayNameAr} onChange={e=>setProfileForm({...profileForm,displayNameAr:e.target.value})} />
            <Input aria-label="Name in English" required placeholder="Name in English" value={profileForm.displayNameEn} onChange={e=>setProfileForm({...profileForm,displayNameEn:e.target.value})} />
            <Input aria-label="البريد الإلكتروني" type="email" placeholder="البريد الإلكتروني" value={profileForm.email} onChange={e=>setProfileForm({...profileForm,email:e.target.value})} />
            <Button type="submit" disabled={!selectedEntityId}><Plus />إنشاء ملف مستخدم</Button>
          </form>
          <div className="mt-4 grid gap-2">{userProfiles.map(profile=><div key={profile.id} className="rounded-lg border p-3 text-sm">
            {profile.actorId} · {profile.displayNameAr}</div>)}</div>
        </CardContent></Card>
        <Card><CardHeader><CardTitle>مراكز التكلفة</CardTitle></CardHeader><CardContent>
          <form className="grid gap-3 md:grid-cols-2" onSubmit={submitCostCenter}>
            <Input aria-label="الكود" required placeholder="الكود" value={costCenterForm.code} onChange={e=>setCostCenterForm({...costCenterForm,code:e.target.value})} />
            <Input aria-label="الاسم بالعربية" required placeholder="الاسم بالعربية" value={costCenterForm.nameAr} onChange={e=>setCostCenterForm({...costCenterForm,nameAr:e.target.value})} />
            <Input aria-label="Name in English" required placeholder="Name in English" value={costCenterForm.nameEn} onChange={e=>setCostCenterForm({...costCenterForm,nameEn:e.target.value})} />
            <Button type="submit" disabled={!selectedEntityId}><Plus />إنشاء مركز تكلفة</Button>
          </form>
          <div className="mt-4 grid gap-2">{costCenters.map(center=><div key={center.id} className="rounded-lg border p-3 text-sm">
            {center.code} · {center.nameAr}</div>)}</div>
        </CardContent></Card>
        <Card><CardHeader><CardTitle>قواعد الترقيم</CardTitle></CardHeader><CardContent>
          <form className="grid gap-3 md:grid-cols-2" onSubmit={submitNumbering}>
            <Input aria-label="نوع المستند" required placeholder="نوع المستند" value={numberingForm.documentType} onChange={e=>setNumberingForm({...numberingForm,documentType:e.target.value})} />
            <Input aria-label="البادئة" required placeholder="البادئة" value={numberingForm.prefix} onChange={e=>setNumberingForm({...numberingForm,prefix:e.target.value})} />
            <Button type="submit" disabled={!selectedEntityId}><Plus />إنشاء قاعدة ترقيم</Button>
          </form>
          <div className="mt-4 grid gap-2">{numberingRules.map(rule=><div key={rule.id} className="rounded-lg border p-3 text-sm">
            {rule.documentType} · {rule.prefix} · التالي {rule.nextValue}</div>)}</div>
        </CardContent></Card>
      {printDoc && <div className="print-overlay fixed inset-0 z-50 overflow-auto bg-black/40 p-4">
        <div className="print-sheet mx-auto max-w-3xl rounded-lg bg-white p-8 text-black" dir="rtl">
          <div className="mb-6 border-b pb-4">
            <h2 className="text-xl font-bold">{entities.find(e => e.id === selectedEntityId)?.nameAr ?? 'الشركة'}</h2>
            <p className="text-sm">{branches[0]?.nameAr ?? ''}</p>
          </div>
          <h3 className="mb-4 text-lg font-bold">{printDoc.title}</h3>
          <div className="grid gap-1 text-sm">
            <span>{printDoc.numberLabel ?? 'رقم المستند'}: {printDoc.number}</span>{printDoc.supplierInvoiceNumber && <span>رقم فاتورة المورد: {printDoc.supplierInvoiceNumber}</span>}
            <span>التاريخ: {printDoc.date}</span>
            <span>المورد: {printDoc.supplier}</span>
            <span>الحالة: {printDoc.status}</span>
          </div>
          {(() => { const showReceived = (printDoc.lines ?? []).some(l => (l.receivedQuantity ?? 0) > 0);
            const receivedValue = (printDoc.lines ?? []).reduce((s, l) => s + (l.receivedQuantity ?? 0) * l.unitPrice, 0);
            const fullyReceived = showReceived && (printDoc.lines ?? []).every(l => (l.remainingQuantity ?? 0) === 0);
            return <><table className="mt-6 w-full border text-sm"><thead><tr className="border-b"><th className="p-2 text-right">الوصف</th><th className="p-2 text-right">المبلغ</th><th className="p-2 text-right">العملة</th>{showReceived && <><th className="p-2 text-right">المستلم / Received</th><th className="p-2 text-right">الباقي / Remaining</th></>}</tr></thead>
          <tbody>{printDoc.lines && printDoc.lines.length > 0
            ? printDoc.lines.map(line => <tr key={line.lineNo}><td className="p-2">{line.lineNo}. {line.description}</td><td className="p-2">{line.quantity} × {line.unitPrice}</td><td className="p-2">{line.lineTotal}</td>{showReceived && <><td className="p-2">{line.receivedQuantity ?? 0}</td><td className="p-2">{line.remainingQuantity ?? 0}</td></>}</tr>)
            : <tr><td className="p-2">{printDoc.description || printDoc.title}</td><td className="p-2">{printDoc.amount}</td><td className="p-2">{printDoc.currency}</td></tr>}</tbody></table>
          {showReceived && <p className="mt-2 text-sm">المستلم من الأمر: {receivedValue} من {printDoc.amount}{fullyReceived ? ' · مكتمل الاستلام / Fully received' : ''}</p>}
          <p className="mt-4 font-bold">الإجمالي: {printDoc.amount} {printDoc.currency}</p></>; })()}
          <div className="mt-12 flex justify-between text-sm"><span>التوقيع: ____________</span><span>الاعتماد: ____________</span></div>
          <div className="no-print mt-8 flex gap-2">
            <Button type="button" onClick={() => window.print()}>طباعة / Print</Button>
            <Button type="button" variant="outline" onClick={() => setPrintDoc(null)}>إغلاق / Close</Button>
          </div>
        </div>
      </div>}
      </main>
    </div>
  );
}
