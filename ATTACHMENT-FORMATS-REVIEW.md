# Qoşma formatlarının təhlili — 2.2.14

Bu sənəd əvvəlki buraxılışın qeydidir. Cari davranış və əlavə düzəlişlər: [2.2.15 müstəqil təkrar yoxlama](ATTACHMENT-REAUDIT-2.2.15.md).

7 dekabr 2026. Təhlil istifadəçinin verdiyi `avis.zip` və `avis-examinedoc.zip` əsasında aparılıb. Əvvəlki [HTML və növbə düzəlişi](EXAMINEDOC-HTML-FIX.md) bu versiyada da qüvvədədir.

## Arxivlərdə müşahidə edilənlər

İki `network.har` faylında cəmi 760 şəbəkə qeydi var. Qoşma metadatası ilə tutuşdurulan 16 tam File Storage HTTP 200 cavabı, onların daxilində 13 fərqli fayl gövdəsi tapılıb. Təkrar cavablar da öz başlıqları ilə ayrıca replay edilib.

| Faktiki format | Cavab sayı | Yoxlama |
| --- | ---: | --- |
| ADOC/BDOC | 7 | ZIP bütövlüyü, imza və payload digest-ləri; bunlardan biri `.pdf` adı ilə gəlir |
| PDF | 5 | Orijinal baytlar və PDF başlanğıcı |
| RAR | 1 | Orijinal baytlar; dərin format yoxlaması yoxdur |
| JPG | 1 | Orijinal baytlar; dərin format yoxlaması yoxdur |
| HTML | 2 | Eyni 7 583 baytlıq məktubun iki cavabı; icra edilmədən saxlanma |

`avis.zip` içindəki `10__downlad.ts` portalın generic `application/octet-stream` tipini fayl genişlənməsinə görə dəyişdirdiyini və `.adoc`, `.edoc`, `.txt`, `.xlsx`, `.xls`, `.msg`, `.rar`, `.zip` kimi formatları nəzərə aldığını göstərir. `225__downloader.ts` JSON/JSON-LD, HTML, Office, XML, şəkil və arxiv MIME xəritələrini də saxlayır. Bu siyahılar həmin formatlarda real fayl tutulduğunu sübut etmir; aşağıdakı əlavə ssenarilər sintetikdir.

Şəxsi sənədlər, adlar və giriş məlumatları test fixture-lərinə və buraxılış paketlərinə daxil edilməyib. Lokal replay indeksi yalnız qoşma metadatası, cavabın seçilmiş format/uzunluq başlıqları, fayl baytlarına yol və SHA-256 saxlayır. Captured JavaScript icra edilmir, real giriş tokenləri istifadə olunmur.

## Tapılan və düzəldilən uyğunsuzluqlar

