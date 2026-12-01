const pad = (n: number) => String(n).padStart(2, "0");

/**
 * The one date format shown on screen: 2026/09/28. Stored data keeps ISO. A
 * plain date is re-punctuated rather than parsed, so no time zone can move it.
 */
export function formatDate(value: string | null | undefined): string {
  if (!value) return "-";
  const plain = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
  if (plain) return `${plain[1]}/${plain[2]}/${plain[3]}`;
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;
  return `${date.getFullYear()}/${pad(date.getMonth() + 1)}/${pad(date.getDate())}`;
}

/** en-ZA, 24-hour timestamp: 2026/11/26 14:32. Old rows show "-". */
export function formatTimestamp(iso: string | null | undefined): string {
  if (!iso) return "-";
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "-";
  return `${date.toLocaleDateString("en-ZA")} ${date.toLocaleTimeString("en-ZA", {
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  })}`;
}

/**
 * The one way money is written: R 250 000, in whole rand. The spaces do not
 * break, so an amount is never split across two lines.
 */
export function formatMoney(value: number | null | undefined, symbol = "R"): string {
  if (value === null || value === undefined || Number.isNaN(value)) return "-";
  return `${symbol}\u00a0${Math.round(value).toLocaleString("en-ZA").replace(/,/g, "\u00a0")}`;
}

/** Re-punctuates a stored date or timestamp; any other text is left alone. */
export function formatIfDate(text: string): string {
  if (/^\d{4}-\d{2}-\d{2}$/.test(text)) return formatDate(text);
  if (/^\d{4}-\d{2}-\d{2}T/.test(text)) return formatTimestamp(text);
  return text;
}
