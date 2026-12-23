// The words the site's own code writes, in every language the site serves.
//
// Page copy lives in content/*.json. Everything else a visitor reads comes
// from here: a tool's labels, buttons, placeholders, progress and result
// states, error messages and their fixes, aria-labels, the header's and the
// footer's own words. A component never writes a sentence inline.
//
// How a page uses it: the page (a server component) knows its language
// (the resolved locale's code, or siteConfig.language) and passes
// `uiStringsFor(language)` to its "use client" tool as a prop; the tool
// renders `t.someKey`. This module imports nothing, so a client component
// that does import it ships only these strings, never lib/site-config.json.
// A new language is then a data change: add its entry below and its pages
// under /{code}/, and no component changes.

/** Every string the site's own code uses, in the primary language. */
const primary = {
  toolHeading: "Audit a photo",
  toolSub: "Drop a photo you own. The audit runs here, on your device — nothing is uploaded.",
  dropLabel: "Choose a photo",
  dropHint: "or drop it here — JPG, PNG or WebP",
  dropDrag: "Drop to audit",
  sampleButton: "Try a tagged sample",
  remove: "Remove",
  clear: "Clear",
  workTitle: "Photo workbench",
  statusIdle: "Waiting for a photo.",
  statusReading: "Reading the file's bytes…",
  statusAudited: "Audit complete — choose the fields to clean.",
  statusCleaning: "Cleaning the chosen fields…",
  statusCleaned: "Clean copy ready. Rescanning the export…",
  statusDone: "Rescan complete — the exported file was re-read from its bytes.",
  auditTitle: "Audit",
  auditEmpty: "No audit yet. The list appears after a photo is read.",
  evidence: "Found in the file",
  clean: "Unknown or absent",
  fieldName: "Field",
  fieldSource: "Where it sits",
  fieldValue: "What it says",
  keep: "Keep",
  chooseClean: "Clean",
  c2paWarning: "Removing a Content Credentials manifest breaks its cryptographic signature.",
  attributionWarning: "This field carries a credit or provenance record.",
  exportButton: "Export clean copy",
  exportNotReady: "Pick a photo first",
  download: "Download clean copy",
  startOver: "Clean another photo",
  rescanDone: "Rescan complete — Resolution unchanged: {width} × {height}.",
  rescanWorking: "Rescanning the export…",
  removedCount: "{count} removed",
  nothingRemoved: "Nothing removed",
  removedLabel: "Removed",
  keptLabel: "Kept",
  errorUnsupported: "This file type is not supported. Use a JPG, PNG or WebP image.",
  errorTooLarge: "This photo is over {limit}. Use a smaller file or a JPEG export.",
  errorRead: "The file could not be read. It may be damaged — try re-exporting it from your editor.",
  retry: "Try again",
  progressRead: "Reading file",
  progressAudit: "Listing tags",
  progressClean: "Cleaning fields",
  progressRescan: "Rescanning export",
  filesChosen: "{count} photo(s) queued — audited one at a time, newest last.",
  batchNote: "For larger batches, files are processed one by one on your device.",
  offlineNote: "Works offline once this page has loaded.",
  localNote: "Runs as browser local processing. Your photo never leaves this device.",
  backToTool: "Back to the audit tool",
  contactPending: "Sending…",
  contactOk: "Thank you — your message is in. We reply within one business day.",
  contactError: "Something went wrong sending your message. Please try again, or write to us by email.",
} satisfies Record<string, string>;

export type UiStringKey = keyof typeof primary;
export type UiStrings = Record<UiStringKey, string>;

/** Each secondary language, keyed by its locale code ("es", "pt"). Written
 * for that market, not translated word for word. A key left out shows the
 * primary text. */
const translations: Record<string, Partial<UiStrings>> = {
};

/** The strings of one language, the primary text filling any key it lacks. */
export function uiStringsFor(language: string): UiStrings {
  const code = (language || "").trim().toLowerCase();
  const own = translations[code] ?? translations[code.split("-")[0]] ?? {};
  return { ...primary, ...own } as UiStrings;
}

/** Fill "{name}" slots: formatMessage(t.toolErrorTooLarge, { limit: "50 MB" }). */
export function formatMessage(template: string, values: Record<string, string | number>): string {
  return template.replace(/\{(\w+)\}/g, (slot, name: string) => (name in values ? String(values[name]) : slot));
}

/** A number as this language writes it (1,234.5 or 1.234,5). */
export function formatNumber(value: number, language: string, options?: Intl.NumberFormatOptions): string {
  return new Intl.NumberFormat(language || "en", options).format(value);
}

/** A price in its own currency, as this language writes it (R$ 29,90, 9,99 €). */
export function formatPrice(amount: number, currency: string, language: string): string {
  return new Intl.NumberFormat(language || "en", { style: "currency", currency }).format(amount);
}
