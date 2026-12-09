import { validateSongMap, type Annotation, type SongMap } from '@lingolyrics/song-map';
import { useEffect, useMemo, useState } from 'react';
import exampleMap from '../../../fixtures/songs/ja/poc-test-song.songmap.json';
import { LineEditor } from './LineEditor';
import {
  DRAFT_STORAGE_KEY,
  addAnnotation,
  publishMap,
  removeAnnotation,
  restoreDraft,
  saveDraft,
  updateAnnotation,
} from './map-editor';

interface AnnotationTargetOption {
  key: string;
  label: string;
  target: Annotation['target'];
}

function getTargetOptions(map: SongMap): AnnotationTargetOption[] {
  return map.lines.flatMap((line) => [
    { key: `line:${line.id}`, label: `Line ${line.id}: ${line.text}`, target: { lineId: line.id } },
    ...(line.words ?? []).map((word) => ({
      key: `word:${line.id}:${word.start}:${word.end}`,
      label: `${word.surface} — line ${line.id}`,
      target: {
        lineId: line.id,
        wordRange: { start: word.start, end: word.end },
      },
    })),
  ]);
}

function annotationTargetLabel(map: SongMap, annotation: Annotation): string {
  const line = map.lines.find((candidate) => candidate.id === annotation.target.lineId);
  if (!line) return `Unknown line: ${annotation.target.lineId}`;
  const range = annotation.target.wordRange;
  return range ? `${line.text.slice(range.start, range.end)} — line ${line.id}` : `Line ${line.id}`;
}

function validationMessages(data: unknown): string[] {
  const result = validateSongMap(data);
  return result.ok ? [] : result.errors.map((error) => `${error.path}: ${error.message}`);
}

function addAnnotationIds(map: SongMap): SongMap {
  if (!map.annotations?.length) return map;
  return {
    ...map,
    annotations: map.annotations.map((annotation) => ({
      ...annotation,
      id: annotation.id ?? crypto.randomUUID(),
    })),
  };
}

