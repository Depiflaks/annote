import crypto from "node:crypto";
import express from "express";

const PROJECT = "/api/project";
const REVIEWERS = `${PROJECT}/reviewers`;
const REVIEW = "/api/review";
const FEEDBACK = `${REVIEW}/annotations`;
const FEEDBACK_ITEM = `${FEEDBACK}/:annotationId`;
const SESSION_SECONDS = 12 * 60 * 60;
const MAX_NAME_LENGTH = 120;
const MIN_CODE_LENGTH = 8;
const MAX_CODE_LENGTH = 120;
const MIN_COMMENT_LENGTH = 2;
const MAX_COMMENT_LENGTH = 1200;
const PROJECT_NOT_FOUND = "Project not found.";
const SESSION_REQUIRED = "Review session required.";
const REVIEWER_NOT_FOUND = "Reviewer not found.";
const COMMENT_LENGTH_ERROR = "Comments need between 2 and 1200 characters.";
const CAN_COMMENT_HEADER = "X-Annote-Can-Comment";
const REVIEWER_NAME_HEADER = "X-Annote-Reviewer-Name";
const ADMIN_HEADER = "X-Annote-Admin-Key";
const LOCAL_ORIGINS = new Set(["http://127.0.0.1:5173", "http://localhost:5173", "http://127.0.0.1:8787", "http://localhost:8787"]);

function fail(response, status, error) {
  return response.status(status).json({ error });
}

function hashCode(projectId, code) {
  return crypto.createHash("sha256").update(projectId).update("\0").update(code).digest("hex");
}

function webOrigin(value) {
  const url = typeof value === "string" ? URL.parse(value) : null;
  return url && ["http:", "https:"].includes(url.protocol) ? url.origin : null;
}

function originAllowed(project, origin) {
  return !origin || project.allowedOrigins.includes(origin);
}

function projectSettings(body) {
  const name = String(body?.name || "").trim();
  const candidates = Array.isArray(body?.allowedOrigins) ? body.allowedOrigins : [];
  const allowedOrigins = [...new Set(candidates.map((origin) => String(origin).trim()).filter(Boolean))];
  if (name.length < 2 || name.length > MAX_NAME_LENGTH) return { error: "Project names need between 2 and 120 characters." };
  if (!allowedOrigins.length) return { error: "Add at least one client site origin." };
  const invalidOrigin = allowedOrigins.find((origin) => webOrigin(origin) !== origin);
  if (invalidOrigin) return { error: `Use a full origin such as https://preview.example.com. Invalid origin: ${invalidOrigin}` };
  return { settings: { name, allowedOrigins } };
}

function publicProject({ name, allowedOrigins, createdAt }) {
  return { name, allowedOrigins, createdAt };
}

function corsFor(store) {
  return async (request, response, next) => {
    const origin = request.get("origin");
    const [, resource] = request.path.split("/");
    const project = origin && (resource === "review" || resource === "project") ? await store.getProject() : null;
    const allowed = LOCAL_ORIGINS.has(origin) && resource !== "review"
      || project && originAllowed(project, origin);
    if (allowed) {
      response.setHeader("Access-Control-Allow-Origin", origin);
      response.setHeader("Vary", "Origin");
      response.setHeader("Access-Control-Allow-Headers", `Content-Type, Authorization, ${ADMIN_HEADER}`);
      response.setHeader("Access-Control-Allow-Methods", "GET, POST, PUT, PATCH, DELETE, OPTIONS");
      response.setHeader("Access-Control-Expose-Headers", `${CAN_COMMENT_HEADER}, ${REVIEWER_NAME_HEADER}`);
    }
    if (request.method === "OPTIONS") return response.status(204).end();
    next();
  };
}

function requireAdminKey(adminKey) {
  return (request, response, next) => {
    if (!adminKey || request.get(ADMIN_HEADER) !== adminKey) return fail(response, 401, "Dashboard key required.");
    next();
  };
}

function requireProject(store, review = false) {
  return async (request, response, next) => {
    const project = await store.getProject();
    const error = review ? "Review not found." : PROJECT_NOT_FOUND;
    if (!project) return fail(response, 404, error);
    if (review && !originAllowed(project, request.get("origin"))) {
      return fail(response, 404, error);
    }
    response.locals.project = project;
    next();
  };
}

async function issueSession(store, response, projectId, author) {
  const token = crypto.randomUUID();
  const expiresAt = Date.now() + SESSION_SECONDS * 1000;
  await store.createSession(token, { projectId, expiresAt, author }, SESSION_SECONDS);
  response.json({ token, expiresAt: new Date(expiresAt).toISOString() });
}

