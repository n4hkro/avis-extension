# AVİS capture təhlili və tapşırıq əlçatanlığı — 2.2.9

5 dekabr 2026. Mənbə `catched/catcher-AI-f2aada23` paketidir. Bu mərhələ əvvəlki 2.2.0–2.2.8 düzəlişlərini saxlayaraq portalın seçim qaydaları, tapşırıq statusunun yenilənməsi və cədvəlin məlumat hissəsinin sahibliyini tamamlayır. `hesabat.taxes.gov.az` üçün kod və paket dəyişdirilməyib.

## Araşdırmanın əhatəsi

`AGENTS.md`, `AI_START_HERE.md`, `AI_CONTEXT.json`, qrup bələdçisi, source və endpoint indeksləri oxunub. Dörd sənəd modulu, Task Management və File Storage mübadilələrinin metodları, resursları və cavab sxemləri cari kodla tutuşdurulub. Dörd oxunma hook-u, ortaq API/Storage wrapper-ləri, task siyahısı və Table/RcTable quruluşu yoxlanıb. Saxlanmış səhifələrin script-ləri işə salınmayıb.

Paketin 2 931 mənbə qeydi bütövlük və indeks kontekstini verir; bütün vendor kodunun hər sətrinin ayrıca manual auditi iddia edilmir. 651 HAR girişinin hamısı tam API cavabı deyil. İlkin `unavailable`, `budget`, `partial`, `complete:false` və runtime məhdudiyyətləri saxlanır. Sınaqlardakı sonrakı status keçidləri ayrıca modeldir.

Əvvəlki əsas müqavilələr yenidən təsdiqlənib: modul üzrə ayrıca read/actions yolları, INTERNAL `acquaintce` yazılışı, OUTGOING `isDownloaded`, ORDER `familiarized` və `MAIN_SIGN`, attachment `id` əvəzinə storage `fileId`, bütün ad/MIME alias-ları, sessiya davamlılığı, native download completion və dəyişən qoşma siyahısı.

## İlkin sübutlar

`Sxxxxx` faylları `06_source_code/application/application/` altındadır. `06_source_code/source_index.jsonl` hər birini dəyişməz original mənbə yolu və hash-i ilə bağlayır.

| Mövzu | Mənbə | Müqavilə |
| --- | --- | --- |
| Məşğul tapşırığın seçilməsi | `general/S02409__index.tsx:281`, `:432`, `:443`, `:446` | `IN_PROGRESS` sətrinə tək seçimdə maneə qoyulur; checkbox söndürülür, bulk seçimdən çıxarılır. |
| Status sözlüyü | `general/S02262__task.ts:1` | `IN_PROGRESS` portalın ayrıca task statusudur; `IN_WORK` ilə eyni deyil. |
| Əsas task cədvəli | `general/S02409__index.tsx:513`, `:537` | Sətir açarı statusu daşıyır; əsas RcTable `task-table` markerini alır. |
| Table quruluşu və boş vəziyyət | `components_Table/S02124__Table.tsx:572–637`; dörd `07_ui/mhtml_parts/*/0001.html` | Table məlumat hissəsi, header və boş placeholder ayrı rollardır; yalnız məlumat cədvəlinin tbody sətrləri task kimi qəbul edilməlidir. |
| ORDER task statusu | Task Management `H00030`; ORDER `H00154`, `H00158` | Review DTO `downloaded`/`familiarized` daşıyır, task statusunu daşımır. Aktual status üçün Task Management də yenilənməlidir. |
| Digər modulların statusu | KARG `H00056/H00132/H00152/H00156`, INTERNAL `H00153/H00157/H00291`, OUTGOING statusları | `task.status`, `task.type` və task/document identifikatorları status DTO-larında verilir. |
| Status metadatası | Task Management `H00013/H00030/H00043/H00071/H00294/H00448`; dörd modulun frontend DTO-ları | Status və action kodları mətn, `isNew`/`isErroneous` boolean, `lastAction` ayrıca obyektdir. Verilməyən/null optional sahələr saxlanır. |

Capture-də `IN_PROGRESS` ilə uğursuz avtomatlaşdırma hadisəsi qeydə alındığı iddia edilmir. Məşğulluq qaydası frontend mənbəsindən, keçid ssenariləri isə izolə edilmiş modellərdən gəlir.

