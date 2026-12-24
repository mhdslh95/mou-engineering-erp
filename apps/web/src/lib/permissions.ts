import { PERMISSION_KEYS, type PermissionKey } from '@mou/contracts';

// One catalog for the whole UI: every permission the API can enforce, with the Arabic label
// shown to the user. Adding a key in @mou/contracts makes it selectable here with no other change.
export const permissionLabels: Record<PermissionKey, string> = {
  'projects.read': 'عرض المشروعات',
  'projects.write': 'إدارة المشروعات',
  'documents.read': 'عرض المستندات',
  'documents.write': 'إدارة المستندات',
  'tasks.read': 'عرض المهام',
  'tasks.write': 'إدارة المهام',
  'master_data.read': 'عرض البيانات الرئيسية',
  'master_data.write': 'إدارة البيانات الرئيسية',
  'employees.read': 'عرض الموظفين',
  'employees.write': 'إدارة الموظفين',
  'audit.read': 'مراجعة سجل التدقيق',
  'roles.manage': 'إدارة الأدوار والصلاحيات',
  'finance.request': 'طلب اعتماد مالي',
  'finance.approve': 'اعتماد مالي',
  'purchase.request': 'طلب شراء',
};

export const permissionCatalog = PERMISSION_KEYS.map(key => ({ key, label: permissionLabels[key] }));