function requireReviewSession(store) {
  return async (request, response, next) => {
    const token = request.get("authorization")?.match(/^Bearer (.+)$/)?.[1];
    const session = token ? await store.findSession(token) : null;
    const project = response.locals.project;
    if (!session || !Object.hasOwn(session, "author") || session.projectId !== project.id || session.expiresAt <= Date.now()) {
      return fail(response, 401, SESSION_REQUIRED);
    }
    if (session.author && !(await store.findReviewerCode(project.id, session.author.id))) {
      return fail(response, 401, SESSION_REQUIRED);
    }
    response.locals.session = session;
    next();
  };
}

function requireReviewer(_request, response, next) {
  if (!response.locals.session.author) return fail(response, 403, "Reviewer key required.");
  next();
}

function addProjectSettingsRoutes(app, store, admin, project) {
  app.get(PROJECT, admin, async (_request, response) => {
    const current = await store.getProject();
    response.json(current ? publicProject(current) : null);
  });
  app.post(PROJECT, admin, async (request, response) => {
    const result = projectSettings(request.body);
    if (result.error) return fail(response, 400, result.error);
    const created = await store.createProject({ id: crypto.randomUUID(), ...result.settings, createdAt: new Date().toISOString() });
    if (!created) return fail(response, 409, "A project is already configured.");
    response.status(201).json(publicProject(created));
  });
  app.put(PROJECT, admin, project, async (request, response) => {
    const current = response.locals.project;
    const result = projectSettings(request.body);
    if (result.error) return fail(response, 400, result.error);
    const updated = await store.updateProject(current.id, result.settings);
    if (!updated) return fail(response, 404, PROJECT_NOT_FOUND);
    response.json(publicProject(updated));
  });
}

function addProjectRoutes(app, store, admin) {
  const project = requireProject(store);
  addProjectSettingsRoutes(app, store, admin, project);
  app.get(REVIEWERS, admin, project, readReviewers(store));
  app.post(REVIEWERS, admin, project, createReviewer(store));
  app.delete(REVIEWERS, admin, project, deleteReviewer(store));
  app.get(`${PROJECT}/annotations`, admin, project, async (_request, response) => {
    response.json(await store.listAnnotations(response.locals.project.id));
  });
  app.post(`${PROJECT}/preview-session`, admin, project, (_request, response) => {
    return issueSession(store, response, response.locals.project.id, null);
  });
}

function readReviewers(store) {
  return async (request, response) => {
    const projectId = response.locals.project.id;
    const { reviewerId } = request.query;
    if (reviewerId === undefined) return response.json(await store.listReviewers(projectId));
    response.setHeader("Cache-Control", "no-store");
    if (typeof reviewerId !== "string" || !reviewerId) return fail(response, 400, "Reviewer ID required.");
    const reviewer = await store.findReviewerCode(projectId, reviewerId);
    if (!reviewer) return fail(response, 404, REVIEWER_NOT_FOUND);
    response.json(reviewer);
  };
}

function deleteReviewer(store) {
  return async (request, response) => {
    const { reviewerId } = request.query;
    if (typeof reviewerId !== "string" || !reviewerId) return fail(response, 400, "Reviewer ID required.");
    const deleted = await store.deleteReviewer(response.locals.project.id, reviewerId);
    if (!deleted) return fail(response, 404, REVIEWER_NOT_FOUND);
    response.status(204).end();
  };
}

function createReviewer(store) {
  return async (request, response) => {
    const name = typeof request.body?.name === "string" ? request.body.name.trim() : "";
    const code = request.body?.code;
    if (!name || name.length > MAX_NAME_LENGTH) return fail(response, 400, "Reviewer names need between 1 and 120 characters.");
    if (typeof code !== "string" || !code.trim() || code.length < MIN_CODE_LENGTH || code.length > MAX_CODE_LENGTH) {
      return fail(response, 400, "Review codes need between 8 and 120 characters.");
    }
    const id = response.locals.project.id;
    const reviewer = { id: crypto.randomUUID(), name };
    if (!(await store.createReviewer(id, reviewer, hashCode(id, code), code))) {
      return fail(response, 409, "That reviewer code is already in use.");
    }
    response.status(201).json(reviewer);
  };
}

function canEdit(annotation, author) {
  return Boolean(author && annotation.author?.id === author.id);
}

