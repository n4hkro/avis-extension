# Repository audit hesabatı — 6 dekabr 2026

**Nəticə:** 2.2.12 mənbəsində bu audit zamanı yeni təsdiqlənmiş funksional və ya
təhlükəsizlik xətası aşkarlanmadı. Təmiz dependency quraşdırmasından sonra 874
test, native Chromium smoke, 119 əlavə brauzer ssenarisi, panel yoxlamaları,
TypeScript, Biome və hər iki browser build-i keçdi. Bu nəticə aşağıda göstərilən
mühit və sınaq sərhədlərinə aiddir; xətaların tam yoxluğuna zəmanət deyil.

## Başlanğıc və əhatə

| Sahə | Qeyd |
|---|---|
| Repository | `C:/Users/Acer/Desktop/extension`; `n4hkro/avis-extension` |
| Origin | `https://github.com/n4hkro/avis-extension.git` |
| Upstream | `https://github.com/orkhust/avis.git` |
| Branch | `main`, izlənən branch `origin/main` |
| Audit olunan commit | `c5715ad454700ca3fba0824d42956ea286ec980a` |
| İlkin vəziyyət | Index, iş ağacı və untracked siyahısı təmiz; 131 tracked fayl |
| İcra vaxtı | Loglar 5 dekabr 2026 UTC-ni göstərir. `verify`: 19:57:52–20:01:04 UTC. Faylın 6 dekabr etiketi sessiyada verilən tarixdir. |
| Mühit | Windows 11 / 10.0.26300, PowerShell 7.7.0, Node 26.13.1, npm 11.20.0, Git 2.56.0.windows.4, Python 3.15.2 |
| Stack | TypeScript 5.9.3, WXT 0.21.5, React 19.3.1, Zod 4.6.7, Vite 8.4.0, Vitest 5.1.2, Biome 2.6.9, Playwright-core 1.65.2 |
| Browser | Chromium 159.0.8154.6; Firefox native executable aşkar edilmədi |
| İlkin sübut | `initial-status.txt`, `initial-log.txt`, `initial-remotes.txt`, boş `initial-working.patch`, `initial-index.patch`, `initial-untracked.txt` |

Bu sənəddə qısa göstərilən sübut yolları lokal, Git-dən kənar
`test-results/repository-audit-c5715ad/` qovluğuna nisbidir. Raw log və özəl capture
materialları commit-ə daxil edilmir. Əvvəlki audit hesabatlarının nəticələri bu
icranın nəticəsi kimi istifadə edilməyib.

[Tam fayl inventarı](REPOSITORY-AUDIT-VERIFIED-INVENTORY-2026-12-06.md) hər ilkin
faylın yolunu, ölçüsünü, sətir sayını, SHA-256-sını və yoxlama statusunu verir.
58 aktiv mənbə/test/helper/script və 7 konfiqurasiyanın bütün **21695 sətri**
oxunub. Oxunma interval jurnalı `read-log.json`, tam sətir əhatəsi
`review-coverage.json` daxilindədir. Beş aktiv sənəd tam oxunub; 19 tarixi
sənəd struktur, yerli keçid və bütövlük üzrə ayrıca təsnif edilib. Tarixi
sənədlərin hamısının bu icrada sətir-sətir oxunduğu iddia edilmir.

30 binary ZIP, generated lockfile, checksum siyahısı, boş placeholder və 9
upstream fixture/metadata faylı üçün ayrıca yoxlama üsulu inventarda izah edilib.
İlkin tracked faylların **131/131 SHA-256-sı dəyişməzdir**. Yeni hesabat və
inventarla yekun tracked say 133 olur. İlkin sənədlərdəki 86 yerli Markdown
keçidinin hamısının hədəfi mövcuddur.

## Modul və risk xəritəsi

