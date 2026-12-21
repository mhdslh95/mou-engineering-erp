import { Pool } from 'pg';
import { seedReference } from './seed-reference';
export async function seedDemo(pool: Pool): Promise<void> {
  if (process.env.ALLOW_DEMO_SEED !== 'true') {
    throw new Error('Demo seed is disabled. Set ALLOW_DEMO_SEED=true only for a disposable demo database.');
  }
  await seedReference(pool);
  const entity = '11111111-1111-4111-8111-111111111111';
  const branch = '22222222-2222-4222-8222-222222222222';
  const project = '33333333-3333-4333-8333-333333333333';
  const site = '44444444-4444-4444-8444-444444444444';
  await pool.query(`INSERT INTO legal_entities(id,code,name_ar,name_en,country_code,base_currency)
    VALUES($1,'MOu-DEMO','شركة تجريبية','Demo Company','EG','EGP') ON CONFLICT(id) DO NOTHING`, [entity]);
  await pool.query(`INSERT INTO branches(id,legal_entity_id,code,name_ar,name_en)
    VALUES($1,$2,'HQ','المقر الرئيسي','Head Office') ON CONFLICT(id) DO NOTHING`, [branch, entity]);
  await pool.query(`INSERT INTO projects(id,code,name_ar,name_en,legal_entity_id,branch_id,status,currency,manager_name,created_by,updated_by)
    VALUES($1,'PRJ-001','مشروع تجريبي','Demo Project',$2,$3,'active','EGP','Demo Manager','seed','seed') ON CONFLICT(id) DO NOTHING`, [project, entity, branch]);
  await pool.query(`INSERT INTO sites(id,project_id,code,name_ar,name_en,status,address,created_by,updated_by)
    VALUES($1,$2,'SITE-01','الموقع الرئيسي','Main Site','active','Demo address','seed','seed') ON CONFLICT(id) DO NOTHING`, [site, project]);
  const role = '66666666-6666-4666-8666-666666666666';
  const profile = '77777777-7777-4777-8777-777777777777';
  const assignment = '88888888-8888-4888-8888-888888888888';
  await pool.query(`INSERT INTO roles(id,legal_entity_id,code,name_ar,name_en,created_by,updated_by)
    VALUES($1,$2,'ADMIN','مدير النظام','System Administrator','seed','seed') ON CONFLICT(id) DO NOTHING`, [role, entity]);
  await pool.query(`INSERT INTO role_permissions(role_id,permission_key) VALUES
    ($1,'projects.read'),($1,'projects.write'),($1,'documents.read'),($1,'documents.write'),
    ($1,'tasks.read'),($1,'tasks.write'),($1,'master_data.read'),($1,'master_data.write'),
    ($1,'employees.read'),($1,'employees.write'),($1,'audit.read'),($1,'roles.manage')
    ON CONFLICT DO NOTHING`, [role]);
  await pool.query(`INSERT INTO user_profiles(id,legal_entity_id,actor_id,display_name_ar,display_name_en,created_by,updated_by)
    VALUES($1,$2,'local-manager','مدير محلي','Local Manager','seed','seed') ON CONFLICT(id) DO NOTHING`, [profile, entity]);
  await pool.query(`INSERT INTO role_assignments(id,legal_entity_id,role_id,actor_id,created_by)
    VALUES($1,$2,$3,'local-manager','seed') ON CONFLICT(id) DO NOTHING`, [assignment, entity, role]);
}
async function main(): Promise<void> {
  if (!process.env.DATABASE_URL) throw new Error('DATABASE_URL is required');
  const pool = new Pool({ connectionString: process.env.DATABASE_URL });
  try { await seedDemo(pool); console.log('Synthetic demo seed ready'); }
  finally { await pool.end(); }
}
if (require.main === module) void main();
