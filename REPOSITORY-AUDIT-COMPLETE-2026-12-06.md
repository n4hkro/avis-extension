# Repository audit hesabatı — 6 dekabr 2026, təkrar tam yoxlama

## Nəticə və başlanğıc vəziyyəti

`repository_deqiq_audit_ve_github_push.md` protokolu üzrə bu icra yeni yoxlamalara əsaslanır. Əvvəlki auditlərin nəticələri yeni test nəticəsi kimi götürülməyib. Cari runtime-da yeni təsdiqlənmiş funksional və ya təhlükəsizlik xətası tapılmadı. Bir **Low sənədləşmə problemi** düzəldildi: ilkin auditdəki 98 köhnə mütləq lokal istinad daşına bilən formada göstərildi. Bu, proqramın qüsursuzluğuna və ya canlı portal uyğunluğuna zəmanət deyil.

| Sahə | Qeyd |
|---|---|
| Repository | `C:\Users\Acer\Desktop\extension`; `n4hkro/avis-extension` |
| Tarix | 6 dekabr 2026, Asia/Baku (UTC+04:00); komanda sübutlarında UTC saxlanılır |
| İlkin snapshot | `2026-12-05T20:22:54.046239Z` = 6 dekabr, 00:22:54 yerli vaxt |
| Branch / upstream | `main` / `origin/main` |
| İlkin commit | `ae29002308b77625d6cdd07c87e73da8b70c0a5b` |
| İlkin iş ağacı | Təmiz; staged/unstaged diff və untracked siyahısı boş |
| Origin | `https://github.com/n4hkro/avis-extension.git` |
| Mənbə remote-u | `https://github.com/orkhust/avis.git`; ora push edilmir |
| Versiya | `2.2.12`; runtime, dependency və release ZIP dəyişmir |
| Mühit | Windows `10.0.26300.0`; PowerShell `7.7.0`; Node `26.13.1`; npm `11.20.0`; Python `3.15.2`; Git `2.56.0.windows.4`; gh `2.103.3` |
| Stack | TypeScript `5.9.3`, WXT `0.21.5`, React `19.3.1`, Zod `4.6.7`, Vite `8.4.0`, Vitest `5.1.2`, Biome `2.6.9`, Playwright Core `1.65.2` |
| Lokal sübut qovluğu | `test-results/audit-2026-12-06/`; Git-ə daxil deyil |

İlkin status, remote-lar, son 10 commit, bütün faylların SHA-256 cəmləri və boş diff-lər `initial.json`, `initial-log.txt`, `initial-remotes.txt`, `initial-working.patch`, `initial-index.patch`, `initial-untracked.txt` daxilində qorunur. Tətbiq edilən repository və yuxarı qovluqlarda əlavə `AGENTS.md` tapılmadı.

## İnventar və oxunuşun sərhədi

[Fayl inventarı](REPOSITORY-AUDIT-COMPLETE-INVENTORY-2026-12-06.md) başlanğıcda izlənən **133 faylın hər birini** ölçü, sətir sayı, hash, modul və yoxlama statusu ilə göstərir.

