# Qoşma endirmə və oxunma mexanizminin müstəqil yoxlanması — 2.2.20

9 dekabr 2026. Başlanğıc commit `8148194`, versiya 2.2.19; başlanğıc mənbə ağacı təmiz idi. `avis.zip`, `avis-examinedoc.zip`, `examinedoc.jpeg`, runtime, native download tracker və mövcud testlər yenidən yoxlanıb. Yalnız Chrome MV3 hazırlanır. Canlı AVIS əməliyyatı aparılmayıb.

## Tapıntılar və düzəlişlər

| Reproduksiya | Əvvəlki davranış | Düzəliş |
| --- | --- | --- |
| `{"error":"invalid_token","error_description":"The access token expired"}` | `.json` qoşması endirilir və bildiriş oxunurdu; status/read cavabında yalnız cari bildiriş dayanırdı, növbə davam edirdi. | `error_description`/`error_uri` xəta zərfinin sahələri kimi tanınır. Açıq giriş itkisi bütün növbəni dayandırır; digər təsvirli xətalar həmin bildirişdə saxlanır. |
| `503 Service\r\nUnavailable`, UTF-16/BOM ilə sətirlərə bölünmüş `Service unavailable` və `Authentication required`, NBSP-li `Bad Gateway` | Bütöv xəta mətni fərqli boşluq simvollarına görə tanınmırdı. | Müqayisə üçün whitespace normallaşdırılır; orijinal fayl baytları dəyişmir. Sessiya xətası qlobal, adi xəta lokal qalır. |
| `<p>Bad</p><p>Gateway</p>`, `<div>Service<br>unavailable</div>` | `textContent` sözləri birləşdirir, xəta səhifəsi həqiqi HTML kimi saxlanırdı. | İcra edilməyən template ağacında blok/sətir sərhədləri ayrıca boşluq kimi yoxlanır. Birləşmiş mətn yoxlaması da saxlanır; söz daxilində inline formatlama əvvəlki tanınmanı pozmur. |
| Office/XHTML namespace-i 10 000 simvolluq kök atributundan sonra gəlir | Yalnız ilk 8 KiB nəzərə alınırdı; həqiqi `.doc`, `.xls`, XHTML `.xml` rədd edilirdi. | Format məlumatı mövcud 32 MiB həddi daxilində tam dekod edilmiş mətndə yoxlanır. XML sintaksisi və bütün xəta yoxlamaları qalır. |
| Word HTML: `xmlns:w="urn:schemas-microsoft-com:office:word"`, `<meta>`, `<br>`, `&nbsp;` | Word namespace-i HTML ixracını XML yoluna keçirirdi; etibarlı HTML XML sintaksis xətası ilə rədd edilirdi. | HTML kimi tanınan Office ixracı HTML yolunda qalır. Həqiqi Word/Spreadsheet XML ayrıca XML sintaksis yoxlamasından keçir. |

İlkin yeni dəstdə **21 testdən 17-si əvvəlki runtime-da uğursuz, 4 həqiqi sənəd nümunəsi uğurlu idi** (`test-results/reaudit-2.2.20-red.json`). Sonrakı Word HTML reproduksiyası ayrıca XML xətasını göstərdi: həmin mərhələdə **25 testdən 1-i** uğursuz idi (`reaudit-2.2.20-word-html-red.json`). Düzəlişdən sonra yeni dəst **25/25** keçdi (`reaudit-2.2.20-final-focused.json`). Bu sintetik qüsurların arxivlərdə baş verdiyi iddia edilmir.

Yeni testlər əlavə təsvirli sessiya xətasını dörd task növündə, status və read mərhələsində, adi xətadan sonra davametməni, saxlanan həqiqi sənədlərin SHA-256 cəmini, format istisnasının xəta səhifəsinə və korlanmış XML-ə tətbiq edilməməsini yoxlayır. Sənədin öz izahlı `description` sahəsi və xəta nümunəsi olan adi mətnlər qorunur.

## Faktiki arxiv və ekran görüntüsü

| Giriş | Ölçü / qeydlər | SHA-256 |
| --- | --- | --- |
| `avis.zip` | 646 191 101 bayt; 651 HAR qeydi; 14 File Storage cavabı | `728588abf54154e46b3d9fa180a7e2bb46d4171fed70c4fcc962160d7e0f3284` |
| `avis-examinedoc.zip` | 264 090 509 bayt; 109 HAR qeydi; 2 File Storage cavabı | `9ccef1fa41d0ca9991305c52b07b60555c47c1d9a94f972e8e214c18a6a8367f` |
| `examinedoc.jpeg` | 127 040 bayt | `5cd8ac4537858bccdc11c4a447287440468c28c86ccd6c1fe97e59d4b843ab73` |

