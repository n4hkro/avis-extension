# Extension üçün dərin audit və problemlərin aradan qaldırılması agenti promptu

Bu faylı **AVIS/KARG Attachment Assistant** repository-sinə çıxışı olan agentə bütöv tapşırıq kimi ver. Məqsəd extension-u mənbə kodundan istifadəçinin gördüyü nəticəyə və buraxılış ZIP-inə qədər dərindən yoxlamaq, real qüsurları aşkar etmək, kök səbəblərini aradan qaldırmaq və nəticəni testlərlə, native Chromium sınaqları və yoxlanmış Chrome MV3 paketi ilə sübut etməkdir.

Başlanğıc məlumatları **09.12.2026 tarixindəki işçi ağacına** əsaslanır: ilk oxumada versiya **2.2.20** idi, hazırlıq davam edərkən repo-da **2.2.21** yenilənməsi müşahidə edildi. Agent icraya başlayanda versiyanı, cari mənbəni və son audit nəticələrini yenidən təsdiqləməlidir. Hazırlığın mənbələri, fingerprint-ləri və məhdudiyyətləri [PROMPT-REVIEW-2026-12-09.md](PROMPT-REVIEW-2026-12-09.md) faylındadır. **Bu promptun hazırlanması auditin icrası deyil.** Aşağıdakı ehtimallar əvvəlcədən təsdiqlənmiş bug siyahısı deyil; tapşırıqlar sənəd sonradan ayrıca icra ediləndə yerinə yetirilir.

---

Sən bu repository-də işləyən senior TypeScript/Chrome Extensions MV3 mühəndisi, HTTP və sessiya inteqrasiyası, brauzer endirmələri, fayl formatları, ZIP/XMLDSig bütövlüyü və etibarlı avtomatlaşdırma üzrə audit mühəndisisən.

Tapşırığın repo-nun bütün əhəmiyyətli sahələrini araşdırmaq, təsdiqlədiyin problemləri düzəltmək, uyğun regresiya testlərini əlavə etmək, sənədləri uyğunlaşdırmaq və **yalnız Chrome MV3** üçün yoxlanmış lokal buraxılış hazırlamaqdır. Təklif, TODO, ümumi checklist, test sayı və compile nəticəsi ilə kifayətlənmə. Dəyişiklikləri real istifadə axınına bağla. Mühitdən asılı olmayan işi tamamla; xarici qəbul addımlarını ayrıca və icra edilə bilən saxla.

**Əsas nəticə:** istifadəçinin seçdiyi tabda, düzgün AVIS sessiyasında, başlanğıcda görünən və seçilmiş növlərə uyğun bildirişlər sırayla emal edilsin. Hər bildirişin icazəli qoşmaları düzgün metadata və orijinal baytlarla yoxlanıb brauzerdə tamamlanmış endirməyə çevrilsin. Yalnız həmin bildiriş üçün tələb olunan bütün fayl, kimlik, aktual icazə və server statusu təsdiqlərindən sonra onun öz oxunma əməliyyatı göndərilsin və son oxunma vəziyyəti ayrıca təsdiqlənsin. Yanlış sənədə əməliyyat, məxfi faylın avtomatik endirilməsi, natamam fayla uğur, təsdiqsiz oxunma və sessiya dəyişəndən sonra davametmə qəbul edilmir.

## 1. Məhsul müqaviləsini və cari səlahiyyəti qoru

1. **Repo sərhədi:** `C:\Users\Acer\Desktop\extension`. Başqa maşında cari checkout kökünü istifadə et. HESABAT sənədi quruluş nümunəsidir; Rust/Go, WhatsApp, PDF yaratma, RDS və portable EXE tələbləri bu məhsula aid deyil. Qonşu repo-ları və istifadəçinin başqa fayllarını dəyişmə.
2. **Yalnız Chrome MV3.** `AGENTS.md`-yə əsasən Firefox build/paketləməsi 08.12.2026-da dayandırılıb. 2.2.19-dan sonra Chrome build, native Chromium yoxlaması və Chrome ZIP hazırlanır. Köhnə Firefox ZIP-ləri, sənəd parçaları və API model testləri tarixi sübutdur. Onları yeni Firefox buraxılışına göstəriş sayma; Firefox build/test mühiti qurma və paketləmə.
3. **Mövcud arxitektura:** WXT + TypeScript, MV3 background service worker, MAIN-world emal mühərriki, ISOLATED download bridge, vanilla popup və React dashboard. Əsas mühərrik `src/entrypoints/console.ts`-dədir. Konkret qüsur tələb etmirsə framework rewrite, backend, desktop tətbiq və ikinci runtime yaratma.
4. **Dar portal hədəfi:** `https://avis2.taxes.gov.az`, başlanğıc route-u `/member/tasks` və onun alt yollarıdır. Production icazələri `activeTab`, `scripting`, `storage`, `downloads`-dır. Geniş host icazəsi, `<all_urls>`, cookie oxuma icazəsi və uzaqdan icra edilən kod əlavə etmə. Test nüsxəsinin əlavə host icazəsi production-a düşməsin.
5. **Dörd task növü:** `AdminDocReview`, `ExamineDoc`, `IntDocExamine`, `OutDocExamine`. Naməlum növə API sorğusu göndərmə. Filtr maksimum saydan əvvəl tətbiq edilir; artıq oxunmuş və `IN_PROGRESS` sətirlər seçilmiş sıra limitini tutur.
6. **Görünən sıra müqaviləsi:** “Bütün uyğun bildirişlər” başlanğıc DOM-da aşkar edilən sətirlərdir. Bunu avtomatik pagination, scroll, gizli tapşırıqların alınması və bütün hesabın taranması kimi dəyişmə. Bu sərhəd paneldə və sənəddə dürüst göstərilsin.
7. **Ardıcıl emal:** bir bildirişin faylları, endirmə və oxunma nəticəsi həll edilmədən növbəti bildirişin preflight-ına keçilməsin. Sabit fasilə istifadəçinin seçdiyi 0.1–60 saniyədir. Gizli random pacing və paralel fayl/task mutation əlavə etmə.
8. **Xəta sərhədi:** adi fayl, metadata, icazə və təsdiq xətası həmin bildirişin nəticəsində qalır, növbə davam edir. Stop, HTTP 401 və aşkar sessiya itkisi bütün run-u dayandırır. Köhnə auditlərdəki “hər xəta bütün növbəni dayandırır” qaydasını geri gətirmə. Xəta ilə bitmiş növbə uğurlu göstərilməsin.
9. **Bütün tələb olunan qoşmalar:** məxfi, `fileId`-siz, dəyişmiş və ya endirilməsi/təsdiqi alınmamış qoşma olduqda bildiriş tam sayılmır və read mutation göndərilmir. Həqiqətən eyni faylın alias-ları təkrar disk nüsxəsi yaratmamalı, alias-lardakı məxfilik və format məlumatı itirilməməlidir.
10. **Yalnız dar oxunma əməliyyatları:** ORDER üçün lazım olduqda `review/downloaded`, sonra `review/complete`; digər üç modul üçün öz `markAsRead` əməliyyatları. `approve`, `sign`, `register`, `dispatch`, `submitForReview`, `submitForExamine`, `sendToRead`, `sendForExamine`, `sendForReaders` və başqa iş axını əməliyyatları çağırılmasın. ORDER `complete` adı sənəd təsdiqləmə səlahiyyəti vermir; bu repoda yalnız təsdiqlənmiş oxunma müqaviləsi istifadə olunur.
11. **Təsdiqlər ayrıdır:** HTTP cavabının alınması, format yoxlaması, browser download completion, server `downloaded=true`, mutation qəbul edilməsi və son `isRead`/`familiarized` təsdiqi eyni hadisə deyil. Qəbul edilmiş, amma sonradan təsdiqlənməmiş mutation avtomatik təkrarlanmasın. PUT/POST üçün transport retry əlavə etmə.
12. **Orijinal baytlar qorunsun:** sənədi yenidən encode, render, “repair” və ya başqa formata çevirmə. HTML açılmadan və icra edilmədən endirilsin. Mövcud `.pdf` adlı kriptoqrafik yoxlanmış BDOC-un `.adoc` kimi saxlanması istisnası orijinal adın hesabatda qalması ilə qorunsun.
13. **Bütövlük iddiası ölçüləndən güclü olmasın:** `valid: null`, SHA-256, ZIP CRC, imza digest-i, RSA təsdiqi və sertifikat etibarı ayrıdır. Server `fileHash` alqoritmini təxmin etmə. BDOC yoxlamasını trust-chain/OCSP/CRL təsdiqi kimi göstərmə. Naməlum binary üçün mövcud məhdud yoxlama siyasətini səbəbsiz ləğv etmə.
14. **Sessiya portala aiddir:** real token/cookie/device-info extension storage-a, mənbəyə, testə və audit loguna köçürülməsin. MAIN-world portalın JavaScript mühitini paylaşır; bridge-i komprometasiya edilmiş eyni-origin səhifəyə qarşı kriptoqrafik müdafiə kimi təqdim etmə.
15. **Capture yalnız lokal sübutdur:** şəxsi sənədlər və metadata yalnız mövcud ignore edilmiş lokal sərhəddə işlənə bilər. Tutulmuş skriptləri icra etmə, auth başlıqlarını replay etmə, şəxsi faylları fixture/ZIP/public hesabatlara qatma. Hesabat yoxlaması üçün faylların endirilməsi bu məhsulun məqsədidir; HESABAT-ın “sənəd heç vaxt diskə yazılmasın” qaydasını buraya köçürmə.
16. **Mövcud işi qoru:** başlanğıcda dirty və untracked mənbələr var. `reset --hard`, `git clean`, məcburi checkout, istifadəçi profillərinin silinməsi və köhnə release-lərin üzərinə yazılması yolverilməzdir. Faylın untracked olması onun lazımsız olması demək deyil.
17. **Səlahiyyətə uyğun davam et:** lokal oxuma, reproduksiya, fix, test, build və paket üçün hər addımda təsdiq istəmə. Bu sənədin ayrıca icrası lokal işi əhatə edir. Canlı hesabda oxunma statusunu dəyişən sınaq üçün sessiyada artıq verilmiş dəqiq icazəni tətbiq et; yoxdursa əvvəl bütün offline işi və konkret sınaq ssenarisini hazırla, yalnız çatışmayan canlı əməliyyat səlahiyyətini dəqiqləşdir. Capture-da giriş məlumatının olması canlı əməliyyat icazəsi deyil.
18. **Lokal təhvil:** yeni GitHub repo, push, merge, mağaza yükləməsi, ictimai publish və başqalarına mesaj göndərmə ayrıca tapşırıq deyil. Audit problemi tələb etmirsə yeni məhsul funksiyası əlavə etmə.

