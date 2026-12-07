# Qoşma və oxunma axınının müstəqil təkrar yoxlanması — 2.2.15

7 dekabr 2026. İş qovluğundakı 2.2.13/2.2.14 dəyişiklikləri qorunub. Bu yoxlamada istifadəçinin son siyahısındakı `avis.zip`, `avis-examinedoc.zip` və ekrandakı xəta əsas götürülüb. Canlı AVIS hesabına sorğu göndərilməyib.

## Arxivlərdən təsdiqlənən faktlar

| Mənbə | SHA-256 | HAR qeydi |
| --- | --- | ---: |
| avis.zip | `728588abf54154e46b3d9fa180a7e2bb46d4171fed70c4fcc962160d7e0f3284` | 651 |
| avis-examinedoc.zip | `9ccef1fa41d0ca9991305c52b07b60555c47c1d9a94f972e8e214c18a6a8367f` | 109 |

16 tam HTTP 200 fayl cavabı 13 fərqli gövdə daşıyır: 7 ADOC/BDOC cavabı, 5 PDF, 1 RAR, 1 JPEG və eyni HTML məktubunun 2 cavabı. `scripts/inspect-attachment-captures.py` hər gövdəni HAR-dan oxuyur, `site/manifest.jsonl` vasitəsilə arxivdə ayrıca saxlanan raw faylı tapır, **bayt-bayt bərabərliyi**, SHA-256 və HTTP Content-Length-i yoxlayır. Replay üçün məhz raw baytlar saxlanılır. ZIP konteynerləri Python CRC yoxlamasından da keçir; engine ayrıca CRC/digest/imza yoxlamalarını tətbiq edir.

ExamineDoc-un 72/89 nömrəli File Storage cavabları `text/html`, 7 583 bayt və uyğun `.htm` metadata/Content-Disposition daşıyır. SHA-256: `b3e8ba027ae3ab54e9fa57faa4807c598a5514fa503b2550ce8b670a6bbfe9b4`. Bu, şəkildəki köhnə ümumi HTML qadağasının həqiqi məktubu rədd etdiyini təsdiqləyir. `.pdf` adı ilə gələn BDOC da ayrıca qorunur: yalnız imza və payload digest-ləri keçəndən sonra `.adoc` kimi saxlanır.

ExamineDoc arxivində 22/101 nömrəli status cavabları `downloaded=true, isRead=false`, 105 nömrəli `markAsRead` POST-u HTTP 200-dür. **Həmin arxivdə sonrakı `isRead=true` cavabı yoxdur.** Arxiv serverdə son oxunmanı sübut etmir; testlərdə sonrakı statuslar ayrıca modelləşdirilir. ORDER, INTERNAL və OUTGOING status sahələri və mövcud oxunma yolları da arxivlə tutuşdurulub. Lokal çıxarışın `evidence.json` faylı endpoint şablonlarını və yalnız boolean statusları saxlayır.

Arxivdəki frontend mənbələri ayrıca oxunub: `21__karg.ts:556` və `:1065` ExamineDoc POST/status yollarını, `38__internal.ts:1010` INTERNAL POST-unu, `44__order.ts:403/409` ORDER downloaded/complete PUT-larını, `46__outgoing.ts:481` OUTGOING POST-unu müəyyən edir. `89__useAdminDocExamine.tsx` və `26__useIntDocExamine.tsx` downloaded sahəsini, `15__useOutDocExamine.tsx:138` isə `{comment: ...}` DTO-sunu təsdiqləyir. Bu mənbələr icra edilməyib.

## Tapıntılar və düzəlişlər

