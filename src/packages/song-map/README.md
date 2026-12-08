# @lingolyrics/song-map

The song-map format shared by the learner app and the future song-map editor.
A song map lists one song's timed lyric lines, its audio file, and the license
of both. This package is meant to outlive the PoC.

## Public API

```ts
import { validateSongMap, songMapSchema, type SongMap } from '@lingolyrics/song-map';

const result = validateSongMap(JSON.parse(text));
if (result.ok) {
  play(result.map); // typed as SongMap
} else {
  result.errors.forEach((e) => console.log(e.path, e.message));
}
```

| Export                                              | Description                                                                                      |
| --------------------------------------------------- | ------------------------------------------------------------------------------------------------ |
| `validateSongMap(data: unknown): ValidationResult`  | Checks the schema, then the rules below. Returns `{ ok: true, map }` or `{ ok: false, errors }`. |
| `songMapSchema`                                     | The JSON Schema object, for editors or other validators.                                         |
| `SongMap`, `Line`, `Word`, `RightsEntry`, `License` | TypeScript types matching the schema.                                                            |
| `SongMapError`, `ValidationResult`                  | Validator result types. `path` is a JSON pointer such as `/lines/2/endMs`.                       |

## Format (schema version 1.0.0)

The source of truth is [`schema/song-map.schema.json`](schema/song-map.schema.json)
(JSON Schema 2020-12). In short:

- `schemaVersion`: readers accept any `1.x.y`
- `id`, `title`, `artist`, and `language` (a BCP 47 tag, e.g. `ja`)
- `audio`: `{ file, durationMs }`, where `file` is relative to the map file
- `rights.lyrics` and `rights.audio`: `{ license, source }`. The license must
  be one of `MIT`, `CC0-1.0`, `CC-BY-4.0`, `CC-BY-SA-4.0`, `PUBLIC-DOMAIN`, or
  `PLACEHOLDER` (content still pending). Anything else, such as "All rights
  reserved", fails validation. Add a license to the list only after the team
  has checked that it allows redistribution in this MIT repo.
- `lines[]`: `{ id, startMs, endMs, text, translation?, words? }`, with times in
  whole milliseconds
- `words[]` (optional): `{ start, end, surface, reading?, romaji?, gloss? }`, with
  UTF-16 offsets into `text`. This is the R2 fallback: segmentation done in the
  editor and checked by the creator.

Once the schema passes, the validator checks rules JSON Schema can't express.
They run only on maps with the right shape, so a map with schema errors
reports those first, and the timing and word errors appear on the next run.
Within each stage, every problem is reported, not just the first.

- `endMs` is after `startMs`, and no line ends after the audio does
- lines are in time order and don't overlap
- line ids are unique
- word offsets fall inside the line, words don't overlap, and each `surface`
  equals `text.slice(start, end)`

## Proposed SRS-aligned authoring format (v2)

The PoC's `1.x` map format above is still used by the Android demonstration.
It is intentionally **not** reinterpreted as the SRS format. The new
[`song-map-v2.schema.json`](schema/song-map-v2.schema.json) and
[`types-v2.ts`](src/types-v2.ts) describe the next authoring contract:

- A `metadata` record with difficulty, explicit flag, seconds-based audio
  duration, loudness in LUFS, source/licence/rights-holder details, publication
  status, and export history.
- `lines` with times in **seconds**, translations, and word records with
  translation and a required `verified` flag.
- Optional word audio times and UTF-16 character offsets as separate fields.
- An `annotations` collection with targets, note and translation content,
  author and reviewer information.

Use `validateSongMapV2Structure(data)` for structural validation only.
It does **not** certify SRS V1-V8 validity or publishability. Implementing those
semantic rules belongs to [issue #58](https://github.com/rhea333/LingoLyrics/issues/58).
Draft annotations must include `reviewedBy`, but may leave it empty while
awaiting review. Publication requires a reviewer other than the author.

Use `migratePoCMapToV2(v1, details)` when converting a PoC map to a
**non-publishable draft**. The caller must supply difficulty, explicit-content
status, measured loudness, and the two rights-holder names. Migration converts
milliseconds to seconds and preserves known text and offsets, but never marks
segmentation as verified or invents annotations and translations. The creator
still needs to review the result. Invalid v1 maps, blank or non-string creator
fields, a missing or non-boolean explicit flag, and non-finite loudness throw
an error instead of producing a draft.

```ts
import { migratePoCMapToV2, validateSongMapV2Structure } from '@lingolyrics/song-map';

const draft = migratePoCMapToV2(existingV1Map, {
  difficulty: userProvidedDifficulty,
  explicit: userProvidedExplicitFlag,
  loudnessLufs: measuredLoudness,
  lyricsRightsHolder: creditedLyricsHolder,
  audioRightsHolder: creditedAudioHolder,
});
const structure = validateSongMapV2Structure(draft);
```

The `2.x` major version is **proposed, not yet supported by the learner**.
Before switching consumers to it, the team must update the SRS supported-major
decision, finish semantic validation, and integrate the new format into the
editor and learner. This avoids silently breaking the existing PoC.

## Notes

- `types.ts` is written by hand to match the schema. Change both together; the
  tests in `test/packages/song-map` catch most drift.
- Import package code from the package root (`@lingolyrics/song-map`). ESLint
  rejects deep imports such as `@lingolyrics/song-map/src/validate`.
- The validator compiles the schema with Ajv, which generates code at runtime.
  It compiles on the first `validateSongMap` call, not on import, so code that
  only needs the types or `songMapSchema` never runs Ajv. Whether Ajv works
  under Hermes in Expo Go is checked in phase 4. If it doesn't, the fallback is
  Ajv's standalone mode, which compiles the validator at build time.
