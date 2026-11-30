import fs from "node:fs";
import path from "node:path";
import Database from "better-sqlite3";

function parseJson(value, fallback) {
  try {
    return JSON.parse(value);
  } catch {
    return fallback;
  }
}

function toProject(row) {
  if (!row) return null;
  return {
    id: row.id,
    name: row.name,
    reviewCodeHash: row.review_code_hash,
    allowedOrigins: parseJson(row.allowed_origins, []),
    createdAt: row.created_at,
  };
}

function toAnnotation(row) {
  if (!row) return null;
  return {
    id: row.id,
    projectId: row.project_id,
    comment: row.comment,
    anchor: parseJson(row.anchor, {}),
    page: parseJson(row.page, {}),
    status: row.status,
    createdAt: row.created_at,
    ...(row.author ? { author: parseJson(row.author, null) } : {}),
    ...(row.updated_at ? { updatedAt: row.updated_at } : {}),
  };
}

function addTextColumn(database, table, column) {
  if (database.pragma(`table_info(${table})`).some(({ name }) => name === column)) return;
  database.exec(`ALTER TABLE ${table} ADD COLUMN ${column} TEXT`);
}

export function createStore({ databasePath, legacyDataPath }) {
  fs.mkdirSync(path.dirname(databasePath), { recursive: true });
  const database = new Database(databasePath);
  database.pragma("journal_mode = WAL");
  database.pragma("foreign_keys = ON");

  database.exec(`
    CREATE TABLE IF NOT EXISTS projects (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      review_code_hash TEXT NOT NULL,
      allowed_origins TEXT NOT NULL,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS annotations (
      id TEXT PRIMARY KEY,
      project_id TEXT NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
      comment TEXT NOT NULL,
      anchor TEXT NOT NULL,
      page TEXT NOT NULL,
      status TEXT NOT NULL CHECK(status IN ('open', 'resolved')),
      created_at TEXT NOT NULL,
      updated_at TEXT
    );

    CREATE INDEX IF NOT EXISTS annotations_project_created ON annotations(project_id, created_at DESC);

    CREATE TABLE IF NOT EXISTS sessions (
      token TEXT PRIMARY KEY,
      project_id TEXT NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
      expires_at INTEGER NOT NULL
    );

    CREATE TABLE IF NOT EXISTS reviewers (
      project_id TEXT NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      code_hash TEXT NOT NULL,
      UNIQUE (project_id, code_hash)
    );

    CREATE INDEX IF NOT EXISTS sessions_expires_at ON sessions(expires_at);
  `);

  database.transaction(() => {
    const authorColumn = "author";
    addTextColumn(database, "annotations", authorColumn);
    addTextColumn(database, "sessions", authorColumn);
    addTextColumn(database, "reviewers", "code");
  }).immediate();

  if (fs.existsSync(legacyDataPath)) {
    const legacyData = parseJson(fs.readFileSync(legacyDataPath, "utf8"), { projects: [], annotations: [] });
    const addProject = database.prepare("INSERT OR IGNORE INTO projects (id, name, review_code_hash, allowed_origins, created_at) VALUES (?, ?, ?, ?, ?)");
    const addAnnotation = database.prepare("INSERT OR IGNORE INTO annotations (id, project_id, comment, anchor, page, status, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)");
    const importLegacyData = database.transaction(() => {
      if (database.prepare("SELECT 1 FROM projects LIMIT 1").get()) return;
      for (const project of legacyData.projects || []) {
        addProject.run(project.id, project.name, project.reviewCodeHash, JSON.stringify(project.allowedOrigins || []), project.createdAt);
      }
      for (const annotation of legacyData.annotations || []) {
        addAnnotation.run(
          annotation.id,
          annotation.projectId,
          annotation.comment,
          JSON.stringify(annotation.anchor || {}),
          JSON.stringify(annotation.page || {}),
          annotation.status || "open",
          annotation.createdAt,
          annotation.updatedAt || null,
        );
      }
    });
    importLegacyData.immediate();
  }

  const getProject = database.prepare("SELECT * FROM projects ORDER BY created_at DESC, id DESC LIMIT 1");
  const getReviewers = database.prepare("SELECT id, name FROM reviewers WHERE project_id = ? ORDER BY name, id");
  const getReviewer = database.prepare("SELECT id, name FROM reviewers WHERE project_id = ? AND code_hash = ?");
  const getReviewerCode = database.prepare("SELECT code FROM reviewers WHERE project_id = ? AND id = ?");
  const deleteReviewer = database.prepare("DELETE FROM reviewers WHERE project_id = ? AND id = ?");
  const insertReviewer = database.prepare("INSERT INTO reviewers (project_id, id, name, code_hash, code) VALUES (?, ?, ?, ?, ?) ON CONFLICT (project_id, code_hash) DO NOTHING");
  const listAnnotations = database.prepare("SELECT * FROM annotations WHERE project_id = ? ORDER BY created_at DESC");
  const listOpenAnnotations = database.prepare("SELECT * FROM annotations WHERE project_id = ? AND status = 'open' ORDER BY created_at ASC");
  const getAnnotation = database.prepare("SELECT * FROM annotations WHERE id = ?");
  const insertProject = database.prepare("INSERT INTO projects (id, name, review_code_hash, allowed_origins, created_at) SELECT ?, ?, ?, ?, ? WHERE NOT EXISTS (SELECT 1 FROM projects)");
  const updateProject = database.prepare("UPDATE projects SET name = ?, allowed_origins = ? WHERE id = ? RETURNING *");
  const insertAnnotation = database.prepare("INSERT INTO annotations (id, project_id, comment, anchor, page, status, created_at, author) VALUES (?, ?, ?, ?, ?, 'open', ?, ?)");
  const updateAnnotation = database.prepare("UPDATE annotations SET status = ?, updated_at = ? WHERE id = ?");
  const updateAnnotationComment = database.prepare("UPDATE annotations SET comment = ?, updated_at = ? WHERE id = ?");
  const deleteAnnotation = database.prepare("DELETE FROM annotations WHERE id = ?");
  const insertSession = database.prepare("INSERT INTO sessions (token, project_id, expires_at, author) VALUES (?, ?, ?, ?)");
  const getSession = database.prepare("SELECT project_id AS projectId, expires_at AS expiresAt, author FROM sessions WHERE token = ? AND expires_at >= ?");
  const deleteExpiredSessions = database.prepare("DELETE FROM sessions WHERE expires_at < ?");
  const saveSession = database.transaction((token, session) => {
    deleteExpiredSessions.run(Date.now());
    insertSession.run(token, session.projectId, session.expiresAt, JSON.stringify(session.author ?? null));
  });

  return {
    getProject() {
      return toProject(getProject.get());
    },
    listReviewers(projectId) {
      return getReviewers.all(projectId);
    },
    findReviewer(projectId, codeHash) {
      return getReviewer.get(projectId, codeHash);
    },
    findReviewerCode(projectId, reviewerId) {
      return getReviewerCode.get(projectId, reviewerId);
    },
    deleteReviewer(projectId, reviewerId) {
      return deleteReviewer.run(projectId, reviewerId).changes > 0;
    },
    createReviewer(projectId, reviewer, codeHash, code) {
      return insertReviewer.run(projectId, reviewer.id, reviewer.name, codeHash, code).changes > 0;
    },
    findAnnotation(id) {
      return toAnnotation(getAnnotation.get(id));
    },
    listAnnotations(projectId, openOnly = false) {
      return (openOnly ? listOpenAnnotations.all(projectId) : listAnnotations.all(projectId)).map(toAnnotation);
    },
    createProject(project) {
      const result = insertProject.run(project.id, project.name, "", JSON.stringify(project.allowedOrigins), project.createdAt);
      return result.changes ? project : null;
    },
    updateProject(id, { name, allowedOrigins }) {
      return toProject(updateProject.get(name, JSON.stringify(allowedOrigins), id));
    },
    createAnnotation(annotation) {
      insertAnnotation.run(annotation.id, annotation.projectId, annotation.comment, JSON.stringify(annotation.anchor), JSON.stringify(annotation.page), annotation.createdAt, JSON.stringify(annotation.author));
      return annotation;
    },
    updateAnnotation(id, status, updatedAt) {
      if (updateAnnotation.run(status, updatedAt, id).changes === 0) return null;
      return toAnnotation(getAnnotation.get(id));
    },
    updateAnnotationComment(id, comment, updatedAt) {
      if (updateAnnotationComment.run(comment, updatedAt, id).changes === 0) return null;
      return toAnnotation(getAnnotation.get(id));
    },
    deleteAnnotation(id) {
      return deleteAnnotation.run(id).changes > 0;
    },
    createSession(token, session) {
      saveSession(token, session);
    },
    findSession(token) {
      const session = getSession.get(token, Date.now());
      return session?.author != null ? { ...session, author: parseJson(session.author, null) } : null;
    },
  };
}