16 HTTP 200 cavabı **13 fərqli gövdədir**: 7 BDOC, 5 PDF, 1 RAR, 1 JPEG və eyni HTML-in 2 cavabı. HAR gövdələri `site/manifest.jsonl`-dəki SHA-256 ilə tapılmış raw arxiv üzvlərindən birbaşa oxunan baytlarla eynidir; Content-Length tutuşdurulub. ZIP konteynerlərinin daxili CRC-ləri Python ilə də yoxlanıb. Şəxsi raw replay faylları yalnız ignore edilmiş `.migration/reaudit-captures/` qovluğundadır. Tutulmuş skriptlər icra edilmir, giriş tokenləri/cookie-lər/sorğu başlıqları replay-ə daşınmır.

Şəkildə `.htm` qoşmasının `text/html` səbəbindən rədd edildiyi görünür. Şəkil versiyanı göstərmir. Arxivdə uyğun HTML-in hər iki cavabı **7 583 bayt**, SHA-256 **`b3e8ba027ae3ab54e9fa57faa4807c598a5514fa503b2550ce8b670a6bbfe9b4`**-dür. Bunlar həqiqi sənəd baytlarıdır; ekran görüntüsünün özü HTTP məzmununun sübutu sayılmır.

Metadata-da bu fayllar üçün `contentType` yoxdur. RAR HTTP `application/x-compressed`, BDOC-lar `application/octet-stream`, HTML `text/html` altında gəlir. Bir BDOC-un metadata/HTTP adı `.pdf`-dir; yalnız mövcud CRC/digest/kriptoqrafik imza yoxlaması keçəndən sonra `.adoc` kimi saxlanır. MIME və HTTP adı təkbaşına HTML/JSON sənəd istisnası yaratmır.

Hər iki arxivdən `21__karg.ts`, `38__internal.ts`, `44__order.ts`, `46__outgoing.ts` ayrıca oxunub. Müvafiq mənbələrin SHA-256 cəmləri iki arxivdə eynidir; runtime-dakı ExamineDoc POST/status, INTERNAL/OUTGOING POST və ORDER downloaded/complete PUT yolları/metodları ilə uyğun gəlir. HAR mutation-ları `{comment:""}` DTO-sunu təsdiqləyir. INTERNAL mutation-un faktiki sorğusu bu HAR-larda yoxdur, onun müqavilə sübutu frontend mənbəyidir.

**HAR son `isRead=true`/`familiarized=true` keçidini sübut etmir.** Yalnız qəbul edilmiş oxunma sorğusu kifayət sayılmır; uğurlu və alınmayan son təsdiqlər lokal modellərdə yoxlanır. Sübutlar `test-results/reaudit-2.2.20-captures.json` və `reaudit-2.2.20-contracts.json` daxilindədir.

## Qorunan ardıcıllıq və format əhatəsi

Hər bildiriş: aktual task kimliyi/statusu → bütün qoşmaların alınması və yoxlanması → native endirmənin tamamlanması, son ad/ölçü təsdiqi → aktual metadata/downloaded/action yoxlamaları → bir read əməliyyatı → serverin oxunma təsdiqi → növbəti bildiriş.

Qoşma, format, endirmə, dəyişmiş metadata və ya server təsdiqi xətası hesabatda qalır; natamam bildiriş oxunmuş sayılmır, növbə davam edir. Stop, HTTP 401, açıq giriş itkisi və sessiya dəyişikliyi bütün emalı dayandırır. Bu davranış `AdminDocReview`, `ExamineDoc`, `IntDocExamine`, `OutDocExamine` üçün sınaqdan keçirilir.

Mövcud testlər HTML/HTM, JSON, XML, mətn/CSV, Word/Excel (CFB, RTF, HTML/XML, OOXML), PDF, ADOC/BDOC, ZIP, RAR, 7z və şəkilləri əhatə edir. Metadata/HTTP adları və MIME ziddiyyətləri; UTF-8/UTF-16/BOM, yanlış charset, uzun başlanğıc şərhləri, HTML fraqmentləri; boş, natamam, korlanmış və limitdən böyük fayllar; browser ad dəyişməsi/unikallaşdırması və metadata dəyişikliyi ayrıca qorunur. Naməlum format üçün `valid:null` tam bütövlük təsdiqi kimi təqdim edilmir.

## Yekun yoxlama və hazır paket