| Modul/fayl | Məqsəd | Girişlər | Çıxış/yan təsir | Asılılıq | Əsas risk | Test/sübut | Nəticə |
|---|---|---|---|---|---|---|---|
| `src/entrypoints/background.ts` | Mesaj və browser lifecycle idarəsi | UI/bridge mesajı, sender, tab hadisəsi | Cavab, controller/download çağırışı | WXT browser, protocol | İcazəsiz sender, MV2 API fərqi | background, runtime-download-regressions, native smoke | Keçdi |
| `src/background/portal-controller.ts` | Sabit tab/document-də start, stop, status | Tab ID, schema ilə təsdiqli ayarlar | Scripting injection, launch acknowledgement | browser.scripting, portal helper | Paralel start, tab reload, SPA, köhnə config | portal-controller, native navigation/parallel-start/SPA-stop | Keçdi |
| `src/background/settings-repository.ts`, `src/features/task-processing/settings.ts` | Vahid ayar müqaviləsi | Storage və form dəyərləri | Normallaşdırılmış ayarlar | Zod, storage | Yanlış limit/interval, storage xətası | settings, popup/dashboard regressions | Keçdi |
| `src/shared/protocol.ts`, `messaging.ts`, `portal.ts` | Mesaj və URL sərhədləri | Naməlum mesaj, origin/route, reply | Təsdiqli request/reply və xəta | Zod, browser runtime | Yanlış origin, malformed request, icazəsiz çağırış | background, portal-controller, native smoke | Keçdi |
| `src/entrypoints/console.ts`: discovery/session/queue | Görünən task-ların seçilməsi və ardıcıl emalı | DOM/React açarları, JWT/session, config | Məhdud növbə, status/report, stop | Portal DOM/localStorage, Web APIs | Köhnə/başqa cədvəl, hesab keçidi, limit/race | engine-parity, capture-portal-lifecycle, task-availability, operation-boundaries, native | Keçdi; server atomikliyi ayrıca məhdudiyyətdir |
| `src/entrypoints/console.ts`: API və mutation | Dörd növün mövcud read müqaviləsi | Status/actions/attachment/file cavabları | GET, seçilmiş PUT/POST, server təsdiqi | AVIS ORDER/INCOMING/INTERNAL/OUTGOING və File Storage | Kimlik/privacy dəyişməsi, retry, natamam cavab, yanlış uğur | capture-contracts/consistency/revalidation/response-boundaries/metadata-scope/download-safety/edge-cases | Keçdi; canlı backend sınağı deyil |
| `src/entrypoints/console.ts`: JSON/ZIP/XML/fayl yoxlaması | Məhdud stream və format bütövlüyü | HTTP başlıqları, binary, ZIP, imza XML-i | Yoxlama nəticəsi, təhlükəsiz basename | Streams, WebCrypto, DOMParser, DecompressionStream | Traversal, CRC, duplicate JSON/XML ID, hədd/timeout, unsigned payload | audit/current/continuous regressions, integrity-adversarial, capture-completion/deep cases, native | Keçdi; trust chain və tam PDF parsing yoxdur |
| `src/background/download-tracker.ts`, `src/entrypoints/download-bridge.ts` | Native endirmə və tamamlanma | AVIS Blob, ad, ticket, browser download hadisəsi | Diskə endirmə, bounded confirmation | downloads, messaging, isolated world | Yanlış tab/document, event race, ləğv, worker restart | download-tracker, runtime-download-regressions, native disk bytes/cancel | Keçdi |
| `src/entrypoints/popup/*` | Toolbar idarəsi | Ayarlar, start/stop, status | Mesaj, əlçatan pending/error/running görünüşü | Shared schema/presentation, DOM | Pending ayar yarışı, köhnə status, istifadəçiyə yanlış nəticə | popup-parity, browser-dashboard, smoke | Keçdi |
| `src/entrypoints/dashboard/*` | Ayrı idarə paneli | Form/state, target tab, poll cavabı | Save/start/stop, summary | React, shared protocol | Gecikmiş cavab, event lifetime, polling overlap, layout/contrast | dashboard-regressions, native controls/slow-status/dashboard | Keçdi |
| `src/entrypoints/tasktype-badges.ts` | Əsas task sətrində növ nişanı | DOM/React, mutation və rescan | Vizual nişan, observer cleanup | Portal DOM | Yan panel/header, recycled row, timer sızması | badge-parity, badge-regressions, capture lifecycle, native | Keçdi |
| `engine-types.ts`, `extension-window.d.ts`, `run-presentation.ts` | Typed state və nəticə təqdimatı | EngineRun/status | Uyğun summary/error və browser globals | TypeScript, panellər | Success/error qarışması, alias uyğunluğu | typecheck, audit regressions, popup/dashboard | Keçdi |
| `tests/*.test.*`, `tests/helpers/*`, `src/shared/settings.test.ts` | Müstəqil müsbət/mənfi assertion-lar | Sintetik DOM/API/archive və lokal capture | Vitest nəticəsi | jsdom, WebCrypto, mocks | Mock həqiqi browser/server fərqini gizlədə bilər | 874 test; ayrıca native suite; capture-sız 831 test | Keçdi; model sərhədləri açıqlanıb |
| `scripts/browser-*.ts` | Production bundle-in native sınağı | İzolə profil və yaddaşda API fixture | Real download, report, screenshot, ölçmə | Playwright, Chromium | Canlı trafik, həqiqi activeTab jesti ilə fərq | Route interception, browserErrors/unexpectedRequests boş | Keçdi |
| `scripts/audit-upstream.ts`, `tests/fixtures/upstream/*` | Mənbə provenance | Pinned commit/tree/blob | Hash və funksiya inventarı | Lokal Git klonu, Node parser | Legacy-ni cari müqavilə saymaq | source-parity, upstream-provenance, audit:upstream | 8 orijinal blob uyğun; runtime məqsədli fərqlidir |
| Kök konfiqurasiyalar, `package*.json`, `releases/*` | Build/test/permission/release | Pinned dependency-lər və WXT config | Chrome MV3/Firefox MV2, ZIP | npm, WXT, Biome, Vitest | Supply chain, artıq icazə, köhnə paket | ci/audit, build-lər, 30 ZIP-in CRC/SHA/path/manifest yoxlaması | Keçdi |