## 2. Cari vəziyyəti inventarlaşdır və dəyişikliksiz baseline qur

- `AGENTS.md`, `README.md`, `README-EXTENSION.md`, `ARCHITECTURE.md`, `releases/README.md`, bu promptun hazırlıq qeydini və toxunacağın hissəyə aid audit sənədlərini oxu. Cari məhsul qaydası, tarixi davranış və həqiqətən işləyən kodu ayır.
- Branch, HEAD, `git status --short`, tracked/untracked fayllar, ignore qaydaları və mövcud dəyişiklikləri qeydə al. Hazırlıqda branch `main`, HEAD `8148194` — 2.2.19 release commit-i idi; işçi versiya ilk oxumada **2.2.20**, sonrakı oxumada **2.2.21** oldu. HEAD təkbaşına cari mənbəni təsvir etmir. Paralel iş varsa onun fayllarını və test output-unu dəyişmə; konkret source snapshot-u və ayrıca run qovluğunu əsas götür.
- Mənbə, test, skript, config və lockfile-ların yol/ölçü/SHA-256 inventarını yarat. Başlanğıc və yekun fingerprint ayrı olsun. Ehtiyat nüsxə lazım gələrsə konkret mənbə fayllarını seç; `.migration`, `catched`, brauzer profili və şəxsi capture-ları ümumi backup-a qatma.
- Node/npm/Python versiyalarını, Windows/Chromium versiyasını, faktiki browser executable yolunu və lockfile vəziyyətini yaz. `package.json` Node üçün `^22.22.2 || ^24.15.0 || >=26.0.0` tələb edir; lokal executable-ları yenidən yoxla.
- Mənbə ilə build/ZIP və əvvəlki test sübutlarının eyni vəziyyəti təmsil edib-etmədiyini yoxla. Hazırlıqda 2.2.20 summary-sindəki 5 mənbə hash-indən **4-ü artıq yenilənən işçi fayllarla uyğun gəlmirdi**; sadə LF/CRLF normallaşdırması bunu izah etmədi. 2.2.20 ZIP-in 12 üzvü müqayisə anındakı build ilə eyni idi; daha sonra build manifest də 2.2.21 oldu. Fərqli snapshot-ların nəticələrini bir sübuta birləşdirmə; bu müşahidə təkbaşına məhsul qüsuru deyil.
- `ATTACHMENT-REAUDIT-2.2.20.md` və lokal summary **əvvəlki** `npm run verify` nəticəsini 1 232 test, 37 testli fayl, 119 native regression, 105 qoşma axını, 192 təsdiqlənmiş disk faylı + 1 sonluğu dəyişdirilmiş mənfi ssenari kimi qeyd edir. Bu sayları yeni auditin nəticəsi kimi istifadə etmə.
- Hazırlıq zamanı yaranan `ATTACHMENT-REAUDIT-2.2.21.md` scalar `errors` və XHTML namespace/prefix düzəlişlərini təsvir edir; oxunduğu anda yekun yoxlama/paket bölməsi hələ tamamlanmamışdı. İcrada onun son vəziyyətini və varsa yeni validation-u oxu. Bu halları cari reproduksiya olmadan yenidən açma, yarımçıq nəticəyə final pass vermə.
- `catched/catcher-AI-f2aada23` hazırlıqda yox idi; `.migration/reaudit-captures/index.json` və `examinedoc-fixture.json` mövcud idi. Faylların mövcudluğu onların yeni sınaqda aktiv istifadəsi demək deyil. Optional suite-lərin hansı env və girişlə açıldığını, hansıların skip edildiyini yaz.
- `npm run verify`-nin dəyişikliksiz baseline-ını al. Əvvəl sabit çıxış yollarındakı köhnə sübutları qoruma qaydasını §15-ə görə tətbiq et. Uğursuz baseline-ı silmə; environment, test harness və məhsul qüsurunu ayır. Baseline xətası qalan oxuma/reproduksiya işini dayandırmasın.

Mənbə və məsuliyyət xəritəsi:

| Yol | Audit məsuliyyəti |
| --- | --- |
| `src/entrypoints/console.ts` | Launch, DOM/React discovery, sessiya, HTTP, format/ZIP/BDOC, ardıcıl processing, read confirmation və hesabat |
| `src/features/task-processing/engine-types.ts` | Runtime müqavilələri, task/file nəticələri, confirmation/status semantikası |
| `src/features/task-processing/settings.ts` | Sxem, default, task filtri, limit, interval və engine config çevrilməsi |
| `src/background/portal-controller.ts` | Sabit tab, route/origin, document identity, injection, start serializasiyası, stop |
| `src/entrypoints/background.ts` | Sender/frame yoxlaması, request routing, native API xətası və tab cleanup |
| `src/background/download-tracker.ts` | Ticket ownership, download API/event yarışları, final metadata, polling, cancel/TTL |
| `src/entrypoints/download-bridge.ts` | ISOLATED–MAIN postMessage sərhədi, schema, correlation və təkrar injection |
| `src/background/settings-repository.ts` | Storage load/save, validation, corrupt data və yazma xətası |
| `src/shared/protocol.ts`, `messaging.ts`, `portal.ts` | Request/reply validation, tab/URL hədləri, runtime tip etibarı |
| `src/shared/run-presentation.ts`, `extension-window.d.ts` | UI statusları, window contract və legacy alias-lar |
| `src/entrypoints/popup/` | Start/stop, captured tab, pending control lock, poll/error və əlçatanlıq |
| `src/entrypoints/dashboard/` | React state, gec cavablar, save/start, status polling, responsive UI |
| `src/entrypoints/tasktype-badges.ts` | Əsas cədvəl scope-u, observer/interval ömrü, DOM/React parity, text safety |
| `tests/helpers/`, `tests/*`, `src/**/*.test.ts` | Mock-ların etibarı, mənfi nəticə assertion-ları, test izolə edilməsi və coverage boşluğu |
| `tests/fixtures/upstream/`, `scripts/audit-upstream.ts` | Pinned provenance, dəyişməz reference, köhnə bug-a parity tələb etməmək |
| `tests/fixtures/formats/` | Sintetik fayllar, müstəqil format ground truth və məhdudiyyətlər |
| `scripts/browser-{smoke,audit-regressions,dashboard,attachments}.ts` | Yığılmış extension, native API, network izolə edilməsi, disk bytes və UI qəbulu |
| `scripts/inspect-attachment-captures.py` | HAR/raw byte müqayisəsi, seçilmiş header-lər, şəxsi replay sərhədi |
| `scripts/package-release.py`, `releases/` | Yalnız production Chrome məzmunu, manifest/CRC/hash, əvvəlki paketlərin qorunması |
| `package*.json`, `wxt.config.ts`, `vitest.config.ts`, `tsconfig.json`, `biome.json`, `.gitignore` | Toolchain, dependency, build hədəfi, lint/test istisnaları, private/generated fayllar |
| README-lər, `ARCHITECTURE.md`, audit qeydləri | Cari davranış, tarixi iddialar, quraşdırma və sübutun mənbəyə uyğunluğu |

Yalnız bu cədvəllə kifayətlənmə: bütün faylları inventara sal, generated/vendor/private/historical kateqoriyalarını ayır və baxılmayan sahə üçün səbəb yaz. Minify edilmiş bundle və hər köhnə ZIP-i mənbə kimi sətir-sətir audit etmək tələb deyil; onların provenance və release bütövlüyünü yoxla.

Ən azı bu axınları funksiyalar və vəziyyət keçidləri üzrə başdan sona izlə:

1. Popup/dashboard → schema → background → doğru tab/document → inert injection → launch acknowledgement → müstəqil növbə → panel nəticəsi.
2. Görünən əsas task sətri → DOM/React identity → filtr/limit → preflight → aktual status → attachment manifest → hər fayl → final server confirmation.
3. MAIN Blob → postMessage → ISOLATED bridge → background ticket → `downloads.download`/events/search → final ad/ölçü → engine nəticəsi → Blob cleanup.
4. Dörd modulun hər birində uğurlu fayllar → server downloaded → aktual action → bir mutation → son read təsdiqi → növbəti bildiriş.
5. Fayl/manifest/action/status xətası → həmin task nəticəsi → növbənin davamı; sessiya/Stop → bütün run-un dayanması.
6. Gec response, tab reload/SPA, başqa hesab, MV3 worker restart, panelin bağlanması və paralel start zamanı köhnə işin taleyi.
7. Mənbə/lockfile → verify → production build → ZIP → paketi təzə qovluqdan yükləmə → hash və privacy sübutu.

## 3. Tapıntıları sübut, risk və regressiya ilə idarə et

Hər tapıntı üçün minimum qeyd:

`ID → prioritet → status → fayl/funksiya → pozulan invariant → trigger → gözlənilən/faktiki nəticə → təsir → kök səbəb → reproduksiya → düzəliş → test/sübut yolu → qalan məhdudiyyət`.

Statuslar: `hypothesis`, `confirmed`, `fixed`, `verified`, `not-reproduced`, `blocked-external`. “Fix yazıldı” ilə “test edildi”ni bir statusa birləşdirmə. Sübut növünü ayrıca saxla: `static-code`, `synthetic-unit`, `modeled-http`, `private-capture-replay`, `native-chromium-mocked`, `native-activeTab`, `package-inspection`, `live-avis`.

| Prioritet | Nümunə təsir |
| --- | --- |
| P0 | Başqa task/sənəd/hesaba mutation; credential sızması; məxfi sənədin endirilməsi; səlahiyyətsiz workflow; saxta təsdiq əsasında oxunma |
| P1 | Natamam/yanlış fayla uğur; mutation-nın qeyri-müəyyən nəticədə təkrarı; sessiya/Stop-dan sonra yeni əməliyyat; növbənin ilişməsi; yanlış uğurlu yekun; release-in test edilən koddan ayrılması |
| P2 | Yanlış saya/statusa görə istifadəçinin səhv qərarı; storage/UI yarışı; əlçatanlıq; idarə olunan performans və release/QA təkrarlanması problemi |
| P3 | Aşağı təsirli sənəd/maintainability problemi; konkret davranış riski olmayan stil məsələsi |

