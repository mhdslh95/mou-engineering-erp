import { readFileSync } from 'fs';
import { join } from 'path';
describe('workflow instance cancelled migration', () => {
  it('0035 widens the status check to include cancelled', () => {
    const sql = readFileSync(join(__dirname, '../src/database/migrations/0035_workflow_instance_cancelled.sql'), 'utf8');
    expect(sql).toContain('workflow_instances_status_check');
    expect(sql).toContain("'cancelled'");
  });
});
