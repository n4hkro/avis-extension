# Repository Audit Hesabatı — təkrar yoxlama, 5 dekabr 2026

Repository: `n4hkro/avis-extension`, lokal kök `C:\Users\Acer\Desktop\extension`.
Branch/upstream: `main` / `origin/main`.
Başlanğıc commit: `cb674b3eaddecce2b29f978ed9dadb91876a3f29`.
Buraxılış: **2.2.12**.
İcra qaydası: istifadəçinin `repository_deqiq_audit_ve_github_push.md` sənədinin inventar, təhlil, reproduksiya, düzəliş, yoxlama və normal push mərhələləri.
Mühit: Windows 10.0.26300, PowerShell 7.7.0, Node 26.13.1, npm 11.20.0, Python 3.15.2; Semgrep üçün ayrıca Python 3.13; Chromium 159.0.8154.6.

## Nəticə və əhatə

İki popup qüsuru və bir native test ölçmə yarışı təsdiqləndi və düzəldildi. Runtime dəyişikliyi iki disabled şərti və üç mətn rəngi ilə məhduddur. API, storage formatı, task engine və production icazələri dəyişməyib. Bu auditdə açıq, təsdiqlənmiş Blocker/Critical/High tapıntı yoxdur; bu, bütün mümkün qüsurların yoxluğu zəmanəti deyil.

Başlanğıcda **127 tracked fayl**, təmiz index və iş ağacı vardı; istifadəçiyə aid staged/unstaged/untracked dəyişiklik yox idi. **58 aktiv mənbə/test/skript faylının bütün 21 321 sətri** oxundu; yeddi əl ilə saxlanılan config də nəzərdən keçirildi. Bütün faylların statusu, ölçüsü, başlanğıc SHA-256-sı və modul müqavilələri [inventardadır](REPOSITORY-AUDIT-RECHECK-INVENTORY-2026-12-05.md). İki hesabat və iki ZIP əlavə edilir: yekunda 131 tracked fayl.

Generated lockfile struktur, registry/integrity və `npm ci` ilə; səkkiz immutable upstream fixture Git blob/tree və SHA-256 ilə; 28 köhnə ZIP CRC/hash/path/manifest ilə yoxlandı. Aktiv təlimatlar, arxitektura, migration qeydi və əvvəlki tam audit oxundu. Digər tarixi audit mətnləri struktur/link üzrə yoxlandı; köhnə nəticələr bu auditin nəticəsi kimi istifadə edilmədi. Vendor, binary və böyük original fixture-lər üçün sətir-sətr aktiv kod baxışı iddia edilmir.

Lokal sübut kökü: `test-results/repository-audit-recheck-2026-12-05/`. Aşağıdakı log adları bu qovluğa nisbidir. Bu qovluq ignored-dir; Git-də nəticələr və inventar saxlanılır. Özəl capture, token və sənəd məzmunu commit-ə daxil edilmir.

## İcra edilmiş yoxlamalar