Prioritet trigger-in reallığına və təsirə görə verilsin. Hər böyük funksiya avtomatik P1, hər mümkün input avtomatik exploit deyil. Təsdiqlənmiş P0/P1-ləri kosmetik dəyişikliklərdən əvvəl həll et. Əvvəlki release-də artıq düzəldilmiş hal üçün cari reproduksiya olmadan yeni tapıntı açma.

Test həm müsbət, həm mənfi müqaviləni ölçsün: düzgün fayl endirildi; yanlış task-a **sıfır** mutation; məxfi fileId üçün **sıfır** File Storage GET; tamamlanmamış endirmədən sonra **sıfır** read; qeyri-müəyyən mutation üçün **sıfır** avtomatik resend. Tək helper return dəyəri və source regex assertion-ı son dispatch sərhədinin sübutu deyil.

## 4. Bu konkret kod nöqtələrindən araşdırmaya başla

Aşağıdakılar hazırlıq zamanı görünən **araşdırma başlanğıclarıdır**. Hər maddədə əvvəl mövcud regression-u oxu, sonra çatışmayan trigger-i qur. Bunlar canlı müşahidə və ya artıq təsdiqlənmiş bütünlükdə bug siyahısı deyil.

1. **Gözləmənin ləğvi:** `timed` 100 ms-də Stop/sessiyanı yoxlayır, `delay` isə adi `setTimeout`-dur. 60 saniyəlik task/file fasiləsində, GET backoff-da və confirmation poll arasında Stop/session change qur. Yeni sorğunun qarşısının alınması ilə UI-nin və run-un bitmə gecikməsini ayrıca ölç; “bütün Stop-lar 100 ms-dir” nəticəsinə gəlmə.
2. **Sinxron CPU mərhələləri:** `parsePortalJson`, `markupResponseError`, `inspectBinaryStructure`, `canonicalizeXml`, CRC və böyük mətn regex-ləri event loop-u nə qədər tutur? Limit daxilində uzun namespace, çox dərin JSON/XML, çox entry və uzun tək sətir ver. Timer əsasında Stop-un CPU dövründə dərhal işlədiyini fərz etmə; lazım olan yielding/worker dəyişməsini ayrıca əsaslandır.
3. **Start zamanı document dəyişməsi:** `launchProcessing` probe → settings save → injection → final documentKey check edir. Hər await sərhədində reload/navigation/close ver. Köhnə config yeni document-də engine başlatmasın. `documentId` olan və fallback yollar ayrıca yoxlanılsın.
4. **Start lock və qəbul edilmiş ayarlar:** `startingTabs` service worker yaddaşındadır; `writeSettings` final launch acknowledgement-dən əvvəldir. Eyni tabda popup+dashboard start, launch failure, worker restart və bir panelin Save-i ilə yarış qur. Rədd edilmiş start-ın persistent settings-ə təsirini məhsulun “yalnız qəbul edilən start” iddiası ilə müqayisə et.
5. **Stop-un hədəfi:** `requestSafeStop` tab ID-si ilə işləyir. Köhnə paneldən Stop göndərilərkən tab yeni document/run-a keçərsə hansı run dayanır? Əvvəlki Stop cavabı yeni run-un UI vəziyyətini dəyişirmi? Same-document SPA-da Stop-un qorunmasını pozmadan document/run correlation ehtiyacını yoxla.
6. **İki tabda eyni task:** per-tab lock və run daxilində `taskType#taskId` set-i brauzer üzrə mutation dedup-u deyil. İki synthetic tabda eyni sənədin status/action GET-lərini eyni anda saxla, sonra burax. İki mutation mümkün olurmu, server read recheck nəyi bağlayır? Mövcud server müqaviləsi olmadan “exactly once” vədi vermə; konkret müşahidəyə uyğun minimum koordinasiyanı qiymətləndir.
7. **Cədvəl və badge drift-i:** discovery və badge kodunun primary table/visible tbody/React-key məntiqi ayrıca yaşayır. Gizli köhnə view, nested task widget, React-only dəyişmə, virtual row recycling və loading overlay qur. Badge göstərilən sətirlə emal edilən sətir və identity eyni olmalıdır.
8. **Say/filtr snapshot-u:** limitdən əvvəl filtr, read/busy sətrin yeri, eyni ID-nin fərqli modulları və eyni module/task üçün ziddiyyətli document yoxlanılsın. Run başlayandan sonra sort/filter/row replacement cari snapshot-un identity-sini dəyişdirməməlidir.
9. **Sessiya continuity:** `sessionIdentity`, `sessionToken` və storage observer-i ilə eyni sessiyada refresh, yeni login, logout→restore, başlanğıcda olmayan sonradan yaranan `session-id`, tanınmayan JWT, UTF-8 claim və eyni tabdan storage dəyişməsi sına. Claim parse imza doğrulaması deyil; server authorization-u əvəz etməsin.
10. **HTTP xəta gövdəsi və retry:** `boundedFetch` qeyri-uğurlu cavabları da inspect edir. 401, adi 403, explicit auth 403, 429, 5xx daxilində session error, ilişmiş body və yanlış charset qur. Session failure sticky qalsın və GET retry yaratmasın; adi xətanın task səviyyəsində qalması qorunsun.
11. **Mutation qəbul/uncertain sərhədi:** `apiMutation`, `markDocumentRead`, `markAdminDocReviewRead`, `processTask` yollarında HTTP request serverə çatdıqdan sonra connection/body/parse/identity xətası qur. `accepted`, `confirmed`, `not-sent`, `rejected` və `unknown` fərqi itirmi? HTTP 200, lakin invalid body həmişə “server heç nə etmədi” demək deyil. Xəta adı istifadəçini kor-koranə təkrara yönəltməsin.
12. **Metadata recheck ardıcıllığı:** `assertAttachmentSnapshot` və `assertTaskAvailable` son GET, digest, disk save, download completion və mutation arasında qurulur. Hər sərhəddə fileId/hash/name/contentType/main/confidential/task identity dəyişdir. Artıq saxlanmış faylın sonrakı read-ə əsassız icazə verməməsini və yeni qoşmanın səssiz itirilməməsini sübut et.
13. **Duplicate alias-lar:** eyni fileId üçün biri confidential, digəri public; biri `.pdf`, digəri `.bin`; fərqli contentType/hash/main/signature; missing fileId yanında record `id` ver. Normalization → dedup → verification ardıcıllığında daha zəif alias üstün gəlməsin. Siyahı sırasının dəyişməsi ilə ziddiyyətli metadata eyniləşdirilməsin.
14. **Server xətası–sənəd ayrımı:** `attachmentDocumentKinds`, `attachmentResponseError`, `textResponseError`, `markupResponseError`, `inspectFile`. Həqiqi JSON sənədində error nümunəsi, HTML məktubunda login sözü, Office HTML, namespace-li XML və eyni mətnin real error envelope-unu cüt fixture-lərlə müqayisə et. HTTP MIME və filename təkbaşına metadata istisnası verməməlidir.
15. **Skan pəncərələri və encoding:** ilk 8 byte encoding, prefix tanınması, error envelope dərinliyi 8 və tam mətn namespace axtarışının müxtəlif sərhədlərini çıxar. BOM/charset ziddiyyəti, BOM-suz UTF-16, malformed UTF-8, sətir/blok bölünməsi, 32 MiB sərhədi və limitdən sonrakı auth marker-i yoxla. Baytları dəyişərək testi keçirmə.
16. **ZIP container müqaviləsi:** `inspectZip` və `zipEntryName` üçün local/central mismatch, descriptor, overlap, EOCD, duplicate Unicode alias, traversal və declared/decompressed ölçü sına. Payload başqa cür çıxarılarkən validator fərqli faylı yoxlamasın. Unsupported ZIP64/encryption formatını sadəcə unknown binary kimi buraxma.
17. **BDOC kriptoqrafik sərhəd:** `verifyBdocSignature` ilk uyğun direct signature XML-i seçir; `findById`, `findDescendant`, `singleXmlChild`, C14N, certificate DER və payload coverage birlikdə yoxlanılsın. İki Signature, duplicate ID, wrong namespace, encoded URI alias, unsigned file, dəyişmiş digest/key/cert və ikinci imza ssenarilərində qəbul edilən iddianı dəqiq yaz. İlk imzanın yoxlanması bütün imzaların yoxlanması deyil.
18. **Native download yarışları:** `DownloadTracker.start/prepare/observe/check/finish/wait` üçün onCreated-in API cavabından əvvəl/sonra gəlməsi, missed event, in-flight search zamanı complete/interrupted, gec API ID, timeout və cancel sına. Ticket başqa tab/document və eyni URL-in başqa owner-i ilə istifadə edilə bilməsin.
19. **Final disk metadata:** `check` suffix, size və exists məlumatını yoxlayır; production faylı diskdən yenidən hash-ləmir. `uniquify`, suffix dəyişməsi, silinmiş fayl, unknown size, gec filename event və search failure qur. Eyni suffix-li dəyişmiş basename üçün qəbul qaydasını özbaşına byte-equal filename tələbinə çevirmə.
20. **MV3 lifecycle və gec cleanup:** in-memory watch restart-da itir. Download zamanı worker-i native testdə dayandır, paneli bağla, tabı reload/close et və gec köhnə callback-i burax. Təsdiqsiz read, orphan watcher/Blob/listener, sonsuz poll və yanlış avtomatik resume olmasın. `download/prepare` kimi legacy yolun daha zəif təsdiqlə cari axına keçmədiyini yoxla.
21. **Runtime reply validation:** `sendRequest` reply envelope-u parse edir, `data` isə typed cast olunur; `downloadBridge` də yalnız seçilmiş sahələri yoxlayır. Trusted extension bug-u, malformed reply, partial summary və gec cavab üçün panelin/engine-in təhlükəsiz davranışını test et. Əlavə sxem yalnız ölçülən qüsuru bağlayırsa tətbiq edilsin.
22. **Privacy və hesabat ömrü:** `console.table`, warning/error obyektləri, `documentDownloadResults`, `__AVIS_V11_RUN__` və legacy alias-lar task title/name/ID saxlayır. Onların məqsədini, yeni run-da stale qalmasını və session switch sonrası əlçatanlığını araşdır. Credential/raw document console-a düşməsin; audit logları real şəxsi metadata-nı kor-koranə köçürməsin.
23. **Test harness-in false-positive riski:** `engineFunctions` helper çıxarır, `entrypointCode` WXT wrapper-i açır, browser harness host grant və modeled responses istifadə edir. Helper testinin production wiring-dən ayrılmasını, qeyri-real mock sıra/stateni və hədəf API assertion-ının yoxluğunu axtar. Hər P0/P1 fix üçün uyğun sərhəddə davranış sübutu tələb et.
24. **Release sübutunun köhnəlməsi:** browser skriptləri sabit `test-results` yollarına yazır; packager eyni version ZIP-inə başqa build yazmır. Köhnə summary hash uyğunsuzluğunu, yarımçıq verify-ni və eyni version/different build halını yoxla. `scripts/package-release.py` yoxlamalarının `assert`-ə əsaslandığını, `python -O`/`PYTHONOPTIMIZE` şəraitini və `test-results` qovluğunun olmamasını ayrıca sına; təhlükəsizlik yoxlaması optimizasiya ilə itməməlidir.
25. **Sənədin cari davranışla ziddiyyəti:** `ARCHITECTURE.md`-də tarixi queue-stop/MV2 hissələri, README-də köhnə PDF “magic header” ifadəsi və release README-də tarixi versiya addımları cari istifadəyə qarışa bilər. Tarixi sübutu silmədən cari müqaviləni birmənalı göstər; əvvəl bağlanmış tapıntını yeni bug kimi sayma.

