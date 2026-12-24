const { copyFileSync, existsSync, mkdirSync, readdirSync } = require('fs');
const { join } = require('path');
const source = join(__dirname, '..', 'src', 'database', 'migrations');
const target = join(__dirname, '..', 'dist', 'src', 'database', 'migrations');
if (!existsSync(source)) { console.error(`Migrations source not found: ${source}`); process.exit(1); }
mkdirSync(target, { recursive: true });
const files = readdirSync(source).filter((f) => f.endsWith('.sql'));
for (const file of files) copyFileSync(join(source, file), join(target, file));
console.log(`Copied ${files.length} migration file(s) to ${target}`);
