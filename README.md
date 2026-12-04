# Annote

## Локальный запуск

```sh
./bin/annote-build
./bin/annote-up
docker compose ps annote
curl -fsS http://localhost:8787/ -o /dev/null
```

`http://localhost:8787/`

## Dev-окружение

### Первый деплой

Выполните на dev-сервере с доступом к репозиторию и установленным Docker Compose.

```sh
git clone git@github.com:Depiflaks/annote.git
cd annote
cp .env.example .env
```

```sh
./bin/annote-build
./bin/annote-up
curl -fsS http://localhost:8787/ -o /dev/null
```

### Обновление dev

```sh
git pull --ff-only && ./bin/annote-up
```
