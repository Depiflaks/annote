# Annote

Copy `.env.example` to `.env` if needed. Set `ANNOTE_ADMIN_KEY` to a long random value and use it to sign in to the dashboard.

Run `./bin/annote-up` and open `http://localhost:8787/`. From another device, use the server IP. Set `ANNOTE_PORT` in `.env` to change the port.

Use `./bin/annote-down` to stop the service. The `annote-data` Docker volume stores the database.
