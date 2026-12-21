import { Pool } from 'pg';
async function main(): Promise<void> {
  if (!process.env.DATABASE_URL) throw new Error('DATABASE_URL is required');
  const pool = new Pool({ connectionString: process.env.DATABASE_URL });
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
  await pool.end();
  console.log('Synthetic seed ready');
}
void main();
