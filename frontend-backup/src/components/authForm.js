import { icon } from './icons.js';
import { requestAuth } from '../api.js';
import { validateAuth } from '../utils/validation.js';

export function initAuthForm() {
  const form = document.querySelector('#auth-form');
  const state = { mode: 'login', busy: false };
  const message = document.querySelector('#form-message');
  const password = document.querySelector('#password');
  
  function showMessage(text, kind = 'error') {
    message.className = `form-message ${kind}`;
    message.replaceChildren(document.createTextNode(text));
  }
  function clearMessage() { message.className = 'form-message hidden'; message.textContent = ''; }
  
  function setMode(mode) {
    if (state.busy) return;
    state.mode = mode;
    clearMessage();
    const register = mode === 'register';
    document.querySelector('#name-field').classList.toggle('hidden', !register);
    document.querySelector('#confirm-field').classList.toggle('hidden', !register);
    document.querySelector('#form-options').classList.toggle('hidden', register);
    document.querySelector('#auth-title').textContent = register ? 'Создать аккаунт' : 'Войти в аккаунт';
    document.querySelector('#auth-subtitle').textContent = register ? 'Создайте аккаунт, чтобы сохранять стратегии и результаты тестирования.' : 'Войдите, чтобы продолжить работу со своими стратегиями.';
    document.querySelector('#submit-text').textContent = register ? 'Создать аккаунт' : 'Войти в аккаунт';
    document.querySelector('#bottom-message').firstChild.textContent = register ? 'Уже есть аккаунт? ' : 'Нет аккаунта? ';
    document.querySelector('#switch-auth').textContent = register ? 'Войти' : 'Зарегистрироваться';
    password.autocomplete = register ? 'new-password' : 'current-password';
    form.reset();
    document.querySelectorAll('.tab').forEach(tab => {
      const active = tab.dataset.mode === mode;
      tab.classList.toggle('active', active);
      tab.setAttribute('aria-selected', String(active));
    });
  }
  
  document.querySelectorAll('.tab').forEach(tab => tab.addEventListener('click', () => setMode(tab.dataset.mode)));
  document.querySelector('#switch-auth').addEventListener('click', () => setMode(state.mode === 'login' ? 'register' : 'login'));
  document.querySelectorAll('.show-password').forEach(button => button.addEventListener('click', () => {
    const input = button.parentElement.querySelector('input');
    input.type = input.type === 'password' ? 'text' : 'password';
    button.innerHTML = icon(input.type === 'password' ? 'eye' : 'eyeOff', 19);
    button.setAttribute('aria-label', input.type === 'password' ? 'Показать пароль' : 'Скрыть пароль');
  }));
  
  form.addEventListener('submit', async (event) => {
    event.preventDefault();
    if (state.busy) return;
    clearMessage();
    const email = document.querySelector('#email').value.trim();
    const pass = password.value;
    const isRegister = state.mode === 'register';
    const name = document.querySelector('#name').value.trim();
    const validationError = validateAuth({ email, password: pass, name, confirmPassword: document.querySelector('#confirm-password').value, isRegister });
    if (validationError) return showMessage(validationError);
  
  
    // Имена полей — предварительное соглашение. Сверьте с DTO Go API.
    const payload = isRegister ? { name, email, password: pass } : { email, password: pass };
    state.busy = true;
    const submit = document.querySelector('#submit-button');
    submit.disabled = true;
    document.querySelector('#submit-text').textContent = 'Отправка запроса…';
    try {
      await requestAuth(state.mode, payload);
      showMessage(isRegister ? 'Регистрация подтверждена сервером. Теперь можно войти.' : 'Сервер подтвердил вход. Переход в личный кабинет будет подключён после согласования API сессии.', 'success');
    } catch (error) {
      showMessage(error instanceof Error ? error.message : 'Не удалось отправить запрос.');
    } finally {
      state.busy = false;
      submit.disabled = false;
      document.querySelector('#submit-text').textContent = isRegister ? 'Создать аккаунт' : 'Войти в аккаунт';
    }
  });
}