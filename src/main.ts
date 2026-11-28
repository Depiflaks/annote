import { Check, Clipboard, ExternalLink, KeyRound, LockKeyhole, MessageSquare, Pencil, Plus, RotateCcw, Settings2, Trash2, X, createIcons } from "lucide";
import type { Annotation, Project } from "./types";
import { pageAddress, previewFrom } from "./page";
import { CANCEL_LABEL, CLOSE_LABEL, DELETE_FEEDBACK_LABEL, RUSSIAN_LOCALE, annotationLabelInRussian, annotationTextInRussian, apiErrorInRussian } from "./russian";
import "./style.css";

const SELF_HOSTED_LABEL = "На вашем сервере";
const PROJECT_SETTINGS_LABEL = "Настройки проекта";
const NEW_PROJECT_LABEL = "Новый проект";
const COPY_SNIPPET_LABEL = "Скопировать код";
const REVIEW_ID_LABEL = "Идентификатор проверки";
const PROJECT_NAME_LABEL = "Название проекта";
const ALLOWED_ORIGINS_LABEL = "Разрешённые адреса сайтов";
const ALLOWED_ORIGINS_HINT = "Укажите по одному адресу на строку. Включите протокол и уберите путь.";
const OPEN_ANNOTATION_LABEL = "Открыть замечание на сайте";
const REOPEN_FEEDBACK_LABEL = "Вернуть замечание в работу";
const RESOLVE_FEEDBACK_LABEL = "Закрыть замечание";
const COPY_SNIPPET_CONTENT = `<i data-lucide="clipboard"></i>${COPY_SNIPPET_LABEL}`;

const apiBase = window.location.port === "5173" ? "http://127.0.0.1:8787" : window.location.origin;
const app = document.querySelector<HTMLDivElement>("#app")!;
let dashboardKey = sessionStorage.getItem("annote-dashboard-key") || "";
let activeProject: Project | null = null;
let activeProjectId = sessionStorage.getItem("annote-active-project") || "";
type DashboardView = "feedback" | "setup";

class ApiError extends Error {
  constructor(message: string, readonly status: number) {
    super(message);
  }
}

function iconify() {
  createIcons({ icons: { Check, Clipboard, ExternalLink, KeyRound, LockKeyhole, MessageSquare, Pencil, Plus, RotateCcw, Settings2, Trash2, X }, attrs: { "stroke-width": 2 } });
}

async function request<T>(pathname: string, init: RequestInit = {}) {
  const requestUrl = `${apiBase}${pathname}`;
  const response = await fetch(requestUrl, {
    ...init,
    cache: "no-store",
    headers: { "X-Annote-Admin-Key": dashboardKey, ...(init.headers || {}) },
  });
  const responseText = await response.text();
  const data = (() => {
    try {
      return responseText ? JSON.parse(responseText) : {};
    } catch {
      return {};
    }
  })();
  if (!response.ok) {
    throw new ApiError(apiErrorInRussian(data.error, `Ошибка запроса (HTTP ${response.status}).`), response.status);
  }
  return data as T;
}

function showUnlock(error = "") {
  app.innerHTML = `
    <main class="unlock-page">
      <section class="unlock-panel" aria-labelledby="unlock-title">
        <div class="mark"><i data-lucide="message-square"></i></div>
        <p class="eyebrow">Annote</p>
        <h1 id="unlock-title">Панель замечаний</h1>
        <p class="subtle">Введите ключ панели, заданный на вашем сервере.</p>
        <form id="unlock-dashboard">
          <label for="dashboard-key">Ключ панели</label>
          <input id="dashboard-key" name="key" type="password" required autofocus />
          <p class="form-error" ${error ? "" : "hidden"}>${escapeHtml(error)}</p>
          <button class="button primary full" type="submit"><i data-lucide="lock-keyhole"></i>Открыть панель</button>
        </form>
        <p class="footnote">${window.location.port === "5173" ? "Ключ для локального запуска: <code>annote-local</code>" : "Ключ панели хранится до конца сеанса браузера."}</p>
      </section>
    </main>`;
  iconify();
  app.querySelector<HTMLFormElement>("#unlock-dashboard")!.addEventListener("submit", async (event) => {
    event.preventDefault();
    dashboardKey = String(new FormData(event.currentTarget as HTMLFormElement).get("key") || "");
    sessionStorage.setItem("annote-dashboard-key", dashboardKey);
    await loadDashboard();
  });
}

