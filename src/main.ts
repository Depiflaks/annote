import { Check, ExternalLink, KeyRound, LockKeyhole, MessageSquare, Plus, RotateCcw, Settings2, Trash2, X, createIcons } from "lucide";
import type { Annotation, Project, Reviewer } from "./types";
import { annotationPreviewUrl, pageAddress, webUrl } from "./page";
import { CANCEL_LABEL, CLOSE_LABEL, DELETE_FEEDBACK_LABEL, RUSSIAN_LOCALE, UNKNOWN_AUTHOR_LABEL, annotationLabelInRussian, annotationTextInRussian, apiErrorInRussian } from "./russian";
import "./style.css";

const SELF_HOSTED_LABEL = "На вашем сервере";
const NEW_PROJECT_LABEL = "Настроить проект";
const ADD_REVIEWER_LABEL = "Добавить пользователя";
const MAX_NAME_LENGTH = 120;
const MAX_CODE_LENGTH = 120;
const MIN_CODE_LENGTH = 8;
const PROJECT_PATH = "/api/project";
const JSON_HEADERS = { "Content-Type": "application/json" };
const PROJECT_NAME_LABEL = "Название проекта";
const ALLOWED_ORIGINS_LABEL = "Разрешённые адреса сайтов";
const ALLOWED_ORIGINS_HINT = "Укажите по одному адресу на строку. Включите протокол и уберите путь.";
const OPEN_ANNOTATION_LABEL = "Открыть замечание на сайте";
const REOPEN_FEEDBACK_LABEL = "Вернуть замечание в работу";
const RESOLVE_FEEDBACK_LABEL = "Закрыть замечание";

const apiBase = window.location.port === "5173" ? "http://127.0.0.1:8787" : window.location.origin;
const app = document.querySelector<HTMLDivElement>("#app")!;
let dashboardKey = sessionStorage.getItem("annote-dashboard-key") || "";
type DashboardView = "feedback" | "setup";

class ApiError extends Error {
  constructor(message: string, readonly status: number) {
    super(message);
  }
}

