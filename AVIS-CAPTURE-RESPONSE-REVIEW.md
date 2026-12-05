# AVİS cavab müqavilələrinin təhlili — 2.2.6

`catched/catcher-AI-f2aada23` paketindəki AVİS materialları mövcud 2.2.5 kodu ilə yenidən tutuşduruldu. Tapşırıq sətrindən qoşmanın diskə yazılmasına və serverdə oxunma təsdiqinə qədər dörd axın yoxlanıldı. İş başlanarkən repoda olan 2.2.5 dəyişiklikləri saxlanıldı; ilkin yoxlamada **638 test / 23 test faylı** keçdi.

İkinci paket `hesabat.taxes.gov.az` üçündür və bu işin əhatəsinə daxil edilmədi. Capture materialları redaktə olunmadı.

## İlkin sübutla uyğunluq

Arxivdə **651 HAR mübadiləsi**, **223 ayrılmış API body-si** və **2 931 çıxarılmış frontend mənbə faylı** var. API indeksləri, dörd tapşırığın status/qoşma/action müqavilələri, oxunma hook-ları, File Storage, Storage/session və cədvəl kimliyi ilkin materiallarla yoxlanıldı. Bu saylar hər kitabxana faylının bütün sətirlərinin əl ilə təhlili iddiası deyil.

| Sahə | İlkin istinad | Nəticə |
| --- | --- | --- |
| Tapşırıq sətri | `S02409__index.tsx:515`, `S02871__utils.tsx:50`, `S02776__data.tsx` | `taskType#regNumber#id#status` kimliyi və qoşma widget-i nəzərə alınır; cari sətrin kimliyi əsasdır. |
| ORDER | `H00024`, `H00028`, `H00030`, `H00031`, `H00061`, `H00154`, `H00158`; `S00430__useAdminDocExamine.tsx`, `S01887__order.ts` | `MAIN_SIGN`, downloaded PUT, aktual `reviewComplete`, complete PUT və `familiarized`/metadata təsdiqi işləyir. |
| KARG | `H00036`, `H00038`, `H00040`, `H00041`, `H00056`, `H00057`, `H00069`; `S01365__useRead.tsx`, `S01864__karg.ts` | `examine` icazəsi və ayrıca incoming markAsRead POST-u işləyir. |
| INTERNAL | `H00134`, `H00137`, `H00140`, `H00143`, `H00150`, `H00153`, `H00157`, `H00291`; `S01674__useIntDocExamine.tsx`, `S01881__internal.ts` | `acquaintce` yazılışı, storage `fileId` fərqi, `read` icazəsi və ayrıca markAsRead yolu saxlanır. |
| OUTGOING | `H00003`, `H00007`, `H00010`, `H00011`, `H00014`, `H00019`, `H00307`, `H00449`, `H00453`; `S00037__useOutDocExamine.tsx`, `S01889__outgoing.ts` | `isDownloaded`, `examine` və acquaintance markAsRead müqaviləsi saxlanır. `registerNumber` və `registrationNumber` eyniləşdirilmir. |
| Fayl və sessiya | 14 tam File Storage GET cavabı; `S01877__fileStorage.ts`, `S01878__fileStorage.ts`, `S02268__fetchBaseQueryWrapper.tsx`, `S02270__refreshToken.ts`, `S02272__index.ts` | `fileId`, `X-Task-Id`, təzə token/request ID, login davamlılığı, bütün adlar, MIME və native download completion yoxlanır. |

`Sxxxxx` istinadları paketin `06_source_code/application/application/` qovluğundadır: API tərifləri və hook-lar `general/`, wrapper/refresh `services_Api/`, Storage isə `services_Storage/` altındadır. `Hxxxxx` istinadları `04_network/exchanges/{module}/` altındadır. INTERNAL markAsRead və tək-task actions müqaviləsi frontend mənbəsindədir; həmin sorğuların capture-də icra olunduğu iddia edilmir.

## Kodda tamamlanan yoxlamalar

1. **Kimlik yoxlaması bütün uyğun cavablara tətbiq edildi.** Əvvəl status DTO-ları yoxlanırdı, amma qoşma envelope-u və action cavabı əlavə kimlik sahələri qaytaranda onlar nəzərə alınmırdı. İndi `taskNumber`, `task.taskNumber`, `task.type`, `registerNumber`, `document.documentNumber` və `document.registerNumber` verilibsə seçilmiş tapşırıq/sənədə uyğun olmalıdır. Qoşmaların bütün təkrar GET-ləri də bu yoxlamadan keçir. Uyğunsuz başlanğıc siyahısı File Storage sorğusuna çatmır; endirmədən sonrakı uyğunsuz envelope faylın diskə yazılmasını bloklayır. Başqa tapşırıq üçün verilən action icazəsi ilə mutation göndərilmir.

2. **Əməliyyatın cavabı ayrıca yoxlanır.** HTTP 200 altında `false`, `null`, string və xəta massivləri əvvəllər qəbul edilmiş mutation kimi hesabatlandırıla və əlavə təsdiq sorğularına keçə bilirdi. İndi dolu PUT/POST cavabı biznes xətası daşımayan JSON obyekti olmalıdır. Verilmiş kimlik sahələri də yoxlanır. Yanlış cavab zamanı növbə dayanır; mutation təkrarlanmır və yanlış qəbul əsasında təsdiq GET-i göndərilmir. Server əməliyyatının əvvəlcə icra olunmuş ola bilməsi aradan qaldırılmır; yararsız cavabdan uğur nəticəsi çıxarılmır.

