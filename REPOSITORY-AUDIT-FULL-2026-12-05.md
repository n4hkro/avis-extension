# Repository audit hesabatı — 5 dekabr 2026, 2.2.11

Bu audit `repository_deqiq_audit_ve_github_push.md` protokolunun icrasıdır. Əvvəlki auditlərin iddiaları yeni sübut kimi qəbul edilməyib: başlanğıc vəziyyəti ayrıca qeydə alınıb, aktiv mənbə/test/skriptlər sətirbəsətir oxunub, baza yoxlaması işlədilib, yeni problemlər əvvəl uğursuz testlə göstərilib.

## Başlanğıc və əhatə

| Sahə | Qeyd |
|---|---|
| Repository | `C:\Users\Acer\Desktop\extension` |
| Tarix / zona | 2026-12-05, Asia/Baku (UTC+04:00) |
| Branch / izlənən branch | `main` / `origin/main` |
| Başlanğıc commit | `9f0fa6af4076d356f84362514aacaef663f74c44` |
| Origin | `https://github.com/n4hkro/avis-extension.git` |
| Upstream | `https://github.com/orkhust/avis.git` |
| İlkin iş ağacı | Staged, unstaged və untracked dəyişiklik yox idi; istifadəçi dəyişiklikləri silinməyib |
| Mühit | Windows 10.0.26300, PowerShell 7.7, Node 26.13.1, npm 11.20.0, Python 3.15.2, Git 2.56.0 |
| Brauzer | Playwright vasitəsilə Chromium 159.0.8154.6; izolə edilmiş profillər |
| Texnologiya | TypeScript strict, WXT, React, Zod; npm lockfile |
| İlkin inventar | 122 tracked fayl: 22 src, 32 test/helper, 3 skript, 9 konfiqurasiya/kiçik metadata, 20 sənəd, 9 upstream fixture, 1 lockfile, 26 release ZIP |
| Lokal sübut kökü | `test-results/repository-audit-full-2026-12-05/` — aşağıda `E/` kimi göstərilir; Git tərəfindən ignore edilir |

Hər ilkin fayl üçün yol, ölçü, sətir sayı və SHA-256 `E/initial-inventory.json` daxilindədir. Başlanğıc diff/index/untracked qeydləri boşdur. Oxuma diapazonları `E/review-progress.json` daxilindədir. Tam fayl siyahısı, modul giriş/çıxışları və yoxlama üsulu [inventarda](REPOSITORY-AUDIT-INVENTORY-2026-12-05.md) verilir.

İlkin aktiv `src/`, `tests/` (arxiv fixture-ləri xaric) və `scripts/` kodunun bütün sətirləri oxunub. Upstream fixture-ləri böyük dəyişməz tarixi mənbə kimi ayrıca hash/blob/tree və davranış müqayisəsi ilə yoxlanıb; onların hər sətrinin yeni manual auditi iddia edilmir. Lockfile maşınla parse, registry mənşəyi, `npm ci` və dependency audit ilə yoxlanıb. ZIP-lər mətn mənbə kimi sayılmayıb: CRC, SHA-256, giriş yolları və manifestlər yoxlanıb. Tarixi sənədlərin strukturu, məhdudiyyətləri və keçidləri cari kod/testlərlə tutuşdurulub; əvvəlki capture araşdırmasının bütün vendor mənbələri yenidən audit edilmiş sayılmır.

## Tapıntıların xülasəsi

Bu auditdə üç yeni problem təsdiqlənib və düzəldilib. Yeni təsdiqlənmiş Critical/High problem yoxdur; bu, bütün mümkün zəifliklərin yoxluğu zəmanəti deyil.

| ID | Ciddilik | Kateqoriya | Əsas fayl | Nəticə |
|---|---|---|---|---|
| BUG-001 | Medium | UX / state race | `src/entrypoints/dashboard/App.tsx:193` | Save/Start zamanı bütün ayarlar kilidlənir |
| BUG-002 | Low | UX / xəta state-i | `src/entrypoints/dashboard/App.tsx:41` | Poll xətası ayrıca saxlanır və bərpada silinir |
| BUG-003 | Medium | UX / əlçatanlıq | `src/entrypoints/dashboard/style.css:9` | Ölçülən kiçik mətnlərin kontrastı ən azı 4.5:1 |

