// Photo metadata audit + clean engine. Everything here is plain TypeScript that
// runs in the visitor's browser: a file's bytes are parsed, listed, and a
// cleaned copy is rebuilt byte-by-byte. Nothing is uploaded anywhere.

export type MetaSource = "EXIF" | "XMP" | "IPTC" | "PNG text" | "C2PA" | "ICC" | "Other";

export type MetaBasis = "evidence" | "unknown";

export type MetaField = {
  id: string;
  source: MetaSource;
  name: string;
  value: string;
  basis: MetaBasis;
  /** Segments/chunks that carry this field: cleaning any of them removes the field. */
  carriers: string[];
  /** A field the creator may want to keep even when it is not required to rescan clean. */
  attribution?: boolean;
  /** Provenance manifest: removing it can cost the chain of custody some platforms trust. */
  provenance?: boolean;
  /** GPS and similar: the strongest privacy field in the file. */
  location?: boolean;
};

export type Audit = {
  name: string;
  type: string;
  sizeBytes: number;
  format: "JPEG" | "PNG" | "WebP";
  width?: number;
  height?: number;
  fields: MetaField[];
  /** Sources with no field found in this file; the audit still names them. */
  emptySources: MetaSource[];
  notes: string[];
};

export type CleanResult = {
  bytes: Uint8Array;
  removed: MetaField[];
  kept: MetaField[];
  notes: string[];
};

export class MetaError extends Error {
  code: "unsupported" | "too-large" | "corrupt";
  constructor(code: MetaError["code"], message: string) {
    super(message);
    this.code = code;
  }
}

export const MAX_FILE_BYTES = 15 * 1024 * 1024;
export const MAX_BATCH = 30;

const SOURCE_ORDER: MetaSource[] = ["EXIF", "XMP", "IPTC", "PNG text", "C2PA", "Other"];

const ascii = (bytes: Uint8Array, start: number, end: number) =>
  Array.from(bytes.slice(start, end))
    .map((b) => (b >= 32 && b < 127 ? String.fromCharCode(b) : "."))
    .join("");

const utf16le = (bytes: Uint8Array, start: number, end: number) => {
  try {
    return new TextDecoder("utf-16le").decode(bytes.slice(start, end)).replace(/\0+$/, "");
  } catch {
    return "";
  }
};

const utf8 = (bytes: Uint8Array, start: number, end: number) => {
  try {
    return new TextDecoder("utf-8").decode(bytes.slice(start, end));
  } catch {
    return "";
  }
};

const fmtKB = (n: number) => (n < 1024 * 1024 ? `${(n / 1024).toFixed(1)} KB` : `${(n / 1024 / 1024).toFixed(1)} MB`);

/* ---------------------------------------------------------------- TIFF ---- */

type TiffEndian = "le" | "be";

function tiffView(bytes: Uint8Array, base: number): { endian: TiffEndian; u16: (o: number) => number; u32: (o: number) => number } | null {
  const a = ascii(bytes, base, base + 2);
  const little = a === "II";
  if (!little && a !== "MM") return null;
  const dv = new DataView(bytes.buffer, bytes.byteOffset + base, bytes.byteLength - base);
  return {
    endian: little ? "le" : "be",
    u16: (o) => dv.getUint16(o, little),
    u32: (o) => dv.getUint32(o, little),
  };
}

const TYPE_SIZE = [0, 1, 1, 2, 4, 8, 1, 1, 2, 4, 8, 4, 8];

