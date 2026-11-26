# Annote

## Configure `.env`

If `.env` does not exist, create it from the template:

```bash
cp .env.example .env
```

Set `ANNOTE_ADMIN_KEY` to a long random value. Use this key to sign in to the dashboard. Set `ANNOTE_PORT` to the desired host port. The default is `8787`.

## Run with Docker

From the repository root, run:

```bash
bin/annote-up
```

Open `http://localhost:8787/` locally, substituting your port if you changed `ANNOTE_PORT`.

Use `bin/annote-build` to build the image and `bin/annote-down` to stop and remove the container. Annote stores `/data/annote.db` in a named Docker volume.
