# Hazır Chrome extension paketi — 2.2.21

- [Chrome MV3 2.2.21](avis-assistant-2.2.21-chrome-mv3.zip)
- [SHA-256 cəmləri](SHA256SUMS.txt)

**2.2.19-dan etibarən yalnız Chrome MV3 hazırlanır.** Firefox build/paketləməsi istifadəçinin göstərişi ilə dayandırılıb. npm əmri silinib, WXT başqa brauzer/manifest hədəfini build başlamadan rədd edir, paketləmə skripti yalnız Chrome çıxışını oxuyur. Aşağıdakı köhnə qeydlər və Firefox ZIP-ləri tarixi sübutdur.

**2.2.21** mətn tipli `errors` sahəsini və prefiksli XHTML giriş/xəta səhifələrini tanıyır; **2.2.20** əlavə təsvirli JSON xəta cavablarını, sətirlərə və HTML bloklarına bölünmüş xəta mətnlərini tanıyır; açıq sessiya itkisi bütün növbəni dayandırır. Həqiqi Word HTML və gec namespace-li Office/XHTML sənədləri düzgün yoxlanır. [Audit, sübutlar və məhdudiyyətlər](../ATTACHMENT-REAUDIT-2.2.21.md).

Yekun yoxlama: **`npm run verify` keçib — 1 268 test**, TypeScript/Biome, Chrome build, Chromium smoke/audit/dashboard və attachment ssenariləri. **214 disk faylı**, o cümlədən 16 orijinal arxiv cavabı yoxlanıb. ZIP-in **12 üzvü build ilə eynidir**, əvvəlki **44 paket** dəyişməyib. Şəxsi sənədlər və giriş məlumatları paketə daxil edilməyib. Canlı AVIS istifadə olunmayıb. Yeni raw replay-lər aktiv olub.

Paket: **191 453 bayt**; SHA-256: `be57859d651e606caeca4e787cc1bc9589488795441288407433052fd5aa6d2d`.

Yeniləmə: ZIP-i çıxarın, mövcud extension qovluğunu yeni fayllarla yeniləyib `chrome://extensions` → **Reload** edin. Başqa qovluq seçirsinizsə **Load unpacked** istifadə edin və köhnə nüsxəni söndürün. Kartda **2.2.21** göründüyünü yoxlayın, AVIS tabını yeniləyin.

## Əvvəlki buraxılışlar — tarixi qeydlər

2.2.19: 1 207 test, TypeScript/Biome, Chrome production build, Chromium smoke, 119 regression, dashboard və 93 qoşma axını keçmişdi. 166 təsdiqlənmiş + 1 sonluğu dəyişdirilmiş disk faylı, o cümlədən 16 orijinal arxiv cavabı yoxlanmışdı. [Həmin audit](../ATTACHMENT-REAUDIT-2.2.19.md).

2.2.18: TypeScript/lint, 1 177 test, Chrome/Firefox build, Chromium smoke, 119 regression, dashboard və 77 qoşma axını keçmişdi. [Həmin audit](../ATTACHMENT-REAUDIT-2.2.18.md). Bu təlimatlar cari buraxılışa Firefox hədəfi əlavə etmir.

**2.2.17** JSON/HTML server xəta cavablarının sənəd kimi saxlanmasını və bəzi XML/mətn/JSON sessiya xətalarından sonra növbənin davam etməsini düzəldir. ANSI RTF/Word baytları qorunur, RTF qrupları, escape və binary sərhədləri yoxlanır. Hər bildirişin bütün qoşmaları və server təsdiqləri tamamlanmadan oxunma əməliyyatı göndərilmir. [Tapıntılar, yekun yoxlamalar və məhdudiyyətlər](../ATTACHMENT-REAUDIT-2.2.17.md).

