import * as XLSX from "xlsx";

const ACCEPT =
  ".csv,.tsv,.txt,.xlsx,.xls,.ods,.json,application/csv,text/csv,text/tab-separated-values,application/vnd.ms-excel,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet,application/vnd.oasis.opendocument.spreadsheet,application/json";

export { ACCEPT as TABLE_FILE_ACCEPT };

export type ParseResult = { success: true; data: string; rows: number } | { success: false; error: string };

function tableToPrompt(rows: string[][]): string {
  if (rows.length === 0) return "";
  const header = rows[0];
  const lines = [header.join("\t")];
  for (let i = 1; i < rows.length; i++) {
    lines.push(header.map((_, j) => String(rows[i]?.[j] ?? "")).join("\t"));
  }
  return lines.join("\n");
}

function parseCSV(text: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = "";
  let inQuotes = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (inQuotes) {
      if (c === '"' && text[i + 1] === '"') {
        cell += '"';
        i++;
      } else if (c === '"') {
        inQuotes = false;
      } else {
        cell += c;
      }
    } else if (c === '"') {
      inQuotes = true;
    } else if (c === ",") {
      row.push(cell);
      cell = "";
    } else if (c === "\n" || c === "\r") {
      if (c === "\r" && text[i + 1] === "\n") i++;
      row.push(cell);
      cell = "";
      if (row.some((v) => v.trim() !== "")) rows.push(row);
      row = [];
    } else {
      cell += c;
    }
  }
  row.push(cell);
  if (row.some((v) => v.trim() !== "")) rows.push(row);
  return rows;
}

function parseTSV(text: string): string[][] {
  return text
    .split(/\r?\n/)
    .map((line) => line.split("\t"))
    .filter((row) => row.some((c) => c.trim() !== ""));
}

export async function parseTableFile(file: File): Promise<ParseResult> {
  const ext = (file.name.split(".").pop() || "").toLowerCase();

  try {
    if (ext === "json") {
      const text = await file.text();
      const parsed = JSON.parse(text);
      const rows: string[][] = [];
      if (Array.isArray(parsed)) {
        if (parsed.length === 0) return { success: false, error: "JSON array is empty" };
        const first = parsed[0];
        if (typeof first === "object" && first !== null && !Array.isArray(first)) {
          const keys = Object.keys(first);
          rows.push(keys);
          for (const obj of parsed) {
            rows.push(keys.map((k) => String((obj as Record<string, unknown>)[k] ?? "")));
          }
        } else if (Array.isArray(first)) {
          for (const row of parsed) rows.push((row as unknown[]).map(String));
        } else {
          rows.push(["value"]);
          for (const v of parsed) rows.push([String(v)]);
        }
      } else if (typeof parsed === "object" && parsed !== null) {
        const keys = Object.keys(parsed);
        rows.push(["key", "value"]);
        for (const k of keys) rows.push([k, String((parsed as Record<string, unknown>)[k])]);
      } else {
        return { success: false, error: "JSON must be array or object" };
      }
      return { success: true, data: tableToPrompt(rows), rows: rows.length };
    }

    if (ext === "csv" || (ext === "txt" && file.type.includes("csv"))) {
      const text = await file.text();
      const rows = parseCSV(text);
      if (rows.length === 0) return { success: false, error: "CSV file is empty" };
      return { success: true, data: tableToPrompt(rows), rows: rows.length };
    }

    if (ext === "tsv" || (ext === "txt" && file.type.includes("tab"))) {
      const text = await file.text();
      const rows = parseTSV(text);
      if (rows.length === 0) return { success: false, error: "TSV file is empty" };
      return { success: true, data: tableToPrompt(rows), rows: rows.length };
    }

    if (["xlsx", "xls", "ods"].includes(ext)) {
      const buf = await file.arrayBuffer();
      const wb = XLSX.read(buf, { type: "array" });
      const firstSheet = wb.Sheets[wb.SheetNames[0]];
      if (!firstSheet) return { success: false, error: "Spreadsheet has no sheets" };
      const rows = XLSX.utils.sheet_to_json<string[]>(firstSheet, { header: 1, defval: "" });
      const nonEmpty = rows.filter((row) => row.some((c) => String(c).trim() !== ""));
      if (nonEmpty.length === 0) return { success: false, error: "Sheet is empty" };
      return { success: true, data: tableToPrompt(nonEmpty), rows: nonEmpty.length };
    }

    if (ext === "txt") {
      const text = await file.text();
      const rows = text.includes("\t") ? parseTSV(text) : parseCSV(text);
      if (rows.length === 0) return { success: false, error: "File is empty" };
      return { success: true, data: tableToPrompt(rows), rows: rows.length };
    }

    return { success: false, error: `Unsupported format: .${ext}` };
  } catch (e) {
    return { success: false, error: e instanceof Error ? e.message : "Failed to parse file" };
  }
}
