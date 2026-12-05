# AVİS araşdırmasının təkrar təhlili — 2.2.3

5 dekabr 2026 tarixində `catched/catcher-AI-f2aada23` arxivi cari 2.2.2 kodu ilə yenidən tutuşduruldu. Dörd dəstəklənən növün status, action, qoşma və oxunma müqavilələri ilkin HAR cavabları və source map-lərdən çıxarılmış frontend mənbələri ilə yoxlanıldı. Əvvəlki [təhlildə](AVIS-CAPTURE-ANALYSIS.md) tətbiq edilmiş API yolları təsdiqləndi. Əlavə sayt `hesabat.taxes.gov.az` üçün kod və funksionallıq əlavə edilmədi; həmin capture dəyişdirilmədi.

SHA-256 ilə bütün **3 917 ilkin fayl** və **2 931 çıxarılmış frontend mənbə faylı** öz indeksləri ilə yenidən yoxlanıldı: uyğunsuzluq yoxdur. Yoxlama yalnız oxuma əməliyyatları ilə aparıldı; nəticə `test-results/capture-2.2.3-source-validation.json` daxilindədir.

## Mənbələrin nəticəsi

| Müqavilə | İlkin sübut | Nəticə |
| --- | --- | --- |
| Cədvəl açarı | `06_source_code/application/application/general/S02409__index.tsx:515`, `S02871__utils.tsx:50` | Açar `taskType#regNumber#id#status` formasındadır; task növü kimliyin hissəsidir. |
| ORDER oxunması | `04_network/exchanges/order/H00028.json`, `H00031.json`, `H00154.json`, `H00158.json`; `S00430__useAdminDocExamine.tsx` | `reviewComplete`, `PUT review/complete`, `{comment:""}`, `downloaded`/`familiarized` müqavilələri saxlanır. |
| Incoming oxunması | `04_network/exchanges/karg/H00041.json`, `H00056.json`, `H00057.json`, `H00132.json`; `S01365__useRead.tsx` | `examine=true`, `POST incoming/tasks/exec/{id}/markAsRead`, `isRead` təsdiqi saxlanır. |
| Internal oxunması | `04_network/exchanges/internal/H00150.json`, `H00153.json`, `H00157.json`, `H00291.json`; `S01881__internal.ts`, `S01674__useIntDocExamine.tsx` | `acquaintce` yazılışı düzgündür. Single-task action GET-i və read POST-u frontend mənbəsindən gəlir; bu capture-də müşahidə edilmiş request kimi təqdim edilmir. |
| Outgoing oxunması | `04_network/exchanges/outgoing/H00011.json`, `H00014.json`, `H00019.json`, `H00449.json`, `H00453.json`; `S01889__outgoing.ts` | `isDownloaded`, `examine=true`, ayrıca acquaintance/read endpoint-i saxlanır. |
| Fayl sorğusu | `04_network/exchanges/file-storage/H00006.json`, `H00025.json`, `H00136.json`; `S01877__fileStorage.ts`, `S01878__fileStorage.ts` | Storage `fileId` və `X-Task-Id` işlədilir; attachment `id` əvəzedici deyil. |
| Biznes xəta formatı | `06_source_code/application/application/services_Api/S02268__fetchBaseQueryWrapper.tsx`, `S02270__refreshToken.ts` | `applicationErrorCode`, `validationException`, `validationExceptions` sahələri xəta müqaviləsinin hissəsidir. |
| Sessiya yenilənməsi | Eyni `S02268`/`S02270` mənbələri; `05_identity_storage/identity_profiles.jsonl` | Hər sorğuda aktual token oxunur; eyni girişin yenilənməsi ilə başqa giriş fərqləndirilir. Tokenlər yeni mənbə/test/paket fayllarına köçürülmür. |

`registrationNumber` və `registerNumber` eyni sahə sayılmadı: outgoing status cavablarında ikisi müxtəlif dəyərlər daşıyır. İdentifikator yoxlaması endpoint-lərin işlətdiyi canonical sənəd nömrəsi ilə aparılır. INTERNAL `H00291`-də başqa task/sənəd var; onun üçün olmayan ayrıca attachment-list sorğusu başqa sənədin siyahısı ilə əvəz edilmir.

## Tətbiq edilmiş düzəlişlər

1. **Bir görünən sətirdən köhnə tapşırıq yaratma xətası.** 2.2.2 bütün DOM/React/fiber/parent açarlarını toplayırdı. Cari DOM sətiri ilə köhnə React açarı birlikdə növbəyə düşə, yaxud eyni task ID üçün son açar cari sənədi əvəz edə bilirdi. İndi DOM açarı əsasdır; DOM yoxdursa sətirin host props-u, sonra ən yaxın fiber açarı seçilir. Fiber daxilində açar tapıldıqdan sonra daha uzaq row/table metadata-sına keçilmir. Uşaq elementin köhnə props-u cari sətri dəyişmir. Engine və görünən task badge-ləri eyni üstünlük qaydasından istifadə edir.