| Hal | Əvvəlki davranış | 2.2.14 davranışı |
| --- | --- | --- |
| Həqiqi JSON/JSON-LD/GeoJSON/HAR/notebook qoşması | JSON HTTP MIME-si qeyd-şərtsiz rədd edilirdi | Qoşma metadatası növü bəyan edirsə kodlama və JSON sintaksisi yoxlanır, orijinal baytlar saxlanır |
| Sənədin JSON sahələri `error`/`errors` adlanır | Generic MIME altında da server xətası sayılırdı | Bəyan edilmiş JSON sənədinin sahələri sənəd məlumatı kimi saxlanır |
| HTML UTF-16 və ya uzun başlanğıc şərhi ilə gəlir | İlk 4 KiB UTF-8 mətnində HTML tapılmırdı | BOM/charset nəzərə alınır, boşluq, şərh və XML processing instruction hissələri kiçik bloklarla keçilir |
| HTML fraqmenti `<table>`, `<h1>` və ya xüsusi elementlə başlayır | Yalnız tam HTML başlanğıcı qəbul edilirdi | Metadata ilə bəyan edilmiş HTML fraqmentləri də tanınır |
| TXT/log/Markdown/YAML/JSONL daxilində HTML və JSON nümunələri var | Mətn server xətası ilə qarışdırılırdı | Metadata uyğun mətn formatı bəyan edirsə nümunə məzmunu saxlanır; gözlənilməz HTTP xəta MIME-si ayrıca rədd edilir |
| XML-in `body`/`header`/`table` kökü, XHTML və `.doc`/`.xls` HTML ixracı | HTML ilə qarışdırılıb rədd edilə bilirdi | XML metadatası nəzərə alınır; HTML HTTP tipi ilə gələn XML üçün XHTML namespace-i, Office HTML üçün Office namespace-i də tələb olunur |
| Mətn/CSV “PK” ilə başlayır | İlk iki bayt ZIP sayılır, EOCD xətası yaranırdı | ZIP record-un bütün dörd imza baytı tələb olunur |
| `.xls` faylı HTTP `text/html` ilə gəlir | Native Chromium sınağında endirilən ad `.htm` olurdu | Yoxlama bitdikdən sonra saxlama üçün opaque binary Blob istifadə edilir; baytlar və yoxlanmış sonluq qorunur, server MIME-si hesabatda qalır |

JSON syntax yoxlaması ayrıca sənəd yolundadır. Portal statusu, action, qoşma siyahısı və mutation cavablarında təkrarlanan JSON sahələri və biznes xəta yoxlamaları dəyişməyib. JSON sənədində təkrarlanan açarlar silinmir və yenidən serializasiya aparılmır. `application/problem+json` yalnız həmin MIME qoşma metadatasında ayrıca bəyan edilibsə sənəd kimi qəbul olunur.

