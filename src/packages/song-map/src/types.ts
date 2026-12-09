// mirrors schema/song-map.schema.json, keep both in step

/** licenses the schema allows, PLACEHOLDER while content is pending */
export type License =
  'MIT' | 'CC0-1.0' | 'CC-BY-4.0' | 'CC-BY-SA-4.0' | 'PUBLIC-DOMAIN' | 'PLACEHOLDER';

/** where a piece of content came from and its license */
export interface RightsEntry {
  license: License;
  source: string;
}

/** one word in a line, offsets into line.text */
export interface Word {
  /** utf-16 offset, inclusive */
  start: number;
  /** utf-16 offset, exclusive */
  end: number;
  surface: string;
  reading?: string;
  romaji?: string;
  translation?: string;
  gloss?: string;
}

/** contextual explanation attached to a whole line or a word range */
export interface Annotation {
  id?: string;
  target: {
    lineId: string;
    /** UTF-16 offsets into the target line */
    wordRange?: { start: number; end: number };
  };
  note: string;
  register?: string;
  author?: string;
  reviewedBy?: string;
}

/** one timed lyric line */
export interface Line {
  id: string;
  startMs: number;
  endMs: number;
  text: string;
  translation?: string;
  words?: Word[];
}

/** a whole song map file */
export interface SongMap {
  $schema?: string;
  schemaVersion: string;
  id: string;
  title: string;
  artist: string;
  language: string;
  audio: { file: string; durationMs: number };
  rights: { lyrics: RightsEntry; audio: RightsEntry };
  lines: Line[];
  annotations?: Annotation[];
  published?: boolean;
}