| Yoxlama | Komanda / üsul | Nəticə | Lokal sübut |
|---|---|---|---|
| Başlanğıc qeydiyyat | status, branch, remote, diff, ls-files, SHA-256 | 127 fayl; təmiz index/worktree | initial-inventory.json, initial-working.patch, initial-index.patch, initial-untracked.txt |
| Təmiz quraşdırma | `npm ci` | Exit 0; 186 paket quraşdırıldı | npm-ci.log |
| Başlanğıc tam yoxlama | `npm run verify` | Exit 0; 871 test / 28 fayl; build və native suite keçdi | baseline-verify.log, baseline-verify-result.json |
| Popup red regression | `npm test -- tests/popup-parity.test.ts` | 3 yeni test fail, mövcud 32 pass | popup-before-fix.log |
| Native popup reproduksiyası | `node --experimental-strip-types scripts/browser-dashboard.ts`, düzəlişdən əvvəlki build | Input lock və kontrast assertion-ları fail | popup-native-before-fix.log/json |
| Hədəf və əlaqəli green tests | Popup, dashboard, background, portal-controller testləri | 58/58 pass | popup-after-fix.log |
| Native popup düzəlişi | Chrome rebuild və browser-dashboard | Pass; minimum kontrast 4.8437:1 | popup-native-after-fix.log/json |
| Yekun cəhd 1 | `npm run verify` | Yeni test helper-in formatına görə lint-də dayandı; hədəf Biome düzəlişi edildi | final-verify-attempt1.log, final-verify-attempt1-result.json |
| Yekun cəhd 2 | `npm run verify` | 874 test, Chrome build və smoke pass; slow-status assertion 2 != 1 | final-verify-attempt2.log, final-verify-attempt2-result.json |
| Test yarışının reproduksiyası | Köhnə skriptin izolə slow-status surəti; pending poll-dan sonra reload | Eyni 2 != 1, exit 1 | slow-status-reload-reproduction.log |
| Native ölçmə düzəlişi | `node --experimental-strip-types scripts/browser-audit-regressions.ts` | 119/119 pass; completed=2, peak=1 | native-regressions-after-harness-fix.log/json |
| **Yekun tam verify** | `npm run verify` | **Exit 0: strict TypeScript, Biome 60 fayl, 874 test / 28 fayl, Chrome build, native smoke, 119 ssenari və dashboard/popup** | final-verify.log, final-verify-result.json, final-browser-*.json, final-dashboard-report.json |
| Capture-siz suite | Mövcud olmayan `AVIS_CAPTURE_ROOT` ilə `npm test` | **831 pass / 27 fayl; lokal capture suite-i ötürülüb** | capture-free-tests.log |
| Firefox build | `npm run build:firefox` | Exit 0; MV2 production çıxışı | final-firefox-build.log |
| Upstream provenance | `npm run audit:upstream -- .migration/source-review`; provenance tests | Səkkiz blob və bütöv pinned tree uyğun | upstream-audit.log/json; data-provenance-validation.json |
| Dependency audit | `npm audit --json` | 0 məlum advisory; 221 dependency qeydi | npm-audit.json |
| SAST | Semgrep 1.188.0, p/security-audit + p/typescript, metrics off | 96 qayda / 28 target, 0 tapıntı; bir timeout aşağıdakı scan ilə bağlandı | semgrep-final.json/log |
| SAST tamamlanması | Eyni config, `--timeout 60`; console.ts və dəyişən browser-audit-regressions.ts | 89 tətbiq edilən qayda / 2 target; 0 tapıntı, **0 scanner error** | semgrep-followup.json/log |
| Başlanğıc secret scan | Gitleaks 8.30.1; tracked snapshot, ZIP depth 1, decode depth 5, redact 100 | 127 fayl və ZIP-lərdə 0 tapıntı | gitleaks-baseline.json/log |
| Git history secret scan | `gitleaks git . --log-opts=--all --redact=100 --ignore-gitleaks-allow` | 165 commit; 1 sintetik fixture nəticəsi, exit 1; triage aşağıdadır | gitleaks-history.json/log, gitleaks-history-triage.json |
| Köhnə release-lər | SHA-256, CRC, ZIP path/manifest | 28/28 uyğun və dəyişməz | historical-archive-validation.json |
| Yeni release-lər | Sabit ZIP metadata-sı, manifest və build-bayt müqayisəsi | Hər paketdə 12 production faylı | release-validation.json |

Yekun tam verify **5 dekabr 2026, 19:44:48–19:49:11 UTC** intervalında exit 0 ilə tamamlandı. Stage edilmiş məzmunun scan-i, diff və push qəbzi aşağıdakı yekun bölmədə qeydə alınıb. Uğursuz cəhdlər silinmir və pass kimi təqdim edilmir.

