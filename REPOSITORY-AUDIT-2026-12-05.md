# Repository audit — 5 dekabr 2026

## Nəticə

2.2.10 versiyası üçün bu icrada yeni təsdiqlənmiş bug və ya regressiya aşkar edilmədi. TypeScript, lint, bütün unit testlər, Chrome native smoke/regression sınaqları, Chrome və Firefox build-ləri, upstream provenance yoxlaması, dependency audit və release checksum yoxlamaları uğurludur. Kodda düzəliş edilmədi; audit qeydi bu hesabatdır.

## Başlanğıc vəziyyəti

| Sahə | Nəticə |
|---|---|
| Repository | `C:/Users/Acer/Desktop/extension` (`n4hkro/avis-extension`) |
| Audit bazası | `main`, `482a79c58046f6be00ce2209457f05c2c692c5ba` — `Harden AVIS task operation boundaries; release 2.2.10` |
| İş ağacı | Başlanğıcda təmiz; staged, unstaged və untracked istifadəçi faylı yox idi |
| Origin | `https://github.com/n4hkro/avis-extension.git`; yoxlama zamanı `main` həmin audit bazası commit-ində idi |
| Upstream | `https://github.com/orkhust/avis.git`; `main` `007fc23e0ccd9bace41eac28702508fc90a41ac3` |
| Mühit | Windows 11 Pro Education 10.0.26300; Node 26.13.1; npm 11.20.0; Python 3.15.2; Git 2.56.0 |
| Layihə | TypeScript, React, WXT; npm; Chrome MV3 və Firefox MV2 |

## Inventar və əhatə

`git ls-files` ilə 121 tracked fayl inventarlaşdırıldı. Kod və test qruplarının hamısı `npm run verify` daxilində yoxlandı; 2.2.10 əməliyyat sərhədlərinin mənbə, reproduksiya və məhdudiyyət xəritəsi [AVIS-CAPTURE-OPERATION-REVIEW.md](AVIS-CAPTURE-OPERATION-REVIEW.md) və [ARCHITECTURE.md](ARCHITECTURE.md) ilə tutuşduruldu. Tarixi audit sənədləri ayrıca tarixçə kimi saxlanılır; bu icra onların hər sətrinin təkrar manual oxunduğunu iddia etmir.

Tracked kod/test inventarındakı 66 yol:

```text
scripts/audit-upstream.ts
scripts/browser-audit-regressions.ts
scripts/browser-smoke.ts
src/background/download-tracker.ts
src/background/portal-controller.ts
src/background/settings-repository.ts
src/entrypoints/background.ts
src/entrypoints/console.ts
src/entrypoints/dashboard/App.tsx
src/entrypoints/dashboard/index.html
src/entrypoints/dashboard/main.tsx
src/entrypoints/dashboard/style.css
src/entrypoints/download-bridge.ts
src/entrypoints/popup/index.html
src/entrypoints/popup/main.ts
src/entrypoints/popup/style.css
src/entrypoints/tasktype-badges.ts
src/features/task-processing/engine-types.ts
src/features/task-processing/settings.ts
src/shared/extension-window.d.ts
src/shared/messaging.ts
src/shared/portal.ts
src/shared/protocol.ts
src/shared/run-presentation.ts
src/shared/settings.test.ts
tests/audit-regressions.test.ts
tests/background.test.ts
tests/badge-parity.test.ts
tests/badge-regressions.test.ts
tests/capture-completion.test.ts
tests/capture-consistency.test.ts
tests/capture-contracts.test.ts
tests/capture-download-safety.test.ts
tests/capture-edge-cases.test.ts
tests/capture-local.test.ts
tests/capture-metadata-scope.test.ts
tests/capture-operation-boundaries.test.ts
tests/capture-portal-lifecycle.test.ts
tests/capture-response-boundaries.test.ts
tests/capture-revalidation.test.ts
tests/capture-task-availability.test.ts
tests/continuous-audit-regressions.test.ts
tests/current-audit-regressions.test.ts
tests/dashboard-regressions.test.tsx
tests/download-tracker.test.ts
tests/engine-parity.test.ts
tests/fixtures/upstream/README-EXTENSION.md
tests/fixtures/upstream/console.js.txt
tests/fixtures/upstream/manifest.json
tests/fixtures/upstream/popup.css
tests/fixtures/upstream/popup.html
tests/fixtures/upstream/popup.js.txt
tests/fixtures/upstream/source.json
tests/fixtures/upstream/tasktype-badges.js.txt
tests/fixtures/upstream/temp.json
tests/helpers/archive.ts
tests/helpers/badge-harness.ts
tests/helpers/engine-harness.ts
tests/helpers/popup-harness.ts
tests/helpers/source.ts
tests/integrity-adversarial.test.ts
tests/popup-parity.test.ts
tests/portal-controller.test.ts
tests/runtime-download-regressions.test.ts
tests/source-parity.test.ts
tests/upstream-provenance.test.ts
```