function embedSnippet(project: Project) {
  if (window.location.port === "5173") {
    return `<script type="module">\n  import { Annote } from "${window.location.origin}/src/widget.ts";\n  Annote.mount({ reviewId: "${project.id}", apiBase: "${apiBase}" });\n</script>`;
  }
  return `<script src="${window.location.origin}/annote.js"></script>\n<script>window.Annote.mount({ reviewId: "${project.id}", apiBase: "${apiBase}" });</script>`;
}

function activeView(): DashboardView {
  return window.location.hash === "#setup" ? "setup" : "feedback";
}

function renderDashboard(project: Project, projects: Project[], annotations: Annotation[]) {
  const open = annotations.filter((annotation) => annotation.status === "open");
  const resolved = annotations.filter((annotation) => annotation.status === "resolved");
  const view = activeView();
  app.innerHTML = `
    <div class="shell">
      <aside class="sidebar">
        <a class="brand" href="/"><span class="brand-mark"><i data-lucide="message-square"></i></span><span>Annote</span></a>
        <nav aria-label="Основная навигация"><a class="nav-item ${view === "feedback" ? "active" : ""}" href="#feedback"><i data-lucide="message-square"></i>Замечания <span>${open.length}</span></a><a class="nav-item ${view === "setup" ? "active" : ""}" href="#setup"><i data-lucide="settings-2"></i>Установка</a></nav>
        <div class="sidebar-foot"><span class="status-dot"></span>${SELF_HOSTED_LABEL}</div>
      </aside>
      <main class="workspace">
        <header class="topbar">
          <div class="project-heading"><p class="eyebrow">Проверка с клиентом</p><label class="project-select" for="project-selector"><span>Проект</span><select id="project-selector">${projects.map((entry) => `<option value="${escapeHtml(entry.id)}" ${entry.id === project.id ? "selected" : ""}>${escapeHtml(entry.name)}</option>`).join("")}</select></label></div>
          <div class="top-actions"><button class="icon-action" id="edit-project" title="${PROJECT_SETTINGS_LABEL}" aria-label="${PROJECT_SETTINGS_LABEL}"><i data-lucide="pencil"></i></button><button class="button secondary icon-text" id="new-project"><i data-lucide="plus"></i>${NEW_PROJECT_LABEL}</button>${view === "setup" ? `<button class="button primary icon-text" id="copy-snippet">${COPY_SNIPPET_CONTENT}</button>` : ""}</div>
        </header>
        <section class="review-strip" aria-label="Доступ к проверке">
          <div><span class="strip-label">${REVIEW_ID_LABEL}</span><code>${project.id}</code></div>
          <div><span class="strip-label">Доступ клиента</span><strong>Требуется код</strong></div>
          <div><span class="strip-label">Разрешённые сайты</span><strong>${project.allowedOrigins.length}</strong></div>
        </section>
        ${view === "feedback" ? renderFeedbackView(annotations, open, resolved) : renderSetupView(project)}
      </main>
      ${renderCreateProjectDialog()}
      ${renderProjectSettingsDialog(project)}
    </div>`;
  iconify();
  app.querySelector<HTMLButtonElement>("#copy-snippet")?.addEventListener("click", () => copySnippet(project));
  app.querySelector<HTMLSelectElement>("#project-selector")!.addEventListener("change", (event) => {
    activeProjectId = (event.currentTarget as HTMLSelectElement).value;
    sessionStorage.setItem("annote-active-project", activeProjectId);
    loadDashboard();
  });
  app.querySelector<HTMLButtonElement>("#new-project")!.addEventListener("click", openCreateProjectDialog);
  app.querySelector<HTMLButtonElement>("#edit-project")!.addEventListener("click", openProjectSettingsDialog);
  bindCreateProjectDialog();
  bindProjectSettingsDialog(project);
  app.querySelectorAll<HTMLButtonElement>("[data-status]").forEach((button) => button.addEventListener("click", () => updateStatus(button.dataset.id!, button.dataset.status as Annotation["status"])));
  app.querySelectorAll<HTMLButtonElement>("[data-delete]").forEach((button) => button.addEventListener("click", () => deleteAnnotation(button.dataset.delete!)));
  app.querySelectorAll<HTMLButtonElement>("[data-open-preview]").forEach((button) => button.addEventListener("click", () => openAnnotationPreview(button.dataset.openPreview!, button.dataset.pageUrl!)));
}

