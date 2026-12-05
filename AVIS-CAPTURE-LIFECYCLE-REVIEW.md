# AVİS araşdırmasının təkrar tətbiqi — 2.2.8

5 dekabr 2026 tarixində `catched/catcher-AI-f2aada23` araşdırması mövcud 2.2.7 kodu ilə yenidən tutuşduruldu. Əhatə AVİS-in dörd dəstəklənən endirmə/oxunma axınıdır: `AdminDocReview`, `ExamineDoc`, `IntDocExamine`, `OutDocExamine`. Başlanğıc `npm run verify` 715 test / 25 fayl, Chrome build, native Chromium smoke və 85 əlavə brauzer ssenarisi ilə keçdi.

`catched/catcher-c4975e75-AI` ayrı `hesabat.taxes.gov.az` saytına aiddir. Həmin saytın funksiyaları əhatəyə daxil edilmədi və faylları dəyişdirilmədi. Capture materialları və saxlanmış credential/device/sənəd dəyərləri production koduna və yeni fixture-lərə köçürülmədi.

## Oxunan sübutlar və müqavilələr

Paketin `AI_START_HERE.md`, `AI_CONTEXT.json`, `02_catalog/group_guide.json`, 651 HAR mübadiləsinin endpoint/mübadilə indeksləri və 2 931 mənbə faylının indeksi əlaqələri müəyyənləşdirmək üçün istifadə edildi. Aidiyyəti API, Storage, request wrapper, dörd oxunma hook-u, əsas task cədvəli və ortaq Table/Spin komponentləri konkret mənbələr üzrə yoxlanıldı. Bu, bütün vendor mənbələrinin hər sətrinin əl ilə audit edilməsi iddiası deyil.

`Sxxxxx` istinadları `06_source_code/application/application/` altındakı fayllardır. `source_index.jsonl` həmin faylları dəyişdirilməmiş `01_original/sources/` yollarına və hash-lərinə bağlayır. HAR detail-ləri `04_network/exchanges/{module}/`, ayrılmış API cavabları `04_network/api/{module}/` daxilindədir.

| Müqavilə | Konkret mənbə | Nəticə |
| --- | --- | --- |
| Task sətirləri və yüklənmə | `general/S02409__index.tsx:513–540`; `components_Table/S02124__Table.tsx:572–637` | `loading={isFetching || isMyTaskTableLoading}` cədvəli əhatə edən Spin-ə ötürülür; əvvəlki məlumatlar DOM-da qala bilər. |
| Portalın Spin modeli | `components_Spin/S02066__index.tsx:130–180` | Portal `ant-*` əvəzinə `vis-spin-nested-loading`, `vis-spin-container`, `vis-spin-blur`, `vis-spin-spinning` istifadə edir. |
| Əsas məlumat hissəsi | Dörd `07_ui/mhtml_parts/*/0001.html` snapshot-ı; `general/S02409__index.tsx` | `data-testid="task-table"` bir `div.vis-table` üzərindədir. Başlıq ayrıca cədvəldir; tapşırıq sətirləri `.vis-table-body` daxilindədir. Ümumi Table komponentində scroll olmayan `.vis-table-content` variantı da var. |
| Boş siyahı | `components_Table/S02124__Table.tsx:609–626` və ortaq RcTable modeli | `vis-table-empty` boş dataSource-u göstərir; məlumat hissəsində `vis-table-placeholder` yaranır. Bu vəziyyət tanınmayan və ya hələ yüklənməmiş DOM-dan ayrılmalıdır. |
| HTTP başlıqları | `services_Api/S02268__fetchBaseQueryWrapper.tsx:160–190`; File Storage `H00006`, `H00025`, `H00136`; KARG POST `H00057`; ORDER PUT `H00031` | `accepts: application/json` ayrıca başlıqdır; File Storage və mutation sorğularında da mövcuddur. File Storage üçün `Accept: */*` və `X-Task-Id` ayrıca saxlanır. |
| Optional cihaz sahələri | `services_Storage/S02272__index.ts:185–192`; request wrapper `S02268` | `device-info` JSON-u varsa `ip`, `mac`, `userName` sahələri `X-Enc-Client-IP/Mac/UserName` kimi ötürülür. Bu hissə frontend müqaviləsidir: capture storage/header-lərində bu cihaz dəyərləri müşahidə olunmayıb. |
| Qoşma kimliyi və dəyişməsi | ORDER `H00024/H00026/H00027`, KARG `H00036/H00038/H00040`, INTERNAL `H00134/H00137/H00140/H00143`, OUTGOING `H00003/H00007/H00010`; `general/S01864__karg.ts`, `S01881__internal.ts`, `S01887__order.ts`, `S01889__outgoing.ts` | Məxfilik və versiya eyni sənədin təkrar alınan manifestlərində yoxlanmalıdır. HTTP/şəbəkə xətasından sonra göndərilən ikinci File Storage GET-i də yeni fayl sorğusudur. |
| Sənəd kateqoriyası | Task Management `H00013/H00030/H00043`, KARG statusları `H00056/H00132/H00152/H00156`; `general/S00242__index.tsx:23–31` | `document.category` nömrədən ayrı kimlik hissəsidir. Dörd modul ORDER / INCOMING / INTERNAL / OUTGOING kateqoriyaları ilə xəritələnir. |

