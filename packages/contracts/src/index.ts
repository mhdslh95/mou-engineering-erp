export type ProjectStatus = 'planned' | 'active' | 'on_hold' | 'completed' | 'archived';
export type SiteStatus = 'planned' | 'active' | 'on_hold' | 'completed' | 'archived';
export type OfflineOperationType = 'project.create' | 'project.update' | 'site.create' | 'site.update';
export type OfflineOperationStatus = 'pending' | 'synced' | 'conflict' | 'failed' | 'duplicate';

export type OrganizationStatus = 'active' | 'archived';
export interface LegalEntity { id: string; code: string; nameAr: string; nameEn: string; countryCode: string; baseCurrency: string; status: OrganizationStatus; version: number; createdAt: string; updatedAt: string; }
export interface Branch { id: string; legalEntityId: string; code: string; nameAr: string; nameEn: string; status: OrganizationStatus; version: number; createdAt: string; updatedAt: string; }
export interface Department { id: string; legalEntityId: string; branchId: string | null; code: string; nameAr: string; nameEn: string; status: OrganizationStatus; version: number; createdAt: string; updatedAt: string; }
export interface CreateLegalEntityInput { id?: string; code: string; nameAr: string; nameEn: string; countryCode: string; baseCurrency: string; status?: OrganizationStatus; }
export interface UpdateLegalEntityInput extends Partial<Omit<CreateLegalEntityInput,'id'|'code'>> { expectedVersion: number; }
export interface CreateBranchInput { id?: string; legalEntityId: string; code: string; nameAr: string; nameEn: string; status?: OrganizationStatus; }
export interface UpdateBranchInput extends Partial<Omit<CreateBranchInput,'id'|'code'|'legalEntityId'>> { legalEntityId: string; expectedVersion: number; }
export interface CreateDepartmentInput { id?: string; legalEntityId: string; branchId?: string | null; code: string; nameAr: string; nameEn: string; status?: OrganizationStatus; }
export interface UpdateDepartmentInput extends Partial<Omit<CreateDepartmentInput,'id'|'code'|'legalEntityId'>> { legalEntityId: string; expectedVersion: number; }
export interface Project {
  id: string; code: string; nameAr: string; nameEn: string;
  legalEntityId: string; branchId: string | null; status: ProjectStatus;
  currency: string; startDate: string | null; plannedEndDate: string | null;
  managerName: string | null; version: number; createdAt: string; updatedAt: string;
}
export interface Site {
  id: string; projectId: string; legalEntityId: string; code: string; nameAr: string; nameEn: string;
  status: SiteStatus; address: string | null; latitude: number | null; longitude: number | null;
  version: number; createdAt: string; updatedAt: string;
}
export interface CreateProjectInput {
  id?: string; code: string; nameAr: string; nameEn: string; legalEntityId: string;
  branchId?: string | null; status?: ProjectStatus; currency: string;
  startDate?: string | null; plannedEndDate?: string | null; managerName?: string | null;
}
export interface UpdateProjectInput extends Partial<Omit<CreateProjectInput, 'id' | 'code' | 'legalEntityId'>> { legalEntityId: string; expectedVersion: number; }
export interface CreateSiteInput {
  id?: string; projectId: string; legalEntityId: string; code: string; nameAr: string; nameEn: string;
  status?: SiteStatus; address?: string | null; latitude?: number | null; longitude?: number | null;
}
export interface UpdateSiteInput extends Partial<Omit<CreateSiteInput, 'id' | 'projectId' | 'legalEntityId' | 'code'>> { legalEntityId: string; expectedVersion: number; }
export interface OfflineOperationInput {
  operationId: string; idempotencyKey: string; type: OfflineOperationType;
  payload: Record<string, unknown>; baseVersion?: number; clientCreatedAt: string;
}
export interface OfflineOperationResult {
  operationId: string; idempotencyKey: string; status: OfflineOperationStatus;
  entityId: string | null; conflictId: string | null; message: string; result: unknown;
}
export interface SyncConflict {
  id: string; operationId: string; entityType: 'project' | 'site'; entityId: string;
  baseVersion: number; serverVersion: number; clientPayload: Record<string, unknown>;
  serverSnapshot: Record<string, unknown>; status: 'open' | 'resolved_keep_server' | 'resolved_apply_client';
  createdAt: string; resolvedAt: string | null;
}