function renderEmptyDashboard() {
  app.innerHTML = `
    <div class="shell">
      <aside class="sidebar">
        <a class="brand" href="/"><span class="brand-mark"><i data-lucide="message-square"></i></span><span>Annote</span></a>
        <div class="sidebar-foot"><span class="status-dot"></span>${SELF_HOSTED_LABEL}</div>
      </aside>
      <main class="workspace">
        <header class="topbar">
          <div><p class="eyebrow">Проверки с клиентами</p><h1>Начните первую проверку</h1></div>
          <div class="top-actions"><button class="button primary icon-text" id="new-project"><i data-lucide="plus"></i>${NEW_PROJECT_LABEL}</button></div>
        </header>
        <section class="first-project" aria-labelledby="first-project-title"><span class="empty-icon"><i data-lucide="message-square"></i></span><div><h2 id="first-project-title">Собирайте замечания в одном месте</h2><p>Создайте проект, укажите адрес сайта для проверки и добавьте на сайт скрипт Annote.</p><button class="button secondary icon-text" id="first-project-action"><i data-lucide="plus"></i>Создать первый проект</button></div></section>
      </main>
      ${renderCreateProjectDialog()}
    </div>`;
  iconify();
  app.querySelector<HTMLButtonElement>("#new-project")!.addEventListener("click", openCreateProjectDialog);
  app.querySelector<HTMLButtonElement>("#first-project-action")!.addEventListener("click", openCreateProjectDialog);
  bindCreateProjectDialog();
}

function renderCreateProjectDialog() {
  return `<dialog class="project-dialog" id="project-dialog" aria-labelledby="project-dialog-title">
    <form id="create-project-form">
      <div class="dialog-head"><div><p class="eyebrow">Новая проверка с клиентом</p><h2 id="project-dialog-title">Создание проекта</h2></div><button class="icon-action" type="button" id="close-project-dialog" aria-label="${CLOSE_LABEL}" title="${CLOSE_LABEL}"><i data-lucide="x"></i></button></div>
      <div class="form-grid"><label for="project-name">${PROJECT_NAME_LABEL}<input id="project-name" name="name" maxlength="120" required placeholder="Обновление сайта Acme" /></label><label for="project-id">${REVIEW_ID_LABEL}<input id="project-id" name="id" pattern="[a-z0-9][a-z0-9-]{2,62}" maxlength="63" required placeholder="acme-website-refresh" /><span class="field-hint">От 3 до 63 символов. Используйте строчные латинские буквы, цифры и дефисы.</span></label></div>
      <label for="project-code">Код проверки<input id="project-code" name="reviewCode" type="password" minlength="8" maxlength="120" required autocomplete="new-password" placeholder="Передайте код клиенту лично" /></label>
      <label for="project-origins">${ALLOWED_ORIGINS_LABEL}<textarea id="project-origins" name="origins" rows="3" required placeholder="https://preview.acme.com&#10;https://staging.acme.com"></textarea><span class="field-hint">${ALLOWED_ORIGINS_HINT}</span></label>
      <p class="form-error" id="project-form-error" hidden></p>
      <div class="dialog-actions"><button class="button secondary" type="button" id="cancel-project-dialog">${CANCEL_LABEL}</button><button class="button primary icon-text" type="submit"><i data-lucide="plus"></i>Создать проект</button></div>
    </form>
  </dialog>`;
}