Əvvəlki düzəlişlər də saxlanır: ORDER üçün həll edilmiş taskNumber və MAIN_SIGN, INTERNAL `acquaintce` yazılışı, OUTGOING `isDownloaded`, modul üzrə ayrıca read/examine icazəsi və markAsRead yolları, `fileId` ilə qoşma `id`-sinin fərqi, token/sessiya davamlılığı, JSON/HTTP/fayl bütövlüyü və imzalı BDOC istisnası.

## Tətbiq edilən düzəlişlər

### 1. Cədvəl hazır olmadan emal başlamır

Əvvəl ilk `task-table` markeri seçilirdi və onun saxlanmış köhnə sətirləri cədvəl yenilənərkən də emala düşə bilərdi. İndi yalnız bir görünən əsas cədvəl qəbul edilir. Gizli/inert/aria-hidden/CSS ilə gizlədilmiş əvvəlki görünüş nəzərə alınmır; birdən çox görünən əsas kök varsa başlatma birmənalı olmadığı üçün rədd edilir.

Əsas cədvəlin ətrafındakı portal Spin vəziyyəti və `aria-busy=true` sorğu göndərilməmiş yoxlanır. Başlatma rədd ediləndə `running` sıfırlanır və konkret yüklənmə xətası panelə qaytarılır. Başqa paneldəki əlaqəsiz spinner emalı bloklamır.

Mənbə: `src/entrypoints/console.ts`. Sınaqlar: `tests/capture-portal-lifecycle.test.ts`, `scripts/browser-audit-regressions.ts`.

### 2. Yalnız əsas məlumat cədvəlinin sətirləri işlənir

Capture-dəki `div.vis-table` daxilində `.vis-table-body` / `.vis-table-content` seçilir. Ayrıca header/footer widget-ləri və başqa cədvəlin sətirləri limitə daxil edilmir; iç-içə cədvəllərin xaric edilməsi də qalır. TaskType nişanları eyni görünən kök və məlumat hissəsindən istifadə edir. Nişan üçün seçim sütunu yoxlaması portalın `vis-table-selection-column` sinfini də tanıyır.

Marker olmayan köhnə layout-ların mövcud DOM/React fallback-i saxlanılıb. DOM/React kimlik üstünlükləri, sıra, task növü filtri və limit semantikası dəyişdirilməyib.

Mənbə: `src/entrypoints/console.ts`, `src/entrypoints/tasktype-badges.ts`.

### 3. Təsdiqlənmiş boş cədvəl uğurlu sıfır nəticə verir

Portalın öz `vis-table-empty` işarəsi və həmin məlumat cədvəlində görünən `vis-table-placeholder` varsa boş tapşırıq siyahısı uğurlu no-op kimi bitir. Heç bir status/fayl/mutation sorğusu göndərilmir. Təsdiqlənmiş boş vəziyyəti olmayan və task sətri tapılmayan markup əvvəlki kimi xəta sayılır; yüklənən boş cədvəl də yüklənmə yoxlamasından keçmir.

