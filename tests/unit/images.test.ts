// Every image the site ships starts as a master in src/assets/ (the build writes the AVIF and WebP
// copies from it), and each master must carry no metadata: a photo's EXIF can hold where and when
// it was taken and the camera, XMP and comments can hold names and notes, and an AI tool's content
// credential (C2PA) records the tool and its account. An allowlist, not a search for known names:
// each JPEG segment and PNG chunk must be one that only draws the image, and nothing may follow
// the image's end. A failure names the file and the part, never its contents.
import { readdirSync, readFileSync } from 'node:fs';
import { join, resolve, sep } from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  PNG_SIGNATURE,
  avifProblems,
  builtImageProblems,
  imageProblems,
  jpegProblems,
  jpegSize,
  pngProblems,
  webpProblems,
} from '../lib/image-metadata';

const ROOT = resolve(import.meta.dirname, '../..');
const ASSETS = 'src/assets';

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

// The built-image checks (tests/e2e/images.spec.ts) on synthetic WebP and AVIF layouts.
const le32 = (n: number) => [n & 0xff, (n >> 8) & 0xff, (n >> 16) & 0xff, (n >>> 24) & 0xff];
const be32 = (n: number) => [(n >>> 24) & 0xff, (n >> 16) & 0xff, (n >> 8) & 0xff, n & 0xff];
const riff = (type: string, body: number[]) => [
  ...ascii(type),
  ...le32(body.length),
  ...body,
  ...(body.length % 2 ? [0] : []),
];
const webp = (...parts: number[][]) => {
  const body = [...ascii('WEBP'), ...parts.flat()];
  return new Uint8Array([...ascii('RIFF'), ...le32(body.length), ...body]);
};
const box = (type: string, body: number[]) => [...be32(body.length + 8), ...ascii(type), ...body];
const full = (type: string, v: number, body: number[]) => box(type, [v, 0, 0, 0, ...body]);
// An item entry as encoders write it: its id, protection index, type, and an empty name (one zero).
const infe = (item: string, name = '') =>
  full('infe', 2, [0, 1, 0, 0, ...ascii(item), ...ascii(name), 0]);
// Shaped as the encoder writes them (tests/lib/image-metadata.ts).
const colr = (kind: string) => box('colr', [...ascii(kind), 0, 1, 0, 13, 0, 1, 0x80]);
const pixi = (channels: number) =>
  box('pixi', [0, 0, 0, 0, channels, ...Array<number>(channels).fill(8)]);
let HANDLER = 'pict';
let HANDLER_NAME = '';
let HANDLER_FILL = 0;
const avif = (items: number[][], props: number[][], extra: number[][] = []) =>
  new Uint8Array([
    ...box('ftyp', ascii('avifmif1')),
    ...full('meta', 0, [
      ...full('hdlr', 0, [
        0,
        0,
        0,
        0,
        ...ascii(HANDLER),
        ...Array<number>(12).fill(HANDLER_FILL),
        ...ascii(HANDLER_NAME),
        0,
      ]),
      ...full('iinf', 0, [0, items.length, ...items.flat()]),
      ...full('pitm', 0, [0, 1]),
      ...box('iprp', [...box('ipco', props.flat()), ...full('ipma', 0, [0, 0, 0, 0])]),
    ]),
    ...extra.flat(),
    ...box('mdat', [1, 2, 3]),
  ]);
const GOOD_PROPS = [
  box('av1C', [0x81, 0, 0, 0]),
  box('ispe', [0, 0, 0, 0, 0, 0, 0, 8, 0, 0, 0, 8]),
  pixi(3),
  colr('nclx'),
];

