import {
  ArrowRight,
  Check,
  ClipboardCheck,
  Code2,
  Github,
  LockKeyhole,
  MessageSquare,
  MousePointer2,
  ShieldCheck,
  Sparkles,
  X,
  createIcons,
} from "lucide";
import "./marketing.css";

const app = document.querySelector<HTMLDivElement>("#app")!;

app.innerHTML = `
  <header class="site-header">
    <a class="wordmark" href="#top" aria-label="Главная страница Annote"><span class="wordmark-mark"><i data-lucide="message-square"></i></span><span>Annote</span></a>
    <nav class="site-nav" aria-label="Основная навигация">
      <a href="#workflow">Как это работает</a>
      <a href="#install">Установка</a>
      <a href="https://github.com/estebancortes/annote" target="_blank" rel="noreferrer">GitHub</a>
    </nav>
    <a class="header-link" href="/demo.html">Попробовать демо <i data-lucide="arrow-right"></i></a>
  </header>

  <main id="top">
    <section class="hero" aria-labelledby="hero-title">
      <div class="hero-backdrop" aria-hidden="true"></div>
      <div class="hero-content content-width">
        <p class="eyebrow light">Открытый инструмент для проверки сайтов</p>
        <h1 id="hero-title">Замечания belongs on the page, not buried in a thread.</h1>
        <p class="hero-copy">В Annote клиенты могут указать на нужный элемент сайта и оставить замечание в защищённом режиме проверки.</p>
        <div class="hero-actions">
          <a class="button button-coral" href="/demo.html">Попробовать демо <i data-lucide="arrow-right"></i></a>
          <a class="button button-ghost" href="https://github.com/estebancortes/annote" target="_blank" rel="noreferrer"><i data-lucide="github"></i>Посмотреть исходный код</a>
        </div>
        <div class="hero-proof"><span><i data-lucide="shield-check"></i>На вашем сервере</span><span><i data-lucide="code-2"></i>Для любых технологий</span><span><i data-lucide="lock-keyhole"></i>Доступ по коду</span></div>
      </div>
    </section>

    <section class="review-showcase content-width" id="workflow" aria-labelledby="workflow-title">
      <div class="section-intro">
        <p class="eyebrow">Как проходит проверка</p>
        <h2 id="workflow-title">Одна ссылка для обсуждения сайта</h2>
        <p>Клиенты отмечают нужные элементы. Вы видите замечания в контексте страницы и закрываете их после внесения изменений.</p>
      </div>
      <div class="review-window" aria-label="Пример интерфейса проверки сайта в Annote">
        <div class="window-bar"><span class="window-dot coral"></span><span class="window-dot yellow"></span><span class="window-dot green"></span><span class="window-url">preview.studio.com</span><span class="window-mode">Режим проверки</span></div>
        <div class="window-body">
          <div class="preview-page">
            <div class="preview-nav"><strong>northstar</strong><span>Работы</span><span>Подход</span><span>Контакты</span></div>
            <div class="preview-hero"><div><p class="preview-kicker">Независимая дизайн-студия</p><h3>Произведите хорошее первое впечатление.</h3><p>Создаём сайты и цифровые продукты с характером.</p><span class="preview-button">Начать проект</span></div><div class="preview-art"><div class="preview-art-card"><p>В этом квартале</p><strong>Работайте в удобном темпе.</strong><span>Новые заявки <b>+42%</b></span></div></div></div>
            <span class="feedback-pin pin-one">1</span><span class="feedback-pin pin-two">2</span>
          </div>
          <aside class="review-popover"><div class="popover-head"><span>Новое замечание</span><i data-lucide="x"></i></div><p class="target-label">hero-heading</p><p class="target-copy">Произведите хорошее первое впечатление.</p><label>Что нужно изменить?</label><div class="fake-input">Можно уточнить, что именно мы запускаем?</div><span class="send-row">Отправить замечание <i data-lucide="arrow-right"></i></span></aside>
        </div>
      </div>
      <div class="workflow-steps">
        <article><span class="step-index">01</span><i data-lucide="lock-keyhole"></i><h3>Поделитесь кодом</h3><p>Передайте клиенту ссылку на сайт и код для доступа к режиму проверки.</p></article>
        <article><span class="step-index">02</span><i data-lucide="mouse-pointer-2"></i><h3>Укажите нужный элемент</h3><p>Annote привязывает замечание к элементу и сохраняет адрес страницы и размер области просмотра.</p></article>
        <article><span class="step-index">03</span><i data-lucide="clipboard-check"></i><h3>Обработайте замечания</h3><p>Открывайте, закрывайте и возвращайте в работу замечания в своей панели.</p></article>
      </div>
    </section>

    <section class="quiet-section">
      <div class="content-width photo-layout">
        <div class="photo-frame"><img src="/images/annote-workbench.png" alt="Веб-дизайнер просматривает сайт с пометками на ноутбуке" /></div>
        <div class="photo-copy"><p class="eyebrow">Работа с клиентами</p><h2>Клиентам проще объяснить, что нужно изменить</h2><p>Клиент открывает сайт, вводит код проверки и оставляет замечания прямо на странице.</p><p>Вы сразу видите, к какой части страницы относится каждое замечание.</p></div>
      </div>
    </section>

    <section class="inbox-section content-width" aria-labelledby="inbox-title">
      <div class="section-intro compact"><p class="eyebrow">Панель команды</p><h2 id="inbox-title">Все замечания в одной панели</h2></div>
      <div class="inbox-preview">
        <div class="inbox-sidebar"><div class="mini-brand"><span><i data-lucide="message-square"></i></span> Annote</div><span class="mini-nav active">Замечания <b>3</b></span><span class="mini-nav">Установка</span><small>На вашем сервере</small></div>
        <div class="inbox-main"><div class="inbox-top"><div><p>Проверка с клиентом</p><h3>Сайт Northstar на проверке</h3></div><span class="mini-button">Скопировать код</span></div><div class="inbox-filter"><strong>Замечания</strong><span>Открыто: 3&nbsp;&nbsp; Закрыто: 8</span></div><div class="feedback-row"><span class="row-number">1</span><div><span class="element-chip">hero-heading</span><p>Можно уточнить, что именно мы запускаем?</p><small>Произведите хорошее первое впечатление.</small></div><i data-lucide="check"></i></div><div class="feedback-row"><span class="row-number">2</span><div><span class="element-chip">hero-cta</span><p>Можем попробовать более нейтральный текст кнопки?</p><small>Начать проект</small></div><i data-lucide="check"></i></div><div class="feedback-row"><span class="row-number">3</span><div><span class="element-chip">client-logos</span><p>Замените логотип последнего партнёра.</p><small>Northstar / Field Notes / Daylight</small></div><i data-lucide="check"></i></div></div>
      </div>
    </section>

    <section class="install-section" id="install">
      <div class="content-width install-layout">
        <div><p class="eyebrow light">Подключение к сайту</p><h2>Добавьте виджет на существующий сайт</h2><p>Annote работает на любой странице, которая поддерживает JavaScript, включая React, Vue, Laravel, WordPress, Webflow и статический HTML.</p><a class="button button-coral" href="https://github.com/estebancortes/annote#readme" target="_blank" rel="noreferrer">Инструкция по установке <i data-lucide="arrow-right"></i></a></div>
        <pre aria-label="Пример подключения Annote"><code>&lt;script src="https://feedback.example.com/annote.js"&gt;&lt;/script&gt;
&lt;script&gt;
  Annote.mount({
    reviewId: "northstar-preview",
    apiBase: "https://feedback.example.com"
  });
&lt;/script&gt;</code></pre>
      </div>
    </section>

    <section class="open-source-section content-width">
      <div><p class="eyebrow">Открытый исходный код</p><h2>Управляйте замечаниями на своей инфраструктуре</h2><p>Разверните Annote на своём сервере и настройте его под работу вашей команды.</p></div>
      <div class="license-note"><i data-lucide="sparkles"></i><span>Лицензия MIT<br /><small>Свободное личное и коммерческое использование</small></span></div>
      <a class="button button-dark" href="https://github.com/estebancortes/annote" target="_blank" rel="noreferrer"><i data-lucide="github"></i>Открыть репозиторий</a>
    </section>
  </main>

  <footer class="site-footer content-width"><a class="wordmark" href="#top"><span class="wordmark-mark"><i data-lucide="message-square"></i></span><span>Annote</span></a><p>Для обсуждения сайтов с клиентами.</p><a href="https://github.com/estebancortes/annote" target="_blank" rel="noreferrer">GitHub</a><a href="https://www.corteslabs.xyz/?utm_source=annote&amp;utm_medium=footer_credit" target="_blank" rel="noopener" data-corteslabs-credit>Разработка CORTÉSLabs</a></footer>
`;

createIcons({
  icons: { ArrowRight, Check, ClipboardCheck, Code2, Github, LockKeyhole, MessageSquare, MousePointer2, ShieldCheck, Sparkles, X },
  attrs: { "stroke-width": 2 },
});
