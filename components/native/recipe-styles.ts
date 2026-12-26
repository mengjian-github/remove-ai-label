// The site's own visual recipe: colour, type and component states for every
// page (linked into <head> by PageRenderer). Geometry stays in app/frame.css.
// One system: a paper-cool field (#e7ebef), a white workbench surface, ink
// text (#1b2430) and a single amber accent (#b45309) on buttons and marks.
export const recipeStyles: string = `
:root {
  --rm-field: #e7ebef;
  --rm-surface: #ffffff;
  --rm-surface-2: #f3f6f8;
  --rm-ink: #1b2430;
  --rm-ink-2: #4c5a68;
  --rm-ink-3: #4c5a68;
  --rm-line: #c9d3db;
  --rm-line-strong: #aeb8c3;
  --rm-accent: #1f5ea8;
  --rm-accent-deep: #16467e;
  --rm-accent-soft: #e9f1fa;
  --rm-accent-line: #8fb6dd;
  --rm-ok: #1d6a45;
  --rm-ok-soft: #e3f1ea;
  --rm-ok-line: #9cc9b3;
  --rm-warn: #8a5a00;
  --rm-warn-soft: #f7ecd8;
  --rm-warn-line: #d8bc85;
  --rm-bad: #a02c2c;
  --rm-bad-soft: #f7e4e4;
  --rm-bad-line: #d9a3a3;
  --rm-radius-panel: 14px;
  --rm-radius-control: 9px;
  --rm-radius-small: 7px;
  --rm-text: var(--rm-ink);
  --rm-muted: var(--rm-ink-3);
  --rm-border: var(--rm-line);
}

/* ---------- skip link (site's own) ---------- */
.rm-skip {
  position: absolute; left: 12px; top: -64px; z-index: 60;
  background: var(--rm-ink); color: #fff; padding: 12px 18px;
  border-radius: 0 0 var(--rm-radius-small) var(--rm-radius-small);
  font-size: 15px; font-weight: 600; text-decoration: none;
}
.rm-skip:focus { top: 0; }
.rm-skip:focus-visible { outline: 2px solid var(--rm-accent); outline-offset: 2px; }

/* ---------- shell ---------- */
.rm-shell {
  width: min(1120px, 100% - 48px);
  margin-inline: auto;
}

/* ---------- header ---------- */
.rm-header {
  background: var(--rm-surface);
  border-bottom: 1px solid var(--rm-line);
  position: sticky; top: 0; z-index: 40;
}
.rm-header-row {
  display: flex; align-items: center; gap: 28px;
  min-height: 64px;
}
.rm-brand {
  display: inline-flex; align-items: center; gap: 10px;
  color: var(--rm-ink); text-decoration: none;
  font-size: 16px; font-weight: 650; letter-spacing: -0.01em;
  white-space: nowrap;
}
.rm-brand img { display: block; width: 30px; height: 30px; }
.rm-nav { display: flex; align-items: center; gap: 32px; }
.rm-nav a {
  color: var(--rm-ink-2); text-decoration: none;
  font-size: 15px; font-weight: 500;
  padding: 8px 2px;
}
.rm-nav a:hover { color: var(--rm-ink); }
.rm-nav a[aria-current="page"] { color: var(--rm-ink); font-weight: 650; }
.rm-nav a:focus-visible { outline: 2px solid var(--rm-accent); outline-offset: 3px; border-radius: 4px; }
.rm-header-spacer { flex: 1; }
.rm-menu-btn {
  display: none;
  appearance: none; border: 1px solid var(--rm-line-strong);
  background: var(--rm-surface); color: var(--rm-ink);
  border-radius: var(--rm-radius-control);
  min-height: 44px; padding: 0 16px;
  font: inherit; font-size: 15px; font-weight: 600;
  cursor: pointer;
}
.rm-menu-btn:hover { background: var(--rm-surface-2); }
.rm-menu-btn:focus-visible { outline: 2px solid var(--rm-accent); outline-offset: 2px; }
.rm-mobile-nav {
  display: flex; flex-direction: column;
  border-top: 1px solid var(--rm-line);
  background: var(--rm-surface);
  padding: 8px 0 12px;
}
.rm-mobile-nav a {
  color: var(--rm-ink-2); text-decoration: none;
  font-size: 16px; font-weight: 500;
  min-height: 48px; display: flex; align-items: center;
  padding-inline: max(24px, calc((100% - 1120px) / 2 + 0px));
}
.rm-mobile-nav a[aria-current="page"] { color: var(--rm-ink); font-weight: 650; }
.rm-mobile-nav a:hover { color: var(--rm-ink); }

@media (max-width: 720px) {
  .rm-shell { width: min(1120px, 100% - 32px); }
  .rm-nav, .rm-header .rm-desktop-cta { display: none; }
  .rm-header-row { justify-content: space-between; gap: 12px; }
  .rm-menu-btn { display: inline-flex; align-items: center; }
}

/* ---------- footer ---------- */
.rm-footer {
  background: var(--rm-surface);
  border-top: 1px solid var(--rm-line);
  margin-top: 72px;
  padding-top: 48px; padding-bottom: 40px;
}
.rm-footer-cols {
  display: grid;
  grid-template-columns: minmax(240px, 1.4fr) repeat(3, minmax(120px, 1fr));
  gap: 40px;
}
.rm-footer-brand .rm-brand { font-size: 16px; }
.rm-footer-brand p {
  margin-top: 12px;
  color: var(--rm-ink-3); font-size: 14px; line-height: 1.6;
  max-width: 46ch;
}
.rm-footer-group h2 {
  font-size: 13px; font-weight: 650; letter-spacing: 0.04em;
  text-transform: uppercase; color: var(--rm-ink-3);
  margin: 0 0 12px;
}
.rm-footer-group ul { list-style: none; margin: 0; padding: 0; }
.rm-footer-group li + li { margin-top: 4px; }
.rm-footer-group a {
  color: var(--rm-ink-2); text-decoration: none;
  font-size: 15px; display: inline-block; padding: 6px 0;
  min-height: 32px;
}
.rm-footer-group a:hover { color: var(--rm-accent-deep); text-decoration: underline; }
.rm-footer-group a:focus-visible { outline: 2px solid var(--rm-accent); outline-offset: 2px; border-radius: 4px; }
.rm-footer-small {
  margin-top: 36px; padding-top: 20px;
  border-top: 1px solid var(--rm-line);
}
.rm-footer-small p {
  margin: 0; color: var(--rm-ink-3); font-size: 14px; line-height: 1.6;
}
@media (max-width: 720px) {
  .rm-footer-cols { grid-template-columns: 1fr 1fr; gap: 28px; }
  .rm-footer-brand { grid-column: 1 / -1; }
}

/* ---------- page scaffold ---------- */
.rm-page { background: var(--rm-field); }
.rm-band { background: var(--rm-surface); }
.rm-page-head { padding: 56px 0 8px; }
.rm-page-head h1 {
  margin: 0;
  font-size: clamp(30px, 4vw, 40px);
  font-weight: 700; letter-spacing: -0.02em;
  line-height: 1.15; text-wrap: balance;
  max-width: 24ch;
}
.rm-page-head p {
  margin: 14px 0 0; max-width: 64ch;
  color: var(--rm-ink-2); font-size: 17px; line-height: 1.6;
}
.rm-section { padding: 52px 0; }
.rm-section-band { background: var(--rm-surface); padding: 56px 0; }
.rm-section h2 {
  margin: 0 0 8px;
  font-size: clamp(22px, 2.6vw, 28px);
  font-weight: 700; letter-spacing: -0.015em;
  line-height: 1.25; text-wrap: balance;
}
.rm-section h3 {
  margin: 28px 0 8px;
  font-size: 18px; font-weight: 650; line-height: 1.4;
}
.rm-section p, .rm-section li {
  color: var(--rm-ink-2); font-size: 16px; line-height: 1.7;
}
.rm-section p { margin: 0 0 16px; max-width: 72ch; }
.rm-section p:last-child { margin-bottom: 0; }
.rm-section ul, .rm-section ol { margin: 0 0 16px; padding-left: 22px; max-width: 72ch; }
.rm-section li + li { margin-top: 8px; }
.rm-section a { color: var(--rm-accent-deep); text-decoration: underline; text-underline-offset: 2px; }
.rm-section a:hover { color: var(--rm-ink); }
.rm-lead { color: var(--rm-ink); font-size: 18px; line-height: 1.6; max-width: 64ch; }
.rm-crumbs { font-size: 14px; color: var(--rm-ink-3); margin: 0 0 18px; }
.rm-crumbs a { color: var(--rm-ink-3); text-decoration: none; }
.rm-crumbs a:hover { color: var(--rm-ink); text-decoration: underline; }

/* ---------- buttons (one filled primary, one outlined secondary) ---------- */
.rm-btn {
  display: inline-flex; align-items: center; justify-content: center; gap: 8px;
  min-height: 52px; padding: 0 26px;
  border-radius: var(--rm-radius-control);
  font: inherit; font-size: 16px; font-weight: 650;
  text-decoration: none; cursor: pointer;
  border: 1px solid transparent;
  transition: background-color 0.15s ease, border-color 0.15s ease, color 0.15s ease;
}
.rm-btn:focus-visible { outline: 2px solid var(--rm-accent); outline-offset: 3px; }
.rm-btn-primary { background: var(--rm-accent); color: #fff; border-color: var(--rm-accent); }
.rm-btn-primary:hover { background: var(--rm-accent-deep); border-color: var(--rm-accent-deep); }
.rm-btn-primary:active { background: #7a3a07; border-color: #7a3a07; }
.rm-btn-primary[aria-disabled="true"] {
  background: #d8b48f; border-color: #d8b48f; color: #fff8f1;
  cursor: not-allowed;
}
.rm-btn-secondary {
  background: var(--rm-surface); color: var(--rm-ink);
  border-color: var(--rm-line-strong);
}
.rm-btn-secondary:hover { background: var(--rm-surface-2); border-color: var(--rm-ink-3); }
.rm-btn-secondary:active { background: var(--rm-line); }
.rm-btn-sm { min-height: 40px; padding: 0 16px; font-size: 15px; }
.rm-btn-block { width: 100%; }

/* ---------- cards ---------- */
.rm-card {
  background: var(--rm-surface);
  border-radius: var(--rm-radius-panel);
  padding: 26px 28px;
}
.rm-card-accent { border-left: 4px solid var(--rm-accent); }
.rm-cards { display: grid; gap: 20px; grid-template-columns: repeat(auto-fit, minmax(240px, 1fr)); }
.rm-cards h3 { margin: 0 0 8px; font-size: 17px; font-weight: 650; color: var(--rm-ink); }
.rm-cards p { margin: 0; font-size: 15px; line-height: 1.65; color: var(--rm-ink-2); max-width: none; }

/* ---------- lists of steps ---------- */
.rm-steps { counter-reset: rmstep; list-style: none; margin: 0; padding: 0; max-width: 76ch; }
.rm-steps li {
  counter-increment: rmstep;
  position: relative; padding-left: 44px;
  color: var(--rm-ink-2); font-size: 16px; line-height: 1.7;
}
.rm-steps li::before {
  content: counter(rmstep);
  position: absolute; left: 0; top: 1px;
  width: 28px; height: 28px; border-radius: 50%;
  background: var(--rm-accent-soft); color: var(--rm-accent-deep);
  border: 1px solid #e8d3b4;
  font-size: 14px; font-weight: 700;
  display: flex; align-items: center; justify-content: center;
}
.rm-steps li + li { margin-top: 16px; }
.rm-steps strong { color: var(--rm-ink); font-weight: 650; }

/* ---------- FAQ ---------- */
.rm-faq { max-width: 76ch; }
.rm-faq details {
  background: var(--rm-surface);
  border-radius: var(--rm-radius-small);
  padding: 4px 20px;
}
.rm-faq details + details { margin-top: 10px; }
.rm-faq summary {
  cursor: pointer; list-style: none;
  padding: 16px 0; min-height: 44px;
  font-size: 16px; font-weight: 650; color: var(--rm-ink);
  display: flex; align-items: center; justify-content: space-between; gap: 16px;
}
.rm-faq summary::-webkit-details-marker { display: none; }
.rm-faq summary::after {
  content: "+"; font-size: 22px; font-weight: 500; color: var(--rm-accent-deep);
  flex: none;
}
.rm-faq details[open] summary::after { content: "\\2212"; }
.rm-faq summary:hover { color: var(--rm-accent-deep); }
.rm-faq summary:focus-visible { outline: 2px solid var(--rm-accent); outline-offset: -2px; border-radius: 6px; }
.rm-faq details p {
  margin: 0 0 18px; color: var(--rm-ink-2);
  font-size: 16px; line-height: 1.7; max-width: 72ch;
}

/* ---------- closing action ---------- */
.rm-closing {
  background: var(--rm-surface);
  border-radius: var(--rm-radius-panel);
  padding: 36px 40px;
  display: flex; align-items: center; justify-content: space-between; gap: 28px;
  flex-wrap: wrap;
}
.rm-closing h2 { margin: 0; font-size: 24px; font-weight: 700; letter-spacing: -0.01em; }
.rm-closing p { margin: 8px 0 0; color: var(--rm-ink-2); font-size: 16px; max-width: 60ch; }

/* ---------- tables ---------- */
.rm-table-wrap { overflow-x: auto; border-radius: var(--rm-radius-panel); }
.rm-table { width: 100%; border-collapse: collapse; font-size: 15px; }
.rm-table th, .rm-table td {
  text-align: left; padding: 14px 16px;
  border-bottom: 1px solid var(--rm-line);
}
.rm-table thead th {
  background: var(--rm-surface-2); color: var(--rm-ink);
  font-weight: 650; font-size: 14px;
}
.rm-table td { color: var(--rm-ink-2); line-height: 1.55; }
.rm-table tbody th { color: var(--rm-ink); font-weight: 600; background: var(--rm-surface); }
.rm-table tr:last-child th, .rm-table tr:last-child td { border-bottom: 0; }

/* ---------- forms ---------- */
.rm-field { display: block; margin-bottom: 18px; }
.rm-label {
  display: block; margin-bottom: 7px;
  font-size: 15px; font-weight: 650; color: var(--rm-ink);
}
.rm-input, .rm-textarea, .rm-select {
  width: 100%; min-height: 52px;
  padding: 13px 16px;
  background: var(--rm-surface);
  border: 1px solid var(--rm-line-strong);
  border-radius: var(--rm-radius-control);
  font: inherit; font-size: 16px; color: var(--rm-ink);
}
.rm-textarea { min-height: 150px; resize: vertical; line-height: 1.6; }
.rm-input::placeholder, .rm-textarea::placeholder { color: #8b98a6; }
.rm-input:hover, .rm-textarea:hover { border-color: var(--rm-ink-3); }
.rm-input:focus, .rm-textarea:focus, .rm-select:focus {
  outline: 2px solid var(--rm-accent); outline-offset: 1px;
  border-color: var(--rm-accent);
}
.rm-hint { margin: 7px 0 0; font-size: 14px; color: var(--rm-ink-3); line-height: 1.5; }
.rm-status { margin: 16px 0 0; font-size: 15px; line-height: 1.6; min-height: 1.6em; }
.rm-status[data-tone="ok"] { color: #1d6b3f; }
.rm-status[data-tone="error"] { color: #a12717; }
.rm-form { max-width: 640px; }

/* ---------- contact page layout ---------- */
.rm-contact-grid {
  display: grid; gap: 40px;
  grid-template-columns: minmax(0, 1fr) minmax(0, 1.4fr);
  align-items: start;
}
.rm-contact-grid .rm-card p { font-size: 15px; }
@media (max-width: 860px) {
  .rm-contact-grid { grid-template-columns: 1fr; }
}
.rm-contact-meta dt { font-size: 13px; font-weight: 650; text-transform: uppercase; letter-spacing: 0.04em; color: var(--rm-ink-3); }
.rm-contact-meta dd { margin: 4px 0 18px; font-size: 16px; color: var(--rm-ink-2); line-height: 1.6; }

/* ---------- policy page ---------- */
.rm-policy { max-width: 74ch; }
.rm-policy .rm-section { padding: 40px 0; }
.rm-updated { font-size: 14px; color: var(--rm-ink-3); margin: 10px 0 0; }

/* ---------- responsive ---------- */
@media (max-width: 720px) {
  .rm-page-head { padding-top: 40px; }
  .rm-section { padding: 40px 0; }
  .rm-section-band { padding: 40px 0; }
  .rm-closing { padding: 28px 24px; }
  .rm-card { padding: 22px 20px; }
  .rm-footer { margin-top: 56px; }
}
@media (prefers-reduced-motion: reduce) {
  .rm-btn { transition: none; }
}

/* ---------- home status note + tiers + doc pages ---------- */
.rm-status-note { margin: 22px auto 0; max-width: 68ch; text-align: center; color: var(--rm-ink-2); font-size: 15px; line-height: 1.6; padding-inline: 16px; }
.rm-lede { color: var(--rm-ink-2); font-size: 16px; line-height: 1.7; max-width: 70ch; margin: 0 0 4px; }
.rm-page-body { padding-bottom: 24px; }
.rm-tiers { display: grid; gap: 20px; grid-template-columns: repeat(auto-fit, minmax(240px, 1fr)); margin-top: 28px; align-items: stretch; }
.rm-tier { background: var(--rm-surface); border-radius: var(--rm-radius-panel); padding: 28px; display: flex; flex-direction: column; gap: 10px; }
.rm-tier-name { margin: 0; font-size: 18px; font-weight: 700; color: var(--rm-ink); }
.rm-tier-price { margin: 0; font-size: 30px; font-weight: 700; letter-spacing: -0.02em; color: var(--rm-ink); }
.rm-tier-note { margin: 0; color: var(--rm-ink-2); font-size: 15px; line-height: 1.6; }
.rm-tier-soon { margin: 0; color: var(--rm-ink-3); font-size: 14px; }
.rm-tier-current { border: 2px solid var(--rm-accent); }
.rm-tier-current .rm-btn { margin-top: auto; }
.rm-tier-paid { border-left: 4px solid var(--rm-accent-line); }
/* doc (legal) pages */
.rm-doc { max-width: 76ch; }
.rm-doc-title { font-size: clamp(26px, 3.4vw, 34px); font-weight: 700; letter-spacing: -0.02em; line-height: 1.2; text-wrap: balance; margin: 0; }
.rm-doc-hero { padding: 52px 0 8px; }
.rm-doc-hero .rm-doc-lede { margin: 14px 0 0; color: var(--rm-ink-2); font-size: 16px; line-height: 1.65; }
.rm-doc-closing { margin: 40px 0 8px; padding: 24px 28px; background: var(--rm-surface-2); border-radius: var(--rm-radius-panel); }
.rm-doc-closing p { margin: 0; color: var(--rm-ink-2); font-size: 15px; line-height: 1.65; }
.rm-afterhead { padding-top: 8px; }
/* workbench + audit states (tool) */
.rm-workbench { background: var(--rm-surface); border: 1px solid var(--rm-line); border-radius: var(--rm-radius-panel); padding: 24px; }
.rm-audit { display: grid; gap: 24px; grid-template-columns: minmax(0, 1.1fr) minmax(0, 1fr); align-items: start; }
.rm-dropzone, .rm-dropinner { min-width: 0; }
.rm-resultcol, .rm-inputcol { min-width: 0; }
.rm-empty { color: var(--rm-ink-3); font-size: 15px; line-height: 1.6; }
.rm-progress { height: 10px; border-radius: 999px; background: var(--rm-surface-2); overflow: hidden; }
.rm-download { margin-top: 14px; }
.rm-sample { font-size: 14px; }
.rm-localnote { color: var(--rm-ink-3); font-size: 13px; line-height: 1.5; }
.rm-visuallyhidden { position: absolute; width: 1px; height: 1px; margin: -1px; padding: 0; overflow: hidden; clip: rect(0 0 0 0); white-space: nowrap; border: 0; }
.rm-warn { color: #8a5a00; }
.rm-error { color: #a12717; }
.rm-ok { color: #1d6b3f; }
@media (max-width: 860px) { .rm-audit { grid-template-columns: 1fr; } }

/* ---------- section cards grid + result table ---------- */
.rm-cards-grid { display: grid; gap: 16px; grid-template-columns: repeat(auto-fit, minmax(230px, 1fr)); align-items: stretch; }
.rm-cards-grid .rm-card { margin: 0; }
.rm-result-table { width: 100%; border-collapse: collapse; font-size: 15px; line-height: 1.5; }
.rm-result-table th, .rm-result-table td { text-align: left; padding: 10px 14px 10px 0; border-bottom: 1px solid var(--rm-line); vertical-align: top; }
.rm-result-table thead th { font-size: 13px; font-weight: 600; letter-spacing: 0.02em; color: var(--rm-ink-3); text-transform: none; padding-bottom: 8px; }
.rm-result-table tbody tr:last-child th, .rm-result-table tbody tr:last-child td { border-bottom: 0; }
.rm-result-table td.rm-warn, .rm-result-table td.rm-error { font-weight: 600; }
.rm-afterhead { padding-top: 8px; }
.rm-aside-head { margin: 0 0 10px; font-size: 15px; font-weight: 700; color: var(--rm-ink); }
.rm-quiet-list { margin: 0; padding-left: 1.1em; color: var(--rm-ink-2); font-size: 15px; line-height: 1.65; }
.rm-quiet-list li + li { margin-top: 8px; }
.rm-contact-grid { display: grid; gap: 18px; grid-template-columns: repeat(auto-fit, minmax(240px, 1fr)); }
.rm-form-card { background: var(--rm-surface); border-radius: var(--rm-radius-panel); padding: 26px 28px; }
.rm-form-card h3 { margin: 0 0 6px; font-size: 18px; }
.rm-form-card p { margin: 0 0 14px; color: var(--rm-ink-2); font-size: 15px; line-height: 1.6; }
.rm-field { display: flex; flex-direction: column; gap: 6px; margin-bottom: 14px; }
.rm-field label { font-size: 14px; font-weight: 600; color: var(--rm-ink); }
.rm-field input, .rm-field textarea { font: inherit; font-size: 15px; color: var(--rm-ink); background: var(--rm-bg); border: 1px solid var(--rm-line); border-radius: var(--rm-radius-control); padding: 10px 12px; min-height: 44px; }
.rm-field textarea { min-height: 132px; resize: vertical; line-height: 1.6; }
.rm-field input:hover, .rm-field textarea:hover { border-color: var(--rm-ink-3); }
.rm-field input:focus-visible, .rm-field textarea:focus-visible { outline: 2px solid var(--rm-accent); outline-offset: 1px; border-color: var(--rm-accent); }
.rm-form-status { margin: 12px 0 0; font-size: 15px; line-height: 1.6; min-height: 1.2em; }
.rm-form-status[data-state="error"] { color: var(--rm-error); }
.rm-form-status[data-state="ok"] { color: var(--rm-ok); }
.rm-form-status[data-state="pending"] { color: var(--rm-ink-2); }
.rm-price-row { display: flex; align-items: baseline; gap: 10px; flex-wrap: wrap; }
.rm-price-was { color: var(--rm-ink-3); text-decoration: line-through; font-size: 15px; }
.rm-faq-item summary { cursor: pointer; }
.rm-faq-item summary:hover { color: var(--rm-accent); }
.rm-faq-item summary:focus-visible { outline: 2px solid var(--rm-accent); outline-offset: 3px; border-radius: 4px; }
.rm-faq-item[open] summary { color: var(--rm-accent); }
.rm-sr-status { position: absolute; width: 1px; height: 1px; margin: -1px; padding: 0; overflow: hidden; clip: rect(0 0 0 0); white-space: nowrap; border: 0; }

/* ---------- audit tool: file states, result table rows, after panel ---------- */
.rm-dropicon { color: var(--rm-ink-3); }
.rm-droptext { margin: 8px 0 0; font-size: 15px; line-height: 1.5; color: var(--rm-ink-2); overflow-wrap: anywhere; }
.rm-dropmeta { margin: 4px 0 0; font-size: 13px; line-height: 1.5; color: var(--rm-ink-3); overflow-wrap: anywhere; font-variant-numeric: tabular-nums; }
.rm-quiet { font: inherit; font-size: 14px; font-weight: 600; color: var(--rm-ink-2); background: transparent; border: 1px solid var(--rm-line); border-radius: var(--rm-radius-control); padding: 9px 14px; min-height: 40px; cursor: pointer; text-decoration: underline; text-underline-offset: 3px; }
.rm-quiet:hover { color: var(--rm-ink); border-color: var(--rm-ink-3); background: var(--rm-surface-2); }
.rm-quiet:focus-visible { outline: 2px solid var(--rm-accent); outline-offset: 2px; }
.rm-quiet:active { color: var(--rm-ink); background: var(--rm-surface-2); }
.rm-row-empty td, .rm-row-empty th { color: var(--rm-ink-3); font-style: italic; font-weight: 400; }
.rm-after { margin-top: 26px; padding-top: 20px; border-top: 1px solid var(--rm-line); }
.rm-afterhead { margin: 0 0 6px; font-size: 17px; font-weight: 700; color: var(--rm-ink); }
.rm-resolution { margin: 10px 0 0; font-size: 15px; line-height: 1.6; color: var(--rm-ink-2); }
.rm-removed { margin: 14px 0 0; display: grid; gap: 6px 18px; grid-template-columns: repeat(auto-fit, minmax(180px, 1fr)); font-size: 14px; line-height: 1.55; }
.rm-removed dt { color: var(--rm-ink-3); font-weight: 600; }
.rm-removed dd { margin: 0; color: var(--rm-ink); overflow-wrap: anywhere; }

/* ---------- result arrival + price count-up (motion with a job) ---------- */
@keyframes rm-rise { from { opacity: 0; transform: translateY(10px); } to { opacity: 1; transform: none; } }
.rm-result-arrive { animation: rm-rise 280ms ease-out both; }
.rm-price-value { display: inline-block; }
.rm-price-count { animation: rm-rise 200ms ease-out; }
@media (prefers-reduced-motion: reduce) {
  .rm-result-arrive, .rm-price-count { animation: none; }
}
@media (max-width: 720px) {
  .rm-form-card { padding: 22px 20px; }
  .rm-result-table th, .rm-result-table td { padding-right: 10px; font-size: 14px; }
}
`;

export {};
