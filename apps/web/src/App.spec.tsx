import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import App from './App';
vi.mock('./lib/auth', () => ({
  getSession: () => ({ sessionId: 's1', scope: 'full', accessToken: 'a', refreshToken: 'r', user: { id: 'u1', legalEntityId: 'e1', actorId: 'manager-1', email: 'm@example.com', totpEnabled: true } }),
  onSessionChange: () => () => undefined,
}));
vi.mock('./lib/api', () => ({ isHttpError: () => false, configuredLegalEntityId: 'e1',
  authApi: { restore: vi.fn().mockResolvedValue(null), logout: vi.fn().mockResolvedValue(undefined), login: vi.fn(), enrollTotp: vi.fn(), verifyTotp: vi.fn() },
  api: {
  projectFinancials: vi.fn().mockResolvedValue({ restricted: false, currencies: [{ currency: 'EGP', approvedRequests: { count: 1, amount: 1000 }, issuedOrders: { count: 1, amount: 800 }, recordedPayments: { count: 1, amount: 300 }, remainingOnIssuedOrders: 500 }] }),
  projectDashboard: vi.fn().mockResolvedValue({ projectId: 'p1', code: 'PRJ-1', nameAr: 'مشروع اختبار', status: 'active', participants: { total: 1, byRole: { contractor: 1 } }, phases: { total: 1, byStatus: { active: 1, completed: 0, blocked: 0, planned: 0 }, parallelGroups: 0 }, sites: 2, tasks: { total: 3, open: 1 }, documentPolicy: vi.fn().mockResolvedValue({ maxSizeBytes: 10485760, allowedMimeTypes: ['application/pdf'], retentionDays: 365 }),
  documents: 4 }),
  projectPhases: vi.fn().mockResolvedValue([{ id: 'ph1', code: 'PH1', nameAr: 'الأساسات', nameEn: 'Foundations', sequence: 1, status: 'active', plannedStart: null, plannedEnd: null, actualStart: null, actualEnd: null, version: 1 }]),
  createProjectPhase: vi.fn().mockResolvedValue({}),
  updateProjectPhase: vi.fn().mockResolvedValue({}),
  projectParticipants: vi.fn().mockResolvedValue([{ id: 'pp1', partyId: 'party1', partyNameAr: 'مقاول عام', role: 'contractor', startsOn: null, endsOn: null, status: 'active', version: 1 }]),
  createProjectParticipant: vi.fn().mockResolvedValue({}),
  updateProjectParticipant: vi.fn().mockResolvedValue({}),
  supplierStatement: vi.fn().mockResolvedValue({ restricted: false, orders: [{ id: 'o1', documentNumber: 'PO-1', amount: 1000, currency: 'EGP', status: 'issued', date: '2026-12-25', receivedValue: 400 }], invoices: [], payments: [], totals: [{ currency: 'EGP', ordersTotal: 1000, invoicesTotal: 0, paymentsTotal: 0, receivedTotal: 400, balance: 0 }] }), supplierInvoices: vi.fn().mockResolvedValue([]),
  payments: vi.fn().mockResolvedValue([]),
  purchaseOrder: vi.fn().mockResolvedValue({ id: 'po-1', documentNumber: 'PO-001', supplierPartyId: 'party-1', currency: 'EGP', total: 1000, status: 'issued', createdAt: '2026-12-24T10:00:00Z', lines: [{ id: 'l1', lineNo: 1, description: 'أسمنت بورتلاندي', quantity: 10, unitPrice: 100, lineTotal: 1000, receivedQuantity: 4, remainingQuantity: 6 }] }), purchasesReport: vi.fn().mockResolvedValue({ from: '2026-12-01', to: '2026-12-31', orders: { count: 1, byCurrency: [{ currency: 'EGP', amount: 1000 }], rows: [{ number: 'PO-001', date: '2026-12-01', party: 'party-1', status: 'issued', amount: 1000, currency: 'EGP' }] }, invoices: { count: 0, byCurrency: [], rows: [] }, payments: { count: 0, byCurrency: [], rows: [] }, remaining: { byCurrency: [] } }), receipts: vi.fn().mockResolvedValue([{ id: 'r1', purchaseOrderId: 'po-1', documentNumber: 'GR-1', receivedOn: '2026-12-25', status: 'received' }]), cancelReceipt: vi.fn(), createReceipt: vi.fn().mockResolvedValue({ id: 'r1', documentNumber: 'GR-1', receivedOn: '2026-12-25', status: 'received', lines: [] }), purchaseOrders: vi.fn().mockResolvedValue([{ id: 'po-1', documentNumber: 'PO-001', supplierPartyId: 'party-1', currency: 'EGP', total: 1000, status: 'issued' }]),
  purchaseRequests: vi.fn().mockResolvedValue([{ id: 'pr1', legalEntityId: 'e1', documentNumber: null, requestedBy: 'manager-1', description: 'أسمنت', amount: 1000, currency: 'EGP', requiredDate: null, status: 'draft', workflowInstanceId: null, createdAt: new Date().toISOString() }]),
  createPurchaseRequest: vi.fn().mockResolvedValue({}),
  submitPurchaseRequest: vi.fn().mockResolvedValue({}),
  cancelPurchaseRequest: vi.fn().mockResolvedValue({}),
  documentShares: vi.fn().mockResolvedValue([]),
  documentLinks: vi.fn().mockResolvedValue([]),
  createDocumentShare: vi.fn().mockResolvedValue({}),
  createDocumentLink: vi.fn().mockResolvedValue({ token: 'tok' }),
  revokeDocumentShare: vi.fn().mockResolvedValue({}),
  revokeDocumentLink: vi.fn().mockResolvedValue({}),
  redeemDocumentLink: vi.fn().mockResolvedValue({ documentId: 'd1', titleAr: 'مستند', uses: 1, maxUses: 2 }),
  approvalsInbox: vi.fn().mockResolvedValue([{ id: 'i1', legalEntityId: 'e1', documentType: 'payment', amount: 500, currency: 'EGP', status: 'running', currentSequence: 1, startedBy: 'requester-1', createdAt: new Date().toISOString(), stepNameAr: 'اعتماد', stepNameEn: 'Approve' }]),
  myTasks: vi.fn().mockResolvedValue([]),
  decideApproval: vi.fn().mockResolvedValue({}),
  markNotificationRead: vi.fn().mockResolvedValue({}),
  projects: vi.fn().mockResolvedValue([{ id: 'p1', code: 'PRJ-1', nameAr: 'مشروع اختبار', nameEn: 'Test', legalEntityId: 'e1', branchId: null, status: 'active', currency: 'EGP', startDate: null, plannedEndDate: null, managerName: 'Manager', version: 1, createdAt: '', updatedAt: '' }]),
  legalEntities: vi.fn().mockResolvedValue([{ id: 'e1', code: 'DEMO', nameAr: 'شركة', nameEn: 'Demo', countryCode: 'EG', baseCurrency: 'EGP' }]), branches: vi.fn().mockResolvedValue([]),
  conflicts: vi.fn().mockResolvedValue([]), departments: vi.fn().mockResolvedValue([]), parties: vi.fn().mockResolvedValue([{ id: 'party-1', code: 'SUP1', partyType: 'company', nameAr: 'مورد تجريبي', nameEn: 'Test Supplier', roles: ['supplier'], taxId: null, status: 'active', version: 1 }]), countries: vi.fn().mockResolvedValue([]), currencies: vi.fn().mockResolvedValue([]), units: vi.fn().mockResolvedValue([]), exchangeRates: vi.fn().mockResolvedValue([]), catalogItems: vi.fn().mockResolvedValue([]), documents: vi.fn().mockResolvedValue([]), tasks: vi.fn().mockResolvedValue([]), notifications: vi.fn().mockResolvedValue([]), auditEvents: vi.fn().mockResolvedValue({ items: [], total: 0, limit: 30, offset: 0 }), employees: vi.fn().mockResolvedValue([]), selfApproval: vi.fn().mockResolvedValue({ id: 'e1', allowSelfApproval: false }), setSelfApproval: vi.fn().mockResolvedValue({ id: 'e1', allowSelfApproval: true }), authUsers: vi.fn().mockResolvedValue([{ id: 'u1', email: 'a@b.c', actorId: 'admin-1', totpEnabled: false, status: 'active', createdAt: '2026-12-24T00:00:00Z' }]),
  roles: vi.fn().mockResolvedValue([]), roleAssignments: vi.fn().mockResolvedValue([]), userProfiles: vi.fn().mockResolvedValue([]), costCenters: vi.fn().mockResolvedValue([]), numberingRules: vi.fn().mockResolvedValue([]), sites: vi.fn().mockResolvedValue([]),
} }));
describe('App', () => {
  it('renders the projects vertical in Arabic RTL UI', async () => {
    render(<App />);
    expect((await screen.findAllByText('مشروع اختبار'))[0]).toBeInTheDocument();
    expect(screen.getByText('مزامنة Offline')).toBeInTheDocument();
    expect((await screen.findAllByText(/payment/))[0]).toBeInTheDocument();
    expect(screen.getByText(/لا توجد مهام مسندة إليك/)).toBeInTheDocument();
    expect(screen.getByText(/Temporary links/)).toBeInTheDocument();
    expect(screen.getByText(/اختر مستندًا أولًا/)).toBeInTheDocument();
    expect(await screen.findByText(/أسمنت/)).toBeInTheDocument();
    expect(await screen.findByText(/الأساسات/)).toBeInTheDocument();
    expect(screen.getByText(/مقاول عام/)).toBeInTheDocument();
    expect(screen.getByLabelText('تبديل المظهر')).toBeInTheDocument();
    expect(screen.getByLabelText('الوصف / Description')).toBeInTheDocument();
    expect(screen.getByLabelText('حالة المرحلة')).toBeInTheDocument();
    expect(screen.getByLabelText('نوع الاستيراد')).toBeInTheDocument();
    expect(screen.getByText(/أهلًا/)).toBeInTheDocument();
    expect(screen.getByText(/موافقات مستنية قرارك/)).toBeInTheDocument();
    expect(screen.getByText(/آخر النشاط/)).toBeInTheDocument();
    expect(screen.getByText(/المهام · Tasks/)).toBeInTheDocument();
    expect(screen.getByText(/الإشعارات · Notifications/)).toBeInTheDocument();
    expect(screen.getByLabelText('فلتر حالة المهمة')).toBeInTheDocument();
    expect(screen.getByText(/أوامر الشراء · Purchase orders/)).toBeInTheDocument();
    expect(screen.getByText(/المدفوعات · Payments/)).toBeInTheDocument();
    expect(screen.getByText(/فواتير الموردين · Supplier invoices/)).toBeInTheDocument();
    expect(await screen.findByText(/سياسة المستندات · Document policy/)).toBeInTheDocument();
    expect(screen.getByText(/كشف حساب المورد · Supplier statement/)).toBeInTheDocument();
    expect(await screen.findByText(/المستخدمون والوصول · Users & access/)).toBeInTheDocument();
    expect(screen.getByText(/سجل النشاط · Activity log/)).toBeInTheDocument();
    expect(await screen.findByText(/الملخص المالي/)).toBeInTheDocument();
    expect(screen.getByText('معاينة / Preview')).toBeInTheDocument();
    expect(document.querySelector('main')).not.toBeNull();
    expect(document.querySelector('h1')).not.toBeNull();
    expect(screen.getByLabelText(/^اعتماد مالي/)).toBeInTheDocument();
    expect(screen.getByLabelText(/^طلب اعتماد مالي/)).toBeInTheDocument();
  });
});

