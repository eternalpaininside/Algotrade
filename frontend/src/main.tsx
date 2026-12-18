import { useEffect, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { Login } from './Login';
import { Registration } from './Registration';
import { currentUser, logout, type User } from './users-api';
import { Workspace } from './workspace/Workspace';
import './styles.css';

function App() {
  const [screen, setScreen] = useState<'registration' | 'login'>(
    'registration',
  );
  const [user, setUser] = useState<User | null>(null);
  const [checking, setChecking] = useState(true);
  const [leaving, setLeaving] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    const controller = new AbortController();
    currentUser(controller.signal)
      .then(setUser)
      .catch(() => {
        if (!controller.signal.aborted)
          setError('Не удалось проверить сессию.');
      })
      .finally(() => {
        if (!controller.signal.aborted) setChecking(false);
      });
    return () => controller.abort();
  }, []);

  async function signOut() {
    setLeaving(true);
    setError('');
    try {
      await logout();
      setUser(null);
      setScreen('login');
    } catch {
      setError('Не удалось выйти. Попробуйте ещё раз.');
    } finally {
      setLeaving(false);
    }
  }

  if (!checking && !user && screen === 'registration') {
    return <Registration onSignIn={() => setScreen('login')} />;
  }

  if (!checking && user) {
    return (
        <Workspace
            user={user}
            onSignOut={signOut}
            leaving={leaving}
            error={error}
        />
    );
  }

  return (
    <>
      <header>
        <span className="mark" aria-hidden="true">
          ◈
        </span>{' '}
        Algotrade
      </header>
      <main className="auth-page">
        <section className="panel" aria-labelledby="auth-title">
          <h1 id="auth-title">{user ? 'Аккаунт' : 'Вход в Algotrade'}</h1>
          {error && (
            <p className="error" role="alert">
              {error}
            </p>
          )}
          {checking ? (
            <p role="status">Проверяем сессию…</p>
          ) : user ? (
            <>
              <p>
                {user.name} · {user.email}
              </p>
              <button onClick={signOut} disabled={leaving}>
                {leaving ? 'Выходим…' : 'Выйти'}
              </button>
            </>
          ) : (
            <>
              <Login
                onLogin={(account) => {
                  setError('');
                  setUser(account);
                }}
              />
              <button
                className="auth-link"
                onClick={() => setScreen('registration')}
              >
                Создать аккаунт
              </button>
            </>
          )}
        </section>
      </main>
    </>
  );
}

createRoot(document.getElementById('root')!).render(<App />);