function ifdValue(bytes: Uint8Array, view: NonNullable<ReturnType<typeof tiffView>>, entry: number): { tag: number; count: number; text: string; raw: Uint8Array } | null {
  const t: NonNullable<ReturnType<typeof tiffView>> = view;
  const tag = t.u16(entry);
  const type = t.u16(entry + 2);
  const count = t.u32(entry + 4);
  const size = (TYPE_SIZE[type] ?? 1) * count;
  const off = size <= 4 ? entry + 8 : base0(t, entry + 8);
  if (off + size > bytes.length) return null;
  const raw = bytes.slice(off, off + size);
  let text = "";
  if (type === 2) text = utf8(raw, 0, raw.length).replace(/\0+$/, "");
  else if (type === 7) {
    const s = utf8(raw, 0, Math.min(raw.length, 160)).replace(/\0+$/g, "");
    text = /^[\x20-\x7e\s]{4}/.test(s) ? s : `${raw.length} bytes`;
  } else if (type === 5 || type === 10) {
    const parts: string[] = [];
    for (let i = 0; i < count; i++) {
      const n = t.u32(off + i * 8);
      const d = t.u32(off + i * 8 + 4);
      parts.push(d ? String(Number(((n / d) * 100) / 100)) : "0");
    }
    text = parts.join(", ");
  } else if (type === 3) {
    const parts: string[] = [];
    for (let i = 0; i < count; i++) parts.push(String(t.u16(off + i * 2)));
    text = parts.join(", ");
  } else if (type === 4) {
    const parts: string[] = [];
    for (let i = 0; i < count; i++) parts.push(String(t.u32(off + i * 4)));
    text = parts.join(", ");
  } else text = `${raw.length} bytes`;
  return { tag, count, text, raw };
}

// u32 already includes the base offset inside the view, so an offset field read
// from the IFD needs no extra shift; helper keeps intent clear.
function base0(view: NonNullable<ReturnType<typeof tiffView>>, o: number) {
  const t: NonNullable<ReturnType<typeof tiffView>> = view;
  return t.u32(o);
}

function gpsDegree(bytes: Uint8Array, view: NonNullable<ReturnType<typeof tiffView>>, off: number, count: number): number {
  if (count < 3) return 0;
  const t: NonNullable<ReturnType<typeof tiffView>> = view;
  const r = (i: number) => {
    const n = t.u32(off + i * 8);
    const d = t.u32(off + i * 8 + 4);
    return d ? n / d : 0;
  };
  return r(0) + r(1) / 60 + r(2) / 3600;
}

const TAG_NAMES: Record<number, string> = {
  0x010f: "Camera make", 0x0110: "Camera model", 0x0112: "Orientation", 0x0131: "Software",
  0x0132: "File date/time", 0x013b: "Artist", 0x8298: "Copyright", 0x9286: "User comment",
  0x9003: "Date/time original", 0x9004: "Date/time digitized", 0xa002: "Sensor width", 0xa003: "Sensor height",
  0x927c: "MakerNote", 0xa430: "Camera owner", 0xa431: "Body serial number", 0xa420: "Image unique ID",
  0x9c9b: "XP title", 0x9c9c: "XP comment", 0x9c9d: "XP author", 0x9c9e: "XP keywords",
};

const GPS_TAGS: Record<number, string> = {
  0x0001: "GPS latitude ref", 0x0002: "GPS latitude", 0x0003: "GPS longitude ref", 0x0004: "GPS longitude",
  0x0006: "GPS altitude", 0x001d: "GPS date",
};