- Aktiv `src/`, `tests/` və `scripts/` üzrə **58 fayl / 21 512 sətir** tam oxundu. Yeddi konfiqurasiya faylı ilə birlikdə **65 fayl / 21 695 sətir** yoxlandı. Oxunuş intervalı və hash-lər `read-log.jsonl` daxilindədir; interval birləşməsi heç bir aktiv kod/konfiqurasiya sətrinin buraxılmadığını yoxlayır.
- Beş cari istifadə/arxitektura sənədi tam oxundu və kodla tutuşduruldu. Bütün 27 Markdown faylında struktur, hash və lokal keçid hədəfləri yoxlandı. Tarixi auditlər əvvəlki versiyaların sübutu kimi nəzərdən keçirildi; onların bütün keçmiş nəticələri yenidən reproduksiya edilmiş sayılmır. Dəyişdirilən `REPO-AUDIT.md` bütövlükdə oxundu.
- Upstream-in səkkiz dəyişməz faylı və `source.json` ayrıca fixture qrupudur. Kiçik fayllar oxundu; **2 457 sətirlik legacy `console.js.txt` bu icrada ikinci aktiv mühərrik kimi sətir-sətir audit edilmədi**. O, production-a daxil olmayan tarixi fixture-dir: bütün baytları SHA-256/Git blob/tree yoxlamasından, mənbə müqayisəsindən və seçilmiş legacy testlərindən keçirildi. Aktiv 4 701 sətirlik `console.ts` isə tam oxundu.
- **30 binary ZIP** mənbə kimi oxunmadı: CRC, SHA-256, fayl siyahısı, təhlükəli yollar, manifest və cari build ilə uyğunluq yoxlandı. Hər iki cari 2.2.12 paketindəki 12 fayl təzə build ilə bayt-bayt eynidir.
- `package-lock.json` əl ilə 3 326 sətirlik mənbə kimi deyil, bütün 221 dependency qeydi üzrə parse/integrity/registry yoxlaması və `npm ci` ilə yoxlandı. Bütün qeydlərdə HTTPS npm registry və SHA-512 integrity var; kök dependency versiyaları `package.json` ilə eynidir.
- `node_modules`, `.output`, `.wxt`, `.migration`, `test-results` və şəxsi `catched` məlumatı ayrıca saxlanır. Dependency mənbələrinin hər sətri audit edilməyib. Real capture məzmunu hesabatlara və commit-ə köçürülməyib.

## Modul müqavilələri və arxitektura