function iconify() {
  createIcons({ icons: { Check, ExternalLink, KeyRound, LockKeyhole, MessageSquare, Plus, RotateCcw, Settings2, Trash2, X }, attrs: { "stroke-width": 2 } });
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

function embedSnippet() {
  if (window.location.port === "5173") {
    return `<script type="module">\n  import { Annote } from "${window.location.origin}/src/widget.ts";\n  Annote.mount({ apiBase: "${apiBase}" });\n</script>`;
  }
  return `<script src="${window.location.origin}/annote.js"></script>\n<script>window.Annote.mount({ apiBase: "${apiBase}" });</script>`;
}

function activeView(): DashboardView {
  return window.location.hash === "#setup" ? "setup" : "feedback";
}

function renderDashboard(project: Project, annotations: Annotation[], reviewers: Reviewer[]) {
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
          <div class="project-heading"><p class="eyebrow">Проект</p><h1>${escapeHtml(project.name)}</h1></div>
        </header>
        <section class="review-strip" aria-label="Доступ к проверке">
          <div><span class="strip-label">Доступ клиента</span><strong>Персональный код</strong></div>
          <div><span class="strip-label">Разрешённые сайты</span><strong>${project.allowedOrigins.length}</strong></div>
        </section>
        ${view === "feedback" ? renderFeedbackView(annotations, open, resolved) : renderSetupView(project, reviewers)}
      </main>
      ${view === "setup" ? renderProjectDialog(project) : ""}
    </div>`;
  iconify();
  bindDashboard(project);
}

function bindDashboard(project: Project) {
  app.querySelector<HTMLButtonElement>("#edit-project")?.addEventListener("click", openProjectDialog);
  bindProjectDialog(project);
  bindReviewerCodes();
  app.querySelector<HTMLFormElement>("#reviewer-form")?.addEventListener("submit", submitReviewer);
  app.querySelectorAll<HTMLButtonElement>("[data-delete-reviewer]").forEach((button) => button.addEventListener("click", () => deleteReviewer(button)));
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
          <div><h1>Настройка проекта</h1></div>
          <div class="top-actions"><button class="button primary icon-text" id="new-project"><i data-lucide="plus"></i>${NEW_PROJECT_LABEL}</button></div>
        </header>
        <section class="first-project" aria-labelledby="first-project-title"><span class="empty-icon"><i data-lucide="message-square"></i></span><div><h2 id="first-project-title">Собирайте замечания в одном месте</h2><p>Создайте проект, укажите адрес сайта для проверки и добавьте на сайт скрипт Annote.</p><button class="button secondary icon-text" id="first-project-action"><i data-lucide="plus"></i>${NEW_PROJECT_LABEL}</button></div></section>
      </main>
      ${renderProjectDialog()}
    </div>`;
  iconify();
  app.querySelector<HTMLButtonElement>("#new-project")!.addEventListener("click", openProjectDialog);
  app.querySelector<HTMLButtonElement>("#first-project-action")!.addEventListener("click", openProjectDialog);
  bindProjectDialog();
}

function renderProjectDialog(project?: Project) {
  return `<dialog class="project-dialog" id="project-dialog" aria-labelledby="project-dialog-title">
    <form id="project-form">
      <div class="dialog-head"><h2 id="project-dialog-title">${project ? "Настройки проекта" : "Создание проекта"}</h2><button class="icon-action" type="button" id="close-project-dialog" aria-label="${CLOSE_LABEL}" title="${CLOSE_LABEL}"><i data-lucide="x"></i></button></div>
      <label for="project-name">${PROJECT_NAME_LABEL}<input id="project-name" name="name" maxlength="${MAX_NAME_LENGTH}" required value="${escapeHtml(project?.name ?? "")}" placeholder="Обновление сайта Acme" /></label>
      <label for="project-origins">${ALLOWED_ORIGINS_LABEL}<textarea id="project-origins" name="origins" rows="3" required placeholder="https://preview.acme.com&#10;https://staging.acme.com">${escapeHtml(project?.allowedOrigins.join("\n") ?? "")}</textarea><span class="field-hint">${ALLOWED_ORIGINS_HINT}</span></label>
      <p class="form-error" id="project-form-error" hidden></p>
      <div class="dialog-actions"><button class="button secondary" type="button" id="cancel-project-dialog">${CANCEL_LABEL}</button><button class="button primary" type="submit">${project ? "Сохранить" : "Создать проект"}</button></div>
    </form>
  </dialog>`;
}

function openProjectDialog() {
  const dialog = app.querySelector<HTMLDialogElement>("#project-dialog")!;
  dialog.showModal();
  window.setTimeout(() => app.querySelector<HTMLInputElement>("#project-name")!.focus(), 0);
}

function bindProjectDialog(project?: Project) {
  const dialog = app.querySelector<HTMLDialogElement>("#project-dialog");
  if (!dialog) return;
  const form = app.querySelector<HTMLFormElement>("#project-form")!;
  const close = () => dialog.close();
  app.querySelector<HTMLButtonElement>("#close-project-dialog")!.addEventListener("click", close);
  app.querySelector<HTMLButtonElement>("#cancel-project-dialog")!.addEventListener("click", close);
  form.addEventListener("submit", (event) => submitProject(event, dialog, Boolean(project)));
}

async function submitProject(event: SubmitEvent, dialog: HTMLDialogElement, editing: boolean) {
  event.preventDefault();
  const form = event.currentTarget as HTMLFormElement;
  const values = new FormData(form);
  const allowedOrigins = String(values.get("origins") || "").split(/\n|,/).map((origin) => origin.trim()).filter(Boolean);
  const body = JSON.stringify({ name: values.get("name"), allowedOrigins });
  await submitDashboardForm(form, async () => {
    await request<Project>(PROJECT_PATH, { method: editing ? "PUT" : "POST", headers: JSON_HEADERS, body });
    dialog.close();
    if (window.location.hash === "#setup") await loadDashboard();
    else window.location.hash = "#setup";
  }, editing ? "Не удалось сохранить настройки проекта." : "Не удалось создать проект.");
}

async function submitDashboardForm(form: HTMLFormElement, save: () => Promise<void>, errorMessage: string) {
  const error = form.querySelector<HTMLElement>(".form-error")!;
  const submit = form.querySelector<HTMLButtonElement>("button[type='submit']")!;
  error.hidden = true;
  submit.disabled = true;
  try {
    await save();
  } catch (caught) {
    error.textContent = caught instanceof ApiError ? caught.message : errorMessage;
    error.hidden = false;
  } finally {
    submit.disabled = false;
  }
}

const reviewersPath = `${PROJECT_PATH}/reviewers`;

async function submitReviewer(event: SubmitEvent) {
  event.preventDefault();
  const form = event.currentTarget as HTMLFormElement;
  const body = JSON.stringify(Object.fromEntries(new FormData(form)));
  await submitDashboardForm(form, async () => {
    await request<Reviewer>(reviewersPath, { method: "POST", headers: JSON_HEADERS, body });
    await loadDashboard();
  }, "Не удалось добавить пользователя.");
}

function renderFeedbackView(annotations: Annotation[], open: Annotation[], resolved: Annotation[]) {
  return `<section class="inbox-head"><div><h2>Замечания</h2><p>${open.length ? "Есть открытые замечания" : "Открытых замечаний нет"}</p></div><div class="counts"><span>Открыто: ${open.length}</span><span>Закрыто: ${resolved.length}</span></div></section>
    <section class="feedback-list" aria-label="Список замечаний">
      ${annotations.length ? annotations.map((annotation, index) => annotationRow(annotation, index + 1)).join("") : emptyState()}
    </section>`;
}

function renderSetupView(project: Project, reviewers: Reviewer[]) {
  return `<section class="setup-section"><div><h2>Настройки проекта</h2><button class="button secondary icon-text" id="edit-project"><i data-lucide="settings-2"></i>Редактировать</button></div><ul>${project.allowedOrigins.map((origin) => `<li><code>${escapeHtml(origin)}</code></li>`).join("")}</ul></section>
  <section class="setup-section"><div><p class="eyebrow">Подключение виджета</p><h2>Скрипт для любого сайта</h2><p>Вставьте скрипт на страницу, где хотите собирать замечания. Виджет работает на любой странице, которая поддерживает JavaScript, включая статические сайты, CMS, React и Laravel.</p></div><pre><code>${escapeHtml(embedSnippet())}</code></pre></section>${renderReviewers(reviewers)}`;
}

function bindReviewerCodes() {
  app.querySelectorAll<HTMLDetailsElement>("[data-reviewer-id]").forEach((details) => {
    details.addEventListener("toggle", () => showReviewerCode(details));
  });
}

async function showReviewerCode(details: HTMLDetailsElement) {
  const output = details.querySelector("output")!;
  output.textContent = "";
  if (!details.open) return;

  output.textContent = "Загрузка…";
  const query = new URLSearchParams({ reviewerId: details.dataset.reviewerId! });
  try {
    const { code } = await request<{ code: string | null }>(`${reviewersPath}?${query}`);
    if (details.open) output.textContent = code ?? "Исходный код не был сохранён.";
  } catch (caught) {
    if (details.open) output.textContent = caught instanceof ApiError ? caught.message : "Не удалось загрузить код.";
  }
}

function renderReviewer({ id, name }: Reviewer) {
  return `<li><div class="reviewer-row"><details data-reviewer-id="${escapeHtml(id)}">
    <summary>${escapeHtml(name)} <span class="reviewer-code-label">· Показать код</span></summary>
    <output class="reviewer-code" aria-live="polite"></output>
  </details><button class="icon-action danger" type="button" data-delete-reviewer="${escapeHtml(id)}" data-reviewer-name="${escapeHtml(name)}" title="Удалить пользователя" aria-label="Удалить пользователя ${escapeHtml(name)}"><i data-lucide="trash-2"></i></button></div></li>`;
}

function renderReviewers(reviewers: Reviewer[]) {
  return `<section class="setup-section reviewers-section" aria-labelledby="reviewers-title">
    <div><h2 id="reviewers-title">Пользователи</h2><p>Пользователь вводит свой код в виджете на проверяемом сайте. Его имя будет отображаться у замечаний.</p>
    ${reviewers.length ? `<ul class="reviewer-list">${reviewers.map(renderReviewer).join("")}</ul>` : "<p>Пользователей пока нет.</p>"}
    <p class="form-error" id="reviewer-delete-error" role="alert" hidden></p></div>
    <form id="reviewer-form">
      <label>Имя<input name="name" maxlength="${MAX_NAME_LENGTH}" required /></label>
      <label>Персональный код<input name="code" type="password" minlength="${MIN_CODE_LENGTH}" maxlength="${MAX_CODE_LENGTH}" required autocomplete="new-password" /></label>
      <p class="form-error" role="alert" hidden></p>
      <button class="button primary icon-text" type="submit"><i data-lucide="plus"></i>${ADD_REVIEWER_LABEL}</button>
    </form>
  </section>`;
}

function annotationRow(annotation: Annotation, number: number) {
  const date = new Intl.DateTimeFormat(RUSSIAN_LOCALE, { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" }).format(new Date(annotation.createdAt));
  const resolved = annotation.status === "resolved";
  const pageUrl = webUrl(annotation.page.url)?.href || "";
  const pagePath = pageAddress(pageUrl)?.path || annotation.page.path || "/";
  return `<article class="feedback-row ${resolved ? "is-resolved" : ""}">
    <div class="feedback-index">${number}</div>
    <div class="feedback-body"><div class="feedback-meta"><span class="element-tag">${escapeHtml(annotationLabelInRussian(annotation.anchor))}</span><span>${escapeHtml(annotation.author?.name ?? UNKNOWN_AUTHOR_LABEL)}</span><span>${date}</span>${resolved ? "<span class=\"resolved-label\">Закрыто</span>" : ""}</div><p>${escapeHtml(annotation.comment)}</p><span class="feedback-context"><span>${escapeHtml(annotation.anchor.quote || annotationTextInRussian(annotation.anchor) || "Выбранный элемент")}</span><span>Страница ${escapeHtml(pagePath)}</span></span></div>
    <div class="feedback-actions">${pageUrl ? `<button class="icon-action" data-open-preview="${annotation.id}" data-page-url="${escapeHtml(pageUrl)}" title="${OPEN_ANNOTATION_LABEL}" aria-label="${OPEN_ANNOTATION_LABEL}"><i data-lucide="external-link"></i></button>` : ""}${resolved ? `<button class="icon-action" data-id="${annotation.id}" data-status="open" title="${REOPEN_FEEDBACK_LABEL}" aria-label="${REOPEN_FEEDBACK_LABEL}"><i data-lucide="rotate-ccw"></i></button>` : `<button class="icon-action success" data-id="${annotation.id}" data-status="resolved" title="${RESOLVE_FEEDBACK_LABEL}" aria-label="${RESOLVE_FEEDBACK_LABEL}"><i data-lucide="check"></i></button>`}<button class="icon-action danger" data-delete="${annotation.id}" title="${DELETE_FEEDBACK_LABEL}" aria-label="${DELETE_FEEDBACK_LABEL}"><i data-lucide="trash-2"></i></button></div>
  </article>`;
}

function emptyState() {
  return `<div class="empty-state"><span class="empty-icon"><i data-lucide="message-square"></i></span><h3>Здесь появятся замечания</h3><p>Отправьте клиенту ссылку на сайт и код проверки.</p></div>`;
}

function escapeHtml(value: string) {
  return value.replace(/[&<>'"]/g, (character) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", "'": "&#39;", '"': "&quot;" })[character]!);
}

async function deleteReviewer(button: HTMLButtonElement) {
  if (!window.confirm(`Удалить пользователя «${button.dataset.reviewerName}»? Его доступ будет отозван.`)) return;
  const error = app.querySelector<HTMLElement>("#reviewer-delete-error")!;
  const query = new URLSearchParams({ reviewerId: button.dataset.deleteReviewer! });
  error.hidden = true;
  button.disabled = true;
  try {
    await request<void>(`${reviewersPath}?${query}`, { method: "DELETE" });
    await loadDashboard();
  } catch (caught) {
    error.textContent = caught instanceof ApiError ? caught.message : "Не удалось удалить пользователя.";
    error.hidden = false;
  } finally {
    button.disabled = false;
  }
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
  const preview = window.open("", "_blank");
  try {
    const session = await request<{ token: string }>(`${PROJECT_PATH}/preview-session`, { method: "POST" });
    const destination = annotationPreviewUrl(new URL(pageUrl), annotationId, session.token);
    if (preview) preview.location.replace(destination.toString());
    else window.open(destination.toString(), "_blank", "noopener");
  } catch (caught) {
    preview?.close();
    throw caught;
  }
}

async function loadDashboard() {
  try {
    const project = await request<Project | null>(PROJECT_PATH);
    if (!project) return renderEmptyDashboard();
    const [annotations, reviewers] = await Promise.all([
      request<Annotation[]>(`${PROJECT_PATH}/annotations`),
      request<Reviewer[]>(reviewersPath),
    ]);
    renderDashboard(project, annotations, reviewers);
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
