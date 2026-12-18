import { useState, type FormEvent } from 'react';
import { login, type User } from './users-api';

type LoginProps = {
  onLogin: (user: User) => void;
};

export function Login({ onLogin }: LoginProps) {
  const [pending, setPending] = useState(false);
  const [error, setError] = useState('');

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending) return;

    const data = new FormData(event.currentTarget);
    setPending(true);
    setError('');
    try {
      const user = await login(
        String(data.get('email') ?? '').trim(),
        String(data.get('pass') ?? ''),
      );
      onLogin(user);
    } catch (error) {
      setError(error instanceof Error ? error.message : 'Не удалось войти.');
    } finally {
      setPending(false);
    }
  }

  return (
    <form onSubmit={submit}>
      <label>
        Email
        <input
          name="email"
          type="email"
          autoComplete="username"
          maxLength={254}
          required
        />
      </label>
      <label>
        Пароль
        <input
          name="pass"
          type="password"
          autoComplete="current-password"
          maxLength={128}
          required
        />
      </label>
      {error && (
        <p className="error" role="alert">
          {error}
        </p>
      )}
      <button disabled={pending}>{pending ? 'Входим…' : 'Войти'}</button>
    </form>
  );
}