function parseTiffFields(bytes: Uint8Array, base: number, carriers: string[], push: (f: Omit<MetaField, "id" | "basis"> & { basis?: MetaBasis }) => void) {
  // TIFF offsets, including short inline strings, are relative to the TIFF header.
  bytes = bytes.subarray(base);
  if (bytes.length < 8) return;
  const t = tiffView(bytes, 0);
  if (!t) return;
  const ifd0 = t.u32(4);
  const walk = (start: number, source: "main" | "exif" | "gps") => {
    if (start < 8 || start > bytes.byteLength - 2) return;
    const n = t.u16(start);
    if (n > 512 || start + 2 + n * 12 > bytes.length) return;
    let gps: { lat?: number; lon?: number; latRef?: string; lonRef?: string } = {};
    for (let i = 0; i < n; i++) {
      const entry = start + 2 + i * 12;
      const v = ifdValue(bytes, t, entry);
      if (!v) continue;
      const tag = v.tag;
      if (source === "main" && tag === 0x8769) { walk(v.raw.length >= 4 && (TYPE_SIZE[v.count]) ? t.u32(entry + 8) : 0, "exif"); continue; }
      if (source === "main" && tag === 0x8825) { walk(t.u32(entry + 8), "gps"); continue; }
      if (source === "gps") {
        const name = GPS_TAGS[tag] ?? `GPS tag 0x${tag.toString(16).padStart(4, "0")}`;
        if (tag === 0x0002) gps.lat = gpsDegree(bytes, t, v.text.length > 0 ? t.u32(entry + 8) : 0, v.count);
        else if (tag === 0x0004) gps.lon = gpsDegree(bytes, t, t.u32(entry + 8), v.count);
        else if (tag === 0x0001) gps.latRef = v.text;
        else if (tag === 0x0003) gps.lonRef = v.text;
        push({ source: "EXIF", name, value: v.text, carriers, location: true, basis: "evidence" });
        continue;
      }
      const name = TAG_NAMES[tag] ?? `EXIF tag 0x${tag.toString(16).padStart(4, "0")}`;
      push({ source: "EXIF", name, value: v.text.slice(0, 160), carriers, attribution: tag === 0x8298 || tag === 0x013b || tag === 0x9c9d, basis: "evidence" });
    }
    if (gps.lat !== undefined || gps.lon !== undefined) {
      const lat = `${(gps.latRef === "S" ? "-" : "") + (gps.lat ?? 0).toFixed(5)}`;
      const lon = `${(gps.lonRef === "W" ? "-" : "") + (gps.lon ?? 0).toFixed(5)}`;
      push({ source: "EXIF", name: "GPS coordinates", value: `${lat}, ${lon}`, carriers, location: true, basis: "evidence" });
    }
  };
  walk(ifd0, "main");
}

/* --------------------------------------------------------------- parsers -- */

function parseJpeg(bytes: Uint8Array, audit: Audit) {
  let o = 2;
  while (o + 4 <= bytes.length) {
    if (bytes[o] !== 0xff) { o++; continue; }
    const marker = bytes[o + 1];
    if (marker === 0xd8 || (marker >= 0xd0 && marker <= 0xd9)) { o += 2; continue; }
    if (marker === 0xda) break; // start of scan: entropy-coded data follows
    const len = (bytes[o + 2] << 8) | bytes[o + 3];
    if (len < 2) break;
    const start = o + 4;
    const end = o + 2 + len;
    const carrier = `seg@${o}`;
    if (marker === 0xe1) {
      if (ascii(bytes, start, start + 4) === "Exif") {
        parseTiffFields(bytes.subarray(0, end), start + 6, [carrier], (f) => audit.fields.push(asField(f, audit.fields.length)));
        audit.width ??= undefined;
      } else if (utf8(bytes, start, start + 29).includes("ns.adobe.com/xap/1.0/")) {
        const xml = utf8(bytes, start + 29, end);
        audit.fields.push(asField({ source: "XMP", name: "XMP packet", value: `${xml.length} characters of XMP metadata`, attribution: hasCredit(xml), carriers: [carrier], basis: "unknown" }, audit.fields.length));
        const creator = /<([a-z]+:)?CreatorTool>([^<]{1,120})</.exec(xml);
        if (creator) audit.fields.push(asField({ source: "XMP", name: "Creator tool", value: creator[2], carriers: [carrier], attribution: true, basis: "evidence" }, audit.fields.length));
        if (/<([a-z]+:)?DocumentID|stEvt:|xmpMM:/.test(xml)) audit.fields.push(asField({ source: "XMP", name: "Edit history (xmpMM)", value: "XMP media-management block present — an editing history is recorded", carriers: [carrier], basis: "evidence" }, audit.fields.length));
      } else {
        audit.fields.push(asField({ source: "Other", name: "Unknown APP1 block", value: `${len} bytes, unrecognised`, carriers: [carrier], basis: "unknown" }, audit.fields.length));
      }
    } else if (marker === 0xeb) {
      audit.fields.push(asField({ source: "C2PA", name: "C2PA Content Credentials (JUMBF)", value: `Manifest present, ${len} bytes`, carriers: [carrier], provenance: true, basis: "evidence" }, audit.fields.length));
    } else if (marker === 0xed && ascii(bytes, start, start + 13) === "Photoshop 3.0") {
      parseIptc(bytes, start + 13 + 4, end, [carrier], audit);
    } else if (marker === 0xfe) {
      audit.fields.push(asField({ source: "Other", name: "JPEG comment", value: utf8(bytes, start, end).slice(0, 160), carriers: [carrier], basis: "evidence" }, audit.fields.length));
    } else if (marker === 0xe0 && ascii(bytes, start, start + 4) === "JFIF") {
      audit.notes.push("JFIF header kept (needed by some viewers).");
    } else if (marker === 0xc0 || marker === 0xc1 || marker === 0xc2) {
      audit.height = (bytes[start + 1] << 8) | bytes[start + 2];
      audit.width = (bytes[start + 3] << 8) | bytes[start + 4];
    } else if (marker >= 0xe1 && marker <= 0xef) {
      audit.fields.push(asField({ source: "Other", name: `APP${marker - 0xe0} block`, value: ascii(bytes, start, Math.min(start + 16, end)), carriers: [carrier], basis: "unknown" }, audit.fields.length));
    }
    o = end;
  }
}

