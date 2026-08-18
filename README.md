# Hotel Vend Box

Система торговых автоматов для отелей Казахстана.

## Приложения

| Приложение | Описание | Пользователи |
|---|---|---|
| `apps/web` | Customer Web App — покупка товаров | Гости отеля (без авторизации) |
| `apps/restock` | Restock App — управление слотами | Персонал отеля |
| `apps/stats` | Stats Dashboard — аналитика | Владельцы и менеджеры |
| `apps/backend` | REST API + Prisma + PostgreSQL | — |

## Запуск на VPS (Docker)

### 1. Клонировать репозиторий
```bash
git clone <repo-url> hotel-vend
cd hotel-vend
```

### 2. Настроить переменные окружения
```bash
cp infra/.env.example infra/.env
nano infra/.env   # заполнить POSTGRES_PASSWORD и JWT_SECRET
```

### 3. Настроить домены в Caddyfile
```bash
nano infra/Caddyfile
# заменить yourdomain.com на ваш домен
```

### 4. Запустить
```bash
cd infra
docker compose up -d
```

### 5. Применить миграции (первый запуск)
Миграции применяются автоматически сервисом `migrate` при каждом запуске.

### 6. Загрузить тестовые данные (опционально)
```bash
docker compose --profile seed up seed
```

Тестовые аккаунты после seed:
- **Владелец:** admin@hotel.kz / admin123
- **Менеджер:** manager@hotel.kz / manager123
- **Персонал:** worker@hotel.kz / worker123

## Разработка локально

```bash
# Установить зависимости
pnpm install --ignore-scripts
pnpm db:generate

# Поднять PostgreSQL и Redis
docker compose -f infra/docker-compose.yml up -d postgres redis

# Применить миграции
cp .env.example .env   # заполнить DATABASE_URL=postgresql://postgres:password@127.0.0.1:5432/hotelvend
pnpm db:migrate

# Загрузить тестовые данные
pnpm db:seed

# Запустить приложения (4 терминала)
pnpm dev:backend   # http://localhost:3000
pnpm dev:web       # http://localhost:5173
pnpm dev:restock   # http://localhost:5174
pnpm dev:stats     # http://localhost:5175
```

## Структура проекта

```
hotel-vend/
├── apps/
│   ├── backend/     # Fastify + TypeScript + Prisma
│   ├── web/         # Customer Web App (React + Vite)
│   ├── restock/     # Restock App (React + Vite, PWA)
│   └── stats/       # Stats Dashboard (React + Vite)
├── infra/
│   ├── docker-compose.yml
│   ├── Caddyfile
│   └── .env.example
└── ARCHITECTURE_AND_ROADMAP.md
```

## Статус реализации

- ✅ Backend REST API (все эндпоинты)
- ✅ Staff авторизация (email + password + JWT + роли)
- ✅ Customer Web App (гостевой checkout, QR-сканер)
- ✅ Restock App (управление слотами)
- ✅ Stats Dashboard (аналитика)
- ✅ Docker Compose для VPS
- ✅ TipTopPay payment widget + notifications
- ✅ MQTT команды MSWBH: backend публикует в `/mqtt_km/user/get/{MAC}`, бокс публикует в `/mqtt_km/user/update/{MAC}`


cmpzxamq50007nz7awutqp6ms