| Problem | Düzəliş və regression sübutu |
| --- | --- |
| Bəyan edilmiş JSON/HTML/TXT server xəta gövdəsini qəbul edə bilirdi | Portal xəta kodları, HTTP problem obyektləri, `success:false` və xəta mesajı, tanınmış sadə error envelope-ları, HTML xəta başlıqları və XML error kökü sənəd istisnasından əvvəl yoxlanır. Adi `error` sahəsi və sənəddəki nümunələr avtomatik xəta sayılmır. |
| HTTP 200 giriş səhifəsi növbəni dayandırmırdı | Parol forması/giriş başlığı və açıq JSON 401 cavabı sessiya itkisi kimi saxlanır; sonrakı bildiriş başlamır. Status cavablarında da həmin yoxlama var. HTTP 403 fayl icazəsi xətası əvvəlki kimi yalnız cari bildirişə aiddir. |
| DOCX/XLSX və başqa paket adları generic binary altında ZIP olmayan məzmunu keçirirdi | Bütün metadata alias-ları, HTTP MIME və Content-Disposition üzrə Office/OpenDocument/EPUB paketləri ZIP bütövlüyü yoxlamasını tələb edir. Köhnə DOC/XLS/MSG üçün CFB başlanğıcı, uyğun HTML/RTF və ya Office XML tələb olunur. |
| Şəkil/RAR adı altında adi xəta mətni saxlanırdı | PNG/JPEG/GIF/TIFF/RAR/7z üçün başlanğıc imzaları tələb olunur. Bu imzalar tam format validatoru sayılmır və nəticə yenə `valid:null` qalır. |
| XML üçün korlanmış mətn və ziddiyyətli HTTP HTML qəbul edilirdi | Sərt mətn decode, XML sintaksisi və XHTML namespace uyğunluğu yoxlanır. Entity və daxili DTD tərifləri rədd edilir. XML sxemi yoxlanılmır. |
| HTML fraqmentinin əvvəlində adi mətn və ya tanınmayan standart tag ola bilərdi | Mətnlə başlayan bəyan edilmiş fraqmentlər qəbul edilir; generic cavab altında `center`, `fieldset` və digər HTML tag-ları artıq qadağanı keçmir. UTF-8/UTF-16, BOM, uzun şərhlər və blok sərhədləri qorunub. Pozulmuş bəyan edilmiş kodlama rədd edilir. |
| `%PDF-` başlığı kəsilmiş PDF üçün kifayət edirdi | Başlıqdan əlavə EOF/startxref sonluğu, ünvanın fayl daxilində olması və həmin ünvanda xref cədvəli/axını yoxlanır. Dörd pozulmuş PDF ssenarisi düzəlişdən əvvəl uğursuz idi; sintetik normal PDF-lər indi real obyekt və xref ünvanları daşıyır. |
| Stop/sessiya itkisi ilişmiş cavabın taymautunu gözləyirdi | HTTP/body/download gözləmələrində 100 ms interval ilə kəsilmə yoxlanır; stream dövründə də yoxlanır. Yeni sorğu/endirmə/oxunma başlamır. Artıq serverə göndərilmiş əməliyyat geri alınmır. |

İlk əlavə regression dəstində **28/28** ssenari köhnə kodda problemi təkrarladı. PDF üçün ayrıca **4/4** ssenari köhnə başlıq yoxlamasını keçirdi. Köhnə deadline testlərinin təcrid edilmiş funksiyalarına yeni Stop/sessiya asılılıqları verilib; deadline tələbi dəyişməyib. Preflight zamanı Stop nəticəsi artıq hesabatda ayrıca saxlanır.

## Davranış və yoxlama sərhədləri

Hər bildiriş üçün bütün unikal, icazəli qoşmalar → faktiki browser completion → aktual qoşma/status/action yoxlamaları → server `downloaded=true` → bir dəfə oxunma mutation-u → müsbət oxunma təsdiqi ardıcıllığı qorunur. Məxfi və ya ID-si çatışmayan qoşma bildirişi natamam saxlayır. Dəyişmiş metadata, fayl/format/endirmə və təsdiq xətaları səbəbi ilə hesabatda qalır; növbəti bildiriş işlənir. Stop, HTTP 401 və sessiya dəyişikliyi bütün növbəni kəsir. `SERVER_READ_UNCONFIRMED` uğurlu oxunma sayılmır; artıq göndərilmiş POST/PUT təkrarlanmır.

Brauzer sınağı production skriptlərinin surətini real Chromium extension-u kimi yükləyir. Yalnız test surətinə toolbar `activeTab` jestinin əvəzinə AVIS host icazəsi verilir. Bütün HTTP cavabları lokal Playwright route-ları ilə qaytarılır. Real token, captured JavaScript və şəxsi hesab istifadə edilmir. HTML-in script/şəkil/frame resursları icra və yüklənməməlidir; mətn təhlili DOM-a əlavə olunmayan inert template-də aparılır.

`scripts/browser-attachments.ts` real 16 cavabı native downloads API-si ilə endirir; **diskdəki hər bayt, ölçü, SHA-256 və faktiki fayl adı** yoxlanır. Təkrar adlarda brauzerin `(1)` əlavəsi qəbul edilir, yoxlanmış sonluq qorunur. Dörd task növünün hər biri üçün iki qoşmalı iki bildiriş, metadata dəyişikliyi, browser denial, download təsdiqinin və read təsdiqinin alınmaması modelləşdirilir. Mutation anında native endirmələrin tamamlanması, növbəti bildirişdən əvvəl serverin oxunma təsdiqi ayrıca yoxlanır. 401, Stop və sessiya itkisi zamanı növbəti bildirişə sorğu yoxdur. Əsas smoke sınağı JSON, UTF-16 HTML, CSV və `.xls` HTML ixracını da diskdən tutuşdurur.

Cari məhdudiyyətlər:

