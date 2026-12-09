# AVIS/KARG Browser Extension 2.2.21

**2.2.21** JSON-un mətn tipli `errors` sahəsindəki açıq xəta/sessiya cavablarını və prefiksli XHTML giriş/xəta səhifələrini tanıyır. XHTML formatı həqiqi XML namespace-i ilə yoxlanır; prefiksli sənədlər dəstəklənir, şərhdəki namespace mətni sübut sayılmır. Əvvəlki 2.2.20 düzəlişləri və bütövlük yoxlamaları qorunur. [Yeni audit, yoxlamalar və məhdudiyyətlər](ATTACHMENT-REAUDIT-2.2.21.md).

**2.2.19-dan etibarən yalnız Chrome MV3 build və paketi hazırlanır.** Firefox build/paketləməsi dayandırılıb; köhnə hesabat və ZIP-lər tarixi sübutdur. Birbaşa WXT vasitəsilə başqa brauzer/manifest hədəfi də bloklanır.

**2.2.20** əlavə təsvirli JSON xəta cavablarını və sətirlərə/HTML bloklarına bölünmüş server xətalarını sənəddən ayırır; açıq sessiya itkisi bütün növbəni dayandırır. Word HTML düzgün HTML kimi yoxlanır, gec yerləşən Office/XHTML namespace-ləri tam mətn daxilində tanınır. Fayl baytları dəyişdirilmir. [Müstəqil audit, sınaqlar və məhdudiyyətlər](ATTACHMENT-REAUDIT-2.2.20.md).

**2.2.19** mətnlə başlayan HTML xəta fraqmentlərini, JSON string və iç-içə xəta massivlərini, xüsusi HTML elementlərindəki sessiya rəddini əlavə yoxlayır. BOM-suz UTF-16 baytları yanlış charset başlığı altında da tanınır; orijinal sənəd baytları saxlanır. [Müstəqil audit və məhdudiyyətlər](ATTACHMENT-REAUDIT-2.2.19.md).

**2.2.18** yanlış JSON MIME/kodlaması və HTTP 5xx altında gələn açıq sessiya xətalarını da qlobal dayandırır. HTML üslub/meta elementləri server xəta mətnini gizlətmir; adi XML sənədlərinin `title`/`form` sahələri login sayılmır. Şəkildəki ExamineDoc HTML faylı arxivdən orijinal baytlarla yenidən yoxlanıb. [Tapıntılar, sınaqlar və sərhədlər](ATTACHMENT-REAUDIT-2.2.18.md).

**2.2.17** iç-içə JSON/HTML server xətalarının sənəd kimi saxlanmasını və bəzi sessiya xətalarından sonra növbənin davam etməsini düzəldir. Adi HTTP 403 icazə rəddi yalnız həmin bildirişə aiddir; açıq `invalid_token` bütün emalı dayandırır. ANSI RTF/Word dəstəyi və RTF struktur yoxlaması əlavə edilib. [Tapıntılar, yoxlamalar və paketlər](ATTACHMENT-REAUDIT-2.2.17.md).

**2.2.16** sadə mətn və namespace-li XML/SOAP xəta cavablarını, korlanmış mətn kodlamasını, natamam binar faylları və uyğunsuz Office paketlərini əlavə yoxlayır. Endirmənin son adı/ölçüsü brauzerdən təsdiqlənir; Stop və sessiya itkisi aktiv endirməni də ləğv edir. Mövcud qoşma, CRC/digest/imza və server oxunma yoxlamaları qorunub. [Müstəqil təhlil, sınaqlar və məhdudiyyətlər](ATTACHMENT-REAUDIT-2.2.16.md).

**2.2.15** server xəta/giriş cavablarının sənəd kimi qəbul edilməsini, natamam PDF və uyğunsuz Office/şəkil/arxiv formatlarını əlavə yoxlayır. İlişmiş cavab zamanı Stop və sessiya itkisi gözləməni kəsir. İki arxivdəki 16 faylın raw baytları, SHA-256 və Chromium-da disk nüsxələri ayrıca yoxlanıb. [Tapıntılar, sınaqlar və məhdudiyyətlər](ATTACHMENT-REAUDIT-2.2.15.md).

Hazır paketlər və quraşdırma: [releases/](releases/README.md). Mənbədən build üçün:

```powershell
npm ci
npm run build
```

