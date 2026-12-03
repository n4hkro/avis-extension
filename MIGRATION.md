# TypeScript keçidi — dərin analiz və yoxlama hesabatı

Tarix: **3 dekabr 2026**. Mənbə commit-i:
**`007fc23e0ccd9bace41eac28702508fc90a41ac3`**.
Məqsəd: bütün mövcud işi və görünüşü qoruyaraq tam TypeScript köçürməsi.

## Mənbə və əvvəlki işlərin qorunması

İş qovluğunda əvvəlki klon və yarımçıq WXT/TypeScript keçidi vardı.
Əsas V11 mühərriki `public/avis-engine.js` kimi JavaScript-də saxlanılırdı.
Mövcud dəyişikliklər silinmədən ehtiyat nüsxəsi alındı.

- `.migration/upstream/`: GitHub reponun tam tarixçəli ayrıca klonu.
- `.migration/before-typescript/`: əvvəlki mənbə, konfiqurasiya və git diff ehtiyatı.
- `tests/fixtures/upstream/`: repoya daxil edilən sabit, şəbəkəsiz test snapshot-u.

`.migration/` git-dən kənardır; yeni clone üçün tələb edilmir.
Əvvəlki `avis_raw_capture*/` qovluğuna toxunulmayıb. Raw Capture bu upstream-də
ayrıca repoya çıxarıldığı üçün extension runtime-ına yenidən əlavə edilməyib.

## Səkkiz faylın tam inventarı

Hamısı snapshot-da saxlanılıb və `git show <commit>:<fayl>` ilə alınan
Git obyektləri ilə bayt-bayt tutuşdurulub. Windows-un CRLF çevirməsi
snapshot-a tətbiq edilmir. Ölçü, sətir sayı, fixture adı, SHA-256 və
Git blob ID-si `tests/fixtures/upstream/source.json`-dadır.

Doqquz provenance testi səkkiz faylın hash-lərini və metadata-sını yoxlayır,
sonra Git tree-ni sıfırdan quraraq upstream tree ID-si
`4c928451004621200246b72ddd2ff1e773a11bf7` ilə müqayisə edir.
Bu yoxlamalar clone, Git və şəbəkə olmadan da işləyir.

| Orijinal | Bayt | Sətir | Qarşılıq |
| --- | ---: | ---: | --- |
| `console.js` | 84388 | 2457 | `src/entrypoints/console.ts` |
| `popup.js` | 6978 | 215 | `src/entrypoints/popup/main.ts` |
| `tasktype-badges.js` | 5031 | 123 | `src/entrypoints/tasktype-badges.ts` |
| `popup.html` | 2595 | 55 | Orijinal markup; build asset istinadları uyğunlaşdırılıb |
| `popup.css` | 2359 | 33 | Bayt-bayt eyni stylesheet |
| `manifest.json` | 391 | 11 | WXT config və yığılmış manifest |
| `README-EXTENSION.md` | 2666 | 33 | Tam snapshot; root-da quraşdırma yenilənib |
| `temp.json` | 1 | 1 | Yerində və snapshot-da saxlanılıb |

Əvvəlki dashboard-un `App.tsx`, `index.html`, `main.tsx`, `style.css` faylları
ehtiyatla bayt-bayt eynidir. Background, settings repository və message protokolu qalır.
Adapter köhnə JS surətinin yerinə TypeScript-dən yığılmış `console.js` çağırır.

## Mühərrikin bütün 13 bölməsi

Bütün **49 adlı funksiya** saxlanılıb; feature-lərə yenidən bölünmə aparılmayıb.

