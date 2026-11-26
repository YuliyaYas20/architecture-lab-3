# Architecture review

## Знайдені порушення

### 1. Information hiding

- **Evidence:** `src/checkout/CheckoutController.ts:3`, `22-27`
- **Practical risk:** Контролер знає формат `StripePayload`. Зміна платіжного провайдера зламає контролер.
- **Fix:** Сховати деталі Stripe у `payments/internal` і дати назовні метод `PaymentsService.authorize()`.

### 2. High cohesion / DRY

- **Evidence:** `src/orders/mapPaymentStatus.ts:3-7`, `src/reports/mapPaymentStatus.ts:3-7`, `src/notifications/mapPaymentStatus.ts:3-7`
- **Practical risk:** Мапінг статусів Stripe продубльовано в 3 модулях — є ризик розсинхрону при додаванні `processing`.
- **Fix:** Винести нормалізацію статусів в одне місце всередині `Payments`.

### 3. Ownership

- **Evidence:** `src/orders/OrderService.ts:15-25`, `src/inventory/StockRepository.ts:8-10`
- **Practical risk:** `OrderService` напряму списує `database.stock`, що може піти в мінус або списати товар частково.
- **Fix:** Передати керування залишками в `InventoryService.reserve()` із перевіркою всіх позицій до запису.

### 4. Dependency direction

- **Evidence:** `src/payments/internal/StripeClient.ts:2`, `src/orders/OrderService.ts:4`
- **Practical risk:** `StripeClient` імпортує `orders/internal/orderMutations.ts`, створюючи цикл `Orders <-> Payments`.
- **Fix:** Прибрати імпорт `Orders` із `StripeClient`, змінювати статус замовлення тільки в `OrderService`.

### 5. Local reasoning

- **Evidence:** `src/shared/calculateTotal.ts:10-20`
- **Practical risk:** `calculateTotal` читає глобальний `runtimeConfig`, мутує масив `lines` і пише в `auditLog`.
- **Fix:** Передавати податок і знижку аргументами, не змінювати `lines`, а логування винести в контролер.

## Change impact prediction

**Requirement:** Додати статус `processing`, прибрати дублювання мапінгу, закрити `Payments` публічним контрактом, передати залишки `Inventory`, розірвати цикл `Orders <-> Payments` і зробити `calculateTotal` чистою функцією.

**Expected files:**

- `src/payments/*` — єдиний мапер статусів, публічний `PaymentsService`, видалення імпорту з `orders/internal`.
- `src/checkout/CheckoutController.ts` — виклик `PaymentsService`, явні параметри для `calculateTotal` та запис в `auditLog`.
- `src/orders/OrderService.ts` — використання `PaymentsService` та `InventoryService`; видалення копії `mapPaymentStatus.ts`.
- `src/inventory/*` — атомарний метод `reserve()` із захистом `available >= 0`.
- `src/shared/calculateTotal.ts` — чиста функція без мутацій і побічних ефектів.
- `tests/*.test.ts` — тести для статусів, резервування та чистоти розрахунку.

**Modules that should not change:**

- `src/database.ts`, `src/config.ts` — структура даних і конфігу не змінюється.
- `src/reports/`, `src/notifications/` — після видалення зайвих `mapPaymentStatus.ts` не залежать від провайдера.

## Actual impact

**Actual files changed:**

- `src/payments/mapPaymentStatus.ts`, `src/payments/PaymentsService.ts`, `src/payments/internal/StripeClient.ts`
- `src/inventory/InventoryService.ts`, `src/inventory/StockRepository.ts`
- `src/orders/OrderService.ts` (видалено дублікати `mapPaymentStatus.ts` у `orders`, `reports`, `notifications`)
- `src/shared/calculateTotal.ts`, `src/checkout/CheckoutController.ts`
- `tests/paymentStatus.unit.test.ts`, `tests/architecture.level75.test.ts`

**Difference from prediction and explanation:**
Прогноз повністю підтвердився: `Reports`, `Notifications`, `database.ts` та `config.ts` залишилися без змін. Усі зміни локалізувалися у модулях-власниках та тестах, а розрив циклу `Orders <-> Payments` прибрав потребу в `orders/internal/orderMutations.ts`.

## Actual impact

**Реально змінені файли:**

- `src/payments/internal/normalizeStatus.ts` та `src/payments/index.ts` — створено єдину нормалізацію статусів і provider-neutral публічний контракт `PaymentService`.
- `src/payments/internal/StripeClient.ts` — прибрано імпорт `orders/internal/orderMutations.ts` (розірвано цикл залежностей) і додано підтримку стану `requires_action`.
- `src/inventory/StockRepository.ts` — прибрано публічний запис `updateAvailable` і додано атомарний метод `reserve`.
- `src/shared/calculateTotal.ts` — прибрано читання `runtimeConfig`, мутацію `lines` та виклик `auditLog`.
- `src/orders/OrderService.ts` та `src/checkout/CheckoutController.ts` — переведено на публічні контракти `StockRepository` і `PaymentService`, видалено дублікати `mapPaymentStatus.ts` у `orders`, `notifications`, `reports`.

**Порівняння з початковим прогнозом:**
Фактичний перелік змінених файлів майже повністю збігся з прогнозом. Додатково довелося змінити `src/checkout/CheckoutController.ts` не лише через прибирання `StripePayload`, а й для перенесення туди побічного ефекту `auditLog.push` і передачі `runtimeConfig` після перетворення `calculateTotal` на чисту функцію. Модулі `notifications` та `reports` після видалення локальних копій `mapPaymentStatus.ts` не потребують змін при додаванні нових статусів провайдера.
