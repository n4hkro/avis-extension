# AVİS capture uyğunlaşdırmasının tamamlanması — 2.2.5

5 dekabr 2026 tarixində `catched/catcher-AI-f2aada23` paketi mövcud 2.2.4 kodu ilə yenidən tutuşduruldu. Araşdırma AVİS-in dörd oxunma tapşırığını, cədvəl kimliyini, sessiya və HTTP müqavilələrini, qoşma siyahılarını və fayl baytlarını əhatə edir. Əvvəlki düzəlişlər [ilkin təhlildə](AVIS-CAPTURE-ANALYSIS.md), [təkrar yoxlamada](AVIS-CAPTURE-REVALIDATION.md) və [2.2.4 hesabatında](AVIS-CAPTURE-DEEP-REVIEW.md) saxlanılır.

## İlkin sübutla tutuşdurma

Paketin giriş qaydaları, coverage məhdudiyyətləri, API indeksləri, tam status/fayl mübadilələri və əlaqəli frontend mənbələri oxundu. HAR-da 651 mübadilə, ayrılmış API qatında 223 gövdə, source-map qatında 2 931 mənbə faylı var. Arxivin bütövlüyü ayrıca yoxlanır; bu saylar bütün mənbə sətirlərinin əl ilə oxunması iddiası deyil.

| Sahə | Əsas mənbə | Təsdiqlənən müqavilə |
| --- | --- | --- |
| Cədvəl | `S02409__index.tsx:515`, `S02871__utils.tsx:50`, `S02776__data.tsx` | Kimlik `taskType#regNumber#id#status` formasındadır; qoşma widget-i tapşırıq sətrinin daxilindədir. |
| ORDER | `H00024`, `H00028`, `H00030`, `H00031`, `H00061`, `H00154`, `H00158`; `S00430__useAdminDocExamine.tsx`, `S01887__order.ts` | `MAIN_SIGN`, downloaded PUT, aktual `reviewComplete`, complete PUT və `familiarized`/metadata təsdiqi. |
| KARG | `H00036`, `H00038`, `H00040`, `H00041`, `H00056`, `H00057`; `S01365__useRead.tsx`, `S01864__karg.ts` | `examine` icazəsi, `incoming/tasks/exec/{id}/markAsRead`, `{comment:""}`, sonra `isRead`. |
| INTERNAL | `H00134`, `H00150`, `H00153`, `H00157`, `H00291`; `S01674__useIntDocExamine.tsx`, `S01881__internal.ts` | Ayrı storage `fileId`, `acquaintce` yazılışı, `read` icazəsi və ayrıca markAsRead POST-u. |
| OUTGOING | `H00003`, `H00011`, `H00014`, `H00019`, `H00307`, `H00449`, `H00453`; `S00037__useOutDocExamine.tsx`, `S01889__outgoing.ts` | `isDownloaded`, `examine` icazəsi, acquaintance/markAsRead POST-u və son status təsdiqi. |
| Fayl və sessiya | File Storage-un 14 tam GET cavabı; `S01877__fileStorage.ts`, `S01878__fileStorage.ts`, `S02268__fetchBaseQueryWrapper.tsx`, `S02270__refreshToken.ts`, `S02272__index.ts` | `fileId`, `X-Task-Id`, təzə token/request ID, HTTP body-ləri və ayrıca login sessiyası. |

`Sxxxxx` yolları paketin `06_source_code/application/application/` qovluğuna nisbidir: əksəriyyəti `general/`, wrapper və refresh `services_Api/`, Storage isə `services_Storage/` altındadır. `Hxxxxx` mübadilələri `04_network/exchanges/{module}/` altındadır.

OUTGOING-in 11 status cavabında `document.registerNumber` və `document.registrationNumber` fərqli dəyərlərdir. Birincisi cədvəldə/API-də istifadə olunan sənəd kimliyidir; ikincisini onun bərabər alias-ı saymaq düzgün axınları dayandırardı. Kod bu sahələri eyniləşdirmir. Eyni sənəd üçün fərqli taskNumber-lərin statusları da birləşdirilmir. INTERNAL markAsRead müqaviləsi mənbə kodunda təsdiqlənir; saxlanmış HAR-da həmin POST-un olmaması istifadəçinin onu icra etmədiyi kimi təqdim edilmir.

## Əlavə düzəlişlər

1. **Daxili DOM açarı yanlış tapşırıq yaradırdı.** Əvvəl resolver namizəd elementdən başlayıb ilk `data-row-key` atributunu götürürdü. Əsas sətrin içindəki widget-də başqa task açarı olanda, ayrıca tapşırıq aşkarlana və ya eyni task üçün ziddiyyətli sənəd səbəbindən start rədd edilə bilərdi. İndi ən yaxın faktiki `tr`/`role=row` elementinin DOM və ya React kimliyi əvvəl yoxlanır. Bu üstünlük beş DOM səviyyəsindən dərində də işləyir. Badge eyni qaydanı tətbiq edir. Kimliyi olmayan sətrlər üçün əvvəlki DOM/React fallback dəstəyi saxlanır.

2. **JSON-un təkrarlanan sahəsi əvvəlki dəyəri gizlədirdi.** Adi `JSON.parse` eyni obyektin son sahəsini saxlayırdı: məsələn, `"confidential":true,"confidential":false` və ya `"error":"denied","error":false`. Yeni parser status, actions, qoşma və mutation cavablarında hər obyektin açarlarını ayrıca yoxlayır. Unicode escape ilə eyni ada çevrilən açarlar da təkrar sayılır. Ayrı obyektlərdə eyni sahə adı və string daxilindəki delimiter-lər qəbul edilir. Scanner iterativdir; 8 MiB-lik string üçün regex stack xətası yaratmır və mövcud 32 MiB metadata həddini saxlayır. Xəta mutation-dan sonra aşkarlansa həmin mutation təkrarlanmır və oxunma uğurlu sayılmır.

