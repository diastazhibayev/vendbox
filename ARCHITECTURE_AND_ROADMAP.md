# Hotel Vend Box — Архитектура системы и Roadmap

> Составлено: 2026-05-11  
> Стек подобран под реалии рынка КЗ. Устройство: MSWBH Box (WiFi + MQTT). MVP → Production.

---

## 1. Обзор системы

Система состоит из 4 независимых слоёв:

```
┌───────────────────────────────────────────────────────────────────────────┐
│                           КЛИЕНТСКИЙ СЛОЙ                                 │
│  Customer Web App    Restock App (персонал)   Stats Dashboard (владелец)  │
└───────┬─────────────────────┬──────────────────────┬──────────────────────┘
        │ HTTPS / REST        │ HTTPS / REST          │ HTTPS / REST
┌───────▼─────────────────────▼──────────────────────▼──────────────────────┐
│                          BACKEND (API SERVER)                              │
│   Node.js + TypeScript + Fastify                                           │
│   Auth · Orders · Inventory · Events                                       │
└──────┬──────────────────┬──────────────────────┬───────────────────────────┘
       │ PostgreSQL       │ Redis                 │ MQTT
       │                  │                       │
┌──────▼──────┐   ┌───────▼──────┐   ┌───────────▼────────────┐
│ PostgreSQL  │   │  Redis       │   │   MQTT Broker (EMQX)   │
│ Основная БД │   │  Кэш/очереди │   │   Управление боксами   │
└─────────────┘   └──────────────┘   └──────────┬─────────────┘
                                                 │ MQTT
                                      ┌──────────▼────────────┐
                                      │     MSWBH Box         │
                                      │  7 замков  L1–L7      │
                                      │  USB зарядка  L8      │
                                      │  BLE provisioning     │
                                      └───────────────────────┘
```

### Устройство: MSWBH Box

| Параметр | Значение |
|---|---|
| Протокол управления | WiFi + MQTT |
| Первичная настройка | BLE → WiFi (протокол задокументирован) |
| Замки | L1–L7 (7 шт) |
| USB зарядка | L8 |
| LED подсветка | LED |
| Рекомендуемое время открытия | 800–900 ms |

### Подтверждённый MQTT-формат команд

Команда **открыть замок N** (сервер → бокс):
```json
{ "paramCode": "L1", "paramValue": "on", "paramTime": 900 }
```
`paramCode`: `L1`–`L7` (замки), `L8` (USB зарядка), `LED` (подсветка)  
`paramTime`: миллисекунды. Рекомендуется 800–900 мс. Значение > 5000 мс может повредить мотор.

> ⚠️ **Требует уточнения у производителя:**
> - MQTT топики (publish/subscribe) — в документации не указаны
> - Формат ответа бокса по MQTT (по BLE известно: 1 байт Notify, 1=успех, 0=ошибка — MQTT-аналог неизвестен)
> - Адрес MQTT-брокера и аутентификация устройства (предположительно передаётся через BLE `userData` при провижнинге)

### BLE Provisioning (документировано полностью)

Используется только при первичной настройке бокса персоналом через Restock App.

**BLE сервис UUID:** `0000FEE8-0000-1000-8000-00805F9B34FB`  
**BLE имя устройства:** `ME` (по умолчанию, кастомизируется)

**Поток:**
```
APP → "MSCONFIG"
Box → "ALLOWCONFIG"
APP → [зашифрованный пакет с WiFi SSID + паролем + userData]
Box → "CONFIG_SUCCESS" / "CONFIG_FAIL"
APP → "CONFIG_ACK"
Box → подключается к роутеру
Box → UDP broadcast на порт 48899:
      {"mid": "MSWB2213", "mac": "FAFE12341234", "ip": "192.168.1.100"}
```

**Формат пакета:** `[totalLen][ssidLen][ssid][passwordLen][password][userDataLen][userData][crc]`  
**Шифрование:** AES CBC-128, ключ и IV: `moresenseble8888`  
**userData:** сюда передаётся адрес MQTT-брокера — уточнить формат у производителя

---

## 2. Технологический стек

### Backend

