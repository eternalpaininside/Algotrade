# Платформа для алготрейдинга

Проект для сдачи учебного курса "Разработка приложений на JavaScript".

## Участники и их роли

- Илья Б, Go-разработчик, Архитектор
- Иван, Проектировщик БД
- Илья Ж, C++-разработчик
- Кирилл, Инфраструктурщик
- Толя, JS-разработчик

## Используемые технологии

- <b>Golang</b>: основной серверный язык
- <b>C++</b>: язык для сложных вычислений
- <b>Node.js</b>: основной фреймворк для веб-интерфейсов
- <b>PostgreSQL</b>: используемая СУБД
- <b>gRPC</b>: протокол общения между Go и C++ модулями
- <b>HTTP</b>: протокол общения между серверной частью и веб-интерфейсом

## Структура проекта

```text
Algotrade/
├── backend/             # Go: API и основная логика
│   ├── cmd/             # Точки входа
│   ├── internal/        # Внутренний код сервиса
│   └── Dockerfile
├── compute/             # C++: вычисления
│   ├── src/              # Реализация вычислений
│   ├── tests/            # Тесты реализации
│   └── Dockerfile
├── frontend/            # JS: веб-интерфейс
│   ├── src/              # Код приложения
│   └── Dockerfile
├── infrastructure/      # Инструменты
├── proto/               # Контракты gRPC
├── migrations/          # Миграции PostgreSQL
├── docs/                # Документация
├── .github/
│   └── workflows/       # Автоматические проверки
├── compose.yaml         # Запуск контейнеров
├── .env.example         # Пример настроек
├── .gitignore
└── README.md
```

## Локальный запуск

  1. Скопировать `.env.example` в `.env`.
  2. Заполнить переменные окружения.
  3. Установить зависимости фронтенда: `cd frontend && npm install && cd ..`.
  4. Запустить PostgreSQL: `make env-up`.
  5. Открыть порт-форвардер для динамического подсоединения к бд: `make env-port-forward`.
  6. Применить миграции: `make migrate-up`.
  7. Запустить приложение: `make algotrade-run`.

Для запуска всего окружения одной командой использовать `make run`, для остановки — `make stop`.

## Makefile

  * `make env-up` — запуск PostgreSQL.
  * `make env-down` — завершение работы БД.
  * `make env-cleanup` — сброс БД и закрытие порта для работы с ней.
  * `make env-port-forward` — открытие порта для подключения к PostgreSQL.
  * `make env-port-close` — закрытие порта для подключения к PostgreSQL.
  * `make migrate-init` — создание начальной миграции.
  * `make migrate-create seq=<имя>` — создание новых файлов миграций.
  * `make migrate-action action=<up|down>` — выполнение действия с миграциями.
  * `make migrate-up` — применение миграций.
  * `make migrate-down` — откат миграций.
  * `make algotrade-build-go` — сборка Go-бэкенда.
  * `make algotrade-build-cpp` — сборка C++ gRPC-сервера.
  * `make algotrade-build` — сборка Go и C++ вместе.
  * `make algotrade-run` — запуск приложения.
  * `make run` — запуск окружения и приложения.
  * `make stop` — остановка приложения и окружения.