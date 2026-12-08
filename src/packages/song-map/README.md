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

Use `validateSongMapV2Structure(data)` for bounded structural validation of
editable drafts. Use `validateSongMapV2(data, options)` for the full shared
V1-V8 checks described below.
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
decision and integrate the new format into the editor and learner. This avoids
silently breaking the existing PoC.

## Full v2 validation and JSON boundaries

The shared core exposes three operations for [issue #58](https://github.com/rhea333/LingoLyrics/issues/58):

- `validateSongMapV2(data, options)` checks an in-memory JSON object.
- `parseSongMapV2(text, options)` checks UTF-8 byte size and nesting **before**
  `JSON.parse`, checks map rules, probes the validated audio reference through
  the host callback, then runs full validation. Use this at the import boundary;
  callers do not need to parse arbitrary files themselves to discover the audio path.
- `serializeSongMapV2(data, options)` snapshots the draft, checks map rules, and
  probes audio through the same validation path before returning compact JSON.
  Edits made while probing is pending do not alter that export. It does not modify
  the map, mark it published, or append export history; the editor supplies the
  final candidate, including its export record.

Import/export are asynchronous because the media adapter may need to decode
audio. The in-memory validator is synchronous and takes already-obtained audio
facts. All return `{ ok: false, errors }` on failure. Successful validation/import
returns `{ ok: true, map }`; successful export also includes `json`. Each error
has a stable `rule`, a JSON-pointer `path`, and a readable `message`. Structure
errors are reported together first; semantic checks run once the shape is safe.

```ts
import { parseSongMapV2, serializeSongMapV2, type V2IOOptions } from '@lingolyrics/song-map';

// Implemented by the host's media/package adapter for its local package directory.
declare const probeAudio: V2IOOptions['probeAudio'];
const options = { supportedMajorVersions: [2], probeAudio };

const exported = await serializeSongMapV2(reviewedDraft, options);
if (exported.ok) {
  const imported = await parseSongMapV2(exported.json, options);
  // For a transferred package, the receiver's callback probes its own local copy.
}
```

`supportedMajorVersions` is an explicit application policy. A v2 map requires
`2` in that list as well as a version supported by this schema. This API does
not change the existing learner's supported version or the SRS's current `{1}`
decision. The v1 API and its fixtures keep their existing behavior.

The `probeAudio(path)` callback is called only after structural, semantic, and
lexical path checks pass. Thrown/rejected probes become `V8` errors. Its returned
`SongMapAudioFacts` (or the `audio` option to `validateSongMapV2`) must name the
exact `audioPath` being validated and report
whether it exists, is decodable, resolves inside the package, and its decoded
`durationSeconds`. These facts must come from the platform adapter; there is no
fallback to trusting `metadata.audioDuration`. Missing or failed facts reject
the map. Audio probing belongs to [#53](https://github.com/rhea333/LingoLyrics/issues/53).
Resolve filesystem links/archive entries inside an app-owned package directory
before reporting `containedInPackage: true`; lexical path checks alone cannot
establish physical containment. This package does not extract archives or decode audio.

The rules are:

- **V1–V2:** supported major version and at least one lyric line.
- **V3–V5:** positive line/word intervals, containment in the audio/line, and
  ordered, non-overlapping lines. Word times may be omitted as a pair.
- **V6:** every word is creator-verified. Each nonempty lyric line needs at
  least one saved word, so an empty segmentation cannot bypass IN4.
- **V7:** non-blank annotation translation, note, and author.
- **V8:** literal package-relative audio paths, decoded duration within an
  inclusive **1 second**, at most **5,000,000 UTF-8 bytes** of map JSON, and
  at most **32 container levels** (root object is level 1). Audio bytes are
  excluded. Paths use `/` separators; absolute paths, dot segments, empty
  segments, backslashes, URI escapes/schemes/query/fragment syntax, and control
  characters are rejected to avoid different interpretations across platforms.
- **IN5:** published maps require a non-blank reviewer different from the
  author. Names are compared after Unicode normalization, whitespace
  normalization, and lowercasing; this does not verify anyone's identity.
  Set `requirePublishable: true` to check eligibility before changing the flag.
  A valid unpublished map may still await annotation review.
- **LINE_ID, WORD_OFFSETS, ANNOTATION_TARGET:** unique non-blank line IDs,
  ordered UTF-16 offsets matching the source text, and existing annotation
  targets with valid half-open word ranges.

Malformed JSON returns `JSON` errors; other shape failures return `SCHEMA` or
the applicable rule above. In-memory input must contain plain JSON data:
cycles, non-finite numbers, getters, custom serialization, and sparse arrays
are rejected. None of these functions approve generated words automatically.

The tests exercise a valid example and deliberate failures for every V1-V8
rule through both import and export, including resource-limit boundaries.
Actual editor and learner UI calls still need to be wired through these
functions as part of [#63](https://github.com/rhea333/LingoLyrics/issues/63) and
[#64](https://github.com/rhea333/LingoLyrics/issues/64). The PoC learner still
loads v1; passing these tests does not claim v2 playback or device validation.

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
