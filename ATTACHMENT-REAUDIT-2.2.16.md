# Qoşma və oxunma axınının müstəqil yoxlanması — 2.2.16

7 dekabr 2026. Başlanğıcdakı bütün lokal 2.2.13–2.2.15 dəyişiklikləri saxlanılıb. Canlı AVIS hesabına əməliyyat sorğusu göndərilməyib. `[Image #1]` bu sessiyada ayrıca görüntü kimi əlçatan deyildi; nəticələr kod, iki arxiv və icra edilmiş sınaqlara əsaslanır.

## Faktiki arxiv sübutları

| Arxiv | SHA-256 | HAR qeydi |
| --- | --- | ---: |
| avis.zip | `728588abf54154e46b3d9fa180a7e2bb46d4171fed70c4fcc962160d7e0f3284` | 651 |
| avis-examinedoc.zip | `9ccef1fa41d0ca9991305c52b07b60555c47c1d9a94f972e8e214c18a6a8367f` | 109 |

`scripts/inspect-attachment-captures.py` yenidən işlədilib. 16 HTTP 200 fayl cavabı, 13 fərqli gövdə: 7 BDOC, 5 PDF, 1 RAR, 1 JPEG və eyni HTML sənədinin 2 cavabı. Hər HAR gövdəsi `site/manifest.jsonl` vasitəsilə tapılan raw arxiv üzvü ilə bayt-bayt, SHA-256 və HTTP Content-Length üzrə uyğun gəlir. ZIP konteynerlərinin CRC-ləri ayrıca Python ilə yoxlanır. Şəxsi gövdələr/metadata yalnız ignore edilmiş `.migration/reaudit-2.2.16` qovluğundadır. Paylaşılmağa yararlı texniki nəticə: `test-results/reaudit-2.2.16-captures.json`.

ExamineDoc-un 72/89 cavabları 7 583 baytlıq real `.htm` məktubudur, MIME `text/html`, SHA-256 `b3e8ba027ae3ab54e9fa57faa4807c598a5514fa503b2550ce8b670a6bbfe9b4`. PDF adı ilə təqdim olunan BDOC da əvvəlki imza/payload digest yoxlamalarından sonra `.adoc` saxlanır.

Arxivlərdəki faktiki mutation-lar: avis.zip 18/452 OUTGOING POST, 30 ORDER complete PUT, 56 ExamineDoc POST; avis-examinedoc.zip 105 ExamineDoc POST. Hamısı HTTP 200 və `{comment:""}` daşıyır. ExamineDoc arxivində sonrakı `isRead=true` cavabı yoxdur. **HTTP 200 mutation son oxunmanı sübut etmir.** Sınaqlarda sonrakı downloaded/read statusları açıq şəkildə modelləşdirilir.

Frontend mənbələri də yenidən oxunub: `21__karg.ts:556/1065` POST/status, `38__internal.ts:1010` INTERNAL POST, `44__order.ts:403/409` ORDER downloaded/complete PUT, `46__outgoing.ts:481` OUTGOING POST. Saxlanmış JavaScript icra edilməyib. INTERNAL üçün bu iki HAR-da ayrıca uğurlu oxunma mutation-u müşahidə edilməyib; onun müqaviləsi saxlanmış frontend mənbəyi və əvvəlki regression-larla yoxlanır.

## Təsdiqlənmiş problemlər və düzəlişlər

İlkin tam dəst 1 037 testdən keçirdi, 1 köhnə lokal capture testi ötürülürdü. Yeni ilk 22 ssenaridən 19-u əvvəlki kodda uğursuz oldu: `test-results/reaudit-2.2.16-red.json`. Üç normal mətn nümunəsi əvvəl və sonra qəbul olunur.

| Problem | Düzəliş və sübut |
| --- | --- |
| `Service unavailable`, `Bad Gateway` kimi bütöv sadə mətn xəta cavabları TXT/CSV/bin sənədi sayılırdı | Bütöv xəta cavabları rədd edilir; sənəd daxilində həmin ifadələrin nümunələri saxlanılır. Açıq `Unauthorized`/`Session expired` bütün növbəni dayandırır. |
| Namespace-li XML Error və SOAP Fault sənəd istisnasından keçirdi | XML namespace/localName ilə inert parser-də yoxlanır. Adi sənədin `error` sahəsi avtomatik xəta sayılmır. |
| Adi TXT-də səhv UTF-8 və mətnlə başlayan HTML xəta fraqmenti keçirdi | Bəyan edilmiş mətn ciddi dekoderlə yoxlanır; mətn daxilindəki HTML xəta səhifəsi tanınır. JSON string-in içindəki HTML nümunəsi login kimi icra/təfsir edilmir. |
| PNG/JPEG/GIF/TIFF/CFB/RAR/7z yalnız imza baytları ilə tamamlanmış sənəd sayılırdı | Format üzrə sərhəd/sonluq/başlıq yoxlamaları; PNG chunk CRC, RAR blok başlığı CRC, 7z start/next-header CRC əlavə edilib. TIFF strip/tile məlumat sərhədləri də yoxlanır. Tam dekodlaşdırılmayan formatlar yenə `valid:null` kimi göstərilir. |
| İstənilən düzgün ZIP `.docx`/`.xlsx` adı ilə keçirdi | ZIP CRC yoxlamasına əlavə olaraq Office/ODF/EPUB üçün tələb olunan paket hissələri axtarılır. |
| `complete` hadisəsi son filename/ölçü yoxlanmadan qəbul edilirdi | `downloads.search` ilə son qeyd alınır; sonluq, `fileSize`, `bytesReceived` və silinmə vəziyyəti yoxlanır. `actualFileName` yalnız basename olaraq hesabatda saxlanır. Uniquify adları qəbul olunur. |
| Cancel yalnız müşahidəni bağlayırdı | Native `downloads.cancel` çağırılır. Ticket gəlməzdən əvvəlki Stop/sessiya itkisi üçün tab/document-a bağlı Blob URL üzrə ləğv var; gec qayıdan download ID-si də ləğv edilir. |