2.2.17 yoxlamaları: **1 140 keçən test / 34 keçən + 1 ötürülmüş test faylı**, TypeScript/lint, Chrome/Firefox build, əsas Chromium smoke, **119 regression**, dashboard və **52 qoşma axını**. **138 təsdiqlənmiş + 1 sonluğu dəyişmiş disk faylı**, o cümlədən arxivlərin 16 orijinal cavabı yoxlanıb. Hər ZIP-in 12 üzvü build ilə eynidir; əvvəlki 38 paket dəyişməyib. 47 şəxsi sənəd/metadata/token nümunəsi paketlərdə tapılmayıb. Canlı AVIS və native Firefox sınağı aparılmayıb.

**2.2.16** sadə mətn və namespace-li XML/SOAP xəta cavablarını, korlanmış mətn kodlamasını, natamam binar faylları və uyğunsuz Office paketlərini əlavə yoxlayır. Endirmənin son adı/ölçüsü brauzerdən təsdiqlənir; Stop və sessiya itkisi aktiv endirməni də ləğv edir. Mövcud qoşma, CRC/digest/imza və server oxunma yoxlamaları qorunub. [Müstəqil təhlil, sınaqlar və məhdudiyyətlər](../ATTACHMENT-REAUDIT-2.2.16.md).

2.2.16 yekun yoxlaması: **1 096 test / 33 fayl**, TypeScript, lint, Chrome/Firefox build-ləri, native Chromium smoke, **119 regression ssenarisi**, dashboard və **35 qoşma axını** keçib. **111 təsdiqlənmiş + 1 sonluğu dəyişmiş disk faylı** yoxlanıb; 16-sı arxivlərin orijinal cavabıdır. 1 köhnə optional HTML testi ötürülüb; həmin HTML yeni korpusda ayrıca keçib. Hər ZIP-in 12 üzvü build ilə bayt-bayt uyğundur; əvvəlki 36 paket dəyişməyib. Canlı AVIS və native Firefox sınağı aparılmayıb. [Tam nəticə, ilkin GUI vaxt aşımları və sərhədlər](../ATTACHMENT-REAUDIT-2.2.16.md).

2.2.15 strukturlaşdırılmış JSON/HTML/XML server xətalarını və giriş cavablarını sənəddən ayırır; DOCX/XLSX/ODF üçün ZIP, köhnə Office və əsas şəkil/arxiv formatları üçün başlanğıc imzası, XML üçün sintaksis, PDF üçün EOF/startxref yoxlamaları əlavə edir. Mətnlə başlayan HTML fraqmentləri dəstəklənir. Stop və sessiya itkisi ilişmiş cavab gözləməsini kəsir. Əvvəlki qoşma siyahısı, CRC/digest/imza və server oxunma təsdiqi yoxlamaları qorunub. [Müstəqil təhlil və məhdudiyyətlər](../ATTACHMENT-REAUDIT-2.2.15.md).

2.2.15 yekun yoxlaması keçib: **TypeScript, lint, 1 054 test / 31 test faylı**, Chrome və Firefox production build-ləri, əsas Chromium smoke sınağı, **119 brauzer regression ssenarisi**, dashboard yoxlamaları və **25 əlavə native qoşma axını**. Son dəstdə **81 disk faylı** bayt/ölçü/SHA-256/ad üzrə tutuşdurulub; bunların 16-sı təqdim edilmiş arxivlərin orijinal cavablarıdır. Yeni unit regression dəstində 45 ssenari var. Mövcud olmayan köhnə capture korpusuna bağlı 1 əlavə test faylı ötürülüb. Canlı AVIS və native Firefox sınağı aparılmayıb. Tam qeyd: `test-results/reaudit-2.2.15-verify.log`; yekun: `test-results/reaudit-2.2.15-final-summary.json`.

Hər 2.2.15 paketinin **12 faylı** production build ilə bayt-bayt tutuşdurulub; əvvəlki **34 paket dəyişməyib**. Arxivlərdən götürülmüş 47 fərqli sənəd/şəxsi metadata/token nümunəsi və icazələr üzrə yoxlama keçib. Capture faylları, real giriş məlumatları və test host icazəsi paketlərə daxil deyil. Lokal protokol: `test-results/reaudit-2.2.15-packages.json`.

