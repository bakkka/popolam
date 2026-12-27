# Пополам — Android-игра

Простая визуальная головоломка: разрежь цветное поле одной линией так, чтобы каждого цвета
в обеих частях было поровну. Сделано на `Vite + TypeScript + Capacitor 9`.

## Что уже готово

- Рабочее веб-ядро: поле, ведение линии пальцем/мышью, проверка разреза, отмена, сброс, подсказка.
- 40 сгенерированных уровней: 10 полей `4×4` (3–4 цвета) и 30 полей `6×6` (4 цвета).
  У каждого уровня единственное решение при заданных засечках старта и финиша.
- Экран домашнего меню, экран игры, экран результата (звёзды, время, подсказки), список уровней.
- Прогресс и лучшие результаты хранятся в `localStorage` (позже — Capacitor Preferences, если нужно).
- Capacitor-проект для Android уже добавлен в `android/`.
- Автотест `scripts/e2e.mjs` (Playwright + системный Chrome): неверный разрез, подсказка, верный разрез, результат, следующий уровень, список уровней.

## Требования

- Node.js 24+ (проверено на 26.15, Capacitor 9 требует ≥ 24).
- Android Studio 2026.2+ с установленными:
  - Android SDK Platform 37 (её требует шаблон Capacitor 9);
  - Android SDK Build-Tools;
  - Android SDK Platform-Tools;
  - Android SDK Command-line Tools.
- Android-телефон с включённой отладкой по USB.

## Команды

```powershell
npm install              # зависимости
npm run dev              # локальный сервер: http://localhost:5173 (и Network-адрес для телефона)
npm run generate:levels  # перегенерировать уровни в src/data/levels.json
npm run build            # проверка типов + сборка в dist/
npm run cap:sync         # build + копирование web-сборки в android/
npm run android          # открыть android/ в Android Studio
npx cap run android      # собрать и запустить на подключённом телефоне
```

Для запуска на телефоне из терминала:

```powershell
npm run cap:sync
npx cap run android --target <device-id>   # список устройств: npx cap run android --list
```

Либо открыть Android Studio (`npm run android`) и нажать Run.

## Структура

```
src/
  main.ts               экраны, ввод, игровой цикл
  style.css             оформление (пока один базовый стиль)
  data/levels.json      сгенерированные уровни
  game/
    board.ts            проверка разреза, подсказка, форматирование
    colors.ts           палитра и названия цветов
    storage.ts          сохранение прогресса
    types.ts            типы
scripts/
  generate-levels.mjs   генератор уровней с проверкой единственности
  e2e.mjs               e2e-проверка ядра в браузере
  shot.mjs              скриншот страницы
android/                нативный проект Capacitor
```

## Важно

- `appId` сейчас `com.popolam.app` — поменять до публикации в Google Play, если нужен другой.
- В прототипе в списке уровней есть «Демо-режим: открыть все уровни» — для тестирования.
  В релизе его нужно убрать.
- Подсказка пока бесплатная; позже подключим rewarded-рекламу.
- 10 стилей и 500 уровней — следующие этапы.
