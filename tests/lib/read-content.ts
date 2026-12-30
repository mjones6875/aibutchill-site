// The one reader for the content files in the tests (Codex CX-38). The unit tests and the browser
// tests' copy (tests/e2e/site-copy.ts) read src/content/ only through it, so every entry point
// keeps the same boundary:
// - before anything is opened, the path must be a plain path relative to the repo (no "..", no
//   drive or leading slash, no backslash, no segment ending in a dot), name a regular file with
//   one name (not a link, a folder or a hard link to another file), and resolve inside the repo,
//   so a linked folder can't lead outside it;
// - the file is opened without following a link where the system allows it, the opened file
//   must still be that same regular file, and at most MAX_BYTES are read;
// - it assumes the checkout does not change while the tests run: Node has no open that refuses to
//   leave a folder, so a folder on the path swapped by another process between these checks and
//   the open is outside what a reader can stop (such a process could read the files itself);
// - every failure is a fixed message naming the rule (a schema failure names only the file and
//   the field paths), never any of the file's text.
// This file is a guardrail (scripts/guardrail-paths.txt): a change to it is listed in every PR's
// "Guardrail changes" summary.
import {
  type BigIntStats,
  closeSync,
  constants,
  fstatSync,
  lstatSync,
  openSync,
  readSync,
  realpathSync,
} from 'node:fs';
import { join, resolve, sep } from 'node:path';
import type { z } from 'astro/zod';
import { CONTENT_FILES } from '../../src/lib/content-schema';

export const ROOT = resolve(import.meta.dirname, '../..');
/** The largest file the tests will read through this reader; today's largest is under 10 KB. */
export const MAX_BYTES = 256 * 1024;

// Each segment starts and ends with a letter, digit, _ or -: no ".", "..", hidden name, colon
// (a Windows stream), "~" (a Windows short name), space, or trailing dot (Windows drops it and
// opens another name).
const SEGMENT = '[A-Za-z0-9_-](?:[A-Za-z0-9._-]*[A-Za-z0-9_-])?';
const PLAIN_PATH = new RegExp(`^${SEGMENT}(?:/${SEGMENT})*$`);
// O_NOFOLLOW exists on Linux and macOS; Windows has none, where the checks before and after the
// open (no link, inside the repo, the same file) do the work.
// O_NONBLOCK keeps a path swapped to a pipe after the checks from blocking the run.
export const OPEN_FLAGS =
  constants.O_RDONLY | (constants.O_NOFOLLOW || 0) | (constants.O_NONBLOCK || 0);

/** True if the opened file is the regular, single-named file that was checked before opening. */
export const sameFile = (checked: BigIntStats, opened: BigIntStats): boolean =>
  opened.isFile() &&
  opened.nlink === 1n &&
  opened.dev === checked.dev &&
  opened.ino === checked.ino;

/**
 * True if a resolved path lies inside the resolved root (not the root itself). A root at the top
 * of a drive or the file system (`Z:\` or `/`) already ends in a separator (Codex R22c-2).
 */
export const insideRoot = (real: string, realRoot: string, separator: string = sep): boolean =>
  real.startsWith(realRoot.endsWith(separator) ? realRoot : realRoot + separator) &&
  real !== realRoot;

/** Runs a file-system call, turning any error into one fixed message. */
const fixed = <T>(run: () => T, message: string): T => {
  try {
    return run();
  } catch {
    throw new Error(message);
  }
};

/**
 * Opens the checked file and reads it: the opened file must be the one checked, and no more than
 * MAX_BYTES are read, so a file that grows after the check still fails. Exported for its tests.
 */
export function readOpened(full: string, checked: BigIntStats): string {
  const fd = fixed(
    () => openSync(full, OPEN_FLAGS),
    'content path cannot be opened as a regular file',
  );
  try {
    const opened = fixed(() => fstatSync(fd, { bigint: true }), 'content file cannot be read');
    if (!sameFile(checked, opened)) throw new Error('content file changed while being read');
    const buffer = Buffer.alloc(MAX_BYTES + 1);
    let total = 0;
    for (;;) {
      const count = fixed(
        () => readSync(fd, buffer, total, buffer.length - total, null),
        'content file cannot be read',
      );
      if (count === 0) break;
      total += count;
      if (total > MAX_BYTES) throw new Error('content file is too large');
    }
    return buffer.toString('utf8', 0, total);
  } finally {
    try {
      closeSync(fd);
    } catch {
      // The read's result or its own fixed error stands.
    }
  }
}

/**
 * Reads one text file at a plain path inside root, through every check above. The tests also read
 * repo source files they inspect this way (for example tests/e2e/site-copy.ts).
 */
export function readTextInside(file: string, root: string = ROOT): string {
  if (!PLAIN_PATH.test(file)) throw new Error('content path is not a plain path inside the repo');
  const full = join(root, file);
  const [checked, real, realRoot] = fixed(
    () => [lstatSync(full, { bigint: true }), realpathSync(full), realpathSync(root)] as const,
    'content path cannot be found',
  );
  if (!checked.isFile()) throw new Error('content path is not a regular file');
  if (checked.nlink !== 1n) throw new Error('content file has more than one name');
  if (!insideRoot(real, realRoot)) throw new Error('content path resolves outside the repo');
  return readOpened(full, checked);
}

/**
 * Reads and parses one JSON file at a plain path inside root. `name` labels the invalid-JSON
 * message (for example "the evidence register"); it is chosen by the caller's code, never by data.
 */
export function readJsonInside(
  file: string,
  root: string = ROOT,
  name = 'a content file',
): unknown {
  const raw = readTextInside(file, root);
  try {
    return JSON.parse(raw);
  } catch {
    throw new Error(`${name} is not valid JSON`);
  }
}

/**
 * Where a parsed value breaks its schema: each problem's field path, with the schema's own message
 * for the rules written in src/lib/content-schema.ts (fixed text) and only the kind of problem for
 * the built-in ones (an unknown-field message would name the field). Never a value.
 */
type Issue = {
  readonly path: readonly PropertyKey[];
  readonly code: string;
  readonly message: string;
};
export const schemaProblems = (issues: readonly Issue[]): string =>
  issues
    .map(
      (i) =>
        `${i.path.map(String).join('.') || '(top)'}: ${i.code === 'custom' ? i.message : i.code}`,
    )
    .join('; ');

type ContentFile = keyof typeof CONTENT_FILES;

/** Reads one listed content file through the boundary above and checks it against its schema. */
export function loadContent<F extends ContentFile>(
  file: F,
  root: string = ROOT,
): z.infer<(typeof CONTENT_FILES)[F]> {
  const result = CONTENT_FILES[file].safeParse(readJsonInside(file, root));
  if (!result.success) {
    throw new Error(`${file} does not match its schema: ${schemaProblems(result.error.issues)}`);
  }
  return result.data as z.infer<(typeof CONTENT_FILES)[F]>;
}
