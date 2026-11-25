// Reads CSV text (as exported by Notion) into rows of cells.
//
// CSV rules handled here:
// - Cells are separated by commas, rows by line breaks (\n or \r\n).
// - A cell wrapped in double quotes may contain commas, line breaks and
//   quotes. A quote inside a quoted cell is written twice: "" means ".
// - A byte order mark (BOM) at the very start of the file is ignored.
// A quoted cell that is never closed means the file is damaged or cut off;
// that throws an error instead of silently merging the rest into one cell.
export function parseCsv(text: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = '';
  let inQuotes = false;

  const input = text.startsWith('\uFEFF') ? text.slice(1) : text;

  for (let i = 0; i < input.length; i++) {
    const char = input[i];

    if (inQuotes) {
      if (char === '"' && input[i + 1] === '"') {
        cell += '"';
        i++; // skip the second quote of the pair
      } else if (char === '"') {
        inQuotes = false;
      } else {
        cell += char;
      }
      continue;
    }

    if (char === '"') {
      inQuotes = true;
    } else if (char === ',') {
      row.push(cell);
      cell = '';
    } else if (char === '\n' || char === '\r') {
      if (char === '\r' && input[i + 1] === '\n') {
        i++; // treat \r\n as one line break
      }
      row.push(cell);
      rows.push(row);
      row = [];
      cell = '';
    } else {
      cell += char;
    }
  }

  if (inQuotes) {
    throw new Error('The CSV file is damaged: a quoted cell is never closed.');
  }

  // The last row has no line break after it, unless the file ends with one.
  if (cell !== '' || row.length > 0) {
    row.push(cell);
    rows.push(row);
  }

  return rows;
}

// Turns rows into objects keyed by the header (first row), so code can say
// record['Pair'] instead of remembering that Pair is column 11.
export function toRecords(rows: string[][]): Record<string, string>[] {
  const [header, ...dataRows] = rows;
  if (!header) {
    return [];
  }
  return dataRows.map((cells) => {
    const record: Record<string, string> = {};
    header.forEach((name, index) => {
      record[name] = cells[index] ?? '';
    });
    return record;
  });
}