Chrome yeniləməsi: yeni ZIP-i çıxarın, mövcud extension qovluğunu yeniləyib `chrome://extensions` → **Reload** edin; fərqli qovluq seçirsinizsə **Load unpacked** istifadə edin və köhnə nüsxəni söndürün. Versiya **2.2.15** olmalıdır. AVIS tabını yeniləyin. Firefox ZIP-i imzasızdır: müvəqqəti quraşdırma üçün çıxarılmış `manifest.json` faylını `about:debugging#/runtime/this-firefox` → **Load Temporary Add-on** ilə seçin. Adi Firefox-da daimi quraşdırma üçün mağaza imzası lazımdır.

2.2.14 JSON sənədlərinin xəta cavabı sayılmasını, UTF-16/uzun giriş şərhli HTML-in tanınmamasını və “PK” ilə başlayan mətnin ZIP hesab edilməsini düzəldir. Mətn/log, XML və Office HTML ixracları metadata əsasında nəzərə alınır. Chrome-un `.xls` sonluğunu `.htm` ilə əvəz etməsinin də qarşısı alınıb. Faylların orijinal baytları saxlanır. [Təhlil, dəstəklənən hallar və məhdudiyyətlər](../ATTACHMENT-FORMATS-REVIEW.md).

2.2.14 yoxlamaları: **1009 test / 30 test faylı**, TypeScript/Biome, əsas Chromium sınağı, **119 əlavə brauzer ssenarisi**, dashboard yoxlamaları və hər iki brauzer build-i keçib. Yeni format dəsti 108 sintetik və iki arxivdəki 16 faktiki cavabın replay sınağını əhatə edir. Köhnə, bu sessiyada mövcud olmayan capture paketinə bağlı bir əlavə test faylı ötürülüb. Hər ZIP-in 12 faylı build ilə bayt-bayt eynidir; əvvəlki 32 paket dəyişməyib. Canlı AVIS hesabında əməliyyat və native Firefox sınağı aparılmayıb. Qeydlər: `test-results/attachment-formats-2.2.14-verify.log`, `attachment-formats-2.2.14-firefox.log`, `attachment-formats-2.2.14-release-validation.json`.

2.2.13 `ExamineDoc` tipli tapşırıqda həqiqi HTML məktubunun `text/html` olduğu üçün rədd edilməsini düzəldir. Metadata ilə bəyan edilmiş HTML qoşmaları icra edilmədən saxlanır; endirmə və server təsdiqlərindən sonra tapşırıq oxunmuş sayılır. [Səbəb və yoxlamalar](../EXAMINEDOC-HTML-FIX.md).

Hər bildirişin endirmə və oxunma axını ayrıca tamamlanır. Birində xəta olduqda səbəb saxlanır və növbəti bildirişə keçilir; sessiya xətası və istifadəçinin Stop əmri bütün növbəni dayandırır. Xətalar qalsa panel **Emal xətalarla tamamlandı** göstərir.

2.2.13 yoxlamaları: **885 test / 29 fayl**, TypeScript/Biome, əsas Chromium sınağı və **119 əlavə ssenari**, dashboard yoxlamaları, Chrome və Firefox build-ləri keçib. Hər ZIP-dəki 12 fayl build ilə bayt-bayt uyğundur. Verilmiş HTML sənədi lokal replay ilə yoxlanıb; canlı AVIS hesabında əməliyyat aparılmayıb.

2.2.12 popup-da gecikmiş başlatma zamanı ayarların dəyişdirilməsini bloklayır və cavabdan sonra onları düzgün açır. Başlıq altı, köməkçi və qeyd mətnləri daha aydın kontrastla göstərilir. Üç yeni unit regression və native Chromium sınağı əlavə edilib. Sübutlar və məhdudiyyətlər: [təkrar audit](../REPOSITORY-AUDIT-RECHECK-2026-12-05.md).

2.2.11 dashboard ayarlarının Save/Start zamanı dəyişib gecikmiş cavabla itməsi, status xətalarının bərpadan sonra qalması və kiçik mətnlərin aşağı kontrastını düzəldir. Native brauzer regression testi normal verify zəncirinə daxildir. Ətraflı nəticələr və məhdudiyyətlər: [tam audit](../REPOSITORY-AUDIT-FULL-2026-12-05.md).