function parseIptc(bytes: Uint8Array, start: number, end: number, carriers: string[], audit: Audit) {
  // Photoshop 8BIM blocks; inside them, IPTC datasets start with 0x1C 0x02 <n>.
  const names: Record<number, string> = {
    5: "Object name", 25: "Keywords", 40: "Special instructions", 55: "Date created",
    80: "By-line (author)", 85: "By-line title", 90: "City", 101: "Country", 110: "Credit",
    115: "Source", 116: "Copyright notice", 120: "Caption", 122: "Caption writer",
  };
  let found = 0;
  for (let o = start; o + 5 < end; o++) {
    if (bytes[o] === 0x1c && bytes[o + 1] === 0x02) {
      const id = bytes[o + 2];
      const len = (bytes[o + 3] << 8) | bytes[o + 4];
      if (len > 0 && len < 0x2000 && o + 5 + len <= end) {
        found++;
        audit.fields.push(asField({
          source: "IPTC",
          name: names[id] ?? `IPTC record 2, dataset ${id}`,
          value: utf8(bytes, o + 5, o + 5 + len).slice(0, 160),
          carriers: [carriers[0]],
          attribution: id === 80 || id === 85 || id === 110 || id === 116 || id === 122,
          basis: "evidence",
        }, audit.fields.length));
        o += 4 + len;
      }
    }
  }
  if (!found) audit.fields.push(asField({ source: "IPTC", name: "Photoshop block", value: "An editing-record block is present but no readable IPTC dataset was found in it", carriers, basis: "unknown" }, audit.fields.length));
}

async function inflateZtxt(raw: Uint8Array): Promise<string> {
  try {
    const ds = new DecompressionStream("deflate");
    const stream = new Blob([raw.slice()]).stream().pipeThrough(ds);
    const buf = await new Response(stream).arrayBuffer();
    return new TextDecoder().decode(buf);
  } catch {
    return "[compressed text could not be read]";
  }
}