Semgrep-in default limitində `javascript.browser.security.raw-html-concat.raw-html-concat` qaydası `src/entrypoints/console.ts` üzərində timeout verdi. Exit 0/0 finding kifayət sayılmadı; 60 saniyəlik hədəf scan bu boşluğu bağladı. Scanner parsed-lines göstəricisi test coverage faizi deyil.

Tarixi Gitleaks nəticəsi `fa976a8616e8d6980595da2891c27c3e4a69a40d` commit-ində `tests/helpers/engine-harness.ts:100` sətrindəki `fakeToken` test nümunəsidir. Tarixi məzmun oxunaraq sintetik olduğu yoxlanıldı; dəyər hesabata çıxarılmadı. Real credential təsdiqlənmədiyindən rotation və history rewrite aparılmadı; exit 1 gizlədilmir. Gitleaks binary-si lokal checksum siyahısına uyğun arxivdəki binary ilə tutuşduruldu (`scanner-tool-verification.json`).

## Tapıntıların xülasəsi

| ID | Ciddilik | Kateqoriya | Fayl | Status |
|---|---|---|---|---|
| BUG-001 | Low | UX / async state | src/entrypoints/popup/main.ts:55–56 | Düzəldilib; unit və native regression |
| BUG-002 | Low | UX / kontrast | src/entrypoints/popup/style.css:13,24,35 | Düzəldilib; native ölçmə və vizual baxış |
| BUG-003 | Low | Build/CI / test etibarlılığı | scripts/browser-audit-regressions.ts:1987 ətrafı | Düzəldilib; reproduksiya və native regression |

### BUG-001 — pending popup start zamanı ayarlar açıq qalırdı

- **Problem / kök səbəb:** `renderControls` input-ların disabled şərtində `settingsLoaded`-u yoxlayır, start zamanı `busy`-ni nəzərə almırdı. `maxTasks` üçün ayrıca assignment də eyni boşluğa malik idi.
- **Təsir:** storage/launch cavabı gecikəndə istifadəçi artıq göndərilmiş snapshot-dan fərqli parametrləri ekranda seçə bilirdi; run-un görünən ayarlarla səhv anlaşılması mümkün idi. İkinci mutation və faktiki məlumat itkisi təsdiqlənməyib.
- **Reproduksiya:** allTasks=false, maxTasks=3 ilə popup aç; portal/start cavabını gate-də saxla; Start-a bas; status poll-u keçir; yeddi input-u yoxla. allTasks=true və start-error variantlarını da təkrarla.
- **Gözlənilən:** cavab gələnədək bütün parametrlər bağlı; cavabdan sonra normal rejimdə açıq, allTasks rejimində yalnız maxTasks bağlı; uğursuzluqdan sonra parametrləri düzəltmək mümkün.
- **Faktiki / sübut:** üç yeni unit test əvvəl fail etdi. Native sınaqda normal rejimdə yeddi input da açıq idi; allTasks rejimində yalnız maxTasks bağlı idi.
- **Düzəliş:** iki disabled ifadəsinə `busy` əlavə edildi. Payload, storage və Stop şərti dəyişmədi. Dashboard ilə eyni davranış seçildi; ayrıca draft-settings modeli bu düzəliş üçün zəruri deyil.
- **Doğrulama:** üç regression, əlaqəli 58 test, native pending gate, engine config-ə limitin 3/0 ötürülməsi və failure recovery pass. Unit uğurlu axında Stop-un açıq qalmasını yoxlayır.
- **Qalan risk:** popup-un bağlanması işləyən portal emalını geri çevirmir; bu patch server mutation-u üçün rollback əlavə etmir.

### BUG-002 — popup kiçik mətnlərinin kontrastı aşağı idi

