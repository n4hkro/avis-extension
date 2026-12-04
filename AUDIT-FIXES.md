# 29 audit tapıntısının düzəlişi

4 dekabr 2026 tarixli sonrakı 25 tapıntının 2.1.1 düzəlişləri ayrıca [AUDIT-FIXES-CURRENT.md](AUDIT-FIXES-CURRENT.md) daxilindədir. Bu sənəd ilkin 29 maddənin tarixçəsini saxlayır.

Tarix: 3 dekabr 2026. Buraxılış: **2.1.0**. İlkin tapıntılar `REPO-AUDIT.md` daxilində tarixi qeyd kimi saxlanılıb. Bütün 29 tapıntı üzrə runtime, test və ya sənəd düzəlişi tətbiq edilib.

| № | Tətbiq edilən düzəliş | Əsas yoxlama |
| --- | --- | --- |
| 1 | Mühərrik setup-dan sonra ayrıca launch acknowledgement qaytarır; növbə müstəqil davam edir. Popup və dashboard stop-u işləyən run-a görə idarə edir. | Native Chromium-da hər iki paneldən işləyən emal dayandırılır. |
| 2 | Yeni HTTP sorğusu, retry və mutasiyadan əvvəl stop yoxlanır; stop ayrıca nəticədir. | Downloaded PUT və son status yoxlaması zamanı stop-dan sonra complete/markAsRead yoxdur. |
| 3 | `downloads` API real browser completion-u təsdiqləyir. Blob URL/ticket/tab uyğunluğu, interruption və timeout nəzarəti əlavə edilib. | 3 real download tamamlanır; ləğv/bloklama halında 0 read mutasiyası. |
| 4 | `.adoc`/`.bdoc` tanınmış konteyner formatı tələb edir; generic ZIP fallback rədd edilir. | İmzasız ADOC/BDOC üçün endirmə və read yoxdur. |
| 5 | BDOC payload entry-ləri imza referensləri ilə tam əhatə olunmalıdır. | İmzalı arxivə əlavə imzasız PDF yüklənmir. |
| 6 | AdminDocReview `main` yalnız `MAIN_SIGN` attachmentType-dan hesablanır. | `EXTRA + main=true` oxunma üçün kifayət etmir. |
| 7 | AdminDocReview complete-dən sonra metadata poll edilir; müsbət read statusu olmadan READ_MARKED yoxdur. | NEW/CREATED qalan server SERVER_READ_UNCONFIRMED verir və növbəni dayandırır. |
| 8 | Background `action ?? browserAction` istifadə edir; MV2-də message listener qeydiyyatı tamamlanır. | Firefox MV2 API modelində background/messages testi və Firefox build. |
| 9 | Setup xətası `{started:false,error}` qaytarır; portal controller çağırana xəta ötürür. Sonrakı xətalar state-də saxlanır. | Yanlış JWT/itkin webpack; native çağıran ok=false alır. |
| 10 | PortalStatus daxilində `runError` və `stopRequested` ötürülür. | Native status saxlanmış fatal xətanı qaytarır və dashboard onu göstərir. |
| 11 | Bütün task növlərinin server statusu zəruridir; HTTP və format xətaları fail closed işləyir. Int/Out da server downloaded təsdiqi gözləyir. | 403 və malformed statusdan sonra fayl/növbəti task başladılmır. |
| 12 | AdminDocReview read-dən əvvəl task metadata/actions zorla yenilənir. | False→true və true→false actions dəyişiklikləri ayrıca yoxlanır. |
| 13 | İtkin ad response-dan əvvəl `document.bin` ilə əvəz edilmir; Content-Disposition və format yoxlaması işləyir. | Header-dən alınan .pdf adı ilə qeyri-PDF body rədd edilir. |
| 14 | ZIP entry sayı, açılmış entry və cəmi açılmış ölçü limitləri tətbiq edilir. Decompression stream-i elan edilən ölçünü keçdikdə dayandırılır. | Böyük elan edilmiş ölçü və yalançı kiçik ölçü ilə sıxılmış payload rədd edilir. |
| 15 | Content-Length erkən yoxlanır; faktiki body stream-i də bayt limiti ilə oxunur. | Limitdən böyük cavab download-a çatmır. Stream limiter-i decompression üçün də yoxlanır. |
| 16 | Header fetch üçün 15 s, body/JSON/decompression üçün 60 s ümumi deadline var; mutation retry edilmir. | Ləngiyən GET/PUT/POST və body bounded failure verir. |
| 17 | JWT hər yeni sorğuda cari localStorage-dan oxunur. | Token yenilənəndən sonrakı POST yeni Authorization ilə gedir. |
| 18 | Boş qoşma siyahısı bütün növlər üçün NO_ATTACHMENTS verir və oxunma göndərmir. | Dörd task növü, o cümlədən downloaded=true serveri. |
| 19 | Popup sabit targetTabId ilə poll edir, completion-dan sonra start/stop/status-u yeniləyir. | Unit polling və native completion. |
| 20 | Popup, controller və engine exact AVIS origin/tasks route yoxlaması tətbiq edir. | Başqa origin, HTTP, başqa route və tasks-other bloklanır. |
| 21 | Run outcome success/error/stopped, taskErrors və fileErrors ayrıdır; panellər xəta və stop-u yaşıl uğur saymır. | TASK_ERROR + fileErrors=0 və native cancelled run UI-da error verir. |
| 22 | Engine/popup legacy equality yoxlamaları müstəqil davranış assertion-ları ilə əvəz edilib. Browser smoke real API-ləri istifadə edir və işləyən run-u dayandırır. | Audit regression-ları adi suite-dədir; provenance snapshot testləri saxlanılır. |
| 23 | Local CRC/compressed/uncompressed ölçülər data descriptor olmadıqda central header ilə müqayisə edilir; flags/sərhədlər də yoxlanır. | Hər üç local header sahəsinin korlanması ayrıca rədd edilir. |
| 24 | Portal readiness yalnız exact route və JWT sessiyası üçün göstərilir. | Sessiyasız/home səhifədə start deaktiv və xəta statusu var. |
| 25 | Popup və dashboard eyni ProcessingSettingsSchema/repository istifadə edir. Limitsiz seçimdə disabled say sahəsi canonical dəyərə çevrilir. | maxTasks=0 halında task növləri və interval itmir. |
| 26 | skippedAlreadyRead həm preflight, həm proses zamanı ALREADY_READ nəticələrini sayır. | 2/3/5-ci status yoxlamalarında read race. |
| 27 | Badge scan aktiv etiketləri qeyd edir və artıq uyğun olmayan sətirlərin etiketlərini silir. | Recycled row valid key-dən invalid key-ə çevrilir. |
| 28 | Əvvəlki naməlum növ paneli yeni siyahının boşluğundan asılı olmayaraq silinir. | Native emalda unknown count=0 və köhnə panel yoxdur. |
| 29 | Hər iki README, migration və architecture cari filtr, limit, icazə və test müqaviləsinə uyğun yenilənib. | Sənəd inventarı və təkrarlanan verify əmrləri. |