export type PartyType = 'company' | 'person';
export type PartyRole = 'client'|'consultant'|'contractor'|'subcontractor'|'supplier'|'partner'|'government'|'other';
export interface Party { id:string; legalEntityId:string; code:string; partyType:PartyType; nameAr:string; nameEn:string; taxId:string|null; roles:PartyRole[]; status:OrganizationStatus; version:number; createdAt:string; updatedAt:string; }
export interface CreatePartyInput { id?:string; legalEntityId:string; code:string; partyType:PartyType; nameAr:string; nameEn:string; taxId?:string|null; roles:PartyRole[]; status?:OrganizationStatus; }
export interface UpdatePartyInput extends Partial<Omit<CreatePartyInput,'id'|'code'|'legalEntityId'>> { legalEntityId:string; expectedVersion:number; }
export interface PartyContact { id:string; legalEntityId:string; partyId:string; name:string; jobTitle:string|null; email:string|null; phone:string|null; isPrimary:boolean; status:OrganizationStatus; version:number; createdAt:string; updatedAt:string; }
export interface CreatePartyContactInput { id?:string; legalEntityId:string; partyId:string; name:string; jobTitle?:string|null; email?:string|null; phone?:string|null; isPrimary?:boolean; status?:OrganizationStatus; }
export interface UpdatePartyContactInput extends Partial<Omit<CreatePartyContactInput,'id'|'legalEntityId'|'partyId'>> { legalEntityId:string; partyId:string; expectedVersion:number; }

export interface Country { code:string; nameAr:string; nameEn:string; status:OrganizationStatus; version:number; createdAt:string; updatedAt:string; }
export interface Currency { code:string; nameAr:string; nameEn:string; symbol:string|null; decimalPlaces:number; status:OrganizationStatus; version:number; createdAt:string; updatedAt:string; }
export interface UnitOfMeasure { id:string; code:string; nameAr:string; nameEn:string; symbol:string; category:string; status:OrganizationStatus; version:number; createdAt:string; updatedAt:string; }
export interface ExchangeRate { id:string; legalEntityId:string; fromCurrency:string; toCurrency:string; rate:number; effectiveDate:string; source:string; status:OrganizationStatus; version:number; createdAt:string; updatedAt:string; }
export interface CreateCountryInput { code:string; nameAr:string; nameEn:string; status?:OrganizationStatus; }
export interface CreateCurrencyInput { code:string; nameAr:string; nameEn:string; symbol?:string|null; decimalPlaces?:number; status?:OrganizationStatus; }
export interface CreateUnitInput { id?:string; code:string; nameAr:string; nameEn:string; symbol:string; category:string; status?:OrganizationStatus; }
export interface CreateExchangeRateInput { id?:string; legalEntityId:string; fromCurrency:string; toCurrency:string; rate:number; effectiveDate:string; source?:string; status?:OrganizationStatus; confirmOutlier?:boolean; }

export interface UpdateCountryInput extends Partial<Omit<CreateCountryInput,'code'>> { expectedVersion:number; }
export interface UpdateCurrencyInput extends Partial<Omit<CreateCurrencyInput,'code'>> { expectedVersion:number; }
export interface UpdateUnitInput extends Partial<Omit<CreateUnitInput,'id'|'code'>> { expectedVersion:number; }
export interface UpdateExchangeRateInput extends Partial<Omit<CreateExchangeRateInput,'id'|'legalEntityId'|'fromCurrency'|'toCurrency'|'effectiveDate'|'confirmOutlier'>> { legalEntityId:string; expectedVersion:number; confirmOutlier?:boolean; }

export type CatalogItemType = 'material'|'equipment_type'|'trade';
export interface CatalogItem { id:string; legalEntityId:string; itemType:CatalogItemType; code:string; nameAr:string; nameEn:string; category:string; unitId:string|null; specification:string|null; status:OrganizationStatus; version:number; createdAt:string; updatedAt:string; }
export interface CreateCatalogItemInput { id?:string; legalEntityId:string; itemType:CatalogItemType; code:string; nameAr:string; nameEn:string; category:string; unitId?:string|null; specification?:string|null; status?:OrganizationStatus; }
export interface UpdateCatalogItemInput extends Partial<Omit<CreateCatalogItemInput,'id'|'code'|'legalEntityId'|'itemType'>> { legalEntityId:string; expectedVersion:number; }

export interface DocumentRecord { id:string; legalEntityId:string; projectId:string|null; siteId:string|null; partyId:string|null; documentType:string; titleAr:string; titleEn:string; referenceCode:string|null; status:OrganizationStatus; version:number; createdAt:string; updatedAt:string; }
export interface CreateDocumentInput { id?:string; legalEntityId:string; projectId?:string|null; siteId?:string|null; partyId?:string|null; documentType:string; titleAr:string; titleEn:string; referenceCode?:string|null; status?:OrganizationStatus; }
export interface UpdateDocumentInput extends Partial<Omit<CreateDocumentInput,'id'|'legalEntityId'>> { legalEntityId:string; expectedVersion:number; }
export interface DocumentVersion { id:string; legalEntityId:string; documentId:string; versionNumber:number; fileName:string; mimeType:string; sizeBytes:number; sha256:string; storageKey:string|null; status:OrganizationStatus; createdAt:string; }
export interface CreateDocumentVersionInput { id?:string; legalEntityId:string; fileName:string; mimeType:string; sizeBytes:number; sha256:string; storageKey?:string|null; }