function renderProjectSettingsDialog(project: Project) {
  return `<dialog class="project-dialog" id="project-settings-dialog" aria-labelledby="project-settings-title">
    <form id="project-settings-form">
      <div class="dialog-head"><div><p class="eyebrow">${PROJECT_SETTINGS_LABEL}</p><h2 id="project-settings-title">Настройки проекта «${escapeHtml(project.name)}»</h2></div><button class="icon-action" type="button" id="close-project-settings" aria-label="${CLOSE_LABEL}" title="${CLOSE_LABEL}"><i data-lucide="x"></i></button></div>
      <label for="settings-project-id">${REVIEW_ID_LABEL}<input id="settings-project-id" value="${escapeHtml(project.id)}" readonly /></label>
      <div class="form-grid"><label for="settings-project-name">${PROJECT_NAME_LABEL}<input id="settings-project-name" name="name" maxlength="120" required value="${escapeHtml(project.name)}" /></label><label for="settings-project-code">Новый код проверки<input id="settings-project-code" name="reviewCode" type="password" minlength="8" maxlength="120" autocomplete="new-password" placeholder="Оставьте пустым, чтобы сохранить текущий код" /></label></div>
      <label for="settings-project-origins">${ALLOWED_ORIGINS_LABEL}<textarea id="settings-project-origins" name="origins" rows="3" required>${escapeHtml(project.allowedOrigins.join("\n"))}</textarea><span class="field-hint">${ALLOWED_ORIGINS_HINT}</span></label>
      <p class="form-error" id="project-settings-error" hidden></p>
      <div class="dialog-actions"><button class="button secondary" type="button" id="cancel-project-settings">${CANCEL_LABEL}</button><button class="button primary icon-text" type="submit"><i data-lucide="check"></i>Сохранить изменения</button></div>
    </form>
  </dialog>`;
}

function slugify(value: string) {
  return value.toLowerCase().trim().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 63);
}

function openCreateProjectDialog() {
  const dialog = app.querySelector<HTMLDialogElement>("#project-dialog")!;
  dialog.showModal();
  window.setTimeout(() => app.querySelector<HTMLInputElement>("#project-name")!.focus(), 0);
}

function bindCreateProjectDialog() {
  const dialog = app.querySelector<HTMLDialogElement>("#project-dialog")!;
  const form = app.querySelector<HTMLFormElement>("#create-project-form")!;
  const name = app.querySelector<HTMLInputElement>("#project-name")!;
  const id = app.querySelector<HTMLInputElement>("#project-id")!;
  const close = () => dialog.close();
  app.querySelector<HTMLButtonElement>("#close-project-dialog")!.addEventListener("click", close);
  app.querySelector<HTMLButtonElement>("#cancel-project-dialog")!.addEventListener("click", close);
  name.addEventListener("input", () => {
    if (!id.dataset.edited) id.value = slugify(name.value);
  });
  id.addEventListener("input", () => {
    id.dataset.edited = "true";
    id.value = slugify(id.value);
  });
  form.addEventListener("submit", async (event) => {
    event.preventDefault();
    const error = app.querySelector<HTMLElement>("#project-form-error")!;
    const submit = form.querySelector<HTMLButtonElement>("button[type='submit']")!;
    const values = new FormData(form);
    const allowedOrigins = String(values.get("origins") || "").split(/\n|,/).map((origin) => origin.trim()).filter(Boolean);
    error.hidden = true;
    submit.disabled = true;
    try {
      const created = await request<Project>("/api/projects", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ name: values.get("name"), id: values.get("id"), reviewCode: values.get("reviewCode"), allowedOrigins }) });
      activeProjectId = created.id;
      sessionStorage.setItem("annote-active-project", activeProjectId);
      dialog.close();
      if (window.location.hash === "#setup") await loadDashboard();
      else window.location.hash = "#setup";
    } catch (caught) {
      error.textContent = caught instanceof ApiError ? caught.message : "Не удалось создать проект.";
      error.hidden = false;
    } finally {
      submit.disabled = false;
    }
  });
}

