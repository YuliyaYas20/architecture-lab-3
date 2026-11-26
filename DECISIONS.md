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
