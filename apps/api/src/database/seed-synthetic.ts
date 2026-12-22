import { randomUUID } from 'crypto';
import type { DatabaseService } from './database.service';

/**
 * Deterministic synthetic dataset for acceptance and demos (P1-09.2).
 *
 * Everything here is invented: no real party, employee, document, or amount. The seed is
 * idempotent by code, so running it twice leaves one dataset, and it never touches the
 * reference or numbering tables that production seeds own.
 */
export const SYNTHETIC = {
  entityCode: 'SYN',
  projects: [
    { code: 'SYN-PRJ-1', nameAr: 'مشروع سكني تجريبي', nameEn: 'Synthetic residential project', status: 'active' },
    { code: 'SYN-PRJ-2', nameAr: 'مشروع بنية تحتية تجريبي', nameEn: 'Synthetic infrastructure project', status: 'planned' },
  ],
  parties: [
    { code: 'SYN-PTY-1', nameAr: 'مقاول تجريبي', nameEn: 'Synthetic contractor', partyType: 'company', roles: ['contractor'] },
    { code: 'SYN-PTY-2', nameAr: 'استشاري تجريبي', nameEn: 'Synthetic consultant', partyType: 'company', roles: ['consultant'] },
  ],
  phases: [
    { code: 'SYN-DESIGN', nameAr: 'تصميم', nameEn: 'Design', sequence: 1, status: 'completed' },
    { code: 'SYN-PERMIT', nameAr: 'تراخيص', nameEn: 'Permits', sequence: 2, status: 'active', parallelGroup: 'SYN-G1' },
    { code: 'SYN-PROCURE', nameAr: 'مشتريات', nameEn: 'Procurement', sequence: 2, status: 'active', parallelGroup: 'SYN-G1' },
  ],
} as const;

export interface SyntheticSeedResult {
  legalEntityId: string;
  projectIds: string[];
  partyIds: string[];
  documentId: string | null;
  workflowId: string | null;
  instanceId: string | null;
}