function openProjectSettingsDialog() {
  app.querySelector<HTMLDialogElement>("#project-settings-dialog")!.showModal();
}

function bindProjectSettingsDialog(project: Project) {
  const dialog = app.querySelector<HTMLDialogElement>("#project-settings-dialog")!;
  const form = app.querySelector<HTMLFormElement>("#project-settings-form")!;
  const close = () => dialog.close();
  app.querySelector<HTMLButtonElement>("#close-project-settings")!.addEventListener("click", close);
  app.querySelector<HTMLButtonElement>("#cancel-project-settings")!.addEventListener("click", close);
  form.addEventListener("submit", async (event) => {
    event.preventDefault();
    const error = app.querySelector<HTMLElement>("#project-settings-error")!;
    const submit = form.querySelector<HTMLButtonElement>("button[type='submit']")!;
    const values = new FormData(form);
    const allowedOrigins = String(values.get("origins") || "").split(/\n|,/).map((origin) => origin.trim()).filter(Boolean);
    error.hidden = true;
    submit.disabled = true;
    try {
      await request<Project>(`/api/projects/${project.id}`, { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ name: values.get("name"), reviewCode: values.get("reviewCode"), allowedOrigins }) });
      dialog.close();
      await loadDashboard();
    } catch (caught) {
      error.textContent = caught instanceof ApiError ? caught.message : "Не удалось обновить проект.";
      error.hidden = false;
    } finally {
      submit.disabled = false;
    }
  });
}

function renderFeedbackView(annotations: Annotation[], open: Annotation[], resolved: Annotation[]) {
  return `<section class="inbox-head"><div><h2>Замечания</h2><p>${open.length ? "Есть открытые замечания" : "Открытых замечаний нет"}</p></div><div class="counts"><span>Открыто: ${open.length}</span><span>Закрыто: ${resolved.length}</span></div></section>
    <section class="feedback-list" aria-label="Список замечаний">
      ${annotations.length ? annotations.map((annotation, index) => annotationRow(annotation, index + 1)).join("") : emptyState()}
    </section>`;
}

function renderSetupView(project: Project) {
  return `<section class="setup-section"><div><p class="eyebrow">Подключение виджета</p><h2>Скрипт для любого сайта</h2><p>Загрузите виджет с сервера Annote и передайте ему идентификатор проверки. Виджет работает на любой странице, которая поддерживает JavaScript, включая статические сайты, CMS, React и Laravel.</p></div><pre><code>${escapeHtml(embedSnippet(project))}</code></pre></section>`;
}

