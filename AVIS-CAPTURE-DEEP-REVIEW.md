# AVİS araşdırmasının dərin təhlili — 2.2.4

5 dekabr 2026 tarixində `catched/catcher-AI-f2aada23` paketi 2.2.3 kodu ilə yenidən tutuşduruldu. Məqsəd dörd mövcud tapşırıq növündə qoşmaların endirilməsi və oxunmanın təsdiqi axınını tamamlamaqdır. Başlanğıcda **580 test / 21 fayl** keçirdi; əvvəlki düzəlişlər [2.2.0–2.2.2 təhlilində](AVIS-CAPTURE-ANALYSIS.md) və [2.2.3 yoxlamasında](AVIS-CAPTURE-REVALIDATION.md) saxlanılıb.

## Mənbə və əhatə

Paketdə 651 HAR qeydi, 223 ayrılmış API body-si və 2 931 çıxarılmış frontend mənbə faylı var. Dörd növün 20 status snapshot-ı, 14 tam File Storage GET cavabı və beş BDOC mövcud lokal replay sınaqları ilə yoxlanır. Bütün **3 917 ilkin fayl / 645 044 173 bayt** və **2 931 frontend mənbə / 16 982 315 bayt** SHA-256 ilə indeksə tutuşduruldu: itmiş fayl və uyğunsuzluq yoxdur. Nəticə `test-results/avis-2.2.4-evidence.json` daxilindədir. Əsas müqavilələr üçün frontend hook-ları, API tərifləri, Storage və cədvəl açarları oxundu; hash yoxlaması hər mənbə faylının bütün sətirlərinin əl ilə təhlili kimi təqdim edilmir.

| Axın | Tutuşdurulan ilkin sübut | Kodda nəticə |
| --- | --- | --- |
| Cədvəl kimliyi | `S02409__index.tsx:515`, `S02871__utils.tsx:50` | `taskType#regNumber#id#status`, modul/task üzrə deduplikasiya, cari DOM/React üstünlüyü saxlanır. |
| ORDER | `H00024`, `H00061`, `H00028`, `H00031`, `H00154`, `H00158`; `S00430__useAdminDocExamine.tsx` | `MAIN_SIGN`, `downloaded`, aktual `reviewComplete`, tək complete və `familiarized`/metadata təsdiqi. |
| KARG | `H00036`, `H00038`, `H00040`, `H00041`, `H00056`, `H00057`; `S01365__useRead.tsx` | Hər qoşma, aktual `examine`, `incoming/tasks/exec/{id}/markAsRead`, sonra `isRead`. |
| INTERNAL | `H00134`, `H00137`, `H00140`, `H00143`, `H00150`, `H00153`, `H00157`, `H00291`; `S01881__internal.ts`, `S01674__useIntDocExamine.tsx` | `acquaintce` yazılışı, ayrıca storage `fileId`, aktual `read`, ayrıca read endpoint-i. |
| OUTGOING | `H00003`, `H00007`, `H00010`, `H00011`, `H00014`, `H00019`, `H00449`, `H00453`; `S01889__outgoing.ts`, `S00037__useOutDocExamine.tsx` | `isDownloaded` normallaşdırması, aktual `examine`, acquaintance/read endpoint-i. |
| File Storage | `H00006`, `H00009`, `H00025`, `H00136`; `S01877__fileStorage.ts`, `S01878__fileStorage.ts` | GET `fileId`, `X-Task-Id`, bütün metadata və HTTP adları, faktiki baytlar və native download completion. |
| Sessiya və JSON | `S02272__index.ts`, `S02268__fetchBaseQueryWrapper.tsx`, `S02270__refreshToken.ts` | JWT və `session-id`, eyni girişdə token yenilənməsi, biznes xəta sahələri və sərt JSON decode. |

`Sxxxxx` faylları paketin `06_source_code/application/application` altındadır; Storage `services_Storage`, API wrapper/refresh `services_Api`, qalan göstərilən mənbələr `general` qrupundadır. `Hxxxxx` faylları `04_network/exchanges/{module}` altındadır. Sorğunun mənbədə olması ilə HAR-da müşahidə olunması fərqləndirilir: məsələn, INTERNAL tək-task actions GET və markAsRead POST müqaviləsi frontend mənbəsindədir; bu capture-də faktiki request kimi təqdim edilmir.

## Əlavə düzəlişlər

1. **HTTP adından format yoxlamasının yan keçilməsi.** Köhnə parser yalnız boş dil etiketi olan `UTF-8''` formasını oxuyurdu. `UTF-8'az'unsigned.adoc` adı generic `.bin` metadata arxasında itirdi. `filename*=...download.bin` olduqda ayrıca `filename="unsigned.adoc"` də yoxlanmırdı; qaçırılmış dırnaq adı vaxtından əvvəl kəsirdi. İndi bütün filename alias-ları format tələbinə daxildir. Dırnaq daxilində nöqtəli vergül və qaçırılmış simvollar saxlanır, UTF-8 və ISO-8859-1 decode olunur. Təkrarlanan filename parametrləri, pozulmuş percent/UTF-8 baytları və dəstəklənməyən charset qəbul edilmir. Metadata adı yoxdursa `filename*` saxlama adı üçün əsasdır. Capture-dəki `.pdf` adlı təsdiqlənmiş BDOC istisnası və bütün 14 real fayl cavabı dəstəklənir.