## Düzəlişlər

### 1. Serverdə emal olunan tapşırıqlar ötürülür

Əvvəl `IN_PROGRESS` sətirindən də status, qoşma və oxunma sorğuları göndərilə bilirdi. İndi DOM açarındakı həmin status ilkin yoxlamada heç bir portal sorğusu olmadan ötürülür. İlkin server cavabı məşğul status göstərirsə də qoşma sorğusu göndərilmir; növbə sonrakı seçilmiş tapşırıqla davam edir.

Bu sətr əvvəlki maksimum say semantikasını qoruyur: limit ilk uyğun görünən sətirlərə aiddir. Məşğul və artıq oxunmuş sətir limiti tutur. `skippedInProgress` ayrıca hesablanır; popup və dashboard-un ortaq yekun mətni ötürülmə səbəbini göstərir. Məşğul sətir oxunmuş kimi sayılmır.

İlkin yoxlamadan sonra oxunan aktual status məşğul vəziyyətə keçərsə növbə xəta ilə dayanır. Yeni read/download mutation göndərilmir və sonrakı tapşırığa keçilmir. Artıq qəbul edilmiş read mutation üçün təsdiq gözləməsi isə aralıq `IN_PROGRESS` cavabını izləyir, mutation-u təkrarlamır və yenə müsbət `isRead`/`familiarized` tələb edir.

Mənbə: `src/entrypoints/console.ts`, `src/features/task-processing/engine-types.ts`, `src/shared/run-presentation.ts`.

### 2. ORDER-in ilkin konteksti sonrakı statusu əvəz etmir

Əvvəl `getTaskInfoAny` ilkin Task Management kontekstini təkrar istifadə edirdi. Review DTO-sunda task statusu olmayan ORDER tapşırığı məşğul vəziyyətə keçəndə ilk fayl sorğusu köhnə kontekstlə göndərilə bilərdi. İndi hər ORDER status qərarı Task Management-i actions sorğusu göndərmədən yeniləyir. Həll edilmiş `taskNumber`, sənəd və task növünün əvvəlki kimlik yoxlamaları saxlanır.

Serverdə artıq oxunmuş ORDER task-ı actions tələb etmədən ötürülür. Read qəbulundan sonra Task Management metadata-sı gecikərsə review DTO-nun müsbət `familiarized` təsdiqi işləyir.

Mənbə: `ensureAdminDocReviewContext`, `getTaskInfoAny`, `getTaskInfoOptional`, `confirmAdminRead`.

### 3. Natamam və birmənalı olmayan RcTable məlumat hissəsi rədd edilir

Əvvəl tanınmış `div.vis-table` daxilində məlumat hissəsi tapılmayanda axtarış bütün əsas kökə qayıdırdı. Birdən çox data region və ya table olduqda ilk variant seçilirdi. Header/footer widget açarları belə vəziyyətdə task kimi işlənə bilərdi.

İndi tanınmış portal cədvəlində yalnız bir görünən, həmin RcTable-a məxsus `.vis-table-body` və ya `.vis-table-content`, onun daxilində isə bir əsas HTML table və tbody tələb olunur. Gizli köhnə regionlar nəzərə alınmır. İç-içə cədvəllər əsas məlumat cədvəli sayılmır. Region/table/tbody yoxdursa və ya bir neçə görünən variant varsa start heç bir API sorğusu göndərmədən rədd edilir.

Məlumat table-ının daxilindəki thead/tfoot sətrləri də emala və limitə daxil edilmir. TaskType nişanları eyni sərhədi tətbiq edir; natamam/birmənalı olmayan quruluşda qalan köhnə nişanlar silinir. Marker olmayan köhnə layout və markerli adi HTML table üçün mövcud fallback saxlanır. Capture-dəki dörd original MHTML və təsdiqlənmiş boş cədvəl işləyir.

Mənbə: `src/entrypoints/console.ts`, `src/entrypoints/tasktype-badges.ts`.

### 4. Optional task metadatasının tipləri yoxlanır

Verilən `task.status`/`task.type`, `isNew`/`isErroneous`, `lastAction`, onun `code` və `actionTs` sahələri istifadə edilməzdən əvvəl yoxlanır. Obyekt əvəzinə massiv, boolean əvəzinə mətn və digər pozulmuş dəyərlər emalı dayandırır. Qayda mövcud status, manifest, actions və dolu mutation cavablarının task kimliyi yoxlamasına daxildir. Optional sahələrin olmaması və ya null olması qəbul edilir.

