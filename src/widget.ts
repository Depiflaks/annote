import { Check, Crosshair, LockKeyhole, MessageSquare, MousePointer2, Pencil, Send, Trash2, X, createElement } from "lucide";
import type { Annotation } from "./types";
import { annotationPreviewUrl, pageAddress, previewFrom, webUrl } from "./page";
import { CANCEL_LABEL, CLOSE_LABEL, DELETE_FEEDBACK_LABEL, RUSSIAN_LOCALE, UNKNOWN_AUTHOR_LABEL, annotationLabelInRussian, annotationTextInRussian, apiErrorInRussian } from "./russian";

const PICK_ELEMENT_LABEL = "Выберите блок";
const OPEN_FEEDBACK_LABEL = "Открыть замечания";
const NEW_FEEDBACK_LABEL = "Новое замечание";
const SELECT_ELEMENT_LABEL = "Выбрать элемент";
const SHOW_FEEDBACK_LABEL = "Показать замечания";
const SEARCH_FEEDBACK_LABEL = "Поиск замечаний";
const FEEDBACK_SENT_MESSAGE = "Замечание отправлено";
const EDIT_FEEDBACK_LABEL = "Редактировать замечание";
const UNLOCK_ERROR_MESSAGE = "Не удалось открыть доступ к замечаниям.";
const SAVE_ERROR_MESSAGE = "Не удалось отправить замечание.";
const DELETE_ERROR_MESSAGE = "Не удалось удалить замечание";

const RESOLVED_FEEDBACK_LABEL = "Закрыто";
const MARKER_OFFSET = 8;
const MARKER_INTERSECTION_THRESHOLD = 0.000001;
const PRESSED_ATTRIBUTE = "aria-pressed";
const REVIEW_PANEL_SELECTOR = ".review-panel";
const CAN_COMMENT_HEADER = "X-Annote-Can-Comment";
const REVIEWER_NAME_HEADER = "X-Annote-Reviewer-Name";
const SWITCH_REVIEWER_ACTION = "switch-reviewer";
const SWITCH_REVIEWER_LABEL = "Сменить код";
const SELECT_ELEMENT_ACTION = "select-element";
const OPEN_REVIEW_ACTION = "open-review";

const PALETTE_PROPERTIES = {
  accent: "--annote-accent",
  accentHover: "--annote-accent-hover",
  onAccent: "--annote-on-accent",
  surface: "--annote-surface",
  surfaceMuted: "--annote-surface-muted",
  text: "--annote-text",
  textMuted: "--annote-text-muted",
  border: "--annote-border",
  launcher: "--annote-launcher",
  onLauncher: "--annote-on-launcher",
  onMarker: "--annote-on-marker",
  danger: "--annote-danger",
  dangerSurface: "--annote-danger-surface",
} as const;

const ANNOTE_TARGET_SELECTOR = "[data-annote-id]";
const ANNOTATION_COLOR = "#dc2626";
const MARKER_CARD_SELECTOR = ".marker-card";
const MARKER_CARD_GAP = 8;
const MARKER_CARD_VIEWPORT_MARGIN = 16;
const MARKER_CARD_MIN_HEIGHT = 48;
const TARGET_HIGHLIGHT_WIDTH = 3;
const DEFAULT_HIGHLIGHT_COLOR = "rgba(255, 214, 94, .72)";

export type AnnotePalette = Partial<Record<keyof typeof PALETTE_PROPERTIES | "highlight", string>>;

export interface AnnoteOptions {
  apiBase: string;
  buttonLabel?: string;
  palette?: AnnotePalette;
  revealTarget?: (anchor: Annotation["anchor"]) => string | undefined;
}

interface SelectedTarget {
  selector: string;
  label: string;
  text: string;
  position: { x: number; y: number };
  kind: "element";
}

