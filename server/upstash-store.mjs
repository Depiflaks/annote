const prefix = "annote:v1:";
const projectIdKey = `${prefix}project-id`;
const legacyProjectsKey = `${prefix}projects`;
const createProjectScript = `
  if redis.call("EXISTS", KEYS[1]) == 1 or redis.call("ZCARD", KEYS[2]) > 0 then return 0 end
  redis.call("SET", KEYS[3], ARGV[1])
  redis.call("SET", KEYS[1], ARGV[2])
  return 1
`;
const updateProjectScript = `
  local value = redis.call("GET", KEYS[1])
  if not value then return nil end
  local project = cjson.decode(value)
  project.name = ARGV[1]
  project.allowedOrigins = cjson.decode(ARGV[2])
  local updated = cjson.encode(project)
  redis.call("SET", KEYS[1], updated)
  return updated
`;

const createAnnotationScript = `
  redis.call("SET", KEYS[1], ARGV[1])
  redis.call("ZADD", KEYS[2], ARGV[2], ARGV[3])
  return 1
`;
const updateAnnotationScript = `
  local value = redis.call("GET", KEYS[1])
  if not value then return nil end
  local annotation = cjson.decode(value)
  annotation[ARGV[1]] = ARGV[2]
  annotation.updatedAt = ARGV[3]
  local updated = cjson.encode(annotation)
  redis.call("SET", KEYS[1], updated)
  return updated
`;
const deleteAnnotationScript = `
  if redis.call("DEL", KEYS[1]) == 0 then return 0 end
  redis.call("ZREM", KEYS[2], ARGV[1])
  return 1
`;
const deleteReviewerScript = `
  local entries = redis.call("HGETALL", KEYS[1])
  for index = 1, #entries, 2 do
    if cjson.decode(entries[index + 1]).id == ARGV[1] then
      return redis.call("HDEL", KEYS[1], entries[index])
    end
  end
  return 0
`;

function reviewersKey(projectId) {
  return `${projectKey(projectId)}:reviewers`;
}

function projectKey(id) {
  return `${prefix}project:${id}`;
}

function annotationKey(id) {
  return `${prefix}annotation:${id}`;
}

function annotationIndexKey(projectId) {
  return `${prefix}project:${projectId}:annotations`;
}

function parse(value) {
  if (!value) return null;
  if (typeof value === "string") return JSON.parse(value);
  return value;
}

function publicReviewer({ id, name }) {
  return { id, name };
}

export function createUpstashStore() {
  const url = (process.env.UPSTASH_REDIS_REST_URL || process.env.KV_REST_API_URL || "").replace(/\/$/, "");
  const token = process.env.UPSTASH_REDIS_REST_TOKEN || process.env.KV_REST_API_TOKEN;
  if (!url || !token) {
    throw new Error("Upstash Redis is not configured. Connect the Upstash integration and ensure its Redis variables are available in the Production environment.");
  }

  async function command(...args) {
    const response = await fetch(url, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${token}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify(args),
    });
    const body = await response.json().catch(() => null);
    if (!response.ok || body?.error) {
      const detail = body?.error || body?.message || `HTTP ${response.status}`;
      throw new Error(`Upstash Redis request failed: ${detail}`);
    }
    return body?.result;
  }

  async function annotationIds(projectId, newestFirst) {
    const ids = await command("ZRANGE", annotationIndexKey(projectId), 0, -1, ...(newestFirst ? ["REV"] : []));
    return Array.isArray(ids) ? ids : [];
  }

  async function annotationsFor(projectId, newestFirst) {
    const ids = await annotationIds(projectId, newestFirst);
    const entries = await Promise.all(ids.map((id) => command("GET", annotationKey(id))));
    return entries.map(parse).filter(Boolean);
  }

  async function changeAnnotation(id, field, value, updatedAt) {
    return parse(await command("EVAL", updateAnnotationScript, 1, annotationKey(id), field, value, updatedAt));
  }

  async function reviewerRecords(projectId) {
    const entries = await command("HVALS", reviewersKey(projectId));
    return entries.map(parse);
  }

  return {
    async getProject() {
      const id = await command("GET", projectIdKey) ?? (await command("ZREVRANGE", legacyProjectsKey, 0, 0))[0];
      return id ? parse(await command("GET", projectKey(id))) : null;
    },
    async createProject(project) {
      const created = await command(
        "EVAL", createProjectScript, 3, projectIdKey, legacyProjectsKey, projectKey(project.id),
        JSON.stringify(project), project.id,
      );
      return created ? project : null;
    },
    async updateProject(id, { name, allowedOrigins }) {
      return parse(await command("EVAL", updateProjectScript, 1, projectKey(id), name, JSON.stringify(allowedOrigins)));
    },
    async listReviewers(projectId) {
      return (await reviewerRecords(projectId)).map(publicReviewer).sort((left, right) => left.name.localeCompare(right.name));
    },
    async findReviewer(projectId, codeHash) {
      const reviewer = parse(await command("HGET", reviewersKey(projectId), codeHash));
      return reviewer ? publicReviewer(reviewer) : null;
    },
    async findReviewerCode(projectId, reviewerId) {
      const reviewer = (await reviewerRecords(projectId)).find(({ id }) => id === reviewerId);
      return reviewer ? { code: reviewer.code ?? null } : null;
    },
    async deleteReviewer(projectId, reviewerId) {
      return Boolean(await command("EVAL", deleteReviewerScript, 1, reviewersKey(projectId), reviewerId));
    },
    async createReviewer(projectId, reviewer, codeHash, code) {
      return Boolean(await command("HSETNX", reviewersKey(projectId), codeHash, JSON.stringify({ ...reviewer, code })));
    },
    async findAnnotation(id) {
      return parse(await command("GET", annotationKey(id)));
    },
    async listAnnotations(projectId, openOnly = false) {
      const annotations = await annotationsFor(projectId, !openOnly);
      return openOnly ? annotations.filter((annotation) => annotation.status === "open") : annotations;
    },
    async createAnnotation(annotation) {
      await command(
        "EVAL", createAnnotationScript, 2, annotationKey(annotation.id), annotationIndexKey(annotation.projectId),
        JSON.stringify(annotation), Date.parse(annotation.createdAt), annotation.id,
      );
      return annotation;
    },
    updateAnnotation(id, status, updatedAt) {
      return changeAnnotation(id, "status", status, updatedAt);
    },
    updateAnnotationComment(id, comment, updatedAt) {
      return changeAnnotation(id, "comment", comment, updatedAt);
    },
    async deleteAnnotation(id) {
      const annotation = await this.findAnnotation(id);
      if (!annotation) return false;
      return Boolean(await command("EVAL", deleteAnnotationScript, 2, annotationKey(id), annotationIndexKey(annotation.projectId), id));
    },
    async createSession(token, session, ttlSeconds) {
      await command("SET", `${prefix}session:${token}`, JSON.stringify(session), "EX", ttlSeconds);
    },
    async findSession(token) {
      return parse(await command("GET", `${prefix}session:${token}`));
    },
  };
}
