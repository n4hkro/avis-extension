# AVİS araşdırmasının tətbiqi — 2.2.7

`catched/catcher-AI-f2aada23` paketi mövcud 2.2.6 kodu ilə ilkin API, frontend, DOM və fayl müqavilələri üzrə tutuşduruldu. Başlanğıcda 682 test / 24 test faylı keçirdi. Əvvəlki capture düzəlişləri saxlanıldı; bu mərhələdə üç əlavə uyğunsuzluq aradan qaldırıldı.

İkinci paket `hesabat.taxes.gov.az` üçündür və dəyişdirilmədi. Capture faylları redaktə edilmədi, sessiya/token və sənəd məzmunları yeni fixture-lərə və extension paketlərinə köçürülmədi.

## Araşdırma və ilkin sübutlar

Paketin `AI_START_HERE.md`, `AI_CONTEXT.json` və qrup bələdçisi, 651 HAR mübadiləsinin indeksləri, 223 ayrılmış API body-sinin sxemləri, uyğun frontend API/hook/Storage/Logger mənbələri və dörd saxlanmış MHTML cədvəli yoxlanıldı. 2 931 çıxarılmış mənbənin indeksi aidiyyəti kodun seçilməsi üçün istifadə edildi; bu, bütün kitabxana mənbələrinin hər sətrinin əl ilə audit edilməsi iddiası deyil.

| Sahə | İlkin istinad | Təsdiqlənən müqavilə |
| --- | --- | --- |
| ORDER | `H00024`, `H00028`, `H00030`, `H00031`, `H00154`, `H00158`; `S00430__useAdminDocExamine.tsx`, `S01887__order.ts` | MAIN_SIGN, həll edilmiş taskNumber, downloaded PUT, reviewComplete, complete PUT və familiarized/metadata təsdiqi. |
| KARG | `H00036`, `H00038`, `H00040`, `H00042`, `H00056`, `H00057`, `H00069`, `H00070`; `S01365__useRead.tsx`, `S01864__karg.ts` | readTaskInfo, examine icazəsi, ayrıca markAsRead POST-u; AttachmentFileFullDto daxilində optional contentType. |
| INTERNAL | `H00134`, `H00137`, `H00140`, `H00143`, `H00150`, `H00153`, `H00157`, `H00291`; `S01674__useIntDocExamine.tsx`, `S01881__internal.ts` | acquaintce yazılışı, ayrıca storage fileId, read icazəsi, öz markAsRead yolu. Tək-task GET actions və markAsRead müqaviləsi frontend-dədir; onların capture-də icra edildiyi iddia edilmir. |
| OUTGOING | `H00003`, `H00007`, `H00010`, `H00011`, `H00014`, `H00019`, `H00307`, `H00449`, `H00453`; `S00037__useOutDocExamine.tsx`, `S01889__outgoing.ts` | isDownloaded, examine, acquaintance markAsRead; registrationNumber və registerNumber ayrı sahələrdir. |
| Cədvəl | `S02409__index.tsx:515`, `S02871__utils.tsx:50`, `S00242__index.tsx`; dörd `07_ui/mhtml_parts/*/0001.html` | task-table kökü, taskType#regNumber#id#status açarı və sətirdaxili qoşma paneli. |
| Sessiya və sorğu ID-si | `S02268__fetchBaseQueryWrapper.tsx:160`, `S02270__refreshToken.ts:72`, `S02272__index.ts:62`, `S00017__Logger.ts:139` | Sorğu ID-si decimal BigInt-dən yaradılır; Storage onu JSON string kimi yazır və Logger JSON.parse vasitəsilə oxuyur. |
| Fayl | 14 tam File Storage GET cavabı; `S01877__fileStorage.ts`, `S01878__fileStorage.ts` | fileId, X-Task-Id, HTTP başlıqları və faktiki baytlar; beş imzalı BDOC və PDF adı daşıyan real BDOC istisnası. |