Chrome-da `chrome://extensions` səhifəsində Developer mode aktiv edib `.output/chrome-mv3` qovluğunu **Load unpacked** ilə yükləyin. AVIS portalının `https://avis2.taxes.gov.az/member/tasks` səhifəsini açın və extension ikonuna basın.

- Seçilmiş task növləri işlənir. Maksimum say ilk uyğun görünən sətirlərə tətbiq edilir; artıq oxunmuş sətirlər də həmin saya daxildir.
- 2.2.14 həqiqi JSON sənədlərini, UTF-16 HTML və uzun başlanğıc şərhlərini, metadata ilə bəyan edilmiş mətn/log və Office HTML ixraclarını dəstəkləyir. “PK” ilə başlayan adi mətn ZIP sayılmır. İki təqdim edilmiş arxivin 16 fayl cavabı orijinal baytlarla sınaqdan keçirilib. [Format təhlili](ATTACHMENT-FORMATS-REVIEW.md).
- 2.2.13 `ExamineDoc` daxilindəki HTML məktublarının endirilməsini düzəldir. Qoşma metadatasında `.htm`/`.html`/`.xhtml` adı və ya HTML MIME tipi olan sənəd icra edilmədən saxlanır. Digər faylların yerinə gələn gözlənilməz HTML və ziddiyyətli format məlumatı rədd edilir. [Düzəliş qeydi](EXAMINEDOC-HTML-FIX.md).
- Hər bildirişin bütün qoşmaları endirildikdən sonra oxunması serverdə təsdiqlənir və növbəti bildiriş başlayır. Bir bildirişin xətası digərlərini dayandırmır; nəticələr saxlanır, panel xətaların və oxunmuş bildirişlərin sayını göstərir. Sessiya dəyişikliyi, HTTP 401 və **Təhlükəsiz dayandır** bütün emalı dayandırır.
- `IN_PROGRESS` tapşırıqları ötürülür və paneldə ayrıca sayılır; limitdə yerləri saxlanır. Sonrakı aktual status məşğul vəziyyətə keçərsə yeni mutation göndərilmir. ORDER üçün Task Management də statusla birlikdə yenilənir.
- Hər File Storage sorğusundan, retry-dən və diskə saxlamadan əvvəl aktual task statusu/kimliyi yoxlanır. Məşğul tapşırıq, dəyişmiş kimlik və status xətası həmin tapşırığı dayandırır; növbəti bildiriş işlənir. Paralel oxunmuş tapşırıq əlavə fayl saxlamadan ötürülür. Eyni tapşırığın ziddiyyətli DOM/React statusları və birdən çox görünən tbody-si rədd edilir. [İlkin 2.2.10 təhlili](AVIS-CAPTURE-OPERATION-REVIEW.md).
- Tanınmış RcTable üçün yalnız bir görünən məlumat hissəsi, bir əsas table və tbody qəbul edilir; natamam/birmənalı olmayan quruluşda emal başlamır. thead/tfoot widget-ləri emala və taskType nişanlarına daxil edilmir.
- Limitsiz seçim yalnız görünən DOM sətirlərini əhatə edir; başqa səhifələr avtomatik açılmır.
- Cədvəl yüklənərkən köhnə sətirlər emal edilmir. Yalnız bir görünən əsas cədvəl seçilir və portalın məlumat hissəsi işlənir. Təsdiqlənmiş boş cədvəl sıfır nəticə ilə uğurla tamamlanır.
- Fasilə 0.1–60 saniyə aralığındadır. Ayarlar popup və dashboard üçün eyni sxemlə saxlanır.
- 2.2.12 popup-da başlatma cavabı gözlənərkən bütün ayar sahələrini kilidləyir; uğurlu və ya uğursuz cavabdan sonra uyğun sahələr yenidən açılır. Popup-un kiçik mətnlərinin kontrastı artırılıb. [Təkrar audit](REPOSITORY-AUDIT-RECHECK-2026-12-05.md).
- Dashboard-da saxlama və başlatma cavabı gələnədək ayar sahələri bağlıdır; cavabdan sonra yenidən açılır. Status əlaqəsi bərpa ediləndə müvəqqəti xəta silinir, ayrıca əməliyyat xətası saxlanır. 2.2.11 kontrastı da yaxşılaşdırır. [Tam audit](REPOSITORY-AUDIT-FULL-2026-12-05.md).
- **İdarə panelini aç** seçilmiş AVIS tabı üçün ayrıca dashboard açır.
- **Təhlükəsiz dayandır** gözlənilən sorğu/endirmə təsdiqini kəsir və yeni sorğunun, endirmənin və oxunma əməliyyatının qarşısını alır. Başlamış server əməliyyatı geri alınmır, diskdə yaranmış fayl silinmir. Aktual qoşma siyahısı yoxlanmamış fayl diskə yazılmır. Panel statusu emal boyunca yenilənir.
- Ayarlar yüklənməyincə Start bağlıdır; eyni taba paralel start parametrləri dəyişə bilmir. SPA ilə başqa AVIS səhifəsinə keçəndən sonra da Stop işləyir.
- Gizli sətirlər limitə daxil edilmir. Faylın formatı tam orijinal ada və baytlara görə yoxlanır; imzasız konteyner, PDF adı altında adi ZIP və yarımçıq HTTP cavabı rədd edilir. `.pdf` adlı BDOC yalnız tam imza/digest təsdiqindən sonra `.adoc` adı ilə saxlanır.
- Dörd task növündə oxunma serverdə təsdiqlənir. `IntDocExamine` və `OutDocExamine` öz `markAsRead` endpoint-lərindən istifadə edir; bütün sənəd növlərində aktual `read`/`examine` icazəsi və tamamlanmış endirmələr tələb olunur. AdminDocReview `familiarized` sahəsini də nəzərə alır.
- Tapşırıq/sənəd identifikatorları status, qoşma siyahısı, action icazəsi və əməliyyat cavabındakı dəyərlərlə yoxlanır. Uyğunsuzluq həmin bildirişin emalını dayandırır. Qoşmanın `id` sahəsi çatışmayan `fileId`-ni əvəz etmir. Sorğu ID-ləri Webpack modul nömrəsindən asılı deyil.
- Hər fayl saxlanmazdan, növbəti fayl sorğusundan və oxunmadan əvvəl qoşmalar yenidən yoxlanır. Siyahı, fayl versiyası, adlar və ya məxfilik dəyişibsə həmin bildiriş dayanır və növbəti bildirişə keçilir. Hesab/sessiya dəyişməsi və logout bütün emalı dayandırır; adi token yenilənməsi dəstəklənir.
- Metadata-dakı bütün fayl adları və `contentType`, HTTP `Content-Disposition` və HTTP MIME tipi format yoxlamasına daxildir. Natamam JSON, uyğunsuz `Content-Length` və ORDER-in ziddiyyətli oxunma bayraqları rədd edilir.
- File Storage GET təkrarından əvvəl də aktual qoşmalar yoxlanır; məxfi olmuş, dəyişmiş və ya silinmiş fayl üçün ikinci sorğu göndərilmir. Bütün sorğular portalın `accepts` və varsa `X-Enc-Client-*` başlıqlarını saxlayır. Verilən sənəd kateqoriyası da modulla tutuşdurulur.
- Status sorğuları keşdən istifadə etmir. HTTP 200 ilə gələn biznes xətası, HTML və pozulmuş JSON uğurlu əməliyyat sayılmır. Boş əməliyyat cavabı qəbul edilir; dolu cavab düzgün JSON obyekti olmalıdır.
- HTTP `filename` və `filename*` adları birlikdə yoxlanır; UTF-8/ISO-8859-1, dil etiketi və dırnaq daxilində ayırıcılar dəstəklənir. Təkrarlanan və yanlış kodlanmış HTTP adları, pozulmuş UTF-8 JSON və `.`/`..` task/sənəd identifikatorları rədd edilir.
- Başqa tabda giriş dəyişib geri qaytarılsa da həmin emal dayanır. Mövcud `session-id` ayrıca izlənir; sessiya xətasından sonra GET təkrarı yoxdur.
- Əsas sətrin DOM/React kimliyi daxili widget açarlarından üstündür. Portal idarəetmə JSON-larında təkrarlanan sahələr rədd edilir. Metadata-nın bəyan etdiyi JSON qoşmalarının sahələri sənəd məlumatıdır; sintaksis yoxlanır və baytlar dəyişdirilmir. Gözlənilməyən HTML/JSON xəta cavabları sənəd kimi saxlanmır; MIME başlığı təkbaşına istisna yaratmır.
- Windows-un rezerv adları və uzun Unicode fayl adları saxlanmaq üçün uyğunlaşdırılır; ilkin ad hesabatda qalır.
- Endirməni extension-un native `downloads` API-si başladır; səhifənin süni link kliklərinə ehtiyac yoxdur. Brauzerdə tamamlanma təsdiqlənməlidir. Ləğv edilmiş, bloklanmış və ya təsdiqlənməmiş endirmə oxunma əməliyyatına səbəb olmur.
- Portal JSON cavabları 32 MiB-ə qədər qəbul edilir. Natamam endirmə xətasında faylın adı və konkret səbəb, ölçü xətasında endpoint və hədd göstərilir.
- Boş qoşma siyahısı, zəruri status xətası və server təsdiqinin olmaması ayrıca xəta kimi göstərilir.
- İcazələr: `activeTab`, `scripting`, `storage`, `downloads`. `downloads` faylı endirmək və tamamlanmanı təsdiqləmək üçündür; geniş host icazəsi yoxdur.

