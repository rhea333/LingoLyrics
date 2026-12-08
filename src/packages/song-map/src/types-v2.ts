// Version 2 is an SRS-aligned authoring format. Version 1 remains the PoC format.
// These records match schema/song-map-v2.schema.json.

export interface SourceCreditV2 {
  origin: string;
  licenceType: string;
  rightsHolder: string;
}

export interface ExportRecordV2 {
  date: string;
  creator: string;
  mapVersion: string;
}

export interface SongMetadataV2 {
  id: string;
  title: string;
  artist: string;
  language: string;
  difficulty: string;
  explicit: boolean;
  audioPath: string;
  /** Duration in seconds. */
  audioDuration: number;
  /** Measured integrated loudness in LUFS. */
  loudness: number;
  source: { audio: SourceCreditV2; lyrics: SourceCreditV2 };
  published: boolean;
  exports: ExportRecordV2[];
}

export interface SongWordV2 {
  text: string;
  reading?: string;
  transliteration?: string;
  translation: string;
  verified: boolean;
  /** Optional audio timing in seconds. */
  startTime?: number;
  endTime?: number;
  /** Optional UTF-16 offsets into the line text for word selection. */
  startOffset?: number;
  endOffset?: number;
}

export interface SongLineV2 {
  lineId: string;
  /** Start and end positions in seconds. */
  startTime: number;
  endTime: number;
  rawText: string;
  translatedText: string;
  words: SongWordV2[];
}

export interface AnnotationTargetV2 {
  lineId: string;
  /** Optional half-open range of word indices within the line. */
  wordStart?: number;
  wordEnd?: number;
}

export interface SongAnnotationV2 {
  target: AnnotationTargetV2;
  translation: string;
  note: string;
  register?: string;
  author: string;
  /** Empty while awaiting review; publication requires a different reviewer. */
  reviewedBy: string;
}

export interface SongMapV2 {
  /** Explicit major version: v1 PoC maps must be migrated, not reinterpreted. */
  schemaVersion: string;
  metadata: SongMetadataV2;
  lines: SongLineV2[];
  annotations: SongAnnotationV2[];
}