- **Problem / kök səbəb:** 10–12 px mətnlər üçün açıq boz rənglər `#f4f6fa` fonunda layihənin 4.5:1 həddinə çatmırdı.
- **Təsir:** başlıq altlığı, hint və footnote oxunmasını çətinləşdirirdi; permission/məlumat sərhədinə təsir yoxdur.
- **Reproduksiya:** real Chromium popup-da computed foreground/background rənglərini götür və luminance nisbətini ölç.
- **Gözlənilən:** yoxlanılan aktiv kiçik mətnlərdə ən azı 4.5:1 və mövcud layout-un qorunması.
- **Faktiki / sübut:** header/hint **4.3016:1**, footnote **3.4468:1**; native assertion fail etdi.
- **Düzəliş:** üç selector-un rəngi `#606d82` oldu; mətn, ölçü, font və spacing dəyişmədi. Redizayn alternativinə ehtiyac olmadı.
- **Doğrulama:** yeni minimum **4.8437:1**; 360 px popup screenshot-ı baxıldı, mətn/düymələr kəsilmir. Dashboard minimumu **4.5543:1** qaldı.
- **Qalan risk:** bu tam accessibility sertifikasiyası deyil; bütün ekran oxuyucu/OS high-contrast halları ölçülməyib. Disabled düymələrin opacity-si ölçmənin hədəfi deyil.

### BUG-003 — native status testi iki panel lifecycle-ını birlikdə sayırdı

- **Problem / kök səbəb:** worker-in qlobal sayğacı işə salındıqdan sonra panel reload edilirdi. Köhnə panelin pending sorğusu yeni panelin ilk poll-u ilə üst-üstə düşə və yanlış paralellik nəticəsi yarada bilərdi.
- **Təsir:** düzgün runtime üçün qeyri-sabit verify failure və yanlış production diaqnozu. Dashboard runtime kodu dəyişdirilməyib.
- **Reproduksiya:** köhnə skriptin izolə slow-status ssenarisində instrumentation-dan sonra active=1 olmasını gözlə, sonra reload et. Çıxış: oldPanelRequestPendingAtReload=true, peakStatusRequests=2; köhnə peak===1 assertion-u fail edir.
- **Gözlənilən:** bir mounted paneldə 1800 ms gecikmiş poll-lar ardıcıl qalır, peak=1, polling davam edir, Stop əlçatandır.
- **Faktiki / sübut:** tam verify-də 2 != 1; izolə reproduksiyada eyni nəticə. Sayğac mənbə kodunda lifecycle-ları fərqləndirmir.
- **Düzəliş:** ölçmə zamanı reload çıxarıldı; completed sayğacı və ən azı iki tamamlanmış poll şərti əlavə edildi. Peak=1 assertion-u saxlanılıb. Təsadüfi pass almaq üçün sadəcə retry və ya həddin 2-yə qaldırılması edilmədi.
- **Doğrulama:** 119 native ssenari keçdi; completed=2, peak=1, stopUsable=true, outcome=stopped.
- **Qalan risk:** bu test bir panelin polling-ini ölçür; müstəqil panellərin sorğuları üçün qlobal deduplication müqaviləsi yoxdur.

## Arxitektura və təhlükəsizlik

**Modul sərhədləri.** UI → strict message schema → background/controller → document-bound engine və download tracker istiqaməti aydındır. Domain qaydaları engine-dədir. `console.ts` 4701 sətirdə DOM, HTTP, ZIP/XML, crypto və workflow məsuliyyətlərini birləşdirir; badge ilə discovery təkrarı texniki borcdur. Gələcək alternativ saf parser/validator modullarıdır; native injection/standalone müqaviləsi qorunmalıdır. Hazırkı iki kiçik runtime qüsuru geniş refactor tələb etmir.

**State, concurrency, retry.** Eyni tabda start kilidi, document ID bağlaması, status request sıra nəzarəti və bir aktiv poll var. Ticket tab/document sahibinə bağlıdır; completion native event/search ilə təsdiqlənir. Uyğun transient GET bir dəfə təkrarlanır; task/session/manifest təzədən yoxlanır. PUT/POST avtomatik retry edilmir. Stop yeni əməliyyatı bloklayır, artıq qəbul edilmiş mutation-u geri çevirmir. Accepted/unconfirmed nəticəsi ayrıca saxlanır. Mövcud testlər navigation, concurrent start/read, cancellation, timeout və partial failure yollarını yoxlayır.