Chrome build: `npm run build`. Tam yoxlama: `npm run verify`. Paket: `python scripts/package-release.py`.

İmzalama, approval, qeydiyyat və yönləndirmə əməliyyatları başladılmır. BDOC üzrə yalnız dəstəklənən imza/digest uyğunluğu yoxlanır; sertifikat trust chain və revocation təsdiqi aparılmır. Bütün formatlar üçün tam sənəd validatoru yoxdur.

Ətraflı quraşdırma, testlər və məhdudiyyətlər [README.md](README.md), bütün 29 audit düzəlişi [AUDIT-FIXES.md](AUDIT-FIXES.md) daxilindədir. Orijinal README dəyişməz olaraq `tests/fixtures/upstream/README-EXTENSION.md` daxilində saxlanılır.

2.2.9 üzrə tapşırıq əlçatanlığı, RcTable sahibliyi, metadata yoxlamaları və sınaqlar [AVIS-CAPTURE-AVAILABILITY-REVIEW.md](AVIS-CAPTURE-AVAILABILITY-REVIEW.md) daxilindədir.

2.2.8 üzrə cədvəl həyat dövrü, təkrar sorğu və başlıq müqavilələrinin təhlili [AVIS-CAPTURE-LIFECYCLE-REVIEW.md](AVIS-CAPTURE-LIFECYCLE-REVIEW.md) daxilindədir.

