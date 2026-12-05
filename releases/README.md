# Hazır extension paketləri — 2.2.8

- [Chrome MV3](avis-assistant-2.2.8-chrome-mv3.zip)
- [Firefox MV2](avis-assistant-2.2.8-firefox-mv2.zip)
- [SHA-256 fayl cəmləri](SHA256SUMS.txt)

Chrome ZIP-ini endirib ayrıca qovluğa çıxarın. `chrome://extensions` səhifəsində **Developer mode** aktiv edin, **Load unpacked** düyməsinə basın və çıxardığınız `manifest.json` faylının yerləşdiyi qovluğu seçin. AVIS-in tapşırıqlar səhifəsini açıb extension ikonuna basın.

Mövcud quraşdırmanı yeniləmək üçün yeni ZIP-in məzmununu əvvəl yüklədiyiniz extension qovluğuna köçürün, `chrome://extensions` səhifəsində həmin extension üçün **Reload** edin və AVIS tabını yeniləyin. Mənbədən `.output/chrome-mv3` qovluğunu yükləmisinizsə, yenilənmiş build artıq həmin qovluqdadır; **Reload** və AVIS səhifəsinin yenilənməsi kifayətdir. Kartda versiyanın **2.2.8** olduğunu yoxlayın.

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

Buraxılışın yoxlamaları: **772 test / 26 test faylı**, TypeScript və Biome, əsas Chromium sınağı və **97 əlavə ssenari** keçib. 57 yeni unit ssenarisi cədvəl həyat dövrünü, request başlıqlarını, təkrar endirmə zamanı qoşma dəyişməsini və sənəd kateqoriyasını yoxlayır. 43 lokal arxiv sınağı beş BDOC-u, 14 tam File Storage cavabını, 20 status snapshot-ını və dörd original MHTML tapşırıq cədvəlini yoxlayır. MHTML-dəki script-lər icra edilmir; cədvəl sınaqlarının oxunmuş statusları modeldir. Status və manifestlər faktiki body baytları və HTTP başlıqları ilə replay edilir. On doqquz statusda uyğun qoşma siyahısı və real fayllarla replay var; çatışmayan INTERNAL siyahısı başqa sənəddən əvəz edilmir. Sonrakı server təsdiqləri test modelidir. Native sınaqlarda endirilmiş faylların diskdəki məzmunu və iki tab arasında actual storage hadisəsi yoxlanılıb. Canlı AVIS hesabı istifadə edilməyib. Firefox üçün build və Promise API modeli yoxlanılıb; native Firefox brauzer sınağı aparılmayıb.

Hər ZIP-dəki 12 fayl yoxlanmış build ilə bayt-bayt tutuşdurulub; CRC, SHA-256, versiya və production icazələri təsdiqlənib. Əvvəlki 20 ZIP-in SHA-256 cəmləri də dəyişməzdir. Arxiv materialları və tokenlər paketlərə daxil deyil. SHA-256 cəmləri yuxarıdakı faylda, yoxlama qeydi `test-results/avis-2.2.8-release-validation.json` daxilindədir.

Ətraflı istifadə qaydaları və cari hədlər [README-də](../README.md), dəyişikliklərin sübut xəritəsi [capture hesabatında](../AVIS-CAPTURE-ANALYSIS.md), [təkrar təhlildə](../AVIS-CAPTURE-REVALIDATION.md) və [2.2.4 dərin təhlildə](../AVIS-CAPTURE-DEEP-REVIEW.md), əvvəlki auditin nəticələri [yekun audit hesabatında](../DEEP-AUDIT-2026-12-04.md) saxlanılır. Köhnə 2.1.1–2.2.7 paketləri tarixi arxiv kimi bu qovluqda qalır.
