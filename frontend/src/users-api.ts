type CreateUserRequest = {
  name: string;
  email: string;
  pass: string;
};

export function createUser(user: CreateUserRequest): Promise<Response> {
  return fetch('/api/v1/users', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(user),
  });
}

export type User = {
  user_id: number;
  name: string;
  email: string;
};

export async function login(email: string, pass: string): Promise<User> {
  const response = await fetch('/api/v1/auth/login', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email, pass }),
  });
  if (response.status === 401) throw new Error('Неверный email или пароль.');
  if (!response.ok) throw new Error('Не удалось войти. Попробуйте ещё раз.');
  return response.json();
}

export async function currentUser(signal: AbortSignal): Promise<User | null> {
  const response = await fetch('/api/v1/auth/me', { signal });
  if (response.status === 401) return null;
  if (!response.ok) throw new Error('Не удалось проверить сессию.');
  return response.json();
}

export async function logout(): Promise<void> {
  const response = await fetch('/api/v1/auth/logout', { method: 'POST' });
  if (!response.ok) throw new Error('Не удалось выйти.');
}