### BUG-001 — gecikmiş cavab zamanı dəyişdirilən ayarlar

- **Problem / kök səbəb:** `busy` düymələri bağlasa da ayar input-larına tətbiq edilmirdi. Save gözləyərkən yeni giriş etmək mümkün idi; əvvəlki sorğunun cavabı `setSettings(saved)` vasitəsilə daha yeni girişi əvəz edirdi. Start zamanı isə ekrandakı dəyişmiş ayarlarla göndərilmiş snapshot fərqlənə bilirdi.
- **Təsir:** yavaş storage/start cavabında istifadəçi yeni limit, fasilə və task seçiminin saxlandığını və ya işləndiyini düşünə bilərdi. Server məlumat itkisi və auth bypass təsdiqlənməyib.
- **Reproduksiya:** dashboard açılır, `settings/save` və ya `portal/start` Promise-i saxlanılır, müvafiq düymə basılır; yeddi input-un disabled vəziyyəti ölçülür.
- **Gözlənilən:** göndərilmiş ayarlar üzrə cavab gələnədək input-lar bağlı, cavabdan sonra yenidən açıq olmalıdır.
- **Əvvəl:** hər iki parametrli regression testi uğursuz idi; `disabledWhilePending=false`.
- **Düzəliş:** `controlsDisabled = !settingsLoaded || busy`; task fieldset, allTasks, maxTasks və interval həmin qapıdan istifadə edir. MaxTasks üçün allTasks şərti də saxlanır. Safe stop ayrıca idarə olunur.
- **Doğrulama:** `tests/dashboard-regressions.test.tsx:254` iki halı yoxlayır; native `browser-dashboard.ts` real worker storage cavabını saxlayıb hər iki axında yeddi bağlı input-u təsdiqləyir. Uğursuz saxlama sonrası input-ların açılması da native yoxlanıb.
- **Qalan risk:** fərqli açıq panellərin eyni settings açarına yazması mövcud last-writer-wins modelidir. Bu düzəliş panellərarası transaction əlavə etmir.

### BUG-002 — bərpa olunmuş əlaqənin köhnə xətası və itən action xətası

- **Problem / kök səbəb:** poll və istifadəçi əməliyyatı eyni `notice` state-inə yazırdı; uğurlu poll köhnə poll xətasını silmirdi.
- **Reproduksiya:** əvvəl uğursuz save, sonra uğursuz `portal/status`, sonra uğurlu status; ayrıca yalnız status failure/recovery halı.
- **Gözlənilən:** bərpa olunmuş status xətası silinməli, ayrıca save/validation xətası qalmalıdır.
- **Əvvəl:** status xətası qalırdı və əvvəlki save xətasını örtürdü. Hər iki yeni test uğursuz idi.
- **Təsir:** istifadəçi bərpa olunmuş əlaqəni hələ xətalı görə və ayarların saxlanmaması barədə xəbərdarlığı itirə bilərdi.
- **Düzəliş:** `statusError` ayrılıb; yalnız ən yeni uğurlu poll onu silir. Poll xətası `role="alert"`, action notice isə mövcud `role="status"` ilə göstərilir. Köhnə cavabların invalidation qaydası saxlanır.
- **Doğrulama:** iki unit regression; native testdə status mesajının rəddi modellənir, hazır olma düyməsi bağlanır, bərpada açılır və müstəqil save xətası qalır.
- **Qalan risk:** extension worker/context itkisinin bütün brauzerə xas variantları ayrıca bərpa protokolu ilə modellənməyib; polling mövcud intervaldan istifadə edir.

### BUG-003 — kiçik mətnlərdə zəif kontrast