| Компонент | Технология | Обоснование |
|---|---|---|
| Runtime | Node.js 22 LTS + TypeScript | Быстрый старт, огромная экосистема, нативный async |
| Framework | Fastify 5 | В 2x быстрее Express, schema validation из коробки |
| ORM | Prisma 6 | Type-safe queries, миграции, легко читать |
| БД основная | PostgreSQL 16 | ACID, транзакции для платежей и заказов |
| БД кэш/очереди | Redis 7 | Кэш статусов боксов, job queues, rate limiting |
| Очереди | BullMQ (Redis-based) | Retry logic, delayed jobs, мониторинг |
| MQTT Broker | EMQX Community | Масштабируется, dashboard, webhook интеграция |
| Auth | JWT (access 15min + refresh 30d) | Stateless, удобно для mobile |
| Валидация | Zod | Runtime + compile-time safety |
| Логи | Pino + OpenTelemetry | Structured JSON logs, быстро |

### Customer Web App

| Компонент | Технология | Обоснование |
|---|---|---|
| Фреймворк | React 19 + TypeScript | Единый стек с Admin Panel |
| Роутинг | React Router v7 | SPA-навигация |
| State | Zustand + React Query | Легковесно, кэш сетевых запросов |
| UI Kit | shadcn/ui + Tailwind | Консистентность с Admin Panel |
| QR-сканер | html5-qrcode | Камера через браузер (MediaDevices API) |
| Build | Vite 6 | Быстрая сборка, hot-reload |
| PWA | vite-plugin-pwa | Оффлайн-страница, иконка на рабочем столе |

### Restock App (персонал отеля)

Mobile-first PWA для работников, которые физически наполняют боксы.

| Компонент | Технология | Обоснование |
|---|---|---|
| Фреймворк | React 19 + TypeScript | Единый стек |
| UI Kit | shadcn/ui + Tailwind | Крупные кнопки, touch-friendly |
| Build | Vite 6 | |
| PWA | vite-plugin-pwa | Установка на телефон сотрудника |
| Auth | JWT (email + password) | Привязан к конкретному отелю |
| Scope | Только боксы своего отеля | Изоляция по hotel_id |

**Экраны:** список боксов отеля → слоты бокса → выбрать продукт → подтвердить загрузку → force-unlock при застревании.

### Stats Dashboard (владелец / менеджер)

Desktop-ориентированная панель для просмотра аналитики.

| Компонент | Технология | Обоснование |
|---|---|---|
| Фреймворк | React 19 + TypeScript | Единый стек |
| UI Kit | shadcn/ui + Tailwind | |
| Charts | Recharts | Графики выручки |
| Table | TanStack Table | Таблицы заказов с сортировкой |
| Build | Vite 6 | |
| Auth | JWT (email + password) | Роль: manager / owner |
| Scope | Все отели, все боксы | Полный доступ |

**Экраны:** обзор выручки → статус боксов (онлайн/оффлайн) → таблица заказов → история событий устройств → алёрты.

### Инфраструктура

| Компонент | Технология |
|---|---|
| Контейнеры | Docker + Docker Compose (dev) |
| Оркестрация | Docker Compose на одном VPS (MVP), Kubernetes (scale) |
| VPS | Yandex Cloud (есть регион Almaty) или Selectel |
| CI/CD | GitHub Actions |
| SSL | Let's Encrypt (Caddy reverse proxy) |
| Мониторинг | Grafana + Prometheus |

---

## 3. Оплата — агрегатор для Казахстана

### Рекомендация: CloudPayments KZ + Kaspi Pay

#### CloudPayments (основной)
- **Сайт:** cloudpayments.kz
- **Что поддерживает:** Visa, Mastercard, Mir, **Apple Pay, Google Pay**, рекуррентные платежи
- **SDK:** iOS, Android, Web Widget, REST API
- **Комиссия:** ~2.5-3% от транзакции
- **Время подключения:** 3-5 рабочих дней
- **Почему:** Единственный агрегатор в KZ с нативной поддержкой Apple Pay + Google Pay + карты в одном SDK