1. **Sessiya:** `aztax-jwt` oxunması və eyni JWT regex-i.
2. **Webpack:** `webpackChunk*` runtime, `90205._3` generatoru, request ID saxlanması.
3. **API:** GET/PUT/POST, JSON/content-type, retry, optional status və xəta mətnləri.
4. **Task discovery:** DOM row key, React props/fiber, valideynlər, başlıq, taskId dedup.
5. **Bayt/hash/base64:** CRC32, hex/base64/base64url, Web Crypto digest.
6. **XML C14N:** inclusive namespaces, irsi xml atributları, sıralama, escaping, PI/CDATA.
7. **DER:** sərhəd/uzunluq yoxlamaları, SPKI/RSA modulus və exponent çıxarılması.
8. **BDOC imzası:** SignedInfo, referens digest-lər, sertifikat digest-i və RSA uyğunluğu.
9. **ZIP/BDOC:** EOCD, central/local header, ölçü, ad, ZIP64, encryption, method 0/8, CRC.
10. **Endirmə:** Content-Disposition parser-i, fayl adı, Blob URL, link klik və URL revoke.
11. **Task processing:** metadata, status, attachments, preflight və dar read confirmation-lar.
12. **Sequential queue:** cari task bitmədən növbəti preflight yoxdur; uğursuzluqda növbə dayanır.
13. **Report:** bütün counter-lər, task/file nəticələri, console table-lar və window alias-ları.

Əsas dəyişikliklər tip annotasiyaları, type-only import-lar və dar assertion-lardır.
İstifadəçi limitinin düzəlişi mövcud `TASK_TYPE_FILTERS` və `MAX_TASKS`
dəyərlərini popup config-indən götürür; bu iki dəyərdən başqa mühərrik sintaksisi
dəyişməyib. `strict` və `noUncheckedIndexedAccess` aktivdir; `any`, `@ts-ignore`,
`@ts-nocheck` ilə gizlətmə tətbiq edilməyib. Yeni endpoint və ya runtime
validator yoxdur.

## Dörd task növünün API xəritəsi

| Task növü | Status GET | Qoşmalar GET |
| --- | --- | --- |
| AdminDocReview | `/api/order/public/v1/tasks/exec/review/{taskNumber}` | `/api/order/public/v1/primary/{documentId}/attachmentFiles` |
| ExamineDoc | `/api/karg/public/v1/incoming/tasks/exec/{taskId}/readTaskInfo` | `/api/karg/public/v1/incoming/documents/{documentId}/attachmentFiles` |
| IntDocExamine | `/api/internal/public/v1/tasks/acquaintce/{taskId}` | `/api/internal/public/v1/documents/{documentId}/attachmentFiles` |
| OutDocExamine | `/api/outgoing/public/v1/tasks/acquaintance/{taskId}` | `/api/outgoing/public/v1/documents/{documentId}/attachmentFiles` |

`acquaintce` yazılışı mənbədəki kimi saxlanılıb.

AdminDocReview əvvəlcə `/api/task-management/public/v1/task/{taskId}` ilə
`taskNumber` götürür, sonra `/api/order/public/v1/tasks/adminDocReview/{taskNumber}/actions`
oxuyur. Task ID ilə task number eyni fərz edilmir.

Fayl yolu: `GET /api/file-storage/public/v2/file?fileId=...`.
Authorization/x-authorization, request ID, X-Task-Id və JSON/binary Accept fərqləri qalır.

### AdminDocReview

Birbaşa array qoşmalar, fileName/isConfidential və MAIN_SIGN normalizasiyası qorunur.
Əsas fayl uğurlu endirildikdən sonra lazım gələrsə
`PUT /api/order/public/v1/tasks/review/downloaded/{taskNumber}` göndərilir.
Server downloaded=true təsdiqlədikdən və reviewComplete=true olduqdan sonra
`PUT /api/order/public/v1/tasks/review/complete/{taskNumber}` boş comment ilə göndərilir.
Metadata yenidən oxunur; refresh xətası mövcud formatla hesabatda saxlanılır.

### ExamineDoc

Bütün seçilmiş qoşmalar uğurlu endirilməli və readTaskInfo.downloaded=true olmalıdır.
Mövcud read-race yoxlamalarından sonra
`POST /api/karg/public/v1/incoming/tasks/exec/{taskId}/markAsRead` boş comment ilə
göndərilir; sonra isRead=true server təsdiqi gözlənilir.

### IntDocExamine və OutDocExamine