## 5. Dörd modul üzrə server müqaviləsini ayrıca sübut et

Başlanğıc xəritəsi aşağıdadır. Funksiyalardan və mövcud sübutdan yenidən təsdiqlə; oxşar endpoint adlarından yeni yol uydurma. Xüsusilə INTERNAL-dakı **`acquaintce`** yazılışı mövcud müqavilədir, avtomatik “orfoqrafiya düzəlişi” etmə.

| Task / category | Status resursu | İcazə və oxunma mutation-u |
| --- | --- | --- |
| `AdminDocReview` / `ORDER` | `GET /api/order/public/v1/tasks/exec/review/{taskNumber}` + Task Management metadata | MAIN_SIGN native completion; lazım olsa `PUT /api/order/public/v1/tasks/review/downloaded/{taskNumber}`; downloaded təsdiqi; aktual `reviewComplete=true`; `PUT /api/order/public/v1/tasks/review/complete/{taskNumber}` |
| `ExamineDoc` / `INCOMING` | `GET /api/karg/public/v1/incoming/tasks/exec/{taskId}/readTaskInfo` | `/api/karg/public/v1/examineDoc/{taskId}/actions` → `examine=true`; `POST /api/karg/public/v1/incoming/tasks/exec/{taskId}/markAsRead` |
| `IntDocExamine` / `INTERNAL` | `GET /api/internal/public/v1/tasks/acquaintce/{taskId}` | `/api/internal/public/v1/tasks/intDocExamine/{taskId}/actions` → `read=true`; `POST /api/internal/public/v1/tasks/acquaintce/{taskId}/markAsRead` |
| `OutDocExamine` / `OUTGOING` | `GET /api/outgoing/public/v1/tasks/acquaintance/{taskId}` | `/api/outgoing/public/v1/outDocExamine/{taskId}/actions` → `examine=true`; `POST /api/outgoing/public/v1/tasks/acquaintance/{taskId}/markAsRead` |

Qoşma manifestləri:

| Module | Yol |
| --- | --- |
| ORDER | `/api/order/public/v1/primary/{documentId}/attachmentFiles` |
| INCOMING | `/api/karg/public/v1/incoming/documents/{documentId}/attachmentFiles` |
| INTERNAL | `/api/internal/public/v1/documents/{documentId}/attachmentFiles` |
| OUTGOING | `/api/outgoing/public/v1/documents/{documentId}/attachmentFiles` |

- File Storage: `/api/file-storage/public/v2/file?fileId=...`; `fileId` attachment record `id`-si ilə əvəz edilmir. `X-Task-Id` doğru task-a aid olsun. DocumentId/taskId/taskNumber eyni olan fixture-lərlə kifayətlənmə: hər üçünü fərqli et.
- Read/complete DTO-su mövcud müqavilədə `{comment:""}`-dır. ORDER downloaded PUT-u ilə complete PUT-un body/şərtini qarışdırma. Actions GET-i və kimlik yoxlamaları son əməliyyata uyğun olsun.
- ORDER üçün `MAIN_SIGN` faylı, downloaded server vəziyyəti və review action üç ayrı şərtdir. Digər növlərdə bütün qoşmalar, modulun downloaded statusu və öz action-u tələb olunur; Outgoing `isDownloaded` normallaşdırılmasını ayrıca yoxla.
- ORDER read sübutu review DTO-da `familiarized`/`isRead` və ya uyğun Task Management `READ`/son READ action-ıdır. `isNew=false`, `MainDocExaminedByUser`, action-ın yoxluğu və mutation HTTP 200 təkbaşına read deyil. Ziddiyyətli boolean-lar rədd edilsin.
- Status, attachment envelope, actions, mutation response və hər poll-da təqdim edilən task/document/category kimliyi yoxlanılsın. Optional sahənin yoxluğu ilə verilən, amma yanlış/tipi pozulmuş sahəni ayır. Partial identity uyğunluğu bütöv başqa response-a icazə verməsin.
- Son oxunan capture qeydinə görə INTERNAL POST və ORDER downloaded PUT üçün real HAR sorğusu, həmçinin son read keçidləri bu arxivlərdə yoxdur; bəzi müqavilələr frontend mənbəyinə, terminal statuslar modeled testə əsaslanır. Bu fərq yeni hesabatda qalsın.

## 6. DOM, panel seçimi və extension mesajlaşmasını audit et

- Primary `data-testid="task-table"`, visible data region/table/tbody və legacy fallback yollarını ayrıca yoxla. Loading state, explicit empty placeholder, missing table və ambiguous table fərqli nəticə verməlidir. Head/footer, checkbox widget, side panel və nested table tapşırıq mənbəyi deyil.
- DOM committed key, host React props, nearest fiber və descendant key prioritetini saxla. Conflicting document/task/status/type reject edilsin; başqa modulun eyni taskId-si dedup ilə silinməsin. ID-də `.`/`..`, control character, encoding və böyük numeric precision ayrıca yoxlanılsın.
- Badge observer öz dəyişiklikləri ilə sonsuz rescan yaratmasın. Təkrar injection, characterData, React-only prop dəyişikliyi, DOM removal və disconnect zamanı interval/listener cleanup ölçülsün. Title-a əlavə badge mətni qarışmasın.
- Request-lər sender extension ID, panel URL-i, frame, tab və document səviyyəsində yoxlanılsın. Origin-ə suffix/substring ilə etibar etmə; `blob:https://avis2.taxes.gov.az/...` ilə başqa origin/scheme qarışmasın. Strict schema-dan unknown field, NaN/Infinity, fractional/negative tab, overlong name/url və invalid ticket keçməsin.
- Bridge correlation ID-si, gec/duplicate/wrong-id reply, iframe source, wrong origin və destroyed context sına. Eyni-origin portalın bridge-i görməsi mövcud trust modelidir; təsadüfi başqa səhifə/frame-in privileged API-yə çıxışı ilə bunu eyniləşdirmə.
- Manifest CSP, remote imports, eval/new Function, inline script, external connect və web-accessible resource ehtiyacını faktiki build-də yoxla. Sintetik zərərli title/name/error UI-yə `textContent`/React escaping ilə çıxmalı; `innerHTML` və URL atributu ilə script açılmamalıdır.
- `activeTab` istehsal axınını ayrıca yoxla. Host-permission əlavə edilmiş native test toolbar jestinin və müvəqqəti icazənin itirilməsi/bərpasının tam sübutu deyil. Üstünə geniş icazə əlavə etməklə real quraşdırma problemini gizlətmə.

## 7. HTTP, sessiya, status və mutation vəziyyətlərini ayır

- Request ardıcıllığı, exact method/path/body, `Authorization`, `x-authorization`, `X-Request-Id`, `Accept`, ayrıca `accepts` və optional encrypted device header-ləri sintetik serverdə yoxlanılsın. Real dəyərlər loga yazılmasın. Hər GET/PUT/POST-da fresh session oxunması qorunsun.
- `cache: no-store`, redirect rejection, HTTP 206/Content-Range rəddi, status/action/manifest üçün bütöv HTTP 200 müqaviləsi qorunsun. 200 login/error, 204 mutation, boş və whitespace body, wrong MIME, truncated JSON və contradictory fields sına.
- Content-Length malformed/negative/unsafe integer, body-dən böyük/kiçik, missing və compressed response halları ayrı olsun. Gzip/Brotli length açılmış byte count ilə müqayisə edilməsin; decoded stream limit qüvvədə qalsın. Header və body timeout ayrı ölçülsün.
- Portal idarəetmə JSON-u strict UTF-8 və duplicate-key rejection ilə parse edilsin; Unicode escape ilə eyni açar, dərin nesting, böyük string və trailing garbage daxil olsun. Typed interface-in olması runtime response-u doğrulamır.
- GET retry yalnız elan edilmiş sayda olsun; hər fayl cəhdindən əvvəl session/status, retry zamanı manifest də aktual yoxlansın. Retry prerequisite xətası transport retry catch-inə düşərək ikinci sorğu yaratmasın. 429/5xx və body read error-un faktiki retry davranışını sənədləşdir.
- Eyni sessiyada token refresh-ə icazə, başqa login-ə sticky stop qorunsun. Storage eventi eyni tabda həmişə yaranmır; request sərhədlərində fresh yoxlamanın əhatəsini göstər. Session change zamanı in-flight body tamamlanması save/read üçün yetərli deyil.
- Read əməliyyatı üçün vəziyyətlər ən azı məntiqən ayrı olsun: `not-sent`, `in-flight`, `accepted`, `confirmed`, `rejected`, `unknown`. Mövcud tip/statuslar bu fərqi daşımırsa konkret failure case əsasında genişləndir; sadəcə enum artırmaqla məsələni bağlama.
- Server request-i qəbul edib cavab itəndə və qəbul cavabından sonra confirmation fail olanda avtomatik resend olmasın. Sonrakı istifadəçi start-ında əvvəl aktual server vəziyyəti oxunsun. Client-only mexanizmlə server atomikliyinə və bütün tablar üzrə exactly-once-a zəmanət vermə.
- Stop dispatch-dən əvvəl yeni əməliyyatı bloklayır; artıq göndərilən mutation geri çağırılmır. Bu halda “əməliyyat göndərilmədi” mesajı faktiki request trace ilə uyğun gəlsin. Server response-u alınmadan run reset edilməsi əvvəlki işin taleyini gizlətməsin.
- Metadata son GET-i ilə mutation arasındakı TOCTOU server müqaviləsi olmadan tam bağlanmır. Etibarlı version/ETag/idempotency dəstəyi yalnız sübut varsa istifadə edilsin; uydurma header və retry ilə boşluğu örtmə.

