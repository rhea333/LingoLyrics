export type { SongMap, Line, Word, RightsEntry, License } from './types';
export { validateSongMap } from './validate';
export type { SongMapError, ValidationResult } from './validate';
export { default as songMapSchema } from '../schema/song-map.schema.json';

// Proposed v2 authoring format. The existing v1 PoC API remains unchanged.
export type {
  SongMapV2,
  SongMetadataV2,
  SongLineV2,
  SongWordV2,
  SongAnnotationV2,
  AnnotationTargetV2,
  SourceCreditV2,
  ExportRecordV2,
} from './types-v2';
export {
  validateSongMapV2Structure,
  validateSongMapV2,
  AUDIO_DURATION_TOLERANCE_SECONDS,
} from './validate-v2';
export type {
  V2Result,
  V2ValidationOptions,
  V2ValidationPolicy,
  V2IOOptions,
  SongMapAudioFacts,
  SongMapV2Error,
  SongMapV2Rule,
} from './validation-v2-types';
export { parseSongMapV2, serializeSongMapV2 } from './io-v2';
export type { V2ExportResult } from './io-v2';
export { MAX_SONG_MAP_BYTES, MAX_SONG_MAP_DEPTH } from './json-limits';
export { migratePoCMapToV2 } from './migrate-v1';
export type { V2MigrationDetails } from './migrate-v1';
export { default as songMapV2Schema } from '../schema/song-map-v2.schema.json';