describe('account security card', () => {
  it('shows the my account and security card', async () => {
    render(<App />);
    expect(await screen.findByText(/حسابي والأمان · My account & security/)).toBeInTheDocument();
    expect(screen.getByLabelText('كلمة السر الحالية')).toBeInTheDocument();
  });
});

describe('totp re-enrolment', () => {
  it('shows current-password field when TOTP is already enabled', async () => {
    render(<App />);
    expect(await screen.findByLabelText('كلمة السر الحالية لإعادة التفعيل')).toBeInTheDocument();
  });
});

describe('account sessions card', () => {
  it('shows the revoke-all-other-sessions button', async () => {
    render(<App />);
    expect(await screen.findByText(/إلغاء كل الجلسات التانية/)).toBeInTheDocument();
  });
});

describe('print documents', () => {
  it('opens the print sheet with document number and closes it', async () => {
    render(<App />);
    const buttons = await screen.findAllByText('طباعة / Print');
    fireEvent.click(buttons[0]);
    await waitFor(() => expect(document.querySelector('.print-sheet')).not.toBeNull());
    const sheet = document.querySelector('.print-sheet');
    expect(sheet?.textContent).toContain('PO-001');
    expect(sheet?.textContent).toContain('مورد تجريبي');
    fireEvent.click(screen.getByText('إغلاق / Close'));
    expect(document.querySelector('.print-sheet')).toBeNull();
  });
});