| Modul | Məqsəd, giriş və çıxış | Asılılıqlar və risk | Yoxlama və nəticə |
|---|---|---|---|
| M1 — `console.ts`, `engine-types.ts` | DOM tapşırıqları, cari sessiya, API cavabları və konfiqurasiyadan ardıcıl emal növbəsi; fayl endirməsi, read əməliyyatı və hesabat | Portal fetch, WebCrypto, DOM, Blob bridge; yanlış task, köhnəlmiş status, qismən nəticə, böyük payload | Engine/capture/integrity suite-ləri və 119 native ssenari keçdi. Yeni runtime qüsuru təsdiqlənmədi; monolit məsuliyyət texniki borcdur |
| M2 — `background.ts`, `portal-controller.ts`, `portal.ts` | Panel request-i və tabdan sənədə bağlı launch/status/stop | WXT browser API, settings; saxta sender, başqa origin, navigation və paralel start | Background/controller unit testləri, native simultaneous-start/SPA-stop/launch sınaqları keçdi |
| M3 — `download-tracker.ts`, `download-bridge.ts` | AVIS Blob URL və native download event-lərindən tab/document üzrə ticket və tamamlanma nəticəsi | Downloads API, timers; event yarışı, itən event, timeout, ləğv və worker restart | Tracker/background/runtime-download və real disk məzmunu sınaqları keçdi; restart zamanı bərpa zəmanəti yoxdur |
| M4 — `settings.ts`, `settings-repository.ts` | UI/storage dəyərlərindən sxemlə yoxlanmış task/limit/interval ayarları | Zod, local storage; malformed input, boş ayar, fərqli default | Settings, popup/dashboard və controller sınaqları keçdi |
| M5 — shared protocol/messaging/state/presentation | Strict request/response müqaviləsi və panellərə vahid outcome mətni | Zod, browser messaging, engine tipləri; format və backward compatibility | Yanlış və icazəsiz mesajlar rədd edilir; outcome/error/stop ayrı göstərilir |
| M6 — popup HTML/CSS/main | Aktiv tabı saxlayır, ayarları göndərir, status poll və stop idarəsini göstərir | M2/M4/M5; pending start zamanı dəyişən ayarlar, stale poll, kontrast | Popup unit, delayed/failed native start, keyboard/contrast və 360 px şəkli yoxlandı |
| M7 — React dashboard | Sabit target tab üçün ayar, save/start/stop, loading/error/empty vəziyyətləri | React, M4/M5; stale response, event lifecycle, lost edit, layout | StrictMode regression-ları, native fault injection, 320/360/768/1440 px və keyboard keçdi |
| M8 — tasktype badges | Görünən əsas cədvəldə taskType nişanları; API mutation yoxdur | DOM/React keys, MutationObserver, timer; recycled row və səhv cədvəl sahibliyi | Badge parity/regression və capture cədvəl sərhədləri keçdi; observer/timer cleanup oxundu |
| M9 — test suite-ləri | Müsbət/mənfi fixture-ləri istehsal funksiyaları üzərində assertion-lara çevirir | Vitest, jsdom, helpers; mock modelinin real serverdən fərqi | 874 test / 28 fayl; capture-siz 831 / 27 və bir suite skip |
| M10 — test helpers | Actual TS-ni transpile edir, DOM/fetch/download modeli, ZIP və imzalı fixture yaradır | TypeScript AST, jsdom, Node crypto/zlib; ortaq model xətası riski | Helper-lər tam oxundu; müstəqil digest/CRC və real Chromium sınaqları model riskini qismən azaldır |
| M11 — browser scripts | Production bundle-i native Chromium scripting/storage/messaging/downloads ilə işlədir | Playwright; synthetic host grant və route interception | Smoke, 119 regression, panel UX/performance keçdi; canlı AVIS testi deyil |
| M12 — provenance script və upstream fixture-lər | Pinned clone/fayllardan hash, blob/tree və runtime fərqləri çıxarır | Git, TypeScript AST; tarixi mənbəni cari runtime ilə qarışdırmaq | Səkkiz orijinal fayl və pinned tree təsdiqləndi; fixture dəyişmədi |
| M13 — build/config/dependency | TS/Biome/Vitest/WXT konfiqurasiyasından production paketləri | npm lockfile və WXT; supply chain, manifest icazələri | Təmiz install, lint/format/typecheck, Chrome/Firefox build, audit və SAST keçdi |
| M14 — sənədlər | İstifadə, sərhədlər, tarixi sübut və buraxılış təlimatı | Kod/test müqavilələri; köhnəlmiş və daşınmayan keçid | Cari təlimatlar uyğundur; BUG-001 üzrə tarixi keçidlər düzəldildi |
| M15 — release ZIP/SHA256SUMS | Hazır Chrome/Firefox paketləri və nəzarət cəmləri | Production output; gizli məlumat, icazə və köhnə artefakt riski | 30/30 CRC və SHA-256; cari 24 paket faylı tam uyğundur; test host grant yoxdur |
| M16 — `temp.json` | Tarixi boş placeholder; runtime giriş/çıxışı yoxdur | İdxal və emal yoxdur | Bir newline olduğu təsdiqləndi; səbəbsiz silinmədi |

### State, concurrency və məlumat sərhədləri

Panel → strict mesaj → background → hədəf sənəd → inert mühərrik quraşdırılması → launch acknowledgement → ardıcıl task/file → native download confirmation → server download/read confirmation ardıcıllığı kod və sınaqlarla tutuşduruldu. Settings və presentation ortaq qatda qalır; domain qaydaları mühərrikdədir.

`portal-controller.ts:158` eyni tab üçün ilk asinxron addımdan əvvəl kilid alır və `finally` ilə buraxır. Native document ID və səhifə identity-si navigation yarışına qarşı yoxlanır. Mühərrikdə ayrıca running guard var. Ayrı tablar üçün vahid server transaction/lock yoxdur. Təkrar başlatma read statusunu yenidən yoxlayır, amma artıq endirilmiş faylı yenidən endirməməyə zəmanət vermir.

Hər fayl cəhdindən, diskə saxlamadan və mutation-dan əvvəl status/kimlik/qoşma snapshot-u yenilənir. Bu əlavə sorğular məqsədli təhlükəsizlik xərcidir; onları cache etmək köhnə məlumatla read əməliyyatı riskini qaytarardı. `IN_PROGRESS`, dəyişmiş metadata, boş/yanlış cavab və məxfi alias növbəni dayandırır. Şəbəkə ilə son yoxlama arasında serverdə dəyişiklik yenə mümkündür; client yoxlaması atomik server transaction deyil.