export type TaskStatus='todo'|'in_progress'|'blocked'|'done'|'cancelled';
export type TaskPriority='low'|'normal'|'high'|'critical';
export interface WorkflowTask{id:string;legalEntityId:string;projectId:string|null;siteId:string|null;partyId:string|null;documentId:string|null;titleAr:string;titleEn:string;description:string|null;assigneeId:string;priority:TaskPriority;status:TaskStatus;dueAt:string|null;completedAt:string|null;version:number;createdAt:string;updatedAt:string;}
export interface CreateWorkflowTaskInput{id?:string;legalEntityId:string;projectId?:string|null;siteId?:string|null;partyId?:string|null;documentId?:string|null;titleAr:string;titleEn:string;description?:string|null;assigneeId:string;priority?:TaskPriority;status?:TaskStatus;dueAt?:string|null;}
export interface UpdateWorkflowTaskInput extends Partial<Omit<CreateWorkflowTaskInput,'id'|'legalEntityId'>>{legalEntityId:string;expectedVersion:number;}
export interface TaskComment{id:string;legalEntityId:string;taskId:string;body:string;createdBy:string;createdAt:string;}
export interface AppNotification{id:string;legalEntityId:string;recipientId:string;taskId:string|null;type:string;title:string;body:string;readAt:string|null;createdAt:string;}

export interface AuditEvent{id:string;legalEntityId:string|null;actorId:string;actorRole:string;action:string;entityType:string;entityId:string;createdAt:string;}
export interface SearchResult{type:string;id:string;code:string|null;titleAr:string;titleEn:string;status:string|null;}

export interface AuditPage{items:AuditEvent[];total:number|null;limit:number;offset:number;}
export interface Employee{id:string;legalEntityId:string;branchId:string|null;departmentId:string|null;code:string;nameAr:string;nameEn:string;jobTitle:string|null;email:string|null;phone:string|null;status:OrganizationStatus;version:number;createdAt:string;updatedAt:string;}
export interface CreateEmployeeInput{id?:string;legalEntityId:string;branchId?:string|null;departmentId?:string|null;code:string;nameAr:string;nameEn:string;jobTitle?:string|null;email?:string|null;phone?:string|null;status?:OrganizationStatus;}
export interface UpdateEmployeeInput extends Partial<Omit<CreateEmployeeInput,'id'|'legalEntityId'>>{legalEntityId:string;expectedVersion:number;}

export const PERMISSION_KEYS = ['projects.read','projects.write','documents.read','documents.write','tasks.read','tasks.write','master_data.read','master_data.write','employees.read','employees.write','audit.read','roles.manage','finance.request','finance.approve','purchase.request'] as const;
export type PermissionKey = typeof PERMISSION_KEYS[number];
export interface Role{id:string;legalEntityId:string;code:string;nameAr:string;nameEn:string;description:string|null;permissions:PermissionKey[];status:OrganizationStatus;version:number;createdAt:string;updatedAt:string;}
export interface CreateRoleInput{id?:string;legalEntityId:string;code:string;nameAr:string;nameEn:string;description?:string|null;permissions?:PermissionKey[];status?:OrganizationStatus;}
export interface UpdateRoleInput extends Partial<Omit<CreateRoleInput,'id'|'legalEntityId'>>{legalEntityId:string;expectedVersion:number;}
export interface RoleAssignment{id:string;legalEntityId:string;roleId:string;actorId:string;branchId:string|null;departmentId:string|null;projectId:string|null;siteId:string|null;status:OrganizationStatus;createdAt:string;}
export interface CreateRoleAssignmentInput{id?:string;legalEntityId:string;roleId:string;actorId:string;branchId?:string|null;departmentId?:string|null;projectId?:string|null;siteId?:string|null;}
export interface PermissionCheck{allowed:boolean;actorId:string;permission:PermissionKey;}

export interface UserProfile{id:string;legalEntityId:string;actorId:string;employeeId:string|null;displayNameAr:string;displayNameEn:string;email:string|null;status:OrganizationStatus;version:number;createdAt:string;updatedAt:string;}
export interface CreateUserProfileInput{id?:string;legalEntityId:string;actorId:string;employeeId?:string|null;displayNameAr:string;displayNameEn:string;email?:string|null;status?:OrganizationStatus;}
export interface UpdateUserProfileInput extends Partial<Omit<CreateUserProfileInput,'id'|'legalEntityId'|'actorId'>>{legalEntityId:string;expectedVersion:number;}