Mövcud CRC/digest/BDOC kriptoqrafik imza, HTTP status/Content-Length/Content-Range, bütün metadata alias-ları, Content-Disposition `filename`/`filename*`, task kimliyi, qoşma snapshot-ı və aktual action/status yoxlamaları saxlanılıb. Hər bildirişin bütün seçilmiş qoşmaları tamamlanmadan mutation göndərilmir. Bir bildirişdə fayl/metadata/təsdiq xətası hesabatda qalır və sonrakı bildiriş işlənir; Stop və sessiya xətası qlobaldır.

## Yoxlamalar

TypeScript, Biome lint, Chrome MV3 və Firefox MV2 production build-ləri keçib. Yekun Vitest nəticəsi **1 096 keçən test / 33 fayl**, **1 optional köhnə HTML capture testi ötürülüb**, 0 uğursuzluqdur. Təqdim edilmiş iki arxivin bütün 16 cavabı yeni replay dəstində ayrıca keçib. Nəticə: `test-results/reaudit-2.2.16-final-tests.json`.

Hər iki ZIP-in **12 üzvü** build ilə bayt-bayt eynidir; ZIP CRC və SHA-256 yoxlanıb, əvvəlki **36 paket** dəyişməyib. Arxivlərdən alınmış **47 sənəd/metadata/token nümunəsi**, private-key markerləri, icazə və fayl növləri üzrə yoxlama keçib. Production paketdə test host icazəsi, capture, sənəd və giriş məlumatı yoxdur. Nəticə: `test-results/reaudit-2.2.16-packages.json`.

Chromium **159.0.8154.6** üzərində əsas native smoke, **119 regression ssenarisi**, dashboard yoxlamaları və **35 qoşma axını** keçib. Son qoşma dəstində **111 təsdiqlənmiş disk faylı**, həmçinin məcburi sonluq dəyişməsi səbəbindən təsdiqlənməyən **1 əlavə disk faylı** bayt/ölçü/SHA-256/ad üzrə yoxlanıb. Bu dəstdə arxivlərin **16 orijinal cavabı** da var. Yekun protokollar: `test-results/reaudit-2.2.16-browser-{smoke,audit,dashboard,attachments}.json`; ümumi nəticə və mənbə/build hash-ləri: `test-results/reaudit-2.2.16-final-summary.json`.

İlk iki uzun GUI yürüşündə Stop gözləməsi vaxt aşdı; bu cəhdlər uğurlu sayılmır (`reaudit-2.2.16-browser.log`, `reaudit-2.2.16-browser-followup.log`). Panelin yavaş status sınağı HTTP timeout-dan asılı qalmamaq üçün native endirmə gözləməsində modelləşdirilib. Ayrı idarəetmə probe-u və son tam **119 ssenari** keçib (`reaudit-2.2.16-browser-audit-final.log`, `browser-audit-regressions.json`); brauzer xətaları boşdur. Hər iki ilkin timeout-un eyni səbəbdən yarandığı iddia edilmir. Ad dəyişdirən fixture müdaxiləsi də növbəti bildirişdən əvvəl çıxarılır; normal növbəti fayl production API-nin öz adı ilə saxlanır.

`tests/attachment-deep-regressions.test.ts` yeni xətaları, normal mətn/JSON nümunələrini, həqiqi sintetik şəkil/Excel fayllarını və onların korlanmış variantlarını yoxlayır. Sintetik şəkillər Pillow ilə ayrıca dekodlaşdırılıb, XLS xlwt ilə yaradılıb; `tests/fixtures/formats/README.md` mənşəyini izah edir. Orijinal RAR/JPEG-in qısaldılmış variantları və uzunluğu dəyişməyən RAR header CRC xətası da ayrıca rədd edilir. Orijinal gövdələr dəyişmədən ayrıca uğurlu sınaqdan keçir.

Əvvəlki testlər UTF-8/UTF-16 LE/BE, BOM/BOM-suz mətn, uzun başlanğıc şərhləri, HTML fraqmentləri, JSON/XML sintaksisi, Office HTML/RTF/XML ixracı, MIME/ad ziddiyyətləri, boş/böyük/natamam fayl, ZIP/BDOC korlanması, metadata dəyişməsi və alınmayan downloaded/read təsdiqini əhatə edir.