**Auth və tenant sərhədi.** Öz extension ID-si/exact panel yolu; download üçün əsas frame, AVIS origin-i, tab/document və blob/basename sxemi yoxlanır. Saxta URL/subframe/sender/ID mənfi testlərlə rədd edilir. Session identity davamlılığı əlavə müdafiədir; JWT kriptoqrafik təsdiqi, obyekt/tenant icazəsi və rate limiting AVIS backend-in məsuliyyətidir. DOM/status/action/manifest kimlik müqayisəsi backend authorization-u əvəz etmir. Canlı backend pentest aparılmayıb.

**Injection və məxfilik.** Məhsulda SQL, shell subprocess, server deserialization və arbitrary URL proxy yoxdur. API yolları sabit origin və encoded ID-dən qurulur, redirect rədd edilir. UI React/textContent istifadə edir. ZIP path/alias, XML identity/resource və JSON duplicate/encoding sərhədləri testlərlə örtülür. Node VM/subprocess və sərbəst HTML lokal test/provenance vasitələridir. Token/device dəyərləri report-a yazılmır, lakin task/sənəd ID-si, başlıq və fayl adı lokal run report/log-da ola bilər; paylaşılacaq hesabatdan şəxsi məlumatlar təmizlənməlidir.

**Müşahidə və uyğunluq.** Strict settings/protocol sxemi, error propagation və dörd task növünün exact route/action müqaviləsi yoxlanılıb. Correlation ID və mərhələli run summary lokal diaqnostika verir; production telemetriya/SLO sistemi yoxdur. ISO tarix və Azərbaycan dili mətnləri bu patch-də dəyişmir. Non-finite/empty/boundary settings, Unicode ad, malformed UTF-8 və duplicate key testləri mövcuddur. Scanner və TypeScript nəticələri riskli yollar üzrə davranış testlərini əvəz etmir.

**Tətbiq olunmayan qatlar.** Backend/DB/schema migration, SQL query plan, server queue/cache, Docker və repository CI workflow-u yoxdur; bunlar üçün pass nəticəsi iddia edilmir. Faktiki qatlar timer/poll, in-page ardıcıl queue, local storage və native filesystem download-dur. Son status yoxlaması ilə server mutation-u atomik transaction deyil; client bütün server yarışlarını aradan qaldıra bilməz.

## Performans və UI sərhədi

Native panel testi 50 ardıcıl status mesajının p50/p95/max/throughput və GC-dən sonra page JS heap dəyişməsini ölçür. Başlanğıc p50 **6.288 ms**, p95 **9.268 ms**, max **9.983 ms**, throughput **150.34 mesaj/s**, heap **3341696 → 3379112 bayt** idi. Yekunda p50 **5.268 ms**, p95 **8.433 ms**, max **8.748 ms**, throughput **182.96 mesaj/s**, heap **3341924 → 3374128 bayt** oldu. Native browser error və gözlənilməz request siyahıları boşdur. Boş lokal portal fixture-i istifadə olunur; bunlar canlı AVIS latency-si, engine/worker peak heap və production SLO deyil. Performans yaxşılaşması iddia edilmir.

Dashboard 320/360/768/1440 px horizontal overflow, klaviatura ilə input/action-a keçid, error recovery və kontrast baxımından yoxlanılır. Popup 360 px screenshot-ı ayrıca vizual baxışdan keçib. Böyük UTF-8/JSON, 8 MiB string, 2 MiB-dən böyük metadata və yalan ZIP expansion ölçüləri üzrə testlər var. 250 MiB file / 100 MiB expanded ZIP / 32 MiB JSON sərhəd assertion-ları mövcuddur; bütün maksimum payload-larda uzunmüddətli load/soak testi aparılmayıb. Təkrar metadata/status sorğuları məqsədli təhlükəsizlik xərcidir; böyük DOM queue-da real server throughput-u ayrıca ölçülməlidir.

