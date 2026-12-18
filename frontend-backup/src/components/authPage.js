import { icon } from './icons.js';
import { chart } from './chart.js';

export function renderAuthPage(app) {
  app.innerHTML = `
  <div class="shell">
    <header class="topbar">
      <a class="brand" href="/" aria-label="AlgoTrade — главная"><span class="brand-mark"><span></span><span></span><span></span></span><span>algo<span class="brand-accent">trade</span></span><span class="brand-beta">BETA</span></a>
      <div class="topbar-right"><span class="system-indicator"><i></i> Платформа тестирования стратегий</span></div>
    </header>
    <main class="layout">
      <section class="showcase" aria-labelledby="showcase-title">
        <div class="showcase-inner">
          <div class="eyebrow"><span class="eyebrow-dot"></span> BUILT FOR BETTER DECISIONS</div>
          <h1 id="showcase-title">Проверяй гипотезы.<br><span>Торгуй осознанно.</span></h1>
          <p class="hero-copy">Создавай торговые стратегии, тестируй их на исторических данных и оценивай результат до выхода на рынок.</p>
          <div class="chart-card">
            <div class="chart-top"><div><span class="chart-dot"></span><span>BTC / USD</span><span class="chart-tiny">Исторические данные</span></div><span class="market-pill">BACKTEST PREVIEW</span></div>
            <div class="chart-numbers"><strong>$67,842.90</strong><span>+2.84% ↗</span></div>
            ${chart}
            <div class="chart-bottom"><span>JAN</span><span>FEB</span><span>MAR</span><span>APR</span><span>MAY</span></div>
            <div class="chart-stats"><div><small>ПРИБЫЛЬНОСТЬ</small><b class="positive">+24.8%</b></div><div><small>МАКС. ПРОСАДКА</small><b>−8.2%</b></div><div><small>ПРОВЕДЕНО ТЕСТОВ</small><b>1,284</b></div></div>
            <p class="chart-disclaimer">Иллюстративные данные интерфейса — не результаты реального тестирования.</p>
          </div>
          <div class="selling-points"><div><span class="benefit-icon">${icon('chart', 19)}</span><div><b>Данные вместо догадок</b><small>Исторические котировки и наглядные метрики</small></div></div><div><span class="benefit-icon">${icon('shield', 19)}</span><div><b>Тестируй без риска</b><small>Оцени стратегию без реальных сделок</small></div></div></div>
        </div>
        <div class="showcase-footer">© ${new Date().getFullYear()} AlgoTrade <span>Исследуй. Тестируй. Анализируй.</span></div>
      </section>
      <section class="auth-side" aria-labelledby="auth-title">
        <div class="auth-content">
          <div class="auth-symbol">${icon('chart', 26)}</div>
          <p class="auth-kicker">ДОБРО ПОЖАЛОВАТЬ</p>
          <h2 id="auth-title">Войти в аккаунт</h2>
          <p id="auth-subtitle" class="auth-subtitle">Войдите, чтобы продолжить работу со своими стратегиями.</p>
          <div class="tabs" role="tablist" aria-label="Режим авторизации"><button class="tab active" role="tab" type="button" data-mode="login" aria-selected="true">Вход</button><button class="tab" role="tab" type="button" data-mode="register" aria-selected="false">Регистрация</button></div>
          <form id="auth-form" novalidate>
            <div class="field hidden" id="name-field"><label for="name">Имя пользователя</label><input id="name" name="name" type="text" autocomplete="username" placeholder="Как к вам обращаться" minlength="2" maxlength="60" /></div>
            <div class="field"><label for="email">Электронная почта</label><input id="email" name="email" type="email" autocomplete="email" required placeholder="example@email.com" /></div>
            <div class="field"><div class="field-label"><label for="password">Пароль</label></div><div class="password-wrap"><input id="password" name="password" type="password" autocomplete="current-password" required minlength="8" placeholder="Введите пароль"/><button class="show-password" type="button" aria-label="Показать пароль" title="Показать пароль">${icon('eye', 19)}</button></div></div>
            <div class="field hidden" id="confirm-field"><label for="confirm-password">Подтверждение пароля</label><div class="password-wrap"><input id="confirm-password" name="confirm-password" type="password" autocomplete="new-password" placeholder="Повторите пароль"/><button class="show-password" type="button" aria-label="Показать пароль" title="Показать пароль">${icon('eye', 19)}</button></div></div>
            <div class="form-options" id="form-options"><label class="remember"><input type="checkbox" id="remember"/><span>Запомнить меня</span></label></div>
            <div id="form-message" class="form-message hidden" role="status" aria-live="polite"></div>
            <button id="submit-button" class="primary-button" type="submit"><span id="submit-text">Войти в аккаунт</span>${icon('arrow', 19)}</button>
            <div class="bottom-message" id="bottom-message">Нет аккаунта? <button type="button" class="text-action" id="switch-auth">Зарегистрироваться</button></div>
          </form>
          <div class="auth-security">${icon('lock', 15)}<span>Данные передаются на сервер по настроенному API. Используйте HTTPS в рабочей среде.</span></div>
        </div>
        <footer class="auth-footer"><span>© ${new Date().getFullYear()} AlgoTrade</span><span>Платформа для учебного анализа стратегий</span></footer>
      </section>
    </main>
  </div>`;
}