GET üçün məhdud retry var; PUT/POST bir dəfə göndərilir. Header timeout 15 s, body/decompression ümumi deadline 60 s-dir. Stop növbəti side effect-i bloklayır; artıq qəbul edilmiş server əməliyyatını və başlamış download-u geri çevirmir. Qəbul edilmiş, amma sonradan təsdiqlənməmiş read ayrıca saxlanır. Native download ticket-ləri müddət və sayla məhduddur; tab bağlananda təmizlənir. Worker restart yaddaşdakı ticket-i itirə bilər və sistem təsdiqsiz read göndərmədən dayanır.

DB, schema migration, server cache/job scheduler, SQL query planı, tenant backend-i, Docker və CI workflow bu repository-də yoxdur; həmin testlər N/A-dır. Client ayarları persistent storage-da, run/ticket-lər səhifə və worker yaddaşında saxlanır. Hazırkı changeset DB/config migration tələb etmir.

### Auth, məxfilik və format yoxlamaları

- `background.ts:15` control sender-in extension ID-sini və dəqiq popup/dashboard URL-ni yoxlayır; download sender üçün AVIS origin, üst frame, tab və document bağlanması var. Zod request-ləri strict parse edir. Başqa origin, yanlış path, malformed mesaj və sahib olmayan ticket testləri keçdi.
- JWT hər request-də portal storage-dan təzə oxunur. Run ilkin issuer/subject/employee/session identity-si ilə müqayisə edilir; foreign storage hadisəsi sonradan geri qaytarılsa da ləğv siqnalı qalır. Bu, JWT imzasının və server authorization-un əvəzi deyil. Portal serveri object-level permission-u tətbiq etməlidir.
- Production icazələri yalnız `activeTab`, `scripting`, `storage`, `downloads`-dır. MAIN world və onun bridge-i komprometə olunmuş eyni-origin portalı izolyasiya edən təhlükəsizlik sərhədi deyil. Broad host grant yalnız native test nüsxəsindədir.
- Portal cavablarında təkrarlanan JSON sahəsi, malformed UTF-8, yanlış Content-Length/Content-Range, HTML/business-error body, ziddiyyətli identity/flags yoxlanır. DOM mətnləri React/textContent ilə göstərilir; production kodda test harness-indəki `new Function` istifadə edilmir.
- Yol identifikatorları və download basename-ləri yoxlanır; ZIP traversal/alias/duplicate/CRC/descriptor/overlap qaydaları və 100 MiB/10 000 entry hədləri tətbiq edilir. File limiti 250 MiB, JSON 32 MiB, signature XML 2 MiB/20 000 element/64 dərinlikdir.
- `console.ts:1613` BDOC yoxlaması dəstəklənən imza/digest strukturunu yoxlayır; `:1985` trust-chain təsdiqinin false olduğunu açıq qaytarır. Tam X.509 trust, revocation, bütün əlavə imzalar və tam PDF parser yoxdur. Adi binary nəticəsi unverified ola bilər.
- Run report-larında sənəd/task identifikatoru, başlıq və fayl adı ola bilər. Bunlar token olmasa da həssas sənəd metadatası sayıla bilər. İctimai auditə yalnız synthetic/sanitized nəticələr daxil edildi; real capture, token və cihaz dəyərləri daxil edilmədi.
- Correlation üçün request ID, structured outcome və file/task error var. Mərkəzi telemetry, server trace və production SLO yoxdur. Lokal hesabatı paylaşmazdan əvvəl metadata ayrıca nəzərdən keçirilməlidir.

## İcra edilmiş yoxlamalar

Hər komanda üçün UTC başlanğıc/son, exit code, müddət və tam komanda `*-result.json`, stdout/stderr isə eyni adlı `.log` daxilindədir. Aşağıdakı fayl adları `test-results/audit-2026-12-06/` qovluğuna nəzərəndir. Bunlar yeni icranın nəticələridir.

