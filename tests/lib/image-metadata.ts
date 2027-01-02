// What an image file holds besides the picture, as fixed labels (never its contents). The JPEG and
// PNG rules check the masters in src/assets/ (tests/unit/images.test.ts); all four formats check the
// files the build writes to dist/ (tests/e2e/images.spec.ts). Each is an allowlist of the parts that
// only draw the image: anything else, such as EXIF (where GPS positions live), XMP, a colour
// profile, a comment or an AI content credential, is a problem, and so is anything after the end.
// JPEG markers that only draw the image: the frame headers (SOF0 to SOF15 apart from the three
// codes that are not frames), the Huffman, arithmetic and quantisation tables, the restart
// interval and the scan header. APP0 is allowed only as the plain JFIF header: exactly its 16
// bytes, with no thumbnail (a thumbnail is a second picture, which could show what the crop left
// out).
export const JPEG_ALLOWED = new Set([
  0xc0, 0xc1, 0xc2, 0xc3, 0xc5, 0xc6, 0xc7, 0xc9, 0xca, 0xcb, 0xcd, 0xce, 0xcf, 0xc4, 0xcc, 0xdb,
  0xdd, 0xda,
]);
const hex = (n: number) => n.toString(16).toUpperCase().padStart(2, '0');

/** What a JPEG holds besides the image, as fixed labels. */
export const jpegProblems = (b: Uint8Array): string[] => {
  if (b[0] !== 0xff || b[1] !== 0xd8) return ['not a JPEG'];
  const problems: string[] = [];
  let i = 2;
  for (;;) {
    if (i + 1 >= b.length) return [...problems, 'no end of image'];
    if (b[i] !== 0xff) return [...problems, 'broken segment'];
    while (b[i + 1] === 0xff) i++;
    const m = b[i + 1] ?? 0;
    if (m === 0xd9) {
      // The end of the image: nothing may follow it.
      return i + 2 === b.length ? problems : [...problems, 'data after the end of the image'];
    }
    const len = ((b[i + 2] ?? 0) << 8) | (b[i + 3] ?? 0);
    if (len < 2 || i + 2 + len > b.length) return [...problems, 'broken segment'];
    if (m === 0xe0) {
      const id = String.fromCharCode(...b.subarray(i + 4, i + 9));
      if (id !== 'JFIF\0') problems.push('APP0 that is not JFIF');
      else if (len !== 16 || b[i + 16] !== 0 || b[i + 17] !== 0) {
        problems.push('JFIF header with a thumbnail or extra data');
      }
    } else if (!JPEG_ALLOWED.has(m)) {
      problems.push(`segment ${hex(m)}`);
    }
    i += 2 + len;
    if (m === 0xda) {
      // The scan's image data runs to the next marker (a 0xFF that is not a stuffed 0x00 or a
      // restart marker).
      while (i + 1 < b.length) {
        const next = b[i + 1] ?? 0;
        if (b[i] === 0xff && next !== 0x00 && (next < 0xd0 || next > 0xd7)) break;
        i++;
      }
    }
  }
};

// PNG chunks that only draw the image.
export const PNG_ALLOWED = new Set(['IHDR', 'PLTE', 'tRNS', 'IDAT', 'IEND']);
export const PNG_SIGNATURE = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];

/** What a PNG holds besides the image, as fixed labels. */
export const pngProblems = (b: Uint8Array): string[] => {
  if (!PNG_SIGNATURE.every((v, k) => b[k] === v)) return ['not a PNG'];
  const problems: string[] = [];
  let i = 8;
  while (i + 8 <= b.length) {
    const size = new DataView(b.buffer, b.byteOffset, b.byteLength).getUint32(i);
    const type = String.fromCharCode(...b.subarray(i + 4, i + 8));
    if (!/^[A-Za-z]{4}$/.test(type) || i + 12 + size > b.length) {
      return [...problems, 'broken chunk'];
    }
    if (!PNG_ALLOWED.has(type)) problems.push(`chunk ${type}`);
    i += 12 + size;
    if (type === 'IEND') {
      return i === b.length ? problems : [...problems, 'data after the end of the image'];
    }
  }
  return [...problems, 'no end of image'];
};