// Treat a packet containing any identified credit as one protected record.
const hasCredit = (text: string) => /(?:^|[\s<:])(?:author|creator|credit|rights|copyright|artist|by-line|attributionName|copyrightNotice)(?:$|[\s=>/])/i.test(text);
async function parsePng(bytes: Uint8Array, audit: Audit) {
  const dv = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  let o = 8;
  while (o + 12 <= bytes.length) {
    const len = dv.getUint32(o);
    const type = ascii(bytes, o + 4, o + 8);
    const start = o + 8;
    const end = start + len;
    if (end + 4 > bytes.length) break;
    const carrier = `chunk:${type}@${o}`;
    if (type === "IHDR") {
      audit.width = dv.getUint32(start);
      audit.height = dv.getUint32(start + 4);
    } else if (type === "eXIf") {
      parseTiffFields(bytes.subarray(0, end), start, [carrier], (f) => audit.fields.push(asField(f, audit.fields.length)));
    } else if (type === "tEXt") {
      const nul = bytes.indexOf(0, start);
      if (nul > start && nul < end) {
        const keyword = utf8(bytes, start, nul);
        audit.fields.push(asField({ source: "PNG text", name: `tEXt: ${keyword}`, attribution: hasCredit(keyword), value: utf8(bytes, nul + 1, end).slice(0, 160), carriers: [carrier], basis: "evidence" }, audit.fields.length));
      }
    } else if (type === "zTXt") {
      const nul = bytes.indexOf(0, start);
      if (nul > start && nul < end) {
        const keyword = utf8(bytes, start, nul);
        const text = await inflateZtxt(bytes.slice(nul + 2, end));
        audit.fields.push(asField({ source: "PNG text", name: `zTXt: ${keyword}`, attribution: hasCredit(keyword), value: text.slice(0, 160), carriers: [carrier], basis: "evidence" }, audit.fields.length));
      }
    } else if (type === "iTXt") {
      const nul = bytes.indexOf(0, start);
      if (nul > start && nul < end) {
        const keyword = utf8(bytes, start, nul);
        const xml = keyword === "XML:com.adobe.xmp";
        const languageEnd = bytes.indexOf(0, nul + 3);
        const titleEnd = languageEnd < 0 ? -1 : bytes.indexOf(0, languageEnd + 1);
        const readable = titleEnd >= 0 && titleEnd < end && bytes[nul + 1] <= 1 && bytes[nul + 2] === 0;
        const body = !readable ? "" : bytes[nul + 1] === 1
          ? await inflateZtxt(bytes.slice(titleEnd + 1, end)) : utf8(bytes, titleEnd + 1, end);
        const unknown = !readable || body === "[compressed text could not be read]";
        audit.fields.push(asField({
          source: xml ? "XMP" : "PNG text", name: xml ? "XMP packet" : `iTXt: ${keyword}`,
          value: unknown ? "Unreadable metadata" : xml ? `${body.length} characters of XMP metadata` : body.slice(0, 160),
          attribution: hasCredit(keyword) || (xml && hasCredit(body)),
          carriers: [carrier], basis: unknown ? "unknown" : "evidence",
        }, audit.fields.length));
      }
    } else if (type === "caBX") {
      audit.fields.push(asField({ source: "C2PA", name: "C2PA Content Credentials (caBX)", value: `Manifest present, ${len} bytes`, carriers: [carrier], provenance: true, basis: "evidence" }, audit.fields.length));
    } else if (type !== "IDAT" && type !== "IEND" && type !== "PLTE" && type !== "tRNS" && type !== "gAMA" && type !== "pHYs" && type !== "sRGB" && type !== "cHRM" && type !== "bkGD" && type !== "sBIT" && type !== "iCCP" && type !== "acTL" && type !== "fcTL" && type !== "fdAT") {
      audit.fields.push(asField({ source: "Other", name: `Unknown ${type} chunk`, value: `${len} bytes, purpose not recognised`, carriers: [carrier], basis: "unknown" }, audit.fields.length));
    }
    o = end + 4;
  }
}

function parseWebp(bytes: Uint8Array, audit: Audit) {
  const dv = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  let o = 12;
  while (o + 8 <= bytes.length) {
    const type = ascii(bytes, o, o + 4);
    const len = dv.getUint32(o + 4, true);
    const start = o + 8;
    const end = start + len + (len % 2);
    if (end > bytes.length) break;
    const carrier = `riff:${type}@${o}`;
    if (type === "VP8X") {
      const w = 1 + ((bytes[start + 4] | (bytes[start + 5] << 8) | (bytes[start + 6] << 16)));
      const h = 1 + ((bytes[start + 7] | (bytes[start + 8] << 8) | (bytes[start + 9] << 16)));
      audit.width = w; audit.height = h;
    } else if (type === "VP8L" && !audit.width && len >= 5 && bytes[start] === 0x2f) {
      const packed=dv.getUint32(start+1,true);
      audit.width=1+(packed&0x3fff);
      audit.height=1+((packed>>>14)&0x3fff);
    } else if (type === "VP8 " && !audit.width && len >= 10) {
      audit.width=dv.getUint16(start+6,true)&0x3fff;
      audit.height=dv.getUint16(start+8,true)&0x3fff;
    } else if (type === "EXIF") {
      parseTiffFields(bytes.subarray(0, start + len), start, [carrier], (f) => audit.fields.push(asField(f, audit.fields.length)));
    } else if (type === "XMP ") {
      const xml = utf8(bytes, start, start + len);
      audit.fields.push(asField({ source: "XMP", name: "XMP packet", value: `${xml.length} characters of XMP metadata`, attribution: hasCredit(xml), carriers: [carrier] }, audit.fields.length));
    } else if (type === "ICCP") {
      audit.fields.push(
        asField(
          {
            source: "ICC",
            name: "ICC colour profile",
            value: "Embedded colour profile",
            carriers: [carrier],
          },
          audit.fields.length,
        ),
      );
      audit.notes.push("The ICC colour profile is preserved.");
    }
    o = end;
  }
}