| Yoxlama / komanda | Faktiki nəticə | Sübut |
|---|---|---|
| `npm ci` | Exit 0; lockfile-dan təmiz install və WXT prepare | `npm-ci.log`, `npm-ci-result.json` |
| `npm run verify` | Exit 0; typecheck → lint/formatter → unit → Chrome build → bütün native browser script-ləri | `baseline-verify.log`, `baseline-verify-result.json`; 644.874 s |
| Verify daxilində `npm test` | **874 passed / 28 fayl**; 226.25 s Vitest müddəti | `baseline-verify.log` |
| `npm test`, `AVIS_CAPTURE_ROOT` mövcud olmayan audit qovluğuna yönəldilib | **831 passed / 27 fayl**, capture suite skip; exit 0 | `capture-free-tests.log`, `capture-free-tests-result.json`; 64.395 s wrapper müddəti |
| Native smoke | 3 real download və disk baytları, launch/stop/server confirmation, invalid sender və cancellation keçdi | `browser-report.json`; browserErrors/blocked boş |
| Native regressions | **119 ssenari**, 0 browser error | `browser-audit-regressions.json` |
| Native dashboard/popup | Pending save/start, failed save, poll recovery, controls, keyboard, responsive və contrast keçdi | `dashboard-audit/report.json` və beş PNG |
| `npm run build:firefox` | Exit 0; MV2 2.2.12, 12 fayl, 597.60 kB | `firefox-build.log`; native Firefox icrası deyil |
| `npm run audit:upstream -- .migration/source-review` | Exit 0; 8 upstream faylı, Git obyektləri və tree uyğun | `upstream-provenance.log`, `upstream-audit.json` |
| `npm audit --json` | Exit 0; registry 0 məlum zəiflik bildirdi | `dependency-audit.log`; audit bütün mümkün zəifliklərə zəmanət vermir |
| Semgrep `1.188.0`, `p/security-audit` və `p/typescript` | Exit 0; 292 yüklənən, 96 tətbiq edilən qayda, 28 target, 0 finding, 0 error | `sast.log`, `semgrep.json` |
| Gitleaks `8.30.1` cari tracked snapshot + ZIP daxilində scan | Exit 0; təxminən 18.95 MB, 0 finding | `gitleaks-current.log`, `gitleaks-current.json` |
| Gitleaks bütün Git ref tarixçəsi | **Exit 1**, 169 commit, 1 xəbərdarlıq; aşağıdakı triage false positive təsdiqlədi | `gitleaks-history.log`, `gitleaks-history.json`, `gitleaks-triage.json` |
| `python .../validate.py` | 133 fayl, 65 aktiv faylın tam oxunuşu, 30 ZIP CRC/SHA-256, 2 cari build match, 221 lock qeydi | `artifact-validation.json`; linklər üzrə ilkin nasazlıq da burada saxlanır |
| `python .../doc_links.py before` | Gözlənilən exit 1: 98 absolute workspace link, 0 pinned source link | `doc-links-before.log`, `historical-link-baseline.json` |
| Eyni yoxlama `.../doc_links.py after` | Exit 0: 0 workspace link, 94 düzgün pinned source link, 4 açıq lokal evidence yolu | `doc-links-after.log`, `doc-links-after.json` |
| GitHub repository, branch, rules və tarixi commit API-si | Düzgün origin, default `main`, push icazəsi, protected=false, branch qaydaları `[]`, tarixi commit mövcuddur | `github-repository.log`, `github-main.log`, `github-rules.log`, `github-historical-commit.log` |

SAST komandası: `uv run --python 3.13 --with semgrep==1.188.0 semgrep scan --config p/security-audit --config p/typescript --metrics off --disable-version-check --timeout 60 --json --output test-results/audit-2026-12-06/semgrep.json src scripts wxt.config.ts vitest.config.ts`. Bu nəticə CSS, HTML və bütün test fayllarının SAST coverage iddiası deyil; həmin hissələr ayrıca oxunuş və davranış testləri ilə yoxlandı.

