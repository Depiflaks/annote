# Annote

Copy `.env.example` to `.env` if needed. Set `ANNOTE_ADMIN_KEY` to a long random value and use it to sign in to the dashboard.

Run `./bin/annote-up` and open `http://localhost:8787/`. From another device, use the server IP. Set `ANNOTE_PORT` in `.env` to change the port.

Docker Compose runs Annote in development mode. Vite updates the dashboard in the browser when you save frontend changes and rebuilds `/annote.js` when you edit the widget. Reload the site embedding the widget to load the updated script. Node restarts the server process in the same container when server code changes.

To enable this mode on an existing container, or after changing dependencies, run `./bin/annote-up --build --renew-anon-volumes`. The default `docker build` target produces the production image.

Use `./bin/annote-down` to stop the service. The startup script creates the external Docker volume `annote_annote-data` if needed and reuses it on subsequent runs. The volume holds the SQLite database, including projects, annotations, and review sessions. Rebuilds and `docker compose down -v` preserve it. If you start Compose directly on a new Docker host, first run `docker volume create annote_annote-data`. When using `docker run`, mount a persistent volume at `/data`.

## Widget palette

Pass an optional `palette` when you call `Annote.mount` on the site being reviewed.
Each omitted or invalid color uses the default. If you supply `accent`, the
widget derives a darker hover color unless you also supply `accentHover`.

```js
window.Annote.mount({
  reviewId: "your-review-id",
  apiBase: "https://annote.example.com",
  palette: {
    accent: "#6d28d9",
    onAccent: "#fff",
    launcher: "#312e81",
    surface: "#faf8ff",
    marker: "#be185d",
  },
});
```

| Options | Where they apply |
| --- | --- |
| `accent`, `accentHover`, `onAccent` | Primary actions, hover states, and annotation outlines. `onAccent` sets the text and icon color on primary actions. |
| `surface`, `surfaceMuted`, `text`, `textMuted`, `border` | Panels, forms, list backgrounds, and their text and borders. |
| `launcher`, `onLauncher` | Launcher, tooltips, and the selection banner. |
| `marker`, `onMarker` | Annotation pins and count badges. |
| `danger`, `dangerSurface` | Error messages and the delete button's hover state. |
| `highlight` | Background of annotated text on the host page. |

Use CSS colors such as hex, `rgb()`, or `hsl()`.