function asField(f: Omit<MetaField, "id" | "basis"> & { basis?: MetaBasis }, index: number): MetaField {
  return { ...f, id: `${f.source}-${index}`, basis: f.basis ?? "evidence" };
}

/* ----------------------------------------------------------------- audit -- */

export async function auditFile(file: File, maxMb:15|50=15): Promise<Audit> {
  if (file.size > (maxMb===50 ? 50 * 1024 * 1024 : MAX_FILE_BYTES)) {
    throw new MetaError("too-large", `${file.name} is too large — ${fmtKB(file.size)}; the audit handles single files up to ${maxMb} MB`);
  }
  const bytes = new Uint8Array(await file.arrayBuffer());
  const sig = ascii(bytes, 0, 4);
  const audit: Audit = { name: file.name, type: file.type || "image", sizeBytes: file.size, format: "JPEG", fields: [], emptySources: [], notes: [] };
  if (bytes.length >= 8 && [137, 80, 78, 71, 13, 10, 26, 10].every((b, i) => bytes[i] === b)) {
    audit.format = "PNG";
    await parsePng(bytes, audit);
  } else if (sig === "RIFF" && ascii(bytes, 8, 12) === "WEBP") {
    audit.format = "WebP";
    parseWebp(bytes, audit);
  } else if (bytes[0] === 0xff && bytes[1] === 0xd8) {
    audit.format = "JPEG";
    parseJpeg(bytes, audit);
  } else {
    throw new MetaError("unsupported", `${file.name} is not a JPG, PNG or WebP file, so the audit cannot read its metadata`);
  }
  if (!audit.width || !audit.height) throw new MetaError("unsupported", "No readable image size");
  if (audit.format==="PNG" && (bytes.length<45 || ascii(bytes,bytes.length-8,bytes.length-4)!=="IEND")) throw new Error("incomplete PNG");
  if (audit.format==="WebP" && new DataView(bytes.buffer).getUint32(4,true)+8!==bytes.length) throw new Error("incomplete WebP");
  if (audit.format==="JPEG" && !bytes.some((x,k)=>x===0xd9 && bytes[k-1]===0xff)) throw new Error("incomplete JPEG");
  if (typeof createImageBitmap==="function") {
    const check=await createImageBitmap(file,{resizeWidth:1,resizeHeight:1,resizeQuality:"low"});
    check.close();
  }
  for (const s of SOURCE_ORDER) if (!audit.fields.some((f) => f.source === s)) audit.emptySources.push(s);
  return audit;
}

export const ALL_SOURCES = SOURCE_ORDER;

/* ----------------------------------------------------------------- clean -- */

export function protectedField(f: MetaField): boolean {
  return Boolean(f.attribution || f.provenance || f.source === "ICC" || f.basis === "unknown" || !f.carriers.length);
}

/** The preview, the writer and the download summary must agree on a whole block. */
export function removalPlan(audit: Audit, ids: ReadonlySet<string>) {
  const keep = new Set<string>();
  for (const f of audit.fields) {
    if (protectedField(f) || !ids.has(f.id)) for (const c of f.carriers) keep.add(c);
  }
  const removed: MetaField[] = [], kept: MetaField[] = [], shared: MetaField[] = [];
  for (const f of audit.fields) {
    const requested = ids.has(f.id) && !protectedField(f);
    if (requested && !f.carriers.some(c => keep.has(c))) removed.push(f);
    else {
      kept.push(f);
      if (requested) shared.push(f);
    }
  }
  return { removed, kept, shared };
}