## Buraxılış, deployment və rollback

- Package, lock root və WXT versiyası 2.2.12-dir; dependency versiyaları və storage/protocol schema dəyişməyib.
- Chrome MV3 paketi: `releases/avis-assistant-2.2.12-chrome-mv3.zip`; SHA-256 `a0be69580ff43b3e78b2490e612462dabec3ed257aa97bd12a20dabd424c062f`.
- Firefox MV2 paketi: `releases/avis-assistant-2.2.12-firefox-mv2.zip`; SHA-256 `f648cf8ff9d4e8a98b10bdf7ad00835d87cd3a8fc273a5e9699dd8eef76a233b`.
- Hər paketdə 12 build faylı; yalnız activeTab/scripting/storage/downloads icazələri var. Test host grant, test instrumentation, source map və özəl capture daxil deyil. Köhnə 28 ZIP dəyişməyib; yeni checksum-lar mövcud siyahıya əlavə edilib.
- Update qaydası README-dədir: yeni paketi aç, extension-u reload et, portalı yenilə. İstifadəçinin açıq brauzeri və production hesabı dəyişdirilməyib; store publish/deploy edilməyib.
- Rollback: run-u təhlükəsiz dayandır, əvvəlki yoxlanmış 2.2.11 paketini yüklə/reload et, portalı yenilə. Migration yoxdur. Serverin qəbul etdiyi read əməliyyatı paket rollback-i ilə geri çevrilmir; köhnə popup UX qüsurları geri qayıdar.

## Qalan risklər və məhdudiyyətlər

1. Canlı AVIS, real auth/tenant/rate-limit müqaviləsi yoxlanmayıb. Fixture və lokal replay-lərin gələcək server cavabına zəmanəti yoxdur.
2. Firefox standart yollar, PATH və Playwright cache-də tapılmadı. Build və MV2 Promise API modeli keçib; native Firefox E2E və mağaza imzası yoxdur.
3. BDOC ilk dəstəklənən signature XML üzrə digest/RSA uyğunluğunu yoxlayır. Sertifikat trust chain, expiry/revocation və bütün əlavə imzalar təsdiqlənmir. PDF magic header səviyyəsindədir; digər binary-lər unverified ola bilər.
4. Worker restart in-memory ticket-i itirə bilər; completion bilinməsə read-ə keçmədən fail-closed dayanır. Persistent resumable queue yoxdur.
5. Accepted/unconfirmed mutation avtomatik təkrarlanmır; serverdə atomik transaction/rollback təminatı bu repo daxilində yoxdur.
6. Limitsiz seçim yalnız başlanğıcda görünən DOM sətirləridir; pagination/auto-scroll yoxdur. Unknown/hidden/ambiguous/busy hallar konservativ işlənir.
7. Lokal capture olmadıqda 43 replay halı işləmir; 831 müstəqil test ayrıca keçib. Sonrakı server təsdiqləri test modelidir. Tarixi sənədlərdəki bütün köhnə müşahidələr yenidən yaradılmayıb.
8. Code coverage faizi, bütün assistive-tech variantları və production soak testi çıxarılmayıb. Dependency/SAST/secret scan gələcək advisory və sıfır-gün qüsurlar üçün zəmanət deyil.

## GitHub nəticəsi

Remote `https://github.com/n4hkro/avis-extension.git`; push yalnız `origin/main`-ə edildi. `orkhust/avis` ayrıca source remote-dur və ona push edilmədi. GitHub API müşahidəsi: default branch main, push permission true, protected=false, tətbiq edilən rules siyahısı boş. Mövcud Git identikliyi saxlanıldı. Force push, history rewrite və production deploy edilmədi.