3. **HTTP 200 binary cavabının özü xəta ola bilirdi.** Əvvəl generic MIME və `.bin` adı ilə gələn HTML login səhifəsi və ya JSON biznes xətası `BINARY/unverified` kimi saxlanıb oxunma POST-una yol aça bilirdi. İndi ilk 4 KiB daxilində başlayan HTML sənədi, o cümlədən BOM/XML girişli formalar tanınır; XHTML MIME-i də rədd edilir. JSON-a bənzər və 32 MiB həddinə daxil olan gövdələrdə portalın `error`, `errors`, `applicationErrorCode`, `validationException(s)` sahələri yoxlanır. Bu JSON-larda duplicate-key yoxlaması da işləyir. Adi mətn/binary və biznes xətası daşımayan generic JSON qoşmaları əvvəlki unverified siyasətini saxlayır.

4. **Saxlama adı host fayl sisteminə uyğunlaşdırıldı.** `CON.pdf`, `NUL`, `COM1`–`COM9`, `LPT1`–`LPT9` və Windows-un superscript rəqəm variantlarına `_` prefiksi əlavə olunur. Ad UTF-8 üzrə 240 bayta endirilir; normal genişlənmə saxlanır və Unicode simvolu yarıya bölünmür. `originalFileName` tam ilkin adı saxlayır. Format/imza yoxlaması qısaldılmış ada əsaslanmır.

Bu nasazlıqlar izolə edilmiş ssenarilərdə təkrar yaradıldı; capture sessiyasında məhz bu xətaların baş verdiyi iddia edilmir. Dörd mövcud tapşırığın backend müqavilələri saxlanılıb. İkinci saytın adapteri və ya icazəsi əlavə edilməyib, `catched` daxilindəki sübutlar redaktə olunmayıb.

## Yoxlama

Başlanğıcda **608 test / 22 fayl** keçirdi. Yeni regression faylının ilk 25 halından düzəlişsiz kodda **22-si uğursuz**, üçü uğurlu idi (`test-results/avis-2.2.5-before.log`). Sonradan iki 8 MiB JSON halı və üç badge halı əlavə edildi. `tests/capture-completion.test.ts` davranışı tam engine axını ilə, `tests/badge-regressions.test.ts` isə görünən növ etiketini yoxlayır.

Tam yoxlama əmri `npm run verify`-dır: TypeScript, Biome, Vitest, Chrome production build-i və native Chromium testləri. Yeni native ssenarilər həqiqi browser download-u, diskdəki fayl baytları/adı, iki DOM/React sətri, duplicate JSON, yanlış MIME-li xəta cavabı və böyük JSON oxunmasını əhatə edir. Firefox ayrıca `npm run build:firefox` ilə yığılır. Arxivin öz `tools/verify_package.py` skripti standart oxuma rejimində işlədilir; nəticə `test-results/avis-2.2.5-evidence.log` faylına yazılır.

| Yoxlama | Nəticə | Sübut |
| --- | --- | --- |
| `npm run verify` | TypeScript, Biome, **638 test / 23 fayl**, Chrome MV3 build, əsas Chromium sınağı və **67 əlavə ssenari** keçdi; `browserErrors=[]`. | `test-results/avis-2.2.5-verify.log`, `test-results/browser-report.json`, `test-results/browser-audit-regressions.json` |
| Lokal capture replay | Beş BDOC, 14 tam File Storage cavabı və 20 ayrı status snapshot-ı mövcud 39 lokal sınaqla keçdi. | `tests/capture-local.test.ts`, ümumi verify log-u |
| `npm run build:firefox` | Firefox MV2 **2.2.5** build keçdi. | `test-results/avis-2.2.5-firefox.log` |
| Capture paketinin tamlığı | **25 yoxlama keçdi**: 3 917 ilkin fayl, 19 979 hadisə, 651 HAR mübadiləsi, source-map mənbələri və bütün paket manifest-i uyğundur; `errors=[]`. | `test-results/avis-2.2.5-evidence.log` |
| Hazır ZIP-lər | Chrome və Firefox üçün hər biri 12 fayl; bütün baytlar build ilə eyni, CRC və manifest icazələri düzgündür. | `test-results/avis-2.2.5-release-validation.json`, `releases/SHA256SUMS.txt` |

Hazır paketlər [releases/](releases/README.md) daxilindədir. Production manifest-lərində `activeTab`, `scripting`, `storage`, `downloads` icazələri var; native testin əlavə AVİS host grant-ı bu ZIP-lərə daxil deyil.

## Sərhədlər

Native sınaqlar real Chromium API-lərindən istifadə edir, AVİS sorğuları isə lokal qarşılanır. Captured tokenlər və şəxsi sənədlər yeni fixture-lərə və buraxılış ZIP-lərinə köçürülmür. Lokal replay-də read-dən sonrakı status keçidləri test modelidir. Uyğun manifest-i olmayan INTERNAL `H00291` başqa sənədin siyahısı ilə tamamlanmır.

Fayl prefix yoxlaması tam məzmun validatoru deyil; böyük və naməlum binary formatlar üçün əvvəlki yoxlama hədləri qüvvədədir. BDOC trust chain/revocation və əlavə imzaların tam yoxlanması, tam PDF validatoru, server `fileHash` alqoritmi, pagination və worker restart-dan sonra avtomatik davam bu buraxılışın funksionallığına daxil deyil. Firefox build və API modeli ilə yoxlanır; native Firefox sınağı aparılmır.