Secret scan cari snapshot-da `dir ... --redact=100 --max-archive-depth=1 --max-decode-depth=5 --ignore-gitleaks-allow`, tarixçədə `git . --log-opts=--all --redact=100 --ignore-gitleaks-allow` ilə aparıldı; JSON report yolları yuxarıda göstərilib. Scanner-in lokal ZIP cəmi onun checksum faylı ilə, executable baytları ZIP daxilindəki executable ilə tutuşduruldu. Archive SHA-256: `d29144deff3a68aa93ced33dddf84b7fdc26070add4aa0f4513094c8332afc4e`.

Tarixi xəbərdarlıq `fa976a8616e8d6980595da2891c27c3e4a69a40d`, `tests/helpers/engine-harness.ts:100`, `generic-api-key` qaydasına aiddir. Faktiki kod `fakeToken` adlı mock export-dur; JWT-yə bənzər header/payload hissələri düzgün JSON belə deyil və test harness-ində istifadə edilir. İki ilkin triage probe-u placeholder-in kodlanmasını səhv fərz edib uğursuz oldu; yekun təsnifat faktiki export və decode nəticəsinə əsaslanır. Secret dəyəri hesabata köçürülməyib. Xəbərdarlıq gizlədilmədi, allowlist əlavə edilmədi və history rewrite aparılmadı.

## Tapıntı və düzəliş

| ID | Ciddilik | Kateqoriya | Fayl | Status |
|---|---|---|---|---|
| BUG-001 | Low | Sənədləşmə | `REPO-AUDIT.md:31–107` | Düzəldildi və əvvəl/sonra yoxlandı |

**Problem:** ilkin auditdə 98 Markdown hədəfi `C:/Users/Acer/Desktop/avis-extension/` yolu ilə saxlanmışdı. GitHub oxucusu mənbəyə keçə bilmir; bug-a aid tarixi sətir cari kodda başqa məna verə bilər.

**Təsir və reproduksiya:** ilkin commit-də `REPO-AUDIT.md` açılır və bir mənbə keçidinin hədəfi oxunur; məsələn popup istinadı köhnə Windows yoludur. `doc_links.py before` 98 belə keçid sayıb exit 1 verdi. Bu problem extension-un emal davranışına təsir etmir.

**Gözlənilən:** kod keçidi audit olunan dəqiq commit və sətrə aparmalı; Git-də olmayan lokal sübut açıq göstərilməlidir. **Faktiki ilkin nəticə:** 94 kod və 4 lokal evidence keçidi mütləq kompüter yoluna bağlı idi.

**Kök səbəb:** lokal audit cavabından repository sənədinə maşına bağlı linklərin köçürülməsi. **Düzəliş:** 94 kod istinadı GitHub-da `9283fd924e378e78e9a9f7c737af1ad4c8412b15` commit-inin `blob/...#L...` hədəfinə sabitləndi. Dörd lokal sübut yolu repository kökünə nəzərən copyable mətnə çevrildi və Git-ə daxil olmadığı yazıldı. Tarixi tapıntıların mətni və sətir nömrələri saxlanıldı.

**Doğrulama:** eyni yoxlama düzəlişdən sonra exit 0 verdi; 94 hədəfin hər faylı Git obyektində mövcuddur və sətir nömrəsi həmin fayl daxilindədir. Tarixi commit-in GitHub-da mövcudluğu API ilə təsdiqləndi. Bu aşağı təsirli sənəd düzəlişi üçün production test suite-inə süni unit test əlavə edilmədi; təkrarlana bilən lokal content yoxlaması əvvəl/sonra nəticələri ilə saxlandı. Runtime/test/config hash-ləri dəyişmədiyi üçün artıq keçmiş ağır test mərhələləri yalnız nəticəni təkrar almaq məqsədilə yenidən başladılmadı.

**Qalan risk:** dörd tarixi lokal artefakt GitHub-da yoxdur; yeni link onları uydurma ictimai fayla çevirmir. Kod istinadları üçün GitHub-a giriş tələb olunur. Bu auditin xam log/şəkilləri də lokal qalır; yekun nəticə və inventar repository-də saxlanır.

## UX, performans və dizayn borcu

