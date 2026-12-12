const quoted = (text: string, at: number): [string, number] => {
  let value = "";
  let i = at + 1;
  while (i < text.length) {
    if (text[i] !== '"') value += text[i++];
    else if (text[i + 1] === '"') (value += '"', (i += 2));
    else return [value, i + 1];
  }
  return [value, i];
};

const UNQUOTED = /[^,\n]*/y;
const plain = (text: string, at: number): [string, number] => {
  UNQUOTED.lastIndex = at;
  const [field] = UNQUOTED.exec(text)!;
  return [field.replace(/\r$/, ""), at + field.length];
};

export const parseCsv = (text: string): string[][] => {
  const rows: string[][] = [];
  let row: string[] = [];
  let i = 0;
  while (i < text.length) {
    const [field, end] = text[i] === '"' ? quoted(text, i) : plain(text, i);
    row.push(field);
    i = end + 1;
    if (text[end] === ",") {
      if (i === text.length) row.push("");
    } else {
      if (row.length > 1 || row[0] !== "") rows.push(row);
      row = [];
    }
  }
  if (row.length) rows.push(row);
  return rows;
};
