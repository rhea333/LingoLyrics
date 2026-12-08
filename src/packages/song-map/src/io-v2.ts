import { checkJsonText } from './json-limits';
import { validateSongMapV2, validateSongMapV2Content } from './validate-v2';
import type { V2Result, V2IOOptions, SongMapAudioFacts } from './validation-v2-types';

async function validateWithProbe(data: unknown, options: V2IOOptions): Promise<V2Result> {
  const content = validateSongMapV2Content(data, options);
  if (!content.ok) return content;
  let audio: SongMapAudioFacts;
  try {
    audio = await options.probeAudio(content.map.metadata.audioPath);
  } catch {
    return {
      ok: false,
      errors: [
        {
          rule: 'V8',
          path: '/metadata/audioPath',
          message: 'audio probe failed; could not verify the referenced file',
        },
      ],
    };
  }
  return validateSongMapV2(content.map, { ...options, audio });
}

/** Import boundary: enforce byte/depth limits before fully parsing untrusted JSON. */
export async function parseSongMapV2(text: string, options: V2IOOptions): Promise<V2Result> {
  const errors = checkJsonText(text);
  if (errors.length) return { ok: false, errors };
  let data: unknown;
  try {
    data = JSON.parse(text);
  } catch {
    return {
      ok: false,
      errors: [{ rule: 'JSON', path: '/', message: 'song map is not valid JSON' }],
    };
  }
  return validateWithProbe(data, options);
}

export type V2ExportResult =
  (Extract<V2Result, { ok: true }> & { json: string }) | Extract<V2Result, { ok: false }>;

/** Validate a snapshot so edits made while audio probing is pending cannot alter the export. */
export async function serializeSongMapV2(
  data: unknown,
  options: V2IOOptions,
): Promise<V2ExportResult> {
  const content = validateSongMapV2Content(data, options);
  if (!content.ok) return content;
  const json = JSON.stringify(content.map);
  const snapshot: unknown = JSON.parse(json);
  const result = await validateWithProbe(snapshot, options);
  return result.ok ? { ...result, json } : result;
}