Native Chromium `159.0.8154.6` ilə dashboard 320, 360, 768, 1440 px enlərdə ölçüldü; bütün hallarda `scrollWidth` viewport eninə bərabərdir. Dashboard-un 320/1440 px və popup-un 360 px şəkilləri ayrıca vizual yoxlandı: kəsilmiş mətn və üfüqi daşma görünmədi. Popup şəklində synthetic save xətası qəsdən göstərilir. Keyboard sırası input-lardan Save/Start-a keçir. Ölçülən minimum kiçik mətn kontrastı dashboard **4.5543:1**, popup **4.8437:1**-dir; bu, tam accessibility sertifikatı deyil.

50 ardıcıl native status sorğusu: **p50 18.386 ms, p95 43.375 ms, max 57.654 ms**, təxminən **46.77 sorğu/s**. Səhifə heap-i **3 349 920 → 3 385 672 bayt** (+35 752) oldu. Bu, boş lokal portal fixture-i və səhifə heap-i üçündür; engine/worker pik yaddaşı, çoxsaatlıq leak testi və canlı server latency-si deyil. Host-da başqa proseslər də işlədiyinə görə nəticə benchmark zəmanəti və SLO kimi verilməməlidir.

Böyük payload və stress sərhədləri 8 MiB JSON string, duplicate-key scanner, yalançı ZIP expansion ölçüsü, böyük XML, depth/node həddi və vaxt limiti sınaqları ilə yoxlandı. 250 MiB fayl və 100 000 task üçün tam miqyaslı endirmə/load testi aparılmadı. Test suite sayı və timeout-lar nəticə almaq üçün zəiflədilmədi.

**Low texniki borc:** `console.ts` 4 701 sətirdə transport, DOM discovery, signature/ZIP doğrulaması, domain qaydaları və hesabatı birləşdirir. Dəyişiklik review-u və lokal reasoning çətinləşir. Gələcəkdə pure validator-lar və transport kiçik modullara çıxarıla bilər; MAIN-world bundle, closure/config davranışı və ictimai report alias-ları qorunmalıdır. Bu auditdə reproduksiya olunan runtime nasazlığı olmadığı üçün riskli geniş refaktor edilmədi.

## Qalan məhdudiyyətlər və tətbiq

1. Native Firefox icrası və store signing/publishing yoxlanmayıb; yalnız Firefox build və callback/Promise API modeli keçib.
2. Canlı AVIS hesabı, real server authorization/rate limit, toolbar `activeTab` jesti və production şəbəkə gecikməsi yoxlanmayıb. Native test nüsxəsinin ayrıca host grant-ı bu sərhədi dəyişmir.
3. Lokal capture üçün 43 uyğunluq testi keçib; sonrakı server transitions synthetic modeldir. Çatışmayan manifest başqa sənəddən götürülməyib. Yeni capture toplama və canlı mutation aparılmayıb.
4. Sessiya continuity-si client yoxlamasıdır; eyni-origin səhifə komprometi, server TOCTOU və cross-tab server transaction üçün əlavə zəmanət yoxdur.
5. PDF magic/header yoxlaması, ilk dəstəklənən BDOC imzası və daxili digest yoxlaması tam sənəd/certificate validator deyil. Trust-chain, müddət, revocation və bütün əlavə imzalar yoxlanmır.
6. “Bütün uyğun bildirişlər” başlanğıcda görünən DOM sətirləridir; pagination/auto-scroll yoxdur. Məxfi və ya boş qoşmalar fail-closed nəticə verə bilər; bu mövcud müqavilədir.
7. Artıq endirilmiş fayl və qəbul edilmiş server mutation geri qaytarılmır. Worker restart-dan sonra təsdiq bərpası yoxdur; növbə xəta ilə dayana bilər.
8. SAST/secret/dependency skanlarının sıfır cari finding-i bütün mümkün zəifliklərin olmaması demək deyil. Tarixi bir scanner warning false positive kimi ayrıca saxlanır.
9. Assistive technology, bütün zoom/locale kombinasiyaları, engine pik yaddaşı və uzunmüddətli yük sınağı aparılmayıb. Mərkəzi tracing/telemetry və avtomatik CI gate yoxdur.

