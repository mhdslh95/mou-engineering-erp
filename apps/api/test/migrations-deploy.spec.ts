import { existsSync, readdirSync } from 'fs';
import { join } from 'path';

describe('migrations deploy packaging', () => {
  it('keeps SQL migrations beside the source and copies them into dist on build', () => {
    const source = join(__dirname, '..', 'src', 'database', 'migrations');
    const sql = readdirSync(source).filter(f => f.endsWith('.sql') && !f.endsWith('.down.sql'));
    expect(sql.length).toBeGreaterThan(0);
    expect(sql).toContain('0030_purchase_order_lines.sql');
    expect(sql).toContain('0031_allow_self_approval.sql');
    const dist = join(__dirname, '..', 'dist', 'src', 'database', 'migrations');
    if (existsSync(dist)) {
      for (const file of sql) expect(existsSync(join(dist, file))).toBe(true);
    }
  });
});
