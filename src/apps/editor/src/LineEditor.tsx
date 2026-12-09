import type { Line, SongMap } from '@lingolyrics/song-map';
import { useState } from 'react';
import {
  addWordTranslation,
  findOccurrences,
  updateLineTranslation,
  updateWordTranslation,
} from './map-editor';

interface LineEditorProps {
  map: SongMap;
  line: Line;
  index: number;
  onChange: (map: SongMap) => void;
}

export function LineEditor({ map, line, index, onChange }: LineEditorProps) {
  const [surface, setSurface] = useState('');
  const [translation, setTranslation] = useState('');
  const [occurrence, setOccurrence] = useState(0);
  const [error, setError] = useState('');
  const occurrences = findOccurrences(line.text, surface);

  const addWord = () => {
    try {
      onChange(addWordTranslation(map, line.id, surface, occurrence, translation));
      setSurface('');
      setTranslation('');
      setOccurrence(0);
      setError('');
    } catch (e) {
      setError((e as Error).message);
    }
  };

  return (
    <article className="line-card">
      <header className="line-heading">
        <span className="eyebrow">Line {index + 1}</span>
        <span className="timestamp">
          {(line.startMs / 1000).toFixed(2)}–{(line.endMs / 1000).toFixed(2)} s
        </span>
      </header>
      <p className="lyric" lang={map.language}>
        {line.text}
      </p>
      <label className="field">
        <span>Line translation</span>
        <textarea
          rows={2}
          value={line.translation ?? ''}
          onChange={(event) =>
            onChange(updateLineTranslation(map, line.id, event.currentTarget.value))
          }
          placeholder="Enter the meaning of this line"
        />
      </label>

      <section className="word-section" aria-label={`Word translations for line ${index + 1}`}>
        <h3>Word translations</h3>
        {line.words?.length ? (
          <div className="word-list">
            {line.words.map((word) => (
              <label className="field word-field" key={`${word.start}-${word.end}`}>
                <span lang={map.language}>{word.surface}</span>
                <input
                  value={word.translation ?? word.gloss ?? ''}
                  onChange={(event) =>
                    onChange(
                      updateWordTranslation(
                        map,
                        line.id,
                        word.start,
                        word.end,
                        event.currentTarget.value,
                      ),
                    )
                  }
                  placeholder="Translation"
                />
              </label>
            ))}
          </div>
        ) : (
          <p className="muted">No word entries yet. Add a word or phrase from this lyric below.</p>
        )}

        <div className="add-word">
          <label className="field">
            <span>Word or phrase from lyric</span>
            <input
              lang={map.language}
              value={surface}
              onChange={(event) => {
                setSurface(event.currentTarget.value);
                setOccurrence(0);
              }}
              placeholder="Select an exact substring"
            />
          </label>
          <label className="field">
            <span>Word translation</span>
            <input
              value={translation}
              onChange={(event) => setTranslation(event.currentTarget.value)}
              placeholder="Enter translation"
            />
          </label>
          {occurrences.length > 1 ? (
            <label className="field occurrence-field">
              <span>Occurrence</span>
              <select
                value={occurrence}
                onChange={(event) => setOccurrence(Number(event.currentTarget.value))}
              >
                {occurrences.map((position, i) => (
                  <option value={i} key={position}>
                    {i + 1}: character {position + 1}
                  </option>
                ))}
              </select>
            </label>
          ) : null}
          <button
            type="button"
            className="button secondary"
            disabled={occurrences.length === 0 || !translation.trim()}
            onClick={addWord}
          >
            Add word translation
          </button>
        </div>
        {error ? <p className="error">{error}</p> : null}
      </section>
    </article>
  );
}