Changeset yalnız sənədləşmədir: `REPO-AUDIT.md` keçidləri, README-də yeni auditə keçid, bu hesabat və inventar. Runtime, tests, dependencies, konfiqurasiya, ZIP və SHA256SUMS dəyişmir. Yeni extension release, reload, DB migration və production deploy tələb olunmur. Geri qaytarma sənəd commit-inin adi revert-i ilə mümkündür; force push/history rewrite lazım deyil. Köhnə ZIP-lər tarixi artefaktdır, cari paketlər 2.2.12-dir.

## GitHub nəticəsi

Push hazırlığında origin və branch API ilə təsdiqləndi: `n4hkro/avis-extension`, `main`, upstream `origin/main`, remote SHA ilkin `ae290023...` ilə eyni, repository aktiv, push icazəsi var, `protected=false`, tətbiq edilən branch qaydaları `[]`. Bu yoxlamalar branch siyasətini dəyişmir.

Auditin əsas commit-i **`997366f1f4c226e8ee15c72c748600039462f1d0`** — `docs: verify repository audit and repair historical source links` — GitHub-a normal push ilə göndərildi. Force push, branch qaydası dəyişikliyi və tarixçənin yenidən yazılması aparılmadı.

| Nəşr yoxlaması | Faktiki nəticə və sübut |
|---|---|
| Son content/inventar yoxlaması | İlkin 133 fayldan 131-i bayt-bayt eynidir; yalnız README və ilkin audit dəyişib. İki yeni hesabatla 135 tracked fayl; inventarın 133 ilkin sətri və 24 lokal link yoxlandı. `final-content-validation.json` |
| Son secret scan | 135 fayllıq son snapshot, 19.02 MB, Gitleaks exit 0, 0 finding; `gitleaks-final.log` və `gitleaks-final.json` |
| Staged diff | Yalnız dörd Markdown faylı; `git diff --cached --check` keçdi; `precommit-staged-stat.txt` |
| Dry-run | `git push --dry-run origin main`, exit 0; `audit-push-dry-run.log` |
| Normal push | `git push origin main`, exit 0; 6 dekabr 2026, 00:50:37 +04:00; `audit-push.log` |
| Remote SHA | `git ls-remote --heads origin main`: `997366f1f4c226e8ee15c72c748600039462f1d0`; `audit-remote-confirm.log` |
| GitHub branch API | `gh api repos/n4hkro/avis-extension/branches/main --jq .commit.sha`: eyni tam SHA; 6 dekabr 2026, 00:50:39 +04:00; `audit-github-confirm.log` |

Bu nəşr qeydi təsdiqlənmiş əsas audit commit-indən sonra ayrıca sənədləşmə commit-i ilə əlavə olunur. Burada göstərilən SHA əsas audit commit-inə aiddir; qeydin öz son commit-i, onun push/API nəticələri və yekun təmiz iş ağacı lokal `test-results/audit-2026-12-06/publication.json` receipt-ində ayrıca qeydə alınır.

## Protokolun tamamlanma qeydi

- [x] İlkin vəziyyət və əvvəlki dəyişikliklər qeydə alındı; ilkin iş ağacı təmiz idi.
- [x] 133 tracked faylın hamısı inventarlaşdırıldı; aktiv kod/konfiqurasiya tam oxundu, ayrıca artefaktların metod və istisnaları yazıldı.
- [x] Arxitektura, state, auth, məxfilik, data-loss, retry, partial failure, UX və performans sərhədləri yoxlandı.
- [x] Yeni sənədləşmə problemi əvvəl/sonra texniki sübutla təsdiqləndi və düzəldildi.
- [x] Lint/format/typecheck, unit/integration/native Chrome, Firefox build, dependency/SAST/secret və release yoxlamaları icra edildi.
- [x] Bloklanmış, N/A və təsdiqlənməmiş hissələr uğurlu test kimi göstərilmədi.
- [x] Son diff, commit, normal push və GitHub SHA təsdiqi alındı; nəşr qeydi yuxarıdadır.