Əsas mənbələr: `src/entrypoints/console.ts`, `src/background/portal-controller.ts`, `src/background/download-tracker.ts`, `src/entrypoints/download-bridge.ts`, popup/dashboard, `src/shared/run-presentation.ts`, `src/features/task-processing/settings.ts`.

Regression-lar: `tests/audit-regressions.test.ts`, `tests/download-tracker.test.ts`, `tests/background.test.ts`, `tests/engine-parity.test.ts`, `tests/popup-parity.test.ts`, `tests/source-parity.test.ts`, `scripts/browser-smoke.ts`.

## Yoxlama və sübut

```powershell
npm run verify
npm run build:firefox
npm run audit:upstream -- .migration/source-review
```

Strict TypeScript və lint, Vitest, Chrome/Firefox build-ləri, native Chromium emal ssenariləri yoxlanılır. Browser nəticələri `test-results/browser-report.json`, popup şəkli `test-results/popup-running.png` daxilindədir. Upstream audit hash-lərin məqsədli fərqləndiyini qeyd edir; dəyişməz 8 faylın provenance-i qorunur.

3 dekabr 2026 yekun nəticəsi: **`npm run verify` keçdi; 9 test faylında 187 test uğurludur.** Chrome MV3 və Firefox MV2 build-ləri keçdi; Firefox metadata xəbərdarlıqları aradan qalxdı. Native Chromium sınağında üç download tamamlandı, hər iki panel işləyən run-u dayandırdı, bloklanan download-dan sonra read mutasiyası olmadı. Brauzer xətası və canlı portala buraxılan sorğu yoxdur. Lokal upstream audit də uğurludur.

Canlı AVIS hesabı istifadə edilmir. Native Chromium sınağında test nüsxəsinə host icazəsi verilir ki, toolbar activeTab jestini əvəz etsin; production manifest-də host icazəsi yoxdur. Firefox brauzeri quraşdırılmadığı üçün Firefox uyğunluğu build və MV2 API modeli ilə yoxlanılır. Production API fərqli read metadata verərsə AdminDocReview uğur kimi qeyd edilmədən təsdiqsiz nəticə ilə dayanacaq.

## Dəyişən istifadə davranışı

Extension-u reload edin və portal səhifəsini yeniləyin. Endirməni təsdiqləmək üçün əlavə `downloads` icazəsi tələb olunur. Direct console injection da download bridge və background təsdiqindən asılıdır; paneldən başlatmaq lazımdır. Boş qoşmalar üçün seçilmiş qayda: emalı dayandırmaq və NO_ATTACHMENTS göstərməkdir. Bu, server downloaded=true desə belə avtomatik read göndərmir.

Sertifikat trust chain/revocation, tam PDF parsing, geniş BDOC algoritm/transform dəstəyi, server inbox pagination və artıq oxunmuş task-ların limitdən çıxarılması ilkin 29 problemdən ayrıca qeyd edilmiş məhdudiyyətlərdir. Bu düzəliş onlara dair əlavə zəmanət vermir; cari sərhədlər README-də açıq göstərilir. Dashboard-a keçid və Firefox metadata-sı da istifadəni tamamlamaq üçün əlavə olunub.
