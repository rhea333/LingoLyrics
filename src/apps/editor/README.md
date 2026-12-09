# Song map editor

The browser-based content editor lets creators edit line and word translations,
add or update contextual annotations, and save or download a song map. It uses
the shared `@lingolyrics/song-map` schema and validator.

## Run locally

From `src/`:

```sh
npm install
npm run editor:dev
```

Open the local URL printed by Vite. Choose **Open song map** to load a
`.songmap.json` file, or **Load example** to work with the bundled Japanese
lesson. The editor does not modify the source map file in place.

## Edit and save

- Add a line translation in the corresponding line card.
- Edit translations on existing mapped words, or add a word/phrase by entering
  an exact substring from its lyric, selecting the occurrence if it appears more
  than once, and entering the translation.
- Add a contextual note and choose whether it applies to the whole line or one
  of its mapped words. Existing notes can be edited or removed.
- **Save draft** stores the complete map in this browser's local storage.
  **Reopen saved draft** restores it; it is also restored automatically after a
  page reload. **Download map** exports the current map as JSON.
- Publishing requires every annotation to include an author and a reviewer
  different from that author. Incomplete review information is allowed in a
  draft, but the shared validator rejects publishing it.

Drafts remain local to the browser profile and are not uploaded to a server.