Kod/paket/audit commit-i: **`c996bf92d0bed05516d1a79df3f656548315c116`** — `Fix popup controls and contrast; audit release 2.2.12`.
17 fayl dəyişdi: iki runtime faylı, iki native skript, iki unit test/helper, üç versiya config-i, üç README, checksum siyahısı, iki hesabat və iki yeni ZIP.
Üç yeni popup unit halı, native pending-start/contrast yoxlamaları və slow-status lifecycle regression-u mövcuddur.

| Yekun əməliyyat | Təsdiqlənmiş nəticə | Lokal sübut |
|---|---|---|
| Staged snapshot secret scan | 131 fayl / 30 ZIP, təxminən 18.90 MB; Gitleaks exit 0, 0 tapıntı | gitleaks-staged.json/log, gitleaks-staged-exit.txt |
| Diff/index | 17 nəzərdə tutulan fayl; unstaged dəyişiklik yoxdur; diff --check pass | precommit-validation.json, implementation-commit.log |
| Sənəd linkləri | 86 lokal link, 0 çatışmayan hədəf | documentation-link-check-final.json |
| Release/lock son tutuşdurması | İki yeni ZIP son build-lə eynidir; 30 checksum uyğun; 28 köhnə ZIP və bütün dependency versiyaları dəyişməyib | precommit-validation.json, release-validation.json |
| Dry-run | `git push --dry-run origin main`, exit 0 | push-dry-run.log |
| Normal push | `git push origin main`, exit 0; cb674b3 → c996bf9 | push-implementation.log |
| Remote/GitHub təsdiqi | `git ls-remote --heads origin main` və `gh api repos/n4hkro/avis-extension/commits/main --jq .sha` eyni c996bf92… hash-i qaytardı | push-implementation-receipt.json |
| Təsdiq vaxtı | 5 dekabr 2026, **19:51:11 UTC**; push-dan sonra iş ağacı təmiz | push-implementation-receipt.json |

Bu qəbz ayrıca sənədləşmə commit-i ilə saxlanılır; yuxarıdakı hash yoxlanmış kod/paket commit-inə aiddir. Öz hash-ini sənədin daxilinə yazmaq əvəzinə son sənədləşmə commit-i və onun remote təsdiqi `push-final-receipt.json` lokal qəbzində və yekun istifadəçi cavabında verilir. Bu əlavə yalnız hesabat mətnini dəyişir; runtime/test/build çıxışı dəyişmir. Sənədləşmə əlavəsi ayrıca diff və secret yoxlamasından keçirilir.

## Son yoxlama siyahısı

- [x] Repository kökü və başlanğıc vəziyyəti qeydə alındı.
- [x] Başlanğıcda istifadəçi dəyişikliyi olmadığı təsdiqləndi; unrelated fayl dəyişdirilmədi.
- [x] Bütün tracked fayllar inventarlaşdırıldı; generated/vendor/binary/fixture sərhədləri izah edildi.
- [x] Bütün aktiv mənbə, test və skript sətrləri, riskli kod yolları oxundu.
- [x] Arxitektura və dizayn qərarları, alternativlər və uyğunluq təsiri qeyd edildi.
- [x] Təhlükəsizlik, auth, məlumat və məxfilik sərhədləri yoxlandı.
- [x] Performans və müşahidə ediləbilənlik ölçüldü; tətbiq olunmayan qatlar ayrıldı.
- [x] Hər tapıntı real failure, ölçmə və ya texniki sübutla təsdiqləndi.
- [x] Hər düzəliş üçün regression mövcuddur; red/green nəticələr saxlanıldı.
- [x] Yekun lint, type-check, build və uyğun unit/native testlər keçdi.
- [x] Dependency, SAST, staged secret və Git history scan nəticələri tamamlandı və triage edildi.
- [x] Diff, commit, remote və branch yoxlandı; dry-run keçdi.
- [x] Normal GitHub push-u iki müstəqil SHA yoxlaması ilə təsdiqləndi.
- [x] Qalan risklər, test məhdudiyyətləri və deployment/migration/rollback təsiri yazıldı.