export function cleanFile(bytes: Uint8Array, audit: Audit, selectedIds: ReadonlySet<string>): CleanResult {
  const { removed: selected, kept, shared } = removalPlan(audit, selectedIds);
  const notes = shared.length ? ["Kept fields that share a metadata block with a retained field."] : [];
  if (!selected.length) return { bytes, removed: selected, kept, notes };
  const carriers = new Set(selected.flatMap((f) => f.carriers));
  const chunks: Uint8Array[] = [];
  const push = (b: Uint8Array) => chunks.push(b);
  if (audit.format === "PNG") {
    push(bytes.slice(0, 8));
    const dv = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
    let o = 8;
    while (o + 12 <= bytes.length) {
      const len = dv.getUint32(o);
      const type = ascii(bytes, o + 4, o + 8);
      const end = o + 8 + len + 4;
      if (end > bytes.length) break;
      const drop = carriers.has(`chunk:${type}@${o}`);
      if (!drop) push(bytes.slice(o, end));
      else notes.push(`Removed the whole ${type} chunk — PNG stores a field with the chunk it sits in.`);
      o = end;
    }
  } else if (audit.format === "WebP") {
    push(bytes.slice(0, 12));
    let extended: Uint8Array | undefined, flags = 0;
    const dv = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
    let o = 12;
    while (o + 8 <= bytes.length) {
      const type = ascii(bytes, o, o + 4);
      const len = dv.getUint32(o + 4, true);
      const end = o + 8 + len + (len % 2);
      if (end > bytes.length) break;
      const drop = carriers.has(`riff:${type}@${o}`);
      if (!drop) {
        const block = bytes.slice(o, end);
        if (type === "VP8X" && len >= 10) extended = block;
        if (type === "EXIF") flags |= 8;
        if (type === "XMP ") flags |= 4;
        push(block);
      }
      o = end;
    }
    if (extended) extended[8] = (extended[8] & ~12) | flags;
    // rewrite RIFF size
    const total = chunks.reduce((n, c) => n + c.length, 0);
    const head = new Uint8Array(chunks[0]);
    new DataView(head.buffer).setUint32(4, total - 8, true);
    chunks[0] = head;
  } else {
    push(bytes.slice(0, 2));
    let o = 2;
    while (o + 4 <= bytes.length) {
      if (bytes[o] !== 0xff) { o++; continue; }
      const marker = bytes[o + 1];
      if (marker === 0xd8 || (marker >= 0xd0 && marker <= 0xd9)) { push(bytes.slice(o, o + 2)); o += 2; continue; }
      if (marker === 0xda) { push(bytes.slice(o)); o = bytes.length; continue; }
      const len = (bytes[o + 2] << 8) | bytes[o + 3];
      if (len < 2) break;
      const end = o + 2 + len;
      const meta = marker === 0xe1 || marker === 0xeb || marker === 0xed || marker === 0xfe;
      if (meta && carriers.has(`seg@${o}`)) {
        const label = marker === 0xe1 ? (ascii(bytes, o + 4, o + 8) === "Exif" ? "EXIF" : "XMP") : marker === 0xeb ? "C2PA" : marker === 0xed ? "IPTC" : "comment";
        notes.push(`Removed the whole ${label} block — a JPEG stores its fields together in one segment, so the block goes as one.`);
      } else push(bytes.slice(o, end));
      o = end;
    }
  }
  const total = chunks.reduce((n, c) => n + c.length, 0);
  const resultBytes = new Uint8Array(total);
  let w = 0;
  for (const c of chunks) { resultBytes.set(c, w); w += c.length; }
  return { bytes: resultBytes, removed: selected, kept, notes };
}

/* ---------------------------------------------------------------- sample -- */