| Kateqoriya | Fayllar | Audit statusu |
|---|---:|---|
| `src/background` | 3 | Typecheck, lint, build və əlaqəli portal/download testləri keçdi; cari davranış xəritəsi capture review-lərdədir. |
| `src/entrypoints` | 11 | Typecheck, lint, Chrome/Firefox build, native Chromium və əlaqəli regression testləri keçdi. |
| `src/features` | 2 | Typecheck, lint və settings/engine testləri keçdi. |
| `src/shared` | 6 | Typecheck, lint və protocol/settings testləri keçdi. |
| `scripts` | 3 | Upstream audit və iki native browser suite-i işə salındı; hamısı uğurludur. |
| `tests` | 41 | 27 test faylı, 9 upstream fixture və 5 helper; 867 testin hamısı keçdi. Fixture-lər test məlumatıdır, production source deyil. |
| Markdown sənədləri | 19 | Tracked sənədlər inventarlaşdırıldı; aktual audit, arxitektura, README və release qeydləri 2.2.10 davranış xəritəsi ilə tutuşduruldu. |
| Release ZIP-ləri | 26 | 2.1.1–2.2.10 Chrome/Firefox arxivləri binary/generated artifact kimi source review-dən ayrıca saxlanıldı; 26 checksum yoxlamasının hamısı keçdi. |
| Digər tracked fayllar | 10 | Package manifest/lock, build və test config-ləri, `.gitattributes`, `.gitignore`, SHA siyahısı və boş `temp.json`; runtime kod deyil. |

`node_modules`, `.output`, `.wxt` generated/dependency fayllarıdır; manual tracked-source inventarına daxil deyil. `npm audit` dependency ağacını yoxladı. `test-results/` lokal sübut qovluğudur və gitignore-dadır. `catched/` capture məlumatı həssas ola bildiyi üçün gitignore qaydasına uyğun olaraq audit input-u və commit məzmunundan kənarda saxlanıldı; `git ls-files` altında izlənmir.

19 Markdown yol: `ARCHITECTURE.md`, `AUDIT-FIXES-CURRENT.md`, `AUDIT-FIXES.md`, `AVIS-CAPTURE-ANALYSIS.md`, `AVIS-CAPTURE-AVAILABILITY-REVIEW.md`, `AVIS-CAPTURE-COMPLETION.md`, `AVIS-CAPTURE-DEEP-REVIEW.md`, `AVIS-CAPTURE-LIFECYCLE-REVIEW.md`, `AVIS-CAPTURE-METADATA-SCOPE.md`, `AVIS-CAPTURE-OPERATION-REVIEW.md`, `AVIS-CAPTURE-RESPONSE-REVIEW.md`, `AVIS-CAPTURE-REVALIDATION.md`, `DEEP-AUDIT-2026-12-04.md`, `MIGRATION.md`, `README-EXTENSION.md`, `README.md`, `releases/README.md`, `REPO-AUDIT-CURRENT.md`, `REPO-AUDIT.md`. Release arxivləri hər biri Chrome MV3 və Firefox MV2 variantı olmaqla 2.1.1, 2.1.2, 2.2.0–2.2.10 buraxılışlarıdır. Digər 10 yol: `.gitattributes`, `.gitignore`, `biome.json`, `package-lock.json`, `package.json`, `releases/SHA256SUMS.txt`, `temp.json`, `tsconfig.json`, `vitest.config.ts`, `wxt.config.ts`.