- **`npm run verify` bütöv zəncir kimi exit 0 ilə tamamlandı:** TypeScript, Biome (**73 fayl**), Vitest, Chrome MV3 production build və bütün dörd Chromium skripti.
- **Vitest: 1 232 test, 37 testli fayl**, hamısı keçib. Yeni regression dəsti **25/25**-dir. Təqdim edilmiş arxivlərin 16 raw replay-i və əvvəlki optional ExamineDoc HTML replay-i aktiv olub. Köhnə `catched/catcher-AI-f2aada23` korpusu olmadığından ona aid ayrıca optional suite buraxılıb (1 skipped); bu, yeni arxiv sınaqlarına aid deyil.
- **Chromium 159.0.8154.6:** smoke, **119 regression**, dashboard və **105 qoşma axını** keçib. **192 təsdiqlənmiş disk faylı** ölçü, faktiki ad və SHA-256 ilə yoxlanıb; bunların **16-sı arxivlərin orijinal cavablarıdır**. Əlavə **1 faylda** sonluq `.xls` → `.htm` məcburi dəyişdirilib: baytlar diskdə eyni olsa da bildiriş oxunmayıb, növbəti bildiriş tamamlanıb.
- Yeni native ssenarilər dörd task növündə təsvirli/sətirlərə bölünmüş xətadan sonra davametməni, həmin bildirişin qalan uğurlu qoşmasının saxlanmasını, açıq sessiya rəddində bütün növbənin dayanmasını və həqiqi Word/Excel/XHTML/JSON baytlarının dəyişməməsini təsdiqləyib. Mövcud Stop, HTTP 401, sessiya dəyişikliyi, metadata dəyişməsi və alınmayan read/download təsdiqi sınaqları keçib. Hər mutation-dan əvvəl native completion, növbəti bildirişdən əvvəl read confirmation yoxlanıb.
- Browser/dashboard xəta siyahıları və gözlənilməz sorğular boşdur. Bütün AVIS cavabları lokal modelləşdirilib. Native sınaq nüsxəsinin host icazəsi yalnız toolbar jestini əvəz edir; production manifest-də geniş host icazəsi yoxdur.
- **Chrome ZIP-in 12 üzvü build ilə bayt-bayt eynidir.** ZIP CRC, hər üzvün SHA-256 cəmi, manifest versiyası və `activeTab`, `scripting`, `storage`, `downloads` icazələri yoxlanıb. **43 əvvəlki paket dəyişməyib.** Arxivlərdən alınmış **47 şəxsi sənəd/metadata/token nümunəsi** və private-key markerləri build/paketdə yoxdur. Paket yalnız production JS/CSS/HTML/manifest daşıyır; capture, fixture, test profili və screenshot daxil edilmir. Firefox build-i/paketi hazırlanmayıb.

Sübutlar: `test-results/reaudit-2.2.20-verify.log`, `reaudit-2.2.20-browser-{smoke,audit,dashboard,attachments}.json`, `reaudit-2.2.20-packages.json`, `reaudit-2.2.20-summary.json`. Summary runtime/test/build konfiqurasiyasının SHA-256 cəmlərini də saxlayır. Lokal sübut faylları ignore edilir və release paketinə daxil edilmir.

| Paket | Bayt | SHA-256 |
| --- | ---: | --- |
| [Chrome MV3 2.2.20](releases/avis-assistant-2.2.20-chrome-mv3.zip) | 191324 | `0f5a037b2b26433d4a156a002dfc7d1ba1114f301de5ce8f3fde9a81f687ec6f` |

[SHA-256 siyahısı](releases/SHA256SUMS.txt). Yeniləmə: ZIP-i çıxarın, mövcud extension qovluğunu yeni fayllarla yeniləyib `chrome://extensions` → **Reload** edin. Başqa qovluq seçirsinizsə **Developer mode → Load unpacked** istifadə edin və köhnə nüsxəni söndürün. Kartda **2.2.20** göründüyünü yoxlayın və AVIS tabını yeniləyin.

## Qalan məhdudiyyətlər