2.2.0–2.2.2 üçün arxiv sübutları və kod xəritəsi [AVIS-CAPTURE-ANALYSIS.md](AVIS-CAPTURE-ANALYSIS.md), 2.2.3 üçün təkrar təhlil və düzəlişlər [AVIS-CAPTURE-REVALIDATION.md](AVIS-CAPTURE-REVALIDATION.md) daxilindədir.

2.2.4 üzrə dərin təhlil və əlavə düzəlişlər [AVIS-CAPTURE-DEEP-REVIEW.md](AVIS-CAPTURE-DEEP-REVIEW.md) daxilindədir.

2.2.5 üzrə əlavə düzəlişlər və yekun yoxlama [AVIS-CAPTURE-COMPLETION.md](AVIS-CAPTURE-COMPLETION.md) daxilindədir.

2.2.6 üzrə cavab kimliyi və əməliyyat yoxlamaları [AVIS-CAPTURE-RESPONSE-REVIEW.md](AVIS-CAPTURE-RESPONSE-REVIEW.md) daxilindədir.

2.2.7 emal və taskType nişanlarını portalın əsas `task-table` cədvəlinə bağlayır; yan panel və iç-içə cədvəllər növbəyə düşmür. Metadata `contentType`, bütün adlar və HTTP MIME birlikdə yoxlanır; MIME dəyişməsi də emalı dayandırır. Sorğu ID-si portalın Storage/Logger müqaviləsinə uyğun JSON string kimi saxlanır. İlkin sübutlar və sınaqlar [AVIS-CAPTURE-METADATA-SCOPE.md](AVIS-CAPTURE-METADATA-SCOPE.md) daxilindədir.

Sonrakı 25 tapıntı üzrə 2.1.1 düzəlişləri [AUDIT-FIXES-CURRENT.md](AUDIT-FIXES-CURRENT.md) daxilindədir.

Davam edən auditin yekun düzəlişləri və son yoxlama nəticələri [DEEP-AUDIT-2026-12-04.md](DEEP-AUDIT-2026-12-04.md) daxilindədir.
