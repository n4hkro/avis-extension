# AVİS arxivinin təkrar dərin təhlili — 2.2.10

5 dekabr 2026. Hədəf `catched/catcher-AI-f2aada23` daxilindəki AVİS araşdırmasıdır. `hesabat.taxes.gov.az` üçün funksionallıq və ikinci capture paketi dəyişdirilməyib.

## Təhlil və ilkin sübut

Paketin `AGENTS.md`, `AI_START_HERE.md`, `AI_CONTEXT.json` və `02_catalog/group_guide.json` konteksti oxunub. Endpoint indeksi, dörd sənəd modulunun generated API-ləri, oxunma hook-ları, Task Management/File Storage müqavilələri və mövcud 2.2.0–2.2.9 düzəlişləri cari icra kodu və testlərlə tutuşdurulub. İlkin baseline: **816 test / 27 fayl**, hamısı uğurlu.

AVİS paketinə nisbətən əsas mənbələr:

| Mövzu | İlkin mənbə | Nəticə |
| --- | --- | --- |
| Tapşırığın əlçatanlığı | `06_source_code/application/application/general/S02409__index.tsx:281`, `:432`, `:443` | `IN_PROGRESS` sətirləri seçilmir və checkbox söndürülür. Qayda yalnız növbənin başlanğıcına aid olmamalıdır. |
| Statusun sətir açarına daxil olması | Həmin `S02409__index.tsx:515`; `general/S02871__utils.tsx:50` | Açar `taskType#regNumber#id#status` formasındadır. Eyni kimliyin fərqli statusları eyni snapshot kimi birləşdirilə bilməz. |
| RcTable məlumat quruluşu | `components_Table/S02124__Table.tsx`; dörd `07_ui/mhtml_parts/*/0001.html` | Əsas məlumat table-ının görünən tbody-si header/footer və gizli köhnə məlumatdan ayrılır. |
| Fayl və task əlaqəsi | `general/S01877__fileStorage.ts:28`; captured File Storage cavabları | `/v2/file` storage `fileId` və `X-Task-Id` qəbul edir. Kimlik/status yoxlaması hər yeni cəhddən əvvəl təzələnir. |
| Modul üzrə status və oxunma | `general/S01864__karg.ts`, `S01881__internal.ts`, `S01887__order.ts`, `S01889__outgoing.ts`; `04_network/endpoint_index.json` | KARG `readTaskInfo`, INTERNAL `acquaintce`, OUTGOING `acquaintance` və ORDER review/Task Management müqavilələri saxlanır. |
| Action və tamamlanma | `general/S00430__useAdminDocExamine.tsx`, `S01365__useRead.tsx`, `S01674__useIntDocExamine.tsx`, `S00037__useOutDocExamine.tsx` | Hər növün öz action və read əməliyyatı var; mutation təkrarlanmır, server təsdiqi ayrıca alınır. |

Status, qoşma və binary cavablarının faktiki replay-i `tests/capture-local.test.ts` daxilində qalır. Paketdə müşahidə olunmayan status keçidləri yeni testlərdə ayrıca modelləşdirilir. Bütün 2 931 mənbənin hər sətrinin manual auditi və ya canlı backend davranışının təsdiqi iddia edilmir.

## Tapılmış və düzəldilmiş boşluqlar

1. **Fayl emalı zamanı köhnəlmiş task statusu.** Əvvəl task statusu qoşmalardan əvvəl və bütün endirmələrdən sonra yoxlanırdı. Manifest sorğusu, böyük faylın oxunması, kriptoqrafik yoxlama və retry fasiləsi arasında task məşğul vəziyyətə keçə bilərdi; fayl yenə sorğulana və ya diskə yazıla bilərdi. İndi ilk File Storage sorğusundan, hər retry-dən və saxlamadan əvvəl aktual status və kimlik yoxlanır. ORDER üçün Task Management də yenilənir. `IN_PROGRESS`, HTTP/format xətası və dəyişmiş kimlik növbəni dərhal dayandırır; sonrakı fayla və tapşırığa keçilmir. Retry yoxlaması transport catch-dən kənardadır və həmin yoxlamanın xətası yeni retry yaratmır.

2. **Əlavə resurslarda məşğul statusun nəzərə alınmaması.** Qoşma envelope-u və action JSON-u kimlik yoxlamasından keçsə də, verilmiş `task.status=IN_PROGRESS` əməliyyatı dayandırmırdı. İndi bu cavablar da yeni əməliyyata mane olur. Artıq qəbul edilmiş mutation cavabında/təsdiqində aralıq məşğul statusun müşahidəsi əvvəlki kimi dəstəklənir.

3. **Fayl yoxlanarkən paralel oxunma.** Yeni qərar nöqtəsində müsbət `isRead`/ORDER read metadatası aşkar edilərsə task `ALREADY_READ` olur. Əlavə fayl saxlanmır, read/download mutation göndərilmir və növbə növbəti seçilmiş task ilə davam edir. Müsbət oxunma müşahidəsi növbəti gecikmiş cavabda itirilmir; artıq tamamlanmış endirmələr hesabatda saxlanır.