- **Problem / kök səbəb:** muted, eyebrow, step, suffix/help, status, safety və footer rəngləri faktiki açıq fonlarda zəif kontrast verirdi.
- **Reproduksiya:** production bundle Chromium-da açılır; görünən elementlərin computed foreground/background rənglərindən sRGB luminance nisbəti hesablanır. Şəffaf olmayan fonlar tələb olunur; disabled düymələr bu ölçüyə daxil edilmir.
- **Gözlənilən:** seçilmiş kiçik mətnlər üçün ən azı 4.5:1 kontrast.
- **Əvvəl:** step **1.98:1**, footer **2.39:1**, help/suffix **3.10:1**, eyebrow **3.36–3.66:1**, target URL **4.05:1**, status **3.66:1**, safety **3.96:1**. Native test həmin səbəblə exit 1 verib.
- **Təsir:** xüsusilə zəif görən istifadəçilər təlimat/status/yardım mətnlərini çətin oxuya bilərdi.
- **Düzəliş:** səkkiz rəng deklarasiyası tündləşdirilib; geometriya, font ölçüsü və ekran axını dəyişməyib.
- **Doğrulama:** bütün 14 ölçüdə minimum **4.5543:1**. 320/360/768/1440 px-də horizontal overflow yoxdur; doqquz ardıcıl klaviatura dayanacağı ayarlar, Save və Start-a çatır. 360 və 1440 px render-lər vizual baxışdan keçirilib.
- **Qalan risk:** bu, bütün UI-nin tam accessibility sertifikasiyası deyil; screen reader, OS high-contrast və bütün state/background kombinasiyaları üzrə ayrıca assistive-technology sınağı aparılmayıb.

## Reproduksiya və test nəticələri

| Yoxlama | Komanda / giriş | Faktiki nəticə | Sübut |
|---|---|---|---|
| Təmiz dependency quraşdırması | `npm ci` | Keçdi; lockfile əsasında, dependency versiyası dəyişdirilmədi | `E/npm-ci.log` |
| Baza zənciri | `npm run verify` — 2.2.10 | Keçdi: 28 fayl / 867 test, native smoke + 119 ssenari | `E/baseline-verify.log` |
| BUG-001/002 əvvəl | `npm test -- tests/dashboard-regressions.test.tsx` | 9 keçdi, 4 yeni regression uğursuz | `E/dashboard-before-fix.log` |
| BUG-001/002 sonra | Eyni komanda | 13/13 keçdi | `E/dashboard-after-fix.log` |
| Əlaqəli backend/popup | `npm test -- tests/popup-parity.test.ts tests/portal-controller.test.ts tests/background.test.ts` | 42 test keçdi | `E/panel-related-tests.log` |
| BUG-003 əvvəl | `node --experimental-strip-types scripts/browser-dashboard.ts` | State yoxlamaları keçdi; kontrast assert-i uğursuz | `E/dashboard-native-before-contrast.log`, `.json` |
| BUG-003 sonra | Eyni komanda, yenidən build | Keçdi | `E/dashboard-native-after-contrast.log`, `.json` |
| Əlaqəli UI dəsti | `npm test -- tests/dashboard-regressions.test.tsx tests/popup-parity.test.ts` | 45 test keçdi | `E/dashboard-related-final.log` |
| İlk yekun gate | `npm run verify` | Typecheck keçdi, Biome yeni `setStatusError` sətrinin formatında dayandı; yalnız həmin fayl formatlandı | `E/verify-format-failure.log` |
| Son tam zəncir | `npm run verify` | **Keçdi: strict TypeScript; Biome 60 fayl; 28 faylda 871 test; Chrome build; smoke; 119 native ssenari; yeni dashboard yoxlamaları** | `E/final-verify.log`, `E/final-verify-exit.txt` = 0 |
| Şəxsi evidence olmadan | `AVIS_CAPTURE_ROOT` mövcud olmayan lokal qovluğa yönəldilib, `npm test` | **828 test keçdi; 27 suite keçdi, yalnız capture suite-i ötürüldü** | `E/without-private-capture.log` |
| Firefox | `npm run build:firefox` | MV2 build keçdi, 12 fayl; native Firefox işə salınmayıb | `E/final-firefox-build.log` |
| Upstream provenance | `npm run audit:upstream -- .migration/source-review` | 8 original fayl, hash/blob/tree uyğun; runtime parity tələb edilmir | `E/upstream-audit.log`, `test-results/upstream-audit.json` |
| Dependency audit | `npm audit --json` | 0 məlum advisory | `E/npm-audit.json` |
| SAST | Semgrep 1.188.0: `p/security-audit` + `p/typescript`, metrics off, `--no-git-ignore`, `src scripts wxt.config.ts vitest.config.ts` | 96 tətbiq edilən qayda, 28 fayl, 0 finding; parsed lines ~100% test coverage demək deyil | `E/semgrep-final.json`, `.log` |
| Secret — tarixçə | Gitleaks 8.30.1 `git . --log-opts=--all --redact=100 --ignore-gitleaks-allow` | 163 commit; 1 sintetik fixture tapıntısı, scanner exit 1; aşağıda triage | `E/gitleaks-history.json`, `E/gitleaks-triage.json` |
| Secret — ilkin tracked snapshot | Gitleaks `dir`, archive depth 1, decode depth 5, redacted | 122 tracked fayl və 26 ZIP; 0 finding | `E/gitleaks-working-tree.json`, `.log` |
| Release | Yalnız `.output/chrome-mv3` və `.output/firefox-mv2` fayllarından deterministik ZIP; CRC/hash/manifest/byte comparison | 2 yeni paket × 12 fayl build ilə eyni; 26 əvvəlki ZIP dəyişməyib | `E/release-verification.json`, `releases/SHA256SUMS.txt` |
| Diff | `git diff --check`, tam diff və stage inventarı | Keçdi; 17 məqsədli fayl, reviewed index və commit tree eynidir | `E/precommit-files.json`, `E/reviewed-tree.txt` |