Ayrı status/attachment yolları qalır. OutDocExamine üçün isDownloaded → downloaded
normalizasiyası saxlanılıb. Bu növlərə ExamineDoc-un markAsRead yolu tətbiq edilmir.
Approve, sign, register, dispatch, sendToRead, sendForExamine əlavə edilməyib.

## Fayllar, fasilələr, növbə və dayandırma

- Əsas fayl əvvəl işlənir; ID-lər string-ə çevrilərək deduplikasiya edilir.
- Məxfi qoşma, itkin ID, fayl xətası və unverified nəticələr ayrıca hesablanır.
- PDF magic, boş fayl, HTML/JSON əvəzi cavab, ZIP və imza yoxlamaları eynidir.
- Fayl limiti 250 MiB, dərin ZIP yoxlaması limiti 100 MiB olaraq qalır.
- GET üçün bir retry, 429/500/502/503/504 və connection xətaları üçün 900 ms fasilə qalır.
- PUT/POST təkrarlanmır. Server statusu 8 cəhd və 650 ms poll fasiləsi ilə yoxlanılır.
- Extension pacing intervalı 100–60000 ms sərhədindədir; random timing yoxdur.
- Stop HTTP-ni abort etmir; yalnız orijinal task/fayl sərhədlərində yoxlanılır.
- WXT engine Promise-ini qaytarır: Chrome-un script tamamlanmasını gözləməsi də eynidir.

BDOC üçün inclusive C14N, RSA-SHA512, SHA-256/SHA-512 referensləri, sertifikat
SHA-512 digest-i və modulus/exponent müqayisəsi qorunub. Sertifikat zənciri və
canlı OCSP/CRL mənbədə olduğu kimi yoxlanmır.

## UI, etiketlər və hesabat

Popup-un mətnləri, default-ları, min/max/step, validation mesajları, storage açarı,
button state-ləri və status class-ları saxlanılıb. CSS bayt-bayt eynidir.
Etiketlər selection/checkbox xanasını ötürür, ilk uyğun məzmun xanasında göstərilir.
React props/fiber, MutationObserver, reinjection, disconnect və tək style/API qorunub.
Etiket skripti şəbəkə sorğusu etmir.

`documentDownloadResults`, `__AVIS_V4_PREFLIGHT__`, `__AVIS_V8_UNKNOWN_TYPES__`,
`__KARG_V3_RUN__` və bütün AVIS V6/V7/V8/V9/V10/V11 run alias-ları saxlanılıb.
Extension config/running/stop/state protokolu və bütün summary counter-ləri qalır.

Manifest-in bütün orijinal sahələri eynidir; əvvəlki dashboard-un service worker-i
əlavə sahə kimi saxlanılıb. Host icazəsi artırılmayıb.
Default toolbar popup-udur; dashboard ayrıca səth kimi qalır.

## Mənbədən dəyişdirilmədən saxlanmış xüsusiyyətlər

1. Tam page/session yoxlaması start-dadır; ilkin refresh-in bəzi hallarda
   Portal hazırdır göstərməsi sərtləşdirilməyib.
2. Polling/read-confirmation mərhələsinə əlavə stop/abort nöqtələri daxil edilməyib.
3. Sertifikat trust chain və revocation yoxlaması əlavə edilməyib.
4. Boş attachment siyahısı ilə Int/Out üçün DOWNLOAD_COMPLETE, optional status
   xətalarının işlənməsi və normalizə edilmiş adın disposition fallback-dən üstünlüyü qalır.

Bunların dəyişməsi ayrıca funksional qərar olardı; TypeScript keçidində edilməyib.

## Yoxlamalar və faktiki nəticə

`npm run verify` uğurla tamamlanıb:

| Yoxlama | Nəticə |
| --- | --- |
| Strict TypeScript | Keçdi |
| Biome | Xəta/xəbərdarlıq yoxdur |
| Vitest | 6 test faylı, 147 uğurlu test |
| Mənbə provenance-i | 8 Git blob, SHA-256, ölçü, sətir sayı və bütöv Git tree eynidir |
| Chrome MV3 build və native yüklənmə | Keçdi |
| Popup PNG müqayisəsi | Tam eyni |
| Compiled mühərrik | 3 limitli task və endirmə, 0 fayl xətası |
| Read mutation-ları | PUT → PUT → POST |
| Naməlum növ | Xəbərdarlıq var; API sorğusu yoxdur |
| Dashboard/worker | Native messaging, storage və malformed/unauthorized rəddi keçdi |