#### Kaspi Pay (дополнительный метод)
- **Что это:** QR-оплата через Kaspi Bank — используют ~70% казахстанцев
- **SDK:** REST API, генерация QR
- **Комиссия:** ~0.5-1%
- **Почему:** Без Kaspi Pay в KZ теряете больше половины аудитории

#### Схема оплаты в системе

```
Пользователь выбирает товар
         │
         ▼
Создаётся Order (status: pending) в БД
         │
         ▼
    Выбор метода оплаты
    ┌────┴────────────┐
    │                 │
    ▼                 ▼
CloudPayments     Kaspi Pay
(card/Apple/      (QR или
Google Pay)       deeplink)
    │                 │
    └────────┬────────┘
             │
    Webhook от агрегатора
             │
    ▼ payment_success
    Order.status = paid
             │
    Backend → MQTT → MSWBH Box
    Открыть замок N
             │
    Box confirm → Order.status = dispensed
```

#### Fallback логика
```
payment_success → отправить MQTT команду
                → таймаут 10 сек без ответа от бокса
                → retry × 3
                → если всё равно нет ответа → alert персоналу
                → если бокс не открыл → auto-refund через CloudPayments API
```

---

## 4. Схема базы данных

```sql
-- Боксы
boxes (
  id UUID PK,
  mac_address VARCHAR(17) UNIQUE,  -- идентификатор устройства
  model VARCHAR(50),               -- 'mswbh'
  hotel_id UUID FK,
  location VARCHAR(255),
  status VARCHAR(20),              -- 'online' | 'offline' | 'error'
  firmware_version VARCHAR(20),
  last_seen_at TIMESTAMP,
  created_at TIMESTAMP
)

-- Слоты/ячейки бокса
slots (
  id UUID PK,
  box_id UUID FK,
  slot_number INT,                 -- 1-7 (L1-L7)
  status VARCHAR(20),              -- 'available' | 'occupied' | 'empty' | 'locked'
  product_id UUID FK nullable,
  created_at TIMESTAMP
)

-- Продукты
products (
  id UUID PK,
  name VARCHAR(255),
  price DECIMAL(10,2),
  currency VARCHAR(3),             -- 'KZT'
  image_url VARCHAR(500),
  description TEXT
)

-- Заказы
orders (
  id UUID PK,
  box_id UUID FK,
  slot_id UUID FK,
  product_id UUID FK,
  status VARCHAR(30),              -- pending|paid|dispensing|dispensed|failed|refunded
  payment_method VARCHAR(20),      -- 'cloudpayments' | 'kaspi'
  payment_id VARCHAR(255),         -- ID транзакции в агрегаторе
  amount DECIMAL(10,2),
  currency VARCHAR(3),
  created_at TIMESTAMP,
  paid_at TIMESTAMP,
  dispensed_at TIMESTAMP
)

-- Лог всех событий устройств
device_events (
  id UUID PK,
  box_id UUID FK,
  event_type VARCHAR(50),          -- 'mqtt_command' | 'heartbeat' | 'dispense_result'
  payload JSONB,
  created_at TIMESTAMP
)

-- Сотрудники (hotel workers + owners/managers)
staff (
  id UUID PK,
  hotel_id UUID FK nullable,       -- null = владелец/менеджер всех отелей
  email VARCHAR(255) UNIQUE,
  password_hash VARCHAR(255),
  role VARCHAR(20),                -- 'worker' | 'manager' | 'owner'
  name VARCHAR(255),
  created_at TIMESTAMP
)
-- Покупатели — guest checkout, аккаунт не нужен.
-- Заказ идентифицируется по payment_id агрегатора.
```

---

## 5. API Endpoints

### MQTT (единственный протокол управления боксами)

```
# Формат команды — подтверждён производителем:
Publish:   device/{mac}/command     # Сервер → Бокс
           {"paramCode":"L1","paramValue":"on","paramTime":900}

# Топики ответа и статуса — ⚠️ уточнить у производителя:
Subscribe: device/{mac}/status      # Бокс → Сервер (статус, heartbeat)
Subscribe: device/{mac}/event       # Бокс → Сервер (результат открытия)
```

### Auth API (для персонала, не для покупателей)

