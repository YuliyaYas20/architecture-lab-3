## Decision 1: Централізація нормалізації статусів оплати в модулі Payments

**Problem:** Логіка інтерпретації статусів платіжного провайдера була розмазана між модулями Orders, Notifications та Reports, що створювало дублювання знань про деталі Stripe та ризик розсинхронізації поведінки при додаванні нового статусу `processing`.

**Evidence:** `src/orders/mapPaymentStatus.ts`, `src/notifications/mapPaymentStatus.ts`, `src/reports/mapPaymentStatus.ts` містили копії перетворення `StripeResponse` у системні статуси.

**Decision:** Створити єдину функцію `normalizePaymentStatus` у `src/payments/internal/normalizeStatus.ts`, експортувати її через публічний індекс `Payments` і видалити дублікати в інших модулях.

**Why:** Принципи Information Hiding та High Cohesion вимагають, щоб деталі зовнішнього провайдера знав лише модуль-власник.

**Alternative:** Винести спільну функцію мапінгу в `src/shared/`.

**Why rejected:** Папка `shared` розмиває межі відповідальності та змушує `shared` залежати від специфічних типів платіжного провайдера.

**Trade-off:** Інші модулі тепер залежать від публічного типу `NormalizedPaymentStatus` із `Payments`, але додавання нових статусів або провайдерів локалізоване в одному місці.

**Verification:** `npm test` (unit-тести у `tests/paymentStatus.test.ts` та функціональні тести `tests/checkout.functional.test.ts`).

## Decision 2: Безпечна обробка невідомого статусу платіжного провайдера

**Problem:** Платіжний провайдер може повернути неочікуваний або новий статус (наприклад, після оновлення API), який не входить у базовий перелік `succeeded`, `requires_action` чи `declined`.

**Evidence:** Початковий мапінг у `src/orders/mapPaymentStatus.ts` не передбачав обробки невідомих значень та підтримки проміжного статусу `processing`.

**Decision:** У `normalizePaymentStatus` для будь-якого невідомого або нерядкового значення повертати стабільний статус `"failed"`, а статус `"requires_action"` переводити у `"processing"`.

**Why:** Захист бізнес-інваріанта від помилкового підтвердження неоплаченого замовлення та відвантаження товару без гарантованої оплати.

**Alternative:** Викидати виняток (`throw new Error`) або переводити невідомий статус у `"processing"`.

**Why rejected:** Виняток ламає стандартний потік обробки відповіді в `OrderService`, а `"processing"` може нескінченно утримувати замовлення в очікуванні без механізму фонової перевірки.

**Trade-off:** У разі появи нового успішного статусу провайдера клієнт тимчасово отримає відмову замість очікування, проте це виключає фінансові втрати.

**Verification:** Unit-тест `"maps unknown status to failed safely"` у `tests/paymentStatus.test.ts`.

## Decision 3: Публічний контракт Payments та розрив циклічної залежності з Orders

**Problem:** `CheckoutController` та `OrderService` напряму імпортували `StripeClient` і `StripePayload` із `payments/internal`, а `StripeClient` викликав `markOrderPaid` з `orders/internal`, створюючи двосторонній цикл і витік деталей провайдера.

**Evidence:** `src/payments/internal/StripeClient.ts:2` імпортував `orders/internal/orderMutations.ts`, а `src/orders/OrderService.ts:4` та `src/checkout/CheckoutController.ts:3` залежали від `StripeClient`.

**Decision:** Створити provider-neutral контракт `PaymentService.authorizePayment` у `src/payments/index.ts`, прибрати виклик `Orders` зі `StripeClient` і перевести споживачів на публічний API `Payments`.

**Why:** Забезпечує Information Hiding і правильний Dependency Direction зверху вниз без циклів.

**Alternative:** Передати callback-функцію оновлення замовлення як параметр у `StripeClient.createCharge`.

**Why rejected:** Це залишає приховану поведінкову залежність `Payments` від життєвого циклу замовлення.

**Trade-off:** Додався шар мапінгу DTO у `PaymentService`, але заміна або додавання провайдера більше не зачіпає `Orders` та `Checkout`.

**Verification:** `npm test` та пошук імпортів у `src/` підтвердили відсутність циклів і витоків.

## Decision 4: Ownership залишків у Inventory та детермінована функція calculateTotal

**Problem:** `OrderService` напряму змінював `database.stock` у циклі по позиціях (ризик часткового списання при нестачі наступного товару), а `calculateTotal` читав глобальний `runtimeConfig`, мутував вхідні `lines` і писав `auditLog`.

**Evidence:** `src/orders/OrderService.ts:15-25` писав у `database.stock`, а `src/shared/calculateTotal.ts:11-22` мутував аргументи й викликав `auditLog.push`.

**Decision:** Інкапсулювати перевірку й списання в атомарному методі `StockRepository.reserve`, прибравши `updateAvailable`, а `calculateTotal` зробити чистою функцією з явними параметрами.

**Why:** Гарантує інваріант `available >= 0` (Ownership) та передбачуване тестування без глобального стану (Local Reasoning).

**Alternative:** Додати транзакційний rollback у `OrderService` при винятку.

**Why rejected:** Залишає прямий запис у сховище товарів за межами `Inventory`, порушуючи Ownership.

**Trade-off:** `CheckoutController` тепер відповідає за передачу конфігу та запис `auditLog`, проте бізнес-логіка обчислень стала повністю ізольованою.

**Verification:** Unit-тести у `tests/level75.test.ts` на `out-of-stock` без часткового списання та чистоту `calculateTotal`.

## AI review

- **Корисна пропозиція AI:** Розділити метод `StockRepository.reserve` на два послідовні цикли (спочатку валідація всіх позицій кошика, потім списання), що просто й надійно гарантує відсутність часткової зміни залишків при помилці `out-of-stock`.
- **Відхилена пропозиція AI:** Створення абстрактного класу `BasePaymentProvider` і фабрики провайдерів уже на рівні 75. Пропозицію відхилено як передчасне ускладнення (overengineering), оскільки для поточного етапу достатньо чистого публічного контракту `PaymentService`.
- **Спосіб перевірки згенерованого рішення:** Усі зміни перевірено запуском `npm test` (збереження поведінки стартових функціональних тестів + 7 нових unit/integration тестів) та перевіркою графа імпортів у терміналі.
