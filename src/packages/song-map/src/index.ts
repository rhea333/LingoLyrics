export type { SongMap, Line, Word, Annotation, RightsEntry, License } from './types';
export { validateSongMap } from './validate';
export type { SongMapError, ValidationResult } from './validate';
export { default as songMapSchema } from '../schema/song-map.schema.json';