```
POST /api/v1/auth/login             # email + password → JWT (worker/manager/owner)
POST /api/v1/auth/refresh           # refresh token → новый access token
```

### Customer API (гостевой, без авторизации)

```
GET  /api/v1/boxes/:id/slots        # Список слотов с товарами
POST /api/v1/orders                 # Создать заказ (guest, user_id не нужен)
GET  /api/v1/orders/:id             # Статус заказа (polling)
POST /api/v1/payments/cloudpayments/webhook   # Webhook от CloudPayments
POST /api/v1/payments/kaspi/webhook           # Webhook от Kaspi
```

### Restock API (JWT — роль: worker, scope: hotel_id)

```
GET  /api/v1/restock/boxes                    # Боксы своего отеля
GET  /api/v1/restock/boxes/:id/slots          # Слоты бокса
PUT  /api/v1/restock/slots/:id                # Загрузить продукт в слот
DELETE /api/v1/restock/slots/:id/product      # Очистить слот
POST /api/v1/restock/boxes/:id/unlock/:slot   # Force-unlock конкретного слота
GET  /api/v1/products                         # Каталог продуктов для выбора
```

### Stats API (JWT — роль: manager / owner, scope: все отели)

```
GET  /api/v1/stats/overview          # Сводка: выручка, заказы, онлайн боксов
GET  /api/v1/stats/boxes             # Все боксы с агрегированной статистикой
GET  /api/v1/stats/boxes/:id         # Детали бокса + история событий
GET  /api/v1/stats/orders            # Заказы с фильтрами (статус, бокс, дата)
GET  /api/v1/stats/analytics         # Графики выручки по дням/боксам
GET  /api/v1/stats/device-events     # Лог событий устройств
```

---

## 6. Текущее состояние проекта (актуально на 2026-05-19)

### Что уже реализовано (scaffold готов, код написан)

#### Monorepo
- ✅ `pnpm` workspaces, единый `tsconfig.base.json`
- ✅ Зависимости установлены (`pnpm install --ignore-scripts`)
  > **Известная проблема:** esbuild@0.28.0 не имеет prebuilt-бинаря для Node.js v24 на Windows. Обходной путь — `pnpm install --ignore-scripts`. После каждой установки запускать `pnpm db:generate`.

#### Backend (`apps/backend/`)
- ✅ Fastify 5 + TypeScript + Zod валидация
- ✅ Prisma 6 схема: Hotel, Box, Slot, Product, Order, DeviceEvent
- ✅ Customer API: `/boxes/:id/slots`, `/orders`, `/payments` (guest, без OTP)
- ✅ MQTT client (EMQX): subscribe `device/{mac}/status` и `device/{mac}/event`
- ✅ DeviceService: MSWBH MQTT команды
- ✅ OrderService: полный flow create→pay→dispense→confirm
- ✅ PaymentService: CloudPayments HMAC webhook + Kaspi QR + auto-refund
- ✅ BullMQ: retry диспенсинга × 3, таймаут 10с, авторефанд при исчерпании
- ✅ Dockerfile (multi-stage)
- ⬜ Auth переработать: staff (email+password+роли) вместо OTP
- ⬜ Restock API и Stats API вместо единого Admin API
- ⬜ Prisma миграции не применены (нужен запущенный PostgreSQL + `pnpm db:migrate`)

#### Customer Web App (`apps/web/`)
- ✅ React 19 + Vite 6 + Tailwind + PWA манифест
- ✅ Страница бокса: сетка слотов с товарами, выбор метода оплаты (guest flow)
- ✅ QR-сканер через браузер (`html5-qrcode`)
- ✅ Страница статуса заказа (polling каждые 2с)
- ✅ React Query для данных
- ⬜ Убрать остатки OTP auth из кода

#### Restock App (`apps/restock/`) — требует создания
- ⬜ Выделить из `apps/admin/` в отдельный Vite проект
- ⬜ Mobile-first PWA (крупные кнопки, touch)
- ⬜ Login (email + password) → JWT с привязкой к hotel_id
- ⬜ Список боксов отеля → слоты → выбор продукта → сохранить
- ⬜ Force-unlock слота

