# Tam repository inventarı — 5 dekabr 2026

Əsas nəticələr: [audit hesabatı](REPOSITORY-AUDIT-FULL-2026-12-05.md). İlkin 122 tracked faylın hamısı aşağıdadır; 2.2.11 üçün 1 native test skripti, 2 audit sənədi və 2 release ZIP-i ilə yekun inventar **127 fayldır**. `.output`, `.wxt`, `node_modules`, `catched`, `.migration`, browser profilləri və `test-results` Git inventarına daxil edilmir. Real capture yalnız lokal offline test girişidir, commit/paket hissəsi deyil.

Aktiv src/test/skriptlər tam oxunub; manual oxuma kompilyasiya və runtime yoxlaması ilə tamamlanıb. Test helper-lərində mock vaxt/şəbəkə məhdudiyyətləri native brauzer ilə qismən tamamlanır. Böyük upstream fixture, generated lock və binary paketlərin ayrıca üsulu aşağıda göstərilir. Tarixi sənədlərin yoxlaması onların bütün əvvəlki vendor/capture araşdırmasını təkrar etmək iddiası deyil. Yeni report/inventar özünü hash-ləyən sənəd deyil; ilkin bütün byte/hash qeydləri ignored evidence-dədir.

## Modul xəritəsi

| Modul | Məqsəd / yollar | Girişlər | Çıxışlar / yan təsir | Asılılıqlar | Risklər | Test statusu | Nəticə |
|---|---|---|---|---|---|---|---|
| M01 | Background mesaj router-i — `src/entrypoints/background.ts` | runtime message, sender, tab lifecycle | səlahiyyət yoxlaması, typed reply, xidmət çağırışı | WXT browser; Zod protocol; controller/tracker | saxta sender, qarışıq tab, təkrar listener | background/runtime-download testləri; native unauthorized probe | Yeni problem təsdiqlənməyib |
| M02 | Portal controller — `src/background/portal-controller.ts` | tab ID, settings, document probe | status, serial launch, safe stop | scripting/tabs; settings; origin qaydaları | navigation race, duplicate start, SPA stop | portal-controller suite; native navigation/parallel/SPA ssenariləri | Yeni problem təsdiqlənməyib |
| M03 | Native endirmə izləyicisi — `src/background/download-tracker.ts` | download ticket, sender document, native event/search | yalnız uyğun completed download təsdiqi | downloads/tabs; timers; in-memory map | event itkisi, timeout, document/tab sahibliyi, worker restart | download-tracker/runtime-download suites; real disk download/cancel | Restart sonrası fail-closed məhdudiyyəti sənədləşib |
| M04 | Ayar domain-i və storage — `src/background/settings-repository.ts; src/features/task-processing/settings.ts; src/shared/settings.test.ts` | stored/user settings | validated settings, storage yazısı, engine config | Zod; storage.local | invalid/range/empty giriş, last-writer-wins | settings suite; panel və controller testləri | Schema və storage formatı dəyişməyib |
| M05 | React dashboard — `src/entrypoints/dashboard/*` | targetTabId, settings/status/action Promise, input | start/save/stop; status və xəta görünüşü | React; shared messaging/presentation; CSS | gec cavab, stale poll, input itkisi, kontrast, responsive | 13 dashboard test; browser-dashboard; native stop | BUG-001/002/003 düzəldilib |
| M06 | Toolbar popup — `src/entrypoints/popup/*` | aktiv AVIS tabı, input, poll | ayarlar/start/stop/dashboard keçidi | shared settings/protocol; DOM; browser | yanlış target, loading/error, stop əlçatanlığı | popup-parity; browser-smoke və SPA stop | Yeni problem təsdiqlənməyib |
| M07 | Task emal mühərriki — `src/entrypoints/console.ts` | görünən row/React key, session, API JSON/stream, ZIP/XML | sequential download/read workflow, report, safe stop | portal fetch; Web Crypto; DOM; isolated bridge | identity/permission, retry/TOCTOU, resource bounds, parser/integrity | engine/adversarial/capture suites; native 119 ssenari | 4701 sətir tam oxunub; baxım/trust sərhədləri əsas hesabatda |
| M08 | Engine / window tipləri — `src/features/task-processing/engine-types.ts; src/shared/extension-window.d.ts` | typed DTO/state/global contract | compile-time interfeyslər | TypeScript; domain types | runtime validation əvəzi kimi qəbul olunması | strict tsc; bütün engine/controller testləri | Runtime validation ayrıca tətbiq olunur |
| M09 | Paylaşılan müqavilələr — `src/shared/messaging.ts; src/shared/portal.ts; src/shared/protocol.ts; src/shared/run-presentation.ts` | message/status/settings/URL | validated request/reply; URL qərarı; summary mətni | Zod; browser.runtime; settings types | unknown message, origin prefix, invalid tab ID, misleading summary | background/settings/panel/capture presentation testləri | Yeni problem təsdiqlənməyib |
| M10 | TaskType nişanları — `src/entrypoints/tasktype-badges.ts` | DOM/React row key, mutation və timer | uyğun row badge; cleanup/disconnect | DOM observer və timers | stale/hidden/nested row, duplicate/ambiguous ownership | badge parity/regression və capture table suites | Yeni problem təsdiqlənməyib; engine ilə discovery təkrarı baxım riskidir |
| M11 | Isolated download bridge — `src/entrypoints/download-bridge.ts` | same-window/origin typed postMessage | background download request/reply | WXT browser; protocol | forged event, wrong origin/document, duplicate installation | runtime-download/background; native downloads | Yeni problem təsdiqlənməyib |
| M12 | Test helper-ləri — `tests/helpers/*` | synthetic task/API/ZIP/XML; source code | izolyasiya olunmuş DOM engine; mock events; fixtures | jsdom; TypeScript; crypto; zlib | mock drift, süni vaxt, təsadüfi live request, secret fixture | bütün unit/contract suite; native browser tamamlayır | Tam oxunub; real capture/token helper-ə köçürülməyib |
| M13 | Unit / integration / contract testləri — `tests/*.test.*` | istehsal modulları + sərhəd/neqativ/sintetik və optional lokal fixture | assertion; gözlənilən success/error/stop/no-mutation | Vitest; helper-lər; src | model gerçəklikdən fərqlənə bilər; capture optional | 871 test; capture olmadan 828; hər suite aşağıda ayrıca siyahıdadır | Tam oxunub; 4 yeni dashboard regression əvvəl fail, sonra pass |
| M14 | Native browser sınaqları — `scripts/browser-smoke.ts; scripts/browser-audit-regressions.ts; scripts/browser-dashboard.ts` | production bundle; disposable profile; fulfilled portal routes | real API/download nəticələri; screenshot; timing/heap/contrast | playwright-core; archive fixture; fs | test-only host grant, cleanup, yanlış performance ümumiləşdirməsi | verify zəncirində hər üç skript keçib | Yeni dashboard skripti və scenario timing-ləri əlavə edilib |
| M15 | Upstream audit CLI — `scripts/audit-upstream.ts` | pinned local Git clone; source.json | hash/blob/tree, function/runtime comparison JSON | execFileSync git; TypeScript; source helper | fərqli commit, CRLF, source omission | audit:upstream; provenance/source-parity suites | 8 original blob byte-byte təsdiqlənib; source-a yazmır |
| M16 | Build/test konfiqurasiyası — `package.json; wxt.config.ts; tsconfig.json; vitest.config.ts; biome.json; .gitignore; .gitattributes; temp.json` | pinned dependencies; scripts; compiler/manifest options | Chrome/Firefox output; strict checks; ignored evidence | npm; WXT; TypeScript; Biome; Vitest | artıq permission, version drift, source/fixture normalizasiyası | npm ci; tsc/lint; verify; Firefox build; manifest checks | 2.2.11 versiyası uyğun; yeni test verify-yə daxil edilib; temp.json tarixi boş placeholder-dir |
| M17 | Cari sənədlər — `README.md; README-EXTENSION.md; ARCHITECTURE.md; MIGRATION.md; yeni audit və inventar` | cari mənbə, davranış, faktiki test nəticələri | istifadə/build/rollback/audit təlimatı | relative links; test/release nəticələri | köhnə claim-in cari zəmanət kimi təqdim edilməsi | link yoxlaması; code/test müqayisəsi | Cari davranış yenilənib; migration tarixi kontekst kimi saxlanıb |
| M18 | Tarixi audit/capture sənədləri — `əvvəlki AUDIT/REPO/AVIS/DEEP/REPOSITORY hesabatları` | əvvəlki release və local evidence iddiaları | tarixi provenance və əvvəlki tapıntı xəritəsi | tarixi test/capture yolları | köhnə sətir/absolute path, test sayları və məhdud müşahidə | struktur/links/limits yoxlaması; cari regresiyalarla tutuşdurma | Yenidən cari sübut kimi attest edilməyib; REPO-AUDIT-də 98 tarixi absolute link saxlanıb |
| M19 | Dəyişməz upstream fixture-ləri — `tests/fixtures/upstream/*` | upstream 007fc23 Git blob-ları və source metadata | parity/provenance baseline | Git SHA-1 tree/blob; SHA-256; AST comparison | vendor kodunun production mənbə ilə qarışdırılması | provenance, source-parity və audit:upstream | Böyük fixture-lər ayrıca yoxlanıb; hamısının manual sətir auditi iddia edilmir |
| M20 | Release binary-ləri — `releases/*.zip` | yoxlanmış runtime build | quraşdırıla bilən ZIP | manifest və 12 runtime faylı; SHA-256 | corruption, artıq permission, captured data/source daxil olması | bütün CRC/hash; yeni paketlər build bytes ilə eyni; secret scan | 26 əvvəlki paket dəyişməz; 2 yeni 2.2.11 paketi |
| M21 | Release indeksi — `releases/README.md; releases/SHA256SUMS.txt` | paketlər, versiyalar və file hashes | quraşdırma/rollback təlimatı və bütövlük siyahısı | releases/*.zip | köhnə link/hash/version | 28 hash və current relative link yoxlaması | Cari linklər/versiya 2.2.11; tarixi paketlər saxlanıb |
| M22 | Generated dependency lock — `package-lock.json` | pinned npm resolved/integrity graph | reproducible dependency install | npm registry | supply chain/advisory; platform optional dependency | JSON graph/registry baxışı; npm ci; npm audit | Yalnız root version 2.2.11; dependency graph dəyişməyib |

## Hər faylın statusu

Sətir sayı yekun iş ağacındakı mətn üçündür; yeni native skript bütünlüklə review edilib. Modul ID-si yuxarıdakı giriş/çıxış, asılılıq, risk və test xəritəsinə bağlayır. Binary və bu inventarın özündə sətir sayı tətbiq edilmir.

| Fayl | Modul | Sətir | Oxuma / yoxlama üsulu | Nəticə |
|---|---|---:|---|---|
| `.gitattributes` | M16 | 4 | Bütün aktiv sətirlər manual oxunub; uyğun statik/davranış testi | Keçdi |
| `.gitignore` | M16 | 10 | Bütün aktiv sətirlər manual oxunub; uyğun statik/davranış testi | Keçdi |
| `ARCHITECTURE.md` | M17 | 88 | Cari sənəd: məzmun/code/nəticə/link müqayisəsi | Yenilənib/yoxlanıb |
| `AUDIT-FIXES-CURRENT.md` | M18 | 55 | Tarixi sənəd: struktur, məhdudiyyət və link/code müqayisəsi | Tarixi record; yeni test sübutu sayılmır |
| `AUDIT-FIXES.md` | M18 | 61 | Tarixi sənəd: struktur, məhdudiyyət və link/code müqayisəsi | Tarixi record; yeni test sübutu sayılmır |
| `AVIS-CAPTURE-ANALYSIS.md` | M18 | 102 | Tarixi sənəd: struktur, məhdudiyyət və link/code müqayisəsi | Tarixi record; yeni test sübutu sayılmır |
| `AVIS-CAPTURE-AVAILABILITY-REVIEW.md` | M18 | 85 | Tarixi sənəd: struktur, məhdudiyyət və link/code müqayisəsi | Tarixi record; yeni test sübutu sayılmır |
| `AVIS-CAPTURE-COMPLETION.md` | M18 | 54 | Tarixi sənəd: struktur, məhdudiyyət və link/code müqayisəsi | Tarixi record; yeni test sübutu sayılmır |
| `AVIS-CAPTURE-DEEP-REVIEW.md` | M18 | 54 | Tarixi sənəd: struktur, məhdudiyyət və link/code müqayisəsi | Tarixi record; yeni test sübutu sayılmır |
| `AVIS-CAPTURE-LIFECYCLE-REVIEW.md` | M18 | 98 | Tarixi sənəd: struktur, məhdudiyyət və link/code müqayisəsi | Tarixi record; yeni test sübutu sayılmır |
| `AVIS-CAPTURE-METADATA-SCOPE.md` | M18 | 56 | Tarixi sənəd: struktur, məhdudiyyət və link/code müqayisəsi | Tarixi record; yeni test sübutu sayılmır |
| `AVIS-CAPTURE-OPERATION-REVIEW.md` | M18 | 56 | Tarixi sənəd: struktur, məhdudiyyət və link/code müqayisəsi | Tarixi record; yeni test sübutu sayılmır |
| `AVIS-CAPTURE-RESPONSE-REVIEW.md` | M18 | 58 | Tarixi sənəd: struktur, məhdudiyyət və link/code müqayisəsi | Tarixi record; yeni test sübutu sayılmır |
| `AVIS-CAPTURE-REVALIDATION.md` | M18 | 46 | Tarixi sənəd: struktur, məhdudiyyət və link/code müqayisəsi | Tarixi record; yeni test sübutu sayılmır |
| `DEEP-AUDIT-2026-12-04.md` | M18 | 90 | Tarixi sənəd: struktur, məhdudiyyət və link/code müqayisəsi | Tarixi record; yeni test sübutu sayılmır |
| `MIGRATION.md` | M17 | 27 | Cari sənəd: məzmun/code/nəticə/link müqayisəsi | Yenilənib/yoxlanıb |
| `README-EXTENSION.md` | M17 | 61 | Cari sənəd: məzmun/code/nəticə/link müqayisəsi | Yenilənib/yoxlanıb |
| `README.md` | M17 | 126 | Cari sənəd: məzmun/code/nəticə/link müqayisəsi | Yenilənib/yoxlanıb |
| `REPO-AUDIT-CURRENT.md` | M18 | 117 | Tarixi sənəd: struktur, məhdudiyyət və link/code müqayisəsi | Tarixi record; yeni test sübutu sayılmır |
| `REPO-AUDIT.md` | M18 | 109 | Tarixi sənəd: struktur, məhdudiyyət və link/code müqayisəsi | Tarixi record; yeni test sübutu sayılmır |
| `REPOSITORY-AUDIT-2026-12-05.md` | M18 | 145 | Tarixi sənəd: struktur, məhdudiyyət və link/code müqayisəsi | Tarixi record; yeni test sübutu sayılmır |
| `REPOSITORY-AUDIT-FULL-2026-12-05.md` | M17 | 150 | Cari sənəd: məzmun/code/nəticə/link müqayisəsi | Yenilənib/yoxlanıb |
| `REPOSITORY-AUDIT-INVENTORY-2026-12-05.md` | M17 | — | Cari sənəd: məzmun/code/nəticə/link müqayisəsi | Yenilənib/yoxlanıb |
| `biome.json` | M16 | 54 | Bütün aktiv sətirlər manual oxunub; uyğun statik/davranış testi | Keçdi |
| `package-lock.json` | M22 | 3326 | Generated JSON graph, registry, npm ci/audit | Keçdi; dependency dəyişikliyi yoxdur |
| `package.json` | M16 | 44 | Bütün aktiv sətirlər manual oxunub; uyğun statik/davranış testi | Keçdi |
| `releases/README.md` | M21 | 45 | Cari sənəd: məzmun/code/nəticə/link müqayisəsi | Yenilənib/yoxlanıb |
| `releases/SHA256SUMS.txt` | M21 | 28 | Hər checksum faktiki ZIP ilə tutuşdurulub | Yenilənib/yoxlanıb |
| `releases/avis-assistant-2.1.1-chrome-mv3.zip` | M20 | — | Binary: CRC, SHA-256, manifest; yeni paketdə byte comparison | Bütövlük keçdi |
| `releases/avis-assistant-2.1.1-firefox-mv2.zip` | M20 | — | Binary: CRC, SHA-256, manifest; yeni paketdə byte comparison | Bütövlük keçdi |
| `releases/avis-assistant-2.1.2-chrome-mv3.zip` | M20 | — | Binary: CRC, SHA-256, manifest; yeni paketdə byte comparison | Bütövlük keçdi |
| `releases/avis-assistant-2.1.2-firefox-mv2.zip` | M20 | — | Binary: CRC, SHA-256, manifest; yeni paketdə byte comparison | Bütövlük keçdi |
| `releases/avis-assistant-2.2.0-chrome-mv3.zip` | M20 | — | Binary: CRC, SHA-256, manifest; yeni paketdə byte comparison | Bütövlük keçdi |
| `releases/avis-assistant-2.2.0-firefox-mv2.zip` | M20 | — | Binary: CRC, SHA-256, manifest; yeni paketdə byte comparison | Bütövlük keçdi |
| `releases/avis-assistant-2.2.1-chrome-mv3.zip` | M20 | — | Binary: CRC, SHA-256, manifest; yeni paketdə byte comparison | Bütövlük keçdi |
| `releases/avis-assistant-2.2.1-firefox-mv2.zip` | M20 | — | Binary: CRC, SHA-256, manifest; yeni paketdə byte comparison | Bütövlük keçdi |
| `releases/avis-assistant-2.2.10-chrome-mv3.zip` | M20 | — | Binary: CRC, SHA-256, manifest; yeni paketdə byte comparison | Bütövlük keçdi |
| `releases/avis-assistant-2.2.10-firefox-mv2.zip` | M20 | — | Binary: CRC, SHA-256, manifest; yeni paketdə byte comparison | Bütövlük keçdi |
| `releases/avis-assistant-2.2.11-chrome-mv3.zip` | M20 | — | Binary: CRC, SHA-256, manifest; yeni paketdə byte comparison | Bütövlük keçdi |
| `releases/avis-assistant-2.2.11-firefox-mv2.zip` | M20 | — | Binary: CRC, SHA-256, manifest; yeni paketdə byte comparison | Bütövlük keçdi |
| `releases/avis-assistant-2.2.2-chrome-mv3.zip` | M20 | — | Binary: CRC, SHA-256, manifest; yeni paketdə byte comparison | Bütövlük keçdi |
| `releases/avis-assistant-2.2.2-firefox-mv2.zip` | M20 | — | Binary: CRC, SHA-256, manifest; yeni paketdə byte comparison | Bütövlük keçdi |
| `releases/avis-assistant-2.2.3-chrome-mv3.zip` | M20 | — | Binary: CRC, SHA-256, manifest; yeni paketdə byte comparison | Bütövlük keçdi |
| `releases/avis-assistant-2.2.3-firefox-mv2.zip` | M20 | — | Binary: CRC, SHA-256, manifest; yeni paketdə byte comparison | Bütövlük keçdi |
| `releases/avis-assistant-2.2.4-chrome-mv3.zip` | M20 | — | Binary: CRC, SHA-256, manifest; yeni paketdə byte comparison | Bütövlük keçdi |
| `releases/avis-assistant-2.2.4-firefox-mv2.zip` | M20 | — | Binary: CRC, SHA-256, manifest; yeni paketdə byte comparison | Bütövlük keçdi |
| `releases/avis-assistant-2.2.5-chrome-mv3.zip` | M20 | — | Binary: CRC, SHA-256, manifest; yeni paketdə byte comparison | Bütövlük keçdi |
| `releases/avis-assistant-2.2.5-firefox-mv2.zip` | M20 | — | Binary: CRC, SHA-256, manifest; yeni paketdə byte comparison | Bütövlük keçdi |
| `releases/avis-assistant-2.2.6-chrome-mv3.zip` | M20 | — | Binary: CRC, SHA-256, manifest; yeni paketdə byte comparison | Bütövlük keçdi |
| `releases/avis-assistant-2.2.6-firefox-mv2.zip` | M20 | — | Binary: CRC, SHA-256, manifest; yeni paketdə byte comparison | Bütövlük keçdi |
| `releases/avis-assistant-2.2.7-chrome-mv3.zip` | M20 | — | Binary: CRC, SHA-256, manifest; yeni paketdə byte comparison | Bütövlük keçdi |
| `releases/avis-assistant-2.2.7-firefox-mv2.zip` | M20 | — | Binary: CRC, SHA-256, manifest; yeni paketdə byte comparison | Bütövlük keçdi |
| `releases/avis-assistant-2.2.8-chrome-mv3.zip` | M20 | — | Binary: CRC, SHA-256, manifest; yeni paketdə byte comparison | Bütövlük keçdi |
| `releases/avis-assistant-2.2.8-firefox-mv2.zip` | M20 | — | Binary: CRC, SHA-256, manifest; yeni paketdə byte comparison | Bütövlük keçdi |
| `releases/avis-assistant-2.2.9-chrome-mv3.zip` | M20 | — | Binary: CRC, SHA-256, manifest; yeni paketdə byte comparison | Bütövlük keçdi |
| `releases/avis-assistant-2.2.9-firefox-mv2.zip` | M20 | — | Binary: CRC, SHA-256, manifest; yeni paketdə byte comparison | Bütövlük keçdi |
| `scripts/audit-upstream.ts` | M15 | 213 | Bütün aktiv sətirlər manual oxunub; uyğun statik/davranış testi | Keçdi |
| `scripts/browser-audit-regressions.ts` | M14 | 2048 | Bütün aktiv sətirlər manual oxunub; uyğun statik/davranış testi | Keçdi |
| `scripts/browser-dashboard.ts` | M14 | 408 | Bütün aktiv sətirlər manual oxunub; uyğun statik/davranış testi | Keçdi |
| `scripts/browser-smoke.ts` | M14 | 682 | Bütün aktiv sətirlər manual oxunub; uyğun statik/davranış testi | Keçdi |
| `src/background/download-tracker.ts` | M03 | 223 | Bütün aktiv sətirlər manual oxunub; uyğun statik/davranış testi | Keçdi |
| `src/background/portal-controller.ts` | M02 | 245 | Bütün aktiv sətirlər manual oxunub; uyğun statik/davranış testi | Keçdi |
| `src/background/settings-repository.ts` | M04 | 23 | Bütün aktiv sətirlər manual oxunub; uyğun statik/davranış testi | Keçdi |
| `src/entrypoints/background.ts` | M01 | 141 | Bütün aktiv sətirlər manual oxunub; uyğun statik/davranış testi | Keçdi |
| `src/entrypoints/console.ts` | M07 | 4701 | Bütün aktiv sətirlər manual oxunub; uyğun statik/davranış testi | Keçdi |
| `src/entrypoints/dashboard/App.tsx` | M05 | 458 | Bütün aktiv sətirlər manual oxunub; uyğun statik/davranış testi | BUG-001/002 düzəldilib; regression keçdi |
| `src/entrypoints/dashboard/index.html` | M05 | 13 | Bütün aktiv sətirlər manual oxunub; uyğun statik/davranış testi | Keçdi |
| `src/entrypoints/dashboard/main.tsx` | M05 | 13 | Bütün aktiv sətirlər manual oxunub; uyğun statik/davranış testi | Keçdi |
| `src/entrypoints/dashboard/style.css` | M05 | 480 | Bütün aktiv sətirlər manual oxunub; uyğun statik/davranış testi | BUG-003 düzəldilib; native kontrast keçdi |
| `src/entrypoints/download-bridge.ts` | M11 | 39 | Bütün aktiv sətirlər manual oxunub; uyğun statik/davranış testi | Keçdi |
| `src/entrypoints/popup/index.html` | M06 | 56 | Bütün aktiv sətirlər manual oxunub; uyğun statik/davranış testi | Keçdi |
| `src/entrypoints/popup/main.ts` | M06 | 239 | Bütün aktiv sətirlər manual oxunub; uyğun statik/davranış testi | Keçdi |
| `src/entrypoints/popup/style.css` | M06 | 35 | Bütün aktiv sətirlər manual oxunub; uyğun statik/davranış testi | Keçdi |
| `src/entrypoints/tasktype-badges.ts` | M10 | 317 | Bütün aktiv sətirlər manual oxunub; uyğun statik/davranış testi | Keçdi |
| `src/features/task-processing/engine-types.ts` | M08 | 461 | Bütün aktiv sətirlər manual oxunub; uyğun statik/davranış testi | Keçdi |
| `src/features/task-processing/settings.ts` | M04 | 67 | Bütün aktiv sətirlər manual oxunub; uyğun statik/davranış testi | Keçdi |
| `src/shared/extension-window.d.ts` | M08 | 38 | Bütün aktiv sətirlər manual oxunub; uyğun statik/davranış testi | Keçdi |
| `src/shared/messaging.ts` | M09 | 20 | Bütün aktiv sətirlər manual oxunub; uyğun statik/davranış testi | Keçdi |
| `src/shared/portal.ts` | M09 | 22 | Bütün aktiv sətirlər manual oxunub; uyğun statik/davranış testi | Keçdi |
| `src/shared/protocol.ts` | M09 | 103 | Bütün aktiv sətirlər manual oxunub; uyğun statik/davranış testi | Keçdi |
| `src/shared/run-presentation.ts` | M09 | 26 | Bütün aktiv sətirlər manual oxunub; uyğun statik/davranış testi | Keçdi |
| `src/shared/settings.test.ts` | M04 | 77 | Bütün aktiv sətirlər manual oxunub; uyğun statik/davranış testi | Keçdi |
| `temp.json` | M16 | 1 | 1 bayt tarixi boş placeholder; runtime import yoxdur | Dəyişdirilməyib |
| `tests/audit-regressions.test.ts` | M13 | 435 | Bütün aktiv sətirlər manual oxunub; uyğun statik/davranış testi | Keçdi |
| `tests/background.test.ts` | M13 | 187 | Bütün aktiv sətirlər manual oxunub; uyğun statik/davranış testi | Keçdi |
| `tests/badge-parity.test.ts` | M13 | 193 | Bütün aktiv sətirlər manual oxunub; uyğun statik/davranış testi | Keçdi |
| `tests/badge-regressions.test.ts` | M13 | 106 | Bütün aktiv sətirlər manual oxunub; uyğun statik/davranış testi | Keçdi |
| `tests/capture-completion.test.ts` | M13 | 271 | Bütün aktiv sətirlər manual oxunub; uyğun statik/davranış testi | Keçdi |
| `tests/capture-consistency.test.ts` | M13 | 344 | Bütün aktiv sətirlər manual oxunub; uyğun statik/davranış testi | Keçdi |
| `tests/capture-contracts.test.ts` | M13 | 374 | Bütün aktiv sətirlər manual oxunub; uyğun statik/davranış testi | Keçdi |
| `tests/capture-download-safety.test.ts` | M13 | 401 | Bütün aktiv sətirlər manual oxunub; uyğun statik/davranış testi | Keçdi |
| `tests/capture-edge-cases.test.ts` | M13 | 335 | Bütün aktiv sətirlər manual oxunub; uyğun statik/davranış testi | Keçdi |
| `tests/capture-local.test.ts` | M13 | 421 | Bütün aktiv sətirlər manual oxunub; uyğun statik/davranış testi | Keçdi |
| `tests/capture-metadata-scope.test.ts` | M13 | 348 | Bütün aktiv sətirlər manual oxunub; uyğun statik/davranış testi | Keçdi |
| `tests/capture-operation-boundaries.test.ts` | M13 | 342 | Bütün aktiv sətirlər manual oxunub; uyğun statik/davranış testi | Keçdi |
| `tests/capture-portal-lifecycle.test.ts` | M13 | 456 | Bütün aktiv sətirlər manual oxunub; uyğun statik/davranış testi | Keçdi |
| `tests/capture-response-boundaries.test.ts` | M13 | 322 | Bütün aktiv sətirlər manual oxunub; uyğun statik/davranış testi | Keçdi |
| `tests/capture-revalidation.test.ts` | M13 | 353 | Bütün aktiv sətirlər manual oxunub; uyğun statik/davranış testi | Keçdi |
| `tests/capture-task-availability.test.ts` | M13 | 444 | Bütün aktiv sətirlər manual oxunub; uyğun statik/davranış testi | Keçdi |
| `tests/continuous-audit-regressions.test.ts` | M13 | 186 | Bütün aktiv sətirlər manual oxunub; uyğun statik/davranış testi | Keçdi |
| `tests/current-audit-regressions.test.ts` | M13 | 614 | Bütün aktiv sətirlər manual oxunub; uyğun statik/davranış testi | Keçdi |
| `tests/dashboard-regressions.test.tsx` | M13 | 327 | Bütün aktiv sətirlər manual oxunub; uyğun statik/davranış testi | Keçdi |
| `tests/download-tracker.test.ts` | M13 | 203 | Bütün aktiv sətirlər manual oxunub; uyğun statik/davranış testi | Keçdi |
| `tests/engine-parity.test.ts` | M13 | 782 | Bütün aktiv sətirlər manual oxunub; uyğun statik/davranış testi | Keçdi |
| `tests/fixtures/upstream/README-EXTENSION.md` | M19 | 33 | Dəyişməz fixture: hash/blob/tree; source.json ayrıca oxunub | Provenance keçdi |
| `tests/fixtures/upstream/console.js.txt` | M19 | 2457 | Dəyişməz fixture: hash/blob/tree; source.json ayrıca oxunub | Provenance keçdi |
| `tests/fixtures/upstream/manifest.json` | M19 | 11 | Dəyişməz fixture: hash/blob/tree; source.json ayrıca oxunub | Provenance keçdi |
| `tests/fixtures/upstream/popup.css` | M19 | 33 | Dəyişməz fixture: hash/blob/tree; source.json ayrıca oxunub | Provenance keçdi |
| `tests/fixtures/upstream/popup.html` | M19 | 55 | Dəyişməz fixture: hash/blob/tree; source.json ayrıca oxunub | Provenance keçdi |
| `tests/fixtures/upstream/popup.js.txt` | M19 | 215 | Dəyişməz fixture: hash/blob/tree; source.json ayrıca oxunub | Provenance keçdi |
| `tests/fixtures/upstream/source.json` | M19 | 71 | Dəyişməz fixture: hash/blob/tree; source.json ayrıca oxunub | Provenance keçdi |
| `tests/fixtures/upstream/tasktype-badges.js.txt` | M19 | 123 | Dəyişməz fixture: hash/blob/tree; source.json ayrıca oxunub | Provenance keçdi |
| `tests/fixtures/upstream/temp.json` | M19 | 1 | Dəyişməz fixture: hash/blob/tree; source.json ayrıca oxunub | Provenance keçdi |
| `tests/helpers/archive.ts` | M12 | 289 | Bütün aktiv sətirlər manual oxunub; uyğun statik/davranış testi | Keçdi |
| `tests/helpers/badge-harness.ts` | M12 | 176 | Bütün aktiv sətirlər manual oxunub; uyğun statik/davranış testi | Keçdi |
| `tests/helpers/engine-harness.ts` | M12 | 751 | Bütün aktiv sətirlər manual oxunub; uyğun statik/davranış testi | Keçdi |
| `tests/helpers/popup-harness.ts` | M12 | 262 | Bütün aktiv sətirlər manual oxunub; uyğun statik/davranış testi | Keçdi |
| `tests/helpers/source.ts` | M12 | 152 | Bütün aktiv sətirlər manual oxunub; uyğun statik/davranış testi | Keçdi |
| `tests/integrity-adversarial.test.ts` | M13 | 263 | Bütün aktiv sətirlər manual oxunub; uyğun statik/davranış testi | Keçdi |
| `tests/popup-parity.test.ts` | M13 | 259 | Bütün aktiv sətirlər manual oxunub; uyğun statik/davranış testi | Keçdi |
| `tests/portal-controller.test.ts` | M13 | 240 | Bütün aktiv sətirlər manual oxunub; uyğun statik/davranış testi | Keçdi |
| `tests/runtime-download-regressions.test.ts` | M13 | 196 | Bütün aktiv sətirlər manual oxunub; uyğun statik/davranış testi | Keçdi |
| `tests/source-parity.test.ts` | M13 | 54 | Bütün aktiv sətirlər manual oxunub; uyğun statik/davranış testi | Keçdi |
| `tests/upstream-provenance.test.ts` | M13 | 87 | Bütün aktiv sətirlər manual oxunub; uyğun statik/davranış testi | Keçdi |
| `tsconfig.json` | M16 | 22 | Bütün aktiv sətirlər manual oxunub; uyğun statik/davranış testi | Keçdi |
| `vitest.config.ts` | M16 | 21 | Bütün aktiv sətirlər manual oxunub; uyğun statik/davranış testi | Keçdi |
| `wxt.config.ts` | M16 | 28 | Bütün aktiv sətirlər manual oxunub; uyğun statik/davranış testi | Keçdi |

## İstisnalar və izah

- `tests/fixtures/upstream/source.json` pinned commit/tree və səkkiz Git blob-un provenance metadata-sıdır; 9 fixture faylı birlikdə inventory-dədir. 2457 sətirlik legacy `console.js.txt` cari `console.ts` yerinə production auditə daxil edilməyib.
- `package-lock.json` bütün entry-lər üzrə parse edilib; resolved registry/integrity graph saxlanıb. `npm ci` və `npm audit` keçib; generated lock-un hər sətrinin manual biznes məntiqi review-si mənalı deyil.
- 26 əvvəlki ZIP CRC/SHA üzrə yoxlanıb və dəyişməyib. İki yeni ZIP-in hər birində 12 runtime faylı var; build ilə bayt-bayt eynidir. Test host grant-ı, tests, capture, source maps və browser profilləri paketdə yoxdur.
- `REPO-AUDIT.md` daxilindəki 98 absolute source link tarixi workspace/sətir istinadıdır; cari istifadəçi təlimatında işlək relative linklər var. Tarixi test sayları həmin release üçün saxlanıb.
- Server/DB schema/migration, Docker, broker, backend tenant layer və CI workflow repository-də yoxdur. Bu hissələr N/A-dır; in-page queue, timer, storage və service worker M01–M11-də yoxlanıb.
- Bütün source sətirlərini oxumaq bütün mümkün təhlükəsizlik qüsurlarını aradan qaldırmaq zəmanəti deyil. Native Firefox, live AVIS, trust-chain/OCSP və production stress məhdudiyyətləri əsas hesabatda açıqdır.