Son 127 fayllıq staged snapshot üçün Gitleaks scan-i də keçdi: 28 ZIP daxil olmaqla 0 finding. Sübut: `E/gitleaks-final-index.json` və `E/gitleaks-final-index.log` (17.66 MB skan edildi).

Unit/integration testlər source funksiyaları və izolyasiya olunmuş portal modelindən istifadə edir. 43 lokal capture testi bu maşındakı ignored evidence ilə işləyib; sonrakı server keçidləri modeldir. Capture olmayan təkrar sınaq GitHub checkout-un şəxsi evidence tələb etmədiyini göstərir. Native Chromium sınaqları real extension messaging, scripting, storage və downloads API-lərini işlədir. Toolbar `activeTab` jesti yalnız disposable test nüsxəsində host grant ilə əvəz edilir; production paketində belə icazə yoxdur. Bütün portal HTTP sorğuları lokal qarşılanır və gözlənilməyən şəbəkə sorğuları bloklanır. Heç bir canlı AVIS hesabında əməliyyat aparılmayıb.

### Secret tapıntısının triage-i

Tarixçə scanner-inin tək tapıntısı `fa976a8616e8d6980595da2891c27c3e4a69a40d` commit-ində `tests/helpers/engine-harness.ts:100` daxilində `fakeToken` test deklarasiyasıdır. Header və payload decode edildikdə düzgün JSON alınmır; dəyər sintetik test nümunəsidir, real credential kimi təsdiqlənməyib. Dəyər hesabatda təkrarlanmır. History rewrite və geniş allowlist əlavə edilməyib. Gitleaks binary-si rəsmi release checksum-u ilə yoxlanılıb. Scanner-lər və sübutlar ignored test-results daxilindədir, runtime asılılığı deyil.

## Arxitektura və riskli sərhədlər

