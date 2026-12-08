import type { SongMapV2Error } from './validation-v2-types';

/** SRS IM1: decimal MB of UTF-8 JSON, excluding audio. */
export const MAX_SONG_MAP_BYTES = 5_000_000;
/** Root object/array counts as level 1; scalar values do not add a level. */
export const MAX_SONG_MAP_DEPTH = 32;

function problem(rule: 'JSON' | 'V8', message: string): SongMapV2Error[] {
  return [{ rule, path: '/', message }];
}

// No Buffer/TextEncoder dependency: this also runs in the browser and Hermes.
function utf8Bytes(text: string): number {
  let bytes = 0;
  for (let i = 0; i < text.length; i += 1) {
    const code = text.charCodeAt(i);
    if (code < 0x80) bytes += 1;
    else if (code < 0x800) bytes += 2;
    else if (
      code >= 0xd800 &&
      code <= 0xdbff &&
      text.charCodeAt(i + 1) >= 0xdc00 &&
      text.charCodeAt(i + 1) <= 0xdfff
    ) {
      bytes += 4;
      i += 1;
    } else bytes += 3;
    if (bytes > MAX_SONG_MAP_BYTES) break;
  }
  return bytes;
}

/** Check resource limits before JSON.parse allocates the full document. */
export function checkJsonText(text: string): SongMapV2Error[] {
  if (typeof text !== 'string') return problem('JSON', 'song map must be JSON text');
  if (text.length > MAX_SONG_MAP_BYTES || utf8Bytes(text) > MAX_SONG_MAP_BYTES) {
    return problem('V8', `song map exceeds ${MAX_SONG_MAP_BYTES} UTF-8 bytes`);
  }
  let depth = 0;
  let inString = false;
  let escaped = false;
  for (let i = 0; i < text.length; i += 1) {
    const char = text[i];
    if (inString) {
      if (escaped) escaped = false;
      else if (char === '\\') escaped = true;
      else if (char === '"') inString = false;
    } else if (char === '"') inString = true;
    else if (char === '{' || char === '[') {
      depth += 1;
      if (depth > MAX_SONG_MAP_DEPTH) {
        return problem('V8', `song map exceeds ${MAX_SONG_MAP_DEPTH} nesting levels`);
      }
    } else if (char === '}' || char === ']') depth -= 1;
  }
  return [];
}

/** Bound in-memory drafts too, before Ajv or JSON.stringify can recurse. */
export function checkJsonValue(data: unknown): SongMapV2Error[] {
  let bytes = 0;
  let errors: SongMapV2Error[] = [];
  const ancestors = new Set<object>();
  const count = (value: number) => {
    bytes += value;
    if (bytes > MAX_SONG_MAP_BYTES) {
      errors = problem('V8', `song map exceeds ${MAX_SONG_MAP_BYTES} UTF-8 bytes`);
    }
  };
  const countString = (value: string) => {
    if (value.length > MAX_SONG_MAP_BYTES) count(value.length);
    else count(utf8Bytes(JSON.stringify(value)));
  };
  const visit = (value: unknown, depth: number): void => {
    if (errors.length) return;
    if (value === null) count(4);
    else if (typeof value === 'string') countString(value);
    else if (typeof value === 'boolean') count(value ? 4 : 5);
    else if (typeof value === 'number' && Number.isFinite(value)) count(String(value).length);
    else if (typeof value === 'object') {
      if (depth > MAX_SONG_MAP_DEPTH) {
        errors = problem('V8', `song map exceeds ${MAX_SONG_MAP_DEPTH} nesting levels`);
        return;
      }
      const proto: unknown = Object.getPrototypeOf(value);
      if (
        ancestors.has(value) ||
        'toJSON' in value ||
        (Array.isArray(value)
          ? proto !== Array.prototype
          : proto !== Object.prototype && proto !== null)
      ) {
        errors = problem('JSON', 'song map must contain only acyclic JSON values');
        return;
      }
      ancestors.add(value);
      count(2); // braces/brackets
      const keys = Array.isArray(value) ? [] : Object.keys(value);
      const length = Array.isArray(value) ? value.length : keys.length;
      count(Math.max(0, length - 1)); // commas; no allocation for sparse/oversized arrays
      for (let i = 0; i < length && !errors.length; i += 1) {
        const key = Array.isArray(value) ? String(i) : keys[i]!;
        const descriptor = Object.getOwnPropertyDescriptor(value, key);
        if (!descriptor || !('value' in descriptor)) {
          errors = problem(
            'JSON',
            'song map must contain only JSON data, without getters or sparse arrays',
          );
          break;
        }
        if (!Array.isArray(value)) {
          countString(key);
          count(1); // colon
        }
        visit(descriptor.value, depth + 1);
      }
      ancestors.delete(value);
    } else errors = problem('JSON', 'song map must contain only finite JSON values');
  };
  try {
    visit(data, 1);
  } catch {
    return problem('JSON', 'song map could not be read as JSON data');
  }
  return errors;
}
