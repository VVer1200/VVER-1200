## Описание изменения

- **Участок ответственности:** <!-- VVER_1200_Sim_Server / power-unit-operator-simulator / unity / docs -->
- **Связанные требования / задачи / дефекты:** <!-- FR-SRV-*, NFR-SRV-*, CR-001, DEF-* -->
- **Краткая суть изменения:**

## Проверка (Quality Gate)

### Сервер симуляции (`VVER_1200_Sim_Server`)
- [ ] `npm run typecheck` — 0 ошибок
- [ ] `npm run lint` — 0 ошибок
- [ ] `npm run simulation:test` — 16/16 PASS
- [ ] `npm run test:protection` — 7/7 PASS
- [ ] `npm run test:commands` — 3/3 PASS
- [ ] `npm run build` — сборка без ошибок

### Веб-интерфейс (`power-unit-operator-simulator`)
- [ ] `npm test -- --watchAll=false` — PASS (если затронут фронтенд)
- [ ] `npm run build` — сборка без ошибок (если затронут фронтенд)

## Чек-лист независимого review
- [ ] Изменение соответствует границам участка и не содержит посторонних правок.
- [ ] Проверены граничные случаи, обработка ошибок и отсутствие побочных эффектов.
- [ ] При изменении сетевого контракта обновлен `docs/API_AND_PROTOCOLS.md`.
- [ ] Статус проверок CI (`.github/workflows/ci.yml`) — зелёный.