2. **Ziddiyyətli kimlik və modullar üzrə deduplikasiya.** Eyni React sətrində fərqli task/sənəd kimlikləri və ya eyni modul/task üçün fərqli sənəd göstərən iki görünən sətir sorğulardan əvvəl launch xətası verir. Növbənin və icranın deduplikasiyası artıq `taskType + taskId` üzrədir. Eyni modul/task/sənədin təkrar DOM təmsilləri bir dəfə işlənir. Açarda dəqiq dörd dolu hissə tələb olunur. Rəqəm ID-lər mətn kimi saxlanır.

3. **Bütün HTTP gövdələrinin tamlığı.** Əvvəlki `Content-Length` uyğunluğu yalnız File Storage fayllarında idi. İndi ümumi HTTP reader JSON status/action/qoşma və mutation cavablarını da verilmiş uzunluqla bayt səviyyəsində tutuşdurur. Yarımçıq status JSON-u sintaktik düzgün olsa belə qəbul edilmir. HTTP encoding olduqda brauzerin decode etdiyi baytlar ayrıca ölçü həddinə tabe olur; sıxılmış uzunluq onlarla müqayisə edilmir. Mutation HTTP 206 və `Content-Range` cavabları rədd edilir. Mutation təkrarı yoxdur.

4. **Cavabdan sonra sessiya yoxlaması.** Başlıqlardan sonra sessiya artıq yoxlanırdı, amma asinxron body oxunarkən dəyişən girişin cavabı status təsdiqinə çata bilirdi. İndi reader gövdəni tamamladıqdan sonra da ilkin girişlə uyğunluğu yoxlayır; başqa girişdən gələn `isRead=true` uğur/skip sayılmır.

5. **JSON tipi və biznes xəta sahələri.** JSON media tipi tam və hərf registrindən asılı olmadan yoxlanır: `APPLICATION/JSON` və `application/problem+json` qəbul edilir; `application/jsonp` və HTML parametrində görünən `+json` qəbul edilmir. Mövcud error/errors/validationException yoxlamasına portal mənbələrindəki `applicationErrorCode` və `validationExceptions` əlavə edildi. HTTP 200 həmin biznes xətalarını uğura çevirmir.

Bu problemlər capture-də faktiki baş vermiş server xətaları kimi təqdim edilmir. Capture müqavilələri ilə kodun tutuşdurulması onların mümkün olduğunu göstərdi; ayrıca lokal və native browser modelləri səhv davranışı təkrarladı.

## Yoxlama

İlk 19 yeni regression testinin **16-sı düzəlişdən əvvəl uğursuz oldu**, 3-ü artıq dəstəklənən davranışı təsdiqlədi. Sonra sessiyanın body oxunarkən dəyişməsi, əlavə biznes xəta sahələri, yanlış MIME və React uşaq açarı sınaqları əlavə edildi. İlkin log `test-results/capture-revalidation-before.log` daxilindədir.

`tests/capture-revalidation.test.ts` kimlik və HTTP müqavilələrini, `tests/badge-regressions.test.ts` eyni sətirlərin görünən etiketlərini yoxlayır. `tests/capture-local.test.ts` status və attachment JSON-larını artıq faktiki HTTP başlıqları ilə replay edir. Lokal 39 sınaq bütün 20 status snapshot-ını, uyğun manifest olan 19 axını, 14 tam File Storage cavabını və 5 BDOC-u əhatə edir. Sonrakı server status keçidləri test modelidir; müşahidə olunmuş cavab kimi göstərilmir.

Yekun nəticə: **580 test / 21 test faylı**, TypeScript, Biome, Chrome MV3 build-i, əsas native Chromium sınağı və **50 əlavə browser ssenarisi** keçdi; browserErrors boşdur. Firefox MV2 build-i də keçdi. 2.2.3-də 28 regression testi və 7 native browser ssenarisi əlavə edildi. Faktiki JSON body baytları ilə ayrıca 39 lokal test yenidən keçirildi.

Tam yoxlama `npm run verify`, Firefox build-i `npm run build:firefox` ilə aparılır. Nəticə log-ları `test-results/capture-2.2.3-verify.log` və `capture-2.2.3-firefox-build.log`, native browser hesabatları `test-results/browser-smoke.json` və `browser-audit-regressions.json` daxilindədir. Production icazələri `activeTab`, `scripting`, `storage`, `downloads` olaraq qalır. Native browser sınaqlarında bütün portal sorğuları lokal cavablarla əvəz olunur; canlı hesabda mutation göndərilmir.

Hazır paketlər və quraşdırma [releases/README.md](releases/README.md) daxilindədir. BDOC üzrə sertifikat zənciri/revocation və native Firefox sınağının olmaması barədə əvvəlki məhdudiyyətlər qüvvədədir.