4. **Ziddiyyətli status açarları.** Əvvəl React alias-larının müqayisəsi açarın status hissəsini çıxarırdı. Eyni task üçün DOM dublikatları da ilk statusla birləşdirilirdi. İndi fərqli React status alias-ları və eyni task üçün ziddiyyətli görünən DOM statusları emal başlamadan rədd edilir. Committed DOM açarının köhnə React metadata-sına üstünlüyü saxlanır.

5. **Birdən çox görünən tbody.** Əvvəl tbody-nin mövcudluğu yoxlanırdı, lakin eyni data table-ında bir neçə görünən tbody-dən task toplamaq mümkün idi. İndi məhz bir görünən tbody tələb olunur. Gizli köhnə tbody nəzərə alınmır; taskType nişanları eyni sərhədi tətbiq edir və birmənalı olmayan quruluşda silinir.

İcra dəyişiklikləri `src/entrypoints/console.ts` və `src/entrypoints/tasktype-badges.ts` daxilindədir. Popup və dashboard mövcud ortaq nəticə modelindən istifadə edir. Versiya package/lockfile və manifestdə **2.2.10** olaraq uyğunlaşdırılıb.

## Yoxlama

Yeni `tests/capture-operation-boundaries.test.ts` dörd növ üzrə statusun manifestdən sonra, fayl cavabı zamanı, endirmələr arasında və retry zamanı dəyişməsini; status xətasını; dəyişmiş kimliyi; qoşma/action-dakı məşğul statusu; paralel oxunmanı; ziddiyyətli açarları və tbody sahibliyini yoxlayır. İlk 43 ssenari əvvəlki kodla işlədilib: **42 uğursuz, 1 uğurlu**. Sonra paralel oxunma üçün səkkiz ssenari əlavə edilib. Bunlar captured hadisələr kimi təqdim edilmir.

Əvvəlki mutation/read təsdiqi və revoked-download sınaqları sorğu sayından asılı fixture-lər əvəzinə aid olduqları action/mutation keçidlərinə bağlanıb. `respondAfterRequest` helper-i yalnız test serverini modelləşdirir. Müsbət oxunma, server təsdiqi və mutation-un təkrarlanmaması tələbləri saxlanır.

| Yoxlama | Nəticə və lokal sübut |
| --- | --- |
| `npm run verify` | TypeScript, Biome, **867 test / 28 fayl**, Chrome MV3 build, əsas Chromium sınağı və **119 əlavə brauzer ssenarisi** keçib. Yeni unit faylında 51 ssenari var; əlavə native ssenarilərin sayı 110-dan 119-a yüksəlib. `test-results/avis-2.2.10-verify.log`, `browser-report.json`, `browser-audit-regressions.json`. |
| Lokal capture replay | Mövcud 43 sınaq da ümumi test nəticəsinə daxildir: beş BDOC, 14 tam File Storage cavabı, 20 ayrıca status snapshot-ı və dörd original MHTML cədvəli. Saxlanmış səhifə script-ləri işə salınmır. |
| Capture bütövlüyü | `python -B catched/catcher-AI-f2aada23/tools/verify_package.py` bütün **25 yoxlamanı** keçib; `errors` boşdur. 3 917 ilkin fayl, 19 979 hadisə, 651 HAR mübadiləsi və 15 PDF / 41 səhifə yoxlanıb. Yazma seçimləri istifadə edilməyib. `test-results/avis-deep-evidence.log`. |
| Firefox MV2 | Production **2.2.10** build keçib. `test-results/avis-2.2.10-firefox.log`. Native Firefox sınağı aparılmayıb. |
| Chrome/Firefox ZIP-ləri | Hər paketdəki **12 fayl** production build ilə bayt-bayt eynidir. CRC/SHA-256, versiya, manifest növü, yalnız dörd production icazəsi və JWT materialının olmaması yoxlanıb. Əvvəlki **24 paketin** SHA-256 cəmləri dəyişməyib. `test-results/avis-2.2.10-release-validation.json`, `releases/SHA256SUMS.txt`. |

Hazır paketlər [releases/README.md](releases/README.md) daxilindədir. `.output/chrome-mv3` və `.output/firefox-mv2` də yenilənib. Mövcud Chrome quraşdırmasında extension-u **Reload** edib AVİS səhifəsini yeniləmək lazımdır.

## Əhatə və tətbiq

Bu əlavə GET-lər hər uğurlu fayl üçün iki aktual status yoxlaması yaradır; hər retry də ayrıca yoxlanır. ORDER hər dəfə Task Management-i də sorğulayır. Növbə ardıcıllığı və seçilmiş fasilə saxlanır. Yoxlamalar backend ilə atomik transaction yaratmır və başlanmış endirməni/qəbul edilmiş əməliyyatı geri qaytarmır.

Canlı AVİS hesabı və saxlanmış giriş tokenləri ilə sorğu göndərilmir. Yerli captured replay şəbəkəsiz işləyir; sənədlərin baytları və şəxsi məlumatlar test fixture-lərinə və production paketlərinə köçürülmür. Pagination, worker restart-dan sonra davam, BDOC sertifikat trust chain/OCSP/CRL və bütün əlavə imzaların təsdiqi mövcud əhatədən kənardadır. Firefox üçün build/API modeli yoxlanır; native Firefox sınağı aparılmır.
