**25 tapıntının düzəlişi — 2.1.1**

Tarix: 4 dekabr 2026, yerli vaxt (Asia/Baku). Vəziyyət: **25/25 düzəldilib və regression yoxlamaları keçib.** İlkin tapıntılar `REPO-AUDIT-CURRENT.md` daxilində tarixi müşahidə kimi saxlanılır. Əvvəlki 29 tapıntının xəritəsi `AUDIT-FIXES.md` daxilindədir.

Bu sənəd həmin 25 tapıntının tamamlandığı andakı nəticələri saxlayır. Sonrakı davam edən audit, əlavə düzəlişlər və ən son yoxlama nəticələri [DEEP-AUDIT-2026-12-04.md](DEEP-AUDIT-2026-12-04.md) daxilindədir.

| № | Tətbiq edilən düzəliş | Daimi regression sübutu |
| --- | --- | --- |
| 1 | Dashboard event handler-ləri checked/value dəyərlərini funksional state updater-dən əvvəl götürür. | `tests/dashboard-regressions.test.tsx`: 3 idarə StrictMode-da təkrar dəyişdirilir və saxlanır; native production-controls ssenarisi. |
| 2 | Tab üzrə start kilidi ilk await-dən əvvəl alınır; yalnız qəbul edilən start parametrləri saxlayır. MAIN config guard-ı işləyən run-un config/stop bayrağını dəyişmir. | `tests/portal-controller.test.ts`: yarış, ayrı tablar, xəta sonrası kilidin açılması, stop/config qorunması; native parallel-starts. |
| 3 | Təhlükəsizlik təsnifatı tam orijinal ada əsaslanır; saxlanacaq ad qısaldılarkən genişlənmə qorunur, son nöqtələr normallaşdırılır. | Uzun imzasız BDOC və adoc. rədd edilir; uzun etibarlı BDOC imza ilə qəbul olunur və .bdoc adı saxlanır. Unit və native. |
| 4 | Popup, background və download tracker Promise dəstəkli `wxt/browser` API-lərindən istifadə edir. | `tests/background.test.ts` native chrome.search-i callback-only saxlayır; real istehlak olunan browser.search tamamlanır. Popup callbackChrome modeli də keçir. Firefox MV2 build keçib. |
| 5 | Controller bütün AVIS route-larında işləyən run-u probe edir; yeni start yenə tasks route tələb edir. Popup başqa AVIS route-unda da mövcud run-u idarə edə bilir. | Real controller testləri; native spa-stop-dashboard və spa-stop-reopened-popup: RUNNING qalır, Stop işləyir, POST yoxdur. |
| 6 | Hər iki paneldə settingsLoaded qapısı var; ayarlar alınmadan default-larla start və save göndərilmir. Mövcud run üçün Stop açıq qalır. | Dashboard pending/error/poll və popup storage-failure testləri; heç portal/start göndərilmir. |
| 7 | Discovery gizli, visibility/collapse/content-visibility/opacity ilə görünməyən, aria-hidden və inert ancestor-ları ötürür. | 9 görünürlük/ancestor ssenarisi və native visible-row-limit; gizli task limit tutmur və sorğulanmır. |
| 8 | Vahid selector DOM və React-only sətirlərini real document sırası ilə yığır. | 3 React fallback növü üçün limit testi və native mixed-react-dom-order. |
| 9 | Gözlənilən PDF formatı ZIP sniffing-dən əvvəl yoxlanılır. | Unit və native reject-zip-as-pdf: endirmə və read mutasiyası yoxdur. |
| 10 | Bütöv HTTP 200 və Content-Range-siz fayl cavabı tələb olunur; hissə cavabları rədd edilir. | 206/header variantları üçün 3 unit test və native reject-partial-206. |
| 11 | AdminDocReview üçün aktual metadata və statusda READ yoxlanır; artıq oxunmuş task ALREADY_READ qaytarır, complete təkrarlanmır. | Status yarışları və təzə metadata ilə oxunma sınaqları; növbəti task-a düzgün keçilir. |
| 12 | Complete-dən sonrakı təsdiq metadata-only poll-dur; actions endpoint-inin əlçatanlığına bağlanmır. | Metadata READ + sonrakı actions 403 uğurludur; READ gecikəndə də actions soruşulmadan bounded metadata poll aparılır. |
| 13 | Status sorğularının generation sayğacı köhnə cavabları rədd edir; start/stop əvvəlki sorğuları etibarsız edir. Son status xətası yeni start-ı bağlayır. | Dashboard-da gecikmiş idle cavabı running vəziyyətini poza bilmir; status error testi. Popup da eyni sıralama prinsipini tətbiq edir. |
| 14 | Confidential alias-ları konservativ OR ilə birləşdirilir; yanlış bayraq tipləri rədd edilir. | Hər iki ziddiyyətli true/false variantı və string bayraq sınağı: fayl sorğusu/read yoxdur. |
| 15 | 100 MiB-dən böyük adi ZIP də valid=false qaytarır; unverified istisnasına keçmir. | İstehsal inspectZip helper-i üzərində ZIP/ADOC/BDOC üçün həddən böyük ölçü sınaqları. Böyük fayl ayırmadan erkən rəddetmə təsdiqlənir. |
| 16 | Data descriptor mövcudluğu, CRC/ölçüləri, local sahələr, entry disk, sərhədlər və local record overlap yoxlanır. | Signed/unsigned descriptor müsbət nümunələri; itkin/korlanmış descriptor, disk=1 və overlap rədd edilir. Native valid/invalid descriptor da keçir. |
| 17 | UTF-8 flag-i, fatal UTF-8 decode, CP437 və uyğun CRC-li Unicode Path extra field işlənir. Local/central orijinal ad baytları tutuşdurulur. | Ayrı é.txt/ü.txt adları saxlanır; UTF-8 və Unicode Path müsbət/mənfi testləri; native valid-cp437. |
| 18 | SignedInfo/SignatureValue/KeyInfo seçilən Signature-in gözlənilən birbaşa strukturundan götürülür; duplicate mandatory child və başqa scope-dakı düyünlər qəbul edilmir. | Boş Signature + sibling imza hissələri və iki SignedInfo rədd edilir; mövcud düzgün RSA və yeni native BDOC nümunələri keçir. |
| 19 | Ümumi stream deadline-ı read-dən əvvəl/sonra və nəticənin yığılmasında açıq yoxlanır; müddət bitəndə reader ləğv edilir. Read büdcəsi read çağırışından əvvəl götürülür. | Hazır stream + irəli gedən saat sınağı deadline-da dayanır; həddin içindəki stream uğurludur. |
| 20 | Səhifədə sətir olmaması ilə filtrin boş nəticəsi ayrılır; sıfır uyğun task normal success/no-op-dur. | launch=true, processedTasks=0, outcome=success və 0 API sorğusu sınağı. |
| 21 | AvisStopError file catch-dən task səviyyəsinə ötürülür və FILE_ERROR kimi sayılmır. | Retry zamanı stop: outcome=stopped, fileErrors=0, taskErrors=0, read yoxdur. |
| 22 | Popup lokal notice vəziyyəti portal statusundan ayrıdır; poll validasiya xətasını silmir, sahə dəyişikliyi/new action onu təmizləyir. | Boş seçim → start → poll xətanı saxlayır; sahə dəyişikliyi xətanı təmizləyir. |
| 23 | Başlıq kopyasından extension badge elementləri çıxarıldıqdan sonra mətn alınır. | Unit preflight/report başlıqları və native bütün uğurlu ssenarilərdə orijinal başlıq assertion-u. |
| 24 | Badge observer characterData dəyişikliklərini izləyir; React-only JS props üçün periodik rescan var. Disconnect observer, timer və queued scan-ı dayandırır. | `tests/badge-regressions.test.ts`: text-node, props-only tick və disconnect ssenariləri. |
| 25 | BDOC fixture-inin payload digest-i seçilmiş SHA-256 URI-si üçün həqiqətən SHA-256 ilə hesablanır. | Node createHash ilə müstəqil digest tutuşdurması, engine VALID referensi və native valid-sha256-reference. |

