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
  const countries: Array<[string,string,string]> = [
    ['EG','مصر','Egypt'],['AE','الإمارات','United Arab Emirates'],['SA','السعودية','Saudi Arabia'],
    ['KW','الكويت','Kuwait'],['QA','قطر','Qatar'],['OM','عمان','Oman'],['BH','البحرين','Bahrain'],
    ['JO','الأردن','Jordan'],['MA','المغرب','Morocco'],['TN','تونس','Tunisia'],
  ];
  for (const [code,nameAr,nameEn] of countries) {
    await pool.query(`INSERT INTO countries(code,name_ar,name_en) VALUES($1,$2,$3)
      ON CONFLICT(code) DO NOTHING`, [code,nameAr,nameEn]);
  }
  const currencies: Array<[string,string,string,string,number]> = [
    ['EGP','جنيه مصري','Egyptian Pound','E£',2],['USD','دولار أمريكي','US Dollar','$',2],
    ['EUR','يورو','Euro','€',2],['GBP','جنيه إسترليني','Pound Sterling','£',2],
    ['SAR','ريال سعودي','Saudi Riyal','ر.س',2],['AED','درهم إماراتي','UAE Dirham','د.إ',2],
    ['KWD','دينار كويتي','Kuwaiti Dinar','د.ك',3],['QAR','ريال قطري','Qatari Riyal','ر.ق',2],
    ['OMR','ريال عماني','Omani Rial','ر.ع',3],['BHD','دينار بحريني','Bahraini Dinar','د.ب',3],
  ];
  for (const [code,nameAr,nameEn,symbol,decimals] of currencies) {
    await pool.query(`INSERT INTO currencies(code,name_ar,name_en,symbol,decimal_places) VALUES($1,$2,$3,$4,$5)
      ON CONFLICT(code) DO NOTHING`, [code,nameAr,nameEn,symbol,decimals]);
  }
  const units: Array<[string,string,string,string,string,string]> = [
    ['55555555-5555-4555-8555-555555555555','M','متر','Meter','m','length'],
    ['66666666-6666-4666-8666-666666666666','M2','متر مربع','Square Meter','m²','area'],
    ['77777777-7777-4777-8777-777777777777','M3','متر مكعب','Cubic Meter','m³','volume'],
    ['88888888-8888-4888-8888-888888888888','KG','كيلوجرام','Kilogram','kg','weight'],
    ['99999999-9999-4999-8999-999999999999','TON','طن','Ton','t','weight'],
    ['aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa','PCS','عدد','Piece','pcs','quantity'],
    ['bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb','LS','مقطوعية','Lump Sum','LS','quantity'],
    ['cccccccc-cccc-4ccc-8ccc-cccccccccccc','DAY','يوم','Day','day','time'],
  ];
  for (const [id,code,nameAr,nameEn,symbol,category] of units) {
    await pool.query(`INSERT INTO units_of_measure(id,code,name_ar,name_en,symbol,category) VALUES($1,$2,$3,$4,$5,$6)
      ON CONFLICT(code) DO NOTHING`, [id,code,nameAr,nameEn,symbol,category]);
  }
  await pool.end();
  console.log('Synthetic seed ready');
}
void main();