describe('purchase order lines editor', () => {
  it('adds a line and computes the lines total', async () => {
    render(<App />);
    fireEvent.click(await screen.findByText('إضافة بند / Add line'));
    fireEvent.change(screen.getByLabelText('وصف البند 1'), { target: { value: 'أسمنت' } });
    fireEvent.change(screen.getByLabelText('كمية البند 1'), { target: { value: '10' } });
    fireEvent.change(screen.getByLabelText('سعر البند 1'), { target: { value: '100' } });
    expect(await screen.findByText(/إجمالي البنود: 1000/)).toBeInTheDocument();
  });
});

describe('self-approval setting', () => {
  it('shows the toggle with its warning', async () => {
    render(<App />);
    expect(await screen.findByText(/الاعتماد الذاتي \/ Self-approval/)).toBeInTheDocument();
    expect(screen.getByText(/بيسمح لنفس الشخص يعتمد طلبه/)).toBeInTheDocument();
  });
});

describe('print sheet fetches order details', () => {
  it('shows line description, quantity and total after Print', async () => {
    render(<App />);
    const buttons = await screen.findAllByText('طباعة / Print');
    fireEvent.click(buttons[0]);
    expect(await screen.findByText(/أسمنت بورتلاندي/)).toBeInTheDocument();
    expect(screen.getByText(/10 × 100/)).toBeInTheDocument();
  });
});