Backend database, SQL/schema migration, server queue, tenant database, Docker,
server deploy və GitHub Actions workflow-u bu repository-də yoxdur. Bunlar üçün
test nəticəsi uydurulmayıb. `MIGRATION.md` source-code keçidini izah edir; DB
migration deyil. Əsas CLI səthi package.json-dakı npm script-ləridir.

## Arxitektura və təhlükəsizlik nəticələri

Popup/dashboard → schema ilə təsdiqlənmiş mesaj → background controller →
document-ə bağlı MAIN engine və ISOLATED download bridge sərhədləri yoxlanıb.
Production icazələri yalnız `activeTab`, `scripting`, `storage`, `downloads`-dır;
daimi host icazəsi yoxdur. Native test üçün ayrıca nüsxəyə verilən host icazəsi
release-ə daxil deyil. Sender/origin/frame/tab/document və filename/blob
yoxlamaları unit və native sınaqlarda mənfi nümunələrlə təsdiqlənib.

Status, qoşma kimliyi/versiyası/məxfiliyi və aktual action icazəsi həssas
mərhələlərdən əvvəl yenidən yoxlanır. Native endirmə tamamlanmadan read əməliyyatı
göndərilmir. GET üçün məhdud retry var; PUT/POST avtomatik təkrarlanmır. Qəbul
edilmiş mutation ilə alınmamış sonrakı server təsdiqi ayrı saxlanılır. Artıq
oxunmuş task yenidən mutate edilmir. Eyni tabda paralel start, reload zamanı
document dəyişməsi, SPA-dan sonra stop, timeout və partial failure yolları keçib.

JWT claim-ləri login davamlılığı üçündür; extension server autentifikasiyasını
əvəz etmir. Hesab/session dəyişikliyi və başqa tabın storage hadisələri yeni
əməliyyatı bloklayır. Token/device məlumatı extension storage-na və audit
hesabatına köçürülmür. MAIN code portalın JavaScript mühitini paylaşır; komprometasiya
olunmuş eyni-origin səhifəyə qarşı ayrıca təhlükəsizlik sərhədi deyil.

API yolları sabit origin və dörd task növü ilə məhduddur; naməlum task-a sorğu
yoxdur. ID və archive/download adları traversal və control simvollarına görə
yoxlanır. Metadata JSON sərt UTF-8/duplicate-key qaydası və ölçü büdcəsi ilə
oxunur; HTML/pozulmuş JSON/business error uğur sayılmır. UI nəticələri mətn/React
vasitəsilə göstərilir. SQL və server shell giriş nöqtəsi yoxdur. XML DTD/entity,
archive alias/overlap/CRC və decompression limitləri ayrıca regression-larla
yoxlanıb. XSS/SSRF/command injection üçün əl ilə baxış və SAST yeni tapıntı vermədi.