| Sahə | Baxış və nəticə |
|---|---|
| İdarəetmə / auth | Extension control mesajları yalnız öz popup/dashboard sender-indən qəbul edilir. Zod sərt sxemləri, exact portal origin/route və müsbət tab ID yoxlamaları var. Mənfi mesaj/sender testləri və native unauthorized mesaj yoxlaması keçib. Backend istifadəçi icazəsini extension əvəz etmir. |
| Download sərhədi | Isolated bridge eyni window/origin mesajını qəbul edir; background tab/document/frame və Blob origin yoxlayır. Ticket başqa document/tab-a daşınmır. Native completion, cancellation, event loss, tab close və timeout yoxlamaları var. |
| Concurrency / lifecycle | Eyni tab üçün start seriallaşdırılır; document key/documentId köhnə document-də launch-u bloklayır. Status poll-ları üst-üstə yığılmır. BUG-001/002 panel state səhvlərini bağlayır. Worker restart-dan avtomatik run resume yoxdur. |
| Session isolation | JWT/session continuity hər sorğu sərhədində və body-dən sonra yoxlanır; başqa tabın storage hadisəsi latch edilir. Eyni login token yenilənməsi dəstəklənir. Backend tenant modeli repository-də yoxdur; server authorization/tenant isolation burada sübut edilə bilməz. |
| Retry / idempotency | Yalnız müəyyən GET xətaları bir dəfə təkrarlanır; arada manifest/status yenilənir. PUT/POST avtomatik retry edilmir. Qəbul edilmiş, lakin təsdiqlənməmiş read ayrıca saxlanır. Server atomikliyi üçün təminat yoxdur. |
| Məlumat bütövlüyü | File ID, document/task identity, permission, privacy, manifest versiyası və download/read təsdiqi bir-birindən ayrıdır. Sonrakı dəyişiklik və biznes xətası uğurlu read sayılmır. Mövcud adversarial və dörd modulun contract testləri keçib. |
| Parsing / resource limits | JSON 32 MiB, fayl 250 MiB, ZIP sıxılmış/açılmış 100 MiB və 10000 entry, XML 2 MiB/20000 element/64 depth. Duplicated JSON/XML identity, encoding, traversal, CRC/overlap, DTD/entity və format alias testləri var. Bu limitlər peak resident memory və ümumi run CPU vaxtını sıfırlamır. |
| Injection / network | Runtime remote code/eval yüklemir; UI mətnləri React/textContent ilə verilir. HTTP exact AVIS endpoint-lərinə gedir, redirects rədd olunur. ZIP diskə çıxarılmır; adlar ayrıca sanitizasiya olunur. SQL/OS command/backend SSRF səthi yoxdur. Node skriptləri developer-local, Git çağırışı `execFileSync` arqumentləri ilədir. |
| MAIN dünya | Portal DOM/JS eyni origin daxilində etibar sərhədidir. Compromised portal JS-dən tam təcrid təminatı yoxdur; extension bunu yeni backend authorization kimi təqdim etmir. |
| Logging / privacy | JWT və cihaz header-ləri run report-a köçürülmür; testlər bunu yoxlayır. Run hesabatı task ID/title/file metadata saxlaya bilər və paylaşılmazdan əvvəl redaktə edilməlidir. Real capture/token/build profilləri commit-ə daxil edilmir. |
| UI / əlçatanlıq | Loading, empty, error, permission, busy/stop və recovery testləri keçib. BUG-003 kontrastı düzəldir. Native keyboard/responsive/render baxışı var; tam screen-reader sertifikasiyası yoxdur. |
| Performans | Ardıcıl queue və təhlükəsizlik üçün təkrar status/manifest oxumaları intentional əlavə request sayıdır. Böyük JSON fixture-ləri və native message gecikməsi ölçülüb; production throughput hədəfi təyin edilməyib. |
| Modul dizaynı | `console.ts` 4701 sətirlik mühərrik kimi parsing, integrity və workflow məsuliyyətlərini birləşdirir; engine/badges task discovery-si qismən təkrarlanır. Baxım riski var. Bu auditdə təsdiqlənmiş runtime qüsuru olmadığı üçün böyük refactor edilməyib. Alternativ: ayrıca parser/validator/workflow modulları, mövcud contract testləri qorunmaqla gələcək iş. |
| Config / release | Dependency versiyaları pinned; lockfile registry mənşəyi yoxlanıb. Chrome/Firefox versiyaları 2.2.11-dir. Hər iki runtime paketində yalnız dörd production icazəsi var. Firefox ZIP unsigned-dır. |
| CI/CD / DB | Repository-də server, DB schema/migration, Docker, queue broker və GitHub Actions workflow yoxdur; həmin testlər N/A. In-page queue, timers, storage və background worker isə auditə daxildir. Mandatory branch/CI gate konfiqurasiya edilməyib; manual verify push-dan əvvəl işlədilib. |

## Ölçülmüş performans

Son tam verify run-ında 50 ardıcıl native `portal/status` round-trip: **p50 3.28 ms, p95 5.74 ms, max 6.94 ms**, təxminən **284.76 mesaj/saniyə**. Forced-GC sonrası dashboard JS heap 3,341,752 → 3,373,648 bayt idi (+31,896 bayt). Bu qısa ölçü yaddaş sızmasının yoxluğu və ya worker/engine peak memory testi deyil.

Native workflow-da 8 MiB status JSON ssenarisi **718 ms**, 2 MiB status **976 ms**, 2 MiB attachment JSON **1154 ms** çəkdi və uğurla tamamlandı. Bunlar lokal qarşılanan cavablar, real brauzer API-ləri və bəzi konfiqurasiya edilmiş polling gecikmələri ilə ölçülüb; payload ölçüsünə görə monoton benchmark və ya canlı server SLO-su deyil. 250 MiB fayl, 100 MiB archive və uzunmüddətli production soak yükü bu ölçməyə daxil deyil. Sübut: `E/final-dashboard-report.json`, `E/final-browser-audit-regressions.json` daxilində `timings`.