describe('purchases report', () => {
  it('shows the report card with summary and export buttons', async () => {
    render(<App />);
    expect(await screen.findByText(/تقرير المشتريات/)).toBeInTheDocument();
    expect(await screen.findByText('تصدير CSV أوامر')).toBeInTheDocument();
    expect(await screen.findByText(/أوامر الشراء: 1/)).toBeInTheDocument();
    fireEvent.click(await screen.findByText('طباعة التقرير / Print report'));
    expect(document.querySelector('.print-sheet')).not.toBeNull();
  });
});

describe('goods receipt', () => {
  it('shows Receive on issued orders', async () => {
    render(<App />);
    expect(await screen.findByText('استلام / Receive')).toBeInTheDocument();
    expect(await screen.findByText(/مستلم · GR-1/)).toBeInTheDocument();
  });
});


describe('partial receipt UI', () => {
  it('opens quantity fields, sends partial lines, shows received value', async () => {
    const { api } = await import('./lib/api');
    (api.supplierInvoices as ReturnType<typeof vi.fn>).mockResolvedValueOnce([{ id: 'inv1', documentNumber: null, purchaseOrderId: 'po-1', supplierInvoiceNumber: 'INV-1', invoiceDate: '2026-12-25', dueDate: null, amount: 400, currency: 'EGP', status: 'draft', receivedValue: 400 }]);
    render(<App />);
    expect(await screen.findByText(/قيمة المستلم \/ Received value 400/)).toBeInTheDocument();
    fireEvent.click(await screen.findByText('استلام / Receive'));
    const qty = await screen.findByLabelText(/كمية استلام/);
    fireEvent.change(qty, { target: { value: '4' } });
    fireEvent.click(screen.getByText('تأكيد الاستلام / Confirm receipt'));
    await waitFor(() => expect(api.createReceipt).toHaveBeenCalledWith(expect.objectContaining({
      lines: [{ purchaseOrderLineId: 'l1', quantity: 4 }],
    })));
  });
});


describe('supplier statement received value', () => {
  it('shows received value per order and in totals', async () => {
    render(<App />);
    fireEvent.change(await screen.findByLabelText('مورد كشف الحساب'), { target: { value: 'party-1' } });
    fireEvent.click(screen.getByText('عرض الكشف / Show'));
    expect((await screen.findAllByText(/قيمة المستلم \/ Received value 400/)).length).toBeGreaterThan(0);
  });
});


describe('order line received display', () => {
  it('shows received/remaining and defaults quantity to remaining', async () => {
    render(<App />);
    fireEvent.click(await screen.findByText('استلام / Receive'));
    expect(await screen.findByText(/المستلم \/ Received 4/)).toBeInTheDocument();
    expect(screen.getByText(/الباقي \/ Remaining 6/)).toBeInTheDocument();
    expect((screen.getByLabelText(/كمية استلام/) as HTMLInputElement).value).toBe('6');
  });
});


describe('receipt form reset', () => {
  it('closes fields after successful receipt', async () => {
    render(<App />);
    fireEvent.click(await screen.findByText('استلام / Receive'));
    expect(await screen.findByLabelText(/كمية استلام/)).toBeInTheDocument();
    fireEvent.click(screen.getByText('تأكيد الاستلام / Confirm receipt'));
    await waitFor(() => expect(screen.queryByLabelText(/كمية استلام/)).toBeNull());
  });
  it('keeps fields open on server refusal', async () => {
    const { api } = await import('./lib/api');
    (api.createReceipt as ReturnType<typeof vi.fn>).mockRejectedValueOnce(new Error('exceeds ordered quantity'));
    render(<App />);
    fireEvent.click(await screen.findByText('استلام / Receive'));
    expect(await screen.findByLabelText(/كمية استلام/)).toBeInTheDocument();
    fireEvent.click(screen.getByText('تأكيد الاستلام / Confirm receipt'));
    expect(await screen.findByText(/تعذر الاستلام/)).toBeInTheDocument();
    expect(screen.getByLabelText(/كمية استلام/)).toBeInTheDocument();
  });
});


describe('print sheet received columns', () => {
  it('order print shows received columns', async () => {
    render(<App />);
    const buttons = await screen.findAllByText('طباعة / Print');
    fireEvent.click(buttons[buttons.length - 1]);
    expect(await screen.findByText(/المستلم من الأمر: 400 من 1000/)).toBeInTheDocument();
    expect(screen.getByText('المستلم / Received')).toBeInTheDocument();
  });
});