/** What an image master holds besides the image; only JPEG and PNG masters are allowed. */
export const imageProblems = (name: string, b: Uint8Array): string[] => {
  if (/\.jpe?g$/i.test(name)) return jpegProblems(b);
  if (/\.png$/i.test(name)) return pngProblems(b);
  return ['not a JPEG or PNG master'];
};

// WebP chunks that only draw a still image: the lossy and lossless bitstreams, the extended header
// and alpha. EXIF, XMP and ICCP (a colour profile) are refused, and so are animation frames (the
// site has none, and a frame's own chunks would go unread).
export const WEBP_ALLOWED = new Set(['VP8 ', 'VP8L', 'VP8X', 'ALPH']);

/** What a WebP holds besides the image, as fixed labels. */
export const webpProblems = (b: Uint8Array): string[] => {
  const tag = (at: number) => String.fromCharCode(...b.subarray(at, at + 4));
  if (b.length < 12 || tag(0) !== 'RIFF' || tag(8) !== 'WEBP') return ['not a WebP'];
  const view = new DataView(b.buffer, b.byteOffset, b.byteLength);
  const end = 8 + view.getUint32(4, true);
  if (end !== b.length) return ['data after the end of the image'];
  const problems: string[] = [];
  for (let i = 12; i < end;) {
    if (i + 8 > end) return [...problems, 'broken chunk'];
    const type = tag(i);
    const size = view.getUint32(i + 4, true);
    if (i + 8 + size > end) return [...problems, 'broken chunk'];
    if (!WEBP_ALLOWED.has(type)) problems.push(`chunk ${type.trim()}`);
    i += 8 + size + (size % 2);
  }
  return problems;
};

// AVIF boxes that only draw the image (ISO base media): the file type, the metadata box with its
// handler, item locations, item list, primary item, item references, properties and their links,
// and the image data. Inside, every item must be an image (av01, or a grid of them): an Exif or an
// XMP (mime) item is refused, and so is a colour profile (a colr box of type prof or rICC).
const AVIF_TOP = new Set(['ftyp', 'meta', 'mdat']);
// (No data-information or item-data box: sharp writes neither, and their contents would go unread.)
const AVIF_META = new Set(['hdlr', 'iloc', 'iinf', 'pitm', 'iref', 'iprp']);
const AVIF_PROPERTIES = new Set([
  'av1C',
  'ispe',
  'pixi',
  'colr',
  'auxC',
  'pasp',
  'clap',
  'irot',
  'imir',
]);
const AVIF_ITEMS = new Set(['av01', 'grid']);