Növbə ardıcıldır; əlavə status/attachment sorğuları məlumatın aktuallığını
yoxlamaq üçün məqsədlidir. Statusu cache etmək həmin qorumanı zəiflədərdi.
`console.ts`-in 4701 sətirdə discovery, transport, format və domain məntiqini
toplaması saxlanma xərcidir. Gələcək yeni task növü əlavə ediləndə eyni
precondition-ların fərqli budaqlarda qorunması çətinləşə bilər. Uyğun alternativ
pure validator/transport helper-lərini ayırıb eyni injected entrypoint və report
formatını saxlamaqdır; cari auditi geniş refaktorla riskə atmadan bu borc açıq
qeyd edilir. Mövcud pozulmuş davranış sübutu tapılmadığı üçün funksional bug kimi
sayılmır.

Run nəticəsi task/file xətalarını, endpoint və fayl səbəbini araşdırmağa imkan
verir. Sorğular X-Request-Id daşıyır; son ID portal storage-da saxlanır, run
hesabatında bütün request-lərin trace-i yoxdur. Mərkəzi telemetry sistemi yoxdur. Lokal run
hesabatlarında task/sənəd identifikatoru, başlıq və fayl adı ola bilər. Bu audit
özəl capture məzmununu yayımlamır və həmin məlumatları paylaşmadan əvvəl ayrıca
redaksiya tələb oluna bilər.

## İcra edilmiş yoxlamalar

| Yoxlama | Faktiki komanda | Nəticə | Lokal sübut |
|---|---|---|---|
| Təmiz dependency quraşdırması | `npm ci` | Exit 0; lockfile dəyişməyib | `npm-ci.log`, `npm-ci-result.json` |
| Tam layihə zənciri | `npm run verify` | Exit 0; typecheck, Biome, Vitest, Chrome build və bütün browser script-ləri keçdi | `baseline-verify.log`, `baseline-verify-result.json` |
| Unit/integration/regression | `npm test` (`verify` daxilində) | **874 test / 28 fayl**, skipped suite yoxdur | `baseline-verify.log` |
| Capture-dan müstəqillik | Mövcud olmayan qovluğa `AVIS_CAPTURE_ROOT` verilib `npm test` | **831 test / 27 fayl**, 1 lokal capture suite gözlənildiyi kimi skipped; exit 0 | `capture-free.log`, `capture-free-result.json` |
| Native Chrome əsas axınları | `node --experimental-strip-types scripts/browser-smoke.ts` (`verify` daxilində) | 3 əsas endirmə disk baytları ilə təsdiqləndi; internal/outgoing, stop/cancel/error/sender yoxlamaları keçdi | `browser-report.json` |
| Native regression | `node --experimental-strip-types scripts/browser-audit-regressions.ts` (`verify` daxilində) | **119 ssenari**, browserErrors boş | `browser-audit-regressions.json` |
| UI/əlçatanlıq/performance | `node --experimental-strip-types scripts/browser-dashboard.ts` (`verify` daxilində) | Pending save/start, failed save, status recovery, popup ayarları, keyboard/layout/contrast keçdi | `dashboard-report.json` |
| Firefox | `npm run build:firefox` | Exit 0; MV2 build 597.60 kB | `firefox-build.log`, `firefox-build-result.json` |
| Chrome | `npm run build` (`verify` daxilində) | Exit 0; MV3 build 597.47 kB | `baseline-verify.log` |
| Dependency zəiflikləri | `npm audit --json` | Exit 0; **0 məlum vulnerability**, 221 dependency qeydi | `dependency-audit.log`, `dependency-audit-result.json` |
| SAST | Aşağıdakı Semgrep komandası | Exit 0; **96 tətbiq olunan qayda, 28 target, 0 tapıntı, 0 parse/timeout error** | `semgrep.log`, `semgrep.json`, `semgrep-result.json` |
| Cari secret scan | Aşağıdakı Gitleaks `dir` komandası | Exit 0; 131 tracked fayl və ZIP məzmununda 0 tapıntı | `secrets-current.json`, `secrets-current.log` |
| Nəşr diff-i və secret scan | `check-publication.py`, Gitleaks `dir` eyni snapshot-a yeni iki sənədlə | 133 fayl; 0 tapıntı; 131 ilkin hash və inventar sətri uyğun; yalnız iki Markdown staged; diff check keçdi | `publication-validation.json`, `publication.patch`, `secrets-publication.json` |
| Git tarixçəsi secret scan | Aşağıdakı Gitleaks `git` komandası | **Exit 1**, 167 commit, 1 sintetik fixture tapıntısı; triage aşağıdadır | `secrets-history.log`, `secrets-history-triage.json` |
| Upstream provenance | `npm run audit:upstream -- .migration/source-review` | Exit 0; pinned commit/tree və 8 orijinal blob uyğun | `upstream-report.json`, `upstream.log` |
| Release/lock/inventar | `python test-results/repository-audit-c5715ad/check-artifacts.py`; `python test-results/repository-audit-c5715ad/final-evidence.py` | 30 ZIP-in CRC/SHA/path/manifest-i; 2.2.12 build baytları; dependency integrity; 131 faylın dəyişməzliyi və tam source oxunuşu təsdiqləndi | `artifact-validation.json`, `final-evidence-summary.json`, `review-coverage.json` |