function addReviewRoutes(app, store) {
  const project = requireProject(store, true);
  const session = requireReviewSession(store);
  app.post(`${REVIEW}/unlock`, project, async (request, response) => {
    const { id } = response.locals.project;
    const code = request.body?.code;
    if (typeof code !== "string" || code.length > MAX_CODE_LENGTH) return fail(response, 401, "That review code is not right.");
    const author = await store.findReviewer(id, hashCode(id, code));
    if (!author) return fail(response, 401, "That review code is not right.");
    return issueSession(store, response, id, author);
  });
  app.get(FEEDBACK, project, session, async (_request, response) => {
    const { author, projectId } = response.locals.session;
    const annotations = await store.listAnnotations(projectId);
    response.setHeader(CAN_COMMENT_HEADER, String(Boolean(author)));
    if (author) response.setHeader(REVIEWER_NAME_HEADER, encodeURIComponent(author.name.toWellFormed()));
    response.json(annotations.map((annotation) => ({ ...annotation, canEdit: canEdit(annotation, author) })));
  });
  app.post(FEEDBACK, project, session, requireReviewer, createAnnotation(store));
  const ownAnnotation = requireOwnAnnotation(store);
  app.patch(FEEDBACK_ITEM, project, session, requireReviewer, ownAnnotation, updateOwnComment(store));
  app.delete(FEEDBACK_ITEM, project, session, requireReviewer, ownAnnotation, deleteAnnotation(store));
}

function validComment(comment) {
  return typeof comment === "string" && comment.trim().length >= MIN_COMMENT_LENGTH && comment.length <= MAX_COMMENT_LENGTH;
}

function createAnnotation(store) {
  return async (request, response) => {
    const { project, session } = response.locals;
    const { comment, anchor, page } = request.body || {};
    if (!validComment(comment)) return fail(response, 400, COMMENT_LENGTH_ERROR);
    if (!anchor?.selector || !page?.url) return fail(response, 400, "An annotation target is required.");
    if (anchor.geometry != null || anchor.quote != null || (anchor.kind != null && anchor.kind !== "element")) {
      return fail(response, 400, "Select an HTML element to leave feedback.");
    }
    const pageOrigin = webOrigin(page.url);
    const origin = request.get("origin");
    if (!pageOrigin || !originAllowed(project, pageOrigin) || (origin && origin !== pageOrigin)) {
      return fail(response, 400, "The page must belong to an allowed site.");
    }
    const annotation = {
      id: crypto.randomUUID(),
      projectId: project.id,
      author: session.author,
      comment: comment.trim(),
      anchor,
      page,
      status: "open",
      createdAt: new Date().toISOString(),
    };
    await store.createAnnotation(annotation);
    response.status(201).json({ ...annotation, canEdit: true });
  };
}

function requireOwnAnnotation(store) {
  return async (request, response, next) => {
    const { author, projectId } = response.locals.session;
    const annotation = await store.findAnnotation(request.params.annotationId);
    if (!annotation || annotation.projectId !== projectId || !canEdit(annotation, author)) {
      return fail(response, 404, "Feedback not found.");
    }
    next();
  };
}

function updateOwnComment(store) {
  return async (request, response) => {
    const comment = request.body?.comment;
    if (!validComment(comment)) return fail(response, 400, COMMENT_LENGTH_ERROR);
    const annotation = await store.updateAnnotationComment(request.params.annotationId, comment.trim(), new Date().toISOString());
    if (!annotation) return fail(response, 404, "Feedback not found.");
    response.json({ ...annotation, canEdit: true });
  };
}

function deleteAnnotation(store) {
  return async (request, response) => {
    if (!(await store.deleteAnnotation(request.params.annotationId))) return fail(response, 404, "Annotation not found.");
    response.status(204).end();
  };
}

function addModerationRoutes(app, store, admin) {
  const route = "/api/annotations/:annotationId";
  const activeAnnotation = async (request, response, next) => {
    const [project, annotation] = await Promise.all([store.getProject(), store.findAnnotation(request.params.annotationId)]);
    if (!project || annotation?.projectId !== project.id) return fail(response, 404, "Annotation not found.");
    next();
  };
  app.patch(route, admin, activeAnnotation, async (request, response) => {
    const status = request.body?.status;
    if (!["open", "resolved"].includes(status)) return fail(response, 400, "Unknown status.");
    const annotation = await store.updateAnnotation(request.params.annotationId, status, new Date().toISOString());
    if (!annotation) return fail(response, 404, "Annotation not found.");
    response.json(annotation);
  });
  app.delete(route, admin, activeAnnotation, deleteAnnotation(store));
}

export function createApiApp({ store, adminKey }) {
  const app = express();
  const admin = requireAdminKey(adminKey);
  app.use(express.json({ limit: "100kb" }));
  app.use("/api", corsFor(store));
  addProjectRoutes(app, store, admin);
  addReviewRoutes(app, store);
  addModerationRoutes(app, store, admin);
  app.use((error, request, response, _next) => {
    console.error(error);
    const isDashboardRequest = adminKey && request.get(ADMIN_HEADER) === adminKey;
    fail(response, 500, isDashboardRequest && error instanceof Error ? error.message : "Annote could not process that request.");
  });
  return app;
}