#### Stats Dashboard (`apps/stats/`) — требует создания
- ⬜ Выделить из `apps/admin/` в отдельный Vite проект
- ✅ Dashboard, BoxesPage, OrdersPage, AnalyticsPage (код есть в `apps/admin/`)
- ⬜ Login (email + password) → JWT (manager/owner)
- ⬜ История событий устройств (device_events)
- ⬜ Алёрты: бокс оффлайн → Telegram

#### Инфраструктура
- ✅ `infra/docker-compose.yml`: PostgreSQL 16, Redis 7, EMQX 5.6, Grafana, Prometheus
- ✅ `infra/Caddyfile`: reverse proxy с Let's Encrypt
- ✅ `.github/workflows/deploy.yml`: typecheck → build → SSH deploy

### Как запустить локально

```bash
# 1. Установить зависимости
pnpm install --ignore-scripts
pnpm db:generate

# 2. Поднять инфраструктуру
docker compose -f infra/docker-compose.yml up -d postgres redis emqx

# 3. Применить миграции БД
pnpm db:migrate

# 4. Запустить (четыре отдельных терминала)
pnpm dev:backend   # → http://localhost:3000
pnpm dev:web       # → http://localhost:5173   (Customer Web App)
pnpm dev:restock   # → http://localhost:5174   (Restock App — персонал)
pnpm dev:stats     # → http://localhost:5175   (Stats Dashboard — владелец)
```

> **Примечание по DATABASE_URL:** Docker Desktop на Windows пробрасывает порты через IPv4 (127.0.0.1), но `localhost` может резолвиться в IPv6 (::1). Используйте `127.0.0.1` явно в `.env`.

### Что ещё не сделано
- ⬜ Разделить `apps/admin/` → `apps/restock/` + `apps/stats/`
- ⬜ Staff auth: email + password + роли (worker / manager / owner)
- ⬜ Подключение CloudPayments KZ и Kaspi Pay API (нужны реальные ключи)
- ⬜ Уточнить у производителя MSWBH: MQTT топики, формат ответа, userData для MQTT-брокера
- ⬜ VPS, SSL, production deploy
- ⬜ E2E тесты, load tests, penetration test
- ⬜ Grafana дашборды (алёрты в Telegram)
- ⬜ Seed данных: отели, боксы, продукты, staff аккаунты

---

## 7. Детальный Roadmap

### Phase 0 — Подготовка (1 неделя)
**Срок: 2026-05-11 → 2026-05-17**

- [ ] Зарегистрировать юр.лицо / ИП в Казахстане (нужно для CloudPayments)
- [ ] Подать заявку на подключение к CloudPayments KZ
- [ ] Подать заявку на Kaspi Pay API
- [x] Настроить GitHub репозиторий (monorepo: `apps/backend`, `apps/web`, `apps/restock`, `apps/stats`)
- [ ] Поднять VPS в Yandex Cloud (Almaty), настроить Docker, Caddy, SSL
- [ ] **Связаться с производителем MSWBH** — запросить MQTT топики, формат ответа, userData для брокера
- [x] Настроить GitHub Actions: lint + test + deploy pipeline

**Выход:** Инфраструктура готова, MSWBH бокс шлёт MQTT на сервер, топики подтверждены.

---

### Phase 1 — Backend Core (3 недели)
**Срок: 2026-05-18 → 2026-06-07**

**Неделя 1: Основа**
- [x] Инициализировать Fastify + TypeScript + Prisma
- [x] Реализовать схему БД (схема написана, `pnpm db:migrate` нужен запущенный PG)
- [ ] Staff auth: email + password → JWT, роли worker/manager/owner
- [x] Базовые CRUD: boxes, slots, products

**Неделя 2: Логика устройств**
- [x] MQTT интеграция: подписка на `device/{mac}/status`
- [x] Отправка команд MSWBH: `{"paramCode": "L1", "paramValue": "on", "paramTime": 900}`
- [ ] Обновить MQTT топики после подтверждения производителем
- [x] `device_events` логирование всего