Mənbə: `src/entrypoints/console.ts`.

### 4. HTTP başlıqları portalın müqaviləsinə uyğundur

Ortaq `requestHeaders` helper-i bütün GET/PUT/POST sorğularında `accepts: application/json` saxlayır. Fayl üçün adi `Accept: */*`, authorization başlıqları, tam decimal string sorğu ID-si və `X-Task-Id` qorunur.

`device-info` varsa mənbədəki üç optional sahə hər sorğudan əvvəl təzə oxunur. Yanlış JSON/obyekt/sahə tipi və HTTP başlığı üçün yararsız dəyər sorğu göndərilməmiş rədd edilir; xəta mesajında sahənin dəyəri göstərilmir. Boş/olmayan optional sahələr ötürülmür. Cihaz dəyərləri hesabat və console diaqnostikasına əlavə edilmir, extension storage-na köçürülmür. Token yenilənməsinin mövcud davranışı saxlanır.

Əvvəlki `engine-parity` testi File Storage-da `accepts` olmamasını düzgün davranış kimi təsdiqləyirdi. Həmin assertion ilkin HAR/frontend müqaviləsinə uyğun dəyişdirilib; yeni sınaqlar bütün dörd modulda hər metadata/fayl/mutation sorğusunu yoxlayır.

Mənbə: `src/entrypoints/console.ts`; sınaqlar: `tests/engine-parity.test.ts`, `tests/capture-portal-lifecycle.test.ts`, native Chromium suite-i.

### 5. File Storage təkrarından əvvəl aktual manifest tələb olunur

Əvvəl fayl sorğusu 503/oxşar status və ya transport xətası alanda ümumi GET retry mexanizmi əvvəlki fayl ID-sini yenidən istəyirdi. Qoşma həmin fasilədə məxfi, dəyişmiş və ya silinmiş ola bilərdi. Saxlamadan əvvəlki mövcud yoxlama diskin qorunmasına kifayət etsə də ikinci şəbəkə endirməsini dayandırmırdı.

İndi retry gözləməsindən sonra, ikinci File Storage GET-indən əvvəl `assertAttachmentSnapshot` işləyir. Məxfilik, hash, ad, MIME, əsas qoşma və ya siyahı dəyişibsə `ATTACHMENTS_CHANGED` qaytarılır. Manifest alınmırsa da ikinci fayl GET-i göndərilmir. Bu yoxlamanın xətası retry blokundan kənarda yayılır; əlavə dövr yaratmır. Dəyişməmiş manifestlə müvəqqəti xəta üçün əvvəlki bir GET təkrarı işləyir. Safe stop və sessiya dəyişməsi nəzarəti, PUT/POST-un təkrarsızlığı saxlanır.

Mənbə: `src/entrypoints/console.ts`; dörd modul üçün model sınaqları və real Chromium-da məxfilik/versiya/uğurlu retry ssenariləri.

### 6. Verilən kateqoriya sənəd kimliyinə daxildir

`PortalResourceIdentity.document.category` optional string/null sahəsi kimi tipləndirilib. Sahə verilirsə seçilmiş task növünün kateqoriyası ilə dəqiq uyğunlaşmalıdır. Mövcud status, manifest, actions, Task Management və mutation kimlik yoxlamaları bu qaydanı da tətbiq edir. Nömrələr uyğun olsa belə başqa modulun kateqoriyası və ya yanlış tip qəbul edilmir. Kateqoriya sahəsi olmayan mövcud cavablar dəstəklənir; yeni endpoint əlavə edilməyib.

Mənbə: `src/features/task-processing/engine-types.ts`, `src/entrypoints/console.ts`.

## Test yanaşması

`tests/capture-portal-lifecycle.test.ts` daxilindəki 57 yeni ssenarinin 51-i düzəlişdən əvvəl uğursuz, altısı uğurlu idi (`test-results/avis-lifecycle-before.log`). Düzəlişdən sonra həmin 57 sınağın hamısı keçdi (`test-results/avis-lifecycle-after.log`). Yeni mənfi hallar model şəraitində təkrar yaradılıb; capture-də səhv sənədin oxunması və ya məxfi faylın təkrar endirilməsi baş verdiyi iddia edilmir.