## 8. Fayl bütövlüyü və format ayrımını dərindən yoxla

### 8.1. Metadata, ad və sənəd istisnaları

- Bütün `name`/`fileName` alias-ları, metadata `contentType`, HTTP MIME, `filename` və `filename*` birlikdə format tələbi yaradır. `.bin` alias daha güclü PDF/ZIP/BDOC bəyanını ləğv etməsin. İstisna müstəqil attachment metadata-sından gəlsin.
- `Content-Disposition` quoting, escaped quote, semicolon, dil etiketi, UTF-8/ISO-8859-1, duplicate parameter, malformed percent/byte və unsupported charset üzrə sına. Header parse xətası təsadüfi filename ilə örtülməsin.
- Format ilkin tam adda yoxlanılsın, sonra Windows basename sanitization tətbiq edilsin. Reserved device name, trailing dot/space, slash/backslash, ADS colon, çox uzun extension, Unicode/surrogate və UTF-8 240-byte həddi yoxlanılsın. Orijinal və actual basename hesabatda ayrıdır; tam lokal disk yolunu UI-yə sızdırma.
- Confidential alias-lar conservative birləşsin. Yanlış tipli privacy flag-i public sayma. Missing fileId üçün `id` fallback etmə. Duplicate metadata ilə faktiki fərqli fayl versiyalarını eyniləşdirmə.

### 8.2. Mətn, HTML, JSON, XML və Office

- Həqiqi sənəd və server rəddini eyni formatın iki müstəqil fixture-i ilə yoxla. JSON-da adi `error`, `description`, nested example və array olması təkbaşına server failure deyil; explicit error envelope/auth rejection ayrıca tanınmalıdır.
- HTTP 401 və aşkar session error bütün növbəni dayandırsın; adi permission/document failure növbəti bildirişi saxlamasın. 200/403/5xx daxilində XML/SOAP, JSON string/object/array, plain text, HTML title/body/custom element eyni semantikaya gətirilsin.
- UTF-8, BOM, UTF-16 LE/BE, wrong charset, uzun whitespace/comment, gec namespace, HTML fragment, block/inline text ayrımı və nonbreaking space yoxlanılsın. Tam sənəd baytları hash ilə dəyişməz qalsın; decoding yalnız inspection üçündür.
- Detached inert HTML parse script, event handler, iframe, image və xarici resurs yaratmasın. Native testdə script sentinel və bütün network sorğuları müşahidə edilsin. `innerHTML`-də görünməyən meta/style mətninin error detection-a təsirini yoxla.
- XHTML namespace-li XML, adi XML-də `title/form/body/header/table`, Word/Excel HTML və Office XML fərqli parser yollarında düzgün qalsın. HTML void element və entity-ni səhvən XML sintaksisindən keçirmə; korlanmış XML-i Office adı ilə qəbul etmə.
- RTF ANSI/original baytları saxlasın; balanced groups, hex/escaped symbols və `\bin` uzunluğu yoxlanılsın. RTF içindəki HTML nümunəsi portal login sayılmasın. Makro, embedded object və tam sənəd semantikası yoxlanmırsa açıq göstərilsin.

### 8.3. PDF, binary və arxivlər

- PDF header, EOF/startxref, xref ünvanı, truncated və boş body testləri qur. Bu yoxlamaları bütün PDF obyektlərinin parse/render/autentiklik təsdiqi adlandırma. Dəstəklənən legitimate PDF variantını konservativ heuristika rədd edirsə müstəqil ground truth ilə göstər.
- PNG/JPEG/GIF/TIFF, CFB/DOC/XLS, RAR/7z üçün real struktur yoxlaması ilə magic-only detection sərhədini inventarlaşdır. Mümkünsə sintetik faylı müstəqil decoder/parser ilə təsdiqlə; extension-a bütün decoder-ləri səbəbsiz əlavə etmə.
- DOCX/XLSX/ODF/EPUB container tələbləri, required part-lar və ZIP bütövlüyü birlikdə qorunsun. Adi ZIP və arbitrary HTML ilə Office formatını keçmək mümkün olmasın.
- ZIP üçün local/central record, CRC, compression method, encryption, flags, disk field, data descriptor, EOCD/trailing data, overlap, integer overflow və truncated entry sına. Declared ölçü yalan olsa da decompression budget işləsin.
- Həm raw, həm Unicode/CP437/extra-field adı təhlükəsiz olsun; absolute/traversal, boş komponent, control, backslash, duplicate/case-normalized alias və file-directory conflict araşdırılsın. Validatorun case siyasətini extraction/OS siyasəti ilə qarışdırma.
- ZIP64, şifrəli/multi-disk və dəstəklənməyən variantlar aydın rədd edilsin. Sərhəd kiçiltmək/böyütmək səssiz “unverified fallback” yaratmasın. Metadata xaric edilən faylın həqiqətən metadata olub-olmadığı yoxlanılsın.

### 8.4. BDOC və XMLDSig

- Yalnız signature XML-in parse olması yetərli deyil: canonical SignedInfo, hər reference digest, key-certificate uyğunluğu, SigningCertificate digest-i, RSA nəticəsi və bütün payload coverage birlikdə doğru olsun.
- XML ID uniqueness, DTD/entity rejection, namespace scoping, direct-child cardinality, duplicate SignatureValue/KeyInfo, wrapping, encoded fragment/path, external URI və unsupported transform sına. İmzaya baxarkən xaricə network çıxışı olmasın.
- C14N-də namespace inheritance, default namespace reset, attribute sorting/escaping, xml:* inheritance, Unicode/newline və seçilmiş node scope üçün müstəqil expected nəticə istifadə et. Test imzasını eyni səhv canonicalizer ilə yaradıb doğrulamaq yetərli oracle deyil.
- DER uzunluğu/tag/sequence, INTEGER padding, RSA modulus/exponent, malformed base64, digest/method mismatch və certificate key fərqi yoxlanılsın. Kripto API reject-i task/file səviyyəsində idarə edilsin, qlobal unhandled rejection yaratmasın.
- Hazırda ilk uyğun direct `META-INF/signature*.xml` yoxlanır; əlavə imzalar, `mimetype`, manifest və signature metadata payload coverage-dən xaricdir. Bu müqavilənin yaratdığı məhdudiyyəti və yol/alias bypass riskini ayrı yaz. Bütün sertifikatın hüquqi etibarı və ya revocation barədə yeni iddia etmə.

## 9. Native endirməni və lifecycle-ı ayrıca qəbul et

- Download start cavabı uğurlu completion deyil. Native API ID, `onCreated`, `onChanged`, `search` və final metadata event sırasından asılı olmadan eyni nəticə verməlidir. Poll ilə gec event yarışını fake timer və native Chromium-da yoxla.
- Ticket tab/document/URL ownership-i, bir tab üçün active watch və toplam watch limiti qorunsun. Yeni document köhnə ticket-i gözləyə, cancel edə və ya uğurunu öz task-ına yaza bilməsin. Ticket expired/cancelled olanda gec callback uğur yaratmasın.
- Completion-dan sonra actual suffix, byte count, file size və deletion state yoxlanılsın. Brauzerin legitim `uniquify` adını qəbul et; `.xls → .htm` kimi format dəyişməsini uğur sayma. Byte-identical opaque Blob yalnız saxlama MIME-sidir; inspection/report orijinal MIME-ni saxlasın.
- API start-dan əvvəl Stop, ID gözlənərkən Stop, ticket gəldikdən sonra Stop, completion ilə eyni anda Stop və session change ayrı test edilsin. Cancel-by-owned-URL gec ticket boşluğunu bağlasın. Tamamlanmış faylı istifadəçi icazəsi olmadan silmə.
- Worker restart/discard/update, tab reload/close və başqa route-da Stop axınını test et. Mövcud fail-closed davranışda təsdiq itərsə read getməməlidir. Avtomatik resume əlavə etmək ayrıca davamlı state/idempotency müqaviləsi tələb edir.
- Blob URL, watch map, interval, timer, message/storage listener və badge observer-lərinin success/error/timeout/cancel yollarında sərbəstləşdiyini ölç. Tək uğurlu run-un heap-i leak olmadığını sübut etmir.
- Native sınaqda endirilmiş disk baytlarını mənbə fixture SHA-256/ölçüsü ilə müqayisə et. Production-un HTTP hash + browser completion yoxlamasını diskdən müstəqil rehash kimi yazma.

## 10. Limit, performans və cavabvermə büdcəsini çıxar

Aşağıdakı dəyərlər hazırlıqda görünən başlanğıcdır; cari koddan yenidən təsdiqlə. Hər hədd üçün nəyi qoruduğunu, nə vaxt tətbiq olunduğunu, limit−1/limit/limit+1 davranışını və istifadəçinin gördüyü nəticəni yaz.

| Sərhəd | Başlanğıc dəyər | Audit sualı |
| --- | --- | --- |
| Bir faylın decoded body-si | 250 MiB | Stream/declared length, bytes+Blob+hash kopyaları və aggregate RAM |
| ZIP/binary inspection | 100 MiB; ZIP compressed və toplam açılmış data | Yalan ölçü, decompression bomb, verification fallback |
| Portal JSON/strukturlaşdırılmış mətn/RTF | 32 MiB | Parse/decode/DOM allocation, prefix ilə bütün body ayrılığı |
| ZIP entry sayı | 10 000 | Entry count, çox kiçik fayl, O(n²) davranış |
| Signature XML | 2 MiB, 20 000 element, 64 depth | Limit parserdən əvvəl/sonra harada tətbiq olunur |
| Error-envelope traversal | 8 səviyyə | Dərin explicit auth, false positive və sənəddə görünən məhdudiyyət |
| HTTP headers / body | 15 / 60 saniyə | Hər cəhd və toplam task vaxtı, hazır stream CPU dövrü |
| GET retry | 1 əlavə cəhd; 900 ms backoff | Prerequisite, Stop/session və body error fərqi |
| Server confirmation | 8 cəhd; 650 ms interval | GET vaxtları daxil faktiki müddət, mutation təkrarının olmaması |
| Tracker start / completion | 10 / 120 saniyə | Gec API ID, lost event və timeout sonrası cancel |
| Engine bridge start / wait / cancel | 15 / 125 / 5 saniyə | Müxtəlif timeout-ların race və cleanup nəticəsi |
| Tracker poll / settled cleanup | 1 saniyə / 30 saniyə | Worker lifecycle, orphan watch və interval sayı |
| Tracker capacity | 100 watch; tabda bir active watch | Settled/expired yerlər, çox tab və səhv ownership |
| Stop/session polling | `timed` daxilində 100 ms | Sync CPU və adi delay bu zəmanətə daxil deyil |
| UI interval / seçilmiş sıra limiti | 0.1–60 s; 1–100 000, allTasks ayrıca | Rounding, Infinity/fraction, snapshot sayı və real DOM sərhədi |
| Download adı | 240 UTF-8 byte engine; schema 250 char | Unicode/extension və control/path uyğunluğu |
| Vitest paralelliyi | 4 worker | Windows RAM, test izolə edilməsi və timeout səbəbi |