describe('the built-image metadata check', () => {
  it('accepts a WebP and an AVIF that hold only the image', () => {
    expect(webpProblems(webp(riff('VP8 ', [1, 2, 3])))).toEqual([]);
    expect(
      webpProblems(webp(riff('VP8X', [0, 0, 0, 0]), riff('ALPH', [1]), riff('VP8 ', [1]))),
    ).toEqual([]);
    expect(avifProblems(avif([infe('av01')], GOOD_PROPS))).toEqual([]);
  });

  it.each(['EXIF', 'XMP ', 'ICCP', 'abcd'])('refuses a WebP with a %s chunk', (type) => {
    expect(webpProblems(webp(riff('VP8 ', [1]), riff(type, ascii('x'))))).toEqual([
      `chunk ${type.trim()}`,
    ]);
  });

  it('refuses a WebP with data after its end, a broken chunk, or a file that is not one', () => {
    expect(webpProblems(new Uint8Array([...webp(riff('VP8 ', [1])), 9]))).toEqual([
      'data after the end of the image',
    ]);
    const broken = webp([...ascii('VP8 '), ...le32(99), 1]);
    expect(webpProblems(broken)).toEqual(['broken chunk']);
    expect(webpProblems(new Uint8Array(ascii('RIFF0000WAVE')))).toEqual(['not a WebP']);
  });

  it.each([
    ['an Exif item', [infe('av01'), infe('Exif')], GOOD_PROPS, 'item Exif'],
    ['an XMP item', [infe('av01'), infe('mime')], GOOD_PROPS, 'item mime'],
    ['an ICC colour profile', [infe('av01')], [...GOOD_PROPS, colr('prof')], 'a colour profile'],
    ['a restricted ICC profile', [infe('av01')], [...GOOD_PROPS, colr('rICC')], 'a colour profile'],
    ['an unknown property', [infe('av01')], [...GOOD_PROPS, box('xyzw', [1])], 'property xyzw'],
  ])('refuses an AVIF with %s', (_label, items, props, problem) => {
    expect(avifProblems(avif(items, props))).toEqual([problem]);
  });

  it('refuses an AVIF with an extra box, a broken box, or a file that is not one', () => {
    expect(avifProblems(avif([infe('av01')], GOOD_PROPS, [box('uuid', [1, 2])]))).toEqual([
      'box uuid',
    ]);
    const good = avif([infe('av01')], GOOD_PROPS);
    expect(avifProblems(good.subarray(0, good.length - 2))).toEqual(['broken box']);
    expect(avifProblems(new Uint8Array(ascii('000000000000')))).toEqual(['not an AVIF']);
  });

  it('refuses an AVIF whose handler is not a picture, or an item entry of another version', () => {
    HANDLER = 'meta';
    try {
      expect(avifProblems(avif([infe('av01')], GOOD_PROPS))).toEqual(['not a picture']);
    } finally {
      HANDLER = 'pict';
    }
    const v1 = full('infe', 1, [0, 1, 0, 0, ...ascii('Exif')]);
    const v4 = full('infe', 4, [0, 1, 0, 0, ...ascii('av01')]);
    const short = full('infe', 2, [0, 1, 0, 0, ...ascii('av')]);
    expect(avifProblems(avif([v1], GOOD_PROPS))).toEqual(['an item entry of another version']);
    expect(avifProblems(avif([v4], GOOD_PROPS))).toEqual(['an item entry of another version']);
    expect(avifProblems(avif([short], GOOD_PROPS))).toEqual(['broken box']);
  });

  it('refuses an AVIF with no handler, a short one, or two metadata boxes', () => {
    const meta = (children: number[][]) => full('meta', 0, children.flat());
    const iinf = full('iinf', 0, [0, 1, ...infe('av01')]);
    const ftyp = box('ftyp', ascii('avifmif1'));
    const mdat = box('mdat', [1]);
    expect(avifProblems(new Uint8Array([...ftyp, ...meta([iinf]), ...mdat]))).toEqual([
      'not one metadata box with one handler',
    ]);
    const shortHandler = full('hdlr', 0, [0, 0, 0, 0]);
    expect(
      avifProblems(new Uint8Array([...ftyp, ...meta([shortHandler, iinf]), ...mdat])),
    ).toContain('broken box');
    const good = avif([infe('av01')], GOOD_PROPS);
    // The file's own meta box (between ftyp and its 11-byte mdat), written twice.
    const end = good.length - box('mdat', [1, 2, 3]).length;
    const second = good.subarray(ftyp.length, end);
    expect(avifProblems(new Uint8Array([...good.subarray(0, end), ...second, ...mdat]))).toEqual([
      'not one metadata box with one handler',
    ]);
    expect(
      avifProblems(new Uint8Array([...good.subarray(0, end), ...mdat])),
      'the control',
    ).toEqual([]);
  });

  it('reads a version 3 item entry, a 64-bit box size and an odd-sized WebP chunk', () => {
    // Version 3 has a 4-byte item id before the protection index and the type.
    const v3 = (item: string) => full('infe', 3, [0, 0, 0, 1, 0, 0, ...ascii(item), 0]);
    expect(avifProblems(avif([v3('av01')], GOOD_PROPS))).toEqual([]);
    expect(avifProblems(avif([v3('Exif')], GOOD_PROPS))).toEqual(['item Exif']);
    // A box with a 64-bit size (size field 1, then the real size): the data is still read.
    const big = (type: string, body: number[]) => [
      0,
      0,
      0,
      1,
      ...ascii(type),
      0,
      0,
      0,
      0,
      ...be32(body.length + 16),
      ...body,
    ];
    const good = avif([infe('av01')], GOOD_PROPS);
    expect(avifProblems(new Uint8Array([...good, ...big('mdat', [1, 2])]))).toEqual([]);
    expect(avifProblems(new Uint8Array([...good, ...big('uuid', [1, 2])]))).toEqual(['box uuid']);
    // A chunk with an odd size is padded to an even length.
    expect(webpProblems(webp(riff('VP8 ', [1, 2, 3]), riff('ALPH', [1])))).toEqual([]);
    expect(webpProblems(webp(riff('VP8 ', [1, 2, 3]), riff('ANMF', [1])))).toEqual(['chunk ANMF']);
  });

  it('refuses an AVIF whose handler or item has a name (free text)', () => {
    expect(avifProblems(avif([infe('av01', 'Example Co photo')], GOOD_PROPS))).toEqual([
      'a named item',
    ]);
    HANDLER_NAME = 'taken at Example Co';
    try {
      expect(avifProblems(avif([infe('av01')], GOOD_PROPS))).toEqual(['a named handler']);
    } finally {
      HANDLER_NAME = '';
    }
  });

  it("refuses an AVIF with data in its handler's fixed fields, or a data-information box", () => {
    HANDLER_FILL = 7;
    try {
      expect(avifProblems(avif([infe('av01')], GOOD_PROPS))).toEqual([
        'a handler with data in its fixed fields',
      ]);
    } finally {
      HANDLER_FILL = 0;
    }
    const hdlr = full('hdlr', 0, [0, 0, 0, 0, ...ascii('pict'), ...Array<number>(12).fill(0), 0]);
    const dinf = box('dinf', full('dref', 0, [0, 0, 0, 1, ...full('url ', 0, ascii('home'))]));
    const file = new Uint8Array([
      ...box('ftyp', ascii('avifmif1')),
      ...full('meta', 0, [...hdlr, ...dinf]),
      ...box('mdat', [1]),
    ]);
    expect(avifProblems(file)).toContain('box dinf');
  });

  it("reads a JPEG's size from its frame header, and the social card's", () => {
    const filled = new Uint8Array([
      0xff,
      0xd8,
      ...JFIF,
      0xff,
      ...seg(0xc0, [8, 0, 10, 0, 20, 3]),
      ...SCAN,
      0xff,
      0xd9,
    ]);
    expect(jpegProblems(filled), 'fill bytes are allowed').toEqual([]);
    expect(jpegSize(filled)).toEqual({ width: 20, height: 10 });
    const frame = seg(0xc0, [8, 0x02, 0x76, 0x04, 0xb0, 3]);
    expect(jpegSize(jpeg(JFIF, seg(0xdb, [0, 1]), frame, SCAN))).toEqual({
      width: 1200,
      height: 630,
    });
    expect(jpegSize(jpeg(JFIF, SCAN)), 'no frame before the scan').toBeNull();
    expect(jpegSize(png(END)), 'not a JPEG').toBeNull();
    const card = new Uint8Array(readFileSync(join(ROOT, ASSETS, 'share-card.jpg')));
    expect(jpegSize(card)).toEqual({ width: 1200, height: 630 });
  });

  it.each([
    [
      'an auxiliary-type property, which can carry text',
      box('auxC', [0, 0, 0, 0, ...ascii('urn:x'), 0]),
      'property auxC',
    ],
    [
      'AV1 settings followed by configuration units',
      box('av1C', [0x81, 0, 0, 0, 1, 2, 3, 4]),
      'property av1C of another shape',
    ],
    [
      'a picture size of another length',
      box('ispe', [0, 0, 0, 0, 0, 0, 0, 8]),
      'property ispe of another shape',
    ],
    ['bits for no channels', pixi(0), 'property pixi of another shape'],
    ['bits for five channels', pixi(5), 'property pixi of another shape'],
    [
      'a channel count that does not match its length',
      box('pixi', [0, 0, 0, 0, 3, 8, 8, 8, 9]),
      'property pixi of another shape',
    ],
    [
      'a longer colour description',
      box('colr', [...ascii('nclx'), 0, 1, 0, 13, 0, 1, 0x80, 7]),
      'property colr of another shape',
    ],
    ['a rotation property the encoder never writes', box('irot', [1]), 'property irot'],
  ])('refuses an AVIF with %s', (_label, prop, problem) => {
    expect(avifProblems(avif([infe('av01')], [...GOOD_PROPS, prop]))).toEqual([problem]);
  });

  it('checks each built file by its kind', () => {
    expect(builtImageProblems('a.webp', new Uint8Array([1]))).toEqual(['not a WebP']);
    expect(builtImageProblems('a.avif', new Uint8Array([1]))).toEqual(['not an AVIF']);
    expect(builtImageProblems('a.jpg', new Uint8Array([1]))).toEqual(['not a JPEG']);
    expect(builtImageProblems('a.svg', new Uint8Array([1]))).toEqual(['not a JPEG or PNG master']);
  });
});