Tam suite-in ilk paralel icrasında 26 TypeScript/jsdom worker-in yaddaş təzyiqi üç 20 saniyəlik timeout-a səbəb oldu; həmçinin köhnə başlıq assertion-u yeni müqaviləyə uyğun deyildi. Assertion düzəldilib və `vitest.config.ts` eyni vaxtda ən çox dörd worker istifadə edir. Test timeout-u artırılmayıb və heç bir sınaq söndürülməyib. Portal əməliyyatlarının ardıcıllığı və istifadəçi intervalı bundan asılı deyil.

Native Chromium testlərinin fixture DOM-u capture-dəki ayrıca header/body cədvəllərinə uyğunlaşdırılıb. On iki yeni ssenari loading/busy/spinner, çox/boş/gizli əsas cədvəl, məlumat hissəsinin sərhədi, cihaz başlıqları, iki bloklanan və bir uğurlu retry, yanlış kateqoriyanı əhatə edir. Hər API sorğusunda `accepts` və sorğu ID-si yoxlanır; uğurlu endirmələrdə disk baytları əvvəlki kimi tutuşdurulur.

## Yekun yoxlamalar və paketlər

| Yoxlama | Nəticə | Lokal sübut |
| --- | --- | --- |
| `npm run verify` | Strict TypeScript, Biome, **772 test / 26 test faylı**, Chrome MV3 2.2.8 build, əsas native smoke və **97 əlavə Chromium ssenarisi** keçdi; `browserErrors` boşdur. | `test-results/avis-2.2.8-verify-final.log`, `browser-report.json`, `browser-audit-regressions.json` |
| Lokal capture replay | 43 sınaq keçdi: beş BDOC, 14 tam File Storage cavabı, 20 ayrıca status və dörd original MHTML cədvəli. Uyğun manifesti olmayan INTERNAL H00291 üçün başqa sənədin qoşmaları götürülmür. | `tests/capture-local.test.ts`, ümumi verify log-u |
| Capture bütövlüyü | **25 yoxlama keçdi**, `errors` boşdur: 3 917 ilkin fayl, 19 979 hadisə, 651 HAR mübadiləsi, 15 PDF / 41 səhifə və tam paket manifesti təsdiqləndi. Verifier yazma seçimi verilmədən, `-B` ilə işlədildi. | `test-results/avis-2.2.8-evidence.log` |
| `npm run build:firefox` | Firefox MV2 2.2.8 production build keçdi. | `test-results/avis-2.2.8-firefox-final.log` |
| Production ZIP-lər | Hər paketdəki 12 fayl yoxlanmış build ilə bayt-bayt eynidir. CRC, SHA-256, versiya və dörd production icazəsi təsdiqləndi; geniş host icazəsi yoxdur. Əvvəlki 20 paket də ilkin SHA-256 ilə uyğun gəldi. | `test-results/avis-2.2.8-release-validation.json`, `releases/SHA256SUMS.txt` |

Hazır Chrome və Firefox paketləri, quraşdırma və yeniləmə qaydaları [releases/README.md](releases/README.md) daxilindədir. Mənbədən yüklənən Chrome build `.output/chrome-mv3` daxilində yenilənib; brauzerdə extension Reload və AVİS səhifəsinin yenilənməsi tələb olunur. Heç bir paketdə lokal capture məlumatı və test host icazəsi yoxdur.

## Əhatə sərhədləri

Sınaqlar lokal model və capture replay-i ilə işləyir; canlı AVİS hesabına sorğu və ya oxunma əməliyyatı göndərilmir. Sonrakı read/download status keçidləri capture faktı kimi təqdim olunmur. Catcher-in partial/unavailable/budget məhdudiyyətləri qalır.

BDOC üzrə mövcud riyazi RSA/digest yoxlaması sertifikat trust chain, etibarlılıq müddəti, revocation və bütün əlavə imzaların təsdiqi deyil. Pagination və worker restart-dan sonra avtomatik davam əlavə edilməyib. Firefox üçün build/API modeli yoxlanır; native Firefox sınağı yoxdur. Digər workflow əməliyyatları və `hesabat.taxes.gov.az` bu buraxılışa daxil deyil.