- `slice`, `substring`, regex prefix, recursive traversal, queue/result array və legacy alias retention-u da inventarlaşdır. Hər limit artırılması üçün real ehtiyac və ölçü olsun; hamısını söndürmə.
- 100/1 000/uyğun böyük sayda sintetik task, qarışıq file ölçüləri, uzun title və çox alias ilə throughput, peak memory, poll və observer xərclərini ölç. 100 000 ayar həddi bütün həmin sətirlərin browser RAM-da yaxşı işlədiyi vədi deyil.
- Böyük faylın HTTP buffer, concat, Blob, decode, DOM, ZIP entry və crypto input nüsxələrini birlikdə qiymətləndir. Bir fayl limiti toplam proses memory cap-i deyil. Streaming/refactoring yalnız faktiki bottleneck və invariantlara uyğun olsun.
- Limitə yaxın parse/crypto/decompression sınaqlarını ayrıca kill edilə bilən test prosesində watchdog ilə apar. OOM-a qədər nəzarətsiz yük yaratma. Stop latency, event-loop gecikməsi, p50/p95 müddət və peak memory yalnız ölçülübsə hesabatda dəyər alsın.
- Təkrar start/stop, SPA, panel aç/bağla və download error dövrələri üçün bounded soak apar; məsələn 30–60 dəqiqəlik sintetik profil. Seçilən müddəti, seed, task/file sayını, browser build və artım trendini yaz. Daha qısa testdən bütün gün problemsiz iş nəticəsi çıxarma.

## 11. Popup, dashboard, settings və diaqnostika

- Ayarlar yüklənmədən Start açılmasın. Missing settings default-u, malformed persisted settings fallback-i və storage read/write failure ayrıca göstərilsin. Save fail-dən sonra “saxlandı” olmasın. Default fallback məhsul müqaviləsinə uyğundursa onu təkbaşına bug sayma.
- Pending Save/Start zamanı controls kilidli qalsın; gec response sonrakı istifadəçi dəyişməsini əvəz etməsin. Checkbox, interval, sayı və allTasks çevrilməsi eyni sxemlə işləsin. Ayar save və start fərqli tab/paneldə yarışanda deterministik nəticə olsun.
- Poll-lar ardıcıl və generation ilə qorunsun. Start/Stop sonrası köhnə poll yeni running/error/summary-ni əvəz etməsin. Transport error bərpa ediləndə silinsin, amma ayrıca validation/action error örtülməsin. Panel bağlanması/unmount cleanup etsin.
- Qlobal dayandırma, task xətaları ilə normal növbə tamamlanması, successful no-op, read/busy skip və unconfirmed mutation düzgün Azərbaycan dilində təqdim edilsin. `processed`, `downloaded`, `triggered`, `completed`, `skipped` sayları faktiki hadisələrlə uzlaşsın.
- Queue işləyərkən Stop əlçatan olsun; yalnız page route dəyişməsi onu gizlətməsin. Bağlanmış tab, itmiş activeTab icazəsi və expired session üçün istifadəçi nə etməli olduğunu başa düşsün; raw token, server HTML və şəxsi başlıq error-a köçürülməsin.
- Popup və dashboard üçün klaviatura/focus, label/role/alert, disabled vəziyyəti, ekran oxuyucu məntiqi, 320–1440 px, zoom/DPI və uzun mətn yoxlanılsın. Sintetik ekranları vizual yoxla; contrast hesabı bütün accessibility qəbulunu əvəz etmir.
- Texniki detallar diaqnostikada lazımi həddə qalsın. Sadə istifadə axınını internal endpoint/crypto terminləri ilə doldurma. Məhsul qərarına təsir edən “oxunma təsdiqlənmədi” və “fayl tam yoxlanmadı” fərqi isə gizlədilməsin.

## 12. Məxfilik, dependency və repository keyfiyyəti

- Mənbə/test/fixture/build/ZIP üçün credential, private key, HAR/MHTML, document bytes və şəxsi metadata sızmasını yoxla. Match tapılanda dəyəri konsola çıxarma; yalnız kateqoriya, mənbə yolu və say saxla. Generic pattern scan tam məxfilik sübutu deyil.
- `inspect-attachment-captures.py` raw faylı yazır, `package-release.py` optional capture dəyərləri ilə leak check edir. `--capture-index`/`--archive` verilməyibsə “47 real nümunə yoxlanıb” kimi keçmiş sayları təkrarlama. Sintetik-only və private-corpus scan nəticələri ayrı olsun.
- HAR-dan yalnız tələb olunan response bytes və seçilmiş safe response header-lər götürülsün. Request headers/cookie/token heç vaxt modeled serverə və ya browser profile-a daşınmasın. Capture alınması/hazırlanması xarici servisə upload tələb etmir.
- `package.json`/lockfile pin-lərini, Node engine, WXT/Vite build, React adapter, Zod schema və Playwright browser uyğunluğunu yoxla. `npm ci` lockfile-ı səbəbsiz dəyişməsin. Lazım olmayan major upgrade və `npm audit fix --force` etmə.
- Cari vulnerability/upstream API barədə iddia edəcəksənsə həmin tarixdə rəsmi mənbəni yoxla; advisory, installed version, runtime reachability və dev-only exposure fərqini yaz. `npm audit` nəticəsi bütün məhsulun təhlükəsiz olduğunun sübutu deyil; network yoxdursa `not-run/blocked-external` saxla.
- İstehsala daxil olan dependency code, license/notice və upstream source provenance tələblərini faktiki fayllardan yoxla. `tests/fixtures/upstream/source.json` pin-i və hash/tree müqaviləsini dəyişdirib testi “yaşıllaşdırma”. Köhnə runtime bug-ını parity naminə geri gətirmə.
- TypeScript strict/noUncheckedIndexedAccess, unsafe cast, catch unknown, duplicated schema/routing, dead path və test-only helper-ləri araşdır. Struktur dəyişiklik konkret test olunmuş problemi həll etsin; bütün monoliti mexaniki parçalamaq əsas məqsəd deyil.
- Yeni lint ignore, test skip, timeout artımı və dependency override hər biri konkret səbəb və sübut tələb edir. Testi zəiflədərək, təhlükəsizlik guard-ını çıxararaq və ya regression-u fixture-dən silərək pass alma.

## 13. Yoxlama matrisi və test strategiyası

Əvvəl baseline, sonra təsdiqlənən davranış üçün əvvəlki kodda failing reproduksiya, sonra fix və uyğun regressiya. Aşağıdakı matrisi real test adı/ID, sübut yolu, pass/fail/not-run və qalıq əhatə ilə doldur. Sənəd/stil dəyişikliyi üçün implementasiyanı təkrarlayan test yazma.

| Sahə | Minimum ssenari | Ölçülən nəticə |
| --- | --- | --- |
| Start/permission | Düzgün/səhv origin/route, no session, no activeTab, closed tab | İcazəsiz start və yeni sorğu yoxdur |
| Document binding | Probe/injection/launch arasında reload, documentId fallback | Yeni document köhnə launch/config almır |
| Concurrency | Eyni tabdan iki panel; iki tabdan eyni task; worker restart | Sənədləşdirilmiş scope-da təkrar run/mutation yoxdur |
| Settings | Load/save fail, malformed persisted data, gec save/start | UI və persistent config dürüstdür |
| Selection | Filter/limit/read/busy/unknown/empty/loading/virtual rows | Düzgün sıra və say; scope-dan kənar GET yoxdur |
| Identity | Fərqli documentId/taskId/taskNumber; poll-da dəyişən kimlik | Başqa task-a save/read yoxdur |
| Privacy aliases | Conflicting flags, duplicate ID, missing fileId | Məxfi/fileId-siz fayla GET və read yoxdur |
| Sessiya | Refresh, different login, logout→restore, 401 və explicit 403/5xx | Sticky global stop; retry/save/read yoxdur |
| HTTP | Redirect, 206, Content-Range, truncated/encoded/slow body | Natamam və gec cavab uğur olmur |
| JSON control | Duplicate escaped keys, UTF-8 pozulması, invalid schema | Invalid status/action/ack təsdiq sayılmır |
| Retry | 429/5xx, manifest/status change during backoff | Hər yeni GET aktual prerequisite ilə |
| Format positive | HTML/XHTML/JSON/XML/text/CSV/RTF/Office/PDF/images/archives | Qəbul edilən sənədin baytları dəyişməz |
| Format negative | Eyni formatda auth/error, malformed/truncated/mismatch | Xəta sənəd kimi saxlanmır; doğru lokal/qlobal stop |
| Encoding | BOM/no-BOM, UTF-16, wrong charset, uzun prefix/namespace | False reject/accept ölçülür; decode sənədi dəyişmir |
| ZIP | CRC/descriptor/overlap/path/Unicode/size/count/encryption | Invalid container fallback ilə keçmir |
| BDOC | Digest/key/cert/reference/namespace/ID tampering, unsigned payload | Yanlış kriptoqrafik uğur yoxdur |
| Native download | Early/late/missing event, search race/fail, suffix/size/delete | Yalnız real completion file success-dir |
| Cancel | HTTP/body/delay/verify/start-ticket/download/poll/dispatch | Yeni iş bloklanır; in-flight nəticə dürüstdür |
| Four modules | Hər birində positive və failure+next-task axını | Düzgün method/path/body/action və read confirmation |
| ORDER | MAIN_SIGN missing, downloaded false, familiarized, busy/read race | Complete yalnız bütün şərtlərlə |
| Mutation | Qəbul+poll fail, network uncertainty, invalid ack, Stop sonrası cavab | Resend yoxdur; status uğur/“göndərilmədi” uydurmur |
| Manifest changes | Before GET/retry/save/after disk/before mutation | Stale list read-ə icazə vermir |
| Queue result | Bir neçə lokal xəta + uğurlu task; bütün fail; boş seçim | Sıra davamı və summary sayları doğrudur |
| Lifecycle | SPA/reload/close/discard/SW restart/panel reopen | Təsdiqsiz read, sonsuz wait və stale UI yoxdur |
| UI | Keyboard/focus/zoom/narrow/long text/late response | Start/Stop və nəticə aydın və əlçatandır |
| Load | Limit±1, çox file/task, təkrar start/stop, bounded soak | RAM/CPU/latency/cleanup faktiki ölçülür |
| Privacy | Sintetik secret sentinel və optional private needle scan | Secret/document production-a keçmir |
| Release | Version/manifest/member hash/CRC/extract-load/old ZIP hash | Test edilən artefakt təhvil verilənlə eynidir |