**Неделя 3: Заказы и платежи**
- [x] Order flow: create → pay → dispense → confirm
- [x] CloudPayments интеграция: webhook + HMAC (нужны реальные ключи)
- [x] Kaspi Pay интеграция: генерация QR (нужны реальные ключи)
- [x] BullMQ job: retry открытия замка при таймауте
- [x] Auto-refund при failure через CloudPayments API

**Выход:** Можно купить товар через API, бокс откроет слот, деньги списаны/возвращены.

---

### Phase 2 — Restock App + Stats Dashboard (2 недели)
**Срок: 2026-06-08 → 2026-06-21**

**Неделя 1: Restock App (`apps/restock/`)**
- [ ] Выделить из `apps/admin/` в отдельный Vite проект
- [ ] Staff login (email + password → JWT, scope: hotel_id)
- [ ] Список боксов отеля → слоты с текущим продуктом
- [ ] Выбор продукта из каталога → загрузить в слот
- [ ] Force-unlock слота
- [ ] PWA манифест — установка на телефон сотрудника

**Неделя 2: Stats Dashboard (`apps/stats/`)**
- [ ] Выделить из `apps/admin/` в отдельный Vite проект
- [ ] Manager/owner login (email + password → JWT)
- [ ] Dashboard: сводка выручки, кол-во заказов, онлайн боксов
- [ ] Таблица заказов с фильтрами (статус, бокс, дата, пагинация)
- [ ] Графики выручки по дням и по боксам (Recharts)
- [ ] История событий устройств (device_events таблица)
- [ ] Алёрт: бокс оффлайн → Telegram уведомление

**Выход:** Работник наполняет бокс через телефон. Владелец видит статистику на ноутбуке.

---

### Phase 3 — Customer Web App (2 недели)
**Срок: 2026-06-22 → 2026-07-05**

**Неделя 1: Каталог (без auth)**
- [x] Vite + React проект, React Router, React Query
- [x] QR-сканер через браузер (html5-qrcode + MediaDevices API) → открыть страницу бокса
- [x] Страница бокса: список слотов с товарами, ценами, фото
- [ ] Убрать OTP auth — guest checkout, авторизация не нужна

**Неделя 2: Оплата + Статус**
- [ ] CloudPayments Web Widget: оплата картой (нужны реальные ключи + виджет скрипт)
- [ ] Apple Pay и Google Pay через CloudPayments Web Widget
- [x] Kaspi Pay: deeplink (`kaspi://...`) или QR-код на экране
- [x] Страница статуса заказа (polling каждые 2с → dispensed/failed)
- [x] PWA-манифест: пользователь может добавить сайт на рабочий стол

**Замечание по BLE-провижнингу:**
BLE-провижнинг MSWBH через Web Bluetooth API не поддерживается на iOS Safari.
Провижнинг выполняется персоналом через Restock App на Android Chrome.

**Выход:** Гость отеля может купить товар с браузера за 30 секунд.

---

### Phase 4 — Тестирование и hardening (2 недели)
**Срок: 2026-07-06 → 2026-07-19**

**QA**
- [ ] E2E тест: купить товар → бокс открылся → статус dispensed
- [ ] Тест failure path: бокс не ответил → refund прошёл
- [ ] Load test: 50 одновременных заказов
- [ ] Тест потери WiFi: бокс переподключился, незавершённый заказ завершился

**Security**
- [ ] Penetration test API (OWASP top 10)
- [ ] Проверка webhook подписей (CloudPayments HMAC, Kaspi)
- [ ] Rate limiting на auth endpoints
- [ ] Audit log для admin действий

**Мониторинг**
- [ ] Grafana dashboard: заказы/мин, статус боксов, ошибки платежей
- [ ] Uptime alerts в Telegram (через Grafana alerting)

---

### Phase 5 — Soft Launch (1 неделя)
**Срок: 2026-07-20 → 2026-07-26**

- [ ] Деплой в 1 отель (пилот), 1-2 бокса
- [ ] Обучение персонала (Restock App + BLE provisioning)
- [ ] Мониторинг первых реальных транзакций
- [ ] Сбор фидбека, hotfix'ы

**Полный деплой: 2026-07-27**

---

