import Ajv2020, { type ErrorObject, type ValidateFunction } from 'ajv/dist/2020';
import schema from '../schema/song-map-v2.schema.json';
import type { SongMapError } from './validate';
import type { SongMapV2 } from './types-v2';

/** Structural/schema checks only. SRS semantic rules V1-V8 belong to #58. */
export type V2StructureResult =
  | { ok: true; map: SongMapV2 }
  | { ok: false; errors: SongMapError[] };

let checkSchema: ValidateFunction<SongMapV2> | undefined;

function getSchema(): ValidateFunction<SongMapV2> {
  checkSchema ??= new Ajv2020({ allErrors: true }).compile<SongMapV2>(schema);
  return checkSchema;
}

function asError(error: ErrorObject): SongMapError {
  const path = error.instancePath || '/';
  if (error.keyword === 'additionalProperties') {
    return { path, message: `unknown field "${String(error.params.additionalProperty)}"` };
  }
  return { path, message: error.message ?? 'invalid' };
}

/** Never treats a 1.x PoC map as a valid v2 map. Use migration explicitly. */
export function validateSongMapV2Structure(data: unknown): V2StructureResult {
  const check = getSchema();
  if (!check(data)) {
    return { ok: false, errors: (check.errors ?? []).map(asError) };
  }
  return { ok: true, map: data };
}