function annotationRow(annotation: Annotation, number: number) {
  const date = new Intl.DateTimeFormat(RUSSIAN_LOCALE, { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" }).format(new Date(annotation.createdAt));
  const resolved = annotation.status === "resolved";
  const pageUrl = externalUrl(annotation.page.url);
  const pagePath = pageAddress(pageUrl)?.path || annotation.page.path || "/";
  return `<article class="feedback-row ${resolved ? "is-resolved" : ""}">
    <div class="feedback-index">${number}</div>
    <div class="feedback-body"><div class="feedback-meta"><span class="element-tag">${escapeHtml(annotationLabelInRussian(annotation.anchor))}</span><span>${date}</span>${resolved ? "<span class=\"resolved-label\">Закрыто</span>" : ""}</div><p>${escapeHtml(annotation.comment)}</p><span class="feedback-context"><span>${escapeHtml(annotation.anchor.quote || annotationTextInRussian(annotation.anchor) || "Выбранный элемент")}</span><span>Страница ${escapeHtml(pagePath)}</span></span></div>
    <div class="feedback-actions">${pageUrl ? `<button class="icon-action" data-open-preview="${annotation.id}" data-page-url="${escapeHtml(pageUrl)}" title="${OPEN_ANNOTATION_LABEL}" aria-label="${OPEN_ANNOTATION_LABEL}"><i data-lucide="external-link"></i></button>` : ""}${resolved ? `<button class="icon-action" data-id="${annotation.id}" data-status="open" title="${REOPEN_FEEDBACK_LABEL}" aria-label="${REOPEN_FEEDBACK_LABEL}"><i data-lucide="rotate-ccw"></i></button>` : `<button class="icon-action success" data-id="${annotation.id}" data-status="resolved" title="${RESOLVE_FEEDBACK_LABEL}" aria-label="${RESOLVE_FEEDBACK_LABEL}"><i data-lucide="check"></i></button>`}<button class="icon-action danger" data-delete="${annotation.id}" title="${DELETE_FEEDBACK_LABEL}" aria-label="${DELETE_FEEDBACK_LABEL}"><i data-lucide="trash-2"></i></button></div>
  </article>`;
}

function emptyState() {
  return `<div class="empty-state"><span class="empty-icon"><i data-lucide="message-square"></i></span><h3>Здесь появятся замечания</h3><p>Отправьте клиенту ссылку на сайт и код проверки.</p></div>`;
}

function escapeHtml(value: string) {
  return value.replace(/[&<>'"]/g, (character) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", "'": "&#39;", '"': "&quot;" })[character]!);
}

function externalUrl(value: string) {
  try {
    const url = new URL(value);
    return ["http:", "https:"].includes(url.protocol) ? url.toString() : "";
  } catch {
    return "";
  }
}

async function copySnippet(project: Project) {
  const button = app.querySelector<HTMLButtonElement>("#copy-snippet");
  if (!button) return;
  await navigator.clipboard.writeText(embedSnippet(project));
  button.innerHTML = '<i data-lucide="check"></i>Скопировано';
  iconify();
  window.setTimeout(() => { button.innerHTML = COPY_SNIPPET_CONTENT; iconify(); }, 1500);
}

async function updateStatus(id: string, status: Annotation["status"]) {
  await request<Annotation>(`/api/annotations/${id}`, { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ status }) });
  await loadDashboard();
}

async function deleteAnnotation(id: string) {
  await request<void>(`/api/annotations/${id}`, { method: "DELETE" });
  await loadDashboard();
}

async function openAnnotationPreview(annotationId: string, pageUrl: string) {
  if (!activeProject) return;
  const preview = window.open("", "_blank");
  try {
    const session = await request<{ token: string }>(`/api/projects/${activeProject.id}/preview-session`, { method: "POST" });
    const destination = new URL(pageUrl);
    const hash = previewFrom(destination)?.hash ?? destination.hash;
    destination.hash = new URLSearchParams({
      annote: annotationId,
      "annote-token": session.token,
      "annote-route": hash,
    }).toString();
    if (preview) preview.location.replace(destination.toString());
    else window.open(destination.toString(), "_blank", "noopener");
  } catch (caught) {
    preview?.close();
    throw caught;
  }
}

async function loadDashboard() {
  try {
    const projects = await request<Project[]>("/api/projects");
    activeProject = projects.find((project) => project.id === activeProjectId) || projects[0] || null;
    if (!activeProject) {
      activeProjectId = "";
      sessionStorage.removeItem("annote-active-project");
      renderEmptyDashboard();
      return;
    }
    activeProjectId = activeProject.id;
    sessionStorage.setItem("annote-active-project", activeProjectId);
    const annotations = await request<Annotation[]>(`/api/projects/${activeProject.id}/annotations`);
    renderDashboard(activeProject, projects, annotations);
  } catch (caught) {
    if (caught instanceof ApiError && caught.status === 401) {
      sessionStorage.removeItem("annote-dashboard-key");
      dashboardKey = "";
    }
    showUnlock(caught instanceof ApiError ? caught.message : "Не удалось открыть панель замечаний.");
  }
}

showUnlock();
if (dashboardKey) loadDashboard();
window.addEventListener("hashchange", () => {
  if (dashboardKey) loadDashboard();
});
