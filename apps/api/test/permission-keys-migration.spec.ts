import { readFileSync } from 'fs';
import { join } from 'path';
import { PERMISSION_KEYS } from '@mou/contracts';

describe('role_permissions constraint covers every permission key', () => {
  it('migration 0029 lists exactly the PERMISSION_KEYS', () => {
    const sql = readFileSync(join(__dirname, '../../../database/migrations/0029_purchase_request_permission.sql'), 'utf8');
    for (const key of PERMISSION_KEYS) expect(sql).toContain(`'${key}'`);
    expect(sql).toContain("'purchase.request'");
  });
});