- 250 MiB fayl, 32 MiB strukturlaşdırılmış mətn/JSON/XML, 100 MiB sıxılmış və açılmış ZIP cəmi, 10 000 ZIP entry. ZIP64, çoxdiskli/şifrəli ZIP və dəstəklənməyən compression üsulları rədd edilir. İmza XML-i 2 MiB, 20 000 element və 64 səviyyə ilə məhduddur.
- PDF bütün obyektlərə və renderə görə tam yoxlanılmır; EOF/xref ünvanı düzgün olan daxili korlanmalar qala bilər. Office/ODF konteynerində CRC uğuru sənəd sxeminin düzgünlüyü demək deyil. RAR/şəkil/CFB üçün dərin bütövlük yoxlaması yoxdur. Naməlum binary formatlar əvvəlki siyasətə uyğun `valid:null` və unverified sayğacı ilə saxlanıla bilər.
- HTML və JSON-da hər mümkün xəta ilə həqiqi sənədi semantik olaraq ayırmaq mümkün deyil. Tanınan error envelope-u həqiqi hesabat sənədi olsa da ehtiyatla rədd edilir; tanınmayan xüsusi xəta mətni üçün tam zəmanət yoxdur. HTML `valid:null` qalır. JSON/XML `valid:true` sintaksisə aiddir, autentiklik təsdiqi deyil.
- Mətn yoxlaması BOM/HTTP charset və UTF-16 başlanğıcını nəzərə alır; bütün tarixi Office/HTML kodlamaları dəstəklənmir. Metadata dəyişikliyi təkrar sorğularla aşkarlanır, lakin serverin versiyasız dəyişiklikləri üçün atomik snapshot zəmanəti yoxdur.
- Stop başlamış brauzer endirməsini diskdən silmir; endirmənin gözlənməsini və sonrakı emalı kəsir. Başlamış mutation serverdə tamamlanmış ola bilər. Təsdiqlənməmiş oxunma serverin həqiqi son vəziyyəti ilə qarışdırılmır.
- Native Firefox və canlı AVIS sınağı aparılmayıb. Firefox MV2 build və mövcud API-model testləri ilə yoxlanır; ZIP mağaza imzası daşımır. Köhnə `catched/catcher-AI-f2aada23` korpusu bu qovluqda yoxdur; ona bağlı əlavə test faylı bu yoxlamaya daxil deyil.

## Yekun yoxlamalar

2.2.15 yekun yoxlaması keçib: **TypeScript, lint, 1 054 test / 31 test faylı**, Chrome və Firefox production build-ləri, əsas Chromium smoke sınağı, **119 brauzer regression ssenarisi**, dashboard yoxlamaları və **25 əlavə native qoşma axını**. Son dəstdə **81 disk faylı** bayt/ölçü/SHA-256/ad üzrə tutuşdurulub; bunların 16-sı təqdim edilmiş arxivlərin orijinal cavablarıdır. Yeni unit regression dəstində 45 ssenari var. Mövcud olmayan köhnə capture korpusuna bağlı 1 əlavə test faylı ötürülüb. Canlı AVIS və native Firefox sınağı aparılmayıb. Tam qeyd: `test-results/reaudit-2.2.15-verify.log`; yekun: `test-results/reaudit-2.2.15-final-summary.json`.

## Təkrarlama və buraxılış

```powershell
python scripts/inspect-attachment-captures.py C:\Users\Acer\Downloads\avis.zip C:\Users\Acer\Downloads\avis-examinedoc.zip
$env:AVIS_ATTACHMENT_CAPTURE_INDEX = '.migration/reaudit-captures/index.json'
npm run verify
npm run build:firefox
python scripts/package-release.py --capture-index .migration/reaudit-captures/index.json --archive C:\Users\Acer\Downloads\avis.zip --archive C:\Users\Acer\Downloads\avis-examinedoc.zip
```

Şəxsi fayllar yalnız `.migration` daxilindədir. Native brauzer sınağının müvəqqəti profili və endirmələri sonunda təmizlənir; sübut hesabatında şəxsi adlar və tokenlər yoxdur. Paketləmə yalnız production `.output` fayllarını qəbul edir, ZIP üzvlərini build-lə bayt-bayt tutuşdurur, CRC/SHA-256 və icazələri yoxlayır, capture tokenlərini/şəxsi metadata və sənəd baytlarını paketlərdə axtarır. Əvvəlki paketlərin SHA-256 cəmləri də qorunur.

Yekun yoxlama nəticələri və paketlər: [releases/README.md](releases/README.md). Lokal sübutlar: `test-results/reaudit-2.2.15-verify.log`, `reaudit-browser-attachments.json`, `reaudit-capture-evidence.json`, `reaudit-2.2.15-packages.json`.

Chrome-da yeni ZIP-i ayrıca qovluğa çıxarın; mövcud extension həmin qovluğu istifadə edirsə **Reload**, yeni yol seçilirsə **Load unpacked** edin. Köhnə nüsxəni söndürün, versiyanın **2.2.15** olduğunu yoxlayın və AVIS tabını yeniləyin. Firefox-da müvəqqəti yoxlama üçün ZIP-i çıxarıb `about:debugging#/runtime/this-firefox` → **Load Temporary Add-on** → `manifest.json` seçin; restart-dan sonra müvəqqəti yükləmə silinir.