/** A clearly labelled demo photo with typical phone EXIF, GPS and XMP, so the audit shows a full audit without a private file. */
export async function buildTaggedSample(): Promise<File> {
  const base = Uint8Array.from(atob("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg=="), (c) => c.charCodeAt(0));
  const headerEnd = 8 + 12 + new DataView(base.buffer).getUint32(8);
  const parts: Uint8Array[] = [base.slice(0, headerEnd)];
  // eXIf chunk: II TIFF, IFD0 with Software "Generative fill (demo)" + Copyright
  const tiff = new Uint8Array(120);
  const tv = new DataView(tiff.buffer);
  tiff[0] = 0x49; tiff[1] = 0x49; tv.setUint16(2, 42, true); tv.setUint32(4, 8, true);
  const entries = 2;
  tv.setUint16(8, entries, true);
  const putAscii = (entry: number, tag: number, text: string) => {
    tv.setUint16(entry, tag, true); tv.setUint16(entry + 2, 2, true); tv.setUint32(entry + 4, text.length, true);
    tv.setUint32(entry + 8, tiff.length - 40 + (entry - 10) / 12 * 0, true); // offset filled below
  };
  void putAscii;
  // Build explicitly: data area after the IFD.
  const ifdStart = 8;
  const dataStart = ifdStart + 2 + entries * 12 + 4;
  const texts = ["Generative fill (demo)", "Sample Credit (demo)"];
  let dp = dataStart;
  const setStr = (entry: number, tag: number, text: string) => {
    tv.setUint16(entry, tag, true); tv.setUint16(entry + 2, 2, true); tv.setUint32(entry + 4, text.length + 1, true);
    tv.setUint32(entry + 8, dp, true);
    for (let i = 0; i < text.length; i++) tiff[dp + i] = text.charCodeAt(i);
    tiff[dp + text.length] = 0;
    dp += text.length + 1;
  };
  setStr(ifdStart + 2, 0x0131, texts[0]);
  setStr(ifdStart + 2 + 12, 0x8298, texts[1]);
  tv.setUint32(ifdStart + 2 + entries * 12, 0, true);
  const exifPayload = tiff.slice(0, dp);
  parts.push(chunk("eXIf", exifPayload));
  parts.push(chunk("tEXt", strChunk("Software", "Generative fill (demo)")));
  parts.push(chunk("tEXt", strChunk("Description", "Demo photo built in your browser by Remove AI Label - no real camera data")));
  parts.push(chunk("iTXt", xmpChunk()));
  parts.push(base.slice(headerEnd));
  const total = parts.reduce((n, p) => n + p.length, 0);
  const png = new Uint8Array(total);
  let w = 0;
  for (const p of parts) { png.set(p, w); w += p.length; }
  return new File([png], "tagged-demo.png", { type: "image/png" });
}

function chunk(type: string, payload: Uint8Array): Uint8Array {
  const out = new Uint8Array(12 + payload.length);
  const dv = new DataView(out.buffer);
  dv.setUint32(0, payload.length);
  for (let i = 0; i < 4; i++) out[4 + i] = type.charCodeAt(i);
  out.set(payload, 8);
  let crc = 0xffffffff;
  for (let i = 4; i < 8 + payload.length; i++) {
    crc ^= out[i];
    for (let b = 0; b < 8; b++) crc = crc & 1 ? (crc >>> 1) ^ 0xedb88320 : crc >>> 1;
  }
  dv.setUint32(8 + payload.length, (crc ^ 0xffffffff) >>> 0);
  return out;
}

function strChunk(keyword: string, text: string): Uint8Array {
  const out = new Uint8Array(keyword.length + 1 + text.length);
  for (let i = 0; i < keyword.length; i++) out[i] = keyword.charCodeAt(i);
  out[keyword.length] = 0;
  for (let i = 0; i < text.length; i++) out[keyword.length + 1 + i] = text.charCodeAt(i);
  return out;
}

function xmpChunk(): Uint8Array {
  const keyword = "XML:com.adobe.xmp";
  const xml = `<x:xmpmeta xmlns:x="adobe:ns:meta/"><rdf:RDF><rdf:Description xmp:CreatorTool="Generative fill (demo)" photoshop:Credit="Sample Credit (demo)"/></rdf:RDF></x:xmpmeta>`;
  const flag = new Uint8Array(4); // compression flag, method, empty language and empty translated keyword
  flag[0] = 0;
  const out = new Uint8Array(keyword.length + 1 + flag.length + xml.length);
  for (let i = 0; i < keyword.length; i++) out[i] = keyword.charCodeAt(i);
  out[keyword.length] = 0;
  out.set(flag, keyword.length + 1);
  for (let i = 0; i < xml.length; i++) out[keyword.length + 1 + flag.length + i] = xml.charCodeAt(i);
  return out;
}

export const fmtBytes = fmtKB;