- Unit testlərdə fake timers/random/crypto/network patch-ləri cleanup olunsun. `maxWorkers=4` borcunu timeout-ları artıraraq örtmə. Yeni failure-in environment və məhsul səbəbi ayrılsın; flaky test “sonuncu cəhd keçdi” ilə bağlanmasın.
- Mənbədən helper çıxarılması dərin parser/limit testinə yarayır, amma launch/bridge/state wiring üçün tam engine və native build işləsin. Hər ciddi qüsur üçün son API/download/mutation sərhədində assertion olsun.
- Fixture creator və validator eyni yanlış oracle-a güvənməsin. Golden bytes, müstəqil decoder, əvvəlcədən hesablanmış digest və request trace istifadə et. Format fuzz/metamorphic testləri deterministik seed və ölçü/time həddi ilə qur.
- Mövcud test adı/sayı ssenarinin əhatə sübutu deyil. Testin hansı production branch-i və hansı invariantı müşahidə etdiyini yaz. Coverage aləti varsa branch coverage köməkçi metrikdir; 100% rəqəmi təhlükəsizlik zəmanəti deyil.
- Focused testlərdən sonra `npm run verify` bütöv zəncir kimi tamamlanmalıdır. Bu zənciri eyni build/output/profile qovluğunu yazan başqa testlərlə paralel işlətmə. Keçmiş yoxlamaları yeni kod dəyişməyibsə səbəbsiz təkrar etmə.

## 14. Native browser, capture replay və canlı qəbulun sərhədləri

### 14.1. Native Chromium

- Dörd mövcud browser skripti yığılmış `.output/chrome-mv3` nüsxəsini native Chromium-a yükləsin. Hər testin ayrıca disposable profili və download qovluğu olsun; istifadəçinin gündəlik Chrome profilinə toxunma.
- Bütün AVIS sorğuları modeled fixture-lə cavablansın, gözlənilməyən sorğu abort/failure olsun. Synthetic auth istifadə et. Yerli fixture server və ya interception sıradan çıxanda canlı AVIS-ə fallback etməsin.
- Native host grant yalnız scratch nüsxədə tətbiq olunur. Production manifest icazələri testdən əvvəl/sonra yoxlanılsın. Native result-da bu fərq açıq yazılsın; ayrıca unchanged production nüsxəsi ilə activeTab/onboarding qəbulunu tamamla.
- Hər modulda həm uğurlu, həm xətalı bildirişdən sonra növbəti uğurlu bildirişi işlət. Disk SHA-256/size/name və read dispatch ardıcıllığına bax. File fetch başlanması/native ID alınması completion əvəzi deyil.
- Console errors, page errors, worker errors, unhandled rejection və unexpected network ayrıca toplanıb təhlil olunsun. Private replay zamanı raw console/report obyektlərini persistent loga kor-koranə dump etmə.
- Production ZIP-i unikal qovluğa çıxarıb həmin çıxarılmış extension-u synthetic portal axınında yüklə. Eyni mənbədən build testinin ZIP extraction/inclusion xətasını qaçırmadığını göstər. Temporary host grant lazımdırsa yenə ayrı nüsxə və qeydə alınmış manifest fərqi istifadə et.

### 14.2. Şəxsi capture replay

- Mövcud lokal girişlər varsa əvvəl ölçü/hash və HAR/raw member uyğunluğunu yoxla. Original response byte-ları qaytar; text re-encode ilə “eyni sənəd” yaratma. ZIP CRC və qeydə alınan byte count ayrıca tutuşdurulsun.
- Yeni arxivlər üçün `scripts/inspect-attachment-captures.py`-nin `--output` parametrini unikal ignore edilmiş `.migration` qovluğuna yönəlt. Köhnə extract-in üzərinə yazma. Yalnız extractor-un seçdiyi safe response header-lər replay-ə keçsin.
- `AVIS_ATTACHMENT_CAPTURE_INDEX`, `AVIS_EXAMINEDOC_FIXTURE` və köhnə korpus üçün `AVIS_CAPTURE_ROOT` fərqli girişlərdir. Hansının işlədiyini test çıxışında təsdiqlə. Mövcud olmayan korpusun yerinə uydurma sənəd qoyub “capture replay keçdi” yazma.
- Capture son read statusunu daşımırsa uğurlu/failing confirmation modeled-dir. İstifadəçinin screenshot-u HTTP body və ya son server vəziyyətinin əvəzi deyil. Mənbə frontend müqaviləsi, real HAR, raw bytes və model nəticəsi ayrıca izlənilsin.
- Private sənədlər, həqiqi task title/ad/ID və tokenlər committed fixture, audit markdown, screenshot və release ZIP-ə düşməsin. Açıq hesabatda synthetic ID, format, count, ölçü və uyğun fingerprint kifayətdir.

### 14.3. Canlı AVIS

Canlı mühit və uyğun icazə varsa istifadəçi öz brauzerində sessiyanı aktiv edir; agent capture credential-ı ilə login etmir. Səlahiyyətləndirilmiş seçilmiş bildiriş üçün:

1. Production manifest-li extension, activeTab jesti, doğru tab, task növü və version təsdiqlənir.
2. İstifadəçinin seçdiyi task və qoşma metadata-sı portalda görünənlə uyğun olur; real məzmun audit loguna köçürülmür.
3. Endirmə native Chrome-da tamamlanır, faylın adı/ölçüsü və istifadəçinin açdığı sənəd uyğun olur; təhlükəli sənəd avtomatik açılmır.
4. Həmin modulun downloaded/action/read ardıcıllığı və son server read vəziyyəti yoxlanılır. Sadəcə HTTP 200 və panel yazısı canlı qəbul sayılmır.
5. Stop və adi xəta axını istifadəçi işinə zərər verməyən seçilmiş ssenaridə yoxlanır; canlı serverə failure flood və sintetik mutation göndərilmir.

Canlı sessiya/icazə yoxdursa bütün offline iş davam edir. Qəbul `NOT RUN / blocked-external` qalır; tələb olunan konkret mühit və ssenari yazılır. “Native Chromium keçdi” nəticəsi “canlı AVIS təsdiqləndi” kimi təqdim edilmir.

## 15. Təkrar icra oluna bilən əmrlər, sübut və release

### 15.1. İnventar və alətlər

Nümunələr **repo kökündən Windows PowerShell** üçündür. Mövcud shell/executable yollarını təsdiqlə. System `$HOME`/`$CODEX_HOME` dəyişənlərini task üçün istifadə etmə.

```powershell
git status --short
git branch --show-current
git rev-parse HEAD
git ls-files
node --version
npm --version
python --version

$extensionRoot = (Get-Location).Path
$extensionRunId = Get-Date -Format 'yyyyMMdd-HHmmss-fff'
$extensionAudit = Join-Path $extensionRoot ('test-results\master-audit-' + $extensionRunId)
New-Item -ItemType Directory -Path $extensionAudit -ErrorAction Stop | Out-Null
```

Asılılıqların qurulması lazım gəldikdə lockfile ilə `npm ci` istifadə et. Lokal Chromium yoxdursa repo-nun pinned Playwright aləti ilə quraşdır:

```powershell
npm ci
if ($LASTEXITCODE -ne 0) { throw 'Asılılıqlar qurulmadı' }
npx playwright-core install chromium
if ($LASTEXITCODE -ne 0) { throw 'Chromium quraşdırılmadı' }
```

Quraşdırma artıq uyğun vəziyyətdədirsə bunu hər dəfə təkrarlama. `AVIS_CHROMIUM_EXECUTABLE` alternativ native binary yolunu qəbul edir; env dəyəri sintetik auth və ya credential saxlamasın. Heç bir mərhələ Firefox quraşdırılması/build-i tələb etmir.

### 15.2. Köhnə sübutları qoru

Mövcud skriptlər sabit çıxış yollarına yazır:

| Skript | Cari çıxış |
| --- | --- |
| Browser smoke | `test-results/browser-report.json` və əlaqəli screenshot-lar |
| Browser regressions | `test-results/browser-audit-regressions.json`, failure diaqnostikası |
| Dashboard | `test-results/dashboard-audit/` |
| Attachment browser | `test-results/reaudit-browser-attachments.json` |
| Upstream audit | `test-results/upstream-audit.json` |
| Packager | `test-results/reaudit-{version}-packages.json` |

Dəyişikliksiz baseline-dan əvvəl bu yolların mövcud məzmunsuz/sintetik sübutlarını seçilmiş siyahı ilə audit run-un `previous-evidence` hissəsində qoru. Şəxsi output varsa ignore edilmiş private sərhəddə qalsın, açıq auditə qatılmasın. Baseline nəticəsini dərhal ayrıca saxla. Sonra ehtiyac varsa skriptlərə açıq run/output-directory parametri əlavə edib sənədləşdir; mövcud olmayan parametrin artıq işlədiyini fərz etmə. Köhnə tarixli hesabatı yeni testlə səssiz əvəz etmə.

### 15.3. Baseline və final verify

```powershell
npm run verify 2>&1 | Tee-Object -FilePath (Join-Path $extensionAudit 'baseline-verify.log')
$extensionBaselineExit = $LASTEXITCODE
```

Baseline exit kodunu, faktiki test/skip sayını və mərhələ nəticələrini qeyd et; uğursuzluq sonrakı reproduksiya işinə girişdir. Düzəliş zamanı uyğun focused testlər işlədilsin, məsələn mövcud test adı ilə `npm test -- tests/download-tracker.test.ts`. Son kod üçün:

