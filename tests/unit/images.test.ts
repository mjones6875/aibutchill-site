// Every image the site ships starts as a master in src/assets/ (the build writes the AVIF and WebP
// copies from it), and each master must carry no metadata: a photo's EXIF can hold where and when
// it was taken and the camera, XMP and comments can hold names and notes, and an AI tool's content
// credential (C2PA) records the tool and its account. An allowlist, not a search for known names:
// each JPEG segment and PNG chunk must be one that only draws the image, and nothing may follow
// the image's end. A failure names the file and the part, never its contents.
import { readdirSync, readFileSync } from 'node:fs';
import { join, resolve, sep } from 'node:path';
import { describe, expect, it } from 'vitest';

const ROOT = resolve(import.meta.dirname, '../..');
const ASSETS = 'src/assets';

// JPEG markers that only draw the image: the frame headers (SOF0 to SOF15 apart from the three
// codes that are not frames), the Huffman, arithmetic and quantisation tables, the restart
// interval and the scan header. APP0 is allowed only as the plain JFIF header: exactly its 16
// bytes, with no thumbnail (a thumbnail is a second picture, which could show what the crop left
// out).
const JPEG_ALLOWED = new Set([
  0xc0, 0xc1, 0xc2, 0xc3, 0xc5, 0xc6, 0xc7, 0xc9, 0xca, 0xcb, 0xcd, 0xce, 0xcf, 0xc4, 0xcc, 0xdb,
  0xdd, 0xda,
]);
const hex = (n: number) => n.toString(16).toUpperCase().padStart(2, '0');

/** What a JPEG holds besides the image, as fixed labels. */
const jpegProblems = (b: Uint8Array): string[] => {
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
const PNG_ALLOWED = new Set(['IHDR', 'PLTE', 'tRNS', 'IDAT', 'IEND']);
const PNG_SIGNATURE = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];