## 8. Сводная таблица сроков

| Фаза | Что делаем | Старт | Финиш | Недель |
|---|---|---|---|---|
| Phase 0 | Инфраструктура + регистрации + MSWBH топики | 11.05 | 17.05 | 1 |
| Phase 1 | Backend Core + Payments | 18.05 | 07.06 | 3 |
| Phase 2 | Restock App + Stats Dashboard | 08.06 | 21.06 | 2 |
| Phase 3 | Customer Web App | 22.06 | 05.07 | 2 |
| Phase 4 | QA + Security + Monitoring | 06.07 | 19.07 | 2 |
| Phase 5 | Soft Launch → Production | 20.07 | 26.07 | 1 |
| **Итого** | | **11.05** | **26.07** | **~11** |

---

## 9. Команда (минимальная)

| Роль | Фокус | Загрузка |
|---|---|---|
| Backend Dev (1) | Node.js API, БД, MQTT, платежи | Full-time |
| Frontend Dev (1) | Customer Web App + Restock App + Stats Dashboard | Full-time |
| QA (1) | E2E, load tests | Part-time (Phase 4) |

Если команда 1-2 человека — сдвинуть сроки × 1.5.

---

## 10. Риски и митигация

| Риск | Вероятность | Митигация |
|---|---|---|
| CloudPayments не успеет подключить до Phase 1 | Средняя | Подавать заявку в Phase 0. Временно использовать тестовый режим. |
| Kaspi Pay API закрыт для новых интеграций | Средняя | Kaspi Pay через QR (без API) как fallback — просто показываем QR. |
| MSWBH MQTT-топики не задокументированы | Высокая | Связаться с производителем в Phase 0 — это блокер для Phase 1. |
| Потеря заказа при падении сервера во время диспенсинга | Средняя | BullMQ job с retry + идемпотентный confirm endpoint. |
| Бокс не отвечает по MQTT после оплаты | Средняя | Retry × 3 с таймаутом 10с, затем auto-refund через CloudPayments API. |

---

## 11. Структура репозитория

```
hotel-vend/
├── apps/
│   ├── backend/           # Fastify + TypeScript
│   │   ├── src/
│   │   │   ├── routes/    # customer/, restock/, stats/, auth/
│   │   │   ├── services/  # DeviceService, OrderService, PaymentService
│   │   │   ├── mqtt/      # MQTT client, command sender
│   │   │   ├── jobs/      # BullMQ jobs
│   │   │   └── prisma/    # Schema + migrations
│   │   └── Dockerfile
│   ├── web/               # React + Vite (Customer Web App — guest, no auth)
│   │   ├── src/
│   │   │   ├── pages/     # Box catalog, Order status
│   │   │   ├── components/
│   │   │   └── services/  # API client, payments, QR scanner
│   │   └── Dockerfile
│   ├── restock/           # React + Vite PWA (hotel workers — mobile-first)
│   │   ├── src/
│   │   │   ├── pages/     # Login, BoxList, SlotGrid, ProductPicker
│   │   │   └── components/
│   │   └── Dockerfile
│   └── stats/             # React + Vite (owners/managers — desktop)
│       ├── src/
│       │   ├── pages/     # Login, Dashboard, Orders, Analytics, DeviceEvents
│       │   └── components/
│       └── Dockerfile
├── infra/
│   ├── docker-compose.yml
│   ├── Caddyfile
│   └── grafana/
└── .github/
    └── workflows/
        └── deploy.yml
```

---

## 12. Следующий шаг (прямо сейчас)

1. **Связаться с производителем MSWBH** — запросить MQTT топики и формат ответа (блокер для Phase 1)
2. **Подать заявку в CloudPayments KZ** — ключи вставить в `apps/backend/.env`
3. **Разделить `apps/admin/`** → `apps/restock/` + `apps/stats/`, обновить Restock API и Stats API
4. **Запустить базу данных** — `docker compose -f infra/docker-compose.yml up -d postgres redis emqx` + `pnpm db:migrate`
5. **Настроить VPS** — развернуть `infra/docker-compose.yml` на Yandex Cloud, прописать домен в `Caddyfile`
