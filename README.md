# Annote

Copy `.env.example` to `.env` if needed. Set `ANNOTE_ADMIN_KEY` to a long random value and use it to sign in to the dashboard.

Run `./bin/annote-up` and open `http://localhost:8787/`. From another device, use the server IP. Set `ANNOTE_PORT` in `.env` to change the port.

Docker Compose runs Annote in development mode. Vite updates the dashboard in the browser when you save frontend changes and rebuilds `/annote.js` when you edit the widget. Reload the site embedding the widget to load the updated script. Node restarts the server process in the same container when server code changes.

To enable this mode on an existing container, or after changing dependencies, run `./bin/annote-up --build --renew-anon-volumes`. The default `docker build` target produces the production image.

Use `./bin/annote-down` to stop the service. The startup script creates the external Docker volume `annote_annote-data` if needed and reuses it on subsequent runs. The volume holds the SQLite database, including project settings, users, annotations, and review sessions. Rebuilds and `docker compose down -v` preserve it. If you start Compose directly on a new Docker host, first run `docker volume create annote_annote-data`. When using `docker run`, mount a persistent volume at `/data`.

## Project and reviewer access

Set up the project once in the dashboard with a name and the allowed site origins. Open **Установка** to copy the embed script and add reviewers under **Пользователи**. For each reviewer, enter a name and a unique personal code of at least 8 characters. Share the code with its reviewer, who enters it in the widget on the reviewed site.

To change the project name or allowed site origins, open **Установка → Настройки проекта → Редактировать**. Enter each origin with its scheme and any non-default port on a separate line.

In **Установка → Пользователи**, open a reviewer's row to see their personal code again. The dashboard key is required to retrieve it. Reviewer codes created with this feature are stored in readable form. Earlier codes were stored only as hashes and cannot be displayed.

Annote attributes each new annotation to the signed-in reviewer. Reviewers can edit and delete their own annotations. The dashboard can moderate all annotations in the active project.

When upgrading an installation with multiple projects, Annote uses the most recently created project and keeps the saved data for the other projects. Create personal codes for reviewers after upgrading. Earlier annotations without an author appear as **Автор не указан**.

## Widget palette

Pass an optional `palette` when you call `Annote.mount` on the site being reviewed.
Each omitted or invalid color uses the default. If you supply `accent`, the
widget derives a darker hover color unless you also supply `accentHover`.

```js
window.Annote.mount({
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