## Qalan məhdudiyyətlər və buraxılış

1. Canlı AVIS login/mutation, real server yükü və backend atomic transaction/tenant isolation sınağı yoxdur. Lokal capture replay sonrakı server cavablarını müşahidə edilmiş fakt kimi təqdim etmir.
2. Native Firefox executable bu mühitdə yoxdur. MV2 build və callback/Promise API model testləri keçib; real Firefox istifadə axını ayrıca yoxlanmalıdır. Chrome toolbar user-gesture özü avtomatlaşdırılmayıb.
3. BDOC yalnız dəstəklənən ilk birbaşa signature XML-in riyazi uyğunluğunu yoxlayır; trust chain, certificate validity, OCSP/CRL və əlavə imzalar təsdiqlənmir. PDF yoxlaması header səviyyəsindədir; digər binary-lər unverified ola bilər. Server `fileHash` alqoritmi təxmin edilmir.
4. DOM-da görünən task-lar əhatə edilir, inbox pagination yoxdur. Eyni səhifənin hər yoxlama sərhədindən əvvəl bərpa etdiyi sessiya dəyişməsi üçün server səviyyəsində atomiklik təminatı yoxdur.
5. Worker restart zamanı in-memory download ticket itə bilər; sistem read mutation göndərmədən dayanır. Diskdə tamamlanmış faylı və serverdə qəbul edilmiş mutation-u avtomatik geri qaytarmaq mümkün deyil.
6. Uzun engine modulu və CI/branch məcburiyyətinin olmaması saxlanmış texniki riskdir. Bu audit bütün vendor kodunun manual təhlükəsizlik auditi və ya instrumented line-coverage hesabatı deyil.

Davranış dəyişikliyi yalnız dashboard state/kontrastıdır; portal API, settings storage formatı və read/download qaydaları dəyişməyib. Database migration yoxdur. Ayarlar sorğu acknowledgement-i gözlənərkən qısa müddətə bağlı qalır; işləyən run zamanı safe stop istifadə edilə bilir.

2.2.11 Chrome/Firefox paketləri [releases](releases/README.md) daxilindədir. Reload-dan əvvəl run-u təhlükəsiz dayandırmaq lazımdır. Rollback üçün saxlanmış 2.2.10 paketi yüklənə bilər; settings formatı uyğundur, lakin üç UI qüsuru geri qayıdar. Release rollback artıq qəbul edilmiş server əməliyyatını və endirilmiş faylı geri çevirmir. Store submission/signing və production deploy edilməyib.

## GitHub nəticəsi

- Hədəf: `origin/main`, `https://github.com/n4hkro/avis-extension.git`.
- GitHub branch API-si audit zamanı `protected=false`, tətbiq edilən branch rules üçün boş siyahı qaytardı. Origin HEAD başlanğıc commit-lə uyğun idi.
- Runtime/release commit: `b2f29bde925af3a552dabae20934f062b65f41e3` — `Fix dashboard state and contrast; audit release 2.2.11`.
- Push statusu: `git push --dry-run origin main` və normal `git push origin main` keçdi; 2026-12-05T18:59:53.3246012+04:00 tarixində təsdiqlənib.
- Təsdiq: `git ls-remote --heads origin main` və `gh api repos/n4hkro/avis-extension/commits/main --jq .sha` həmin anda lokal `b2f29bde925af3a552dabae20934f062b65f41e3` ilə eyni SHA qaytardı. Sübut: `E/implementation-push-receipt.json`.
- Bu təsdiqi əlavə edən sənədləşmə commit-i runtime/test/paket fayllarını dəyişmir. Onun öz hash-i mətninə yazılmır; son branch SHA yoxlaması `E/final-push-receipt.json` və icranın yekun cavabında ayrıca qeydə alınır.
- Force push, history rewrite, credential dəyişməsi və production deploy bu işin hissəsi deyil.

Ətraflı fayl inventarı: [REPOSITORY-AUDIT-INVENTORY-2026-12-05.md](REPOSITORY-AUDIT-INVENTORY-2026-12-05.md). Lokal loglarda real credential dəyərləri açıqlanmır; bütün capture baytları və browser profilləri ignore edilmiş sahədə saxlanılır.