## İcra edilmiş yoxlamalar

| Yoxlama | Nəticə | Sübut və əhatə |
|---|---|---|
| `npm run typecheck` | Keçdi | `tsc --noEmit`, verify mərhələsi. |
| `npm run lint` | Keçdi | Biome 59 faylı yoxladı; format və lint xətası tapılmadı. |
| `npm test` | Keçdi | Vitest 28 fayl, 867 test; 0 uğursuz. |
| `npm run build` | Keçdi | Chrome MV3 production build. |
| `npm run test:browser` | Keçdi | Native Chromium smoke; əlavə 119 audit ssenarisi `allPassed: true`, `browserErrors: []`. |
| `npm run build:firefox` | Keçdi | Firefox MV2 production build. Native Firefox brauzer testi deyil. |
| `npm run audit:upstream -- .migration/source-review` | Keçdi | Upstream commit/tree üzrə 8 immutable fayl təsdiqləndi; runtime fərqləri fork dəyişiklikləridir və eynilik iddiası edilmir. |
| `npm audit --audit-level=low` | Keçdi | 0 məlum dependency zəifliyi. |
| Tracked credential-pattern scan | Uyğunluq tapılmadı | Private-key və tanınmış token prefix pattern-ləri tracked text-də axtarıldı; bu, tam SAST/secret-scanner əvəzi deyil. |
| Release SHA-256 yoxlaması | Keçdi | `releases/SHA256SUMS.txt` ilə bütün 26 ZIP uyğun gəldi. |
| `git show --check HEAD`, `git diff --check` | Keçdi | Commit whitespace yoxlaması və boş iş ağacı. |

## Tapıntılar və düzəlişlər

Bu icrada yeni, texniki sübutla təsdiqlənmiş nasazlıq tapılmadı; buna görə runtime kodu və testlər dəyişdirilmədi. Son commitdəki 2.2.10 düzəlişlərinin əsas sübutları `AVIS-CAPTURE-OPERATION-REVIEW.md`-dədir: həmin versiyanın test suite-i status/kimlik yenilənməsini, retry-ni, paralel oxunmanı, ziddiyyətli statusu və cədvəl sərhədlərini yoxlayır. Bu icranın verify nəticəsi həmin regression-ları yenidən keçirdi.

| ID | Ciddilik | Kateqoriya | Fayl | Status |
|---|---|---|---|---|
| — | — | — | — | Yeni təsdiqlənmiş tapıntı yoxdur. |

## Qalan risklər və məhdudiyyətlər

- Canlı AVIS hesabı və real backend cavabları ilə test aparılmadı; server müqaviləsinin faktiki davranışı bu sınaqlardan təsdiqlənmir.
- Firefox MV2 build keçdi, lakin native Firefox brauzer sınağı aparılmadı.
- Statusun təkrar yoxlanması backend əməliyyatı ilə atomik transaction yaratmır; aradakı server-side yarış tam istisna edilmir.
- Dedicated load/throughput/memory benchmark və tam SAST scanner bu icrada işlədilmədi.
- Mövcud sənədlərdə göstərildiyi kimi, BDOC sertifikat trust chain/OCSP/CRL, bütün əlavə imzaların verifikasiyası, tam PDF semantikası, inbox pagination və service worker restart-dan sonra run-u bərpa etmək əhatədən kənardadır.
- Credential scan tanınmış format pattern-ləri ilə məhdud idi; nəticə lokal ignored capture qovluğuna şamil edilmir.

## GitHub

Auditin başlanğıcında remote `origin/main` audit bazası commit-ində idi. Audit qeydi həmin branch-ə adi commit və push üçün hazırlanıb; yekun SHA və remote uyğunluğu icra yekununda təsdiqlənir. Force push, history rewrite və deploy edilməyib.