Chrome ZIP-ini endirib ayrıca qovluğa çıxarın. `chrome://extensions` səhifəsində **Developer mode** aktiv edin, **Load unpacked** düyməsinə basın və çıxardığınız `manifest.json` faylının yerləşdiyi qovluğu seçin. AVIS-in tapşırıqlar səhifəsini açıb extension ikonuna basın.

Mövcud quraşdırmanı yeniləmək üçün yeni ZIP-in məzmununu əvvəl yüklədiyiniz extension qovluğuna köçürün, `chrome://extensions` səhifəsində həmin extension üçün **Reload** edin və AVIS tabını yeniləyin. Mənbədən `.output/chrome-mv3` qovluğunu yükləmisinizsə, yenilənmiş build artıq həmin qovluqdadır; **Reload** və AVIS səhifəsinin yenilənməsi kifayətdir. Kartda versiyanın **2.2.17** olduğunu yoxlayın.

2.2.10 hər fayl sorğusundan, retry-dən və diskə saxlamadan əvvəl aktual task statusu və kimliyini yoxlayır. Məşğul task, kimlik dəyişikliyi və status xətası növbəni dayandırır; paralel oxunmuş task əlavə fayl saxlamadan və mutation göndərmədən ötürülür. Qoşma/action-dakı məşğul status, ziddiyyətli DOM/React status açarları və birdən çox görünən tbody nəzərə alınır. Mənbələr və yekun yoxlamalar [2.2.10 təhlilində](../AVIS-CAPTURE-OPERATION-REVIEW.md) saxlanılır.

2.2.10 yoxlamaları: **867 test / 28 fayl**, TypeScript/Biome, Chrome və Firefox build-ləri, əsas Chromium sınağı və **119 əlavə brauzer ssenarisi** keçib. Lokal capture paketinin 25 bütövlük yoxlaması uğurludur. Hər yeni ZIP-dəki 12 fayl production build ilə bayt-bayt eynidir; əvvəlki 24 paket dəyişməyib. Cəmlər `SHA256SUMS.txt`, yoxlama qeydləri `test-results/avis-2.2.10-verify.log`, `avis-2.2.10-firefox.log`, `avis-deep-evidence.log` və `avis-2.2.10-release-validation.json` daxilindədir. Canlı AVİS hesabına sorğu göndərilməyib; native Firefox sınağı aparılmayıb.

2.2.9 `IN_PROGRESS` tapşırıqlarını ötürür və paneldə sayını göstərir; sonrakı aktual status məşğul vəziyyətə keçərsə növbə dayanır. Qəbul edilmiş read mutation təkrarlanmadan server təsdiqi gözlənilir. ORDER üçün Task Management də hər status qərarında yenilənir. Natamam və ya birdən çox görünən RcTable məlumat hissəsi/table rədd edilir; yalnız tbody task sətrləri emala və nişanlara daxil edilir. Optional task metadatasının tipləri yoxlanır. Mənbələr və yoxlama xəritəsi [2.2.9 təhlilində](../AVIS-CAPTURE-AVAILABILITY-REVIEW.md) saxlanılır.

2.2.9 yoxlamaları: **816 test / 27 fayl**, TypeScript/Biome, Chrome və Firefox build-ləri, əsas Chromium sınağı və **110 əlavə ssenari** keçib. Capture paketinin 25 bütövlük yoxlaması da keçib. Hər yeni ZIP-dəki 12 fayl build ilə bayt-bayt eynidir; CRC/SHA-256 və production icazələri yoxlanıb. Əvvəlki 22 ZIP-in hash-ləri dəyişməzdir. Lokal qeydlər `test-results/avis-2.2.9-verify.log`, `avis-2.2.9-evidence.log`, `avis-2.2.9-firefox.log` və `avis-2.2.9-release-validation.json` daxilindədir. Canlı AVİS hesabına sorğu göndərilməyib; Firefox üçün native brauzer sınağı aparılmayıb.