UTF-8 JSON üçün BOM tolerantlığı [RFC 8259, §8.1](https://www.rfc-editor.org/rfc/rfc8259.html#section-8.1) ilə uyğundur. UTF-16 sənəd importu əlavə uyğunluq seçimidir; portal idarəetmə cavablarının UTF-8 tələbi qalır. XML kodlamasında BOM/charset-in rolu [RFC 7303](https://www.rfc-editor.org/rfc/rfc7303.html) əsasında nəzərə alınıb. ZIP-in dörd baytlıq record imzaları və Office/OpenDocument paketləri [PKWARE ZIP spesifikasiyasında](https://pkware.cachefly.net/webdocs/casestudies/APPNOTE.TXT) təsvir olunur. Data descriptor üçün local CRC/ölçü sahələrinin sıfır olması tələbi standartla tutuşdurulub və saxlanılıb.

## Qorunan sərhədlər

- İstisnanı yalnız ayrıca alınmış aktual qoşma metadatası verir. File Storage MIME və Content-Disposition başlığı təkbaşına HTML/JSON sənədi bəyan edə bilmir. Bütün alias-lardakı PDF, ZIP və BDOC tələbləri qüvvədədir.
- Gözlənilməz HTML, generic MIME ilə UTF-16 JSON xəta cavabı, pozulmuş JSON, natamam HTTP cavabı, uyğunsuz uzunluq, korlanmış ZIP və təsdiqlənməmiş imza oxunma əməliyyatına gətirmir.
- Fayl 250 MiB, JSON syntax yoxlaması 32 MiB, ZIP yoxlaması sıxılmış və cəmi açılmış məlumat üzrə 100 MiB, ZIP entry sayı 10 000 ilə məhduddur. ZIP64, çoxdiskli/şifrələnmiş ZIP və dəstəklənməyən sıxılma üsulları əvvəlki kimi səbəbi göstərilərək rədd edilir.
- RAR/7z, köhnə Office binary-ləri, şəkillər və bir sıra başqa formatlar tam məzmun validatorundan keçmir; hesabatda `valid: null` qalır. OOXML/OpenDocument üçün ZIP bütövlüyünün keçməsi daxili sənəd sxeminin tam düzgünlüyü demək deyil. PDF yoxlaması başlanğıc imzası səviyyəsindədir.
- Metadata JSON və ya HTML sənədi bəyan edirsə, onun daxilindəki hər mümkün server səhifəsini semantik olaraq ayırmaq təmin edilmir. HTML aktiv məzmunu extension daxilində açılmır; JSON sahələri əməliyyat və ya portal statusu kimi icra edilmir. Bu iş bütün mümkün fayllar üçün universal validator yaratmır.
- Hər bildirişin bütün qoşmaları və endirmə təsdiqləri tamamlanandan sonra oxunma əməliyyatı aparılır. Xətalı bildiriş hesabatda qalır, növbəti işlənir. Sessiya xətası/HTTP 401 və Stop bütün növbəni dayandırır.

## Sınaqlar

`tests/attachment-formats.test.ts` JSON növləri, alias-lar, sintaksis və ölçü həddi, UTF-16 LE/BE, uzun və blok sərhədindəki preamble, HTML fraqmentləri, mətn nümunələri, Office HTML, ZIP paketləri və qarışıq növbəni yoxlayır. DOCX/XLSX/PPTX/ODT/ODS/EPUB sınaqları real ZIP baytlarından ibarət sintetik konteynerlərdir; tam tətbiq sənədi validatoru iddiası yoxdur. Digər binary sınaqları başlıq nümunələrinin baytlarını qorumağı yoxlayır. Faktiki RAR/JPG/PDF/ADOC/HTML faylları ayrıca lokal replay-də sınanır.

`AVIS_ATTACHMENT_CAPTURE_INDEX` `.migration/attachment-format-captures/index.json` faylına yönəldildikdə iki təqdim edilmiş arxivin bütün 16 fayl cavabı real başlıq, metadata və baytlarla yoxlanır. Orijinal SHA-256 və ölçü tutuşdurulur; serverin sonrakı oxunma/status keçidləri test modelidir.

`scripts/browser-smoke.ts` build edilmiş extension və Chromium-un real downloads API-si ilə JSON, UTF-16 HTML, “PK” ilə başlayan CSV və Office HTML ixracını endirir. Diskdəki baytlar müqayisə edilir, `ExamineDoc` oxunma təsdiqi yoxlanır. HTML-dəki test script-i və xarici şəkil icra/yüklənməməlidir. Brauzerdə AVIS sorğuları lokal cavablarla qarşılanır; canlı AVIS hesabında əməliyyat aparılmayıb.

Native sınaq `.xls` sonluğunun `.htm` ilə əvəz edilməsini real Chromium-da aşkar edib. Blob-un yalnız saxlama MIME-si `application/octet-stream` edildikdən sonra həmin test düzgün `.xls` sonluğu və dəyişməz baytlarla keçib. Brauzerin eyni adlı fayllar üçün `(1)` kimi unikal ad əlavəsi saxlanılır.

Yekun `npm run verify` keçib: **1009 test / 30 test faylı**, TypeScript/Biome, əsas Chromium sınağı, **119 əlavə brauzer ssenarisi** və dashboard yoxlamaları. Yeni format dəstində 108 sintetik və 16 faktiki cavab sınağı var. Əvvəlki HTML capture replay-i də işləyib; köhnə, bu sessiyada mövcud olmayan capture paketinin bir əlavə test faylı ötürülüb. Firefox build-i keçib; native Firefox sınağı aparılmayıb.

Chrome və Firefox ZIP-lərinin hər birindəki 12 fayl build ilə bayt-bayt tutuşdurulub, əvvəlki 32 paket dəyişməyib. Nəticələr və paketlər [releases/README.md](releases/README.md), SHA-256 cəmləri [releases/SHA256SUMS.txt](releases/SHA256SUMS.txt) faylındadır. Lokal yoxlama qeydi `test-results/attachment-formats-2.2.14-verify.log`, paket müqayisəsi `test-results/attachment-formats-2.2.14-release-validation.json` faylındadır.
