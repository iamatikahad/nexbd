// Detects text corrupted by charset conversion (e.g. Bengali stored as '¿¿¿').
// Returns true when the value carries no usable letters.
export function isCorruptText(value: string | null | undefined): boolean {
  if (!value) return true;
  const cleaned = value.replace(/[\s\p{P}\p{S}]/gu, '');
  if (!cleaned) return true;
  // Corruption markers from WE8MSWIN1252 round-trips
  if (/[¿��￾]/.test(value)) return true;
  // Strings made only of '?' or replacement chars
  if (/^[?¿�\s]+$/.test(value)) return true;
  return false;
}

// Pick the localized name when it is usable, else fall back to the base name.
export function localizedName(localized: string | null | undefined, fallback: string | null | undefined): string {
  if (localized && !isCorruptText(localized)) return localized;
  return fallback ?? localized ?? '';
}
