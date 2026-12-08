import type { SongMapError } from './validate';
import type { SongMapV2 } from './types-v2';

export type SongMapV2Rule =
  | 'JSON'
  | 'SCHEMA'
  | 'V1'
  | 'V2'
  | 'V3'
  | 'V4'
  | 'V5'
  | 'V6'
  | 'V7'
  | 'V8'
  | 'IN5'
  | 'LINE_ID'
  | 'WORD_OFFSETS'
  | 'ANNOTATION_TARGET';

/** Stable rule identifiers and JSON pointers shared by import and export. */
export interface SongMapV2Error extends SongMapError {
  rule: SongMapV2Rule;
}

export type V2Result = { ok: true; map: SongMapV2 } | { ok: false; errors: SongMapV2Error[] };

/** Facts from the platform's audio probe (#53), never from map metadata. */
export interface SongMapAudioFacts {
  /** Exact package-relative reference that was probed. */
  path: string;
  exists: boolean;
  decodable: boolean;
  /** Check the resolved file too, including symlinks/archive entries. */
  containedInPackage: boolean;
  /** Decoded duration in seconds; required for decodable audio. */
  durationSeconds?: number;
}

export interface V2ValidationPolicy {
  /** Explicit host policy. Opting into this API does not enable v2 in the learner. */
  supportedMajorVersions: readonly number[];
  /** Check publication eligibility even if metadata.published is still false. */
  requirePublishable?: boolean;
}

export interface V2ValidationOptions extends V2ValidationPolicy {
  audio: SongMapAudioFacts;
}

export interface V2IOOptions extends V2ValidationPolicy {
  /** Called only after map rules and the lexical path check pass. */
  probeAudio: (path: string) => SongMapAudioFacts | Promise<SongMapAudioFacts>;
}