2. **Başqa tabda qısa müddətli sessiya dəyişməsinin qaçırılması.** Yalnız sorğu sərhədlərində cari JWT-yə baxmaq başqa tabın hesabı dəyişib sonra ilkin tokeni geri yazmasını görmürdü. Portal Storage mənbəyində ayrıca `session-id` də var. İndi run mövcud storage session dəyərinə bağlanır və `storage` hadisəsində verilmiş yeni JWT/session/clear dəyərini yoxlayır. Uyğunsuzluq həmin run üçün yadda saxlanır; ilkin tokenin geri qaytarılması onu davam etdirmir. Sessiya xətası alan GET təkrarlanmır. Eyni girişin token yenilənməsi işləyir, observer həm normal, həm xəta ilə tamamlanmada silinir.

3. **JSON-da pozulmuş UTF-8-in səssiz dəyişdirilməsi.** Köhnə `TextDecoder` yanlış baytı əvəzedici simvola çevirərək sintaktik qəbul edilən JSON yaradırdı. Bu, sənəd/fayl mətnini dəyişə və status/mutation cavabını qəbul etdirə bilirdi. İndi status, actions, qoşma və mutation body-ləri fatal UTF-8 decode ilə yoxlanır. Səhv bayt zamanı konkret endpoint və UTF-8 xətası göstərilir; növbə davam etmir.

4. **Identifikatorun URL yolunu dəyişməsi.** `encodeURIComponent` tək `.`/`..` dəyərlərini dəyişmir; `new URL` onları yol seqmenti kimi normallaşdırırdı. İndi sətir və həll edilmiş ORDER taskNumber daxilində bu dəyərlər, kənar boşluq və idarəetmə simvolları rədd edilir. Badge parser-i eyni sətir qaydasını işlədir. Adi mətn ID-lər, uzun rəqəm sətirləri və numeric zero dəstəyi saxlanır.

Bu hallar capture-də baş vermiş server nasazlıqları kimi təqdim edilmir. İlkin müqavilələrlə kodun tutuşdurulması və izolə olunmuş ssenarilər boşluqları təsdiqlədi. Capture paketlərinin heç biri dəyişdirilmədi; ikinci sayt üçün adapter, icazə və funksiya əlavə olunmadı. Real tokenlər və sənədlər yeni test fixture-lərinə və extension paketlərinə köçürülmür.

## Yoxlama

`tests/capture-edge-cases.test.ts` ilk 27 yeni ssenarini gətirdi; düzəlişdən əvvəl **24-ü uğursuz**, üçü uğurlu idi (`test-results/avis-edge-before.log`). Sonra sessiya xətasından sonra GET təkrarını ayrıca təkrarlayan 28-ci ssenari əlavə olundu. Düzəlişlərdən sonra bütün 28 ssenari və seçilmiş capture müqaviləsi/lokal replay/sessiya testləri keçdi.

Native Chromium suite-ə yeddi ssenari əlavə edilib: dil etiketli ADOC tələbi, ayrıca fallback adı, təkrarlanan və decode olunmayan HTTP adı, pozulmuş UTF-8 status, yalnız `session-id` dəyişməsi və iki həqiqi tab arasında tokenin dəyişib geri qaytarılması. İki-tab sınağı actual `storage` hadisəsini gözləyir; sintetik event göndərmir.

| Yoxlama | Nəticə | Lokal sübut |
| --- | --- | --- |
| `npm run verify` | TypeScript, Biome, **608 test / 22 fayl**, Chrome MV3 production build, əsas Chromium sınağı və **57 əlavə ssenari** keçdi; `browserErrors=[]`. | `test-results/avis-2.2.4-verify.log`, `browser-report.json`, `browser-audit-regressions.json` |
| `npm run build:firefox` | Firefox MV2 **2.2.4** build keçdi. | `test-results/avis-2.2.4-firefox.log` |
| İlkin sübutun SHA-256 yoxlaması | 3 917 ilkin fayl və 2 931 çıxarılmış mənbə indeksi ilə uyğundur. | `test-results/avis-2.2.4-evidence.json` |
| Chrome/Firefox ZIP | Hər biri 12 üzv; bütün baytlar build ilə eyni, CRC və manifest icazələri yoxlanılıb. | `test-results/avis-2.2.4-release-validation.json`, `releases/SHA256SUMS.txt` |

Hazır paketlər və quraşdırma [releases/](releases/README.md) daxilindədir. Production icazələri `activeTab`, `scripting`, `storage`, `downloads` olaraq qalır; browser sınağının əlavə host grant-ı paketlərə daxil edilməyib.

## Müşahidə sərhədləri

Lokal replay-də read-dən sonrakı server keçidləri modeldir. INTERNAL `H00291` üçün uyğun standalone manifest yoxdur və başqa sənədin siyahısı əvəz edilmir. Native sınaqlar portal sorğularını lokal qarşılayır; canlı hesabda mutation göndərilmir. Firefox build/API modelləri ilə yoxlanır; native Firefox sınağı yoxdur.

Storage observer-i başqa document-lərin lokal storage hadisələrini izləyir. Eyni document daxilində dəyişib hər yoxlama sərhədindən əvvəl tam bərpa olunan dəyişiklik ayrıca event yaratmır. Mövcud JWT continuity yoxlaması həmin sərhədlərdə qalır; bu mexanizm backend atomikliyini əvəz etmir. Başlanğıcda `session-id` olmayan köhnə portal vəziyyətlərində JWT müqayisəsi işləyir.

BDOC sertifikat trust chain/revocation, əlavə imzaların tam yoxlanması, tam PDF validatoru, server `fileHash` alqoritminin təsdiqi, pagination və worker restart-dan sonra avtomatik davam əvvəlki sənədlərdə göstərilən hədlər daxilində qalır.
