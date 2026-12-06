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
export { validateSongMapV2Structure } from './validate-v2';
export type { V2StructureResult } from './validate-v2';
export { migratePoCMapToV2 } from './migrate-v1';
export type { V2MigrationDetails } from './migrate-v1';
export { default as songMapV2Schema } from '../schema/song-map-v2.schema.json';