Biome 60 uyğun faylda lint/format yoxlamasını keçib. Sətir oxunuşu, test sayı,
SAST parse faizi və branch coverage fərqli ölçülərdir; coverage faizi ölçülməyib.
Capture ilə keçən əlavə 43 test lokal paketə aiddir: beş BDOC, 14 tam File Storage
cavabı, 20 status snapshot-ı və dörd MHTML cədvəli. Uyğun manifesti olan 19 axın
real saxlanmış baytlarla replay edilir; sonrakı read transitions modeldir.
Çatışmayan INTERNAL manifest başqa sənədlə əvəz edilmir.

Scanner komandaları (PowerShell; `gitleaks.exe` 8.30.1 lokal tool qovluğundadır):

```powershell
$env:PYTHONUTF8 = '1'
uv.exe run --python 3.13 --with semgrep==1.188.0 semgrep scan --config p/security-audit --config p/typescript --metrics off --disable-version-check --timeout 60 --json --output test-results/repository-audit-c5715ad/semgrep.json src scripts wxt.config.ts vitest.config.ts
test-results/repository-audit-full-2026-12-05/tools/gitleaks/gitleaks.exe dir test-results/repository-audit-c5715ad/tracked-snapshot --redact=100 --max-archive-depth=1 --max-decode-depth=5 --ignore-gitleaks-allow --report-format=json --report-path=test-results/repository-audit-c5715ad/secrets-current.json
test-results/repository-audit-full-2026-12-05/tools/gitleaks/gitleaks.exe git . --log-opts=--all --redact=100 --ignore-gitleaks-allow --report-format=json --report-path=test-results/repository-audit-c5715ad/secrets-history.json
```

Semgrep ayrıca uv Python 3.13.18 mühitində işləyib; 292 yüklənmiş qaydadan 96-sı
bu target-lərə tətbiq olunub. Test fixture-lərinin hamısının SAST ilə skan
edildiyi iddia edilmir. Gitleaks binary-si cached release ZIP-inin içindəki
binary ilə bayt-bayt, ZIP isə cached checksum siyahısı ilə tutuşdurulub
(`scanner-tool-verification.json`); bu, yeni publisher signature yoxlaması deyil.

Yardımçı sənəd yoxlamasının ilk cəhdi bütün Markdown-ların `#` başlığı ilə
başladığını səhv fərz etdiyi üçün dayandı. `AUDIT-FIXES-CURRENT.md` etibarlı qalın
mətn başlığı istifadə edir. Lokal helper-in bu fərziyyəsi çıxarılıb və yekun
yoxlama keçib; repository sənədi və məhsul kodu dəyişdirilməyib.

## Tapıntılar və düzəliş qərarı

| ID | Ciddilik | Kateqoriya | Yer | Status |
|---|---|---|---|---|
| SEC-HIST-01 | Tətbiq edilmir: real secret deyil | Scanner triage | Tarixi `tests/helpers/engine-harness.ts:100` | Sintetik fixture; history dəyişdirilməyib |