2.2.8 yüklənən və birdən çox görünən əsas cədvəldə emalı başlatmır; gizli köhnə görünüşlər və header/footer sətirləri növbəyə düşmür. Portalın təsdiqlədiyi boş cədvəl uğurlu sıfır nəticə verir. File Storage təkrarından əvvəl aktual qoşma siyahısı yoxlanır. Bütün sorğularda `accepts` və varsa düzgün optional cihaz başlıqları saxlanır; verilən `document.category` modulla tutuşdurulur. Mənbə və yoxlama xəritəsi [2.2.8 təhlilində](../AVIS-CAPTURE-LIFECYCLE-REVIEW.md) göstərilib.

2.2.7 əsas `task-table` cədvəlini seçir; yan panel və iç-içə cədvəllər emala və taskType nişanlarına daxil edilmir. Metadata `contentType`, bütün fayl adları və HTTP MIME birlikdə yoxlanır; MIME dəyişikliyi saxlama və oxunmanı dayandırır. Sorğu ID-ləri portalın Storage/Logger müqaviləsinə uyğun JSON string kimi saxlanır. İlkin sübutlar və yoxlamalar [2.2.7 təhlilində](../AVIS-CAPTURE-METADATA-SCOPE.md) göstərilib.

2.2.6 qoşma envelope-u, action icazəsi və əməliyyat cavabında verilən tapşırıq/sənəd kimliyini də yoxlayır. Uyğunsuz qoşma saxlanmır və başqa tapşırığın icazəsi istifadə edilmir. Boş uğurlu mutation cavabları dəstəklənir; dolu cavab biznes xətası olmayan JSON obyekti olmalıdır. Yanlış cavab növbəni təkrarsız dayandırır. Düzəlişlər və ilkin sübutlar [cavab müqavilələrinin təhlilində](../AVIS-CAPTURE-RESPONSE-REVIEW.md) saxlanılır.

2.2.5 tapşırıq sətrinin DOM/React kimliyini daxili widget açarlarından üstün tutur. JSON-un təkrarlanan sahələri, binary MIME ilə gələn HTML və 32 MiB daxilindəki JSON biznes xətaları qəbul edilmir. Parser böyük mətnləri stack xətası olmadan yoxlayır. Windows-un rezerv fayl adları və uzun Unicode adları saxlamaq üçün uyğunlaşdırılır; ilkin ad hesabatda qalır. Mənbələr və düzəlişlər [2.2.5 təhlilində](../AVIS-CAPTURE-COMPLETION.md) saxlanılır.

2.2.4 HTTP `filename` və `filename*` adlarını birlikdə yoxlayır; dil etiketi və dırnaq daxilində simvollar düzgün oxunur. Təkrarlanan/yanlış kodlanmış HTTP adları, pozulmuş UTF-8 JSON və `.`/`..` identifikatorları rədd edilir. Başqa tabda giriş dəyişib geri qaytarılsa da həmin run dayanır; mövcud `session-id` ayrıca izlənir və sessiya xətasından sonra GET təkrarlanmır. Mənbə və yoxlama xəritəsi [dərin təhlildə](../AVIS-CAPTURE-DEEP-REVIEW.md) saxlanılır.

2.2.3 cədvəlin cari DOM/React açarını seçir; köhnə fiber/uşaq açarları əlavə tapşırıq yaratmır. Ayrı modullarda eyni task ID ayrıca işlənir, ziddiyyətli kimliklər başlanğıcda rədd edilir. Bütün HTTP body-lərində Content-Length yoxlanır, natamam mutation cavabları və əlavə biznes xəta sahələri uğurlu sayılmır. Sessiya cavab gövdəsindən sonra da yoxlanır. Təhlil və ilkin mənbələr [AVIS-CAPTURE-REVALIDATION.md](../AVIS-CAPTURE-REVALIDATION.md) daxilindədir.