Əsas kod: `src/background/portal-controller.ts`, `src/background/download-tracker.ts`, `src/entrypoints/background.ts`, `src/entrypoints/console.ts`, popup/dashboard və `src/entrypoints/tasktype-badges.ts`. Ayar və mesaj müqavilələrinin məqsədi saxlanılıb; əlavə approval/sign/register/dispatch/routing əməliyyatı yoxdur.

**Yoxlama nəticələri**

- Strict TypeScript yoxlaması keçdi.
- Biome lint/format yoxlaması keçdi.
- Vitest: **13 fayl, 263 test keçdi** — əvvəlki 187 testə əlavə 76 regression testi. Xətanın baş verməsini gözləyən köhnə probe-lar adi suite-ə əlavə edilməyib; yeni testlər düzgün davranışı tələb edir.
- Chrome MV3 və Firefox MV2 **2.1.1** production build-ləri keçdi.
- `npm run test:browser`: əsas native smoke və **15 əlavə Chromium regression ssenarisi keçdi**; browserErrors boşdur.
- Lokal upstream audit: **8 orijinal faylın commit/tree/blob uyğunluğu qorunub**. safeText helper-inin çıxarılması məqsədli runtime fərqidir; fixture-lər dəyişməyib.
- `npm audit --json`: **0 məlum asılılıq zəifliyi**.

`npm run verify`-ın əhatə etdiyi mərhələlər ayrıca işlədilib və keçib; tamamlanmış test mərhələləri yalnız eyni nəticəni təkrar almaq üçün yenidən başladılmayıb. Firefox build və upstream/audit yoxlamaları əlavə olaraq işlədilib.

Native nəticələr: `test-results/browser-report.json` və `test-results/browser-audit-regressions.json`. Kod və test mənbələri repoda saxlanır; `test-results/` sübutları gitignore altındadır. `test-results/fix-25/baseline/` düzəlişdən əvvəlki iş ağacının lokal müqayisə nüsxəsidir.

**İstifadə və sərhədlər**

Chrome-da extension-u Reload edin, sonra AVIS səhifəsini yeniləyin. Yeni build `.output/chrome-mv3` daxilindədir; Firefox üçün `.output/firefox-mv2` hazırlanıb. Production host icazələri əlavə edilməyib.

Canlı AVIS hesabı istifadə edilməyib. Firefox uyğunluğu build və native chrome callback-lərini Promise browser namespace-indən ayıran API modeli ilə yoxlanılıb; native Firefox brauzeri işlədilməyib. Sertifikat trust chain/OCSP/CRL, tam PDF parser-i, server fileHash müqayisəsi və inbox pagination əvvəlki sənədləşdirilmiş sərhədlərdir; bu 25 tapıntının düzəlişi həmin funksiyaları əlavə etmir.