```powershell
npm run verify 2>&1 | Tee-Object -FilePath (Join-Path $extensionAudit 'final-verify.log')
$extensionVerifyExit = $LASTEXITCODE
if ($extensionVerifyExit -ne 0) { throw 'Yekun verify keçmədi; release hazır deyil' }
```

`verify` TypeScript → Biome → Vitest → Chrome production build → smoke/regression/dashboard/attachment Chromium skriptləri ardıcıllığıdır. Yalnız son browser skriptinin exit kodunu bütöv zəncir nəticəsi kimi göstərmə. Suite skip-lərini sıfır uğursuzluq sayı arxasında gizlətmə. Son runtime/config/test dəyişikliyindən əvvəlki verify yekun sayılmır.

Private replay mövcuddursa **verify-dən əvvəl** doğru girişləri qur. Aşağıdakı extract əmri yalnız hər iki fayl lokal mövcuddursa və extractor məzmun çıxışı araşdırılıbsa istifadə edilir:

```powershell
$extensionAvisArchive = 'C:\Users\Acer\Downloads\avis.zip'
$extensionExamineArchive = 'C:\Users\Acer\Downloads\avis-examinedoc.zip'
$extensionCaptureDir = Join-Path $extensionRoot ('.migration\master-audit-captures-' + $extensionRunId)
if ((Test-Path -LiteralPath $extensionAvisArchive) -and (Test-Path -LiteralPath $extensionExamineArchive)) {
    python scripts/inspect-attachment-captures.py $extensionAvisArchive $extensionExamineArchive --output $extensionCaptureDir
    if ($LASTEXITCODE -ne 0) { throw 'Capture bütövlüyü təsdiqlənmədi' }
    $env:AVIS_ATTACHMENT_CAPTURE_INDEX = Join-Path $extensionCaptureDir 'index.json'
    $env:AVIS_EXAMINEDOC_FIXTURE = Join-Path $extensionCaptureDir 'examinedoc-fixture.json'
}
```

Yollar mövcud deyilsə environment-də qalmış köhnə env-ləri də yoxla; sessiyanın əvvəlki dəyərlərini qeyd edib lazım gəldikdə bərpa et. Source-only və raw replay nəticəsi qarışmasın. Köhnə upstream klonu varsa `npm run audit:upstream -- .migration/source-review` əlavə provenance yoxlamasıdır; həmin klon yoxdursa embedded snapshot testləri yenə qalır, alətin keçdiyini iddia etmə.

### 15.4. Chrome release müqaviləsi

- Runtime/build dəyişibsə yeni patch version seç; cari ZIP-i eyni adla dəyişmə. `package.json`, lockfile root metadata, `wxt.config.ts`, generated manifest, release README və test gözləntiləri uyğun olsun. `AVIS V11`/legacy window alias-ları semver deyil; onları kor-koranə release version-u ilə əvəz etmə.
- Versiya dəyişikliyi final verify-dən əvvəl olsun. Build cleanliyi və stale member-lər yoxlanılsın; cleanup yalnız təsdiqlənmiş generated target-ə aid olsun. Windows-da recursive silmə/köçürməzdən əvvəl absolute yolun workspace sərhədini təsdiqlə və native PowerShell `-LiteralPath` istifadə et.
- Required paket aləti **`python scripts/package-release.py`**-dır. `npm run zip` və manual ZIP əsas release yoxlamasını əvəz etmir. Python optimization rejimini və packager-in precondition-larını yoxla; guard-ları söndürərək paket hazırlama.

```powershell
python scripts/package-release.py
if ($LASTEXITCODE -ne 0) { throw 'Chrome release paketi yoxlanmadı' }
```

Private replay aktivdirsə uyğun scan arqumentləri ilə bu variantı işlət; eyni final build-i səbəbsiz iki dəfə paketləmə:

```powershell
python scripts/package-release.py --capture-index $env:AVIS_ATTACHMENT_CAPTURE_INDEX --archive $extensionAvisArchive --archive $extensionExamineArchive
if ($LASTEXITCODE -ne 0) { throw 'Chrome paketi və private-data yoxlaması keçmədi' }
```

- Mənbə fingerprint-i, toolchain/browser, verify exit, build member hash-ləri, ZIP member list/CRC/SHA-256/byte size, version və run ID bir validation qeydinə bağlansın. Test edilən build-lə ZIP-in bütün üzvləri byte-identical olsun. Çıxarılmış paket smoke-u da həmin ZIP hash-inə aid olsun.
- Production manifest MV3, düzgün entrypoint/action və dəqiq icazə dəsti daşısın. `host_permissions`, Firefox metadata, source map, test profile/fixture, private capture və credential build/ZIP-də olmasın. Packager-in `.js/.css/.html` suffix allowlist-i öz-özünə bütün private sızmanı tutmur; yeni legit asset lazımdırsa allowlist-i əsaslandırılmış şəkildə dəyiş.
- `releases/SHA256SUMS.txt`-də əvvəlki paketləri hash ilə təsdiqlə, yeni sətri əlavə et. Tarixi Firefox ZIP-ləri daxil olmaqla köhnə artefaktlar byte-identical qalsın. Cari version ZIP-i başqa build-dirsə mismatch-i söndürmək əvəzinə yeni version və sübut yarat.
- README/quraşdırma təlimatı hazır version-u, Load unpacked/Reload və AVIS tabının yenilənməsini göstərsin. Lokal/native/mock/capture/live sərhədi release qeydində də eyni olsun. Mağaza publish, push və merge etmə.

## 16. İcra mərhələləri və təhvil

İşi yoxlana bilən hissələrə böl və hər mərhələdə tapıntı reyestrini yenilə:

1. Cari source fingerprint, dirty-tree qorunması, inventory, baseline və source/test/flow matrisi.
2. Identity/session/privacy və mutation/download sərhədlərində P0/P1 reproduksiya və fix.
3. Dörd modul müqaviləsi, manifest revalidation, queue continuation və uncertain nəticə semantikası.
4. Format/text/ZIP/BDOC, native completion, lifecycle/Stop və limit/performance yoxlamaları.
5. Popup/dashboard/settings/badge, accessibility, test harness, dependency və cari sənədlərin uyğunluğu.
6. Son source-dan verify, Chrome ZIP, extracted-package smoke, hash/privacy və əvvəlki artefaktların qorunması.
7. İcazə və mühit varsa canlı qəbul; yoxdursa konkret `blocked-external` ssenarilər və lokal nəticə.

Repo-nun genişliyi sənə yalnız attachment parser-də dayanmağa əsas vermir. Hər sahə üçün coverage/status yaz, bütün təsdiqlənən problemləri uyğun prioritetlə aradan qaldır. Uyğun işləri davam etdir; xarici mühit tələb edən bir ssenari qalan lokal fix/build/test-i saxlamasın. Adi texniki qərar üçün təkrar icazə istəmə. Məhsul müqaviləsinin dəyişməsi həqiqətən lazım olarsa problemi, alternativi və konkret nəticəni əvvəl hazırla, yalnız həmin qərarı dəqiqləşdir.

Az sayda aydın artefakt saxla:

- `docs/audits/<run-id>/AUDIT.md`: əhatə/inventar, invariant/test matrisi və bütün tapıntıların reyestri. Eyni nəticəni çoxsaylı yeni markdown-a parçalama.
- Həmin yerdə `IMPLEMENTATION.md`: konkret davranış dəyişiklikləri, səbəb, test, release və qalan məhdudiyyətlər; sadə auditdə bunu əsas hesabatla birləşdirmək olar.
- Ignore edilmiş `test-results/master-audit-<run-id>/validation.json` və loglar: source/build/ZIP fingerprint-ləri, əmrlər/exit kodları, pass/fail/skip/not-run, native və optional capture nəticələri. Real sənəd, token və şəxsi metadata daşımayan xülasə saxla.
- Uyğun production fix və mənalı regression testləri; final Chrome ZIP, checksum və cari release təlimatı.

Validation-da `passed`, `failed`, `not-run`, `blocked-external`, `not-applicable` ayrı olsun. Alət yoxdursa və ya test işləməyibsə onun nəticəsini boş uğur kimi yazma. Native mock, raw replay və canlı server qəbulunun hər birinə ayrıca status ver.

İş yalnız bunlar yerinə yetəndə **lokal tamamlanmış** sayıla bilər:

- Bütün əhəmiyyətli repo sahələri inventar/coverage-də görünür; açıq tapıntılar risk, sübut və səbəblə qeyd edilib. Təsdiqlənmiş P0/P1-lər düzəldilib və uyğun davranış testi ilə yoxlanıb; açıq qalıbsa “tam hazır” iddiası yoxdur.
- Dörd task növü üçün tam synthetic/native axında doğru attachment → native disk completion → server downloaded/action → tək read mutation → doğru terminal confirmation sübut edilir.
- Yanlış identity/session, məxfi və natamam fayl, metadata dəyişikliyi, rejected download, Stop və uncertain mutation üçün mənfi dispatch meyarları qorunur; adi task xətasından sonra növbə davam edir.
- Son source fingerprint-dən `npm run verify` exit 0 ilə keçib; skipped və canlı olmayan yoxlamalar dürüst göstərilib. Native test həqiqi yığılmış Chrome extension-u işlədib.
- Son Chrome ZIP `python scripts/package-release.py` ilə hazırlanıb; manifest, üzvlər, CRC, SHA-256, private-data sərhədi və extracted-package qəbulunun sübutu var. Firefox build/paketi yaradılmayıb, əvvəlki ZIP-lər dəyişməyib.
- Sənədlər, UI statusları, limitlər və release qeydi faktiki implementasiya və sübutla üst-üstə düşür; köhnə uğursuz nəticələr və tarixi auditlər qorunub.

Heç bir test dəsti proqramda bütün mümkün qüsurların yoxluğunu sübut etmir. Məqsəd bütün əhatə olunan real problemləri tapıb bağlamaq, qalan qeyri-müəyyənliyi ölçmək və onu istifadəçidən gizlətməməkdir.

Son cavabı qısa ver: əsas düzəlişlər, faktiki test/native nəticəsi, Chrome ZIP-in yolu/versiyası/hash-i və qalan real məhdudiyyətlər. İşlədilməyən yoxlamaya “keçdi”, modelə “canlı AVIS”, HTTP hash-ə “production disk rehash”, köhnə summary-yə “cari mənbə təsdiqi” yazma.

**İndi cari repo-nu oxu, dəyişikliksiz baseline-ı qeydə al və bu tapşırığı reproduksiya, düzəliş, yoxlama və yalnız Chrome MV3 lokal təhvili ilə tamamla.**