/** What a PNG holds besides the image, as fixed labels. */
const pngProblems = (b: Uint8Array): string[] => {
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
const imageProblems = (name: string, b: Uint8Array): string[] => {
  if (/\.jpe?g$/i.test(name)) return jpegProblems(b);
  if (/\.png$/i.test(name)) return pngProblems(b);
  return ['not a JPEG or PNG master'];
};

// Every image file in src/ and public/, wherever it is: each must be a master in src/assets/, so
// none is shipped without this check (public/ is served byte for byte, never re-encoded).
const IMAGE = /\.(?:jpe?g|png|gif|webp|avif|svg|ico|bmp|tiff?|heic|heif|jxl)$/i;
const imagesIn = (dir: string): string[] =>
  readdirSync(join(ROOT, dir), { recursive: true, withFileTypes: true })
    .filter((d) => !d.isDirectory() && IMAGE.test(d.name))
    .map((d) =>
      join(d.parentPath, d.name)
        .slice(ROOT.length + 1)
        .split(sep)
        .join('/'),
    );

const masters = readdirSync(join(ROOT, ASSETS), { recursive: true, withFileTypes: true })
  .filter((d) => !d.isDirectory())
  .map((d) => join(d.parentPath, d.name).slice(join(ROOT, ASSETS).length + 1));

describe('image masters', () => {
  it('there are masters to check', () => {
    expect(masters.length).toBeGreaterThan(0);
  });

  it('no image sits in src/ or public/ outside src/assets/', () => {
    const stray = [...imagesIn('src'), ...imagesIn('public')].filter(
      (p) => !p.startsWith(`${ASSETS}/`),
    );
    expect(stray, 'images outside src/assets/').toEqual([]);
    expect(imagesIn('src').length, 'the masters are found by name too').toBe(masters.length);
  });

  it.each(masters)('%s carries no metadata', (name) => {
    const b = new Uint8Array(readFileSync(join(ROOT, ASSETS, name)));
    expect(imageProblems(name, b), `${ASSETS}/${name}`).toEqual([]);
  });
});

// Synthetic files, so each rule is proven to refuse what it should. These are segment layouts
// only, not drawable images.
const seg = (marker: number, body: number[]) => [
  0xff,
  marker,
  (body.length + 2) >> 8,
  (body.length + 2) & 0xff,
  ...body,
];
const ascii = (s: string) => [...s].map((c) => c.charCodeAt(0));
const JFIF = seg(0xe0, [...ascii('JFIF\0'), 1, 1, 0, 0, 1, 0, 1, 0, 0]);
const SCAN = [...seg(0xda, [1, 1, 0, 0, 0x3f, 0]), 0x12, 0xff, 0x00, 0x34, 0xff, 0xd0, 0x56];
const jpeg = (...parts: number[][]) => new Uint8Array([0xff, 0xd8, ...parts.flat(), 0xff, 0xd9]);
const chunk = (type: string, body: number[]) => [
  0,
  0,
  body.length >> 8,
  body.length & 0xff,
  ...ascii(type),
  ...body,
  0,
  0,
  0,
  0,
];
const png = (...parts: number[][]) =>
  new Uint8Array([...PNG_SIGNATURE, ...chunk('IHDR', Array(13).fill(0)), ...parts.flat()]);
const END = chunk('IEND', []);

describe('the image metadata check', () => {
  it('accepts a JPEG and a PNG that hold only the image', () => {
    expect(jpegProblems(jpeg(JFIF, seg(0xdb, [0, 1, 2]), seg(0xc2, [8, 0, 1]), SCAN))).toEqual([]);
    // A progressive JPEG: a table and a second scan after the first scan's data.
    expect(jpegProblems(jpeg(JFIF, SCAN, seg(0xc4, [0, 1]), SCAN))).toEqual([]);
    expect(pngProblems(png(chunk('IDAT', [1, 2, 3]), END))).toEqual([]);
  });

  it.each([
    ['EXIF', seg(0xe1, [...ascii('Exif\0\0'), 0x4d, 0x4d])],
    ['XMP', seg(0xe1, ascii('http://ns.adobe.com/xap/1.0/\0<x/>'))],
    ['an ICC profile', seg(0xe2, ascii('ICC_PROFILE\0'))],
    ['a C2PA content credential', seg(0xeb, ascii('JP\0\0jumbc2pa'))],
    ['a comment', seg(0xfe, ascii('taken at home'))],
    ['an APP0 that is not JFIF', seg(0xe0, ascii('JFXX\0thumb'))],
    ['a JFIF thumbnail', seg(0xe0, [...ascii('JFIF\0'), 1, 1, 0, 0, 1, 0, 1, 1, 1, 9, 9, 9])],
    ['bytes after the JFIF header', seg(0xe0, [...ascii('JFIF\0'), 1, 1, 0, 0, 1, 0, 1, 0, 0, 7])],
  ])('refuses a JPEG with %s', (_label, part) => {
    expect(jpegProblems(jpeg(JFIF, part, SCAN)).length).toBeGreaterThan(0);
  });

  it('refuses a JPEG with metadata after the first scan, or data after its end', () => {
    expect(jpegProblems(jpeg(JFIF, SCAN, seg(0xe1, ascii('Exif\0\0')), SCAN))).toEqual([
      'segment E1',
    ]);
    const trailing = new Uint8Array([...jpeg(JFIF, SCAN), ...ascii('Exif')]);
    expect(jpegProblems(trailing)).toEqual(['data after the end of the image']);
    expect(jpegProblems(new Uint8Array([0xff, 0xd8, ...JFIF]))).toEqual(['no end of image']);
  });

  it.each(['tEXt', 'iTXt', 'zTXt', 'eXIf', 'iCCP', 'caBX', 'tIME'])(
    'refuses a PNG with a %s chunk',
    (type) => {
      expect(pngProblems(png(chunk(type, ascii('x')), chunk('IDAT', [1]), END))).toEqual([
        `chunk ${type}`,
      ]);
    },
  );

  it('refuses a PNG with data after its end, and a file that is neither', () => {
    const trailing = new Uint8Array([...png(chunk('IDAT', [1]), END), 1, 2, 3]);
    expect(pngProblems(trailing)).toEqual(['data after the end of the image']);
    expect(imageProblems('photo.webp', new Uint8Array([1, 2]))).toEqual([
      'not a JPEG or PNG master',
    ]);
    expect(imageProblems('photo.jpg', png(END))).toEqual(['not a JPEG']);
  });
});