function escapeSelector(value: string) {
  return value.replace(/(["\\])/g, "\\$1");
}

function selectorFor(element: Element) {
  const identified = element.closest(ANNOTE_TARGET_SELECTOR) as HTMLElement | null;
  if (identified?.dataset.annoteId) return `[data-annote-id="${escapeSelector(identified.dataset.annoteId)}"]`;
  if ((element as HTMLElement).id) return `#${CSS.escape((element as HTMLElement).id)}`;

  const parts: string[] = [];
  let node: Element | null = element;
  while (node && node !== document.body) {
    const container: Element | null = node.parentElement;
    if (!container) break;
    const siblings = Array.from(container.children).filter((child: Element) => child.tagName === node!.tagName);
    const index = siblings.indexOf(node) + 1;
    parts.unshift(`${node.tagName.toLowerCase()}:nth-of-type(${index})`);
    node = container;
  }
  return ["body", ...parts].join(" > ");
}

function targetFor(element: Element): SelectedTarget {
  const rect = element.getBoundingClientRect();
  const label = element.getAttribute("aria-label") || element.getAttribute("data-annote-id") || element.getAttribute("alt") || element.tagName.toLowerCase();
  return {
    selector: selectorFor(element),
    label,
    text: (element.textContent || "").replace(/\s+/g, " ").trim().slice(0, 180),
    position: { x: Math.round(rect.left + window.scrollX), y: Math.round(rect.top + window.scrollY) },
    kind: "element",
  };
}

function textRangeFor(root: Element, quote: string) {
  const content = root.textContent || "";
  const start = content.indexOf(quote);
  if (start < 0) return null;
  const end = start + quote.length;
  const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
  let cursor = 0;
  let startNode: Text | null = null;
  let endNode: Text | null = null;
  let startOffset = 0;
  let endOffset = 0;
  let node = walker.nextNode() as Text | null;
  while (node) {
    const next = cursor + node.data.length;
    if (!startNode && start >= cursor && start <= next) {
      startNode = node;
      startOffset = start - cursor;
    }
    if (end >= cursor && end <= next) {
      endNode = node;
      endOffset = end - cursor;
      break;
    }
    cursor = next;
    node = walker.nextNode() as Text | null;
  }
  if (!startNode || !endNode) return null;
  const range = document.createRange();
  range.setStart(startNode, startOffset);
  range.setEnd(endNode, endOffset);
  return range;
}

function apiUrl(base: string, pathname: string) {
  return `${base.replace(/\/$/, "")}${pathname}`;
}

function validColor(color: unknown): color is string {
  return typeof color === "string" && CSS.supports("color", color);
}

function applyPalette(layer: HTMLElement, palette: AnnotePalette | undefined) {
  if (!palette) return;
  if (validColor(palette.accent)) {
    layer.style.setProperty(PALETTE_PROPERTIES.accentHover, "color-mix(in srgb, var(--annote-accent), black 17%)");
  }
  for (const key of Object.keys(PALETTE_PROPERTIES) as Array<keyof typeof PALETTE_PROPERTIES>) {
    const color = palette[key];
    if (validColor(color)) layer.style.setProperty(PALETTE_PROPERTIES[key], color);
  }
}

const WIDGET_INTERFACE = `
      <style>
        :host { all: initial; }
        *, *::before, *::after { box-sizing: border-box; }
        .layer {
          --annote-default-accent: #008f7a;
          --annote-default-accent-hover: #007764;
          --annote-default-white: #fff;
          --annote-default-ink: #17211f;
          --annote-default-muted-text: #53645f;
          --annote-default-secondary-text: #52625c;
          --annote-default-body-text: #33433e;
          --annote-default-caption: #718078;
          --annote-default-panel-border: #c7d1ca;
          --annote-default-dock-border: #d8e0db;
          --annote-default-divider: #e2e8e4;
          --annote-default-separator: #dce4df;
          --annote-default-hover-surface: #eaf1ed;
          --annote-annotation-color: ${ANNOTATION_COLOR};
        }
        .layer { position: fixed; z-index: 2147483647; inset: 0; pointer-events: none; font-family: Inter, ui-sans-serif, system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif; color: var(--annote-text, var(--annote-default-ink)); }
        button, input, textarea { font: inherit; }
        button { border: 0; cursor: pointer; }
        .launcher { position: fixed; right: 22px; bottom: 22px; width: 48px; height: 48px; display: grid; place-items: center; border-radius: 50%; background: var(--annote-launcher, var(--annote-default-ink)); color: var(--annote-on-launcher, var(--annote-default-white)); box-shadow: 0 12px 28px rgba(23,33,31,.25); pointer-events: auto; transition: transform .16s ease, background .16s ease; }
        .launcher[hidden] { display: none; }
        .launcher:hover { transform: translateY(-2px); background: var(--annote-accent, var(--annote-default-accent)); }
        .launcher svg { width: 20px; height: 20px; }
        .count { position: absolute; right: -4px; top: -4px; min-width: 19px; height: 19px; display: grid; place-items: center; padding: 0 4px; border: 2px solid var(--annote-surface, var(--annote-default-white)); border-radius: 50%; background: var(--annote-annotation-color); color: var(--annote-on-marker, var(--annote-default-white)); font-size: 10px; font-weight: 800; }
        .count[hidden] { display: none; }
        [data-tooltip]::after { content: attr(data-tooltip); position: absolute; right: 58px; top: 50%; transform: translateY(-50%); width: max-content; max-width: 220px; padding: 7px 9px; border-radius: 4px; background: var(--annote-launcher, var(--annote-default-ink)); color: var(--annote-on-launcher, var(--annote-default-white)); font-size: 12px; line-height: 1.2; opacity: 0; pointer-events: none; transition: opacity .14s ease; }
        [data-tooltip]:hover::after { opacity: 1; }
        .outline { position: fixed; display: none; border: 2px solid var(--annote-annotation-color); background: color-mix(in srgb, var(--annote-annotation-color) 8%, transparent); border-radius: 3px; pointer-events: none; }
        .composer, .unlock, .notice { position: fixed; right: 22px; bottom: 82px; width: min(360px, calc(100vw - 32px)); padding: 18px; border: 1px solid var(--annote-border, var(--annote-default-panel-border)); border-radius: 7px; background: var(--annote-surface, var(--annote-default-white)); box-shadow: 0 18px 46px rgba(23,33,31,.18); pointer-events: auto; }
        .unlock { z-index: 1; }
        button[hidden] { display: none; }
        .composer[hidden], .unlock[hidden], .notice[hidden], .review-panel[hidden], .tool-dock[hidden] { display: none; }
        .panel-top { display: flex; align-items: center; justify-content: space-between; gap: 12px; }
        h2 { margin: 0; font-size: 15px; letter-spacing: 0; }
        .icon-button { width: 30px; height: 30px; display: grid; place-items: center; border-radius: 4px; background: transparent; color: var(--annote-text-muted, var(--annote-default-muted-text)); }
        .icon-button:hover { background: var(--annote-surface-muted, var(--annote-default-hover-surface)); color: var(--annote-text, var(--annote-default-ink)); }
        .icon-button svg { width: 17px; height: 17px; }
        .target { margin: 13px 0 12px; padding: 9px 10px; border-left: 3px solid var(--annote-accent, var(--annote-default-accent)); background: var(--annote-surface-muted, #f3f7f4); color: var(--annote-text-muted, var(--annote-default-muted-text)); font-size: 12px; line-height: 1.35; }
        label { display: block; margin-bottom: 7px; color: var(--annote-text-muted, var(--annote-default-muted-text)); font-size: 12px; font-weight: 700; }
        input, textarea { width: 100%; border: 1px solid var(--annote-border, #b6c3bb); border-radius: 4px; background: var(--annote-surface, var(--annote-default-white)); color: var(--annote-text, var(--annote-default-ink)); outline: none; }
        input { height: 42px; padding: 0 11px; }
        textarea { min-height: 98px; padding: 10px 11px; resize: vertical; line-height: 1.42; }
        input:focus, textarea:focus { border-color: var(--annote-accent, var(--annote-default-accent)); box-shadow: 0 0 0 3px color-mix(in srgb, var(--annote-accent, var(--annote-default-accent)) 12%, transparent); }
        .actions { display: flex; justify-content: flex-end; gap: 9px; margin-top: 12px; }
        .text-button { min-height: 36px; padding: 0 11px; border-radius: 4px; background: transparent; color: var(--annote-text-muted, var(--annote-default-muted-text)); font-size: 13px; font-weight: 700; }
        .text-button:hover { background: var(--annote-surface-muted, #edf2ef); color: var(--annote-text, var(--annote-default-ink)); }
        .primary { min-height: 36px; display: inline-flex; align-items: center; justify-content: center; gap: 7px; padding: 0 12px; border-radius: 4px; background: var(--annote-accent, var(--annote-default-accent)); color: var(--annote-on-accent, var(--annote-default-white)); font-size: 13px; font-weight: 750; }
        .primary:hover { background: var(--annote-accent-hover, var(--annote-default-accent-hover)); }
        .primary svg { width: 15px; height: 15px; }
        .hint, .error { margin: 10px 0 0; color: var(--annote-text-muted, #65756e); font-size: 12px; line-height: 1.4; }
        .error { color: var(--annote-danger, #b42318); }
        .notice { display: flex; align-items: center; gap: 10px; color: var(--annote-accent-hover, #245c4f); font-size: 13px; font-weight: 700; }
        .notice svg { width: 18px; height: 18px; color: var(--annote-accent, var(--annote-default-accent)); flex: 0 0 auto; }
        .review-panel { position: fixed; right: 84px; bottom: 22px; width: min(396px, calc(100vw - 96px)); height: min(620px, calc(100vh - 44px)); display: grid; grid-template-rows: auto auto minmax(0, 1fr) auto; border: 1px solid var(--annote-border, var(--annote-default-dock-border)); border-radius: 8px; background: var(--annote-surface, var(--annote-default-white)); box-shadow: 0 18px 46px rgba(23,33,31,.18); pointer-events: auto; overflow: hidden; animation: annote-panel-in .2s ease-out; }
        @keyframes annote-panel-in { from { opacity: 0; transform: translateX(26px); } to { opacity: 1; transform: translateX(0); } }
        .review-header { display: flex; align-items: flex-start; justify-content: space-between; gap: 12px; padding: 17px 16px 13px; border-bottom: 1px solid var(--annote-border, var(--annote-default-divider)); cursor: grab; user-select: none; }
        .review-header:active { cursor: grabbing; }
        .review-header-actions { display: flex; align-items: center; gap: 4px; }
        .reviewer-name { margin: 5px 0 0; font-size: 12px; overflow-wrap: anywhere; }
        .eyebrow { margin: 0 0 5px; color: var(--annote-accent, var(--annote-default-accent)); font-size: 10px; font-weight: 800; letter-spacing: .12em; text-transform: uppercase; }
        .review-title { display: flex; align-items: center; gap: 8px; }
        .review-title h2 { font-size: 16px; }
        .panel-count { display: grid; min-width: 22px; height: 22px; place-items: center; padding: 0 5px; border-radius: 12px; background: var(--annote-surface-muted, #edf3ef); color: var(--annote-text-muted, var(--annote-default-secondary-text)); font-size: 11px; font-weight: 800; }
        .tool-dock { position: fixed; right: 22px; bottom: 22px; display: grid; gap: 4px; width: 50px; padding: 6px; border: 1px solid var(--annote-border, var(--annote-default-dock-border)); border-radius: 8px; background: var(--annote-surface, var(--annote-default-white)); box-shadow: 0 12px 30px rgba(23,33,31,.14); pointer-events: auto; }
        .tool-divider { height: 1px; margin: 3px 4px; background: var(--annote-border, var(--annote-default-divider)); }
        .tool-button { position: relative; width: 36px; height: 36px; display: grid; place-items: center; border-radius: 5px; background: transparent; color: var(--annote-text-muted, var(--annote-default-muted-text)); }
        .tool-button:hover { background: var(--annote-surface-muted, #eaf5f0); color: var(--annote-accent, var(--annote-default-accent)); }
        .tool-button[${PRESSED_ATTRIBUTE}="true"] { background: var(--annote-accent, var(--annote-default-accent)); color: var(--annote-on-accent, var(--annote-default-white)); box-shadow: 0 4px 10px color-mix(in srgb, var(--annote-accent, var(--annote-default-accent)) 22%, transparent); }
        .tool-button[${PRESSED_ATTRIBUTE}="true"]:hover { background: var(--annote-accent-hover, var(--annote-default-accent-hover)); color: var(--annote-on-accent, var(--annote-default-white)); }
        .tool-button svg { width: 18px; height: 18px; }
        .tool-dock [data-tooltip]::after { right: 44px; }
        .review-actions { display: none; padding: 12px 16px; border-bottom: 1px solid var(--annote-border, var(--annote-default-separator)); }
        .review-action { min-height: 42px; display: inline-flex; align-items: center; justify-content: center; gap: 7px; border: 1px solid var(--annote-border, #b7c7be); border-radius: 4px; background: var(--annote-surface, var(--annote-default-white)); color: var(--annote-text, var(--annote-default-body-text)); font-size: 12px; font-weight: 760; }
        .review-action:hover { border-color: var(--annote-accent, var(--annote-default-accent)); color: var(--annote-accent-hover, #006e5e); background: var(--annote-surface-muted, #f4faf7); }
        .review-action.primary { border-color: var(--annote-accent, var(--annote-default-accent)); background: var(--annote-accent, var(--annote-default-accent)); color: var(--annote-on-accent, var(--annote-default-white)); }
        .review-action.primary:hover { background: var(--annote-accent-hover, var(--annote-default-accent-hover)); color: var(--annote-on-accent, var(--annote-default-white)); }
        .review-action svg { width: 15px; height: 15px; }
        .review-search { padding: 10px 16px; border-bottom: 1px solid var(--annote-border, var(--annote-default-divider)); background: var(--annote-surface, var(--annote-default-white)); }
        .review-search input { height: 36px; padding: 0 10px; font-size: 12px; }
        .feedback-list { display: grid; align-content: start; gap: 9px; min-height: 0; padding: 11px; overflow: auto; background: var(--annote-surface-muted, #f5f8f6); }
        .feedback-entry { padding: 11px; border: 1px solid var(--annote-border, #dce5df); border-radius: 7px; background: var(--annote-surface, var(--annote-default-white)); box-shadow: 0 1px 2px rgba(23,33,31,.03); }
        .feedback-entry:hover { border-color: var(--annote-border, #b7cfc4); }
        .feedback-head { display: flex; align-items: center; gap: 7px; min-width: 0; }
        .feedback-number { display: grid; width: 22px; height: 22px; place-items: center; border-radius: 50%; background: var(--annote-annotation-color); color: var(--annote-on-marker, var(--annote-default-white)); font-size: 11px; font-weight: 800; }
        .feedback-type { overflow: hidden; color: var(--annote-text-muted, var(--annote-default-secondary-text)); font-size: 11px; font-weight: 750; text-overflow: ellipsis; white-space: nowrap; }
        .feedback-time { margin-left: auto; color: var(--annote-text-muted, #8a9891); font-size: 10px; white-space: nowrap; }
        .feedback-jump { width: 100%; min-width: 0; padding: 9px 0 7px; border: 0; background: transparent; color: var(--annote-text, #263531); text-align: left; font-size: 13px; line-height: 1.4; }
        .feedback-jump:hover { color: var(--annote-accent, var(--annote-default-accent)); }
        .feedback-context { display: block; overflow: hidden; color: var(--annote-text-muted, var(--annote-default-caption)); font-size: 11px; text-overflow: ellipsis; white-space: nowrap; }
        .feedback-controls { display: flex; align-items: center; gap: 4px; padding-top: 7px; border-top: 1px solid var(--annote-border, #edf1ee); }
        .feedback-edit, .feedback-delete { width: 28px; height: 28px; display: grid; place-items: center; border-radius: 4px; background: transparent; color: var(--annote-text-muted, #63736c); }
        .feedback-edit:hover { background: var(--annote-surface-muted, var(--annote-default-hover-surface)); color: var(--annote-accent, var(--annote-default-accent)); }
        .feedback-delete:hover { background: var(--annote-danger-surface, #fceae7); color: var(--annote-danger, #c33d2c); }
        .feedback-edit svg, .feedback-delete svg { width: 15px; height: 15px; }
        .feedback-empty { margin: 0; padding: 24px 12px; color: var(--annote-text-muted, var(--annote-default-caption)); font-size: 12px; line-height: 1.45; }
        .review-footer { display: flex; align-items: center; gap: 7px; padding: 11px 16px; border-top: 1px solid var(--annote-border, var(--annote-default-separator)); color: var(--annote-text-muted, var(--annote-default-caption)); font-size: 11px; line-height: 1.35; }
        .review-footer svg { width: 14px; height: 14px; color: var(--annote-accent, var(--annote-default-accent)); flex: 0 0 auto; }
        .composer { right: 84px; bottom: 22px; width: min(396px, calc(100vw - 96px)); padding: 18px; }
        .marker { position: fixed; width: 25px; height: 25px; display: grid; place-items: center; border-radius: 50%; background: var(--annote-annotation-color); color: var(--annote-on-marker, var(--annote-default-white)); box-shadow: 0 5px 12px rgba(104,36,21,.28); font-size: 12px; font-weight: 800; pointer-events: auto; }
        .marker[${PRESSED_ATTRIBUTE}="true"] { outline: 2px solid var(--annote-annotation-color); outline-offset: 2px; }
        .marker[hidden] { display: none; }
        .marker:hover { transform: scale(1.08); }
        .marker-card { position: fixed; width: min(300px, calc(100vw - ${2 * MARKER_CARD_VIEWPORT_MARGIN}px)); padding: 14px; border: 1px solid var(--annote-border, var(--annote-default-panel-border)); border-radius: 7px; background: var(--annote-surface, var(--annote-default-white)); box-shadow: 0 18px 46px rgba(23,33,31,.18); pointer-events: auto; overflow: auto; overflow-wrap: anywhere; }
        .marker-card[hidden] { display: none; }
        .marker-card p { margin: 7px 0 0; color: var(--annote-text, var(--annote-default-body-text)); font-size: 13px; line-height: 1.45; }
        .pick-banner { position: fixed; left: 50%; bottom: calc(12px + env(safe-area-inset-bottom)); transform: translateX(-50%); display: flex; align-items: center; gap: 6px; box-sizing: border-box; width: max-content; max-width: calc(100vw - 24px); padding: 3px 6px 3px 8px; border-radius: 5px; background: var(--annote-launcher, var(--annote-default-ink)); color: var(--annote-on-launcher, var(--annote-default-white)); box-shadow: 0 10px 24px rgba(23,33,31,.2); font-size: 12px; font-weight: 700; pointer-events: none; }
        .pick-banner[hidden] { display: none; }
        .pick-banner svg { width: 14px; height: 14px; flex: none; color: var(--annote-accent, #73d7ba); }
        .pick-banner .text-button { min-height: 28px; padding: 0 7px; color: inherit; font-size: inherit; pointer-events: auto; }
        .pick-banner .text-button:hover { background: color-mix(in srgb, currentColor 14%, transparent); }
        @media (max-width: 560px) {
          .launcher { right: 16px; bottom: 16px; }
          .unlock, .notice { right: 16px; bottom: 74px; }
          .review-panel, .composer { top: 0; right: 0; bottom: auto; width: 100vw; height: 100vh; max-height: 100vh; border-radius: 0; }
          .tool-dock { display: none; }
          .review-actions { display: grid; }
          .layer:has(.review-panel[hidden]):has(.composer[hidden]):has(.pick-banner[hidden]) .launcher[hidden] { display: grid; }
          .review-header { padding-top: max(20px, env(safe-area-inset-top)); }
        }
      </style>
      <div class="layer" lang="ru">
        <div class="outline"></div>
        <div class="pick-banner" hidden><i data-lucide="crosshair"></i><span>${PICK_ELEMENT_LABEL}</span><button class="text-button" type="button" data-action="cancel-picking">${CANCEL_LABEL}</button></div>
        <button class="launcher" data-action="launcher" data-tooltip="${OPEN_FEEDBACK_LABEL}" aria-label="${OPEN_FEEDBACK_LABEL}"><i data-lucide="message-square"></i><span class="count" hidden></span></button>
        <section class="unlock" hidden aria-label="Доступ к замечаниям">
          <div class="panel-top"><h2>Оставить замечание</h2><button class="icon-button" data-action="close-unlock" aria-label="${CLOSE_LABEL}" title="${CLOSE_LABEL}"><i data-lucide="x"></i></button></div>
          <p class="hint">Введите персональный код, который вам передал администратор.</p>
          <form data-form="unlock"><label for="annote-code">Персональный код</label><input id="annote-code" name="code" type="password" autocomplete="one-time-code" required /><p class="error" hidden></p><div class="actions"><button class="primary" type="submit"><i data-lucide="lock-keyhole"></i>Продолжить</button></div></form>
        </section>
        <section class="composer" hidden aria-label="${NEW_FEEDBACK_LABEL}">
          <div class="panel-top"><h2>${NEW_FEEDBACK_LABEL}</h2><button class="icon-button" data-action="cancel-comment" aria-label="Отменить добавление замечания" title="${CANCEL_LABEL}"><i data-lucide="x"></i></button></div>
          <div class="target"></div>
          <form data-form="comment"><label for="annote-comment">Что нужно изменить?</label><textarea id="annote-comment" name="comment" maxlength="1200" required placeholder="Опишите, что нужно изменить…"></textarea><p class="error" hidden></p><div class="actions"><button class="text-button" type="button" data-action="cancel-comment">${CANCEL_LABEL}</button><button class="primary" type="submit"><i data-lucide="send"></i>Отправить</button></div></form>
        </section>
        <aside class="tool-dock" hidden aria-label="Инструменты разметки">
          <button class="tool-button" ${PRESSED_ATTRIBUTE}="false" data-action="${SELECT_ELEMENT_ACTION}" data-tooltip="${SELECT_ELEMENT_LABEL}" aria-label="${SELECT_ELEMENT_LABEL}"><i data-lucide="mouse-pointer-2"></i></button>
          <span class="tool-divider"></span>
          <button class="tool-button" ${PRESSED_ATTRIBUTE}="false" data-action="${OPEN_REVIEW_ACTION}" data-tooltip="${SHOW_FEEDBACK_LABEL}" aria-label="${SHOW_FEEDBACK_LABEL}"><i data-lucide="message-square"></i></button>
        </aside>
        <section class="review-panel" hidden aria-label="Ваши замечания">
          <header class="review-header"><div><p class="eyebrow">Проверка с клиентом</p><div class="review-title"><h2>Замечания</h2><span class="panel-count">0</span></div><p class="reviewer-name" hidden></p></div><div class="review-header-actions"><button class="text-button" data-action="${SWITCH_REVIEWER_ACTION}">${SWITCH_REVIEWER_LABEL}</button><button class="icon-button" data-action="close-review" aria-label="Закрыть панель замечаний" title="${CLOSE_LABEL}"><i data-lucide="x"></i></button></div></header>
          <div class="review-actions"><button class="review-action primary" data-action="${SELECT_ELEMENT_ACTION}"><i data-lucide="mouse-pointer-2"></i>${SELECT_ELEMENT_LABEL}</button></div>
          <div class="review-search"><input type="search" data-review-search placeholder="${SEARCH_FEEDBACK_LABEL}" aria-label="${SEARCH_FEEDBACK_LABEL}" /></div>
          <div class="feedback-list"></div>
          <footer class="review-footer"><i data-lucide="check"></i><span>Ваши замечания видит команда проекта.</span></footer>
        </section>
        <aside class="notice" hidden><i data-lucide="check"></i><span>${FEEDBACK_SENT_MESSAGE}</span></aside>
        <aside class="marker-card" hidden></aside>
        <div class="markers"></div>
      </div>
    `;

function markerTarget(anchor: Annotation["anchor"]) {
  if (!anchor.selector) return null;
  try {
    return document.querySelector(anchor.selector);
  } catch {
    return null;
  }
}

function targetIsVisible(target: Element) {
  if (target.checkVisibility) {
    return target.checkVisibility({ checkOpacity: true, checkVisibilityCSS: true, contentVisibilityAuto: true });
  }
  if (!target.getClientRects().length || getComputedStyle(target).visibility !== "visible") return false;
  for (let ancestor: Element | null = target; ancestor; ancestor = ancestor.parentElement) {
    if (Number(getComputedStyle(ancestor).opacity) === 0) return false;
  }
  return true;
}

function rectIntersectsViewport(rect: DOMRect) {
  return rect.width > 0 && rect.height > 0 && rect.right > 0 && rect.bottom > 0
    && rect.left < window.innerWidth && rect.top < window.innerHeight;
}

class AnnoteWidget {
  private readonly host = document.createElement("div");
  private readonly root: ShadowRoot;
  private token = "";
  private picking = false;
  private panelDrag: { startX: number; startY: number; offsetX: number; offsetY: number } | null = null;
  private panelOffset = { x: 0, y: 0 };
  private selected: SelectedTarget | null = null;
  private editingAnnotation: Annotation | null = null;
  private annotations: Annotation[] = [];
  private readonly markers = new Map<Annotation, HTMLButtonElement>();
  private markerFrame: number | null = null;
  private pageRefreshFrame: number | null = null;
  private readonly revealedSelectors = new WeakMap<Annotation["anchor"], string>();
  private observedTargets = new Set<Element>();
  private readonly targetIntersections = new WeakMap<Element, boolean>();
  private selectedFeedbackId: string | null = null;
  private readonly targetObserver = typeof IntersectionObserver === "undefined" ? null : new IntersectionObserver((entries) => {
    for (const entry of entries) {
      this.targetIntersections.set(entry.target, entry.isIntersecting && entry.intersectionRatio >= MARKER_INTERSECTION_THRESHOLD);
    }
    this.scheduleMarkerUpdate();
  }, { threshold: MARKER_INTERSECTION_THRESHOLD });
  private reviewQuery = "";
  private canComment = false;
  private reviewerName = "";
  private pendingFocusId: string | null = null;
  private highlightedBlock: Element | null = null;
  private targetHighlight?: Animation;
  private readonly highlightName: string;
  private readonly highlightStyle = document.createElement("style");

  constructor(private readonly options: AnnoteOptions) {
    this.host.dataset.annoteWidget = "true";
    this.root = this.host.attachShadow({ mode: "open" });
    this.token = sessionStorage.getItem(this.sessionKey()) || "";
    this.highlightName = `annote-feedback-${this.options.apiBase}`;
  }

  mount() {
    this.root.innerHTML = WIDGET_INTERFACE;
    applyPalette(this.element<HTMLElement>(".layer"), this.options.palette);
    document.body.append(this.host);
    this.renderIcons();
    this.bind();
    this.pendingFocusId = this.adoptPreview();
    if (this.token) {
      this.hideReviewPanel();
      void this.loadAnnotations();
    }
    return this;
  }

  private sessionKey() {
    return `annote:${this.options.apiBase}`;
  }

  private get pageAnnotations() {
    const current = pageAddress(window.location.href);
    return this.annotations.filter(({ page }) => this.isCurrentPage(page.url, current));
  }

  private isCurrentPage(url: string, current = pageAddress(window.location.href)) {
    const address = pageAddress(url);
    return address && address.path === current?.path;
  }

  private adoptPreview() {
    const url = new URL(window.location.href);
    const preview = previewFrom(url);
    if (!preview) return null;
    if (preview.token) {
      this.token = preview.token;
      sessionStorage.setItem(this.sessionKey(), preview.token);
    }
    const oldURL = url.href;
    url.hash = preview.hash;
    history.replaceState(history.state, "", url);
    window.dispatchEvent(new HashChangeEvent("hashchange", { oldURL, newURL: url.href }));
    return preview.id;
  }

  private refreshPage() {
    this.closeMarkerCard();
    if (this.picking) this.stopPicking();
    this.cancelComment(false);
    this.element<HTMLElement>(".tool-dock").hidden = !this.token;
    const focusId = this.adoptPreview();
    if (focusId) this.pendingFocusId = focusId;
    if (this.pageRefreshFrame !== null) return;
    this.pageRefreshFrame = window.requestAnimationFrame(() => {
      this.pageRefreshFrame = null;
      this.renderMarkers();
      this.focusPendingFeedback();
    });
  }

  private renderIcons() {
    const icons = { check: Check, crosshair: Crosshair, "lock-keyhole": LockKeyhole, "message-square": MessageSquare, "mouse-pointer-2": MousePointer2, pencil: Pencil, send: Send, "trash-2": Trash2, x: X };
    this.root.querySelectorAll<HTMLElement>("i[data-lucide]").forEach((placeholder) => {
      const icon = icons[placeholder.dataset.lucide as keyof typeof icons];
      if (!icon) return;
      const svg = createElement(icon);
      svg.setAttribute("stroke-width", "2");
      placeholder.replaceWith(svg);
    });
  }

  private element<T extends Element>(selector: string) {
    return this.root.querySelector<T>(selector)!;
  }

  private bind() {
    this.element<HTMLButtonElement>("[data-action='launcher']").addEventListener("click", () => {
      if (this.token) this.toggleReviewPanel();
      else this.showUnlock();
    });
    this.root.querySelectorAll<HTMLButtonElement>(`[data-action="${SELECT_ELEMENT_ACTION}"]`).forEach((button) => button.addEventListener("click", () => this.togglePicking()));
    this.element<HTMLButtonElement>("[data-action='cancel-picking']").addEventListener("click", () => this.stopPicking());
    this.element<HTMLButtonElement>(`[data-action="${SWITCH_REVIEWER_ACTION}"]`).addEventListener("click", () => this.showUnlock());
    this.element<HTMLButtonElement>(`[data-action="${OPEN_REVIEW_ACTION}"]`).addEventListener("click", () => this.showReviewPanel());
    this.element<HTMLButtonElement>("[data-action='close-review']").addEventListener("click", () => this.hideReviewPanel());
    this.element<HTMLElement>(".review-header").addEventListener("pointerdown", (event) => this.startPanelDrag(event));
    this.element<HTMLElement>(REVIEW_PANEL_SELECTOR).addEventListener("animationend", this.scheduleMarkerUpdate);
    this.element<HTMLInputElement>("[data-review-search]").addEventListener("input", (event) => {
      this.reviewQuery = (event.currentTarget as HTMLInputElement).value.trim().toLowerCase();
      this.renderReviewPanel();
    });
    this.root.querySelectorAll("[data-action='close-unlock']").forEach((button) => button.addEventListener("click", () => this.hideUnlock()));
    this.root.querySelectorAll("[data-action='cancel-comment']").forEach((button) => button.addEventListener("click", () => this.cancelComment()));
    this.element<HTMLFormElement>("[data-form='unlock']").addEventListener("submit", (event) => this.unlock(event));
    this.element<HTMLFormElement>("[data-form='comment']").addEventListener("submit", (event) => this.sendComment(event));
    window.addEventListener("scroll", this.scheduleMarkerUpdate, { capture: true, passive: true });
    window.addEventListener("resize", this.scheduleMarkerUpdate);
    this.watchTargetChanges();
    window.addEventListener("hashchange", () => this.refreshPage());
    document.addEventListener("keydown", this.handleShortcut);
  }

  private watchTargetChanges() {
    const observer = new MutationObserver((records) => {
      if (this.markers.size && records.some(({ target }) => !this.host.contains(target))) this.scheduleMarkerUpdate();
    });
    observer.observe(document.documentElement, { subtree: true, childList: true, attributes: true, characterData: true });
    document.addEventListener("toggle", this.scheduleMarkerUpdate, true);
    document.addEventListener("transitionend", this.scheduleMarkerUpdate);
    document.addEventListener("animationend", this.scheduleMarkerUpdate);
  }

  private handleShortcut = (event: KeyboardEvent) => {
    const path = event.composedPath();
    const editable = path.some((node) => node instanceof HTMLInputElement || node instanceof HTMLTextAreaElement || (node instanceof HTMLElement && node.isContentEditable));
    if (editable || event.metaKey || event.ctrlKey || event.altKey) return;
    if (event.key === "Escape") {
      if (this.picking) this.stopPicking();
      else if (this.selectedFeedbackId !== null) this.closeMarkerCard();
      else this.cancelComment();
      return;
    }
    if (!this.token) return;
    const key = event.key.toLowerCase();
    if (key === "a") this.toggleReviewPanel();
    if (key === "p" && !event.repeat) this.togglePicking();
  };

  private showUnlock() {
    this.element<HTMLElement>(".unlock").hidden = false;
    window.setTimeout(() => this.element<HTMLInputElement>("#annote-code").focus(), 0);
  }

  private hideUnlock() {
    this.element<HTMLElement>(".unlock").hidden = true;
  }

  private async unlock(event: SubmitEvent) {
    event.preventDefault();
    const form = event.currentTarget as HTMLFormElement;
    const code = new FormData(form).get("code");
    const submit = form.querySelector<HTMLButtonElement>("button[type=submit]")!;
    if (submit.disabled) return;
    submit.disabled = true;
    const error = form.querySelector<HTMLElement>(".error")!;
    error.hidden = true;
    try {
      const response = await this.unlockWithCode(code);
      const payload = await response.json();
      if (!response.ok) {
        error.textContent = apiErrorInRussian(payload.error, UNLOCK_ERROR_MESSAGE);
        error.hidden = false;
        return;
      }
      form.reset();
      this.reviewerName = "";
      this.token = payload.token;
      sessionStorage.setItem(this.sessionKey(), this.token);
      this.hideUnlock();
      await this.loadAnnotations();
      this.showReviewPanel();
    } catch {
      error.textContent = UNLOCK_ERROR_MESSAGE;
      error.hidden = false;
    } finally {
      submit.disabled = false;
    }
  }

  private unlockWithCode(code: FormDataEntryValue | null) {
    return fetch(apiUrl(this.options.apiBase, "/api/review/unlock"), {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ code }),
    });
  }

  private togglePicking() {
    if (!this.canComment) return;
    if (this.picking) this.stopPicking();
    else this.startPicking();
  }

  private startPicking() {
    this.cancelComment(false);
    this.hideReviewPanel();
    this.picking = true;
    this.updateToolSelection();
    document.body.style.cursor = "crosshair";
    this.element<HTMLElement>(".pick-banner").hidden = false;
    document.addEventListener("pointermove", this.highlightTarget, true);
    document.addEventListener("click", this.pickTarget, true);
  }

  private stopPicking() {
    this.picking = false;
    this.updateToolSelection();
    document.body.style.cursor = "";
    this.element<HTMLElement>(".pick-banner").hidden = true;
    this.element<HTMLElement>(".outline").style.display = "none";
    document.removeEventListener("pointermove", this.highlightTarget, true);
    document.removeEventListener("click", this.pickTarget, true);
  }

  private startPanelDrag(event: PointerEvent) {
    if (window.innerWidth <= 560 || (event.target as Element).closest("button")) return;
    const panel = this.element<HTMLElement>(REVIEW_PANEL_SELECTOR);
    this.panelDrag = { startX: event.clientX, startY: event.clientY, offsetX: this.panelOffset.x, offsetY: this.panelOffset.y };
    panel.setPointerCapture?.(event.pointerId);
    document.addEventListener("pointermove", this.movePanel, true);
    document.addEventListener("pointerup", this.stopPanelDrag, true);
  }

  private movePanel = (event: PointerEvent) => {
    if (!this.panelDrag) return;
    const panel = this.element<HTMLElement>(REVIEW_PANEL_SELECTOR);
    const width = panel.offsetWidth;
    const height = panel.offsetHeight;
    const baseLeft = window.innerWidth - width - 84;
    const baseTop = window.innerHeight - height - 22;
    const nextLeft = Math.min(window.innerWidth - width - 8, Math.max(8, baseLeft + this.panelDrag.offsetX + event.clientX - this.panelDrag.startX));
    const nextTop = Math.min(window.innerHeight - height - 8, Math.max(8, baseTop + this.panelDrag.offsetY + event.clientY - this.panelDrag.startY));
    this.panelOffset = { x: nextLeft - baseLeft, y: nextTop - baseTop };
    panel.style.translate = `${this.panelOffset.x}px ${this.panelOffset.y}px`;
    if (this.selectedFeedbackId !== null) this.scheduleMarkerUpdate();
  };

  private stopPanelDrag = () => {
    this.panelDrag = null;
    document.removeEventListener("pointermove", this.movePanel, true);
    document.removeEventListener("pointerup", this.stopPanelDrag, true);
  };

  private highlightTarget = (event: PointerEvent) => {
    const target = event.target as Element | null;
    if (!target || this.host.contains(target)) return;
    const rect = target.getBoundingClientRect();
    const outline = this.element<HTMLElement>(".outline");
    Object.assign(outline.style, { display: "block", left: `${rect.left}px`, top: `${rect.top}px`, width: `${rect.width}px`, height: `${rect.height}px` });
  };

  private pickTarget = (event: MouseEvent) => {
    const target = event.target as Element | null;
    if (!target || this.host.contains(target)) return;
    event.preventDefault();
    event.stopPropagation();
    this.selected = targetFor(target);
    this.stopPicking();
    this.openComposer();
  };

  private openComposer(editing?: Annotation) {
    if (!this.selected && !editing) return;
    this.editingAnnotation = editing || null;
    const composer = this.element<HTMLElement>(".composer");
    const target = this.element<HTMLElement>(".target");
    const heading = composer.querySelector("h2")!;
    const textarea = this.element<HTMLTextAreaElement>("#annote-comment");
    const anchor = editing?.anchor || this.selected!;
    heading.textContent = editing ? EDIT_FEEDBACK_LABEL : NEW_FEEDBACK_LABEL;
    const label = annotationLabelInRussian(anchor);
    const text = annotationTextInRussian(anchor);
    target.textContent = text ? `${label}: ${text}` : `Выбранный фрагмент: ${label}`;
    textarea.value = editing?.comment || "";
    this.hideReviewPanel();
    this.element<HTMLElement>(".tool-dock").hidden = true;
    this.element<HTMLButtonElement>("[data-action='launcher']").hidden = true;
    composer.hidden = false;
    window.setTimeout(() => textarea.focus(), 0);
  }

  private cancelComment(showPanel = true) {
    this.selected = null;
    this.editingAnnotation = null;
    const composer = this.element<HTMLElement>(".composer");
    composer.hidden = true;
    const form = this.element<HTMLFormElement>("[data-form='comment']");
    form.reset();
    const error = form.querySelector<HTMLElement>(".error")!;
    error.hidden = true;
    if (showPanel && this.token && !this.picking) this.showReviewPanel();
  }

  private showNotice(message = FEEDBACK_SENT_MESSAGE) {
    const notice = this.element<HTMLElement>(".notice");
    notice.querySelector("span")!.textContent = message;
    notice.hidden = false;
    window.setTimeout(() => { notice.hidden = true; }, 2200);
  }

  private showReviewPanel() {
    if (!this.token) return;
    if (this.picking) this.stopPicking();
    this.renderReviewPanel();
    this.element<HTMLElement>(REVIEW_PANEL_SELECTOR).hidden = false;
    this.updateToolSelection();
    const dock = this.element<HTMLElement>(".tool-dock");
    dock.hidden = false;
    this.element<HTMLButtonElement>("[data-action='launcher']").hidden = true;
    this.scheduleMarkerUpdate();
  }

  private hideReviewPanel() {
    this.element<HTMLElement>(REVIEW_PANEL_SELECTOR).hidden = true;
    this.updateToolSelection();
    if (this.token) {
      const dock = this.element<HTMLElement>(".tool-dock");
      dock.hidden = false;
    }
    this.element<HTMLButtonElement>("[data-action='launcher']").hidden = Boolean(this.token);
    this.scheduleMarkerUpdate();
  }

  private updateToolSelection() {
    const picker = this.element<HTMLButtonElement>(`.tool-button[data-action="${SELECT_ELEMENT_ACTION}"]`);
    const review = this.element<HTMLButtonElement>(`.tool-button[data-action="${OPEN_REVIEW_ACTION}"]`);
    this.root.querySelectorAll<HTMLButtonElement>(`[data-action="${SELECT_ELEMENT_ACTION}"]`).forEach((button) => {
      button.hidden = !this.canComment;
    });
    picker.setAttribute(PRESSED_ATTRIBUTE, String(this.picking));
    review.setAttribute(PRESSED_ATTRIBUTE, String(!this.element<HTMLElement>(REVIEW_PANEL_SELECTOR).hidden));
  }

  private toggleReviewPanel() {
    if (this.element<HTMLElement>(REVIEW_PANEL_SELECTOR).hidden) this.showReviewPanel();
    else this.hideReviewPanel();
  }

  private renderReviewPanel() {
    const list = this.element<HTMLElement>(".feedback-list");
    const annotations = this.annotations;
    const reviewer = this.element<HTMLElement>(".reviewer-name");
    reviewer.textContent = this.reviewerName ? `${this.reviewerName}` : "";
    reviewer.hidden = !this.reviewerName;
    this.element<HTMLElement>(".panel-count").textContent = String(annotations.length);
    this.element<HTMLInputElement>("[data-review-search]").value = this.reviewQuery;
    const entries = annotations.map((annotation, index) => this.renderFeedbackEntry(annotation, index + 1)).join("");
    list.innerHTML = entries || `<p class="feedback-empty">${this.reviewQuery ? "По этому запросу замечаний нет." : "Чтобы оставить замечание, выберите элемент на странице."}</p>`;
    this.renderIcons();
    this.root.querySelectorAll<HTMLButtonElement>("[data-action='jump-feedback']").forEach((button) => button.addEventListener("click", () => {
      const annotation = annotations.find((entry) => entry.id === button.dataset.id);
      if (annotation) this.openFeedback(annotation);
    }));
    this.root.querySelectorAll<HTMLButtonElement>("[data-action='edit-feedback']").forEach((button) => button.addEventListener("click", () => {
      const annotation = annotations.find((entry) => entry.id === button.dataset.id);
      if (annotation) this.openComposer(annotation);
    }));
    this.root.querySelectorAll<HTMLButtonElement>("[data-action='delete-feedback']").forEach((button) => button.addEventListener("click", () => {
      const annotation = annotations.find((entry) => entry.id === button.dataset.id);
      if (annotation) this.deleteFeedback(annotation);
    }));
  }

  private renderFeedbackEntry(annotation: Annotation, index: number) {
    const { anchor, page } = annotation;
    const label = annotationLabelInRussian(anchor);
    const context = anchor.kind === "text" ? anchor.quote || anchor.text : label;
    const path = pageAddress(page.url)?.path || page.path;
    const status = annotation.status === "resolved" ? RESOLVED_FEEDBACK_LABEL : "";
    const author = annotation.author?.name ?? UNKNOWN_AUTHOR_LABEL;
    const searchable = [annotation.comment, author, label, annotationTextInRussian(anchor), anchor.label, anchor.text, anchor.quote, path, status];
    if (!searchable.join(" ").toLowerCase().includes(this.reviewQuery)) return "";
    const time = new Intl.DateTimeFormat(RUSSIAN_LOCALE, { hour: "numeric", minute: "2-digit" }).format(new Date(annotation.createdAt));
    return `<article class="feedback-entry"><div class="feedback-head"><span class="feedback-number">${index}</span><span class="feedback-type">${this.escapeHtml(annotationLabelInRussian(annotation.anchor))}</span><span class="feedback-time">${time}</span></div><button class="feedback-jump" data-action="jump-feedback" data-id="${annotation.id}"><span>${this.escapeHtml(annotation.comment)}</span><span class="feedback-context">${this.escapeHtml(context)}</span><span class="feedback-context">${this.escapeHtml(author)} · ${this.escapeHtml(path)}${status ? ` · ${status}` : ""}</span></button>${this.renderFeedbackControls(annotation, index)}</article>`;
  }

  private renderFeedbackControls(annotation: Annotation, index: number) {
    if (!annotation.canEdit) return "";
    return `<div class="feedback-controls"><button class="feedback-edit" data-action="edit-feedback" data-id="${annotation.id}" aria-label="${EDIT_FEEDBACK_LABEL} ${index}" title="${EDIT_FEEDBACK_LABEL}"><i data-lucide="pencil"></i></button><button class="feedback-delete" data-action="delete-feedback" data-id="${annotation.id}" aria-label="${DELETE_FEEDBACK_LABEL} ${index}" title="${DELETE_FEEDBACK_LABEL}"><i data-lucide="trash-2"></i></button></div>`;
  }

  private openFeedback(annotation: Annotation) {
    if (this.isCurrentPage(annotation.page.url)) {
      this.focusFeedback(annotation);
      return;
    }
    const url = webUrl(annotation.page.url);
    if (!url) return;
    const destination = new URL(window.location.origin + url.pathname + url.search + url.hash);
    window.location.assign(annotationPreviewUrl(destination, annotation.id));
  }

  private focusPendingFeedback() {
    if (this.pageRefreshFrame !== null || !this.pendingFocusId) return;
    const annotation = this.pageAnnotations.find(({ id }) => id === this.pendingFocusId);
    if (!annotation) return;
    this.pendingFocusId = null;
    this.focusFeedback(annotation);
  }

  private resolvedTarget(anchor: Annotation["anchor"]) {
    const selector = this.revealedSelectors.get(anchor);
    return markerTarget(selector ? { ...anchor, selector } : anchor);
  }

  private focusFeedback(annotation: Annotation) {
    if (this.selectedFeedbackId === annotation.id) return this.closeMarkerCard();
    const { anchor } = annotation;
    const selector = this.options.revealTarget?.(anchor);
    if (selector) {
      this.revealedSelectors.set(anchor, selector);
      this.renderHighlights();
    }
    const target = this.resolvedTarget(anchor);
    if (anchor.geometry) {
      window.scrollTo({ left: anchor.geometry.x, top: anchor.geometry.y - window.innerHeight / 2, behavior: "instant" });
    } else {
      target?.scrollIntoView({
        behavior: selector ? "instant" : "smooth",
        block: "center",
        inline: selector ? "center" : "nearest",
      });
    }
    this.selectFeedback(annotation);
  }

  private escapeHtml(value: string) {
    return value.replace(/[&<>"']/g, (character) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[character]!);
  }

  private async deleteFeedback(annotation: Annotation) {
    try {
      const response = await fetch(apiUrl(this.options.apiBase, `/api/review/annotations/${annotation.id}`), {
        method: "DELETE",
        headers: { Authorization: `Bearer ${this.token}` },
      });
      if (response.status === 401) this.requestNewCode();
      if (!response.ok) throw new Error(DELETE_ERROR_MESSAGE);
      this.annotations = this.annotations.filter((entry) => entry.id !== annotation.id);
      this.renderMarkers();
      this.showReviewPanel();
      this.showNotice("Замечание удалено");
    } catch {
      this.showNotice(DELETE_ERROR_MESSAGE);
    }
  }

  private async sendComment(event: SubmitEvent) {
    event.preventDefault();
    const selected = this.selected;
    const editing = this.editingAnnotation;
    if (!selected && !editing) return;
    const form = event.currentTarget as HTMLFormElement;
    const error = form.querySelector<HTMLElement>(".error")!;
    error.hidden = true;
    const comment = String(new FormData(form).get("comment") || "").trim();
    try {
      const response = await this.saveFeedback(comment, selected, editing);
      const annotation = await response.json();
      if (response.status === 401) this.requestNewCode();
      if (!response.ok) {
        error.textContent = apiErrorInRussian(annotation.error, SAVE_ERROR_MESSAGE);
        error.hidden = false;
        return;
      }
      if (editing) this.annotations = this.annotations.map((entry) => entry.id === annotation.id ? annotation : entry);
      else this.annotations.push(annotation);
      this.renderMarkers();
      this.cancelComment(false);
      this.showReviewPanel();
      this.showNotice(editing ? "Замечание обновлено" : "Замечание сохранено");
    } catch {
      error.textContent = SAVE_ERROR_MESSAGE;
      error.hidden = false;
    }
  }

  private saveFeedback(comment: string, selected: SelectedTarget | null, editing: Annotation | null) {
    return fetch(apiUrl(this.options.apiBase, editing
      ? `/api/review/annotations/${editing.id}`
      : "/api/review/annotations"), {
      method: editing ? "PATCH" : "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${this.token}` },
      body: JSON.stringify(editing ? { comment } : {
        comment,
        anchor: selected,
        page: {
          url: window.location.href,
          path: window.location.pathname,
          viewport: { width: window.innerWidth, height: window.innerHeight },
        },
      }),
    });
  }

  private async loadAnnotations() {
    const token = this.token;
    try {
      const response = await fetch(apiUrl(this.options.apiBase, "/api/review/annotations"), { headers: { Authorization: `Bearer ${token}` } });
      if (token !== this.token) return;
      if (response.status === 401) this.clearSession();
      if (!response.ok) return;
      const annotations: Annotation[] = await response.json();
      if (token !== this.token) return;
      this.canComment = response.headers.get(CAN_COMMENT_HEADER) === "true";
      this.reviewerName = decodeURIComponent(response.headers.get(REVIEWER_NAME_HEADER) ?? "");
      this.annotations = annotations.reverse();
      this.updateToolSelection();
      if (!this.element<HTMLElement>(REVIEW_PANEL_SELECTOR).hidden) this.renderReviewPanel();
      this.renderMarkers();
      window.requestAnimationFrame(() => this.focusPendingFeedback());
    } catch {
      // A feedback tool should never interfere with the website it is reviewing.
    }
  }

  private clearSession() {
    this.token = "";
    this.canComment = false;
    this.reviewerName = "";
    this.annotations = [];
    sessionStorage.removeItem(this.sessionKey());
    if (this.picking) this.stopPicking();
    this.cancelComment(false);
    this.hideReviewPanel();
    this.element<HTMLElement>(".tool-dock").hidden = true;
    this.renderMarkers();
  }

  private requestNewCode() {
    this.clearSession();
    this.showUnlock();
  }

  private scheduleMarkerUpdate = () => {
    if (this.markerFrame !== null) return;
    this.markerFrame = window.requestAnimationFrame(() => {
      this.markerFrame = null;
      this.updateMarkerPositions();
    });
  };

  private updateMarkerPositions() {
    const targets = new Set<Element>();
    for (const [annotation, marker] of this.markers) {
      const target = this.resolvedTarget(annotation.anchor);
      if (target) targets.add(target);
      this.positionMarker(marker, annotation.anchor, target);
      if (this.selectedFeedbackId === annotation.id) this.updateSelectedFeedback(marker, target);
    }
    this.observeMarkerTargets(targets);
  }

  private highlightFeedbackTarget(block: Element | null) {
    if (block === this.highlightedBlock) return;
    this.targetHighlight?.cancel();
    this.highlightedBlock = block;
    const frame: Keyframe = {
      outlineColor: ANNOTATION_COLOR,
      outlineStyle: "solid",
      outlineWidth: `${TARGET_HIGHLIGHT_WIDTH}px`,
      outlineOffset: `${-TARGET_HIGHLIGHT_WIDTH}px`,
    };
    this.targetHighlight = block?.animate?.([frame, frame], { duration: 0, fill: "forwards" });
  }

  private selectFeedback(annotation: Annotation) {
    const marker = this.markers.get(annotation);
    if (!marker) return;
    if (this.selectedFeedbackId === annotation.id) return this.closeMarkerCard();
    this.closeMarkerCard();
    this.selectedFeedbackId = annotation.id;
    marker.setAttribute(PRESSED_ATTRIBUTE, "true");
    this.renderMarkerCard(annotation);
    this.updateMarkerPositions();
  }

  private observeMarkerTargets(targets: Set<Element>) {
    for (const target of this.observedTargets) {
      if (targets.has(target)) continue;
      this.targetObserver?.unobserve(target);
      this.targetIntersections.delete(target);
    }
    for (const target of targets) {
      if (!this.observedTargets.has(target)) this.targetObserver?.observe(target);
    }
    this.observedTargets = targets;
  }

  private markerPoint(anchor: Annotation["anchor"], target: Element | null) {
    if (target && !this.isVisibleMarkerTarget(target)) return null;
    if (anchor.geometry) {
      const x = anchor.geometry.x - window.scrollX;
      const y = anchor.geometry.y - window.scrollY;
      return x >= 0 && y >= 0 && x < window.innerWidth && y < window.innerHeight ? { x, y } : null;
    }
    if (!target) return null;
    const rect = anchor.kind === "text"
      ? textRangeFor(target, anchor.quote ?? "")?.getBoundingClientRect()
      : target.getBoundingClientRect();
    if (!rect || !rectIntersectsViewport(rect)) return null;
    if (anchor.kind === "text") return { x: Math.max(0, rect.left), y: Math.max(0, rect.top) };
    return { x: Math.min(rect.right, window.innerWidth) - MARKER_OFFSET, y: Math.max(0, rect.top) - MARKER_OFFSET };
  }

  private isVisibleMarkerTarget(target: Element) {
    return targetIsVisible(target) && (!this.targetObserver || this.targetIntersections.get(target) === true);
  }

  private positionMarker(marker: HTMLElement, anchor: Annotation["anchor"], target: Element | null) {
    const point = this.markerPoint(anchor, target);
    marker.hidden = !point;
    if (!point) return;
    marker.style.left = `${point.x}px`;
    marker.style.top = `${point.y}px`;
  }

  private closeMarkerCard() {
    for (const [annotation, marker] of this.markers) {
      if (annotation.id === this.selectedFeedbackId) marker.setAttribute(PRESSED_ATTRIBUTE, "false");
    }
    this.selectedFeedbackId = null;
    this.highlightFeedbackTarget(null);
    this.element<HTMLElement>(MARKER_CARD_SELECTOR).hidden = true;
  }

  private renderMarkers() {
    const markers = this.element<HTMLElement>(".markers");
    const selectedId = this.selectedFeedbackId;
    this.closeMarkerCard();
    markers.replaceChildren();
    this.markers.clear();
    const current = pageAddress(window.location.href);
    const count = this.element<HTMLElement>(".count");
    count.textContent = String(this.annotations.length);
    count.hidden = this.annotations.length === 0;
    this.renderHighlights();
    this.renderReviewPanel();
    for (const [index, annotation] of this.annotations.entries()) {
      if (!this.isCurrentPage(annotation.page.url, current)) continue;
      const marker = document.createElement("button");
      marker.className = "marker";
      marker.textContent = String(index + 1);
      marker.hidden = true;
      marker.title = "Посмотреть замечание";
      marker.setAttribute(PRESSED_ATTRIBUTE, "false");
      marker.addEventListener("click", () => this.selectFeedback(annotation));
      markers.append(marker);
      this.markers.set(annotation, marker);
    }
    const selected = this.pageAnnotations.find(({ id }) => id === selectedId);
    if (selected) this.selectFeedback(selected);
    else this.updateMarkerPositions();
  }

  private renderMarkerCard(annotation: Annotation) {
    const card = this.element<HTMLElement>(MARKER_CARD_SELECTOR);
    card.innerHTML = `<strong></strong><p></p>`;
    card.querySelector("strong")!.textContent = annotation.author?.name ?? UNKNOWN_AUTHOR_LABEL;
    card.querySelector("p")!.textContent = annotation.anchor.kind === "text" ? `“${annotation.anchor.quote || annotation.anchor.text}” — ${annotation.comment}` : annotation.comment;
  }

  private updateSelectedFeedback(marker: HTMLElement, target: Element | null) {
    const block = target?.closest(ANNOTE_TARGET_SELECTOR) ?? target;
    this.highlightFeedbackTarget(block);
    const card = this.element<HTMLElement>(MARKER_CARD_SELECTOR);
    card.hidden = marker.hidden;
    if (marker.hidden) return;
    const markerRect = marker.getBoundingClientRect();
    const targetRect = block?.getBoundingClientRect() ?? markerRect;
    this.positionMarkerCard(card, markerRect, targetRect);
  }

  private positionMarkerCard(card: HTMLElement, marker: DOMRect, target: DOMRect) {
    const upperEdge = Math.min(marker.top, target.top) - MARKER_CARD_GAP;
    const lowerEdge = Math.max(marker.bottom, target.bottom) + MARKER_CARD_GAP;
    const width = card.offsetWidth;
    const height = card.scrollHeight + card.offsetHeight - card.clientHeight;
    const preferredLeft = marker.right - width;
    const positions = this.markerCardAreas().filter(area => area.right - area.left >= width).flatMap(area => {
      const left = Math.max(area.left, Math.min(preferredLeft, area.right - width));
      const bottom = Math.min(area.bottom, upperEdge);
      const top = Math.max(area.top, lowerEdge);
      const aboveHeight = Math.min(height, bottom - area.top);
      const belowHeight = Math.min(height, area.bottom - top);
      return [
        { left, top: bottom - aboveHeight, height: aboveHeight, distance: Math.hypot(left - preferredLeft, upperEdge - bottom) },
        { left, top, height: belowHeight, distance: Math.hypot(left - preferredLeft, top - lowerEdge) },
      ];
    });
    const minimumHeight = Math.min(height, MARKER_CARD_MIN_HEIGHT);
    const position = positions.filter(option => option.height >= minimumHeight)
      .sort((a, b) => b.height - a.height || a.distance - b.distance)[0];
    card.hidden = !position;
    if (!position) return;
    card.style.maxHeight = `${position.height}px`;
    card.style.top = `${position.top}px`;
    card.style.left = `${position.left}px`;
  }

  private markerCardAreas() {
    const margin = MARKER_CARD_VIEWPORT_MARGIN;
    const gap = MARKER_CARD_GAP;
    const viewport = { left: margin, top: margin, right: window.innerWidth - margin, bottom: window.innerHeight - margin };
    const panel = this.element<HTMLElement>(REVIEW_PANEL_SELECTOR);
    if (panel.hidden) return [viewport];
    const bounds = panel.getBoundingClientRect();
    return [
      { ...viewport, right: Math.min(viewport.right, bounds.left - gap) },
      { ...viewport, left: Math.max(viewport.left, bounds.right + gap) },
      { ...viewport, bottom: Math.min(viewport.bottom, bounds.top - gap) },
      { ...viewport, top: Math.max(viewport.top, bounds.bottom + gap) },
    ];
  }

  private renderHighlights() {
    const highlightConstructor = (globalThis as typeof globalThis & { Highlight?: new (...ranges: Range[]) => unknown }).Highlight;
    const registry = (CSS as typeof CSS & { highlights?: { set(name: string, highlight: unknown): void; delete(name: string): void } }).highlights;
    if (!highlightConstructor || !registry) return;
    const ranges = this.pageAnnotations.flatMap((annotation) => {
      if (annotation.anchor.kind !== "text" || !annotation.anchor.quote) return [];
      const root = this.resolvedTarget(annotation.anchor);
      const range = root ? textRangeFor(root, annotation.anchor.quote) : null;
      return range ? [range] : [];
    });
    registry.delete(this.highlightName);
    if (ranges.length) registry.set(this.highlightName, new highlightConstructor(...ranges));
    if (ranges.length && !this.highlightStyle.isConnected) this.mountHighlightStyle();
  }

  private mountHighlightStyle() {
    const color = this.options.palette?.highlight;
    this.highlightStyle.textContent = `::highlight(${CSS.escape(this.highlightName)}) { color: inherit; }`;
    document.head.append(this.highlightStyle);
    const rule = this.highlightStyle.sheet?.cssRules[0] as CSSStyleRule | undefined;
    rule?.style.setProperty("background-color", validColor(color) ? color : DEFAULT_HIGHLIGHT_COLOR);
  }
}

export const Annote = {
  mount(options: AnnoteOptions) {
    return new AnnoteWidget(options).mount();
  },
};

if (typeof window !== "undefined") {
  Object.assign(window, { Annote });
}
