import { useState, type FormEvent } from 'react';
import { createUser } from './users-api';

export function Registration({ onSignIn }: { onSignIn: () => void }) {
  const [pending, setPending] = useState(false);
  const [error, setError] = useState('');
  const [registered, setRegistered] = useState(false);

  async function register(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending) return;

    const data = new FormData(event.currentTarget);
    const name = String(data.get('name') ?? '').trim();
    const email = String(data.get('email') ?? '').trim();
    const pass = String(data.get('pass') ?? '');
    if (!name) {
      setError('Введите имя.');
      return;
    }
    if (pass !== data.get('confirm')) {
      setError('Пароли не совпадают.');
      return;
    }

    setError('');
    setPending(true);
    try {
      const response = await createUser({ name, email, pass });
      if (response.status === 201) {
        setRegistered(true);
      } else if (response.status === 409) {
        setError('Пользователь с этим email уже зарегистрирован.');
      } else if (response.status === 400 || response.status === 422) {
        setError('Проверьте имя, email и длину пароля.');
      } else {
        setError('Сервер не смог создать аккаунт. Попробуйте ещё раз.');
      }
    } catch {
      setError('Не удалось связаться с сервером.');
    } finally {
      setPending(false);
    }
  }

  return (
    <>
      <header>
        <span className="mark" aria-hidden="true">
          ◈
        </span>{' '}
        Algotrade
      </header>
      <main>
        <section className="intro" aria-labelledby="intro-title">
          <h1 id="intro-title">
            От истории
            <br />к прогнозу
          </h1>
          <p>
            Изучайте рыночные данные и проверяйте прогнозы на исторических
            свечах.
          </p>
          <div className="market" aria-hidden="true">
            {[32, 45, 28, 53, 41, 63, 54, 72, 58, 84, 70, 91, 77, 95, 85].map(
              (height, index) => (
                <span
                  key={index}
                  className={index % 4 === 2 ? 'down' : ''}
                  style={{ height: height + '%' }}
                />
              ),
            )}
          </div>
        </section>
        <section className="panel" aria-labelledby="registration-title">
          <h2 id="registration-title">
            {registered ? 'Аккаунт создан' : 'Создать аккаунт'}
          </h2>
          {registered ? (
            <p role="status">Регистрация прошла успешно.</p>
          ) : (
            <form onSubmit={register}>
              <label>
                Имя
                <input
                  name="name"
                  autoComplete="name"
                  maxLength={50}
                  required
                />
              </label>
              <label>
                Email
                <input
                  name="email"
                  type="email"
                  autoComplete="email"
                  maxLength={254}
                  required
                />
              </label>
              <label>
                Пароль
                <input
                  name="pass"
                  type="password"
                  autoComplete="new-password"
                  minLength={15}
                  maxLength={128}
                  aria-describedby="password-hint"
                  required
                />
              </label>
              <small id="password-hint">От 15 до 128 символов</small>
              <label>
                Повторите пароль
                <input
                  name="confirm"
                  type="password"
                  autoComplete="new-password"
                  required
                />
              </label>
              {error && (
                <p className="error" role="alert">
                  {error}
                </p>
              )}
              <button disabled={pending}>
                {pending ? 'Создаём аккаунт…' : 'Зарегистрироваться'}
              </button>
            </form>
          )}
          <button type="button" className="auth-link" onClick={onSignIn}>
            Войти в аккаунт
          </button>
        </section>
      </main>
    </>
  );
}