Mənbə: `validateTaskIdentity`.

## Yoxlama

`tests/capture-task-availability.test.ts` 44 ssenari ilə dörd modulun seçim/status keçidlərini, ORDER metadata yenilənməsini, maksimum sayı, panelin yekun mətnini, cədvəl sahibliyini və metadata tiplərini yoxlayır. Eyni final test faylı 2.2.8 kodunun izolə edilmiş surətində işlədilib: **39 uğursuz, 5 uğurlu**. Cari kodla bütün 44 sınaq keçib. Baseline `.migration/availability-baseline-*` daxilində qurulub; işlək mənbə geri dəyişdirilməyib.

| Yoxlama | Nəticə / lokal qeyd |
| --- | --- |
| `npm run verify` | Strict TypeScript, Biome, **816 test / 27 fayl**, Chrome MV3 2.2.9 build, əsas native Chromium sınağı və **110 əlavə ssenari** keçib; hər iki brauzer hesabatında `browserErrors` boşdur. `test-results/avis-2.2.9-verify.log`, `browser-report.json`, `browser-audit-regressions.json`. |
| Lokal capture replay | 43 sınaq: beş BDOC, 14 tam File Storage cavabı, 20 status snapshot-ı, dörd original MHTML. Manifesti çatışmayan INTERNAL H00291 başqa sənədin faylları ilə əvəz edilmir. Sonrakı server keçidləri modeldir. `tests/capture-local.test.ts`, ümumi verify log-u. |
| Capture bütövlüyü | **25 yoxlama keçib**, `errors` boşdur: 3 917 ilkin fayl, 19 979 hadisə, 651 HAR mübadiləsi, 15 PDF / 41 səhifə. Verifier `-B` ilə, yazma seçimləri olmadan işlədilib. `test-results/avis-2.2.9-evidence.log`. |
| Firefox MV2 | 2.2.9 production build keçib. `test-results/avis-2.2.9-firefox.log`. |
| Chrome və Firefox ZIP-ləri | Hər paketdəki 12 fayl build ilə bayt-bayt eynidir; CRC/SHA-256, versiya və dörd production icazəsi yoxlanıb. Host icazəsi və capture JWT-si yoxdur. Əvvəlki **22 paket** ilkin SHA-256 ilə uyğundur. `test-results/avis-2.2.9-release-validation.json`, `releases/SHA256SUMS.txt`. |

Native suite-ə 13 yeni ssenari əlavə edilib: beş natamam/birmənalı olmayan data layout, üç görünən-region/tbody sərhədi, iki məşğul tapşırığın ötürülməsi, iki məşğul statusa keçid və qəbul edilmiş read üçün gecikən təsdiq. Əvvəlki ssenarilər, o cümlədən real native download baytları, paralel start və hər iki paneldən stop nəzarəti də keçib.

Hazır paketlər və yeniləmə addımları [releases/README.md](releases/README.md) daxilindədir. `.output/chrome-mv3` və `.output/firefox-mv2` yenilənib. Brauzerdə extension-u **Reload** edib AVİS səhifəsini yeniləmək lazımdır.

## Əhatə sərhədləri

Tapşırıq statusunun yoxlanması müşahidə olunan qərar nöqtələrinə aiddir; backend ilə atomik transaction yaratmır və server icazəsini əvəz etmir. Artıq başlanmış endirmə və qəbul edilmiş mutation geriyə qaytarılmır. Yeni endpoint və ya təsdiqləmə/imzalama workflow-u əlavə edilməyib. Pagination, avtomatik scroll və worker restart-dan sonra davam mövcud əhatəyə daxil deyil.

Canlı AVİS hesabına sorğu göndərilməyib. Saxlanmış tokenlər, şəxsi məlumatlar və sənəd baytları production paketlərinə/test fixture-lərinə köçürülməyib. BDOC-un mövcud riyazi yoxlaması sertifikat trust chain, OCSP/CRL və bütün əlavə imzaları təsdiqləmir. Firefox üçün build/API modeli yoxlanır; native Firefox sınağı yoxdur.