SEC-HIST-01 Gitleaks-in `generic-api-key` qaydasının
`fa976a8616e8d6980595da2891c27c3e4a69a40d` commit-ində işarələdiyi `fakeToken`
deklarasiyasıdır. Həmin Git blob-u ayrıca oxunub: header/payload test marker-i,
signature hissəsi isə literal test mətni daşıyır. Real credential müəyyən
edilməyib. Tokenin özü bu sənədə köçürülməyib. Cari tracked snapshot-da tapıntı
yoxdur. Tarixçə skanının exit 1 nəticəsi gizlədilmir və zero-finding scan kimi
təqdim edilmir; rule üçün geniş allowlist də əlavə edilməyib.

Yeni təsdiqlənmiş BUG, Critical və High tapıntı yoxdur. Buna görə yeni failing
reproduction, runtime patch və regression testi əlavə olunmayıb. Mövcud
regression-lar düzgün davranışı tələb edən assertion-larla təkrar işlədilib.
Əvvəlki xətaları təsvir edən köhnə defect probe-ları cari test suite sayılmayıb.

Dəyişən fayllar yalnız bu hesabat və ona bağlı yeni inventardır. Runtime,
API/settings/report formatı, testlər, dependency-lər və release ZIP-ləri
dəyişməzdir; versiya **2.2.12** qalır. Yeni build paketinə, database migration-a
və production deploy-a ehtiyac yoxdur. Sənəd commit-ləri adi revert ilə geri
alına bilər; əvvəlki runtime-a rollback bu auditin əməliyyatı deyil.

## UX və performans

Dashboard-un 320, 360, 768 və 1440 px ölçülərində horizontal overflow yoxdur.
320/1440 px dashboard və 360 px popup screenshot-ları vizual nəzərdən keçirilib.
Yoxlanan kiçik mətnlərdə minimum kontrast dashboard üçün **4.554:1**, popup üçün
**4.844:1**-dir. Klaviatura form sahələrinə və aktiv düymələrə çatır. Pending
start/save zamanı ayar kilidi, cavabdan sonra açılma, status xətasından bərpa və
ayrıca əməliyyat xətasının saxlanması yoxlanıb. Popup-dakı xəta screenshot-u
qəsdən yaradılmış storage/start failure ssenarisidir.

Screenshot-lar `test-results/dashboard-audit/dashboard-{320,360,768,1440}.png`,
`test-results/dashboard-audit/popup-360.png` və `test-results/popup-running.png`
yollarındadır. Bunlar lokal synthetic browser sübutlarıdır.

50 ardıcıl native status çağırışında p50 **5.408 ms**, p95 **7.257 ms**, maksimum
**10.408 ms**, sürət **177.32 çağırış/s** ölçülüb. Page heap GC-dən sonra
3,347,660 → 3,380,480 bayt olub (+32,820 bayt). Browser/route error siyahıları
boşdur. Bu kiçik nümunə yaddaş sızmasının tam olmadığını sübut etmir.

Native suite-də 8 MiB JSON və digər böyük metadata nümunələri keçir;
unit/adversarial sınaqlar declared/stream ölçüləri, ZIP genişlənməsi və vaxt
hədlərini yoxlayır. Ölçmələr lokal fulfilled API və real browser download
sərhədinə aiddir. Canlı server gecikməsi/throughput-u, tam 250 MiB faylda peak
engine/worker yaddaşı, uzunmüddətli soak və production load/SLO ölçülməyib.
DB query plan/cache hit ölçməsi bu browser layihəsinə tətbiq edilmir.

## Qalan risklər və sınaq sərhədləri

1. Canlı AVIS hesabı və backend mutation-ları sınaqdan keçirilməyib. Browser
   sorğuları yaddaşda cavablandırılıb, capture replay şəbəkəsizdir. Yeni portal
   markup/API dəyişməsi ayrıca inteqrasiya sınağı tələb edə bilər.
2. Native Chromium production bundle və real extension API-lərini işlədir,
   lakin toolbar `activeTab` jesti ayrıca test host grant-i ilə əvəz olunur.
   Həqiqi toolbar icazə axınının tam avtomatlaşdırılmış sınağı yoxdur.
3. Firefox MV2 build və Promise/callback API modeli keçib; native Firefox,
   signed store paketi və Firefox-da real download axını sınaqdan keçirilməyib.
4. Status/manifest revalidation server atomik transaction vermir. Ayrı tab və
   cihazlar üçün global backend lock yoxdur. Qəbul edilmiş server mutation-u və
   artıq başlanmış download geri qaytarılmır; stop yeni əməliyyatları saxlayır.
   MV3 worker restart-ı memory-dəki ticket təsdiqini itirə bilər; təsdiqsiz read
   əvəzinə run dayanır.
