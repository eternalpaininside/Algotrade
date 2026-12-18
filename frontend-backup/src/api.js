const API_BASE = (import.meta.env.VITE_API_BASE_URL || '').replace(/\/$/, '');
const endpoints = {
  login: import.meta.env.VITE_API_LOGIN_PATH || '',
  register: import.meta.env.VITE_API_REGISTER_PATH || '',
};

export async function requestAuth(mode, payload) {
  const path = endpoints[mode];
  if (!path) throw new Error(`Маршрут ${mode === 'login' ? 'входа' : 'регистрации'} ещё не настроен. Укажите его в frontend/.env (см. .env.example).`);
  const url = /^https?:\/\//i.test(path) ? path : `${API_BASE}${path.startsWith('/') ? '' : '/'}${path}`;
  const response = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    credentials: 'include',
    body: JSON.stringify(payload),
  });
  if (!response.ok) {
    const data = await response.json().catch(() => null);
    const serverMessage = typeof data?.message === 'string' ? data.message : typeof data?.error === 'string' ? data.error : '';
    throw new Error(serverMessage || `Сервер отклонил запрос (HTTP ${response.status}).`);
  }
  return response;
}