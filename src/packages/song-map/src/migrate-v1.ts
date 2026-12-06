import type { SongMap } from './types';
import type { SongMapV2, SourceCreditV2 } from './types-v2';
import { validateSongMap } from './validate';

/** Information the v1 PoC map cannot provide. Must come from a creator. */
export interface V2MigrationDetails {
  difficulty: string;
  explicit: boolean;
  /** Actual measured audio loudness in LUFS, not a guessed default. */
  loudnessLufs: number;
  lyricsRightsHolder: string;
  audioRightsHolder: string;
}

/**
 * Convert a valid 1.x PoC map into an editable 2.x draft without guessing
 * rights ownership, verified segmentation, or translations.
 *
 * The returned map has published=false and cannot be considered ready for
 * export until creator review and the full V1-V8 validator (#58).
 */
export function migratePoCMapToV2(source: SongMap, details: V2MigrationDetails): SongMapV2 {
  const checked = validateSongMap(source);
  if (!checked.ok) throw new Error('Cannot migrate an invalid v1 song map');

  if (
    !details.difficulty.trim() ||
    !details.lyricsRightsHolder.trim() ||
    !details.audioRightsHolder.trim() ||
    !Number.isFinite(details.loudnessLufs)
  ) {
    throw new Error('Migration needs real difficulty, rights-holder, and measured loudness values');
  }

  const sourceCredit = (
    origin: string,
    licenceType: string,
    rightsHolder: string,
  ): SourceCreditV2 => ({ origin, licenceType, rightsHolder });

  return {
    schemaVersion: '2.0.0',
    metadata: {
      id: source.id,
      title: source.title,
      artist: source.artist,
      language: source.language,
      difficulty: details.difficulty,
      explicit: details.explicit,
      audioPath: source.audio.file,
      audioDuration: source.audio.durationMs / 1000,
      loudness: details.loudnessLufs,
      source: {
        lyrics: sourceCredit(
          source.rights.lyrics.source,
          source.rights.lyrics.license,
          details.lyricsRightsHolder,
        ),
        audio: sourceCredit(
          source.rights.audio.source,
          source.rights.audio.license,
          details.audioRightsHolder,
        ),
      },
      published: false,
      exports: [],
    },
    lines: source.lines.map((line) => ({
      lineId: line.id,
      startTime: line.startMs / 1000,
      endTime: line.endMs / 1000,
      rawText: line.text,
      translatedText: line.translation ?? '',
      words: (line.words ?? []).map((word) => ({
        text: word.surface,
        ...(word.reading === undefined ? {} : { reading: word.reading }),
        ...(word.romaji === undefined ? {} : { transliteration: word.romaji }),
        translation: word.gloss ?? '',
        verified: false,
        startOffset: word.start,
        endOffset: word.end,
      })),
    })),
    annotations: [],
  };
}
