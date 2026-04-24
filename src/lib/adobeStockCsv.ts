import Papa from "papaparse";

/**
 * Helpers for producing CSV files that match the Adobe Stock contributor
 * spec. See https://helpx.adobe.com/stock/contributor/help/organize-with-csv-files.html
 *
 * Required columns: Filename, Title, Keywords.
 * Recommended:      Category (numeric id 1-21), Releases.
 *
 * Constraints enforced by this module:
 *  - Filename:  kept as-is (caller responsible), Adobe requires ≤30 chars.
 *  - Title:     stripped of commas/line breaks, trimmed, capped at 70 chars.
 *  - Keywords:  comma-joined, de-duplicated, capped at 50 entries.
 *  - Category:  numeric 1-21 or empty.
 */

export interface AdobeStockRow {
  filename: string;
  title: string;
  keywords: string[];
  category?: number | string;
  releases?: string;
}

export const ADOBE_STOCK_CATEGORIES: { id: number; label: string }[] = [
  { id: 1, label: "Animals" },
  { id: 2, label: "Buildings and Architecture" },
  { id: 3, label: "Business" },
  { id: 4, label: "Drinks" },
  { id: 5, label: "The Environment" },
  { id: 6, label: "States of Mind" },
  { id: 7, label: "Food" },
  { id: 8, label: "Graphic Resources" },
  { id: 9, label: "Hobbies and Leisure" },
  { id: 10, label: "Industry" },
  { id: 11, label: "Landscapes" },
  { id: 12, label: "Lifestyle" },
  { id: 13, label: "People" },
  { id: 14, label: "Plants and Flowers" },
  { id: 15, label: "Culture and Religion" },
  { id: 16, label: "Science" },
  { id: 17, label: "Social Issues" },
  { id: 18, label: "Sports" },
  { id: 19, label: "Technology" },
  { id: 20, label: "Transport" },
  { id: 21, label: "Travel" },
];

export const ADOBE_STOCK_TITLE_MAX = 70;
export const ADOBE_STOCK_KEYWORDS_MAX = 50;

export function sanitizeTitle(raw: string): string {
  const cleaned = (raw || "")
    .replace(/[\r\n]+/g, " ")
    .replace(/,/g, "")
    .replace(/\s+/g, " ")
    .trim();
  return cleaned.length > ADOBE_STOCK_TITLE_MAX
    ? cleaned.slice(0, ADOBE_STOCK_TITLE_MAX).trim()
    : cleaned;
}

export function sanitizeKeywords(raw: string[]): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const kw of raw || []) {
    const t = (kw || "")
      .replace(/[\r\n]+/g, " ")
      .replace(/,/g, "")
      .trim();
    if (!t) continue;
    const key = t.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(t);
    if (out.length >= ADOBE_STOCK_KEYWORDS_MAX) break;
  }
  return out;
}

export function buildAdobeStockCsv(rows: AdobeStockRow[]): string {
  const data = rows.map((r) => ({
    Filename: r.filename,
    Title: sanitizeTitle(r.title),
    Keywords: sanitizeKeywords(r.keywords).join(", "),
    Category: r.category ? String(r.category) : "",
    Releases: r.releases ?? "",
  }));

  const csv = Papa.unparse(data, {
    columns: ["Filename", "Title", "Keywords", "Category", "Releases"],
    quotes: true,
    newline: "\r\n",
  });

  // UTF-8 BOM so Excel opens non-ASCII characters correctly.
  return "\ufeff" + csv;
}

export function downloadAdobeStockCsv(
  rows: AdobeStockRow[],
  filename = "adobe_stock_metadata.csv"
) {
  const csv = buildAdobeStockCsv(rows);
  const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}
