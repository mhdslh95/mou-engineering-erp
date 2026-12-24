export interface CsvRow { line: number; cells: string[]; }
export function parseCsv(text: string): CsvRow[] {
  const rows: CsvRow[] = []; let cells: string[] = []; let cell = ''; let quoted = false; let line = 1; let rowLine = 1;
  const pushCell = () => { cells.push(cell); cell = ''; };
  const pushRow = () => { pushCell(); if (cells.some(c => c.trim() !== '')) rows.push({ line: rowLine, cells }); cells = []; };
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (quoted) {
      if (ch === '"') { if (text[i + 1] === '"') { cell += '"'; i++; } else quoted = false; }
      else { if (ch === '\n') line++; cell += ch; }
    } else if (ch === '"' && cell === '') quoted = true;
    else if (ch === ',') pushCell();
    else if (ch === '\r') { /* skip */ }
    else if (ch === '\n') { pushRow(); line++; rowLine = line; }
    else cell += ch;
  }
  if (cell !== '' || cells.length) pushRow();
  return rows;
}