5. BDOC yoxlaması dəstəklənən canonicalization/algoritm və bir seçilmiş imzanın
   payload digest əhatəsinə məhduddur. Sertifikat trust chain, expiry, OCSP/CRL,
   bütün əlavə imzalar və tam PDF strukturu təsdiqlənmir. `fileHash` üçün naməlum
   server alqoritmi təxmin edilmir; generic binary unverified ola bilər.
6. Əlçatanlıq yoxlaması keyboard, konkret contrast və responsive ssenariləridir;
   screen reader, bütün zoom/OS kombinasiyaları üzrə uyğunluq sertifikatı deyil.
   Yuxarıdakı performance nümunəsi production stress testi deyil.
7. Dependency/SAST/secret scan yalnız bu icra anındakı məlum qayda və əhatəni
   göstərir. Immutable upstream və köhnə release-lər tarixçə olaraq saxlanır;
   cari runtime nəticəsi köhnə paketlərin təhlükəsizlik zəmanəti deyil.

## GitHub nəticəsi

Push hazırlığında `main → origin/main`, origin URL və GitHub repository kimliyi
təsdiqləndi. GitHub API-də push icazəsi var, branch protected deyil və effective
rule siyahısı boşdur. Remote HEAD audit olunan `c5715ad...` ilə eyni idi.
`environment-and-github.json` həmin yoxlamanın UTC vaxtını saxlayır.

Hesabat və inventarın son diff-i, 133 fayllıq secret scan və commit məzmunu
yoxlanıldı. Yalnız iki yeni Markdown faylı commit edildi:
`e3ef14245996205b1800d82c38fce48907784fef`
(`docs: record verified repository audit for 2.2.12`).

`git push --dry-run origin main` və `git push origin main` exit 0 ilə tamamlandı.
5 dekabr 2026, **20:19:07 UTC** yoxlamasında `git ls-remote --heads origin main`
və `gh api repos/n4hkro/avis-extension/commits/main` eyni tam commit hash-ini
qaytardı. İş ağacı təmiz idi. Sübut: `github-publication.json`,
`push-dry-run.log`, `push.log`, `push-remote-check.log`, `push-api-check.log`.

Bu bölmənin əlavə edilməsi yalnız push qəbzinin sənədləşdirilməsidir; audit
olunan implementation və bütün 131 ilkin fayl dəyişməzdir. Qəbzi əlavə edən
sənəd commit-inin dəqiq hash-i Git tarixçəsində, onun ayrıca yekun remote/API
yoxlaması isə lokal `github-final-publication.json` daxilində saxlanılır.
Force push, history rewrite və production deploy aparılmayıb.

## Protokolun son yoxlaması

- [x] Repository kökü, branch, remote və başlanğıc diff/status qeydə alındı.
- [x] Əvvəlcədən istifadəçi dəyişikliyi olmadığı təsdiqləndi; ilkin fayllar qorundu.
- [x] Bütün 131 ilkin tracked fayl status və hash ilə inventarlaşdırıldı.
- [x] Aktiv mənbə/test/config sətirləri və riskli yollar oxundu; istisnalar açıq yazıldı.
- [x] Arxitektura, lifecycle, auth, məxfilik, data-loss və partial failure yoxlanıldı.
- [x] UX, performans və lokal diaqnostika imkanları sərhədləri ilə qeyd edildi.
- [x] Scanner tapıntısı ayrıca sübutla triage edildi; fərziyyə bug sayılmadı.
- [x] Yeni düzəldilmiş bug yoxdur; mövcud regression suite keçdi.
- [x] Lint/format, typecheck, build, unit/integration və native browser testləri keçdi.
- [x] Dependency, current/history secret scan və SAST nəticələri tam göstərildi.
- [x] Təmiz npm ci və capture-sız test variantı işlədi.
- [x] Deploy/migration/rollback təsiri və README uyğunluğu nəzərdən keçirildi.
- [x] Yekun sənəd diff-i/commit və normal push sonrası GitHub HEAD təsdiqi.
- [x] Sınaqdan keçirilməyən hissələr və qalan risklər ayrıca göstərildi.