Chromium real extension-un native download API-sini işlədir. Cavablar lokal Playwright route-ları ilə verilir; real giriş tokeni/script/cookie istifadə olunmur. Disk faylları mənbə baytları, ölçü, SHA-256, native `complete` və son adla tutuşdurulur. Mutation zamanı bütün native endirmələrin tamamlandığı, növbəti bildirişin isə əvvəlkinin read təsdiqindən sonra başladığı ayrıca assertion-larla yoxlanır. Dörd task növündə çoxlu qoşma, metadata dəyişməsi, alınmayan server təsdiqi, brauzer rəddi və korlanmış fayldan sonra davametmə yoxlanır. Test extension-u `.xls` sonluğunu məcburi `.htm` edir: fayl diskdə olsa da cari bildiriş oxunmur, növbəti normal bildiriş işlənir.

## Praktiki sərhədlər

- Canlı AVIS və native Firefox sınağı aparılmayıb. Firefox production build və Promise API modeli yoxlanır; paket mağaza imzası daşımır.
- BDOC üçün kriptoqrafik imza/payload digest yoxlanır, sertifikat etibar zənciri və ləğv statusu yoxlanmır. PDF üçün başlıq/EOF/xref yoxlanır, bütün obyektlər və render yoxlanmır.
- Şəkillər, CFB, RAR və 7z üçün struktur yoxlaması tam decoder/decompressor deyil. Sıxılmış RAR payload CRC-si, CFB stream məzmunu, Office sxemləri/mənası və bütün şəkil piksel axını təsdiqlənmir. Naməlum binary formatlar əvvəlki siyasətlə açıq `unverified` kimi saxlanır. Hər mümkün qeyri-standart server xəta mətnini sənəd mətnindən semantik ayırmaq təmin edilmir.
- Fayl qəbul həddi 250 MiB; ZIP və yeni binary struktur yoxlaması 100 MiB; mətn/JSON/HTML/XML yoxlaması 32 MiB. Həddi aşan bəyan edilmiş formatlar səbəblə rədd edilir. ZIP64, şifrəli/multi-disk ZIP, şifrəli RAR başlığı və hissələrə bölünmüş RAR dəstəklənmir. İmzasız/uyğunsuz ADOC qəbul olunmur.
- Production extension disk faylını yenidən açıb hash-ləmir: SHA-256 alınmış gövdəyə aiddir, brauzerdən vəziyyət/ölçü/ad təsdiqi alınır. Lokal Chromium sınağı disk baytlarını ayrıca oxuyub hash-ləyir. Sonradan xarici proqramın faylı dəyişdirməsi bu mexanizmin xaricindədir.
- Son metadata GET-i ilə mutation arasında server əməliyyatlarını atomik kilidləyən müqavilə yoxdur. Artıq serverə çatmış mutation və tamamlanmış disk faylı Stop ilə geri qaytarılmır. Stop sonrakı əməliyyatları və aktiv gözləmə/endirməni dayandırır.
- Məxfi, boş, itkin identifikatorlu və ya yoxlamadan keçməyən qoşma varsa bildiriş avtomatik oxunmur; digər bildirişlər davam edir.

RAR başlıq qaydaları [RAR texniki təsvirindən](https://www.rarlab.com/technote.htm), 7z start/end header yanaşması [7-Zip format/bərpa təsvirindən](https://7-zip.org/recover.html) tutuşdurulub.

## Təkrar icra və yeniləmə

```powershell
python scripts/inspect-attachment-captures.py C:\Users\Acer\Downloads\avis.zip C:\Users\Acer\Downloads\avis-examinedoc.zip --output .migration/reaudit-2.2.16
$env:AVIS_ATTACHMENT_CAPTURE_INDEX = '.migration/reaudit-2.2.16/index.json'
npm run typecheck
npm run lint
npm test
npm run build
npm run build:firefox
npm run test:browser
python scripts/package-release.py --capture-index .migration/reaudit-2.2.16/index.json --archive C:\Users\Acer\Downloads\avis.zip --archive C:\Users\Acer\Downloads\avis-examinedoc.zip
```

Paketlər: [Chrome MV3](releases/avis-assistant-2.2.16-chrome-mv3.zip), [Firefox MV2](releases/avis-assistant-2.2.16-firefox-mv2.zip), [SHA-256](releases/SHA256SUMS.txt).

Chrome: yeni ZIP-in məzmunu ilə əvvəl yüklənmiş extension qovluğunu yeniləyin, `chrome://extensions` → **Reload**, sonra açıq AVIS tabını yeniləyin; versiya **2.2.16** olmalıdır. Mənbədən istifadə olunursa hazır `.output/chrome-mv3` qovluğu yenilənib. Firefox: ZIP-i çıxarıb `about:debugging` → **This Firefox** → **Load Temporary Add-on** ilə `manifest.json` seçin. Müvəqqəti əlavənin brauzer restart-ından sonra yenidən yüklənməsi tələb olunur.