export function App() {
  const [map, setMap] = useState<SongMap | null>(null);
  const [message, setMessage] = useState('');
  const [errors, setErrors] = useState<string[]>([]);
  const [annotationTarget, setAnnotationTarget] = useState('');
  const [annotationNote, setAnnotationNote] = useState('');
  const [annotationRegister, setAnnotationRegister] = useState('');
  const [annotationAuthor, setAnnotationAuthor] = useState('');
  const [annotationReviewer, setAnnotationReviewer] = useState('');
  const targetOptions = useMemo(() => (map ? getTargetOptions(map) : []), [map]);

  useEffect(() => {
    const restored = restoreDraft(window.localStorage);
    if (!restored.ok) {
      setMessage(restored.message);
    } else if (restored.map) {
      setMap(addAnnotationIds(restored.map));
      setMessage('Restored the saved draft from this browser.');
    }
  }, []);

  useEffect(() => {
    if (!targetOptions.length) {
      setAnnotationTarget('');
      return;
    }
    if (!targetOptions.some((option) => option.key === annotationTarget)) {
      setAnnotationTarget(targetOptions[0]!.key);
    }
  }, [annotationTarget, targetOptions]);

  const loadExample = () => {
    const result = validateSongMap(exampleMap);
    if (!result.ok) {
      setErrors(result.errors.map((error) => `${error.path}: ${error.message}`));
      setMessage('The bundled example map failed validation.');
      return;
    }
    setMap(addAnnotationIds(result.map));
    setErrors([]);
    setMessage('Loaded the bundled example. Changes are saved separately from the source file.');
  };

  const openFile = async (file: File | undefined) => {
    if (!file) return;
    try {
      const data: unknown = JSON.parse(await file.text());
      const problems = validationMessages(data);
      if (problems.length) {
        setErrors(problems);
        setMessage('Could not open this map because validation failed.');
        return;
      }
      const result = validateSongMap(data);
      if (!result.ok) {
        setErrors(result.errors.map((error) => `${error.path}: ${error.message}`));
        setMessage('Could not open this map because validation failed.');
        return;
      }
      setMap(addAnnotationIds(result.map));
      setErrors([]);
      setMessage(`Opened ${file.name}.`);
    } catch (error) {
      setErrors([]);
      setMessage(`Could not read the selected JSON file: ${(error as Error).message}`);
    }
  };

  const save = () => {
    if (!map) return;
    try {
      const result = saveDraft(map, window.localStorage);
      if (!result.ok) {
        setErrors(result.errors);
        setMessage('Draft was not saved because validation failed.');
        return;
      }
      setMap(addAnnotationIds(result.map));
      setErrors([]);
      setMessage('Draft saved in this browser.');
    } catch (error) {
      setMessage(`Could not save the draft: ${(error as Error).message}`);
    }
  };

  const reopenDraft = () => {
    const result = restoreDraft(window.localStorage);
    if (!result.ok) {
      setMessage(result.message);
      return;
    }
    if (!result.map) {
      setMessage('There is no saved draft in this browser yet.');
      return;
    }
    setMap(addAnnotationIds(result.map));
    setErrors([]);
    setMessage('Reopened the saved draft.');
  };

  const downloadMap = () => {
    if (!map) return;
    const blob = new Blob([JSON.stringify(map, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `${map.id}.songmap.json`;
    link.click();
    URL.revokeObjectURL(url);
    setMessage('Downloaded the current song map.');
  };

  const addNote = (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!map) return;
    const option = targetOptions.find((candidate) => candidate.key === annotationTarget);
    if (!option) {
      setMessage('Choose a valid line or word target for this annotation.');
      return;
    }

    const annotation: Annotation = {
      id: crypto.randomUUID(),
      target: option.target,
      note: annotationNote.trim(),
      author: annotationAuthor.trim(),
      ...(annotationReviewer.trim() ? { reviewedBy: annotationReviewer.trim() } : {}),
      ...(annotationRegister.trim() ? { register: annotationRegister.trim() } : {}),
    };
    setMap(addAnnotation(map, annotation));
    setAnnotationNote('');
    setAnnotationRegister('');
    setAnnotationReviewer('');
    setErrors([]);
    setMessage('Annotation added to the draft.');
  };

  const publish = () => {
    if (!map) return;
    const result = publishMap(map);
    if (!result.ok) {
      setErrors(result.errors);
      setMessage('Cannot publish yet. Resolve the validation issues below.');
      return;
    }
    try {
      window.localStorage.setItem(DRAFT_STORAGE_KEY, JSON.stringify(result.map));
      setMap(addAnnotationIds(result.map));
      setErrors([]);
      setMessage('Map published and saved in this browser.');
    } catch (error) {
      setMessage(`Could not save the published map: ${(error as Error).message}`);
    }
  };

  const unpublish = () => {
    if (!map) return;
    setMap({ ...map, published: false });
    setMessage('Map returned to draft. Save the draft to persist this change.');
  };

  const addLineChange = (nextMap: SongMap) => {
    setMap(nextMap);
    setErrors([]);
    setMessage('Unsaved changes.');
  };

  return (
    <main className="app-shell">
      <header className="topbar">
        <div>
          <p className="eyebrow">LINGOLYRICS · CREATOR WORKSPACE</p>
          <h1>Song map editor</h1>
          <p className="subtitle">Add translations and reviewed context without editing JSON.</p>
        </div>
        <div className="top-actions">
          <label className="button secondary file-button">
            Open song map
            <input
              type="file"
              accept=".json,.songmap.json,application/json"
              onChange={(event) => {
                const file = event.currentTarget.files?.[0];
                if (file) openFile(file);
              }}
            />
          </label>
          <button type="button" className="button secondary" onClick={loadExample}>
            Load example
          </button>
        </div>
      </header>

      {message ? (
        <p className={errors.length ? 'notice error-notice' : 'notice'} role="status">
          {message}
        </p>
      ) : null}
      {errors.length ? (
        <section className="validation-errors" aria-label="Validation errors">
          <h2>Needs attention</h2>
          <ul>
            {errors.map((error) => (
              <li key={error}>{error}</li>
            ))}
          </ul>
        </section>
      ) : null}

      {!map ? (
        <section className="empty-state">
          <h2>Open a song map to begin</h2>
          <p>Choose an existing song-map JSON file, or load the bundled Japanese example.</p>
          <button type="button" className="button primary" onClick={loadExample}>
            Load example map
          </button>
        </section>
      ) : (
        <>
          <section className="map-summary">
            <div>
              <p className="eyebrow">CURRENT MAP</p>
              <h2>{map.title}</h2>
              <p>
                {map.artist} · {map.language} · {map.lines.length} lines
              </p>
            </div>
            <span className={map.published ? 'status published' : 'status'}>
              {map.published ? 'Published' : 'Draft'}
            </span>
          </section>

          <section className="editor-section">
            <div className="section-heading">
              <div>
                <p className="eyebrow">01 · TRANSLATIONS</p>
                <h2>Lyric content</h2>
              </div>
              <p>Edit line translations and add translations for exact words or phrases.</p>
            </div>
            <div className="line-list">
              {map.lines.map((line, index) => (
                <LineEditor
                  key={line.id}
                  map={map}
                  line={line}
                  index={index}
                  onChange={addLineChange}
                />
              ))}
            </div>
          </section>

          <section className="editor-section">
            <div className="section-heading">
              <div>
                <p className="eyebrow">02 · CONTEXT</p>
                <h2>Annotations</h2>
              </div>
              <p>Explain a line or word in context; record who wrote and reviewed each note.</p>
            </div>

            <form className="annotation-form" onSubmit={addNote}>
              <label className="field">
                <span>Attach note to</span>
                <select
                  value={annotationTarget}
                  onChange={(event) => setAnnotationTarget(event.currentTarget.value)}
                  required
                >
                  {targetOptions.map((option) => (
                    <option value={option.key} key={option.key}>
                      {option.label}
                    </option>
                  ))}
                </select>
              </label>
              <label className="field">
                <span>Contextual note</span>
                <textarea
                  value={annotationNote}
                  onChange={(event) => setAnnotationNote(event.currentTarget.value)}
                  required
                  rows={3}
                  placeholder="Explain the meaning or cultural context"
                />
              </label>
              <div className="form-grid">
                <label className="field">
                  <span>Author</span>
                  <input
                    value={annotationAuthor}
                    onChange={(event) => setAnnotationAuthor(event.currentTarget.value)}
                    required
                    placeholder="Creator name"
                  />
                </label>
                <label className="field">
                  <span>Reviewer</span>
                  <input
                    value={annotationReviewer}
                    onChange={(event) => setAnnotationReviewer(event.currentTarget.value)}
                    placeholder="Required before publishing"
                  />
                </label>
                <label className="field">
                  <span>Register (optional)</span>
                  <input
                    value={annotationRegister}
                    onChange={(event) => setAnnotationRegister(event.currentTarget.value)}
                    placeholder="e.g. casual, formal"
                  />
                </label>
              </div>
              <button type="submit" className="button secondary">
                Add annotation
              </button>
            </form>

            <div className="annotation-list">
              {(map.annotations ?? []).length ? (
                map.annotations!.map((annotation, index) => (
                  <article
                    className="annotation-card"
                    key={
                      annotation.id ??
                      `${annotation.target.lineId}-${annotation.target.wordRange?.start ?? 'line'}-${annotation.note}`
                    }
                  >
                    <div className="annotation-card-heading">
                      <strong>{annotationTargetLabel(map, annotation)}</strong>
                      <button
                        type="button"
                        className="text-button danger-text"
                        onClick={() => {
                          setMap(removeAnnotation(map, index));
                          setMessage('Annotation removed from the draft.');
                        }}
                      >
                        Remove
                      </button>
                    </div>
                    <label className="field">
                      <span>Contextual note</span>
                      <textarea
                        rows={2}
                        value={annotation.note}
                        onChange={(event) =>
                          setMap(updateAnnotation(map, index, { note: event.currentTarget.value }))
                        }
                      />
                    </label>
                    <div className="form-grid">
                      <label className="field">
                        <span>Author</span>
                        <input
                          value={annotation.author ?? ''}
                          onChange={(event) =>
                            setMap(
                              updateAnnotation(map, index, { author: event.currentTarget.value }),
                            )
                          }
                        />
                      </label>
                      <label className="field">
                        <span>Reviewer</span>
                        <input
                          value={annotation.reviewedBy ?? ''}
                          onChange={(event) =>
                            setMap(
                              updateAnnotation(map, index, {
                                reviewedBy: event.currentTarget.value,
                              }),
                            )
                          }
                        />
                      </label>
                      <label className="field">
                        <span>Register</span>
                        <input
                          value={annotation.register ?? ''}
                          onChange={(event) =>
                            setMap(
                              updateAnnotation(map, index, { register: event.currentTarget.value }),
                            )
                          }
                        />
                      </label>
                    </div>
                  </article>
                ))
              ) : (
                <p className="muted">No contextual annotations have been added.</p>
              )}
            </div>
          </section>

          <footer className="editor-footer">
            <div>
              <p className="eyebrow">DRAFT STORAGE</p>
              <p>Save in this browser to reopen later, or download the updated song map JSON.</p>
            </div>
            <div className="footer-actions">
              <button type="button" className="button secondary" onClick={reopenDraft}>
                Reopen saved draft
              </button>
              <button type="button" className="button secondary" onClick={downloadMap}>
                Download map
              </button>
              <button type="button" className="button primary" onClick={save}>
                Save draft
              </button>
              {map.published ? (
                <button type="button" className="button secondary" onClick={unpublish}>
                  Return to draft
                </button>
              ) : (
                <button type="button" className="button publish" onClick={publish}>
                  Publish map
                </button>
              )}
            </div>
          </footer>
        </>
      )}
    </main>
  );
}