- Canlı AVIS işlədilməyib. Lokal status keçidləri gələcək canlı server davranışına zəmanət vermir; arxivlərin son oxunma statusu çatışmır.
- Xəta ayrımı məlum struktur və mətnlərə əsaslanır. Tamamilə naməlum xəta zərfləri tanınmaya bilər; yalnız xəta cavabının özündən ibarət həqiqi sənəd konservativ rədd edilə bilər. Xəta zərflərinin iç-içə dərinliyi 8 ilə məhduddur.
- Fayl limiti 250 MiB, ZIP/binary struktur limiti 100 MiB, strukturlaşdırılmış mətn/RTF limiti 32 MiB-dir. Hər formatın maksimal ölçülü real faylı sınaqdan keçirilməyib. Naməlum binary fayl `valid:null` ilə saxlanıla bilər.
- PDF-in bütün obyektləri, Office sxemləri, şəkillərin piksel axını və RAR payload-u tam dekod edilmir. ZIP64, şifrəli/multi-disk ZIP və bəzi RAR variantları dəstəklənmir. BDOC yoxlaması sertifikat trust chain və revocation təsdiqi deyil.
- Production extension disk faylını yenidən açıb hash-ləmir: HTTP gövdəsini hash-ləyir, browser-in completion/ad/ölçü məlumatını təsdiqləyir. Lokal Chromium sınaqları disk baytlarını ayrıca müqayisə edir.
- Son metadata GET-i ilə mutation arasında serverdə atomik kilid yoxdur. Stop artıq saxlanmış faylı silmir, serverə çatmış əməliyyatı geri qaytarmır. Məxfi qoşmalar avtomatik endirilmir və belə bildiriş tam endirilmiş sayılmır. Limitsiz seçim başlanğıcda görünən DOM sətirlərinə aiddir.

## Təkrar icra

```powershell
python scripts/inspect-attachment-captures.py C:\Users\Acer\Downloads\avis.zip C:\Users\Acer\Downloads\avis-examinedoc.zip
$env:AVIS_ATTACHMENT_CAPTURE_INDEX = '.migration/reaudit-captures/index.json'
$env:AVIS_EXAMINEDOC_FIXTURE = '.migration/reaudit-captures/examinedoc-fixture.json'
npm run verify
python scripts/package-release.py --capture-index .migration/reaudit-captures/index.json --archive C:\Users\Acer\Downloads\avis.zip --archive C:\Users\Acer\Downloads\avis-examinedoc.zip
```

## Orijinal fayl inventarı

| HAR açarı | Format | Bayt | SHA-256 |
| --- | --- | ---: | --- |
| avis-5 | BDOC | 126440 | `bb2b5c4716f23fd1285a78b75c9afcea0b8257d6f13c2443dc06208ce82ea971` |
| avis-8 | BDOC | 68947 | `afaff8715e7fc634f43b3590294d74503a744f55a6c41d62cb7fe777839887d2` |
| avis-24 | BDOC | 68926 | `7de0ab21f2aeeacf4c83ed725d64b7455110730dd27678aeb2fea80c3c7560b2` |
| avis-36 | PDF | 547805 | `11a81d6e796101550bec90fd8b6873a0c2c9297a31924b5dc3c35541ef2e9784` |
| avis-38 | RAR | 6633039 | `fef227a83b1fe8b49f132f44ddd77b8e9df4f8f5d6da13121330c8e6e867ccf0` |
| avis-61 | BDOC | 153555 | `f0d7a79f6c4a0aa1605ec2b19a760bf7a5d3433366c41f2aef4bb9db67c97a3b` |
| avis-63 | PDF | 303818 | `a0d37b8b1e0dc29b901151b603c175a7a5bd841a7b14e9266a5ad9315aacff49` |
| avis-66 | PDF | 287962 | `9e257bb2d1e5bf107ee8cc514dff47bd957da4ad2c57a8b9220d9a9721541605` |
| avis-135 | PDF | 20909 | `ed2a5b22e0b7cd0d0be7a5c0a835966b534a3bb089ae14ef7df6685b8b22ff3a` |
| avis-138 | PDF | 1162733 | `ef56757bae9403f36c1a6460e86bb6a08adc38656d20c0277eef7bd0eb372664` |
| avis-141 | JPEG | 196329 | `29abde9a15ba1acf060c107cb8715cbcae7c0bacfe35cceb95aa6456fc54630c` |
| avis-145 | BDOC | 205956 | `bd27ae6ede5e0534c243121aab5528082aa3e4d66d17031d50ec37d3ba88aec0` |
| avis-302 | BDOC | 205956 | `bd27ae6ede5e0534c243121aab5528082aa3e4d66d17031d50ec37d3ba88aec0` |
| avis-443 | BDOC | 205956 | `bd27ae6ede5e0534c243121aab5528082aa3e4d66d17031d50ec37d3ba88aec0` |
| avis-examinedoc-72 | HTML | 7583 | `b3e8ba027ae3ab54e9fa57faa4807c598a5514fa503b2550ce8b670a6bbfe9b4` |
| avis-examinedoc-89 | HTML | 7583 | `b3e8ba027ae3ab54e9fa57faa4807c598a5514fa503b2550ce8b670a6bbfe9b4` |