2.2.2 hər fayl saxlanmazdan və növbəti fayl sorğusundan əvvəl qoşma siyahısını yenidən yoxlayır. Emal zamanı məxfilik/versiya/ad dəyişəndə və ya siyahı alınmayanda növbə dayanır. Format yoxlaması bütün metadata adlarını, HTTP fayl adını və MIME tipini nəzərə alır. Natamam JSON, uyğunsuz Content-Length və ORDER-in ziddiyyətli oxunma bayraqları rədd edilir. Dayandırma yeni native download-un başlanmasını da bloklayır.

2.2.1 status sorğularında keşi söndürür və redirect-i rədd edir. Qoşmalar hər oxunma əməliyyatından əvvəl yenidən yoxlanır; siyahı/fayl versiyası/məxfilik dəyişəndə emal dayanır. İstifadəçi və ya giriş sessiyası dəyişəndə emal dayandırılır, eyni sessiyada token yenilənməsi işləyir. HTTP 200 ilə gələn biznes xətası, HTML və pozulmuş JSON uğurlu sayılmır; qəbul edilmiş əməliyyatdan sonrakı təsdiq xətası hesabatda ayrıca saxlanır.

2.2.0 AVİS capture paketinə əsaslanır: `IntDocExamine` və `OutDocExamine` üçün ayrıca oxunma əməliyyatları, bütün sənəd növlərində aktual action yoxlaması, ORDER `familiarized` təsdiqi, status identifikatorlarının yoxlanması və storage `fileId` fərqi. `.pdf` adlı həqiqi BDOC yalnız tam imza/digest təsdiqindən sonra `.adoc` kimi saxlanır. Request ID üçün Webpack modulu tələb olunmur. 32 MiB JSON həddi və native download completion nəzarəti qüvvədədir.

Paketlər yoxlanmış production build-lərdən hazırlanıb; testlərə aid host icazəsi daxil deyil. Chrome MV3 və Firefox MV2 build-ləri keçib. Native brauzer sınaqları Chromium-da aparılıb; Firefox paketi mağaza imzası daşımır.

2.2.8-in tarixi yoxlamaları: **772 test / 26 test faylı**, TypeScript və Biome, əsas Chromium sınağı və **97 əlavə ssenari** keçib. 57 yeni unit ssenarisi cədvəl həyat dövrünü, request başlıqlarını, təkrar endirmə zamanı qoşma dəyişməsini və sənəd kateqoriyasını yoxlayır. 43 lokal arxiv sınağı beş BDOC-u, 14 tam File Storage cavabını, 20 status snapshot-ını və dörd original MHTML tapşırıq cədvəlini yoxlayır. MHTML-dəki script-lər icra edilmir; cədvəl sınaqlarının oxunmuş statusları modeldir. Status və manifestlər faktiki body baytları və HTTP başlıqları ilə replay edilir. On doqquz statusda uyğun qoşma siyahısı və real fayllarla replay var; çatışmayan INTERNAL siyahısı başqa sənəddən əvəz edilmir. Sonrakı server təsdiqləri test modelidir. Native sınaqlarda endirilmiş faylların diskdəki məzmunu və iki tab arasında actual storage hadisəsi yoxlanılıb. Canlı AVIS hesabı istifadə edilməyib. Firefox üçün build və Promise API modeli yoxlanılıb; native Firefox brauzer sınağı aparılmayıb.

2.2.8 üzrə əvvəlki arxiv yoxlama qeydi `test-results/avis-2.2.8-release-validation.json` daxilində saxlanılır. Cari və tarixi paketlərin SHA-256 cəmləri yuxarıdakı fayldadır; capture materialları və tokenlər paketlərə daxil deyil.

Ətraflı istifadə qaydaları və cari hədlər [README-də](../README.md), dəyişikliklərin sübut xəritəsi [capture hesabatında](../AVIS-CAPTURE-ANALYSIS.md), [təkrar təhlildə](../AVIS-CAPTURE-REVALIDATION.md) və [2.2.4 dərin təhlildə](../AVIS-CAPTURE-DEEP-REVIEW.md), əvvəlki auditin nəticələri [yekun audit hesabatında](../DEEP-AUDIT-2026-12-04.md) saxlanılır. Köhnə 2.1.1–2.2.16 paketləri tarixi arxiv kimi bu qovluqda qalır.