3. **ORDER-in həll edilmiş nömrəsi qorunur.** Əlavə yoxlamalar cədvəl `taskId`-sindən fərqli ola bilən Task Management `taskNumber`-ini istifadə edir. Müsbət sınaq həm downloaded, həm complete cavablarında fərqli həll edilmiş nömrəni yoxlayır. Kimlik sahələri verilməyən mövcud capture cavabları işləyir; array şəklində ORDER qoşmaları və obyekt şəklində digər siyahılar dəstəklənir.

Ortaq `PortalResourceIdentity` tipi `src/features/task-processing/engine-types.ts` daxilindədir. Emal və yoxlamalar `src/entrypoints/console.ts` faylındadır. Xəta mətni cavabın aid olduğu resursu göstərir. Popup və dashboard eyni nəticəni alır.

Bu nasazlıqlar izolə edilmiş modellərdə təkrar yaradılıb. Capture-də qoşma/action envelope-larının kimlik ziddiyyəti və ya primitive mutation cavabı baş verdiyi iddia edilmir. Captured uğurlu mutation-lar boş HTTP cavablarıdır (`H00019`, `H00031`, `H00057`, `H00453`) və dəstəklənir. Frontend-in mutation response tipləri `unknown` olduğundan primitive cavabların rəddi extension-un ehtiyatlı qəbul qaydasıdır; backend-in bütün mümkün uğurlu response formatları barədə iddia deyil.

## Yoxlama

`tests/capture-response-boundaries.test.ts` dörd axında yanlış ilkin/təkrar qoşma kimliyi, yanlış action kimliyi, yanlış mutation kimliyi, primitive/xəta massivi cavabları, uyğun müsbət cavablar və həll edilmiş ORDER nömrəsini yoxlayır. Download polling zamanı başqa prosesin tapşırığı oxuması da `ALREADY_READ` kimi saxlanır və növbə davam edir; bu son davranış artıq mövcud idi və əlavə sınaqla qorunur.

İlk 37 sınağın düzəlişdən əvvəlki nəticəsi **32 uğursuz / 5 uğurlu** idi (`test-results/avis-boundaries-before.log`). Sonradan yeddi sınaq əlavə edildi; yeni faylda 44 sınaq var. Şəxsi capture dəyərləri fixture-lərə köçürülməyib.

Native Chromium suite-ə doqquz ssenari əlavə edilib: yanlış ilkin və təkrar qoşma kimliyi, yanlış action kimliyi, dörd primitive/xəta massivi mutation cavabı, yanlış mutation sənədi və uyğun kimliklərin uğurlu tam axını. Uğurlu halda diskdəki fayl baytları yoxlanır. Yararsız mutation cavabından sonra təsdiq GET-inə keçilmədiyi ayrıca yoxlanır.

| Yoxlama | Nəticə | Lokal sübut |
| --- | --- | --- |
| `npm run verify` | TypeScript, Biome, **682 test / 24 test faylı**, Chrome MV3 build, əsas Chromium sınağı və **76 əlavə ssenari** keçdi; `browserErrors=[]`. | `test-results/avis-2.2.6-verify.log`, `browser-report.json`, `browser-audit-regressions.json` |
| Lokal capture replay | Mövcud 39 sınaqla beş BDOC, 14 tam File Storage cavabı və 20 ayrı status snapshot-ı keçdi. | `tests/capture-local.test.ts`, ümumi verify log-u |
| `npm run build:firefox` | Firefox MV2 **2.2.6** build keçdi. | `test-results/avis-2.2.6-firefox.log` |
| Capture tamlığı | **25 yoxlama keçdi**, `errors=[]`. | `test-results/avis-2.2.6-evidence.log` |
| Hazır ZIP-lər | Chrome və Firefox paketlərinin hərəsindəki 12 fayl build ilə bayt-bayt uyğundur; CRC, versiya və production icazələri düzgündür. | `test-results/avis-2.2.6-release-validation.json`, `releases/SHA256SUMS.txt` |

Hazır paketlər və quraşdırma [releases/README.md](releases/README.md) daxilindədir. Production icazələri `activeTab`, `scripting`, `storage`, `downloads`-dur; test host icazəsi ZIP-lərə daxil deyil.

## Müşahidə sərhədləri

Native testlər real Chromium extension/download API-lərindən istifadə edir; portal sorğuları lokal cavablandırılır. Canlı AVİS hesabında əməliyyat göndərilmir. Sonrakı oxunma statusları test modelidir. Lokal replay bütün 20 status snapshot-ını ayrı saxlayır; 19-da uyğun qoşma siyahısı və real fayllar var, INTERNAL `H00291` üçün çatışmayan siyahı başqa sənəddən götürülmür.

Paketin öz verifier-i yazma seçimi verilmədən işlədilib: 25 yoxlama, 3 917 ilkin fayl, 19 979 hadisə və 651 HAR mübadiləsi uyğun gəlib, `errors=[]` olub. Bu, capture toplayıcısının ilkin `partial`, `unavailable` və digər coverage məhdudiyyətlərini aradan qaldırmır.

BDOC sertifikat zənciri/revocation, əlavə imzaların tam yoxlanması, tam PDF validatoru, server `fileHash` alqoritmi, avtomatik pagination və worker restart-dan sonra davam əvvəlki hədlərdə qalır. Firefox build və API modeli ilə yoxlanır; native Firefox sınağı yoxdur.