/** What an AVIF holds besides the image, as fixed labels. */
export const avifProblems = (b: Uint8Array): string[] => {
  const view = new DataView(b.buffer, b.byteOffset, b.byteLength);
  const tag = (at: number) => String.fromCharCode(...b.subarray(at, at + 4));
  const problems: string[] = [];
  // Each box: its size (a 64-bit size when the 32-bit one is 1), its type, then its contents.
  const boxes = (
    start: number,
    end: number,
    each: (type: string, body: number, next: number) => void,
  ) => {
    for (let i = start; i < end;) {
      if (i + 8 > end) return problems.push('broken box');
      let size = view.getUint32(i);
      let head = 8;
      if (size === 1) {
        if (i + 16 > end) return problems.push('broken box');
        size = Number(view.getBigUint64(i + 8));
        head = 16;
      }
      if (size < head || i + size > end) return problems.push('broken box');
      each(tag(i + 4), i + head, i + size);
      i += size;
    }
    return 0;
  };
  if (b.length < 12 || tag(4) !== 'ftyp') return ['not an AVIF'];
  // Exactly one metadata box, with exactly one handler.
  let metas = 0;
  let handlers = 0;
  boxes(0, b.length, (type, body, next) => {
    if (!AVIF_TOP.has(type)) return problems.push(`box ${type}`);
    if (type !== 'meta') return 0;
    metas++;
    return boxes(body + 4, next, (m, mBody, mNext) => {
      if (!AVIF_META.has(m)) return problems.push(`box ${m}`);
      // The handler says what the file holds: a picture (after its version, flags and 4 zero bytes).
      if (m === 'hdlr') {
        handlers++;
        if (mBody + 12 > mNext) return problems.push('broken box');
        if (tag(mBody + 8) !== 'pict') return problems.push('not a picture');
        // Its fixed fields (pre_defined, then 12 reserved bytes) are all zero, so they hide nothing.
        const zero = (from: number, to: number) => b.subarray(from, to).every((v) => v === 0);
        if (!zero(mBody + 4, mBody + 8) || !zero(mBody + 12, mBody + 24)) {
          return problems.push('a handler with data in its fixed fields');
        }
        // Then 12 reserved bytes and its name, which must be empty (one zero byte): a name is
        // free text (Codex PR41-3).
        return mNext === mBody + 25 && b[mBody + 24] === 0 ? 0 : problems.push('a named handler');
      }
      if (m === 'iinf') {
        // A full box, then its entry count (2 bytes in version 0, else 4), then one infe per item.
        const count = b[mBody] === 0 ? 2 : 4;
        return boxes(mBody + 4 + count, mNext, (e, eBody, eNext) => {
          if (e !== 'infe') return problems.push(`box ${e}`);
          // infe version 2 or 3 only: version and flags, the item id (2 or 4 bytes), its protection
          // index (2 bytes), then its type, all inside the entry.
          const version = b[eBody] ?? 0;
          if (version !== 2 && version !== 3)
            return problems.push('an item entry of another version');
          const at = eBody + 4 + (version === 3 ? 4 : 2) + 2;
          if (at + 4 > eNext) return problems.push('broken box');
          const item = tag(at);
          if (!AVIF_ITEMS.has(item)) return problems.push(`item ${item.trim()}`);
          // Then the item's name, which must be empty (one zero byte), and nothing else.
          return eNext === at + 5 && b[at + 4] === 0 ? 0 : problems.push('a named item');
        });
      }
      if (m !== 'iprp') return 0;
      return boxes(mBody, mNext, (p, pBody, pNext) => {
        if (p !== 'ipco') return p === 'ipma' ? 0 : problems.push(`box ${p}`);
        return boxes(pBody, pNext, (c, cBody) => {
          if (!AVIF_PROPERTIES.has(c)) return problems.push(`property ${c}`);
          const kind = tag(cBody);
          return c === 'colr' && kind !== 'nclx' ? problems.push('a colour profile') : 0;
        });
      });
    });
  });
  if (metas !== 1 || handlers !== 1) problems.push('not one metadata box with one handler');
  return problems;
};

/** What a built image holds besides the image, by its kind; only these four kinds are expected. */
export const builtImageProblems = (name: string, b: Uint8Array): string[] => {
  if (/\.webp$/i.test(name)) return webpProblems(b);
  if (/\.avif$/i.test(name)) return avifProblems(b);
  return imageProblems(name, b);
};

/** A JPEG's width and height from its frame header (SOF0 to SOF15, not the three non-frame codes). */
export const jpegSize = (b: Uint8Array): { width: number; height: number } | null => {
  if (b[0] !== 0xff || b[1] !== 0xd8) return null;
  for (let i = 2; i + 9 < b.length;) {
    if (b[i] !== 0xff) return null;
    // Fill bytes before a marker, as jpegProblems allows.
    while (b[i + 1] === 0xff) i++;
    const m = b[i + 1] ?? 0;
    const len = ((b[i + 2] ?? 0) << 8) | (b[i + 3] ?? 0);
    if (m >= 0xc0 && m <= 0xcf && m !== 0xc4 && m !== 0xc8 && m !== 0xcc) {
      return {
        height: ((b[i + 5] ?? 0) << 8) | (b[i + 6] ?? 0),
        width: ((b[i + 7] ?? 0) << 8) | (b[i + 8] ?? 0),
      };
    }
    if (m === 0xda || len < 2) return null;
    i += 2 + len;
  }
  return null;
};