export async function seedSynthetic(db: DatabaseService, actorId = 'system:synthetic'): Promise<SyntheticSeedResult> {
  const entity = await db.query<{ id: string }>('SELECT id FROM legal_entities WHERE code=$1', [SYNTHETIC.entityCode]);
  let legalEntityId = entity.rows[0]?.id;
  if (!legalEntityId) {
    legalEntityId = randomUUID();
    await db.query(
      `INSERT INTO legal_entities(id,code,name_ar,name_en,country_code,base_currency)
       VALUES($1,$2,'شركة تجريبية','Synthetic entity','EG','EGP')`,
      [legalEntityId, SYNTHETIC.entityCode]);
  }

  const projectIds: string[] = [];
  for (const project of SYNTHETIC.projects) {
    const existing = await db.query<{ id: string }>('SELECT id FROM projects WHERE legal_entity_id=$1::uuid AND code=$2', [legalEntityId, project.code]);
    const id = existing.rows[0]?.id ?? randomUUID();
    if (!existing.rows[0]) {
      await db.query(
        `INSERT INTO projects(id,code,name_ar,name_en,legal_entity_id,status,currency,created_by,updated_by)
         VALUES($1,$2,$3,$4,$5::uuid,$6,'EGP',$7,$7)`,
        [id, project.code, project.nameAr, project.nameEn, legalEntityId, project.status, actorId]);
    }
    projectIds.push(id);
  }

  const partyIds: string[] = [];
  for (const party of SYNTHETIC.parties) {
    const existing = await db.query<{ id: string }>('SELECT id FROM parties WHERE legal_entity_id=$1::uuid AND code=$2', [legalEntityId, party.code]);
    const id = existing.rows[0]?.id ?? randomUUID();
    if (!existing.rows[0]) {
      await db.query(
        `INSERT INTO parties(id,legal_entity_id,code,party_type,name_ar,name_en,created_by,updated_by)
         VALUES($1,$2::uuid,$3,$4,$5,$6,$7,$7)`,
        [id, legalEntityId, party.code, party.partyType, party.nameAr, party.nameEn, actorId]);
      for (const role of party.roles) {
        await db.query('INSERT INTO party_roles(party_id,role) VALUES($1::uuid,$2)', [id, role]);
      }
    }
    partyIds.push(id);
  }

  const mainProject = projectIds[0];
  const participants = await db.query<{ count: string }>('SELECT COUNT(*) AS count FROM project_participants WHERE project_id=$1::uuid', [mainProject]);
  if (Number(participants.rows[0]?.count ?? 0) === 0 && partyIds[0]) {
    await db.query(
      `INSERT INTO project_participants(id,project_id,party_id,role,starts_on,created_by,updated_by)
       VALUES($1,$2::uuid,$3::uuid,'contractor',current_date,$4,$4)`,
      [randomUUID(), mainProject, partyIds[0], actorId]);
  }

  const phases = await db.query<{ count: string }>('SELECT COUNT(*) AS count FROM project_phases WHERE project_id=$1::uuid', [mainProject]);
  if (Number(phases.rows[0]?.count ?? 0) === 0) {
    for (const phase of SYNTHETIC.phases) {
      await db.query(
        `INSERT INTO project_phases(id,project_id,code,name_ar,name_en,sequence,parallel_group,status,created_by,updated_by)
         VALUES($1,$2::uuid,$3,$4,$5,$6,$7,$8,$9,$9)`,
        [randomUUID(), mainProject, phase.code, phase.nameAr, phase.nameEn, phase.sequence,
          'parallelGroup' in phase ? phase.parallelGroup : null, phase.status, actorId]);
    }
  }

  const documents = await db.query<{ id: string }>("SELECT id FROM documents WHERE legal_entity_id=$1::uuid AND reference_code='SYN-DOC-1'", [legalEntityId]);
  let documentId: string | null = documents.rows[0]?.id ?? null;
  if (!documentId) {
    documentId = randomUUID();
    await db.query(
      `INSERT INTO documents(id,legal_entity_id,project_id,document_type,title_ar,title_en,reference_code,created_by,updated_by)
       VALUES($1,$2::uuid,$3::uuid,'contract','عقد تجريبي','Synthetic contract','SYN-DOC-1',$4,$4)`,
      [documentId, legalEntityId, mainProject, actorId]);
    await db.query(
      `INSERT INTO document_versions(id,legal_entity_id,document_id,version_number,file_name,mime_type,size_bytes,sha256,created_by)
       VALUES($1,$2::uuid,$3::uuid,1,'synthetic-contract.pdf','application/pdf',1024,$4,$5)`,
      [randomUUID(), legalEntityId, documentId, 'a'.repeat(64), actorId]);
  }

  // A share and an entity policy so a demo walks the same path the acceptance test does:
  // a document visible to one party under the entity's upload and retention policy.
  const shares = await db.query<{ count: string }>('SELECT COUNT(*) AS count FROM document_shares WHERE document_id=$1::uuid', [documentId]);
  if (Number(shares.rows[0]?.count ?? 0) === 0 && partyIds[1]) {
    await db.query(
      `INSERT INTO document_shares(id,legal_entity_id,document_id,grantee_type,grantee_id,permission,created_by)
       VALUES($1,$2::uuid,$3::uuid,'party',$4,'view',$5)`,
      [randomUUID(), legalEntityId, documentId, partyIds[1], actorId]);
  }

  const policies = await db.query<{ count: string }>('SELECT COUNT(*) AS count FROM document_policies WHERE legal_entity_id=$1::uuid', [legalEntityId]);
  if (Number(policies.rows[0]?.count ?? 0) === 0) {
    await db.query(
      `INSERT INTO document_policies(id,legal_entity_id,max_size_bytes,allowed_mime_types,retention_days,created_by,updated_by)
       VALUES($1,$2::uuid,26214400,'application/pdf,image/png',1825,$3,$3)`,
      [randomUUID(), legalEntityId, actorId]);
  }

  const workflows = await db.query<{ id: string }>("SELECT id FROM workflow_definitions WHERE legal_entity_id=$1::uuid AND code='SYN-APPROVAL'", [legalEntityId]);
  let workflowId: string | null = workflows.rows[0]?.id ?? null;
  if (!workflowId) {
    workflowId = randomUUID();
    await db.query(
      `INSERT INTO workflow_definitions(id,legal_entity_id,code,name_ar,name_en,document_type,created_by,updated_by)
       VALUES($1,$2::uuid,'SYN-APPROVAL','اعتماد تجريبي','Synthetic approval','contract',$3,$3)`,
      [workflowId, legalEntityId, actorId]);
    await db.query(
      `INSERT INTO workflow_steps(id,workflow_id,sequence,name_ar,name_en,assignee_type,assignee_id)
       VALUES($1,$2::uuid,1,'مراجعة','Review','actor','synthetic-approver')`,
      [randomUUID(), workflowId]);
  }

  const instances = await db.query<{ id: string }>('SELECT id FROM workflow_instances WHERE workflow_id=$1::uuid LIMIT 1', [workflowId]);
  let instanceId: string | null = instances.rows[0]?.id ?? null;
  if (!instanceId) {
    instanceId = randomUUID();
    await db.query(
      `INSERT INTO workflow_instances(id,legal_entity_id,workflow_id,document_type,document_id,amount,currency,current_sequence,started_by)
       VALUES($1,$2::uuid,$3::uuid,'contract',$4::uuid,15000,'EGP',1,'synthetic-requester')`,
      [instanceId, legalEntityId, workflowId, documentId]);
    await db.query(
      "INSERT INTO workflow_actions(id,instance_id,sequence,action,actor_id) VALUES($1,$2::uuid,1,'start','synthetic-requester')",
      [randomUUID(), instanceId]);
  }

  return { legalEntityId, projectIds, partyIds, documentId, workflowId, instanceId };
}