export interface CostCenter{id:string;legalEntityId:string;projectId:string|null;departmentId:string|null;code:string;nameAr:string;nameEn:string;status:OrganizationStatus;version:number;createdAt:string;updatedAt:string;}
export interface CreateCostCenterInput{id?:string;legalEntityId:string;projectId?:string|null;departmentId?:string|null;code:string;nameAr:string;nameEn:string;status?:OrganizationStatus;}
export interface UpdateCostCenterInput extends Partial<Omit<CreateCostCenterInput,'id'|'legalEntityId'>>{legalEntityId:string;expectedVersion:number;}

export type NumberingDocumentType='project'|'document'|'task'|'purchase_request' | 'purchase_order' | 'purchase_order_receipt'|'invoice'|'journal_entry'|'generic';
export interface NumberingRule{id:string;legalEntityId:string;projectId:string|null;documentType:NumberingDocumentType;prefix:string;padding:number;nextValue:number;resetPeriod:'never'|'yearly'|'monthly';status:OrganizationStatus;version:number;createdAt:string;updatedAt:string;}
export interface CreateNumberingRuleInput{id?:string;legalEntityId:string;projectId?:string|null;documentType:NumberingDocumentType;prefix:string;padding?:number;nextValue?:number;resetPeriod?:'never'|'yearly'|'monthly';status?:OrganizationStatus;}
export interface UpdateNumberingRuleInput extends Partial<Omit<CreateNumberingRuleInput,'id'|'legalEntityId'|'nextValue'>>{legalEntityId:string;expectedVersion:number;}
export interface GeneratedNumber{ruleId:string;value:number;formatted:string;}

// P1-03.3 scopes + P1-03.4 financial limits, delegation, and approval separation.
export type AuthorityOperation='document.approve'|'purchase.request'|'payment.release'|'contract.award'|'expense.approve';
export type AuthorityPeriod='per_transaction'|'per_day'|'per_month';
export type AuthorityLevel='level_1'|'level_2'|'level_3';
export type AuthorityDelegationStatus='active'|'revoked'|'expired';
export type AuthorityApprovalStatus='pending'|'approved'|'rejected'|'returned'|'escalated';
export type AuthorityDecision='approve'|'reject'|'return';
export interface AuthorityScopeRef{branchId?:string|null;departmentId?:string|null;projectId?:string|null;siteId?:string|null;}
export interface AuthorityLimit{id:string;legalEntityId:string;roleId:string|null;actorId:string|null;operation:AuthorityOperation;currency:string;maxAmount:number;period:AuthorityPeriod;branchId:string|null;departmentId:string|null;projectId:string|null;siteId:string|null;status:OrganizationStatus;version:number;createdAt:string;updatedAt:string;}
export interface CreateAuthorityLimitInput extends AuthorityScopeRef{id?:string;legalEntityId:string;roleId?:string|null;actorId?:string|null;operation:AuthorityOperation;currency:string;maxAmount:number;period?:AuthorityPeriod;}
export interface UpdateAuthorityLimitInput extends AuthorityScopeRef{legalEntityId:string;expectedVersion:number;maxAmount?:number;period?:AuthorityPeriod;status?:OrganizationStatus;}
export interface AuthorityDelegation{id:string;legalEntityId:string;delegatorActorId:string;delegateActorId:string;permissions:PermissionKey[];branchId:string|null;departmentId:string|null;projectId:string|null;siteId:string|null;reason:string;startsAt:string;endsAt:string;status:AuthorityDelegationStatus;revokedAt:string|null;revokedBy:string|null;createdAt:string;}
export interface CreateAuthorityDelegationInput extends AuthorityScopeRef{id?:string;legalEntityId:string;delegatorActorId:string;delegateActorId:string;permissions:PermissionKey[];reason:string;startsAt?:string;endsAt:string;}
export interface AuthorityEvaluation{allowed:boolean;level:AuthorityLevel;operation:AuthorityOperation;currency:string;amount:number;maxAmount:number|null;limitId:string|null;source:'actor_limit'|'role_limit'|'delegated_limit'|'none';usedAmount:number;period:AuthorityPeriod|null;requiresApproval:boolean;escalationTarget:'entity_owner'|null;highestEntityLimit:number|null;}
export interface AuthorityApproval{id:string;legalEntityId:string;operation:AuthorityOperation;entityType:string;entityId:string;amount:number;currency:string;branchId:string|null;departmentId:string|null;projectId:string|null;siteId:string|null;requestedBy:string;requestedRole:string;requiredLevel:AuthorityLevel;status:AuthorityApprovalStatus;decidedBy:string|null;decidedAt:string|null;decisionReason:string|null;createdAt:string;}
export interface RequestAuthorityApprovalInput extends AuthorityScopeRef{legalEntityId:string;operation:AuthorityOperation;entityType:string;entityId:string;amount:number;currency:string;}
export interface AuthorityDecisionInput{legalEntityId:string;decision:AuthorityDecision;reason?:string|null;}