AST yoxlaması bütün operatorları, literal-ları, binding növlərini, funksiyaları,
budaqları və çağırış ardıcıllığını müqayisə edir. Mühərrik üçün yalnız popup-dan
gələn task filtri və sayını qəbul edən iki config dəyəri normallaşdırılır; həmin
davranış ayrıca icra testləri ilə yoxlanır. Engine Promise müqaviləsi ayrıca
icra testi ilə qorunur.

Behavior testləri HTTP, endirmə, fasilə, log, report və DOM nəticələrini
orijinal və TypeScript üçün tutuşdurur. Server təsdiqsizliyi, read race, məxfi/itkin/
təkrarlanan qoşma, stop, retry, ZIP header/CRC səhvləri və BDOC imzası əhatə edilir.
Müsbət BDOC testi həqiqi RSA imzası və daxili digest-lərlə yaradılır.

Brauzer nəticəsi `test-results/browser-report.json`, şəkillər
`test-results/popup-original.png` və `test-results/popup-typescript.png` fayllarındadır.

Bütün AVIS sorğuları yaddaşda qarşılanıb; canlı portal və sessiya istifadə edilməyib.
Popup scripting sərhədi Promise gözləməsi ilə emulyasiya edilib; MV3 yüklənməsi,
dashboard və worker mesajlaşması ayrıca real Chrome API-ləri ilə yoxlanıb.
Bu yoxlamalar canlı portalın gələcək API dəyişiklikləri barədə zəmanət vermir.

## GitHub-dan təkrar klonla müstəqil audit

3 dekabr 2026-da repo yenidən `.migration/source-review/` qovluğuna tam
klonlandı. GitHub default branch-in HEAD-i yenə
`007fc23e0ccd9bace41eac28702508fc90a41ac3`, bütöv tree-si isə
`4c928451004621200246b72ddd2ff1e773a11bf7` oldu.
Mövcud TypeScript keçidi həmin mənbə ilə yenidən incələndi.

`npm run audit:upstream -- .migration/source-review` auditin təkrar
işlədilə bilən əmridir. Yoxlama snapshot-un öz daxilində uyğunluqla kifayətlənmir:
klonun real Git obyektləri ilə səkkiz faylın tam inventarını, modlarını,
blob ID-lərini, baytlarını, ölçülərini, sətir sayını və SHA-256 dəyərlərini
müqayisə edir. Sonra üç TypeScript skriptinin bütün icra ağaclarını yoxlayır,
adlı funksiyaların hər biri üçün mənbə və TypeScript sətirlərini qeydə alır.
Ətraflı nəticə `test-results/upstream-audit.json` daxilindədir.

Upstream müqayisəsindən sonra say limiti ilə bağlı işləmə xətası düzəldildi.

### Bildiriş limiti və taskType seçimi

İstifadəçi 3 limitini təyin edəndə, taskType-lar süzüldükdən sonra mühərrik ən
çox üç görünən uyğun bildirişi növbəyə əlavə edir. Limitdən sonrakı
bildirişlər üçün status/preflight API sorğusu göndərilmir. “Bütün uyğun
bildirişlər” seçildikdə gələn `maxTasks=0` limiti əvvəlki kimi söndürür.
Popup-un görünüşü, yazıları və CSS-i dəyişməyib.

Regression testləri ilk üç tapşırığın fayllarının endirilməsini və dördüncü
tapşırığa sıfır sorğunu, taskType filtrini, sıfır limiti və standalone
default-u yoxlayır. `npm run verify` 147 test, strict TypeScript, lint,
production build və Chromium yoxlamalarını uğurla tamamlayır. Brauzer
yoxlamasında üç fayl endirilir, popup PNG-ləri eyni qalır, fayl xətası yoxdur.
