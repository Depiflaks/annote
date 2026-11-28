import type { Annotation } from "./types";

export const UNKNOWN_AUTHOR_LABEL = "Автор не указан";
export const RUSSIAN_LOCALE = "ru-RU";
export const CLOSE_LABEL = "Закрыть";
export const CANCEL_LABEL = "Отмена";
export const DELETE_FEEDBACK_LABEL = "Удалить замечание";

const annotationLabels = new Map<string, string>([
  ["text", "Выделенный текст"],
  ["rectangle", "Прямоугольник"],
  ["circle", "Круг"],
  ["freehand", "Рисунок"],
]);

const apiMessages = new Map<string, string>([
  ["Project IDs use lowercase letters, numbers, and hyphens.", "В идентификаторе проекта допустимы строчные латинские буквы, цифры и дефисы."],
  ["Project names need between 2 and 120 characters.", "Название проекта должно содержать от 2 до 120 символов."],
  ["Review codes need between 8 and 120 characters.", "Код проверки должен содержать от 8 до 120 символов."],
  ["Reviewer names need between 1 and 120 characters.", "Имя пользователя должно содержать от 1 до 120 символов."],
  ["That reviewer code is already in use.", "Этот код уже используется."],
  ["Reviewer key required.", "Введите персональный код пользователя."],
  ["The page must belong to an allowed site.", "Замечания можно оставлять на разрешённых сайтах проекта."],
  ["Add at least one client site origin.", "Добавьте хотя бы один адрес сайта клиента."],
  ["Dashboard key required.", "Введите действительный ключ панели."],
  ["A project is already configured.", "Проект уже настроен."],
  ["Project not found.", "Проект не найден."],
  ["Review not found.", "Проверка не найдена."],
  ["That review code is not right.", "Неверный код проверки."],
  ["Review session required.", "Введите код проверки, чтобы продолжить."],
  ["Comments need between 2 and 1200 characters.", "Замечание должно содержать от 2 до 1200 символов."],
  ["Select an HTML element to leave feedback.", "Выберите элемент страницы, чтобы оставить замечание."],
  ["An annotation target is required.", "Укажите, к какой части страницы относится замечание."],
  ["Feedback not found.", "Замечание не найдено."],
  ["Annotation not found.", "Пометка не найдена."],
  ["Unknown status.", "Неизвестный статус."],
  ["Annote could not process that request.", "Annote не удалось обработать запрос."],
]);

const invalidOriginPrefix = "Use a full origin such as https://preview.example.com. Invalid origin: ";
const visualAnnotationKinds = new Set(["rectangle", "circle", "freehand"]);

export function apiErrorInRussian(message: unknown, fallback: string) {
  if (typeof message !== "string") return fallback;
  if (message.startsWith(invalidOriginPrefix)) {
    return `Укажите адрес с протоколом, например https://preview.example.com. Некорректный адрес: ${message.slice(invalidOriginPrefix.length)}`;
  }
  return apiMessages.get(message) ?? fallback;
}

export function annotationLabelInRussian(anchor: Annotation["anchor"]) {
  return annotationLabels.get(anchor.kind ?? "") ?? anchor.label;
}

export function annotationTextInRussian(anchor: Annotation["anchor"]) {
  return visualAnnotationKinds.has(anchor.kind ?? "") ? "Графическая пометка" : anchor.text;
}