`Sxxxxx` faylları `06_source_code/application/application/` altındadır: biznes API-ləri və hook-lar `general/`, sorğu wrapper-i `services_Api/`, Storage `services_Storage/`, Logger `services_Logger/` daxilindədir. HAR detail-ləri `04_network/exchanges/{module}/`, API body-ləri `04_network/api/{module}/` altındadır.

## Kodda düzəlişlər

1. **Metadata MIME tipi format tələbində iştirak edir.** Əvvəl yalnız fayl adları və File Storage HTTP MIME tipi nəzərə alınırdı. S01864-də AttachmentFileFullDto.contentType ayrıca string sahəsidir; H00042/H00070-də null nümunələri var və null dəstəyi saxlanır. İndi `Attachment.contentType` string/null kimi yoxlanır. Eyni fileId-nin bütün alias-larındakı MIME-lər PDF, ZIP və BDOC tələblərinə birlikdə daxil edilir. Ümumi ad və HTTP tipi metadata-nın daha güclü tələbini aradan qaldırmır. Sahə attachment snapshot-a daxil olduğundan endirmə və oxunma zamanı dəyişməsi ATTACHMENTS_CHANGED ilə dayanır. Mənbə: `src/features/task-processing/engine-types.ts`, `src/entrypoints/console.ts`.

2. **Emalın sərhədi əsas tapşırıq cədvəlidir.** Əvvəl bütün document daxilində uyğun açarlar axtarılırdı. Başqa paneldəki və ya iç-içə cədvəldəki task açarı əlavə tapşırıq yarada, hətta əsas sətirdən əvvəl limiti tuta bilərdi. İndi capture-dəki `data-testid="task-table"` kökü varsa emal və taskType nişanları həmin kökün əsas sətirlərini götürür. İç-içə cədvəllər atlanır; onların mətni task başlığına əlavə edilmir. DOM/React kimlik prioritetləri və sənəd sırası qorunur. Marker olmayan əvvəlki layouts mövcud aşkarlanma qaydasından istifadə edir. Mənbə: `src/entrypoints/console.ts`, `src/entrypoints/tasktype-badges.ts`.

3. **Sorğu ID-si portalın Storage/Logger müqaviləsinə uyğun yazılır.** Header üçün yaradılan böyük decimal string əvvəl localStorage-a dırnaqsız yazılırdı. Logger-in Storage.getItem çağırışı onu JSON number kimi oxuya və təhlükəsiz integer həddindən böyük ID-ni yuvarlaqlaşdıra bilərdi. İndi storage-a `JSON.stringify(id)` yazılır; GET, PUT və POST header-indəki dəyər dəyişmədən string qalır. Test dörd task növündə hər sorğudan əvvəl portalın oxuma üsulunu təkrarlayıb storage dəyərinin header ilə tam eyni olduğunu yoxlayır. Native Chromium suite də hər API sorğusunda bunu yoxlayır. Mənbə: `src/entrypoints/console.ts`.

Bu üç nasazlıq ayrıca test modellərində təsdiqlənib. Capture-də yanlış MIME, kənar task sətrinin emalı və ya Logger ID itkisi baş verdiyi iddia edilmir; düzgün müqavilələr ilkin mənbələrdən götürülüb.

## Sınaqlar

İlk 20 yeni ssenaridən düzəlişdən əvvəl 15-i uğursuz, 5-i uğurlu idi (`test-results/avis-metadata-scope-before.log`). GET/PUT/POST sorğu ID-si testi də ayrıca düzəlişdən əvvəl number/string uyğunsuzluğu ilə uğursuz oldu (`test-results/avis-request-id-before.log`). Yekun `tests/capture-metadata-scope.test.ts` 29 ssenarini əhatə edir: bütün dörd modul, bütün dəstəklənən metadata MIME tələbləri, dublikat alias, yanlış tip, saxlama və mutation-dan əvvəl MIME dəyişikliyi, düzgün PDF/ZIP/BDOC və əsas cədvəl sərhədi.

`tests/capture-local.test.ts`-ə dörd original MHTML cədvəlinin sınağı əlavə edilib. Saxlanmış HTML script icra edilmədən və resurs yüklənmədən parse edilir. Emal original DOM və task açarları ilə başladılır; bu sınaqlarda artıq oxunmuş statuslar izolə olunmuş test modelidir. Real hesab sorğulanmır. Əvvəlki beş BDOC, 14 tam File Storage cavabı və 20 ayrıca status replay-i də saxlanır. Beləliklə lokal capture suite-i 43 sınaqdır; paket mövcud olmayanda təmiz ötürülür.

Native Chromium suite-ə doqquz ssenari əlavə olunub: metadata MIME tələbləri, dublikat alias, dəyişən/yanlış tipli metadata, düzgün generic adlı PDF və BDOC, yan panel və iç-içə cədvəlin xaric edilməsi. Uğurlu endirmələrdə diskdəki baytlar yoxlanır. Əsas browser smoke fixture-i də capture-dəki task-table markerindən istifadə edir.

| Yoxlama | Yekun nəticə | Lokal sübut |
| --- | --- | --- |
| `npm run verify` | TypeScript, Biome, **715 test / 25 test faylı**, Chrome MV3 build, əsas Chromium smoke və **85 əlavə ssenari** keçdi; browserErrors boşdur. | `test-results/avis-2.2.7-verify-final.log`, `browser-report.json`, `browser-audit-regressions.json` |
| Lokal capture replay | **43 sınaq**: beş BDOC, 14 tam File Storage cavabı, 20 ayrıca status snapshot-ı və dörd original MHTML cədvəli. | `tests/capture-local.test.ts`, ümumi verify log-u |
| Capture olmadan test | Lokal capture suite-i xəta vermədən ötürülür. | `test-results/avis-2.2.7-without-capture.log` |
| `npm run build:firefox` | Firefox MV2 2.2.7 build keçdi. | `test-results/avis-2.2.7-firefox-final.log` |
| Capture tamlığı | **25 yoxlama keçdi**, errors boşdur; 3 917 ilkin fayl, 19 979 hadisə və 651 HAR mübadiləsi uyğun gəldi. | `test-results/avis-2.2.7-evidence.log` |
| Hazır ZIP-lər | Hər paketdəki 12 fayl build ilə bayt-bayt eynidir; CRC, SHA-256, versiya və production icazələri yoxlanıb. | `test-results/avis-2.2.7-release-validation.json`, `releases/SHA256SUMS.txt` |

Hazır paketlər və quraşdırma [releases/README.md](releases/README.md) daxilindədir. Production icazələri `activeTab`, `scripting`, `storage`, `downloads`-dur; test üçün verilən host icazəsi paketlərə daxil deyil. Capture verifier-i yazma seçimi verilmədən işlədilib.

## Müşahidə sərhədləri

Portal sorğuları testlərdə lokal qarşılanır; canlı AVİS hesabında əməliyyat göndərilmir. Oxunmadan sonrakı statuslar modeldir. Uyğun sənəd manifesti olmayan INTERNAL H00291 üçün başqa sənədin qoşmaları götürülmür. Catcher-in ilkin partial/unavailable/budget məhdudiyyətləri qüvvədədir.

BDOC validatoru ilk uyğun imzanın riyazi RSA/digest uyğunluğunu yoxlayır; sertifikat trust chain, müddət və revocation təsdiqi, bütün əlavə imzaların yoxlanması daxil deyil. PDF yoxlaması header səviyyəsindədir. Server fileHash alqoritmi təxmin edilmir. Pagination və worker restart-dan sonra davam bu dəyişikliklərin əhatəsində deyil. Firefox üçün build və API modeli yoxlanır; native Firefox sınağı yoxdur.
